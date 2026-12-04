const router = require('express').Router();
const Exam = require('../models/Exam');
const Result = require('../models/Result');
const Student = require('../models/Student');
const protect = require('../middleware/auth');
const { adminOnly } = require('../middleware/roles');
const ah = require('../utils/asyncHandler');
const grade = require('../utils/grade');

router.use(protect);

/* ---------- helpers ---------- */
const norm = s => String(s || '').trim().toLowerCase();
const isTeacher = req => req.admin.role === 'teacher';
const teacherHasClass = (admin, cls) => (admin.assignedClasses || []).some(c => norm(c) === norm(cls));

// Subjects this user may enter marks for (admins: all; teachers: assigned class + assigned subjects)
const allowedSubjects = (admin, exam) => {
  if (admin.role !== 'teacher') return exam.subjects.map(s => s.name);
  if (!teacherHasClass(admin, exam.className)) return [];
  const mine = (admin.subjects || []).map(norm);
  return exam.subjects.filter(s => !mine.length || mine.includes(norm(s.name))).map(s => s.name);
};

// Always rebuild subjects explicitly so date and time are saved to MongoDB
const cleanSubjects = list => (Array.isArray(list) ? list : [])
  .filter(s => s && String(s.name || '').trim())
  .map(s => ({
    name: String(s.name).trim(),
    max: Number(s.max) || 100,
    date: String(s.date || '').slice(0, 10),
    time: String(s.time || '').slice(0, 5)
  }));
const bad = (res, msg) => res.status(400).json({ message: msg });
const passOf = v => { const n = Number(v); return isNaN(n) ? 33 : n; };

/* ---------- teacher / admin: marks-entry progress ---------- */
router.get('/mine/summary', ah(async (req, res) => {
  const exams = (await Exam.find().sort({ createdAt: -1 })).filter(e => allowedSubjects(req.admin, e).length > 0);
  const out = [];
  for (const e of exams) {
    const allowed = allowedSubjects(req.admin, e);
    const totalStudents = await Student.countDocuments({ status: 'Active', className: e.className });
    const results = await Result.find({ exam: e._id });
    const done = results.filter(r => allowed.every(n => { const m = r.marks.find(x => x.subject === n); return m && m.obtained != null; })).length;
    out.push({ _id: e._id, name: e.name, className: e.className, subjects: e.subjects, allowedSubjects: allowed, totalStudents, done });
  }
  res.json(out);
}));

/* ---------- exam CRUD (create/edit/delete are admin only) ---------- */
router.get('/', ah(async (req, res) => {
  let exams = await Exam.find().sort({ createdAt: -1 });
  if (isTeacher(req)) exams = exams.filter(e => allowedSubjects(req.admin, e).length > 0);
  res.json(exams);
}));

router.post('/', adminOnly, ah(async (req, res) => {
  const subjects = cleanSubjects(req.body.subjects);
  if (!subjects.length) return bad(res, 'Add at least one subject');
  const dates = subjects.map(s => s.date).filter(Boolean).sort();
  const exam = await Exam.create({
    name: req.body.name, className: req.body.className,
    date: dates[0] || '', passMarks: passOf(req.body.passMarks), subjects
  });
  res.status(201).json(exam);
}));

router.put('/:id', adminOnly, ah(async (req, res) => {
  const exam = await Exam.findById(req.params.id);
  if (!exam) return res.status(404).json({ message: 'Exam not found' });
  const subjects = cleanSubjects(req.body.subjects);
  if (!subjects.length) return bad(res, 'Add at least one subject');
  const dates = subjects.map(s => s.date).filter(Boolean).sort();
  exam.name = req.body.name;
  exam.className = req.body.className;
  exam.date = dates[0] || '';
  exam.passMarks = passOf(req.body.passMarks);
  exam.subjects = subjects;
  exam.markModified('subjects');
  await exam.save();
  res.json(exam);
}));

router.delete('/:id', adminOnly, ah(async (req, res) => {
  const e = await Exam.findByIdAndDelete(req.params.id);
  if (!e) return res.status(404).json({ message: 'Exam not found' });
  await Result.deleteMany({ exam: e._id });
  res.json({ message: 'Exam deleted' });
}));

/* ---------- marks (admin + teacher) ---------- */
router.get('/:id/marks', ah(async (req, res) => {
  const exam = await Exam.findById(req.params.id);
  if (!exam) return res.status(404).json({ message: 'Exam not found' });
  const allowed = allowedSubjects(req.admin, exam);
  if (!allowed.length) return res.status(403).json({ message: 'This exam is not assigned to you' });

  let q = Student.find({ status: 'Active', className: exam.className }).sort({ rollNo: 1, name: 1 });
  if (isTeacher(req)) q = q.select('name rollNo className section admissionNo'); // no phone/fee data for teachers
  const students = await q;
  const results = await Result.find({ exam: exam._id });
  res.json({ exam, students, results, allowedSubjects: allowed });
}));

// rows = [{ studentId, marks: { Subject: value } }]. Only subjects the user may edit are changed;
// everything else keeps its stored value, so teachers can never overwrite other subjects.
router.post('/:id/marks', ah(async (req, res) => {
  const exam = await Exam.findById(req.params.id);
  if (!exam) return res.status(404).json({ message: 'Exam not found' });
  const allowed = allowedSubjects(req.admin, exam);
  if (!allowed.length) return res.status(403).json({ message: 'This exam is not assigned to you' });

  const classIds = new Set((await Student.find({ status: 'Active', className: exam.className }).select('_id')).map(s => String(s._id)));
  const old = {};
  (await Result.find({ exam: exam._id })).forEach(r => { old[String(r.student)] = r; });

  const ops = [];
  for (const row of req.body.rows || []) {
    if (!classIds.has(String(row.studentId))) continue;          // only students of this exam's class
    const prev = old[String(row.studentId)];
    let any = false;
    const marks = exam.subjects.map(s => {
      const raw = row.marks ? row.marks[s.name] : undefined;
      const pm = prev && prev.marks.find(m => m.subject === s.name);
      let v = pm && pm.obtained != null ? pm.obtained : null;
      if (allowed.includes(s.name) && raw !== '' && raw != null) v = Math.min(Math.max(Number(raw) || 0, 0), s.max);
      if (v != null) any = true;
      return { subject: s.name, obtained: v, max: s.max };
    });
    if (!any) continue;

    let total = 0, max = 0, ok = true, missing = false;
    marks.forEach(m => {
      max += m.max;
      if (m.obtained == null) missing = true;
      else { total += m.obtained; if (m.obtained < exam.passMarks) ok = false; }
    });
    const percent = max ? Math.round((total / max) * 10000) / 100 : 0;
    ops.push({
      updateOne: {
        filter: { exam: exam._id, student: row.studentId },
        update: { $set: { marks, total, max, percent, grade: grade(percent), result: missing ? 'Pending' : ok ? 'Pass' : 'Fail' } },
        upsert: true
      }
    });
  }
  if (ops.length) await Result.bulkWrite(ops);
  res.json({ saved: ops.length });
}));

module.exports = router;
