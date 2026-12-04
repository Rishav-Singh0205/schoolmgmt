const axios = require('axios');

function normalize(to) {
  let n = String(to || '').replace(/\D/g, '').replace(/^0+/, '');
  if (!n) throw new Error('No phone number');
  if (n.length <= 10) n = (process.env.COUNTRY_CODE || '91') + n;
  return n;
}

async function sendWhatsApp(to, text) {
  if (!process.env.WA_TOKEN || !process.env.WA_PHONE_ID) {
    throw new Error('WhatsApp API not configured. Set WA_TOKEN and WA_PHONE_ID in backend/.env');
  }
  try {
    await axios.post(
      `https://graph.facebook.com/v20.0/${process.env.WA_PHONE_ID}/messages`,
      { messaging_product: 'whatsapp', to: normalize(to), type: 'text', text: { body: text, preview_url: false } },
      { headers: { Authorization: `Bearer ${process.env.WA_TOKEN}` } }
    );
    return true;
  } catch (e) {
    throw new Error(e.response?.data?.error?.message || e.message);
  }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
module.exports = { sendWhatsApp, sleep };
