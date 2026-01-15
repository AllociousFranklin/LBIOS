const { query } = require('./db');

async function checkPhone() {
    try {
        console.log('Checking recent leads for phone numbers...');
        const leads = await query('SELECT id, name, phone, google_maps_url FROM leads ORDER BY id DESC LIMIT 5');
        console.log(JSON.stringify(leads, null, 2));
        process.exit(0);
    } catch (error) {
        console.error(error);
        process.exit(1);
    }
}

checkPhone();
