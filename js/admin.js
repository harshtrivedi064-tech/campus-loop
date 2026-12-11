const ADMIN_API = window.location.protocol === 'file:' ||
  /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)
  ? 'http://localhost:3000'
  : '';

const adminToken = localStorage.getItem('token');
const adminStatus = document.getElementById('adminStatus');
const studentRows = document.getElementById('studentRows');
const studentCardsMobile = document.getElementById('studentCardsMobile');

let allStudents = [];
let lastCredentialText = '';

const ROLE_LABELS = {
  student: 'Student',
  coordinator: 'Coordinator',
  faculty: 'Faculty',
  instructor: 'Faculty',
  hod: 'HOD'
};

function showAdminStatus(message, isError = false) {
  adminStatus.textContent = message;
  adminStatus.classList.toggle('error', isError);
  adminStatus.hidden = false;
}

function clearAdminSession() {
  localStorage.removeItem('token');
  localStorage.removeItem('currentUser');
  window.location.replace('login.html');
}

async function adminRequest(path, options = {}) {
  const headers = { Authorization: `Bearer ${adminToken}`, ...(options.headers || {}) };
  const response = await fetch(ADMIN_API + path, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) {
    clearAdminSession();
    throw new Error('Your session expired. Please log in again.');
  }
  if (!response.ok) throw new Error(data.error || 'Unable to complete this request.');
  return data;
}

function generateStrongPassword(length = 10) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789@#';
  const arr = new Uint32Array(length);
  window.crypto.getRandomValues(arr);
  return Array.from(arr, n => chars[n % chars.length]).join('');
}

function syncRoleFormLabels() {
  const role = document.getElementById('enrollRole').value;
  const isStaff = role === 'faculty' || role === 'hod';
  document.getElementById('enrollIdLabel').textContent = isStaff ? 'Faculty / Employee ID *' : 'Student ID / Roll No *';
  document.getElementById('enrollIdInput').placeholder = isStaff ? 'e.g. FAC-CSE-014' : 'e.g. CL-2026-042';
  document.getElementById('enrollProgramLabel').textContent = isStaff ? 'Designation / Specialization *' : 'Program / Course *';
  document.getElementById('enrollProgramInput').placeholder = isStaff
    ? (role === 'hod' ? 'e.g. Professor & HOD' : 'e.g. Assistant Professor')
    : 'e.g. B.Tech CSE';
  const yearLabel = document.getElementById('enrollYearLabel');
  const yearSelect = document.getElementById('enrollYearSelect');
  yearLabel.hidden = isStaff;
  yearSelect.required = !isStaff;
  if (isStaff) yearSelect.value = '';
}

function switchAdmissionTab(mode) {
  const single = mode === 'single';
  document.getElementById('singleEnrollPane').hidden = !single;
  document.getElementById('bulkEnrollPane').hidden = single;
  document.getElementById('tabSingleEnroll').classList.toggle('active', single);
  document.getElementById('tabBulkEnroll').classList.toggle('active', !single);
  document.getElementById('tabSingleEnroll').setAttribute('aria-selected', String(single));
  document.getElementById('tabBulkEnroll').setAttribute('aria-selected', String(!single));
}

function updateKpis(summary, students) {
  const s = summary || {
    total: students.length,
    active: students.filter(x => (x.status || 'active') === 'active').length,
    departmentsCount: new Set(students.map(x => x.department).filter(Boolean)).size,
    departments: [...new Set(students.map(x => x.department).filter(Boolean))].sort(),
    recentAdmissions: 0,
    roleCounts: {}
  };
  const rc = s.roleCounts || {};
  document.getElementById('kpiTotalStudents').textContent = String(s.total);
  document.getElementById('kpiActiveStudents').textContent =
    `${rc.student || 0} Stu · ${rc.coordinator || 0} Coord · ${(rc.faculty || 0) + (rc.hod || 0)} Staff`;
  document.getElementById('kpiDepartments').textContent = String(s.departmentsCount);
  document.getElementById('kpiRecentAdmissions').textContent = String(s.recentAdmissions);

  const deptSelect = document.getElementById('rosterDeptFilter');
  const prev = deptSelect.value;
  deptSelect.replaceChildren();
  const allOpt = document.createElement('option');
  allOpt.value = '';
  allOpt.textContent = 'All departments';
  deptSelect.appendChild(allOpt);
  (s.departments || []).forEach(dept => {
    const opt = document.createElement('option');
    opt.value = dept;
    opt.textContent = dept;
    deptSelect.appendChild(opt);
  });
  deptSelect.value = prev;
}

