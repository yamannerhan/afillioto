/* AFİLLİ Aİ – ortak ses altyapısı (site asistanı ve yönetim paneli asistanı kullanır)
   - Gemini'nin ürettiği PCM sesi (24 kHz, 16-bit, mono) Web Audio ile çalar
   - Konuşma sırasında ses seviyesi verir (animasyon için)
   - Tarayıcının konuşma tanıma özelliğiyle mikrofondan Türkçe yazıya çevirir */
(function () {
  'use strict';
  let ctx = null, src = null, analyser = null, playing = false;
  const listeners = new Set();

  function unlocked() { return !!ctx && ctx.state === 'running'; }
  function unlock() {
    try {
      if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); analyser = ctx.createAnalyser(); analyser.fftSize = 64; analyser.connect(ctx.destination); }
      if (ctx.state === 'suspended') ctx.resume();
    } catch (e) { /* ses desteklenmiyor */ }
    return !!ctx;
  }

  // Gemini sesi alınamazsa tarayıcının kendi Türkçe sesiyle oku
  function fallback(text) {
    return new Promise(res => {
      try {
        const ss = window.speechSynthesis; if (!ss || !text) return res();
        ss.cancel();
        const u = new SpeechSynthesisUtterance(String(text).replace(/AFİLLİ Aİ/g, 'Afilli Ey Ay').replace(/AFİLLİOTO/g, 'Afilli Oto').replace(/\bTL\b/g, 'lira'));
        u.lang = 'tr-TR'; const v = ss.getVoices().find(x => /^tr/i.test(x.lang)); if (v) u.voice = v;
        u.onend = u.onerror = () => res(); ss.speak(u);
      } catch (e) { res(); }
    });
  }
  function stop() {
    try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (e) {}
    if (src) { try { src.onended = null; src.stop(); } catch (e) {} src = null; }
    if (playing) { playing = false; listeners.forEach(f => f(false)); }
  }

  function playPCM(b64, rate) {
    return new Promise(resolve => {
      if (!unlock() || !b64) return resolve();
      stop();
      const bin = atob(b64), n = bin.length >> 1;
      const buf = ctx.createBuffer(1, n, rate || 24000), ch = buf.getChannelData(0);
      for (let i = 0; i < n; i++) { let v = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8); if (v >= 32768) v -= 65536; ch[i] = v / 32768; }
      src = ctx.createBufferSource(); src.buffer = buf; src.connect(analyser);
      src.onended = () => { src = null; playing = false; listeners.forEach(f => f(false)); resolve(); };
      playing = true; listeners.forEach(f => f(true));
      src.start();
    });
  }

  function level() {
    if (!analyser || !playing) return 0;
    const a = new Uint8Array(analyser.frequencyBinCount); analyser.getByteFrequencyData(a);
    let s = 0; for (const v of a) s += v; return Math.min(1, s / a.length / 140);
  }

  // Konuşma tanıma (Chrome, Edge, Android, Safari destekler; Firefox desteklemez)
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  function listen(onText, onState) {
    if (!SR) return null;
    const r = new SR(); r.lang = 'tr-TR'; r.interimResults = true; r.maxAlternatives = 1; r.continuous = false;
    let final = '', lastInterim = '';
    r.onresult = e => { let interim = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript; if (e.results[i].isFinal) final += t; else interim += t; } lastInterim = interim || lastInterim; onText(final || interim, !!final); };
    r.onstart = () => onState && onState(true);
    // Bazı telefonlar "kesin" sonucu vermeden durur: son duyulanı kullan
    r.onend = () => { onState && onState(false); const t = (final || lastInterim).trim(); if (t) onText(t, true, true); };
    r.onerror = () => onState && onState(false);
    stop();
    try { r.start(); } catch (e) { return null; }
    return r;
  }

  window.AFLVoice = { unlock, unlocked, playPCM, fallback, stop, level, listen, canListen: !!SR, onPlaying: f => listeners.add(f), get playing() { return playing; } };
})();
