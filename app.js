// Load environment variables
require('dotenv').config();

// Import dependencies
const express = require('express');
const axios = require('axios');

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
// DEFAULT AUTO-REPLY MESSAGE
// ============================================================
// TODO: Replace this with your desired auto-reply message
const DEFAULT_REPLY_MESSAGE = `YOUR DEFAULT MESSAGE HERE`;
// ============================================================

/**
 * Send a text message via WhatsApp Cloud API
 * @param {string} recipientPhone - The recipient's phone number (with country code)
 * @param {string} messageText - The message text to send
 */
async function sendWhatsAppMessage(recipientPhone, messageText) {
  const url = `https://graph.facebook.com/${process.env.WHATSAPP_API_VERSION}/messages`;

  try {
    const response = await axios.post(
      url,
      {
        messaging_product: 'whatsapp',
        to: recipientPhone,
        type: 'text',
        text: { body: messageText },
      },
      {
        headers: {
          Authorization: `Bearer ${whatsappAccessToken}`,
          'Content-Type': 'application/json',
        },
      }
    );

    console.log(`✅ Reply sent to ${recipientPhone}:`, response.data);
    return response.data;
  } catch (error) {
    console.error(
      `❌ Failed to send reply to ${recipientPhone}:`,
      error.response?.data || error.message
    );
    throw error;
  }
}

// Webhook verification (GET)
app.get('/', (req, res) => {
  const {
    'hub.mode': mode,
    'hub.challenge': challenge,
    'hub.verify_token': token,
  } = req.query;

  if (mode === 'subscribe' && token === verifyToken) {
    console.log('WEBHOOK VERIFIED');
    res.status(200).send(challenge);
  } else {
    res.status(403).end();
  }
});

// Webhook handler (POST) — receives messages and sends auto-reply
app.post('/', async (req, res) => {
  const timestamp = new Date().toISOString().replace('T', ' ').slice(0, 19);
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
              message.text?.body ||
              `[${messageType} message]`;

            console.log(
              `📩 Message from ${senderPhone} (${messageType}): ${messageBody}`
            );

            // Send the default auto-reply
            await sendWhatsAppMessage(senderPhone, DEFAULT_REPLY_MESSAGE);
          }
        }
      }
    }
  } catch (error) {
    console.error('Error processing webhook:', error.message);
  }
});

// Start the server
app.listen(port, () => {
  console.log(`\nListening on port ${port}\n`);
});