/* AFİLLİ Aİ – yönetim paneli asistanı
   Yazılı ya da sesli komutla fiyat değiştirme, ürün/hizmet/kategori ekleme-silme,
   kampanya ve iletişim bilgilerini düzenleme, yayınlama.
   Silme işlemleri onay ister; her uygulamadan sonra "Geri al" vardır. */
(function () {
  'use strict';
  const V = window.AFLVoice, AFL = window.AFL;
  if (!V || !AFL || !AFL.API) return;
  const API = AFL.API, esc = AFL.esc, icon = AFL.icon;
  let root, list, input, built = false, busy = false, history = [], undo = null, mute = false;
  try { mute = JSON.parse(localStorage.getItem('afl_admin_ai_mute') || 'false'); } catch (e) {}

  const wait = setInterval(() => { const A = window.AFLAdmin; if (A && A.loggedIn && A.serverOn()) { clearInterval(wait); check(); } }, 600);

  async function check() {
    try { const j = await (await fetch(API + '/assistant/status', { cache: 'no-store' })).json(); build(j.ready); } catch (e) {}
  }
  window.AFLAdminAI = { refresh: () => { if (root) { root.remove(); built = false; } check(); } };

  function build(ready) {
    if (built) return; built = true;
    root = document.createElement('div'); root.className = 'ai-root ai-admin';
    root.innerHTML =
      '<section class="ai-panel" role="dialog" aria-label="AFİLLİ Aİ panel asistanı" hidden>' +
        '<header class="ai-head"><span class="ai-ava"><img src="assets/img/logo-128.png" alt=""><i class="ai-ring"></i></span>' +
          '<div class="ai-title"><b>AFİLLİ Aİ</b><small class="ai-state">Panel asistanı</small></div>' +
          '<button class="ai-ic ai-mute" title="Ses" aria-label="Ses"></button>' +
          '<button class="ai-ic ai-min" aria-label="Küçült">' + icon('minus') + '</button></header>' +
        '<div class="ai-list" aria-live="polite"></div>' +
        '<div class="ai-chips"><button data-q="Hizmet fiyatlarını listele">Fiyatları göster</button><button data-q="Seramik kaplamayı 7000 lira yap">Fiyat değiştir</button><button data-q="Yeni ürün ekle: ">Ürün ekle</button><button data-q="Yayınla">Yayınla</button></div>' +
        '<form class="ai-form"><input class="ai-in" placeholder="Ör. Motor temizliğini 600 lira yap" autocomplete="off" maxlength="1500" aria-label="Komut">' +
          '<button type="button" class="ai-ic ai-mic" aria-label="Sesle söyle"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button>' +
          '<button class="ai-ic ai-send" aria-label="Gönder">' + icon('arrow') + '</button></form>' +
      '</section>' +
      '<button class="ai-orb" aria-label="AFİLLİ Aİ panel asistanını aç"><span class="ai-orb-in"><img src="assets/img/logo-128.png" alt=""></span><span class="ai-eq"><i></i><i></i><i></i><i></i></span><em>AFİLLİ Aİ</em></button>';
    document.body.appendChild(root);
    list = root.querySelector('.ai-list'); input = root.querySelector('.ai-in');
    const panel = root.querySelector('.ai-panel'), muteBtn = root.querySelector('.ai-mute');
    const paintMute = () => { muteBtn.innerHTML = mute ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 5M22 9l-5 5"/></svg>' : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>'; root.classList.toggle('is-muted', mute); };
    paintMute();
    muteBtn.onclick = () => { mute = !mute; localStorage.setItem('afl_admin_ai_mute', JSON.stringify(mute)); if (mute) V.stop(); paintMute(); };
    root.querySelector('.ai-orb').onclick = () => {
      V.unlock(); panel.hidden = !panel.hidden; root.classList.toggle('is-open', !panel.hidden);
      if (!panel.hidden && !list.children.length) {
        if (ready) bot('Merhaba, ben AFİLLİ Aİ. Fiyat değiştirmek, ürün veya hizmet eklemek ya da silmek için bana yazın veya mikrofona söyleyin. Bitince "yayınla" demeniz yeterli.', true);
        else bot('Önce Gemini anahtarını bir kez girmelisiniz: Sesli Asistan bölümüne gidiyorum.', false, () => window.AFLAdmin.go('asistan'));
      }
      if (!panel.hidden) setTimeout(() => input.focus(), 50);
    };
    root.querySelector('.ai-min').onclick = () => { panel.hidden = true; root.classList.remove('is-open'); };
    root.querySelector('.ai-form').addEventListener('submit', e => { e.preventDefault(); const q = input.value.trim(); if (q) { input.value = ''; send(q); } });
    root.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { const q = b.dataset.q; if (/: $/.test(q)) { input.value = q; input.focus(); } else send(q); });
    root.querySelector('.ai-mic').onclick = () => {
      V.unlock();
      const r = V.listen((t, f, ended) => { input.value = t; if (ended && t.trim()) { input.value = ''; send(t.trim()); } },
        on => { root.classList.toggle('is-listening', on); root.querySelector('.ai-state').textContent = on ? 'Dinliyorum…' : 'Panel asistanı'; });
      if (!r) AFL.toast('Tarayıcınız sesle yazmayı desteklemiyor');
    };
    if (!V.canListen) root.querySelector('.ai-mic').hidden = true;
    V.onPlaying(p => root.classList.toggle('is-speaking', p));
    (function anim() { root.style.setProperty('--lvl', V.level().toFixed(3)); requestAnimationFrame(anim); })();
  }

  function msg(role, html) { const el = document.createElement('div'); el.className = 'ai-msg ' + (role === 'user' ? 'me' : 'bot'); el.innerHTML = html; list.appendChild(el); list.scrollTop = list.scrollHeight; return el; }
  function bot(text, speakIt, then) { const el = msg('model', esc(text)); if (speakIt) speak(text); if (then) setTimeout(then, 900); return el; }
  async function speak(text) {
    if (mute || !text) return;
    try {
      const r = await fetch(API + '/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) });
      const j = await r.json(); if (r.ok) await V.playPCM(j.audio, j.sampleRate); else await V.fallback(text);
    } catch (e) { if (!mute) await V.fallback(text); }
  }
  function typing(on) {
    let t = list.querySelector('.ai-typing');
    if (on && !t) { t = document.createElement('div'); t.className = 'ai-msg bot ai-typing'; t.innerHTML = '<i></i><i></i><i></i>'; list.appendChild(t); list.scrollTop = list.scrollHeight; }
    if (!on && t) t.remove();
    root.querySelector('.ai-state').textContent = on ? 'Düşünüyor…' : 'Panel asistanı';
  }

  async function send(q) {
    if (busy) return; busy = true; V.stop();
    msg('user', esc(q)); typing(true);
    try {
      const A = window.AFLAdmin;
      const res = await A.req('/admin/assistant', { method: 'POST', headers: A.headers({ 'Content-Type': 'application/json' }), body: JSON.stringify({ message: q, history: history.slice(-8), data: A.data }) });
      typing(false);
      history.push({ role: 'user', text: q }, { role: 'model', text: res.say + (res.ops.length ? ' [' + res.ops.length + ' işlem]' : '') });
      const ops = res.ops.filter(o => o.op !== 'publish'), pub = res.ops.some(o => o.op === 'publish');
      const el = bot(res.say, true);
      if (!ops.length && pub) { await doPublish(el); return; }
      if (!ops.length) return;
      const lines = ops.map(describe);
      el.insertAdjacentHTML('beforeend', '<ul class="ai-ops">' + lines.map(l => '<li class="' + (l.del ? 'del' : '') + '">' + esc(l.text) + '</li>').join('') + '</ul>');
      const needsOk = ops.some(o => o.op.startsWith('delete_')) || ops.length > 12;
      const act = document.createElement('div'); act.className = 'ai-act'; el.appendChild(act);
      const run = async () => {
        const n = apply(ops);
        act.innerHTML = '<button class="pri" data-p>Yayınla</button><button data-u>Geri al</button>';
        act.querySelector('[data-u]').onclick = () => { if (undo) { A.data = undo; undo = null; A.markDirty(); A.render(); act.innerHTML = '<small>Geri alındı.</small>'; } };
        act.querySelector('[data-p]').onclick = () => doPublish(el, act);
        AFL.toast(n + ' değişiklik uygulandı' + (pub ? ', yayınlanıyor…' : '. Yayınlamayı unutmayın.'));
        if (pub) await doPublish(el, act);
      };
      if (needsOk) {
        act.innerHTML = '<button class="pri" data-ok>Onayla ve uygula</button><button data-no>Vazgeç</button>';
        act.querySelector('[data-ok]').onclick = run;
        act.querySelector('[data-no]').onclick = () => { act.innerHTML = '<small>İptal edildi.</small>'; };
      } else await run();
    } catch (e) { typing(false); bot(e.message || 'Bir sorun oluştu', false); }
    finally { busy = false; list.scrollTop = list.scrollHeight; }
  }

  async function doPublish(el, act) {
    if (act) act.innerHTML = '<small>Yayınlanıyor…</small>';
    await window.AFLAdmin.publish();
    const ok = /Yayınlandı/.test((document.getElementById('status') || {}).textContent || '');
    if (act) act.innerHTML = '<small>' + (ok ? 'Yayınlandı, değişiklikler sitede.' : 'Yayınlanamadı, üstteki durumu kontrol edin.') + '</small>';
    else bot(ok ? 'Yayınlandı, değişiklikler sitede.' : 'Yayınlanamadı.', true);
  }

  /* ---------------- İşlemleri uygula ---------------- */
  const COLL = { service: 'services', product: 'products', category: 'categories' };
  const NAMEK = { service: 'title', product: 'name', category: 'name' };
  const NUM = ['price', 'oldPrice', 'stock'], BOOL = ['active', 'popular', 'announcementActive', 'assistantEnabled'];
  // "7.000", "7000", "7.000,50", "1,5" gibi Türkçe sayı yazımlarını doğru oku
  function num(v) {
    if (typeof v === 'number') return Math.max(0, Math.round(v));
    let t = String(v).replace(/[^\d.,]/g, '');
    if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(,\d{3})+$/.test(t)) t = t.replace(/,/g, '');
    else t = t.replace(',', '.');
    return Math.max(0, Math.round(Number(t) || 0));
  }
  function clean(f) {
    const o = {};
    for (const [k, v] of Object.entries(f || {})) {
      if (k === 'adminHash' || k === 'vault' || k === 'id') continue;
      if (NUM.includes(k)) o[k] = num(v);
      else if (BOOL.includes(k)) o[k] = v === true || v === 'true' || v === 1;
      else o[k] = typeof v === 'string' ? v.trim() : v;
    }
    if (o.whatsapp) o.whatsapp = String(o.whatsapp).replace(/\D/g, '');
    return o;
  }
  function find(arr, kind, id) {
    let x = arr.find(i => i.id === id);
    if (!x && id) { const n = String(id).toLocaleLowerCase('tr-TR'); x = arr.find(i => String(i[NAMEK[kind]] || '').toLocaleLowerCase('tr-TR').includes(n)); }
    return x;
  }
  function label(kind, id) { const d = window.AFLAdmin.data; const x = find(d[COLL[kind]] || [], kind, id); return x ? x[NAMEK[kind]] : id; }
  function describe(o) {
    const NAMES = { title: 'ad', name: 'ad', desc: 'açıklama', description: 'açıklama', duration: 'süre', category: 'kategori', phone: 'telefon', address: 'adres', hours: 'çalışma saatleri', announcement: 'duyuru', endDate: 'bitiş', text: 'metin', badge: 'rozet', heroTitle: 'başlık', heroText: 'giriş metni', email: 'e-posta', whatsapp: 'WhatsApp' };
    const f = clean(o.fields), skipName = o.op.startsWith('add_');
    const parts = Object.entries(f).filter(([k]) => !(skipName && (k === 'title' || k === 'name'))).map(([k, v]) => (k === 'price' ? 'fiyat ' + v.toLocaleString('tr-TR') + ' TL' : k === 'oldPrice' ? 'eski fiyat ' + v.toLocaleString('tr-TR') + ' TL' : k === 'stock' ? 'stok ' + v : k === 'active' ? (v ? 'sitede göster' : 'gizle') : k === 'popular' ? (v ? 'popüler' : 'popüler değil') : (NAMES[k] || k) + ': ' + String(v).slice(0, 40))).join(', ');
    const [act, kind] = o.op.split('_');
    if (COLL[kind]) {
      if (act === 'update') return { text: label(kind, o.id) + ' → ' + parts };
      if (act === 'add') return { text: 'Yeni ' + ({ service: 'hizmet', product: 'ürün', category: 'kategori' })[kind] + ': ' + (f[NAMEK[kind]] || '') + (parts ? ' (' + parts + ')' : '') };
      if (act === 'delete') return { text: 'Sil: ' + label(kind, o.id), del: true };
    }
    if (o.op === 'update_campaign') return { text: 'Kampanya → ' + parts };
    if (o.op === 'update_settings') return { text: 'Site bilgileri → ' + parts };
    if (o.op === 'add_faq') return { text: 'Yeni SSS: ' + (f.q || '') };
    if (o.op === 'update_faq') return { text: 'SSS #' + (Number(o.id) + 1) + ' güncelle' };
    if (o.op === 'delete_faq') return { text: 'SSS #' + (Number(o.id) + 1) + ' sil', del: true };
    return { text: o.op };
  }
  function apply(ops) {
    const A = window.AFLAdmin, d = A.data;
    undo = JSON.parse(JSON.stringify(d));
    let n = 0;
    for (const o of ops) {
      const f = clean(o.fields), [act, kind] = o.op.split('_');
      if (COLL[kind]) {
        const arr = d[COLL[kind]] = d[COLL[kind]] || [];
        if (act === 'update') { const x = find(arr, kind, o.id); if (x) { Object.assign(x, f); n++; } }
        else if (act === 'add') {
          const base = kind === 'service' ? { icon: 'sparkle', title: '', desc: '', price: 0, duration: '', active: true }
            : kind === 'product' ? { name: '', category: (d.categories[0] || {}).id || '', price: 0, oldPrice: 0, image: '', description: '', stock: 10, popular: false, active: true, dealEnd: '' }
            : { name: '', icon: 'bag' };
          arr.push(Object.assign({ id: A.uid(kind[0]) }, base, f)); n++;
        } else if (act === 'delete') { const x = find(arr, kind, o.id); if (x) { arr.splice(arr.indexOf(x), 1); n++; } }
      } else if (o.op === 'update_campaign') { d.campaign = Object.assign(d.campaign || {}, f); n++; }
      else if (o.op === 'update_settings') { Object.assign(d.settings, f); n++; }
      else if (o.op === 'add_faq') { (d.faq = d.faq || []).push({ q: f.q || '', a: f.a || '' }); n++; }
      else if (o.op === 'update_faq') { const x = (d.faq || [])[Number(o.id)]; if (x) { Object.assign(x, f); n++; } }
      else if (o.op === 'delete_faq') { const i = Number(o.id); if (d.faq && d.faq[i]) { d.faq.splice(i, 1); n++; } }
    }
    A.markDirty(); A.render();
    return n;
  }
})();
