/* Admin dashboard and visitor analytics. */
(() => {
  'use strict';
  const ADM = window.ADM;
  const { $, esc, fmt, storeUrl, SRC, api, layout } = ADM;

  async function dashboard() {
    const c = layout('dashboard', 'الرئيسية');
    const s = await api('/admin/stats');
    const W = {
      default_password: ['🔴', 'كلمة مرور المدير هي الافتراضية admin123', 'غيّرها فوراً من المتجر: الملف الشخصي ← تغيير الرقم والاسم.', storeUrl('edit-profile')],
      no_2fa: ['🔴', 'التحقق بخطوتين غير مفعّل لحسابك', 'فعّله من صفحة الأمان — يحمي المتجر حتى لو سُرقت كلمة المرور.', '#/security'],
      sms_console: ['🟠', 'رسائل التحقق غير مفعّلة (لا يوجد مفتاح OTPIQ)', 'لن يتمكن الزبائن من التسجيل أو استلام رمز التحقق. أضف مفتاح OTPIQ أو فعّل وضع التجربة مؤقتاً من الإعدادات.', '#/settings'],
      no_telegram: ['🟠', 'إشعارات الطلبات على تيليجرام غير مفعّلة', 'لن تعرف بالطلب الجديد إلا إذا فتحت اللوحة. فعّلها من الإعدادات.', '#/settings'],
      otp_test_mode: ['🔴', 'وضع التجربة لرسائل التحقق شغّال', 'الرمز يظهر على الشاشة لأي شخص — أطفئه من الإعدادات قبل الافتتاح.', '#/settings'],
      no_cron: ['🟠', 'المهام اليومية (Cron) غير مفعّلة', 'النسخ الاحتياطي اليومي يحتاج Cron في Hostinger. انسخ الأمر من الإعدادات.', '#/settings'],
    };
    const warnHtml = (s.warnings || []).length ? `<div class="card panel warn-box"><h3>قبل الافتتاح — يحتاج انتباهك</h3>${s.warnings.map((w) => { const [ic, t, d, link] = W[w] || ['⚠️', w, '', '']; return `<div class="warn-row"><span>${ic}</span><div><b>${t}</b><div class="muted">${d}</div></div>${link ? `<a class="sm-btn primary" href="${esc(link)}">إصلاح</a>` : ''}</div>`; }).join('')}</div>` : '';
    // Each card opens the list behind its number — only for sections this account may open.
    const K = (href, sec, label, val, sub = '', style = '') => {
      const body = `<div class="lbl">${label}</div><div class="val num"${style ? ` style="${style}"` : ''}>${val}</div>${sub ? `<div class="muted" style="font-size:12px">${sub}</div>` : ''}`;
      return ADM.allowed(sec) ? `<a class="card kpi" href="#/${href}">${body}<span class="kpi-go" aria-hidden="true">‹</span></a>` : `<div class="card kpi">${body}</div>`;
    };
    c.innerHTML = warnHtml + `
      <div class="kpis">
        ${s.finance ? K('orders?status=delivered', 'orders', 'المبيعات (طلبات مُسلّمة)', `${fmt(s.revenue)} <small>د.ع</small>`, `اليوم: ${fmt(s.revenue_today)}`) : ''}
        ${K('orders', 'orders', 'كل الطلبات', s.orders, s.cancelled ? `بدون ${fmt(s.cancelled)} ملغي` : '')}
        ${K('orders?status=pending', 'orders', 'بانتظار المراجعة', s.pending, '', 'color:var(--brand)')}
        ${K('orders?day=today', 'orders', 'طلبات اليوم', s.today)}
        ${K('users', 'customers', 'الزبائن', s.customers)}
        ${K('repairs', 'repairs', '🔧 تصليحات مفتوحة', s.open_repairs, `مواعيد اليوم: ${s.repairs_today}`)}
        ${K('products', 'products', 'المنتجات', s.products)}
      </div>
      <div class="two">
        <div class="card panel"><h3>آخر الطلبات</h3>${ADM.ordersTable(s.recent, false)}</div>
        <div>
          <div class="card panel"><h3>⚠️ مخزون قليل</h3>${s.low_stock.length ? `<table class="t">${s.low_stock.map((p) => `<tr><td>${esc(p.name_ku)}${p.label ? ` <span class="pill num" dir="ltr">${esc(p.label)}</span>` : ''}</td><td class="num" style="color:${p.stock ? '#D97706' : 'var(--red)'};font-weight:800">${p.stock}</td></tr>`).join('')}</table>` : '<p class="muted">لا يوجد</p>'}</div>
          <div class="card panel"><h3>📣 من وين يجون الزبائن؟</h3>${s.sources.length ? `<table class="t"><thead><tr><th>المصدر</th><th>طلبات</th><th>مبيعات مُسلّمة</th></tr></thead>${s.sources.map((x) => `<tr><td>${esc(SRC[x.source] || x.source)}</td><td class="num">${x.orders}</td><td class="num">${fmt(x.revenue)}</td></tr>`).join('')}</table>` : '<p class="muted">لا توجد طلبات بعد</p>'}
            ${s.utm.length ? `<h3 style="margin-top:14px;font-size:15px">روابط الحملات</h3><table class="t">${s.utm.map((x) => `<tr><td class="num">${esc(x.utm)}</td><td class="num">${x.orders}</td></tr>`).join('')}</table>` : ''}</div>
          <div class="card panel"><h3>🔥 الأكثر مبيعاً <small class="muted">آخر 30 يوم</small></h3>${s.top.length ? `<table class="t">${s.top.map((p) => `<tr><td>${esc(p.name_ku)}</td><td class="num">${p.sold}</td></tr>`).join('')}</table>` : '<p class="muted">ما انباع شي بآخر 30 يوم</p>'}</div>
        </div>
      </div>`;
    ADM.bindOrderTable(c, dashboard);
  }

  async function analytics() {
    const days = Number((location.hash.split('?d=')[1] || '30')) || 30;
    const c = layout('analytics', 'تحليل الزوار', `<select class="input sm" id="ad">${[7, 30, 90].map((d) => `<option value="${d}" ${d === days ? 'selected' : ''}>آخر ${d} يوم</option>`).join('')}</select>`);
    const a = await api(`/admin/analytics?days=${days}`);
    const max = Math.max(1, ...a.daily.map((d) => d.visitors));
    c.innerHTML = `<div class="kpis">
        <div class="card kpi"><div class="lbl">زوار</div><div class="val num">${fmt(a.totals.visitors)}</div></div>
        <div class="card kpi"><div class="lbl">مشاهدات صفحات</div><div class="val num">${fmt(a.totals.views)}</div></div>
        <div class="card kpi"><div class="lbl">طلبات</div><div class="val num">${fmt(a.totals.orders)}</div></div>
        <div class="card kpi"><div class="lbl">نسبة التحويل</div><div class="val num">${a.totals.conversion}%</div></div></div>
      <div class="card panel"><h3>الزوار يومياً</h3>${a.daily.length ? `<div class="bars">${a.daily.map((d) => `<div class="bar" title="${d.day}: ${d.visitors} زائر، ${d.orders} طلب"><i style="height:${Math.round((d.visitors / max) * 100)}%"></i>${d.orders ? `<b>${d.orders}</b>` : ''}<span>${d.day.slice(8)}</span></div>`).join('')}</div><p class="muted" style="font-size:12px">الرقم فوق العمود = عدد الطلبات بذاك اليوم</p>` : '<p class="muted">لا توجد زيارات بعد</p>'}</div>
      <div class="two"><div class="card panel"><h3>أكثر المنتجات مشاهدة</h3>${a.top_products.length ? `<table class="t"><thead><tr><th>المنتج</th><th>زوار</th><th>مبيع</th><th>تحويل</th></tr></thead>${a.top_products.map((p) => `<tr><td>${esc(p.name)}</td><td class="num">${p.visitors}</td><td class="num">${p.sold}</td><td class="num">${p.visitors ? Math.round((p.sold / p.visitors) * 100) : 0}%</td></tr>`).join('')}</table><p class="muted" style="font-size:12px">منتج مشاهداته عالية ومبيعه قليل؟ راجع سعره وصوره.</p>` : '<p class="muted">—</p>'}</div>
      <div><div class="card panel"><h3>مصادر الزيارات</h3><table class="t">${a.sources.map((x) => `<tr><td class="num">${esc(x.src === 'direct' ? 'مباشر' : x.src)}</td><td class="num">${x.visitors}</td></tr>`).join('') || '<tr><td class="muted">—</td></tr>'}</table></div>
      <div class="card panel"><h3>الصفحات</h3><table class="t">${a.pages.map((x) => `<tr><td class="num">${esc(x.path || '/')}</td><td class="num">${x.views}</td></tr>`).join('') || '<tr><td class="muted">—</td></tr>'}</table></div></div></div>
      <p class="muted" style="font-size:12px">بدون كوكيز وبدون أطراف خارجية. الروبوتات ومعاينات الروابط والموظفين ما ينحسبون.</p>`;
    $('#ad').onchange = () => { location.hash = `#/analytics?d=${$('#ad').value}`; };
  }

  Object.assign(ADM, { dashboard, analytics });
})();
