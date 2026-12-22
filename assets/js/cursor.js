/* AFİLLİOTO – Neon imleç
   Gecikmeli takip eden halka, ışık izi, hız ile saçılan partiküller, manyetik butonlar.
   Yalnızca fare kullanan cihazlarda çalışır; dokunmatikte devre dışıdır. */
(function () {
  'use strict';
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const root = document.documentElement;
  root.classList.add('has-cursor');

  const cv = document.createElement('canvas'); cv.className = 'cursor-canvas'; cv.setAttribute('aria-hidden', 'true');
  const ring = document.createElement('div'); ring.className = 'cursor-ring'; ring.innerHTML = '<span class="cursor-label"></span>';
  const dot = document.createElement('div'); dot.className = 'cursor-dot';
  document.body.append(cv, ring, dot);
  const g = cv.getContext('2d');
  let W = 0, H = 0, D = Math.min(devicePixelRatio || 1, 2);
  function size() { W = innerWidth; H = innerHeight; cv.width = W * D; cv.height = H * D; cv.style.width = W + 'px'; cv.style.height = H + 'px'; g.setTransform(D, 0, 0, D, 0, 0); }
  size(); addEventListener('resize', size);

  const m = { x: W / 2, y: H / 2, px: W / 2, py: H / 2 }; // gerçek konum
  const r = { x: W / 2, y: H / 2, s: 1, ts: 1 };          // halka (gecikmeli)
  const trail = []; const parts = [];
  let last = performance.now(), idle = 0, visible = false, hoverEl = null;
  const label = ring.querySelector('.cursor-label');

  addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    m.x = e.clientX; m.y = e.clientY; idle = 0;
    if (!visible) { visible = true; root.classList.add('cursor-on'); r.x = m.x; r.y = m.y; }
  }, { passive: true });
  document.addEventListener('mouseleave', () => { visible = false; root.classList.remove('cursor-on'); });
  addEventListener('pointerdown', () => { root.classList.add('cursor-down'); burst(m.x, m.y, 18); });
  addEventListener('pointerup', () => root.classList.remove('cursor-down'));

  function burst(x, y, n) {
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, s = 1 + Math.random() * 3.5; parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1, size: 1 + Math.random() * 2.2, hue: Math.random() < 0.5 ? 190 : 210 }); }
  }

  // etkileşimli öğeler: büyüyen imleç
  const INTERACTIVE = 'a, button, [role="button"], input[type="submit"], .chip, .magnetic, summary, label.btn, select';
  document.addEventListener('pointerover', e => {
    const el = e.target.closest(INTERACTIVE);
    if (el === hoverEl) return;
    hoverEl = el;
    root.classList.toggle('cursor-hover', !!el);
    label.textContent = el && el.dataset.cursor ? el.dataset.cursor : '';
  });
  document.addEventListener('pointerover', e => {
    root.classList.toggle('cursor-text', !!e.target.closest('input:not([type=submit]):not([type=checkbox]), textarea'));
  });

  // manyetik butonlar
  function bindMagnetic(el) {
    if (el._mag) return; el._mag = true;
    const strength = parseFloat(el.dataset.magnetic || '0.32');
    el.addEventListener('pointermove', e => {
      const b = el.getBoundingClientRect();
      const dx = e.clientX - (b.left + b.width / 2), dy = e.clientY - (b.top + b.height / 2);
      el.style.transform = 'translate(' + (dx * strength).toFixed(1) + 'px,' + (dy * strength).toFixed(1) + 'px)';
    });
    el.addEventListener('pointerleave', () => { el.style.transform = ''; });
  }
  const scan = () => document.querySelectorAll('.magnetic').forEach(bindMagnetic);
  scan(); new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });

  function frame(now) {
    const dt = Math.min(50, now - last) / 16.67; last = now;
    idle += dt;
    const vx = m.x - m.px, vy = m.y - m.py, speed = Math.hypot(vx, vy);
    m.px = m.x; m.py = m.y;

    // halka gecikmeli takip
    r.x += (m.x - r.x) * 0.18 * dt; r.y += (m.y - r.y) * 0.18 * dt;
    const carHover = root.classList.contains('car-hover');
    r.ts = root.classList.contains('cursor-hover') ? 2.3 : carHover ? 2.8 : root.classList.contains('cursor-down') ? 0.7 : 1;
    r.s += (r.ts - r.s) * 0.2 * dt;
    if (carHover && !label.textContent) label.textContent = '360°'; else if (!carHover && label.textContent === '360°' && !hoverEl) label.textContent = '';
    ring.style.transform = 'translate3d(' + r.x + 'px,' + r.y + 'px,0) translate(-50%,-50%) scale(' + r.s.toFixed(3) + ')';
    dot.style.transform = 'translate3d(' + m.x + 'px,' + m.y + 'px,0) translate(-50%,-50%)';
    const fade = Math.max(0, 1 - Math.max(0, idle - 40) / 60); // durunca yavaşça kaybol
    ring.style.opacity = visible ? (0.35 + 0.65 * fade).toFixed(3) : 0;
    root.style.setProperty('--mx', m.x + 'px'); root.style.setProperty('--my', m.y + 'px');

    // iz noktaları
    if (visible) trail.push({ x: m.x, y: m.y, life: 1 });
    for (const p of trail) p.life -= 0.05 * dt;
    while (trail.length && trail[0].life <= 0) trail.shift();
    if (trail.length > 28) trail.splice(0, trail.length - 28);

    // hıza bağlı partikül saçılımı
    if (visible && speed > 2) {
      const n = Math.min(4, Math.floor(speed / 6) + 1);
      for (let i = 0; i < n; i++) parts.push({ x: m.x, y: m.y, vx: -vx * 0.08 + (Math.random() - 0.5) * 1.6, vy: -vy * 0.08 + (Math.random() - 0.5) * 1.6, life: 1, size: 0.8 + Math.random() * 1.8, hue: 180 + Math.random() * 40 });
    }
    if (parts.length > 260) parts.splice(0, parts.length - 260);

    g.clearRect(0, 0, W, H);
    g.globalCompositeOperation = 'lighter';
    // ışık izi
    if (trail.length > 2) {
      for (let i = 1; i < trail.length; i++) {
        const a = trail[i - 1], b = trail[i], k = i / trail.length;
        g.strokeStyle = 'hsla(' + (195 + k * 20) + ',100%,' + (55 + k * 20) + '%,' + (b.life * k * 0.85).toFixed(3) + ')';
        g.lineWidth = 1 + k * 5; g.lineCap = 'round';
        g.shadowBlur = 14; g.shadowColor = 'rgba(34,228,255,.9)';
        g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
      }
    }
    g.shadowBlur = 0;
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.96; p.vy *= 0.96; p.vy += 0.02 * dt; p.life -= 0.022 * dt;
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      const rad = p.size * (0.5 + p.life * 1.5);
      const grd = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, rad * 3);
      grd.addColorStop(0, 'hsla(' + p.hue + ',100%,80%,' + p.life + ')'); grd.addColorStop(1, 'hsla(' + p.hue + ',100%,55%,0)');
      g.fillStyle = grd; g.beginPath(); g.arc(p.x, p.y, rad * 3, 0, Math.PI * 2); g.fill();
    }
    // imleç çevresinde yumuşak ışık
    if (visible) {
      const glow = g.createRadialGradient(m.x, m.y, 0, m.x, m.y, 60);
      glow.addColorStop(0, 'rgba(34,228,255,' + (0.16 * fade).toFixed(3) + ')'); glow.addColorStop(1, 'rgba(34,228,255,0)');
      g.fillStyle = glow; g.beginPath(); g.arc(m.x, m.y, 60, 0, Math.PI * 2); g.fill();
    }
    g.globalCompositeOperation = 'source-over';
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
