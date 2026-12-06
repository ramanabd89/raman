/* Admin repairs (tickets, pricing, settings) and trade-ins (requests, pricing, rules). */
(() => {
  'use strict';
  const ADM = window.ADM;
  const { $, esc, fmt, pg, pager, safeImg, storeUrl, printUrl, TI_ST, TI_Q, state, api, toast, upload, layout, isOwner, modal } = ADM;

  const RS = { booked: 'محجوز', received: 'استلمناه', diagnosing: 'قيد الفحص', awaiting_approval: 'بانتظار موافقة الزبون', repairing: 'قيد التصليح', testing: 'اختبار', ready: 'جاهز للتسليم', delivered: 'تم التسليم', cancelled: 'ملغي' };
  const RQ = { original: 'أصلي', copy: 'بديل', diagnosis: 'بعد الفحص' };
  const rsCls = (st) => ({ booked: 'pending', received: 'preparing', diagnosing: 'preparing', awaiting_approval: 'cancelled', repairing: 'shipping', testing: 'shipping', ready: 'delivered', delivered: 'delivered', cancelled: 'cancelled' }[st] || 'pending');

  async function repairs() {
    const params = new URLSearchParams(location.hash.split('?')[1] || '');
    const tab = params.get('t') || 'tickets';
    const c = layout('repairs', 'التصليح', `<div class="tabs-lang">${[['tickets', 'التصليحات'], ['prices', 'قائمة الأسعار'], ...(isOwner() ? [['settings', 'الإعدادات']] : [])].map(([k, l]) => `<a href="#/repairs?t=${k}"><button class="${tab === k ? 'active' : ''}">${l}</button></a>`).join('')}</div>`);
    if (tab === 'prices') return repairPrices(c);
    if (tab === 'settings') return repairSettings(c);
    const filter = params.has('s') ? params.get('s') : 'open';
    const rr = await api(`/admin/repairs?status=${filter}&q=${encodeURIComponent(params.get('q') || '')}&${pg('repairs')}`);
    const list = rr.items;
    setTimeout(() => pager(c, 'repairs', rr, repairs), 0);
    c.innerHTML = `<div class="toolbar" style="margin-bottom:12px">${[['open', 'المفتوحة'], ['booked', RS.booked], ['awaiting_approval', RS.awaiting_approval], ['ready', RS.ready], ['delivered', RS.delivered], ['', 'الكل']].map(([k, l]) => `<a class="sm-btn ${filter === k ? 'primary' : ''}" href="#/repairs?s=${k}">${l}</a>`).join('')}
        <input class="input" id="rq" placeholder="بحث: الرمز، الرقم، الاسم، IMEI" value="${esc(params.get('q') || '')}"></div>
      <div class="card panel">${list.length ? `<table class="t"><thead><tr><th>الرمز</th><th>الزبون</th><th>الجهاز والعطل</th><th>السعر</th><th>الموعد / الاستلام</th><th>الحالة</th><th></th></tr></thead>${list.map((r) => `<tr>
        <td class="num"><b>${esc(r.code)}</b>${r.warranty_claim ? `<br><span class="pill" style="background:#FFF4E5;color:#D97706" title="نفس الجهاز انصلح سابقاً">🛡️ ضمان ${esc(r.warranty_claim.code)}</span>` : ''}</td>
        <td>${esc(r.customer_name)}<br><a class="num muted" href="tel:${esc(r.phone)}">${esc(r.phone)}</a></td>
        <td><b>${esc(`${r.brand} ${r.model}`)}</b><br>${esc((r.service && (r.service.name_ar || r.service.name_ku)) || r.service_label)} <span class="pill">${RQ[r.quality]}</span>${r.problem ? `<br><span class="muted">${esc(r.problem)}</span>` : ''}${r.technician ? `<br><span class="muted">👨‍🔧 ${esc(r.technician)}</span>` : ''}</td>
        <td class="num"><b>${fmt(r.total)}</b>${r.extra_status === 'pending' ? `<br><span style="color:var(--red)">+${fmt(r.extra_price)} بانتظار الموافقة</span>` : ''}</td>
        <td class="num">${r.method === 'pickup' ? `🚗 ${esc(r.city || '')}<br><span class="muted">${esc(r.address || '')}</span>${r.map_url ? `<br><a class="sm-btn" target="_blank" rel="noopener" href="${esc(r.map_url)}">📍 الخريطة</a>` : ''}` : `🏪 ${esc(r.appointment || '')}`}</td>
        <td><span class="st ${rsCls(r.status)}">${RS[r.status]}</span>${r.awaiting_reply ? '<br><span class="pill" style="background:#FDECEC;color:#D93B3B">💬 تعليق جديد</span>' : ''}</td>
        <td><div class="row-actions"><button class="sm-btn primary" data-open="${r.id}">إدارة</button><button class="sm-btn" data-label="${r.id}">🏷️</button></div></td></tr>`).join('')}</table>` : '<p class="muted">لا توجد تصليحات</p>'}</div>`;
    let deb; $('#rq').oninput = () => { clearTimeout(deb); deb = setTimeout(() => { location.hash = `#/repairs?s=${filter}&q=${encodeURIComponent($('#rq').value)}`; }, 500); };
    c.querySelectorAll('[data-open]').forEach((b) => b.onclick = () => repairForm(list.find((x) => x.id === Number(b.dataset.open))));
    c.querySelectorAll('[data-label]').forEach((b) => b.onclick = () => printLabel(list.find((x) => x.id === Number(b.dataset.label))));
  }
  function printLabel(r) {
    const w = window.open(printUrl('repair', r.id, '80'), '_blank', 'noopener');
    if (!w) toast('اسمح بالنوافذ المنبثقة');
  }
  function repairForm(r) {
    let photos = [...(r.photos || [])];
    const trackUrl = `${location.origin}${storeUrl(`repairs/${r.code}`)}`;
    const waMsg = (st) => `مرحبا ${r.customer_name}،\nتصليح ${r.code} (${r.brand} ${r.model}): ${RS[st]}.\n${st === 'ready' ? 'جهازك جاهز للاستلام ✅\n' : ''}${st === 'awaiting_approval' ? 'يرجى الموافقة على الكلفة الإضافية من الرابط:\n' : 'تقدر تتابع من هنا:\n'}${trackUrl}`;
    const waLink = (st) => `https://wa.me/${String(r.phone).replace(/\D/g, '').replace(/^0/, '964')}?text=${encodeURIComponent(waMsg(st))}`;
    modal(`تصليح ${esc(r.code)} — ${esc(`${r.brand} ${r.model}`)}`, `
      <div class="r-head"><span class="st ${rsCls(r.status)}">${RS[r.status]}</span> ${esc((r.service && (r.service.name_ar || r.service.name_ku)) || r.service_label)} · ${RQ[r.quality]} · <b class="num">${fmt(r.total)}</b> د.ع</div>
      ${r.method === 'pickup' ? `<div class="card panel pickup-box"><b>🚗 استلام من البيت</b> — ${esc(r.city || '')}: ${esc(r.address || '')}
        ${r.pickup_note ? `<div>🚚 ملاحظة للمندوب: <b>${esc(r.pickup_note)}</b></div>` : ''}
        ${r.lat != null ? `<div class="row-actions" style="margin-top:8px"><a class="sm-btn primary" target="_blank" rel="noopener" href="${esc(r.map_url)}">📍 افتح الموقع</a>
          <a class="sm-btn" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${r.lat},${r.lng}">🧭 خذني للموقع</a>
          <a class="sm-btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(`${r.code} — ${r.customer_name} ${r.phone}\n${r.map_url}${r.pickup_note ? `\n${r.pickup_note}` : ''}`)}">📤 أرسله للمندوب</a>
          ${r.loc_accuracy ? `<span class="muted">دقة ±${r.loc_accuracy} م</span>` : ''}</div>` : ''}</div>` : ''}
      ${r.problem ? `<div class="card panel"><b>📝 وصف الزبون للعطل:</b> ${esc(r.problem)}</div>` : ''}
      ${r.warranty_claim ? `<div class="card panel warn-box">🛡️ نفس الجهاز (IMEI) انصلح سابقاً برمز <b>${esc(r.warranty_claim.code)}</b> — ${esc(r.warranty_claim.service_label)}، والضمان ساري لغاية ${esc(r.warranty_claim.warranty_until)}.</div>` : ''}
      <form id="rf"><div class="fgrid">
        <div class="field"><label>الحالة</label><select class="input" name="status" ${r.status === 'delivered' ? 'disabled' : ''}>${Object.entries(RS).map(([k, l]) => `<option value="${k}" ${k === r.status ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="field"><label>الفني</label><input class="input" name="technician" value="${esc(r.technician || '')}"></div>
        <div class="field"><label>IMEI (اكتب *#06#)</label><input class="input num" dir="ltr" name="imei" value="${esc(r.imei || '')}"></div>
        <div class="field"><label>السعر النهائي (اتركه فارغاً = ${fmt(r.quoted_price + r.approved_extra)})</label><input class="input num" type="number" min="0" name="final_price" value="${r.final_price ?? ''}"></div>
        <div class="field"><label>كلفة القطع (سري، للربح)</label><input class="input num" type="number" min="0" name="parts_cost" value="${r.parts_cost ?? ''}"></div>
        <div class="field"><label>ملاحظة على الحالة</label><input class="input" name="note" placeholder="مثلاً: تم تبديل الشاشة واختبار اللمس"></div>
        <div class="field full"><label>صور قبل/بعد (يشوفها الزبون)</label><label class="sm-btn" style="cursor:pointer;display:inline-block">+ رفع صور<input type="file" accept="image/*" multiple hidden id="rUp"></label><div class="gallery-list" id="rGal"></div></div>
      </div>
      <div class="toggles"><label><input type="checkbox" name="old_part_returned" ${r.old_part_returned ? 'checked' : ''}> سلّمنا القطعة القديمة للزبون</label></div>
      <button class="btn btn-primary btn-block">حفظ</button></form>
      <div class="r-actions">
        <a class="sm-btn primary" style="background:#25D366" target="_blank" rel="noopener" href="${esc(waLink(r.status))}" id="waUp">💬 إرسال التحديث بالواتساب</a>
        ${['received', 'diagnosing', 'repairing'].includes(r.status) ? '<button class="sm-btn" id="askExtra">➕ طلب كلفة إضافية من الزبون</button>' : ''}
      </div>
      <div id="extraBox"></div>
      <h3 style="margin:16px 0 8px;font-size:15px">💬 تعليقات الزبون</h3>
      <div id="rcList">${(r.comments || []).map((c) => `<div class="rc ${c.author}"><small class="muted">${c.author === 'customer' ? '👤 الزبون' : `🏪 ${esc(c.name || '')}`} · <span class="num">${esc(c.created_at.slice(0, 16))}</span></small><div style="white-space:pre-wrap">${esc(c.body)}</div></div>`).join('') || '<p class="muted">ماكو تعليقات</p>'}</div>
      <div style="display:flex;gap:8px;margin-top:8px"><input class="input" id="rcText" placeholder="رد على الزبون (يشوفه بصفحة التصليح)"><button type="button" class="sm-btn primary" id="rcSend">إرسال</button></div>
      <h3 style="margin:16px 0 8px;font-size:15px">السجل</h3><table class="t">${(r.events || []).map((e) => `<tr><td class="num muted" style="white-space:nowrap">${esc(e.created_at.slice(0, 16))}</td><td>${esc(RS[e.status] || e.status)}</td><td class="muted">${esc(e.note || '')}</td></tr>`).join('')}</table>`, (m, close) => {
      const drawGal = () => {
        m.querySelector('#rGal').innerHTML = photos.map((g, i) => `<span><img src="${safeImg(g)}"><button type="button" data-rmp="${i}">×</button></span>`).join('');
        m.querySelectorAll('[data-rmp]').forEach((b) => b.onclick = () => { photos.splice(Number(b.dataset.rmp), 1); drawGal(); });
      };
      drawGal();
      m.querySelector('#rUp').onchange = async (e) => { for (const f of e.target.files) { try { photos.push(await upload(f)); } catch (err) { toast(err.message); } } drawGal(); };
      m.querySelector('[name=status]').onchange = (e) => { m.querySelector('#waUp').href = waLink(e.target.value); };
      m.querySelector('#rcSend').onclick = async () => {
        const body = m.querySelector('#rcText').value.trim(); if (!body) return;
        try { const nr = await api(`/admin/repairs/${r.id}/comments`, { method: 'POST', body: { body } }); close(); repairForm({ ...r, ...nr }); toast('انرسل الرد'); } catch (err) { toast(err.message); }
      };
      m.querySelector('#rf').onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target); const body = Object.fromEntries(fd);
        body.old_part_returned = fd.has('old_part_returned'); body.photos = photos;
        if (r.status === 'delivered') delete body.status;
        try { await api(`/admin/repairs/${r.id}`, { method: 'PUT', body }); toast('تم الحفظ'); close(); repairs(); } catch (err) { toast(err.message); }
      };
      const ask = m.querySelector('#askExtra');
      if (ask) ask.onclick = () => {
        m.querySelector('#extraBox').innerHTML = `<form id="exf" class="card panel" style="margin-top:10px"><div class="fgrid"><div class="field"><label>الكلفة الإضافية (د.ع)</label><input class="input num" type="number" min="1" name="price" required></div>
          <div class="field"><label>السبب (يشوفه الزبون)</label><input class="input" name="note" required placeholder="مثلاً: فليكس الشحن متضرر"></div></div>
          <p class="muted">التصليح يتوقف لين الزبون يوافق من صفحة التتبع. ما ينحسب أي مبلغ بدون موافقته.</p><button class="btn btn-primary">إرسال للزبون</button></form>`;
        m.querySelector('#exf').onsubmit = async (e) => {
          e.preventDefault();
          try { await api(`/admin/repairs/${r.id}/extra`, { method: 'POST', body: Object.fromEntries(new FormData(e.target)) }); toast('تم الإرسال — بلّغ الزبون بالواتساب'); close(); repairs(); } catch (err) { toast(err.message); }
        };
      };
    });
  }
  async function repairPrices(c) {
    const { services, prices } = await api('/admin/repair-prices');
    const params = new URLSearchParams(location.hash.split('?')[1] || '');
    const models = [...new Set(prices.map((p) => `${p.brand}|${p.model}`))];
    const sel = params.get('m') || models[0] || '';
    const [brand, model] = sel.split('|');
    const rows = services.map((sv) => ({ sv, p: prices.find((p) => p.brand === brand && p.model === model && p.service_id === sv.id) }));
    c.innerHTML = `<div class="card panel warn-box">⚠️ الأسعار الحالية <b>تجريبية</b> — حدّثها حسب أسعارك. اترك «بديل» فارغاً إذا ما تبيع قطعة بديلة. الأعطال اللي «بعد الفحص» ما تحتاج سعر.</div>
      <div class="toolbar" style="margin-bottom:12px"><select class="input sm" id="pm" style="min-width:260px">${models.map((m) => `<option value="${esc(m)}" ${m === sel ? 'selected' : ''}>${esc(m.replace('|', ' '))}</option>`).join('')}</select>
        <button class="sm-btn primary" id="addModel">+ موديل جديد</button></div>
      <div class="card panel"><table class="t var-table"><thead><tr><th>العطل</th><th>أصلي (د.ع)</th><th>بديل (د.ع)</th><th>المدة (دقيقة)</th><th>ضمان الأصلي (يوم)</th><th>ضمان البديل (يوم)</th><th></th></tr></thead>
      ${rows.map(({ sv, p }) => sv.needs_diagnosis ? `<tr><td>${esc(sv.name_ar || sv.name_ku)}</td><td colspan="6" class="muted">السعر بعد الفحص</td></tr>` : `<tr data-svc="${sv.id}" data-pid="${p ? p.id : ''}">
        <td><b>${esc(sv.name_ar || sv.name_ku)}</b></td>
        <td><input class="input sm num" type="number" min="0" name="price_original" value="${p?.price_original ?? ''}"></td>
        <td><input class="input sm num" type="number" min="0" name="price_copy" value="${p?.price_copy ?? ''}"></td>
        <td><input class="input sm num" type="number" min="5" name="duration_min" value="${p?.duration_min ?? 60}" style="width:80px"></td>
        <td><input class="input sm num" type="number" min="0" name="warranty_original" value="${p?.warranty_original ?? 90}" style="width:80px"></td>
        <td><input class="input sm num" type="number" min="0" name="warranty_copy" value="${p?.warranty_copy ?? 30}" style="width:80px"></td>
        <td><button class="sm-btn primary" data-save>حفظ</button></td></tr>`).join('')}</table></div>`;
    $('#pm').onchange = () => { location.hash = `#/repairs?t=prices&m=${encodeURIComponent($('#pm').value)}`; };
    c.querySelectorAll('[data-save]').forEach((b) => b.onclick = async () => {
      const tr = b.closest('tr'); const body = { service_id: tr.dataset.svc, brand, model };
      tr.querySelectorAll('input').forEach((i) => { body[i.name] = i.value; });
      try { await api(tr.dataset.pid ? `/admin/repair-prices/${tr.dataset.pid}` : '/admin/repair-prices', { method: tr.dataset.pid ? 'PUT' : 'POST', body }); toast('تم الحفظ'); repairPrices(c); } catch (e) { toast(e.message); }
    });
    $('#addModel').onclick = () => modal('موديل جديد', `<form id="nm"><div class="fgrid"><div class="field"><label>الماركة</label><input class="input" name="brand" required placeholder="Apple"></div>
      <div class="field"><label>الموديل</label><input class="input" name="model" required placeholder="iPhone 16"></div></div><button class="btn btn-primary btn-block">إضافة</button></form>`, (m, close) => {
      m.querySelector('#nm').onsubmit = async (e) => {
        e.preventDefault(); const f = Object.fromEntries(new FormData(e.target));
        const first = services.find((x) => !x.needs_diagnosis);
        try { await api('/admin/repair-prices', { method: 'POST', body: { service_id: first.id, brand: f.brand, model: f.model, price_original: '', price_copy: '' } }); close(); location.hash = `#/repairs?t=prices&m=${encodeURIComponent(`${f.brand}|${f.model}`)}`; } catch (err) { toast(err.message); }
      };
    });
  }
  async function repairSettings(c) {
    const st = await api('/admin/settings');
    const days = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    const closed = String(st.repair_closed_days || '').split(',').filter(Boolean).map(Number);
    c.innerHTML = `<form class="card panel" id="rsf" style="max-width:760px">
      <div class="toggles"><label><input type="checkbox" name="repair_enabled" ${st.repair_enabled === '1' ? 'checked' : ''}> تفعيل قسم التصليح بالمتجر</label>
        <label><input type="checkbox" name="repair_pickup" ${st.repair_pickup === '1' ? 'checked' : ''}> استلام من البيت</label>
        <label><input type="checkbox" name="repair_free_diagnosis" ${st.repair_free_diagnosis === '1' ? 'checked' : ''}> الفحص مجاني</label>
        <label><input type="checkbox" name="repair_sms_notify" ${st.repair_sms_notify === '1' ? 'checked' : ''}> إشعار الزبون بـ SMS عند الرد أو الكلفة الإضافية</label></div>
      <div class="fgrid">
        <div class="field"><label>أجور الاستلام والإرجاع (د.ع)</label><input class="input num" type="number" min="0" name="repair_pickup_fee" value="${esc(st.repair_pickup_fee || 0)}"></div>
        <div class="field"><label>النصيحة الصادقة: إذا التصليح أكثر من (%) من قيمة الجهاز</label><input class="input num" type="number" min="10" max="100" name="repair_honest_pct" value="${esc(st.repair_honest_pct || 50)}"></div>
        <div class="field"><label>يفتح الساعة</label><input class="input num" type="number" min="0" max="23" name="repair_open" value="${esc(st.repair_open || 10)}"></div>
        <div class="field"><label>يسد الساعة</label><input class="input num" type="number" min="1" max="24" name="repair_close" value="${esc(st.repair_close || 21)}"></div>
        <div class="field"><label>عدد الزبائن بكل ساعة</label><input class="input num" type="number" min="1" name="repair_slot_capacity" value="${esc(st.repair_slot_capacity || 2)}"></div>
        <div class="field full"><label>أيام العطلة</label><div class="toggles">${days.map((d, i) => `<label><input type="checkbox" data-day="${i}" ${closed.includes(i) ? 'checked' : ''}> ${d}</label>`).join('')}</div></div>
      </div><button class="btn btn-primary">حفظ</button></form>`;
    $('#rsf').onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target; const body = {};
      ['repair_pickup_fee', 'repair_honest_pct', 'repair_open', 'repair_close', 'repair_slot_capacity'].forEach((k) => { body[k] = f[k].value; });
      ['repair_enabled', 'repair_pickup', 'repair_free_diagnosis', 'repair_sms_notify'].forEach((k) => { body[k] = f[k].checked ? '1' : '0'; });
      body.repair_closed_days = [...f.querySelectorAll('[data-day]:checked')].map((x) => x.dataset.day).join(',');
      try { await api('/admin/settings', { method: 'PUT', body }); toast('تم الحفظ'); } catch (err) { toast(err.message); }
    };
  }

  async function tradein() {
    const tab = (location.hash.split('?t=')[1] || 'requests');
    const c = layout('tradein', 'تبديل الأجهزة', `<div class="tabs-lang">${[['requests', 'الطلبات'], ['prices', 'أسعار الموديلات'], ['rules', 'نسب الخصم']].map(([k, l]) => `<a href="#/tradein?t=${k}"><button class="${tab === k ? 'active' : ''}">${l}</button></a>`).join('')}</div>`);
    if (tab === 'prices') return tradeinPrices(c);
    if (tab === 'rules') return tradeinRules(c);
    const res = await api(`/admin/tradeins?${pg('ti')}`);
    const list = Array.isArray(res) ? res : (res.items || []);
    c.innerHTML = `<div class="card panel" style="background:#F3FBF7;border:2px solid #BFE8D4">💡 عند التسليم افحص الجهاز القديم: إذا مطابق اضغط <b>قبول</b>، إذا حالته أقل غيّر السعر (المبلغ المطلوب من الزبون يتحدث تلقائياً)، وإذا الزبون غيّر رأيه اضغط <b>رفض</b>.</div>
      <div class="card panel">${list.length ? `<table class="t"><thead><tr><th>#</th><th>الطلب</th><th>الجهاز</th><th>حالته حسب الزبون</th><th>التقدير</th><th>الحالة</th><th></th></tr></thead>${list.map((t) => `<tr>
        <td class="num">${t.id}</td>
        <td>${t.order_id ? `<b class="num">#${t.order_id}</b><br><span class="muted">${esc(t.customer_name || '')} · <a class="num" href="tel:${esc(t.phone || '')}">${esc(t.phone || '')}</a></span>` : '—'}</td>
        <td><b>${esc(t.label)}</b>${t.imei ? `<br><span class="muted num">IMEI ${esc(t.imei)}</span>` : ''}${t.note ? `<br><span class="muted">${esc(t.note)}</span>` : ''}</td>
        <td class="order-items">${Object.entries(t.answers).map(([q, a]) => `${esc((TI_Q[q] || [q])[0])}: <b>${esc((TI_Q[q] || [0, {}])[1][a] || a)}</b>`).join('<br>')}</td>
        <td class="num"><b>${fmt(t.estimate)}</b>${t.final_value != null && t.final_value !== t.estimate ? `<br><span style="color:var(--brand)">النهائي ${fmt(t.final_value)}</span>` : ''}</td>
        <td><span class="st ${t.status === 'pending' ? 'pending' : t.status === 'rejected' || t.status === 'cancelled' ? 'cancelled' : 'delivered'}">${esc(TI_ST[t.status] || t.status)}</span></td>
        <td>${t.status === 'pending' ? `<div class="row-actions"><button class="sm-btn primary" data-ti="${t.id}" data-act="accepted">قبول</button><button class="sm-btn" data-ti="${t.id}" data-act="adjusted">تعديل السعر</button><button class="sm-btn danger" data-ti="${t.id}" data-act="rejected">رفض</button></div>` : ''}${['accepted', 'adjusted'].includes(t.status) ? (t.listed_product_id ? `<button class="sm-btn" data-edit-listed="${t.listed_product_id}">♻️ فتح المنتج المستعمل #${t.listed_product_id}</button>` : `<button class="sm-btn primary" data-list-used="${t.id}">♻️ اعرضه كموبايل مستعمل</button>`) : ''}</td></tr>`).join('')}</table>` : '<p class="muted">لا توجد طلبات تبديل بعد</p>'}</div>`;
    if (!Array.isArray(res)) pager(c, 'ti', res, tradein);
    c.querySelectorAll('[data-list-used]').forEach((b) => b.onclick = async () => {
      b.disabled = true;
      try {
        const r = await api(`/admin/tradeins/${b.dataset.listUsed}/list-used`, { method: 'POST' });
        toast('تم إنشاء مسودة مستعمل — كمّل الصور والسعر وفعّلها');
        if (!state.tagsCache.length) state.tagsCache = await api('/admin/tags').catch(() => []);
        ADM.productForm(r.product, () => tradein());
      } catch (err) { toast(err.message); b.disabled = false; }
    });
    c.querySelectorAll('[data-edit-listed]').forEach((b) => b.onclick = async () => {
      try { const pr = (await api(`/admin/products?ids=${Number(b.dataset.editListed)}`)).items[0]; if (pr) ADM.productForm(pr, () => tradein()); else toast('المنتج محذوف'); }
      catch (err) { toast(err.message); }
    });
    c.querySelectorAll('[data-ti]').forEach((b) => b.onclick = () => {
      const t = list.find((x) => x.id === Number(b.dataset.ti)); const act = b.dataset.act;
      modal(`${act === 'accepted' ? 'قبول' : act === 'adjusted' ? 'تعديل سعر' : 'رفض'} — ${esc(t.label)}`, `<form id="tif">
        ${act === 'adjusted' ? `<div class="field"><label>السعر النهائي بعد الفحص (د.ع) — التقدير كان ${fmt(t.estimate)}</label><input class="input num" type="number" min="0" name="final_value" required value="${t.estimate}"></div>` : ''}
        ${act !== 'rejected' ? `<div class="field"><label>IMEI الجهاز (اكتب *#06# بالجهاز)</label><input class="input num" name="imei" dir="ltr" maxlength="20"></div>` : ''}
        <div class="field"><label>ملاحظة</label><input class="input" name="note" placeholder="${act === 'rejected' ? 'سبب الرفض' : 'خدش بالظهر، البطارية 82%...'}"></div>
        <p class="muted">${act === 'rejected' ? 'الزبون يحتفظ بجهازه ويدفع المبلغ كامل.' : 'المبلغ المطلوب من الزبون يتحدث تلقائياً.'}</p>
        <button class="btn btn-primary btn-block">تأكيد</button></form>`, (m, close) => {
        m.querySelector('#tif').onsubmit = async (e) => {
          e.preventDefault();
          try { const r = await api(`/admin/tradeins/${t.id}`, { method: 'PUT', body: { status: act, ...Object.fromEntries(new FormData(e.target)) } }); toast(`تم — قيمة الجهاز ${fmt(r.final_value)} د.ع`); close(); tradein(); }
          catch (err) { toast(err.message); }
        };
      });
    });
  }
  async function tradeinPrices(c) {
    const list = await api('/admin/tradein-models');
    c.innerHTML = `<div class="card panel warn-box">⚠️ الأسعار الحالية <b>تجريبية</b> — حدّثها حسب سعر السوق للجهاز المستعمل بحالة ممتازة. الخصومات تنطبق عليها تلقائياً حسب أجوبة الزبون.</div>
      <div class="card panel"><table class="t var-table"><thead><tr><th>الماركة</th><th>الموديل</th><th>السعة GB</th><th>السعر بحالة ممتازة (د.ع)</th><th>ظاهر</th><th></th></tr></thead><tbody>
      ${list.map((x) => `<tr data-row="${x.id}"><td><input class="input sm" name="brand" value="${esc(x.brand)}"></td><td><input class="input sm" name="model" value="${esc(x.model)}"></td>
        <td><input class="input sm num" type="number" name="storage_gb" value="${x.storage_gb}" style="width:90px"></td><td><input class="input sm num" type="number" name="base_price" value="${x.base_price}"></td>
        <td><input type="checkbox" name="active" ${x.active ? 'checked' : ''}></td><td><div class="row-actions"><button class="sm-btn primary" data-save="${x.id}">حفظ</button><button class="sm-btn danger" data-del="${x.id}">×</button></div></td></tr>`).join('')}
      <tr data-row="new"><td><input class="input sm" name="brand" placeholder="Apple"></td><td><input class="input sm" name="model" placeholder="iPhone 16"></td><td><input class="input sm num" type="number" name="storage_gb" placeholder="128" style="width:90px"></td>
        <td><input class="input sm num" type="number" name="base_price" placeholder="900000"></td><td><input type="checkbox" name="active" checked></td><td><button class="sm-btn primary" data-save="new">+ إضافة</button></td></tr>
      </tbody></table></div>`;
    const rowBody = (id) => { const r = c.querySelector(`[data-row="${id}"]`); return { brand: r.querySelector('[name=brand]').value, model: r.querySelector('[name=model]').value, storage_gb: r.querySelector('[name=storage_gb]').value, base_price: r.querySelector('[name=base_price]').value, active: r.querySelector('[name=active]').checked }; };
    c.querySelectorAll('[data-save]').forEach((b) => b.onclick = async () => {
      const id = b.dataset.save;
      try { await api(id === 'new' ? '/admin/tradein-models' : `/admin/tradein-models/${id}`, { method: id === 'new' ? 'POST' : 'PUT', body: rowBody(id) }); toast('تم الحفظ'); if (id === 'new') tradeinPrices(c); } catch (e) { toast(e.message); }
    });
    c.querySelectorAll('[data-del]').forEach((b) => b.onclick = async () => { if (!confirm('حذف الموديل؟')) return; await api(`/admin/tradein-models/${b.dataset.del}`, { method: 'DELETE' }); tradeinPrices(c); });
  }
  async function tradeinRules(c) {
    const st = await api('/admin/settings');
    let rules = {}; try { rules = JSON.parse(st.tradein_rules || '{}'); } catch { rules = {}; }
    c.innerHTML = `<form class="card panel" id="trf" style="max-width:720px">
      <div class="toggles"><label><input type="checkbox" name="enabled" ${st.tradein_enabled === '1' ? 'checked' : ''}> تفعيل «بدّل جهازك القديم» بالمتجر</label></div>
      <p class="muted">النسبة تنخصم من سعر الموديل حسب جواب الزبون. المجموع الأقصى 80%، والنتيجة تتقرّب لأقرب 5,000 د.ع للأسفل.</p>
      ${Object.entries(TI_Q).map(([q, [label, opts]]) => `<div class="field"><label>${label}</label><div class="fgrid3">${Object.entries(opts).map(([o, ol]) => `<div><span class="muted" style="font-size:12.5px">${ol}</span><div class="pct"><input class="input sm num" type="number" min="0" max="90" step="0.5" data-q="${q}" data-o="${o}" value="${rules[q]?.[o] ?? 0}"><b>%</b></div></div>`).join('')}</div></div>`).join('')}
      <button class="btn btn-primary">حفظ</button></form>`;
    $('#trf').onsubmit = async (e) => {
      e.preventDefault();
      const out = {};
      c.querySelectorAll('[data-q]').forEach((i) => { (out[i.dataset.q] = out[i.dataset.q] || {})[i.dataset.o] = Number(i.value) || 0; });
      try { await api('/admin/tradein-rules', { method: 'PUT', body: { rules: out, enabled: e.target.enabled.checked } }); toast('تم الحفظ'); } catch (err) { toast(err.message); }
    };
  }

  Object.assign(ADM, { repairs, tradein });
})();
