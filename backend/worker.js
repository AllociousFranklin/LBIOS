const { query } = require('./db');
const { discoverBusinesses, scrapeReviews } = require('./services/playwrightService');
const { analyzeReviews, determinePersonality, generateEmail } = require('./services/geminiService');
const { sendEmail } = require('./services/emailService');
const { findSocialEmail } = require('./services/socialService');

const SLEEP_MS = 5000;

async function getNextJob() {
    // Transactional-like fetch: Find one pending job, mark it processing
    try {
        const jobs = await query('SELECT * FROM jobs WHERE status = "pending" ORDER BY created_at ASC LIMIT 1');
        if (jobs.length === 0) return null;

        const job = jobs[0];
        await query('UPDATE jobs SET status = "processing" WHERE id = ?', [job.id]);
        return job;
    } catch (error) {
        console.error('Error fetching job:', error);
        return null;
    }
}

async function enqueueJob(type, payload) {
    await query('INSERT INTO jobs (type, payload) VALUES (?, ?)', [type, JSON.stringify(payload)]);
}

async function processJob(job) {
    console.log(`[${new Date().toISOString()}] Processing Job #${job.id}: ${job.type}`);
    const payload = typeof job.payload === 'string' ? JSON.parse(job.payload) : job.payload;

    try {
        switch (job.type) {
            case 'DISCOVER_BUSINESSES':
                const targetCount = payload.target_count ? parseInt(payload.target_count) : 3;
                const leads = await discoverBusinesses(payload.location, payload.business_type, targetCount);

                console.log(`Found ${leads.length} leads. Saving to DB...`);
                const { verifyValidation } = require('./services/playwrightService');

                for (const lead of leads) {
                    // DOUBLE CHECK validation
                    const isReallyValid = await verifyValidation(lead.name, payload.location);

                    if (!isReallyValid) {
                        console.log(`Skipping ${lead.name} - Found website via Double Check.`);
                        continue;
                    }

                    // check if exists
                    const exists = await query('SELECT id FROM leads WHERE google_maps_url = ?', [lead.google_maps_url]);
                    let leadId;

                    if (exists.length > 0) {
                        leadId = exists[0].id;
                    } else {
                        const res = await query(
                            'INSERT INTO leads (campaign_id, name, google_maps_url, rating, review_count) VALUES (?, ?, ?, ?, ?)',
                            [payload.campaignId, lead.name, lead.google_maps_url, lead.rating, lead.review_count]
                        );
                        leadId = res.insertId;
                    }

                    // Enqueue next step
                    await enqueueJob('SCRAPE_REVIEWS', { leadId, url: lead.google_maps_url });
                }
                break;

            case 'SCRAPE_REVIEWS':
                console.log(`Scraping reviews for lead ${payload.leadId}`);
                const scrapeData = await scrapeReviews(payload.url);

                // GHOST FILTER: Check Date
                if (scrapeData.details.last_review_relative) {
                    const dateStr = scrapeData.details.last_review_relative;
                    // Check if "year" or "years" exists
                    if (dateStr.includes('year')) {
                        console.log(`[Ghost Filter] ${dateStr} - Archiving Lead ${payload.leadId}`);
                        await query('UPDATE leads SET is_archived = 1 WHERE id = ?', [payload.leadId]);
                        break; // STOP PROCESSING
                    }

                    // Check if > 6 months
                    // "8 months ago", "11 months ago"
                    const monthMatch = dateStr.match(/(\d+)\s+months?/);
                    if (monthMatch) {
                        const months = parseInt(monthMatch[1]);
                        if (months > 6) {
                            console.log(`[Ghost Filter] ${months} months inactive - Archiving Lead ${payload.leadId}`);
                            await query('UPDATE leads SET is_archived = 1 WHERE id = ?', [payload.leadId]);
                            break; // STOP PROCESSING
                        }
                    }
                }

                // Update Lead details if found
                if (scrapeData.details.phone || scrapeData.details.address || scrapeData.details.email) {
                    await query('UPDATE leads SET phone = ?, address = ?, email = ? WHERE id = ?',
                        [scrapeData.details.phone, scrapeData.details.address, scrapeData.details.email, payload.leadId]
                    );
                }
                // Try to find email in text if not found (very basic check)

                // If email still missing, try Social Search
                let currentEmail = scrapeData.details.email;
                if (!currentEmail) {
                    // Check DB current state
                    const [lead] = await query('SELECT email FROM leads WHERE id = ?', [payload.leadId]);
                    if (lead && lead.email) currentEmail = lead.email;
                }

                if (!currentEmail) {
                    // Need to fetch location for social search
                    const [leadLoc] = await query('SELECT l.address, c.location FROM leads l JOIN campaigns c ON l.campaign_id = c.id WHERE l.id = ?', [payload.leadId]);
                    const city = leadLoc ? (leadLoc.location || leadLoc.address) : 'Unknown Check';
                    await enqueueJob('FIND_SOCIAL', { leadId: payload.leadId, url: payload.url, location: city });
                }

                // Pass reviews to next step via payload (Stateless)
                await enqueueJob('REVIEW_INTELLIGENCE', { leadId: payload.leadId, reviews: scrapeData.reviews });
                break;

            case 'FIND_SOCIAL':
                console.log(`Attempting social scrape for lead ${payload.leadId}`);
                // Use passed location or fetch if missing (though we passed it above)
                const searchLocation = payload.location || 'Austin'; // Fallback

                const [socialLead] = await query('SELECT name FROM leads WHERE id = ?', [payload.leadId]);

                if (socialLead) {
                    const socialEmail = await findSocialEmail(socialLead.name, searchLocation);
                    if (socialEmail) {
                        console.log(`Social Search Success: ${socialEmail}`);
                        await query('UPDATE leads SET email = ? WHERE id = ?', [socialEmail, payload.leadId]);
                    } else {
                        console.log(`Social Search Failed for ${socialLead.name}`);
                    }
                }
                break;

            case 'REVIEW_INTELLIGENCE':
                console.log(`Running Gemini Review Intel for lead ${payload.leadId}`);
                const intel = await analyzeReviews(payload.reviews);

                await query(
                    'REPLACE INTO review_intelligence (lead_id, compliments, complaints, popular_services, customer_pain_points) VALUES (?, ?, ?, ?, ?)',
                    [
                        payload.leadId,
                        JSON.stringify(intel.compliments || []),
                        JSON.stringify(intel.complaints || []),
                        JSON.stringify(intel.popular_services || []),
                        JSON.stringify(intel.pain_points || [])
                    ]
                );

                await enqueueJob('BUSINESS_PERSONALITY', { leadId: payload.leadId, intel });
                break;

            case 'BUSINESS_PERSONALITY':
                console.log(`Determining personality for lead ${payload.leadId}`);
                // Need reviews again? Let's just pass empty or fetch from DB if needed, but we have intel. 
                // Gemini service asked for reviews. Let's pass a snippet or just rely on intel.
                // For simplicity, passing empty reviews array as we rely on intel mostly now.
                const personality = await determinePersonality([], payload.intel);

                await query(
                    'REPLACE INTO business_profile (lead_id, tone, brand_style, customer_type, income_likelihood) VALUES (?, ?, ?, ?, ?)',
                    [
                        payload.leadId,
                        personality.tone || 'Neutral',
                        personality.brand_style || 'General',
                        personality.customer_type || 'General',
                        personality.income_likelihood || 'Medium'
                    ]
                );

                await enqueueJob('INCOME_ESTIMATION', { leadId: payload.leadId, personality, intel: payload.intel });
                break;

            case 'INCOME_ESTIMATION':
                console.log(`Checking Income for lead ${payload.leadId}`);
                const income = payload.personality.income_likelihood || 'Low';
                if (income !== 'Low') {
                    await enqueueJob('GENERATE_EMAIL', { leadId: payload.leadId, personality: payload.personality, intel: payload.intel });
                } else {
                    console.log(`Lead ${payload.leadId} discarded (Income: ${income})`);
                    // Mark lead as discarded?
                }
                break;

            case 'GENERATE_EMAIL':
                console.log(`Generating email for lead ${payload.leadId}`);
                // Need lead name/type
                const [leadData] = await query('SELECT name FROM leads WHERE id = ?', [payload.leadId]);
                // leads doesn't have business_type. campaigns does. Join needed.
                const leadFull = await query('SELECT l.name, l.address as location, c.business_type FROM leads l JOIN campaigns c ON l.campaign_id = c.id WHERE l.id = ?', [payload.leadId]);

                if (!leadFull || leadFull.length === 0) {
                    console.error(`Lead data not found for ID ${payload.leadId}`);
                    break;
                }
                const emailDraft = await generateEmail(leadFull[0], payload.intel, payload.personality);

                await query(
                    'REPLACE INTO email_drafts (lead_id, subject, body, whatsapp_body, quality_score) VALUES (?, ?, ?, ?, ?)',
                    [payload.leadId, emailDraft.subject, emailDraft.body, emailDraft.whatsapp_message, 85]
                );

                // STOP HERE. No auto-sending.
                console.log(`Content generated for lead ${payload.leadId}. Ready for manual review.`);
                break;



            default:
                console.warn(`Unknown job type: ${job.type}`);
        }

        await query('UPDATE jobs SET status = "completed" WHERE id = ?', [job.id]);
        console.log(`Job #${job.id} completed.`);

    } catch (error) {
        console.error(`Job #${job.id} failed:`, error);
        await query('UPDATE jobs SET status = "failed" WHERE id = ?', [job.id]);
    }
}

async function startWorker() {
    console.log('Worker Engine Started. Waiting for jobs...');

    while (true) {
        const job = await getNextJob();
        if (job) {
            await processJob(job);
            // Add significant delay to prevent Gemini 429 Rate Limits (Strict Free Tier)
            await new Promise(resolve => setTimeout(resolve, 10000));
        } else {
            // Wait before checking again if queue is empty
            await new Promise(resolve => setTimeout(resolve, SLEEP_MS));
        }
    }
}

startWorker();
