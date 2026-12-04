const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const schema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true, minlength: 6 },
  role: { type: String, enum: ['owner', 'admin', 'teacher'], default: 'admin' },
  assignedClasses: [String],   // teachers: classes they may enter marks for
  subjects: [String]           // teachers: subjects they may enter (empty = all subjects)
}, { timestamps: true });

schema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 10);
  next();
});
schema.methods.matchPassword = function (pw) { return bcrypt.compare(pw, this.password); };

module.exports = mongoose.model('Admin', schema);
