/* Admin catalog & content: categories, banners, coupons, expenses/profit, FAQs, and customer reviews. */
(() => {
  'use strict';
  const ADM = window.ADM;
  const { $, esc, fmt, pg, pager, safeImg, storeUrl, state, api, toast, layout, modal, imgField, bindUploads, langFields, bindLangTabs } = ADM;

  async function categories() {
    const c = layout('categories', 'الأقسام', '<button class="btn btn-primary" id="addC">+ قسم جديد</button>');
    const load = async () => {
      state.catsCache = await api('/admin/categories');
      const tops = state.catsCache.filter((x) => !x.parent_id);
      c.innerHTML = `<div class="card panel"><table class="t"><thead><tr><th></th><th>کوردی</th><th>عربي</th><th>English</th><th>الترتيب</th><th></th></tr></thead><tbody>
        ${tops.map((t) => [t, ...state.catsCache.filter((s) => s.parent_id === t.id)].map((x) => `<tr>
          <td>${x.parent_id ? '' : `<img src="${safeImg(x.image)}">`}</td>
          <td>${x.parent_id ? '<span class="muted">└ </span>' : '<b>'}${esc(x.name_ku)}${x.parent_id ? '' : '</b>'}</td>
          <td>${esc(x.name_ar || '')}</td><td>${esc(x.name_en || '')}</td><td class="num">${x.sort}</td>
          <td><div class="row-actions"><button class="sm-btn" data-edit="${x.id}">تعديل</button><button class="sm-btn danger" data-del="${x.id}">حذف</button></div></td>
        </tr>`).join('')).join('')}</tbody></table></div>`;
      c.querySelectorAll('[data-edit]').forEach((b) => b.onclick = () => catForm(state.catsCache.find((x) => x.id === Number(b.dataset.edit)), load));
      c.querySelectorAll('[data-del]').forEach((b) => b.onclick = async () => {
        if (!confirm('حذف القسم؟ (الأقسام الفرعية ستُحذف أيضاً، والمنتجات ستبقى بدون قسم)')) return;
        await api(`/admin/categories/${b.dataset.del}`, { method: 'DELETE' }); toast('تم الحذف'); load();
      });
    };
    $('#addC').onclick = () => catForm(null, load);
    load();
  }
  function catForm(cat, done) {
    const isNew = !cat; cat = cat || { sort: 0 };
    modal(isNew ? 'قسم جديد' : 'تعديل القسم', `<form id="cf"><div class="fgrid">
      <div class="field"><label>الاسم کوردی *</label><input class="input" name="name_ku" value="${esc(cat.name_ku || '')}" required></div>
      <div class="field"><label>الاسم عربي</label><input class="input" name="name_ar" value="${esc(cat.name_ar || '')}"></div>
      <div class="field"><label>English</label><input class="input" name="name_en" value="${esc(cat.name_en || '')}"></div>
      <div class="field"><label>الترتيب</label><input class="input num" type="number" name="sort" value="${cat.sort}"></div>
      <div class="field full"><label>قسم رئيسي (اتركه فارغاً إذا كان هذا قسماً رئيسياً)</label><select class="input" name="parent_id"><option value="">— قسم رئيسي —</option>${state.catsCache.filter((x) => !x.parent_id && x.id !== cat.id).map((x) => `<option value="${x.id}" ${x.id === cat.parent_id ? 'selected' : ''}>${esc(x.name_ku)}</option>`).join('')}</select></div>
      ${imgField('image', cat.image)}
    </div><button class="btn btn-primary btn-block">حفظ</button></form>`, (m, close) => {
      bindUploads(m);
      m.querySelector('#cf').onsubmit = async (e) => {
        e.preventDefault();
        try { await api(isNew ? '/admin/categories' : `/admin/categories/${cat.id}`, { method: isNew ? 'POST' : 'PUT', body: Object.fromEntries(new FormData(e.target)) }); toast('تم الحفظ'); close(); done(); }
        catch (err) { toast(err.message); }
      };
    });
  }

  async function banners() {
    const c = layout('banners', 'البانرات', '<button class="btn btn-primary" id="addB">+ بانر جديد</button>');
    const load = async () => {
      const list = await api('/admin/banners');
      c.innerHTML = `<div class="card panel"><table class="t"><thead><tr><th></th><th>العنوان</th><th>الرابط</th><th>الترتيب</th><th>الحالة</th><th></th></tr></thead><tbody>
        ${list.map((b) => `<tr><td><img src="${safeImg(b.image)}" style="width:120px;height:48px"></td><td><b>${esc(b.title_ku || '')}</b><br><span class="muted">${esc(b.title_ar || '')}</span></td><td class="num muted">${esc(b.link || '')}</td><td class="num">${b.sort}</td>
          <td>${b.active ? '<span class="st delivered">ظاهر</span>' : '<span class="st cancelled">مخفي</span>'}</td>
          <td><div class="row-actions"><button class="sm-btn" data-edit="${b.id}">تعديل</button><button class="sm-btn danger" data-del="${b.id}">حذف</button></div></td></tr>`).join('')}</tbody></table></div>`;
      c.querySelectorAll('[data-edit]').forEach((x) => x.onclick = () => bannerForm(list.find((b) => b.id === Number(x.dataset.edit)), load));
      c.querySelectorAll('[data-del]').forEach((x) => x.onclick = async () => { if (!confirm('حذف البانر؟')) return; await api(`/admin/banners/${x.dataset.del}`, { method: 'DELETE' }); load(); });
    };
    $('#addB').onclick = () => bannerForm(null, load);
    load();
  }
  function bannerForm(b, done) {
    const isNew = !b; b = b || { active: 1, sort: 0 };
    modal(isNew ? 'بانر جديد' : 'تعديل البانر', `<form id="bf"><div class="fgrid">
      ${imgField('image', b.image, 'صورة البانر (يفضل 900×360)')}
      ${langFields('tag', b, 'الوسم الصغير (مثل: جديد)')}
      ${langFields('title', b, 'العنوان')}
      ${langFields('subtitle', b, 'العنوان الفرعي')}
      <div class="field"><label>الرابط عند الضغط</label><input class="input num" name="link" value="${esc(b.link || '')}" placeholder="/category/1" style="text-align:start"></div>
      <div class="field"><label>الترتيب</label><input class="input num" type="number" name="sort" value="${b.sort}"></div>
    </div><div class="toggles"><label><input type="checkbox" name="active" ${b.active ? 'checked' : ''}> ظاهر</label></div>
    <button class="btn btn-primary btn-block">حفظ</button></form>`, (m, close) => {
      bindUploads(m); bindLangTabs(m);
      m.querySelector('#bf').onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target); const body = Object.fromEntries(fd); body.active = fd.has('active');
        try { await api(isNew ? '/admin/banners' : `/admin/banners/${b.id}`, { method: isNew ? 'POST' : 'PUT', body }); toast('تم الحفظ'); close(); done(); }
        catch (err) { toast(err.message); }
      };
    });
  }

  async function coupons() {
    const c = layout('coupons', 'الكوبونات وأكواد المؤثرين', '<button class="btn btn-primary" id="addCp">+ كوبون جديد</button>');
    const load = async () => {
      const list = await api('/admin/coupons');
      const origin = location.origin;
      c.innerHTML = `<div class="card panel" style="background:#FFFBF7;border:2px solid #FBE2D3"><b>💡 فكرة:</b> أعطِ كل مؤثر كوداً باسمه (مثل ALI10) ورابطاً خاصاً
        <code class="num">${esc(origin + storeUrl())}?src=ali</code> — وتشوف هنا كم طلب ومبيعات جاب كل واحد، فتدفع للي يبيع فعلاً.</div>
        <div class="card panel">${list.length ? `<table class="t"><thead><tr><th>الكود</th><th>لمن</th><th>الخصم</th><th>الشروط</th><th>الاستخدام</th><th>طلبات</th><th>مبيعات مُسلّمة</th><th>خصم مُعطى</th><th>الحالة</th><th></th></tr></thead><tbody>
        ${list.map((x) => `<tr>
          <td class="num"><b>${esc(x.code)}</b></td><td>${esc(x.owner || '—')}</td>
          <td class="num">${x.type === 'percent' ? `${x.value}%${x.max_discount ? `<br><span class="muted">حد ${fmt(x.max_discount)}</span>` : ''}` : `${fmt(x.value)} د.ع`}</td>
          <td class="muted" style="font-size:12px">${x.min_order ? `طلب ≥ ${fmt(x.min_order)}<br>` : ''}${x.once_per_customer ? 'مرة لكل زبون' : 'متكرر'}${x.expires_at ? `<br>ينتهي ${esc(x.expires_at.slice(0, 10))}` : ''}</td>
          <td class="num">${x.uses}${x.max_uses ? ` / ${x.max_uses}` : ''}</td>
          <td class="num"><b>${x.orders}</b></td><td class="num"><b>${fmt(x.revenue)}</b></td><td class="num muted">${fmt(x.discount_given)}</td>
          <td>${x.active ? '<span class="st delivered">فعّال</span>' : '<span class="st cancelled">موقوف</span>'}</td>
          <td><div class="row-actions"><button class="sm-btn" data-edit="${x.id}">تعديل</button><button class="sm-btn danger" data-del="${x.id}">حذف</button></div></td></tr>`).join('')}
        </tbody></table>` : '<p class="muted">لا توجد كوبونات بعد</p>'}</div>`;
      c.querySelectorAll('[data-edit]').forEach((b) => b.onclick = () => couponForm(list.find((x) => x.id === Number(b.dataset.edit)), load));
      c.querySelectorAll('[data-del]').forEach((b) => b.onclick = async () => { if (!confirm('حذف الكوبون؟ (الطلبات السابقة تبقى)')) return; await api(`/admin/coupons/${b.dataset.del}`, { method: 'DELETE' }); load(); });
    };
    $('#addCp').onclick = () => couponForm(null, load);
    load();
  }
  async function couponForm(cp, done) {
    if (!state.catsCache.length) state.catsCache = await api('/admin/categories').catch(() => []);
    const isNew = !cp; cp = cp || { type: 'percent', value: 10, once_per_customer: 1, active: 1, min_order: 0 };
    modal(isNew ? 'كوبون جديد' : 'تعديل الكوبون', `<form id="cpf"><div class="fgrid">
      <div class="field"><label>الكود (حروف إنجليزية وأرقام) *</label><input class="input num" dir="ltr" name="code" value="${esc(cp.code || '')}" required pattern="[A-Za-z0-9_-]{3,30}" style="text-transform:uppercase" placeholder="ALI10"></div>
      <div class="field"><label>لمن؟ (اسم المؤثر أو الحملة)</label><input class="input" name="owner" value="${esc(cp.owner || '')}" placeholder="علي — تيك توك"></div>
      <div class="field"><label>نوع الخصم</label><select class="input" name="type"><option value="percent" ${cp.type === 'percent' ? 'selected' : ''}>نسبة %</option><option value="fixed" ${cp.type === 'fixed' ? 'selected' : ''}>مبلغ ثابت (د.ع)</option></select></div>
      <div class="field"><label>قيمة الخصم *</label><input class="input num" type="number" min="1" name="value" value="${cp.value ?? ''}" required></div>
      <div class="field"><label>أقصى خصم (د.ع) — للنسبة فقط</label><input class="input num" type="number" min="0" name="max_discount" value="${cp.max_discount ?? ''}" placeholder="بلا حد"></div>
      <div class="field"><label>أقل مبلغ طلب (د.ع)</label><input class="input num" type="number" min="0" name="min_order" value="${cp.min_order ?? 0}"></div>
      <div class="field"><label>عدد الاستخدامات الكلي</label><input class="input num" type="number" min="1" name="max_uses" value="${cp.max_uses ?? ''}" placeholder="بلا حد"></div>
      <div class="field"><label>تاريخ الانتهاء</label><input class="input" type="date" name="expires_at" value="${esc((cp.expires_at || '').slice(0, 10))}"></div>
    </div><div class="toggles">
      <label><input type="checkbox" name="once_per_customer" ${cp.once_per_customer ? 'checked' : ''}> مرة واحدة لكل زبون</label>
      <label><input type="checkbox" name="first_order_only" ${cp.first_order_only ? 'checked' : ''}> لأول طلب فقط</label>
      <label><input type="checkbox" name="exclude_used" ${cp.exclude_used ? 'checked' : ''}> لا يشمل الموبايلات المستعملة</label>
      <label><input type="checkbox" name="active" ${cp.active ? 'checked' : ''}> فعّال</label>
    </div>
    <div class="field full"><label>يشمل فقط هذه الأقسام (اتركها فارغة لكل المنتجات)</label><div class="toggles" id="cpCats">${(state.catsCache || []).filter((x) => !x.parent_id).map((x) => `<label><input type="checkbox" data-cpcat="${x.id}" ${(cp.category_ids || []).includes(x.id) ? 'checked' : ''}> ${esc(x.name_ku)}</label>`).join('')}</div></div><button class="btn btn-primary btn-block">حفظ</button></form>`, (m, close) => {
      m.querySelector('#cpf').onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target); const body = Object.fromEntries(fd);
        body.once_per_customer = fd.has('once_per_customer'); body.active = fd.has('active');
        body.first_order_only = fd.has('first_order_only'); body.exclude_used = fd.has('exclude_used');
        body.category_ids = [...m.querySelectorAll('[data-cpcat]:checked')].map((x) => Number(x.dataset.cpcat));
        if (body.expires_at) body.expires_at = `${body.expires_at}T23:59:59`;
        try { await api(isNew ? '/admin/coupons' : `/admin/coupons/${cp.id}`, { method: isNew ? 'POST' : 'PUT', body }); toast('تم الحفظ'); close(); done(); }
        catch (err) { toast(err.message); }
      };
    });
  }

  const EXP_CATS = { rent: 'إيجار', salaries: 'رواتب', ads: 'إعلانات', delivery: 'توصيل', utilities: 'كهرباء وإنترنت', stock_purchase: 'شراء بضاعة', other: 'أخرى' };
  async function expenses() {
    const month = (location.hash.split('?m=')[1] || new Date().toISOString().slice(0, 7)).slice(0, 7);
    const c = layout('expenses', 'المصاريف والأرباح', `<input class="input" type="month" id="em" value="${esc(month)}" style="min-width:160px"><button class="btn btn-primary" id="addEx">+ مصروف</button>`);
    const [list, profit] = await Promise.all([api(`/admin/expenses?month=${month}`), api('/admin/profit?months=6')]);
    const cur = profit.find((x) => x.month === month) || profit[0];
    c.innerHTML = `<div class="kpis">
        <div class="card kpi"><div class="lbl">مبيعات المنتجات (مُسلّمة)</div><div class="val num">${fmt(cur.sales)} <small>د.ع</small></div></div>
        <div class="card kpi"><div class="lbl">سعر شراء البضاعة</div><div class="val num">${fmt(cur.cogs)} <small>د.ع</small></div></div>
        <div class="card kpi"><div class="lbl">المصاريف</div><div class="val num">${fmt(cur.expenses)} <small>د.ع</small></div></div>
        <div class="card kpi"><div class="lbl">صافي الربح</div><div class="val num" style="color:${cur.net >= 0 ? 'var(--green)' : 'var(--red)'}">${fmt(cur.net)} <small>د.ع</small></div></div></div>
      ${cur.missing_cost ? `<div class="card panel warn-box">⚠️ ${cur.missing_cost} قطعة مباعة هذا الشهر بدون «سعر شراء» — الربح الحقيقي أقل من الظاهر. أضف سعر الشراء بالمنتجات.</div>` : ''}
      <div class="two"><div class="card panel"><h3>مصاريف ${esc(month)}</h3>${list.length ? `<table class="t"><thead><tr><th>التاريخ</th><th>النوع</th><th>المبلغ</th><th>ملاحظة</th><th></th></tr></thead>
        ${list.map((x) => `<tr><td class="num">${esc(x.date)}</td><td>${esc(EXP_CATS[x.category] || x.category)}</td><td class="num"><b>${fmt(x.amount)}</b></td><td class="muted">${esc(x.note || '')}</td><td><button class="sm-btn danger" data-del="${x.id}">×</button></td></tr>`).join('')}</table>` : '<p class="muted">لا توجد مصاريف لهذا الشهر</p>'}</div>
      <div class="card panel"><h3>آخر 6 أشهر</h3><table class="t"><thead><tr><th>الشهر</th><th>طلبات</th><th>مبيعات</th><th>صافي</th></tr></thead>
        ${profit.map((x) => `<tr><td class="num"><a href="#/expenses?m=${x.month}">${x.month}</a></td><td class="num">${x.orders}</td><td class="num">${fmt(x.sales)}</td><td class="num" style="color:${x.net >= 0 ? 'var(--green)' : 'var(--red)'};font-weight:800">${fmt(x.net)}</td></tr>`).join('')}</table>
        <p class="muted" style="font-size:12px">صافي الربح = مبيعات المنتجات − سعر الشراء − رصيد المحفظة المستخدم − المصاريف. أجور التوصيل غير محسوبة (تروح لشركة التوصيل).</p></div></div>`;
    $('#em').onchange = () => { location.hash = `#/expenses?m=${$('#em').value}`; };
    c.insertAdjacentHTML('beforeend', `<div class="card panel"><h3>📅 الأرباح لفترة محددة</h3><form class="toolbar" id="prf"><label>من <input class="input" type="date" name="from" required></label><label>إلى <input class="input" type="date" name="to" required></label><button class="sm-btn primary">احسب</button></form><div id="prOut"></div></div>`);
    $('#prf').onsubmit = async (e) => {
      e.preventDefault();
      try {
        const [x] = await api(`/admin/profit?${new URLSearchParams({ from: e.target.from.value, to: e.target.to.value })}`);
        $('#prOut').innerHTML = `<table class="t" style="margin-top:10px"><tr><td>الفترة</td><td class="num">${esc(x.month)}</td></tr><tr><td>طلبات</td><td class="num">${x.orders}</td></tr><tr><td>مبيعات المنتجات (مُسلّمة)</td><td class="num">${fmt(x.sales)}</td></tr><tr><td>سعر شراء البضاعة</td><td class="num">${fmt(x.cogs)}</td></tr><tr><td>المصاريف</td><td class="num">${fmt(x.expenses)}</td></tr><tr><td><b>صافي الربح</b></td><td class="num" style="color:${x.net >= 0 ? 'var(--green)' : 'var(--red)'}"><b>${fmt(x.net)}</b> د.ع</td></tr></table>`;
      } catch (err) { toast(err.message); }
    };
    c.querySelectorAll('[data-del]').forEach((b) => b.onclick = async () => { if (!confirm('حذف المصروف؟')) return; await api(`/admin/expenses/${b.dataset.del}`, { method: 'DELETE' }); expenses(); });
    $('#addEx').onclick = () => modal('مصروف جديد', `<form id="exf"><div class="fgrid">
        <div class="field"><label>التاريخ</label><input class="input" type="date" name="date" value="${new Date().toISOString().slice(0, 10)}"></div>
        <div class="field"><label>النوع</label><select class="input" name="category">${Object.entries(EXP_CATS).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></div>
        <div class="field"><label>المبلغ (د.ع) *</label><input class="input num" type="number" min="1" name="amount" required></div>
        <div class="field"><label>ملاحظة</label><input class="input" name="note"></div></div><button class="btn btn-primary btn-block">حفظ</button></form>`, (m, close) => {
      m.querySelector('#exf').onsubmit = async (e) => { e.preventDefault(); try { await api('/admin/expenses', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) }); close(); expenses(); } catch (err) { toast(err.message); } };
    });
  }

  async function faqs() {
    const c = layout('faqs', 'الأسئلة الشائعة', '<button class="btn btn-primary" id="addF">+ سؤال</button>');
    const load = async () => {
      const list = await api('/admin/faqs');
      c.innerHTML = `<div class="card panel">${list.length ? `<table class="t"><thead><tr><th>السؤال</th><th>الجواب</th><th>الترتيب</th><th></th></tr></thead>${list.map((f) => `<tr>
        <td><b>${esc(f.q_ku)}</b><br><span class="muted">${esc(f.q_ar || '')}</span></td><td class="muted" style="max-width:380px">${esc(f.a_ku)}</td><td class="num">${f.sort}</td>
        <td><div class="row-actions"><button class="sm-btn" data-edit="${f.id}">تعديل</button><button class="sm-btn danger" data-del="${f.id}">حذف</button></div></td></tr>`).join('')}</table>` : '<p class="muted">لا توجد أسئلة</p>'}</div>`;
      c.querySelectorAll('[data-edit]').forEach((b) => b.onclick = () => faqForm(list.find((f) => f.id === Number(b.dataset.edit)), load));
      c.querySelectorAll('[data-del]').forEach((b) => b.onclick = async () => { if (!confirm('حذف السؤال؟')) return; await api(`/admin/faqs/${b.dataset.del}`, { method: 'DELETE' }); load(); });
    };
    $('#addF').onclick = () => faqForm(null, load);
    load();
  }
  function faqForm(f, done) {
    const isNew = !f; f = f || { sort: 0, active: 1 };
    modal(isNew ? 'سؤال جديد' : 'تعديل السؤال', `<form id="ff"><div class="fgrid">${langFields('q', f, 'السؤال *')}${langFields('a', f, 'الجواب *', true)}
      <div class="field"><label>الترتيب</label><input class="input num" type="number" name="sort" value="${f.sort}"></div></div>
      <div class="toggles"><label><input type="checkbox" name="active" ${f.active ? 'checked' : ''}> ظاهر</label></div><button class="btn btn-primary btn-block">حفظ</button></form>`, (m, close) => {
      bindLangTabs(m);
      m.querySelector('[name=q_ku]').required = true; m.querySelector('[name=a_ku]').required = true;
      m.querySelector('#ff').onsubmit = async (e) => {
        e.preventDefault(); const fd = new FormData(e.target); const body = Object.fromEntries(fd); body.active = fd.has('active');
        try { await api(isNew ? '/admin/faqs' : `/admin/faqs/${f.id}`, { method: isNew ? 'POST' : 'PUT', body }); close(); done(); } catch (err) { toast(err.message); }
      };
    });
  }

  async function reviews() {
    const c = layout('reviews', '⭐ تقييمات الزبائن');
    const st = new URLSearchParams(location.hash.split('?')[1] || '').get('s') || 'pending';
    const REV_ST = { pending: '⏳ تنتظر موافقتك', approved: '✅ منشورة', hidden: '🙈 مخفية' };
    const rv = await api(`/admin/reviews?status=${st}&${pg('reviews_' + st)}`);
    const { list, counts } = rv;
    setTimeout(() => pager(c, 'reviews_' + st, rv, reviews), 0);
    const stars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);
    c.innerHTML = `<div class="card panel"><p class="muted" style="margin-top:0">تقييمات المشترين الحقيقيين تنشر مباشرة وعليها علامة «اشترى من عدنا». لا تخفي التقييم السلبي إذا جان حقيقي — رد عليه بأدب وحل المشكلة، هذا يبني ثقة أكثر من التقييمات الكاملة.</p>
      <div class="tabs-row">${Object.entries(REV_ST).map(([k, l]) => `<a class="sm-btn ${k === st ? 'primary' : ''}" href="#/reviews?s=${k}">${l} (${counts[k] || 0})</a>`).join(' ')}</div></div>
      ${list.length ? list.map((r) => `<div class="card panel rv-adm" data-id="${r.id}">
        <div style="display:flex;gap:12px;align-items:center"><img src="${safeImg(r.product_image)}" style="width:48px;height:48px;object-fit:contain;border-radius:10px;background:#F4F5F8">
          <div style="flex:1"><b>${esc(r.product_name)}</b><div><span style="color:#F5A524;font-size:18px">${stars(r.rating)}</span> · ${esc(r.name || '')} ${r.city ? `· ${esc(r.city)}` : ''} · <span class="num muted">${esc(r.phone || '')}</span> ${r.verified ? '<span class="pill" style="background:#E7F7EE;color:#1F9D55">✔ اشترى من عدنا</span>' : '<span class="pill">غير مشتري</span>'}</div>
          <div class="muted num">${esc(r.created_at)}</div></div></div>
        ${r.comment ? `<p style="white-space:pre-wrap">${esc(r.comment)}</p>` : ''}
        ${r.photos.length ? `<div style="display:flex;gap:8px;flex-wrap:wrap">${r.photos.map((u) => `<a href="${safeImg(u)}" target="_blank"><img src="${safeImg(u)}" style="width:90px;height:90px;object-fit:cover;border-radius:10px"></a>`).join('')}</div>` : ''}
        <div class="field" style="margin-top:10px"><label>رد المتجر (يظهر تحت التقييم)</label><textarea class="input" data-reply rows="2">${esc(r.reply || '')}</textarea></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          ${r.status !== 'approved' ? '<button class="sm-btn primary" data-st="approved">✅ نشر</button>' : ''}
          ${r.status !== 'hidden' ? '<button class="sm-btn" data-st="hidden">🙈 إخفاء</button>' : ''}
          <button class="sm-btn" data-save>💬 حفظ الرد</button>
          <button class="sm-btn danger" data-del>🗑 حذف</button></div></div>`).join('') : '<div class="card panel muted">ما أكو تقييمات هنا</div>'}`;
    c.onclick = async (e) => {
      const card = e.target.closest('[data-id]'); if (!card) return;
      const id = card.dataset.id;
      const reply = card.querySelector('[data-reply]').value;
      try {
        if (e.target.closest('[data-st]')) await api(`/admin/reviews/${id}`, { method: 'PATCH', body: { status: e.target.closest('[data-st]').dataset.st, reply } });
        else if (e.target.closest('[data-save]')) { await api(`/admin/reviews/${id}`, { method: 'PATCH', body: { reply } }); toast('تم حفظ الرد'); return; }
        else if (e.target.closest('[data-del]')) { if (!confirm('حذف التقييم نهائياً؟')) return; await api(`/admin/reviews/${id}`, { method: 'DELETE' }); }
        else return;
        reviews();
      } catch (err) { toast(err.message); }
    };
  }

  Object.assign(ADM, { categories, banners, coupons, expenses, faqs, reviews });
})();
