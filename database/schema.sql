CREATE DATABASE IF NOT EXISTS outreach_system;
USE outreach_system;

CREATE TABLE IF NOT EXISTS campaigns (
    id INT AUTO_INCREMENT PRIMARY KEY,
    location VARCHAR(255) NOT NULL,
    business_type VARCHAR(255) NOT NULL,
    target_count INT DEFAULT 50,
    status ENUM('active', 'completed', 'paused') DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS leads (
    id INT AUTO_INCREMENT PRIMARY KEY,
    campaign_id INT,
    name VARCHAR(255),
    phone VARCHAR(50),
    address TEXT,
    justdial_url TEXT,
    google_maps_url TEXT,
    website VARCHAR(255) DEFAULT NULL,
    email VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (campaign_id) REFERENCES campaigns(id)
);

CREATE TABLE IF NOT EXISTS digital_activity (
    lead_id INT PRIMARY KEY,
    rating DECIMAL(3, 2),
    review_count INT,
    last_review_date DATE,
    social_links TEXT,
    activity_score INT,
    FOREIGN KEY (lead_id) REFERENCES leads(id)
);

CREATE TABLE IF NOT EXISTS review_intelligence (
    lead_id INT PRIMARY KEY,
    compliments TEXT,
    complaints TEXT,
    popular_services TEXT,
    customer_pain_points TEXT,
    FOREIGN KEY (lead_id) REFERENCES leads(id)
);

CREATE TABLE IF NOT EXISTS business_profile (
    lead_id INT PRIMARY KEY,
    tone VARCHAR(100),
    brand_style VARCHAR(100),
    customer_type VARCHAR(100),
    income_likelihood VARCHAR(50),
    FOREIGN KEY (lead_id) REFERENCES leads(id)
);

CREATE TABLE IF NOT EXISTS email_drafts (
    lead_id INT PRIMARY KEY,
    subject VARCHAR(255),
    body TEXT,
    quality_score INT,
    generated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (lead_id) REFERENCES leads(id)
);

CREATE TABLE IF NOT EXISTS email_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    lead_id INT,
    status VARCHAR(50),
    message_id VARCHAR(255),
    sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (lead_id) REFERENCES leads(id)
);

CREATE TABLE IF NOT EXISTS replies (
    id INT AUTO_INCREMENT PRIMARY KEY,
    lead_id INT,
    reply_type VARCHAR(50),
    budget_signal VARCHAR(50),
    received_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (lead_id) REFERENCES leads(id)
);

CREATE TABLE IF NOT EXISTS jobs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    type VARCHAR(50) NOT NULL,
    payload JSON,
    status ENUM('pending', 'processing', 'completed', 'failed') DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);
