const nodemailer = require('nodemailer');
require('dotenv').config({ path: '../.env' }); // Assuming running from backend/ directory

const transporter = nodemailer.createTransport({
    host: process.env.EMAIL_HOST || 'smtp.gmail.com',
    port: process.env.EMAIL_PORT || 587,
    secure: false, // true for 465, false for other ports
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});

async function sendEmail(to, subject, html) {
    console.log(`[Email] Sending to ${to}...`);
    try {
        const info = await transporter.sendMail({
            from: process.env.EMAIL_USER, // sender address
            to: to, // list of receivers
            subject: subject, // Subject line
            html: html, // html body
            text: html.replace(/<[^>]*>?/gm, '') // plain text fallback
        });

        console.log(`[Email] Sent: ${info.messageId}`);
        return { success: true, messageId: info.messageId };
    } catch (error) {
        console.error('[Email] Error sending:', error);
        return { success: false, error: error.message };
    }
}

module.exports = { sendEmail };
