const router = require('express').Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const Paper = require('../models/Paper');
const protect = require('../middleware/auth');
const { adminOnly } = require('../middleware/roles');
const ah = require('../utils/asyncHandler');

router.use(protect, adminOnly);

const dir = path.join(__dirname, '..', 'uploads');
fs.mkdirSync(dir, { recursive: true });

const ALLOWED = [
  'application/pdf', 'image/jpeg', 'image/png', 'image/webp',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
];
const upload = multer({
  storage: multer.diskStorage({
    destination: dir,
    filename: (req, f, cb) => cb(null, Date.now() + '-' + Math.round(Math.random() * 1e6) + path.extname(f.originalname).toLowerCase())
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, f, cb) => {
    if (ALLOWED.includes(f.mimetype)) return cb(null, true);
    const e = new Error('Only PDF, image (JPG/PNG/WEBP) or Word files are allowed');
    e.status = 400;
    cb(e);
  }
});

const FIELDS = ['title', 'className', 'subject', 'examName', 'examDate', 'duration', 'instructions', 'questions'];
const removeStored = p => { if (p && p.file && p.file.storedName) fs.unlink(path.join(dir, p.file.storedName), () => {}); };
const fileInfo = f => ({ originalName: f.originalname, storedName: f.filename, mimetype: f.mimetype, size: f.size });

function applyBody(p, body) {
  FIELDS.forEach(k => { if (body[k] !== undefined) p[k] = body[k]; });
  if (body.totalMarks !== undefined) p.totalMarks = body.totalMarks === '' ? undefined : Number(body.totalMarks);
}

// List (optional ?className= & ?subject= & ?search=)
router.get('/', ah(async (req, res) => {
  const { className, subject, search } = req.query;
  const q = {};
  if (className) q.className = className;
  if (subject) q.subject = subject;
  if (search) q.title = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  res.json(await Paper.find(q).sort({ createdAt: -1 }));
}));

// Upload / create
router.post('/', upload.single('file'), ah(async (req, res) => {
  try {
    const p = new Paper();
    applyBody(p, req.body);
    if (req.file) p.file = fileInfo(req.file);
    if (!req.file && !(req.body.questions || '').trim()) {
      const e = new Error('Upload a file or type the questions'); e.status = 400; throw e;
    }
    await p.save();
    res.status(201).json(p);
  } catch (e) {
    if (req.file) fs.unlink(req.file.path, () => {});
    throw e;
  }
}));

// Update (optionally replace the file)
router.put('/:id', upload.single('file'), ah(async (req, res) => {
  try {
    const p = await Paper.findById(req.params.id);
    if (!p) { const e = new Error('Question paper not found'); e.status = 404; throw e; }
    applyBody(p, req.body);
    const oldStored = p.file && p.file.storedName;
    if (req.file) p.file = fileInfo(req.file);
    await p.save();
    if (req.file && oldStored) removeStored({ file: { storedName: oldStored } });
    res.json(p);
  } catch (e) {
    if (req.file) fs.unlink(req.file.path, () => {});
    throw e;
  }
}));

// Delete (also removes the stored file)
router.delete('/:id', ah(async (req, res) => {
  const p = await Paper.findByIdAndDelete(req.params.id);
  if (!p) return res.status(404).json({ message: 'Question paper not found' });
  removeStored(p);
  res.json({ message: 'Question paper deleted' });
}));

// Download / view the uploaded file (requires login)
router.get('/:id/file', ah(async (req, res) => {
  const p = await Paper.findById(req.params.id);
  if (!p || !p.file || !p.file.storedName) return res.status(404).json({ message: 'No file uploaded for this paper' });
  const full = path.join(dir, p.file.storedName);
  if (!fs.existsSync(full)) return res.status(404).json({ message: 'File is missing on the server' });
  res.setHeader('Content-Type', p.file.mimetype);
  res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(p.file.originalName)}"`);
  res.sendFile(full);
}));

module.exports = router;
