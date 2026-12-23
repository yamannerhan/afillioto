/* AFİLLİOTO – Panel kayıt sunucusu (Cloudflare Worker + KV, ücretsiz plan yeterli)
   GitHub anahtarı GEREKMEZ. Site içeriği (fiyatlar, ürünler, metinler) ve panelden yüklenen
   fotoğraflar Cloudflare KV'de saklanır. Panel yalnızca yönetici şifresiyle kayıt yapar.

   Kurulum (bir kerelik):
   1. dash.cloudflare.com → Storage & Databases → KV → Create → ad: afillioto
   2. Workers & Pages → Create → Worker → ad: afillioto-panel → Deploy → Edit code → bu dosyayı yapıştır → Deploy
   3. Worker → Settings → Bindings → Add → KV namespace → Variable name: AFL → afillioto → Save
   4. Worker adresini (https://afillioto-panel.XXXX.workers.dev) assets/js/core.js içindeki API satırına yaz.

   Sesli asistan: Gemini API anahtarı panelden bir kez girilir, KV'de saklanır, hiçbir uç noktadan geri verilmez.
     GET  /assistant/status      → { ready, enabled }
     POST /assistant             → { say, goto }   (yalnızca afillioto.online'dan, dakikada sınırlı)
     POST /tts                   → { audio: base64 PCM 24 kHz }
     PUT  /assistant/key         → anahtarı kaydet/sil (X-Afl-Pass)

   Uç noktalar:
     GET  /data              → site içeriği (herkese açık; ilk açılışta sitedeki data/site.json'dan kopyalanır)
     GET  /img/<ad>          → yüklenen fotoğraf
     GET  /check             → şifre kontrolü            (X-Afl-Pass başlığı)
     PUT  /data              → site içeriğini kaydet       (X-Afl-Pass)
     PUT  /img?name=<ad>     → fotoğraf yükle {content: base64, type} (X-Afl-Pass)
   Şifre, kayıtlı içerikteki adminHash (SHA-256) ile karşılaştırılır; panelden şifre değişince sunucu da yeni şifreyi tanır. */

