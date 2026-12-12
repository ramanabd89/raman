/* Admin: selling in the shop (POS) — find products, build a basket, ring up the sale, print the receipt, list sales. */
(() => {
  'use strict';
  const ADM = window.ADM;
  const { $, esc, fmt, safeImg, printUrl, api, toast, layout, state } = ADM;

  const iqd = (n) => `${fmt(n)} د.ع`;
  const pname = (p) => p[`name_${window.ADMIN_LANG}`] || p.name_ar || p.name_ku || p.name_en || '';
  const baghdadToday = () => new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);
  let basket = []; // {id, variant_id, name, label, price, stock, qty, image}
  let found = [];
  let page = 1;

  function hashParams() { return new URLSearchParams((location.hash.split('?')[1]) || ''); }

  async function pos() {
    const hp = hashParams();
    const tab = hp.get('seller') || hp.get('tab') === 'sales' ? 'sales' : 'sell';
    const c = layout('pos', '🧾 البيع بالمحل', `<button class="sm-btn ${tab === 'sell' ? 'primary' : ''}" data-tab="sell">🛒 بيع جديد</button><button class="sm-btn ${tab === 'sales' ? 'primary' : ''}" data-tab="sales">📋 المبيعات</button>`);
    document.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => {
      page = 1;
      const want = b.dataset.tab === 'sales' ? '#/pos?tab=sales' : '#/pos';
      if (location.hash === want) pos(); else location.hash = want;
    });
    return tab === 'sell' ? sell(c) : sales(c, hp);
  }

  /* ---------- selling ---------- */
  function sell(c) {
    c.innerHTML = `<div class="two pos">
      <div class="card panel">
        <h3>ابحث عن المنتج</h3>
        <input class="input" id="pq" placeholder="اسم المنتج، الماركة، الموديل أو IMEI" autocomplete="off">
        <div id="pres" class="pos-results"><div class="spinner"></div></div>
      </div>
      <div class="card panel">
        <h3>السلة</h3>
        <div id="pbasket"></div>
      </div></div>`;
    let t;
    $('#pq').oninput = (e) => { clearTimeout(t); t = setTimeout(() => search(e.target.value.trim()), 250); };
    $('#pq').focus();
    search('');
    drawBasket();
  }

  async function search(q) {
    const box = $('#pres'); if (!box) return;
    try { found = await api(`/admin/pos/products?q=${encodeURIComponent(q)}`); }
    catch (e) { box.innerHTML = `<p class="muted">${esc(e.message)}</p>`; return; }
    if (!$('#pres')) return;
    box.innerHTML = found.length ? found.map((p, i) => `<div class="pos-item">
        <img src="${safeImg(p.image)}" alt="" loading="lazy">
        <div class="pos-info"><b>${esc(pname(p))}</b>${p.is_used ? ' <span class="muted">(مستعمل)</span>' : ''}
          <div class="muted">${esc(p.brand || '')} ${esc(p.model_code || '')}</div>
          ${p.variants.length
            ? `<select class="input" data-var="${i}">${p.variants.map((v) => `<option value="${v.id}" ${v.stock < 1 ? 'disabled' : ''}>${esc(v.label)} — ${iqd(v.price)} (${v.stock})</option>`).join('')}</select>`
            : `<div class="num">${iqd(p.price)} · <span class="muted">المتوفر: ${fmt(p.stock)}</span></div>`}
        </div>
        <button class="sm-btn primary" data-add="${i}">＋ أضف</button></div>`).join('')
      : '<p class="muted">ماكو منتجات متوفرة بهذا الاسم</p>';
    box.querySelectorAll('[data-add]').forEach((b) => b.onclick = () => {
      const p = found[Number(b.dataset.add)];
      const sel = box.querySelector(`[data-var="${b.dataset.add}"]`);
      const v = sel ? p.variants.find((x) => String(x.id) === sel.value) : null;
      if (p.variants.length && !v) return toast('اختر النوع أولاً');
      add(p, v);
    });
  }

  function add(p, v) {
    const key = `${p.id}:${v ? v.id : 0}`;
    const stock = v ? v.stock : p.stock;
    const ex = basket.find((x) => x.key === key);
    if (ex) { if (ex.qty >= stock) return toast('ماكو كمية أكثر بالمخزن'); ex.qty++; }
    else {
      if (stock < 1) return toast('ماكو كمية أكثر بالمخزن');
      basket.push({ key, id: p.id, variant_id: v ? v.id : null, name: pname(p), label: v ? v.label : '', price: v ? v.price : p.price, stock, qty: 1 });
    }
    drawBasket();
  }

  function totals() {
    const sub = basket.reduce((s, x) => s + x.price * x.qty, 0);
    const disc = Math.max(0, Math.min(sub, Number(($('#pdisc') || {}).value || 0)));
    return { sub, disc, total: sub - disc };
  }

  function drawBasket() {
    const box = $('#pbasket'); if (!box) return;
    const role = state.me && state.me.user.role;
    const capPct = Number((state.me && state.me.pos_max_discount_pct) ?? 10);
    const unlimited = role === 'admin' || role === 'manager';
    if (!basket.length) { box.innerHTML = '<p class="muted">السلة فارغة — اختر منتجات من القائمة.</p>'; return; }
    const keep = { disc: ($('#pdisc') || {}).value || '', name: ($('#pname') || {}).value || '', phone: ($('#pphone') || {}).value || '', note: ($('#pnote') || {}).value || '' };
    box.innerHTML = `<table class="t"><tbody>${basket.map((x, i) => `<tr>
        <td><b>${esc(x.name)}</b>${x.label ? `<div class="muted">${esc(x.label)}</div>` : ''}<div class="num muted">${iqd(x.price)}</div></td>
        <td class="pos-qty"><button class="sm-btn" data-dec="${i}">−</button><span class="num">${x.qty}</span><button class="sm-btn" data-inc="${i}">＋</button></td>
        <td class="num"><b>${fmt(x.price * x.qty)}</b></td>
        <td><button class="sm-btn danger" data-rm="${i}" title="حذف">✕</button></td></tr>`).join('')}</tbody></table>
      <div class="fgrid" style="margin-top:12px">
        <div class="field"><label>الخصم (د.ع)</label><input class="input num" id="pdisc" type="number" min="0" step="250" value="${esc(keep.disc)}" placeholder="0">
          <div class="muted" style="font-size:12px">${unlimited ? 'بدون حد للخصم' : `الحد الأعلى ${capPct}% من المجموع`}</div></div>
        <div class="field"><label>اسم الزبون (اختياري)</label><input class="input" id="pname" maxlength="80" value="${esc(keep.name)}"></div>
        <div class="field"><label>رقم الزبون (اختياري)</label><input class="input num" id="pphone" dir="ltr" inputmode="tel" placeholder="07XXXXXXXXX" value="${esc(keep.phone)}"></div>
        <div class="field"><label>ملاحظة</label><input class="input" id="pnote" maxlength="500" value="${esc(keep.note)}" placeholder="مثلاً IMEI أو ضمان"></div>
      </div>
      <div class="pos-total"><div>المجموع: <b class="num" id="psub"></b></div><div>الخصم: <b class="num" id="pd"></b></div><div class="big">الصافي: <b class="num" id="ptot"></b></div></div>
      <div class="row-actions"><button class="sm-btn primary" id="psell" style="flex:1">✅ إتمام البيع (نقداً)</button><button class="sm-btn" id="pclear">تفريغ</button></div>`;
    const upd = () => { const t = totals(); $('#psub').textContent = iqd(t.sub); $('#pd').textContent = iqd(t.disc); $('#ptot').textContent = iqd(t.total); };
    upd();
    $('#pdisc').oninput = upd;
    box.querySelectorAll('[data-inc]').forEach((b) => b.onclick = () => { const x = basket[b.dataset.inc]; if (x.qty >= x.stock) return toast('ماكو كمية أكثر بالمخزن'); x.qty++; drawBasket(); });
    box.querySelectorAll('[data-dec]').forEach((b) => b.onclick = () => { const x = basket[b.dataset.dec]; if (x.qty > 1) x.qty--; else basket.splice(b.dataset.dec, 1); drawBasket(); });
    box.querySelectorAll('[data-rm]').forEach((b) => b.onclick = () => { basket.splice(b.dataset.rm, 1); drawBasket(); });
    $('#pclear').onclick = () => { basket = []; drawBasket(); };
    $('#psell').onclick = checkout;
  }

  async function checkout() {
    const btn = $('#psell');
    const t = totals();
    if (!confirm(`تأكيد البيع بمبلغ ${iqd(t.total)}؟`)) return;
    btn.disabled = true;
    try {
      const o = await api('/admin/pos/sale', { method: 'POST', body: {
        items: basket.map((x) => ({ id: x.id, variant_id: x.variant_id, qty: x.qty })),
        discount: t.disc, customer_name: $('#pname').value.trim(), phone: $('#pphone').value.trim(), note: $('#pnote').value.trim(),
      } });
      basket = [];
      ADM.modal('✅ تم البيع', `<p>رقم الفاتورة <b class="num">#${o.id}</b> — الصافي <b class="num">${iqd(o.total)}</b></p>
        <div class="row-actions"><a class="sm-btn primary" target="_blank" href="${printUrl('order', o.id, '80')}">🖨️ طباعة وصل (80mm)</a>
        <a class="sm-btn" target="_blank" href="${printUrl('order', o.id, 'a4')}">📄 فاتورة A4</a><button class="sm-btn" data-x>بيع جديد</button></div>`);
      sell($('#content'));
    } catch (e) { toast(e.message); btn.disabled = false; }
  }

  /* ---------- sales list ---------- */
  async function sales(c, hp) {
    const today = baghdadToday();
    const from = hp.get('from') || today, to = hp.get('to') || from, seller = hp.get('seller') || '';
    let r;
    try { r = await api(`/admin/pos/sales?from=${from}&to=${to}&seller=${encodeURIComponent(seller)}&page=${page}`); }
    catch (e) { c.innerHTML = `<p class="muted">${esc(e.message)}</p>`; return; }
    c.innerHTML = `<div class="card panel"><div class="fgrid3 pos-filter">
        <div class="field"><label>من</label><input class="input num" type="date" id="sf" value="${esc(r.from)}"></div>
        <div class="field"><label>إلى</label><input class="input num" type="date" id="st" value="${esc(r.to)}"></div>
        ${r.all ? `<div class="field"><label>البائع</label><select class="input" id="ss"><option value="">الكل</option>${r.sellers.map((s) => `<option value="${s.id}" ${String(s.id) === seller ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div>` : ''}
      </div><button class="sm-btn primary" id="sgo">عرض</button></div>
      <div class="kpis">
        <div class="card kpi"><div class="lbl">عدد المبيعات</div><div class="val num">${fmt(r.sum.n)}</div></div>
        <div class="card kpi"><div class="lbl">مجموع المبيعات</div><div class="val num">${fmt(r.sum.total)} <small>د.ع</small></div></div>
        <div class="card kpi"><div class="lbl">مجموع الخصومات</div><div class="val num">${fmt(r.sum.discount)} <small>د.ع</small></div></div>
      </div>
      <div class="card panel" id="slist">${r.items.length ? `<table class="t"><thead><tr><th>#</th><th>الوقت</th><th>المنتجات</th>${r.all ? '<th>البائع</th>' : ''}<th>الزبون</th><th>الخصم</th><th>الصافي</th><th></th></tr></thead>${r.items.map((o) => `<tr${o.status === 'cancelled' ? ' style="opacity:.5"' : ''}>
          <td class="num"><b>${o.id}</b></td>
          <td class="num muted">${esc(String(o.created_at || '').slice(0, 16))}</td>
          <td>${(o.items || []).map((it) => `${esc(it.name)}${it.variant_label ? ` <span class="muted">(${esc(it.variant_label)})</span>` : ''} ×${it.qty}`).join('<br>')}</td>
          ${r.all ? `<td>${esc(o.seller_name || '—')}</td>` : ''}
          <td>${esc(o.customer_name)}${o.phone && o.phone !== '—' ? `<br><span class="num muted">${esc(o.phone)}</span>` : ''}</td>
          <td class="num">${o.discount ? fmt(o.discount) : '—'}</td>
          <td class="num"><b>${fmt(o.total)}</b>${o.status === 'cancelled' ? '<div class="muted">ملغي</div>' : ''}</td>
          <td><a class="sm-btn" target="_blank" href="${printUrl('order', o.id, '80')}" title="طباعة">🖨️</a></td></tr>`).join('')}</table>` : '<p class="muted">ماكو مبيعات بهالفترة</p>'}</div>`;
    $('#sgo').onclick = () => {
      const q = new URLSearchParams({ tab: 'sales', from: $('#sf').value, to: $('#st').value });
      if ($('#ss') && $('#ss').value) q.set('seller', $('#ss').value);
      page = 1; location.hash = `#/pos?${q}`;
    };
    ADM.pager($('#slist'), 'pos', r, () => { page = ADM.PAGE.pos || 1; sales(c, hashParams()); });
  }

  Object.assign(ADM, { pos });
})();
