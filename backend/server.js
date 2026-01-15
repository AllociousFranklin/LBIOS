const express = require('express');
const cors = require('cors');
const { query } = require('./db');
require('dotenv').config({ path: '../.env' });

const app = express();
app.use(cors());
app.use(express.json());

const PORT = 3000;

// Create Campaign
app.post('/campaign/create', async (req, res) => {
    try {
        const { location, business_type, target_count } = req.body;

        const result = await query(
            'INSERT INTO campaigns (location, business_type, target_count) VALUES (?, ?, ?)',
            [location, business_type, target_count || 50]
        );

        const campaignId = result.insertId;

        // Enqueue initial discovery job
        await query(
            'INSERT INTO jobs (type, payload) VALUES (?, ?)',
            ['DISCOVER_BUSINESSES', JSON.stringify({ campaignId, location, business_type })]
        );

        res.json({ success: true, campaignId, message: 'Campaign created and discovery job enqueued' });
    } catch (error) {
        console.error('Error creating campaign:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Get Campaign Status
app.get('/campaign/:id/status', async (req, res) => {
    try {
        const [campaign] = await query('SELECT * FROM campaigns WHERE id = ?', [req.params.id]);
        if (!campaign) return res.status(404).json({ error: 'Campaign not found' });

        const jobs = await query('SELECT status, count(*) as count FROM jobs WHERE JSON_EXTRACT(payload, "$.campaignId") = ? GROUP BY status', [req.params.id]); // Simplified job tracking

        res.json({ campaign, jobs });
    } catch (error) {
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Get Leads
app.get('/leads/:campaign_id', async (req, res) => {
    try {
        const leads = await query('SELECT * FROM leads WHERE campaign_id = ?', [req.params.campaign_id]);
        res.json(leads);
    } catch (error) {
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Get Replies
app.get('/replies/:campaign_id', async (req, res) => {
    try {
        const replies = await query(
            'SELECT r.*, l.name, l.email FROM replies r JOIN leads l ON r.lead_id = l.id WHERE l.campaign_id = ?',
            [req.params.campaign_id]
        );
        res.json(replies);
    } catch (error) {
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Get Verified Drafts (Ready for Outreach) - Exclude Archived
app.get('/drafts/verified', async (req, res) => {
    try {
        const drafts = await query(
            `SELECT l.id, l.name, l.phone, l.address, l.google_maps_url, l.contacted, l.created_at,
                    d.subject, d.body as email_body, d.whatsapp_body 
             FROM leads l 
             JOIN email_drafts d ON l.id = d.lead_id 
             WHERE l.is_archived = 0
             ORDER BY d.generated_at DESC LIMIT 500`
        );
        res.json(drafts);
    } catch (error) {
        console.error('Error fetching drafts:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Archive Lead (Discard)
app.post('/leads/:id/archive', async (req, res) => {
    try {
        await query('UPDATE leads SET is_archived = 1 WHERE id = ?', [req.params.id]);
        res.json({ success: true });
    } catch (error) {
        console.error('Error monitoring lead:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Toggle Lead Contacted Status
app.post('/leads/:id/toggle-contacted', async (req, res) => {
    try {
        const { contacted } = req.body;
        await query('UPDATE leads SET contacted = ? WHERE id = ?', [contacted, req.params.id]);
        res.json({ success: true });
    } catch (error) {
        console.error('Error updating status:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

app.listen(PORT, () => {
    console.log(`Backend API running on http://localhost:${PORT}`);
});
