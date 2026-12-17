/* Admin → AI assistant (OpenRouter): compare phones, write product descriptions, ask anything.
 * Prices and stock come from the shop's own data on the server; the model only writes the words. */
(() => {
  'use strict';
  const ADM = window.ADM;
  const { $, esc, fmt, api, toast, layout } = ADM;

  // This page's words in English and Kurdish (the Arabic text is the key).
  const WORDS = {
    'المساعد الذكي': ['AI assistant', 'یاریدەدەری زیرەک'], 'مقارنة موبايلات': ['Compare phones', 'بەراوردی مۆبایل'], 'وصف منتج': ['Product description', 'وەسفی بەرهەم'],
    'اسأل': ['Ask', 'پرسیار'], 'لغة الجواب': ['Answer language', 'زمانی وەڵام'],
    'المساعد مطفأ': ['The assistant is off', 'یاریدەدەر کوژاوەتەوە'],
    'شغّله من الإعدادات: حط مفتاح OpenRouter واختار الموديل.': ['Turn it on in Settings: add the OpenRouter key and pick a model.', 'لە ڕێکخستنەکان چالاکی بکە: کلیلی OpenRouter دابنێ و مۆدێل هەڵبژێرە.'],
    'اطلب من صاحب المحل يشغّله.': ['Ask the shop owner to turn it on.', 'داوا لە خاوەنی دوکان بکە چالاکی بکات.'],
    'المساعد مسموح بس للمالك والمدير.': ['The assistant is for the owner and manager only.', 'یاریدەدەر تەنها بۆ خاوەن و بەڕێوەبەرە.'],
    'فتح الإعدادات': ['Open settings', 'کردنەوەی ڕێکخستنەکان'],
    'ابحث عن موبايل بالمحل': ['Find a phone in the shop', 'مۆبایلێک لە دوکان بدۆزەرەوە'], 'المختارة': ['Selected', 'هەڵبژێردراو'],
    'أو اكتب موديل مو موجود بالمحل': ['Or type a model the shop does not have', 'یان مۆدێلێک بنووسە کە لە دوکان نییە'], 'إضافة': ['Add', 'زیادکردن'],
    'شنو يهم الزبون؟ (اختياري)': ['What matters to the customer? (optional)', 'چی گرنگە بۆ کڕیار؟ (ئارەزوومەندانە)'],
    'الكاميرا': ['Camera', 'کامێرا'], 'البطارية': ['Battery', 'باتری'], 'الألعاب': ['Gaming', 'یاری'], 'أرخص سعر': ['Lowest price', 'هەرزانترین نرخ'], 'يدوم سنين': ['Lasts for years', 'چەند ساڵ بەردەوام بێت'],
    'قارن': ['Compare', 'بەراورد بکە'], 'اختار موبايلين على الأقل': ['Pick at least two phones', 'لانیکەم دوو مۆبایل هەڵبژێرە'], 'أقصى شي 5': ['5 at most', 'زۆرترین 5'],
    'اختار المنتج': ['Choose the product', 'بەرهەم هەڵبژێرە'], 'ملاحظة للكتابة (اختياري)': ['Note for the writer (optional)', 'تێبینی بۆ نووسین (ئارەزوومەندانە)'],
    'اكتب الوصف': ['Write the description', 'وەسف بنووسە'], 'نسخ': ['Copy', 'کۆپی'], 'تم النسخ': ['Copied', 'کۆپی کرا'],
    'سؤال عن هالجواب': ['Ask about this answer', 'پرسیار دەربارەی ئەم وەڵامە'], 'اكتب سؤالك…': ['Type your question…', 'پرسیارەکەت بنووسە…'],
    'إرسال': ['Send', 'ناردن'], 'محادثة جديدة': ['New chat', 'گفتوگۆی نوێ'], 'منتجات للسياق': ['Products for context', 'بەرهەم بۆ پاشخان'],
    'اسأل عن أي شي بالمحل: بيع، أسعار، ردود على زبائن، بوستات، إكسسوارات…': ['Ask anything about the shop: selling, prices, replies to customers, posts, accessories…', 'دەربارەی هەر شتێکی دوکان بپرسە: فرۆشتن، نرخ، وەڵامی کڕیار، پۆست، ئێکسسوار…'],
    'اقترح إكسسوارات تنباع ويا موبايل': ['Suggest accessories to sell with a phone', 'ئێکسسوار پێشنیار بکە بۆ فرۆشتن لەگەڵ مۆبایل'],
    'اكتب بوست انستغرام لعرض': ['Write an Instagram post for an offer', 'پۆستێکی ئینستاگرام بۆ ئۆفەرێک بنووسە'],
    'زبون يسأل عن الضمان، شنو أرد؟': ['A customer asks about the warranty — what do I say?', 'کڕیارێک دەربارەی گەرەنتی دەپرسێت، چی بڵێم؟'],
    'شلون أسعّر موبايل مستعمل؟': ['How should I price a used phone?', 'چۆن نرخی مۆبایلی بەکارهاتوو دابنێم؟'],
    'دا يفكر…': ['Thinking…', 'بیر دەکاتەوە…'], 'طلبات اليوم': ['Requests today', 'داواکاری ئەمڕۆ'], 'الموديل': ['Model', 'مۆدێل'],
    'ماكو نتائج': ['No results', 'هیچ ئەنجامێک نییە'], 'مستعمل': ['Used', 'بەکارهاتوو'], 'نفد': ['Out of stock', 'نەماوە'], 'د.ع': ['IQD', 'د.ع'],
  };
  const L = window.ADMIN_LANG === 'en' ? 0 : window.ADMIN_LANG === 'ku' ? 1 : -1;
  const t = (ar) => (L >= 0 && WORDS[ar] ? WORDS[ar][L] : ar);
  const ERR = {
    ai_disabled: 'المساعد مطفأ', ai_not_allowed: 'المساعد مسموح بس للمالك والمدير.', ai_bad_key: 'مفتاح OpenRouter غلط أو ملغي',
    ai_no_credit: 'ماكو رصيد بحساب OpenRouter. اشحن من openrouter.ai', ai_bad_model: 'اسم الموديل غلط أو مو متوفر', ai_free_busy: 'الموديلات المجانية عليها ضغط وحد يومي. اختار موديل مدفوع رخيص واشحن رصيد قليل', ai_rate_limited: 'طلبات هواية، جرّب بعد دقيقة',
    ai_network: 'ما گدرت أوصل لـ OpenRouter، جرّب بعد شوية', ai_failed: 'الموديل رجّع خطأ، جرّب مرة ثانية أو بدّل الموديل', ai_empty: 'الموديل ما رجّع جواب، جرّب مرة ثانية',
    ai_daily_limit: 'خلصت طلباتك لليوم', ai_pick_two: 'اختار موبايلين على الأقل', ai_too_many: 'أقصى شي 5',
  };
  WORDS['مفتاح OpenRouter غلط أو ملغي'] = ['The OpenRouter key is wrong or revoked', 'کلیلی OpenRouter هەڵەیە یان هەڵوەشێنراوەتەوە'];
  WORDS['ماكو رصيد بحساب OpenRouter. اشحن من openrouter.ai'] = ['No credit on the OpenRouter account. Top up at openrouter.ai', 'باڵانس لە هەژماری OpenRouter نییە. لە openrouter.ai پڕی بکەرەوە'];
  WORDS['اسم الموديل غلط أو مو متوفر'] = ['The model name is wrong or unavailable', 'ناوی مۆدێل هەڵەیە یان بەردەست نییە'];
  WORDS['طلبات هواية، جرّب بعد دقيقة'] = ['Too many requests, try again in a minute', 'داواکاری زۆرە، دوای خولەکێک هەوڵ بدەرەوە'];
  WORDS['ما گدرت أوصل لـ OpenRouter، جرّب بعد شوية'] = ["Couldn't reach OpenRouter, try again shortly", 'نەگەیشتم بە OpenRouter، کەمێکی تر هەوڵ بدەرەوە'];
  WORDS['الموديل رجّع خطأ، جرّب مرة ثانية أو بدّل الموديل'] = ['The model returned an error, try again or switch models', 'مۆدێلەکە هەڵەی گەڕاندەوە، دووبارە هەوڵ بدە یان مۆدێل بگۆڕە'];
  WORDS['الموديل ما رجّع جواب، جرّب مرة ثانية'] = ['The model gave no answer, try again', 'مۆدێلەکە وەڵامی نەدایەوە، دووبارە هەوڵ بدەرەوە'];
  WORDS['الموديلات المجانية عليها ضغط وحد يومي. اختار موديل مدفوع رخيص واشحن رصيد قليل'] = ['Free models are busy and have a daily cap. Pick a cheap paid model and add a little credit', 'مۆدێلە بەخۆڕاییەکان قەرەباڵغن و سنووری ڕۆژانەیان هەیە. مۆدێلێکی پارەدار و هەرزان هەڵبژێرە و کەمێک باڵانس پڕ بکەرەوە'];
  WORDS['خلصت طلباتك لليوم'] = ["You've used today's requests", 'داواکارییەکانی ئەمڕۆت تەواو بوون'];
  const errText = (err) => (ERR[err.code] ? t(ERR[err.code]) : err.message);

  // ---- tiny, safe Markdown → HTML (text is escaped first; only our own tags are added) ----
  function inline(s) {
    return s.replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|[\s(])\*([^*\s][^*]*)\*(?=[\s).,:;!?،]|$)/g, '$1<i>$2</i>');
  }
  function md(src) {
    const lines = esc(String(src || '')).replace(/\r/g, '').split('\n');
    const out = []; let i = 0;
    const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => inline(c.trim()));
    while (i < lines.length) {
      const l = lines[i];
      if (/^```/.test(l)) { const buf = []; i++; while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]); i++; out.push(`<pre>${buf.join('\n')}</pre>`); continue; }
      if (/^\s*\|.*\|\s*$/.test(l)) {
        const rows = []; while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) rows.push(lines[i++]);
        const body = rows.filter((r) => !(/^[\s|:-]+$/.test(r) && r.includes('-')));
        const [head, ...rest] = body;
        out.push(`<div class="ai-tbl"><table class="ai-t"><thead><tr>${cells(head).map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rest.map((r) => `<tr>${cells(r).map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
        continue;
      }
      const h = l.match(/^\s*(#{1,6})\s+(.*)$/); if (h) { out.push(`<h4>${inline(h[2])}</h4>`); i++; continue; }
      if (/^\s*([-*•])\s+/.test(l)) { const it = []; while (i < lines.length && /^\s*([-*•])\s+/.test(lines[i])) it.push(lines[i++].replace(/^\s*([-*•])\s+/, '')); out.push(`<ul>${it.map((x) => `<li>${inline(x)}</li>`).join('')}</ul>`); continue; }
      if (/^\s*\d+[.)]\s+/.test(l)) { const it = []; while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) it.push(lines[i++].replace(/^\s*\d+[.)]\s+/, '')); out.push(`<ol>${it.map((x) => `<li>${inline(x)}</li>`).join('')}</ol>`); continue; }
      if (/^\s*(-{3,}|\*{3,})\s*$/.test(l)) { out.push('<hr>'); i++; continue; }
      if (!l.trim()) { i++; continue; }
      const para = []; while (i < lines.length && lines[i].trim() && !/^\s*([-*•]\s|\d+[.)]\s|#{1,6}\s|\||```)/.test(lines[i])) para.push(inline(lines[i++]));
      out.push(`<p>${para.join('<br>')}</p>`);
    }
    return out.join('');
  }

  // ---- state kept while moving between tabs ----
  const S = { lang: ['ku', 'ar', 'en'].includes(window.ADMIN_LANG) ? window.ADMIN_LANG : 'ar', cmp: [], names: [], focus: '', desc: null, chat: [], ctx: [], last: {} };
  let status = null;
  const pname = (p) => p[`name_${window.ADMIN_LANG}`] || p.name_ar || p.name_en || p.name_ku || '';

  function answerCard(text, meta, follow) {
    return `<div class="card panel ai-out"><div class="ai-md" data-raw dir="auto">${md(text)}</div>
      <div class="toolbar ai-actions"><button type="button" class="sm-btn" data-copy>📋 ${t('نسخ')}</button>${follow ? `<button type="button" class="sm-btn" data-follow>💬 ${t('سؤال عن هالجواب')}</button>` : ''}<span class="muted" style="font-size:12px" data-raw>${esc(meta || '')}</span></div></div>`;
  }
  function bindAnswer(box, text, onFollow) {
    const cp = box.querySelector('[data-copy]');
    if (cp) cp.onclick = async () => { try { await navigator.clipboard.writeText(text); toast(t('تم النسخ')); } catch { const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); toast(t('تم النسخ')); } };
    const fo = box.querySelector('[data-follow]'); if (fo && onFollow) fo.onclick = onFollow;
  }
  const meta = (r) => `${r.model}${r.cost ? ` · $${Number(r.cost).toFixed(4)}` : ''}`;
  const thinking = () => `<div class="card panel ai-wait"><div class="spinner"></div><span class="muted">${t('دا يفكر…')}</span></div>`;
  const refreshUsage = (r) => { if (status && r && r.used_today != null) { status.used_today = r.used_today; const u = $('#aiUse'); if (u) u.textContent = usageText(); } };
  const usageText = () => `${t('طلبات اليوم')}: ${status.used_today}${status.limit ? ` / ${status.limit}` : ''}`;

  // Product search picker: calls onPick(product).
  function picker(box, onPick, placeholder) {
    box.innerHTML = `<input class="input" type="search" data-q placeholder="${esc(placeholder)}" autocomplete="off"><div class="ai-results" data-res></div>`;
    const q = box.querySelector('[data-q]'); const res = box.querySelector('[data-res]');
    let deb; let seq = 0;
    const load = async () => {
      const my = ++seq;
      try {
        const list = await api(`/admin/ai/products?q=${encodeURIComponent(q.value.trim())}`);
        if (my !== seq) return;
        res.innerHTML = list.length ? list.map((p) => `<button type="button" class="ai-res" data-id="${p.id}">${p.image ? `<img src="${esc(p.image)}" alt="" loading="lazy">` : '<span class="ph">📱</span>'}<span class="nm" data-raw>${esc(pname(p))}</span><span class="pr num">${fmt(p.price)} ${t('د.ع')}${p.is_used ? ` · ${t('مستعمل')}` : ''}${p.stock ? '' : ` · ${t('نفد')}`}</span></button>`).join('') : `<p class="muted">${t('ماكو نتائج')}</p>`;
        res.querySelectorAll('[data-id]').forEach((b) => { b.onclick = () => onPick(list.find((p) => p.id === Number(b.dataset.id))); });
      } catch (err) { res.innerHTML = `<p class="muted">${esc(err.message)}</p>`; }
    };
    q.oninput = () => { clearTimeout(deb); deb = setTimeout(load, 250); };
    load();
  }

  async function ai() {
    const hp = new URLSearchParams(location.hash.split('?')[1] || '');
    const tab = ['compare', 'describe', 'chat'].includes(hp.get('tab')) ? hp.get('tab') : 'compare';
    const btn = (k, label) => `<button class="sm-btn ${tab === k ? 'primary' : ''}" data-tab="${k}">${label}</button>`;
    const c = layout('ai', `🤖 ${t('المساعد الذكي')}`, `${btn('compare', `📱 ${t('مقارنة موبايلات')}`)}${btn('describe', `✍️ ${t('وصف منتج')}`)}${btn('chat', `💬 ${t('اسأل')}`)}`);
    document.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => { const want = b.dataset.tab === 'compare' ? '#/ai' : `#/ai?tab=${b.dataset.tab}`; if (location.hash === want) ai(); else location.hash = want; }; });
    try { status = await api('/admin/ai/status'); } catch (err) { c.innerHTML = `<div class="card panel">${esc(err.message)}</div>`; return; }
    if (!status.configured || !status.allowed) {
      const why = !status.allowed ? t('المساعد مسموح بس للمالك والمدير.') : status.is_owner ? t('شغّله من الإعدادات: حط مفتاح OpenRouter واختار الموديل.') : t('اطلب من صاحب المحل يشغّله.');
      c.innerHTML = `<div class="card panel ai-off"><div style="font-size:40px">🤖</div><h3>${t('المساعد مطفأ')}</h3><p class="muted">${why}</p>${status.is_owner ? `<a class="sm-btn primary" href="#/settings">${t('فتح الإعدادات')}</a>` : ''}</div>`;
      return;
    }
    const langSel = `<label class="ai-lang">${t('لغة الجواب')} <select class="input sm" id="aiLang">${[['ku', 'کوردی'], ['ar', 'العربية'], ['en', 'English']].map(([k, l]) => `<option value="${k}" ${S.lang === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`;
    c.innerHTML = `<div class="ai-bar">${langSel}<span class="muted" id="aiUse">${usageText()}</span><span class="muted ai-model" data-raw dir="ltr">${esc(status.model)}</span></div><div id="aiBody"></div>`;
    $('#aiLang').onchange = (e) => { S.lang = e.target.value; };
    const body = $('#aiBody');
    if (tab === 'describe') return describe(body);
    if (tab === 'chat') return chat(body);
    return compare(body);
  }

  function compare(body) {
    body.innerHTML = `<div class="two ai-two">
      <div class="card panel"><h3>📱 ${t('مقارنة موبايلات')}</h3><div id="cmpPick"></div></div>
      <div class="card panel">
        <h3>${t('المختارة')}</h3><div id="cmpSel" class="ai-sel"></div>
        <div class="field" style="margin-top:12px"><label>${t('أو اكتب موديل مو موجود بالمحل')}</label><div class="toolbar"><input class="input" id="cmpName" dir="auto" placeholder="Galaxy S25 Ultra"><button type="button" class="sm-btn" id="cmpAdd">${t('إضافة')}</button></div></div>
        <div class="field"><label>${t('شنو يهم الزبون؟ (اختياري)')}</label><div class="pos-chips" id="cmpChips">${['الكاميرا', 'البطارية', 'الألعاب', 'أرخص سعر', 'يدوم سنين'].map((k) => `<button type="button" data-f="${esc(t(k))}">${t(k)}</button>`).join('')}</div>
          <input class="input" id="cmpFocus" dir="auto" style="margin-top:8px" value="${esc(S.focus)}"></div>
        <button type="button" class="btn btn-primary btn-block" id="cmpGo">✨ ${t('قارن')}</button>
      </div></div><div id="cmpOut"></div>`;
    const drawSel = () => {
      const items = [...S.cmp.map((p, i) => `<span class="ai-chip"><span data-raw>${esc(pname(p))}</span> <small class="num">${fmt(p.price)}</small><button type="button" data-rmp="${i}" aria-label="remove">×</button></span>`),
        ...S.names.map((n, i) => `<span class="ai-chip ext"><span data-raw>${esc(n)}</span><button type="button" data-rmn="${i}" aria-label="remove">×</button></span>`)];
      $('#cmpSel').innerHTML = items.length ? items.join('') : `<p class="muted">${t('اختار موبايلين على الأقل')}</p>`;
      body.querySelectorAll('[data-rmp]').forEach((b) => { b.onclick = () => { S.cmp.splice(Number(b.dataset.rmp), 1); drawSel(); }; });
      body.querySelectorAll('[data-rmn]').forEach((b) => { b.onclick = () => { S.names.splice(Number(b.dataset.rmn), 1); drawSel(); }; });
    };
    const full = () => S.cmp.length + S.names.length >= 5;
    picker($('#cmpPick'), (p) => { if (!p || S.cmp.some((x) => x.id === p.id)) return; if (full()) return toast(t('أقصى شي 5')); S.cmp.push(p); drawSel(); }, t('ابحث عن موبايل بالمحل'));
    const addName = () => { const v = $('#cmpName').value.trim(); if (!v) return; if (full()) return toast(t('أقصى شي 5')); if (!S.names.includes(v)) S.names.push(v); $('#cmpName').value = ''; drawSel(); };
    $('#cmpAdd').onclick = addName; $('#cmpName').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); addName(); } };
    body.querySelectorAll('[data-f]').forEach((b) => { b.onclick = () => { const f = $('#cmpFocus'); const parts = f.value.split(/[,،]\s*/).filter(Boolean); if (!parts.includes(b.dataset.f)) parts.push(b.dataset.f); f.value = parts.join('، '); S.focus = f.value; }; });
    $('#cmpFocus').oninput = (e) => { S.focus = e.target.value; };
    drawSel();
    const out = $('#cmpOut');
    const show = (r) => {
      out.innerHTML = answerCard(r.text, meta(r), true);
      bindAnswer(out, r.text, () => {
        const names = [...S.cmp.map(pname), ...S.names].join(' / ');
        S.chat = [{ role: 'user', content: `${t('قارن')}: ${names}${S.focus ? ` — ${S.focus}` : ''}` }, { role: 'assistant', content: r.text }];
        S.ctx = S.cmp.slice(0, 6);
        location.hash = '#/ai?tab=chat';
      });
    };
    if (S.last.compare) show(S.last.compare);
    $('#cmpGo').onclick = async () => {
      if (S.cmp.length + S.names.length < 2) return toast(t('اختار موبايلين على الأقل'));
      const go = $('#cmpGo'); go.disabled = true; out.innerHTML = thinking(); out.scrollIntoView({ behavior: 'smooth', block: 'start' });
      try { const r = await api('/admin/ai/compare', { method: 'POST', body: { ids: S.cmp.map((p) => p.id), names: S.names, focus: S.focus, lang: S.lang } }); S.last.compare = r; show(r); refreshUsage(r); }
      catch (err) { out.innerHTML = `<div class="card panel err">${esc(errText(err))}</div>`; }
      finally { go.disabled = false; }
    };
  }

  function describe(body) {
    body.innerHTML = `<div class="two ai-two">
      <div class="card panel"><h3>✍️ ${t('اختار المنتج')}</h3><div id="dPick"></div></div>
      <div class="card panel"><h3>${t('المختارة')}</h3><div id="dSel" class="ai-sel"></div>
        <div class="field" style="margin-top:12px"><label>${t('ملاحظة للكتابة (اختياري)')}</label><input class="input" id="dNote" dir="auto"></div>
        <button type="button" class="btn btn-primary btn-block" id="dGo">✨ ${t('اكتب الوصف')}</button></div></div><div id="dOut"></div>`;
    const drawSel = () => { $('#dSel').innerHTML = S.desc ? `<span class="ai-chip"><span data-raw>${esc(pname(S.desc))}</span> <small class="num">${fmt(S.desc.price)}</small></span>` : `<p class="muted">${t('اختار المنتج')}</p>`; };
    picker($('#dPick'), (p) => { S.desc = p; drawSel(); }, t('ابحث عن موبايل بالمحل'));
    drawSel();
    const out = $('#dOut');
    const show = (r) => { out.innerHTML = answerCard(r.text, meta(r), false); bindAnswer(out, r.text); };
    if (S.last.describe) show(S.last.describe);
    $('#dGo').onclick = async () => {
      if (!S.desc) return toast(t('اختار المنتج'));
      const go = $('#dGo'); go.disabled = true; out.innerHTML = thinking();
      try { const r = await api('/admin/ai/describe', { method: 'POST', body: { id: S.desc.id, note: $('#dNote').value, lang: S.lang } }); S.last.describe = r; show(r); refreshUsage(r); }
      catch (err) { out.innerHTML = `<div class="card panel err">${esc(errText(err))}</div>`; }
      finally { go.disabled = false; }
    };
  }

  function chat(body) {
    const quick = ['اقترح إكسسوارات تنباع ويا موبايل', 'اكتب بوست انستغرام لعرض', 'زبون يسأل عن الضمان، شنو أرد؟', 'شلون أسعّر موبايل مستعمل؟'];
    body.innerHTML = `<div class="card panel ai-chat">
      <div class="ai-ctx"><details><summary>📎 ${t('منتجات للسياق')} <span id="ctxN" class="num"></span></summary><div id="ctxSel" class="ai-sel"></div><div id="ctxPick"></div></details>
        <button type="button" class="sm-btn" id="chatNew">🧹 ${t('محادثة جديدة')}</button></div>
      <div id="chatLog" class="ai-log"></div>
      <div class="pos-chips ai-quick" id="chatQuick">${quick.map((k) => `<button type="button" data-qk="${esc(t(k))}">${t(k)}</button>`).join('')}</div>
      <form id="chatF" class="ai-send"><textarea class="input" id="chatIn" rows="2" dir="auto" placeholder="${esc(t('اكتب سؤالك…'))}"></textarea><button class="btn btn-primary" id="chatGo">${t('إرسال')}</button></form></div>`;
    const log = $('#chatLog');
    const drawCtx = () => {
      $('#ctxN').textContent = S.ctx.length ? `(${S.ctx.length})` : '';
      $('#ctxSel').innerHTML = S.ctx.map((p, i) => `<span class="ai-chip"><span data-raw>${esc(pname(p))}</span><button type="button" data-rmc="${i}" aria-label="remove">×</button></span>`).join('');
      body.querySelectorAll('[data-rmc]').forEach((b) => { b.onclick = () => { S.ctx.splice(Number(b.dataset.rmc), 1); drawCtx(); }; });
    };
    picker($('#ctxPick'), (p) => { if (!p || S.ctx.some((x) => x.id === p.id) || S.ctx.length >= 6) return; S.ctx.push(p); drawCtx(); }, t('ابحث عن موبايل بالمحل'));
    drawCtx();
    const draw = () => {
      log.innerHTML = S.chat.length ? S.chat.map((m, i) => (m.role === 'user'
        ? `<div class="ai-msg me" data-raw dir="auto">${esc(m.content).replace(/\n/g, '<br>')}</div>`
        : `<div class="ai-msg bot"><div class="ai-md" data-raw dir="auto">${md(m.content)}</div><button type="button" class="sm-btn ai-cp" data-cpi="${i}">📋 ${t('نسخ')}</button></div>`)).join('')
        : `<p class="muted ai-hint">${t('اسأل عن أي شي بالمحل: بيع، أسعار، ردود على زبائن، بوستات، إكسسوارات…')}</p>`;
      log.querySelectorAll('[data-cpi]').forEach((b) => { b.onclick = async () => { try { await navigator.clipboard.writeText(S.chat[Number(b.dataset.cpi)].content); toast(t('تم النسخ')); } catch { toast(t('نسخ')); } }; });
      $('#chatQuick').hidden = S.chat.length > 0;
      log.scrollTop = log.scrollHeight;
    };
    draw();
    $('#chatNew').onclick = () => { S.chat = []; draw(); $('#chatIn').focus(); };
    body.querySelectorAll('[data-qk]').forEach((b) => { b.onclick = () => { $('#chatIn').value = b.dataset.qk; $('#chatIn').focus(); }; });
    const send = async () => {
      const v = $('#chatIn').value.trim(); if (!v) return;
      S.chat.push({ role: 'user', content: v }); $('#chatIn').value = ''; draw();
      log.insertAdjacentHTML('beforeend', `<div class="ai-msg bot wait"><div class="spinner"></div> ${t('دا يفكر…')}</div>`); log.scrollTop = log.scrollHeight;
      const go = $('#chatGo'); go.disabled = true;
      try { const r = await api('/admin/ai/chat', { method: 'POST', body: { messages: S.chat.slice(-16), ids: S.ctx.map((p) => p.id), lang: S.lang } }); S.chat.push({ role: 'assistant', content: r.text }); refreshUsage(r); draw(); }
      catch (err) { S.chat.pop(); draw(); $('#chatIn').value = v; toast(errText(err)); }
      finally { go.disabled = false; }
    };
    $('#chatF').onsubmit = (e) => { e.preventDefault(); send(); };
    $('#chatIn').onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !window.matchMedia('(max-width: 760px)').matches) { e.preventDefault(); send(); } };
  }

  Object.assign(ADM, { ai });
})();
