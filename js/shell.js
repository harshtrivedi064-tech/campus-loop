(() => {
  const pathName = (window.location.pathname.split('/').pop() || 'index.html').toLowerCase();

  let currentUser = null;
  try {
    currentUser = JSON.parse(localStorage.getItem('currentUser') || 'null');
  } catch {
    currentUser = null;
  }
  const token = localStorage.getItem('token');
  const isLoggedIn = Boolean(token && currentUser && currentUser.email);
  const role = isLoggedIn ? (currentUser.role || 'student') : 'guest';
  const isStudentTier = role === 'student' || role === 'coordinator';
  const isStaffTier = role === 'faculty' || role === 'hod' || role === 'instructor';

  const initials = name => String(name || 'CL')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(p => p.charAt(0))
    .join('')
    .toUpperCase() || 'CL';

  const roleLabels = {
    admin: 'Admin',
    hod: 'HOD',
    faculty: 'Faculty',
    instructor: 'Faculty',
    coordinator: 'Coordinator',
    student: 'Student'
  };

  const allModules = [
    { href: 'index.html', label: 'Home', short: 'Home', glyph: '⌂', desc: 'Campus Loop hub & showcase', roles: ['guest', 'student', 'coordinator', 'faculty', 'hod', 'instructor', 'admin'] },
    { href: 'dashboard.html', label: 'Dashboard', short: 'Hub', glyph: '◈', desc: 'Personal overview & progress', roles: ['student', 'coordinator'] },
    { href: 'admin.html', label: 'User ERP', short: 'ERP', glyph: '⛨', desc: 'Enroll & manage campus roles', roles: ['admin'], isErp: true },
    { href: 'feed.html', label: 'Campus Feed', short: 'Feed', glyph: '◉', desc: 'Posts, discussions & updates', roles: ['guest', 'student', 'coordinator', 'faculty', 'hod', 'instructor', 'admin'] },
    { href: 'attendance.html', label: 'Attendance', short: 'Attend', glyph: '✓', desc: 'Sessions, percentages & alerts', roles: ['guest', 'student', 'coordinator', 'faculty', 'hod', 'instructor', 'admin'] },
    { href: 'events.html', label: 'Events & Gallery', short: 'Events', glyph: '✳', desc: 'Fests, RSVPs, photos & videos', roles: ['guest', 'student', 'coordinator', 'faculty', 'hod', 'instructor', 'admin'] },
    { href: 'internships.html', label: 'Internships', short: 'Roles', glyph: '↗', desc: 'Career board & applications', roles: ['guest', 'student', 'coordinator', 'faculty', 'hod', 'instructor', 'admin'] },
    { href: 'mcq.html', label: 'MCQ Engine', short: 'MCQ', glyph: 'Q', desc: 'PDF & topic quiz generator', roles: ['guest', 'student', 'coordinator', 'faculty', 'hod', 'instructor', 'admin'] },
    { href: 'ai-chat.html', label: 'AI Copilot', short: 'AI', glyph: '✦', desc: 'Study assistant & code help', roles: ['guest', 'student', 'coordinator', 'faculty', 'hod', 'instructor', 'admin'] },
    { href: 'resume.html', label: 'Resume Studio', short: 'CV', glyph: '▤', desc: 'ATS-ready resume & PDF export', roles: ['guest', 'student', 'coordinator', 'faculty', 'hod', 'instructor', 'admin'] },
    { href: 'profile.html', label: 'My Profile', short: 'Profile', glyph: '◎', desc: 'Account, photo & activity log', roles: ['student', 'coordinator', 'faculty', 'hod', 'instructor', 'admin'] }
  ];

  const visibleModules = allModules.filter(m => m.roles.includes(role));
  const topModules = visibleModules.filter(m =>
    ['index.html', 'dashboard.html', 'admin.html', 'feed.html', 'attendance.html', 'events.html', 'internships.html', 'mcq.html', 'ai-chat.html'].includes(m.href)
  );

  function logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('currentUser');
    window.location.replace('login.html');
  }

  function applyTheme(nextTheme) {
    document.documentElement.setAttribute('data-theme', nextTheme);
    localStorage.setItem('tkTheme', nextTheme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', nextTheme === 'light' ? '#f1f5fb' : '#05070c');
    window.dispatchEvent(new CustomEvent('tk-theme-change', { detail: { theme: nextTheme } }));
    document.querySelectorAll('[data-theme-toggle]').forEach(btn => {
      btn.textContent = nextTheme === 'light' ? '🌙 Dark' : '☀ Light';
      btn.setAttribute('aria-label', nextTheme === 'light' ? 'Switch to dark theme' : 'Switch to light theme');
    });
  }

  // Build top header
  const header = document.createElement('header');
  header.className = 'tk-header';
  header.id = 'tkShellHeader';

  const inner = document.createElement('div');
  inner.className = 'tk-header-inner';

  const brand = document.createElement('a');
  brand.className = 'tk-brand';
  brand.href = role === 'admin' ? 'admin.html' : isStudentTier ? 'dashboard.html' : isStaffTier ? 'events.html' : 'index.html';
  brand.innerHTML = `
    <span class="tk-brand-mark" aria-hidden="true">
      <svg class="tk-logo-svg" viewBox="0 0 64 64" fill="none">
        <defs>
          <linearGradient id="tkLogoCyan" x1="10" y1="10" x2="54" y2="54" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#00f0ff"/>
            <stop offset="55%" stop-color="#00b4ff"/>
            <stop offset="100%" stop-color="#0066ff"/>
          </linearGradient>
          <linearGradient id="tkLogoAmber" x1="36" y1="12" x2="54" y2="30" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#ffb347"/>
            <stop offset="100%" stop-color="#ff6a00"/>
          </linearGradient>
        </defs>
        <path d="M14 4H50L60 14V50L50 60H14L4 50V14L14 4Z" fill="#070b14" stroke="url(#tkLogoCyan)" stroke-opacity="0.55" stroke-width="2"/>
        <circle cx="32" cy="32" r="20" stroke="#00e5ff" stroke-opacity="0.2" stroke-width="1.2" stroke-dasharray="3 4"/>
        <path d="M44.5 21.5A16.5 16.5 0 1 0 44.5 42.5" stroke="url(#tkLogoCyan)" stroke-width="4.6" stroke-linecap="round"/>
        <path d="M23.5 25.5C27.5 20.5 36.5 21 40 27C43 32.2 38.5 40.5 31 40.5C25.5 40.5 22 36.5 22 32" stroke="#e6f7ff" stroke-opacity="0.9" stroke-width="2.5" stroke-linecap="round"/>
        <circle cx="31.5" cy="32" r="3.4" fill="#00e5ff"/>
        <circle class="tk-logo-spark" cx="46.5" cy="20" r="4.3" fill="url(#tkLogoAmber)"/>
      </svg>
    </span>
    <span class="tk-brand-text">CAMPUS <em>LOOP</em><span class="tk-brand-tag">OS v2</span></span>
  `;

  const nav = document.createElement('nav');
  nav.className = 'tk-nav';
  nav.setAttribute('aria-label', 'Unified navigation');

  topModules.forEach(mod => {
    const a = document.createElement('a');
    a.href = mod.href;
    a.className = 'tk-nav-link' + (mod.isErp ? ' tk-nav-erp' : '') + (pathName === mod.href ? ' active' : '');
    if (pathName === mod.href) a.setAttribute('aria-current', 'page');
    a.textContent = mod.label;
    nav.appendChild(a);
  });

  const actions = document.createElement('div');
  actions.className = 'tk-header-actions';

  const currentTheme = localStorage.getItem('tkTheme') || 'dark';
  const themeBtn = document.createElement('button');
  themeBtn.type = 'button';
  themeBtn.className = 'tk-theme-btn';
  themeBtn.setAttribute('data-theme-toggle', '1');
  themeBtn.textContent = currentTheme === 'light' ? '🌙 Dark' : '☀ Light';
  themeBtn.addEventListener('click', () => {
    const active = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
    applyTheme(active === 'light' ? 'dark' : 'light');
  });
  actions.appendChild(themeBtn);

  const cmdBtn = document.createElement('button');
  cmdBtn.type = 'button';
  cmdBtn.className = 'tk-cmd-trigger';
  cmdBtn.setAttribute('aria-label', 'Quick jump menu');
  cmdBtn.innerHTML = '<span>⌘ Jump</span><kbd>Ctrl K</kbd>';
  actions.appendChild(cmdBtn);

  if (isLoggedIn) {
    const userChip = document.createElement('a');
    userChip.href = role === 'admin' ? 'admin.html' : 'profile.html';
    userChip.className = 'tk-user-chip';
    userChip.title = `${currentUser.name} (${roleLabels[role] || role})`;

    const av = document.createElement('span');
    av.className = 'tk-user-avatar';
    av.textContent = initials(currentUser.name);

    const nm = document.createElement('span');
    nm.className = 'tk-user-name';
    nm.textContent = currentUser.name.split(' ')[0];

    const rp = document.createElement('span');
    rp.className = `tk-role-pill role-${role === 'admin' ? 'admin' : 'member'}`;
    rp.textContent = roleLabels[role] || role;

    userChip.append(av, nm, rp);
    actions.appendChild(userChip);

    const outBtn = document.createElement('button');
    outBtn.type = 'button';
    outBtn.className = 'tk-action-btn tk-btn-ghost';
    outBtn.textContent = 'Log out';
    outBtn.addEventListener('click', logout);
    actions.appendChild(outBtn);
  } else {
    const loginBtn = document.createElement('a');
    loginBtn.href = 'login.html';
    loginBtn.className = 'tk-action-btn';
    loginBtn.textContent = 'Sign in ↗';
    actions.appendChild(loginBtn);
  }

  inner.append(brand, nav, actions);
  header.appendChild(inner);

  // Build Mobile Bottom Dock (5 items)
  const dock = document.createElement('nav');
  dock.className = 'tk-mobile-dock';
  dock.setAttribute('aria-label', 'Mobile navigation');

  const dockPrimary = role === 'admin'
    ? [
        { href: 'admin.html', short: 'ERP', glyph: '⛨' },
        { href: 'feed.html', short: 'Feed', glyph: '◉' },
        { href: 'events.html', short: 'Events', glyph: '✳' },
        { href: 'internships.html', short: 'Roles', glyph: '↗' }
      ]
    : isStudentTier
    ? [
        { href: 'dashboard.html', short: 'Hub', glyph: '◈' },
        { href: 'feed.html', short: 'Feed', glyph: '◉' },
        { href: 'attendance.html', short: 'Attend', glyph: '✓' },
        { href: 'events.html', short: 'Events', glyph: '✳' }
      ]
    : [
        { href: 'index.html', short: 'Home', glyph: '⌂' },
        { href: 'feed.html', short: 'Feed', glyph: '◉' },
        { href: 'attendance.html', short: 'Attend', glyph: '✓' },
        { href: 'events.html', short: 'Events', glyph: '✳' }
      ];

  dockPrimary.forEach(item => {
    const a = document.createElement('a');
    a.href = item.href;
    a.className = 'tk-dock-item' + (pathName === item.href ? ' active' : '');
    a.innerHTML = `<span class="tk-dock-glyph">${item.glyph}</span><span>${item.short}</span>`;
    dock.appendChild(a);
  });

  const moreBtn = document.createElement('button');
  moreBtn.type = 'button';
  moreBtn.className = 'tk-dock-item';
  moreBtn.innerHTML = '<span class="tk-dock-glyph">⊞</span><span>Tools</span>';
  dock.appendChild(moreBtn);

  // Build Slide-up Tools Drawer for mobile
  const sheetBackdrop = document.createElement('div');
  sheetBackdrop.className = 'tk-sheet-backdrop';
  sheetBackdrop.setAttribute('aria-hidden', 'true');
  sheetBackdrop.innerHTML = `
    <div class="tk-sheet" role="dialog" aria-modal="true" aria-label="Campus Loop tools">
      <div class="tk-sheet-handle"></div>
      <div class="tk-sheet-header">
        <div>
          <span class="eyebrow" style="font-size:10px;display:block;">CAMPUS LOOP // MODULES</span>
          <h2>All Connected Tools</h2>
        </div>
        <div style="display:flex;gap:8px;align-items:center;">
          <button type="button" class="tk-theme-btn" data-theme-toggle="1">${currentTheme === 'light' ? '🌙 Dark' : '☀ Light'}</button>
          <button type="button" class="tk-sheet-close" aria-label="Close menu">×</button>
        </div>
      </div>
      <div class="tk-sheet-grid" id="tkSheetGrid"></div>
    </div>
  `;

  sheetBackdrop.querySelector('[data-theme-toggle]').addEventListener('click', () => {
    const active = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
    applyTheme(active === 'light' ? 'dark' : 'light');
  });

  const sheetGrid = sheetBackdrop.querySelector('#tkSheetGrid');
  visibleModules.forEach(mod => {
    const tile = document.createElement('a');
    tile.href = mod.href;
    tile.className = 'tk-sheet-tile' +
      (mod.isErp ? ' erp-tile' : '') +
      (pathName === mod.href ? ' active' : '');
    tile.innerHTML = `
      <span class="tk-sheet-icon">${mod.glyph}</span>
      <span><strong>${mod.label}</strong><small>${mod.desc}</small></span>
    `;
    sheetGrid.appendChild(tile);
  });

  if (!isLoggedIn) {
    const loginTile = document.createElement('a');
    loginTile.href = 'login.html';
    loginTile.className = 'tk-sheet-tile';
    loginTile.innerHTML = `
      <span class="tk-sheet-icon">→</span>
      <span><strong>Sign in</strong><small>Campus portal login</small></span>
    `;
    sheetGrid.appendChild(loginTile);
  } else {
    const outTile = document.createElement('button');
    outTile.type = 'button';
    outTile.className = 'tk-sheet-tile';
    outTile.style.textAlign = 'left';
    outTile.style.cursor = 'pointer';
    outTile.innerHTML = `
      <span class="tk-sheet-icon" style="color:var(--tk-rose);background:rgba(255,77,109,0.14);">↪</span>
      <span><strong>Log out</strong><small>${currentUser.email}</small></span>
    `;
    outTile.addEventListener('click', logout);
    sheetGrid.appendChild(outTile);
  }

  // Build Command Palette (Ctrl+K)
  const cmdBackdrop = document.createElement('div');
  cmdBackdrop.className = 'tk-cmd-backdrop';
  cmdBackdrop.setAttribute('aria-hidden', 'true');
  cmdBackdrop.innerHTML = `
    <div class="tk-cmd-box" role="dialog" aria-modal="true" aria-label="Quick command launcher">
      <div class="tk-cmd-input-wrap">
        <span>&gt;_</span>
        <input type="search" class="tk-cmd-input" id="tkCmdInput" placeholder="Jump to any feature (Feed, Attendance, Events, MCQ, Resume...)" autocomplete="off">
      </div>
      <div class="tk-cmd-results" id="tkCmdResults"></div>
    </div>
  `;

  const cmdInput = cmdBackdrop.querySelector('#tkCmdInput');
  const cmdResults = cmdBackdrop.querySelector('#tkCmdResults');

  function renderCmdResults(query = '') {
    const q = query.trim().toLowerCase();
    const list = visibleModules.filter(m =>
      `${m.label} ${m.desc} ${m.href}`.toLowerCase().includes(q)
    );
    cmdResults.replaceChildren();
    if (!list.length) {
      const empty = document.createElement('p');
      empty.style.cssText = 'padding:16px;margin:0;color:var(--tk-muted);font-size:13px;text-align:center;';
      empty.textContent = 'No matching campus module found.';
      cmdResults.appendChild(empty);
      return;
    }
    list.forEach(m => {
      const item = document.createElement('a');
      item.href = m.href;
      item.className = 'tk-cmd-item';
      item.innerHTML = `
        <div>
          <strong style="display:block;font-size:14px;">${m.glyph} &nbsp;${m.label}</strong>
          <small>${m.desc}</small>
        </div>
        <span class="tk-cmd-tag">${m.isErp ? 'ERP' : m.href.replace('.html', '').toUpperCase()}</span>
      `;
      cmdResults.appendChild(item);
    });
  }

  const openSheet = () => {
    sheetBackdrop.classList.add('open');
    sheetBackdrop.setAttribute('aria-hidden', 'false');
  };
  const closeSheet = () => {
    sheetBackdrop.classList.remove('open');
    sheetBackdrop.setAttribute('aria-hidden', 'true');
  };

  const openCmd = () => {
    renderCmdResults('');
    cmdInput.value = '';
    cmdBackdrop.classList.add('open');
    cmdBackdrop.setAttribute('aria-hidden', 'false');
    setTimeout(() => cmdInput.focus(), 30);
  };
  const closeCmd = () => {
    cmdBackdrop.classList.remove('open');
    cmdBackdrop.setAttribute('aria-hidden', 'true');
  };

  moreBtn.addEventListener('click', openSheet);
  sheetBackdrop.querySelector('.tk-sheet-close').addEventListener('click', closeSheet);
  sheetBackdrop.addEventListener('click', e => {
    if (e.target === sheetBackdrop) closeSheet();
  });

  cmdBtn.addEventListener('click', openCmd);
  cmdInput.addEventListener('input', () => renderCmdResults(cmdInput.value));
  cmdBackdrop.addEventListener('click', e => {
    if (e.target === cmdBackdrop) closeCmd();
  });

  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (cmdBackdrop.classList.contains('open')) closeCmd();
      else openCmd();
    } else if (e.key === 'Escape') {
      closeCmd();
      closeSheet();
    }
  });

  applyTheme(currentTheme);
  document.body.classList.add('tk-shell-mounted');
  document.body.prepend(header);
  document.body.append(dock, sheetBackdrop, cmdBackdrop);
})();
