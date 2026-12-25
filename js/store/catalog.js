/* Storefront catalog views: product cards, home, sliders, flash sale, filters, category, used, search. */
(() => {
  'use strict';
  const RP = window.RP;
  const { I, S, store, $, app, productCache, esc, T, L, bidiName, fmt, money, safeUrl, img, U, pkey, api, openSheet, usedOn, accOn, myPhone, usedBadge, gridSkeleton, pageHead, trustStrip } = RP;

  const FIT = { exact: 'fitExact', model: 'fitModel', universal: 'fitUniversal' };
  const GRADE_KEY = { 'A+': 'gradeAplus', A: 'gradeA', B: 'gradeB', C: 'gradeC' };
  const PAGE = 20;
  let sliderTimer; let countdownTimer; let adTimer;

  function productCard(p, opt = {}) {
    productCache.set(p.id, p);
    const out = p.stock <= 0;
    const off = p.old_price && p.old_price > p.price ? Math.round((1 - p.price / p.old_price) * 100) : 0;
    const badge = out ? `<span class="tag out">${T('soldOut')}</span>`
      : p.is_used ? `<span class="tag used num">${esc(usedBadge(p))}</span>`
      : p.stock <= 3 ? `<span class="tag low">${T('lowStock')}</span>`
        : p.sold >= 20 ? `<span class="tag sold">${I.fire}${esc(T('soldN', { x: fmt(p.sold) }))}</span>`
          : p.trending ? `<span class="tag trend">${I.fire}${T('trending')}</span>` : '';
    const a = p.attrs || {};
    const spec = a.os ? [a.storage ? `${a.storage >= 1024 ? `${a.storage / 1024}TB` : `${a.storage}GB`}` : '', a.ram ? `${a.ram}GB RAM` : '', a.camera ? `${a.camera}MP` : ''].filter(Boolean).join(' · ') : '';
    return `
      <a class="p-card ${out ? 'soldout' : ''}" href="${U(`product/${pkey(p)}`)}">
        <div class="img">
          ${badge ? `<div class="tags-stack start">${badge}</div>` : ''}
          <img src="${img(p.thumb || p.image)}" alt="${esc(L(p, 'name'))}" loading="lazy" decoding="async">
        </div>
        <div class="body">
          ${p.brand ? `<div class="c-brand">${esc(p.brand)}</div>` : ''}
          <div class="nm">${bidiName(L(p, 'name'))}</div>
          ${spec ? `<div class="c-spec num">${esc(spec)}</div>` : ''}
          ${opt.fit ? `<div class="fit-chip ${esc(opt.fit)}">${I.check}${T(FIT[opt.fit] || 'fitUniversal')}</div>` : ''}
          ${p.rating_count ? `<div class="c-rate">${I.star}<b class="num">${Number(p.rating_avg).toFixed(1)}</b><span class="num">(${p.rating_count})</span></div>` : ''}
          <div class="foot">
            <div class="prices">${p.has_variants ? `<small class="c-from">${T('from')}</small>` : ''}${money(p.price)}
              ${off ? `<div class="c-old"><span class="old-price num">${fmt(p.old_price)}</span><span class="off-pill num">-${off}%</span></div>` : ''}</div>
            <button class="add-btn" data-add="${p.id}" ${out ? 'disabled' : ''} aria-label="${esc(T('addToCart'))}">${I.plus}</button>
          </div>
        </div>
      </a>`;
  }

  async function viewHome() {
    const cats = S.categories;
    app.innerHTML = `
      <div class="cat-strip-wrap"><div class="container" style="padding:0"><div class="cat-strip">
        <a class="cat-chip active" href="${U()}"><div class="img">${I.shapes}</div>${T('all')}</a>
        ${cats.map((c) => `<a class="cat-chip" href="${U()}category/${c.id}"><div class="img"><img src="${img(c.image)}" alt="" loading="lazy" decoding="async"></div>${esc(L(c, 'name'))}</a>`).join('')}
      </div></div></div>
      <div class="container">
        <div id="slider"></div>
        <p class="hero-value">${T('heroValue')}</p>
        ${trustStrip()}
        ${S.settings.repair_enabled === '1' ? `<section class="repair-ad compact" id="repairAd" aria-label="${esc(T('repairTitle'))}">
          <svg class="ra-art" viewBox="0 0 120 200" aria-hidden="true"><rect x="10" y="6" width="100" height="188" rx="18" fill="#0F1220" stroke="#3A4060" stroke-width="3"/>
            <rect x="18" y="16" width="84" height="168" rx="12" fill="url(#raG)"/><defs><linearGradient id="raG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2B3150"/><stop offset="1" stop-color="#151A2E"/></linearGradient></defs>
            <path class="ra-crack" d="M70 40 L58 72 L74 88 L52 118 L66 132 L48 170 M58 72 L36 80 M74 88 L96 96 M52 118 L30 128" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round" opacity=".75"/>
            <circle class="ra-spark" cx="70" cy="40" r="5" fill="#F0904A"/></svg>
          <div class="ra-body">
            <span class="ra-tag">${I.wrench}${T('repairTitle')}</span>
            <div class="ra-hooks" aria-live="polite">${[1, 2, 3, 4, 5].map((n, i) => `<div class="ra-hook ${i === 0 ? 'on' : ''}" data-hook="${n}"><b>${T(`hk${n}q`)}</b><span>${T(`hk${n}a`)}</span></div>`).join('')}</div>
            <div class="ra-dots">${[0, 1, 2, 3, 4].map((i) => `<i class="${i === 0 ? 'on' : ''}"></i>`).join('')}</div>
            <div class="ra-row"><div class="ra-from" id="raFrom"></div><a class="btn btn-primary ra-cta" href="${U()}repair?start=1">${T('repairHomeCta')}</a></div>
            <div class="ra-chips"><span>${I.shield}${T('chipWarranty')}</span><span>${I.swap}${T('chipOld')}</span><span id="raFree" hidden>${I.check}${T('chipPrice')}</span><span id="raPick" hidden>${I.truck}${T('chipPickup')}</span></div>
          </div>
        </section>` : ''}
        <div class="promo-tiles">
          <a class="promo-tile finder" href="${U()}finder"><span class="pi">${I.spark}</span><b>${T('finderTitle')}</b></a>
          ${usedOn() ? `<a class="promo-tile used" href="${U()}used"><span class="pi">${I.swap}</span><b>${T('usedTitle')}</b></a>` : ''}
          ${accOn() ? `<a class="promo-tile acc" href="${U()}accessories-finder"><span class="pi">${I.shapes}</span><b>${myPhone() ? esc(T('accForX', { x: myPhone().model })) : T('accFinderTitle')}</b></a>` : ''}
          ${S.settings.tradein_enabled === '1' ? `<a class="promo-tile swap" href="${U()}tradein"><span class="pi">${I.swap}</span><b>${T('tiTitle')}</b></a>` : ''}
        </div>

        <div id="flash"></div>
        <div id="seenRow"></div>
        <div class="sort-tabs" id="sortTabs"></div>
        <div id="grid">${gridSkeleton()}</div>
        ${S.settings.store_address ? `<section class="card visit">
          <span class="visit-ic">${I.map}</span>
          <div class="visit-txt"><b>${T('visitUs')}</b><p>${esc(S.settings.store_address)}</p>${S.settings.store_hours ? `<small>🕘 ${esc(S.settings.store_hours)}</small>` : ''}<small>${T('visitSub')}</small></div>
          ${safeUrl(S.settings.store_map_url) ? `<a class="btn btn-soft" href="${esc(safeUrl(S.settings.store_map_url))}" target="_blank" rel="noopener">${I.map}${T('openMap')}</a>` : ''}
        </section>` : ''}
      </div>`;
    S.filters = {};
    renderSortTabs(() => loadGrid({}));
    renderSeen();
    startRepairAd();
    const bootBanners = S.bootBanners; S.bootBanners = null;
    const [banners, flash] = await Promise.all([bootBanners ? Promise.resolve(bootBanners) : api('/banners').catch(() => []), api('/products?flash=1&limit=12').catch(() => [])]);
    renderSlider(banners);
    renderFlash(flash);
    loadGrid({});
  }

  async function startRepairAd() {
    clearInterval(adTimer);
    const ad = $('#repairAd'); if (!ad) return;
    const cat = await api('/repair/catalog').catch(() => null);
    if (!document.body.contains(ad)) return;
    if (cat && cat.from_price) $('#raFrom').innerHTML = `${esc(T('fromPrice', { x: '' }))} ${money(cat.from_price)}`;
    if (cat && cat.free_diagnosis) { $('#raFree').innerHTML = `${I.check}${T('chipFree')}`; $('#raFree').hidden = false; }
    else ad.querySelector('[data-hook="3"] span').textContent = T('hk3b');
    const h5 = ad.querySelector('[data-hook="5"]');
    if (cat && cat.pickup) {
      if (cat.pickup_fee) h5.querySelector('span').textContent = T('hk5b');
      else $('#raPick').hidden = false;
    } else { h5.remove(); ad.querySelector('.ra-dots i:last-child').remove(); }
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const hooks = ad.querySelectorAll('.ra-hook'); const dots = ad.querySelectorAll('.ra-dots i');
    let i = 0;
    adTimer = setInterval(() => {
      if (!document.body.contains(ad)) return clearInterval(adTimer);
      i = (i + 1) % hooks.length;
      hooks.forEach((h, n) => h.classList.toggle('on', n === i));
      dots.forEach((d, n) => d.classList.toggle('on', n === i));
    }, 3800);
  }

  function renderSortTabs(onChange) {
    const tabs = [['foryou', T('forYou'), ''], ['popular', T('popular'), I.fire], ['cheap', T('cheap'), I.sortDown], ['expensive', T('expensive'), I.sortUp]];
    const el = $('#sortTabs');
    el.innerHTML = tabs.map(([k, l, ic]) => `<button class="sort-tab ${S.sort === k ? 'active' : ''}" data-sort="${k}">${ic}${l}</button>`).join('');
    el.onclick = (e) => {
      const b = e.target.closest('[data-sort]'); if (!b) return;
      S.sort = b.dataset.sort;
      el.querySelectorAll('.sort-tab').forEach((x) => x.classList.toggle('active', x === b));
      onChange();
    };
  }

  async function loadGrid(params, append) {
    const g = $('#grid'); if (!g) return;
    if (!append) { S.gridParams = params || {}; S.gridOffset = 0; }
    const qs = new URLSearchParams({ ...S.gridParams, sort: S.sort, limit: PAGE + 1, offset: S.gridOffset }).toString();
    try {
      const list = await api(`/products?${qs}`);
      if (!$('#grid')) return;
      const more = list.length > PAGE; const items = list.slice(0, PAGE);
      S.gridOffset += items.length;
      const filtered = S.filters && Object.keys(S.filters).length;
      if (!append) {
        $('#grid').innerHTML = items.length ? '<div class="grid" id="gridInner"></div><div id="moreWrap"></div>'
          : `<div class="empty"><div class="ic sq">${I.search}</div><h3>${T(filtered ? 'fNone' : 'noResults')}</h3>${filtered ? `<button class="btn btn-soft" id="fClearEmpty">${T('fClear')}</button>` : ''}</div>`;
        if ($('#fClearEmpty')) $('#fClearEmpty').onclick = () => { S.filters = {}; drawFilterCount(); loadGrid({ ...S.filterBase }); };
      }
      if (!items.length) return;
      $('#gridInner').insertAdjacentHTML('beforeend', items.map(productCard).join(''));
      $('#moreWrap').innerHTML = more ? `<button class="btn btn-soft btn-block more-btn" id="moreBtn">${T('showMore')}</button>` : '';
      if (more) $('#moreBtn').onclick = (e) => { e.currentTarget.disabled = true; loadGrid(null, true); };
    } catch { g.innerHTML = `<div class="empty"><h3>${T('err_generic')}</h3></div>`; }
  }

  const filterRow = () => `<div class="sort-row"><button class="filter-btn" id="filterBtn">${I.sliders}<span>${T('filterBtn')}</span><b class="num hidden" id="fCount"></b></button><div class="sort-tabs" id="sortTabs"></div></div>`;
  function drawFilterCount() {
    const n = Object.keys(S.filters || {}).filter((k) => k !== 'max_price' || !S.filters.min_price).length;
    const b = $('#fCount'); if (!b) return;
    b.textContent = n; b.classList.toggle('hidden', !n);
  }
  function bindFilters(base) {
    S.filters = {}; S.filterBase = base;
    const run = () => loadGrid({ ...base, ...S.filters });
    renderSortTabs(run);
    $('#filterBtn').onclick = async () => {
      const f = await api(`/products/facets?${new URLSearchParams(base)}`).catch(() => null);
      if (!f) return;
      const cur = { ...S.filters };
      const brands = new Set(String(cur.brand || '').split(',').filter(Boolean));
      const cuts = f.max > 400000 ? [300000, 600000, 1000000] : [25000, 50000, 100000];
      const buckets = [[0, cuts[0]], [cuts[0], cuts[1]], [cuts[1], cuts[2]], [cuts[2], 0]].filter(([a, b]) => (!b || b >= f.min) && a <= f.max);
      const lbl = ([a, b]) => (!a ? `≤ ${fmt(b)}` : !b ? `${fmt(a)}+` : `${fmt(a)} – ${fmt(b)}`);
      const el = openSheet(`<div class="sheet-head"><h3><span class="hic">${I.sliders}</span>${T('filterBtn')}</h3><button class="close-btn" data-close>${I.close}</button></div>
        <div class="f-body">
          ${f.brands.length > 1 ? `<div class="f-lbl">${T('fBrand')}</div><div class="f-chips">${f.brands.map((b) => `<button type="button" class="chip ${brands.has(b.v.toLowerCase()) ? 'active' : ''}" data-fb="${esc(b.v.toLowerCase())}">${esc(b.v)} <small class="num">${b.n}</small></button>`).join('')}</div>` : ''}
          <div class="f-lbl">${T('fPrice')} <small>(${T('currency')})</small></div>
          <div class="f-chips">${buckets.map((r) => `<button type="button" class="chip num ${Number(cur.min_price || 0) === r[0] && Number(cur.max_price || 0) === r[1] ? 'active' : ''}" data-fp="${r[0]}-${r[1]}">${lbl(r)}</button>`).join('')}</div>
          <div class="f-range"><input class="input num" type="number" inputmode="numeric" min="0" id="fMin" placeholder="${esc(T('fMin'))}" value="${esc(cur.min_price || '')}"><span>—</span><input class="input num" type="number" inputmode="numeric" min="0" id="fMax" placeholder="${esc(T('fMax'))}" value="${esc(cur.max_price || '')}"></div>
          ${f.storages.length > 1 ? `<div class="f-lbl">${T('fStorage')}</div><div class="f-chips">${f.storages.map((x) => `<button type="button" class="chip num ${String(cur.storage) === String(x.v) ? 'active' : ''}" data-fs="${esc(x.v)}">${Number(x.v) >= 1024 ? `${Number(x.v) / 1024}TB` : `${esc(x.v)}GB`}</button>`).join('')}</div>` : ''}
          ${(f.rams || []).length > 1 ? `<div class="f-lbl">${T('fRam')}</div><div class="f-chips">${f.rams.map((x) => `<button type="button" class="chip num ${String(cur.ram) === String(x.v) ? 'active' : ''}" data-fr="${esc(x.v)}">${esc(x.v)}GB</button>`).join('')}</div>` : ''}
          <label class="check ${cur.in_stock ? 'on' : ''}" id="fStockLbl"><input type="checkbox" id="fStock" ${cur.in_stock ? 'checked' : ''}> ${T('fInStock')}</label>
        </div>
        <div class="f-foot"><button type="button" class="btn btn-soft" id="fClear">${T('fClear')}</button><button type="button" class="btn btn-primary" id="fApply">${T('fApply')}</button></div>`);
      el.onclick = (e) => {
        const b = e.target.closest('[data-fb],[data-fp],[data-fs],[data-fr]'); if (!b) return;
        if (b.dataset.fb) b.classList.toggle('active');
        if (b.dataset.fp) {
          const on = !b.classList.contains('active');
          el.querySelectorAll('[data-fp]').forEach((x) => x.classList.remove('active'));
          b.classList.toggle('active', on);
          const [a, z] = b.dataset.fp.split('-').map(Number);
          $('#fMin').value = on && a ? a : ''; $('#fMax').value = on && z ? z : '';
        }
        for (const k of ['fs', 'fr']) if (b.dataset[k]) { const on = !b.classList.contains('active'); el.querySelectorAll(`[data-${k}]`).forEach((x) => x.classList.remove('active')); b.classList.toggle('active', on); }
      };
      $('#fStock').onchange = (e) => $('#fStockLbl').classList.toggle('on', e.target.checked);
      $('#fClear').onclick = () => { S.filters = {}; drawFilterCount(); RP.closePanels(); run(); };
      $('#fApply').onclick = () => {
        const nf = {};
        const bs = [...el.querySelectorAll('[data-fb].active')].map((x) => x.dataset.fb);
        if (bs.length) nf.brand = bs.join(',');
        const mn = Number($('#fMin').value) || 0; const mx = Number($('#fMax').value) || 0;
        if (mn > 0) nf.min_price = mn;
        if (mx > 0) nf.max_price = mx;
        const st = el.querySelector('[data-fs].active'); if (st) nf.storage = st.dataset.fs;
        const rm = el.querySelector('[data-fr].active'); if (rm) nf.ram = rm.dataset.fr;
        if ($('#fStock').checked) nf.in_stock = '1';
        S.filters = nf; drawFilterCount(); RP.closePanels(); run();
      };
    };
    run();
  }

  function renderSlider(banners) {
    clearInterval(sliderTimer);
    const el = $('#slider'); if (!el || !banners.length) return;
    const slideHref = (u) => { const s = safeUrl(u); return !s ? U('') : (/^https?:\/\//i.test(s) ? s : U(s)); };
    el.innerHTML = `<div class="slider">${banners.map((b, i) => `
      <a class="slide ${i === 0 ? 'active' : ''}" href="${esc(slideHref(b.link))}">
        <img src="${img(b.image)}" alt="" ${i === 0 ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">
        ${L(b, 'title') ? `<div class="caption">${L(b, 'tag') ? `<span class="tag" style="position:static">${esc(L(b, 'tag'))}</span>` : ''}<h3>${esc(L(b, 'title'))}</h3><p>${esc(L(b, 'subtitle'))}</p></div>` : ''}
      </a>`).join('')}
      ${banners.length > 1 ? `<div class="dots">${banners.map((_, i) => `<button class="${i === 0 ? 'active' : ''}" data-dot="${i}" aria-label="slide ${i + 1}"></button>`).join('')}</div>` : ''}
    </div>`;
    let cur = 0;
    const goSlide = (n) => {
      const slides = el.querySelectorAll('.slide'); const dots = el.querySelectorAll('.dots button');
      if (!slides.length) return;
      cur = (n + slides.length) % slides.length;
      slides.forEach((s, i) => s.classList.toggle('active', i === cur));
      dots.forEach((d, i) => d.classList.toggle('active', i === cur));
    };
    el.onclick = (e) => { const d = e.target.closest('[data-dot]'); if (d) { e.preventDefault(); goSlide(Number(d.dataset.dot)); } };
    if (banners.length > 1) sliderTimer = setInterval(() => { if (!document.body.contains(el)) return clearInterval(sliderTimer); goSlide(cur + 1); }, 4500);
  }

  function renderFlash(list) {
    clearInterval(countdownTimer);
    const el = $('#flash'); if (!el) return;
    const end = new Date(S.settings.flash_sale_end || 0).getTime();
    if (!list.length || !(end > Date.now())) { el.innerHTML = ''; return; }
    el.innerHTML = `<div class="card flash">
      <div class="flash-head"><h2>${I.bolt}${T('flashSale')}</h2><div class="countdown">${T('timeLeft')} <span class="t" id="cd"></span></div></div>
      <div class="flash-row">${list.map((p) => { productCache.set(p.id, p); return `
        <a class="flash-item" href="${U(`product/${pkey(p)}`)}">
          <div class="img"><img src="${img(p.image)}" alt="" loading="lazy">${p.stock > 0 && p.stock <= 10 ? `<div class="bar">${T('lowStock')}</div>` : p.stock <= 0 ? `<div class="bar">${T('soldOut')}</div>` : ''}</div>
          <div class="nm">${esc(L(p, 'name'))}</div><div class="pr">${money(p.price)}</div>
        </a>`; }).join('')}</div></div>`;
    const tick = () => {
      const cd = $('#cd'); if (!cd) return clearInterval(countdownTimer);
      let s = Math.max(0, Math.floor((end - Date.now()) / 1000));
      if (s <= 0) { el.innerHTML = ''; return clearInterval(countdownTimer); }
      const h = Math.floor(s / 3600); s %= 3600; const m = Math.floor(s / 60); s %= 60;
      const p2 = (n) => String(n).padStart(2, '0');
      cd.innerHTML = `<b>${p2(h)}</b>:<b>${p2(m)}</b>:<b>${p2(s)}</b>`;
    };
    tick(); countdownTimer = setInterval(tick, 1000);
  }

  async function renderSeen() {
    const ids = store.get('seen', []).filter((x) => Number.isInteger(x)).slice(0, 10);
    const el = $('#seenRow'); if (!el || !ids.length) return;
    const list = await api(`/products?ids=${ids.join(',')}&limit=10`).catch(() => []);
    if (!list.length || !document.body.contains(el)) return;
    el.innerHTML = `<div class="section-title">${T('seenBefore')}</div><div class="mini-row">${list.map((p) => { productCache.set(p.id, p); return `
      <a class="mini-item" href="${U(`product/${pkey(p)}`)}"><img src="${img(p.image)}" alt="" loading="lazy"><div class="nm">${bidiName(L(p, 'name'))}</div>${money(p.price)}</a>`; }).join('')}</div>`;
  }

  function findCat(id) {
    for (const c of S.categories) { if (c.id === id) return { cat: c, parent: null }; for (const s of c.children) if (s.id === id) return { cat: s, parent: c }; }
    return null;
  }

  async function viewCategory(id) {
    const f = findCat(id);
    const top = f ? (f.parent || f.cat) : null;
    app.innerHTML = `${pageHead(esc(f ? L(f.cat, 'name') : T('categories')))}
      <div class="container">
        ${top && top.children.length ? `<div class="tabs">
          <a href="${U()}category/${top.id}"><button class="${top.id === id ? 'active' : ''}">${T('all')}</button></a>
          ${top.children.map((s) => `<a href="${U()}category/${s.id}"><button class="${s.id === id ? 'active' : ''}">${esc(L(s, 'name'))}</button></a>`).join('')}
        </div>` : '<div style="height:16px"></div>'}
        ${filterRow()}
        <div id="grid">${gridSkeleton()}</div>
      </div>`;
    bindFilters({ category: id });
  }

  function viewUsed() {
    app.innerHTML = `${pageHead(esc(T('usedTitle')))}
      <div class="container" style="padding-top:12px">
        <p class="used-intro">${T('usedIntro')}</p>
        <div class="grade-row">${['A+', 'A', 'B', 'C'].map((g) => `<span class="grade-chip"><b class="grade g-${g.replace('+', 'p').toLowerCase()}">${g}</b>${esc(T(GRADE_KEY[g]).split(' — ')[0])}</span>`).join('')}</div>
        ${filterRow()}<div id="grid">${gridSkeleton()}</div></div>`;
    bindFilters({ used: '1' });
  }

  async function viewSearch(q) {
    try { sessionStorage.setItem('rp_q', q); } catch { /* private mode */ }
    app.innerHTML = `${pageHead(esc(T('resultsFor', { x: q })))}
      <div class="container" style="padding-top:16px">${filterRow()}<div id="grid">${gridSkeleton()}</div></div>`;
    bindFilters({ q });
  }

  Object.assign(RP, { GRADE_KEY, productCard, viewHome, viewCategory, viewUsed, viewSearch });
})();