const SITE = 'https://afillioto.online';
const ORIGINS = ['https://afillioto.online', 'https://www.afillioto.online', 'http://afillioto.online', 'http://www.afillioto.online'];

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const cors = {
      'Access-Control-Allow-Origin': ORIGINS.includes(origin) ? origin : SITE,
      'Access-Control-Allow-Methods': 'GET, PUT, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-Afl-Pass',
      'Access-Control-Max-Age': '86400', 'Vary': 'Origin'
    };
    const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (!env.AFL) return json({ error: 'Sunucuya KV bağlanmamış (Variable name: AFL)' }, 500);

    const url = new URL(req.url), path = url.pathname;

    async function getData() {
      let s = await env.AFL.get('site');
      if (!s) {
        const r = await fetch(SITE + '/data/site.json?seed=' + Date.now(), { cf: { cacheTtl: 0 } });
        if (!r.ok) throw new Error('Başlangıç verisi alınamadı');
        s = await r.text(); JSON.parse(s);
        await env.AFL.put('site', s);
      }
      return s;
    }

    try {
      // ---- herkese açık ----
      if (req.method === 'GET' && path === '/data') {
        return new Response(await getData(), { headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
      }
      if (req.method === 'GET' && path.startsWith('/img/')) {
        const name = path.slice(5);
        if (!/^[a-z0-9_-]+\.(webp|png|jpg)$/i.test(name)) return json({ error: 'Bulunamadı' }, 404);
        const { value, metadata } = await env.AFL.getWithMetadata('img:' + name, { type: 'arrayBuffer' });
        if (!value) return json({ error: 'Bulunamadı' }, 404);
        return new Response(value, { headers: { ...cors, 'Content-Type': (metadata && metadata.type) || 'image/webp', 'Cache-Control': 'public, max-age=31536000, immutable' } });
      }
      if (req.method === 'GET' && path === '/') return json({ ok: true, service: 'AFİLLİOTO panel' });

      // ---- Sesli asistan (Gemini) ----
      if (req.method === 'GET' && path === '/assistant/status') {
        const key = await env.AFL.get('secret:gemini');
        let st = {}; try { st = JSON.parse(await getData()).settings || {}; } catch (e) {}
        const problem = key ? await env.AFL.get('state:gemini-problem') : null;
        return json({ ready: !!key && !problem, enabled: st.assistantEnabled !== false, keySaved: !!key, problem: problem || '' });
      }
      if (req.method === 'POST' && (path === '/assistant' || path === '/tts')) {
        if (!ORIGINS.includes(origin)) return json({ error: 'İzin verilmeyen kaynak' }, 403);
        const ip = req.headers.get('CF-Connecting-IP') || 'x';
        if (!rateOk(ip, path === '/tts' ? 30 : 20)) return json({ error: 'Çok fazla istek. Biraz sonra tekrar deneyin.' }, 429);
        const key = await env.AFL.get('secret:gemini');
        if (!key) return json({ error: 'Asistan henüz kurulmadı' }, 503);
        let body; try { body = await req.json(); } catch (e) { return json({ error: 'Geçersiz istek' }, 400); }
        const site = JSON.parse(await getData());
        if (site.settings && site.settings.assistantEnabled === false) return json({ error: 'Asistan kapalı' }, 503);
        if (await env.AFL.get('state:gemini-problem')) return json({ error: 'Asistan şu an kullanılamıyor' }, 503);
        try {
        if (path === '/assistant') return json(await assistantReply(key, site, body));
        // /tts: tanıtım metinleri KV'de önbelleklenir (aynı metin tekrar üretilmez)
        const text = String(body.text || '').slice(0, 900).trim();
        if (!text) return json({ error: 'Metin boş' }, 400);
        const voice = VOICES.includes((site.settings || {}).assistantVoice) ? site.settings.assistantVoice : 'Kore';
        const cacheKey = 'tts3:' + voice + ':' + (await sha256(text)).slice(0, 32);
        if (body.cache) { const hit = await env.AFL.get(cacheKey); if (hit) { const i = hit.indexOf('|'); return json({ audio: hit.slice(i + 1), sampleRate: +hit.slice(0, i) || 24000, cached: true }); } }
        let audio;
        try { audio = await tts(key, text, voice); } catch (e) { return json({ error: 'Ses üretilemedi', fallback: true }, 502); }
        if (body.cache) await env.AFL.put(cacheKey, audio.rate + '|' + audio.audio, { expirationTtl: 60 * 60 * 24 * 30 });
        return json({ audio: audio.audio, sampleRate: audio.rate });
        } catch (e) { await noteProblem(env, e); throw e; }
      }

      // ---- şifre gerekli ----
      if (origin && !ORIGINS.includes(origin)) return json({ error: 'İzin verilmeyen kaynak' }, 403);
      const current = await getData();
      let adminHash = '';
      try { adminHash = JSON.parse(current).settings.adminHash || ''; } catch (e) {}
      const pass = req.headers.get('X-Afl-Pass') || '';
      if (!pass || !adminHash || !same(await sha256(pass), adminHash)) {
        await new Promise(r => setTimeout(r, 700)); // kaba kuvvet denemelerini yavaşlat
        return json({ error: 'Şifre hatalı. Çıkış yapıp tekrar giriş yapın.' }, 401);
      }

      if (path === '/check') return json({ ok: true });

      if (req.method === 'POST' && path === '/admin/assistant') {
        const key = await env.AFL.get('secret:gemini');
        if (!key) return json({ error: 'Gemini anahtarı kayıtlı değil. Panelde Sesli Asistan bölümünden ekleyin.' }, 503);
        let body; try { body = await req.json(); } catch (e) { return json({ error: 'Geçersiz istek' }, 400); }
        try { return json(await adminAssistant(key, body)); } catch (e) { await noteProblem(env, e); throw e; }
      }

      if (req.method === 'PUT' && path === '/assistant/key') {
        let body; try { body = await req.json(); } catch (e) { return json({ error: 'Geçersiz istek' }, 400); }
        const key = String(body.key || '').trim();
        if (!key) { await env.AFL.delete('secret:gemini'); return json({ ok: true, removed: true }); }
        // Gerçek bir deneme: tüm modeller sırayla denenir. Sadece geçersiz anahtar / faturalandırma engeli reddedilir.
        let warn = '';
        try { await gemini(key, 'fast', { contents: [{ role: 'user', parts: [{ text: 'Merhaba de.' }] }], generationConfig: { maxOutputTokens: 50 } }); }
        catch (e) {
          const m = String(e.message || e);
          if (/API key not valid|API_KEY_INVALID/i.test(m)) return json({ error: 'Anahtar geçersiz. AI Studio\'dan anahtarı eksiksiz kopyalayıp tekrar yapıştırın.' }, 400);
          if (/free tier is not available|billing/i.test(m)) return json({ error: 'Bu anahtarın Google projesinde ücretsiz kullanım kapalı (faturalandırma istiyor). AI Studio\'da "Create API key" deyip YENİ bir proje oluşturarak anahtar alın ya da bu projeye ödeme bilgisi ekleyin.' }, 400);
          warn = 'Anahtar kaydedildi; Google şu an yoğun ya da dakikalık limit doldu, birkaç dakika içinde çalışır. (' + m.replace(/^Gemini yanıt vermedi: /, '').slice(0, 120) + ')';
        }
        await env.AFL.put('secret:gemini', key);
        await env.AFL.delete('state:gemini-problem');
        return json({ ok: true, warn });
      }

      if (req.method === 'PUT' && path === '/data') {
        const text = await req.text();
        if (text.length > 4 * 1024 * 1024) return json({ error: 'İçerik çok büyük' }, 413);
        let d; try { d = JSON.parse(text); } catch (e) { return json({ error: 'Geçersiz içerik' }, 400); }
        if (!d || !d.settings || !Array.isArray(d.products)) return json({ error: 'İçerik bozuk görünüyor, kaydedilmedi' }, 400);
        if (!d.settings.adminHash) d.settings.adminHash = adminHash;
        await env.AFL.put('site:onceki', current); // bir önceki sürüm yedeği
        await env.AFL.put('site', JSON.stringify(d));
        return json({ ok: true, savedAt: new Date().toISOString() });
      }

      if (req.method === 'PUT' && path === '/img') {
        const name = (url.searchParams.get('name') || '').toLowerCase();
        if (!/^[a-z0-9_-]+\.(webp|png|jpg)$/.test(name)) return json({ error: 'Geçersiz dosya adı' }, 400);
        let body; try { body = await req.json(); } catch (e) { return json({ error: 'Geçersiz istek' }, 400); }
        const bin = atob(String(body.content || ''));
        if (!bin.length) return json({ error: 'Görsel boş' }, 400);
        if (bin.length > 6 * 1024 * 1024) return json({ error: 'Görsel çok büyük' }, 413);
        const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        const type = /^image\/(webp|png|jpeg)$/.test(body.type) ? body.type : 'image/webp';
        await env.AFL.put('img:' + name, u8, { metadata: { type } });
        return json({ ok: true, url: url.origin + '/img/' + name });
      }

      return json({ error: 'Bulunamadı' }, 404);
    } catch (e) {
      return json({ error: 'Sunucu hatası: ' + e.message }, 500);
    }
  }
};

