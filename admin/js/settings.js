/* Admin settings, security (2FA, backups, audit log), and staff management. */
(() => {
  'use strict';
  const ADM = window.ADM;
  const { $, esc, fmt, fmtBytes, BASE, ROLES, state, api, toast, layout, isOwner, modal } = ADM;

  async function settings() {
    const c = layout('settings', 'الإعدادات');
    const s = await api('/admin/settings');
    const toLocal = (iso) => { const d = new Date(iso); if (isNaN(d)) return ''; const off = d.getTimezoneOffset(); return new Date(d - off * 60000).toISOString().slice(0, 16); };
    const F = (k, label, type = 'text', extra = '') => `<div class="field"><label>${label}</label><input class="input ${type === 'number' ? 'num' : ''}" type="${type}" name="${k}" value="${esc(s[k] || '')}" ${extra}></div>`;
    c.innerHTML = `<form class="card panel" id="sf" style="max-width:820px"><div class="fgrid">
      ${F('store_name', 'اسم المتجر')}
      ${F('support_phone', 'رقم الدعم')}
      ${F('store_address', '📍 عنوان المحل (يظهر للزبائن — يبني الثقة)', 'text', 'placeholder="أربيل — شارع 60، مقابل..."')}
      ${F('store_map_url', 'رابط الموقع على خرائط Google')}
      ${F('exchange_days', 'مدة التبديل بالأيام (0 = لا تظهر)', 'number')}
      ${F('warranty_text', 'نص الضمان (مثل: ضمان سنة من الوكيل)')}
      ${F('store_hours', '🕘 أوقات الدوام (تظهر بقسم «زورنا بالمحل»)', 'text', 'placeholder="كل يوم 10 الصبح – 10 بالليل"')}
      ${F('bundle_discount_percent', '📦 خصم البكج: نسبة الخصم على الإكسسوارات المناسبة لما تنشرى ويا موبايل (%) — 0 للإيقاف', 'number', 'min="0" max="50"')}
      <div class="field"><label>⭐ تقييمات الزبائن</label><select class="input" name="reviews_enabled"><option value="1" ${s.reviews_enabled !== '0' ? 'selected' : ''}>شغّالة</option><option value="0" ${s.reviews_enabled === '0' ? 'selected' : ''}>مطفأة</option></select></div>
      <div class="field"><label>منو يكدر يقيّم؟</label><select class="input" name="reviews_buyers_only"><option value="1" ${s.reviews_buyers_only !== '0' ? 'selected' : ''}>بس الي اشتروا المنتج (تقييمات حقيقية — منصوح)</option><option value="0" ${s.reviews_buyers_only === '0' ? 'selected' : ''}>أي زبون مسجّل (تحتاج موافقتك قبل النشر)</option></select></div>
      <div class="field"><label>🛡️ مربع «شلون تتأكد إنه أصلي؟» بصفحة الموبايل</label><select class="input" name="proof_enabled"><option value="1" ${s.proof_enabled !== '0' ? 'selected' : ''}>يظهر</option><option value="0" ${s.proof_enabled === '0' ? 'selected' : ''}>مخفي</option></select></div>
      ${F('slogan', 'شعار المتجر (جملة قصيرة تحت الاسم)')}
      ${F('seo_description', 'وصف المتجر لمحركات البحث ومعاينة الروابط')}
      ${F('min_profit', '⚠️ أقل ربح مقبول لكل قطعة (د.ع) — تحذير إذا السعر قريب من سعر الشراء', 'number')}
      ${F('cashback_percent', '🎁 نقاط/كاش باك: نسبة ترجع لمحفظة الزبون بعد التوصيل (%) — 0 للإيقاف', 'number', 'min="0" max="50" step="0.5"')}
      <div class="field full maint"><label><input type="checkbox" name="maintenance_mode" value="1" ${s.maintenance_mode === '1' ? 'checked' : ''}> 🛠️ وضع الصيانة — المتجر يتوقف عن استقبال الطلبات ويظهر للزبائن رسالة</label>
        <input class="input" name="maintenance_message" value="${esc(s.maintenance_message || '')}" placeholder="نرجع قريباً — نحدّث المتجر"></div>
      ${F('delivery_fee', 'أجور التوصيل الافتراضية (د.ع)', 'number')}
      ${F('free_delivery_over', 'توصيل مجاني للطلبات فوق (د.ع) — 0 للإلغاء', 'number')}
      ${F('max_pending_orders', 'أقصى عدد طلبات «قيد الانتظار» لكل زبون (0 = بلا حد)', 'number')}
      ${F('confirm_over', 'تنبيه «اتصل للتأكيد» للطلبات فوق (د.ع)', 'number')}
      <div class="field"><label>نهاية التخفيضات السريعة</label><input class="input" type="datetime-local" name="flash_sale_end" value="${toLocal(s.flash_sale_end)}"></div>
      <div class="field full"><label>🚚 مناطق التوصيل وأجورها</label><div id="zones"></div><button type="button" class="sm-btn" id="addZone">+ إضافة مدينة</button></div>
      <div class="field"><label>💵 سعر صرف الدولار (دينار لكل 1$) — تغييره يحدّث أسعار المنتجات المسعّرة بالدولار</label><input class="input num" type="number" min="0" name="usd_rate" value="${esc(s.usd_rate || '')}" placeholder="مثلاً 1480"></div>
      <div class="field"><label>تقريب الأسعار المحوّلة لأقرب (د.ع)</label><select class="input" name="usd_round">${[250, 500, 1000, 5000].map((n) => `<option value="${n}" ${Number(s.usd_round || 250) === n ? 'selected' : ''}>${fmt(n)}</option>`).join('')}</select></div>
      <div class="field full"><label>كلمات البحث الرائجة (افصل بفاصلة ,)</label><input class="input" name="search_tags" value="${esc(s.search_tags || '')}"></div>
      ${F('whatsapp', 'واتساب (رقم دولي بدون +، مثل 9647501234567)')}
      ${F('instagram', 'رابط انستغرام')}
      ${F('facebook', 'رابط فيسبوك')}
      ${F('tiktok', 'رابط تيك توك')}
      <div class="field"><label>🌐 لغة المتجر الافتراضية</label><select class="input" name="default_lang">${[['ku', 'کوردی'], ['ar', 'العربية'], ['en', 'English']].map(([k, l]) => `<option value="${k}" ${(s.default_lang || 'ku') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      ${F('pos_max_discount_pct', '🧾 أعلى خصم يقدر البائع يسويه بالمحل (% من مجموع الفاتورة)', 'number', 'min="0" max="100"')}
      ${F('low_stock_threshold', '⚠️ تنبيه المخزون القليل عند (قطعة)', 'number', 'min="0"')}
      <div class="field"><label>🛰️ السيرفر خلف Cloudflare / بروكسي</label><select class="input" name="trust_proxy"><option value="0" ${s.trust_proxy !== '1' ? 'selected' : ''}>لا</option><option value="1" ${s.trust_proxy === '1' ? 'selected' : ''}>نعم (اقرأ IP الزبون الحقيقي من البروكسي)</option></select></div>

      <div class="field full set-sec"><h3>🔐 رسائل التحقق OTPIQ</h3><p class="muted">رمز الدخول يُرسل برسالة SMS أو واتساب عن طريق OTPIQ. خذ المفتاح من لوحة OTPIQ.</p></div>
      <div class="field"><label>مفتاح OTPIQ API</label><input class="input" dir="ltr" autocomplete="off" name="otpiq_api_key" value="${esc(s.otpiq_api_key || '')}" placeholder="sk_live_..."></div>
      <div class="field"><label>طريقة الإرسال</label><select class="input" name="otpiq_provider">${[['auto', 'تلقائي'], ['whatsapp-telegram-sms', 'واتساب ثم تيليجرام ثم SMS'], ['sms', 'SMS'], ['whatsapp', 'واتساب'], ['telegram', 'تيليجرام']].map(([k, l]) => `<option value="${k}" ${(s.otpiq_provider || 'auto') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="field"><label>وضع التجربة</label><select class="input" name="otp_test_mode"><option value="0" ${s.otp_test_mode !== '1' ? 'selected' : ''}>مطفأ — الرسائل تُرسل فعلاً</option><option value="1" ${s.otp_test_mode === '1' ? 'selected' : ''}>شغّال — الرمز يظهر على الشاشة ولا يُرسل</option></select></div>
      ${F('otp_allowed_prefixes', 'بدايات الأرقام المسموحة (مثل 96475,96477,96478,96479)')}
      <div class="field full"><div class="toolbar"><input class="input num" id="otpTestPhone" dir="ltr" placeholder="07XXXXXXXXX" style="max-width:220px"><button type="button" class="sm-btn primary" id="otpTest">📨 إرسال رسالة تجربة</button><span class="muted" id="otpTestRes"></span></div></div>

      <div class="field full set-sec"><h3>✈️ إشعارات تيليجرام</h3><p class="muted">1) افتح BotFather بتيليجرام، اكتب /mybots، اختار البوت، ودوس API Token، وانسخ التوكن (أرقام ثم : ثم حروف) وحطه بخانة التوكن. 2) افتح البوت مالك بتيليجرام ودوس Start (أو ضيفه للگروب واكتب أي رسالة). 3) دوس «جلب رقم المحادثة» وبعدين احفظ.</p></div>
      <div class="field"><label>الإشعارات</label><select class="input" name="telegram_enabled"><option value="0" ${s.telegram_enabled !== '1' ? 'selected' : ''}>مطفأة</option><option value="1" ${s.telegram_enabled === '1' ? 'selected' : ''}>شغّالة</option></select></div>
      <div class="field"><label>لغة الرسائل</label><select class="input" name="telegram_lang">${[['ar', 'العربية'], ['ku', 'کوردی'], ['en', 'English']].map(([k, l]) => `<option value="${k}" ${(s.telegram_lang || 'ar') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="field"><label>توكن البوت</label><input class="input" dir="ltr" autocomplete="off" name="telegram_bot_token" value="${esc(s.telegram_bot_token || '')}" placeholder="123456:ABC..."></div>
      <div class="field"><label>رقم المحادثة</label><input class="input num" dir="ltr" name="telegram_chat_id" value="${esc(s.telegram_chat_id || '')}" placeholder="-100..."><div class="toolbar" style="margin-top:6px"><button type="button" class="sm-btn" id="tgFind">🔍 جلب رقم المحادثة</button></div><div id="tgChats"></div></div>
      <div class="field full"><label>أرسل إشعار عند</label><div class="f-chips">${[['tg_new_order', 'طلب جديد'], ['tg_high_value', 'طلب بقيمة عالية'], ['tg_order_cancelled', 'إلغاء طلب'], ['tg_new_repair', 'حجز تصليح'], ['tg_repair_decision', 'رد الزبون على كلفة إضافية'], ['tg_repair_comment', 'تعليق على تصليح'], ['tg_low_stock', 'مخزون قليل']].map(([k, l]) => `<label class="check-inline"><input type="checkbox" name="${k}" value="1" ${s[k] !== '0' ? 'checked' : ''}> ${l}</label>`).join('')}</div></div>
      <div class="field full"><div class="toolbar"><button type="button" class="sm-btn primary" id="tgTest">✈️ إرسال رسالة تجربة</button><span class="muted" id="tgTestRes"></span></div></div>

      <div class="field full set-sec"><h3>🤖 الذكاء الاصطناعي (OpenRouter)</h3><p class="muted">مساعد يقارن بين الموبايلات، يكتب وصف المنتجات، ويجاوب على أسئلتك، وياخذ أسعار ومخزون المحل من النظام. افتح openrouter.ai، سوّي حساب، اشحن رصيد، ومن Keys سوّي مفتاح وحطه هنا. الدفع حسب الاستخدام.</p></div>
      <div class="field"><label>المساعد الذكي</label><select class="input" name="ai_enabled"><option value="0" ${s.ai_enabled !== '1' ? 'selected' : ''}>مطفأ</option><option value="1" ${s.ai_enabled === '1' ? 'selected' : ''}>شغّال</option></select></div>
      <div class="field"><label>مفتاح OpenRouter API</label><input class="input" dir="ltr" autocomplete="off" name="openrouter_api_key" value="${esc(s.openrouter_api_key || '')}" placeholder="sk-or-v1-..."></div>
      <div class="field"><label>الموديل</label><select class="input" id="aiModelSel" dir="ltr"><option value="">…</option></select><input type="hidden" name="ai_model" value="${esc(s.ai_model || '')}"></div>
      <div class="field"><label>أو اكتب اسم الموديل</label><input class="input" id="aiModelCustom" dir="ltr" autocomplete="off" placeholder="provider/model-name"></div>
      ${F('ai_daily_limit', 'عدد الطلبات المسموحة لكل موظف باليوم (0 = بلا حد)', 'number', 'min="0" max="10000"')}
      <div class="field"><label>منو يگدر يستعمله</label><select class="input" name="ai_staff"><option value="1" ${s.ai_staff !== '0' ? 'selected' : ''}>كل الموظفين</option><option value="0" ${s.ai_staff === '0' ? 'selected' : ''}>المالك والمدير بس</option></select></div>
      <div class="field full"><div class="toolbar"><button type="button" class="sm-btn primary" id="aiTest">🤖 تجربة الاتصال</button><a class="sm-btn" href="#/ai">فتح المساعد</a><span class="muted" id="aiTestRes"></span></div><p class="muted" id="aiUsage" style="font-size:12px"></p></div>

      <div class="field full set-sec"><h3>🔎 محركات البحث (SEO)</h3><p class="muted">عنوان ووصف الصفحة الرئيسية لكل لغة — يظهر في Google ومعاينة الروابط.</p></div>
      ${['ku', 'ar', 'en'].map((l) => `${F(`seo_title_${l}`, `عنوان الصفحة (${l.toUpperCase()})`)}${F(`seo_description_${l}`, `الوصف (${l.toUpperCase()})`)}`).join('')}
      <div class="field full set-sec"><h3>🧩 أقسام المتجر</h3><p class="muted">أي قسم تطفيه يختفي من القوائم والروابط.</p></div>
      ${[['used_enabled', 'قسم المستعمل والمجدد'], ['accessories_enabled', 'إكسسوارات موبايلي']].map(([k, l]) => `<div class="field"><label>${l}</label><select class="input" name="${k}"><option value="1" ${s[k] !== '0' ? 'selected' : ''}>شغّال</option><option value="0" ${s[k] === '0' ? 'selected' : ''}>مطفأ</option></select></div>`).join('')}

      <div class="field full set-sec"><h3>🎁 الدعوة والكاش باك</h3><p class="muted">المكافأة تنضاف بعد توصيل أول طلب للمدعو، وتنحسب على المبلغ المدفوع نقداً فقط (بدون المحفظة والتبديل). الحسابات اللي تشترك بنفس الرقم أو نفس الشبكة ما تاخذ مكافأة.</p></div>
      <div class="field"><label>نظام الدعوة</label><select class="input" name="referral_enabled"><option value="1" ${s.referral_enabled !== '0' ? 'selected' : ''}>شغّال</option><option value="0" ${s.referral_enabled === '0' ? 'selected' : ''}>مطفأ</option></select></div>
      <div class="field"><label>نوع مكافأة الداعي</label><select class="input" name="referral_reward_type"><option value="fixed" ${s.referral_reward_type !== 'percent' ? 'selected' : ''}>مبلغ ثابت (د.ع)</option><option value="percent" ${s.referral_reward_type === 'percent' ? 'selected' : ''}>نسبة % من طلب المدعو</option></select></div>
      ${F('referral_reward_value', 'قيمة مكافأة الداعي (د.ع أو %)', 'number', 'min="0"')}
      ${F('referral_invitee_bonus', 'هدية المدعو بعد أول طلب (د.ع) — 0 للإيقاف', 'number', 'min="0"')}
      ${F('referral_min_order', 'أقل مبلغ مدفوع نقداً حتى تنحسب الدعوة (د.ع)', 'number', 'min="0"')}
      <div class="field"><label>منع المكافأة إذا الداعي والمدعو سجّلوا من نفس الشبكة</label><select class="input" name="referral_block_same_network"><option value="1" ${s.referral_block_same_network !== '0' ? 'selected' : ''}>نعم (أكثر أماناً)</option><option value="0" ${s.referral_block_same_network === '0' ? 'selected' : ''}>لا (شبكات 4G مشتركة)</option></select></div>

      <div class="field full set-sec"><h3>📏 الحدود والقواعد</h3></div>
      ${[['max_cart_items', 'أقصى عدد منتجات بالسلة'], ['max_item_qty', 'أقصى كمية لكل منتج'], ['max_addresses', 'أقصى عدد عناوين لكل زبون'],
        ['tradein_round_step', 'تقريب قيمة التبديل لأقرب (د.ع)'], ['tradein_max_deduction', 'أقصى خصم على جهاز التبديل (%)'], ['tradein_resale_markup_pct', 'ربح إعادة بيع جهاز التبديل (%)'],
        ['used_default_warranty_days', 'ضمان المستعمل الافتراضي (يوم)'], ['bundle_fallback_max_price', 'أعلى سعر لاقتراحات «يشترونها سوية» (د.ع)'], ['repair_booking_days', 'حجز التصليح مسموح لكم يوم قدام'],
        ['repair_pickup_radius_km', 'مسافة الاستلام من المحل (كم) — 0 لكل العراق'], ['backup_keep_days', 'عدد النسخ الاحتياطية المحفوظة (يوم)'], ['cache_max_files', 'أقصى عدد ملفات الكاش']].map(([k, l]) => F(k, l, 'number', 'min="0"')).join('')}

      <div class="field full set-sec"><h3>🛡️ حدود المحاولات</h3><p class="muted">بالعراق كثير زبائن يطلعون من نفس عنوان الشبكة (4G)، فالحد على الشبكة كلها أربع أضعاف الحد على العنوان الواحد. المحاولات الناجحة ما تنحسب.</p></div>
      ${[['rl_otp_ip', 'طلبات رمز التحقق لكل عنوان (بالساعة)'], ['rl_otp_phone', 'طلبات رمز التحقق لكل رقم (بالساعة)'], ['rl_auth_fail', 'محاولات دخول خاطئة لكل عنوان (15 دقيقة)'],
        ['rl_suggest_min', 'بحث فوري لكل عنوان (بالدقيقة)'], ['rl_warranty', 'فحص الضمان لكل عنوان (15 دقيقة)']].map(([k, l]) => F(k, l, 'number', 'min="1"')).join('')}

      <div class="field full set-sec"><h3>🔎 كلمات بحث مترادفة</h3><p class="muted">كل سطر مجموعة كلمات بنفس المعنى، مفصولة بفاصلة. مثال: <span class="num" dir="ltr">galaxy, كلكسي, گالاکسی</span></p>
        <textarea class="input" name="search_synonyms_text" rows="4" dir="auto">${esc((() => { try { return JSON.parse(s.search_synonyms || '[]').map((g) => g.join(', ')).join('\n'); } catch { return ''; } })())}</textarea></div>
    </div><button class="btn btn-primary">حفظ الإعدادات</button></form>`;
    c.insertAdjacentHTML('beforeend', `<div class="card panel" style="max-width:820px"><h3>⚡ السرعة والكاش</h3>
      <p class="muted">المتجر يحفظ الأقسام والمنتجات والإعدادات بملفات سريعة حتى يفتح بسرعة على 4G. أي تعديل باللوحة يمسح الكاش المتعلق بيه تلقائياً.</p>
      <div class="toolbar"><span id="cacheInfo" class="muted">…</span><button type="button" class="sm-btn danger" id="cacheClear">🧹 مسح الكاش</button></div></div>`);
    if (s.cron_url) {
      c.insertAdjacentHTML('beforeend', `<div class="card panel" style="max-width:820px"><h3>⏰ المهام اليومية (Cron)</h3>
        <p class="muted">بلوحة Hostinger ← Advanced ← Cron Jobs، أضف مهمة مرة باليوم (مثلاً 4 الصبح) بهذا الأمر. تسوي نسخة احتياطية وتنظف البيانات القديمة. لا تشارك الرابط مع أحد.</p>
        <div class="toolbar"><input class="input num" dir="ltr" readonly id="cronCmd" value="${esc(s.cron_command)}" style="flex:1;min-width:0"><button type="button" class="sm-btn primary" id="cronCopy">📋 نسخ</button><button type="button" class="sm-btn" id="cronNew">🔁 مفتاح جديد</button></div>
        <p class="muted" style="font-size:12px">آخر تشغيل: <span class="num">${esc(s.last_cron_at || '—')}</span></p></div>
        <div class="card panel" style="max-width:820px"><h3>🗂️ الصور غير المستخدمة</h3><p class="muted">صور قديمة ما مربوطة بأي منتج أو بانر — مسحها يوفر مساحة الاستضافة.</p>
        <div class="toolbar"><span class="muted" id="mediaInfo">…</span><button type="button" class="sm-btn danger" id="mediaClean">🧹 مسح الصور غير المستخدمة</button></div></div>`);
      $('#cronCopy').onclick = () => { $('#cronCmd').select(); try { navigator.clipboard.writeText($('#cronCmd').value); } catch { document.execCommand('copy'); } toast('تم النسخ'); };
      $('#cronNew').onclick = async () => {
        if (!confirm('الرابط القديم يتوقف عن العمل. متابعة؟')) return;
        const hex = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
        try { const ns = await api('/admin/settings', { method: 'PUT', body: { cron_secret_key: hex } }); $('#cronCmd').value = ns.cron_command; toast('تم الحفظ'); } catch (err) { toast(err.message); }
      };
      const showMedia = (m) => { $('#mediaInfo').textContent = `${m.count} ملف · ${fmtBytes(m.bytes)}`; };
      api('/admin/media').then(showMedia).catch(() => { $('#mediaInfo').textContent = '—'; });
      $('#mediaClean').onclick = async () => {
        if (!confirm('مسح الصور غير المستخدمة نهائياً؟')) return;
        try { const r = await api('/admin/media/clean', { method: 'POST' }); toast(`تم مسح ${r.deleted} ملف`); api('/admin/media').then(showMedia); } catch (err) { toast(err.message); }
      };
    }
    const showCache = (st) => { $('#cacheInfo').textContent = `${st.files} ملف · ${fmtBytes(st.bytes)}${st.writable ? '' : ' — ⚠️ مجلد storage/cache غير قابل للكتابة'}`; };
    api('/admin/cache').then(showCache).catch(() => { $('#cacheInfo').textContent = '—'; });
    $('#cacheClear').onclick = async () => {
      try { const st = await api('/admin/cache/clear', { method: 'POST' }); showCache(st); toast(`تم مسح ${st.cleared} ملف`); } catch (err) { toast(err.message); }
    };
    $('#otpTest').onclick = async () => {
      const out = $('#otpTestRes'); out.textContent = '…';
      try { const r = await api('/admin/settings/test-otp', { method: 'POST', body: { phone: $('#otpTestPhone').value } }); out.textContent = r.test_mode ? `وضع التجربة — الرمز ${r.dev_code}` : `تم الإرسال إلى ${r.phone}`; }
      catch (err) { out.textContent = err.message; }
    };
    const TG_ERR = {
      no_token: 'اكتب توكن البوت أولاً',
      token_is_username: 'هذا اسم البوت مو التوكن. التوكن تاخذه من BotFather وشكله مثل \u2066123456789:AAH…\u2069',
      bad_token: 'التوكن غلط. انسخه من جديد من BotFather (أرقام ثم : ثم حروف)',
      no_chat: 'رقم المحادثة فارغ. دوس «جلب رقم المحادثة»',
      chat_not_found: 'رقم المحادثة غلط، أو بعدك ما دايس Start بالبوت',
      bot_blocked: 'إنت حاظر البوت. افتحه بتيليجرام وفك الحظر ودوس Start',
      not_member: 'البوت مو عضو بالگروب أو ما عنده صلاحية يكتب',
      no_messages: 'البوت ما وصلته أي رسالة. افتح البوت بتيليجرام ودوس Start وارجع دوس الزر. إذا بعد ما زبط: افتح @userinfobot بتيليجرام ودوس Start، يطلعلك رقم Id، انسخه وحطه بخانة رقم المحادثة',
      webhook_set: 'البوت مربوط بخدمة ثانية (webhook)، فما أگدر أجيب الرقم تلقائياً',
      network_error: 'ما گدرت أوصل لتيليجرام، جرّب بعد شوية',
    };
    const tgErr = (e) => TG_ERR[e] || e || '';
    $('#tgTest').onclick = async () => {
      const out = $('#tgTestRes'); out.textContent = '…';
      const f = $('#sf');
      try { const r = await api('/admin/settings/test-telegram', { method: 'POST', body: { telegram_bot_token: f.telegram_bot_token.value, telegram_chat_id: f.telegram_chat_id.value } }); out.textContent = r.ok ? 'وصلت الرسالة ✅ لا تنسى تحفظ الإعدادات' : `فشل: ${tgErr(r.error)}`; }
      catch (err) { out.textContent = err.message; }
    };
    // AI model picker: OpenRouter's live list (suggested ones first) or any model name typed in.
    const AI_ERR = { ai_bad_key: 'مفتاح OpenRouter غلط أو ملغي', ai_no_credit: 'ماكو رصيد بحساب OpenRouter. اشحن من openrouter.ai', ai_bad_model: 'اسم الموديل غلط أو مو متوفر',
      ai_empty: 'الموديل ما رجّع جواب، اختار موديل ثاني مثل Gemini Flash', ai_free_busy: 'الموديلات المجانية عليها ضغط وحد يومي. اختار موديل مدفوع رخيص واشحن رصيد قليل', ai_rate_limited: 'طلبات هواية، جرّب بعد دقيقة', ai_network: 'ما گدرت أوصل لـ OpenRouter، جرّب بعد شوية', ai_no_key: 'خانة المفتاح فارغة، الصق المفتاح اللي نسخته', ai_failed: 'OpenRouter رجّع خطأ، جرّب موديل ثاني' };
    const aiErr = (err) => AI_ERR[err.code] || err.message;
    const aiHidden = $('#sf').ai_model; const aiSel = $('#aiModelSel'); const aiCustom = $('#aiModelCustom');
    const SUGGEST = [/^google\/gemini-[\d.]+-flash/, /^openai\/gpt-[\w.-]*mini/, /^anthropic\/claude-[\w.-]*(haiku|sonnet)/, /^deepseek\/deepseek-(chat|v)/, /^x-ai\/grok-[\w.-]*(fast|mini)/, /^qwen\/qwen[\w.-]*-(plus|max)/];
    const price = (m) => (m.in || m.out ? `$${m.in}/$${m.out}` : 'free');
    const optHtml = (m) => `<option value="${esc(m.id)}">${esc(m.name)} — ${price(m)}</option>`;
    const pickModel = (id) => { aiHidden.value = id; };
    aiSel.onchange = () => { if (aiSel.value === '__custom') { aiCustom.focus(); return; } aiCustom.value = ''; pickModel(aiSel.value); };
    aiCustom.oninput = () => { const v = aiCustom.value.trim(); if (v) { aiSel.value = '__custom'; pickModel(v); } else { aiSel.value = ''; pickModel(''); } };
    api('/admin/ai/models').then((r) => {
      const items = r.items || []; const cur = aiHidden.value;
      const sugg = items.filter((m) => SUGGEST.some((rx) => rx.test(m.id)) && !/:free$/.test(m.id)).slice(0, 12);
      aiSel.innerHTML = `<option value="">تلقائي (openrouter/auto)</option>`
        + (sugg.length ? `<optgroup label="⭐ مقترحة">${sugg.map(optHtml).join('')}</optgroup>` : '')
        + `<optgroup label="كل الموديلات (السعر لكل مليون توكن: إدخال/إخراج)">${items.map(optHtml).join('')}</optgroup><option value="__custom">✏️ اسم ثاني…</option>`;
      if (cur && items.some((m) => m.id === cur)) aiSel.value = cur; else if (cur) { aiSel.value = '__custom'; aiCustom.value = cur; }
    }).catch(() => {
      aiSel.innerHTML = `<option value="">تلقائي (openrouter/auto)</option><option value="__custom">✏️ اسم ثاني…</option>`;
      if (aiHidden.value) { aiSel.value = '__custom'; aiCustom.value = aiHidden.value; }
    });
    api('/admin/ai/status').then((st) => { if (st.usage) $('#aiUsage').textContent = `الاستخدام اليوم: ${st.usage.today} · آخر 30 يوم: ${st.usage.month} · الكلفة: $${st.usage.month_cost}`; }).catch(() => {});
    $('#aiTest').onclick = async () => {
      const out = $('#aiTestRes'); out.textContent = '…';
      try { const r = await api('/admin/ai/test', { method: 'POST', body: { key: $('#sf').openrouter_api_key.value, model: aiHidden.value } }); out.textContent = `شغّال ✅ (${r.model}) لا تنسى تحفظ الإعدادات`; }
      catch (err) { out.textContent = `فشل: ${aiErr(err)}`; }
    };
    $('#tgFind').onclick = async () => {
      const f = $('#sf'); const box = $('#tgChats'); const out = $('#tgTestRes');
      box.innerHTML = '<p class="muted">…</p>';
      const pick = (id) => { f.telegram_chat_id.value = id; box.innerHTML = ''; out.textContent = 'تم وضع رقم المحادثة ✅ دوس «إرسال رسالة تجربة» وبعدين احفظ'; };
      try {
        const r = await api('/admin/settings/telegram-chat', { method: 'POST', body: { telegram_bot_token: f.telegram_bot_token.value } });
        if (!r.ok) { box.innerHTML = `<p class="muted">⚠️ ${esc(tgErr(r.error))}</p>`; return; }
        if (r.chats.length === 1) { pick(r.chats[0].id); return; }
        box.innerHTML = `<p class="muted">اختار المحادثة:</p><div class="f-chips">${r.chats.map((c) => `<button type="button" class="sm-btn" data-tgchat="${esc(c.id)}">${c.type === 'private' ? '👤' : '👥'} <span data-raw>${esc(c.title)}</span></button>`).join('')}</div>`;
        box.querySelectorAll('[data-tgchat]').forEach((b) => { b.onclick = () => pick(b.dataset.tgchat); });
      } catch (err) { box.innerHTML = `<p class="muted">${esc(err.message)}</p>`; }
    };
    let zones = [];
    try { zones = JSON.parse(s.delivery_zones || '[]'); } catch { zones = []; }
    const drawZones = () => {
      $('#zones').innerHTML = `<table class="t var-table"><thead><tr><th>المدينة</th><th>أجور التوصيل (د.ع)</th><th>مدة التوصيل</th><th></th></tr></thead><tbody>${zones.map((z, i) => `<tr>
        <td><input class="input sm" data-z="${i}" data-k="name" value="${esc(z.name)}"></td>
        <td><input class="input sm num" type="number" min="0" data-z="${i}" data-k="fee" value="${z.fee ?? 0}"></td>
        <td><input class="input sm" data-z="${i}" data-k="eta" value="${esc(z.eta || '')}" placeholder="24 ساعة"></td>
        <td><button type="button" class="sm-btn danger" data-rmz="${i}">×</button></td></tr>`).join('')}</tbody></table>`;
      $('#zones').querySelectorAll('[data-z]').forEach((inp) => inp.oninput = () => { zones[inp.dataset.z][inp.dataset.k] = inp.value; });
      $('#zones').querySelectorAll('[data-rmz]').forEach((b) => b.onclick = () => { zones.splice(Number(b.dataset.rmz), 1); drawZones(); });
    };
    drawZones();
    $('#addZone').onclick = () => { zones.push({ name: '', fee: Number(s.delivery_fee || 0) }); drawZones(); };
    $('#sf').onsubmit = async (e) => {
      e.preventDefault();
      const all = Object.fromEntries(new FormData(e.target));
      const body = Object.fromEntries(Object.entries(all).filter(([k]) => /^[a-z_]+$/.test(k)));
      body.flash_sale_end = body.flash_sale_end ? new Date(body.flash_sale_end).toISOString() : '';
      body.delivery_zones = JSON.stringify(zones.filter((z) => String(z.name).trim()).map((z) => ({ name: String(z.name).trim(), fee: Number(z.fee) || 0, eta: String(z.eta || '').trim() })));
      body.maintenance_mode = e.target.maintenance_mode.checked ? '1' : '0';
      body.search_synonyms = JSON.stringify(String(body.search_synonyms_text || '').split('\n').map((l) => l.split(/[,،]/).map((w) => w.trim()).filter(Boolean)).filter((g) => g.length >= 2));
      delete body.search_synonyms_text;
      ['tg_new_order', 'tg_high_value', 'tg_order_cancelled', 'tg_new_repair', 'tg_repair_decision', 'tg_repair_comment', 'tg_low_stock'].forEach((k) => { body[k] = e.target[k].checked ? '1' : '0'; });
      const rateChanged = String(body.usd_rate || '') !== String(s.usd_rate || '') || String(body.usd_round) !== String(s.usd_round || '250');
      if (rateChanged && body.usd_rate && !confirm(`سيتم تحديث أسعار كل المنتجات المسعّرة بالدولار حسب ${fmt(body.usd_rate)} د.ع. متابعة؟`)) return;
      try { Object.assign(s, await api('/admin/settings', { method: 'PUT', body })); toast(rateChanged ? 'تم الحفظ وتحديث الأسعار' : 'تم الحفظ'); } catch (err) { toast(err.message); }
    };
  }

  async function security() {
    const c = layout('security', 'الأمان والنسخ الاحتياطي');
    const [me, backups, log] = await Promise.all([api('/me'), isOwner() ? api('/admin/backups') : [], isOwner() ? api('/admin/log').then((r) => r.items) : []]);
    const ACTIONS = { repair_status: 'تغيير حالة تصليح', repair_extra: 'طلب كلفة إضافية', repair_price: 'سعر تصليح', tradein_model: 'تعديل سعر موديل تبديل', tradein_rules: 'نسب خصم التبديل', tradein_review: 'فحص جهاز تبديل', tradein_list_used: 'عرض تبديل كمستعمل', cache_clear: 'مسح الكاش', stock_adjust: 'تعديل المخزن', expense_add: 'إضافة مصروف', expense_delete: 'حذف مصروف', bulk_price: 'تغيير أسعار بالجملة', variant_presets: 'قوالب الأنواع', staff_role: 'تغيير صلاحية موظف', staff_create: 'إضافة حساب موظف', staff_password: 'تغيير كلمة سر موظف', pos_sale: 'بيع بالمحل', coupon_create: 'إضافة كوبون', coupon_update: 'تعديل كوبون', coupon_delete: 'حذف كوبون', usd_reprice: 'تحديث الأسعار حسب الدولار', order_status: 'تغيير حالة طلب', product_create: 'إضافة منتج', product_update: 'تعديل منتج', product_delete: 'حذف منتج', category_create: 'إضافة قسم', category_delete: 'حذف قسم', banner_delete: 'حذف بانر', user_update: 'تعديل زبون', settings_update: 'تعديل الإعدادات', backup_download: 'تنزيل نسخة احتياطية', '2fa_enabled': 'تفعيل التحقق بخطوتين', '2fa_disabled': 'إيقاف التحقق بخطوتين' };
    c.innerHTML = `
      <div class="card panel" id="tfaPanel"><h3>🔐 التحقق بخطوتين لحسابك</h3>
        ${me.user.totp_enabled ? `<p><span class="st delivered">مفعّل ✓</span> عند الدخول يُطلب رمز من تطبيق Authenticator.</p>
          <details><summary class="muted" style="cursor:pointer">إيقاف التحقق بخطوتين</summary><form id="tfaOff" class="toolbar" style="margin-top:10px">
          <input class="input" type="password" name="password" placeholder="كلمة المرور" required><input class="input num" name="code" placeholder="الرمز" maxlength="6" required><button class="sm-btn danger">إيقاف</button></form></details>`
        : `<p class="muted">بعد التفعيل، الدخول للوحة يحتاج كلمة المرور + رمز يتغير كل 30 ثانية من تطبيق على موبايلك (Google Authenticator أو Microsoft Authenticator).</p><button class="btn btn-primary" id="tfaStart">تفعيل</button><div id="tfaSetup"></div>`}
      </div>
      <div class="card panel"><h3>💾 النسخ الاحتياطي</h3>
        <p class="muted">نسخة تلقائية كل يوم (آخر 14 يوماً) على نفس السيرفر. نزّل نسخة على جهازك أسبوعياً على الأقل — إذا تعطّل السيرفر تبقى النسخة عندك.</p>
        <button class="btn btn-primary" data-dl="now">⬇ تنزيل نسخة الآن</button>
        <table class="t" style="margin-top:12px">${backups.map((b) => `<tr><td class="num">${esc(b.name)}</td><td class="num muted">${fmtBytes(b.size)}</td><td>${b.verified ? '<span class="st delivered">✓ سليمة</span>' : '<span class="st cancelled">ناقصة</span>'}</td><td><button class="sm-btn" data-dl="${esc(b.name)}">تنزيل</button></td></tr>`).join('') || '<tr><td class="muted">لا توجد نسخ بعد</td></tr>'}</table>
      </div>
      <div class="card panel"><h3>📜 سجل عمليات المدراء</h3>
        <table class="t"><thead><tr><th>الوقت</th><th>المدير</th><th>العملية</th><th>التفاصيل</th></tr></thead><tbody>
        ${log.map((l) => `<tr><td class="num muted" style="white-space:nowrap">${esc(l.created_at)}</td><td>${esc(l.user_name)}</td><td>${esc(ACTIONS[l.action] || l.action)}</td><td class="num muted" style="font-size:12px;max-width:420px;word-break:break-word">${esc(l.details)}</td></tr>`).join('') || '<tr><td class="muted">لا يوجد</td></tr>'}
        </tbody></table>
      </div>`;
    c.querySelectorAll('[data-dl]').forEach((b) => b.onclick = async () => {
      b.disabled = true;
      try {
        const res = await fetch(`${BASE}api/admin/backups/download?name=${encodeURIComponent(b.dataset.dl)}`, { credentials: 'same-origin' });
        if (!res.ok) throw new Error('فشل التنزيل');
        const name = (res.headers.get('content-disposition') || '').match(/filename="?([^"]+)"?/)?.[1] || 'store-backup.sql';
        const a = document.createElement('a'); a.href = URL.createObjectURL(await res.blob()); a.download = name; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      } catch (e) { toast(e.message); }
      b.disabled = false;
    });
    const start = $('#tfaStart');
    if (start) start.onclick = async () => {
      const r = await api('/me/2fa/setup', { method: 'POST' });
      $('#tfaSetup').innerHTML = `<ol class="tfa-steps">
          <li>نزّل تطبيق <b>Google Authenticator</b> أو <b>Microsoft Authenticator</b> على موبايلك.</li>
          <li>امسح الرمز، أو إذا كنت على نفس الموبايل اضغط <a class="sm-btn primary" href="${esc(r.otpauth)}">فتح في التطبيق</a>، أو اكتب المفتاح يدوياً:
            <div id="qr" style="margin:10px 0"></div><code class="num secret">${esc(r.secret.replace(/(.{4})/g, '$1 ').trim())}</code></li>
          <li>اكتب الرمز الظاهر في التطبيق:</li></ol>
        <form id="tfaOn" class="toolbar"><input class="input num otp-input" name="code" inputmode="numeric" maxlength="6" required placeholder="••••••" style="max-width:220px"><button class="btn btn-primary">تأكيد وتفعيل</button></form>`;
      try { if (window.qrcode) { const q = window.qrcode(0, 'M'); q.addData(r.otpauth); q.make(); $('#qr').innerHTML = q.createSvgTag({ cellSize: 5, margin: 2 }); } } catch { /* QR optional */ }
      $('#tfaOn').onsubmit = async (e) => {
        e.preventDefault();
        try { await api('/me/2fa/enable', { method: 'POST', body: { code: e.target.code.value } }); toast('تم تفعيل التحقق بخطوتين'); security(); } catch (err) { toast(err.message); }
      };
      start.remove();
    };
    const off = $('#tfaOff');
    if (off) off.onsubmit = async (e) => {
      e.preventDefault();
      try { await api('/me/2fa/disable', { method: 'POST', body: Object.fromEntries(new FormData(off)) }); toast('تم الإيقاف'); security(); } catch (err) { toast(err.message); }
    };
  }

  // Staff: the owner creates worker accounts here (no store sign-up needed), sets their role, resets passwords,
  // and sees each worker's shop sales this month and the products they added.
  async function staff() {
    const c = layout('staff', 'مدراء النظام', '<button class="btn btn-primary" id="addS">+ إضافة موظف</button>');
    const list = await api('/admin/staff');
    c.innerHTML = `<div class="card panel" style="background:#FFFBF7;border:2px solid #FBE2D3">💡 أضف العامل هنا مباشرة برقمه واسمه وكلمة سر، ويدخل من رابط لوحة التحكم. كل موظف يشوف بس الأقسام اللي تخص شغله:
        <ul style="margin:8px 0 0;line-height:1.9"><li><b>بائع:</b> البيع بالمحل + إضافة منتجات (بدون أسعار الشراء، وما يكدر يحذف أو يغيّر الأسعار بالجملة، ويعدّل بس المنتجات اللي ضافها)</li>
        <li><b>مدير:</b> كل شي عدا الإعدادات والموظفين والنسخ الاحتياطي</li><li><b>موظف طلبات:</b> الطلبات، الزبائن، السلات المتروكة، البيع بالمحل</li>
        <li><b>موظف منتجات ومخزن:</b> المنتجات، الأقسام، حركة المخزن</li><li><b>فني تصليح:</b> التصليحات بس</li></ul>
        <p class="muted" style="margin:8px 0 0">أنصح كل موظف يفعّل التحقق بخطوتين.</p></div>
      <div class="card panel"><table class="t"><thead><tr><th>الاسم</th><th>الموبايل</th><th>الصلاحية</th><th>مبيعات المحل هذا الشهر</th><th>منتجات ضافها</th><th>تحقق بخطوتين</th><th></th></tr></thead>${list.map((u) => `<tr>
        <td><b>${esc(u.name)}</b></td><td class="num">${esc(u.phone)}</td>
        <td>${u.id === state.me.user.id ? `<span class="pill">${esc(ROLES[u.role])}</span> (أنت)` : `<select class="input sm" data-role="${u.id}">${Object.entries(ROLES).map(([k, l]) => `<option value="${k}" ${k === u.role ? 'selected' : ''}>${l}</option>`).join('')}<option value="customer">— إزالة من الموظفين —</option></select>`}</td>
        <td class="num">${u.sales_n ? `<a href="#/pos?seller=${u.id}">${u.sales_n} · ${fmt(u.sales_total)} د.ع</a>` : '<span class="muted">—</span>'}</td>
        <td class="num">${u.products_n || '<span class="muted">—</span>'}</td>
        <td>${u.totp_enabled ? '<span class="st delivered">مفعّل</span>' : '<span class="st pending">غير مفعّل</span>'}</td>
        <td>${u.id === state.me.user.id ? '' : `<button class="sm-btn" data-pw="${u.id}" data-name="${esc(u.name)}">🔑 كلمة سر جديدة</button>`}</td></tr>`).join('')}</table></div>`;
    c.querySelectorAll('[data-role]').forEach((sel) => sel.onchange = async () => {
      if (!confirm(sel.value === 'customer' ? 'إزالة هذا الموظف؟' : `تغيير الصلاحية إلى «${ROLES[sel.value]}»؟`)) return staff();
      try { await api(`/admin/staff/${sel.dataset.role}`, { method: 'PUT', body: { role: sel.value } }); toast('تم الحفظ'); staff(); } catch (e) { toast(e.message); staff(); }
    });
    c.querySelectorAll('[data-pw]').forEach((b) => b.onclick = () => modal(`كلمة سر جديدة — ${esc(b.dataset.name)}`, `<form id="pwf">
        <div class="field"><label>كلمة السر الجديدة (8 أحرف على الأقل)</label><input class="input" type="text" name="password" minlength="8" required autocomplete="new-password" dir="ltr"></div>
        <p class="muted">الموظف يطلع من كل أجهزته ويدخل بكلمة السر الجديدة.</p><button class="btn btn-primary btn-block">حفظ</button></form>`, (m, close) => {
      m.querySelector('#pwf').onsubmit = async (e) => { e.preventDefault(); try { await api(`/admin/staff/${b.dataset.pw}`, { method: 'PUT', body: { password: e.target.password.value } }); close(); toast('تم الحفظ'); } catch (err) { toast(err.message); } };
    }));
    $('#addS').onclick = () => modal('إضافة موظف', `<form id="sf2">
      <div class="field"><label>رقم موبايل الموظف</label><input class="input num" name="phone" required inputmode="tel" placeholder="07XXXXXXXXX" style="text-align:start"></div>
      <div class="field"><label>الصلاحية</label><select class="input" name="role">${Object.entries(ROLES).filter(([k]) => k !== 'admin').map(([k, l]) => `<option value="${k}" ${k === 'seller' ? 'selected' : ''}>${l}</option>`).join('')}<option value="admin">${ROLES.admin}</option></select></div>
      <div class="field"><label>اسم الموظف</label><input class="input" name="name" maxlength="80"></div>
      <div class="field"><label>كلمة السر (8 أحرف على الأقل)</label><input class="input" type="text" name="password" minlength="8" autocomplete="new-password" dir="ltr"></div>
      <p class="muted" style="font-size:12px">إذا الرقم مسجّل بالمتجر من قبل، ينضاف للموظفين بحسابه الحالي (الاسم وكلمة السر ما يتغيرون). إذا جديد، ينعمل حساب بهذا الاسم وكلمة السر.</p>
      <button class="btn btn-primary btn-block">إضافة</button></form>`, (m, close) => {
      m.querySelector('#sf2').onsubmit = async (e) => {
        e.preventDefault();
        try {
          const r = await api('/admin/staff', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) });
          close(); toast(r.created ? 'انعمل حساب الموظف — يدخل من رابط لوحة التحكم برقمه وكلمة السر' : 'تمت الإضافة'); staff();
        } catch (err) { toast(err.code === 'password_short' ? 'كلمة السر لازم 8 أحرف على الأقل' : err.code === 'invalid_input' ? 'اكتب رقم موبايل عراقي واسم الموظف' : err.message); }
      };
    });
  }

  Object.assign(ADM, { settings, security, staff });
})();
