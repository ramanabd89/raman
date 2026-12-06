/* Storefront cart, wishlist, delivery zones, and checkout. */
(() => {
  'use strict';
  const RP = window.RP;
  const { I, S, store, $, app, productCache, esc, T, L, fmt, money, img, U, pkey, here, go, api, errMsg, toast, openSheet, pageHead, campaignSource } = RP;

  const cartCount = () => S.cart.reduce((a, i) => a + i.qty, 0);
  const cartTotal = () => S.cart.reduce((a, i) => a + i.qty * i.price, 0);
  let syncTimer;
  function saveCart() {
    store.set('cart', S.cart); updateCartBadge();
    if ($('#tabbar') && $('#tabbar').innerHTML) RP.renderTabbar(here().split(/[/?]/)[0] || undefined);
    if (S.user) { clearTimeout(syncTimer); syncTimer = setTimeout(() => api('/cart/sync', { method: 'POST', body: { items: S.cart.map((i) => ({ id: i.id, variant_id: i.variant_id, qty: i.qty })) } }).catch(() => {}), 1500); }
  }
  function updateCartBadge() {
    const n = cartCount();
    $('#btnCart').innerHTML = I.basket + (n ? `<span class="badge-count num">${n}</span>` : '');
  }
  const cartKey = (i) => `${i.id}:${i.variant_id || ''}`;

  function pushCart(p, qty = 1, variant = null) {
    const stock = variant ? variant.stock : p.stock;
    if (stock <= 0) { toast(T('outOfStockMsg')); return false; }
    const key = `${p.id}:${variant ? variant.id : ''}`;
    const ex = S.cart.find((i) => cartKey(i) === key);
    const cur = ex ? ex.qty : 0;
    if (cur + qty > stock) { toast(T('maxStock', { x: stock })); return false; }
    if (ex) ex.qty += qty;
    else S.cart.push({ id: p.id, variant_id: variant ? variant.id : null, variant_label: variant ? variant.label : null, qty,
      name_ku: p.name_ku, name_ar: p.name_ar, name_en: p.name_en, price: variant ? variant.price : p.price, image: p.image, stock, is_phone: !!(p.attrs && p.attrs.os) });
    return true;
  }
  function addToCart(p, qty = 1, variant = null) {
    if (p.has_variants && !variant) { go(`product/${p.id}`); return; }
    if (!pushCart(p, qty, variant)) return;
    saveCart();
    if (S.bundle && S.bundle.forId === p.id && S.bundle.items.length) showBundleSheet(S.bundle.items);
    else toast(T('added'));
  }
  function showBundleSheet(items) {
    let el = $('#bundleSheet');
    if (!el) { el = document.createElement('div'); el.id = 'bundleSheet'; el.className = 'sheet'; document.body.appendChild(el); }
    el.innerHTML = `<div class="grab"></div>
      <div class="sheet-head"><h3><span class="hic" style="background:var(--green-soft);color:var(--green)">${I.check}</span>${T('addedTo')}</h3><button class="close-btn" data-close>${I.close}</button></div>
      <div class="section-title" style="margin-top:0;font-size:16px">${T('boughtTogether')}</div>
      <div class="bundle-row">${items.map((b) => { productCache.set(b.id, b); return `<div class="bundle-item"><a href="${U(`product/${pkey(b)}`)}" data-close-nav><img src="${img(b.image)}" alt="" loading="lazy" decoding="async"></a>
        <div class="nm">${esc(L(b, 'name'))}</div><div class="bp">${money(b.price)}</div><button class="add-btn sm" data-add="${b.id}" aria-label="${esc(T('addToCart'))}">${I.plus}</button></div>`; }).join('')}</div>
      <a class="btn btn-primary" href="${U()}cart" data-close-nav>${I.basket}${T('viewCart')}</a>
      <button class="btn btn-soft" data-close>${T('continueShopping')}</button>`;
    RP.openPanel(el);
  }

  function saveWish(ids) { S.wish = [...new Set((ids || []).map(Number).filter(Boolean))]; store.set('wish', S.wish); }
  function syncWish() {
    if (!S.user) return;
    api('/wishlist/merge', { method: 'POST', body: { ids: S.wish } }).then((r) => saveWish(r.ids)).catch(() => {});
  }
  async function toggleWish(id, btn) {
    const on = !S.wish.includes(id);
    saveWish(on ? [...S.wish, id] : S.wish.filter((x) => x !== id));
    if (btn) { btn.classList.toggle('on', on); btn.setAttribute('aria-pressed', String(on)); const sp = btn.querySelector('span'); if (sp) sp.textContent = T(on ? 'wishSaved' : 'wishAdd'); }
    toast(T(on ? 'wishSaved' : 'wishRemoved'));
    if (S.user) { try { const r = await api('/wishlist/toggle', { method: 'POST', body: { product_id: id } }); saveWish(r.ids); } catch { /* kept locally */ } }
  }
  async function viewWishlist() {
    app.innerHTML = `${pageHead(T('wishlist'))}<div class="container"><div id="grid"><div class="grid">${'<div class="p-card skel"></div>'.repeat(4)}</div></div></div>`;
    if (!S.wish.length) { $('#grid').innerHTML = `<div class="empty"><div class="ic sq">${I.heart}</div><h3>${T('wishEmpty')}</h3><p>${T('wishEmptySub')}</p><a class="btn btn-primary" href="${U()}">${T('shopNow')}</a></div>`; return; }
    const list = await Promise.all(S.wish.slice(0, 60).map((id) => api(`/products/${id}`).then((d) => d.product).catch(() => null)));
    const items = list.filter(Boolean);
    if (items.length !== S.wish.length) saveWish(items.map((x) => x.id));
    if (!$('#grid')) return;
    $('#grid').innerHTML = items.length ? `<div class="grid">${items.map(RP.productCard).join('')}</div>` : `<div class="empty"><h3>${T('wishEmpty')}</h3></div>`;
  }

  function zones() {
    try { const z = JSON.parse(S.settings.delivery_zones || '[]'); if (Array.isArray(z) && z.length) return z; } catch { /* fall back */ }
    return String(S.settings.cities || '').split(',').map((c) => c.trim()).filter(Boolean).map((name) => ({ name, fee: Number(S.settings.delivery_fee || 0) }));
  }
  function deliveryFor(city, sub) {
    const freeOver = Number(S.settings.free_delivery_over || 0);
    if (freeOver && sub >= freeOver) return 0;
    const z = zones().find((x) => x.name === city);
    return z ? Number(z.fee) : Number(S.settings.delivery_fee || 0);
  }
  async function refreshCart() {
    if (!S.cart.length) return;
    try {
      const q = await api('/cart/quote', { method: 'POST', body: { items: S.cart.map((i) => ({ id: i.id, variant_id: i.variant_id, qty: i.qty })) } });
      S.bundleOff = q.bundle_discount || 0;
      let removed = false;
      const needOpt = q.items.filter((it) => it.choose_variant);
      if (needOpt.length) toast(T('chooseVariantNotice', { x: L(needOpt[0], 'name') }));
      S.cart = S.cart.map((i, idx) => {
        const it = q.items[idx];
        if (!it || !it.available || it.stock <= 0) { removed = true; return null; }
        return { ...i, ...it, qty: Math.min(i.qty, it.stock) };
      }).filter(Boolean);
      saveCart();
      if (removed) toast(T('err_product_unavailable'));
    } catch { /* offline: keep stored prices */ }
  }

  async function viewCart(skipRefresh) {
    if (!skipRefresh && S.cart.length) { app.innerHTML = '<div class="spinner"></div>'; await refreshCart(); }
    const n = cartCount();
    if (!n) {
      app.innerHTML = `${pageHead(T('cartTitle'), `<span class="pill num">${n} ${T('pcs')}</span>`)}
        <div class="empty"><div class="ic">${I.basket}</div><h3>${T('cartEmpty')}</h3><p>${T('cartEmptySub')}</p><a class="btn btn-primary" href="${U()}">${T('backToShop')}</a></div>`;
      return;
    }
    const bOff = Math.min(S.bundleOff || 0, cartTotal());
    const sub = cartTotal() - bOff;
    const freeOver = Number(S.settings.free_delivery_over || 0);
    const fees = zones().map((z) => Number(z.fee));
    const minFee = fees.length ? Math.min(...fees) : Number(S.settings.delivery_fee || 0);
    const isFree = freeOver && sub >= freeOver;
    app.innerHTML = `${pageHead(T('cartTitle'), `<span class="pill">${n} ${T('pcs')}</span>`)}
      <div class="container cart-layout">
        <div>${S.cart.map((i) => `
          <div class="card cart-item">
            <a href="${U(`product/${i.id}`)}"><img src="${img(i.image)}" alt="" loading="lazy" decoding="async"></a>
            <div class="info"><div class="nm">${esc(L(i, 'name'))}</div>${i.variant_label ? `<div class="vlabel">${esc(i.variant_label)}</div>` : ''}${money(i.price)}</div>
            <div style="display:flex;flex-direction:column;align-items:flex-end;gap:8px">
              <button class="rm-btn" data-rm="${esc(cartKey(i))}" aria-label="${esc(T('delete'))}">${I.trash}</button>
              <div class="qty"><button data-dec="${esc(cartKey(i))}">${I.minus}</button><span class="num">${i.qty}</span><button data-inc="${esc(cartKey(i))}">${I.plus}</button></div>
            </div>
          </div>`).join('')}</div>
        <div class="card summary cart-summary">
          ${freeOver && sub < freeOver ? `<div class="hint">${esc(T('freeDeliveryHint', { x: `${fmt(freeOver - sub)} ${T('currency')}` }))}<div class="progress"><i style="width:${Math.min(100, (sub / freeOver) * 100)}%"></i></div></div>` : ''}
          ${tradeinBox()}
          <div class="sum-row"><span>${T('subtotal')}</span>${money(sub + bOff)}</div>
          ${bOff ? `<div class="sum-row"><span>${I.gift}${T('bundleOff')}</span><b class="num" style="color:var(--green)">-${fmt(bOff)}</b></div>` : ''}
          ${S.tradein ? `<div class="sum-row"><span>${T('tiCredit')}</span><b class="num" style="color:var(--green)">-${fmt(Math.min(S.tradein.estimate, sub))}</b></div>` : ''}
          <div class="sum-row"><span>${T('delivery')}</span>${isFree || !minFee ? `<b style="color:var(--green)">${T('free')}</b>` : `<span>${fees.length > 1 && new Set(fees).size > 1 ? `<small style="color:var(--ink-2)">${T('from')}</small> ` : ''}${money(minFee)}</span>`}</div>
          <div class="sum-row total"><span>${T('total')}</span>${money(sub - (S.tradein ? Math.min(S.tradein.estimate, sub) : 0) + (isFree ? 0 : minFee))}</div>
          <a class="btn btn-primary btn-block checkout-btn" href="${U()}checkout">${esc(T('checkoutWith', { x: `${fmt(sub - (S.tradein ? Math.min(S.tradein.estimate, sub) : 0) + (isFree ? 0 : minFee))} ${T('currency')}` }))}</a>
          <p class="checkout-trust">${I.shield}<span>${esc(T('checkoutTrust', { x: S.settings.exchange_days || 3 }))}</span></p>
        </div>
      </div>`;
    app.onclick = (e) => {
      if (e.target.closest('[data-ti-remove]')) { S.tradein = null; store.del('tradein'); return viewCart(true); }
      const b = e.target.closest('[data-inc],[data-dec],[data-rm]'); if (!b) return;
      const key = b.dataset.inc || b.dataset.dec || b.dataset.rm;
      const it = S.cart.find((x) => cartKey(x) === key); if (!it) return;
      if (b.dataset.inc) { if (it.qty < (it.stock || 99)) it.qty++; else toast(T('maxStock', { x: it.stock })); }
      if (b.dataset.dec) it.qty = Math.max(1, it.qty - 1);
      if (b.dataset.rm) S.cart = S.cart.filter((x) => cartKey(x) !== key);
      saveCart(); viewCart(true);
      if (S.cart.length) refreshCart().then(() => { if (here().startsWith('cart')) viewCart(true); }); else S.bundleOff = 0;
    };
  }

  function tradeinBox() {
    if (S.settings.tradein_enabled !== '1') return '';
    if (!S.tradein && !S.cart.some((i) => i.is_phone)) return '';
    if (!S.tradein) return `<a class="ti-banner" href="${U()}tradein?from=cart">${I.swap}<span>${T('tiCartBanner')}</span>${I.chev}</a>`;
    return `<div class="ti-applied">${I.swap}<div><b>${esc(S.tradein.label)}</b><small>${T('tiNote')}</small></div><button data-ti-remove aria-label="${esc(T('delete'))}">${I.close}</button></div>`;
  }

  async function viewCheckout() {
    if (!S.user) { go(U('quick?next=checkout')); return; }
    if (!cartCount()) { go(U('cart')); return; }
    app.innerHTML = '<div class="spinner"></div>';
    const [me, addresses] = await Promise.all([api('/me').catch(() => null), api('/me/addresses').catch(() => []), refreshCart()]);
    if (!me) { go(U('quick?next=checkout')); return; }
    if (!cartCount()) { go(U('cart')); return; }
    const user = me.user;
    const def = addresses[0] || {};
    const zs = zones();
    const bOff = Math.min(S.bundleOff || 0, cartTotal());
    const sub = cartTotal() - bOff;
    let useWallet = false;
    let coupon = null;
    let source = null;
    app.innerHTML = `${pageHead(T('checkout'))}
      <div class="container cart-layout">
        <form class="card" id="coForm" style="padding:20px">
          <div class="section-title" style="margin-top:0">${T('shippingInfo')}</div>
          <div id="coErr"></div>
          <div class="field"><label>${T('name')}</label><input class="input" name="name" value="${esc(user.name)}" required></div>
          <div class="field"><label>${T('phone')}</label><input class="input num" name="phone" type="tel" value="${esc(user.phone)}" required style="text-align:start"></div>
          <div class="field"><label>${T('city')}</label><select class="input" name="city" required>
            ${zs.length > 1 ? `<option value="" ${def.city ? '' : 'selected'} disabled>${T('chooseCity')}</option>` : ''}
            ${zs.map((z) => `<option value="${esc(z.name)}" ${z.name === def.city ? 'selected' : ''}>${esc(z.name)} — ${Number(z.fee) ? `${fmt(z.fee)} ${T('currency')}` : T('free')}${z.eta ? ` · ${esc(z.eta)}` : ''}</option>`).join('')}</select><div class="eta" id="coEta"></div></div>
          <div class="field"><label>${T('address')}</label><input class="input" name="address" value="${esc([def.area, def.details].filter(Boolean).join(' - '))}" required></div>
          <button type="button" class="link-btn" id="noteToggle">${T('addNote')}</button>
          <div class="field hidden" id="noteField"><label>${T('note')}</label><textarea class="input" name="note"></textarea></div>
          ${me.stats.orders === 0 ? `<div class="field"><label>${T('heardFrom')} <span style="font-weight:400;color:var(--muted)">(${T('optional')})</span></label>
            <div class="src-chips">${['tiktok', 'instagram', 'facebook', 'snapchat', 'friend', 'influencer', 'google', 'store', 'other'].map((k) => `<button type="button" class="chip" data-src="${k}">${({ tiktok: 'TikTok', instagram: 'Instagram', facebook: 'Facebook', snapchat: 'Snapchat', google: 'Google' })[k] || T(`src_${k}`)}</button>`).join('')}</div></div>` : ''}
          <div class="section-title">${T('payment')}</div>
          <label class="check on"><input type="radio" checked> ${T('cod')}</label>
          ${user.wallet > 0 ? `<label class="check" id="walletChk"><input type="checkbox" name="use_wallet"> ${esc(T('useWallet', { x: `${fmt(user.wallet)} ${T('currency')}` }))}</label>` : ''}
        </form>
        <div class="card summary">
          ${S.cart.map((i) => `<div class="sum-row"><span>${esc(L(i, 'name'))}${i.variant_label ? ` (${esc(i.variant_label)})` : ''} × <span class="num">${i.qty}</span></span><span class="num">${fmt(i.price * i.qty)}</span></div>`).join('')}
          ${bOff ? `<div class="sum-row"><span>${T('bundleOff')}</span><span class="num" style="color:var(--green)">-${fmt(bOff)}</span></div>` : ''}
          <div class="coupon-row" id="couponBox">
            <input class="input" id="couponIn" placeholder="${esc(T('coupon'))}" autocomplete="off" style="text-transform:uppercase">
            <button type="button" class="btn btn-soft" id="couponBtn">${T('apply')}</button>
          </div>
          <div id="couponMsg"></div>
          ${S.tradein ? `<div class="sum-row"><span>${T('tiCredit')}<br><small style="color:var(--muted)">${esc(S.tradein.label)}</small></span><span class="num" style="color:var(--green)" id="tiAmt"></span></div>` : ''}
          <div class="sum-row hidden" id="discountRow"><span>${T('discountLbl')} <span class="num" id="couponCode"></span></span><span class="num" style="color:var(--green)" id="discountAmt"></span></div>
          <div class="sum-row" style="border-top:1px solid var(--line);padding-top:10px"><span>${T('delivery')}</span><span id="coDelivery"></span></div>
          <div class="sum-row hidden" id="walletRow"><span>${T('walletUsed')}</span><span class="num" style="color:var(--green)" id="walletAmt"></span></div>
          <div class="sum-row total"><span>${T('total')}</span><span id="coTotal"></span></div>
          <button class="btn btn-primary btn-block" id="placeBtn" style="margin-top:12px">${T('placeOrder')}</button>
        </div>
      </div>`;
    const recalc = () => {
      const city = $('#coForm').city.value;
      const disc = coupon ? coupon.discount : 0;
      const zone = zs.find((z) => z.name === city);
      $('#coEta').innerHTML = zone && zone.eta ? `${I.truck}<span>${esc(T('deliveryEta', { x: zone.eta }))}</span>` : '';
      const delivery = city ? deliveryFor(city, sub - disc) : 0;
      $('#coDelivery').innerHTML = !city ? '<span style="color:var(--muted)">—</span>' : delivery ? money(delivery) : `<b style="color:var(--green)">${T('free')}</b>`;
      $('#discountRow').classList.toggle('hidden', !disc);
      $('#discountAmt').textContent = `-${fmt(disc)}`;
      $('#couponCode').textContent = coupon ? `(${coupon.code})` : '';
      const ti = S.tradein ? Math.min(S.tradein.estimate, sub - disc) : 0;
      if ($('#tiAmt')) $('#tiAmt').textContent = `-${fmt(ti)}`;
      const used = useWallet ? Math.min(user.wallet, sub - disc - ti + delivery) : 0;
      $('#walletRow').classList.toggle('hidden', !used);
      $('#walletAmt').textContent = `-${fmt(used)}`;
      $('#coTotal').innerHTML = money(sub - disc - ti + delivery - used);
    };
    recalc();
    $('#coForm').city.onchange = recalc;
    $('#noteToggle').onclick = () => { $('#noteToggle').remove(); $('#noteField').classList.remove('hidden'); $('#coForm').note.focus(); };
    app.querySelectorAll('[data-src]').forEach((b) => b.onclick = () => {
      source = source === b.dataset.src ? null : b.dataset.src;
      app.querySelectorAll('[data-src]').forEach((x) => x.classList.toggle('active', x.dataset.src === source));
    });
    const couponErr = (e) => (e.code === 'coupon_min_order' ? T('err_coupon_min_order', { x: `${fmt(e.data.detail)} ${T('currency')}` }) : errMsg(e));
    const drawCoupon = () => {
      $('#couponBox').classList.toggle('hidden', !!coupon);
      $('#couponMsg').innerHTML = coupon ? `<div class="coupon-ok">${I.check}<span>${T('couponApplied')}: <b class="num">${esc(coupon.code)}</b></span><button type="button" id="couponRm">${T('removeCode')}</button></div>` : '';
      if (coupon) $('#couponRm').onclick = () => { coupon = null; drawCoupon(); recalc(); };
    };
    $('#couponBtn').onclick = async () => {
      const code = $('#couponIn').value.trim();
      if (!code) return;
      try {
        const r = await api('/coupons/check', { method: 'POST', body: { code, items: S.cart.map((i) => ({ id: i.id, variant_id: i.variant_id, qty: i.qty })) } });
        coupon = { code: r.code, discount: r.discount };
        drawCoupon(); recalc();
      } catch (e) { $('#couponMsg').innerHTML = `<div class="err" style="margin:8px 0 0">${esc(couponErr(e))}</div>`; }
    };
    $('#couponIn').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); $('#couponBtn').click(); } };
    const wc = $('#walletChk');
    if (wc) wc.querySelector('input').onchange = (e) => { useWallet = e.target.checked; wc.classList.toggle('on', useWallet); recalc(); };
    $('#placeBtn').onclick = async () => {
      const f = $('#coForm');
      if (!f.reportValidity()) return;
      const fd = new FormData(f);
      const btn = $('#placeBtn'); btn.disabled = true;
      try {
        const order = await api('/orders', { method: 'POST', body: {
          items: S.cart.map((i) => ({ id: i.id, variant_id: i.variant_id || undefined, qty: i.qty })),
          name: fd.get('name'), phone: fd.get('phone'), city: fd.get('city'), address: fd.get('address'), note: fd.get('note'), use_wallet: useWallet,
          coupon: coupon ? coupon.code : undefined, source: source || undefined, utm: campaignSource() || undefined,
          tradein: S.tradein ? { model_id: S.tradein.model_id, answers: S.tradein.answers } : undefined,
        } });
        if (!addresses.length) api('/me/addresses', { method: 'POST', body: { city: fd.get('city'), details: fd.get('address') } }).catch(() => {});
        S.cart = []; saveCart(); S.tradein = null; store.del('tradein');
        app.innerHTML = `<div class="empty"><div class="ic" style="background:var(--green-soft);color:var(--green)">${I.check}</div>
          <h3>${T('orderPlaced')}</h3><p>${T('orderPlacedSub')}</p>
          <p><b>${esc(T('orderNo', { x: order.id }))}</b></p>
          <a class="btn btn-primary" href="${U()}order/${order.id}">${T('myOrders')}</a></div>`;
      } catch (e) {
        btn.disabled = false;
        if (e.code && e.code.startsWith('coupon_')) { coupon = null; drawCoupon(); recalc(); }
        if (e.code && e.code.startsWith('tradein_')) { S.tradein = null; store.del('tradein'); }
        $('#coErr').innerHTML = `<div class="err">${esc(e.code && e.code.startsWith('coupon_') ? couponErr(e) : errMsg(e))}</div>`;
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    };
  }

  Object.assign(RP, { cartCount, cartTotal, saveCart, updateCartBadge, pushCart, addToCart, saveWish, syncWish, toggleWish, viewWishlist, zones, deliveryFor, refreshCart, viewCart, viewCheckout });
})();
