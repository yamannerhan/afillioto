/* AFİLLİOTO – Yönetim paneli
   Tüm içerik data/site.json dosyasında tutulur.
   "Yayınla" butonu bu dosyayı GitHub API ile depoya kaydeder; GitHub Pages ~1 dk içinde siteyi günceller. */
(function () {
  'use strict';
  const { icon, esc, money, toast, productVisual, discount } = window.AFL;

  const LS = { draft: 'afl_draft', dirty: 'afl_dirty', gh: 'afl_github', session: 'afl_admin' };
  const DEFAULT_HASH = 'a8d773b5865cc76b46226a63b78ee894f6c83bf1905684b1badb6a4f363a386c';
  const ICON_CHOICES = ['drop', 'sparkle', 'shield', 'seat', 'tire', 'engine', 'spray', 'film', 'perfume', 'car', 'bolt', 'wrench', 'calendar', 'bag', 'clock', 'star', 'gift', 'fire', 'check'];

  let data = null;       // çalışan veri
  let remoteSha = null;  // GitHub'daki dosyanın sürümü
  let current = 'dash';

  const $ = s => document.querySelector(s);
  const ls = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toast('Tarayıcı depolama alanı dolu'); } },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  const cap = t => t.charAt(0).toLocaleUpperCase('tr-TR') + t.slice(1);
  const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

  async function sha256(text) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  }

  /* ---------------- GitHub ---------------- */
  const gh = {
    cfg() { return ls.get(LS.gh, { owner: '', repo: '', branch: 'main', token: '' }); },
    ready() { const c = gh.cfg(); return !!(c.owner && c.repo && c.token); },
    url(path) { const c = gh.cfg(); return 'https://api.github.com/repos/' + encodeURIComponent(c.owner) + '/' + encodeURIComponent(c.repo) + (path || ''); },
    headers(extra) { return Object.assign({ Authorization: 'Bearer ' + gh.cfg().token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, extra || {}); },
    async getFile(path) {
      const c = gh.cfg();
      const r = await fetch(gh.url('/contents/' + path + '?ref=' + encodeURIComponent(c.branch || 'main') + '&t=' + Date.now()), { headers: gh.headers(), cache: 'no-store' });
      if (r.status === 404) return null;
      if (!r.ok) { let m = ''; try { m = (await r.clone().json()).message || ''; } catch (e) {} throw new Error('Okuma hatası (' + r.status + ')' + (m ? ': ' + m : '')); }
      return r.json();
    },
    async putFile(path, base64, message) {
      const c = gh.cfg();
      const attempt = async () => {
        const ex = await gh.getFile(path);
        const body = { message, content: base64, branch: c.branch || 'main' };
        if (ex && ex.sha) body.sha = ex.sha;
        return fetch(gh.url('/contents/' + path), { method: 'PUT', headers: gh.headers({ 'Content-Type': 'application/json' }), body: JSON.stringify(body) });
      };
      let r = await attempt();
      if (r.status === 409 || r.status === 422) r = await attempt();
      if (!r.ok) {
        let msg = r.status;
        try { msg = (await r.json()).message || msg; } catch (e) {}
        if (r.status === 401) msg = 'Token geçersiz veya süresi dolmuş';
        if (r.status === 403 || r.status === 404) msg = 'Token bu depoya yazma iznine sahip değil (Contents: Read and write gerekli)';
        throw new Error(msg);
      }
      return r.json();
    }
  };

  function b64utf8(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = ''; const CH = 0x8000;
    for (let i = 0; i < bytes.length; i += CH) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
    return btoa(bin);
  }
  function fromB64utf8(b64) {
    const bin = atob(b64.replace(/\n/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  /* ---------------- Kayıt sunucusu (anahtarsız) ---------------- */
  const API = window.AFL.API;
  const PWKEY = 'afl_pw', PWNEW = 'afl_pw_new';
  const srv = {
    on: () => !!API,
    headers(extra) { return Object.assign({ 'X-Afl-Pass': sessionStorage.getItem(PWKEY) || '' }, extra || {}); },
    async req(path, init) {
      let r;
      try { r = await fetch(API + path, Object.assign({ cache: 'no-store' }, init)); }
      catch (e) { throw new Error('Kayıt sunucusuna ulaşılamadı. İnternet bağlantınızı kontrol edin.'); }
      let j = {}; try { j = await r.json(); } catch (e) {}
      if (!r.ok) { if (r.status === 401) { sessionStorage.removeItem(LS.session); } throw new Error(j.error || ('Sunucu hatası ' + r.status)); }
      return j;
    },
    async load() { const r = await fetch(API + '/data', { cache: 'no-store' }); if (!r.ok) throw new Error('Sunucu hatası ' + r.status); return r.json(); },
    save(d) { return srv.req('/data', { method: 'PUT', headers: srv.headers({ 'Content-Type': 'application/json' }), body: JSON.stringify(d) }); },
    img(name, b64, type) { return srv.req('/img?name=' + encodeURIComponent(name), { method: 'PUT', headers: srv.headers({ 'Content-Type': 'application/json' }), body: JSON.stringify({ content: b64, type }) }); }
  };
  const canPublish = () => srv.on() || gh.ready();

  async function loadRemote() {
    if (srv.on()) { try { return await srv.load(); } catch (e) { console.warn(e); toast('Kayıt sunucusundan okunamadı, sitedeki veri kullanılıyor'); } }
    if (gh.ready()) {
      try {
        const f = await gh.getFile('data/site.json');
        if (f) { remoteSha = f.sha; return JSON.parse(fromB64utf8(f.content)); }
      } catch (e) { console.warn(e); toast('GitHub\'dan okunamadı, sitedeki veri kullanılıyor'); }
    }
    const r = await fetch('data/site.json?v=' + Date.now(), { cache: 'no-store' });
    return r.json();
  }

  /* ---------------- Durum ---------------- */
  function markDirty() {
    ls.set(LS.draft, data); ls.set(LS.dirty, true); setStatus();
  }
  function setStatus(msg, cls) {
    const st = $('#status');
    if (msg) { st.textContent = msg; st.className = 'status ' + (cls || ''); return; }
    const dirty = ls.get(LS.dirty, false);
    st.textContent = dirty ? 'Yayınlanmamış değişiklikler var' : 'Site güncel';
    st.className = 'status ' + (dirty ? 'dirty' : 'ok');
  }

  /* ---------------- Giriş ---------------- */
  async function init() {
    try { data = await loadRemote(); } catch (e) { $('#loginErr').textContent = 'Veri yüklenemedi.'; $('#loginErr').hidden = false; return; }
    const sess = sessionStorage.getItem(LS.session);
    if (sess && sess === (data.settings || {}).adminHash && (!srv.on() || sessionStorage.getItem(PWKEY))) return openApp();
    $('#loginForm').addEventListener('submit', async e => {
      e.preventDefault();
      const h = await sha256($('#pw').value);
      if (h === data.settings.adminHash) { sessionStorage.setItem(LS.session, h); sessionStorage.setItem(PWKEY, $('#pw').value); openApp(); }
      else { $('#loginErr').hidden = false; $('#pw').select(); }
    });
    $('#pw').focus();
  }

  function openApp() {
    $('#login').hidden = true; $('#app').hidden = false;
    const draft = ls.get(LS.draft, null);
    if (draft && ls.get(LS.dirty, false) && JSON.stringify(draft) !== JSON.stringify(data)) {
      $('#draftBar').hidden = false;
      $('#useDraft').onclick = () => { data = draft; $('#draftBar').hidden = true; render(); setStatus(); };
      $('#dropDraft').onclick = () => { ls.del(LS.draft); ls.set(LS.dirty, false); $('#draftBar').hidden = true; setStatus(); };
    } else { ls.set(LS.dirty, false); ls.set(LS.draft, data); }
    buildNav(); render(); setStatus();
    $('#publishBtn').onclick = publish;
    $('#previewBtn').onclick = () => ls.set(LS.draft, data);
    $('#logout').onclick = () => { sessionStorage.removeItem(LS.session); sessionStorage.removeItem(PWKEY); location.reload(); };
    window.addEventListener('beforeunload', e => { if (ls.get(LS.dirty, false)) { e.preventDefault(); e.returnValue = ''; } });
  }

  async function publish() {
    if (!canPublish()) { toast('Önce GitHub bağlantısını kurun'); go('github'); return; }
    const btn = $('#publishBtn'); btn.disabled = true; btn.textContent = 'Yayınlanıyor…';
    if (srv.on()) {
      setStatus('Kaydediliyor…');
      try {
        await srv.save(data);
        if (sessionStorage.getItem(PWNEW)) { sessionStorage.setItem(PWKEY, sessionStorage.getItem(PWNEW)); sessionStorage.removeItem(PWNEW); }
        ls.set(LS.dirty, false); ls.set(LS.draft, data);
        setStatus('Yayınlandı · değişiklikler sitede', 'ok');
        toast('Yayınlandı! Değişiklikler hemen sitede.');
      } catch (e) { setStatus('Yayınlanamadı: ' + e.message, 'dirty'); toast('Hata: ' + e.message); }
      finally { btn.disabled = false; btn.textContent = 'Yayınla'; }
      return;
    }
    setStatus('GitHub\'a kaydediliyor…');
    try {
      const res = await gh.putFile('data/site.json', b64utf8(JSON.stringify(data, null, 2) + '\n'), 'Yönetim paneli güncellemesi');
      remoteSha = res.content && res.content.sha;
      ls.set(LS.dirty, false); ls.set(LS.draft, data);
      setStatus('Yayınlandı · site ~1 dakika içinde güncellenir', 'ok');
      toast('Yayınlandı! Değişiklikler 1-2 dakika içinde sitede.');
    } catch (e) {
      setStatus('Yayınlanamadı: ' + e.message, 'dirty');
      const viaBridge = gh.cfg().token === 'sunucuda-saklaniyor';
      toast(viaBridge ? 'Kayıt sunucusu yanıt vermedi. Değişiklikleriniz bu cihazda saklandı. GitHub Bağlantısı bölümünden kendi anahtarınızı girerek yayınlayabilirsiniz.' : 'Hata: ' + e.message);
      if (viaBridge) setTimeout(() => go('github'), 1200);
    } finally { btn.disabled = false; btn.textContent = 'Yayınla'; }
  }

  /* ---------------- Menü ---------------- */
  const PAGES = [
    { id: 'dash', title: 'Genel Bakış', icon: 'star' },
    { id: 'genel', title: 'Site & Ana Sayfa', icon: 'car' },
    { id: 'iletisim', title: 'WhatsApp & İletişim', icon: 'whatsapp' },
    { id: 'kampanya', title: 'Kampanya & Geri Sayım', icon: 'clock' },
    { id: 'hizmetler', title: 'Hizmetler', icon: 'wrench' },
    { id: 'urunler', title: 'Ürünler', icon: 'bag' },
    { id: 'kategoriler', title: 'Kategoriler', icon: 'film' },
    { id: 'icerik', title: 'Özellik · Adım · SSS', icon: 'sparkle' },
    { id: 'asistan', title: 'Sesli Asistan (AFİLLİ Aİ)', icon: 'star' },
    { id: 'github', title: 'GitHub Bağlantısı', icon: 'bolt' },
    { id: 'guvenlik', title: 'Şifre Değiştir & Yedek', icon: 'shield' }
  ];
  function buildNav() {
    $('#sideNav').innerHTML = PAGES.filter(p => !(srv.on() && p.id === 'github')).map(p => '<button data-go="' + p.id + '">' + icon(p.icon) + '<span>' + p.title + '</span></button>').join('');
    $('#sideNav').onclick = e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); };
  }
  function go(id) { current = id; render(); window.scrollTo(0, 0); }

  function render() {
    const p = PAGES.find(x => x.id === current);
    $('#pageTitle').textContent = p.title;
    document.querySelectorAll('#sideNav button').forEach(b => b.classList.toggle('active', b.dataset.go === current));
    const b = document.querySelector('#sideNav button.active'); if (b && b.scrollIntoView) b.scrollIntoView({ block: 'nearest', inline: 'center' });
    const c = $('#content'); c.innerHTML = '';
    VIEWS[current](c);
  }

  /* ---------------- Form yardımcıları ---------------- */
  function fieldHTML(f, val) {
    const id = 'f_' + f.k;
    const help = f.help ? '<small class="help">' + f.help + '</small>' : '';
    const cls = 'field' + (f.full ? ' full' : '');
    if (f.type === 'switch') return '<div class="' + cls + '"><label class="switch"><input type="checkbox" data-k="' + f.k + '"' + (val ? ' checked' : '') + '>' + esc(f.label) + '</label>' + help + '</div>';
    if (f.type === 'textarea') return '<div class="' + cls + '"><label for="' + id + '">' + esc(f.label) + '</label><textarea id="' + id + '" data-k="' + f.k + '" rows="' + (f.rows || 3) + '">' + esc(val) + '</textarea>' + help + '</div>';
    if (f.type === 'select') {
      const opts = (typeof f.options === 'function' ? f.options() : f.options);
      return '<div class="' + cls + '"><label for="' + id + '">' + esc(f.label) + '</label><select id="' + id + '" data-k="' + f.k + '">' + opts.map(o => '<option value="' + esc(o.v) + '"' + (String(o.v) === String(val) ? ' selected' : '') + '>' + esc(o.t) + '</option>').join('') + '</select>' + help + '</div>';
    }
    if (f.type === 'icon') return '<div class="' + cls + ' full"><label>' + esc(f.label) + '</label><input type="hidden" data-k="' + f.k + '" value="' + esc(val) + '"><div class="icon-pick">' + ICON_CHOICES.map(n => '<button type="button" data-icon="' + n + '" class="' + (n === val ? 'on' : '') + '" title="' + n + '">' + icon(n) + '</button>').join('') + '</div></div>';
    if (f.type === 'image') return '<div class="' + cls + ' full"><label>' + esc(f.label) + '</label><div class="img-field"><div class="img-prev" data-prev>' + (val ? '<img src="' + esc(val) + '" alt="">' : 'Görsel yok') + '</div><div class="img-ctrl"><input data-k="' + f.k + '" value="' + esc(val) + '" placeholder="Görsel adresi (URL) veya yükleyin"><div class="img-btns"><label class="btn btn-dark btn-sm" style="cursor:pointer">' + icon('plus') + 'Fotoğraf yükle<input type="file" accept="image/*" data-upload hidden></label><button type="button" class="btn btn-line btn-sm" data-clearimg>Kaldır</button></div><small class="help">Fotoğraf otomatik küçültülür ve GitHub deponuza yüklenir.</small></div></div></div>';
    const type = f.type || 'text';
    return '<div class="' + cls + '"><label for="' + id + '">' + esc(f.label) + '</label><input id="' + id + '" type="' + type + '" data-k="' + f.k + '" value="' + esc(val) + '"' + (f.ph ? ' placeholder="' + esc(f.ph) + '"' : '') + (type === 'number' ? ' inputmode="decimal" step="any" min="0"' : '') + '>' + help + '</div>';
  }
  function readField(el, f) {
    if (f.type === 'switch') return el.checked;
    if (f.type === 'number') return el.value === '' ? 0 : Number(el.value);
    return el.value.trim();
  }
  function bindFields(root, fields, obj, onChange) {
    fields.forEach(f => {
      const el = root.querySelector('[data-k="' + f.k + '"]'); if (!el) return;
      const ev = f.type === 'switch' || f.type === 'select' ? 'change' : 'input';
      el.addEventListener(ev, () => { obj[f.k] = readField(el, f); onChange && onChange(); });
    });
    bindIconPick(root, obj, onChange);
    bindImage(root, obj, onChange);
  }
  function bindIconPick(root, obj, onChange) {
    root.querySelectorAll('.icon-pick').forEach(pick => {
      pick.addEventListener('click', e => {
        const b = e.target.closest('[data-icon]'); if (!b) return;
        pick.querySelectorAll('button').forEach(x => x.classList.remove('on')); b.classList.add('on');
        const hid = pick.parentElement.querySelector('input[type=hidden]');
        hid.value = b.dataset.icon; if (obj) { obj[hid.dataset.k] = b.dataset.icon; onChange && onChange(); }
      });
    });
  }
  function bindImage(root, obj, onChange) {
    root.querySelectorAll('.img-field').forEach(box => {
      const inp = box.querySelector('[data-k]'), prev = box.querySelector('[data-prev]');
      const show = src => { prev.innerHTML = src ? '<img src="' + esc(src) + '" alt="">' : 'Görsel yok'; };
      inp.addEventListener('change', () => show(inp.value.trim()));
      box.querySelector('[data-clearimg]').onclick = () => { inp.value = ''; show(''); if (obj) { obj[inp.dataset.k] = ''; onChange && onChange(); } };
      box.querySelector('[data-upload]').addEventListener('change', async e => {
        const file = e.target.files[0]; if (!file) return;
        if (!canPublish()) { toast('Fotoğraf yüklemek için önce GitHub bağlantısını kurun'); return; }
        prev.innerHTML = 'Yükleniyor…';
        try {
          const { b64, dataUrl } = await compress(file, inp.dataset.k === 'heroImage' ? 1600 : 1200);
          const ext = dataUrl.startsWith('data:image/webp') ? 'webp' : dataUrl.startsWith('data:image/png') ? 'png' : 'jpg';
          let name = 'assets/img/uploads/' + Date.now().toString(36) + '.' + ext;
          if (srv.on()) name = (await srv.img(Date.now().toString(36) + '.' + ext, b64, 'image/' + (ext === 'jpg' ? 'jpeg' : ext))).url;
          else await gh.putFile(name, b64, 'Görsel yüklendi');
          inp.value = name; prev.innerHTML = '<img src="' + dataUrl + '" alt="">';
          if (obj) { obj[inp.dataset.k] = name; onChange && onChange(); }
          toast('Görsel yüklendi');
        } catch (err) { show(inp.value); toast('Yüklenemedi: ' + err.message); }
        e.target.value = '';
      });
    });
  }
  function compress(file, max = 1200) {
    return new Promise((res, rej) => {
      const img = new Image(); const url = URL.createObjectURL(file);
      img.onload = () => {
        const sc = Math.min(1, max / Math.max(img.width, img.height));
        const cv = document.createElement('canvas'); cv.width = Math.round(img.width * sc); cv.height = Math.round(img.height * sc);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        let dataUrl = cv.toDataURL('image/webp', 0.84);
        if (!dataUrl.startsWith('data:image/webp')) dataUrl = cv.toDataURL(/png|webp|gif/.test(file.type) ? 'image/png' : 'image/jpeg', 0.85);
        URL.revokeObjectURL(url);
        res({ dataUrl, b64: dataUrl.split(',')[1] });
      };
      img.onerror = () => rej(new Error('Görsel okunamadı'));
      img.src = url;
    });
  }

  function formPanel(container, title, hint, fields, obj) {
    const el = document.createElement('div'); el.className = 'panel';
    el.innerHTML = '<h3>' + esc(title) + '</h3>' + (hint ? '<p class="hint">' + hint + '</p>' : '') + '<div class="fgrid">' + fields.map(f => fieldHTML(f, obj[f.k])).join('') + '</div>';
    container.appendChild(el);
    bindFields(el, fields, obj, markDirty);
    return el;
  }

  /* ---------------- Liste düzenleyici ---------------- */
  const modal = $('#editModal'), overlay = $('#overlay');
  function closeModal() { modal.classList.remove('show'); overlay.classList.remove('show'); modal.setAttribute('aria-hidden', 'true'); document.body.style.overflow = ''; }
  overlay.addEventListener('click', closeModal);
  modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });
  modal.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeModal));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });

  function editItem(title, fields, item, onSave) {
    const tmp = JSON.parse(JSON.stringify(item));
    $('#editTitle').textContent = title;
    $('#editBody').innerHTML = '<div class="fgrid">' + fields.map(f => fieldHTML(f, tmp[f.k])).join('') + '</div>';
    bindFields($('#editBody'), fields, tmp);
    modal.classList.add('show'); overlay.classList.add('show'); modal.setAttribute('aria-hidden', 'false'); document.body.style.overflow = 'hidden';
    const first = $('#editBody').querySelector('input:not([type=hidden]):not([type=checkbox]),textarea'); if (first) setTimeout(() => first.focus(), 50);
    $('#editForm').onsubmit = e => {
      e.preventDefault();
      const req = fields.find(f => f.required && !String(tmp[f.k] || '').trim());
      if (req) { toast('"' + req.label + '" alanı zorunlu'); return; }
      onSave(tmp); closeModal(); markDirty(); render();
    };
  }

  function listPanel(container, cfg) {
    const arr = cfg.get();
    const el = document.createElement('div'); el.className = 'panel';
    el.innerHTML = '<div class="panel-head"><div><h3>' + esc(cfg.title) + ' <span style="color:var(--muted);font-weight:600">(' + arr.length + ')</span></h3>' + (cfg.hint ? '<p>' + cfg.hint + '</p>' : '') + '</div>' +
      '<div style="display:flex;gap:.5rem;flex-wrap:wrap">' + (cfg.search ? '<input class="search-mini" placeholder="Ara…" data-search>' : '') +
      '<button class="btn btn-dark btn-sm" data-new>' + icon('plus') + 'Yeni ekle</button></div></div><div class="list" data-list></div>';
    container.appendChild(el);
    const listEl = el.querySelector('[data-list]');
    let q = '';
    const draw = () => {
      const rows = arr.map((it, i) => ({ it, i })).filter(({ it }) => !q || JSON.stringify(it).toLocaleLowerCase('tr-TR').includes(q));
      listEl.innerHTML = rows.length ? rows.map(({ it, i }) =>
        '<div class="row' + (it.active === false ? ' off' : '') + '">' + cfg.thumb(it) + '<div><div class="row-title">' + esc(cfg.label(it)) + '</div><div class="row-sub">' + (cfg.sub ? cfg.sub(it) : '') + '</div></div>' +
        '<div class="row-actions">' +
        '<button class="mini" data-up="' + i + '" title="Yukarı"' + (i === 0 ? ' disabled' : '') + '><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 15l6-6 6 6"/></svg></button>' +
        '<button class="mini" data-down="' + i + '" title="Aşağı"' + (i === arr.length - 1 ? ' disabled' : '') + '><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 9l6 6 6-6"/></svg></button>' +
        (cfg.copy ? '<button class="mini" data-copy="' + i + '" title="Kopyala"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg></button>' : '') +
        '<button class="mini" data-edit="' + i + '" title="Düzenle">' + icon('edit') + '</button>' +
        '<button class="mini danger" data-del="' + i + '" title="Sil">' + icon('trash') + '</button>' +
        '</div></div>').join('') : '<p class="hint" style="color:var(--muted);margin:0">Kayıt yok.</p>';
    };
    draw();
    const s = el.querySelector('[data-search]'); if (s) s.addEventListener('input', () => { q = s.value.toLocaleLowerCase('tr-TR'); draw(); });
    el.querySelector('[data-new]').onclick = () => editItem('Yeni ' + cfg.single, cfg.fields, cfg.blank(), it => { arr.unshift(it); });
    listEl.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b || b.disabled) return;
      const d = b.dataset;
      if (d.edit != null) editItem(cap(cfg.single) + ' düzenle', cfg.fields, arr[d.edit], it => { arr[d.edit] = it; });
      if (d.del != null) { if (confirm('"' + cfg.label(arr[d.del]) + '" silinsin mi?')) { if (cfg.onDelete) cfg.onDelete(arr[d.del]); arr.splice(d.del, 1); markDirty(); render(); } }
      if (d.copy != null) { const c = JSON.parse(JSON.stringify(arr[d.copy])); if (c.id) c.id = uid(cfg.idPrefix || 'x'); c[cfg.nameKey || 'name'] += ' (kopya)'; arr.splice(+d.copy + 1, 0, c); markDirty(); render(); }
      if (d.up != null) { const i = +d.up; [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]]; markDirty(); draw(); }
      if (d.down != null) { const i = +d.down; [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]]; markDirty(); draw(); }
    });
  }
  const iconThumb = it => '<div class="row-thumb">' + icon(it.icon) + '</div>';

  /* ---------------- Sayfalar ---------------- */
  const catOptions = () => (data.categories || []).map(c => ({ v: c.id, t: c.name }));

  const VIEWS = {
    dash(c) {
      const P = data.products || [];
      const camp = data.campaign || {};
      const t = window.AFL.timeLeft(camp.endDate);
      c.innerHTML =
        '<div class="stats">' +
        '<div class="stat"><b>' + P.filter(p => p.active !== false).length + '</b><span>Aktif ürün</span></div>' +
        '<div class="stat"><b>' + P.filter(p => discount(p)).length + '</b><span>İndirimli ürün</span></div>' +
        '<div class="stat"><b>' + (data.services || []).filter(s => s.active !== false).length + '</b><span>Hizmet</span></div>' +
        '<div class="stat"><b>' + P.filter(p => Number(p.stock) <= 5).length + '</b><span>Stoku azalan</span></div>' +
        '</div>';
      const notes = document.createElement('div'); notes.className = 'panel';
      const warn = [];
      if (data.settings.adminHash === DEFAULT_HASH) warn.push('<div class="notice warn"><b>Varsayılan şifre kullanılıyor.</b> Güvenliğiniz için <a href="#" data-go="guvenlik" style="text-decoration:underline">Şifre Değiştir & Yedek</a> bölümünden kendinize özel bir şifre belirleyin.</div>');
      if (!canPublish()) warn.push('<div class="notice warn"><b>GitHub bağlantısı yok.</b> Değişiklikleri siteye yayınlamak için <a href="#" data-go="github" style="text-decoration:underline">GitHub Bağlantısı</a> bölümünü doldurun.</div>');
      if (/^90500{7,}/.test(String(data.settings.whatsapp))) warn.push('<div class="notice warn"><b>WhatsApp numarası örnek numara.</b> <a href="#" data-go="iletisim" style="text-decoration:underline">WhatsApp & İletişim</a> bölümünden kendi numaranızı girin.</div>');
      warn.push('<div class="notice info"><b>Kampanya:</b> ' + (camp.active ? (t ? 'Aktif · bitmesine ' + t.d + ' gün ' + t.h + ' saat' : 'Süresi dolmuş, sitede gizli') : 'Kapalı') + '</div>');
      warn.push('<div class="notice info"><b>Nasıl çalışır?</b> Yaptığınız her değişiklik önce bu cihazda taslak olarak saklanır. <b>Önizle</b> ile kontrol edin, hazır olunca sağ üstteki <b>Yayınla</b> butonuna basın. Site 1-2 dakika içinde güncellenir.</div>');
      notes.innerHTML = '<h3>Durum</h3><div style="display:grid;gap:.6rem;margin-top:.75rem">' + warn.join('') + '</div>';
      c.appendChild(notes);
      notes.addEventListener('click', e => { const a = e.target.closest('[data-go]'); if (a) { e.preventDefault(); go(a.dataset.go); } });
    },

    genel(c) {
      const s = data.settings;
      formPanel(c, 'Görseller', 'Ana sayfadaki büyük görseli (araç) ve logoyu buradan değiştirin. Arka planı şeffaf PNG/WebP önerilir. Yüklediğiniz görseller otomatik küçültülür. Değişiklikten sonra <b>Yayınla</b>\'ya basın.', [
        { k: 'heroImage', label: 'Ana sayfa büyük görseli', type: 'image' },
        { k: 'logo', label: 'Logo (boş bırakılırsa standart logo kullanılır)', type: 'image' }
      ], s);
      formPanel(c, 'Marka', null, [
        { k: 'siteName', label: 'Site adı' },
        { k: 'slogan', label: 'Alt slogan (footer)' }
      ], s);
      formPanel(c, 'Ana sayfa giriş (Hero)', 'Başlıkta <b>*yıldız*</b> içine aldığınız kelime mavi renkte görünür. Örn: Aracınız *afilli*, siz rahat.', [
        { k: 'heroBadge', label: 'Üst etiket' },
        { k: 'heroTitle', label: 'Büyük başlık', full: true },
        { k: 'heroText', label: 'Açıklama', type: 'textarea', full: true }
      ], s);
      formPanel(c, 'Hakkımızda', 'Ana sayfadaki Hakkımızda bölümünün başlığı ve metni.', [
        { k: 'aboutTitle', label: 'Başlık', full: true },
        { k: 'aboutText', label: 'Metin', type: 'textarea', rows: 5, full: true }
      ], s);
      formPanel(c, 'Duyuru çubuğu', 'Sitenin en üstündeki ince altın şerit.', [
        { k: 'announcementActive', label: 'Duyuruyu göster', type: 'switch', full: true },
        { k: 'announcement', label: 'Duyuru metni', full: true }
      ], s);
      formPanel(c, 'Çalışma bilgileri', null, [
        { k: 'hours', label: 'Çalışma saatleri' },
        { k: 'shipping', label: 'Teslimat bilgisi (mağaza)' },
        { k: 'address', label: 'Adres', type: 'textarea', full: true }
      ], s);
    },

    iletisim(c) {
      const s = data.settings;
      const p = formPanel(c, 'WhatsApp', 'Numarayı ülke koduyla, boşluksuz yazın. Örnek: <b>905321234567</b> (başında + veya 0 olmadan). Sitedeki tüm WhatsApp butonları, randevu formu ve sepet siparişleri bu numaraya gider.', [
        { k: 'whatsapp', label: 'WhatsApp numarası', ph: '905321234567', type: 'tel' },
        { k: 'whatsappMessage', label: 'Hazır karşılama mesajı' }
      ], s);
      const test = document.createElement('div'); test.className = 'btn-row';
      test.innerHTML = '<a class="btn btn-wa btn-sm" target="_blank" rel="noopener">' + icon('whatsapp') + 'Numarayı test et</a>';
      p.appendChild(test);
      const upd = () => { test.querySelector('a').href = window.AFL.waLink(s.whatsapp, 'Test mesajı'); };
      upd(); p.querySelector('[data-k="whatsapp"]').addEventListener('input', e => {
        const clean = e.target.value.replace(/\D/g, ''); s.whatsapp = clean; upd(); markDirty();
      });
      formPanel(c, 'İletişim', null, [
        { k: 'phone', label: 'Telefon (görünen)', ph: '+90 532 123 45 67' },
        { k: 'email', label: 'E-posta', type: 'email' },
        { k: 'mapEmbed', label: 'Google Haritalar yerleştirme kodu (isteğe bağlı)', type: 'textarea', full: true, help: 'Boş bırakırsanız harita, Adres alanındaki adresten otomatik gösterilir. İşletmeniz Google Haritalar\'da kayıtlıysa: Paylaş → <b>Harita yerleştir</b> → HTML kodunu buraya yapıştırın.' }
      ], s);
      formPanel(c, 'Sosyal medya', 'Boş bırakılan hesaplar sitede gösterilmez.', [
        { k: 'instagram', label: 'Instagram linki', ph: 'https://instagram.com/afillioto' },
        { k: 'facebook', label: 'Facebook linki' },
        { k: 'tiktok', label: 'TikTok linki' },
        { k: 'youtube', label: 'YouTube linki' }
      ], s);
    },

    kampanya(c) {
      data.campaign = data.campaign || {};
      formPanel(c, 'Kampanya & geri sayım', 'Bitiş tarihi geçince kampanya sitede otomatik olarak gizlenir.', [
        { k: 'active', label: 'Kampanyayı göster', type: 'switch', full: true },
        { k: 'title', label: 'Başlık' },
        { k: 'badge', label: 'Büyük rozet (örn. %20)' },
        { k: 'text', label: 'Açıklama', type: 'textarea', full: true },
        { k: 'endDate', label: 'Bitiş tarihi ve saati', type: 'datetime-local' },
        { k: 'buttonText', label: 'Buton yazısı' }
      ], data.campaign);
      const tip = document.createElement('div'); tip.className = 'notice info';
      tip.innerHTML = 'Ürünlere ayrı ayrı <b>fırsat geri sayımı</b> eklemek için <b>Ürünler</b> bölümünde ürünü düzenleyip "Fırsat bitiş tarihi" alanını doldurun. İndirim göstermek için "Eski fiyat" alanına indirim öncesi fiyatı yazın.';
      c.appendChild(tip);
    },

    hizmetler(c) {
      listPanel(c, {
        title: 'Hizmetler', single: 'hizmet', idPrefix: 's', nameKey: 'title', copy: true,
        hint: 'Ana sayfadaki hizmet kartları ve randevu formundaki hizmet listesi.',
        get: () => (data.services = data.services || []),
        label: it => it.title, thumb: iconThumb,
        sub: it => '<span class="pill">' + (Number(it.price) ? money(it.price) : 'Fiyat yok') + '</span>' + (it.duration ? '<span>' + esc(it.duration) + '</span>' : '') + (it.active === false ? '<span class="pill r">Gizli</span>' : ''),
        blank: () => ({ id: uid('s'), icon: 'sparkle', title: '', desc: '', price: 0, duration: '', active: true }),
        fields: [
          { k: 'title', label: 'Hizmet adı', required: true, full: true },
          { k: 'desc', label: 'Açıklama', type: 'textarea', full: true },
          { k: 'price', label: 'Başlangıç fiyatı (₺) — 0 ise "Bilgi alın"', type: 'number' },
          { k: 'duration', label: 'Süre (örn. 60 dk)' },
          { k: 'active', label: 'Sitede göster', type: 'switch', full: true },
          { k: 'icon', label: 'İkon', type: 'icon' }
        ]
      });
    },

    urunler(c) {
      const cats = data.categories || [];
      listPanel(c, {
        title: 'Ürünler', single: 'ürün', idPrefix: 'p', copy: true, search: true,
        hint: 'Popüler işaretli ürünler ana sayfada gösterilir. Eski fiyat girilirse indirim rozeti otomatik çıkar.',
        get: () => (data.products = data.products || []),
        label: it => it.name,
        thumb: it => '<div class="row-thumb">' + productVisual(it, cats) + '</div>',
        sub: it => {
          const cat = cats.find(x => x.id === it.category); const d = discount(it);
          return '<span class="pill">' + money(it.price) + '</span>' + (d ? '<span class="pill r">%' + d + ' indirim</span>' : '') +
            '<span class="pill ' + (Number(it.stock) <= 0 ? 'r' : Number(it.stock) <= 5 ? 'y' : 'g') + '">Stok: ' + Number(it.stock || 0) + '</span>' +
            (it.popular ? '<span class="pill y">Popüler</span>' : '') + (cat ? '<span>' + esc(cat.name) + '</span>' : '') + (it.active === false ? '<span class="pill r">Gizli</span>' : '');
        },
        blank: () => ({ id: uid('p'), name: '', category: (cats[0] || {}).id || '', price: 0, oldPrice: 0, image: '', description: '', stock: 10, popular: false, active: true, dealEnd: '' }),
        fields: [
          { k: 'name', label: 'Ürün adı', required: true, full: true },
          { k: 'image', label: 'Ürün fotoğrafı', type: 'image' },
          { k: 'category', label: 'Kategori', type: 'select', options: catOptions },
          { k: 'stock', label: 'Stok adedi (0 = tükendi)', type: 'number' },
          { k: 'price', label: 'Satış fiyatı (₺)', type: 'number' },
          { k: 'oldPrice', label: 'Eski fiyat (₺) — indirim için', type: 'number' },
          { k: 'dealEnd', label: 'Fırsat bitiş tarihi (geri sayım, isteğe bağlı)', type: 'datetime-local', full: true },
          { k: 'description', label: 'Açıklama', type: 'textarea', full: true },
          { k: 'popular', label: 'Popüler ürün (ana sayfada göster)', type: 'switch' },
          { k: 'active', label: 'Sitede göster', type: 'switch' }
        ]
      });
    },

    kategoriler(c) {
      listPanel(c, {
        title: 'Kategoriler', single: 'kategori', idPrefix: 'c',
        hint: 'Mağazadaki kategori butonları. Bir kategori silinirse içindeki ürünler kategorisiz kalır.',
        get: () => (data.categories = data.categories || []),
        label: it => it.name, thumb: iconThumb,
        sub: it => '<span>' + (data.products || []).filter(p => p.category === it.id).length + ' ürün</span>',
        blank: () => ({ id: uid('c'), name: '', icon: 'bag' }),
        fields: [{ k: 'name', label: 'Kategori adı', required: true, full: true }, { k: 'icon', label: 'İkon', type: 'icon' }]
      });
    },

    icerik(c) {
      listPanel(c, {
        title: 'Öne çıkan özellikler', single: 'özellik', nameKey: 'title',
        hint: 'Hero altındaki 4\'lü bilgi şeridi (en iyi görünüm için 4 adet).',
        get: () => (data.features = data.features || []), label: it => it.title, thumb: iconThumb, sub: it => esc(it.text),
        blank: () => ({ icon: 'check', title: '', text: '' }),
        fields: [{ k: 'title', label: 'Başlık', required: true }, { k: 'text', label: 'Kısa açıklama' }, { k: 'icon', label: 'İkon', type: 'icon' }]
      });
      listPanel(c, {
        title: 'Çalışma adımları', single: 'adım', nameKey: 'title',
        get: () => (data.steps = data.steps || []), label: it => it.title, thumb: () => '<div class="row-thumb">' + icon('arrow') + '</div>', sub: it => esc(it.text),
        blank: () => ({ title: '', text: '' }),
        fields: [{ k: 'title', label: 'Başlık', required: true, full: true }, { k: 'text', label: 'Açıklama', full: true }]
      });
      listPanel(c, {
        title: 'Sık sorulan sorular', single: 'soru', nameKey: 'q',
        hint: 'Google aramalarında da soru-cevap olarak görünebilir.',
        get: () => (data.faq = data.faq || []), label: it => it.q, thumb: () => '<div class="row-thumb" style="font-weight:800;font-size:1.2rem">?</div>', sub: it => esc(String(it.a).slice(0, 90)),
        blank: () => ({ q: '', a: '' }),
        fields: [{ k: 'q', label: 'Soru', required: true, full: true }, { k: 'a', label: 'Cevap', type: 'textarea', full: true }]
      });
    },

    asistan(c) {
      const s = data.settings;
      if (s.assistantEnabled === undefined) s.assistantEnabled = true;
      const st = document.createElement('div'); st.className = 'panel';
      st.innerHTML = '<h3>AFİLLİ Aİ durumu</h3><div data-st class="notice info">Kontrol ediliyor…</div>';
      c.appendChild(st);
      const box = st.querySelector('[data-st]');
      if (!srv.on()) { box.className = 'notice warn'; box.textContent = 'Asistan için kayıt sunucusu gerekli.'; return; }
      fetch(API + '/assistant/status', { cache: 'no-store' }).then(r => r.json()).then(j => {
        box.className = 'notice ' + (j.ready ? 'ok' : 'warn');
        box.innerHTML = j.ready ? '<b>Gemini anahtarı kayıtlı.</b> Asistan sitede ' + (s.assistantEnabled === false ? 'kapalı.' : 'açık ve çalışıyor.')
          : j.problem === 'billing' ? '<b>Anahtar kayıtlı ama Google bu projede ücretsiz kullanıma izin vermiyor.</b> AI Studio\'da <b>Create API key</b> → <b>yeni proje oluştur</b> ile yeni anahtar alıp aşağıya kaydedin (ya da projeye ödeme bilgisi ekleyin). O zamana kadar asistan sitede gizli.'
          : j.problem === 'key' ? '<b>Kayıtlı anahtar çalışmıyor.</b> Aşağıdan yeni bir anahtar kaydedin. O zamana kadar asistan sitede gizli.'
          : '<b>Gemini anahtarı henüz girilmedi.</b> Aşağıdan bir kez girin; bir daha sorulmaz.';
      }).catch(() => { box.className = 'notice warn'; box.textContent = 'Sunucuya ulaşılamadı.'; });

      formPanel(c, 'Asistan ayarları', 'Asistan sitedeki tüm fiyat, hizmet, ürün, kampanya ve SSS bilgilerini otomatik bilir. Değişiklikten sonra <b>Yayınla</b>\'ya basın.', [
        { k: 'assistantEnabled', label: 'Asistan sitede açık', type: 'switch', full: true },
        { k: 'assistantName', label: 'Asistanın adı', ph: 'AFİLLİ Aİ' },
        { k: 'assistantVoice', label: 'Ses', type: 'select', options: [
          { v: 'Kore', t: 'Kore · kadın, net ve kurumsal' }, { v: 'Aoede', t: 'Aoede · kadın, ferah' }, { v: 'Leda', t: 'Leda · kadın, genç' }, { v: 'Zephyr', t: 'Zephyr · kadın, parlak' },
          { v: 'Charon', t: 'Charon · erkek, bilgilendirici' }, { v: 'Puck', t: 'Puck · erkek, enerjik' }, { v: 'Fenrir', t: 'Fenrir · erkek, heyecanlı' }, { v: 'Orus', t: 'Orus · erkek, güven veren' }] },
        { k: 'assistantGreeting', label: 'Karşılama metni (boşsa standart metin)', type: 'textarea', full: true, ph: 'Merhaba, ben AFİLLİ Aİ! AFİLLİOTO\'ya hoş geldiniz…' }
      ], s);

      const kp = document.createElement('div'); kp.className = 'panel';
      kp.innerHTML = '<h3>Gemini API anahtarı (bir kerelik)</h3><p class="hint">Anahtar yalnızca sunucuda saklanır; sitede ve panelde bir daha gösterilmez, ömür boyu geçerli kalır. Anahtarı <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener" style="text-decoration:underline">aistudio.google.com/apikey</a> adresinden ücretsiz alabilirsiniz.</p>' +
        '<div class="fgrid">' + fieldHTML({ k: 'gkey', label: 'Gemini API anahtarı', type: 'password', full: true, ph: 'AIza…' }, '') + '</div>' +
        '<div class="btn-row"><button class="btn btn-dark btn-sm" data-key>Anahtarı kaydet</button><button class="btn btn-line btn-sm" data-delkey>Anahtarı sil</button></div><div data-kr style="margin-top:.8rem"></div>';
      c.appendChild(kp);
      const kr = kp.querySelector('[data-kr]');
      const sendKey = async v => {
        kr.innerHTML = '<div class="notice info">Kaydediliyor…</div>';
        try { const res = await srv.req('/assistant/key', { method: 'PUT', headers: srv.headers({ 'Content-Type': 'application/json' }), body: JSON.stringify({ key: v }) });
          kr.innerHTML = '<div class="notice ' + (res.warn ? 'info' : 'ok') + '">' + (v ? (res.warn ? esc(res.warn) : '<b>Anahtar kaydedildi.</b> AFİLLİ Aİ sitede ve panelde hazır.') : 'Anahtar silindi.') + '</div>'; kp.querySelector('[data-k="gkey"]').value = '';
          if (v && window.AFLAdminAI) window.AFLAdminAI.refresh();
        } catch (e) { kr.innerHTML = '<div class="notice warn">' + esc(e.message) + '</div>'; }
      };
      kp.querySelector('[data-key]').onclick = () => { const v = kp.querySelector('[data-k="gkey"]').value.trim(); if (!v) return toast('Anahtarı yapıştırın'); sendKey(v); };
      kp.querySelector('[data-delkey]').onclick = () => { if (confirm('Gemini anahtarı silinsin mi? Asistan çalışmaz.')) sendKey(''); };

      const tip = document.createElement('div'); tip.className = 'notice info';
      tip.innerHTML = '<b>Paneli sesle yönetin:</b> sağ alttaki AFİLLİ Aİ simgesine dokunup "Seramik kaplamayı 7000 lira yap", "Oud parfümü stokta yok yap", "Tüm ürünlere yüzde 10 zam yap", "Yeni hizmet ekle: Far temizliği 400 lira" ya da "Yayınla" deyin.';
      c.appendChild(tip);
    },

    github(c) {
      const cfg = gh.cfg();
      const p = document.createElement('div'); p.className = 'panel';
      const bridge = cfg.token === 'sunucuda-saklaniyor';
      p.innerHTML = '<h3>GitHub bağlantısı</h3>' + (bridge ? '<div class="notice warn" style="margin:.5rem 0 1rem">Panel şu an kayıtları kayıt sunucusu üzerinden yapıyor. O sunucu hata verirse kendi GitHub anahtarınızı aşağıya girin; kayıtlar doğrudan GitHub\'a yapılır.</div>' : '<div class="notice ok" style="margin:.5rem 0 1rem">Kayıtlar kendi anahtarınızla doğrudan GitHub\'a yapılıyor.</div>') + '<p class="hint">Bu bilgiler <b>yalnızca bu cihazın tarayıcısında</b> saklanır, sitede yayınlanmaz. Her yeni cihazda bir kez girmeniz gerekir.</p>' +
        '<div class="fgrid">' +
        fieldHTML({ k: 'owner', label: 'GitHub kullanıcı adı', ph: 'kullaniciadi' }, cfg.owner) +
        fieldHTML({ k: 'repo', label: 'Depo (repository) adı', ph: 'afillioto' }, cfg.repo) +
        fieldHTML({ k: 'branch', label: 'Dal (branch)', ph: 'main' }, cfg.branch || 'main') +
        fieldHTML({ k: 'token', label: 'Erişim anahtarı (token)', type: 'password', ph: 'github_pat_…', help: 'GitHub → Settings → Developer settings → Fine-grained tokens → yalnızca bu depo → Contents: <b>Read and write</b>' }, cfg.token === 'sunucuda-saklaniyor' ? '' : cfg.token) +
        '</div><div class="btn-row"><button class="btn btn-dark btn-sm" data-save>Kaydet & test et</button><button class="btn btn-line btn-sm" data-forget>Bu cihazdan sil</button></div><div data-result style="margin-top:1rem"></div>';
      c.appendChild(p);
      const val = k => p.querySelector('[data-k="' + k + '"]').value.trim();
      const out = p.querySelector('[data-result]');
      p.querySelector('[data-save]').onclick = async () => {
        ls.set(LS.gh, { owner: val('owner'), repo: val('repo'), branch: val('branch') || 'main', token: val('token') });
        out.innerHTML = '<div class="notice info">Test ediliyor…</div>';
        try {
          const r = await fetch(gh.url(''), { headers: gh.headers() });
          if (!r.ok) throw new Error(r.status === 404 ? 'Depo bulunamadı (kullanıcı adı / depo adı veya token izni hatalı)' : r.status === 401 ? 'Token geçersiz' : 'Hata ' + r.status);
          const j = await r.json();
          if (j.permissions && !j.permissions.push) throw new Error('Token bu depoya yazma iznine sahip değil');
          out.innerHTML = '<div class="notice ok"><b>Bağlantı başarılı!</b> Depo: ' + esc(j.full_name) + '. Artık "Yayınla" butonu ve fotoğraf yükleme çalışır.</div>';
        } catch (e) { out.innerHTML = '<div class="notice warn"><b>Bağlantı kurulamadı:</b> ' + esc(e.message) + '</div>'; }
      };
      p.querySelector('[data-forget]').onclick = () => { ls.del(LS.gh); toast('GitHub bilgileri bu cihazdan silindi'); render(); };
    },

    guvenlik(c) {
      const p = document.createElement('div'); p.className = 'panel';
      p.innerHTML = '<h3>Yönetici şifresini değiştir</h3><p class="hint">En az 8 karakter, harf ve rakam karışık bir şifre seçin. Yeni şifre <b>Yayınla</b>\'ya bastıktan sonra geçerli olur.</p>' +
        '<div class="fgrid">' + fieldHTML({ k: 'p0', label: 'Mevcut şifre', type: 'password', full: true }, '') + fieldHTML({ k: 'p1', label: 'Yeni şifre', type: 'password' }, '') + fieldHTML({ k: 'p2', label: 'Yeni şifre (tekrar)', type: 'password' }, '') + '</div>' +
        '<div class="btn-row"><button class="btn btn-dark btn-sm" data-pw>Şifreyi değiştir</button></div>';
      c.appendChild(p);
      p.querySelector('[data-pw]').onclick = async () => {
        const a = p.querySelector('[data-k="p1"]').value, b = p.querySelector('[data-k="p2"]').value;
        const cur = p.querySelector('[data-k="p0"]').value;
        if (await sha256(cur) !== data.settings.adminHash) return toast('Mevcut şifre hatalı');
        if (a.length < 8) return toast('Şifre en az 8 karakter olmalı');
        if (a !== b) return toast('Şifreler eşleşmiyor');
        data.settings.adminHash = await sha256(a);
        sessionStorage.setItem(LS.session, data.settings.adminHash);
        sessionStorage.setItem(PWNEW, a);
        markDirty(); toast('Şifre değişti — kalıcı olması için Yayınla\'ya basın');
        p.querySelectorAll('input').forEach(i => i.value = '');
      };
      const b = document.createElement('div'); b.className = 'panel';
      b.innerHTML = '<h3>Yedekleme</h3><p class="hint">Tüm site içeriğini dosya olarak indirin veya önceki bir yedeği geri yükleyin.</p>' +
        '<div class="btn-row" style="margin-top:0"><button class="btn btn-dark btn-sm" data-exp>Yedeği indir</button><label class="btn btn-line btn-sm" style="cursor:pointer">Yedek yükle<input type="file" accept=".json,application/json" hidden data-imp></label></div>';
      c.appendChild(b);
      b.querySelector('[data-exp]').onclick = () => {
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
        a.download = 'afillioto-yedek-' + new Date().toISOString().slice(0, 10) + '.json'; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      };
      b.querySelector('[data-imp]').onchange = async e => {
        const f = e.target.files[0]; if (!f) return;
        try {
          const j = JSON.parse(await f.text());
          if (!j.settings || !Array.isArray(j.products)) throw new Error('Geçersiz yedek dosyası');
          if (!confirm('Mevcut içerik bu yedekle değiştirilsin mi?')) return;
          j.settings.adminHash = data.settings.adminHash; data = j; markDirty(); toast('Yedek yüklendi — Yayınla\'ya basın'); go('dash');
        } catch (err) { toast(err.message); }
      };
    }
  };

  /* Panel asistanı (admin-ai.js) için güvenli erişim */
  window.AFLAdmin = {
    get data() { return data; },
    set data(d) { data = d; },
    markDirty, render, publish, go, uid,
    serverOn: () => srv.on(),
    req: (path, init) => srv.req(path, init),
    headers: x => srv.headers(x),
    get loggedIn() { return !$('#app').hidden; }
  };

  document.addEventListener('DOMContentLoaded', init);
})();