function tableCell(row, text) {
  const cell = document.createElement('td');
  cell.textContent = text == null ? '' : String(text);
  row.appendChild(cell);
  return cell;
}

function createActionButtons(student) {
  const wrap = document.createElement('div');
  wrap.className = 'erp-row-actions';

  const makeBtn = (label, cls, handler) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `erp-row-btn ${cls}`.trim();
    btn.textContent = label;
    btn.addEventListener('click', handler);
    return btn;
  };

  wrap.append(
    makeBtn('Inspect', '', () => openInspectModal(student.id)),
    makeBtn('Edit', '', () => openEditModal(student)),
    makeBtn('Password', '', () => openResetPasswordModal(student)),
    makeBtn('Remove', 'danger', () => removeStudent(student))
  );
  return wrap;
}

function getFilteredStudents() {
  const q = document.getElementById('rosterSearch').value.trim().toLowerCase();
  const roleFilter = document.getElementById('rosterRoleFilter').value;
  const dept = document.getElementById('rosterDeptFilter').value;
  const year = document.getElementById('rosterYearFilter').value;
  const status = document.getElementById('rosterStatusFilter').value;

  return allStudents.filter(s => {
    const r = s.role || 'student';
    const matchQ = !q || [s.name, s.email, s.studentId, s.program, s.department, r]
      .join(' ').toLowerCase().includes(q);
    const matchRole = !roleFilter || r === roleFilter || (roleFilter === 'faculty' && r === 'instructor');
    const matchDept = !dept || s.department === dept;
    const matchYear = !year || String(s.year) === year;
    const matchStatus = !status || (s.status || 'active') === status;
    return matchQ && matchRole && matchDept && matchYear && matchStatus;
  });
}

function renderStudents(students) {
  const filtered = getFilteredStudents();
  studentRows.replaceChildren();
  studentCardsMobile.replaceChildren();
  document.getElementById('studentCount').textContent = String(filtered.length);

  if (!filtered.length) {
    const row = document.createElement('tr');
    const cell = tableCell(row, allStudents.length ? 'No campus users match these filters.' : 'No users registered yet.');
    cell.colSpan = 7;
    cell.className = 'roster-empty';
    studentRows.appendChild(row);

    const mobileEmpty = document.createElement('p');
    mobileEmpty.className = 'roster-empty';
    mobileEmpty.textContent = cell.textContent;
    studentCardsMobile.appendChild(mobileEmpty);
    return;
  }

  filtered.forEach(student => {
    const statusValue = student.status || 'active';
    const roleKey = student.role || 'student';
    const roleLabel = ROLE_LABELS[roleKey] || roleKey;
    const placement = [student.department, student.program, student.section].filter(Boolean).join(' · ');

    // Desktop Row
    const row = document.createElement('tr');
    const identity = document.createElement('td');
    identity.className = 'student-identity';
    const name = document.createElement('strong');
    name.textContent = student.name;
    const email = document.createElement('span');
    email.textContent = student.email;
    identity.append(name, email);
    row.appendChild(identity);

    const roleCell = document.createElement('td');
    const roleBadge = document.createElement('span');
    roleBadge.className = `erp-role-badge role-${roleKey}`;
    roleBadge.textContent = roleLabel;
    roleCell.appendChild(roleBadge);
    row.appendChild(roleCell);

    tableCell(row, student.studentId || '—');
    tableCell(row, placement || '—');
    tableCell(row, student.year ? `Year ${student.year}` : 'Staff');

    const statusCell = document.createElement('td');
    const badge = document.createElement('span');
    badge.className = `erp-status-badge ${statusValue}`;
    badge.textContent = statusValue;
    statusCell.appendChild(badge);
    row.appendChild(statusCell);

    const actionCell = document.createElement('td');
    actionCell.appendChild(createActionButtons(student));
    row.appendChild(actionCell);
    studentRows.appendChild(row);

    // Mobile Card
    const card = document.createElement('article');
    card.className = 'erp-student-card';
    const top = document.createElement('div');
    top.className = 'erp-student-card-top';
    const topInfo = document.createElement('div');
    topInfo.className = 'student-identity';
    const cName = document.createElement('strong');
    cName.textContent = student.name;
    const cEmail = document.createElement('span');
    cEmail.textContent = student.email;
    topInfo.append(cName, cEmail);

    const badges = document.createElement('div');
    badges.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;';
    const cRole = document.createElement('span');
    cRole.className = `erp-role-badge role-${roleKey}`;
    cRole.textContent = roleLabel;
    const cBadge = document.createElement('span');
    cBadge.className = `erp-status-badge ${statusValue}`;
    cBadge.textContent = statusValue;
    badges.append(cRole, cBadge);
    top.append(topInfo, badges);

    const meta = document.createElement('div');
    meta.className = 'erp-student-card-meta';
    const fields = [
      ['ID / ROLL', student.studentId || '—'],
      ['YEAR', student.year ? `Year ${student.year}` : 'Staff'],
      ['DEPARTMENT', student.department || '—'],
      ['PROGRAM / ROLE', [student.program, student.section].filter(Boolean).join(' · ') || '—']
    ];
    fields.forEach(([lbl, val]) => {
      const box = document.createElement('div');
      const s = document.createElement('small');
      s.textContent = lbl;
      const v = document.createElement('span');
      v.textContent = val;
      box.append(s, v);
      meta.appendChild(box);
    });

    card.append(top, meta, createActionButtons(student));
    studentCardsMobile.appendChild(card);
  });
}

