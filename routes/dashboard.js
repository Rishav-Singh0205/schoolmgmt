const router = require('express').Router();
const Student = require('../models/Student');
const Fee = require('../models/Fee');
const Exam = require('../models/Exam');
const protect = require('../middleware/auth');
const { adminOnly } = require('../middleware/roles');
const ah = require('../utils/asyncHandler');

router.use(protect, adminOnly);

router.get('/', ah(async (req, res) => {
  const [total, active, exams] = await Promise.all([
    Student.countDocuments(), Student.countDocuments({ status: 'Active' }), Exam.countDocuments()
  ]);

  const byMonth = await Fee.aggregate([
    { $unwind: '$payments' },
    { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$payments.date' } }, total: { $sum: '$payments.amount' } } }
  ]);
  const map = {}; byMonth.forEach(m => { map[m._id] = m.total; });
  const months = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    months.push({ month: key, label: d.toLocaleString('en', { month: 'short' }), total: map[key] || 0 });
  }

  const sums = await Fee.aggregate([{ $group: { _id: null, due: { $sum: '$due' }, paid: { $sum: '$paid' } } }]);
  const classes = await Student.aggregate([{ $match: { status: 'Active' } }, { $group: { _id: '$className', count: { $sum: 1 } } }, { $sort: { _id: 1 } }]);

  const recentFees = await Fee.find({ 'payments.0': { $exists: true } }).sort({ updatedAt: -1 }).limit(6).populate('student', 'name');
  const recent = [];
  recentFees.forEach(f => f.payments.slice(-1).forEach(p => recent.push({ receiptNo: p.receiptNo, amount: p.amount, date: p.date, student: f.student?.name || 'Deleted' })));

  res.json({
    totalStudents: total, activeStudents: active, exams,
    collectedThisMonth: months[5].total,
    pending: sums[0] ? sums[0].due - sums[0].paid : 0,
    months, classes, recent
  });
}));

module.exports = router;
