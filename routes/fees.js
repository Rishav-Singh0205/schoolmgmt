const router = require('express').Router();
const Fee = require('../models/Fee');
const Student = require('../models/Student');
const protect = require('../middleware/auth');
const { adminOnly } = require('../middleware/roles');
const ah = require('../utils/asyncHandler');
const { sendWhatsApp } = require('../utils/whatsapp');

router.use(protect, adminOnly);
const cur = () => process.env.CURRENCY || 'Rs.';

// List fees (optional ?month=YYYY-MM)
router.get('/', ah(async (req, res) => {
  const q = req.query.month ? { month: req.query.month } : {};
  const fees = await Fee.find(q).populate('student', 'name admissionNo className section whatsapp phone').sort({ createdAt: -1 });
  res.json(fees.filter(f => f.student)); // skip orphaned records
}));

// Generate monthly tuition fee for all active students
router.post('/generate', ah(async (req, res) => {
  const { month } = req.body;
  if (!/^\d{4}-\d{2}$/.test(month || '')) return res.status(400).json({ message: 'Pick a valid month' });
  const have = new Set((await Fee.find({ month, title: 'Tuition fee' }).select('student')).map(f => String(f.student)));
  const students = await Student.find({ status: 'Active', monthlyFee: { $gt: 0 } });
  const docs = students.filter(s => !have.has(String(s._id))).map(s => ({ student: s._id, month, title: 'Tuition fee', due: s.monthlyFee }));
  if (docs.length) await Fee.insertMany(docs);
  res.json({ created: docs.length });
}));

// Add a custom fee (admission, exam, transport ...)
router.post('/', ah(async (req, res) => {
  const { student, month, title, due } = req.body;
  if (!student || !month || !(Number(due) > 0)) return res.status(400).json({ message: 'Student, month and amount are required' });
  res.status(201).json(await Fee.create({ student, month, title: title || 'Custom fee', due: Number(due) }));
}));

// Collect payment
router.post('/:id/pay', ah(async (req, res) => {
  const fee = await Fee.findById(req.params.id).populate('student');
  if (!fee) return res.status(404).json({ message: 'Fee record not found' });
  const amount = Number(req.body.amount);
  const balance = fee.due - fee.paid;
  if (!(amount > 0)) return res.status(400).json({ message: 'Enter a valid amount' });
  if (amount > balance) return res.status(400).json({ message: `Amount is more than the balance (${balance})` });

  const receiptNo = 'RC' + new Date().toISOString().slice(2, 10).replace(/-/g, '') + Math.floor(1000 + Math.random() * 9000);
  fee.payments.push({ amount, mode: req.body.mode || 'Cash', receiptNo });
  fee.paid += amount;
  await fee.save();

  const s = fee.student;
  const receipt = {
    receiptNo, amount, mode: req.body.mode || 'Cash', date: new Date().toISOString().slice(0, 10),
    month: fee.month, title: fee.title, balance: fee.due - fee.paid,
    student: s.name, admissionNo: s.admissionNo, className: s.className, section: s.section, notified: false
  };
  if (req.body.notify) {
    const msg = `Dear Parent, we received ${cur()}${amount} for ${s.name} (${fee.title}, ${fee.month}). Receipt: ${receiptNo}. Balance: ${cur()}${receipt.balance}. Thank you. - ${process.env.SCHOOL_NAME || 'School'}`;
    try { await sendWhatsApp(s.whatsapp || s.phone, msg); receipt.notified = true; }
    catch (e) { receipt.notifyError = e.message; }
  }
  res.json({ fee, receipt });
}));

// Delete a fee record
router.delete('/:id', ah(async (req, res) => {
  const f = await Fee.findByIdAndDelete(req.params.id);
  if (!f) return res.status(404).json({ message: 'Fee record not found' });
  res.json({ message: 'Fee record deleted' });
}));

module.exports = router;