async function loadStudents() {
  studentRows.innerHTML = '<tr><td class="roster-empty" colspan="7">Loading campus register…</td></tr>';
  const data = await adminRequest('/admin/students');
  allStudents = data.students || [];
  updateKpis(data.summary, allStudents);
  renderStudents(allStudents);
}

async function openInspectModal(studentId) {
  const dialog = document.getElementById('inspectStudentDialog');
  const body = document.getElementById('inspectDialogBody');
  body.textContent = 'Loading 360° telemetry...';
  dialog.showModal();
  try {
    const data = await adminRequest(`/admin/students/${encodeURIComponent(studentId)}`);
    const s = data.student;
    const a = data.activity;
    body.replaceChildren();

    const grid = document.createElement('div');
    grid.className = 'erp-inspect-grid';
    const pairs = [
      ['NAME', s.name],
      ['ROLE', (ROLE_LABELS[s.role] || s.role || 'Student').toUpperCase()],
      ['CAMPUS ID', s.studentId || '—'],
      ['EMAIL', s.email],
      ['PHONE', s.phone || 'Not provided'],
      ['DEPARTMENT', s.department || '—'],
      ['PROGRAM / DESIGNATION', [s.program, s.section].filter(Boolean).join(' · ') || '—'],
      ['ACADEMIC YEAR', s.year ? `Year ${s.year}` : 'Staff / Faculty'],
      ['STATUS', (s.status || 'active').toUpperCase()],
      ['ACTIVITY', `${a.eventsJoined} events · ${a.internshipsApplied} apps · ${a.postsCount} posts`]
    ];
    pairs.forEach(([k, v]) => {
      const item = document.createElement('div');
      item.className = 'erp-inspect-item';
      const lbl = document.createElement('span');
      lbl.textContent = k;
      const val = document.createElement('strong');
      val.textContent = v;
      item.append(lbl, val);
      grid.appendChild(item);
    });
    body.appendChild(grid);
  } catch (err) {
    body.textContent = err.message;
  }
}

function openEditModal(student) {
  const form = document.getElementById('editStudentForm');
  form.elements.id.value = student.id;
  form.elements.role.value = student.role === 'instructor' ? 'faculty' : (student.role || 'student');
  form.elements.name.value = student.name || '';
  form.elements.studentId.value = student.studentId || '';
  form.elements.email.value = student.email || '';
  form.elements.phone.value = student.phone || '';
  form.elements.department.value = student.department || '';
  form.elements.program.value = student.program || '';
  form.elements.year.value = student.year || '';
  form.elements.section.value = student.section || '';
  form.elements.status.value = student.status || 'active';
  document.getElementById('editStudentDialog').showModal();
}

function openResetPasswordModal(student) {
  const form = document.getElementById('resetPasswordForm');
  form.elements.id.value = student.id;
  form.elements.password.value = generateStrongPassword();
  document.getElementById('resetPwdStudentLabel').textContent =
    `Setting new password for ${student.name} (${student.email})`;
  document.getElementById('resetPasswordDialog').showModal();
}

async function removeStudent(student) {
  if (!confirm(`Remove "${student.name}" (${student.studentId || student.email}) from the ERP register?`)) return;
  try {
    const data = await adminRequest(`/admin/students/${encodeURIComponent(student.id)}`, { method: 'DELETE' });
    showAdminStatus(data.message);
    await loadStudents();
  } catch (err) {
    showAdminStatus(err.message, true);
  }
}

