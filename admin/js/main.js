/* Admin entry point: route table, hash router, and initial boot. */
(() => {
  'use strict';
  const ADM = window.ADM;
  const { ERR, NAV, state, api, toast, showLogin, allowed, navItems } = ADM;

  const ROUTES = {
    reviews: ADM.reviews, repairs: ADM.repairs, tradein: ADM.tradein,
    dashboard: ADM.dashboard, orders: ADM.orders, products: ADM.products,
    categories: ADM.categories, banners: ADM.banners, coupons: ADM.coupons,
    users: ADM.users, settings: ADM.settings, security: ADM.security,
    carts: ADM.carts, expenses: ADM.expenses, bulk: ADM.bulk,
    presets: ADM.presets, tags: ADM.tags, stock: ADM.stock,
    analytics: ADM.analytics, staff: ADM.staff, faqs: ADM.faqs, pos: ADM.pos, ai: ADM.ai,
  };

  async function render() {
    if (!state.me) {
      try { state.me = await api('/me'); }
      catch (e) { if (e.code !== 'unauthorized' && e.code !== 'forbidden') showLogin(); return; }
      if (state.me.user.role === 'customer') return showLogin(ERR.forbidden);
    }
    let key = (location.hash.replace(/^#\/?/, '').split(/[/?]/)[0]) || 'dashboard';
    const item = NAV.flatMap(([, items]) => items).find(([k]) => k === key);
    if (!item || !allowed(item[2])) key = (navItems()[0] || ['security'])[0];
    try { await (ROUTES[key] || ADM.dashboard)(); }
    catch (e) { if (e.code !== 'unauthorized' && e.code !== 'forbidden') toast(e.message); }
  }

  ADM.render = render;
  window.addEventListener('hashchange', render);
  render();
})();
