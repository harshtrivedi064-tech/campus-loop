function setHomeLink(link, label, href) {
    link.href = href;
    const arrow = document.createElement('span');
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = '↗';
    link.replaceChildren(
        document.createTextNode(label),
        arrow
    );
}

function initializeHomeAccount() {
    let user = null;
    try {
        user = JSON.parse(localStorage.getItem('currentUser') || 'null');
    } catch (error) {
        user = null;
    }

    const token = localStorage.getItem('token');
    const hasSession = Boolean(token && user && typeof user.name === 'string' && user.name.trim());
    const accountLink = document.getElementById('homeAccountLink');
    const logoutButton = document.getElementById('homeLogoutButton');
    const dashboardLink = document.getElementById('homeDashboardLink');
    const toolsDashboardLink = document.getElementById('homeToolsDashboardLink');
    const getStartedLink = document.getElementById('homeGetStarted');
    const finalCta = document.getElementById('homeFinalCta');

    if (!hasSession) {
        accountLink.href = 'login.html';
        accountLink.textContent = 'Login';
        logoutButton.hidden = true;
        dashboardLink.hidden = true;
        toolsDashboardLink.hidden = true;
        document.querySelectorAll('[data-admin-only]').forEach(el => {
            el.hidden = true;
        });
        return;
    }

    const isStudent = ['student', 'coordinator'].includes(user.role);
    const isAdmin = user.role === 'admin';
    const accountTarget = isAdmin ? 'admin.html' : isStudent ? 'dashboard.html' : 'events.html';
    const startTarget = isAdmin ? 'admin.html' : isStudent ? 'dashboard.html' : 'events.html';
    const accountLabel = isAdmin ? 'Campus ERP' : isStudent ? 'Dashboard' : 'Events & Gallery';
    const startLabel = isAdmin ? 'Open Campus ERP' : isStudent ? 'Open dashboard' : 'Open workspace';

    document.querySelectorAll('[data-admin-only]').forEach(el => {
        el.hidden = !isAdmin;
    });
    const erpOrbitNode = document.getElementById('orbitPrimaryNode');
    if (erpOrbitNode && isAdmin) {
        erpOrbitNode.href = 'admin.html';
        erpOrbitNode.dataset.code = 'ERP // 01';
        erpOrbitNode.dataset.sub = 'CAMPUS ERP';
        erpOrbitNode.querySelector('.tk-orbit-link-glyph').textContent = '⛨';
        erpOrbitNode.querySelector('strong').textContent = 'Campus ERP';
        erpOrbitNode.querySelector('small').textContent = 'Roles & admissions';
    }

    document.getElementById('dashboardGreeting').textContent = `Welcome back, ${user.name.trim()}.`;
    document.getElementById('dashboardGreeting').hidden = false;
    setHomeLink(accountLink, accountLabel, accountTarget);
    setHomeLink(getStartedLink, startLabel, startTarget);
    setHomeLink(finalCta, startLabel, startTarget);
    logoutButton.hidden = false;
    dashboardLink.hidden = !isStudent;
    toolsDashboardLink.hidden = !isStudent;
}

function initializeHomeDialog() {
    const dialog = document.getElementById('homeToolsDialog');
    const menuButton = document.getElementById('homeToolsButton');
    const closeButton = document.getElementById('closeHomeTools');
    const openDialog = () => {
        if (!dialog.open) dialog.showModal();
        menuButton.setAttribute('aria-expanded', 'true');
    };

    menuButton.addEventListener('click', openDialog);
    closeButton.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => {
        menuButton.setAttribute('aria-expanded', 'false');
    });
    document.querySelectorAll('[data-open-home-tools]').forEach(button => {
        button.addEventListener('click', openDialog);
    });
    dialog.addEventListener('click', event => {
        if (event.target === dialog) dialog.close();
    });
}

function initializeHomeMotion() {
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    document.documentElement.classList.add('home-scroll');
    if ('IntersectionObserver' in window) {
        document.body.classList.add('home-motion-ready');
        const revealObserver = new IntersectionObserver(entries => {
            entries.forEach(entry => {
                if (!entry.isIntersecting) return;
                entry.target.classList.add('is-visible');
                revealObserver.unobserve(entry.target);
            });
        }, { threshold: 0.12, rootMargin: '0px 0px -35px 0px' });

        document.querySelectorAll('[data-reveal]').forEach(element => {
            const delay = Number(element.dataset.revealDelay);
            if (Number.isFinite(delay) && delay > 0) {
                element.style.setProperty('--reveal-delay', `${delay}ms`);
            }
            revealObserver.observe(element);
        });
    }

    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (!finePointer) return;

    const main = document.querySelector('.home-main');
    const backdrop = document.querySelector('.cosmic-backdrop');
    main.addEventListener('pointermove', event => {
        const bounds = main.getBoundingClientRect();
        const x = (event.clientX - bounds.left) / bounds.width - 0.5;
        const y = (event.clientY - bounds.top) / bounds.height - 0.5;
        backdrop.style.setProperty('--backdrop-shift-x', `${(x * 12).toFixed(2)}px`);
        backdrop.style.setProperty('--backdrop-shift-y', `${(y * 12).toFixed(2)}px`);
    });
    main.addEventListener('pointerleave', () => {
        backdrop.style.removeProperty('--backdrop-shift-x');
        backdrop.style.removeProperty('--backdrop-shift-y');
    });

    document.querySelectorAll('[data-tilt]').forEach(card => {
        card.addEventListener('pointermove', event => {
            const bounds = card.getBoundingClientRect();
            const x = (event.clientX - bounds.left) / bounds.width - 0.5;
            const y = (event.clientY - bounds.top) / bounds.height - 0.5;
            card.style.setProperty('--tilt-x', `${(-y * 7).toFixed(2)}deg`);
            card.style.setProperty('--tilt-y', `${(x * 7).toFixed(2)}deg`);
        });
        card.addEventListener('pointerleave', () => {
            card.style.removeProperty('--tilt-x');
            card.style.removeProperty('--tilt-y');
        });
    });
}

function initializeHomeLogout() {
    document.getElementById('homeLogoutButton').addEventListener('click', () => {
        localStorage.removeItem('token');
        localStorage.removeItem('currentUser');
        window.location.replace('index.html');
    });
}

initializeHomeAccount();
initializeHomeDialog();
initializeHomeLogout();
initializeHomeMotion();