function parseCsvRows(text) {
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (!lines.length) return [];
  const rows = [];
  for (let i = 0; i < lines.length; i++) {
    const cols = lines[i].split(',').map(c => c.trim());
    if (i === 0 && cols[0].toLowerCase() === 'name' && cols[1]?.toLowerCase() === 'studentid') {
      continue;
    }
    // Support both 10-column (with role) and legacy 9-column CSV
    const hasRoleCol = cols.length >= 10 || ['student', 'coordinator', 'faculty', 'hod'].includes((cols[3] || '').toLowerCase());
    if (hasRoleCol) {
      rows.push({
        name: cols[0] || '',
        studentId: cols[1] || '',
        email: cols[2] || '',
        role: cols[3] || 'student',
        department: cols[4] || '',
        program: cols[5] || '',
        year: cols[6] || '',
        section: cols[7] || '',
        phone: cols[8] || '',
        password: cols[9] || ''
      });
    } else {
      rows.push({
        name: cols[0] || '',
        studentId: cols[1] || '',
        email: cols[2] || '',
        role: 'student',
        department: cols[3] || '',
        program: cols[4] || '',
        year: cols[5] || '',
        section: cols[6] || '',
        phone: cols[7] || '',
        password: cols[8] || ''
      });
    }
  }
  return rows;
}

function exportStudentsCsv() {
  if (!allStudents.length) {
    showAdminStatus('No records to export.', true);
    return;
  }
  const headers = ['name', 'studentId', 'email', 'role', 'department', 'program', 'year', 'section', 'phone', 'status', 'createdAt'];
  const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [headers.join(',')].concat(
    allStudents.map(s => headers.map(h => esc(s[h])).join(','))
  );
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `campus-loop-erp-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function showAccessGate({ title, message, showSwitch = false }) {
  const workspace = document.getElementById('erpWorkspace');
  const gate = document.getElementById('erpAccessGate');
  if (workspace) workspace.hidden = true;
  document.getElementById('erpGateTitle').textContent = title;
  document.getElementById('erpGateMessage').textContent = message;
  document.getElementById('erpGateSwitchBtn').hidden = !showSwitch;
  document.getElementById('erpGateLoginBtn').hidden = showSwitch;
  gate.hidden = false;
}

async function initializeAdmin() {
  if (!adminToken) {
    showAccessGate({
      title: 'Administrator Sign-In Required',
      message: 'The Campus Registration ERP is restricted to campus administrators. Sign in with your admin account to open the console.'
    });
    return;
  }

  try {
    const data = await adminRequest('/profile');
    if (data.user.role !== 'admin') {
      showAccessGate({
        title: 'Administrator Access Only',
        message: `You are currently signed in as ${data.user.name} (${data.user.role}). Switch to a Campus Administrator account to open the ERP.`,
        showSwitch: true
      });
      return;
    }
    document.getElementById('adminName').textContent = data.user.name;
    document.getElementById('erpAccessGate').hidden = true;
    document.getElementById('erpWorkspace').hidden = false;
    await loadStudents();
  } catch (error) {
    const isNetwork = error instanceof TypeError || /fetch|network/i.test(error.message);
    if (isNetwork) {
      showAccessGate({
        title: 'Backend Server Not Running',
        message: 'Cannot connect to Campus Loop backend at http://localhost:3000. Start the backend server with "npm start" inside the backend folder and refresh.'
      });
    } else {
      showAdminStatus(error.message, true);
    }
    studentRows.innerHTML = '<tr><td class="roster-empty" colspan="7">The campus register could not be loaded.</td></tr>';
  }
}

document.getElementById('erpGateSwitchBtn').addEventListener('click', () => {
  localStorage.removeItem('token');
  localStorage.removeItem('currentUser');
  window.location.href = 'login.html?next=admin.html';
});

document.getElementById('enrollRole').addEventListener('change', syncRoleFormLabels);

document.getElementById('enrollForm').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const submit = document.getElementById('enrollSubmit');
  const values = Object.fromEntries(new FormData(form).entries());
  submit.disabled = true;
  adminStatus.hidden = true;

  try {
    const data = await adminRequest('/admin/students', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(values)
    });
    const roleLabel = ROLE_LABELS[values.role] || values.role;
    lastCredentialText = `Campus Loop Login (${roleLabel})\nName: ${values.name}\nID: ${values.studentId}\nEmail: ${values.email}\nPassword: ${values.password}`;
    document.getElementById('credentialSlipText').textContent =
      `[${roleLabel}] ${values.name} (${values.studentId}) · Email: ${values.email} · Password: ${values.password}`;
    document.getElementById('credentialSlip').hidden = false;
    form.reset();
    syncRoleFormLabels();
    showAdminStatus(data.message);
    await loadStudents();
  } catch (error) {
    showAdminStatus(error.message, true);
  } finally {
    submit.disabled = false;
  }
});

document.getElementById('editStudentForm').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const values = Object.fromEntries(new FormData(form).entries());
  try {
    const data = await adminRequest(`/admin/students/${encodeURIComponent(values.id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(values)
    });
    document.getElementById('editStudentDialog').close();
    showAdminStatus(data.message);
    await loadStudents();
  } catch (err) {
    showAdminStatus(err.message, true);
  }
});

