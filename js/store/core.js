/* Storefront core: icons, state, storage, URL/API/auth/toast helpers, shared RP namespace. */
(() => {
  'use strict';

  const I = {
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    basket: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M9.6 2.7a1 1 0 0 1 .4 1.4L7.7 8h8.6L14 4.1a1 1 0 1 1 1.7-1l2.9 4.9H21a1 1 0 0 1 1 1.2l-1.9 9.3A3 3 0 0 1 17.2 21H6.8a3 3 0 0 1-2.9-2.5L2 9.2A1 1 0 0 1 3 8h2.4l2.9-4.9a1 1 0 0 1 1.3-.4ZM9 12a1 1 0 0 0-1 1v3a1 1 0 1 0 2 0v-3a1 1 0 0 0-1-1Zm3 0a1 1 0 0 0-1 1v3a1 1 0 1 0 2 0v-3a1 1 0 0 0-1-1Zm3 0a1 1 0 0 0-1 1v3a1 1 0 1 0 2 0v-3a1 1 0 0 0-1-1Z"/></svg>',
    menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    minus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"><path d="M5 12h14"/></svg>',
    chev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>',
    chevR: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5m6-6-6 6 6 6"/></svg>',
    fire: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2s5 4.5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 1-3.5S9 11 11 11c0-4 1-9 1-9Zm0 20a7 7 0 0 0 7-7c0-1.5-.4-2.8-1-4 0 0-1 7-6 7s-5-3-5-3a7 7 0 0 0 5 7Z"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="m12 2 3 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.3l-6.2 3.3 1.4-6.8L2 9.1l7-.8L12 2Z"/></svg>',
    bolt: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z"/></svg>',
    sortUp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 20V4m0 0L3 7m3-3 3 3M13 6h8M13 11h6M13 16h4"/></svg>',
    sortDown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 4v16m0 0-3-3m3 3 3-3M13 6h4M13 11h6M13 16h8"/></svg>',
    box: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 7.5 7 4h4l-1.5 4H3V7.5ZM21 7.5 17 4h-4l1.5 4H21V7.5ZM3 10h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-8Zm6 3a1 1 0 1 0 0 2h6a1 1 0 1 0 0-2H9Z"/></svg>',
    bag: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 7V6a4 4 0 1 1 8 0v1h2a1 1 0 0 1 1 .9l1 12A2 2 0 0 1 18 22H6a2 2 0 0 1-2-2.1l1-12A1 1 0 0 1 6 7h2Zm2 0h4V6a2 2 0 1 0-4 0v1Z"/></svg>',
    home: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M11.3 2.3a1 1 0 0 1 1.4 0l9 8.5A1 1 0 0 1 21 12.5h-1V20a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1v-7.5H3a1 1 0 0 1-.7-1.7l9-8.5Z"/></svg>',
    list: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm2 4a1 1 0 1 0 0 2 1 1 0 0 0 0-2Zm4 0a1 1 0 1 0 0 2h8a1 1 0 1 0 0-2h-8Zm-4 4a1 1 0 1 0 0 2 1 1 0 0 0 0-2Zm4 0a1 1 0 1 0 0 2h8a1 1 0 1 0 0-2h-8Zm-4 4a1 1 0 1 0 0 2 1 1 0 0 0 0-2Zm4 0a1 1 0 1 0 0 2h8a1 1 0 1 0 0-2h-8Z"/></svg>',
    shapes: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2 17 10H7l5-8Z"/><circle cx="7" cy="17" r="5"/><rect x="13" y="12" width="9" height="10" rx="2"/></svg>',
    globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/></svg>',
    logout: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M15 8l4 4-4 4M19 12H9"/></svg>',
    gift: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M20 7h-2.2A3 3 0 0 0 12 3.8 3 3 0 0 0 6.2 7H4a1 1 0 0 0-1 1v3a1 1 0 0 0 1 1h7V7h2v5h7a1 1 0 0 0 1-1V8a1 1 0 0 0-1-1ZM9 7a1 1 0 1 1 1-1v1H9Zm6 0h-1V6a1 1 0 1 1 1 1ZM4 14v5a2 2 0 0 0 2 2h5v-7H4Zm9 7h5a2 2 0 0 0 2-2v-5h-7v7Z"/></svg>',
    map: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7Zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5Z"/></svg>',
    shield: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2 4 5v6c0 5 3.4 9.7 8 11 4.6-1.3 8-6 8-11V5l-8-3Z"/></svg>',
    headset: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="1.5" fill="currentColor"/><rect x="17" y="14" width="4" height="6" rx="1.5" fill="currentColor"/></svg>',
    money: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M9 3h6l-1.5 3h-3L9 3Zm1.5 4h3C17 9 20 13 20 16.5 20 19.5 17.5 21 12 21s-8-1.5-8-4.5C4 13 7 9 10.5 7Zm2.2 4h-1.4v.8c-1 .2-1.8.9-1.8 1.9 0 1.2 1 1.6 2 1.9.8.2 1 .4 1 .7 0 .3-.3.5-.8.5-.6 0-1-.3-1.2-.7l-1.2.5c.3.8 1 1.3 2 1.4v.8h1.4v-.8c1-.2 1.8-.9 1.8-2 0-1.2-1-1.6-2-1.8-.8-.2-1-.4-1-.7 0-.3.3-.5.8-.5s.8.2 1 .6l1.2-.5c-.3-.7-.9-1.1-1.8-1.3V11Z"/></svg>',
    wallet: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 5h14a2 2 0 0 1 2 2v1h-5a4 4 0 0 0 0 8h5v1a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm11 5h6a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1h-6a2 2 0 1 1 0-4Z"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>',
    whatsapp: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.6 14.2c-.2.7-1.4 1.3-2 1.3-.5.1-1.2.1-1.9-.1-.4-.1-1-.3-1.7-.6-3-1.3-5-4.4-5.1-4.6-.2-.2-1.2-1.6-1.2-3s.8-2.2 1-2.5c.3-.3.6-.4.8-.4h.6c.2 0 .4 0 .7.5l1 2.3c.1.2.1.4 0 .6l-.3.5-.5.5c-.1.2-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.7-.1l1-1.2c.2-.3.4-.3.7-.2l2.2 1c.3.2.5.2.6.4 0 0 0 .7-.2 1.4Z"/></svg>',
    instagram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor"/></svg>',
    facebook: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-1.6 19.9V14.9H7.9V12h2.5V9.8c0-2.5 1.5-3.9 3.8-3.9 1.1 0 2.2.2 2.2.2v2.5h-1.3c-1.2 0-1.6.8-1.6 1.6V12h2.8l-.4 2.9h-2.4v7A10 10 0 0 0 12 2Z"/></svg>',
    tiktok: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M16.5 2h-3.3v13.2a2.9 2.9 0 1 1-2-2.8V9a6.2 6.2 0 1 0 5.3 6.2V8.6a7.6 7.6 0 0 0 4.4 1.4V6.7a4.4 4.4 0 0 1-4.4-4.7Z"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20Zm1 5h-2v6l5 3 1-1.7-4-2.3V7Z"/></svg>',
    truck: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M2 6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v1h2.6a2 2 0 0 1 1.7 1l1.5 2.6c.1.3.2.6.2.9V16a2 2 0 0 1-2 2h-.3a3 3 0 0 1-5.4 0H9.7a3 3 0 0 1-5.4 0H4a2 2 0 0 1-2-2V6Zm14 3v3h4.2l-1.6-3H16ZM7 16a1 1 0 1 0 0 2 1 1 0 0 0 0-2Zm10 0a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20Zm4.3 6.3-5.6 5.6-2.3-2.3-1.4 1.4 3.7 3.7 7-7-1.4-1.4Z"/></svg>',
    xCircle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="m9 9 6 6m0-6-6 6"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg>',
    phone: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25c1.1.37 2.3.57 3.6.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.3.2 2.5.57 3.6a1 1 0 0 1-.25 1l-2.2 2.2Z"/></svg>',
    wand: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m3 21 12-12M15 4V2M15 10V8M19 6h2M9 6h2M18 3l1-1M18 9l1 1"/></svg>',
    heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M12 20.5s-7.5-4.6-9.2-9.4C1.6 7.6 3.9 4 7.4 4c2 0 3.5 1.1 4.6 2.6C13.1 5.1 14.6 4 16.6 4c3.5 0 5.8 3.6 4.6 7.1-1.7 4.8-9.2 9.4-9.2 9.4Z"/></svg>',
    share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></svg>',
    help: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20Zm0 14.5a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5ZM12 6a3.5 3.5 0 0 0-3.5 3.5h2a1.5 1.5 0 1 1 2.2 1.3c-.9.5-1.7 1.3-1.7 2.7v.5h2v-.4c0-.6.3-.9.9-1.3A3.5 3.5 0 0 0 12 6Z"/></svg>',
    swap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h13l-3-3M20 16H7l3 3"/></svg>',
    spark: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M11 2 9.4 7.4 4 9l5.4 1.6L11 16l1.6-5.4L18 9l-5.4-1.6L11 2Zm7 11-.9 2.6-2.6.9 2.6.9.9 2.6.9-2.6 2.6-.9-2.6-.9L18 13Z"/></svg>',
    wrench: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M21.7 6.3a1 1 0 0 0-1.6-.3l-2.6 2.6-2-.4-.4-2 2.6-2.6a1 1 0 0 0-.3-1.6 6 6 0 0 0-7.9 7.6l-6.7 6.7a2.5 2.5 0 0 0 3.5 3.5l6.7-6.7a6 6 0 0 0 7.6-7.9Z"/></svg>',
    user: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0 12c4.4 0 8 2.2 8 5v1a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-1c0-2.8 3.6-5 8-5Z"/></svg>',
    sliders: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.1v13.8a1 1 0 0 0 1.5.9l11-6.9a1 1 0 0 0 0-1.8l-11-6.9A1 1 0 0 0 8 5.1Z"/></svg>',
    scale: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4 3 8l4 4M3 8h14M17 12l4 4-4 4M21 16H7"/></svg>',
    admin: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 4h7v7H4V4Zm9 0h7v7h-7V4ZM4 13h7v7H4v-7Zm9 0h7v7h-7v-7Z"/></svg>',
  };

  function detectLang() {
    const langs = (navigator.languages || [navigator.language || '']).map((l) => String(l).toLowerCase());
    for (const l of langs) { if (l.startsWith('ckb') || l.startsWith('ku')) return 'ku'; if (l.startsWith('ar')) return 'ar'; if (l.startsWith('en')) return 'en'; }
    return 'ku';
  }

  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } },
    del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
  };

  const meta = (n) => { const m = document.querySelector(`meta[name="${n}"]`); return m ? m.content : ''; };
  const BASE = meta('rp-base') || '/';
  const LANGS = ['ku', 'ar', 'en'];
  const urlLang = meta('rp-lang');
  const S = {
    lang: LANGS.includes(urlLang) ? urlLang : (store.get('lang', null) || detectLang()),
    // a link that already names the language (from Google, WhatsApp, an ad) opens straight in it; only the bare address
    // (redirected to /xx/#pick) asks a first-time visitor to choose
    langChosen: !!store.get('lang', null) || new URLSearchParams(location.search).has('lang') || (LANGS.includes(urlLang) && location.hash !== '#pick'),
    user: store.get('user', null),
    wish: store.get('wish', []),
    cart: store.get('cart', []),
    tradein: store.get('tradein', null),
    settings: {},
    categories: [],
    sort: 'foryou',
    activeCat: null,
    waContext: '',
  };
  const $ = (s, r = document) => r.querySelector(s);
  const app = $('#app');
  const productCache = new Map();

  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const T = (k, vars) => {
    let s = (I18N[S.lang] && I18N[S.lang][k]) ?? I18N.ku[k] ?? k;
    if (vars) for (const [a, b] of Object.entries(vars)) s = s.replace(`{${a}}`, b);
    return s;
  };
  const L = (obj, field) => obj[`${field}_${S.lang}`] || obj[`${field}_ku`] || obj[`${field}_en`] || '';
  const bidiName = (text) => esc(text).replace(/([A-Za-z0-9][A-Za-z0-9.+\-/]*(?: [A-Za-z0-9][A-Za-z0-9.+\-/]*)*)/g, '<bdi dir="ltr">$1</bdi>');
  const stars = (r) => { const f = Math.round(Number(r) || 0); return `<span class="stars" aria-label="${esc(String(r))}/5">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= f ? 'on' : ''}">${I.star}</i>`).join('')}</span>`; };
  const fmt = (n) => Number(n || 0).toLocaleString('en-US');
  const money = (n) => `<span class="price"><span class="num">${fmt(n)}</span><small>${T('currency')}</small></span>`;
  const safeUrl = (u) => (/^(https?:\/\/|\/|#)/i.test(String(u || '')) ? String(u) : '');
  const abs = (u) => (/^\/(uploads|img)\//.test(u) ? BASE + u.slice(1) : u);
  const img = (u) => esc(abs(safeUrl(u) || '/img/placeholder.svg'));
  const U = (r = '') => `${BASE}${S.lang}/${String(r).replace(/^#?\/?/, '')}`;
  const pkey = (p) => (p && p.slug ? `${p.id}-${p.slug}` : String(p && p.id));

  function here() {
    let path = location.pathname.startsWith(BASE) ? location.pathname.slice(BASE.length) : location.pathname.replace(/^\//, '');
    path = path.replace(/^(ku|ar|en)(\/|$)/, '');
    return decodeURI(path) + location.search;
  }
  function go(r, replace) {
    const url = String(r).startsWith('/') ? r : U(r);
    if (url !== location.pathname + location.search) history[replace ? 'replaceState' : 'pushState'](null, '', url);
    RP.route();
  }
  const cookie = (n) => { const m = document.cookie.match(new RegExp(`(?:^|; )${n}=([^;]*)`)); return m ? decodeURIComponent(m[1]) : ''; };
  const csrfHeaders = () => ({ 'X-CSRF-Token': cookie('rp_csrf') || S.settings.csrf || '' });
  const dateFmt = (d) => { try { return new Date(d.replace(' ', 'T') + 'Z').toLocaleDateString(S.lang === 'en' ? 'en-GB' : 'ar-IQ', { year: 'numeric', month: 'short', day: 'numeric' }); } catch { return d; } };

  async function api(path, opts = {}) {
    const method = opts.method || 'GET';
    const headers = { 'Content-Type': 'application/json', Accept: 'application/json', ...(method !== 'GET' ? csrfHeaders() : {}) };
    const res = await fetch(`${BASE}api${path}`, { method, headers, credentials: 'same-origin', body: opts.body ? JSON.stringify(opts.body) : undefined });
    const data = await res.json().catch(() => ({}));
    if (res.status === 403 && data.error === 'csrf_failed' && !opts._retried) {
      const t = await fetch(`${BASE}api/csrf`, { credentials: 'same-origin' }).then((r) => r.json()).catch(() => null);
      if (t && t.csrf) S.settings.csrf = t.csrf;
      return api(path, { ...opts, _retried: true });
    }
    if (res.status === 401 && S.user && !path.startsWith('/auth/')) setAuth(null, null);
    if (!res.ok) { const e = new Error(data.error || 'generic'); e.code = data.error; e.data = data; throw e; }
    return data;
  }
  const errMsg = (e) => (T(`err_${e.code}`) !== `err_${e.code}` ? T(`err_${e.code}`) : (e.data && e.data.message ? e.data.message : T('err_generic')));

  function setAuth(_token, user) {
    const wasGuest = !S.user;
    S.user = user;
    if (user) store.set('user', user); else { store.del('user'); store.del('token'); }
    if (user && user.role !== 'customer') api('/me').then((me) => { S.adminPath = me.admin_path; RP.renderMenu(); }).catch(() => {});
    RP.renderMenu();
    return user && wasGuest ? mergeGuest() : Promise.resolve();
  }

  async function mergeGuest() {
    const items = S.cart.map((i) => ({ id: i.id, variant_id: i.variant_id, qty: i.qty }));
    const [c, w] = await Promise.all([
      api('/cart/merge', { method: 'POST', body: { items } }).catch(() => null),
      api('/wishlist/merge', { method: 'POST', body: { ids: S.wish } }).catch(() => null),
    ]);
    if (c) {
      S.cart = c.items.map((it) => ({
        id: it.id, variant_id: it.variant_id, variant_label: it.variant_label, qty: it.qty,
        name_ku: it.name_ku, name_ar: it.name_ar, name_en: it.name_en,
        price: it.price, image: it.image, stock: it.stock, is_phone: !!it.is_phone,
      }));
      S.bundleOff = c.bundle_discount || 0;
      store.set('cart', S.cart); RP.updateCartBadge();
      if ((c.notices || []).length) toast(T('mergeNotice', { x: c.notices.length }));
      else if (c.items.length > items.length) toast(T('mergeAdded'));
    }
    if (w) RP.saveWish(w.ids);
  }

  let toastTimer;
  function toast(msg) {
    const el = $('#toast');
    el.innerHTML = `${I.check}<span>${esc(msg)}</span>`;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  function openSheet(html) {
    const el = $('#uiSheet');
    el.innerHTML = `<div class="grab"></div>${html}`;
    el.onclick = null;
    RP.openPanel(el);
    return el;
  }

  function drawQr(el, text) {
    const render = () => { try { const q = window.qrcode(0, 'M'); q.addData(text); q.make(); el.innerHTML = q.createSvgTag({ cellSize: 4, margin: 2 }); } catch { /* no QR */ } };
    if (window.qrcode) return render();
    const sc = document.createElement('script');
    sc.src = `${BASE}vendor/qrcode/qrcode.js`; sc.onload = render; document.head.appendChild(sc);
  }

  const usedOn = () => S.settings.used_enabled !== '0';
  const accOn = () => S.settings.accessories_enabled !== '0';
  const myPhone = () => { const m = store.get('my_phone', null); return m && m.model ? m : null; };
  const usedBadge = (p) => (p && p.is_used ? [T('usedBadge'), p.condition_grade ? `${T('grade')} ${p.condition_grade}` : '', p.battery_health ? `🔋 ${p.battery_health}%` : ''].filter(Boolean).join(' · ') : '');
  const gridSkeleton = (n = 8) => `<div class="grid">${Array.from({ length: n }, () => '<div class="skeleton" style="aspect-ratio:3/4"></div>').join('')}</div>`;
  const pageHead = (title, extra = '') => `<div class="page-head"><div class="container"><h1><button class="back-btn" data-back aria-label="back">${I.chevR}</button>${title}</h1>${extra}</div></div>`;
  const campaignSource = () => { const s = store.get('src', null); return s && Date.now() - s.t < 30 * 864e5 ? s.v : ''; };
  function track(path, productId) {
    try { fetch(`${BASE}api/track`, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', ...csrfHeaders() }, body: JSON.stringify({ path, product_id: productId || undefined, src: campaignSource() || undefined }), keepalive: true }); } catch { /* ignore */ }
  }

  const RP = (window.RP = {
    I, store, BASE, LANGS, S, $, app, productCache,
    esc, T, L, bidiName, stars, fmt, money, safeUrl, abs, img, U, pkey, here, go, cookie, csrfHeaders, dateFmt,
    api, errMsg, setAuth, mergeGuest, toast, openSheet, drawQr,
    usedOn, accOn, myPhone, usedBadge, gridSkeleton, pageHead, campaignSource, track,
  });
})();
