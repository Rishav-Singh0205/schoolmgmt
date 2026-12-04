// Teachers can only use the marks-entry endpoints. Everything else is admin/owner only.
exports.adminOnly = (req, res, next) =>
  req.admin && req.admin.role !== 'teacher'
    ? next()
    : res.status(403).json({ message: 'Access denied. This area is for school admins only.' });
