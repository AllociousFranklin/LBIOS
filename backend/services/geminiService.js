const { GoogleGenerativeAI } = require('@google/generative-ai');
require('dotenv').config({ path: '../.env' }); // Assuming running from backend/ directory

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

async function safeJsonParse(text) {
    try {
        // 1. Try cleaning markdown
        const clean = text.replace(/```json/g, '').replace(/```/g, '').trim();
        return JSON.parse(clean);
    } catch (e1) {
        try {
            // 2. Try extracting JSON object { ... }
            const match = text.match(/\{[\s\S]*\}/);
            if (match) return JSON.parse(match[0]);
        } catch (e2) {
            console.error('JSON Parse Error:', e1.message);
            return null;
        }
    }
    return null;
}

async function analyzeReviews(reviews) {
    if (!reviews || reviews.length === 0) return { compliments: [], complaints: [], popular_services: [], pain_points: [] };

    const prompt = `
    Analyze the following customer reviews for a local business. 
    Reviews: ${JSON.stringify(reviews.map(r => r.text).slice(0, 15))}
    
    Extract the following in strict JSON format:
    {
        "compliments": ["list of 3 key strengths"],
        "complaints": ["list of 3 key weaknesses"],
        "popular_services": ["list of services mentioned"],
        "pain_points": ["specific problems customers face"]
    }
    `;

    try {
        const result = await model.generateContent(prompt);
        const response = await result.response;
        return await safeJsonParse(response.text()) || { compliments: [], complaints: [], popular_services: [], pain_points: [] };
    } catch (error) {
        console.error('Gemini Analysis Error:', error);
        return { compliments: [], complaints: [], popular_services: [], pain_points: [] };
    }
}

async function determinePersonality(reviews, analysis) {
    const prompt = `
    Based on these reviews and analysis, determine the business personality and likely income level.
    Analysis: ${JSON.stringify(analysis)}
    Reviews Sample: ${JSON.stringify(reviews.slice(0, 3))}
    
    Return JSON:
    {
        "tone": "Formal/Casual/Friendly/Luxury",
        "brand_style": "Modern/Traditional/Family-owned",
        "customer_type": "Budget/Premium/Local",
        "income_likelihood": "Low/Medium/High"
    }
    `;

    try {
        const result = await model.generateContent(prompt);
        const response = await result.response;
        return await safeJsonParse(response.text()) || { tone: "Unknown", income_likelihood: "Unknown" };
    } catch (error) {
        console.error('Gemini Personality Error:', error);
        return { tone: "Unknown", income_likelihood: "Unknown" };
    }
}

async function generateEmail(lead, intelligence, personality) {
    const prompt = `
    Write a high-converting WhatsApp/SMS message for this business owner.
    
    Business Name: ${lead.name}
    Business Type: ${lead.business_type || 'Local Business'}
    City: ${lead.location || 'Your City'}
    
    Context:
    - They have NO Digital Presence (No Website).
    - Best features from reviews: ${intelligence.compliments.join(', ')}
    - Their Vibe: ${personality.brand_style}
    
    Goal: Get them to reply.
    
    Guidelines:
    - DO NOT use the word "Website".
    - DO NOT use placeholders like "[Name]", "[City]", or "[Agent's Name]". 
    - Use the actual Business Name or just say "Hey there" or "Hi team" if the name is generic.
    - Use terms like "Digital Presence", "Online Visibility", "Local Dominance".
    - Tone: Casual, professional, and direct. Like a local expert, not a bot.
    - Length: Short enough for WhatsApp (4-6 sentences max), but structured like a mini-pitch.
    
    Structure:
    1. Hook: "Hey ${lead.name} team," or "Hi there," + Mention a specific compliment from their reviews.
    2. The Problem: "Noticed you're building a great reputation but have zero digital presence to capture all that demand."
    3. The Solution: "We help local [Niche] businesses like yours fix visibility and automate growth."
    4. CTA: "Open to a quick chat this week?"
    
    Return JSON:
    {
        "subject": "WhatsApp Pitch",
        "body": "IGNORE_THIS_FIELD",
        "whatsapp_message": "The full message following the structure above."
    }
    `;

    try {
        const result = await model.generateContent(prompt);
        const response = await result.response;
        return await safeJsonParse(response.text()) || { subject: "Partnership Opportunity", body: "Hello..." };
    } catch (error) {
        console.error('Gemini Email Gen Error:', error);
        return { subject: "Error Generating", body: "Error" };
    }
}

async function classifyReply(emailBody) {
    const prompt = `
    Classify this email reply:
    "${emailBody}"
    
    Categories: "Interested", "Not Interested", "Busy", "Unknown"
    Return JSON: { "category": "..." }
    `;
    try {
        const result = await model.generateContent(prompt);
        const response = await result.response;
        const json = await safeJsonParse(response.text());
        return json ? json.category : "Unknown";
    } catch (error) {
        return "Unknown";
    }
}

module.exports = { analyzeReviews, determinePersonality, generateEmail, classifyReply };
