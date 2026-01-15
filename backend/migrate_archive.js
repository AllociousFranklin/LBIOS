const { query } = require('./db');

async function migrate() {
    try {
        console.log('Migrating Database: Adding is_archived to leads...');
        await query("ALTER TABLE leads ADD COLUMN is_archived BOOLEAN DEFAULT 0");
        console.log('Migration Complete.');
        process.exit(0);
    } catch (error) {
        if (error.code === 'ER_DUP_FIELDNAME') {
            console.log('Column already exists.');
            process.exit(0);
        }
        console.error(error);
        process.exit(1);
    }
}

migrate();
