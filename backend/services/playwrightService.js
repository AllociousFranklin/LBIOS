const { chromium } = require('playwright');

const HEADLESS_MODE = false; // Set to true for production/background
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

async function discoverBusinesses(location, businessType, targetCount) {
    console.log(`[Playwright] Starting discovery for ${businessType} in ${location}...`);
    const browser = await chromium.launch({
        headless: HEADLESS_MODE,
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--lang=en-US,en']
    });
    const context = await browser.newContext({
        userAgent: USER_AGENT,
        viewport: { width: 1280, height: 720 },
        locale: 'en-US',
        timezoneId: 'America/New_York'
    });
    const page = await context.newPage();

    const leads = [];

    try {
        // 1. Navigate to Google Maps
        await page.goto('https://www.google.com/maps', { waitUntil: 'domcontentloaded' });

        // 2. Search
        const query = `${businessType} in ${location}`;

        // Google Maps search box selector changes often. We try a few known ones.
        // The most stable one historically is input#searchboxinput
        const searchInput = await page.waitForSelector('input#searchboxinput, input[name="q"]', { timeout: 15000 });

        await searchInput.fill(query);
        await page.keyboard.press('Enter');

        // 3. Wait for results to load (The sidebar list)
        // Note: Google Maps selectors are dynamic, but role="feed" usually identifies the list container
        await page.waitForSelector('div[role="feed"]', { timeout: 15000 }).catch(() => console.log('Feed selector not found immediately'));

        console.log('[Playwright] Scrolling for results...');

        // 4. Scroll loop to load more results
        // We need to hover over the feed and scroll
        const feed = await page.$('div[role="feed"]');
        if (feed) {
            for (let i = 0; i < 5; i++) { // Scroll 5 times to get ~20-30 results
                await page.evaluate((el) => el.scrollTop = el.scrollHeight, feed);
                await page.waitForTimeout(2000); // Wait for lazy load
            }
        }

        // 5. Extract Data
        // Select all result links (usually class "hfpxzc" is the invisible link covering the card)
        const listings = await page.$$('a[href^="https://www.google.com/maps/place/"]');

        console.log(`[Playwright] Found ${listings.length} potential listings. Extracting details...`);

        for (const listing of listings) {
            try {
                // Get the text content of the card (parent/sibling logic might be needed, or just clicking each)
                // Reliable way: Click each listing to open details panel, scrape details, go back? 
                // Faster way: Scrape from list view. 
                // Google Maps list view has aria-label as title.

                const ariaLabel = await listing.getAttribute('aria-label');
                const url = await listing.getAttribute('href');

                // If we don't have a name, skip
                if (!ariaLabel) continue;

                // To check for website properly in the list view is hard without clicking.
                // However, we can try to find the "Website" button in the item container.
                // Finding the parent container of this link:
                const parent = await listing.evaluateHandle(el => el.closest('div[role="article"]')?.parentNode || el.parentNode);

                // Check if 'Website' button exists in this card
                // Often in list view, the website button is separate.
                // Let's rely on deeper scraping: Click and check side panel is most robust.
                // UNLESS we just accept the URL for now and let the worker queue process details later.
                // BUT constraints say: "Filter: No website". We need to know NOW.

                // Strategy: We will collect the leads here. The filtering might happen better if we click.
                // FOR MVP: Let's assume we pass ALL leads to the next step, or do a quick check.
                // Quick check: "Website" button usually has `data-value="Website"` or similar text.
                // Finding the relative container
                // Let's try evaluating inside the parent

                const hasWebsite = await parent.evaluate(el => {
                    return !!el.innerText.includes("Website") || !!el.querySelector('a[data-value="Website"]');
                });

                if (hasWebsite) {
                    // console.log(`Skipping ${ariaLabel} (Has Website)`);
                    continue;
                }

                // Extract other details from text if possible, or leave null for deeper scrape job
                // Text usually looks like: "4.5(200) · $$ · Category · Address · Closed"
                const text = await parent.innerText();
                const lines = text.split('\n');

                // Simple parsing (naive)
                const ratingMatch = text.match(/([0-9]\.[0-9])\s*\(([0-9,]+)\)/);
                const rating = ratingMatch ? ratingMatch[1] : null;
                const reviews = ratingMatch ? ratingMatch[2] : null;

                leads.push({
                    name: ariaLabel,
                    google_maps_url: url,
                    rating: rating || 0,
                    review_count: reviews ? parseInt(reviews.replace(/,/g, '')) : 0,
                    raw_text: text // For debugging
                });

                if (leads.length >= (targetCount || 10)) break;

            } catch (err) {
                console.error('Error parsing listing:', err.message);
            }
        }

        console.log(`[Playwright] Discovered ${leads.length} website-less leads.`);

    } catch (error) {
        console.error('[Playwright] Error in discovery:', error);
    } finally {
        await browser.close();
    }

    return leads;
}

