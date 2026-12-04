const router = require('express').Router();
const jwt = require('jsonwebtoken');
const Admin = require('../models/Admin');
const protect = require('../middleware/auth');
const ah = require('../utils/asyncHandler');

const sign = a => jwt.sign({ id: a._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
const out = a => ({ id: a._id, name: a.name, email: a.email, role: a.role, assignedClasses: a.assignedClasses || [], subjects: a.subjects || [] });
const school = () => ({ schoolName: process.env.SCHOOL_NAME || 'My School', currency: process.env.CURRENCY || 'Rs.' });

router.get('/status', ah(async (req, res) => {
  res.json({ hasAdmin: (await Admin.countDocuments()) > 0, ...school() });
}));

router.post('/register', ah(async (req, res) => {
  const { name, email, password, code } = req.body;
  if (!name || !email || !password || password.length < 6)
    return res.status(400).json({ message: 'Enter name, email and a password of at least 6 characters' });
  const count = await Admin.countDocuments();
  if (count > 0 && (!process.env.SIGNUP_CODE || code !== process.env.SIGNUP_CODE))
    return res.status(403).json({ message: 'Invalid signup code. Ask the main admin for it.' });
  if (await Admin.findOne({ email: email.toLowerCase() }))
    return res.status(400).json({ message: 'This email is already registered' });
  const admin = await Admin.create({ name, email, password, role: count ? 'admin' : 'owner' });
  res.status(201).json({ token: sign(admin), admin: out(admin), ...school() });
}));

router.post('/login', ah(async (req, res) => {
  const { email, password } = req.body;
  const admin = await Admin.findOne({ email: String(email || '').toLowerCase() });
  if (!admin || !(await admin.matchPassword(password || '')))
    return res.status(401).json({ message: 'Wrong email or password' });
  res.json({ token: sign(admin), admin: out(admin), ...school() });
}));

router.get('/me', protect, (req, res) => res.json({ admin: out(req.admin), ...school() }));

module.exports = router;
