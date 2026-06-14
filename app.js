// Load environment variables
require("dotenv").config();

// Import dependencies
const express = require("express");
const axios = require("axios");

// Create an Express app
const app = express();

// Middleware to parse JSON bodies
app.use(express.json());

// Configuration
const port = process.env.PORT || 3000;
const verifyToken = process.env.VERIFY_TOKEN;
const whatsappAccessToken = process.env.WHATSAPP_ACCESS_TOKEN;
const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;

// ============================================================
// DEFAULT AUTO-REPLY MESSAGES
// ============================================================
// TODO: Replace these with your desired auto-reply messages
const DEFAULT_REPLY_MESSAGE_AR = `عميلنا العزيز،

نود إفادتكم بأن هذا الرقم مخصص لإرسال الرسائل التلقائية فقط، ولا يمكن استقبال أو الرد على الاستفسارات من خلاله.

للاستفسار عن حالة الصيانة أو أي من خدماتنا، يرجى التواصل مع الفرع الذي يتم فيه إصلاح جهازكم على أحد الأرقام التالية:

📍 فرع فرق: 71773700
📍 فرع نزوى: 99366236

نسعد بخدمتكم، وشكرًا لتواصلكم معنا.`; // Arabic reply
const DEFAULT_REPLY_MESSAGE_EN = `Dear Customer,

Please note that this number is designated for automated messages only and cannot receive or respond to inquiries.

For inquiries regarding your repair status or any of our services, please contact the branch where your device is being serviced using one of the following numbers:

📍 Firq Branch: 71773700
📍 Nizwa Branch: 99366236

We are pleased to serve you and thank you for contacting us.`; // English reply
// ============================================================

/**
 * Detect if text is Arabic or English based on character analysis.
 * Returns 'ar' if the text contains Arabic characters, otherwise 'en'.
 * @param {string} text - The text to analyze
 * @returns {'ar' | 'en'}
 */
function detectLanguage(text) {
  if (!text) return "en";

  // Match Arabic Unicode block characters (\u0600-\u06FF covers Arabic script)
  const arabicChars = (text.match(/[\u0600-\u06FF]/g) || []).length;
  const latinChars = (text.match(/[a-zA-Z]/g) || []).length;

  return arabicChars > latinChars ? "ar" : "en";
}

/**
 * Send a text message via WhatsApp Cloud API
 * @param {string} recipientPhone - The recipient's phone number (with country code)
 * @param {string} messageText - The message text to send
 */
async function sendWhatsAppMessage(recipientPhone, messageText) {
  const url = `https://graph.facebook.com/${process.env.WHATSAPP_API_VERSION}/${phoneNumberId}/messages`;

  try {
    const response = await axios.post(
      url,
      {
        messaging_product: "whatsapp",
        to: recipientPhone,
        type: "text",
        text: { body: messageText },
      },
      {
        headers: {
          Authorization: `Bearer ${whatsappAccessToken}`,
          "Content-Type": "application/json",
        },
      },
    );

    console.log(`✅ Reply sent to ${recipientPhone}:`, response.data);
    return response.data;
  } catch (error) {
    console.error(
      `❌ Failed to send reply to ${recipientPhone}:`,
      error.response?.data || error.message,
    );
    throw error;
  }
}

// Webhook verification (GET)
app.get("/", (req, res) => {
  const {
    "hub.mode": mode,
    "hub.challenge": challenge,
    "hub.verify_token": token,
  } = req.query;

  if (mode === "subscribe" && token === verifyToken) {
    console.log("WEBHOOK VERIFIED");
    res.status(200).send(challenge);
  } else {
    res.status(403).end();
  }
});

// Webhook handler (POST) — receives messages and sends auto-reply
app.post("/", async (req, res) => {
  const timestamp = new Date().toISOString().replace("T", " ").slice(0, 19);
  console.log(`\n\nWebhook received ${timestamp}\n`);
  console.log(JSON.stringify(req.body, null, 2));

  // Respond immediately to WhatsApp (must respond within 20 seconds)
  res.status(200).end();

  try {
    const entry = req.body?.entry;
    if (!entry || !entry.length) return;

    for (const entryItem of entry) {
      const changes = entryItem.changes;
      if (!changes || !changes.length) continue;

      for (const change of changes) {
        const value = change.value;
        if (!value || !value.messages || !value.messages.length) continue;

        for (const message of value.messages) {
          // Only reply to actual user messages (not status updates)
          // Skip messages that are not from a user (e.g., system messages)
          if (message.from) {
            const senderPhone = message.from;
            const messageType = message.type;
            const messageBody =
              message.text?.body || `[${messageType} message]`;

            // Detect language from message text
            const language = detectLanguage(message.text?.body);
            const replyMessage =
              language === "ar"
                ? DEFAULT_REPLY_MESSAGE_AR
                : DEFAULT_REPLY_MESSAGE_EN;

            console.log(
              `📩 Message from ${senderPhone} (${messageType}) [${language}]: ${messageBody}`,
            );

            // Send the language-appropriate auto-reply
            await sendWhatsAppMessage(senderPhone, replyMessage);
          }
        }
      }
    }
  } catch (error) {
    console.error("Error processing webhook:", error.message);
  }
});

// Start the server
app.listen(port, () => {
  console.log(`\nListening on port ${port}\n`);
});
