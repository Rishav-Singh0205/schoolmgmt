const mongoose = require('mongoose');

module.exports = mongoose.model('Paper', new mongoose.Schema({
  title: { type: String, required: [true, 'Paper title is required'], trim: true },
  className: { type: String, trim: true },
  subject: { type: String, trim: true },
  examName: { type: String, trim: true },
  examDate: { type: String },
  totalMarks: { type: Number },
  duration: { type: String, trim: true },       // e.g. "3 hours"
  instructions: { type: String },
  questions: { type: String },                  // optional typed paper (printed with school header)
  file: {                                       // optional uploaded file
    originalName: String, storedName: String, mimetype: String, size: Number
  }
}, { timestamps: true }));
