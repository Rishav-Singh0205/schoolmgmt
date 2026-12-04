const mongoose = require('mongoose');

const payment = new mongoose.Schema({
  amount: { type: Number, required: true },
  mode: { type: String, default: 'Cash' },
  date: { type: Date, default: Date.now },
  receiptNo: String
}, { _id: true });

module.exports = mongoose.model('Fee', new mongoose.Schema({
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  month: { type: String, required: true },          // YYYY-MM
  title: { type: String, default: 'Tuition fee' },
  due: { type: Number, required: true, min: 1 },
  paid: { type: Number, default: 0 },
  payments: [payment]
}, { timestamps: true }));
