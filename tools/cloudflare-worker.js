/* AFİLLİOTO – Panel kayıt sunucusu (Cloudflare Worker + KV, ücretsiz plan yeterli)
   GitHub anahtarı GEREKMEZ. Site içeriği (fiyatlar, ürünler, metinler) ve panelden yüklenen
   fotoğraflar Cloudflare KV'de saklanır. Panel yalnızca yönetici şifresiyle kayıt yapar.

   Kurulum (bir kerelik):
   1. dash.cloudflare.com → Storage & Databases → KV → Create → ad: afillioto
   2. Workers & Pages → Create → Worker → ad: afillioto-panel → Deploy → Edit code → bu dosyayı yapıştır → Deploy
   3. Worker → Settings → Bindings → Add → KV namespace → Variable name: AFL → afillioto → Save
   4. Worker adresini (https://afillioto-panel.XXXX.workers.dev) assets/js/core.js içindeki API satırına yaz.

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
      'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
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

async function sha256(t) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
function same(a, b) { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
