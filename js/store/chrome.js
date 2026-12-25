/* Storefront chrome: header, menu drawer, instant search, categories drawer, trust strip, WhatsApp, global clicks. */
(() => {
  'use strict';
  const RP = window.RP;
  const { I, S, BASE, store, $, esc, T, L, money, safeUrl, img, U, pkey, here, go, api, setAuth, usedOn, accOn, usedBadge } = RP;
  // a link to the shop's own page, not the bare site address left in the settings ("https://instagram.com/")
  const social = (u) => (/^https:\/\/[^/]+\/[^/?#]+/i.test(String(u || '')) ? String(u) : '');

  function applyLang() {
    const d = I18N[S.lang] || I18N.ku;
    document.documentElement.lang = S.lang === 'ku' ? 'ckb' : S.lang;
    document.documentElement.dir = d.dir;
    const logo = document.querySelector('.header .logo'); if (logo) logo.setAttribute('href', U(''));
    const bc = $('#btnCart'); if (bc) bc.setAttribute('href', U('cart'));
    $('#btnSearch').innerHTML = I.search;
    $('#btnMenu').innerHTML = I.menu;
    RP.updateCartBadge();
    $('#desktopNav').innerHTML = `
      <a href="${U()}" data-nav="home">${T('home')}</a>
      <a href="#" data-open-cats>${T('categories')}</a>
      <a href="${U()}orders" data-nav="orders">${T('myOrders')}</a>
      <a href="${U()}repair" data-nav="repair">${T('repairTitle')}</a>
      ${usedOn() ? `<a href="${U()}used" data-nav="used">${T('usedTitle')}</a>` : ''}
      <a href="${U()}profile" data-nav="profile">${T('profile')}</a>`;
    const fl = document.querySelector('.footer-links');
    if (fl) fl.innerHTML = `<a href="${U()}faq">${T('faq')}</a> · <a href="${U()}support">${T('support')}</a>`;
    syncLangLinks();
    renderMenu();
  }

  function openPanel(el) { closePanels(); el.classList.add('open'); $('#overlay').classList.add('open'); document.body.style.overflow = 'hidden'; }
  function closePanels() {
    document.querySelectorAll('.sheet.open, .drawer.open').forEach((e) => e.classList.remove('open'));
    $('#overlay').classList.remove('open'); document.body.style.overflow = '';
  }
  $('#overlay').addEventListener('click', closePanels);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePanels(); });

  function renderMenu() {
    const u = S.user;
    const route = here().split(/[/?]/)[0] || '';
    const item = (href, icon, cls, label, active, attrs = '') =>
      `<a class="menu-item ${active ? 'active' : ''}" href="${href}" ${attrs}><span class="mi ${cls}">${icon}</span>${label}<span class="chev">${I.chev}</span></a>`;
    const s = S.settings;
    $('#menuDrawer').innerHTML = `
      <div class="drawer-head">
        <a href="${U()}" class="logo"><span>${esc(s.store_name || 'Store')}</span><span class="dot"></span></a>
        <button class="close-btn" data-close>${I.close}</button>
      </div>
      <div class="drawer-body">
        ${u ? `<a href="${U()}profile" class="card menu-user"><span class="avatar">${esc((u.name || '?').charAt(0).toUpperCase())}</span>
          <span class="info"><b>${esc(u.name)}</b><span class="num">${esc(u.phone)}</span><br><span class="pill">${T('customer')}</span> <span style="color:var(--brand);font-weight:700">${T('profile')}</span></span>
          <span class="chev" style="width:20px;color:var(--muted)">${I.chev}</span></a>`
        : `<div class="card menu-user"><span class="avatar">?</span><span class="info"><b>${T('welcome')}</b><a class="pill" href="${U()}quick">${T('login')}</a></span></div>`}
        <div class="card menu-list">
          ${item(U(''), I.home, `o ${route === '' ? 'solid' : ''}`, T('home'), route === '')}
          ${item('#', I.list, 'b', T('categories'), false, 'data-open-cats')}
          ${item(U('cart'), I.basket, 'g', T('cart'), route === 'cart')}
          ${item(U('orders'), I.bag, 'p', T('myOrders'), route === 'orders')}
          ${item('#', I.search, 'y', T('search'), false, 'data-open-search')}
          ${item(U('finder'), I.spark, 'p', T('finderTitle'), route === 'finder')}
          ${usedOn() ? item(U('used'), I.swap, 'g', T('usedTitle'), route === 'used') : ''}
          ${accOn() ? item(U('accessories-finder'), I.shapes, 'b', T('accFinderTitle'), route === 'accessories-finder') : ''}
          ${S.settings.tradein_enabled === '1' ? item(U('tradein'), I.swap, 'g', T('tiTitle'), route === 'tradein') : ''}
          ${S.settings.repair_enabled === '1' ? item(U('repair'), I.wrench, 'o', T('repairTitle'), route === 'repair' || route === 'repairs') : ''}
          ${item(U('faq'), I.help, 'b', T('faq'), route === 'faq')}
          ${u && u.role && u.role !== 'customer' ? item(esc(S.adminPath || '/admin'), I.admin, 'r', T('adminPanel'), false) : ''}
        </div>
        <div class="card lang-box">
          <div class="lbl">${I.globe}${T('language')}</div>
          <div class="seg">
            <button data-lang="ku" class="${S.lang === 'ku' ? 'active' : ''}">کوردی</button>
            <button data-lang="en" class="${S.lang === 'en' ? 'active' : ''}">English</button>
            <button data-lang="ar" class="${S.lang === 'ar' ? 'active' : ''}">العربية</button>
          </div>
        </div>
        <div class="socials-lbl">${T('followUs')}</div>
        <div class="socials">
          ${s.whatsapp ? `<a href="https://wa.me/${esc(String(s.whatsapp).replace(/\D/g, ''))}" target="_blank" rel="noopener" style="color:#25D366">${I.whatsapp}</a>` : ''}
          ${social(s.instagram) ? `<a href="${esc(s.instagram)}" target="_blank" rel="noopener" style="color:#E1306C">${I.instagram}</a>` : ''}
          ${social(s.facebook) ? `<a href="${esc(s.facebook)}" target="_blank" rel="noopener" style="color:#1877F2">${I.facebook}</a>` : ''}
          ${social(s.tiktok) ? `<a href="${esc(s.tiktok)}" target="_blank" rel="noopener" style="color:#111">${I.tiktok}</a>` : ''}
        </div>
        ${u ? `<button class="btn btn-danger btn-block" data-logout>${I.logout}${T('logout')}</button>` : ''}
      </div>`;
  }

  function renderSearchSheet() {
    const tags = String(S.settings.search_tags || '').split(',').map((x) => x.trim()).filter(Boolean);
    $('#searchSheet').innerHTML = `
      <div class="grab"></div>
      <div class="sheet-head"><h3><span class="hic">${I.search}</span>${T('searchTitle')}</h3><button class="close-btn" data-close>${I.close}</button></div>
      <form id="searchForm">
        <label class="search-box">${I.search}<input id="searchInput" type="search" placeholder="${esc(T('searchPh'))}" autocomplete="off" enterkeyhint="search" aria-controls="suggestBox"></label>
        <div id="suggestBox" class="suggest" role="listbox" aria-live="polite"></div>
        <div id="recentBox"></div>
        <div class="chips"><span class="lbl">${I.wand}${T('trendingNow')}</span>${tags.map((t) => `<button type="button" class="chip" data-q="${esc(t)}">${esc(t)}</button>`).join('')}</div>
        <button class="btn btn-primary" type="submit">${I.search}${T('search')}</button>
        <button class="btn btn-soft" type="button" data-close>${T('close')}</button>
      </form>`;
    $('#searchForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const q = $('#searchInput').value.trim();
      if (q) { addRecent(q); closePanels(); go(`search/${encodeURIComponent(q)}`); }
    });
    drawRecent();
    let timer; let seq = 0;
    $('#searchInput').addEventListener('input', () => {
      clearTimeout(timer);
      const q = $('#searchInput').value.trim();
      if (q.length < 2) { $('#suggestBox').innerHTML = ''; drawRecent(); return; }
      timer = setTimeout(async () => {
        const my = ++seq;
        const r = await api(`/search/suggest?q=${encodeURIComponent(q)}`).catch(() => null);
        if (my !== seq || !r || !$('#suggestBox')) return;
        $('#recentBox').innerHTML = '';
        drawSuggest(r, q);
      }, 220);
    });
    $('#searchSheet').addEventListener('click', (e) => {
      const a = e.target.closest('[data-sg]'); if (a) addRecent($('#searchInput').value.trim() || a.dataset.sg);
      const rq = e.target.closest('[data-recent]');
      if (rq) { e.preventDefault(); addRecent(rq.dataset.recent); closePanels(); go(`search/${encodeURIComponent(rq.dataset.recent)}`); }
      if (e.target.closest('[data-clear-recent]')) { e.preventDefault(); store.del('recent_q'); drawRecent(); }
    });
  }

  function addRecent(q) { q = String(q || '').trim().slice(0, 60); if (!q) return; try { sessionStorage.setItem('rp_q', q); } catch { /* private mode */ } store.set('recent_q', [q, ...store.get('recent_q', []).filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 5)); }
  function drawRecent() {
    const box = $('#recentBox'); if (!box) return;
    const list = store.get('recent_q', []);
    box.innerHTML = list.length ? `<div class="recent"><div class="recent-head"><span>${I.search}${T('recentSearches')}</span><button type="button" class="link-btn" data-clear-recent>${T('clearRecent')}</button></div>
      <div class="chips">${list.map((q) => `<button type="button" class="chip" data-recent="${esc(q)}">${esc(q)}</button>`).join('')}</div></div>` : '';
  }
  function drawSuggest(r, q) {
    const box = $('#suggestBox');
    const mark = (text) => { const t = esc(text); const k = esc(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); return k.length >= 2 ? t.replace(new RegExp(`(${k})`, 'ig'), '<mark>$1</mark>') : t; };
    if (!r.products.length && !r.categories.length) { box.innerHTML = `<div class="sg-empty">${esc(T('noResultsFor', { x: q }))}</div>`; return; }
    box.innerHTML = `${r.categories.length ? `<div class="sg-cats">${r.categories.map((c) => `<a class="chip" href="${U()}category/${c.id}" data-close-nav data-sg="${esc(c.name)}">${I.list}${esc(L(c, 'name'))}</a>`).join('')}</div>` : ''}
      ${r.products.map((p) => `<a class="sg-item" role="option" href="${U(`product/${pkey(p)}`)}" data-close-nav data-sg="${esc(L(p, 'name'))}">
        <img src="${img(p.thumb || p.image)}" alt="" loading="lazy" decoding="async" width="48" height="48">
        <span class="sg-body"><span class="sg-name">${mark(L(p, 'name'))}</span>
          <span class="sg-meta">${p.model_code ? `<span class="sg-code num ${p.code_match ? 'hit' : ''}" dir="ltr">${p.code_match ? mark(p.model_code) : esc(p.model_code)}</span>` : ''}${p.is_used ? `<span class="sg-used num">${esc(usedBadge(p))}</span>` : ''}
            <span class="sg-stock ${p.stock > 0 ? 'in' : 'out'}">${T(p.stock > 0 ? 'inStock' : 'soldOut')}</span></span></span>
        <span class="sg-price">${p.has_variants ? `<small>${T('from')}</small>` : ''}${money(p.price)}</span></a>`).join('')}
      <button type="submit" class="btn btn-soft btn-block sg-all">${esc(T('viewAllResults', { x: q }))}</button>`;
  }
  function openSearch() { renderSearchSheet(); openPanel($('#searchSheet')); setTimeout(() => $('#searchInput').focus(), 250); }

  function renderCatDrawer(selId) {
    const cats = S.categories;
    if (!cats.length) return;
    const sel = cats.find((c) => c.id === selId) || cats[0];
    $('#catDrawer').innerHTML = `
      <div class="drawer-head"><h3><span style="color:var(--brand);width:28px;height:28px;display:inline-block">${I.shapes}</span>${T('categories')}</h3><button class="close-btn" data-close style="background:none">${I.close}</button></div>
      <div class="cat-layout">
        <div class="cat-side">${cats.map((c) => `<button data-cat-side="${c.id}" class="${c.id === sel.id ? 'active' : ''}"><div class="img"><img src="${img(c.image)}" alt="" loading="lazy" decoding="async"></div>${esc(L(c, 'name'))}</button>`).join('')}</div>
        <div class="cat-main">
          ${usedOn() || accOn() ? `<div class="cat-quick">${usedOn() ? `<a href="${U()}used" data-close-nav>${I.swap}${T('usedTitle')}</a>` : ''}${accOn() ? `<a href="${U()}accessories-finder" data-close-nav>${I.shapes}${T('accFinderTitle')}</a>` : ''}</div>` : ''}
          <a class="sub-item all" href="${U()}category/${sel.id}" data-close-nav>${esc(T('allOf', { x: L(sel, 'name') }))}<span>${I.arrow}</span></a>
          ${sel.children.map((s) => `<a class="sub-item" href="${U()}category/${s.id}" data-close-nav>${esc(L(s, 'name'))}<span class="cnt num">${s.count}</span><span>${I.chev}</span></a>`).join('')}
        </div>
      </div>`;
  }
  function openCats() { renderCatDrawer(); openPanel($('#catDrawer')); }

  const APP_PATH = new RegExp(`^${BASE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(ku|ar|en)(/|$)`);
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (e.target.closest('[data-add],[data-wish]')) return;
    const a = e.target.closest('a[href]'); if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
    const href = a.getAttribute('href');
    if (href.startsWith('#/')) { e.preventDefault(); closePanels(); go(href.slice(2)); return; }
    if (href === '#' || href.startsWith('#')) return;
    let u; try { u = new URL(a.href, location.href); } catch { return; }
    if (u.origin !== location.origin) return;
    const m = u.pathname.match(APP_PATH); if (!m) return;
    e.preventDefault();
    if (m[1] !== S.lang) { S.lang = m[1]; store.set('lang', S.lang); document.cookie = `rp_lang=${S.lang}; path=${BASE}; max-age=31536000; SameSite=Lax`; applyLang(); }
    closePanels();
    if (u.pathname + u.search !== location.pathname + location.search) history.pushState(null, '', u.pathname + u.search);
    RP.route();
  });

  function syncLangLinks() {
    const r = here();
    document.querySelectorAll('.footer-langs a[hreflang]').forEach((a) => {
      const l = a.hreflang === 'ckb' ? 'ku' : a.hreflang;
      a.href = `${BASE}${l}/${r}`;
    });
  }

  document.addEventListener('click', (e) => {
    const wb = e.target.closest('[data-wish]');
    if (wb) { e.preventDefault(); e.stopPropagation(); RP.toggleWish(Number(wb.dataset.wish), wb); return; }
    if (e.target.closest('[data-back]')) { if (history.length > 1) history.back(); else go(''); return; }
    const t = e.target.closest('[data-close],[data-close-nav],[data-open-cats],[data-open-search],[data-lang],[data-logout],[data-cat-side],[data-q],[data-add]');
    if (!t) return;
    if (t.matches('[data-close]')) { e.preventDefault(); closePanels(); }
    else if (t.matches('[data-close-nav]')) { closePanels(); }
    else if (t.matches('[data-open-cats]')) { e.preventDefault(); openCats(); }
    else if (t.matches('[data-open-search]')) { e.preventDefault(); openSearch(); }
    else if (t.matches('[data-lang]')) {
      S.lang = t.dataset.lang; store.set('lang', S.lang); document.cookie = `rp_lang=${S.lang}; path=${BASE}; max-age=31536000; SameSite=Lax`; applyLang(); history.replaceState(null, '', U(here())); RP.route();
      setTimeout(() => openPanel($('#menuDrawer')), 0);
    } else if (t.matches('[data-logout]')) {
      api('/auth/logout', { method: 'POST' }).catch(() => {});
      setAuth(null, null); closePanels(); go('');
    } else if (t.matches('[data-cat-side]')) { renderCatDrawer(Number(t.dataset.catSide)); }
    else if (t.matches('[data-q]')) { closePanels(); go(`search/${encodeURIComponent(t.dataset.q)}`); }
    else if (t.matches('[data-add]')) {
      e.preventDefault(); e.stopPropagation();
      const p = RP.productCache.get(Number(t.dataset.add));
      if (p) RP.addToCart(p);
    }
  });
  $('#btnSearch').addEventListener('click', openSearch);
  $('#btnMenu').addEventListener('click', () => { renderMenu(); openPanel($('#menuDrawer')); });

  function trustStrip() {
    const s = S.settings;
    const items = [[I.shield, T('trustOriginal')], [I.money, T('trustCod')], [I.truck, T('trustFast')]];
    if (Number(s.exchange_days) > 0) items.push([I.check, T('trustExchange', { x: s.exchange_days })]);
    if (s.warranty_text) items.push([I.shield, s.warranty_text]);
    if (s.store_address) items.push([I.map, s.store_address, safeUrl(s.store_map_url)]);
    return `<div class="trust">${items.map(([ic, txt, link]) => link
      ? `<a class="trust-item" href="${esc(link)}" target="_blank" rel="noopener">${ic}<span>${esc(txt)}</span></a>`
      : `<div class="trust-item">${ic}<span>${esc(txt)}</span></div>`).join('')}</div>`;
  }

  function renderWhatsApp() {
    const num = String(S.settings.whatsapp || '').replace(/\D/g, '');
    let el = $('#waFloat');
    if (!num || S.hideWa) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('a'); el.id = 'waFloat'; el.className = 'wa-float'; el.target = '_blank'; el.rel = 'noopener'; document.body.appendChild(el); }
    const msg = S.waContext ? T('waProductMsg', { x: S.waContext }) : T('waGeneralMsg');
    el.href = `https://wa.me/${num}?text=${encodeURIComponent(msg)}`;
    el.innerHTML = `${I.whatsapp}<span>${T('whatsappAsk')}</span>`;
    el.setAttribute('aria-label', T('whatsappAsk'));
  }

  Object.assign(RP, { applyLang, openPanel, closePanels, renderMenu, openSearch, openCats, syncLangLinks, trustStrip, renderWhatsApp });
})();
