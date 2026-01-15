const mysql = require('mysql2/promise');
require('dotenv').config({ path: '../.env' }); // Load from root .env

const pool = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || 'sql123',
    database: process.env.DB_NAME || 'outreach_system',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

async function query(sql, params) {
    const [results, ] = await pool.execute(sql, params);
    return results;
}

module.exports = { pool, query };
