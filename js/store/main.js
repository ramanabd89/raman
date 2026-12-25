/* Storefront entry point: mobile tabbar, client router, UTM capture, language gate, and boot. */
(() => {
  'use strict';
  const RP = window.RP;
  const { I, S, BASE, store, $, app, esc, T, U, here, api, track, usedOn, accOn } = RP;

  function renderTabbar(p0) {
    const n = RP.cartCount();
    const tabs = [[U(''), I.home, T('tabHome'), !p0], ['#', I.list, T('tabCats'), false, 'data-open-cats'],
      S.settings.repair_enabled === '1' ? [U('repair'), I.wrench, T('tabRepair'), ['repair', 'repairs', 'warranty'].includes(p0)] : [U('finder'), I.spark, T('finderTitle').split(' ')[0], p0 === 'finder'],
      [U('cart'), I.basket, T('tabCart'), p0 === 'cart', '', n], [U('profile'), I.user, T('tabMe'), ['profile', 'orders', 'order', 'addresses', 'quick', 'login'].includes(p0)]];
    $('#tabbar').innerHTML = tabs.map(([href, ic, label, on, attr, badge]) => `<a href="${href}" class="${on ? 'on' : ''}" ${attr || ''}>${ic}${badge ? `<b class="num">${badge}</b>` : ''}<span>${esc(label)}</span></a>`).join('');
  }

  function route() {
    app.onclick = null;
    S.waContext = '';
    S.hideWa = ['cart', 'checkout', 'quick', 'login', 'register', 'reset', 'tradein', 'finder', 'repair'].includes(here().split(/[/?]/)[0]);
    RP.renderWhatsApp();
    RP.closePanels();
    const [pathPart, query] = here().split('?');
    const parts = pathPart.split('/').filter(Boolean);
    const qs = new URLSearchParams(query || '');
    if (qs.get('ref')) store.set('ref', qs.get('ref'));
    document.querySelectorAll('#desktopNav a').forEach((a) => a.classList.toggle('active', a.dataset.nav === (parts[0] || 'home')));
    window.scrollTo(0, 0);
    const [p0, p1] = parts;
    document.body.classList.toggle('has-buybar', p0 === 'product');
    document.body.classList.toggle('no-tabbar', ['product', 'checkout', 'quick', 'login', 'register', 'reset'].includes(p0));
    $('#buybar').classList.toggle('hidden', p0 !== 'product');
    renderTabbar(p0);
    track(`/${parts.slice(0, p0 === 'product' || p0 === 'category' ? 2 : 1).join('/')}`, p0 === 'product' ? parseInt(p1, 10) : null);
    RP.syncLangLinks();
    const staff = S.user && S.user.role && S.user.role !== 'customer';
    if (S.settings.maintenance_mode === '1' && !staff && !['login', 'quick', 'faq'].includes(p0)) return RP.viewMaintenance();
    switch (p0) {
      case undefined: return RP.viewHome();
      case 'category': return RP.viewCategory(parseInt(p1, 10));
      case 'search': return RP.viewSearch(decodeURIComponent(p1 || ''));
      case 'product': return RP.viewProduct(parseInt(p1, 10));
      case 'cart': return RP.viewCart();
      case 'checkout': return RP.viewCheckout();
      case 'login': return RP.viewLogin('login', qs.get('next'));
      case 'register': return RP.viewLogin('register', qs.get('next'));
      case 'reset': return RP.viewLogin('reset', qs.get('next'));
      case 'quick': return RP.viewQuick(qs.get('next'));
      case 'profile': return RP.viewProfile();
      case 'orders': return RP.viewOrders(p1);
      case 'order': return RP.viewOrder(Number(p1));
      case 'addresses': return RP.viewAddresses();
      case 'edit-profile': return RP.viewEditProfile();
      case 'support': return RP.viewSupport();
      case 'faq': return RP.viewFaq();
      case 'tradein': return RP.viewTradein(qs.get('from') === 'cart');
      case 'finder': return RP.viewFinder();
      case 'repair': return RP.viewRepair(qs.get('resume') === '1', qs.get('start') === '1');
      case 'repairs': return RP.viewRepairs(p1);
      case 'warranty': return RP.viewWarranty(p1);
      case 'compare': return RP.viewCompare(qs.get('ids'));
      case 'wishlist': return RP.viewWishlist();
      case 'used': return usedOn() ? RP.viewUsed() : RP.viewHome();
      case 'accessories-finder': return accOn() ? RP.viewAccFinder() : RP.viewHome();
      default: return RP.viewHome();
    }
  }

  function captureSource() {
    const qs = new URLSearchParams(location.search);
    const src = [qs.get('utm_source') || qs.get('src'), qs.get('utm_campaign')].filter(Boolean).join('_').replace(/[^\w\-.]/g, '').slice(0, 60);
    if (src) store.set('src', { v: src, t: Date.now() });
  }

  function askLanguage() {
    return new Promise((resolve) => {
      const el = document.createElement('div');
      el.className = 'lang-gate';
      el.innerHTML = `<div class="lang-card" role="dialog" aria-modal="true" aria-label="Language">
        <div class="logo" style="justify-content:center;margin-bottom:6px"><span>${esc(S.settings.store_name || '')}</span><span class="dot"></span></div>
        <h2>زمانێک هەڵبژێرە<br><span>اختر اللغة · Choose your language</span></h2>
        ${[['ku', 'کوردی', 'سۆرانی'], ['ar', 'العربية', 'عربي'], ['en', 'English', 'English']].map(([k, l, sub]) =>
          `<button class="lang-opt ${S.lang === k ? 'suggested' : ''}" data-pick="${k}" lang="${k === 'ku' ? 'ckb' : k}" dir="${k === 'en' ? 'ltr' : 'rtl'}"><b>${l}</b><small>${sub}</small></button>`).join('')}
      </div>`;
      document.body.appendChild(el);
      document.body.style.overflow = 'hidden';
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-pick]'); if (!b) return;
        S.lang = b.dataset.pick; S.langChosen = true; store.set('lang', S.lang);
        document.cookie = `rp_lang=${S.lang}; path=${BASE}; max-age=31536000; SameSite=Lax`;
        el.remove(); document.body.style.overflow = '';
        resolve();
      });
    });
  }

  async function init() {
    if (location.hash.startsWith('#/')) history.replaceState(null, '', U(location.hash.slice(2)));
    captureSource();
    $('#year').textContent = new Date().getFullYear();
    document.querySelectorAll('link[data-async-font]').forEach((l) => { l.media = 'all'; });
    RP.applyLang();
    let boot = null;
    try { const el = document.getElementById('rp-boot'); boot = el ? JSON.parse(el.textContent) : null; } catch { boot = null; }
    const [settings, cats] = boot && boot.settings ? [boot.settings, boot.categories || []]
      : await Promise.all([api('/settings').catch(() => ({})), api('/categories').catch(() => [])]);
    if (boot && boot.csrf) settings.csrf = boot.csrf;
    S.bootBanners = boot ? boot.banners : null;
    S.settings = settings; S.categories = cats;
    const name = settings.store_name || 'Store';
    document.title = name;
    $('#storeName').textContent = name;
    document.querySelectorAll('.js-store-name').forEach((e) => { e.textContent = name; });
    if (settings.store_address) {
      const f = document.createElement('div'); f.className = 'footer-addr';
      f.innerHTML = `${I.map}${RP.safeUrl(settings.store_map_url) ? `<a href="${esc(settings.store_map_url)}" target="_blank" rel="noopener">${esc(settings.store_address)}</a>` : esc(settings.store_address)}`;
      document.querySelector('.footer .container').insertBefore(f, document.querySelector('.footer .container').lastElementChild);
    }
    if (settings.slogan) { const sl = document.createElement('div'); sl.className = 'footer-slogan'; sl.textContent = settings.slogan; document.querySelector('.footer .logo').after(sl); }
    const fl = document.createElement('div'); fl.className = 'footer-links'; fl.innerHTML = `<a href="${U()}faq">${T('faq')}</a> · <a href="${U()}support">${T('support')}</a>`;
    document.querySelector('.footer .container').insertBefore(fl, document.querySelector('.footer .container').lastElementChild);
    if (S.user) {
      try { const me = await api('/me'); S.adminPath = me.admin_path; S.user = me.user; store.set('user', me.user); RP.syncWish(); } catch { /* a weak connection must not sign the customer out; a real 401 already did (api → setAuth) */ }
    }
    store.del('token');
    if (!S.langChosen) {
      const before = S.lang; await askLanguage(); RP.applyLang();
      history.replaceState(null, '', S.lang !== before ? U(here()) : location.pathname + location.search);
    } else {
      store.set('lang', S.lang);
      if (location.hash === '#pick') history.replaceState(null, '', location.pathname + location.search);
    }
    RP.renderMenu();
    RP.renderWhatsApp();
    window.addEventListener('popstate', route);
    route();
  }

  Object.assign(RP, { renderTabbar, route });
  init();
})();
