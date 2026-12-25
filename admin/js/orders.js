/* Admin orders, customers, and abandoned carts. */
(() => {
  'use strict';
  const ADM = window.ADM;
  const { $, esc, fmt, PAGE, pg, pager, safeImg, storeUrl, printUrl, TI_ST, ROLES, SRC, ST, api, toast, layout, modal } = ADM;

  function ordersTable(list, full = true) {
    if (!list.length) return '<p class="muted">لا توجد طلبات</p>';
    return `<table class="t"><thead><tr><th>#</th><th>الزبون</th><th>المدينة</th>${full ? '<th>المنتجات</th>' : ''}<th>المجموع</th><th>التاريخ</th><th>الحالة</th><th></th></tr></thead><tbody>
      ${list.map((o) => `<tr>
        <td class="num"><b>${o.id}</b></td>
        <td>${esc(o.customer_name)}<br><a class="num muted" href="tel:${esc(o.phone)}">${esc(o.phone)}</a>
          <div>${o.high_value ? '<span class="pill" style="background:#FFF4E5;color:#D97706">💰 قيمة عالية — اتصل للتأكيد</span> ' : ''}${o.phone_cancelled ? `<span class="pill" style="background:var(--red-soft);color:var(--red)">⚠️ ${o.phone_cancelled} طلب ملغي سابقاً</span> ` : ''}${o.customer_blocked ? '<span class="pill" style="background:var(--ink);color:#fff">🚫 محظور</span>' : ''}${o.coupon_code ? ` <span class="pill" style="background:#F1ECFE;color:#8B5CF6">🏷️ ${esc(o.coupon_code)}</span>` : ''}${o.tradein ? ` <span class="pill" style="background:#E6F7EF;color:#15803D">🔄 تبديل ${esc(o.tradein.label)}${o.tradein.status === 'pending' ? ' — افحص عند التسليم' : ''}</span>` : ''}${o.source || o.utm ? ` <span class="pill" style="background:#EEF0F4;color:var(--ink-2)">📣 ${esc([SRC[o.source] || o.source, o.utm].filter(Boolean).join(' · '))}</span>` : ''}</div></td>
        <td>${esc(o.city)}</td>
        ${full ? `<td class="order-items">${(o.items || []).map((i) => `${esc(i.name)}${i.variant_label ? ` (${esc(i.variant_label)})` : ''} × ${i.qty}`).join('<br>')}</td>` : ''}
        <td class="num"><b>${fmt(o.total)}</b></td>
        <td class="num muted" style="white-space:nowrap">${esc(o.created_at.slice(0, 16))}</td>
        <td><select class="input sm" data-status="${o.id}" data-from="${o.status}" ${o.status === 'cancelled' ? 'disabled' : ''}>${Object.entries(ST).map(([k, l]) => `<option value="${k}" ${k === o.status ? 'selected' : ''}>${l}</option>`).join('')}</select></td>
        <td><button class="sm-btn" data-view-order="${o.id}">تفاصيل</button></td>
      </tr>`).join('')}</tbody></table>`;
  }

  const PAYN = { cash: 'نقداً (كاش)', zaincash: 'زين كاش', fib: 'FIB', fastpay: 'FastPay', qicard: 'كي كارد', transfer: 'تحويل بنكي' };

  /** Returned goods of a delivered order: back on the shelf, or damaged (the sale is undone, the stock stays as it is). */
  function returnDialog(id) {
    return new Promise((done) => {
      let answer = null;
      const close = modal(`↩️ إرجاع طلب مُسلّم #${Number(id)}`, `
        <p class="muted">الطلب انسلّم للزبون. شنو حالة القطع اللي رجعت؟</p>
        <label class="ret-opt"><input type="radio" name="rs" value="1" checked> <span><b>سليمة</b> — ترجع للمخزن وتنباع مرة ثانية</span></label>
        <label class="ret-opt"><input type="radio" name="rs" value="0"> <span><b>تالفة أو ما رجعت</b> — لا ترجع للمخزن</span></label>
        <div class="field"><label>سبب الإرجاع</label><input class="input" id="rsWhy" maxlength="200" placeholder="مثلاً: الزبون غيّر رأيه، عيب مصنعي…"></div>
        <p class="muted">رصيد المحفظة والكاش باك والكوبون يرجعون مثل أي إلغاء.</p>
        <div class="row-actions"><button class="sm-btn primary" id="rsOk" style="flex:1">تأكيد الإرجاع</button><button class="sm-btn" data-x>رجوع</button></div>`, (m, close) => {
        m.querySelector('#rsOk').onclick = () => {
          const restock = m.querySelector('[name=rs]:checked').value === '1'; const why = m.querySelector('#rsWhy').value.trim();
          answer = { restock, return_note: `↩️ ${restock ? 'إرجاع — رجعت للمخزن' : 'إرجاع — تالفة، ما رجعت للمخزن'}${why ? `: ${why}` : ''}` };
          close();
        };
      });
      // resolve when the modal goes away, whichever way it was closed
      const watch = setInterval(() => { if (!document.querySelector('#rsOk')) { clearInterval(watch); done(answer); } }, 150);
      void close;
    });
  }

  function bindOrderTable(c, reload) {
    c.querySelectorAll('[data-status]').forEach((sel) => sel.addEventListener('change', async () => {
      const body = { status: sel.value };
      if (sel.value === 'cancelled' && sel.dataset.from === 'delivered') {
        // a delivered order that comes back: ask whether the goods can be sold again, and why it came back
        const ans = await returnDialog(sel.dataset.status); if (!ans) { reload(); return; }
        Object.assign(body, ans);
      } else if (sel.value === 'cancelled' && !confirm('إلغاء الطلب سيُرجع المخزون ورصيد المحفظة. متابعة؟')) { reload(); return; }
      try { await api(`/admin/orders/${sel.dataset.status}`, { method: 'PUT', body }); toast('تم تحديث الحالة'); reload(); }
      catch (e) { toast(e.message); reload(); }
    }));
    c.querySelectorAll('[data-view-order]').forEach((b) => b.addEventListener('click', async () => {
      const o = (await api(`/admin/orders?id=${Number(b.dataset.viewOrder)}`)).items[0]; if (!o) return;
      modal(`طلب #${o.id} — ${ST[o.status]}`, `
        <table class="t">
          <tr><td>الزبون</td><td><b>${esc(o.customer_name)}</b></td></tr>
          <tr><td>الموبايل</td><td class="num"><a href="tel:${esc(o.phone)}">${esc(o.phone)}</a> · <a target="_blank" href="https://wa.me/${esc(String(o.phone).replace(/\D/g, '').replace(/^0/, '964'))}">واتساب</a></td></tr>
          <tr><td>العنوان</td><td>${esc(o.city)} — ${esc(o.address)}</td></tr>
          ${o.note ? `<tr><td>ملاحظة</td><td>${esc(o.note)}</td></tr>` : ''}
          <tr><td>الدفع</td><td>${o.channel === 'pos' ? `🏪 ${esc(PAYN[o.payment_method] || o.payment_method)}` : 'عند الاستلام'}</td></tr>
          ${o.admin_note ? `<tr><td>ملاحظة الإدارة</td><td style="white-space:pre-line">${esc(o.admin_note)}</td></tr>` : ''}
        </table>
        <div class="row-actions" style="margin-top:12px"><a class="sm-btn primary" target="_blank" rel="noopener" href="${printUrl('order', o.id, 'a4')}">🖨️ طباعة A4</a><a class="sm-btn" target="_blank" rel="noopener" href="${printUrl('order', o.id, '80')}">🧾 طباعة إيصال 80mm</a></div>
        <h3 style="margin:16px 0 8px">المنتجات</h3>
        <table class="t">${o.items.map((i) => `<tr><td><img src="${safeImg(i.image)}"></td><td>${esc(i.name)}${i.variant_label ? `<br><span class="muted">${esc(i.variant_label)}</span>` : ''}${i.sku ? `<br><span class="muted num">SKU ${esc(i.sku)}</span>` : ''}
          <form class="imei-row" data-imei="${i.id}"><input class="input sm num" name="imei" dir="ltr" maxlength="20" value="${esc(i.imei || '')}" placeholder="IMEI"><button class="sm-btn">حفظ IMEI</button></form></td><td class="num">${fmt(i.price)} × ${i.qty}</td><td class="num"><b>${fmt(i.price * i.qty)}</b></td></tr>`).join('')}</table>
        <p class="muted" style="font-size:12px">سجّل IMEI للموبايلات المباعة — يُستخدم لفحص الضمان ويظهر على الفاتورة.</p>
        <table class="t" style="margin-top:10px">
          <tr><td>المنتجات</td><td class="num">${fmt(o.subtotal)}</td></tr>
          <tr><td>التوصيل</td><td class="num">${fmt(o.delivery_fee)}</td></tr>
          ${o.bundle_discount ? `<tr><td>📦 خصم البكج</td><td class="num">-${fmt(o.bundle_discount)}</td></tr>` : ''}
          ${o.discount ? `<tr><td>كوبون ${esc(o.coupon_code)}</td><td class="num">-${fmt(o.discount)}</td></tr>` : ''}
          ${o.tradein ? `<tr><td>🔄 تبديل ${esc(o.tradein.label)} <span class="muted">(${esc(TI_ST[o.tradein.status] || o.tradein.status)})</span></td><td class="num">-${fmt(o.tradein_credit)}</td></tr>` : ''}
          ${o.wallet_used ? `<tr><td>من المحفظة</td><td class="num">-${fmt(o.wallet_used)}</td></tr>` : ''}
          <tr><td><b>المطلوب من الزبون</b></td><td class="num"><b>${fmt(o.total)} د.ع</b></td></tr>
        </table>`, (m) => {
        m.querySelectorAll('[data-imei]').forEach((f) => f.onsubmit = async (e) => {
          e.preventDefault();
          try { await api(`/admin/orders/${o.id}/items/${f.dataset.imei}/imei`, { method: 'PUT', body: { imei: f.imei.value.trim() } }); toast('تم حفظ IMEI'); }
          catch (err) { toast(err.message); }
        });
      });
    }));
  }

  async function orders() {
    const qs = new URLSearchParams(location.hash.split('?')[1] || '');
    const c = layout('orders', 'الطلبات', `
      <select class="input sm" id="fs"><option value="">كل الحالات</option>${Object.entries(ST).map(([k, l]) => `<option value="${k}" ${qs.get('status') === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <select class="input sm" id="fd"><option value="">كل الأيام</option><option value="today" ${qs.get('day') === 'today' ? 'selected' : ''}>طلبات اليوم</option></select>
      <input class="input" id="fq" placeholder="بحث بالاسم أو الرقم" value="${esc(qs.get('q') || '')}">`);
    const load = async () => {
      const p = new URLSearchParams({ status: $('#fs').value, day: $('#fd').value, q: $('#fq').value });
      const r = await api(`/admin/orders?${p}&${pg('orders')}`);
      c.innerHTML = `<div class="card panel">${ordersTable(r.items)}</div>`;
      bindOrderTable(c, load);
      pager(c, 'orders', r, load);
    };
    $('#fs').onchange = $('#fd').onchange = () => { PAGE.orders = 1; load(); };
    let deb; $('#fq').oninput = () => { clearTimeout(deb); deb = setTimeout(() => { PAGE.orders = 1; load(); }, 300); };
    load();
  }

  async function users() {
    const c = layout('users', 'الزبائن', '<input class="input" id="uq" placeholder="بحث بالاسم أو الرقم">');
    const load = async () => {
      const ur = await api(`/admin/users?q=${encodeURIComponent($('#uq').value)}&${pg('users')}`);
      const list = ur.items;
      setTimeout(() => pager(c, 'users', ur, load), 0);
      c.innerHTML = `<div class="card panel"><table class="t"><thead><tr><th>#</th><th>الاسم</th><th>الموبايل</th><th>الطلبات</th><th>المحفظة (د.ع)</th><th>كود الدعوة</th><th>الحظر</th><th>تاريخ التسجيل</th></tr></thead><tbody>
        ${list.map((u) => `<tr><td class="num">${u.id}</td><td><b>${esc(u.name)}</b>${u.role !== 'customer' ? ` <span class="pill">${esc(ROLES[u.role] || u.role)}</span>` : ''}</td><td class="num"><a href="tel:${esc(u.phone)}">${esc(u.phone)}</a></td><td class="num">${u.orders}${u.cancelled ? `<br><span style="color:var(--red);font-size:12px">${u.cancelled} ملغي</span>` : ''}</td>
          <td><div class="row-actions"><input class="input sm num" style="width:110px;height:36px" type="number" min="0" value="${u.wallet}" data-wallet="${u.id}"><button class="sm-btn primary" data-save-wallet="${u.id}">حفظ</button></div></td>
          <td class="num">${esc(u.referral_code)}</td>
          <td>${u.blocked ? `<span class="st cancelled" title="${esc(u.block_reason || '')}">محظور</span><br><button class="sm-btn" data-unblock="${u.id}" style="margin-top:4px">فك الحظر</button>` : `<button class="sm-btn danger" data-block="${u.id}">حظر</button>`}</td>
          <td class="num muted">${esc(u.created_at.slice(0, 10))}</td></tr>`).join('')}</tbody></table></div>`;
      c.querySelectorAll('[data-save-wallet]').forEach((b) => b.onclick = async () => {
        try { await api(`/admin/users/${b.dataset.saveWallet}`, { method: 'PUT', body: { wallet: c.querySelector(`[data-wallet="${b.dataset.saveWallet}"]`).value } }); toast('تم الحفظ'); } catch (e) { toast(e.message); }
      });
      c.querySelectorAll('[data-block]').forEach((b) => b.onclick = async () => {
        const reason = prompt('سبب الحظر (مثلاً: رفض الاستلام 3 مرات). المحظور لا يستطيع إرسال طلبات:');
        if (reason === null) return;
        try { await api(`/admin/users/${b.dataset.block}`, { method: 'PUT', body: { blocked: true, block_reason: reason } }); toast('تم الحظر'); load(); } catch (e) { toast(e.message); }
      });
      c.querySelectorAll('[data-unblock]').forEach((b) => b.onclick = async () => {
        try { await api(`/admin/users/${b.dataset.unblock}`, { method: 'PUT', body: { blocked: false } }); toast('تم فك الحظر'); load(); } catch (e) { toast(e.message); }
      });
    };
    let deb; $('#uq').oninput = () => { clearTimeout(deb); deb = setTimeout(load, 300); };
    load();
  }

  async function carts() {
    const c = layout('carts', 'السلات المتروكة');
    const cr = await api(`/admin/carts?${pg('carts')}`);
    const list = cr.items;
    setTimeout(() => pager(c, 'carts', cr, carts), 0);
    const age = (h) => (h < 1 ? `${Math.max(1, Math.round(h * 60))} دقيقة` : h < 48 ? `${Math.round(h)} ساعة` : `${Math.round(h / 24)} يوم`);
    const total = list.reduce((a, x) => a + x.value, 0);
    c.innerHTML = `<div class="kpis"><div class="card kpi"><div class="lbl">سلات متروكة</div><div class="val num">${list.length}</div></div>
      <div class="card kpi"><div class="lbl">قيمتها</div><div class="val num">${fmt(total)} <small>د.ع</small></div></div></div>
      <div class="card panel" style="background:#FFFBF7;border:2px solid #FBE2D3">💡 زبائن أضافوا منتجات ولم يكملوا الطلب. رسالة واتساب لطيفة بعد ساعة إلى يوم ترجع جزء كبير منهم.</div>
      <div class="card panel">${list.length ? `<table class="t"><thead><tr><th>الزبون</th><th>المنتجات</th><th>القيمة</th><th>منذ</th><th></th></tr></thead><tbody>
      ${list.map((x) => {
        const names = x.items.filter((i) => i.available).map((i) => `${i.name_ku}${i.variant_label ? ` (${i.variant_label})` : ''}`);
        const msg = `مرحبا ${x.name} 👋\nلاحظنا تركت بالسلة: ${names.join('، ')}.\nإذا عندك أي سؤال نحن بالخدمة، وتقدر تكمل طلبك من هنا: ${location.origin}${storeUrl('cart')}`;
        const wa = `https://wa.me/${String(x.phone).replace(/\D/g, '').replace(/^0/, '964')}?text=${encodeURIComponent(msg)}`;
        return `<tr><td><b>${esc(x.name)}</b><br><a class="num muted" href="tel:${esc(x.phone)}">${esc(x.phone)}</a></td>
          <td class="order-items">${x.items.map((i) => i.available ? `${esc(i.name_ku)}${i.variant_label ? ` (${esc(i.variant_label)})` : ''} × ${i.qty}` : '<s>منتج محذوف</s>').join('<br>')}</td>
          <td class="num"><b>${fmt(x.value)}</b></td><td class="muted">${age(x.hours)}</td>
          <td><a class="sm-btn primary" style="background:#25D366" target="_blank" rel="noopener" href="${esc(wa)}" data-remind="${x.user_id}">واتساب</a>${x.reminded_at ? `<div class="muted" style="font-size:11px;margin-top:4px">ذُكّر ${esc(x.reminded_at.slice(0, 16))}</div>` : ''}</td></tr>`;
      }).join('')}</tbody></table>` : '<p class="muted">لا توجد سلات متروكة 👌</p>'}</div>`;
    c.querySelectorAll('[data-remind]').forEach((a) => a.addEventListener('click', () => { api(`/admin/carts/${a.dataset.remind}/reminded`, { method: 'POST' }).catch(() => {}); }));
  }

  Object.assign(ADM, { ordersTable, bindOrderTable, orders, users, carts });
})();
