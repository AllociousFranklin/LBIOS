const { chromium } = require('playwright');

const HEADLESS_MODE = true; // Typically we want this headless
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

async function findSocialEmail(businessName, city) {
    if (!businessName) return null;

    console.log(`[SocialScraper] Searching email for: ${businessName} in ${city}`);
    const browser = await chromium.launch({ headless: HEADLESS_MODE });
    const context = await browser.newContext({ userAgent: USER_AGENT });
    const page = await context.newPage();

    let foundEmail = null;

    try {
        // 1. Search Google for "Business Name City facebook"
        // Adding 'email' to query helps surface text snippets
        const query = `${businessName} ${city} facebook instagram email`;
        await page.goto(`https://www.google.com/search?q=${encodeURIComponent(query)}`, { waitUntil: 'domcontentloaded' });

        // 2. Scan search results for email patterns
        // Search result snippets are usually in spans or divs with specific classes, 
        // but reading the whole body text is robust enough for specific patterns.
        const bodyText = await page.innerText('body');

        const emailMatch = bodyText.match(/([a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);

        if (emailMatch && !emailMatch[0].includes('sentry') && !emailMatch[0].includes('wix') && !emailMatch[0].includes('domain')) {
            console.log(`[SocialScraper] Found email in search results: ${emailMatch[0]}`);
            foundEmail = emailMatch[0];
        }

        // 3. If not found, try clicking the first Facebook Link
        if (!foundEmail) {
            const fbLink = await page.$('a[href*="facebook.com/"]');
            if (fbLink) {
                const fbUrl = await fbLink.getAttribute('href');
                console.log(`[SocialScraper] Checking Facebook: ${fbUrl}`);
                // Note: Facebook scraping is notoriously hard due to login walls.
                // We rely on the public 'About' preview or search snippet first.
                // Navigating there often triggers a login wall.
                // STRATEGY: Do not navigate. Rely on Google Snippet.
                // Alternative: Search specifically for "instagram"
            }
        }

    } catch (error) {
        console.error(`[SocialScraper] Error: ${error.message}`);
    } finally {
        await browser.close();
    }

    return foundEmail;
}

module.exports = { findSocialEmail };
