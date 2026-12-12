/* Admin core: DOM/API/upload helpers, constants, auth/2FA, layout shell, modals, and shared ADM namespace. */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const root = $('#root');
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n) => Number(n || 0).toLocaleString('en-US');

  const PAGE = {};
  const pg = (k) => `page=${PAGE[k] || 1}`;
  function pager(c, k, r, reload) {
    if (!r || !r.pages || r.pages <= 1) return;
    const cur = r.page;
    c.insertAdjacentHTML('beforeend', `<div class="pager"><button class="sm-btn" data-pg="${cur - 1}" ${cur <= 1 ? 'disabled' : ''}>‹ السابق</button><span class="muted num">${cur} / ${r.pages} · ${fmt(r.total)}</span><button class="sm-btn" data-pg="${cur + 1}" ${cur >= r.pages ? 'disabled' : ''}>التالي ›</button></div>`);
    c.querySelectorAll('.pager [data-pg]').forEach((b) => b.onclick = () => { PAGE[k] = Number(b.dataset.pg); reload(); window.scrollTo(0, 0); });
  }

  const fmtBytes = (b) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.ceil((b || 0) / 1024)} KB`);
  const BASE = (document.querySelector('meta[name="rp-base"]') || {}).content || '/';
  const abs = (u) => (/^\/(uploads|img)\//.test(u) ? BASE + u.slice(1) : u);
  const safeImg = (u) => esc(abs(/^(https?:\/\/|\/)/i.test(String(u || '')) ? u : '/img/placeholder.svg'));
  const cookie = (n) => { const m = document.cookie.match(new RegExp(`(?:^|; )${n}=([^;]*)`)); return m ? decodeURIComponent(m[1]) : ''; };
  const storeUrl = (r = '') => `${BASE}${window.ADMIN_LANG === 'ar' || window.ADMIN_LANG === 'en' ? window.ADMIN_LANG : 'ku'}/${r}`;
  const printUrl = (kind, id, size) => `${BASE}print/${kind}/${id}?size=${size}&lang=${window.ADMIN_LANG || 'ar'}`;
  try { localStorage.removeItem('token'); } catch { /* older versions kept a token here */ }

  const TI_ST = { pending: 'بانتظار الفحص', accepted: 'مقبول', adjusted: 'تم تعديل السعر', rejected: 'مرفوض (الزبون احتفظ بجهازه)', cancelled: 'ملغي' };
  const TI_Q = {
    screen: ['الشاشة', { perfect: 'سليمة', scratches: 'خدوش خفيفة', cracked: 'مكسورة' }],
    body: ['الهيكل', { perfect: 'مثل الجديد', scratches: 'خدوش', damaged: 'ضربات/ظهر مكسور' }],
    battery: ['البطارية', { good: '85%+', ok: '80–84%', weak: 'أقل من 80%' }],
    works: ['يشتغل كله؟', { yes: 'نعم', no: 'بيه عطل' }],
    box: ['الكرتونة والشاحن', { yes: 'موجود', no: 'غير موجود' }],
  };
  const ROLES = { admin: 'المالك (كل الصلاحيات)', manager: 'مدير', orders: 'موظف طلبات', products: 'موظف منتجات ومخزن', technician: 'فني تصليح', seller: 'بائع (يبيع بالمحل ويضيف منتجات)' };
  const SRC = { tiktok: 'TikTok', instagram: 'Instagram', facebook: 'Facebook', snapchat: 'Snapchat', friend: 'صديق', influencer: 'مؤثر', google: 'Google', store: 'من المحل', other: 'غير ذلك', unknown: 'لم يُحدد' };
  const ST = { pending: 'قيد الانتظار', preparing: 'قيد التجهيز', shipping: 'في الطريق', delivered: 'تم التوصيل', cancelled: 'ملغي' };
  const ERR = {
    not_your_product: 'تكدر تعدّل بس المنتجات اللي أنت ضفتها', cart_empty: 'ضيف منتج واحد على الأقل',
    repair_closed: 'التصليح مُسلَّم ولا يمكن تغيير حالته', tradein_model: 'الموديل غير متوفر', coupon_exists: 'هذا الكود موجود مسبقاً',
    usd_price_too_high: 'سعر الدولار غير منطقي (أكثر من 50,000$) — تأكد أنك كتبته بالدولار وليس بالدينار', usd_rate_missing: 'حدد سعر صرف الدولار من الإعدادات أولاً',
    invalid_city: 'مدينة غير موجودة في قائمة التوصيل', wrong_2fa_code: 'رمز التحقق غير صحيح', login_expired: 'انتهت المهلة، سجّل الدخول من جديد',
    already_enabled: 'التحقق بخطوتين مفعّل مسبقاً', wrong_credentials: 'الرقم أو كلمة المرور خطأ', forbidden: 'هذا الحساب ليس مديراً',
    invalid_input: 'يرجى ملء الحقول المطلوبة', too_many_attempts: 'محاولات كثيرة، حاول لاحقاً', order_cancelled: 'لا يمكن تغيير طلب ملغي',
    cannot_demote_self: 'لا يمكنك إزالة صلاحيتك', file_too_large: 'الصورة أكبر من 5MB', invalid_file: 'ملف غير صالح',
  };

  const state = { me: null, catsCache: [], settingsCache: {}, productsCache: [], tagsCache: [] };

  async function api(path, opts = {}) {
    const method = opts.method || 'GET';
    const headers = { Accept: 'application/json' };
    if (!(opts.body instanceof FormData)) headers['Content-Type'] = 'application/json';
    if (method !== 'GET') headers['X-CSRF-Token'] = cookie('rp_csrf');
    const res = await fetch(`${BASE}api${path}`, { method, headers, credentials: 'same-origin', body: opts.body instanceof FormData ? opts.body : opts.body ? JSON.stringify(opts.body) : undefined });
    const data = await res.json().catch(() => ({}));
    if (res.status === 403 && data.error === 'csrf_failed' && !opts._retried) { await fetch(`${BASE}api/csrf`, { credentials: 'same-origin' }).catch(() => {}); return api(path, { ...opts, _retried: true }); }
    if (res.status === 401 || (res.status === 403 && data.error !== 'not_your_product')) { if (path !== '/auth/login') showLogin(ERR[data.error] || ''); }
    // our own wording first, else the server's translated message (it carries numbers such as the allowed maximum)
    if (!res.ok) { const e = new Error((ERR[data.error] || data.message || data.error || 'خطأ') + (data.detail ? ` — ${data.detail}` : '')); e.code = data.error; e.data = data; throw e; }
    return data;
  }

  let tt;
  function toast(m) { const el = $('#toast'); el.textContent = m; el.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => el.classList.remove('show'), 2200); }

  async function upload(file, purpose = 'photo') {
    const fd = new FormData(); fd.append('file', file); fd.append('purpose', purpose);
    return (await api('/admin/upload', { method: 'POST', body: fd })).url;
  }

  function showLogin(msg = '') {
    root.innerHTML = `<div class="container"><form class="card form-card" id="lf" style="margin-top:60px">
      <div class="auth-title"><div class="logo"><span>لوحة التحكم</span><span class="dot"></span></div><p>سجّل الدخول بحساب المدير</p></div>
      ${msg ? `<div class="err">${esc(msg)}</div>` : ''}
      <div class="field"><label>رقم الموبايل</label><input class="input num" name="phone" required style="text-align:start"></div>
      <div class="field"><label>كلمة المرور</label><input class="input" type="password" name="password" required></div>
      <button class="btn btn-primary btn-block">دخول</button>
      <div class="switch-link"><a href="${storeUrl()}">← العودة للمتجر</a></div>${window.adminLangPicker ? window.adminLangPicker() : ''}</form></div>`;
    $('#lf').onsubmit = async (e) => {
      e.preventDefault();
      try {
        let r = await api('/auth/login', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) });
        if (r.need_2fa) r = await askTwoFactor(r.ticket);
        if (!r) return;
        if (r.user.role === 'customer') return showLogin(ERR.forbidden);
        try { localStorage.setItem('user', JSON.stringify(r.user)); } catch { /* ignore */ }
        state.me = null; location.hash = '#/dashboard'; ADM.render();
      } catch (err) { showLogin(err.message); }
    };
  }

  function askTwoFactor(ticket) {
    return new Promise((resolve) => {
      root.innerHTML = `<div class="container"><form class="card form-card" id="tf" style="margin-top:60px">
        <div class="auth-title"><div class="logo"><span>التحقق بخطوتين</span><span class="dot"></span></div><p>اكتب الرمز من تطبيق Authenticator</p></div>
        <div id="tfErr"></div>
        <div class="field"><input class="input num otp-input" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required placeholder="••••••"></div>
        <button class="btn btn-primary btn-block">تأكيد</button></form></div>`;
      const f = $('#tf'); f.code.focus();
      f.onsubmit = async (e) => {
        e.preventDefault();
        try { resolve(await api('/auth/login/2fa', { method: 'POST', body: { ticket, code: f.code.value } })); }
        catch (err) { $('#tfErr').innerHTML = `<div class="err">${esc(err.message)}</div>`; if (err.code === 'login_expired') setTimeout(() => { showLogin(); resolve(null); }, 1500); }
      };
    });
  }

  const NAV = [
    ['الرئيسية', [['dashboard', '📊 لوحة المعلومات', 'dashboard'], ['analytics', '👁️ تحليل الزوار', 'analytics']]],
    ['المبيعات والطلبات', [['pos', '🧾 البيع بالمحل', 'pos'], ['orders', '📦 الطلبات', 'orders'], ['users', '👥 الزبائن', 'customers'], ['carts', '🛒 السلات المتروكة', 'carts'], ['tradein', '🔄 تبديل الأجهزة', 'tradein'], ['repairs', '🔧 التصليح', 'repairs'], ['coupons', '🏷️ الكوبونات', 'coupons'], ['expenses', '💸 المصاريف والأرباح', 'expenses']]],
    ['المخزن والمنتجات', [['products', '📱 المنتجات', 'products'], ['bulk', '💱 تغيير الأسعار بالجملة', 'pricing'], ['categories', '🗂️ الأقسام', 'catalog'], ['presets', '📐 قوالب الأنواع والسعات', 'pricing'], ['tags', '🔖 ملصقات المنتجات', 'catalog'], ['reviews', '⭐ تقييمات الزبائن', 'reviews'], ['stock', '📋 حركة المخزن', 'stock']]],
    ['الموقع', [['banners', '🖼️ البانرات', 'banners'], ['faqs', '❓ الأسئلة الشائعة', 'faqs'], ['settings', '⚙️ الإعدادات', 'admin_only']]],
    ['الأمان', [['staff', '🧑‍💼 مدراء النظام', 'admin_only'], ['security', '🔒 الأمان والنسخ', 'all']]],
  ];
  const allowed = (sec) => sec === 'all' || (state.me && (state.me.sections === '*' || (Array.isArray(state.me.sections) && state.me.sections.includes(sec))));
  const isOwner = () => state.me && state.me.sections === '*';
  const navItems = () => NAV.flatMap(([, items]) => items).filter(([, , sec]) => allowed(sec));

  function layout(active, title, actions = '') {
    document.querySelectorAll('.modal-bg').forEach((m) => m.remove());
    root.innerHTML = `<div class="adm">
      <aside class="adm-side"><div class="logo"><span>لوحة التحكم</span><span class="dot"></span></div>
        <nav>${NAV.map(([group, items]) => { const vis = items.filter(([, , sec]) => allowed(sec)); return vis.length ? `<div class="nav-group">${group}</div>${vis.map(([k, l]) => `<a href="#/${k}" class="${k === active ? 'active' : ''}">${l}</a>`).join('')}` : ''; }).join('')}</nav>
        <div class="bottom"><a href="${storeUrl()}" target="_blank">🛒 فتح المتجر</a>${window.adminLangPicker ? window.adminLangPicker() : ''}<button id="lo">↩ تسجيل الخروج</button></div></aside>
      <div style="flex:1;min-width:0">
        <div class="adm-mobile-nav">${navItems().map(([k, l]) => `<a href="#/${k}" class="${k === active ? 'active' : ''}">${l}</a>`).join('')}</div>
        <div class="adm-main"><div class="adm-top"><h1>${title}</h1><div class="toolbar">${actions}</div></div><div id="content"><div class="spinner"></div></div></div>
      </div></div>`;
    $('#lo').onclick = () => { api('/auth/logout', { method: 'POST' }).catch(() => {}); try { localStorage.removeItem('user'); } catch { /* ignore */ } state.me = null; showLogin(); };
    return $('#content');
  }

  function modal(title, bodyHtml, onMount) {
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = `<div class="modal"><h2>${title}<button class="close-btn" data-x>✕</button></h2>${bodyHtml}</div>`;
    document.body.appendChild(bg);
    const close = () => bg.remove();
    bg.addEventListener('click', (e) => { if (e.target === bg || e.target.closest('[data-x]')) close(); });
    onMount && onMount(bg.querySelector('.modal'), close);
    return close;
  }

  function imgField(name, value, label = 'الصورة') {
    return `<div class="field full"><label>${label}</label><div class="img-field">
      <img src="${safeImg(value)}" data-preview="${name}"><input class="input" dir="ltr" name="${name}" value="${esc(value || '')}" placeholder="/uploads/... أو رابط">
      <label class="sm-btn primary" style="cursor:pointer">رفع<input type="file" accept="image/*" hidden data-upload="${name}"></label></div></div>`;
  }
  function bindUploads(m) {
    m.querySelectorAll('[data-upload]').forEach((inp) => inp.addEventListener('change', async () => {
      if (!inp.files[0]) return;
      try {
        const url = await upload(inp.files[0], 'cover');
        const n = inp.dataset.upload;
        m.querySelector(`[name="${n}"]`).value = url;
        const pv = m.querySelector(`[data-preview="${n}"]`); if (pv) pv.src = url;
      } catch (e) { toast(e.message); }
    }));
    m.querySelectorAll('.img-field input.input').forEach((i) => i.addEventListener('input', () => { const pv = m.querySelector(`[data-preview="${i.name}"]`); if (pv) pv.src = i.value; }));
  }

  function langFields(prefix, p, label, textarea = false) {
    const f = (l) => textarea ? `<textarea class="input" name="${prefix}_${l}" data-lang-field="${prefix}" data-l="${l}" ${l !== 'ku' ? 'style="display:none"' : ''}>${esc(p[`${prefix}_${l}`] || '')}</textarea>`
      : `<input class="input" name="${prefix}_${l}" data-lang-field="${prefix}" data-l="${l}" value="${esc(p[`${prefix}_${l}`] || '')}" ${l !== 'ku' ? 'style="display:none"' : ''} ${l === 'ku' && prefix === 'name' ? 'required' : ''}>`;
    return `<div class="field full"><label>${label}</label>
      <div class="tabs-lang" data-lang-tabs="${prefix}"><button type="button" class="active" data-l="ku">کوردی</button><button type="button" data-l="ar">عربي</button><button type="button" data-l="en">English</button></div>
      ${f('ku')}${f('ar')}${f('en')}</div>`;
  }
  function bindLangTabs(m) {
    m.querySelectorAll('[data-lang-tabs]').forEach((tabs) => tabs.addEventListener('click', (e) => {
      const b = e.target.closest('[data-l]'); if (!b) return;
      tabs.querySelectorAll('button').forEach((x) => x.classList.toggle('active', x === b));
      m.querySelectorAll(`[data-lang-field="${tabs.dataset.langTabs}"]`).forEach((i) => { i.style.display = i.dataset.l === b.dataset.l ? '' : 'none'; });
    }));
  }

  const ADM = (window.ADM = {
    $, esc, fmt, PAGE, pg, pager, fmtBytes, BASE, safeImg, storeUrl, printUrl,
    TI_ST, TI_Q, ROLES, SRC, ST, ERR, NAV, state,
    api, toast, upload, showLogin, allowed, isOwner, navItems, layout, modal, imgField, bindUploads, langFields, bindLangTabs,
  });
})();
