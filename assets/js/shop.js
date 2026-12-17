/* AFİLLİOTO – Mağaza */
(async function () {
  'use strict';
  const { icon, esc, money, waLink, loadData, cart, toast, applyCommon, reveal, productCard, productVisual, discount, timeLeft, shortLeft } = window.AFL;
  let data;
  try { data = await loadData(); } catch (e) { console.error(e); return; }
  const s = data.settings || {};
  applyCommon(data);

  const cats = data.categories || [];
  const products = (data.products || []).filter(p => p.active !== false);
  const byId = id => products.find(p => p.id === id);
  const params = new URLSearchParams(location.search);
  const state = { cat: params.get('kategori') || 'all', q: '', sort: 'rec' };

  /* Kategoriler */
  const chips = document.getElementById('chips');
  const hasDeals = products.some(p => discount(p));
  const chipList = [{ id: 'all', name: 'Tümü', icon: 'bag' }]
    .concat(hasDeals ? [{ id: 'firsat', name: 'Fırsatlar', icon: 'fire' }] : [])
    .concat([{ id: 'populer', name: 'Popüler', icon: 'star' }])
    .concat(cats);
  chips.innerHTML = chipList.map(c => '<button class="chip" role="tab" data-cat="' + esc(c.id) + '">' + icon(c.icon) + esc(c.name) + '</button>').join('');
  chips.addEventListener('click', e => {
    const b = e.target.closest('[data-cat]'); if (!b) return;
    state.cat = b.dataset.cat; render();
    const u = new URL(location); if (state.cat === 'all') u.searchParams.delete('kategori'); else u.searchParams.set('kategori', state.cat);
    history.replaceState(null, '', u);
  });

  let qt;
  document.getElementById('q').addEventListener('input', e => { clearTimeout(qt); qt = setTimeout(() => { state.q = e.target.value; render(); }, 150); });
  document.getElementById('sort').addEventListener('change', e => { state.sort = e.target.value; render(); });

  const norm = t => String(t || '').toLocaleLowerCase('tr-TR');

  function render() {
    chips.querySelectorAll('.chip').forEach(c => c.classList.toggle('active', c.dataset.cat === state.cat));
    let list = products.slice();
    if (state.cat === 'firsat') list = list.filter(p => discount(p));
    else if (state.cat === 'populer') list = list.filter(p => p.popular);
    else if (state.cat !== 'all') list = list.filter(p => p.category === state.cat);
    if (state.q.trim()) { const q = norm(state.q.trim()); list = list.filter(p => norm(p.name + ' ' + p.description).includes(q)); }
    const sorters = {
      asc: (a, b) => a.price - b.price,
      desc: (a, b) => b.price - a.price,
      disc: (a, b) => discount(b) - discount(a),
      name: (a, b) => a.name.localeCompare(b.name, 'tr'),
      rec: (a, b) => (b.popular - a.popular) || (discount(b) - discount(a))
    };
    list.sort(sorters[state.sort]);
    document.getElementById('grid').innerHTML = list.map(p => productCard(p, cats)).join('');
    document.getElementById('empty').hidden = list.length > 0;
    const cname = (chipList.find(c => c.id === state.cat) || {}).name || 'Tümü';
    document.getElementById('info').textContent = cname + ' · ' + list.length + ' ürün';
    reveal();
  }

  document.getElementById('grid').addEventListener('click', e => {
    const add = e.target.closest('[data-add]');
    if (add) { cart.add(add.dataset.add); toast('Ürün sepete eklendi'); bump(); return; }
    const op = e.target.closest('[data-open]');
    if (op) openProduct(op.dataset.open);
  });

  function bump() {
    const b = document.getElementById('openCart');
    b.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }], { duration: 350 });
  }

  /* Katman yönetimi */
  const overlay = document.getElementById('overlay');
  const drawer = document.getElementById('drawer');
  const modal = document.getElementById('modal');
  function closeAll() {
    [overlay, drawer, modal].forEach(x => x.classList.remove('show'));
    drawer.setAttribute('aria-hidden', 'true'); modal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    if (params.get('urun')) { const u = new URL(location); u.searchParams.delete('urun'); history.replaceState(null, '', u); params.delete('urun'); }
  }
  overlay.addEventListener('click', closeAll);
  modal.addEventListener('click', e => { if (e.target === modal) closeAll(); });
  document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeAll));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeAll(); });

  /* Ürün detayı */
  function openProduct(id) {
    const p = byId(id); if (!p) return;
    const c = cats.find(x => x.id === p.category);
    const disc = discount(p), out = Number(p.stock) <= 0;
    document.getElementById('mMedia').innerHTML = productVisual(p, cats);
    document.getElementById('mInfo').innerHTML =
      '<span class="product-cat">' + esc(c ? c.name : '') + '</span>' +
      '<h2 id="mTitle">' + esc(p.name) + '</h2>' +
      '<div class="price-row" style="padding:0"><span class="price-now" style="font-size:1.6rem">' + money(p.price) + '</span>' +
      (disc ? '<span class="price-old">' + money(p.oldPrice) + '</span><span class="tag tag-sale">%' + disc + ' İndirim</span>' : '') + '</div>' +
      (timeLeft(p.dealEnd) ? '<div class="stock" style="color:#0a7cc4">' + icon('clock') + 'Fırsat bitimine: <span data-deal="' + esc(p.dealEnd) + '"><span>' + shortLeft(p.dealEnd) + '</span></span></div>' : '') +
      '<span class="stock' + (out ? ' out' : '') + '">' + icon(out ? 'close' : 'check') + (out ? 'Stokta yok' : 'Stokta var') + '</span>' +
      '<p class="desc">' + esc(p.description) + '</p>' +
      '<div class="modal-actions">' +
      (out ? '' : '<button class="btn btn-dark" id="mAdd">' + icon('cart') + 'Sepete Ekle</button>') +
      '<a class="btn btn-wa" target="_blank" rel="noopener" href="' + waLink(s.whatsapp, 'Merhaba AFİLLİOTO, "' + p.name + '" (' + money(p.price) + ') ürünü hakkında bilgi almak istiyorum.\n' + location.origin + location.pathname + '?urun=' + p.id) + '">' + icon('whatsapp') + 'Hemen Sor</a>' +
      '</div>';
    const add = document.getElementById('mAdd');
    if (add) add.addEventListener('click', () => { cart.add(p.id); toast('Ürün sepete eklendi'); bump(); closeAll(); });
    modal.classList.add('show'); overlay.classList.add('show'); modal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    const u = new URL(location); u.searchParams.set('urun', p.id); history.replaceState(null, '', u); params.set('urun', p.id);
  }

  /* Sepet */
  function renderCart() {
    const items = cart.get().map(it => ({ ...it, p: byId(it.id) })).filter(it => it.p);
    const body = document.getElementById('cartBody');
    const foot = document.getElementById('cartFoot');
    if (!items.length) {
      body.innerHTML = '<div class="empty">' + icon('cart') + '<p>Sepetiniz boş.</p></div>';
      foot.hidden = true; return;
    }
    foot.hidden = false;
    body.innerHTML = items.map(it =>
      '<div class="cart-item"><div class="cart-thumb">' + productVisual(it.p, cats) + '</div>' +
      '<div><h4>' + esc(it.p.name) + '</h4><div class="unit">' + money(it.p.price) + '</div>' +
      '<div class="qty" style="margin-top:.4rem"><button data-dec="' + esc(it.id) + '" aria-label="Azalt">' + icon('minus') + '</button><span>' + it.qty + '</span><button data-inc="' + esc(it.id) + '" aria-label="Artır">' + icon('plus') + '</button></div></div>' +
      '<b>' + money(it.p.price * it.qty) + '</b></div>').join('');
    document.getElementById('cartTotal').textContent = money(items.reduce((a, it) => a + it.p.price * it.qty, 0));
  }
  document.getElementById('cartBody').addEventListener('click', e => {
    const inc = e.target.closest('[data-inc]'), dec = e.target.closest('[data-dec]');
    const it = cart.get();
    if (inc) { const f = it.find(x => x.id === inc.dataset.inc); cart.qty(f.id, f.qty + 1); }
    if (dec) { const f = it.find(x => x.id === dec.dataset.dec); cart.qty(f.id, f.qty - 1); }
  });
  document.addEventListener('cart:change', renderCart);
  function openCart() {
    renderCart(); drawer.classList.add('show'); overlay.classList.add('show'); drawer.setAttribute('aria-hidden', 'false'); document.body.style.overflow = 'hidden';
  }
  document.getElementById('openCart').addEventListener('click', openCart);
  document.getElementById('clearCart').addEventListener('click', () => { cart.clear(); });

  document.getElementById('checkout').addEventListener('click', () => {
    const items = cart.get().map(it => ({ ...it, p: byId(it.id) })).filter(it => it.p);
    if (!items.length) return;
    const total = items.reduce((a, it) => a + it.p.price * it.qty, 0);
    const name = document.getElementById('oName').value.trim();
    const note = document.getElementById('oNote').value.trim();
    const lines = ['Merhaba AFİLLİOTO, sipariş vermek istiyorum:', '']
      .concat(items.map(it => '• ' + it.p.name + ' x' + it.qty + ' — ' + money(it.p.price * it.qty)))
      .concat(['', 'Toplam: ' + money(total), 'Teslimat: ' + document.getElementById('oDelivery').value])
      .concat(name ? ['Ad Soyad: ' + name] : [])
      .concat(note ? ['Adres / Not: ' + note] : []);
    window.open(waLink(s.whatsapp, lines.join('\n')), '_blank', 'noopener');
  });

  render();
  renderCart();
  if (params.get('urun')) openProduct(params.get('urun'));
  if (location.hash === '#sepet') openCart();
})();
