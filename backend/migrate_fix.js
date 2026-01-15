const mysql = require('mysql2/promise');
require('dotenv').config({ path: '../.env' });

async function migrate() {
    console.log('Applying migrations...');
    const connection = await mysql.createConnection({
        host: process.env.DB_HOST || 'localhost',
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASSWORD || 'sql123',
        database: process.env.DB_NAME || 'outreach_system',
    });

    try {
        await connection.query('ALTER TABLE leads ADD COLUMN rating DECIMAL(3, 2)');
        console.log('Added rating to leads');
    } catch (e) { console.log('rating col exists or error:', e.message); }

    try {
        await connection.query('ALTER TABLE leads ADD COLUMN review_count INT');
        console.log('Added review_count to leads');
    } catch (e) { console.log('review_count col exists or error:', e.message); }

    await connection.end();
}

migrate();
