/* AFİLLİOTO – Panel köprüsü
   Panel artık GitHub anahtarı (token) istemez. Kayıtlar, anahtarı güvenle
   saklayan sunucu (Cloudflare Worker) üzerinden yapılır; yönetim şifresi yeterlidir. */
(function () {
  'use strict';
  // Kayıt sunucusu adresi (Cloudflare Worker). Boşsa köprü kapalıdır ve panel doğrudan GitHub'a bağlanır.
  // Kurulum: tools/cloudflare-worker.js dosyasının başındaki adımlar.
  var API = '';
  if (!API) { try { var g = JSON.parse(localStorage.getItem('afl_github') || '{}'); if (g.token === 'sunucuda-saklaniyor') localStorage.removeItem('afl_github'); } catch (e) {} return; }
  var OWNER = 'yamannerhan', REPO = 'afillioto';
  var PW = 'afl_pw', PENDING = 'afl_pw_new';
  var GH = 'https://api.github.com/repos/' + OWNER + '/' + REPO;
  var PLACEHOLDER = 'sunucuda-saklaniyor';
  // Kullanıcı panelde kendi GitHub anahtarını girdiyse köprü devre dışı kalır, kayıt doğrudan GitHub'a yapılır
  function ownToken() {
    try { var c = JSON.parse(localStorage.getItem('afl_github') || '{}'); return !!(c.token && c.token !== PLACEHOLDER); } catch (e) { return false; }
  }

  try {
    // Bağlantı bilgisi her cihazda hazır olsun (gerçek anahtar sunucuda durur)
    if (!ownToken()) localStorage.setItem('afl_github', JSON.stringify({ owner: OWNER, repo: REPO, branch: 'main', token: PLACEHOLDER }));
    // Şifresi bilinmeyen eski oturum varsa yeniden giriş istensin
    if (sessionStorage.getItem('afl_admin') && !sessionStorage.getItem(PW)) sessionStorage.removeItem('afl_admin');
  } catch (e) {}

  // Giriş ve şifre değiştirme sırasında şifreyi bu sekmede hatırla
  document.addEventListener('submit', function (e) {
    if (e.target && e.target.id === 'loginForm') {
      var pw = document.getElementById('pw');
      if (pw) sessionStorage.setItem(PW, pw.value);
    }
  }, true);
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-pw]');
    if (!b) return;
    var box = b.closest('.panel');
    var n = box && box.querySelector('[data-k="p1"]');
    var n2 = box && box.querySelector('[data-k="p2"]');
    var cur = box && box.querySelector('[data-k="p0"]');
    if (cur && cur.value === sessionStorage.getItem(PW) && n && n2 && n.value && n.value === n2.value && n.value.length >= 8) sessionStorage.setItem(PENDING, n.value);
  }, true);

  function jsonRes(obj, status) {
    return new Response(JSON.stringify(obj), { status: status || 200, headers: { 'Content-Type': 'application/json' } });
  }
  function headers(extra) {
    var h = { 'X-Afl-Pass': sessionStorage.getItem(PW) || '' };
    for (var k in (extra || {})) h[k] = extra[k];
    return h;
  }
  async function relay(r) {
    var j = {}; try { j = await r.json(); } catch (e) {}
    if (r.ok) return jsonRes(j, r.status);
    var msg = j.error || ('Sunucu hatası ' + r.status);
    if (r.status === 401) msg = 'Şifre doğrulanamadı. Çıkış yapıp tekrar giriş yapın.';
    if (r.status === 404) return jsonRes({ message: 'Bulunamadı' }, 404);
    return jsonRes({ message: msg }, 400);
  }

  var realFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    var url = typeof input === 'string' ? input : (input && input.url) || '';
    if (url.indexOf(GH) !== 0 || ownToken()) return realFetch(input, init);
    init = init || {};
    var method = (init.method || 'GET').toUpperCase();
    var rest = url.slice(GH.length).split('?')[0];

    if (rest === '' || rest === '/') {
      var c = await realFetch(API + '/check', { headers: headers(), cache: 'no-store' });
      if (!c.ok) return relay(c);
      return jsonRes({ full_name: OWNER + '/' + REPO, permissions: { push: true } });
    }
    if (rest.indexOf('/contents/') === 0) {
      var path = decodeURIComponent(rest.slice('/contents/'.length));
      var target = API + '/file?path=' + encodeURIComponent(path);
      if (method === 'GET' && !sessionStorage.getItem(PW)) return jsonRes({ message: 'Giriş gerekli' }, 404);
      if (method === 'GET') return relay(await realFetch(target, { headers: headers(), cache: 'no-store' }));
      if (method === 'PUT') {
        var body = {}; try { body = JSON.parse(init.body || '{}'); } catch (e) {}
        var r = await realFetch(target, { method: 'PUT', headers: headers({ 'Content-Type': 'application/json' }), body: JSON.stringify({ content: body.content, message: body.message }) });
        if (r.ok && path === 'data/site.json' && sessionStorage.getItem(PENDING)) {
          sessionStorage.setItem(PW, sessionStorage.getItem(PENDING));
          sessionStorage.removeItem(PENDING);
        }
        return relay(r);
      }
    }
    return jsonRes({ message: 'Desteklenmiyor' }, 400);
  };

  // Not: "GitHub Bağlantısı" menüsü yedek yol olarak görünür kalır (sunucu çalışmazsa kendi anahtarınızla kayıt)
})();
