/* AFİLLİ Aİ – sitedeki sesli ve yazılı asistan
   - Simgeye tıklanınca kendini tanıtır ("Merhaba, ben AFİLLİ Aİ…")
   - Etkinleştirildikten sonra tıklanan hizmeti/ürünü otomatik anlatır
   - Yazılı veya sesli (mikrofon) soru cevaplar, istenen sayfayı/bölümü açar
   - Ses kapatma ve asistanı tamamen kapatma seçenekleri vardır (tarayıcıda hatırlanır)
   Bilgi kaynağı: sunucudaki güncel site içeriği (fiyatlar, hizmetler, ürünler, SSS, kampanya). */
(function () {
  'use strict';
  const AFL = window.AFL, V = window.AFLVoice;
  if (!AFL || !AFL.API || !V) return;
  const API = AFL.API;
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  const S = {
    off: store.get('afl_ai_off', false), mute: store.get('afl_ai_mute', false),
    active: false, open: false, busy: false, history: [], name: 'AFİLLİ Aİ', greeting: '', lastCtx: '', lastCtxAt: 0
  };
  try { S.history = JSON.parse(sessionStorage.getItem('afl_ai_hist') || '[]'); } catch (e) {}
  const SECTION_IDS = ['hakkimizda', 'yikama', 'pasta-cila', 'seramik', 'lastik', 'magaza', 'kampanya', 'randevu', 'iletisim', 'sss'];
  const esc = AFL.esc, icon = AFL.icon;

  init();
  async function init() {
    let st;
    try { st = await (await fetch(API + '/assistant/status', { cache: 'no-store' })).json(); } catch (e) { return; }
    if (!st.ready || !st.enabled) return;
    try { const d = await AFL.loadData(); const s = d.settings || {}; S.name = s.assistantName || S.name; S.greeting = s.assistantGreeting || ''; } catch (e) {}
    if (!S.greeting) S.greeting = 'Merhaba, ben ' + S.name + '! AFİLLİOTO\'ya hoş geldiniz. Ben sağ alt köşedeyim; bana dokunarak sesli ya da yazılı soru sorabilir, fiyatları öğrenebilir ve randevu alabilirsiniz. Merak ettiğiniz bir hizmete tıklarsanız size hemen anlatırım.';
    build();
  }

  /* ---------------- Arayüz ---------------- */
  let root, panel, list, input, micBtn, muteBtn, bubble, orb;
  function build() {
    root = document.createElement('div'); root.className = 'ai-root' + (S.off ? ' is-off' : '');
    root.innerHTML =
      '<div class="ai-bubble" hidden><b></b><span>Tanıtım için dokunun</span><button class="ai-x" aria-label="Kapat">' + icon('close') + '</button></div>' +
      '<section class="ai-panel" role="dialog" aria-label="' + esc(S.name) + ' asistan" hidden>' +
        '<header class="ai-head"><span class="ai-ava"><img src="assets/img/logo-128.png" alt=""><i class="ai-ring"></i></span>' +
          '<div class="ai-title"><b>' + esc(S.name) + '</b><small class="ai-state">Sesli asistan</small></div>' +
          '<button class="ai-ic ai-mute" aria-label="Sesi kapat" title="Ses"></button>' +
          '<button class="ai-ic ai-min" aria-label="Küçült" title="Küçült">' + icon('minus') + '</button></header>' +
        '<div class="ai-list" aria-live="polite"></div>' +
        '<div class="ai-chips"><button data-q="Hizmet fiyatlarınız nedir?">Fiyatlar</button><button data-q="Randevu almak istiyorum">Randevu</button><button data-q="Aktif kampanya var mı?">Kampanya</button><button data-q="Adresiniz nerede, yol tarifi ver">Konum</button><button data-q="Mağazayı aç">Mağaza</button></div>' +
        '<form class="ai-form"><input class="ai-in" placeholder="Bir şey sorun ya da sayfa açtırın…" autocomplete="off" maxlength="500" aria-label="Mesaj">' +
          '<button type="button" class="ai-ic ai-mic" aria-label="Sesle sor" title="Sesle sor"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button>' +
          '<button class="ai-ic ai-send" aria-label="Gönder">' + icon('arrow') + '</button></form>' +
        '<footer class="ai-foot"><button class="ai-disable">Asistanı kapat</button></footer>' +
      '</section>' +
      '<button class="ai-orb" aria-label="' + esc(S.name) + ' asistanı aç"><span class="ai-orb-in"><img src="assets/img/logo-128.png" alt=""></span><span class="ai-eq"><i></i><i></i><i></i><i></i></span><em>' + esc(S.name) + '</em></button>';
    document.body.appendChild(root); document.body.classList.add('has-ai');
    panel = root.querySelector('.ai-panel'); list = root.querySelector('.ai-list'); input = root.querySelector('.ai-in');
    micBtn = root.querySelector('.ai-mic'); muteBtn = root.querySelector('.ai-mute'); bubble = root.querySelector('.ai-bubble'); orb = root.querySelector('.ai-orb');
    if (!V.canListen) micBtn.hidden = true;
    bubble.querySelector('b').textContent = 'Merhaba, ben ' + S.name + '!';
    paintMute();
    S.history.forEach(h => addMsg(h.role, h.text, true));

    orb.addEventListener('click', () => { if (S.off) return enable(); S.open ? close() : openPanel(true); });
    bubble.addEventListener('click', e => { if (e.target.closest('.ai-x')) { bubble.hidden = true; return; } openPanel(true); });
    root.querySelector('.ai-min').onclick = close;
    muteBtn.onclick = () => { S.mute = !S.mute; store.set('afl_ai_mute', S.mute); if (S.mute) V.stop(); paintMute(); };
    root.querySelector('.ai-disable').onclick = disable;
    root.querySelector('.ai-form').addEventListener('submit', e => { e.preventDefault(); const q = input.value.trim(); if (q) { input.value = ''; ask(q); } });
    root.querySelectorAll('[data-q]').forEach(b => b.onclick = () => ask(b.dataset.q));
    micBtn.onclick = mic;
    V.onPlaying(p => root.classList.toggle('is-speaking', p));
    (function anim() { const l = V.level(); root.style.setProperty('--lvl', l.toFixed(3)); requestAnimationFrame(anim); })();
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && S.open) close(); });

    // ilk ziyarette karşılama baloncuğu
    if (!S.off && !sessionStorage.getItem('afl_ai_greeted')) setTimeout(autoGreet, 1500);
    watchClicks();
  }

  function paintMute() {
    muteBtn.innerHTML = S.mute
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 5M22 9l-5 5"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>';
    muteBtn.setAttribute('aria-label', S.mute ? 'Sesi aç' : 'Sesi kapat');
    root.classList.toggle('is-muted', S.mute);
  }

  /* Siteye girince sesli karşılama. Tarayıcılar sesi ilk dokunuşa kadar engelleyebilir:
     engellenirse ziyaretçinin sayfadaki ilk dokunuşunda/tıklamasında konuşur. */
  function autoGreet() {
    if (S.off || S.open || sessionStorage.getItem('afl_ai_greeted')) return;
    bubble.querySelector('span').textContent = 'Sağ alttayım, bana dokunup konuşabilirsiniz';
    bubble.hidden = false;
    const speakGreeting = () => {
      if (sessionStorage.getItem('afl_ai_greeted') || S.off) return;
      sessionStorage.setItem('afl_ai_greeted', '1');
      S.history.push({ role: 'model', text: S.greeting });
      try { sessionStorage.setItem('afl_ai_hist', JSON.stringify(S.history)); } catch (e) {}
      addMsg('model', S.greeting, true);
      speak(S.greeting, true);
    };
    V.unlock();
    if (V.unlocked()) return speakGreeting();
    setTimeout(() => { if (V.unlocked()) speakGreeting(); }, 300);
    const once = () => { ['pointerdown', 'touchstart', 'keydown'].forEach(ev => document.removeEventListener(ev, once, true)); V.unlock(); setTimeout(speakGreeting, 60); };
    ['pointerdown', 'touchstart', 'keydown'].forEach(ev => document.addEventListener(ev, once, true));
  }

  function openPanel(greet) {
    V.unlock();
    S.open = true; S.active = true; bubble.hidden = true; bubble.classList.remove('ai-peek'); clearTimeout(S.peekT); panel.hidden = false; root.classList.add('is-open');
    sessionStorage.setItem('afl_ai_seen', '1');
    if (greet && !sessionStorage.getItem('afl_ai_greeted')) { sessionStorage.setItem('afl_ai_greeted', '1'); say(S.greeting, true); }
    setTimeout(() => input.focus({ preventScroll: true }), 50);
  }
  function close() { S.open = false; panel.hidden = true; root.classList.remove('is-open'); }
  function disable() {
    V.stop(); close(); S.off = true; S.active = false; store.set('afl_ai_off', true); root.classList.add('is-off');
    AFL.toast(S.name + ' kapatıldı. Tekrar açmak için sağ alttaki simgeye dokunun.');
  }
  function enable() { S.off = false; store.set('afl_ai_off', false); root.classList.remove('is-off'); openPanel(true); }

  function addMsg(role, text, restoring) {
    const el = document.createElement('div'); el.className = 'ai-msg ' + (role === 'user' ? 'me' : 'bot');
    el.textContent = text; list.appendChild(el); list.scrollTop = list.scrollHeight;
    if (!restoring) { S.history.push({ role: role === 'user' ? 'user' : 'model', text }); S.history = S.history.slice(-16); try { sessionStorage.setItem('afl_ai_hist', JSON.stringify(S.history)); } catch (e) {} }
    return el;
  }
  function typing(on) {
    let t = list.querySelector('.ai-typing');
    if (on && !t) { t = document.createElement('div'); t.className = 'ai-msg bot ai-typing'; t.innerHTML = '<i></i><i></i><i></i>'; list.appendChild(t); list.scrollTop = list.scrollHeight; }
    if (!on && t) t.remove();
    root.querySelector('.ai-state').textContent = on ? 'Düşünüyor…' : 'Sesli asistan';
  }

  /* ---------------- Konuşma ---------------- */
  async function post(path, body) {
    const ac = new AbortController(), to = setTimeout(() => ac.abort(), 20000);
    let r;
    try { r = await fetch(API + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ac.signal }); }
    catch (e) { throw new Error('Bağlantı yavaş, cevap gelmedi. Lütfen tekrar sorun ya da WhatsApp\'tan yazın.'); }
    finally { clearTimeout(to); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Asistan şu an yanıt veremiyor');
    return j;
  }
  async function speak(text, cache) {
    if (S.mute || !text) return;
    const id = (S.speakId = (S.speakId || 0) + 1); // eski bir cevabın sesi yenisinin üstüne binmesin
    try { const a = await post('/tts', { text, cache: !!cache }); if (id === S.speakId && !S.mute) await V.playPCM(a.audio, a.sampleRate); }
    catch (e) { if (id === S.speakId && !S.mute) await V.fallback(text); }
  }
  function say(text, cache) { addMsg('model', text); speak(text, cache); }

  // Sohbet kapalıyken kısa cevabı sağ alttaki baloncukta göster
  function peek(text) {
    if (S.open || S.off) return;
    clearTimeout(S.peekT);
    bubble.querySelector('b').textContent = S.name;
    bubble.querySelector('span').textContent = text;
    bubble.classList.add('ai-peek'); bubble.hidden = false;
    S.peekT = setTimeout(() => { bubble.hidden = true; bubble.classList.remove('ai-peek'); }, Math.min(16000, 4000 + text.length * 70));
  }

  async function ask(q, context) {
    if (S.busy) return;
    // Bir hizmete tıklanınca sohbet açılmaz; anlatım sesli + küçük baloncukta olur
    const quiet = !q && !!context && !S.open;
    if (!S.open && !quiet) openPanel(false);
    if (quiet) root.classList.add('is-thinking');
    V.stop(); S.speakId = (S.speakId || 0) + 1; S.busy = true;
    if (q) addMsg('user', q);
    typing(true);
    try {
      const hist = S.history.slice(0, q ? -1 : undefined).slice(-8);
      const r = await post('/assistant', { message: q || '', context: context || '', history: hist });
      typing(false);
      S.busy = false;
      addMsg('model', r.say);
      speak(r.say);
      if (r.goto) {
        // Bir sayfa/hizmet açılırken sohbet küçülür, görülen yer kapanmasın; cevap baloncukta kalır
        setTimeout(() => { if (S.open) close(); peek(r.say); go(r.goto); }, q ? 700 : 0);
      } else if (quiet) peek(r.say);
    } catch (e) { typing(false); if (quiet) peek(e.message); else addMsg('model', e.message); }
    finally { S.busy = false; root.classList.remove('is-thinking'); }
  }

  function go(target) {
    if (target === 'whatsapp') { const a = document.querySelector('[data-wa]'); if (a) window.open(a.href, '_blank', 'noopener'); return; }
    if (target === 'ara') { location.href = 'tel:+905459606922'; return; }
    if (target === 'yol') { const a = document.querySelector('[data-maplink]'); if (a) window.open(a.href, '_blank', 'noopener'); else location.href = './#iletisim'; return; }
    if (target.startsWith('#')) {
      const el = document.getElementById(target.slice(1));
      if (el) { S.lastCtx = target.slice(1); S.lastCtxAt = Date.now(); el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
      else location.href = './' + target;
      return;
    }
    if (target.startsWith('magaza.html')) {
      if (/magaza\.html/.test(location.pathname) && target.includes('?')) { location.href = target; return; }
      location.href = target;
    }
  }

  function mic() {
    V.unlock();
    if (root.classList.contains('is-listening')) return;
    const rec = V.listen((text, isFinal, ended) => { input.value = text; if (ended && text.trim()) { input.value = ''; ask(text.trim()); } },
      on => { root.classList.toggle('is-listening', on); root.querySelector('.ai-state').textContent = on ? 'Dinliyorum…' : 'Sesli asistan'; });
    if (!rec) AFL.toast('Tarayıcınız sesle yazmayı desteklemiyor');
  }

  /* ---------------- Tıklanan hizmeti otomatik anlat ---------------- */
  function watchClicks() {
    document.addEventListener('click', e => {
      if (S.off || e.target.closest('.ai-root')) return; // asistan açıksa her hizmet tıklamasında anlatır
      let ctx = '';
      const a = e.target.closest('a[href*="#"]');
      if (a) { const id = (a.getAttribute('href').split('#')[1] || ''); if (SECTION_IDS.includes(id)) ctx = id; }
      const prod = e.target.closest('[data-open]');
      if (prod && !ctx) { const card = prod.closest('.product-card'); const n = card && card.querySelector('.product-name'); if (n) ctx = 'urun:' + n.textContent.trim(); }
      if (!ctx) return;
      if (ctx === S.lastCtx && Date.now() - S.lastCtxAt < 20000) return; // aynı şeyi tekrar tekrar anlatma
      S.lastCtx = ctx; S.lastCtxAt = Date.now();
      setTimeout(() => ask('', ctx), 350);
    }, true);
  }
})();
