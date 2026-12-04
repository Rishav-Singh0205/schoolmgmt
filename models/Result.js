const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  exam: { type: mongoose.Schema.Types.ObjectId, ref: 'Exam', required: true },
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  marks: [{ subject: String, obtained: Number, max: Number, _id: false }],
  total: Number, max: Number, percent: Number,
  grade: String,
  result: { type: String, enum: ['Pass', 'Fail', 'Pending'] }
}, { timestamps: true });
schema.index({ exam: 1, student: 1 }, { unique: true });

module.exports = mongoose.model('Result', schema);
