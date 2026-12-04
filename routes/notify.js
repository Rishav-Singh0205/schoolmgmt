const router = require('express').Router();
const Student = require('../models/Student');
const Fee = require('../models/Fee');
const protect = require('../middleware/auth');
const { adminOnly } = require('../middleware/roles');
const ah = require('../utils/asyncHandler');
const { sendWhatsApp, sleep } = require('../utils/whatsapp');

router.use(protect, adminOnly);

router.get('/status', (req, res) => res.json({ configured: !!(process.env.WA_TOKEN && process.env.WA_PHONE_ID) }));

// Single message
router.post('/send', ah(async (req, res) => {
  const { to, message } = req.body;
  if (!to || !message) return res.status(400).json({ message: 'Phone number and message are required' });
  await sendWhatsApp(to, message);
  res.json({ message: 'Sent' });
}));

// Bulk: audience = all | class | defaulters
router.post('/bulk', ah(async (req, res) => {
  const { audience, className, message } = req.body;
  if (!message) return res.status(400).json({ message: 'Write a message first' });
  const cur = process.env.CURRENCY || 'Rs.';
  const school = process.env.SCHOOL_NAME || 'School';

  const dues = {};
  (await Fee.aggregate([{ $group: { _id: '$student', due: { $sum: { $subtract: ['$due', '$paid'] } } } }]))
    .forEach(d => { dues[String(d._id)] = d.due; });

  const q = { status: 'Active' };
  if (audience === 'class') q.className = className;
  let students = await Student.find(q);
  if (audience === 'defaulters') students = students.filter(s => (dues[String(s._id)] || 0) > 0);
  students = students.filter(s => s.whatsapp || s.phone).slice(0, 200);

  let sent = 0; const errors = [];
  for (const s of students) {
    const text = message.replace(/\{name\}/g, s.name).replace(/\{class\}/g, s.className)
      .replace(/\{due\}/g, cur + (dues[String(s._id)] || 0)).replace(/\{school\}/g, school);
    try { await sendWhatsApp(s.whatsapp || s.phone, text); sent++; await sleep(250); }
    catch (e) { errors.push(`${s.name}: ${e.message}`); }
  }
  res.json({ total: students.length, sent, failed: errors.length, errors: errors.slice(0, 5) });
}));

module.exports = router;
