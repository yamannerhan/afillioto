/* AFİLLİOTO – Ana sayfa */
(async function () {
  'use strict';
  const { icon, esc, money, waLink, loadData, timeLeft, cart, toast, applyCommon, reveal, productCard } = window.AFL;
  let data;
  try { data = await loadData(); } catch (e) { console.error(e); return; }
  const s = data.settings || {};
  applyCommon(data);

  // Hero başlığı: *yıldız* içindeki kelime altın renkte görünür
  if (s.heroTitle) {
    document.getElementById('heroTitle').innerHTML = esc(s.heroTitle).replace(/\*(.+?)\*/g, '<span class="accent">$1</span>');
  }

  // Ana sayfa görseli (yönetim panelinden değiştirilebilir)
  {
    const src = s.heroImage || 'assets/img/hero-car.webp';
    const img = document.getElementById('heroImg');
    if (img) { img.src = src; document.getElementById('heroCar').style.setProperty('--car-mask', 'url("' + src.replace(/"/g, '') + '")'); }
  }

  // Özellikler
  document.getElementById('features').innerHTML = (data.features || []).map(f =>
    '<div class="feature"><span class="fi">' + icon(f.icon) + '</span><div><h3>' + esc(f.title) + '</h3><p>' + esc(f.text) + '</p></div></div>').join('');

  // Hizmetler
  const services = (data.services || []).filter(x => x.active !== false);
  document.getElementById('services').innerHTML = services.map(sv =>
    '<article class="service-card reveal">' +
    '<span class="si">' + icon(sv.icon) + '</span>' +
    '<h3>' + esc(sv.title) + '</h3><p>' + esc(sv.desc) + '</p>' +
    '<div class="service-foot">' +
    '<div class="price">' + (Number(sv.price) ? '<small>başlayan fiyatlarla</small>' + money(sv.price) : '<small>fiyat</small>Bilgi alın') + '</div>' +
    (sv.duration ? '<span class="dur">' + icon('clock') + esc(sv.duration) + '</span>' : '') +
    '</div>' +
    '<a class="link" href="' + waLink(s.whatsapp, 'Merhaba AFİLLİOTO, "' + sv.title + '" hizmeti için randevu almak istiyorum.') + '" target="_blank" rel="noopener">Randevu al ' + icon('arrow') + '</a>' +
    '</article>').join('');

  // Randevu formu hizmet listesi
  const sel = document.getElementById('bService');
  sel.innerHTML = '<option value="">Hizmet seçin</option>' + services.map(sv => '<option>' + esc(sv.title) + '</option>').join('') + '<option>Diğer</option>';
  const dateIn = document.getElementById('bDate');
  dateIn.min = new Date().toISOString().slice(0, 10);

  document.getElementById('bookingForm').addEventListener('submit', e => {
    e.preventDefault();
    const f = e.target;
    if (!f.name.value.trim() || !f.phone.value.trim()) { toast('Lütfen ad ve telefon girin'); return; }
    const lines = [
      'Merhaba AFİLLİOTO, randevu almak istiyorum.',
      '',
      'Ad Soyad: ' + f.name.value.trim(),
      'Telefon: ' + f.phone.value.trim(),
      f.service.value ? 'Hizmet: ' + f.service.value : '',
      f.car.value.trim() ? 'Araç: ' + f.car.value.trim() : '',
      f.date.value ? 'Tarih: ' + new Date(f.date.value).toLocaleDateString('tr-TR') : '',
      f.note.value.trim() ? 'Not: ' + f.note.value.trim() : ''
    ].filter((l, i) => l || i === 1);
    window.open(waLink(s.whatsapp, lines.join('\n')), '_blank', 'noopener');
  });

  // Kampanya + geri sayım
  const c = data.campaign || {};
  const box = document.getElementById('kampanya');
  if (c.active && timeLeft(c.endDate)) {
    box.hidden = false;
    document.getElementById('cBadge').textContent = c.badge || '';
    document.getElementById('cTitle').textContent = c.title || '';
    document.getElementById('cText').textContent = c.text || '';
    const btn = document.getElementById('cBtn');
    btn.textContent = c.buttonText || 'Kampanyadan Yararlan';
    btn.dataset.waText = 'Merhaba AFİLLİOTO, "' + (c.title || 'kampanya') + '" hakkında bilgi almak istiyorum.';
    btn.href = waLink(s.whatsapp, btn.dataset.waText);
    const pad = n => String(n).padStart(2, '0');
    const tick = () => {
      const t = timeLeft(c.endDate);
      if (!t) { box.hidden = true; clearInterval(iv); return; }
      ['d', 'h', 'm', 's'].forEach(k => { document.querySelector('[data-cd="' + k + '"]').textContent = pad(t[k]); });
    };
    const iv = setInterval(tick, 1000); tick();
  }

  // Popüler ürünler
  const prods = (data.products || []).filter(p => p.active !== false);
  // Önce popüler, sonra indirimli, sonra diğerleri; 4'ün katı olacak şekilde en fazla 8 ürün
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
  if (!pop.length) document.getElementById('populer').hidden = true;

  // Adımlar
  document.getElementById('steps').innerHTML = (data.steps || []).map(st =>
    '<div class="step reveal"><h3>' + esc(st.title) + '</h3><p>' + esc(st.text) + '</p></div>').join('');

  // SSS
  const faq = data.faq || [];
  document.getElementById('faq').innerHTML = faq.map((q, i) =>
    '<details class="reveal"' + (i === 0 ? ' open' : '') + '><summary>' + esc(q.q) + '</summary><p>' + esc(q.a) + '</p></details>').join('');
  if (!faq.length) document.getElementById('sss').hidden = true;
  else {
    const ld = document.createElement('script'); ld.type = 'application/ld+json';
    ld.textContent = JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(q => ({ '@type': 'Question', name: q.q, acceptedAnswer: { '@type': 'Answer', text: q.a } })) });
    document.head.appendChild(ld);
  }

  // Harita: yerleştirme kodu varsa onu, yoksa adresten otomatik harita
  {
    let src = '';
    if (s.mapEmbed) { const m = String(s.mapEmbed).match(/src="([^"]+)"/); src = m ? m[1] : String(s.mapEmbed).trim(); }
    if (!/^https:\/\/(www\.)?google\.[a-z.]+\/maps/.test(src) && s.address) src = 'https://www.google.com/maps?q=' + encodeURIComponent(s.address) + '&output=embed';
    if (src) document.getElementById('map').innerHTML = '<iframe src="' + esc(src) + '" loading="lazy" referrerpolicy="no-referrer-when-downgrade" title="AFİLLİOTO konum haritası" allowfullscreen></iframe>';
    else document.getElementById('konum').hidden = true;
  }

  // Footer kategorileri
  document.getElementById('footerCats').innerHTML = '<li><a href="magaza.html">Tüm ürünler</a></li>' +
    (data.categories || []).slice(0, 5).map(c => '<li><a href="magaza.html?kategori=' + encodeURIComponent(c.id) + '">' + esc(c.name) + '</a></li>').join('');

  reveal();
})();
