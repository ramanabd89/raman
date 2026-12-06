/* Storefront wizards & static views: accessories finder, trade-in, phone finder, FAQ, maintenance. */
(() => {
  'use strict';
  const RP = window.RP;
  const { I, S, store, $, app, productCache, esc, T, L, fmt, money, img, U, pkey, go, api, errMsg, toast, gridSkeleton, pageHead, myPhone } = RP;

  const ACC_TYPES = { case: 'accCase', glass: 'accGlass', lens: 'accLens', charger: 'accCharger', cable: 'accCable', powerbank: 'accPowerbank', magsafe: 'accMagsafe', audio: 'accAudio', other: 'accOther' };
  const TI_Q = { screen: ['perfect', 'scratches', 'cracked'], body: ['perfect', 'scratches', 'damaged'], battery: ['good', 'ok', 'weak'], works: ['yes', 'no'], box: ['yes', 'no'] };

  async function viewAccFinder() {
    const params = new URLSearchParams(location.search);
    let st = { brand: params.get('brand') || '', model: params.get('model') || '', type: params.get('type') || '' };
    if (!st.model && myPhone()) st = { ...st, ...myPhone() };
    let models = null;
    const shell = (body) => `${pageHead(esc(T('accFinderTitle')))}<div class="container acc-finder" style="padding-top:12px">${body}</div>`;
    const loadModels = async () => { if (!models) models = await api('/accessories/models').catch(() => ({ brands: [] })); return models; };

    const stepBrand = async () => {
      app.innerHTML = shell(`<p class="wz-sub">${T('accStep1')}</p><div class="spinner"></div>`);
      const m = await loadModels();
      if (!$('.acc-finder')) return;
      $('.acc-finder').innerHTML = `<div class="wz-steps num">1 / 2</div><p class="wz-sub">${T('accStep1')}</p>
        <div class="wz-options">${m.brands.map((b) => `<button class="wz-opt" data-brand="${esc(b.brand)}">${esc(b.brand)}<small class="num">${b.models.length}</small></button>`).join('')}</div>
        ${m.brands.length ? '' : `<div class="empty"><p>${T('noResults')}</p></div>`}`;
      $('.acc-finder').onclick = (e) => { const b = e.target.closest('[data-brand]'); if (b) { st.brand = b.dataset.brand; stepModel(); } };
    };
    const stepModel = async () => {
      const m = await loadModels();
      const list = (m.brands.find((b) => b.brand === st.brand) || { models: [] }).models;
      app.innerHTML = shell(`<div class="wz-steps num">2 / 2</div><p class="wz-sub">${esc(T('accStep2', { x: st.brand }))}</p>
        <form id="accModelForm" class="acc-model-form"><input class="input" id="accModel" list="accModels" autocomplete="off" placeholder="${esc(T('accModelPh'))}" value="${esc(st.model)}">
          <datalist id="accModels">${list.map((x) => `<option value="${esc(x.label)}">`).join('')}</datalist><button class="btn btn-primary">${T('accShow')}</button></form>
        <div class="wz-options models">${list.map((x) => `<button class="wz-opt" data-model="${esc(x.label)}">${esc(x.label)}</button>`).join('')}</div>
        <button class="btn btn-soft" id="accBack" style="margin-top:12px">${T('back')}</button>`);
      const pick = (model) => { if (!model.trim()) return; st.model = model.trim(); st.type = ''; store.set('my_phone', { brand: st.brand, model: st.model }); history.replaceState(null, '', U(`accessories-finder?${new URLSearchParams({ brand: st.brand, model: st.model })}`)); stepResults(); };
      $('#accModelForm').onsubmit = (e) => { e.preventDefault(); pick($('#accModel').value); };
      $('.acc-finder').onclick = (e) => { const b = e.target.closest('[data-model]'); if (b) pick(b.dataset.model); };
      $('#accBack').onclick = () => { st.brand = ''; stepBrand(); };
    };
    const stepResults = async () => {
      app.innerHTML = shell(`<div class="acc-head"><div><small>${T('accFor')}</small><b>${esc([st.brand, st.model].filter(Boolean).join(' '))}</b></div><button class="btn btn-soft sm" id="accChange">${T('accChange')}</button></div>
        <div class="chips acc-types" id="accTypes"></div><div id="accGrid">${gridSkeleton(4)}</div>`);
      $('#accChange').onclick = () => { store.del('my_phone'); st = { brand: '', model: '', type: '' }; history.replaceState(null, '', U('accessories-finder')); stepBrand(); };
      const draw = async () => {
        const r = await api(`/accessories/by-model?${new URLSearchParams({ brand: st.brand, model: st.model, category: st.type })}`).catch(() => null);
        if (!$('#accGrid')) return;
        if (!r) { $('#accGrid').innerHTML = `<div class="empty"><h3>${T('err_generic')}</h3></div>`; return; }
        $('#accTypes').innerHTML = r.types.length > 1 || st.type ? `<button class="chip ${st.type ? '' : 'active'}" data-type="">${T('all')}</button>${r.types.map((t) => `<button class="chip ${st.type === t.type ? 'active' : ''}" data-type="${t.type}">${T(ACC_TYPES[t.type])} <small class="num">${t.n}</small></button>`).join('')}` : '';
        $('#accGrid').innerHTML = r.items.length ? `<div class="grid acc-grid">${r.items.map((p) => RP.productCard(p, { fit: p.fit })).join('')}</div>`
          : `<div class="empty"><div class="ic sq">${I.shapes}</div><h3>${T('accNone')}</h3><p>${T('accNoneSub')}</p><a class="btn btn-primary" href="${U()}support">${I.headset}${T('support')}</a></div>`;
      };
      $('#accTypes').onclick = (e) => { const b = e.target.closest('[data-type]'); if (!b) return; st.type = b.dataset.type; draw(); };
      draw();
    };
    if (st.model) stepResults(); else if (st.brand) stepModel(); else stepBrand();
  }

  async function viewTradein() {
    app.innerHTML = '<div class="spinner"></div>';
    const data = await api('/tradein/models').catch(() => ({ enabled: false, models: [] }));
    if (!data.enabled) { app.innerHTML = `<div class="empty"><h3>${T('err_tradein_disabled')}</h3><a class="btn btn-primary" href="${U()}">${T('backToShop')}</a></div>`; return; }
    const models = data.models;
    const st = { brand: null, model: null, model_id: null, answers: {} };
    const qKeys = Object.keys(TI_Q);
    const wa = String(S.settings.whatsapp || '').replace(/\D/g, '');
    const shell = (title, body, stepNo, total) => `${pageHead(T('tiTitle'))}<div class="container wizard">
      <div class="wz-progress"><i style="width:${Math.round((stepNo / total) * 100)}%"></i></div>
      <div class="wz-step">${esc(T('step', { x: stepNo, y: total }))}</div><h2 class="wz-q">${title}</h2>${body}</div>`;
    const total = 3 + qKeys.length;
    const brands = [...new Set(models.map((m) => m.brand))];
    const stepBrand = () => {
      app.innerHTML = shell(T('tiBrand'), `<p class="wz-sub">${T('tiSub')}</p><div class="wz-options">${brands.map((b) => `<button class="wz-opt" data-v="${esc(b)}">${esc(b)}</button>`).join('')}</div>
        ${wa ? `<a class="wz-link" target="_blank" rel="noopener" href="https://wa.me/${wa}?text=${encodeURIComponent(T('tiTitle'))}">${T('tiNotListed')}</a>` : ''}`, 1, total);
      app.querySelectorAll('[data-v]').forEach((b) => b.onclick = () => { st.brand = b.dataset.v; stepModel(); });
    };
    const stepModel = () => {
      const names = [...new Set(models.filter((m) => m.brand === st.brand).map((m) => m.model))];
      app.innerHTML = shell(T('tiModel'), `<div class="wz-options list">${names.map((n) => `<button class="wz-opt" data-v="${esc(n)}">${esc(n)}</button>`).join('')}</div>
        <button class="btn btn-soft wz-back">${T('back')}</button>`, 2, total);
      app.querySelectorAll('[data-v]').forEach((b) => b.onclick = () => { st.model = b.dataset.v; stepStorage(); });
      app.querySelector('.wz-back').onclick = stepBrand;
    };
    const stepStorage = () => {
      const opts = models.filter((m) => m.brand === st.brand && m.model === st.model);
      if (opts.length === 1) { st.model_id = opts[0].id; return stepQ(0); }
      app.innerHTML = shell(T('tiStorage'), `<div class="wz-options">${opts.map((m) => `<button class="wz-opt" data-v="${m.id}">${m.storage_gb >= 1024 ? `${m.storage_gb / 1024}TB` : `${m.storage_gb}GB`}</button>`).join('')}</div>
        <button class="btn btn-soft wz-back">${T('back')}</button>`, 3, total);
      app.querySelectorAll('[data-v]').forEach((b) => b.onclick = () => { st.model_id = Number(b.dataset.v); stepQ(0); });
      app.querySelector('.wz-back').onclick = stepModel;
    };
    const stepQ = (i) => {
      if (i >= qKeys.length) return result();
      const q = qKeys[i];
      app.innerHTML = shell(T(`q_${q}`), `<div class="wz-options list">${TI_Q[q].map((a) => `<button class="wz-opt ${st.answers[q] === a ? 'on' : ''}" data-v="${a}">${T(`a_${q}_${a}`)}</button>`).join('')}</div>
        <button class="btn btn-soft wz-back">${T('back')}</button>`, 4 + i, total);
      app.querySelectorAll('[data-v]').forEach((b) => b.onclick = () => { st.answers[q] = b.dataset.v; stepQ(i + 1); });
      app.querySelector('.wz-back').onclick = () => (i ? stepQ(i - 1) : stepStorage());
    };
    const result = async () => {
      app.innerHTML = '<div class="spinner"></div>';
      let q;
      try { q = await api('/tradein/quote', { method: 'POST', body: { model_id: st.model_id, answers: st.answers } }); }
      catch (e) { app.innerHTML = `<div class="empty"><h3>${esc(errMsg(e))}</h3><button class="btn btn-primary" id="again">${T('retake')}</button></div>`; $('#again').onclick = stepBrand; return; }
      const hasCart = RP.cartCount() > 0;
      app.innerHTML = `${pageHead(T('tiTitle'))}<div class="container wizard"><div class="card ti-result">
        <div class="ic">${I.swap}</div><div class="lbl">${esc(q.label)}</div>
        <div class="muted-lbl">${T('tiResult')}</div><div class="ti-price">${money(q.estimate)}</div>
        ${q.breakdown.length ? `<ul class="ti-break">${q.breakdown.map((b) => `<li><span>${T(`qs_${b.q}`)}: <b>${T(`a_${b.q}_${b.a}`)}</b></span><b class="num">-${b.pct}%</b></li>`).join('')}</ul>` : ''}
        <p class="ti-note">${I.shield}<span>${T('tiNote')}</span></p>
        ${hasCart ? `<button class="btn btn-primary btn-block" id="useTi">${I.basket}${T('tiUse')}</button>` : ''}
        <a class="btn ${hasCart ? 'btn-soft' : 'btn-primary'} btn-block" href="${U()}finder" id="shopTi" style="margin-top:10px">${I.spark}${T('tiShop')}</a>
        <button class="btn btn-soft btn-block" id="againTi" style="margin-top:10px">${T('retake')}</button></div></div>`;
      const save = () => { S.tradein = { model_id: st.model_id, answers: st.answers, estimate: q.estimate, label: q.label }; store.set('tradein', S.tradein); };
      if (hasCart) $('#useTi').onclick = () => { save(); toast(T('tiApplied')); go(U('cart')); };
      $('#shopTi').onclick = () => save();
      $('#againTi').onclick = () => { st.answers = {}; stepBrand(); };
    };
    stepBrand();
  }

  async function viewFinder() {
    const st = { budget: null, os: null, uses: [], storage: 0 };
    const B = [[0, 150000], [150000, 300000], [300000, 600000], [600000, 1000000], [1000000, 1500000], [1500000, 0], [0, 0]];
    const bLabel = ([min, max]) => (!min && !max ? T('fAny') : !min ? T('upTo', { x: fmt(max) }) : !max ? T('over', { x: fmt(min) }) : `${fmt(min)} – ${fmt(max)}`);
    const shell = (title, body, stepNo) => `${pageHead(T('finderTitle'))}<div class="container wizard">
      <div class="wz-progress"><i style="width:${stepNo * 25}%"></i></div><div class="wz-step">${esc(T('step', { x: stepNo, y: 4 }))}</div><h2 class="wz-q">${title}</h2>${body}</div>`;
    const s1 = () => {
      app.innerHTML = shell(T('fBudget'), `<p class="wz-sub">${T('finderSub')}</p><div class="wz-options list">${B.map((b, i) => `<button class="wz-opt" data-i="${i}">${esc(bLabel(b))} ${b[0] || b[1] ? `<small>${T('currency')}</small>` : ''}</button>`).join('')}</div>
        <form class="budget-custom" id="bc"><input class="input num" type="number" min="10000" step="5000" inputmode="numeric" name="max" placeholder="${esc(T('budgetCustom'))}"><button class="btn btn-primary">${T('next')}</button></form>`, 1);
      app.querySelectorAll('[data-i]').forEach((b) => b.onclick = () => { st.budget = B[Number(b.dataset.i)]; s2(); });
      $('#bc').onsubmit = (e) => { e.preventDefault(); const v = Number(e.target.max.value); if (v > 0) { st.budget = [0, v]; s2(); } };
    };
    const s2 = () => {
      app.innerHTML = shell(T('fOs'), `<div class="wz-options">${[['ios', T('iphone')], ['android', T('android')], ['', T('fAny')]].map(([k, l]) => `<button class="wz-opt" data-v="${k}">${l}</button>`).join('')}</div><button class="btn btn-soft wz-back">${T('back')}</button>`, 2);
      app.querySelectorAll('[data-v]').forEach((b) => b.onclick = () => { st.os = b.dataset.v || null; s3(); });
      app.querySelector('.wz-back').onclick = s1;
    };
    const s3 = () => {
      const uses = ['camera', 'battery', 'gaming', 'social', 'basic'];
      app.innerHTML = shell(T('fUses'), `<div class="wz-options">${uses.map((u) => `<button class="wz-opt ${st.uses.includes(u) ? 'on' : ''}" data-u="${u}">${T(`use_${u}`)}</button>`).join('')}</div>
        <button class="btn btn-primary btn-block" id="n3" style="margin-top:14px">${T('next')}</button><button class="btn btn-soft wz-back">${T('back')}</button>`, 3);
      app.querySelectorAll('[data-u]').forEach((b) => b.onclick = () => { const u = b.dataset.u; st.uses = st.uses.includes(u) ? st.uses.filter((x) => x !== u) : [...st.uses, u]; b.classList.toggle('on'); });
      $('#n3').onclick = s4; app.querySelector('.wz-back').onclick = s2;
    };
    const s4 = () => {
      app.innerHTML = shell(T('fStorage'), `<div class="wz-options">${[[64, '64GB+'], [128, '128GB+'], [256, '256GB+'], [0, T('dontKnow')]].map(([v, l]) => `<button class="wz-opt" data-v="${v}">${l}</button>`).join('')}</div><button class="btn btn-soft wz-back">${T('back')}</button>`, 4);
      app.querySelectorAll('[data-v]').forEach((b) => b.onclick = () => { st.storage = Number(b.dataset.v); results(); });
      app.querySelector('.wz-back').onclick = s3;
    };
    const card = (r) => {
      productCache.set(r.product.id, r.product);
      return `<div class="card fd-card ${r.best ? 'best' : ''}">
        ${r.best ? `<span class="fd-badge">${I.star}${T('bestPick')}</span>` : r.best_value ? `<span class="fd-badge value">${T('bestValue')}</span>` : ''}
        <a href="${U(`product/${pkey(r.product)}`)}" class="fd-img"><img src="${img(r.product.image)}" alt="" loading="lazy" decoding="async"></a>
        <div class="fd-body">
          <div class="nm">${esc(L(r.product, 'name'))}${r.variant ? ` <span class="vlabel">${esc(r.variant.label)}</span>` : ''}</div>
          ${money(r.price)}
          ${r.match != null ? `<div class="fd-match"><div class="bar"><i style="width:${r.match}%"></i></div><span>${esc(T('match', { x: r.match }))}</span></div>` : ''}
          <ul class="fd-reasons">${r.reasons.map((x) => `<li>${I.check}<span>${esc(T(`r_${x.code}`, { x: x.code === 'under_budget' ? `${fmt(x.x)} ${T('currency')}` : x.x }))}</span></li>`).join('')}</ul>
          <div class="fd-actions"><a class="btn btn-soft" href="${U(`product/${pkey(r.product)}`)}">${T('viewProduct')}</a><button class="btn btn-primary" data-fadd="${r.product.id}" data-fvar="${r.variant ? r.variant.id : ''}">${I.basket}${T('addToCart')}</button></div>
        </div></div>`;
    };
    const results = async () => {
      app.innerHTML = '<div class="spinner"></div>';
      const [min, max] = st.budget;
      const qs = new URLSearchParams({ min, max, os: st.os || '', uses: st.uses.join(','), storage: st.storage });
      const r = await api(`/finder?${qs}`).catch(() => ({ results: [], stretch: null }));
      app.innerHTML = `${pageHead(T('finderTitle'))}<div class="container wizard wide">
        ${r.results.length ? `<div class="fd-grid">${r.results.map(card).join('')}</div>`
          : `<div class="empty" style="padding:30px 10px 10px"><div class="ic sq">${I.search}</div><h3>${T('noMatch')}</h3></div>
             ${r.stretch ? `<p class="wz-sub" style="text-align:center">${esc(T('stretchHint', { x: `${fmt(r.stretch.over_by)} ${T('currency')}` }))}</p><div class="fd-grid">${card(r.stretch)}</div>` : ''}`}
        <button class="btn btn-soft btn-block" id="retake" style="margin-top:16px">${T('retake')}</button>
        ${S.settings.tradein_enabled === '1' ? `<a class="ti-banner" href="${U()}tradein" style="margin-top:12px">${I.swap}<span>${T('tiCartBanner')}</span>${I.chev}</a>` : ''}</div>`;
      $('#retake').onclick = () => { st.uses = []; s1(); };
      app.querySelectorAll('[data-fadd]').forEach((b) => b.onclick = () => {
        const res = [...r.results, r.stretch].filter(Boolean).find((x) => x.product.id === Number(b.dataset.fadd));
        RP.addToCart(res.product, 1, res.variant || null);
      });
    };
    s1();
  }

  async function viewFaq() {
    app.innerHTML = `${pageHead(T('faq'))}<div class="container" style="max-width:760px;padding-top:18px" id="faqList"><div class="spinner"></div></div>`;
    const list = await api('/faqs').catch(() => []);
    $('#faqList').innerHTML = list.map((f) => `<details class="card faq"><summary>${esc(L(f, 'q'))}</summary><p>${esc(L(f, 'a'))}</p></details>`).join('')
      + `<div class="empty" style="padding:24px"><p>${T('whatsappAsk')}</p><a class="btn btn-primary" href="${U()}support">${I.headset}${T('support')}</a></div>`;
  }

  function viewMaintenance() {
    app.innerHTML = `<div class="empty" style="padding:90px 20px"><div class="ic">${I.clock}</div><h3>${T('maintenanceTitle')}</h3>
      <p>${esc(S.settings.maintenance_message || T('maintenanceSub'))}</p>
      ${S.settings.whatsapp ? `<a class="btn btn-primary" style="background:#25D366" target="_blank" rel="noopener" href="https://wa.me/${esc(String(S.settings.whatsapp).replace(/\D/g, ''))}">${I.whatsapp}${T('contactWhatsapp')}</a>` : ''}</div>`;
  }

  Object.assign(RP, { viewAccFinder, viewTradein, viewFinder, viewFaq, viewMaintenance });
})();
