const mongoose = require('mongoose');

// Each subject carries its own exam date and time
const subjectSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  max:  { type: Number, default: 100 },
  date: { type: String, default: '' },   // YYYY-MM-DD
  time: { type: String, default: '' }    // HH:mm
}, { _id: false });

module.exports = mongoose.model('Exam', new mongoose.Schema({
  name:      { type: String, required: [true, 'Exam name is required'], trim: true },
  className: { type: String, required: [true, 'Class is required'], trim: true },
  date:      { type: String, default: '' },     // earliest subject date
  passMarks: { type: Number, default: 33 },
  subjects:  [subjectSchema]
}, { timestamps: true }));
