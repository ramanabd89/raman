/* Admin: selling in the shop (POS) — find products, sell things that are not in the catalog (quick items, top-up cards,
 * SIM cards), build a basket, ring up the sale, print the receipt, list sales and keep the SIM card register. */
(() => {
  'use strict';
  const ADM = window.ADM;
  const { $, esc, fmt, safeImg, printUrl, api, toast, layout, modal, state } = ADM;

  // The words of this page that are new: kept here so the page speaks Kurdish and English without a bigger language file.
  const WORDS = {
    'منتج سريع': ['Quick item', 'کاڵای خێرا'], 'كارت تعبئة': ['Top-up card', 'کارتی پڕکردنەوە'], 'سيم كارت': ['SIM card', 'سیم کارت'],
    'السيمات': ['SIM cards', 'سیمەکان'], 'بيع شي مو موجود بالمنتجات': ['Sell something that is not in the catalog', 'فرۆشتنی شتێک کە لە بەرهەمەکاندا نییە'],
    'اسم الشي': ['Item name', 'ناوی کاڵا'], 'الكمية': ['Quantity', 'بڕ'], 'شلون تحسب الربح؟': ['How is the profit counted?', 'قازانج چۆن هەژمار دەکرێت؟'],
    'سعر الشراء والبيع': ['Cost and selling price', 'نرخی کڕین و فرۆشتن'], 'الربح الصافي بس': ['Net profit only', 'تەنها قازانجی پوخت'],
    'سعر البيع': ['Selling price', 'نرخی فرۆشتن'], 'سعر الشراء علينا': ['Our cost', 'نرخی کڕین لەسەرمان'], 'الربح الصافي': ['Net profit', 'قازانجی پوخت'],
    'الربح': ['Profit', 'قازانج'], 'سعر الشراء': ['Cost', 'نرخی کڕین'], 'أضف للسلة': ['Add to basket', 'زیادکردن بۆ سەبەتە'], 'الشركة': ['Carrier', 'کۆمپانیا'],
    'فئة الكارت': ['Card value', 'بڕی کارت'], 'قيمة ثانية': ['Other value', 'بڕێکی تر'], 'سعر بيع الكارت الواحد': ['Selling price per card', 'نرخی فرۆشتنی یەک کارت'],
    'ربح الكارت الواحد': ['Profit per card', 'قازانجی یەک کارت'], 'مجموع الربح': ['Total profit', 'کۆی قازانج'],
    'رقم السيم': ['SIM number', 'ژمارەی سیم'], 'سيريال السيم': ['SIM serial', 'سیریاڵی سیم'], 'رقم موبايل المشتري': ["Buyer's mobile", 'ژمارەی مۆبایلی کڕیار'],
    'نفس رقم السيم': ['Same as the SIM', 'هەمان ژمارەی سیم'], 'اسم المشتري': ["Buyer's name", 'ناوی کڕیار'], 'نوع المستمسك': ['ID type', 'جۆری بەڵگەنامە'],
    'رقم المستمسك': ['ID number', 'ژمارەی بەڵگەنامە'], 'البطاقة الوطنية': ['National ID card', 'کارتی نیشتمانی'], 'جواز سفر': ['Passport', 'پاسپۆرت'],
    'بطاقة سكن': ['Residence card', 'کارتی نیشتەجێبوون'], 'هوية الأحوال القديمة': ['Old civil ID', 'ناسنامەی کۆن'], 'غيرها': ['Other', 'هیتر'],
    'الخط لـ': ['Line for', 'هێڵ بۆ'], 'كوردستان': ['Kurdistan', 'کوردستان'], 'العراق': ['Iraq', 'عێراق'], 'شهرين بلا حدود': ['2 months unlimited', '٢ مانگ بێ سنوور'], 'شهر واحد': ['1 month', '١ مانگ'],
    'كل المناطق': ['All regions', 'هەموو ناوچەکان'],
    'نوع الخط': ['Line type', 'جۆری هێڵ'], 'مسبق الدفع': ['Prepaid', 'پێشەکی'], 'آجل (فاتورة)': ['Postpaid', 'پاشەکی (پسوولە)'], 'داتا / راوتر': ['Data / router', 'داتا / ڕاوتەر'],
    'الباقة أو العرض': ['Package / offer', 'پاکێج یان ئۆفەر'], 'رصيد مشحون بالسيم': ['Credit on the SIM', 'باڵانسی سەر سیم'], 'رقم مميز': ['Special number', 'ژمارەی تایبەت'],
    'الخط مربوط بالمستمسك': ['Line registered to the ID', 'هێڵەکە بە بەڵگەنامە تۆمارکراوە'], 'ملاحظة': ['Note', 'تێبینی'], 'اختياري': ['optional', 'ئارەزوومەندانە'],
    'الربح أكثر من سعر البيع': ['The profit is more than the selling price', 'قازانج لە نرخی فرۆشتن زیاترە'], 'اكتب سعر البيع': ['Enter the selling price', 'نرخی فرۆشتن بنووسە'],
    'اكتب الربح': ['Enter the profit', 'قازانج بنووسە'], 'اكتب سعر الشراء': ['Enter the cost', 'نرخی کڕین بنووسە'], 'اكتب الاسم': ['Enter the name', 'ناوەکە بنووسە'],
    'اختر الشركة': ['Choose the carrier', 'کۆمپانیا هەڵبژێرە'], 'اختر فئة الكارت': ['Choose the card value', 'بڕی کارت هەڵبژێرە'],
    'اكتب رقم السيم': ['Enter the SIM number', 'ژمارەی سیم بنووسە'], 'اكتب سيريال السيم': ['Enter the SIM serial', 'سیریاڵی سیم بنووسە'],
    'رقم المشتري غير صحيح': ["The buyer's number is not valid", 'ژمارەی کڕیار هەڵەیە'], 'هذا السيم بالسلة': ['This SIM is already in the basket', 'ئەم سیمە لە سەبەتەدایە'],
    'هذا السيم مبيوع قبل': ['This SIM was sold before', 'ئەم سیمە پێشتر فرۆشراوە'],
    'ابحث: رقم، سيريال، رقم المشتري، الاسم أو المستمسك': ['Search: number, serial, buyer phone, name or ID', 'گەڕان: ژمارە، سیریاڵ، ژمارەی کڕیار، ناو یان بەڵگەنامە'],
    'كل الشركات': ['All carriers', 'هەموو کۆمپانیاکان'], 'غير المربوطة بس': ['Not registered only', 'تەنها تۆمارنەکراوەکان'], 'عدد السيمات': ['SIMs sold', 'ژمارەی سیمەکان'],
    'مجموع البيع': ['Total sales', 'کۆی فرۆشتن'], 'غير مربوطة': ['Not registered', 'تۆمارنەکراو'], 'مربوط': ['Registered', 'تۆمارکراو'], 'حسب الشركة': ['By carrier', 'بەپێی کۆمپانیا'],
    'الوقت': ['Time', 'کات'], 'المشتري': ['Buyer', 'کڕیار'], 'السعر': ['Price', 'نرخ'], 'البائع': ['Seller', 'فرۆشیار'], 'ملغي': ['Cancelled', 'هەڵوەشاوە'],
    'تصدير Excel': ['Export to Excel', 'هەناردە بۆ Excel'], 'الشركات والفئات': ['Carriers and card values', 'کۆمپانیا و بڕەکان'],
    'الشركات (كل وحدة بسطر)': ['Carriers (one per line)', 'کۆمپانیاکان (هەر یەکە لە دێڕێک)'], 'فئات الكارتات (كل وحدة بسطر)': ['Card values (one per line)', 'بڕی کارتەکان (هەر یەکە لە دێڕێک)'],
    'حفظ': ['Save', 'پاشەکەوت'], 'تم الحفظ': ['Saved', 'پاشەکەوت کرا'], 'ماكو سيمات بهالبحث': ['No SIM cards found', 'هیچ سیمێک نەدۆزرایەوە'], 'بحث': ['Search', 'گەڕان'],
    'من': ['From', 'لە'], 'إلى': ['To', 'بۆ'], 'الكل': ['All', 'هەموو'], 'ربطته': ['Mark registered', 'تۆمارم کرد'], 'تم': ['Done', 'کرا'],
    'البحث يشمل كل التواريخ': ['The search covers every date', 'گەڕان هەموو بەروارەکان دەگرێتەوە'], 'منتجات بدون سعر شراء': ['items without a cost', 'کاڵای بێ نرخی کڕین'],
    'طريقة الدفع': ['Payment method', 'شێوازی پارەدان'], 'نقداً': ['Cash', 'نەختینە'], 'زين كاش': ['ZainCash', 'زەین کاش'], 'كي كارد': ['Qi Card', 'کی کارد'],
    'تحويل بنكي': ['Bank transfer', 'گواستنەوەی بانکی'], 'إتمام البيع': ['Complete the sale', 'تەواوکردنی فرۆشتن'], 'حسب طريقة الدفع': ['By payment method', 'بەپێی شێوازی پارەدان'],
    'الدفع': ['Payment', 'پارەدان'], 'تأكيد البيع بمبلغ': ['Confirm the sale of', 'دڵنیابوونەوە لە فرۆشتن بە بڕی'], 'عن طريق': ['paid by', 'بە'],
    'بيع سريع من قبل': ['Sold before', 'پێشتر فرۆشراوە'], 'عدد الكارتات': ['Number of cards', 'ژمارەی کارتەکان'], 'السيريال': ['Serial', 'سیریاڵ'],
  };
  const L = window.ADMIN_LANG === 'en' ? 0 : window.ADMIN_LANG === 'ku' ? 1 : -1;
  const t = (ar) => (L >= 0 && WORDS[ar] ? WORDS[ar][L] : ar);
  Object.assign(ADM.ERR, { sim_already_sold: t('هذا السيم مبيوع قبل'), profit_over_price: t('الربح أكثر من سعر البيع') });

  const iqd = (n) => `${fmt(n)} د.ع`;
  const pname = (p) => p[`name_${window.ADMIN_LANG}`] || p.name_ar || p.name_ku || p.name_en || '';
  const baghdadToday = () => new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);
  const latin = (v) => String(v ?? '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
  const num = (v) => { const n = Number(latin(v).replace(/[^\d]/g, '')); return Number.isFinite(n) ? n : 0; };
  const mobile = (v) => latin(v).replace(/[^\d]/g, '').replace(/^(00)?964(?=7\d{9}$)/, '0').replace(/^(7\d{9})$/, '0$1');
  const ID_TYPES = { national: 'البطاقة الوطنية', passport: 'جواز سفر', residence: 'بطاقة سكن', old_id: 'هوية الأحوال القديمة', other: 'غيرها' };
  const LINE_TYPES = { prepaid: 'مسبق الدفع', postpaid: 'آجل (فاتورة)', data: 'داتا / راوتر' };
  // the offer the line is sold on
  const REGIONS = { krd: ['كوردستان', 'شهرين بلا حدود'], iq: ['العراق', 'شهر واحد'] };
  const regionName = (k, long) => (REGIONS[k] ? (long ? `${t(REGIONS[k][0])} — ${t(REGIONS[k][1])}` : t(REGIONS[k][0])) : '');
  const ICON = { custom: '➕', card: '💳', sim: '📶' };
  // how the customer paid: the cash drawer only has to match the cash sales
  const PAY = { cash: ['💵', 'نقداً'], zaincash: ['📱', 'زين كاش'], fib: ['🏦', 'FIB'], fastpay: ['⚡', 'FastPay'], qicard: ['💳', 'كي كارد'], transfer: ['🔁', 'تحويل بنكي'] };
  const payName = (k) => (PAY[k] ? `${PAY[k][0]} ${t(PAY[k][1])}` : k);
  let payMethod = 'cash';
  let basket = []; // catalog: {key, id, variant_id, name, label, price, stock, qty} · other: {key, kind, name, label, price, cost, qty, sim}
  let found = [];
  let page = 1;
  let cfg = null; // carriers, card values, quick items sold before
  let lastMode = 'profit';

  function hashParams() { return new URLSearchParams((location.hash.split('?')[1]) || ''); }
  async function config(fresh) { if (!cfg || fresh) cfg = await api('/admin/pos/config'); return cfg; }

  async function pos() {
    const hp = hashParams();
    const tab = hp.get('tab') === 'sims' ? 'sims' : (hp.get('seller') || hp.get('tab') === 'sales' ? 'sales' : 'sell');
    const btn = (k, label) => `<button class="sm-btn ${tab === k ? 'primary' : ''}" data-tab="${k}">${label}</button>`;
    const c = layout('pos', '🧾 البيع بالمحل', `${btn('sell', '🛒 بيع جديد')}${btn('sims', `📶 ${t('السيمات')}`)}${btn('sales', '📋 المبيعات')}`);
    document.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => {
      page = 1;
      const want = b.dataset.tab === 'sell' ? '#/pos' : `#/pos?tab=${b.dataset.tab}`;
      if (location.hash === want) pos(); else location.hash = want;
    });
    if (tab === 'sims') return sims(c, hp);
    return tab === 'sell' ? sell(c) : sales(c, hp);
  }

  /* ---------- selling ---------- */
  function sell(c) {
    c.innerHTML = `<div class="two pos">
      <div class="card panel">
        <div class="pos-quick">
          <button class="pos-qbtn" data-q="custom"><span>${ICON.custom}</span>${t('منتج سريع')}</button>
          <button class="pos-qbtn" data-q="card"><span>${ICON.card}</span>${t('كارت تعبئة')}</button>
          <button class="pos-qbtn" data-q="sim"><span>${ICON.sim}</span>${t('سيم كارت')}</button>
        </div>
        <h3>ابحث عن المنتج</h3>
        <input class="input" id="pq" placeholder="اسم المنتج، الماركة، الموديل أو IMEI" autocomplete="off">
        <div id="pres" class="pos-results"><div class="spinner"></div></div>
      </div>
      <div class="card panel">
        <h3>السلة</h3>
        <div id="pbasket"></div>
      </div></div>`;
    let tm;
    $('#pq').oninput = (e) => { clearTimeout(tm); tm = setTimeout(() => search(e.target.value.trim()), 250); };
    c.querySelectorAll('[data-q]').forEach((b) => b.onclick = async () => {
      try { await config(); } catch (e) { return toast(e.message); }
      ({ custom: quickForm, card: cardForm, sim: simForm })[b.dataset.q]();
    });
    if (matchMedia('(min-width: 821px)').matches) $('#pq').focus();
    search('');
    drawBasket();
    config().catch(() => {});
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

  /* ---------- things that are not in the catalog ---------- */
  // The price part shared by the three forms: selling price + (cost or profit), with the other one worked out live.
  function moneyFields(opts = {}) {
    const mode = opts.mode || lastMode;
    return `<div class="field full"><label>${t('شلون تحسب الربح؟')}</label>
        <div class="tabs-lang pos-mode" data-mode="${mode}"><button type="button" data-m="profit" class="${mode === 'profit' ? 'active' : ''}">${t('الربح الصافي بس')}</button><button type="button" data-m="cost" class="${mode === 'cost' ? 'active' : ''}">${t('سعر الشراء والبيع')}</button></div></div>
      <div class="field"><label>${opts.priceLabel || t('سعر البيع')}</label><input class="input num" name="price" inputmode="numeric" placeholder="0"></div>
      <div class="field" data-show="cost" ${mode === 'cost' ? '' : 'hidden'}><label>${t('سعر الشراء علينا')}</label><input class="input num" name="cost" inputmode="numeric" placeholder="0"></div>
      <div class="field" data-show="profit" ${mode === 'profit' ? '' : 'hidden'}><label>${opts.profitLabel || t('الربح الصافي')}</label><input class="input num" name="profit" inputmode="numeric" placeholder="0"></div>
      <div class="field full"><div class="pos-calc" data-calc></div></div>`;
  }
  // Reads the price part; {err} says what is missing.
  function readMoney(m, qty = 1) {
    const mode = m.querySelector('.pos-mode').dataset.mode;
    const pIn = m.querySelector('[name=price]'); const vIn = m.querySelector(`[name=${mode}]`);
    if (!pIn.value.trim()) return { err: t('اكتب سعر البيع') };
    if (!vIn.value.trim()) return { err: t(mode === 'cost' ? 'اكتب سعر الشراء' : 'اكتب الربح') };
    const price = num(pIn.value); const v = num(vIn.value);
    const cost = mode === 'cost' ? v : price - v;
    if (cost < 0) return { err: t('الربح أكثر من سعر البيع') };
    return { mode, price, cost, profit: price - cost, totalProfit: (price - cost) * qty };
  }
  function bindMoney(m, qtyOf = () => 1) {
    const box = m.querySelector('.pos-mode');
    const calc = () => {
      const r = readMoney(m, qtyOf());
      const el = m.querySelector('[data-calc]');
      if (r.err) { el.innerHTML = ''; return; }
      el.innerHTML = r.mode === 'cost' ? `${t('الربح')}: <b class="num">${iqd(r.totalProfit)}</b>`
        : `${t('سعر الشراء')}: <b class="num">${iqd(r.cost)}</b> · ${t('مجموع الربح')}: <b class="num">${iqd(r.totalProfit)}</b>`;
    };
    box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-m]'); if (!b) return;
      box.dataset.mode = b.dataset.m;
      box.querySelectorAll('button').forEach((x) => x.classList.toggle('active', x === b));
      m.querySelectorAll('[data-show]').forEach((f) => { f.hidden = f.dataset.show !== b.dataset.m; });
      calc();
    });
    m.addEventListener('input', calc);
    calc();
    return calc;
  }
  const chips = (name, list, sel, label = esc) => `<div class="pos-chips" data-chips="${name}">${list.map((x) => `<button type="button" data-v="${esc(x)}" class="${String(x) === String(sel) ? 'active' : ''}">${label(x)}</button>`).join('')}</div>`;
  function bindChips(m, name, onPick) {
    const box = m.querySelector(`[data-chips="${name}"]`); if (!box) return;
    box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-v]'); if (!b) return;
      box.querySelectorAll('button').forEach((x) => x.classList.toggle('active', x === b));
      box.dataset.value = b.dataset.v; if (onPick) onPick(b.dataset.v);
    });
    const a = box.querySelector('.active'); if (a) box.dataset.value = a.dataset.v;
  }
  const pick = (m, name) => (m.querySelector(`[data-chips="${name}"]`) || { dataset: {} }).dataset.value || '';
  const remember = (r) => { lastMode = r.mode; };

  function quickForm() {
    const recent = cfg.recent || [];
    modal(`${ICON.custom} ${t('منتج سريع')}`, `<p class="muted">${t('بيع شي مو موجود بالمنتجات')}</p>
      ${recent.length ? `<div class="field"><label>${t('بيع سريع من قبل')}</label>${chips('recent', recent.map((r, i) => i), '', (i) => `<span data-raw>${esc(recent[i].name)}</span>`)}</div>` : ''}
      <div class="fgrid">
        <div class="field full"><label>${t('اسم الشي')}</label><input class="input" name="name" maxlength="120" autocomplete="off"></div>
        <div class="field"><label>${t('الكمية')}</label><input class="input num" name="qty" type="number" min="1" max="999" value="1"></div>
        ${moneyFields()}
      </div>
      <div class="row-actions"><button class="sm-btn primary" data-ok style="flex:1">＋ ${t('أضف للسلة')}</button></div>`, (m, close) => {
      const f = (n) => m.querySelector(`[name=${n}]`);
      const qty = () => Math.max(1, num(f('qty').value) || 1);
      const calc = bindMoney(m, qty);
      bindChips(m, 'recent', (i) => {
        const r = recent[Number(i)];
        f('name').value = r.name; f('price').value = r.price;
        if (r.cost !== null) { f('cost').value = r.cost; f('profit').value = r.price - r.cost; }
        calc();
      });
      f('name').focus();
      m.querySelector('[data-ok]').onclick = () => {
        const name = f('name').value.trim();
        if (!name) return toast(t('اكتب الاسم'));
        const r = readMoney(m, qty()); if (r.err) return toast(r.err);
        remember(r);
        basket.push({ key: `c${Date.now()}`, kind: 'custom', name, label: '', price: r.price, cost: r.cost, qty: qty() });
        close(); drawBasket();
      };
    });
  }

  function cardForm() {
    const carriers = cfg.carriers || []; const values = cfg.card_values || [];
    modal(`${ICON.card} ${t('كارت تعبئة')}`, `<div class="field"><label>${t('الشركة')}</label>${chips('carrier', carriers, carriers[0] || '')}</div>
      <div class="field"><label>${t('فئة الكارت')}</label>${chips('value', values, '', (v) => fmt(v))}
        <input class="input num" name="other" inputmode="numeric" placeholder="${esc(t('قيمة ثانية'))}" style="margin-top:8px"></div>
      <div class="fgrid">
        <div class="field"><label>${t('عدد الكارتات')}</label><input class="input num" name="qty" type="number" min="1" max="999" value="1"></div>
        ${moneyFields({ mode: 'profit', priceLabel: t('سعر بيع الكارت الواحد'), profitLabel: t('ربح الكارت الواحد') })}
      </div>
      <div class="row-actions"><button class="sm-btn primary" data-ok style="flex:1">＋ ${t('أضف للسلة')}</button></div>`, (m, close) => {
      const f = (n) => m.querySelector(`[name=${n}]`);
      const qty = () => Math.max(1, num(f('qty').value) || 1);
      const calc = bindMoney(m, qty);
      const vbox = m.querySelector('[data-chips="value"]');
      bindChips(m, 'carrier');
      bindChips(m, 'value', (v) => { f('other').value = ''; f('price').value = v; calc(); });
      f('other').oninput = (e) => { vbox.querySelectorAll('button').forEach((x) => x.classList.remove('active')); delete vbox.dataset.value; f('price').value = num(e.target.value) || ''; calc(); };
      m.querySelector('[data-ok]').onclick = () => {
        const carrier = pick(m, 'carrier');
        const value = num(vbox.dataset.value || f('other').value);
        if (!carrier) return toast(t('اختر الشركة'));
        if (!value) return toast(t('اختر فئة الكارت'));
        const r = readMoney(m, qty()); if (r.err) return toast(r.err);
        basket.push({ key: `k${Date.now()}`, kind: 'card', name: `${t('كارت تعبئة')} ${carrier} ${fmt(value)}`, label: '', price: r.price, cost: r.cost, qty: qty() });
        close(); drawBasket();
      };
    });
  }

  function simForm() {
    const carriers = cfg.carriers || [];
    const opt = (o) => Object.entries(o).map(([k, v]) => `<option value="${k}">${t(v)}</option>`).join('');
    modal(`${ICON.sim} ${t('سيم كارت')}`, `<div class="field"><label>${t('الشركة')}</label>${chips('carrier', carriers, '')}</div>
      <div class="field"><label>${t('الخط لـ')}</label>${chips('region', Object.keys(REGIONS), '', (k) => `${k === 'krd' ? '🟢' : '🔵'} ${esc(regionName(k, true))}`)}</div>
      <div class="fgrid">
        <div class="field"><label>${t('رقم السيم')}</label><input class="input num" name="sim_number" dir="ltr" inputmode="tel" placeholder="07XXXXXXXXX" autocomplete="off"></div>
        <div class="field"><label>${t('سيريال السيم')} (ICCID) <span class="muted">(${t('اختياري')})</span></label><input class="input num" name="serial" dir="ltr" autocomplete="off" placeholder="8996…"></div>
        <div class="field"><label>${t('رقم موبايل المشتري')} <span class="muted">(${t('اختياري')})</span></label><input class="input num" name="buyer_phone" dir="ltr" inputmode="tel" placeholder="07XXXXXXXXX">
          <label class="pos-check"><input type="checkbox" name="same"> ${t('نفس رقم السيم')}</label></div>
        <div class="field"><label>${t('اسم المشتري')} <span class="muted">(${t('اختياري')})</span></label><input class="input" name="buyer_name" maxlength="80"></div>
        <div class="field"><label>${t('نوع المستمسك')}</label><select class="input" name="id_type"><option value="">—</option>${opt(ID_TYPES)}</select></div>
        <div class="field"><label>${t('رقم المستمسك')}</label><input class="input num" name="id_number" dir="ltr" maxlength="40"></div>
        <div class="field"><label>${t('نوع الخط')}</label><select class="input" name="line_type">${opt(LINE_TYPES)}</select></div>
        <div class="field"><label>${t('الباقة أو العرض')} <span class="muted">(${t('اختياري')})</span></label><input class="input" name="package" maxlength="80"></div>
        <div class="field"><label>${t('رصيد مشحون بالسيم')}</label><input class="input num" name="credit" inputmode="numeric" placeholder="0"></div>
        <div class="field full toggles"><label><input type="checkbox" name="registered"> ✅ ${t('الخط مربوط بالمستمسك')}</label><label><input type="checkbox" name="vip"> ⭐ ${t('رقم مميز')}</label></div>
        ${moneyFields({ mode: 'profit' })}
        <div class="field full"><label>${t('ملاحظة')}</label><input class="input" name="note" maxlength="300"></div>
      </div>
      <div class="row-actions"><button class="sm-btn primary" data-ok style="flex:1">＋ ${t('أضف للسلة')}</button></div>`, (m, close) => {
      bindMoney(m);
      bindChips(m, 'carrier');
      bindChips(m, 'region');
      const f = (n) => m.querySelector(`[name=${n}]`);
      const same = () => { if (f('same').checked) f('buyer_phone').value = f('sim_number').value; };
      f('same').onchange = same; f('sim_number').addEventListener('input', same);
      m.querySelector('[data-ok]').onclick = () => {
        const carrier = pick(m, 'carrier');
        const simNo = mobile(f('sim_number').value);
        const serial = latin(f('serial').value).replace(/[^0-9A-Za-z]/g, '').toUpperCase();
        const buyer = mobile(f('buyer_phone').value);
        if (!carrier) return toast(t('اختر الشركة'));
        if (simNo.length < 7) return toast(t('اكتب رقم السيم'));
        // serial and buyer's phone are optional, but checked when filled in
        if (serial && serial.length < 6) return toast(t('اكتب سيريال السيم'));
        if (buyer && !/^07\d{9}$/.test(buyer)) return toast(t('رقم المشتري غير صحيح'));
        if (basket.some((x) => x.sim && (x.sim.sim_number === simNo || (serial && x.sim.serial === serial)))) return toast(t('هذا السيم بالسلة'));
        const r = readMoney(m); if (r.err) return toast(r.err);
        const sim = { carrier, sim_number: simNo, serial, buyer_phone: buyer, buyer_name: f('buyer_name').value.trim(), id_type: f('id_type').value, id_number: f('id_number').value.trim(),
          line_type: f('line_type').value, region: pick(m, 'region') || null, package: f('package').value.trim(), credit: num(f('credit').value), registered: f('registered').checked, vip: f('vip').checked, note: f('note').value.trim() };
        basket.push({ key: `s${simNo}`, kind: 'sim', name: `${t('سيم كارت')} ${carrier} ${simNo}`, label: [sim.region ? regionName(sim.region, true) : '', serial ? `${t('السيريال')} ${serial}` : ''].filter(Boolean).join(' · '), price: r.price, cost: r.cost, qty: 1, sim });
        close(); drawBasket();
      };
    });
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
        <td>${x.kind ? `<span class="pos-kind">${ICON[x.kind]}</span> ` : ''}<b data-raw>${esc(x.name)}</b>${x.label ? `<div class="muted" data-raw>${esc(x.label)}</div>` : ''}
          <div class="num muted">${iqd(x.price)}${x.kind ? ` · ${t('الربح')} ${fmt((x.price - x.cost) * x.qty)}` : ''}</div></td>
        <td class="pos-qty">${x.kind === 'sim' ? '<span class="num">1</span>' : `<button class="sm-btn" data-dec="${i}">−</button><span class="num">${x.qty}</span><button class="sm-btn" data-inc="${i}">＋</button>`}</td>
        <td class="num"><b>${fmt(x.price * x.qty)}</b></td>
        <td><button class="sm-btn danger" data-rm="${i}" title="حذف">✕</button></td></tr>`).join('')}</tbody></table>
      <div class="fgrid" style="margin-top:12px">
        <div class="field"><label>الخصم (د.ع)</label><input class="input num" id="pdisc" type="number" min="0" step="250" value="${esc(keep.disc)}" placeholder="0">
          <div class="muted" style="font-size:12px">${unlimited ? 'بدون حد للخصم' : `الحد الأعلى ${capPct}% من المجموع`}</div></div>
        <div class="field"><label>اسم الزبون (اختياري)</label><input class="input" id="pname" maxlength="80" value="${esc(keep.name)}"></div>
        <div class="field"><label>رقم الزبون (اختياري)</label><input class="input num" id="pphone" dir="ltr" inputmode="tel" placeholder="07XXXXXXXXX" value="${esc(keep.phone)}"></div>
        <div class="field"><label>ملاحظة</label><input class="input" id="pnote" maxlength="500" value="${esc(keep.note)}" placeholder="مثلاً IMEI أو ضمان"></div>
      </div>
      <div class="field" style="margin-top:6px"><label>${t('طريقة الدفع')}</label><div class="pay-chips">${Object.keys(PAY).map((k) => `<button type="button" class="pay-chip${k === payMethod ? ' on' : ''}" data-pay="${k}">${payName(k)}</button>`).join('')}</div></div>
      <div class="pos-total"><div>المجموع: <b class="num" id="psub"></b></div><div>الخصم: <b class="num" id="pd"></b></div><div class="big">الصافي: <b class="num" id="ptot"></b></div></div>
      <div class="row-actions"><button class="sm-btn primary" id="psell" style="flex:1">✅ ${t('إتمام البيع')} — ${payName(payMethod)}</button><button class="sm-btn" id="pclear">تفريغ</button></div>`;
    const upd = () => { const tt = totals(); $('#psub').textContent = iqd(tt.sub); $('#pd').textContent = iqd(tt.disc); $('#ptot').textContent = iqd(tt.total); };
    upd();
    $('#pdisc').oninput = upd;
    const room = (x) => (x.kind ? 999 : x.stock);
    box.querySelectorAll('[data-inc]').forEach((b) => b.onclick = () => { const x = basket[b.dataset.inc]; if (x.qty >= room(x)) return toast('ماكو كمية أكثر بالمخزن'); x.qty++; drawBasket(); });
    box.querySelectorAll('[data-dec]').forEach((b) => b.onclick = () => { const x = basket[b.dataset.dec]; if (x.qty > 1) x.qty--; else basket.splice(b.dataset.dec, 1); drawBasket(); });
    box.querySelectorAll('[data-rm]').forEach((b) => b.onclick = () => { basket.splice(b.dataset.rm, 1); drawBasket(); });
    $('#pclear').onclick = () => { basket = []; payMethod = 'cash'; drawBasket(); };
    box.querySelectorAll('[data-pay]').forEach((b) => b.onclick = () => { payMethod = b.dataset.pay; drawBasket(); });
    $('#psell').onclick = checkout;
  }

  async function checkout() {
    const btn = $('#psell');
    const tt = totals();
    if (!confirm(`${t('تأكيد البيع بمبلغ')} ${iqd(tt.total)} — ${t('عن طريق')} ${payName(payMethod).replace(/^\S+ /, '')}؟`)) return;
    btn.disabled = true;
    try {
      const o = await api('/admin/pos/sale', { method: 'POST', body: {
        items: basket.map((x) => (x.kind
          ? { kind: x.kind, name: x.name, price: x.price, cost: x.cost, qty: x.qty, sim: x.sim || null }
          : { id: x.id, variant_id: x.variant_id, qty: x.qty })),
        discount: tt.disc, customer_name: $('#pname').value.trim(), phone: $('#pphone').value.trim(), note: $('#pnote').value.trim(), payment: payMethod,
      } });
      basket = []; payMethod = 'cash';
      cfg = null; // quick items just sold show up as one-tap choices next time
      modal('✅ تم البيع', `<p>رقم الفاتورة <b class="num">#${o.id}</b> — الصافي <b class="num">${iqd(o.total)}</b></p>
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
        ${r.sum.profit !== undefined ? `<div class="card kpi"><div class="lbl">${t('الربح')}</div><div class="val num">${fmt(r.sum.profit)} <small>د.ع</small></div>${r.sum.missing_cost ? `<div class="muted" style="font-size:12px">⚠️ ${fmt(r.sum.missing_cost)} ${t('منتجات بدون سعر شراء')}</div>` : ''}</div>` : ''}
      </div>
      ${(r.sum.by_pay || []).length ? `<div class="card panel"><h3>${t('حسب طريقة الدفع')}</h3><div class="pay-sum">${r.sum.by_pay.map((x) => `<div class="pay-row"><span>${payName(x.method)} <small class="muted num">×${fmt(x.n)}</small></span><b class="num">${iqd(x.total)}</b></div>`).join('')}</div></div>` : ''}
      <div class="card panel" id="slist">${r.items.length ? `<table class="t"><thead><tr><th>#</th><th>الوقت</th><th>المنتجات</th>${r.all ? '<th>البائع</th>' : ''}<th>الزبون</th><th>الخصم</th><th>${t('الدفع')}</th><th>الصافي</th><th></th></tr></thead>${r.items.map((o) => `<tr${o.status === 'cancelled' ? ' style="opacity:.5"' : ''}>
          <td class="num"><b>${o.id}</b></td>
          <td class="num muted">${esc(String(o.created_at || '').slice(0, 16))}</td>
          <td>${(o.items || []).map((it) => `${it.kind && it.kind !== 'product' ? `${ICON[it.kind] || ''} ` : ''}<span data-raw>${esc(it.name)}</span>${it.variant_label ? ` <span class="muted">(${esc(it.variant_label)})</span>` : ''} ×${it.qty}`).join('<br>')}</td>
          ${r.all ? `<td>${esc(o.seller_name || '—')}</td>` : ''}
          <td>${esc(o.customer_name)}${o.phone && o.phone !== '—' ? `<br><span class="num muted">${esc(o.phone)}</span>` : ''}</td>
          <td class="num">${o.discount ? fmt(o.discount) : '—'}</td>
          <td style="white-space:nowrap">${payName(o.payment_method)}</td>
          <td class="num"><b>${fmt(o.total)}</b>${o.status === 'cancelled' ? '<div class="muted">ملغي</div>' : ''}</td>
          <td><a class="sm-btn" target="_blank" href="${printUrl('order', o.id, '80')}" title="طباعة">🖨️</a></td></tr>`).join('')}</table>` : '<p class="muted">ماكو مبيعات بهالفترة</p>'}</div>`;
    $('#sgo').onclick = () => {
      const q = new URLSearchParams({ tab: 'sales', from: $('#sf').value, to: $('#st').value });
      if ($('#ss') && $('#ss').value) q.set('seller', $('#ss').value);
      page = 1; location.hash = `#/pos?${q}`;
    };
    ADM.pager($('#slist'), 'pos', r, () => { page = ADM.PAGE.pos || 1; sales(c, hashParams()); });
  }

  /* ---------- SIM card register ---------- */
  const localTime = (utc) => { const d = new Date(`${String(utc).replace(' ', 'T')}Z`); return Number.isNaN(d.getTime()) ? String(utc || '') : new Date(d.getTime() + 3 * 3600e3).toISOString().slice(0, 16).replace('T', ' '); };

  async function sims(c, hp) {
    const today = baghdadToday();
    const f = { q: hp.get('q') || '', from: hp.get('from') || today, to: hp.get('to') || hp.get('from') || today, carrier: hp.get('carrier') || '', region: hp.get('region') || '', seller: hp.get('seller') || '', registered: hp.get('registered') || '' };
    let r;
    try { r = await api(`/admin/pos/sims?${new URLSearchParams({ ...f, page })}`); }
    catch (e) { c.innerHTML = `<p class="muted">${esc(e.message)}</p>`; return; }
    c.innerHTML = `<div class="card panel">
        <div class="pos-simsearch"><input class="input" id="xq" value="${esc(f.q)}" placeholder="${esc(t('ابحث: رقم، سيريال، رقم المشتري، الاسم أو المستمسك'))}" autocomplete="off"><button class="sm-btn primary" id="xgo">🔍 ${t('بحث')}</button></div>
        <div class="fgrid3 pos-filter" style="margin-top:10px">
          <div class="field"><label>${t('من')}</label><input class="input num" type="date" id="xf" value="${esc(r.from)}" ${f.q ? 'disabled' : ''}></div>
          <div class="field"><label>${t('إلى')}</label><input class="input num" type="date" id="xt" value="${esc(r.to)}" ${f.q ? 'disabled' : ''}></div>
          <div class="field"><label>${t('الشركة')}</label><select class="input" id="xc"><option value="">${t('كل الشركات')}</option>${r.carriers.map((x) => `<option ${x === f.carrier ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></div>
          <div class="field"><label>${t('الخط لـ')}</label><select class="input" id="xg"><option value="">${t('كل المناطق')}</option>${Object.keys(REGIONS).map((k) => `<option value="${k}" ${k === f.region ? 'selected' : ''}>${esc(regionName(k, true))}</option>`).join('')}</select></div>
          ${r.all ? `<div class="field"><label>${t('البائع')}</label><select class="input" id="xs"><option value="">${t('الكل')}</option>${r.sellers.map((s) => `<option value="${s.id}" ${String(s.id) === f.seller ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div>` : ''}
        </div>
        <div class="row-actions"><label class="pos-check"><input type="checkbox" id="xr" ${f.registered === '0' ? 'checked' : ''}> ${t('غير المربوطة بس')}</label>
          ${f.q ? `<span class="muted">${t('البحث يشمل كل التواريخ')}</span>` : ''}
          <button class="sm-btn" id="xcsv">⬇️ ${t('تصدير Excel')}</button>${r.all ? `<button class="sm-btn" id="xcfg">⚙️ ${t('الشركات والفئات')}</button>` : ''}</div>
      </div>
      <div class="kpis">
        <div class="card kpi"><div class="lbl">${t('عدد السيمات')}</div><div class="val num">${fmt(r.sum.sold)}</div></div>
        <div class="card kpi"><div class="lbl">${t('مجموع البيع')}</div><div class="val num">${fmt(r.sum.revenue)} <small>د.ع</small></div></div>
        <div class="card kpi"><div class="lbl">${t('الربح الصافي')}</div><div class="val num">${fmt(r.sum.profit)} <small>د.ع</small></div></div>
        <div class="card kpi"><div class="lbl">${t('غير مربوطة')}</div><div class="val num">${fmt(r.sum.unregistered)}</div></div>
        <div class="card kpi"><div class="lbl">🟢 ${esc(regionName('krd', true))}</div><div class="val num">${fmt(r.sum.krd || 0)}</div></div>
        <div class="card kpi"><div class="lbl">🔵 ${esc(regionName('iq', true))}</div><div class="val num">${fmt(r.sum.iq || 0)}</div></div>
      </div>
      ${r.by_carrier.length ? `<div class="card panel"><h3>${t('حسب الشركة')}</h3><table class="t"><thead><tr><th>${t('الشركة')}</th><th>${t('عدد السيمات')}</th><th>${t('مجموع البيع')}</th><th>${t('الربح')}</th></tr></thead>
        ${r.by_carrier.map((x) => `<tr><td><b>${esc(x.carrier)}</b></td><td class="num">${fmt(x.n)}</td><td class="num">${fmt(x.revenue)}</td><td class="num">${fmt(x.profit)}</td></tr>`).join('')}</table></div>` : ''}
      <div class="card panel" id="xlist">${r.items.length ? `<table class="t"><thead><tr><th>${t('الوقت')}</th><th>${t('الشركة')}</th><th>${t('رقم السيم')}</th><th>${t('السيريال')}</th><th>${t('المشتري')}</th><th>${t('السعر')}</th><th>${t('الربح')}</th>${r.all ? `<th>${t('البائع')}</th>` : ''}<th></th></tr></thead>
        ${r.items.map((s, i) => `<tr${s.status !== 'sold' ? ' style="opacity:.5"' : ''}>
          <td class="num muted">${esc(localTime(s.created_at))}</td>
          <td><b>${esc(s.carrier)}</b>${s.vip ? ' ⭐' : ''}${s.region ? `<div class="sim-region ${s.region}">${esc(regionName(s.region, true))}</div>` : ''}<div class="muted">${t(LINE_TYPES[s.line_type] || '')}${s.package ? ` · <span data-raw>${esc(s.package)}</span>` : ''}</div></td>
          <td class="num" dir="ltr"><b>${esc(s.sim_number)}</b>${s.credit ? `<div class="muted">${t('رصيد مشحون بالسيم')}: ${fmt(s.credit)}</div>` : ''}</td>
          <td class="num" dir="ltr" style="font-size:12px">${esc(s.serial || '—')}</td>
          <td><span data-raw>${esc(s.buyer_name || '')}</span>${s.buyer_phone ? `<div class="num" dir="ltr">${esc(s.buyer_phone)}</div>` : ''}${s.id_number ? `<div class="muted">${t(ID_TYPES[s.id_type] || 'غيرها')}: <span class="num" data-raw>${esc(s.id_number)}</span></div>` : ''}${s.note ? `<div class="muted" data-raw>${esc(s.note)}</div>` : ''}</td>
          <td class="num"><b>${fmt(s.price)}</b></td>
          <td class="num">${fmt(s.price - s.cost)}</td>
          ${r.all ? `<td>${esc(s.seller_name || '—')}</td>` : ''}
          <td>${s.status !== 'sold' ? `<span class="muted">${t('ملغي')}</span>` : s.registered ? `<span class="pos-badge">✅ ${t('مربوط')}</span>` : `<button class="sm-btn" data-reg="${i}">⏳ ${t('ربطته')}</button>`}
            <a class="sm-btn" target="_blank" href="${printUrl('order', s.order_id, '80')}" title="طباعة">🖨️</a></td></tr>`).join('')}</table>` : `<p class="muted">${t('ماكو سيمات بهالبحث')}</p>`}</div>`;
    const go = () => {
      const q = new URLSearchParams({ tab: 'sims' });
      const qq = $('#xq').value.trim();
      if (qq) q.set('q', qq); else { q.set('from', $('#xf').value); q.set('to', $('#xt').value); }
      if ($('#xc').value) q.set('carrier', $('#xc').value);
      if ($('#xg').value) q.set('region', $('#xg').value);
      if ($('#xs') && $('#xs').value) q.set('seller', $('#xs').value);
      if ($('#xr').checked) q.set('registered', '0');
      page = 1; location.hash = `#/pos?${q}`;
    };
    $('#xgo').onclick = go;
    $('#xq').onkeydown = (e) => { if (e.key === 'Enter') go(); };
    $('#xq').oninput = (e) => { $('#xf').disabled = $('#xt').disabled = !!e.target.value.trim(); };
    ['#xc', '#xg', '#xs', '#xr', '#xf', '#xt'].forEach((s) => { if ($(s)) $(s).onchange = go; });
    $('#xcsv').onclick = () => csv(r.items, r.all);
    if ($('#xcfg')) $('#xcfg').onclick = editConfig;
    c.querySelectorAll('[data-reg]').forEach((b) => b.onclick = async () => {
      const s = r.items[Number(b.dataset.reg)];
      try { await api(`/admin/pos/sims/${s.id}`, { method: 'POST', body: { registered: true } }); toast(t('تم')); sims(c, hashParams()); }
      catch (e) { toast(e.message); }
    });
    ADM.pager($('#xlist'), 'sims', r, () => { page = ADM.PAGE.sims || 1; sims(c, hashParams()); });
  }

  // The register as a spreadsheet (Excel reads UTF-8 CSV with the BOM; numbers stay text so leading zeros are kept).
  function csv(rows, all) {
    const head = [t('الوقت'), t('الشركة'), t('رقم السيم'), t('السيريال'), t('اسم المشتري'), t('رقم موبايل المشتري'), t('نوع المستمسك'), t('رقم المستمسك'), t('نوع الخط'), t('الخط لـ'),
      t('الباقة أو العرض'), t('رصيد مشحون بالسيم'), t('السعر'), t('الربح'), t('رقم مميز'), t('مربوط'), ...(all ? [t('البائع')] : []), t('ملاحظة'), '#'];
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const txt = (v) => (v ? `"=""${String(v).replace(/"/g, '')}"""` : '""');
    const lines = rows.map((s) => [q(localTime(s.created_at)), q(s.carrier), txt(s.sim_number), txt(s.serial), q(s.buyer_name), txt(s.buyer_phone), q(s.id_type ? t(ID_TYPES[s.id_type]) : ''), txt(s.id_number),
      q(t(LINE_TYPES[s.line_type] || '')), q(regionName(s.region, true)), q(s.package), s.credit, s.price, s.price - s.cost, s.vip ? '"⭐"' : '""', s.status !== 'sold' ? q(t('ملغي')) : s.registered ? '"✅"' : '""',
      ...(all ? [q(s.seller_name)] : []), q(s.note), s.order_id].join(','));
    const blob = new Blob([`﻿${head.map(q).join(',')}\n${lines.join('\n')}`], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `sims-${baghdadToday()}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  async function editConfig() {
    try { await config(true); } catch (e) { return toast(e.message); }
    modal(`⚙️ ${t('الشركات والفئات')}`, `<div class="field"><label>${t('الشركات (كل وحدة بسطر)')}</label><textarea class="input" name="carriers" rows="8">${esc(cfg.carriers.join('\n'))}</textarea></div>
      <div class="field"><label>${t('فئات الكارتات (كل وحدة بسطر)')}</label><textarea class="input num" name="values" dir="ltr" rows="5">${esc(cfg.card_values.join('\n'))}</textarea></div>
      <div class="row-actions"><button class="sm-btn primary" data-ok style="flex:1">${t('حفظ')}</button></div>`, (m, close) => {
      m.querySelector('[data-ok]').onclick = async () => {
        try {
          cfg = await api('/admin/pos/config', { method: 'POST', body: { carriers: m.querySelector('[name=carriers]').value.split('\n'), card_values: m.querySelector('[name=values]').value.split('\n') } });
          toast(t('تم الحفظ')); close(); pos();
        } catch (e) { toast(e.message); }
      };
    });
  }

  Object.assign(ADM, { pos });
})();
