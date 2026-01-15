const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: '../.env' });

async function initDb() {
    console.log('Initializing Database...');

    const connectionConfig = {
        host: process.env.DB_HOST || 'localhost',
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASSWORD || 'sql123',
        multipleStatements: true // Important for running schema.sql
    };

    let connection;
    try {
        // Connect without database selected first
        connection = await mysql.createConnection(connectionConfig);
        console.log('Connected to MySQL server.');

        // Read schema file
        const schemaPath = path.join(__dirname, '../database/schema.sql');
        const schemaSql = fs.readFileSync(schemaPath, 'utf8');

        console.log('Executing schema.sql...');
        await connection.query(schemaSql);

        console.log('Database `outreach_system` created and tables initialized successfully.');

    } catch (error) {
        console.error('Error initializing database:', error);
    } finally {
        if (connection) await connection.end();
    }
}

initDb();
