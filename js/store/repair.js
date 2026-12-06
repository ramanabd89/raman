/* Repair booking wizard, pickup map, ticket tracking, comments, and warranty lookup. */
(() => {
  'use strict';
  const RP = window.RP;
  const { I, S, BASE, store, $, app, esc, T, L, fmt, money, safeUrl, img, U, go, api, errMsg, toast, pageHead, drawQr } = RP;

  const SVC_ICON = { screen: '📱', battery: '🔋', charging: '🔌', back: '🪟', camera: '📷', audio: '🔊', water: '💧', software: '⚙️', other: '🛠️' };
  const rStCls = (s) => ({ booked: 'pending', received: 'preparing', diagnosing: 'preparing', awaiting_approval: 'cancelled', repairing: 'shipping', testing: 'shipping', ready: 'delivered', delivered: 'delivered', cancelled: 'cancelled' }[s] || 'pending');

  function loadLeaflet() {
    if (window.L && window.L.map) return Promise.resolve();
    if (S.leafletLoading) return S.leafletLoading;
    S.leafletLoading = new Promise((resolve, reject) => {
      const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = `${BASE}vendor/leaflet/leaflet.css`; document.head.appendChild(css);
      const sc = document.createElement('script'); sc.src = `${BASE}vendor/leaflet/leaflet.js`;
      sc.onload = () => (window.L && window.L.map ? resolve() : reject(new Error('leaflet')));
      sc.onerror = () => { S.leafletLoading = null; reject(new Error('leaflet')); };
      document.head.appendChild(sc);
      setTimeout(() => { if (!(window.L && window.L.map)) { S.leafletLoading = null; reject(new Error('timeout')); } }, 12000);
    });
    return S.leafletLoading;
  }

  async function viewRepair(resume, start) {
    app.innerHTML = '<div class="spinner"></div>';
    const cat = await api('/repair/catalog').catch(() => ({ enabled: false }));
    if (!cat.enabled) { app.innerHTML = `<div class="empty"><h3>${T('err_repair_disabled')}</h3><a class="btn btn-primary" href="${U()}">${T('backToShop')}</a></div>`; return; }
    let st = { brand: null, model: null, service: null, quote: null, quality: null, problem: '', method: 'walkin', day: null, slot: null, city: '', address: '', lat: null, lng: null, acc: null, note: '' };
    if (resume) { const d = store.get('repair_draft', null); if (d) st = { ...st, ...d }; store.del('repair_draft'); }
    const wa = String(S.settings.whatsapp || '').replace(/\D/g, '');
    const shell = (title, body, n) => `${pageHead(T('repairTitle'))}<div class="container wizard"><div class="wz-progress"><i style="width:${n * 20}%"></i></div><div class="wz-step">${esc(T('step', { x: n, y: 5 }))}</div><h2 class="wz-q">${title}</h2>${body}</div>`;
    const svcName = (sv) => L(sv, 'name');
    const intro = () => {
      const promises = [['p_price', I.money], ['p_approval', I.check], ['p_oldpart', I.swap], ['p_warranty', I.shield], ['p_free', I.gift], ['p_front', I.clock]];
      if (cat.pickup && !cat.pickup_fee) promises.splice(1, 0, ['p_pickup', I.truck]);
      app.innerHTML = `${pageHead(T('repairTitle'))}<div class="container wizard">
        <div class="repair-hero"><div class="rh-ic">${I.wrench}</div><h2>${T('repairTitle')}</h2><p>${T('repairSub')}</p>
          <button class="btn btn-primary" id="startR">${T('repairStart')}</button></div>
        <div class="promises">${promises.map(([k, ic]) => `<div class="promise">${ic}<span>${T(k)}</span></div>`).join('')}</div>
        <div class="card how"><h3>${T('howTitle')}</h3><ol>${['how1', 'how2', 'how3', 'how4'].map((k) => `<li>${T(k)}</li>`).join('')}</ol></div>
        <details class="card faq"><summary>🔒 ${T('privacyTitle')}</summary><p>${esc(T('privacyText'))}</p></details>
        <div class="repair-links"><a href="${U()}repairs">${I.wrench}${T('myRepairs')}</a><a href="${U()}warranty">${I.shield}${T('checkWarranty')}</a></div></div>`;
      $('#startR').onclick = s1;
    };
    const brands = [...new Set(cat.models.map((m) => m.brand))];
    const s1 = () => {
      app.innerHTML = shell(T('rModel'), `<div class="wz-options">${brands.map((b) => `<button class="wz-opt ${st.brand === b ? 'on' : ''}" data-b="${esc(b)}">${esc(b)}</button>`).join('')}</div>
        <div id="mdl"></div>${wa ? `<a class="wz-link" target="_blank" rel="noopener" href="https://wa.me/${wa}?text=${encodeURIComponent(T('repairTitle'))}">${T('modelNotListed')}</a>` : ''}`, 1);
      const drawModels = () => {
        if (!st.brand) return;
        $('#mdl').innerHTML = `<div class="wz-options list" style="margin-top:12px">${cat.models.filter((m) => m.brand === st.brand).map((m) => `<button class="wz-opt" data-m="${esc(m.model)}">${esc(m.model)}</button>`).join('')}</div>`;
        app.querySelectorAll('[data-m]').forEach((b) => b.onclick = () => { st.model = b.dataset.m; s2(); });
      };
      app.querySelectorAll('[data-b]').forEach((b) => b.onclick = () => { st.brand = b.dataset.b; app.querySelectorAll('[data-b]').forEach((x) => x.classList.toggle('on', x === b)); drawModels(); });
      drawModels();
    };
    const s2 = () => {
      app.innerHTML = shell(T('rIssue'), `<div class="svc-grid">${cat.services.map((sv) => `<button class="svc" data-s="${sv.id}"><span>${SVC_ICON[sv.key] || '🛠️'}</span>${esc(svcName(sv))}</button>`).join('')}</div>
        <button class="btn btn-soft wz-back">${T('back')}</button>`, 2);
      app.querySelectorAll('[data-s]').forEach((b) => b.onclick = async () => { st.service = cat.services.find((x) => x.id === Number(b.dataset.s)); await s3(); });
      app.querySelector('.wz-back').onclick = s1;
    };
    const s3 = async () => {
      app.innerHTML = '<div class="spinner"></div>';
      st.quote = await api(`/repair/quote?${new URLSearchParams({ brand: st.brand, model: st.model, service: st.service.id })}`);
      const q = st.quote;
      if (q.options.length === 1) st.quality = q.options[0].quality;
      app.innerHTML = shell(`${esc(st.model)} — ${esc(svcName(st.service))}`, `
        ${q.advice ? `<div class="advice">${I.help}<div><b>${T('adviceTitle')}</b><p>${esc(T('adviceText', { r: `${fmt(q.advice.repair_price)} ${T('currency')}`, v: `${fmt(q.advice.phone_value)} ${T('currency')}` }))}</p>
          ${S.settings.tradein_enabled === '1' ? `<a class="btn btn-soft" href="${U()}tradein">${I.swap}${T('adviceBtn')}</a>` : ''}</div></div>` : ''}
        <div class="r-options">${q.options.map((o) => `<button class="r-opt ${st.quality === o.quality ? 'on' : ''}" data-rq="${o.quality}">
          <div class="ro-top"><b>${T(`q_${o.quality}`)}</b>${o.quality === 'diagnosis' ? `<span class="free">${T('free')}</span>` : money(o.price)}</div>
          <div class="ro-meta"><span>${I.shield}${esc(T('warrantyDays', { x: o.warranty_days }))}</span>${q.duration_min ? `<span>${I.clock}${esc(T('durationMin', { x: q.duration_min }))}</span>` : ''}${q.duration_min && q.duration_min <= 60 ? `<span class="front">${I.check}${T('inFront')}</span>` : ''}</div></button>`).join('')}</div>
        ${q.needs_diagnosis || cat.free_diagnosis ? `<p class="ti-note">${I.gift}<span>${T('freeDiag')}</span></p>` : ''}
        <div class="field"><label>${T('problemLbl')}</label><textarea class="input" id="prob" rows="3" maxlength="1000" placeholder="${esc(T('problemPh'))}">${esc(st.problem)}</textarea></div>
        <button class="btn btn-primary btn-block" id="n3" ${st.quality ? '' : 'disabled'}>${T('next')}</button><button class="btn btn-soft wz-back">${T('back')}</button>`, 3);
      app.querySelectorAll('[data-rq]').forEach((b) => b.onclick = () => { st.quality = b.dataset.rq; app.querySelectorAll('[data-rq]').forEach((x) => x.classList.toggle('on', x === b)); $('#n3').disabled = false; });
      $('#n3').onclick = () => { st.problem = $('#prob').value; s4(); };
      app.querySelector('.wz-back').onclick = s2;
    };

    let lmap = null;
    const setStatus = (txt, cls) => { const el = $('#locStatus'); if (el) { el.textContent = txt; el.className = `loc-status ${cls || ''}`; } };
    const okStatus = () => setStatus(`${T('locOk')}${st.acc ? ` · ${T('locAcc', { x: st.acc })}` : ''}`, 'ok');
    const locate = () => {
      if (!navigator.geolocation) { setStatus(T('locDenied'), 'bad'); return; }
      setStatus(T('locLoading'));
      navigator.geolocation.getCurrentPosition((pos) => {
        st.lat = pos.coords.latitude; st.lng = pos.coords.longitude; st.acc = Math.round(pos.coords.accuracy || 0) || null;
        if (lmap) lmap.setView([st.lat, st.lng], 18);
        okStatus();
      }, () => setStatus(T('locDenied'), 'bad'), { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
    };
    const setupPickupMap = async () => {
      $('#locBtn').onclick = locate;
      const cityCenter = () => {
        const c = String($('#rcity') ? $('#rcity').value : st.city || '').toLowerCase();
        const known = [[/erbil|arbil|hewl|هەولێر|اربيل|أربيل/, [36.191, 44.009]], [/sul|سلێمانی|السليمانية|سليمانية/, [35.557, 45.435]], [/duhok|dohuk|دهۆک|دهوك/, [36.867, 42.988]],
          [/baghdad|بەغدا|بغداد/, [33.315, 44.366]], [/kirkuk|کەرکووک|كركوك/, [35.468, 44.392]], [/basra|بەسرە|البصرة|بصرة/, [30.508, 47.783]], [/mosul|موسڵ|الموصل|موصل/, [36.34, 43.13]],
          [/halabja|هەڵەبجە|حلبجة/, [35.178, 45.986]], [/zakho|زاخۆ|زاخو/, [37.144, 42.687]], [/najaf|نجف/, [32.0, 44.33]], [/karbala|كربلاء/, [32.616, 44.025]]];
        const k = known.find(([re]) => re.test(c));
        return k ? k[1] : [36.191, 44.009];
      };
      try { await loadLeaflet(); } catch { $('.loc-map-wrap').remove(); setStatus(T('locNoMap'), 'bad'); if (st.lat == null) locate(); else okStatus(); return; }
      if (!$('#locMap')) return;
      lmap = window.L.map('locMap', { zoomControl: true, attributionControl: true }).setView(st.lat != null ? [st.lat, st.lng] : cityCenter(), st.lat != null ? 18 : 13);
      window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(lmap);
      lmap.on('dragend zoomend', (e) => {
        if (e.type === 'zoomend' && st.lat == null) return;
        const c = lmap.getCenter(); st.lat = c.lat; st.lng = c.lng;
        if (e.type === 'dragend') st.acc = null;
        okStatus();
      });
      $('#rcity').onchange = () => { st.city = $('#rcity').value; if (st.lat == null) lmap.setView(cityCenter(), 13); };
      if (st.lat != null) okStatus(); else locate();
    };

    const s4 = async () => {
      const days = []; const base = new Date(Date.now() + 3 * 3600e3);
      for (let i = 0; i < 7; i++) days.push(new Date(base.getTime() + i * 864e5).toISOString().slice(0, 10));
      if (!st.day) st.day = days[0];
      const loc = S.lang === 'en' ? 'en-GB' : 'ar-IQ';
      const KU_DAYS = ['یەکشەممە', 'دووشەممە', 'سێشەممە', 'چوارشەممە', 'پێنجشەممە', 'هەینی', 'شەممە'];
      const dayLbl = (d) => { const x = new Date(`${d}T12:00:00Z`); const wd = S.lang === 'ku' ? KU_DAYS[x.getUTCDay()] : x.toLocaleDateString(loc, { weekday: 'short', timeZone: 'UTC' }); return `<b>${wd}</b><small class="num">${d.slice(8)}/${d.slice(5, 7)}</small>`; };
      app.innerHTML = shell(T('rMethod'), `
        <div class="wz-options"><button class="wz-opt ${st.method === 'walkin' ? 'on' : ''}" data-meth="walkin">🏪 ${T('walkin')}</button>
          ${cat.pickup ? `<button class="wz-opt ${st.method === 'pickup' ? 'on' : ''}" data-meth="pickup">🚗 ${T('pickup')}<br>${cat.pickup_fee ? `<small>${esc(T('pickupFee', { x: `${fmt(cat.pickup_fee)} ${T('currency')}` }))}</small>` : `<small class="free-tag">${T('pickupFree')}</small>`}</button>` : ''}</div>
        <div id="methBox" style="margin-top:14px"></div>
        <button class="btn btn-primary btn-block" id="n4" style="margin-top:14px">${T('next')}</button><button class="btn btn-soft wz-back">${T('back')}</button>`, 4);
      const draw = async () => {
        const box = $('#methBox');
        if (st.method === 'pickup') {
          box.innerHTML = `<div class="field"><label>${T('city')}</label><select class="input" id="rcity">${RP.zones().map((z) => `<option ${z.name === st.city ? 'selected' : ''}>${esc(z.name)}</option>`).join('')}</select></div>
            <div class="loc-box"><div class="f-lbl" style="margin-top:0">📍 ${T('locTitle')}</div>
              <button type="button" class="btn btn-soft btn-block" id="locBtn">${I.map}${T('locBtn')}</button>
              <div class="loc-map-wrap"><div class="loc-map" id="locMap"></div><div class="loc-pin" aria-hidden="true">${I.map}</div></div>
              <div class="loc-status" id="locStatus">${esc(T('locHint'))}</div></div>
            <div class="field"><label>${T('addrLbl')}</label><input class="input" id="raddr" value="${esc(st.address)}"></div>
            <div class="field"><label>${T('pickupNoteLbl')}</label><textarea class="input" id="rnote" rows="2" maxlength="300" placeholder="${esc(T('pickupNotePh'))}">${esc(st.note)}</textarea></div>`;
          if (!st.city) st.city = $('#rcity').value;
          setupPickupMap();
          return;
        }
        box.innerHTML = `<div class="section-title" style="font-size:15px;margin:0 0 8px">${T('chooseDay')}</div><div class="days">${days.map((d) => `<button class="day ${st.day === d ? 'on' : ''}" data-day="${d}">${dayLbl(d)}</button>`).join('')}</div>
          <div class="section-title" style="font-size:15px;margin:14px 0 8px">${T('chooseTime')}</div><div id="slots"><div class="spinner" style="margin:10px auto"></div></div>`;
        box.querySelectorAll('[data-day]').forEach((b) => b.onclick = () => { st.day = b.dataset.day; st.slot = null; draw(); });
        const slots = await api(`/repair/slots?date=${st.day}`).catch(() => []);
        $('#slots').innerHTML = slots.length ? `<div class="slots">${slots.map((x) => `<button class="slot ${st.slot === x.slot ? 'on' : ''}" data-slot="${x.slot}" ${x.free ? '' : 'disabled'}><span class="num">${x.time}</span>${x.free ? '' : `<small>${T('full')}</small>`}</button>`).join('')}</div>` : `<p class="muted-lbl">${T('noSlots')}</p>`;
        $('#slots').querySelectorAll('[data-slot]').forEach((b) => b.onclick = () => { st.slot = b.dataset.slot; $('#slots').querySelectorAll('[data-slot]').forEach((x) => x.classList.toggle('on', x === b)); });
      };
      app.querySelectorAll('[data-meth]').forEach((b) => b.onclick = () => { st.method = b.dataset.meth; app.querySelectorAll('[data-meth]').forEach((x) => x.classList.toggle('on', x === b)); draw(); });
      $('#n4').onclick = () => {
        if (st.method === 'pickup') {
          st.city = $('#rcity').value; st.address = $('#raddr').value.trim(); st.note = $('#rnote').value.trim();
          if (st.lat == null) { toast(T('locNeeded')); $('#locStatus').classList.add('bad'); $('.loc-box').scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
          if (!st.address) return toast(T('err_invalid_input'));
        } else if (!st.slot) return toast(T('chooseTime'));
        s5();
      };
      app.querySelector('.wz-back').onclick = s3;
      draw();
    };

    const s5 = () => {
      const o = st.quote.options.find((x) => x.quality === st.quality);
      const fee = st.method === 'pickup' ? cat.pickup_fee : 0;
      app.innerHTML = shell(T('rSummary'), `<div class="card summary" style="position:static">
          <div class="sum-row"><span>${T('rModel')}</span><b>${esc(`${st.brand} ${st.model}`)}</b></div>
          <div class="sum-row"><span>${T('rIssue')}</span><b>${esc(svcName(st.service))}</b></div>
          <div class="sum-row"><span>${T(`q_${st.quality}`)}</span>${o.quality === 'diagnosis' ? `<b>${T('q_diagnosis')}</b>` : money(o.price)}</div>
          <div class="sum-row"><span>${T('certTitle')}</span><b>${esc(T('warrantyDays', { x: o.warranty_days }))}</b></div>
          <div class="sum-row"><span>${st.method === 'pickup' ? T('pickup') : T('walkin')}</span><b class="num">${esc(st.method === 'pickup' ? `${st.city} — ${st.address}` : st.slot)}</b></div>
          ${st.method === 'pickup' && st.lat != null ? `<div class="sum-row"><span>📍 ${T('pickupSpot')}</span><a class="loc-link" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${st.lat.toFixed(6)},${st.lng.toFixed(6)}">${T('openInMaps')}</a></div>` : ''}
          ${st.method === 'pickup' && st.note ? `<div class="sum-row"><span>${T('pickupNoteLbl')}</span><b>${esc(st.note)}</b></div>` : ''}
          ${st.problem ? `<div class="sum-row"><span>${T('problemLbl')}</span><b>${esc(st.problem)}</b></div>` : ''}
          ${fee ? `<div class="sum-row"><span>${esc(T('pickupFee', { x: '' }))}</span>${money(fee)}</div>` : ''}
          ${o.quality !== 'diagnosis' ? `<div class="sum-row total"><span>${T('total')}</span>${money(o.price + fee)}</div>` : ''}
          <p class="ti-note">${I.check}<span>${T('p_approval')}</span></p>
          <button class="btn btn-primary btn-block" id="book">${I.wrench}${T('confirmRepair')}</button></div>
          <button class="btn btn-soft wz-back">${T('back')}</button>`, 5);
      app.querySelector('.wz-back').onclick = s4;
      $('#book').onclick = async () => {
        if (!S.user) { store.set('repair_draft', st); go(`quick?next=${encodeURIComponent('repair?resume=1')}`); return; }
        const btn = $('#book'); btn.disabled = true;
        try {
          const r = await api('/repairs', { method: 'POST', body: { brand: st.brand, model: st.model, service_id: st.service.id, quality: st.quality, method: st.method, appointment: st.slot, city: st.city, address: st.address, problem: st.problem,
            lat: st.lat, lng: st.lng, loc_accuracy: st.acc, pickup_note: st.note } });
          toast(T('repairBooked'));
          go(`repairs/${r.code}`);
        } catch (e) { btn.disabled = false; toast(errMsg(e)); if (e.code === 'repair_slot' || e.code === 'repair_location') s4(); }
      };
    };
    if (resume && st.quote && st.quality) s5(); else if (start) s1(); else intro();
  }

  async function viewRepairs(code) {
    if (!S.user) { go(U('quick?next=repairs')); return; }
    if (code) return viewRepairTicket(code);
    app.innerHTML = `${pageHead(T('myRepairs'))}<div class="container" style="padding-top:16px" id="rl"><div class="spinner"></div></div>`;
    const list = await api('/repairs').catch(() => []);
    $('#rl').innerHTML = list.length ? list.map((r) => `<a class="card order-card" href="${U()}repairs/${esc(r.code)}">
        <div class="hd"><div><b class="num">${esc(r.code)}</b><div class="date">${esc(`${r.brand} ${r.model}`)} · ${esc(L(r.service, 'name'))}</div></div><span class="st ${rStCls(r.status)}">${T(`rs_${r.status}`)}</span></div>
        <div class="ft"><span>${esc(r.appointment || r.city || '')}</span>${r.quality === 'diagnosis' && r.final_price == null ? `<b>${T('q_diagnosis')}</b>` : money(r.total)}</div></a>`).join('')
      : `<div class="empty"><div class="ic sq">${I.wrench}</div><h3>${T('noRepairs')}</h3><a class="btn btn-primary" href="${U()}repair">${T('repairStart')}</a></div>`;
  }

  async function viewRepairTicket(code) {
    app.innerHTML = '<div class="spinner"></div>';
    let r;
    try { r = await api(`/repairs/${encodeURIComponent(code)}`); } catch { go(U('repairs')); return; }
    const flow = ['booked', 'received', 'diagnosing', 'repairing', 'testing', 'ready', 'delivered'];
    const cur = r.status === 'awaiting_approval' ? flow.indexOf('diagnosing') : flow.indexOf(r.status);
    const today = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);
    const valid = r.warranty_until && r.warranty_until >= today;
    app.innerHTML = `${pageHead(esc(T('repairNo', { x: r.code })), `<span class="st ${rStCls(r.status)}">${T(`rs_${r.status}`)}</span>`)}
      <div class="container cart-layout"><div>
        ${r.status === 'awaiting_approval' && r.extra_status === 'pending' ? `<div class="card approval"><b>${T('extraTitle')}</b><p>${esc(r.extra_note || '')}</p>
          <div class="ex-price">${esc(T('extraAsk', { x: `${fmt(r.extra_price)} ${T('currency')}` }))}</div>
          <div class="fd-actions"><button class="btn btn-soft" data-dec="0">${T('reject')}</button><button class="btn btn-primary" data-dec="1">${T('approve')}</button></div>
          <small>${T('extraRejectedNote')}</small></div>` : ''}
        ${r.status !== 'cancelled' ? `<div class="card r-timeline">${flow.map((st, i) => `<div class="rt ${i <= cur ? 'done' : ''} ${i === cur ? 'cur' : ''}"><i></i><span>${T(`rs_${st}`)}</span></div>`).join('')}</div>` : ''}
        <div class="card r-comments" id="rComments"></div>
        ${r.photos.length ? `<div class="card" style="padding:16px;margin-bottom:14px"><h3 style="margin:0 0 10px;font-size:16px">${T('photosTitle')}</h3><div class="r-photos">${r.photos.map((p) => `<a href="${img(p)}" target="_blank" rel="noopener"><img src="${img(p)}" alt="" loading="lazy" decoding="async"></a>`).join('')}</div></div>` : ''}
        ${r.status === 'delivered' && r.warranty_until ? `<div class="card cert" id="cert"><div class="cert-hd">${I.shield}<b>${T('certTitle')}</b></div>
          <div class="cert-code num">${esc(r.code)}</div><div class="cert-dev">${esc(`${r.brand} ${r.model}`)} · ${esc(L(r.service, 'name'))} · ${T(`q_${r.quality}`)}</div>
          <div class="cert-valid ${valid ? 'ok' : 'no'}">${valid ? esc(T('validUntil', { x: r.warranty_until })) : T('expired')}</div>
          <div id="qr"></div><div class="cert-url num">${esc(`${location.origin}${U(`warranty/${r.code}`)}`)}</div>
          ${r.old_part_returned ? `<div class="ti-note" style="justify-content:center">${I.check}<span>${T('oldPartBack')}</span></div>` : ''}
          <button class="btn btn-soft" id="printCert">${T('printCert')}</button></div>` : ''}
      </div>
      <div class="card summary">
        <div class="sum-row"><span>${T('rModel')}</span><b>${esc(`${r.brand} ${r.model}`)}</b></div>
        <div class="sum-row"><span>${T('rIssue')}</span><b>${esc(L(r.service, 'name'))}</b></div>
        <div class="sum-row"><span>${T(`q_${r.quality}`)}</span>${r.quality === 'diagnosis' && r.final_price == null ? `<b>${T('q_diagnosis')}</b>` : money(r.quoted_price)}</div>
        ${r.approved_extra ? `<div class="sum-row"><span>+ ${esc(r.extra_note || '')}</span>${money(r.approved_extra)}</div>` : ''}
        ${r.pickup_fee ? `<div class="sum-row"><span>${esc(T('pickupFee', { x: '' }))}</span>${money(r.pickup_fee)}</div>` : ''}
        <div class="sum-row total"><span>${T('total')}</span>${money(r.total)}</div>
        <div class="sum-row"><span>${r.method === 'pickup' ? T('pickup') : T('walkin')}</span><b class="num">${esc(r.appointment || `${r.city || ''} — ${r.address || ''}`)}</b></div>
        ${r.map_url ? `<div class="sum-row"><span>📍 ${T('pickupSpot')}</span><a class="loc-link" target="_blank" rel="noopener" href="${esc(safeUrl(r.map_url))}">${T('openInMaps')}</a></div>` : ''}
        ${r.pickup_note ? `<div class="sum-row"><span>${T('pickupNoteLbl')}</span><b>${esc(r.pickup_note)}</b></div>` : ''}
        ${r.problem ? `<div class="sum-row"><span>${T('problemLbl')}</span><b>${esc(r.problem)}</b></div>` : ''}
        <div class="sum-row"><span>${T('certTitle')}</span><b>${esc(T('warrantyDays', { x: r.warranty_days }))}</b></div>
        ${r.status === 'booked' ? `<button class="btn btn-danger btn-block" id="rCancel" style="margin-top:10px">${T('cancelOrder')}</button>` : ''}
      </div></div>`;
    app.querySelectorAll('[data-dec]').forEach((b) => b.onclick = async () => {
      try { await api(`/repairs/${r.code}/decision`, { method: 'POST', body: { approve: b.dataset.dec === '1' } }); viewRepairTicket(r.code); } catch (e) { toast(errMsg(e)); }
    });
    if ($('#rCancel')) $('#rCancel').onclick = async () => { if (!confirm(T('confirmCancel'))) return; await api(`/repairs/${r.code}/cancel`, { method: 'POST' }).catch(() => {}); viewRepairTicket(r.code); };
    if ($('#printCert')) $('#printCert').onclick = () => window.open(`${BASE}certificate/${encodeURIComponent(r.code)}?lang=${S.lang}`, '_blank', 'noopener');
    drawRepairComments(r);
    if ($('#qr')) drawQr($('#qr'), `${location.origin}${U(`warranty/${r.code}`)}`);
  }

  function drawRepairComments(r) {
    const el = $('#rComments'); if (!el) return;
    const list = r.comments || [];
    el.innerHTML = `<h3>💬 ${T('commentsTitle')}</h3>
      ${list.length ? `<div class="cm-list">${list.map((c) => `<div class="cm ${c.author === 'customer' ? 'me' : 'shop'}"><small>${c.author === 'customer' ? T('commentYou') : `${esc(S.settings.store_name || T('commentShop'))}`} · <span class="num">${esc(String(c.created_at).slice(5, 16).replace('T', ' '))}</span></small><p dir="auto">${esc(c.body)}</p></div>`).join('')}</div>`
        : `<p class="cm-empty">${T('commentsEmpty')}</p>`}
      ${r.status !== 'cancelled' ? `<div class="cm-form"><textarea class="input" id="cmText" rows="2" maxlength="1000" placeholder="${esc(T('commentPh'))}"></textarea><button class="btn btn-primary" id="cmSend">${T('commentSend')}</button></div>` : ''}`;
    const list2 = el.querySelector('.cm-list'); if (list2) list2.scrollTop = list2.scrollHeight;
    const btn = $('#cmSend');
    if (btn) btn.onclick = async () => {
      const body = $('#cmText').value.trim(); if (!body) return;
      btn.disabled = true;
      try { const nr = await api(`/repairs/${encodeURIComponent(r.code)}/comments`, { method: 'POST', body: { body } }); drawRepairComments(nr); }
      catch (e) { btn.disabled = false; toast(errMsg(e)); }
    };
  }

  async function viewWarranty(code) {
    app.innerHTML = `${pageHead(T('checkWarranty'))}<div class="container" style="max-width:520px;padding-top:20px">
      <form class="card" id="wf" style="padding:20px"><div class="field"><label>${T('warrantyCode')}</label><input class="input num" name="code" value="${esc(code || '')}" placeholder="RXXXXXX" style="text-transform:uppercase;text-align:start" required></div>
      <button class="btn btn-primary btn-block">${I.shield}${T('check')}</button></form><div id="wres" style="margin-top:14px"></div></div>`;
    const check = async (c) => {
      try {
        const w = await api(`/warranty/${encodeURIComponent(c.trim())}`);
        $('#wres').innerHTML = `<div class="card cert"><div class="cert-hd">${I.shield}<b>${T('certTitle')}</b></div><div class="cert-code num">${esc(w.code)}</div>
          <div class="cert-dev">${esc(`${w.brand} ${w.model}`)} · ${esc(L(w.service, 'name'))} · ${T(`q_${w.quality}`)}</div>
          <div class="cert-valid ${w.valid ? 'ok' : 'no'}">${w.valid ? esc(T('validUntil', { x: w.warranty_until })) : T('expired')}</div></div>`;
      } catch { $('#wres').innerHTML = `<div class="err">${T('warrantyNotFound')}</div>`; }
    };
    $('#wf').onsubmit = (e) => { e.preventDefault(); check(e.target.code.value); };
    if (code) check(code);
  }

  Object.assign(RP, { viewRepair, viewRepairs, viewWarranty });
})();
