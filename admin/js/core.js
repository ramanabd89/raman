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
    ['الرئيسية', [['dashboard', '📊 لوحة المعلومات', 'dashboard'], ['analytics', '👁️ تحليل الزوار', 'analytics'], ['ai', '🤖 المساعد الذكي', 'ai']]],
    ['المبيعات والطلبات', [['pos', '🧾 البيع بالمحل', 'pos'], ['orders', '📦 الطلبات', 'orders'], ['users', '👥 الزبائن', 'customers'], ['carts', '🛒 السلات المتروكة', 'carts'], ['tradein', '🔄 تبديل الأجهزة', 'tradein'], ['repairs', '🔧 التصليح', 'repairs'], ['coupons', '🏷️ الكوبونات', 'coupons'], ['expenses', '💸 المصاريف والأرباح', 'expenses']]],
    ['المخزن والمنتجات', [['products', '📱 المنتجات', 'products'], ['bulk', '💱 تغيير الأسعار بالجملة', 'pricing'], ['categories', '🗂️ الأقسام', 'catalog'], ['presets', '📐 قوالب الأنواع والسعات', 'pricing'], ['tags', '🔖 ملصقات المنتجات', 'catalog'], ['reviews', '⭐ تقييمات الزبائن', 'reviews'], ['stock', '📋 حركة المخزن', 'stock']]],
    ['الموقع', [['banners', '🖼️ البانرات', 'banners'], ['faqs', '❓ الأسئلة الشائعة', 'faqs'], ['settings', '⚙️ الإعدادات', 'admin_only']]],
    ['الأمان', [['staff', '🧑‍💼 مدراء النظام', 'admin_only'], ['security', '🔒 الأمان والنسخ', 'all']]],
  ];
  const allowed = (sec) => sec === 'all' || (state.me && (state.me.sections === '*' || (Array.isArray(state.me.sections) && state.me.sections.includes(sec))));
  const isOwner = () => state.me && state.me.sections === '*';
  const navItems = () => NAV.flatMap(([, items]) => items).filter(([, , sec]) => allowed(sec));

  // Phone layout: the sections used most sit in a bottom tab bar (like an installed app); everything else is under "More".
  const TAB_ORDER = ['dashboard', 'pos', 'orders', 'products', 'repairs', 'users', 'tradein', 'settings', 'security'];
  const ICON = {
    dashboard: '<path d="M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 3v6h8V3z"/>',
    pos: '<path d="M6 2h12v20l-3-2-3 2-3-2-3 2z"/><path d="M9 7h6M9 11h6M9 15h4"/>',
    orders: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
    products: '<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/>',
    repairs: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>',
    users: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M17 11a3 3 0 1 0 0-6M22 21a6 6 0 0 0-4-5.6"/>',
    tradein: '<path d="M4 7h13l-3-3M20 17H7l3 3"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 15H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 9 3.1V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9h.1a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    security: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  };
  const svg = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k] || ICON.more}</svg>`;
  const plain = (l) => l.replace(/^\S+\s+/, ''); // label without its emoji
  const WORD = { menu: { ar: 'القائمة', ku: 'مێنیو', en: 'Menu' }, more: { ar: 'المزيد', ku: 'زیاتر', en: 'More' } };
  const word = (k) => WORD[k][window.ADMIN_LANG] || WORD[k].ar;
  function tabItems() {
    const vis = navItems();
    return TAB_ORDER.map((k) => vis.find(([x]) => x === k)).filter(Boolean).slice(0, 4);
  }
  function navHtml(active) {
    return NAV.map(([group, items]) => { const vis = items.filter(([, , sec]) => allowed(sec)); return vis.length ? `<div class="nav-group">${group}</div>${vis.map(([k, l]) => `<a href="#/${k}" class="${k === active ? 'active' : ''}">${l}</a>`).join('')}` : ''; }).join('');
  }
  function logout() { api('/auth/logout', { method: 'POST' }).catch(() => {}); try { localStorage.removeItem('user'); } catch { /* ignore */ } state.me = null; showLogin(); }
  function moreSheet(active) {
    const u = state.me && state.me.user;
    modal(word('menu'), `<div class="more-user">${u ? `<b>${esc(u.name)}</b><span class="muted num">${esc(u.phone)}</span>` : ''}</div>
      <nav class="more-nav">${navHtml(active)}</nav>
      ${window.adminLangPicker ? window.adminLangPicker() : ''}
      <div class="more-actions"><a class="sm-btn" href="${storeUrl()}" target="_blank">🛒 فتح المتجر</a><button class="sm-btn danger" data-lo>↩ تسجيل الخروج</button></div>`, (m, close) => {
      m.closest('.modal-bg').classList.add('more-sheet');
      m.querySelectorAll('.more-nav a').forEach((a) => a.addEventListener('click', close));
      m.querySelector('[data-lo]').onclick = () => { close(); logout(); };
    });
  }

  // Tables read as cards on a phone: every cell gets the name of its column.
  function labelTables(scope) {
    scope.querySelectorAll('table.t:not(.var-table)').forEach((t) => {
      const heads = [...t.querySelectorAll('thead th')].map((th) => th.textContent.trim());
      if (!heads.length) return;
      t.classList.add('cardify');
      t.querySelectorAll('tbody tr, tr').forEach((tr) => { if (tr.parentElement.tagName === 'THEAD') return; [...tr.children].forEach((td, i) => { if (heads[i] && !td.hasAttribute('data-label')) td.setAttribute('data-label', heads[i]); }); });
    });
  }
  new MutationObserver(() => labelTables(document.body)).observe(document.body, { childList: true, subtree: true });

  function layout(active, title, actions = '') {
    document.querySelectorAll('.modal-bg').forEach((m) => m.remove());
    document.body.classList.remove('modal-open');
    const tabs = tabItems();
    const inTabs = tabs.some(([k]) => k === active);
    root.innerHTML = `<div class="adm">
      <aside class="adm-side"><div class="logo"><span>لوحة التحكم</span><span class="dot"></span></div>
        <nav>${navHtml(active)}</nav>
        <div class="bottom"><a href="${storeUrl()}" target="_blank">🛒 فتح المتجر</a>${window.adminLangPicker ? window.adminLangPicker() : ''}<button id="lo">↩ تسجيل الخروج</button></div></aside>
      <div class="adm-body">
        <div class="adm-main"><div class="adm-top"><h1>${title}</h1><div class="toolbar">${actions}</div></div><div id="content" class="page-in"><div class="spinner"></div></div></div>
      </div>
      <nav class="adm-tabbar" aria-label="menu">${tabs.map(([k, l]) => `<a href="#/${k}" class="${k === active ? 'active' : ''}">${svg(k)}<span>${plain(l)}</span></a>`).join('')}
        <button type="button" class="${inTabs ? '' : 'active'}" id="moreBtn">${svg('more')}<span>${word('more')}</span></button></nav></div>`;
    $('#lo').onclick = logout;
    $('#moreBtn').onclick = () => moreSheet(active);
    window.scrollTo(0, 0);
    return $('#content');
  }

  function modal(title, bodyHtml, onMount) {
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = `<div class="modal"><h2>${title}<button class="close-btn" data-x>✕</button></h2>${bodyHtml}</div>`;
    document.body.appendChild(bg);
    document.body.classList.add('modal-open');
    const close = () => { bg.remove(); if (!document.querySelector('.modal-bg')) document.body.classList.remove('modal-open'); };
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
