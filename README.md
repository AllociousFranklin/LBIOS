# LBIOS - Local Business Intelligence Outreach System

A powerful **Lead & Content Generator** designed to find verify, and generate high-converting outreach content for local businesses.

LBIOS pivots away from spammy automation to **High-Quality, Verified Manual Outreach**. It gives you the "Silver Platter" lead: verified to have no website, analyzed by AI, and served with a ready-to-copy WhatsApp pitch.

---

## 🚀 Key Features

*   **Verified "Website-Less" Leads**: Not just a Maps scrape. LBIOS performs a "Double Check" Google Search to ensure the business truly has no online presence (filtering out FaceBook pages or Directory listings).
*   **AI "Digital Presence" Engine**: Powered by Gemini 2.5 Flash. Generates pitches that focus on "Online Visibility" and "Digital Dominance" rather than just selling a website.
*   **Smart Dashboard**: 
    *   **Live Feed**: See verified leads instantly.
    *   **Filters**: Focus on "Last 7 Days" or "Not Sent" leads.
    *   **Click-to-Chat**: One click opens WhatsApp Web with the message pre-filled.
    *   **Tracking**: Toggle "Mark Sent" to keep your pipeline clean.
*   **Custom Niches**: Search for specialized businesses like "Yoga Studio", "Pet Groomer", or "Solar Installer" using the "Others" option.

---

## 🛠️ Installation & Setup

### prerequisites
*   **Node.js**: Installed.
*   **MySQL**: Running locally.
*   **Google Gemini API Key**: In `.env`.

### 1. Database Setup
Ensure your MySQL database is ready.
```bash
mysql -u root -p < database/schema.sql
```

### 2. Environment Variables
Create a `.env` file in the root:
```env
GEMINI_API_KEY=your_key_here
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_password
DB_NAME=outreach_system
```

### 3. Start the System
You can use the provided `start.bat` (Windows) or run manual commands:

**Terminal 1: Backend API**
```bash
cd backend
npm start
```

**Terminal 2: Worker Engine (The Miner)**
```bash
cd backend
npm run worker
```

**Terminal 3: Frontend Dashboard**
```bash
cd frontend
npm run dev
```
*Access Dashboard at: `http://localhost:5173`*

---

## 📖 User Workflow

1.  **Launch**: Go to `New Campaign` -> Enter Niche (e.g., "Mechanic") & City (e.g., "Austin").
2.  **Mine**: The Worker finds leads, verifies "No Website", and runs AI analysis.
3.  **Review**: Go to `Leads Dashboard`. Filter by "Not Sent".
4.  **Engage**:
    *   Read the AI-generated WhatsApp pitch.
    *   Click **🚀 Open WhatsApp Chat**.
    *   Send the message.
5.  **Track**: Flip the toggle on the card to **"Sent"**. The card dims, and you move to the next one.

---

## 🏗️ Architecture
*   **Discovery**: Playwright (Google Maps Scraper).
*   **Validation**: Google Search (Verifies Website Status).
*   **Intelligence**: Gemini 2.5 Flash (Review Analysis + Pitch Generation).
*   **Storage**: MySQL (Leads, Drafts, Tracking).

---

## License
Private Property of Quroix Labs.
