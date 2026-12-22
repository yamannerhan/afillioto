/* AFİLLİOTO – Ana sayfa içerikleri (data/site.json'dan)
   3D sahne ayrı modülde (scene3d.js) çalışır; bu dosya metinleri, fiyatları,
   ürünleri, kampanyayı, randevu formunu ve iletişim bilgilerini doldurur. */
(async function () {
  'use strict';
  const { icon, esc, money, waLink, loadData, timeLeft, cart, toast, applyCommon, productCard } = window.AFL;
  let data;
  try { data = await loadData(); } catch (e) { console.error(e); revealAll(); return; }
  const s = data.settings || {};
  applyCommon(data);

  // Başlık: *yıldız* içindeki kelime neon renkte
  if (s.heroTitle) document.getElementById('heroTitle').innerHTML = esc(s.heroTitle).replace(/\*(.+?)\*/g, '<span class="accent">$1</span>');

  // E-posta (boşsa gizle)
  const mail = document.getElementById('mailItem');
  if (mail) { if (s.email) mail.href = 'mailto:' + s.email; else mail.hidden = true; }

  // Hakkımızda özellikleri
  document.getElementById('features').innerHTML = (data.features || []).map(f =>
    '<div class="cy-feat"><span class="fi">' + icon(f.icon) + '</span><div><b>' + esc(f.title) + '</b><small>' + esc(f.text) + '</small></div></div>').join('');

  // Hizmet listeleri (her bölüm kendi hizmetlerini gösterir)
  const services = (data.services || []).filter(x => x.active !== false);
  const used = new Set();
  document.querySelectorAll('[data-services]').forEach(box => {
    const ids = box.dataset.services.split(',');
    const list = ids.map(id => services.find(x => x.id === id)).filter(Boolean);
    list.forEach(x => used.add(x.id));
    box.innerHTML = list.map(svcRow).join('');
  });
  // Panelden yeni eklenen hizmetler yıkama bölümünde görünsün
  const extra = services.filter(x => !used.has(x.id));
  if (extra.length) { const wash = document.querySelector('#yikama [data-services]'); if (wash) wash.insertAdjacentHTML('beforeend', extra.map(svcRow).join('')); }
  function svcRow(sv) {
    return '<div class="svc">' +
      '<span class="svc-ic">' + icon(sv.icon) + '</span>' +
      '<div class="svc-t"><b>' + esc(sv.title) + '</b><small>' + esc(sv.desc) + '</small>' + (sv.duration ? '<em>' + icon('clock') + esc(sv.duration) + '</em>' : '') + '</div>' +
      '<div class="svc-p">' + (Number(sv.price) ? '<small>başlayan</small><b>' + money(sv.price) + '</b>' : '<b>Bilgi alın</b>') +
      '<a class="btn btn-neon btn-sm magnetic" data-magnetic="0.2" target="_blank" rel="noopener" href="' + waLink(s.whatsapp, 'Merhaba AFİLLİOTO, "' + sv.title + '" hizmeti için randevu almak istiyorum.') + '">Randevu</a></div>' +
      '</div>';
  }

  // Randevu formu
  const sel = document.getElementById('bService');
  sel.innerHTML = '<option value="">Hizmet seçin</option>' + services.map(sv => '<option>' + esc(sv.title) + '</option>').join('') + '<option>Diğer</option>';
  const dateIn = document.getElementById('bDate');
  const d0 = new Date(); dateIn.min = d0.getFullYear() + '-' + String(d0.getMonth() + 1).padStart(2, '0') + '-' + String(d0.getDate()).padStart(2, '0');
  document.getElementById('bookingForm').addEventListener('submit', e => {
    e.preventDefault();
    const f = e.target;
    if (!f.name.value.trim() || !f.phone.value.trim()) { toast('Lütfen ad ve telefon girin'); return; }
    const lines = [
      'Merhaba AFİLLİOTO, randevu almak istiyorum.', '',
      'Ad Soyad: ' + f.name.value.trim(),
      'Telefon: ' + f.phone.value.trim(),
      f.service.value ? 'Hizmet: ' + f.service.value : '',
      f.car.value.trim() ? 'Araç: ' + f.car.value.trim() : '',
      f.date.value ? 'Tarih: ' + f.date.value.split('-').reverse().join('.') : '',
      f.note.value.trim() ? 'Not: ' + f.note.value.trim() : ''
    ].filter((l, i) => l || i === 1);
    window.open(waLink(s.whatsapp, lines.join('\n')), '_blank', 'noopener');
  });

  // Kampanya + geri sayım
  const c = data.campaign || {};
  if (c.active && timeLeft(c.endDate)) {
    document.getElementById('cBadge').textContent = c.badge || '%';
    document.getElementById('cTitle').textContent = c.title || 'Kampanya';
    document.getElementById('cText').textContent = c.text || '';
    document.getElementById('countdown').hidden = false;
    const btn = document.getElementById('cBtn');
    btn.textContent = c.buttonText || 'Kampanyayı İncele';
    btn.dataset.waText = 'Merhaba AFİLLİOTO, "' + (c.title || 'kampanya') + '" hakkında bilgi almak istiyorum.';
    btn.href = waLink(s.whatsapp, btn.dataset.waText);
    const pad = n => String(n).padStart(2, '0');
    const tick = () => {
      const t = timeLeft(c.endDate);
      if (!t) { document.getElementById('countdown').hidden = true; clearInterval(iv); return; }
      ['d', 'h', 'm', 's'].forEach(k => { document.querySelector('[data-cd="' + k + '"]').textContent = pad(t[k]); });
    };
    const iv = setInterval(tick, 1000); tick();
  }

  // Popüler ürünler
  const prods = (data.products || []).filter(p => p.active !== false);
  let pop = prods.filter(p => p.popular)
    .concat(prods.filter(p => !p.popular && Number(p.oldPrice) > Number(p.price)))
    .concat(prods.filter(p => !p.popular && !(Number(p.oldPrice) > Number(p.price))));
  pop = pop.slice(0, pop.length >= 8 ? 8 : pop.length >= 4 ? 4 : pop.length);
  const popEl = document.getElementById('popular');
  popEl.innerHTML = pop.map(p => productCard(p, data.categories)).join('');
  popEl.addEventListener('click', e => {
    const add = e.target.closest('[data-add]');
    if (add) { cart.add(add.dataset.add); toast('Ürün sepete eklendi'); return; }
    const op = e.target.closest('[data-open]');
    if (op) location.href = 'magaza.html?urun=' + encodeURIComponent(op.dataset.open);
  });

  // Adımlar
  document.getElementById('steps').innerHTML = (data.steps || []).map(st => '<li><b>' + esc(st.title) + '</b><span>' + esc(st.text) + '</span></li>').join('');

  // SSS + Google için yapılandırılmış veri
  const faq = data.faq || [];
  document.getElementById('faq').innerHTML = faq.map((q, i) => '<details' + (i === 0 ? ' open' : '') + '><summary>' + esc(q.q) + '</summary><p>' + esc(q.a) + '</p></details>').join('');
  if (faq.length) {
    const ld = document.createElement('script'); ld.type = 'application/ld+json';
    ld.textContent = JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(q => ({ '@type': 'Question', name: q.q, acceptedAnswer: { '@type': 'Answer', text: q.a } })) });
    document.head.appendChild(ld);
  }

  // Harita
  {
    let src = '';
    if (s.mapEmbed) { const m = String(s.mapEmbed).match(/src="([^"]+)"/); src = m ? m[1] : String(s.mapEmbed).trim(); }
    if (!/^https:\/\/(www\.)?google\.[a-z.]+\/maps/.test(src) && s.address) src = 'https://www.google.com/maps?q=' + encodeURIComponent(s.address) + '&output=embed';
    const map = document.getElementById('map');
    if (src) {
      // harita, bölüme yaklaşınca yüklenir (açılış hızını korur)
      const io = new IntersectionObserver(es => { if (es[0].isIntersecting) { map.innerHTML = '<iframe src="' + esc(src) + '" loading="lazy" referrerpolicy="no-referrer-when-downgrade" title="AFİLLİOTO konum haritası" allowfullscreen></iframe>'; io.disconnect(); } }, { rootMargin: '400px' });
      io.observe(map);
    } else map.hidden = true;
  }

  // Footer kategorileri
  document.getElementById('footerCats').innerHTML = '<li><a href="magaza.html">Tüm ürünler</a></li>' +
    (data.categories || []).slice(0, 5).map(c => '<li><a href="magaza.html?kategori=' + encodeURIComponent(c.id) + '">' + esc(c.name) + '</a></li>').join('');

  // Bölüm giriş animasyonları
  window.AFL.reveal();
  revealAll();
  function revealAll() {
    const els = document.querySelectorAll('[class*="fx-"]');
    if (!('IntersectionObserver' in window)) { els.forEach(e => e.classList.add('in')); return; }
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.15 });
    els.forEach(e => io.observe(e));
  }

  // Aktif menü (alt menü + üst menü)
  const navLinks = [...document.querySelectorAll('.cy-nav a[href^="#"], .bottom-nav a[href^="#"]')];
  const secs = ['hero', 'yikama', 'kampanya', 'magaza', 'randevu', 'iletisim'].map(id => document.getElementById(id)).filter(Boolean);
  const spy = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    navLinks.forEach(a => a.toggleAttribute('aria-current', a.getAttribute('href') === '#' + e.target.id || (e.target.id === 'yikama' && a.getAttribute('href') === '#hizmetler')));
  }), { rootMargin: '-45% 0px -50% 0px' });
  secs.forEach(x => spy.observe(x));
})();
