/* AFİLLİOTO – Panel kayıt sunucusu (Cloudflare Worker, ücretsiz plan yeterli)
   Panel bu sunucuya yalnızca yönetici şifresiyle bağlanır. GitHub anahtarı burada,
   Cloudflare'in şifreli "secret" alanında durur; tarayıcıya hiç gönderilmez.

   Kurulum (bir kerelik):
   1. dash.cloudflare.com → Workers & Pages → Create → Worker → bu dosyanın içeriğini yapıştır → Deploy
   2. Worker → Settings → Variables and Secrets → Add → Type: Secret
        Name: GITHUB_TOKEN   Value: (yalnızca afillioto deposu, Contents: Read and write izinli fine-grained token)
   3. Worker adresini (ör. https://afillioto-panel.KULLANICI.workers.dev) assets/js/panel-bridge.js içindeki API satırına yaz.

   Uç noktalar (panel-bridge.js ile uyumlu):
     GET  /check                → şifre doğruysa { ok: true }
     GET  /file?path=...        → GitHub contents yanıtı (sha + base64 içerik)
     PUT  /file?path=...        → { content (base64), message } ile dosyayı kaydeder
   Şifre: "X-Afl-Pass" başlığı. Depodaki data/site.json içindeki adminHash (SHA-256) ile karşılaştırılır,
   böylece panelden şifre değiştirildiğinde sunucu da yeni şifreyi otomatik tanır. */

const OWNER = 'yamannerhan', REPO = 'afillioto', BRANCH = 'main';
const ALLOWED_ORIGINS = ['https://afillioto.online', 'https://www.afillioto.online', 'http://afillioto.online'];
const WRITABLE = p => p === 'data/site.json' || /^assets\/img\/uploads\/[a-z0-9_-]+\.(webp|png|jpg)$/i.test(p);
const READABLE = p => WRITABLE(p);

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const cors = {
      'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
      'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-Afl-Pass',
      'Access-Control-Max-Age': '86400', 'Vary': 'Origin'
    };
    const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (origin && !ALLOWED_ORIGINS.includes(origin)) return json({ error: 'İzin verilmeyen kaynak' }, 403);
    if (!env.GITHUB_TOKEN) return json({ error: 'Sunucuda GITHUB_TOKEN tanımlı değil' }, 500);

    const gh = (path, init = {}) => fetch('https://api.github.com/repos/' + OWNER + '/' + REPO + path, {
      ...init,
      headers: { Authorization: 'Bearer ' + env.GITHUB_TOKEN, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'afillioto-panel', ...(init.headers || {}) }
    });

    // Şifre kontrolü: depodaki güncel adminHash ile
    const pass = req.headers.get('X-Afl-Pass') || '';
    const siteRes = await gh('/contents/data/site.json?ref=' + BRANCH);
    if (!siteRes.ok) return json({ error: 'GitHub okunamadı (' + siteRes.status + '). Anahtarın süresi dolmuş veya izni eksik olabilir.' }, 502);
    const siteFile = await siteRes.json();
    let adminHash = '';
    try { adminHash = JSON.parse(b64decode(siteFile.content)).settings.adminHash || ''; } catch (e) {}
    const hash = await sha256(pass);
    if (!pass || !adminHash || !timingSafeEqual(hash, adminHash)) {
      await new Promise(r => setTimeout(r, 600)); // kaba kuvvet denemelerini yavaşlat
      return json({ error: 'Şifre hatalı' }, 401);
    }

    const url = new URL(req.url);
    if (url.pathname === '/check') return json({ ok: true });

    if (url.pathname === '/file') {
      const path = url.searchParams.get('path') || '';
      if (req.method === 'GET') {
        if (!READABLE(path)) return json({ error: 'Bu dosyaya erişim yok' }, 403);
        if (path === 'data/site.json') return json(siteFile);
        const r = await gh('/contents/' + path + '?ref=' + BRANCH);
        if (r.status === 404) return json({ error: 'Bulunamadı' }, 404);
        return json(await r.json(), r.ok ? 200 : 502);
      }
      if (req.method === 'PUT') {
        if (!WRITABLE(path)) return json({ error: 'Bu dosyaya yazılamaz' }, 403);
        let body; try { body = await req.json(); } catch (e) { return json({ error: 'Geçersiz istek' }, 400); }
        if (!body || typeof body.content !== 'string') return json({ error: 'İçerik eksik' }, 400);
        if (body.content.length > 12 * 1024 * 1024) return json({ error: 'Dosya çok büyük' }, 413);
        if (path === 'data/site.json') {
          try { const d = JSON.parse(b64decode(body.content)); if (!d.settings || !Array.isArray(d.products)) throw 0; } catch (e) { return json({ error: 'site.json bozuk görünüyor, kaydedilmedi' }, 400); }
        }
        for (let attempt = 0; attempt < 2; attempt++) {
          let sha;
          if (path === 'data/site.json' && attempt === 0) sha = siteFile.sha;
          else { const ex = await gh('/contents/' + path + '?ref=' + BRANCH); if (ex.ok) sha = (await ex.json()).sha; }
          const put = await gh('/contents/' + path, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: body.message || 'Yönetim paneli güncellemesi', content: body.content, branch: BRANCH, ...(sha ? { sha } : {}) }) });
          if (put.ok) return json(await put.json());
          if (put.status !== 409 && put.status !== 422) return json({ error: 'GitHub kaydetmedi (' + put.status + ')' }, 502);
        }
        return json({ error: 'Kayıt çakıştı, tekrar deneyin' }, 409);
      }
    }
    return json({ error: 'Bulunamadı' }, 404);
  }
};

function b64decode(s) { const bin = atob(String(s).replace(/\n/g, '')); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new TextDecoder().decode(u); }
async function sha256(t) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
function timingSafeEqual(a, b) { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