document.getElementById('resetPasswordForm').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const values = Object.fromEntries(new FormData(form).entries());
  try {
    const data = await adminRequest(`/admin/students/${encodeURIComponent(values.id)}/password`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: values.password })
    });
    document.getElementById('resetPasswordDialog').close();
    showAdminStatus(`${data.message} New password: ${values.password}`);
  } catch (err) {
    showAdminStatus(err.message, true);
  }
});

document.getElementById('generatePasswordBtn').addEventListener('click', () => {
  document.getElementById('enrollPasswordInput').value = generateStrongPassword();
});
document.getElementById('generateResetPwdBtn').addEventListener('click', () => {
  document.getElementById('resetPwdInput').value = generateStrongPassword();
});

document.getElementById('copyCredentialsBtn').addEventListener('click', async () => {
  if (!lastCredentialText) return;
  try {
    await navigator.clipboard.writeText(lastCredentialText);
    showAdminStatus('Login credentials copied to clipboard.');
  } catch {
    showAdminStatus('Copy manually from the credential slip above.', true);
  }
});
document.getElementById('dismissSlipBtn').addEventListener('click', () => {
  document.getElementById('credentialSlip').hidden = true;
});

document.getElementById('tabSingleEnroll').addEventListener('click', () => switchAdmissionTab('single'));
document.getElementById('tabBulkEnroll').addEventListener('click', () => switchAdmissionTab('bulk'));
document.getElementById('switchBulkTab').addEventListener('click', () => {
  switchAdmissionTab('bulk');
  document.getElementById('bulkCsvText').focus();
});

document.getElementById('downloadCsvTemplate').addEventListener('click', () => {
  const sample = 'name,studentId,email,role,department,program,year,section,phone,password\nAarav Sharma,CL202601,aarav@campus.edu,student,Computer Science & Engineering,B.Tech CSE,1,A,+919876543210,Pass@1234\nDr. Meera Rao,FAC-CSE-09,meera@campus.edu,hod,Computer Science & Engineering,Professor & HOD,,,+919876500001,HodPass@123\n';
  const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'campus-loop-erp-template.csv';
  a.click();
  URL.revokeObjectURL(url);
});

document.getElementById('bulkCsvFile').addEventListener('change', async event => {
  const file = event.target.files?.[0];
  if (!file) return;
  document.getElementById('bulkCsvText').value = await file.text();
});

document.getElementById('bulkEnrollSubmit').addEventListener('click', async () => {
  const raw = document.getElementById('bulkCsvText').value;
  const students = parseCsvRows(raw);
  const resultsBox = document.getElementById('bulkResults');
  if (!students.length) {
    showAdminStatus('Paste CSV rows or select a CSV file first.', true);
    return;
  }

  const btn = document.getElementById('bulkEnrollSubmit');
  btn.disabled = true;
  try {
    const data = await adminRequest('/admin/students/bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ students })
    });
    showAdminStatus(data.message);
    resultsBox.hidden = false;
    resultsBox.textContent = data.errors?.length
      ? `${data.message} Skipped rows: ${data.errors.map(e => `Row ${e.row} (${e.error})`).join('; ')}`
      : data.message;
    await loadStudents();
  } catch (err) {
    showAdminStatus(err.message, true);
  } finally {
    btn.disabled = false;
  }
});

document.getElementById('exportStudentsCsv').addEventListener('click', exportStudentsCsv);
['rosterSearch', 'rosterRoleFilter', 'rosterDeptFilter', 'rosterYearFilter', 'rosterStatusFilter'].forEach(id => {
  document.getElementById(id).addEventListener('input', () => renderStudents(allStudents));
  document.getElementById(id).addEventListener('change', () => renderStudents(allStudents));
});

document.querySelectorAll('[data-close-erp]').forEach(btn => {
  btn.addEventListener('click', () => {
    document.getElementById(btn.dataset.closeErp).close();
  });
});

document.getElementById('refreshStudents').addEventListener('click', async () => {
  try {
    await loadStudents();
    showAdminStatus('Campus register refreshed.');
  } catch (error) {
    showAdminStatus(error.message, true);
  }
});

document.getElementById('adminLogout').addEventListener('click', clearAdminSession);
syncRoleFormLabels();
initializeAdmin();
