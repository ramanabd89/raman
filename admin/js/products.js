/* Admin products, variants, bulk pricing, presets, tags, restock, and stock movements. */
(() => {
  'use strict';
  const ADM = window.ADM;
  const { $, esc, fmt, pg, pager, safeImg, ERR, state, api, toast, upload, layout, modal, imgField, bindUploads, langFields, bindLangTabs } = ADM;

  const isSeller = () => state.me && state.me.user.role === 'seller';
  const catName = (id) => { const c = state.catsCache.find((x) => x.id === id); if (!c) return '—'; const p = state.catsCache.find((x) => x.id === c.parent_id); return p ? `${p.name_ku} › ${c.name_ku}` : c.name_ku; };
  const catOptions = (sel, allowTopOnly = false) => state.catsCache.filter((c) => !allowTopOnly || !c.parent_id)
    .map((c) => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${esc(c.parent_id ? '— ' + catName(c.id) : c.name_ku)}</option>`).join('');

  // ---- covers / screen protectors: stock per phone model ----
  // the iPhone grid: generation → [regular, small/large/thin, Pro, Pro Max]
  const IPHONE_GENS = [['11', ['11', null, '11 Pro', '11 Pro Max']], ['12', ['12', '12 mini', '12 Pro', '12 Pro Max']], ['13', ['13', '13 mini', '13 Pro', '13 Pro Max']],
    ['14', ['14', '14 Plus', '14 Pro', '14 Pro Max']], ['15', ['15', '15 Plus', '15 Pro', '15 Pro Max']], ['16', ['16', '16 Plus', '16 Pro', '16 Pro Max']], ['17', ['17', 'Air', '17 Pro', '17 Pro Max']]];
  const COVER_RE = /كفر|كڤر|کەڤەر|cover|case|غلاف|غطاء|جراب|بەرگ|قاب|protect|حماية|پاراستن|glass|اسكرين|سكرين|لزق/i;
  /** a category (or its parent) for covers / screen protectors */
  const isCoverCat = (id) => {
    const c = state.catsCache.find((x) => x.id === Number(id)); if (!c) return false;
    const par = state.catsCache.find((x) => x.id === c.parent_id);
    return COVER_RE.test([c, par].filter(Boolean).map((x) => `${x.name_ku} ${x.name_ar || ''} ${x.name_en || ''}`).join(' '));
  };
  /** "آيفون ١٣ برو ماكس" / "iphone13promax" → "iphone 13 pro max" (to match what staff type against model names) */
  const normModel = (t) => String(t || '').toLowerCase()
    .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
    .replace(/(آيفون|ايفون|أيفون|ئایفۆن|ایفون)/g, ' iphone ').replace(/(برو|پرۆ)/g, ' pro ').replace(/(ماكس|ماکس)/g, ' max ')
    .replace(/(بلس|پلەس|پلس)/g, ' plus ').replace(/(الترا|ئەلترا)/g, ' ultra ').replace(/(ميني|مینی)/g, ' mini ')
    .replace(/promax/g, 'pro max').replace(/[^a-z0-9\u0600-\u06FF]+/g, ' ').replace(/(\d)([a-z])/g, '$1 $2').replace(/([a-z])(\d)/g, '$1 $2')
    .replace(/\s+/g, ' ').trim();
  /** every word of the search is in the model name (numbers exactly) */
  const modelHit = (label, q) => { const qt = normModel(q).split(' ').filter(Boolean); if (!qt.length) return false; const lt = normModel(label).split(' '); return qt.every((t) => lt.includes(t)); };

  /** each option with its stock (a cover: how many of each phone model); the ones matching the search come first, highlighted */
  const varChips = (p, q) => {
    const vs = (p.variants || []).map((v) => ({ v, hit: !!q.trim() && modelHit(v.label, q) }));
    vs.sort((a, b) => b.hit - a.hit);
    const shown = vs.slice(0, 14);
    return `<div class="vchips">${shown.map(({ v, hit }) => `<span class="vchip${hit ? ' hit' : ''}${v.stock <= 0 ? ' out' : ''}" dir="ltr"><span>${esc(String(v.label).replace(/^iphone\s+/i, ''))}</span><b class="num">${v.stock}</b></span>`).join('')}${vs.length > shown.length ? `<span class="vchip more">+${vs.length - shown.length}</span>` : ''}</div>`;
  };

  async function products() {
    state.settingsCache = await api('/admin/settings').catch(() => ({}));
    const c = layout('products', 'المنتجات', `<input class="input" id="pq" placeholder="بحث..."><button class="btn btn-primary" id="addP">+ منتج جديد</button>`);
    state.catsCache = await api('/admin/categories');
    state.tagsCache = await api('/admin/tags').catch(() => []);
    if (!state.productsCache.length) state.productsCache = await api('/admin/products?limit=200').then((r) => r.items).catch(() => []);
    const load = async () => {
      const pr = await api(`/admin/products?q=${encodeURIComponent($('#pq').value)}&${pg('products')}`);
      const list = pr.items;
      setTimeout(() => pager(c, 'products', pr, load), 0);
      c.innerHTML = `<div class="card panel"><table class="t"><thead><tr><th></th><th>الاسم</th><th>القسم</th><th>السعر</th><th>المخزون</th><th>المبيعات</th><th>الحالة</th><th></th></tr></thead><tbody>
        ${list.map((p) => `<tr>
          <td><img src="${safeImg(p.image)}"></td>
          <td><b>${esc(p.name_ku)}</b><br><span class="muted">${esc(p.name_en || '')}</span>${p.has_variants ? varChips(p, $('#pq').value) : ''}
            <div>${p.is_used ? `<span class="pill" style="background:#CCFBF1;color:#0F766E">♻️ مستعمل ${esc(p.condition_grade || '')}${p.battery_health ? ` · 🔋${p.battery_health}%` : ''}</span> ` : ''}${p.model_code ? `<span class="pill num" dir="ltr">${esc(p.model_code)}</span> ` : ''}${!p.active ? '<span class="pill" style="background:var(--red-soft);color:var(--red)">مسودة مخفية</span> ' : ''}${p.featured ? '<span class="pill">مميز</span> ' : ''}${p.flash_sale ? '<span class="pill" style="background:var(--red-soft);color:var(--red)">تخفيض سريع</span> ' : ''}${p.trending ? '<span class="pill" style="background:#EEF0F4;color:var(--ink)">رائج</span>' : ''}${p.low_margin ? ' <span class="pill" style="background:var(--red-soft);color:var(--red)" title="الربح أقل من الحد الأدنى بالإعدادات">⚠️ ربح قليل</span>' : ''}${!isSeller() && p.cost_price == null && !(p.variants || []).some((v) => v.cost_price != null) ? ' <span class="pill" style="background:#FFF4E5;color:#D97706" title="بدون سعر الشراء ما ينحسب الربح">بدون سعر شراء</span>' : ''}</div></td>
          <td>${esc(catName(p.category_id))}</td>
          <td class="num">${p.has_variants ? '<span class="muted">من </span>' : ''}<b>${fmt(p.price)}</b>${p.old_price ? `<br><s class="muted">${fmt(p.old_price)}</s>` : ''}${p.has_variants ? `<br><span class="muted">${p.variants.length} أنواع</span>` : ''}${p.usd_priced ? `<br><span class="pill" style="background:#E6F7EF;color:var(--green)">$${fmt(p.has_variants ? Math.min(...p.variants.map((v) => v.price_usd || Infinity)) : p.price_usd)}</span>` : ''}</td>
          <td class="num" style="font-weight:800;color:${p.stock === 0 ? 'var(--red)' : p.stock <= 3 ? '#D97706' : 'inherit'}">${p.stock}${isSeller() ? '' : `<br><button class="sm-btn" data-restock="${p.id}" style="margin-top:4px;font-size:12px">+ إضافة</button>`}</td>
          <td class="num">${p.sold}</td>
          <td>${p.active ? '<span class="st delivered">ظاهر</span>' : '<span class="st cancelled">مخفي</span>'}</td>
          <td><div class="row-actions">${!isSeller() || p.mine ? `<button class="sm-btn" data-edit="${p.id}">تعديل</button>` : ''}${isSeller() ? '' : `<button class="sm-btn danger" data-del="${p.id}">حذف</button>`}</div></td>
        </tr>`).join('')}</tbody></table></div>`;
      state.productsCache = list;
      c.querySelectorAll('[data-edit]').forEach((b) => b.onclick = () => productForm(list.find((p) => p.id === Number(b.dataset.edit)), load));
      c.querySelectorAll('[data-restock]').forEach((b) => b.onclick = () => restockForm(list.find((p) => p.id === Number(b.dataset.restock)), load));
      c.querySelectorAll('[data-del]').forEach((b) => b.onclick = async () => {
        if (!confirm('حذف المنتج نهائياً؟')) return;
        await api(`/admin/products/${b.dataset.del}`, { method: 'DELETE' }); toast('تم الحذف'); load();
      });
    };
    $('#addP').onclick = () => productForm(null, load);
    let deb; $('#pq').oninput = () => { clearTimeout(deb); deb = setTimeout(load, 300); };
    load();
  }

  function productForm(p, done) {
    const isNew = !p; p = p || { active: true, stock: 10, images: [] };
    let gallery = [...(p.images || [])];
    modal(isNew ? 'منتج جديد' : 'تعديل المنتج', `<form id="pf">
      <div class="fgrid">
        ${langFields('name', p, 'اسم المنتج *')}
        <div class="field"><label>القسم</label><select class="input" name="category_id"><option value="">—</option>${catOptions(p.category_id)}</select></div>
        <div class="field"><label>الماركة</label><input class="input" name="brand" value="${esc(p.brand || '')}" placeholder="Apple, Samsung..."></div>
        <div class="field phone-only"><label>🔢 رمز الموديل (للبحث)</label><input class="input num" name="model_code" dir="ltr" maxlength="60" value="${esc(p.model_code || '')}" placeholder="A2894, SM-S928B, 2311DRK48G"></div>
        <div class="field full bymodel-box" id="byModelBox">
          <label class="usd-toggle"><input type="checkbox" id="byModel"> 📱 كفر / شاشة حماية — الكمية حسب موديل الموبايل</label>
          <div id="modelPanel" hidden>
            <p class="muted" style="font-size:12px;margin:6px 0 8px">اضغط على الموديل وأكتب كم قطعة عندك منه. الزبون يختار موديله بصفحة المنتج، ولمّا يبحث «13 pro max» يطلعله هذا المنتج.</p>
            <div class="mgrid-wrap"><table class="mgrid" id="mGrid"></table></div>
            <div class="m-tools"><button type="button" class="sm-btn" id="mAllProMax">⚡ كل Pro Max</button>
              <input class="input sm" id="mIn" list="compatList" autocomplete="off" placeholder="موديل ثاني: Galaxy S24 Ultra, Redmi Note 13 Pro"><button type="button" class="sm-btn primary" id="mAdd">+ إضافة</button></div>
            <div id="mRows"></div>
          </div>
        </div>
        <div class="field full used-box phone-only">
          <label class="usd-toggle"><input type="checkbox" name="is_used" id="isUsed" ${p.is_used ? 'checked' : ''}> ♻️ موبايل مستعمل / مجدد</label>
          <div class="used-fields" id="usedFields" ${p.is_used ? '' : 'hidden'}>
            <div class="fgrid3">
              <div><span class="attr-lbl">تقييم الحالة *</span><select class="input sm" name="condition_grade"><option value="">—</option>${[['A+', 'A+ ممتاز مثل الجديد'], ['A', 'A نظيف'], ['B', 'B جيد'], ['C', 'C مقبول']].map(([k, l]) => `<option value="${k}" ${p.condition_grade === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
              <div><span class="attr-lbl">صحة البطارية %</span><input class="input sm num" type="number" min="1" max="100" name="battery_health" value="${p.battery_health ?? ''}"></div>
              <div><span class="attr-lbl">ضمان المحل (يوم)</span><input class="input sm num" type="number" min="0" max="730" name="used_warranty_days" value="${p.used_warranty_days ?? 30}"></div>
              <label class="g5"><input type="checkbox" name="has_box" ${p.has_box ? 'checked' : ''}> 📦 الكرتونة موجودة</label>
              <label class="g5"><input type="checkbox" name="has_charger" ${p.has_charger ? 'checked' : ''}> 🔌 الشاحن موجود</label>
            </div>
            <div class="fgrid3" style="margin-top:8px">${[['ku', 'کوردی'], ['ar', 'عربي'], ['en', 'English']].map(([l, n]) => `<div><span class="attr-lbl">ملاحظات الشكل (${n})</span><textarea class="input sm" rows="2" name="cosmetic_notes_${l}" placeholder="${l === 'en' ? 'Small scratch on the frame' : 'خدش صغير بالإطار'}">${esc(p[`cosmetic_notes_${l}`] || '')}</textarea></div>`).join('')}</div>
            <p class="muted" style="font-size:12px;margin:6px 0 0">صوّر الجهاز الحقيقي (أمام، خلف، الإطار) وأضفها بالصور الإضافية — الزبون يشوف نفس الجهاز اللي يشتريه.</p>
          </div>
        </div>
        <div class="field full"><label class="usd-toggle"><input type="checkbox" name="usd_priced" ${p.usd_priced ? 'checked' : ''}> 💵 السعر بالدولار — يتحدث تلقائياً مع سعر الصرف ${Number(state.settingsCache.usd_rate) ? `(${fmt(state.settingsCache.usd_rate)} د.ع لكل $)` : '<b style="color:var(--red)">(حدد سعر الصرف من الإعدادات أولاً)</b>'}</label></div>
        <div class="field"><label data-cur-label="السعر">السعر (د.ع) *</label><input class="input num" type="number" min="0" step="any" name="price" value="${p.usd_priced ? (p.price_usd ?? '') : (p.price ?? '')}" required><div class="muted usd-hint" data-hint="price"></div></div>
        <div class="field"><label data-cur-label="السعر القديم (للخصم)">السعر القديم (للخصم)</label><input class="input num" type="number" min="0" step="any" name="old_price" value="${p.usd_priced ? (p.old_price_usd ?? '') : (p.old_price ?? '')}"><div class="muted usd-hint" data-hint="old_price"></div></div>
        <div class="field stock-field"><label>المخزون</label><input class="input num" type="number" min="0" name="stock" value="${p.stock ?? 0}"></div>
        ${isSeller() ? '' : `<div class="field"><label>سعر الشراء (د.ع) — سري، لحساب الربح</label><input class="input num" type="number" min="0" name="cost_price" value="${p.cost_price ?? ''}" placeholder="اختياري"><div class="muted usd-hint" id="marginHint"></div></div>`}
        <div class="field"><label>عدد المبيعات</label><div class="input num" style="display:flex;align-items:center;background:#F2F3F6" title="ينحسب تلقائياً من الطلبات">${p.sold ?? 0} <span class="muted" style="margin-inline-start:8px;font-size:13px">(تلقائي من الطلبات)</span></div></div>
        <div class="field full var-field"><label>الأنواع (السعة / اللون) — اختياري. إذا أضفت أنواعاً، السعر والمخزون يؤخذان منها</label>
          <div id="variants"></div><button type="button" class="sm-btn" id="addVar">+ إضافة نوع</button> <button type="button" class="sm-btn primary" id="genVar">⚡ توليد من القوالب</button><div id="genBox"></div></div>
        <div class="field full"><label>🎬 فيديو المنتج (اختياري) — رابط تيك توك / يوتيوب / انستغرام، أو رابط ملف mp4</label><input class="input" name="video_url" dir="ltr" value="${esc(p.video_url || '')}" placeholder="https://www.tiktok.com/@shop/video/..."></div>
        ${imgField('image', p.image, 'الصورة الرئيسية')}
        <div class="field full"><label>صور إضافية</label><label class="sm-btn" style="cursor:pointer;display:inline-block">+ إضافة صور<input type="file" accept="image/*" multiple hidden id="galUp"></label><div class="gallery-list" id="gal"></div></div>
        ${langFields('desc', p, 'الوصف', true)}
        <div class="field full finder-box phone-only"><label>✨ بيانات «ساعدني أختار موبايل» — للموبايلات فقط (اتركها فارغة للإكسسوارات)</label>
          <div class="fgrid3">
            <div><span class="attr-lbl">النظام</span><select class="input sm" data-attr="os"><option value="">ليس موبايل</option><option value="ios" ${p.attrs?.os === 'ios' ? 'selected' : ''}>iOS (آيفون)</option><option value="android" ${p.attrs?.os === 'android' ? 'selected' : ''}>Android</option></select></div>
            <div><span class="attr-lbl">الفئة</span><select class="input sm" data-attr="tier">${[['flagship', 'فئة عليا (رائد)'], ['upper', 'فوق المتوسط'], ['mid', 'متوسط'], ['entry', 'اقتصادي']].map(([k, l]) => `<option value="${k}" ${(p.attrs?.tier || 'mid') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
            ${[['ram', 'الرام GB'], ['storage', 'المساحة GB'], ['battery', 'البطارية mAh'], ['camera', 'الكاميرا MP'], ['screen', 'الشاشة إنش'], ['charging', 'الشحن W']].map(([k, l]) => `<div><span class="attr-lbl">${l}</span><input class="input sm num" type="number" step="any" min="0" data-attr="${k}" value="${p.attrs?.[k] ?? ''}"></div>`).join('')}
            <label class="g5"><input type="checkbox" data-attr="g5" ${p.attrs?.g5 ? 'checked' : ''}> 5G</label>
          </div></div>
        <div class="field full"><label>📋 المواصفات (تظهر كجدول بصفحة المنتج)</label><div id="specs"></div><button type="button" class="sm-btn" id="addSpec">+ إضافة مواصفة</button>
          <span class="muted" style="font-size:12px;margin-inline-start:8px">مثل: الذاكرة 256GB · الرام 8GB · البطارية 4500mAh · الضمان سنة</span></div>
        <div class="field full compat-box" id="compatBox"><label>📱 الموبايلات المناسبة (للإكسسوارات) — اكتب الموديل واضغط Enter</label>
          <div class="tag-input" id="compatTags"></div>
          <input class="input" id="compatIn" list="compatList" autocomplete="off" placeholder="iPhone 15 Pro Max, Galaxy S24 Ultra, Redmi Note 13 Pro"><datalist id="compatList"></datalist>
          <p class="muted" style="font-size:12px;margin:4px 0 0">اتركها فارغة للإكسسوارات العامة (شاحن، كيبل USB-C، باور بانك) — المتجر يطابقها تلقائياً.</p></div>
        ${state.tagsCache.length ? `<div class="field full"><label>🔖 الملصقات</label><div class="toggles">${state.tagsCache.map((t) => `<label><input type="checkbox" data-tag="${t.id}" ${(p.tag_ids || []).includes(t.id) ? 'checked' : ''}> <span class="pill" style="background:${esc(t.color)}22;color:${esc(t.color)}">${esc(t.name_ku)}</span></label>`).join('')}</div></div>` : ''}
        <div class="field full"><label>🛍️ "يشترونها سوية" — اختر حتى 4 منتجات (إذا تركته فارغاً، يُختار تلقائياً من مشتريات الزبائن)</label>
          <input class="input" id="bundleSearch" placeholder="ابحث عن منتج..." style="height:40px;margin-bottom:6px"><div class="bundle-box" id="bundleBox"></div></div>
      </div>
      <div class="toggles">
        <label><input type="checkbox" name="active" ${p.active ? 'checked' : ''}> ظاهر في المتجر</label>
        <label><input type="checkbox" name="featured" ${p.featured ? 'checked' : ''}> ⭐ مميز</label>
        <label><input type="checkbox" name="trending" ${p.trending ? 'checked' : ''}> 🔥 رائج</label>
        <label><input type="checkbox" name="flash_sale" ${p.flash_sale ? 'checked' : ''}> ⚡ تخفيض سريع</label>
      </div>
      <button class="btn btn-primary btn-block">حفظ</button></form>`, (m, close) => {
      bindUploads(m); bindLangTabs(m);
      let variants = (p.variants || []).map((v) => (p.usd_priced ? { ...v, price: v.price_usd, old_price: v.old_price_usd } : { ...v }));
      const isUsd = () => m.querySelector('[name=usd_priced]').checked;
      const rate = Number(state.settingsCache.usd_rate) || 0;
      const step = Math.max(1, Number(state.settingsCache.usd_round) || 250);
      const toIqd = (usd) => (Number(usd) ? Math.round((Number(usd) * rate) / step) * step : 0);
      const refreshCur = () => {
        const usd = isUsd();
        m.querySelectorAll('[data-cur-label]').forEach((l) => { l.textContent = `${l.dataset.curLabel} (${usd ? '$' : 'د.ع'})${l.dataset.curLabel === 'السعر' ? ' *' : ''}`; });
        m.querySelectorAll('[data-hint]').forEach((h) => { const v = m.querySelector(`[name=${h.dataset.hint}]`).value; h.textContent = usd && rate && Number(v) ? `= ${fmt(toIqd(v))} د.ع` : ''; });
        const th = m.querySelectorAll('.var-table th');
        if (th.length) { th[1].textContent = `السعر (${usd ? '$' : 'د.ع'})`; th[2].textContent = `السعر القديم (${usd ? '$' : 'د.ع'})`; }
      };
      const conv = (v, toUsd) => { const n = Number(v); if (!n) return v; return toUsd ? Math.round((n / rate) * 100) / 100 : toIqd(n); };
      m.querySelector('[name=usd_priced]').onchange = (e) => {
        if (e.target.checked && !rate) { e.target.checked = false; return toast(ERR.usd_rate_missing); }
        const toUsd = e.target.checked;
        ['price', 'old_price'].forEach((n) => { const el = m.querySelector(`[name=${n}]`); el.value = conv(el.value, toUsd); });
        variants.forEach((v) => { v.price = conv(v.price, toUsd); v.old_price = conv(v.old_price, toUsd); });
        drawVars();
      };
      ['price', 'old_price'].forEach((n) => m.querySelector(`[name=${n}]`).addEventListener('input', refreshCur));
      const drawVars = () => {
        const box = m.querySelector('#variants');
        box.innerHTML = variants.length ? `<table class="t var-table"><thead><tr><th>النوع (مثل 256GB · أسود)</th><th>السعر</th><th>السعر القديم</th><th>المخزون</th>${isSeller() ? '' : '<th>سعر الشراء</th>'}<th>SKU</th><th></th></tr></thead><tbody>${variants.map((v, i) => `<tr>
          <td><input class="input sm" dir="ltr" data-v="${i}" data-k="label" value="${esc(v.label || '')}"></td>
          <td><input class="input sm num" type="number" min="0" step="any" data-v="${i}" data-k="price" value="${v.price ?? ''}"></td>
          <td><input class="input sm num" type="number" min="0" step="any" data-v="${i}" data-k="old_price" value="${v.old_price ?? ''}"></td>
          <td><input class="input sm num" type="number" min="0" data-v="${i}" data-k="stock" value="${v.stock ?? 0}"></td>
          ${isSeller() ? '' : `<td><input class="input sm num" type="number" min="0" data-v="${i}" data-k="cost_price" value="${v.cost_price ?? ''}" placeholder="د.ع"></td>`}
          <td><input class="input sm num" dir="ltr" maxlength="60" data-v="${i}" data-k="sku" value="${esc(v.sku || '')}"></td>
          <td><button type="button" class="sm-btn danger" data-rmv="${i}">×</button></td></tr>`).join('')}</tbody></table>` : '';
        box.querySelectorAll('[data-v]').forEach((inp) => inp.oninput = () => { variants[inp.dataset.v][inp.dataset.k] = inp.value; });
        box.querySelectorAll('[data-rmv]').forEach((b) => b.onclick = () => { variants.splice(Number(b.dataset.rmv), 1); drawVars(); });
        const hasV = variants.length > 0;
        ['price', 'old_price', 'stock'].forEach((n) => { const el = m.querySelector(`[name=${n}]`); el.disabled = hasV; el.closest('.field').style.opacity = hasV ? .45 : 1; });
        m.querySelector('[name=price]').required = !hasV;
        refreshCur();
      };
      // ---- covers / screen protectors: one row per phone model with its own quantity (saved as variants, so stock is per model and search finds the model) ----
      let byModel = false; let touched = false;
      let rows = [];
      const firstVar = variants[0] || {};
      const fieldOf = (n) => m.querySelector(`[name=${n}]`).closest('.field');
      const applyMode = () => {
        m.querySelector('#byModel').checked = byModel;
        m.querySelector('#modelPanel').hidden = !byModel;
        m.querySelectorAll('.phone-only, .var-field').forEach((el) => { el.hidden = byModel; });
        fieldOf('stock').hidden = byModel;
        const cb = m.querySelector('#compatBox'); if (cb) cb.hidden = byModel || !!m.querySelector('[data-attr=os]').value;
        if (byModel) { const u = m.querySelector('#isUsed'); if (u.checked) { u.checked = false; m.querySelector('#usedFields').hidden = true; } m.querySelector('[data-attr=os]').value = ''; }
      };
      const total = () => rows.reduce((a, r) => a + (Number(r.stock) || 0), 0);
      const findRow = (label) => rows.findIndex((r) => r.label.toLowerCase() === label.toLowerCase());
      const drawModels = () => {
        m.querySelector('#mGrid').innerHTML = `<thead><tr><th></th><th>عادي</th><th>mini / Plus / Air</th><th>Pro</th><th>Pro Max</th></tr></thead><tbody>${IPHONE_GENS.map(([g, cells]) => `<tr><th class="num">${g}</th>${cells.map((x) => {
          if (!x) return '<td></td>';
          const label = `iPhone ${x}`; const i = findRow(label);
          return `<td><button type="button" class="mchip${i >= 0 ? ' on' : ''}" data-m="${esc(label)}" dir="ltr">${esc(x)}${i >= 0 ? `<b class="num">${Number(rows[i].stock) || 0}</b>` : ''}</button></td>`;
        }).join('')}</tr>`).join('')}</tbody>`;
        m.querySelector('#mRows').innerHTML = rows.length ? `<table class="t m-rows"><thead><tr><th>الموديل</th><th>الكمية</th><th></th></tr></thead><tbody>${rows.map((r, i) => `<tr>
          <td dir="ltr"><b>${esc(r.label)}</b></td>
          <td><input class="input sm num" type="number" min="0" data-mq="${i}" value="${Number(r.stock) || 0}"></td>
          <td><button type="button" class="sm-btn danger" data-mrm="${i}">×</button></td></tr>`).join('')}</tbody></table>
          <div class="m-total">المجموع: <b class="num">${total()}</b> قطعة · <span class="num">${rows.length}</span> موديل</div>` : '<p class="muted" style="font-size:13px">ما أضفت موديلات بعد</p>';
        m.querySelectorAll('[data-m]').forEach((b) => b.onclick = () => {
          const i = findRow(b.dataset.m);
          if (i >= 0) { if (Number(rows[i].stock) && !confirm(`حذف ${b.dataset.m}؟`)) return; rows.splice(i, 1); } else rows.push({ label: b.dataset.m, stock: 1 });
          drawModels();
          const q = m.querySelector(`[data-mq="${findRow(b.dataset.m)}"]`); if (q) { q.focus(); q.select(); }
        });
        m.querySelectorAll('[data-mq]').forEach((inp) => inp.oninput = () => {
          rows[inp.dataset.mq].stock = inp.value;
          const chip = m.querySelector(`[data-m="${CSS.escape(rows[inp.dataset.mq].label)}"] b`); if (chip) chip.textContent = Number(inp.value) || 0;
          m.querySelector('.m-total b').textContent = total();
        });
        m.querySelectorAll('[data-mrm]').forEach((b) => b.onclick = () => { rows.splice(Number(b.dataset.mrm), 1); drawModels(); });
      };
      const addModel = (v) => {
        v = String(v || '').trim().replace(/\s+/g, ' ');
        if (!v) return;
        if (findRow(v) >= 0) return toast('هذا الموديل مضاف');
        if (rows.length >= 60) return toast('60 موديل كحد أقصى');
        rows.push({ label: v, stock: 1 }); m.querySelector('#mIn').value = ''; drawModels();
      };
      m.querySelector('#mAdd').onclick = () => addModel(m.querySelector('#mIn').value);
      m.querySelector('#mIn').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); addModel(e.target.value); } };
      m.querySelector('#mAllProMax').onclick = () => { IPHONE_GENS.forEach(([, c]) => { const l = `iPhone ${c[3]}`; if (findRow(l) < 0) rows.push({ label: l, stock: 0 }); }); drawModels(); };
      /** switch on: the options (or the compatible phones) become model rows; switch off: the rows go back to ordinary options */
      const setMode = (on) => {
        if (on === byModel) return;
        const priceEl = m.querySelector('[name=price]');
        if (on) {
          if (variants.length) {
            if (!Number(priceEl.value)) priceEl.value = Math.min(...variants.map((v) => Number(v.price) || Infinity).filter(Number.isFinite)) || '';
            rows = variants.map((v) => ({ id: v.id, label: String(v.label || '').trim(), stock: Number(v.stock) || 0, sku: v.sku, cost_price: v.cost_price })).filter((r) => r.label);
            variants = [];
          } else if (compat.length && !rows.length) {
            rows = compat.map((l) => ({ label: l, stock: 0 }));
            toast('اكتب الكمية لكل موديل');
          }
        } else {
          variants = rows.map((r) => ({ id: r.id, label: r.label, price: priceEl.value, old_price: '', stock: Number(r.stock) || 0, sku: r.sku || '', cost_price: r.cost_price ?? (m.querySelector('[name=cost_price]')?.value || '') }));
          rows = [];
        }
        byModel = on; applyMode(); drawModels(); drawVars();
      };
      m.querySelector('#byModel').onchange = (e) => { touched = true; setMode(e.target.checked); };
      m.querySelector('[name=category_id]').addEventListener('change', (e) => { if (!touched && !m.querySelector('[data-attr=os]').value) setMode(isCoverCat(e.target.value)); });
      // an existing cover opens with its models; a new product switches on when a covers category is picked
      const compatLow = (p.compatible_models || []).map((x) => x.toLowerCase());
      if (!p.is_used && !p.attrs?.os && variants.length && (isCoverCat(p.category_id) || variants.every((v) => compatLow.includes(String(v.label).toLowerCase())))) {
        rows = variants.map((v) => ({ id: v.id, label: v.label, stock: Number(v.stock) || 0, sku: v.sku, cost_price: v.cost_price }));
        variants = [];
        const set = (n, val) => { const el = m.querySelector(`[name=${n}]`); if (el && (el.value === '' || el.value === undefined) && val != null && val !== '') el.value = val; };
        set('price', firstVar.price); set('old_price', firstVar.old_price); set('cost_price', firstVar.cost_price);
        byModel = true; applyMode();
      } // a simple cover with one stock number stays as it is until the owner switches it on
      drawModels();
      drawVars();
      m.querySelector('#addVar').onclick = () => { variants.push({ label: '', price: '', old_price: '', stock: 0 }); drawVars(); };
      m.querySelector('#genVar').onclick = () => {
        let pres = []; try { pres = JSON.parse(state.settingsCache.variant_presets || '[]'); } catch { pres = []; }
        if (!pres.length) return toast('أضف قوالب من صفحة «قوالب الأنواع والسعات» أولاً');
        const box = m.querySelector('#genBox');
        box.innerHTML = `<div class="gen-box">${pres.map((g, gi) => `<div><b>${esc(g.name)}</b><div class="toggles" style="margin:6px 0 10px">${g.values.map((v) => `<label><input type="checkbox" data-g="${gi}" value="${esc(v)}"> ${esc(v)}</label>`).join('')}</div></div>`).join('')}
          <button type="button" class="sm-btn primary" id="genGo">إضافة الأنواع</button></div>`;
        box.querySelector('#genGo').onclick = () => {
          const picked = pres.map((g, gi) => [...box.querySelectorAll(`[data-g="${gi}"]:checked`)].map((x) => x.value)).filter((a) => a.length);
          if (!picked.length) return toast('اختر قيمة واحدة على الأقل');
          const combos = picked.reduce((acc, vals) => acc.flatMap((a) => vals.map((v) => (a ? `${a} · ${v}` : v))), ['']);
          const basePrice = m.querySelector('[name=price]').value;
          for (const label of combos) if (!variants.some((v) => v.label === label)) variants.push({ label, price: basePrice, old_price: '', stock: 0, cost_price: '' });
          box.innerHTML = ''; drawVars();
        };
      };
      let specs = (p.specs || []).map((x) => ({ ...x }));
      const drawSpecs = () => {
        m.querySelector('#specs').innerHTML = specs.length ? `<table class="t var-table">${specs.map((x, i) => `<tr>
          <td><input class="input sm" data-s="${i}" data-k="k" value="${esc(x.k)}" placeholder="الذاكرة"></td>
          <td><input class="input sm" data-s="${i}" data-k="v" value="${esc(x.v)}" placeholder="256GB" dir="auto"></td>
          <td><button type="button" class="sm-btn danger" data-rms="${i}">×</button></td></tr>`).join('')}</table>` : '';
        m.querySelectorAll('[data-s]').forEach((inp) => inp.oninput = () => { specs[inp.dataset.s][inp.dataset.k] = inp.value; });
        m.querySelectorAll('[data-rms]').forEach((b) => b.onclick = () => { specs.splice(Number(b.dataset.rms), 1); drawSpecs(); });
      };
      drawSpecs();
      m.querySelector('#addSpec').onclick = () => { specs.push({ k: '', v: '' }); drawSpecs(); };
      let bundle = [...(p.bundle_ids || [])];
      const drawBundle = () => {
        const q = m.querySelector('#bundleSearch').value.trim().toLowerCase();
        const list = state.productsCache.filter((x) => x.id !== p.id && (bundle.includes(x.id) || !q || `${x.name_ku} ${x.name_en || ''} ${x.brand || ''}`.toLowerCase().includes(q))).slice(0, 40);
        m.querySelector('#bundleBox').innerHTML = list.map((x) => `<label class="${bundle.includes(x.id) ? 'on' : ''}"><input type="checkbox" data-b="${x.id}" ${bundle.includes(x.id) ? 'checked' : ''}><img src="${safeImg(x.image)}"><span>${esc(x.name_ku)}</span></label>`).join('');
        m.querySelectorAll('[data-b]').forEach((cb) => cb.onchange = () => {
          const id = Number(cb.dataset.b);
          if (cb.checked) { if (bundle.length >= 4) { cb.checked = false; return toast('4 منتجات كحد أقصى'); } bundle.push(id); } else bundle = bundle.filter((x) => x !== id);
          drawBundle();
        });
      };
      drawBundle();
      m.querySelector('#bundleSearch').oninput = drawBundle;
      const minProfit = Number(state.settingsCache.min_profit) || 0;
      const marginHint = () => {
        if (!m.querySelector('[name=cost_price]')) return;
        const cost = Number(m.querySelector('[name=cost_price]').value); const el = m.querySelector('[name=price]');
        const price = isUsd() ? toIqd(el.value) : Number(el.value);
        const h = m.querySelector('#marginHint');
        if (!cost || !price || variants.length) { h.textContent = ''; return; }
        const profit = price - cost;
        h.textContent = `الربح: ${fmt(profit)} د.ع (${Math.round((profit / price) * 100)}%)${profit < minProfit ? ' ⚠️ أقل من الحد الأدنى' : ''}`;
        h.style.color = profit < minProfit ? 'var(--red)' : 'var(--green)';
      };
      ['cost_price', 'price'].forEach((n) => { const el = m.querySelector(`[name=${n}]`); if (el) el.addEventListener('input', marginHint); });
      marginHint();
      const drawGal = () => {
        m.querySelector('#gal').innerHTML = gallery.map((g, i) => `<span><img src="${safeImg(g)}"><button type="button" data-rmg="${i}">×</button></span>`).join('');
        m.querySelectorAll('[data-rmg]').forEach((b) => b.onclick = () => { gallery.splice(Number(b.dataset.rmg), 1); drawGal(); });
      };
      drawGal();
      const usedBox = m.querySelector('#isUsed');
      usedBox.onchange = () => { m.querySelector('#usedFields').hidden = !usedBox.checked; };
      let compat = [...(p.compatible_models || [])];
      const drawCompat = () => {
        m.querySelector('#compatTags').innerHTML = compat.map((x, i) => `<span class="tg">${esc(x)}<button type="button" data-rmc="${i}" aria-label="remove">×</button></span>`).join('');
        m.querySelectorAll('[data-rmc]').forEach((b) => b.onclick = () => { compat.splice(Number(b.dataset.rmc), 1); drawCompat(); });
      };
      const addCompat = (v) => { v = String(v || '').trim(); if (v && !compat.some((x) => x.toLowerCase() === v.toLowerCase()) && compat.length < 60) compat.push(v); m.querySelector('#compatIn').value = ''; drawCompat(); };
      m.querySelector('#compatIn').onkeydown = (e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addCompat(e.target.value); } };
      m.querySelector('#compatIn').onchange = (e) => { if (e.target.value && [...m.querySelectorAll('#compatList option')].some((o) => o.value === e.target.value)) addCompat(e.target.value); };
      const osSel = m.querySelector('[data-attr=os]');
      const toggleCompat = () => { m.querySelector('#compatBox').hidden = !!osSel.value; };
      osSel.addEventListener('change', toggleCompat); toggleCompat();
      drawCompat();
      api('/accessories/models').then((r) => {
        const opts = r.brands.flatMap((b) => b.models.map((x) => (x.label.toLowerCase().startsWith(b.brand.toLowerCase()) || /^(iphone|galaxy|redmi|poco|pixel)/i.test(x.label) ? x.label : `${b.brand} ${x.label}`)));
        m.querySelector('#compatList').innerHTML = [...new Set(opts)].map((x) => `<option value="${esc(x)}">`).join('');
      }).catch(() => {});
      m.querySelector('#galUp').onchange = async (e) => {
        for (const f of e.target.files) { try { gallery.push(await upload(f)); } catch (err) { toast(err.message); } }
        drawGal();
      };
      m.querySelector('#pf').onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const body = Object.fromEntries(fd);
        ['active', 'featured', 'trending', 'flash_sale', 'usd_priced', 'is_used', 'has_box', 'has_charger'].forEach((k) => { body[k] = fd.has(k); });
        body.compatible_models = m.querySelector('[data-attr=os]').value ? [] : compat;
        if (body.is_used && !body.condition_grade) return toast('اختر تقييم حالة الموبايل المستعمل');
        body.images = gallery;
        body.variants = variants.filter((v) => String(v.label).trim() && Number(v.price) > 0);
        body.specs = specs.filter((x) => String(x.k).trim() && String(x.v).trim());
        body.bundle_ids = bundle;
        body.tag_ids = [...m.querySelectorAll('[data-tag]:checked')].map((x) => Number(x.dataset.tag));
        body.attrs = Object.fromEntries([...m.querySelectorAll('[data-attr]')].map((el) => [el.dataset.attr, el.type === 'checkbox' ? el.checked : el.value]));
        if (variants.length && !body.variants.length) return toast('أكمل اسم وسعر كل نوع');
        if (byModel) {
          if (!rows.length) return toast('أضف موديل واحد على الأقل');
          if (!Number(body.price)) return toast('اكتب السعر');
          if (!total() && (Number(p.stock) > 0 || isNew) && !confirm('كل الموديلات كميتها صفر، يعني المنتج يصير نافد. تكمل؟')) return;
          body.variants = rows.map((r) => ({ id: r.id, label: r.label, price: body.price, old_price: body.old_price || '', stock: Number(r.stock) || 0, sku: r.sku || '',
            cost_price: body.cost_price !== undefined ? body.cost_price : (r.cost_price ?? '') }));
          body.compatible_models = rows.map((r) => r.label);
          body.is_used = false; body.model_code = ''; body.attrs = {};
        }
        if (body.variants.length) body.price = Math.min(...body.variants.map((v) => Number(v.price)));
        try {
          await api(isNew ? '/admin/products' : `/admin/products/${p.id}`, { method: isNew ? 'POST' : 'PUT', body });
          toast('تم الحفظ'); close(); done();
        } catch (err) { toast(err.message); }
      };
    });
  }

  function restockForm(p, done) {
    modal(`المخزن — ${esc(p.name_ku)}`, `<form id="rs">
      ${p.has_variants ? `<div class="field"><label>النوع</label><select class="input" name="variant_id">${p.variants.map((v) => `<option value="${v.id}">${esc(v.label)} — الموجود ${v.stock}</option>`).join('')}</select></div>` : `<p class="muted">الموجود حالياً: <b>${p.stock}</b></p>`}
      <div class="fgrid"><div class="field"><label>الكمية (+ إضافة / − نقص)</label><input class="input num" type="number" name="delta" required placeholder="10"></div>
      <div class="field"><label>السبب</label><select class="input" name="reason"><option value="restock">بضاعة جديدة</option><option value="return">مرتجع</option><option value="damage">تالف</option><option value="correction">تصحيح جرد</option></select></div></div>
      <div class="field"><label>ملاحظة</label><input class="input" name="note" placeholder="اسم المورد، رقم الفاتورة..."></div>
      <button class="btn btn-primary btn-block">حفظ</button></form>`, (m, close) => {
      m.querySelector('#rs').onsubmit = async (e) => {
        e.preventDefault();
        try { await api('/admin/stock/adjust', { method: 'POST', body: { product_id: p.id, ...Object.fromEntries(new FormData(e.target)) } }); toast('تم تحديث المخزن'); close(); done(); }
        catch (err) { toast(err.message); }
      };
    });
  }

  async function bulk() {
    const c = layout('bulk', 'تغيير الأسعار بالجملة');
    state.catsCache = await api('/admin/categories');
    const brands = [...new Set((await api('/admin/products?limit=200')).items.map((p) => p.brand).filter(Boolean))].sort();
    c.innerHTML = `<form class="card panel" id="bf" style="max-width:820px"><div class="fgrid">
      <div class="field"><label>القسم</label><select class="input" name="category_id"><option value="">كل الأقسام</option>${catOptions(null)}</select></div>
      <div class="field"><label>الماركة</label><select class="input" name="brand"><option value="">كل الماركات</option>${brands.map((b) => `<option>${esc(b)}</option>`).join('')}</select></div>
      <div class="field"><label>طريقة التغيير</label><select class="input" name="mode"><option value="percent">نسبة %</option><option value="amount">مبلغ ثابت (د.ع)</option></select></div>
      <div class="field"><label>القيمة (موجب = زيادة، سالب = تخفيض)</label><input class="input num" type="number" step="any" name="value" required placeholder="مثلاً 5 أو -10"></div>
      <div class="field"><label>تقريب لأقرب</label><select class="input" name="round">${[250, 500, 1000, 5000].map((n) => `<option value="${n}">${fmt(n)} د.ع</option>`).join('')}</select></div>
    </div><button class="btn btn-soft" type="submit">👁️ معاينة</button> <button class="btn btn-primary" type="button" id="apply" disabled>تطبيق</button></form><div id="prev"></div>`;
    const body = () => Object.fromEntries(new FormData($('#bf')));
    $('#bf').onsubmit = async (e) => {
      e.preventDefault();
      try {
        const r = await api('/admin/bulk-price', { method: 'POST', body: { ...body(), preview: true } });
        $('#prev').innerHTML = `<div class="card panel"><h3>سيتغير ${r.count} سعر${r.skipped_usd ? ` (تم تجاهل ${r.skipped_usd} منتج مسعّر بالدولار — استخدم النسبة لها)` : ''}</h3>
          <table class="t"><thead><tr><th>المنتج</th><th>الحالي</th><th>الجديد</th></tr></thead>${r.changes.map((x) => `<tr><td>${esc(x.name)}</td><td class="num">${x.usd ? '$' : ''}${fmt(x.from)}</td><td class="num"><b>${x.usd ? '$' : ''}${fmt(x.to)}</b></td></tr>`).join('')}</table></div>`;
        $('#apply').disabled = !r.count;
      } catch (err) { toast(err.message); }
    };
    $('#apply').onclick = async () => {
      if (!confirm('تطبيق تغيير الأسعار؟')) return;
      try { const r = await api('/admin/bulk-price', { method: 'POST', body: body() }); toast(`تم تحديث ${r.count} سعر`); $('#prev').innerHTML = ''; $('#apply').disabled = true; } catch (err) { toast(err.message); }
    };
  }

  async function presets() {
    const c = layout('presets', 'قوالب الأنواع والسعات');
    const st = await api('/admin/settings');
    let groups = []; try { groups = JSON.parse(st.variant_presets || '[]'); } catch { groups = []; }
    const draw = () => {
      c.innerHTML = `<div class="card panel" style="background:#FFFBF7;border:2px solid #FBE2D3">💡 جهّز السعات والألوان مرة وحدة، وبعدها بنموذج المنتج اضغط «⚡ توليد من القوالب» وتنضاف كل التركيبات (مثل 256GB · أسود) بضغطة.</div>
        <div class="card panel" style="max-width:820px">${groups.map((g, i) => `<div class="field"><label>اسم القالب</label>
          <div class="toolbar"><input class="input" data-gn="${i}" value="${esc(g.name)}" style="max-width:220px"><input class="input" data-gv="${i}" value="${esc(g.values.join(', '))}" style="flex:1" placeholder="القيم مفصولة بفاصلة"><button class="sm-btn danger" data-rmg="${i}">×</button></div></div>`).join('')}
          <button class="sm-btn" id="addG">+ قالب جديد</button><br><br><button class="btn btn-primary" id="saveG">حفظ</button></div>`;
      c.querySelectorAll('[data-gn]').forEach((i) => i.oninput = () => { groups[i.dataset.gn].name = i.value; });
      c.querySelectorAll('[data-gv]').forEach((i) => i.oninput = () => { groups[i.dataset.gv].values = i.value.split(',').map((x) => x.trim()).filter(Boolean); });
      c.querySelectorAll('[data-rmg]').forEach((b) => b.onclick = () => { groups.splice(Number(b.dataset.rmg), 1); draw(); });
      $('#addG').onclick = () => { groups.push({ name: '', values: [] }); draw(); };
      $('#saveG').onclick = async () => { try { groups = await api('/admin/variant-presets', { method: 'PUT', body: { presets: groups } }); state.settingsCache.variant_presets = JSON.stringify(groups); toast('تم الحفظ'); draw(); } catch (e) { toast(e.message); } };
    };
    draw();
  }

  async function tags() {
    const c = layout('tags', 'ملصقات المنتجات', '<button class="btn btn-primary" id="addT">+ ملصق جديد</button>');
    const load = async () => {
      const list = await api('/admin/tags');
      c.innerHTML = `<div class="card panel" style="background:#FFFBF7;border:2px solid #FBE2D3">💡 ملصقات تظهر على المنتج، مثل «وصل حديثاً»، «ضمان وكالة»، «مستعمل كالجديد». اختارها من نموذج المنتج.</div>
        <div class="card panel">${list.length ? `<table class="t"><thead><tr><th>الملصق</th><th>عربي</th><th>English</th><th>منتجات</th><th></th></tr></thead>${list.map((t) => `<tr>
          <td><span class="pill" style="background:${esc(t.color)}22;color:${esc(t.color)}">${esc(t.name_ku)}</span></td><td>${esc(t.name_ar || '')}</td><td>${esc(t.name_en || '')}</td><td class="num">${t.products}</td>
          <td><div class="row-actions"><button class="sm-btn" data-edit="${t.id}">تعديل</button><button class="sm-btn danger" data-del="${t.id}">حذف</button></div></td></tr>`).join('')}</table>` : '<p class="muted">لا توجد ملصقات</p>'}</div>`;
      c.querySelectorAll('[data-edit]').forEach((b) => b.onclick = () => tagForm(list.find((t) => t.id === Number(b.dataset.edit)), load));
      c.querySelectorAll('[data-del]').forEach((b) => b.onclick = async () => { if (!confirm('حذف الملصق؟')) return; await api(`/admin/tags/${b.dataset.del}`, { method: 'DELETE' }); load(); });
    };
    $('#addT').onclick = () => tagForm(null, load);
    load();
  }
  function tagForm(t, done) {
    const isNew = !t; t = t || { color: '#8B5CF6' };
    modal(isNew ? 'ملصق جديد' : 'تعديل الملصق', `<form id="tf2"><div class="fgrid">
      <div class="field"><label>کوردی *</label><input class="input" name="name_ku" value="${esc(t.name_ku || '')}" required></div>
      <div class="field"><label>عربي</label><input class="input" name="name_ar" value="${esc(t.name_ar || '')}"></div>
      <div class="field"><label>English</label><input class="input" name="name_en" value="${esc(t.name_en || '')}"></div>
      <div class="field"><label>اللون</label><input class="input" type="color" name="color" value="${esc(t.color)}" style="padding:4px"></div>
    </div><button class="btn btn-primary btn-block">حفظ</button></form>`, (m, close) => {
      m.querySelector('#tf2').onsubmit = async (e) => { e.preventDefault(); try { await api(isNew ? '/admin/tags' : `/admin/tags/${t.id}`, { method: isNew ? 'POST' : 'PUT', body: Object.fromEntries(new FormData(e.target)) }); close(); done(); } catch (err) { toast(err.message); } };
    });
  }

  const REASONS = { order: '🛒 طلب', cancel: '↩️ إلغاء طلب', admin_edit: '✏️ تعديل المنتج', restock: '📦 بضاعة جديدة', return: '↩️ مرتجع', damage: '💥 تالف', correction: '🔧 تصحيح جرد', initial: '🆕 مخزون أولي', tradein: '♻️ جهاز من التبديل', pos: '🧾 بيع بالمحل' };
  async function stock() {
    const c = layout('stock', 'حركة المخزن');
    const sr = await api(`/admin/stock?${pg('stock')}`);
    const list = sr.items;
    setTimeout(() => pager(c, 'stock', sr, stock), 0);
    c.innerHTML = `<div class="card panel">${list.length ? `<table class="t"><thead><tr><th>الوقت</th><th>المنتج</th><th>التغيير</th><th>بعده</th><th>السبب</th><th>بواسطة</th></tr></thead>${list.map((x) => `<tr>
      <td class="num muted" style="white-space:nowrap">${esc(x.created_at.slice(0, 16))}</td>
      <td>${esc(x.product_name || '—')}${x.variant_label ? ` <span class="muted">(${esc(x.variant_label)})</span>` : ''}</td>
      <td class="num" style="font-weight:800;color:${x.delta > 0 ? 'var(--green)' : 'var(--red)'}">${x.delta > 0 ? '+' : ''}${x.delta}</td>
      <td class="num">${x.stock_after ?? ''}</td><td>${esc(REASONS[x.reason] || x.reason)}${x.ref ? ` <span class="muted">${esc(x.ref)}</span>` : ''}</td><td class="muted">${esc(x.user_name || '')}</td></tr>`).join('')}</table>` : '<p class="muted">لا توجد حركة بعد</p>'}</div>`;
  }

  Object.assign(ADM, { products, productForm, bulk, presets, tags, stock });
})();
