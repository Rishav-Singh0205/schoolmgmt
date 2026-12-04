const jwt = require('jsonwebtoken');
const Admin = require('../models/Admin');

module.exports = async (req, res, next) => {
  try {
    const h = req.headers.authorization || '';
    if (!h.startsWith('Bearer ')) return res.status(401).json({ message: 'Not authorized' });
    const { id } = jwt.verify(h.slice(7), process.env.JWT_SECRET);
    const admin = await Admin.findById(id).select('-password');
    if (!admin) return res.status(401).json({ message: 'Not authorized' });
    req.admin = admin;
    next();
  } catch (e) {
    res.status(401).json({ message: 'Session expired. Please login again.' });
  }
};
