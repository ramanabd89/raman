/* Product detail page, used phone inspection card, customer reviews, and phone comparison. */
(() => {
  'use strict';
  /** "iPhone 13 Pro Max" / "آيفون ١٣ برو ماكس" / "13promax" → "iphone 13 pro max" */
  const normModel = (t) => String(t || '').toLowerCase()
    .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
    .replace(/(آيفون|ايفون|أيفون|ئایفۆن|ایفون)/g, ' iphone ').replace(/(برو|پرۆ)/g, ' pro ').replace(/(ماكس|ماکس)/g, ' max ')
    .replace(/(بلس|پلەس|پلس)/g, ' plus ').replace(/(الترا|ئەلترا)/g, ' ultra ').replace(/(ميني|مینی)/g, ' mini ')
    .replace(/(سامسونج|سامسونگ|سامسۆنگ|سامسونك|جالكسي|گالاکسی|كالكسي)/g, ' galaxy ')
    .replace(/promax/g, 'pro max').replace(/[^a-z0-9\u0600-\u06FF]+/g, ' ').replace(/(\d)([a-z])/g, '$1 $2').replace(/([a-z])(\d)/g, '$1 $2')
    .replace(/\s+/g, ' ').trim();
  const MODS = ['pro', 'max', 'plus', 'mini', 'ultra', 'air', 'fe', 'lite', 'e'];
  /** the option for the phone the customer searched ("13 pro max" → the iPhone 13 Pro Max cover): same number, same Pro/Max/Plus words */
  function modelFromSearch(variants) {
    if (variants.length < 2) return null;
    let q = ''; try { q = sessionStorage.getItem('rp_q') || ''; } catch { return null; }
    const qt = normModel(q).split(' ').filter(Boolean);
    const nums = qt.filter((t) => /^[a-z]?\d+$/.test(t));
    if (!nums.length) return null;
    let best = null; let bestScore = 0;
    for (const v of variants) {
      const lt = normModel(v.label).split(' ');
      if (!nums.every((n) => lt.includes(n))) continue;
      const qMods = qt.filter((t) => MODS.includes(t)); const lMods = lt.filter((t) => MODS.includes(t));
      if (qMods.some((x) => !lMods.includes(x))) continue;
      const score = qt.filter((t) => lt.includes(t)).length * 10 - lMods.filter((x) => !qMods.includes(x)).length;
      if (score > bestScore) { bestScore = score; best = v; }
    }
    return best;
  }
  const RP = window.RP;
  const { I, S, BASE, store, $, app, productCache, esc, T, L, bidiName, stars, fmt, money, safeUrl, img, U, pkey, go, csrfHeaders, api, errMsg, toast, openSheet, pageHead, trustStrip } = RP;

  function inspectionCard(p) {
    const bh = Number(p.battery_health) || 0;
    const notes = L(p, 'cosmetic_notes');
    const yes = (on, label) => `<div class="ic-item ${on ? 'on' : 'off'}">${on ? I.check : I.close}<span>${label}</span></div>`;
    return `<section class="inspect-card" aria-label="${esc(T('inspectTitle'))}">
      <div class="ic-head"><b>${I.shield}${T('inspectTitle')}</b>${p.condition_grade ? `<span class="grade g-${esc(p.condition_grade.replace('+', 'p').toLowerCase())}">${esc(p.condition_grade)}</span>` : ''}</div>
      ${p.condition_grade ? `<p class="ic-grade">${esc(T(RP.GRADE_KEY[p.condition_grade] || 'gradeA'))}</p>` : ''}
      ${bh ? `<div class="ic-bat"><span>${T('batteryHealth')}</span><b class="num">${bh}%</b><div class="bar" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${bh}"><i style="width:${Math.min(100, bh)}%" class="${bh >= 90 ? 'hi' : bh >= 80 ? 'mid' : 'lo'}"></i></div></div>` : ''}
      <div class="ic-grid">${yes(p.has_box, T('boxIncluded'))}${yes(p.has_charger, T('chargerIncluded'))}
        <div class="ic-item ${p.used_warranty_days ? 'on' : 'off'}">${I.shield}<span>${p.used_warranty_days ? esc(T('shopWarrantyDays', { x: p.used_warranty_days })) : T('noShopWarranty')}</span></div></div>
      ${notes ? `<p class="ic-notes">${esc(notes)}</p>` : ''}
    </section>`;
  }

  async function viewProduct(id) {
    app.innerHTML = '<div class="spinner"></div>';
    let data;
    try { data = await api(`/products/${id}`); } catch { app.innerHTML = `<div class="empty"><h3>${T('noResults')}</h3><a class="btn btn-primary" href="${U()}">${T('backToShop')}</a></div>`; return; }
    const p = data.product; productCache.set(p.id, p);
    store.set('seen', [p.id, ...store.get('seen', []).filter((x) => x !== p.id)].slice(0, 12));
    const isPhone = !!(p.attrs && p.attrs.os);
    const pct = Math.min(Number(S.settings.bundle_discount_percent) || 0, 50);
    const bundleItems = isPhone && pct ? (data.bundle || []).filter((b) => !b.has_variants && b.stock > 0 && !(b.attrs && b.attrs.os)).slice(0, 3) : [];
    const vid = safeUrl(p.video_url);
    const vidFile = /\.(mp4|webm)(\?|$)/i.test(vid);
    const pr = data.proof || {};
    const variants = p.variants || [];
    const searched = modelFromSearch(variants);
    let variant = searched || variants.find((v) => v.stock > 0) || variants[0] || null;
    const gallery = [p.image, ...(p.images || [])].filter(Boolean);
    let qty = 1;
    app.innerHTML = `${pageHead(esc(L(p, 'name')).slice(0, 40))}
      <div class="container">
        <div class="pd">
          <div class="pd-gallery">
            <div class="main"><span class="tag off end hidden" id="offTag"></span>
              <div class="swipe" id="swipe">${gallery.map((g, i) => `<img src="${img(g)}" alt="${esc(L(p, 'name'))}" ${i ? 'loading="lazy"' : ''} decoding="async">`).join('')}</div>
              ${gallery.length > 1 ? `<div class="swipe-dots">${gallery.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>` : ''}</div>
            ${vid && vidFile ? `<video class="pd-video" src="${esc(vid)}" controls preload="none" playsinline></video>` : ''}
            ${vid && !vidFile ? `<a class="video-btn" href="${esc(vid)}" target="_blank" rel="noopener">${I.play}<span>${T('watchVideo')}</span></a>` : ''}
            ${gallery.length > 1 ? `<div class="thumbs">${gallery.map((g, i) => `<button class="${i === 0 ? 'active' : ''}" data-img="${img(g)}"><img src="${img(g)}" alt="" loading="lazy" decoding="async"></button>`).join('')}</div>` : ''}
          </div>
          <div class="card pd-info">
            ${p.brand ? `<div class="brand">${esc(p.brand)}</div>` : ''}
            ${(p.tags || []).length ? `<div class="ptags">${p.tags.map((t) => `<span class="ptag" style="background:${esc(t.color)}1f;color:${esc(t.color)}">${esc(L(t, 'name'))}</span>`).join('')}</div>` : ''}
            <h1>${bidiName(L(p, 'name'))}</h1>
            ${p.rating_count ? `<button class="pd-rate" id="jumpRev">${stars(p.rating_avg)}<b class="num">${Number(p.rating_avg).toFixed(1)}</b><span>${esc(T('reviewsN', { x: p.rating_count }))}</span></button>` : ''}
            <div class="prices" id="pdPrice"></div>
            ${p.is_used ? inspectionCard(p) : ''}
            <div class="deliv-line">${I.truck}<span>${T('deliveryLine')}${Number(S.settings.free_delivery_over) ? ` · ${esc(T('freeOverLine', { x: `${fmt(S.settings.free_delivery_over)} ${T('currency')}` }))}` : ''}</span></div>
            ${variants.length ? `<div class="variant-lbl">${T('chooseOption')}</div><div class="variants">${[...variants].sort((a, b) => (b === searched) - (a === searched) || b.price - a.price).map((v) => `<button class="variant ${v.stock <= 0 ? 'oos' : ''}" data-variant="${v.id}">${esc(v.label)}<small class="num">${fmt(v.price)}</small></button>`).join('')}</div>` : ''}
            <div class="stock" id="pdStock"></div>
            ${pr.viewers >= 2 || pr.sold30 >= 3 ? `<div class="pd-live">${pr.viewers >= 2 ? `<span><i class="dot-live"></i>${esc(T('viewersNow', { x: pr.viewers }))}</span>` : ''}${pr.sold30 >= 3 ? `<span>${I.fire}${esc(T('soldMonth', { x: pr.sold30 }))}</span>` : ''}</div>` : ''}
            ${p.attrs && p.attrs.os && S.settings.proof_enabled === '1' ? `<div class="proof"><b>${I.shield}${T('proofTitle')}</b><ul>
              <li>${T('proof1')}</li><li>${T('proof2')}</li><li>${T('proof3')}</li>${S.settings.warranty_text ? `<li>${esc(S.settings.warranty_text)}</li>` : ''}</ul></div>` : ''}
            <div class="pd-actions">
              <div class="qty" id="qtyBox"><button id="qMinus">${I.minus}</button><span id="qVal" class="num">1</span><button id="qPlus">${I.plus}</button></div>
              <button class="btn btn-primary" id="addBtn">${I.basket}${T('addToCart')}</button>
            </div>
            ${Number(S.settings.exchange_days) > 0 ? `<div class="xchg-note">${I.check}<span>${esc(T('exchangeNote', { x: S.settings.exchange_days }))}</span></div>` : ''}
            <a class="btn btn-wa btn-block hidden" id="askStock" target="_blank" rel="noopener">${I.whatsapp}${T('askStock')}</a>
            ${p.attrs && p.attrs.os && S.settings.tradein_enabled === '1' ? `<a class="ti-hint" href="${U()}tradein">${I.swap}<span>${T('tiCartBanner')}</span>${I.chev}</a>` : ''}
            <div class="pd-minis"><button class="share-mini wish-btn ${S.wish.includes(p.id) ? 'on' : ''}" id="wishBtn" data-wish="${p.id}" aria-pressed="${S.wish.includes(p.id)}">${I.heart}<span>${T(S.wish.includes(p.id) ? 'wishSaved' : 'wishAdd')}</span></button><button class="share-mini" id="shareBtn" aria-label="${esc(T('share'))}">${I.share}${T('share')}</button>
              ${isPhone ? `<button class="share-mini" id="cmpBtn">${I.scale}${T('compareWith')}</button>` : ''}</div>
            ${trustStrip()}
            <div class="cashback-note hidden" id="pdCashback"></div>
            ${(p.specs || []).length || p.model_code ? `<div class="pd-desc"><h3>${T('specs')}</h3><table class="specs">${p.model_code ? `<tr><th>${T('modelCode')}</th><td dir="ltr" class="num">${esc(p.model_code)}</td></tr>` : ''}${(p.specs || []).map((x) => `<tr><th>${esc(x.k)}</th><td dir="auto">${esc(x.v)}</td></tr>`).join('')}</table></div>` : ''}
            ${L(p, 'desc') ? `<div class="pd-desc"><h3>${T('description')}</h3><p>${esc(L(p, 'desc'))}</p></div>` : ''}
          </div>
        </div>
        ${bundleItems.length ? `<section class="card bundle-box">
          <h3>${I.gift}${T('bundleTitle')}</h3><p>${esc(T('bundleNote', { x: pct }))}</p>
          <div class="bx-items"><div class="bx-item main"><img src="${img(p.image)}" alt="" loading="lazy" decoding="async"><span>${T('thisItem')}</span></div>
            ${bundleItems.map((b) => `<span class="bx-plus">+</span><label class="bx-item"><input type="checkbox" data-bx="${b.id}" checked><img src="${img(b.image)}" alt="" loading="lazy" decoding="async"><span>${bidiName(L(b, 'name'))}</span>
              <small><s class="num">${fmt(b.price)}</s> <b class="num">${fmt(b.price - Math.floor((b.price * pct) / 100))}</b></small></label>`).join('')}</div>
          <div class="bx-foot"><div><div id="bxTotal"></div><div class="bx-save" id="bxSave"></div></div><button class="btn btn-primary" id="bxAdd">${I.basket}${T('bundleAdd')}</button></div>
        </section>` : ''}
        ${(data.bundle || []).length ? `<div class="section-title">${T('boughtTogether')}</div><div class="grid">${data.bundle.map(RP.productCard).join('')}</div>` : ''}
        ${S.settings.reviews_enabled !== '0' ? '<section class="card reviews-sec" id="reviewsSec"></section>' : ''}
        ${data.related.length ? `<div class="section-title">${T('related')}</div><div class="grid">${data.related.map(RP.productCard).join('')}</div>` : ''}
      </div>`;
    S.bundle = { forId: p.id, items: data.bundle || [] };
    const render = () => {
      const curPrice = variant ? variant.price : p.price;
      const cbPct = Number(S.settings.cashback_percent) || 0;
      $('#pdCashback').classList.toggle('hidden', !cbPct);
      if (cbPct) $('#pdCashback').innerHTML = `${I.gift}<span>${esc(T('cashbackNote', { x: `${fmt(Math.floor((curPrice * cbPct) / 100))} ${T('currency')}` }))}</span>`;
      S.waContext = `${L(p, 'name')}${variant ? ` (${variant.label})` : ''} — ${location.origin}${BASE}p/${p.id}`;
      RP.renderWhatsApp();
      const price = variant ? variant.price : p.price;
      const old = variant ? variant.old_price : p.old_price;
      const stock = variant ? variant.stock : p.stock;
      const off = old && old > price ? Math.round((1 - price / old) * 100) : 0;
      $('#pdPrice').innerHTML = `${money(price)}${off ? `<span class="old-price num">${fmt(old)}</span>` : ''}`;
      $('#offTag').textContent = `-${off}%`; $('#offTag').classList.toggle('hidden', !off);
      const out = stock <= 0;
      const st = $('#pdStock');
      st.className = `stock ${out ? 'out' : stock <= 3 ? 'low' : 'in'}`;
      st.textContent = out ? T('soldOut') : stock <= 3 ? T('maxStock', { x: stock }) : T('inStock');
      $('#addBtn').disabled = out;
      const waNum = String(S.settings.whatsapp || '').replace(/\D/g, '');
      const ask = $('#askStock'); ask.classList.toggle('hidden', !out || !waNum);
      if (out && waNum) ask.href = `https://wa.me/${waNum}?text=${encodeURIComponent(T('waProductMsg', { x: S.waContext }))}`;
      $('#buybar').innerHTML = `<div class="bb-price">${money(price)}${off ? `<span class="off-pill num">-${off}%</span>` : ''}</div>
        ${waNum ? `<a class="bb-wa" target="_blank" rel="noopener" href="https://wa.me/${waNum}?text=${encodeURIComponent(T('waProductMsg', { x: S.waContext }))}" aria-label="WhatsApp">${I.whatsapp}</a>` : ''}
        <button class="btn btn-primary bb-add" ${out ? 'disabled' : ''}>${I.basket}${out ? T('soldOut') : T('addToCart')}</button>`;
      $('#buybar .bb-add').onclick = () => RP.addToCart(p, qty, variant);
      drawBundle();
      $('#qtyBox').classList.toggle('hidden', out);
      qty = Math.max(1, Math.min(qty, stock || 1)); $('#qVal').textContent = qty;
      app.querySelectorAll('[data-variant]').forEach((b) => b.classList.toggle('active', variant && Number(b.dataset.variant) === variant.id));
    };
    function drawBundle() {
      if (!$('#bxTotal')) return;
      const price = variant ? variant.price : p.price;
      const picked = bundleItems.filter((b) => { const c = app.querySelector(`[data-bx="${b.id}"]`); return c && c.checked; });
      const full = price + picked.reduce((a, b) => a + b.price, 0);
      const save = picked.reduce((a, b) => a + Math.floor((b.price * pct) / 100), 0);
      $('#bxTotal').innerHTML = `${save ? `<span class="old-price num">${fmt(full)}</span> ` : ''}${money(full - save)}`;
      $('#bxSave').textContent = save ? T('bundleSave', { x: `${fmt(save)} ${T('currency')}` }) : '';
    }
    render();
    if ($('#bxAdd')) {
      app.querySelectorAll('[data-bx]').forEach((c) => c.onchange = drawBundle);
      $('#bxAdd').onclick = () => {
        if (!RP.pushCart(p, 1, variant)) return;
        bundleItems.forEach((b) => { const c = app.querySelector(`[data-bx="${b.id}"]`); if (c && c.checked) RP.pushCart(b, 1, null); });
        RP.saveCart(); toast(T('bundleAdded')); go(U('cart'));
      };
    }
    if ($('#jumpRev')) $('#jumpRev').onclick = () => { const r = $('#reviewsSec'); if (r) r.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    if ($('#cmpBtn')) $('#cmpBtn').onclick = () => pickPhone([p.id], (otherId) => { go(`compare?ids=${p.id},${otherId}`); });
    loadReviews(p);
    app.querySelectorAll('[data-variant]').forEach((b) => b.addEventListener('click', () => { variant = variants.find((v) => v.id === Number(b.dataset.variant)); qty = 1; render(); }));
    const sw = $('#swipe');
    const dots = app.querySelectorAll('.swipe-dots i');
    sw.addEventListener('scroll', () => {
      const i = Math.round(Math.abs(sw.scrollLeft) / sw.clientWidth);
      dots.forEach((d, n) => d.classList.toggle('on', n === i));
      app.querySelectorAll('[data-img]').forEach((x, n) => x.classList.toggle('active', n === i));
    }, { passive: true });
    app.querySelectorAll('[data-img]').forEach((b, n) => b.addEventListener('click', () => {
      sw.scrollTo({ left: (document.documentElement.dir === 'rtl' ? -1 : 1) * n * sw.clientWidth, behavior: 'smooth' });
    }));
    $('#qMinus').onclick = () => { qty = Math.max(1, qty - 1); $('#qVal').textContent = qty; };
    $('#qPlus').onclick = () => { qty = Math.min(variant ? variant.stock : p.stock, qty + 1); $('#qVal').textContent = qty; };
    $('#addBtn').onclick = () => RP.addToCart(p, qty, variant);
    $('#shareBtn').onclick = async () => {
      const url = `${location.origin}${BASE}p/${p.id}`;
      const text = `${L(p, 'name')} — ${fmt(variant ? variant.price : p.price)} ${T('currency')}`;
      if (navigator.share) { try { await navigator.share({ title: L(p, 'name'), text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
      window.open(`https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`, '_blank', 'noopener');
    };
  }

  const reviewItem = (x) => `<div class="rv-item">
      <div class="rv-top"><span class="rv-av">${esc((x.name || '?').charAt(0))}</span>
        <div class="rv-who"><b>${esc(x.name || '')}</b>${x.city ? `<small> · ${esc(x.city)}</small>` : ''}<div>${stars(x.rating)}${x.verified ? `<span class="rv-ver">${I.check}${T('verifiedBuyer')}</span>` : ''}</div></div>
        <small class="rv-date num">${esc(String(x.created_at || '').slice(0, 10))}</small></div>
      ${x.comment ? `<p dir="auto">${esc(x.comment)}</p>` : ''}
      ${(x.photos || []).length ? `<div class="rv-photos sm">${x.photos.map((u) => `<a href="${img(u)}" target="_blank" rel="noopener"><img src="${img(u)}" alt="" loading="lazy"></a>`).join('')}</div>` : ''}
      ${x.reply ? `<div class="rv-reply"><b>${T('storeReply')}</b><p dir="auto">${esc(x.reply)}</p></div>` : ''}
    </div>`;

  async function loadReviews(p) {
    const el = $('#reviewsSec'); if (!el) return;
    let r;
    try { r = await api(`/products/${p.id}/reviews?limit=5`); } catch { el.remove(); return; }
    if (!document.body.contains(el)) return;
    if (r.can_review === 'off') { el.remove(); return; }
    let offset = r.list.length;
    const write = r.can_review === 'yes' ? `<button class="btn btn-soft rv-write" id="rvWrite">${I.star}${T(r.mine ? 'editReview' : 'writeReview')}</button>`
      : r.can_review === 'login' ? `<a class="btn btn-soft rv-write" href="${U()}quick?next=${encodeURIComponent(`product/${p.id}`)}">${T('reviewLogin')}</a>` : '';
    el.innerHTML = `<div class="rv-head"><h2>${T('reviewsT')}</h2>${write}</div>
      ${r.count ? `<div class="rv-sum"><div class="rv-avg"><b class="num">${r.avg.toFixed(1)}</b>${stars(r.avg)}<small>${esc(T('reviewsN', { x: r.count }))}</small></div>
        <div class="rv-dist">${[5, 4, 3, 2, 1].map((n) => `<div><span class="num">${n}</span>${I.star}<i><b style="width:${(r.dist[n] / r.count) * 100}%"></b></i><span class="num">${r.dist[n]}</span></div>`).join('')}</div></div>
        ${r.photos.length ? `<div class="rv-lbl">${T('custPhotos')}</div><div class="rv-photos">${r.photos.map((u) => `<a href="${img(u)}" target="_blank" rel="noopener"><img src="${img(u)}" alt="" loading="lazy"></a>`).join('')}</div>` : ''}
        <div id="rvList">${r.list.map(reviewItem).join('')}</div>
        ${r.count > offset ? `<button class="btn btn-soft btn-block" id="rvMore">${T('moreReviews')}</button>` : ''}`
      : `<div class="rv-empty">${I.star}<b>${T('noReviews')}</b><small>${T(r.can_review === 'buy' || r.can_review === 'login' ? 'reviewBuyOnly' : 'noReviewsSub')}</small></div>`}
      ${r.mine && r.mine.status === 'pending' ? `<p class="rv-note">${T('reviewPending')}</p>` : ''}`;
    if ($('#rvWrite')) $('#rvWrite').onclick = () => openReviewForm(p.id, r.mine, () => loadReviews(p));
    if ($('#rvMore')) $('#rvMore').onclick = async (e) => {
      const btn = e.currentTarget; btn.disabled = true;
      const more = await api(`/products/${p.id}/reviews?limit=10&offset=${offset}`).catch(() => null);
      if (!more) { btn.disabled = false; return; }
      $('#rvList').insertAdjacentHTML('beforeend', more.list.map(reviewItem).join(''));
      offset += more.list.length;
      if (offset >= more.count || !more.list.length) btn.remove(); else btn.disabled = false;
    };
  }

  function openReviewForm(pid, mine, done) {
    let rating = mine ? mine.rating : 0;
    const photos = mine ? [...(mine.photos || [])] : [];
    const el = openSheet(`<div class="sheet-head"><h3><span class="hic">${I.star}</span>${T(mine ? 'editReview' : 'writeReview')}</h3><button class="close-btn" data-close>${I.close}</button></div>
      <div class="rv-form"><div class="f-lbl">${T('yourRating')}</div>
        <div class="star-pick">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-star="${n}" aria-label="${n}">${I.star}</button>`).join('')}</div>
        <textarea class="input" id="rvText" rows="4" maxlength="1000" placeholder="${esc(T('reviewPh'))}">${esc(mine ? mine.comment || '' : '')}</textarea>
        <div class="rv-up" id="rvUp"></div><div id="rvErr"></div>
        <button type="button" class="btn btn-primary btn-block" id="rvSend">${T('submitReview')}</button></div>`);
    const drawStars = () => el.querySelectorAll('[data-star]').forEach((b) => b.classList.toggle('on', Number(b.dataset.star) <= rating));
    const drawPhotos = () => {
      $('#rvUp').innerHTML = photos.map((u, i) => `<span class="rv-th"><img src="${img(u)}" alt="" loading="lazy" decoding="async"><button type="button" data-rmph="${i}" aria-label="${esc(T('delete'))}">${I.close}</button></span>`).join('')
        + (photos.length < 3 ? `<label class="rv-add">${I.plus}<span>${T('addPhotos')}</span><input type="file" accept="image/*" id="rvFile" hidden></label>` : '');
      const f = $('#rvFile');
      if (f) f.onchange = async () => {
        const file = f.files[0]; if (!file) return;
        const fd = new FormData(); fd.append('file', file);
        $('#rvUp').classList.add('busy');
        try {
          const res = await fetch(`${BASE}api/reviews/upload`, { method: 'POST', headers: csrfHeaders(), credentials: 'same-origin', body: fd });
          const d = await res.json().catch(() => ({}));
          if (!res.ok) toast(errMsg({ code: d.error })); else photos.push(d.url);
        } catch { toast(T('err_generic')); }
        $('#rvUp').classList.remove('busy');
        drawPhotos();
      };
    };
    drawStars(); drawPhotos();
    el.onclick = (e) => {
      const s1 = e.target.closest('[data-star]'); if (s1) { rating = Number(s1.dataset.star); drawStars(); $('#rvErr').innerHTML = ''; return; }
      const rm = e.target.closest('[data-rmph]'); if (rm) { e.preventDefault(); photos.splice(Number(rm.dataset.rmph), 1); drawPhotos(); }
    };
    $('#rvSend').onclick = async () => {
      if (!rating) { $('#rvErr').innerHTML = `<div class="err">${T('pickStars')}</div>`; return; }
      const btn = $('#rvSend'); btn.disabled = true;
      try {
        const r = await api(`/products/${pid}/reviews`, { method: 'POST', body: { rating, comment: $('#rvText').value, photos } });
        RP.closePanels(); toast(T(r.status === 'approved' ? 'reviewThanks' : 'reviewPending'));
        if (done) done();
      } catch (e) { btn.disabled = false; $('#rvErr').innerHTML = `<div class="err">${esc(errMsg(e))}</div>`; }
    };
  }

  async function pickPhone(exclude, onPick) {
    const list = (await api('/products?phones=1&limit=100').catch(() => [])).filter((x) => !exclude.includes(x.id));
    const el = openSheet(`<div class="sheet-head"><h3><span class="hic">${I.scale}</span>${T('pickPhone')}</h3><button class="close-btn" data-close>${I.close}</button></div>
      <div class="pick-list">${list.map((x) => `<button type="button" class="pick-item" data-pick-id="${x.id}"><img src="${img(x.image)}" alt="" loading="lazy" decoding="async"><span>${bidiName(L(x, 'name'))}</span>${money(x.price)}</button>`).join('')}</div>`);
    el.onclick = (e) => { const b = e.target.closest('[data-pick-id]'); if (b) { RP.closePanels(); onPick(Number(b.dataset.pickId)); } };
  }

  async function viewCompare(idsParam) {
    const ids = String(idsParam || '').split(',').map(Number).filter((x) => x > 0).slice(0, 3);
    app.innerHTML = '<div class="spinner"></div>';
    const prods = (await Promise.all(ids.map((id) => api(`/products/${id}`).then((d) => d.product).catch(() => null)))).filter(Boolean);
    if (!prods.length) { go(''); return; }
    prods.forEach((x) => productCache.set(x.id, x));
    const a = (x, k) => Number((x.attrs || {})[k]) || 0;
    const gb = (n) => (n >= 1024 ? `${n / 1024}TB` : `${n}GB`);
    const rows = [
      [T('sPrice'), (x) => x.price, (x) => fmt(x.price), false],
      [T('sStorage'), (x) => a(x, 'storage'), (x) => gb(a(x, 'storage')), true],
      [T('sRam'), (x) => a(x, 'ram'), (x) => `${a(x, 'ram')}GB`, true],
      [T('sCamera'), (x) => a(x, 'camera'), (x) => `${a(x, 'camera')}MP`, true],
      [T('sBattery'), (x) => a(x, 'battery'), (x) => `${fmt(a(x, 'battery'))} mAh`, true],
      [T('sScreen'), (x) => a(x, 'screen'), (x) => `${a(x, 'screen')}″`, true],
      [T('sCharging'), (x) => a(x, 'charging'), (x) => `${a(x, 'charging')}W`, true],
      [T('s5g'), (x) => ((x.attrs || {}).g5 ? 1 : 0), (x) => ((x.attrs || {}).g5 ? '✓' : '—'), true],
      [T('sRating'), (x) => Number(x.rating_avg) || 0, (x) => (x.rating_count ? `★ ${Number(x.rating_avg).toFixed(1)} (${x.rating_count})` : '—'), true],
    ];
    app.innerHTML = `${pageHead(T('compareTitle'))}
      <div class="container"><div class="card cmp" style="--n:${prods.length}">
        <div class="cmp-cols">${prods.map((x, i) => `<div class="cmp-col">
          <a href="${U(`product/${pkey(x)}`)}"><img src="${img(x.image)}" alt="" loading="lazy" decoding="async"></a>
          <b class="cmp-nm">${bidiName(L(x, 'name'))}</b>${money(x.price)}
          <button class="add-btn cmp-add" data-add="${x.id}" ${x.stock <= 0 ? 'disabled' : ''} aria-label="${esc(T('addToCart'))}">${I.plus}</button>
          <button class="share-mini" data-chg="${i}">${I.scale}${T('changeBtn')}</button></div>`).join('')}</div>
        <table class="cmp-table">${rows.map(([lbl, val, show, hi]) => {
          const vals = prods.map(val); const best = hi ? Math.max(...vals) : Math.min(...vals);
          const differ = new Set(vals).size > 1;
          return `<tr><th colspan="${prods.length}">${esc(lbl)}</th></tr><tr>${prods.map((x, i) => `<td class="num ${differ && vals[i] === best && best ? 'win' : ''}">${esc(show(x))}</td>`).join('')}</tr>`;
        }).join('')}</table>
      </div></div>`;
    app.querySelectorAll('[data-chg]').forEach((b) => b.onclick = () => {
      const i = Number(b.dataset.chg);
      pickPhone(prods.map((x) => x.id), (id) => { const nids = prods.map((x) => x.id); nids[i] = id; go(`compare?ids=${nids.join(',')}`); });
    });
  }

  Object.assign(RP, { viewProduct, openReviewForm, viewCompare });
})();
