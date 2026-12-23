/* AFİLLİOTO – ortak fonksiyonlar */
(function () {
  'use strict';

  const ICONS = {
    drop: '<path d="M12 2.7c3.6 4.3 6 7.7 6 10.8A6 6 0 0 1 6 13.5c0-3.1 2.4-6.5 6-10.8z"/><path d="M9 14.5a3 3 0 0 0 3 3"/>',
    seat: '<path d="M7 3h6a2 2 0 0 1 2 2v8H7z"/><path d="M5 13h12a2 2 0 0 1 2 2v2H5z"/><path d="M7 17v4M17 17v4"/>',
    shield: '<path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
    sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
    tire: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/><path d="M12 3v5.5M12 15.5V21M3 12h5.5M15.5 12H21"/>',
    engine: '<path d="M4 10h3l2-2h5l2 2h2v3h2v-2h1v6h-1v-2h-2v3h-3l-2 2H9l-2-2H4z"/><path d="M8 5h6M11 5v3"/>',
    spray: '<path d="M8 8h6v13H8z"/><path d="M9 8V5h4v3"/><path d="M13 5h2M17 4l2-1M17 6h2.5M17 8l2 1"/>',
    film: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 9h18M7 5v4M12 5v4M17 5v4"/>',
    perfume: '<path d="M10 3h4v3h-4z"/><path d="M8 6h8l1 3v10a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V9z"/><path d="M10 13h4"/>',
    car: '<path d="M3 15l2-6a2 2 0 0 1 1.9-1.4h10.2A2 2 0 0 1 19 9l2 6v3h-2.5M5.5 18H3v-3"/><circle cx="7.5" cy="17.5" r="2"/><circle cx="16.5" cy="17.5" r="2"/><path d="M9.5 18h5M3 15h18"/>',
    bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    bag: '<path d="M5 8h14l-1 13H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
    pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
    gift: '<rect x="3" y="8" width="18" height="4"/><path d="M5 12v9h14v-9M12 8v13M12 8S10 3 7.5 4.5 9 8 12 8zM12 8s2-5 4.5-3.5S15 8 12 8z"/>',
    wrench: '<path d="M14.5 5.5a4 4 0 0 0 5 5L12 18l-3 3-3-3 3-3z"/><path d="M14.5 5.5L17 3l4 4-2.5 2.5"/>',
    cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="17" cy="20" r="1.5"/><path d="M3 4h2l2.4 11h11l2-8H6.2"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 14h10l1-14M9 7V4h6v3"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    check: '<path d="M5 12l5 5 9-10"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    fire: '<path d="M12 3c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-3.5 2-5 .8 1.5 1.5 2 2.5 2 0-2.5-.5-4.5.5-7z"/>',
    instagram: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor"/>',
    facebook: '<path d="M14 8h3V4h-3a4 4 0 0 0-4 4v2H7v4h3v7h4v-7h3l1-4h-4V8.5c0-.3.2-.5.5-.5z"/>',
    tiktok: '<path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5"/><path d="M14 3c.5 2.5 2.5 4.5 5 4.5"/>',
    youtube: '<rect x="2.5" y="5.5" width="19" height="13" rx="4"/><path d="M10 9.5v5l4.5-2.5z" fill="currentColor"/>',
    whatsapp: '<path fill="currentColor" stroke="none" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2c0 1.3.9 2.5 1 2.7.1.2 1.8 2.8 4.4 3.9 1.6.7 2.3.8 3.1.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3z"/>'
  };

  function icon(name, cls) {
    const p = ICONS[name] || ICONS.sparkle;
    return '<svg class="ic ' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  const fmt = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 0 });
  function money(n) { return fmt.format(Number(n) || 0); }

  function waNumber(s) { return String(s || '').replace(/\D/g, ''); }
  function waLink(number, text) {
    return 'https://wa.me/' + waNumber(number) + (text ? '?text=' + encodeURIComponent(text) : '');
  }

  /* Panel kayıt sunucusu (Cloudflare Worker). Adres girildiğinde site içeriği oradan okunur,
     panel de GitHub anahtarı istemeden yalnızca şifreyle kaydeder. Boşsa data/site.json kullanılır. */
  const API = 'https://afillioto-panel.erhanyaman-tr.workers.dev';

  async function loadData() {
    // Yönetim panelinden "önizleme" açıldıysa taslağı göster
    try {
      if (new URLSearchParams(location.search).get('onizleme') === '1') {
        const d = localStorage.getItem('afl_draft');
        if (d) return JSON.parse(d);
      }
    } catch (e) { /* yoksay */ }
    if (API) {
      try {
        const ctrl = new AbortController(); const tm = setTimeout(() => ctrl.abort(), 3500);
        const r = await fetch(API + '/data', { cache: 'no-store', signal: ctrl.signal });
        clearTimeout(tm);
        if (r.ok) return await r.json();
      } catch (e) { /* sunucu yanıt vermezse yedek dosya */ }
    }
    const res = await fetch('data/site.json?v=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) throw new Error('Veri yüklenemedi');
    return res.json();
  }

  function timeLeft(end) {
    const t = new Date(end).getTime() - Date.now();
    if (!end || isNaN(t) || t <= 0) return null;
    return {
      d: Math.floor(t / 864e5),
      h: Math.floor(t / 36e5) % 24,
      m: Math.floor(t / 6e4) % 60,
      s: Math.floor(t / 1e3) % 60
    };
  }

  /* Sepet */
  const CART_KEY = 'afl_cart';
  const cart = {
    get() { try { return JSON.parse(localStorage.getItem(CART_KEY)) || []; } catch (e) { return []; } },
    set(items) { try { localStorage.setItem(CART_KEY, JSON.stringify(items)); } catch (e) {} document.dispatchEvent(new Event('cart:change')); },
    add(id, qty) { const it = cart.get(); const f = it.find(x => x.id === id); if (f) f.qty += qty || 1; else it.push({ id, qty: qty || 1 }); cart.set(it); },
    qty(id, q) { let it = cart.get(); const f = it.find(x => x.id === id); if (!f) return; f.qty = q; it = it.filter(x => x.qty > 0); cart.set(it); },
    clear() { cart.set([]); },
    count() { return cart.get().reduce((a, b) => a + b.qty, 0); }
  };

  function updateCartBadges() {
    const c = cart.count();
    document.querySelectorAll('[data-cart-count]').forEach(el => { el.textContent = c; el.hidden = c === 0; });
  }

  function toast(msg) {
    let t = document.querySelector('.toast');
    if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show');
    clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2400);
  }

  /* Ortak sayfa parçaları: duyuru, menü, iletişim, WhatsApp */
  function applyCommon(data) {
    const s = data.settings || {};
    const bar = document.querySelector('[data-announcement]');
    if (bar) {
      if (s.announcementActive && s.announcement) { bar.querySelector('span').textContent = s.announcement; bar.hidden = false; }
      else bar.hidden = true;
    }
    document.querySelectorAll('[data-wa]').forEach(a => {
      a.href = waLink(s.whatsapp, a.dataset.waText || s.whatsappMessage);
      a.target = '_blank'; a.rel = 'noopener';
    });
    document.querySelectorAll('[data-set]').forEach(el => {
      const v = s[el.dataset.set];
      if (v) el.textContent = v;
    });
    document.querySelectorAll('[data-tel]').forEach(a => { if (!s.phone) return; a.href = 'tel:' + String(s.phone).replace(/[^\d+]/g, ''); a.textContent = s.phone; });
    document.querySelectorAll('[data-maplink]').forEach(a => { a.href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(s.address || ''); });
    document.querySelectorAll('[data-mail]').forEach(a => { a.href = 'mailto:' + s.email; a.textContent = s.email; });
    const soc = document.querySelector('[data-social]');
    if (soc) {
      soc.innerHTML = ['instagram', 'facebook', 'tiktok', 'youtube'].filter(k => s[k]).map(k =>
        '<a href="' + esc(s[k]) + '" target="_blank" rel="noopener" aria-label="' + k + '">' + icon(k) + '</a>').join('');
    }
    if (s.logo) document.querySelectorAll('.logo-img').forEach(img => { img.src = s.logo; });
    const y = document.querySelector('[data-year]'); if (y) y.textContent = new Date().getFullYear();
    updateCartBadges();
  }

  function initHeader() {
    const header = document.querySelector('.site-header');
    const onScroll = () => header && header.classList.toggle('scrolled', window.scrollY > 10);
    onScroll(); window.addEventListener('scroll', onScroll, { passive: true });
    const btn = document.querySelector('.nav-toggle');
    const nav = document.querySelector('.main-nav');
    if (btn && nav) {
      btn.addEventListener('click', () => {
        const open = nav.classList.toggle('open');
        btn.setAttribute('aria-expanded', open);
        document.body.classList.toggle('nav-open', open);
      });
      nav.querySelectorAll('a').forEach(a => a.addEventListener('click', () => {
        nav.classList.remove('open'); btn.setAttribute('aria-expanded', false); document.body.classList.remove('nav-open');
      }));
    }
    document.addEventListener('cart:change', updateCartBadges);
    window.addEventListener('storage', updateCartBadges);
  }

  function reveal() {
    const els = document.querySelectorAll('.reveal:not(.in)');
    if (!('IntersectionObserver' in window)) { els.forEach(e => e.classList.add('in')); return; }
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.12 });
    els.forEach(e => io.observe(e));
  }

  function productVisual(p, cats) {
    if (p.image) return '<img src="' + esc(p.image) + '" alt="' + esc(p.name) + '" loading="lazy" decoding="async">';
    const c = (cats || []).find(x => x.id === p.category);
    return '<div class="ph">' + icon(c ? c.icon : 'bag') + '</div>';
  }

  function discount(p) {
    const o = Number(p.oldPrice), n = Number(p.price);
    return o > n && n > 0 ? Math.round((1 - n / o) * 100) : 0;
  }

  function shortLeft(end) {
    const t = timeLeft(end); if (!t) return '';
    const pad = n => String(n).padStart(2, '0');
    return (t.d ? t.d + 'g ' : '') + pad(t.h) + ':' + pad(t.m) + ':' + pad(t.s);
  }

  function productCard(p, cats) {
    const c = (cats || []).find(x => x.id === p.category);
    const disc = discount(p);
    const out = Number(p.stock) <= 0;
    const tags = [];
    if (disc) tags.push('<span class="tag tag-sale">%' + disc + ' İndirim</span>');
    if (p.popular) tags.push('<span class="tag tag-pop">' + icon('fire') + 'Popüler</span>');
    if (!out && Number(p.stock) > 0 && Number(p.stock) <= 5) tags.push('<span class="tag tag-low">Son ' + Number(p.stock) + ' ürün</span>');
    const timer = timeLeft(p.dealEnd) ? '<div class="deal-timer" data-deal="' + esc(p.dealEnd) + '">' + icon('clock') + '<span>' + shortLeft(p.dealEnd) + '</span></div>' : '';
    return '<article class="product-card reveal" data-id="' + esc(p.id) + '">' +
      '<div class="product-media" data-open="' + esc(p.id) + '">' + productVisual(p, cats) + '<div class="tags">' + tags.join('') + '</div>' + timer + '</div>' +
      '<div class="product-body">' +
      '<span class="product-cat">' + esc(c ? c.name : '') + '</span>' +
      '<h3 class="product-name" data-open="' + esc(p.id) + '">' + esc(p.name) + '</h3>' +
      '<div class="price-row"><span class="price-now">' + money(p.price) + '</span>' + (disc ? '<span class="price-old">' + money(p.oldPrice) + '</span>' : '') + '</div>' +
      (out ? '<button class="btn btn-line btn-sm" disabled>Tükendi</button>' :
        '<button class="btn btn-dark btn-sm" data-add="' + esc(p.id) + '">' + icon('cart') + 'Sepete Ekle</button>') +
      '</div></article>';
  }

  function tickDeals() {
    document.querySelectorAll('[data-deal]').forEach(el => {
      const s = shortLeft(el.dataset.deal);
      if (!s) el.remove(); else el.querySelector('span').textContent = s;
    });
  }
  setInterval(tickDeals, 1000);

  window.AFL = { API, icon, esc, money, waLink, waNumber, loadData, timeLeft, shortLeft, cart, toast, applyCommon, initHeader, reveal, productVisual, productCard, discount, ICONS };
  document.addEventListener('DOMContentLoaded', initHeader);
})();