/* ================= Sesli asistan yardımcıları ================= */
const GEMINI = 'https://generativelanguage.googleapis.com/v1beta';
// Google modelleri sık değiştiriyor (eski 2.0/2.5 kapandı). Bu yüzden sabit isim yerine
// anahtarın erişebildiği güncel modeller Google'dan listelenip otomatik seçilir.
const FALLBACK_MODELS = {
  fast: ['gemini-flash-lite-latest', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-flash-latest', 'gemini-3.5-flash'],
  text: ['gemini-flash-latest', 'gemini-3.5-flash', 'gemini-3.6-flash', 'gemini-flash-lite-latest', 'gemini-3.5-flash-lite'],
  tts: ['gemini-3.1-flash-tts-preview', 'gemini-3.1-flash-tts', 'gemini-2.5-flash-preview-tts']
};
const modelCache = { at: 0, keyHash: '', list: null }, goodModel = {}, noThink = new Set();
function ver(n) { const m = n.match(/gemini-(\d+(?:\.\d+)?)/); return m ? parseFloat(m[1]) : 0; }
async function availableModels(key) {
  const kh = key.slice(-8);
  if (modelCache.list && modelCache.keyHash === kh && Date.now() - modelCache.at < 6 * 3600e3) return modelCache.list;
  try {
    const r = await fetch(GEMINI + '/models?pageSize=1000&key=' + encodeURIComponent(key));
    if (!r.ok) return null;
    const j = await r.json();
    const list = (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent')).map(m => m.name.replace(/^models\//, ''));
    Object.assign(modelCache, { at: Date.now(), keyHash: kh, list });
    return list;
  } catch (e) { return null; }
}
async function pickModels(key, kind) {
  const list = await availableModels(key);
  let out = [];
  if (list && list.length) {
    const bad = /image|vision|embed|audio|live|tts|thinking|exp|learnlm|gemma|robotics|computer|research|veo|imagen|banana|omni|translate|-\d{2}-\d{4}|-\d{3}$/;
    if (kind === 'tts') {
      out = list.filter(n => /tts/.test(n) && /flash/.test(n)).sort((a, b) => (/preview/.test(a) - /preview/.test(b)) || ver(b) - ver(a));
      out = out.concat(list.filter(n => /tts/.test(n) && !/flash/.test(n)));
    } else {
      const text = list.filter(n => /^gemini-/.test(n) && /flash/.test(n) && !bad.test(n));
      const lite = text.filter(n => /lite/.test(n)), flash = text.filter(n => !/lite/.test(n));
      const order = arr => arr.sort((a, b) => (/preview/.test(a) - /preview/.test(b)) || ((/latest/.test(b) ? 99 : ver(b)) - (/latest/.test(a) ? 99 : ver(a))));
      out = kind === 'fast' ? order(lite).concat(order(flash)) : order(flash).concat(order(lite));
    }
  }
  if (!out.length) out = FALLBACK_MODELS[kind].slice();
  if (goodModel[kind] && out.includes(goodModel[kind])) out = [goodModel[kind]].concat(out.filter(n => n !== goodModel[kind]));
  return out.slice(0, 4);
}
const VOICES = ['Kore', 'Aoede', 'Leda', 'Zephyr', 'Charon', 'Puck', 'Fenrir', 'Orus'];
const SECTIONS = { hero: 'Ana ekran', hakkimizda: 'Hakkımızda', yikama: 'Oto yıkama', 'pasta-cila': 'Pasta & cila', seramik: 'Seramik kaplama', lastik: 'Lastik değişimi & balans', magaza: 'Mağaza', kampanya: 'Kampanya', randevu: 'Online randevu', iletisim: 'İletişim & konum', sss: 'Sık sorulan sorular' };

const hits = new Map();
function rateOk(ip, perMin) {
  const now = Date.now(), k = ip, a = (hits.get(k) || []).filter(t => now - t < 60000);
  if (a.length >= perMin) { hits.set(k, a); return false; }
  a.push(now); hits.set(k, a);
  if (hits.size > 5000) hits.clear();
  return true;
}

function money(n) { n = Number(n) || 0; return n ? n.toLocaleString('tr-TR') + ' TL' : 'fiyat için bilgi alınız'; }

function siteKnowledge(d) {
  const s = d.settings || {}, c = d.campaign || {};
  const cats = Object.fromEntries((d.categories || []).map(x => [x.id, x.name]));
  const L = [];
  L.push('İŞLETME: ' + (s.siteName || 'AFİLLİOTO') + ' — ' + (s.slogan || ''));
  if (s.aboutText) L.push('HAKKIMIZDA: ' + s.aboutText);
  L.push('ADRES: ' + (s.address || '') + ' | TELEFON/WHATSAPP: ' + (s.phone || '') + ' | ÇALIŞMA SAATLERİ: ' + (s.hours || '') + (s.email ? ' | E-POSTA: ' + s.email : ''));
  if (s.shipping) L.push('TESLİMAT: ' + s.shipping);
  L.push('HİZMETLER VE FİYATLAR (başlangıç fiyatları):');
  (d.services || []).filter(x => x.active !== false).forEach(x => L.push('- ' + x.title + ': ' + money(x.price) + (x.duration ? ', süre ' + x.duration : '') + '. ' + (x.desc || '')));
  L.push('MAĞAZA ÜRÜNLERİ:');
  (d.products || []).filter(x => x.active !== false).forEach(x => {
    const disc = Number(x.oldPrice) > Number(x.price) ? ' (indirimli, eski fiyat ' + money(x.oldPrice) + ')' : '';
    L.push('- (id:' + x.id + ') ' + x.name + ' [' + (cats[x.category] || '') + ']: ' + money(x.price) + disc + (Number(x.stock) <= 0 ? ', şu an stokta yok' : '') + (x.popular ? ', popüler' : '') + '. ' + (x.description || ''));
  });
  if (c.active && c.endDate && new Date(c.endDate) > new Date()) L.push('AKTİF KAMPANYA: ' + c.title + ' — ' + c.text + ' (bitiş: ' + c.endDate.replace('T', ' ') + ')');
  else L.push('AKTİF KAMPANYA: yok');
  if (s.announcementActive && s.announcement) L.push('DUYURU: ' + s.announcement);
  if ((d.steps || []).length) L.push('ÇALIŞMA ŞEKLİ: ' + d.steps.map((x, i) => (i + 1) + ') ' + x.title + ': ' + x.text).join(' '));
  if ((d.faq || []).length) { L.push('SIK SORULAN SORULAR:'); d.faq.forEach(x => L.push('S: ' + x.q + ' C: ' + x.a)); }
  L.push('KATEGORİLER: ' + (d.categories || []).map(x => x.name + ' (id:' + x.id + ')').join(', '));
  L.push('AÇILABİLEN SAYFALAR (goto): ' + Object.entries(SECTIONS).map(([k, v]) => '#' + k + ' = ' + v).join(', ') + ', magaza.html = tüm ürünler, magaza.html?urun=<ürün id> = ürün detayı, magaza.html?kategori=<kategori id> = kategori, whatsapp = WhatsApp sohbeti, ara = telefonla arama, yol = yol tarifi');
  return L.join('\n');
}

// Faturalandırma / anahtar sorunu olursa site asistanı otomatik gizlenir (1 saat sonra yeniden denenir)
async function noteProblem(env, e) {
  const m = String(e && e.message || e);
  if (/free tier is not available|billing/i.test(m)) await env.AFL.put('state:gemini-problem', 'billing', { expirationTtl: 3600 });
  else if (/API key not valid|API_KEY_INVALID|PERMISSION_DENIED/i.test(m)) await env.AFL.put('state:gemini-problem', 'key', { expirationTtl: 3600 });
}

async function gemini(key, kind, body) {
  const models = await pickModels(key, kind);
  const t0 = Date.now();
  let last = '';
  // Sırayla dene; yoğunlukta bir kez tekrar et. Toplam süre ~18 sn ile sınırlı (takılma olmasın).
  for (const m of models) {
    for (let attempt = 0; attempt < 3; attempt++) {
      if (Date.now() - t0 > 18000) throw new Error('Gemini yanıt vermedi: zaman aşımı ' + last);
      const b = JSON.parse(JSON.stringify(body));
      // "Düşünme"yi en aza indir: cevap çok daha hızlı gelir
      if (kind !== 'tts' && !noThink.has(m)) b.generationConfig = Object.assign({}, b.generationConfig, { thinkingConfig: /2\.5/.test(m) ? { thinkingBudget: 0 } : { thinkingLevel: 'minimal' } });
      const r = await fetch(GEMINI + '/models/' + m + ':generateContent?key=' + encodeURIComponent(key), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
      if (r.ok) { goodModel[kind] = m; return r.json(); }
      const txt = await r.text();
      last = m + ' ' + r.status + ' ' + txt.slice(0, 260);
      if (/API key not valid|API_KEY_INVALID/i.test(txt)) throw new Error('Gemini yanıt vermedi: ' + last);
      if (r.status === 400 && /thinking/i.test(txt) && !noThink.has(m)) { noThink.add(m); continue; }
      if (attempt === 0 && (r.status === 429 || r.status >= 500) && !/limit: 0|free tier is not available/i.test(txt)) { await new Promise(res => setTimeout(res, 500)); continue; }
      if (r.status === 404) modelCache.at = 0; // liste eskimiş olabilir, yenile
      break;
    }
  }
  throw new Error('Gemini yanıt vermedi: ' + last);
}

async function assistantReply(key, site, body) {
  const s = site.settings || {};
  const name = s.assistantName || 'AFİLLİ Aİ';
  const history = Array.isArray(body.history) ? body.history.slice(-8) : [];
  const msg = String(body.message || '').slice(0, 600);
  const ctx = String(body.context || '').slice(0, 120);
  const system = 'Sen ' + (s.siteName || 'AFİLLİOTO') + ' web sitesinin sesli ve yazılı asistanı "' + name + '"sın. Ankara Mamak\'taki bir oto yıkama, oto kuaför, seramik kaplama, pasta cila, lastik ve oto aksesuar işletmesini temsil ediyorsun.\n' +
    'KURALLAR: Her zaman Türkçe, sıcak, kibar ve kurumsal konuş. Cevapların kısa olsun (en fazla 2-3 cümle, sesli okunacak). Yalnızca aşağıdaki SİTE BİLGİLERİ\'ne dayan; fiyat, süre veya bilgi uydurma. Bilgi yoksa WhatsApp/telefondan sormalarını öner. Fiyatları "başlayan fiyatlarla" diye belirt. Randevu için Online Randevu bölümüne veya WhatsApp\'a yönlendir. Emoji, madde işareti ve markdown kullanma. Rakip işletmeler, siyaset veya site dışı konularda konuşma; nazikçe konuya dön.\n' +
    'Ziyaretçi bir sayfayı/bölümü açmanı, göstermeni, götürmeni isterse ya da konu buna uygunsa "goto" alanına AÇILABİLEN SAYFALAR listesinden birini yaz (ör. "#randevu", "#seramik", "magaza.html?urun=p1", "magaza.html?kategori=c1", "whatsapp"); açtığını cümlende belirt. Gerek yoksa "goto" boş kalsın.\n\nSİTE BİLGİLERİ:\n' + siteKnowledge(site);
  const contents = history.filter(h => h && h.text).map(h => ({ role: h.role === 'model' ? 'model' : 'user', parts: [{ text: String(h.text).slice(0, 600) }] }));
  let user = msg;
  if (!user && ctx === 'welcome') user = 'Siteye yeni giren ziyaretçiyi "Merhaba, ben ' + name + '" diye başlayarak karşıla ve neler yapabileceğini bir cümleyle söyle.';
  else if (!user && ctx.startsWith('urun:')) user = 'Ziyaretçi mağazada "' + ctx.slice(5) + '" ürününe tıkladı. Ürünü fiyatıyla 2 cümlede tanıt ve sepete eklemeye ya da WhatsApp\'tan sormaya davet et.';
  else if (!user && ctx) user = 'Ziyaretçi sitede "' + (SECTIONS[ctx] || ctx) + '" bölümüne tıkladı. Bu konuyu fiyatlarıyla birlikte kısa 2 cümlede tanıt ve randevuya davet et.';
  if (!user) user = 'Merhaba';
  contents.push({ role: 'user', parts: [{ text: user }] });
  const out = await gemini(key, 'fast', {
    systemInstruction: { parts: [{ text: system }] }, contents,
    generationConfig: { temperature: 0.6, maxOutputTokens: 400, responseMimeType: 'application/json',
      responseSchema: { type: 'OBJECT', properties: { say: { type: 'STRING' }, goto: { type: 'STRING' } }, required: ['say'] } }
  });
  let txt = ''; try { txt = out.candidates[0].content.parts.map(p => p.text || '').join(''); } catch (e) {}
  let j = {}; try { j = JSON.parse(txt); } catch (e) { j = { say: txt }; }
  const say = String(j.say || 'Size nasıl yardımcı olabilirim?').replace(/[*#_`]/g, '').trim();
  const go = String(j.goto || '').trim();
  return { say, goto: /^(#[a-z-]+|magaza\.html(\?(urun|kategori)=[a-z0-9_-]+)?|whatsapp|ara|yol)$/i.test(go) ? go : '' };
}

// Telaffuz: marka adları doğru okunsun
function speakable(t) {
  return String(t).replace(/AF[İI]LL[İI]\s*A[İI]\b/gi, 'Afilli Ey Ay').replace(/AF[İI]LL[İI]OTO/gi, 'Afilli Oto').replace(/\bTL\b/g, 'lira').replace(/₺\s?([\d.]+)/g, '$1 lira').replace(/%\s?(\d+)/g, 'yüzde $1');
}

/* Yönetim paneli asistanı: isteği düzenleme işlemlerine çevirir (panel uygular) */
async function adminAssistant(key, body) {
  const d = body.data || {};
  const pick = (o, ks) => Object.fromEntries(ks.filter(k => o && o[k] !== undefined).map(k => [k, o[k]]));
  const view = {
    settings: pick(d.settings || {}, ['siteName', 'slogan', 'heroBadge', 'heroTitle', 'heroText', 'aboutTitle', 'aboutText', 'whatsapp', 'whatsappMessage', 'phone', 'email', 'address', 'hours', 'shipping', 'announcement', 'announcementActive', 'instagram', 'facebook', 'tiktok', 'youtube', 'assistantName', 'assistantEnabled', 'assistantVoice', 'assistantGreeting']),
    campaign: d.campaign || {},
    services: (d.services || []).map(x => pick(x, ['id', 'title', 'desc', 'price', 'duration', 'active', 'icon'])),
    categories: (d.categories || []).map(x => pick(x, ['id', 'name', 'icon'])),
    products: (d.products || []).map(x => pick(x, ['id', 'name', 'category', 'price', 'oldPrice', 'stock', 'popular', 'active', 'description', 'dealEnd'])),
    faq: (d.faq || []).map((x, i) => ({ index: i, q: x.q, a: x.a }))
  };
  const system = 'Sen AFİLLİOTO sitesinin yönetim panelindeki sesli asistansın. Yönetici sana Türkçe yazarak veya konuşarak siteyi düzenletir. Görevin isteği aşağıdaki işlemlere çevirmek.\n' +
    'İŞLEMLER (op): update_service, add_service, delete_service, update_product, add_product, delete_product, update_category, add_category, delete_category, update_campaign, update_settings, add_faq, update_faq, delete_faq, publish.\n' +
    'Her işlemde "id" (hizmet/ürün/kategori id; SSS için index numarası) ve "fields_json" (değişecek alanların JSON nesnesi, metin olarak) ver. Örnek: {"op":"update_service","id":"s3","fields_json":"{\\"price\\":7000}"}.\n' +
    'Alanlar: hizmet {title, desc, price, duration, active, icon}; ürün {name, category(kategori id), price, oldPrice(indirim öncesi fiyat, indirim yoksa 0), stock, popular, active, description, dealEnd("YYYY-MM-DDTHH:MM" ya da "")}; kategori {name, icon}; kampanya {active, title, text, badge, endDate("YYYY-MM-DDTHH:MM"), buttonText}; ayarlar {phone, whatsapp(905xxxxxxxxx), address, hours, email, announcement, announcementActive, heroTitle, heroText, aboutTitle, aboutText, slogan, shipping, instagram, facebook, tiktok, youtube, assistantName, assistantEnabled, assistantVoice, assistantGreeting}; SSS {q, a}.\n' +
    'Fiyatlar sayı olsun (TL). "%10 zam" gibi toplu isteklerde her öğe için ayrı işlem üret ve yuvarlak sayılara yuvarla. İsim benzerliğiyle doğru id\'yi bul; emin değilsen işlem üretme, "say" ile sor. Yönetici "yayınla/kaydet" derse ya da açıkça isterse publish ekle. Şifre ve güvenlik ayarlarını değiştiremezsin. ' +
    '"say" alanında ne yaptığını 1-2 kısa cümleyle Türkçe söyle (sesli okunacak; markdown yok). Soru soruyorsa (ör. "seramik kaç lira") işlem üretmeden cevapla.\n\nGÜNCEL VERİ:\n' + JSON.stringify(view);
  const history = Array.isArray(body.history) ? body.history.slice(-8) : [];
  const contents = history.filter(h => h && h.text).map(h => ({ role: h.role === 'model' ? 'model' : 'user', parts: [{ text: String(h.text).slice(0, 800) }] }));
  contents.push({ role: 'user', parts: [{ text: String(body.message || '').slice(0, 1500) }] });
  const out = await gemini(key, 'text', {
    systemInstruction: { parts: [{ text: system }] }, contents,
    generationConfig: { temperature: 0.2, maxOutputTokens: 4000, responseMimeType: 'application/json',
      responseSchema: { type: 'OBJECT', properties: { say: { type: 'STRING' }, ops: { type: 'ARRAY', items: { type: 'OBJECT', properties: { op: { type: 'STRING' }, id: { type: 'STRING' }, fields_json: { type: 'STRING' } }, required: ['op'] } } }, required: ['say'] } }
  });
  let txt = ''; try { txt = out.candidates[0].content.parts.map(p => p.text || '').join(''); } catch (e) {}
  let j = {}; try { j = JSON.parse(txt); } catch (e) { j = { say: txt || 'Anlayamadım, tekrar söyler misiniz?' }; }
  const ALLOWED = ['update_service', 'add_service', 'delete_service', 'update_product', 'add_product', 'delete_product', 'update_category', 'add_category', 'delete_category', 'update_campaign', 'update_settings', 'add_faq', 'update_faq', 'delete_faq', 'publish'];
  const ops = (Array.isArray(j.ops) ? j.ops : []).filter(o => o && ALLOWED.includes(o.op)).slice(0, 200).map(o => {
    let fields = {}; try { fields = o.fields_json ? JSON.parse(o.fields_json) : {}; } catch (e) {}
    delete fields.adminHash; delete fields.vault;
    return { op: o.op, id: o.id == null ? '' : String(o.id), fields };
  });
  return { say: String(j.say || '').replace(/[*#_`]/g, '').trim() || 'Tamam.', ops };
}

async function tts(key, text, voice) {
  const out = await gemini(key, 'tts', {
    // Yalnızca okunacak metin gönderilir; talimat eklenirse model onu da sesli okuyor
    contents: [{ parts: [{ text: speakable(text) }] }],
    generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } }
  });
  const part = ((out.candidates || [])[0] || {}).content?.parts?.find(p => p.inlineData);
  if (!part) throw new Error('Ses üretilemedi');
  return toPCM(part.inlineData.data, part.inlineData.mimeType || '');
}

// Bazı ses modelleri WAV (RIFF başlıklı), bazıları ham PCM döndürür. Hepsini ham PCM'e çevir.
function toPCM(b64, mime) {
  const rateFromMime = (mime.match(/rate=(\d+)/) || [])[1];
  if (!b64.startsWith('UklGR')) return { audio: b64, rate: rateFromMime ? +rateFromMime : 24000 };
  const bin = atob(b64), u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  const dv = new DataView(u.buffer);
  let rate = 24000, off = 12, start = 44, len = u.length - 44;
  while (off + 8 <= u.length) {
    const id = String.fromCharCode(u[off], u[off + 1], u[off + 2], u[off + 3]), size = dv.getUint32(off + 4, true);
    if (id === 'fmt ') rate = dv.getUint32(off + 12, true);
    if (id === 'data') { start = off + 8; len = Math.min(size, u.length - start); break; }
    off += 8 + size + (size & 1);
  }
  let out = '';
  const pcm = u.subarray(start, start + len);
  for (let i = 0; i < pcm.length; i += 0x8000) out += String.fromCharCode.apply(null, pcm.subarray(i, i + 0x8000));
  return { audio: btoa(out), rate };
}

async function sha256(t) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
function same(a, b) { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