async function scrapeReviews(leadUrl) {
    if (!leadUrl) return { reviews: [], details: {} };

    console.log(`[Playwright] Scraping details & reviews for ${leadUrl}`);
    const browser = await chromium.launch({ headless: HEADLESS_MODE });
    const context = await browser.newContext({ userAgent: USER_AGENT, locale: 'en-US' });
    const page = await context.newPage();

    let data = {
        reviews: [],
        details: {}
    };

    try {
        await page.goto(leadUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });

        // 1. Scrape Basic Details (Phone, Address) from the sidebar
        try {
            // Address usually starts with a map pin icon or is a button with specific aria-label
            // Using a generic strategy: look for text that starts with numbers/Address patterns or specific attributes
            // 'button[data-item-id="address"]' is extremely reliable if available
            const addressBtn = await page.$('button[data-item-id="address"]');
            if (addressBtn) data.details.address = await addressBtn.getAttribute('aria-label'); // "Address: 123 Main St"

            // Phone - Enhanced Extraction
            let phoneText = null;
            const phoneBtn = await page.$('button[data-item-id^="phone"]');
            if (phoneBtn) {
                const aria = await phoneBtn.getAttribute('aria-label');
                if (aria) phoneText = aria;
            }

            if (!phoneText) {
                // Fallback: Look for button with phone icon style or typical placement
                // Trying aria-label starting with Phone:
                const phoneBtn2 = await page.$('button[aria-label^="Phone:"]');
                if (phoneBtn2) {
                    phoneText = await phoneBtn2.getAttribute('aria-label');
                }
            }

            if (phoneText) {
                // Remove "Phone:" prefix and clean
                data.details.phone = phoneText.replace(/^Phone:\s*/i, '').trim();
            }

            // Email Extraction (Attempt)
            // 1. Look for mailto links
            const mailto = await page.$('a[href^="mailto:"]');
            if (mailto) {
                const href = await mailto.getAttribute('href');
                data.details.email = href.replace('mailto:', '');
            } else {
                if (!data.details.phone) {
                    // Deep fallback: Scan full text content for localized phone patterns if strictly needed
                    // But Google Maps usually hides it in the sidebar.
                    // Try getting text of all buttons to see if one looks like a phone
                    const buttons = await page.$$('button');
                    for (const btn of buttons) {
                        const txt = await btn.innerText();
                        // Basic Regex for US/India phone patterns
                        if (txt && /[\+]?[(]?[0-9]{3}[)]?[-\s\.]?[0-9]{3}[-\s\.]?[0-9]{4,6}/.test(txt)) {
                            // Ensure it's not the address
                            if (data.details.address && txt.includes(data.details.address)) continue;
                            data.details.phone = txt;
                            break;
                        }
                    }
                }
                const text = await page.content();
                const emailMatch = text.match(/([a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
                if (emailMatch) {
                    // Basic filtering to avoid junk emails like 'example@gmail.com' or helper addresses if obvious, 
                    // but for now take the first found.
                    if (!emailMatch[0].includes('sentry') && !emailMatch[0].includes('wix')) {
                        data.details.email = emailMatch[0];
                    }
                }
            }
        } catch (e) {
            console.log('Error scraping details:', e.message);
        }

        // 2. Click Reviews Tab
        // Button usually says "Reviews" or has aria-label "Reviews"
        const reviewsTab = await page.$('button[aria-label*="Reviews"]');
        if (reviewsTab) {
            await reviewsTab.click();
            await page.waitForTimeout(2000);

            // 3. Scroll Reviews
            // Container for reviews
            const reviewContainer = await page.$('div[class*="m6QErb"][class*="DxyBCb"]'); // Common obfuscated class for scrollable list
            // Fallback: finding the parent of the review items
            if (reviewContainer) {
                for (let i = 0; i < 3; i++) {
                    await page.evaluate(el => el.scrollTop = el.scrollHeight, reviewContainer);
                    await page.waitForTimeout(1000);
                }
            }

            // 4. Extract Review Text
            // Review text is usually in spans with specific classes or structure
            // Look for 'span[role="img"]' (stars) -> parent -> parent -> text
            const reviewElements = await page.$$('div[data-review-id]');

            for (const el of reviewElements) {
                // Expand "More" if exists
                const moreBtn = await el.$('button[aria-label="See more"]');
                if (moreBtn) await moreBtn.click().catch(() => { });

                const textEl = await el.$('span[data-expandable-section]'); // Often holds the text
                const text = textEl ? await textEl.innerText() : await el.innerText();

                // Extract stars
                const starEl = await el.$('span[role="img"]');
                const stars = starEl ? await starEl.getAttribute('aria-label') : "Unknown"; // "5 stars"

                if (text && text.length > 10) { // Filter short nonsense
                    data.reviews.push({ text: text.replace(/\n/g, ' '), stars });
                }
                if (data.reviews.length >= 10) break;
            }
        }

    } catch (error) {
        console.error('[Playwright] Error executing review scraping:', error);
    } finally {
        await browser.close();
    }

    return data;
}

// doubleCheck: Search google for business name and check if it has a real website
async function verifyValidation(businessName, location) {
    if (!businessName) return false;

    console.log(`[Playwright] Double checking if "${businessName}" really has no website...`);
    const browser = await chromium.launch({ headless: HEADLESS_MODE });
    try {
        const context = await browser.newContext({ userAgent: USER_AGENT, locale: 'en-US' });
        const page = await context.newPage();

        // Search query
        const query = `${businessName} ${location}`;
        await page.goto(`https://www.google.com/search?q=${encodeURIComponent(query)}`, { waitUntil: 'domcontentloaded' });

        // Check top 3 results
        const results = await page.$$('div.g'); // Standard Google result container

        for (let i = 0; i < Math.min(results.length, 3); i++) {
            const result = results[i];
            const link = await result.$('a');
            if (link) {
                const href = await link.getAttribute('href');
                if (href) {
                    // Filter out directories / social media
                    const isDirectory = href.includes('facebook.com') ||
                        href.includes('instagram.com') ||
                        href.includes('yelp.com') ||
                        href.includes('tripadvisor.com') ||
                        href.includes('mapquest.com') ||
                        href.includes('yellowpages.com') ||
                        href.includes('google.com');

                    if (!isDirectory) {
                        console.log(`[Playwright] Found potential website: ${href}`);
                        return false; // Found a real website, so validation Fails (Lead has website)
                    }
                }
            }
        }

        console.log(`[Playwright] Confirmed no obvious website found.`);
        return true; // Valid lead (No website found)

    } catch (e) {
        console.error('Error in double check:', e);
        return true; // Assume valid if check fails to avoid false negatives? Or false? Let's stay safe: true.
    } finally {
        await browser.close();
    }
}

async function verifyValidation(businessName, location) {
    if (!businessName) return false;
    const { checkWebsite } = require('./googleSearchService');
    // Double Check: Use Google Search to see if a website exists
    const hasWebsite = await checkWebsite(businessName, location);
    return !hasWebsite; // Valid if NO website
}

module.exports = { discoverBusinesses, scrapeReviews, verifyValidation };
