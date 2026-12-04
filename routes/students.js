const router = require('express').Router();
const Student = require('../models/Student');
const Fee = require('../models/Fee');
const Result = require('../models/Result');
const protect = require('../middleware/auth');
const { adminOnly } = require('../middleware/roles');
const ah = require('../utils/asyncHandler');

router.use(protect, adminOnly);

const today = () => new Date().toISOString().slice(0, 10);
async function nextAdmissionNo() {
  const last = await Student.findOne().sort({ createdAt: -1 });
  let n = last ? parseInt(String(last.admissionNo).split('-').pop(), 10) + 1 : 1;
  if (isNaN(n)) n = (await Student.countDocuments()) + 1;
  return `ADM-${new Date().getFullYear()}-${String(n).padStart(4, '0')}`;
}
const clean = b => { const { _id, admissionNo, createdAt, updatedAt, __v, ...rest } = b; return rest; };

// List with search / filters
router.get('/', ah(async (req, res) => {
  const { search, className, status } = req.query;
  const q = {};
  if (className) q.className = className;
  if (status) q.status = status;
  if (search) {
    const r = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    q.$or = [{ name: r }, { admissionNo: r }, { phone: r }, { whatsapp: r }, { fatherName: r }];
  }
  res.json(await Student.find(q).sort({ className: 1, rollNo: 1, name: 1 }));
}));

// Student profile with fees + results
router.get('/:id', ah(async (req, res) => {
  const student = await Student.findById(req.params.id);
  if (!student) return res.status(404).json({ message: 'Student not found' });
  const fees = await Fee.find({ student: student._id }).sort({ month: -1 });
  const results = await Result.find({ student: student._id }).populate('exam', 'name');
  res.json({ student, fees, results });
}));

// Create
router.post('/', ah(async (req, res) => {
  const s = await Student.create({ ...clean(req.body), admissionNo: await nextAdmissionNo(), admissionDate: req.body.admissionDate || today() });
  res.status(201).json(s);
}));

// Update
router.put('/:id', ah(async (req, res) => {
  const s = await Student.findByIdAndUpdate(req.params.id, clean(req.body), { new: true, runValidators: true });
  if (!s) return res.status(404).json({ message: 'Student not found' });
  res.json(s);
}));

// Delete (also removes fees and results)
router.delete('/:id', ah(async (req, res) => {
  const s = await Student.findByIdAndDelete(req.params.id);
  if (!s) return res.status(404).json({ message: 'Student not found' });
  await Fee.deleteMany({ student: s._id });
  await Result.deleteMany({ student: s._id });
  res.json({ message: 'Student deleted' });
}));

module.exports = router;
