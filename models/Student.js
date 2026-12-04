const mongoose = require('mongoose');

module.exports = mongoose.model('Student', new mongoose.Schema({
  admissionNo: { type: String, unique: true },
  name: { type: String, required: [true, 'Student name is required'], trim: true },
  fatherName: { type: String, trim: true },
  className: { type: String, required: [true, 'Class is required'], trim: true },
  section: { type: String, trim: true },
  rollNo: { type: String, trim: true },
  dob: { type: String },
  gender: { type: String, enum: ['Male', 'Female', 'Other'], default: 'Male' },
  phone: { type: String, trim: true },
  whatsapp: { type: String, trim: true },
  address: { type: String, trim: true },
  monthlyFee: { type: Number, default: 0, min: 0 },
  admissionDate: { type: String },
  status: { type: String, enum: ['Active', 'Inactive'], default: 'Active' }
}, { timestamps: true }));
