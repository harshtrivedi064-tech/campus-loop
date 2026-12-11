const bcrypt = require('bcryptjs');
const express = require('express');
const db = require('../db');
const asyncHandler = require('../async-handler');
const { verifyToken } = require('./auth');

const router = express.Router();
router.use(verifyToken);

router.use((req, res, next) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Only campus administrators can manage student enrollment.' });
  }
  next();
});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_STATUSES = ['active', 'inactive', 'suspended'];

function sanitizeStudentFields(body = {}) {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const studentId = typeof body.studentId === 'string' ? body.studentId.trim() : '';
  const department = typeof body.department === 'string' ? body.department.trim() : '';
  const program = typeof body.program === 'string' ? body.program.trim() : '';
  const section = typeof body.section === 'string' ? body.section.trim().slice(0, 24) : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim().slice(0, 24) : '';
  const statusRaw = typeof body.status === 'string' ? body.status.trim().toLowerCase() : 'active';
  const status = ALLOWED_STATUSES.includes(statusRaw) ? statusRaw : 'active';
  const year = Number(body.year);

  return { name, email, studentId, department, program, section, phone, status, year };
}

function validateCoreFields(fields) {
  return Boolean(
    fields.name && fields.name.length <= 100 &&
    fields.email && fields.email.length <= 254 && EMAIL_RE.test(fields.email) &&
    fields.studentId && fields.studentId.length <= 32 &&
    fields.department && fields.department.length <= 100 &&
    fields.program && fields.program.length <= 100 &&
    Number.isInteger(fields.year) && fields.year >= 1 && fields.year <= 8
  );
}

function serializeStudent(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    studentId: user.studentId || '',
    department: user.department || '',
    program: user.program || user.branch || '',
    section: user.section || '',
    phone: user.phone || '',
    status: user.status || 'active',
    year: user.year || '',
    createdAt: user.createdAt || null,
    updatedAt: user.updatedAt || null
  };
}

router.get('/students', asyncHandler(async (req, res) => {
  const data = await db.read();
  const students = data.users
    .filter(user => (user.role || 'student') === 'student')
    .map(serializeStudent)
    .sort((a, b) => a.name.localeCompare(b.name));

  const departments = [...new Set(students.map(s => s.department).filter(Boolean))].sort();
  const oneWeekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const recentCount = students.filter(s => s.createdAt && new Date(s.createdAt).getTime() >= oneWeekAgo).length;
  const activeCount = students.filter(s => s.status === 'active').length;

  res.json({
    students,
    summary: {
      total: students.length,
      active: activeCount,
      departmentsCount: departments.length,
      departments,
      recentAdmissions: recentCount
    }
  });
}));

router.get('/students/:id', asyncHandler(async (req, res) => {
  const data = await db.read();
  const targetId = String(req.params.id);
  const student = data.users.find(
    user => String(user.id) === targetId && (user.role || 'student') === 'student'
  );
  if (!student) {
    return res.status(404).json({ error: 'Student record not found.' });
  }

  const attendanceRecords = data.attendanceSessions.flatMap(session => {
    const rec = (session.records || []).find(r => String(r.userId) === targetId);
    return rec ? [{ className: session.className, date: session.date, status: rec.status }] : [];
  });
  const marked = attendanceRecords.filter(r => r.status === 'present' || r.status === 'absent');
  const present = marked.filter(r => r.status === 'present').length;
  const attendanceRate = marked.length ? Math.round((present / marked.length) * 100) : null;

  const eventsJoined = data.events.filter(event =>
    (event.rsvps || []).some(r => String(r.userId) === targetId && r.status === 'going')
  ).length;
  const internshipsApplied = data.internships.filter(item =>
    (item.applications || []).some(a => String(a.userId) === targetId)
  ).length;
  const postsCount = data.posts.filter(post => String(post.userId) === targetId).length;

  res.json({
    student: serializeStudent(student),
    activity: {
      attendanceRate,
      attendanceSessionsCount: marked.length,
      eventsJoined,
      internshipsApplied,
      postsCount
    }
  });
}));

