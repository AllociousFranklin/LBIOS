const { query } = require('./db');

async function checkDrafts() {
    try {
        console.log('Fetching latest email drafts...');
        const drafts = await query('SELECT lead_id, subject, whatsapp_body FROM email_drafts ORDER BY lead_id DESC LIMIT 3');

        console.log('\n--- Generated Content ---');
        drafts.forEach(d => {
            console.log(`\nLead ID: ${d.lead_id}`);
            console.log(`Subject: ${d.subject}`);
            console.log(`WhatsApp: ${d.whatsapp_body}`);
            console.log('-------------------------');
        });

        process.exit(0);
    } catch (error) {
        console.error('Error:', error);
        process.exit(1);
    }
}

checkDrafts();
