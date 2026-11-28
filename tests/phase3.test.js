// Phase 3 checks (security, money rules, concurrency, search, media, SEO). Runs against a fresh TEST install:
//   php tests/setup.php ramanphone_test root "" && php -S 127.0.0.1:8765 tests/dev-router.php
//   NODE_PATH=… node tests/phase3.test.js        (Node 18+ and the "sharp" package only for these checks)
const B = process.env.API_URL || 'http://127.0.0.1:8765/api';
const SITE = B.replace(/api$/, '');
let ok = 0, bad = 0;
const check = (name, cond, extra) => { cond ? ok++ : bad++; console.log(`${cond ? '✔' : '✘'} ${name}${cond ? '' : ' → ' + JSON.stringify(extra).slice(0, 500)}`); };
let CSRF = '';
async function call(path, { method = 'GET', body, token, ip } = {}) {
  if (!CSRF) { const r0 = await fetch(B + '/csrf'); CSRF = (r0.headers.get('set-cookie') || '').match(/rp_csrf=([a-f0-9]+)/)[1]; }
  const r = await fetch(B + path, { method, headers: { 'content-type': 'application/json', 'x-client': 'api', cookie: 'rp_csrf=' + CSRF, 'x-csrf-token': CSRF, ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, data: await r.json().catch(() => ({})), headers: r.headers };
}
const items = (r) => (r.data && Array.isArray(r.data.items) ? r.data.items : r.data);
async function signup(phone, name = 'T', referral = '') {
  const o = await call('/auth/otp', { method: 'POST', body: { phone, purpose: 'register' } });
  const r = await call('/auth/register', { method: 'POST', body: { name, phone, password: 'secret12', code: o.data.dev_code, referral } });
  return r.data;
}

(async () => {
  let r = await call('/auth/login', { method: 'POST', body: { phone: '07500000000', password: 'admin123' } });
  const A = r.data.token; check('admin login', !!A, r);
  await call('/admin/settings', { method: 'PUT', token: A, body: { delivery_zones: JSON.stringify([{ name: 'Erbil', fee: 5000 }]), cashback_percent: '10', max_pending_orders: '5',
    referral_enabled: '1', referral_reward_type: 'fixed', referral_reward_value: '7000', referral_invitee_bonus: '2000', referral_min_order: '10000', bundle_discount_percent: '0', referral_block_same_network: '0' } });

  // ---------- #21 canonical phones ----------
  const U1 = await signup('+964 770 123 0001', 'Canon');
  check('+964 number stored as 07…', U1.user && U1.user.phone === '07701230001', U1);
  r = await call('/auth/login', { method: 'POST', body: { phone: '٠٧٧٠١٢٣٠٠٠١', password: 'secret12' } });
  check('login with Arabic digits finds the same account', !!r.data.token, r);
  r = await call('/auth/otp', { method: 'POST', body: { phone: '00964 7701230001', purpose: 'register' } });
  check('00964 form is the same (phone taken)', r.data.error === 'phone_taken', r);
  r = await call('/auth/otp', { method: 'POST', body: { phone: '07799999999', purpose: 'reset' } });
  check('#22 reset for unknown phone looks like a normal send', r.status === 200 && r.data.resend_in === 60 && !r.data.dev_code, r);
  r = await call('/auth/otp', { method: 'POST', body: { phone: '+447700900123', purpose: 'register' } });
  check('non-Iraqi number refused', r.data.error === 'phone_not_allowed', r);

  // products for the money tests
  const mk = async (b) => (await call('/admin/products', { method: 'POST', token: A, body: { active: true, stock: 20, ...b } })).data;
  const P = await mk({ name_ku: 'Case X', name_en: 'Generic Case', price: 20000 });
  const P2 = await mk({ name_ku: 'Charger', name_en: 'USB-C Charger 20W', price: 30000 });
  r = await call('/admin/products', { method: 'POST', token: A, body: { name_ku: 'Bad', price: 10000, old_price: 9000, variants: [{ label: '', price: 5000 }] } });
  check('#50 variant row with price but no label → 422', r.status === 422, r);
  const OP = await mk({ name_ku: 'Old price', price: 10000, old_price: 9000 });
  check('#48 old_price below price is dropped', OP.old_price === null, OP);

  // ---------- #43 cashback only on cash paid; wallet ledger ----------
  const U1t = (await call('/auth/login', { method: 'POST', body: { phone: '07701230001', password: 'secret12' } })).data.token;
  r = await call(`/admin/users?q=07701230001`, { token: A }); const u1 = items(r)[0];
  await call(`/admin/users/${u1.id}`, { method: 'PUT', token: A, body: { wallet: 10000 } });
  r = await call('/orders', { method: 'POST', token: U1t, body: { items: [{ id: P.id, qty: 2 }], city: 'Erbil', address: 'x', use_wallet: true } });
  const O1 = r.data; check('order used the wallet', O1.wallet_used === 10000, O1);
  await call(`/admin/orders/${O1.id}`, { method: 'PUT', token: A, body: { status: 'delivered' } });
  r = await call('/admin/orders?id=' + O1.id, { token: A }); const O1d = items(r)[0];
  check('#43 cashback = 10% of (40000 − 10000 wallet) = 3000', O1d.cashback === 3000, O1d);
  check('#14 delivered_at set once', !!O1d.delivered_at, O1d.delivered_at);
  r = await call('/me/wallet', { token: U1t });
  const types = r.data.items.map((t) => t.type);
  check('wallet ledger: admin +10000, spend −10000, cashback +3000', types.includes('admin') && types.includes('spend') && types.includes('cashback') && r.data.balance === 3000, r.data);

  // ---------- #44/#45 referrals ----------
  const inviter = (await call('/me', { token: U1t })).data.user;
  const U2 = await signup('07701230002', 'Friend', inviter.referral_code);
  r = await call('/orders', { method: 'POST', token: U2.token, body: { items: [{ id: P2.id, qty: 1 }], city: 'Erbil', address: 'x' } });
  await call(`/admin/orders/${r.data.id}`, { method: 'PUT', token: A, body: { status: 'delivered' } });
  r = await call('/me/referrals', { token: U1t });
  check('#45 inviter credited 7000 fixed after delivery', r.data.stats.credited === 1 && r.data.stats.earned === 7000, r.data);
  r = await call('/me', { token: U2.token }); check('#45 invitee bonus 2000 (+ cashback 3000)', r.data.user.wallet === 5000, r.data.user);
  // self-referral: invitee orders with the inviter's phone as delivery phone
  const U3 = await signup('07701230003', 'Self', inviter.referral_code);
  r = await call('/orders', { method: 'POST', token: U3.token, body: { items: [{ id: P2.id, qty: 1 }], city: 'Erbil', address: 'x', phone: '07701230001' } });
  await call(`/admin/orders/${r.data.id}`, { method: 'PUT', token: A, body: { status: 'delivered' } });
  r = await call('/me/referrals', { token: U1t });
  check('#44 same delivery phone → suppressed, no second reward', r.data.stats.credited === 1 && r.data.list.some((x) => x.status === 'suppressed'), r.data);
  // percent reward
  await call('/admin/settings', { method: 'PUT', token: A, body: { referral_reward_type: 'percent', referral_reward_value: '10' } });
  const U4 = await signup('07701230004', 'Pct', inviter.referral_code);
  r = await call('/orders', { method: 'POST', token: U4.token, body: { items: [{ id: P.id, qty: 1 }], city: 'Erbil', address: 'x' } });
  const O4 = r.data;
  await call(`/admin/orders/${O4.id}`, { method: 'PUT', token: A, body: { status: 'delivered' } });
  r = await call('/me/referrals', { token: U1t }); check('#45 percent reward 10% of 20000 = 2000', r.data.stats.earned === 9000, r.data.stats);
  await call(`/admin/orders/${O4.id}`, { method: 'PUT', token: A, body: { status: 'cancelled' } });
  r = await call('/me/referrals', { token: U1t }); check('#44 cancelled order takes the reward back', r.data.stats.earned === 7000, r.data.stats);
  // same sign-up network (all test accounts come from 127.0.0.1) → suppressed when the rule is on
  await call('/admin/settings', { method: 'PUT', token: A, body: { referral_block_same_network: '1', referral_reward_type: 'fixed' } });
  const U4b = await signup('07701230010', 'SameNet', inviter.referral_code);
  r = await call('/orders', { method: 'POST', token: U4b.token, body: { items: [{ id: P.id, qty: 1 }], city: 'Erbil', address: 'x' } });
  await call(`/admin/orders/${r.data.id}`, { method: 'PUT', token: A, body: { status: 'delivered' } });
  r = await call('/me/referrals', { token: U1t }); check('#44 same sign-up network → suppressed', r.data.stats.earned === 7000 && r.data.list.filter((x) => x.status === 'suppressed').length === 2, r.data);

  // ---------- #46/#47/#1 coupons ----------
  await call('/admin/coupons', { method: 'POST', token: A, body: { code: 'ONCE1', type: 'fixed', value: 1000, once_per_customer: true } });
  r = await call('/orders', { method: 'POST', token: U2.token, body: { items: [{ id: P.id, qty: 1 }], city: 'Erbil', address: 'x', coupon: 'ONCE1', phone: '07709990001' } });
  check('coupon used once', r.data.discount === 1000, r.data);
  r = await call('/orders', { method: 'POST', token: U3.token, body: { items: [{ id: P.id, qty: 1 }], city: 'Erbil', address: 'x', coupon: 'ONCE1', phone: '07709990001' } });
  check('#46 same coupon, other account, same delivery phone → refused', r.data.error === 'coupon_already_used', r.data);
  await call('/admin/coupons', { method: 'POST', token: A, body: { code: 'FIRST', type: 'fixed', value: 1000, first_order_only: true, once_per_customer: false } });
  r = await call('/coupons/check', { method: 'POST', token: U2.token, body: { code: 'FIRST', items: [{ id: P.id, qty: 1 }] } });
  check('#47 first-order coupon refused for a returning customer', r.data.error === 'coupon_first_order', r.data);
  await call('/admin/coupons', { method: 'POST', token: A, body: { code: 'ONEUSE', type: 'fixed', value: 1000, max_uses: 1, once_per_customer: false } });
  const U5 = await signup('07701230005', 'Race A'); const U6 = await signup('07701230006', 'Race B');
  const race = await Promise.all([U5, U6].map((u) => call('/orders', { method: 'POST', token: u.token, body: { items: [{ id: P2.id, qty: 1 }], city: 'Erbil', address: 'x', coupon: 'ONEUSE' } })));
  check('#1 two checkouts at once with a 1-use coupon → exactly one succeeds', race.filter((x) => x.status === 200).length === 1 && race.some((x) => x.data.error === 'coupon_used_up'), race.map((x) => x.data.error || x.status));
  r = await call('/orders', { method: 'POST', token: U5.token, body: { items: [{ id: P.id, qty: 1 }], city: 'Mars', address: 'x' } });
  check('#53 unknown city refused', r.data.error === 'invalid_city', r.data);
  r = await call('/orders', { method: 'POST', token: U5.token, body: { items: [{ id: P.id, qty: 1 }], city: 'Erbil', address: 'x', phone: '123' } });
  check('#51 bad delivery phone refused', r.status === 422, r.data);

  // ---------- #57 IMEI ----------
  r = await call('/admin/orders?id=' + O1.id, { token: A }); const it1 = items(r)[0].items[0];
  await call(`/admin/orders/${O1.id}/items/${it1.id}/imei`, { method: 'PUT', token: A, body: { imei: '356789012345678' } });
  r = await call('/admin/orders', { token: A }); const other = items(r).find((o) => o.id !== O1.id && o.status !== 'cancelled');
  r = await call(`/admin/orders/${other.id}/items/${other.items[0].id}/imei`, { method: 'PUT', token: A, body: { imei: '356789012345678' } });
  check('#57 same IMEI on a second live order refused', r.data.error === 'imei_in_use', r.data);

  // ---------- #2 / #74 stock + bulk price ----------
  const BP = await mk({ name_ku: 'Bulk', brand: 'BulkBrand', price: 100000, old_price: 120000 });
  await call('/admin/bulk-price', { method: 'POST', token: A, body: { brand: 'BulkBrand', mode: 'percent', value: 10, round: 1000 } });
  r = await call('/admin/products?ids=' + BP.id, { token: A }); let bp = items(r)[0];
  check('#74 bulk +10%: price 110000, old price scaled to 132000', bp.price === 110000 && bp.old_price === 132000, bp);
  await call('/admin/bulk-price', { method: 'POST', token: A, body: { brand: 'BulkBrand', mode: 'amount', value: 30000, round: 1000 } });
  r = await call('/admin/products?ids=' + BP.id, { token: A }); bp = items(r)[0];
  check('#74 old price no longer above price → cleared', bp.old_price === null || bp.old_price > bp.price, bp);
  r = await call('/admin/stock/adjust', { method: 'POST', token: A, body: { product_id: BP.id, delta: -25, reason: 'damage' } });
  check('#2 stock can never go below zero', r.status === 422, r.data);

  // ---------- #61 / #62 search & accessories ----------
  const MC = await mk({ name_ku: 'Galaxy S24+', name_en: 'Galaxy S24+ 256GB', brand: 'Samsung', price: 1200000, model_code: 'SM-S926B', attrs: { os: 'android', storage: 256 } });
  r = await call('/products?q=S926'); check('#61 full search matches a partial model code', r.data.some((p) => p.id === MC.id), r.data.map((p) => p.id));
  const LC = await mk({ name_ku: 'Lightning', name_en: 'Lightning Cable 1m', price: 8000 });
  const CC = await mk({ name_ku: 'Case S24+', name_en: 'Galaxy S24+ Clear Case', price: 9000 });
  const CU = await mk({ name_ku: 'Case Ultra', name_en: 'Galaxy S24 Ultra Case', price: 9000 });
  r = await call('/accessories/by-model?brand=Apple&model=' + encodeURIComponent('iPhone XS'));
  check('#62 iPhone XS uses Lightning', r.data.items.some((x) => x.id === LC.id), r.data.items.map((x) => x.name_en));
  r = await call('/accessories/by-model?brand=Apple&model=' + encodeURIComponent('iPhone 16e'));
  check('#62 iPhone 16e is USB-C (no Lightning)', !r.data.items.some((x) => x.id === LC.id), r.data.items.map((x) => x.name_en));
  r = await call('/accessories/by-model?brand=Samsung&model=' + encodeURIComponent('galaxy s24+'));
  const s24p = r.data.items.map((x) => x.id);
  check('#62 Galaxy S24+ gets its own case, not the Ultra case', s24p.includes(CC.id) && !s24p.includes(CU.id), r.data.items.map((x) => x.name_en));
  check('#64 label shown in canonical case', r.data.model.label !== 'galaxy s24+', r.data.model);

  // ---------- #29 / #81 images ----------
  const sharp = require('sharp');
  const huge = await sharp({ create: { width: 6200, height: 10, channels: 3, background: '#fff' } }).png().toBuffer();
  let fd = new FormData(); fd.append('file', new Blob([huge], { type: 'image/png' }), 'h.png');
  let up = await fetch(B + '/admin/upload', { method: 'POST', headers: { authorization: 'Bearer ' + A }, body: fd });
  check('#29 image wider than 6000 px refused before decoding', up.status === 422 && (await up.json()).error === 'image_too_big');
  const pic = await sharp({ create: { width: 900, height: 900, channels: 3, background: '#09f' } }).jpeg().toBuffer();
  fd = new FormData(); fd.append('file', new Blob([pic], { type: 'image/jpeg' }), 'p.jpg');
  up = await (await fetch(B + '/admin/upload', { method: 'POST', headers: { authorization: 'Bearer ' + A }, body: fd })).json();
  const base = up.url.replace(/\.webp$/, '');
  check('#81 400px thumbnail created', /-sm\.webp$/.test(up.thumb || '') && (await fetch(SITE + up.thumb.slice(1))).status === 200, up);
  check('#81 no link-preview image for a normal photo', (await fetch(SITE + base.slice(1) + '-og.jpg')).status === 404);
  fd = new FormData(); fd.append('file', new Blob([pic], { type: 'image/jpeg' }), 'c.jpg'); fd.append('purpose', 'cover');
  const cov = await (await fetch(B + '/admin/upload', { method: 'POST', headers: { authorization: 'Bearer ' + A }, body: fd })).json();
  check('#81 cover upload has the -og.jpg preview', (await fetch(SITE + cov.url.replace(/\.webp$/, '-og.jpg').slice(1))).status === 200, cov);
  r = await call('/admin/products', { method: 'POST', token: A, body: { name_ku: 'XSS', price: 1000, image: 'javascript:alert(1)' } });
  check('#30 javascript: image URL refused', r.status === 422, r.data);
  r = await call('/admin/banners', { method: 'POST', token: A, body: { title_ku: 'b', image: '/uploads/x.webp', link: 'javascript:alert(1)' } });
  check('#30 javascript: banner link refused', r.status === 422, r.data);
  r = await call('/admin/media', { token: A }); check('#82 media scan runs (new uploads are protected for 24 h)', r.data.scanned > 0 && r.data.count === 0, r.data);
  r = await call('/admin/media/clean', { method: 'POST', token: A }); check('#82 cleanup keeps files younger than a day', r.data.deleted === 0, r.data);

  // ---------- #25/#42 sessions ----------
  const U7 = await signup('07701230007', 'Devices');
  const second = (await call('/auth/login', { method: 'POST', body: { phone: '07701230007', password: 'secret12' } })).data.token;
  r = await call('/me/sessions', { token: U7.token }); check('#42 device list shows 2 sessions', r.data.length === 2 && r.data.some((s) => s.current) && !JSON.stringify(r.data).includes(U7.token), r.data);
  r = await call('/me/logout-all', { method: 'POST', token: U7.token }); check('#42 log out all devices', r.data.revoked === 1, r.data);
  r = await call('/me', { token: second }); check('#42 the other device is signed out', r.status === 401, r.status);
  const u7 = items(await call('/admin/users?q=07701230007', { token: A }))[0];
  await call(`/admin/users/${u7.id}`, { method: 'PUT', token: A, body: { blocked: true, block_reason: 'test' } });
  r = await call('/me', { token: U7.token }); check('#25 blocked user is signed out at once', r.status === 401, r.status);
  r = await call('/auth/otp', { method: 'POST', body: { phone: '07701230007', purpose: 'quick' } }); check('#36 no SMS for a blocked account', r.data.error === 'account_blocked', r.data);

  // ---------- #27/#28 RBAC ----------
  const T1 = await signup('07701230008', 'Tech');
  await call('/admin/staff', { method: 'POST', token: A, body: { phone: '07701230008', role: 'technician' } });
  const Tt = (await call('/auth/login', { method: 'POST', body: { phone: '07701230008', password: 'secret12' } })).data.token;
  r = await call('/admin/stats', { token: Tt }); check('#28 technician sees no revenue or warnings', r.data.revenue === null && r.data.warnings.length === 0, r.data);
  const O9 = await signup('07701230009', 'OrdersStaff');
  await call('/admin/staff', { method: 'POST', token: A, body: { phone: '07701230009', role: 'orders' } });
  const Ot = (await call('/auth/login', { method: 'POST', body: { phone: '07701230009', password: 'secret12' } })).data.token;
  const adminRow = items(await call('/admin/users?q=07500000000', { token: A }))[0];
  r = await call(`/admin/users/${adminRow.id}`, { method: 'PUT', token: Ot, body: { blocked: true } });
  check('#27 orders staff cannot block the owner', r.status === 403, r.data);
  r = await call('/admin/stats', { token: A }); check('#60 test-mode warning shown', r.data.warnings.includes('otp_test_mode'), r.data.warnings);

  // ---------- repairs, cron, SEO ----------
  const far = new Date(Date.now() + 90 * 864e5).toISOString().slice(0, 10);
  r = await call('/repair/slots?date=' + far); check('#66 no repair slots beyond the booking window', Array.isArray(r.data) && r.data.length === 0, r.data);
  r = await call('/cron?key=wrong'); check('#90 cron with a wrong key → 403', r.status === 403, r.status);
  const set = (await call('/admin/settings', { token: A })).data;
  r = await call('/cron?key=' + set.cron_secret_key); check('#18 cron runs the daily backup', r.data.ok === true && (r.data.backup || r.data.backup === undefined), r.data);
  r = await call('/admin/backups', { token: A }); check('#18 backup verified complete', r.data.length > 0 && r.data[0].verified === true, r.data);
  r = await call('/admin/settings', { token: Tt }); check('cron key hidden from non-owners', !('cron_secret_key' in r.data), Object.keys(r.data).filter((k) => k.includes('cron')));
  const man = await fetch(SITE + 'manifest.webmanifest'); const mj = await man.json();
  check('#71 dynamic manifest with base path', mj.start_url === '/ku/' && mj.name === 'RamanPhone', mj);
  const root = await fetch(SITE, { redirect: 'manual' }); check('#89 Vary on the language redirect', /cookie/i.test(root.headers.get('vary') || ''), root.headers.get('vary'));
  check('#88 extra path part → 404', (await fetch(SITE + 'ku/faq/extra')).status === 404);
  check('#88 /warranty/CODE still works', (await fetch(SITE + 'ku/warranty/ABC123')).status === 200);
  const ph = await (await fetch(SITE + 'en/product/' + MC.id, { redirect: 'follow' })).text();
  check('#89 og:locale:alternate tags', (ph.match(/og:locale:alternate/g) || []).length === 2);
  check('#87 boot data in the page', ph.includes('id="rp-boot"'));
  const hp = await fetch(SITE + 'ku/'); check('#41 COOP header', hp.headers.get('cross-origin-opener-policy') === 'same-origin');
  check('#33 CSP scripts only from self', /script-src 'self';/.test(hp.headers.get('content-security-policy') || ''));
  check('#90 tests/ not served', (await fetch(SITE + 'tests/phase3.test.js')).status === 403);

  console.log(`\n${ok} passed, ${bad} failed`);
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