router.post('/students', asyncHandler(async (req, res) => {
  const body = req.body || {};
  const fields = sanitizeStudentFields(body);
  const password = typeof body.password === 'string' ? body.password : '';

  if (!validateCoreFields(fields) || password.length < 8 || password.length > 128) {
    return res.status(400).json({
      error: 'Enter a valid name, email, student ID, department, program, year (1–8), and password (8–128 characters).'
    });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  let createdStudent = null;
  const created = await db.update(data => {
    if (data.users.some(user =>
      String(user.email || '').toLowerCase() === fields.email ||
      (typeof user.studentId === 'string' && user.studentId.trim().toLowerCase() === fields.studentId.toLowerCase())
    )) {
      return false;
    }

    let id = Date.now();
    while (data.users.some(user => user.id === id)) id++;
    const record = {
      id,
      name: fields.name,
      email: fields.email,
      password: passwordHash,
      role: 'student',
      studentId: fields.studentId,
      department: fields.department,
      program: fields.program,
      branch: fields.program,
      section: fields.section,
      phone: fields.phone,
      status: fields.status,
      year: fields.year,
      enrolledBy: req.user.id,
      createdAt: new Date().toISOString()
    };
    data.users.push(record);
    createdStudent = serializeStudent(record);
    return true;
  });

  if (!created) {
    return res.status(409).json({ error: 'That email or student ID is already registered.' });
  }

  res.status(201).json({
    message: 'Student registered successfully.',
    student: createdStudent
  });
}));

router.post('/students/bulk', asyncHandler(async (req, res) => {
  const rows = Array.isArray(req.body?.students) ? req.body.students : [];
  if (!rows.length || rows.length > 100) {
    return res.status(400).json({ error: 'Provide between 1 and 100 student rows for bulk enrollment.' });
  }

  const prepared = [];
  const errors = [];
  for (let i = 0; i < rows.length; i++) {
    const raw = rows[i] || {};
    const fields = sanitizeStudentFields(raw);
    const password = typeof raw.password === 'string' ? raw.password : '';
    if (!validateCoreFields(fields) || password.length < 8 || password.length > 128) {
      errors.push({ row: i + 1, studentId: fields.studentId || '', email: fields.email || '', error: 'Invalid or missing required fields / password (<8 chars).' });
      continue;
    }
    const passwordHash = await bcrypt.hash(password, 10);
    prepared.push({ row: i + 1, fields, passwordHash });
  }

  let createdCount = 0;
  await db.update(data => {
    let nextId = Date.now();
    for (const entry of prepared) {
      const { fields, passwordHash, row } = entry;
      const duplicate = data.users.some(user =>
        String(user.email || '').toLowerCase() === fields.email ||
        (typeof user.studentId === 'string' && user.studentId.trim().toLowerCase() === fields.studentId.toLowerCase())
      );
      if (duplicate) {
        errors.push({ row, studentId: fields.studentId, email: fields.email, error: 'Duplicate email or student ID.' });
        continue;
      }
      while (data.users.some(user => user.id === nextId)) nextId++;
      data.users.push({
        id: nextId++,
        name: fields.name,
        email: fields.email,
        password: passwordHash,
        role: 'student',
        studentId: fields.studentId,
        department: fields.department,
        program: fields.program,
        branch: fields.program,
        section: fields.section,
        phone: fields.phone,
        status: fields.status,
        year: fields.year,
        enrolledBy: req.user.id,
        createdAt: new Date().toISOString()
      });
      createdCount++;
    }
  });

  res.status(createdCount > 0 ? 201 : 400).json({
    message: `Enrolled ${createdCount} student${createdCount === 1 ? '' : 's'}${errors.length ? ` (${errors.length} skipped)` : ''}.`,
    createdCount,
    skippedCount: errors.length,
    errors
  });
}));

router.patch('/students/:id', asyncHandler(async (req, res) => {
  const targetId = String(req.params.id);
  const fields = sanitizeStudentFields(req.body || {});
  if (!validateCoreFields(fields)) {
    return res.status(400).json({
      error: 'Enter a valid name, email, student ID, department, program, and year (1–8).'
    });
  }

  const outcome = await db.update(data => {
    const user = data.users.find(
      entry => String(entry.id) === targetId && (entry.role || 'student') === 'student'
    );
    if (!user) return { status: 404, error: 'Student record not found.' };

    const duplicate = data.users.some(entry =>
      String(entry.id) !== targetId && (
        String(entry.email || '').toLowerCase() === fields.email ||
        (typeof entry.studentId === 'string' && entry.studentId.trim().toLowerCase() === fields.studentId.toLowerCase())
      )
    );
    if (duplicate) {
      return { status: 409, error: 'Another account already uses that email or student ID.' };
    }

    user.name = fields.name;
    user.email = fields.email;
    user.studentId = fields.studentId;
    user.department = fields.department;
    user.program = fields.program;
    user.branch = fields.program;
    user.section = fields.section;
    user.phone = fields.phone;
    user.status = fields.status;
    user.year = fields.year;
    user.updatedAt = new Date().toISOString();

    return { status: 200, student: serializeStudent(user) };
  });

  if (outcome.status !== 200) {
    return res.status(outcome.status).json({ error: outcome.error });
  }

  res.json({ message: 'Student record updated.', student: outcome.student });
}));

router.patch('/students/:id/password', asyncHandler(async (req, res) => {
  const targetId = String(req.params.id);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (password.length < 8 || password.length > 128) {
    return res.status(400).json({ error: 'New password must be 8–128 characters.' });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const updated = await db.update(data => {
    const user = data.users.find(
      entry => String(entry.id) === targetId && (entry.role || 'student') === 'student'
    );
    if (!user) return false;
    user.password = passwordHash;
    user.updatedAt = new Date().toISOString();
    return true;
  });

  if (!updated) {
    return res.status(404).json({ error: 'Student record not found.' });
  }

  res.json({ message: 'Student password updated.' });
}));

router.delete('/students/:id', asyncHandler(async (req, res) => {
  const targetId = String(req.params.id);
  const removed = await db.update(data => {
    const index = data.users.findIndex(
      entry => String(entry.id) === targetId && (entry.role || 'student') === 'student'
    );
    if (index === -1) return false;
    data.users.splice(index, 1);
    return true;
  });

  if (!removed) {
    return res.status(404).json({ error: 'Student record not found.' });
  }

  res.json({ message: 'Student removed from register.' });
}));

module.exports = router;
