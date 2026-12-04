const router = require('express').Router();
const Admin = require('../models/Admin');
const protect = require('../middleware/auth');
const { adminOnly } = require('../middleware/roles');
const ah = require('../utils/asyncHandler');

router.use(protect, adminOnly);

const toList = v => (Array.isArray(v) ? v : String(v || '').split(',')).map(s => String(s).trim()).filter(Boolean);

router.get('/', ah(async (req, res) => {
  res.json(await Admin.find({ role: 'teacher' }).select('-password').sort({ name: 1 }));
}));

router.post('/', ah(async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password || password.length < 6)
    return res.status(400).json({ message: 'Name, email and a password of at least 6 characters are required' });
  if (await Admin.findOne({ email: email.toLowerCase().trim() }))
    return res.status(400).json({ message: 'This email is already registered' });
  const t = await Admin.create({
    name, email, password, role: 'teacher',
    assignedClasses: toList(req.body.assignedClasses), subjects: toList(req.body.subjects)
  });
  const { password: _p, ...safe } = t.toObject();
  res.status(201).json(safe);
}));

router.put('/:id', ah(async (req, res) => {
  const t = await Admin.findOne({ _id: req.params.id, role: 'teacher' });
  if (!t) return res.status(404).json({ message: 'Teacher not found' });
  if (req.body.name) t.name = req.body.name;
  if (req.body.email && req.body.email.toLowerCase().trim() !== t.email) {
    if (await Admin.findOne({ email: req.body.email.toLowerCase().trim() }))
      return res.status(400).json({ message: 'This email is already registered' });
    t.email = req.body.email;
  }
  if (req.body.password) {
    if (req.body.password.length < 6) return res.status(400).json({ message: 'Password must be at least 6 characters' });
    t.password = req.body.password;
  }
  t.assignedClasses = toList(req.body.assignedClasses);
  t.subjects = toList(req.body.subjects);
  await t.save();
  const { password: _p, ...safe } = t.toObject();
  res.json(safe);
}));

router.delete('/:id', ah(async (req, res) => {
  const t = await Admin.findOneAndDelete({ _id: req.params.id, role: 'teacher' });
  if (!t) return res.status(404).json({ message: 'Teacher not found' });
  res.json({ message: 'Teacher deleted' });
}));

module.exports = router;
