(() => {
  // Apply saved theme immediately to avoid flash
  const savedTheme = localStorage.getItem('tkTheme') || 'dark';
  document.documentElement.setAttribute('data-theme', savedTheme);

  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReduced) {
    document.documentElement.classList.add('no-motion');
    return;
  }

  // 1. Scroll progress bar
  const barWrap = document.createElement('div');
  barWrap.id = 'tkScrollProgress';
  barWrap.setAttribute('aria-hidden', 'true');
  const barFill = document.createElement('span');
  barWrap.appendChild(barFill);
  document.body.prepend(barWrap);

  const updateScroll = () => {
    const doc = document.documentElement;
    const max = doc.scrollHeight - window.innerHeight;
    const ratio = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    barFill.style.width = `${(ratio * 100).toFixed(2)}%`;
  };
  window.addEventListener('scroll', updateScroll, { passive: true });
  window.addEventListener('resize', updateScroll, { passive: true });
  updateScroll();

  // 2. Interactive Techkriti-style vector constellation + traveling data pulses
  const canvas = document.createElement('canvas');
  canvas.id = 'tkMotionCanvas';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);

  const ctx = canvas.getContext('2d');
  if (ctx) {
    let width = 0;
    let height = 0;
    let dpr = 1;
    const pointer = { x: -9999, y: -9999, active: false };
    let nodes = [];
    let isLight = document.documentElement.getAttribute('data-theme') === 'light';

    window.addEventListener('tk-theme-change', e => {
      isLight = e.detail?.theme === 'light';
    });

    const resizeCanvas = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const targetCount = width < 700 ? 30 : 58;
      nodes = Array.from({ length: targetCount }, (_, i) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.48,
        vy: (Math.random() - 0.5) * 0.48,
        r: i % 5 === 0 ? 2.4 : 1.4,
        amber: i % 6 === 0
      }));
    };

    window.addEventListener('resize', resizeCanvas, { passive: true });
    window.addEventListener('pointermove', e => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    }, { passive: true });
    window.addEventListener('pointerleave', () => {
      pointer.active = false;
    });

    resizeCanvas();

    let rafId = 0;
    let tick = 0;
    const render = () => {
      tick += 0.018;
      ctx.clearRect(0, 0, width, height);

      const linkDist = width < 700 ? 115 : 165;
      const cyanRgb = isLight ? '0, 119, 182' : '0, 229, 255';
      const amberRgb = isLight ? '217, 100, 0' : '255, 138, 31';

      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        n.x += n.vx;
        n.y += n.vy;

        if (n.x < -20) n.x = width + 20;
        if (n.x > width + 20) n.x = -20;
        if (n.y < -20) n.y = height + 20;
        if (n.y > height + 20) n.y = -20;

        if (pointer.active) {
          const dx = pointer.x - n.x;
          const dy = pointer.y - n.y;
          const d = Math.hypot(dx, dy);
          if (d < 185 && d > 1) {
            n.x -= (dx / d) * 0.22;
            n.y -= (dy / d) * 0.22;
          }
        }

        for (let j = i + 1; j < nodes.length; j++) {
          const m = nodes[j];
          const dx = n.x - m.x;
          const dy = n.y - m.y;
          const dist = Math.hypot(dx, dy);
          if (dist < linkDist) {
            const alpha = (1 - dist / linkDist) * (isLight ? 0.18 : 0.24);
            ctx.strokeStyle = n.amber || m.amber
              ? `rgba(${amberRgb}, ${alpha * 0.85})`
              : `rgba(${cyanRgb}, ${alpha})`;
            ctx.lineWidth = 0.9;
            ctx.beginPath();
            ctx.moveTo(n.x, n.y);
            ctx.lineTo(m.x, m.y);
            ctx.stroke();
          }
        }

        const pulse = 0.55 + Math.sin(tick + i) * 0.35;
        ctx.fillStyle = n.amber
          ? `rgba(${amberRgb}, ${pulse})`
          : `rgba(${cyanRgb}, ${pulse})`;
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = requestAnimationFrame(render);
    };

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        cancelAnimationFrame(rafId);
      } else {
        rafId = requestAnimationFrame(render);
      }
    });

    rafId = requestAnimationFrame(render);
  }

  // 3. Staggered Scroll Reveals
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -24px 0px' });

    document.querySelectorAll('[data-reveal]').forEach((el, idx) => {
      const customDelay = Number(el.dataset.revealDelay);
      if (Number.isFinite(customDelay) && customDelay > 0) {
        el.style.setProperty('--reveal-delay', `${customDelay}ms`);
      } else {
        el.style.setProperty('--reveal-delay', `${Math.min(idx % 5, 4) * 55}ms`);
      }
      observer.observe(el);
    });
  } else {
    document.querySelectorAll('[data-reveal]').forEach(el => el.classList.add('is-visible'));
  }

  // 4. Interactive 3D tilt + spotlight on desktop fine pointers
  if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    document.querySelectorAll('[data-tilt]').forEach(card => {
      card.addEventListener('pointermove', e => {
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5;
        const y = (e.clientY - r.top) / r.height - 0.5;
        card.style.transform = `perspective(900px) rotateX(${(-y * 5).toFixed(2)}deg) rotateY(${(x * 5).toFixed(2)}deg) translateY(-3px)`;
      });
      card.addEventListener('pointerleave', () => {
        card.style.transform = '';
      });
    });
  }
})();
