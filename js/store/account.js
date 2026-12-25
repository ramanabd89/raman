/* Customer authentication, profile, wallet, referrals, orders, addresses, and support. */
(() => {
  'use strict';
  const RP = window.RP;
  const { I, S, store, $, app, esc, T, L, bidiName, fmt, money, img, U, go, dateFmt, api, errMsg, setAuth, toast, pageHead, drawQr } = RP;

  let resendTimer;
  async function requestCode(phone, purpose) {
    const r = await api('/auth/otp', { method: 'POST', body: { phone, purpose, lang: S.lang } });
    if (r.dev_code) toast(T('devCode', { x: r.dev_code }));
    return r;
  }
  function startResendCountdown(btn, seconds) {
    clearInterval(resendTimer);
    let left = seconds;
    const tick = () => {
      if (!document.body.contains(btn)) return clearInterval(resendTimer);
      btn.disabled = left > 0;
      btn.textContent = left > 0 ? T('resendIn', { x: left }) : T('resend');
      if (left-- <= 0) clearInterval(resendTimer);
    };
    tick(); resendTimer = setInterval(tick, 1000);
  }
  const codeInput = () => `<div class="field"><label>${T('code')}</label><input class="input num otp-input" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required placeholder="••••••"></div>`;
  const errHtml = (e) => `<div class="err">${esc(errMsg(e) + (e.data && e.data.attempts_left != null ? ` ${T('attemptsLeft', { x: e.data.attempts_left })}` : ''))}</div>`;

  function viewQuick(next) {
    const nextQ = next ? `?next=${encodeURIComponent(next)}` : '';
    // on the way to checkout: the basket stays in sight, and one line says why we text a code
    const toCheckout = next === 'checkout' && RP.cartCount && RP.cartCount() > 0;
    app.innerHTML = `<div class="container"><form class="card form-card" id="qForm">
      <div class="auth-title"><div class="logo"><span>${esc(S.settings.store_name || '')}</span><span class="dot"></span></div><p>${T('quickTitle')}</p></div>
      ${toCheckout ? `<a class="quick-cart" href="${U()}cart">${I.basket}<span><b class="num">${RP.cartCount()}</b> ${T('pcs')}</span>${money(RP.cartTotal())}</a>
        <p class="quick-why">${I.shield}<span>${esc(T('verifyWhy'))}</span></p>` : ''}
      <div id="qErr"></div>
      <div class="field"><label>${T('phone')}</label><input class="input num" name="phone" type="tel" required placeholder="07xx xxx xxxx" autocomplete="tel" style="text-align:start"></div>
      <button class="btn btn-primary btn-block" type="submit">${T('sendCode')}</button>
      <div class="switch-link"><a href="${U()}login${nextQ}">${T('loginWithPassword')}</a></div>
    </form></div>`;
    $('#qForm').onsubmit = async (e) => {
      e.preventDefault();
      const phone = e.target.phone.value;
      const btn = e.target.querySelector('button[type=submit]'); btn.disabled = true;
      try {
        const sent = await requestCode(phone, 'quick');
        viewQuickCode(phone, sent, next);
      } catch (err) {
        btn.disabled = false;
        if (err.code === 'use_password') { go(`login${nextQ}`); return; }
        $('#qErr').innerHTML = errHtml(err);
      }
    };
  }

  function viewQuickCode(phone, sent, next) {
    app.innerHTML = `<div class="container"><form class="card form-card" id="qcForm">
      <div class="auth-title"><div class="empty" style="padding:0 0 12px"><div class="ic sq" style="margin-bottom:0">${I.shield}</div></div>
        <h3 style="margin:0 0 6px">${T('verifyTitle')}</h3><p>${esc(T('codeSentTo', { x: phone }))}</p></div>
      <div id="qcErr"></div>
      ${codeInput()}
      ${sent.is_new ? `<div class="field"><label>${T('name')}</label><input class="input" name="name" required autocomplete="name"></div>
        <div class="field"><label>${T('referralOpt')}</label><input class="input num" name="referral" style="text-transform:uppercase;text-align:start" value="${esc(store.get('ref', '') || '')}"></div>` : ''}
      <button class="btn btn-primary btn-block" type="submit">${T('continue')}</button>
      <button class="btn btn-soft btn-block" type="button" id="resendBtn" style="margin-top:10px"></button>
      <div class="switch-link"><a href="#" id="changeNum">${T('changeNumber')}</a></div>
    </form></div>`;
    const form = $('#qcForm');
    form.querySelector('[name=code]').focus();
    startResendCountdown($('#resendBtn'), sent.resend_in || 60);
    $('#resendBtn').onclick = async () => {
      try { const r = await requestCode(phone, 'quick'); startResendCountdown($('#resendBtn'), r.resend_in || 60); $('#qcErr').innerHTML = ''; }
      catch (err) { $('#qcErr').innerHTML = errHtml(err); }
    };
    $('#changeNum').onclick = (e) => { e.preventDefault(); viewQuick(next); };
    form.onsubmit = async (e) => {
      e.preventDefault();
      const body = { phone, ...Object.fromEntries(new FormData(form)) };
      const btn = form.querySelector('button[type=submit]'); btn.disabled = true;
      try {
        const r = await api('/auth/quick', { method: 'POST', body });
        await setAuth(r.token, r.user); store.del('ref');
        go(next ? `${next}` : U('profile'));
      } catch (err) { btn.disabled = false; $('#qcErr').innerHTML = errHtml(err); }
    };
  }

  function viewLogin(mode, next) {
    const reg = mode === 'register';
    const reset = mode === 'reset';
    const nextQ = next ? `?next=${encodeURIComponent(next)}` : '';
    const subtitle = reset ? T('resetTitle') : reg ? T('register') : T('loginToContinue');
    app.innerHTML = `<div class="container"><form class="card form-card" id="authForm">
      <div class="auth-title"><div class="logo"><span>${esc(S.settings.store_name || '')}</span><span class="dot"></span></div><p>${subtitle}</p></div>
      <div id="authErr"></div>
      ${reg ? `<div class="field"><label>${T('name')}</label><input class="input" name="name" required autocomplete="name"></div>` : ''}
      <div class="field"><label>${T('phone')}</label><input class="input num" name="phone" type="tel" required placeholder="07xx xxx xxxx" autocomplete="tel" style="text-align:start"></div>
      ${reset ? '' : `<div class="field"><label>${T('password')}</label><input class="input" name="password" type="password" required minlength="6" autocomplete="${reg ? 'new-password' : 'current-password'}"></div>`}
      ${reg ? `<div class="field"><label>${T('referralOpt')}</label><input class="input num" name="referral" style="text-transform:uppercase;text-align:start" value="${esc(store.get('ref', '') || '')}"></div>` : ''}
      ${mode === 'login' ? `<div style="display:flex;justify-content:space-between;margin:-4px 0 14px;font-size:14px;font-weight:700"><a href="${U()}quick${nextQ}" style="color:var(--brand)">${T('loginWithCode')}</a><a href="${U()}reset${nextQ}" style="color:var(--ink-2)">${T('forgotPassword')}</a></div>` : ''}
      <button class="btn btn-primary btn-block" type="submit">${reg || reset ? T('sendCode') : T('login')}</button>
      <div class="switch-link">${reg ? T('haveAccount') : T('noAccount')} <a href="${U()}${reg ? 'login' : 'register'}${nextQ}">${reg ? T('login') : T('register')}</a></div>
    </form></div>`;
    const finish = async (r) => { await setAuth(r.token, r.user); store.del('ref'); go(next ? `${next}` : U('profile')); };
    $('#authForm').onsubmit = async (e) => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(e.target));
      const btn = e.target.querySelector('button[type=submit]'); btn.disabled = true;
      try {
        if (mode === 'login') {
          const r = await api('/auth/login', { method: 'POST', body: fd });
          return r.need_2fa ? viewTwoFactor(r.ticket, finish) : finish(r);
        }
        const sent = await requestCode(fd.phone, reg ? 'register' : 'reset');
        viewCodeStep(fd, mode, sent, finish);
      } catch (err) {
        btn.disabled = false;
        $('#authErr').innerHTML = errHtml(err);
      }
    };
  }

  function viewTwoFactor(ticket, finish) {
    app.innerHTML = `<div class="container"><form class="card form-card" id="tfaForm">
      <div class="auth-title"><div class="empty" style="padding:0 0 12px"><div class="ic sq" style="margin-bottom:0">${I.shield}</div></div>
        <h3 style="margin:0 0 6px">${T('twoFaTitle')}</h3><p>${T('twoFaSub')}</p></div>
      <div id="tfaErr"></div>${codeInput()}
      <button class="btn btn-primary btn-block" type="submit">${T('verify')}</button></form></div>`;
    const form = $('#tfaForm'); form.querySelector('[name=code]').focus();
    form.onsubmit = async (e) => {
      e.preventDefault();
      try { finish(await api('/auth/login/2fa', { method: 'POST', body: { ticket, code: form.code.value } })); }
      catch (err) { $('#tfaErr').innerHTML = errHtml(err); if (err.code === 'login_expired') setTimeout(() => viewLogin('login'), 1500); }
    };
  }

  function viewCodeStep(fd, mode, sent, finish) {
    const reset = mode === 'reset';
    app.innerHTML = `<div class="container"><form class="card form-card" id="codeForm">
      <div class="auth-title"><div class="empty" style="padding:0 0 12px"><div class="ic sq" style="margin-bottom:0">${I.shield}</div></div>
        <h3 style="margin:0 0 6px">${T('verifyTitle')}</h3><p>${esc(T('codeSentTo', { x: fd.phone }))}</p></div>
      <div id="codeErr"></div>
      ${codeInput()}
      ${reset ? `<div class="field"><label>${T('newPasswordReq')}</label><input class="input" name="password" type="password" required minlength="6" autocomplete="new-password"></div>` : ''}
      <button class="btn btn-primary btn-block" type="submit">${T('verify')}</button>
      <button class="btn btn-soft btn-block" type="button" id="resendBtn" style="margin-top:10px"></button>
      <div class="switch-link"><a href="#" id="changeNum">${T('changeNumber')}</a></div>
    </form></div>`;
    const form = $('#codeForm');
    form.querySelector('[name=code]').focus();
    startResendCountdown($('#resendBtn'), sent.resend_in || 60);
    $('#resendBtn').onclick = async () => {
      try { const r = await requestCode(fd.phone, reset ? 'reset' : 'register'); $('#codeErr').innerHTML = ''; startResendCountdown($('#resendBtn'), r.resend_in || 60); }
      catch (err) { $('#codeErr').innerHTML = errHtml(err); if (err.data && err.data.retry_in) startResendCountdown($('#resendBtn'), err.data.retry_in); }
    };
    $('#changeNum').onclick = (e) => { e.preventDefault(); viewLogin(mode, new URLSearchParams(location.search).get('next')); };
    form.onsubmit = async (e) => {
      e.preventDefault();
      const extra = Object.fromEntries(new FormData(form));
      const btn = form.querySelector('button[type=submit]'); btn.disabled = true;
      try {
        const r = reset
          ? await api('/auth/reset', { method: 'POST', body: { phone: fd.phone, code: extra.code, password: extra.password } })
          : await api('/auth/register', { method: 'POST', body: { ...fd, code: extra.code } });
        finish(r);
      } catch (err) {
        btn.disabled = false;
        $('#codeErr').innerHTML = errHtml(err);
      }
    };
  }

  async function viewProfile() {
    if (!S.user) { go(U('quick?next=profile')); return; }
    app.innerHTML = '<div class="spinner"></div>';
    let me;
    try { me = await api('/me'); } catch { go(U('login?next=profile')); return; }
    const u = me.user; const st = me.stats;
    S.user = u; store.set('user', u);
    const R = { type: S.settings.referral_reward_type === 'percent' ? 'percent' : 'fixed', value: Number(S.settings.referral_reward_value || 0),
      bonus: Number(S.settings.referral_invitee_bonus || 0), min: Number(S.settings.referral_min_order || 0), on: S.settings.referral_enabled !== '0' };
    const reward = R.type === 'percent' ? `${R.value}%` : `${fmt(R.value)} ${T('currency')}`;
    const shareText = T('shareMsg', { s: S.settings.store_name || '', c: u.referral_code }) + ` ${location.origin}${U('register')}?ref=${u.referral_code}`;
    const statuses = [['pending', I.clock, 'gray'], ['preparing', I.box, 'o'], ['shipping', I.truck, 'b'], ['delivered', I.check, 'g'], ['cancelled', I.xCircle, 'r']];
    const initials = (u.name || '?').slice(0, 2).toUpperCase();
    app.innerHTML = `
      <div class="profile-hero"><div class="container">
        <span class="avatar">${esc(initials)}</span>
        <div><b>${esc(u.name)}</b><a class="num" href="tel:${esc(u.phone)}">${esc(u.phone)}</a></div>
      </div></div>
      <div class="container" style="padding-bottom:30px">
        <div class="stats">
          <a class="card stat" href="${U()}orders"><span class="mi o">${I.box}</span><div><div class="lbl">${T('myOrders')}</div><div class="val num">${st.orders}</div></div></a>
          <div class="card stat"><span class="mi g">${I.money}</span><div><div class="lbl">${T('totalSpent')}</div><div class="val">${money(st.total_spent)}</div></div></div>
        </div>
        ${R.on && !u.wallet ? `<a class="wallet" href="#invite" id="inviteNudge" style="background:var(--grad)"><span class="mi" style="color:#fff">${I.gift}</span><div><div class="val" style="font-size:18px">${esc(T('inviteHint', { x: reward }))}</div></div></a>` : ''}
        <section class="card wallet-card"><div class="wc-head"><span class="mi g">${I.wallet}</span><div><div class="lbl">${T('walletBalance')}</div><div class="val">${money(u.wallet)}</div></div>
          <button class="btn btn-soft sm" id="walletHist" aria-expanded="false">${T('walletHistory')}</button></div><div id="walletList" hidden></div></section>
        ${R.on ? `<div class="invite" id="invite">
          <div class="top"><span class="mi">${I.gift}</span><div><h4>${T('inviteTitle')}</h4>
            <p>${esc(T(R.type === 'percent' ? 'inviteRulePct' : 'inviteRuleFixed', { x: reward }))}${R.min ? ' ' + esc(T('inviteRuleMin', { x: `${fmt(R.min)} ${T('currency')}` })) : ''}${R.bonus ? ' ' + esc(T('inviteRuleBonus', { x: `${fmt(R.bonus)} ${T('currency')}` })) : ''}</p>
            <div class="ref-stats" id="refStats"><span><b class="num">${st.invited}</b>${T('invited')}</span></div></div></div>
          <div class="code-row">
            <div class="code-box"><b>${esc(u.referral_code)}</b><button id="copyCode" aria-label="copy">${I.copy}</button></div>
            <a class="sq-btn wa" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(shareText)}" aria-label="WhatsApp">${I.whatsapp}</a>
          </div>
        </div>` : ''}
        <div class="card status-card">
          <div class="hd"><h4>${T('myOrders')}</h4><a class="pill" href="${U()}orders">${T('viewAll')}</a></div>
          <div class="status-grid">${statuses.map(([k, ic, c]) => `<a href="${U()}orders/${k}"><span class="mi ${c}">${ic}</span>${st.by_status[k] ? `<span class="n num">${st.by_status[k]}</span>` : ''}${T(`st_${k}`)}</a>`).join('')}</div>
        </div>
        <div class="card menu-list">
          ${R.on ? `<a class="menu-item" href="#invite"><span class="mi y">${I.gift}</span>${T('invite')}<span class="chev">${I.chev}</span></a>` : ''}
          ${S.settings.repair_enabled === '1' ? `<a class="menu-item" href="${U()}repairs"><span class="mi o">${I.wrench}</span>${T('myRepairs')}<span class="pill unread hidden" id="repUnread">${T('newReply')}</span><span class="chev">${I.chev}</span></a>` : ''}
          <a class="menu-item" href="${U()}wishlist"><span class="mi p">${I.heart}</span>${T('wishlist')}${S.wish.length ? `<span class="pill num">${S.wish.length}</span>` : ''}<span class="chev">${I.chev}</span></a>
          <a class="menu-item" href="${U()}addresses"><span class="mi o">${I.map}</span>${T('addresses')}<span class="chev">${I.chev}</span></a>
          <a class="menu-item" href="${U()}edit-profile"><span class="mi g">${I.shield}</span>${T('editProfile')}<span class="chev">${I.chev}</span></a>
          <a class="menu-item" href="${U()}support"><span class="mi b">${I.headset}</span>${T('support')}<span class="chev">${I.chev}</span></a>
          ${u.role !== 'customer' ? `<a class="menu-item" href="${esc(S.adminPath || '/admin')}"><span class="mi r">${I.admin}</span>${T('adminPanel')}<span class="chev">${I.chev}</span></a>` : ''}
        </div>
        <section class="card security-card"><h4>${I.shield}${T('securityTitle')}</h4>
          <div id="devList" class="dev-list"></div>
          <div class="sec-actions"><button class="btn btn-soft" id="logoutAll">${T('logoutAll')}</button><button class="btn btn-soft" id="tfaBtn">${T(u.totp_enabled ? 'tfaOn' : 'tfaSetup')}</button></div>
          <div id="tfaBox"></div></section>
        <button class="btn btn-danger btn-block" data-logout>${I.logout}${T('logout')}</button>
      </div>`;
    const TX = { cashback: 'txCashback', cashback_reversal: 'txCashbackRev', referral: 'txReferral', referral_bonus: 'txReferralBonus', referral_reversal: 'txReferralRev', spend: 'txSpend', refund: 'txRefund', admin: 'txAdmin' };
    $('#walletHist').onclick = async (e) => {
      const box = $('#walletList'); const open = box.hidden;
      box.hidden = !open; e.currentTarget.setAttribute('aria-expanded', String(open));
      if (!open || box.dataset.loaded) return;
      const r = await api('/me/wallet').catch(() => null); box.dataset.loaded = '1';
      box.innerHTML = r && r.items.length ? `<ul class="tx-list">${r.items.map((t) => `<li><span>${esc(T(TX[t.type] || 'txAdmin'))}${t.order_id ? ` <small class="num">#${t.order_id}</small>` : ''}<small class="num">${esc(dateFmt(t.created_at))}</small></span>
        <b class="num ${t.amount > 0 ? 'plus' : 'minus'}">${t.amount > 0 ? '+' : '−'}${fmt(Math.abs(t.amount))}</b></li>`).join('')}</ul>` : `<p class="muted">${T('walletEmpty')}</p>`;
    };
    if (R.on) api('/me/referrals').then((r) => { const el = $('#refStats'); if (el) el.innerHTML = [['invited', 'invited'], ['pending', 'refPending'], ['credited', 'refCredited']].map(([k, l]) => `<span><b class="num">${r.stats[k]}</b>${T(l)}</span>`).join('') + (r.stats.earned ? `<span><b class="num">${fmt(r.stats.earned)}</b>${T('currency')}</span>` : ''); }).catch(() => {});
    if (S.settings.repair_enabled === '1') api('/repairs').then((list) => { const n = list.filter((x) => x.unread_reply).length; const el = $('#repUnread'); if (el && n) { el.classList.remove('hidden'); el.textContent = `${T('newReply')} · ${n}`; } }).catch(() => {});
    const drawDevices = async () => {
      const list = await api('/me/sessions').catch(() => []);
      const dev = (ua) => { ua = String(ua || ''); return /iphone|ipad/i.test(ua) ? 'iPhone' : /android/i.test(ua) ? 'Android' : /windows/i.test(ua) ? 'Windows' : /mac/i.test(ua) ? 'Mac' : T('device'); };
      $('#devList').innerHTML = list.map((d) => `<div class="dev"><b>${esc(dev(d.user_agent))}</b>${d.current ? `<span class="pill">${T('thisDevice')}</span>` : ''}<small class="num">${esc(dateFmt(d.last_seen_at || d.created_at))}</small></div>`).join('');
    };
    drawDevices();
    $('#logoutAll').onclick = async () => {
      if (!confirm(T('logoutAllConfirm'))) return;
      try { const r = await api('/me/logout-all', { method: 'POST' }); toast(T('logoutAllDone', { x: r.revoked })); drawDevices(); } catch (err) { toast(errMsg(err)); }
    };
    $('#tfaBtn').onclick = async () => {
      const box = $('#tfaBox');
      if (u.totp_enabled) {
        box.innerHTML = `<form id="tfaOff" class="tfa-form"><input class="input" type="password" name="password" placeholder="${esc(T('password'))}" required autocomplete="current-password"><input class="input num otp-input" name="code" inputmode="numeric" maxlength="6" placeholder="••••••" required><button class="btn btn-danger">${T('tfaDisable')}</button></form>`;
        $('#tfaOff').onsubmit = async (e) => { e.preventDefault(); try { await api('/me/2fa/disable', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) }); toast(T('saved')); viewProfile(); } catch (err) { toast(errMsg(err)); } };
        return;
      }
      try {
        const r = await api('/me/2fa/setup', { method: 'POST' });
        box.innerHTML = `<p class="muted">${T('tfaHelp')}</p><div id="tfaQr" class="tfa-qr"></div><a class="btn btn-soft sm" href="${esc(r.otpauth)}">${T('tfaOpenApp')}</a><code class="num tfa-secret" dir="ltr">${esc(r.secret.replace(/(.{4})/g, '$1 ').trim())}</code>
          <form id="tfaOn" class="tfa-form"><input class="input num otp-input" name="code" inputmode="numeric" maxlength="6" placeholder="••••••" required><button class="btn btn-primary">${T('tfaEnable')}</button></form>`;
        drawQr($('#tfaQr'), r.otpauth);
        $('#tfaOn').onsubmit = async (e) => { e.preventDefault(); try { await api('/me/2fa/enable', { method: 'POST', body: { code: e.target.code.value } }); toast(T('saved')); viewProfile(); } catch (err) { toast(errMsg(err)); } };
      } catch (err) { toast(errMsg(err)); }
    };
    if ($('#copyCode')) $('#copyCode').onclick = () => { navigator.clipboard?.writeText(u.referral_code).then(() => toast(T('copied'))).catch(() => {}); };
    app.querySelectorAll('a[href="#invite"]').forEach((a) => a.onclick = (e) => { e.preventDefault(); if ($('#invite')) $('#invite').scrollIntoView({ behavior: 'smooth', block: 'center' }); });
  }

  async function viewOrders(status) {
    if (!S.user) { go(U('quick?next=orders')); return; }
    const statuses = ['', 'pending', 'preparing', 'shipping', 'delivered', 'cancelled'];
    app.innerHTML = `${pageHead(T('myOrders'))}<div class="container">
      <div class="tabs">${statuses.map((s) => `<a href="${U()}orders${s ? '/' + s : ''}"><button class="${(status || '') === s ? 'active' : ''}">${s ? T(`st_${s}`) : T('all')}</button></a>`).join('')}</div>
      <div id="olist"><div class="spinner"></div></div></div>`;
    let orders = [];
    try { orders = await api(`/orders${status ? `?status=${status}` : ''}`); } catch { /* handled below */ }
    const el = $('#olist'); if (!el) return;
    if (!orders.length) {
      el.innerHTML = `<div class="empty"><div class="ic sq">${I.box}</div><h3>${T('noOrders')}</h3><p>${T('noOrdersSub')}</p><a class="btn btn-primary" href="${U()}">${I.bag}${T('shopNow')}</a></div>`;
      return;
    }
    el.innerHTML = orders.map((o) => `
      <a class="card order-card" href="${U()}order/${o.id}">
        <div class="hd"><div><b>${esc(T('orderNo', { x: o.id }))}</b><div class="date">${esc(dateFmt(o.created_at))}</div></div><span class="st ${o.status}">${T(`st_${o.status}`)}</span></div>
        <div class="order-thumbs">${o.items.slice(0, 5).map((i) => `<img src="${img(i.image)}" alt="" loading="lazy" decoding="async">`).join('')}</div>
        <div class="ft"><span>${o.items.reduce((a, i) => a + i.qty, 0)} ${T('pcs')}</span>${money(o.total)}</div>
      </a>`).join('');
  }

  async function viewOrder(id) {
    if (!S.user) { go(U('login')); return; }
    app.innerHTML = '<div class="spinner"></div>';
    let o;
    try { o = await api(`/orders/${id}`); } catch { go(U('orders')); return; }
    const flow = [['pending', I.clock], ['preparing', I.box], ['shipping', I.truck], ['delivered', I.check]];
    const idx = flow.findIndex(([k]) => k === o.status);
    app.innerHTML = `${pageHead(esc(T('orderNo', { x: o.id })), `<span class="st ${o.status}">${T(`st_${o.status}`)}</span>`)}
      <div class="container cart-layout">
        <div>
          ${o.status !== 'cancelled' ? `<div class="card" style="padding:18px 10px;margin-bottom:14px"><div class="timeline">${flow.map(([k, ic], i) => `<div class="step ${i <= idx ? 'done' : ''}"><div class="c">${ic}</div>${T(`st_${k}`)}</div>`).join('')}</div></div>` : ''}
          <div id="rateBox"></div>
          ${o.items.map((i) => `<div class="card cart-item"><a href="${U(`product/${i.product_id}`)}"><img src="${img(i.image)}" alt="" loading="lazy" decoding="async"></a><div class="info"><div class="nm">${esc(i.name)}</div>${i.variant_label ? `<div class="vlabel">${esc(i.variant_label)}</div>` : ''}<span class="num">${fmt(i.price)} × ${i.qty}</span></div>${money(i.price * i.qty)}</div>`).join('')}
        </div>
        <div class="card summary">
          <div class="sum-row"><span>${T('name')}</span><b>${esc(o.customer_name)}</b></div>
          <div class="sum-row"><span>${T('phone')}</span><b class="num">${esc(o.phone)}</b></div>
          <div class="sum-row"><span>${T('city')}</span><b>${esc(o.city)}</b></div>
          <div class="sum-row"><span>${T('address')}</span><b>${esc(o.address)}</b></div>
          ${o.note ? `<div class="sum-row"><span>${T('note')}</span><b>${esc(o.note)}</b></div>` : ''}
          <div class="sum-row" style="border-top:1px solid var(--line);padding-top:10px"><span>${T('subtotal')}</span>${money(o.subtotal)}</div>
          ${o.tradein ? `<div class="sum-row"><span>${T('tiCredit')}<br><small style="color:var(--muted)">${esc(o.tradein.label)} · ${T(`ti_${o.tradein.status}`)}</small></span><b class="num" style="color:var(--green)">-${fmt(o.tradein_credit)}</b></div>` : ''}
          ${o.bundle_discount ? `<div class="sum-row"><span>${T('bundleOff')}</span><b class="num" style="color:var(--green)">-${fmt(o.bundle_discount)}</b></div>` : ''}
          ${o.discount ? `<div class="sum-row"><span>${T('discountLbl')} <span class="num">(${esc(o.coupon_code || '')})</span></span><b class="num" style="color:var(--green)">-${fmt(o.discount)}</b></div>` : ''}
          <div class="sum-row"><span>${T('delivery')}</span>${o.delivery_fee ? money(o.delivery_fee) : `<b style="color:var(--green)">${T('free')}</b>`}</div>
          ${o.wallet_used ? `<div class="sum-row"><span>${T('walletUsed')}</span><b class="num" style="color:var(--green)">-${fmt(o.wallet_used)}</b></div>` : ''}
          <div class="sum-row total"><span>${T('total')}</span>${money(o.total)}</div>
          <div class="sum-row"><span>${T('payment')}</span><b>${T('cod')}</b></div>
          ${o.status === 'pending' ? `<button class="btn btn-danger btn-block" id="cancelBtn" style="margin-top:10px">${T('cancelOrder')}</button>` : ''}
          <div class="order-actions"><button class="btn btn-soft" id="reorderBtn">${I.basket}${T('reorder')}</button><button class="btn btn-soft" id="printOrder">${T('printReceipt')}</button></div>
        </div>
      </div>`;
    if (o.status === 'delivered' && S.settings.reviews_enabled !== '0') drawRateBox(o);
    $('#printOrder').onclick = () => window.print();
    $('#reorderBtn').onclick = async () => {
      const q = await api('/cart/quote', { method: 'POST', body: { items: o.items.filter((i) => i.product_id).map((i) => ({ id: i.product_id, variant_id: i.variant_id, qty: i.qty })) } }).catch(() => null);
      if (!q) { toast(T('err_generic')); return; }
      let added = 0;
      for (const it of q.items) if (it.available && it.stock > 0 && RP.pushCart({ id: it.id, name_ku: it.name_ku, name_ar: it.name_ar, name_en: it.name_en, price: it.price, image: it.image, stock: it.stock, attrs: it.is_phone ? { os: 1 } : {} },
        Math.min(it.qty, it.stock), it.variant_id ? { id: it.variant_id, label: it.variant_label, price: it.price, stock: it.stock } : null)) added++;
      RP.saveCart();
      toast(added ? T('reorderDone', { x: added }) : T('outOfStockMsg'));
      if (added) go('cart');
    };
    const cb = $('#cancelBtn');
    if (cb) cb.onclick = async () => {
      if (!confirm(T('confirmCancel'))) return;
      try { await api(`/orders/${o.id}/cancel`, { method: 'POST' }); viewOrder(o.id); } catch (e) { toast(errMsg(e)); }
    };
  }

  async function drawRateBox(o) {
    const todo = (await api('/me/to-review').catch(() => [])).filter((x) => o.items.some((i) => i.product_id === x.id));
    const el = $('#rateBox'); if (!el || !todo.length) { if (el) el.innerHTML = ''; return; }
    el.innerHTML = `<div class="card rate-box"><b>${I.star}${T('rateBuys')}</b><small>${T('rateBuysSub')}</small>
      ${todo.map((x) => `<div class="rate-row"><img src="${img(x.image)}" alt="" loading="lazy" decoding="async"><span>${bidiName(L(x, 'name'))}</span><button class="btn btn-primary" data-rate="${x.id}">${T('rateNow')}</button></div>`).join('')}</div>`;
    el.querySelectorAll('[data-rate]').forEach((b) => b.onclick = () => RP.openReviewForm(Number(b.dataset.rate), null, () => drawRateBox(o)));
  }

  async function viewAddresses() {
    if (!S.user) { go(U('login')); return; }
    const list = await api('/me/addresses').catch(() => []);
    const cities = RP.zones().map((z) => z.name);
    app.innerHTML = `${pageHead(T('addresses'))}<div class="container" style="max-width:640px;padding-top:18px">
      ${list.length ? list.map((a) => `<div class="card cart-item"><span class="mi o" style="width:48px;height:48px;border-radius:14px;display:grid;place-items:center">${I.map}</span>
        <div class="info"><div class="nm">${esc(a.city)} ${a.is_default ? `<span class="pill">${T('default')}</span>` : ''}</div><div style="color:var(--ink-2)">${esc([a.area, a.details].filter(Boolean).join(' - '))}</div></div>
        <button class="rm-btn" data-del-addr="${a.id}">${I.trash}</button></div>`).join('') : `<div class="empty" style="padding:30px"><div class="ic sq">${I.map}</div><h3>${T('noAddresses')}</h3></div>`}
      <form class="card" id="addrForm" style="padding:20px;margin-top:14px">
        <div class="section-title" style="margin-top:0">${T('addAddress')}</div>
        <div class="field"><label>${T('city')}</label><select class="input" name="city">${cities.map((c) => `<option>${esc(c)}</option>`).join('')}</select></div>
        <div class="field"><label>${T('area')}</label><input class="input" name="area"></div>
        <div class="field"><label>${T('address')}</label><input class="input" name="details" required></div>
        <button class="btn btn-primary btn-block">${T('add')}</button>
      </form></div>`;
    $('#addrForm').onsubmit = async (e) => {
      e.preventDefault();
      try { await api('/me/addresses', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) }); toast(T('saved')); viewAddresses(); } catch (err) { toast(errMsg(err)); }
    };
    app.querySelectorAll('[data-del-addr]').forEach((b) => b.onclick = async () => { await api(`/me/addresses/${b.dataset.delAddr}`, { method: 'DELETE' }); viewAddresses(); });
  }

  function viewEditProfile() {
    if (!S.user) { go(U('login')); return; }
    const u = S.user;
    app.innerHTML = `${pageHead(T('editProfile'))}<div class="container"><form class="card form-card" id="epForm">
      <div id="epErr"></div>
      <div class="field"><label>${T('name')}</label><input class="input" name="name" value="${esc(u.name)}" required></div>
      <div class="field"><label>${T('phone')}</label><input class="input num" name="phone" type="tel" value="${esc(u.phone)}" required style="text-align:start"></div>
      <div id="epCode"></div>
      <div class="field"><label>${T('newPassword')}</label><input class="input" name="new_password" type="password" minlength="6" autocomplete="new-password"></div>
      <div class="field"><label>${T('currentPassword')}</label><input class="input" name="current_password" type="password" autocomplete="current-password"></div>
      <button class="btn btn-primary btn-block">${T('save')}</button>
    </form></div>`;
    let codeSentFor = null;
    $('#epForm').onsubmit = async (e) => {
      e.preventDefault();
      const form = e.target;
      const body = Object.fromEntries(new FormData(form));
      if (!body.new_password) { delete body.new_password; delete body.current_password; }
      const phoneChanged = body.phone.replace(/[^\d+]/g, '') !== u.phone;
      try {
        if (phoneChanged && codeSentFor !== body.phone) {
          const sent = await requestCode(body.phone, 'change_phone');
          codeSentFor = body.phone;
          $('#epCode').innerHTML = `<div class="hint">${esc(T('phoneCodeHint'))}</div>${codeInput()}<button class="btn btn-soft btn-block" type="button" id="resendBtn" style="margin-bottom:14px"></button>`;
          startResendCountdown($('#resendBtn'), sent.resend_in || 60);
          $('#resendBtn').onclick = async () => {
            try { const r = await requestCode(body.phone, 'change_phone'); startResendCountdown($('#resendBtn'), r.resend_in || 60); }
            catch (err) { $('#epErr').innerHTML = errHtml(err); }
          };
          $('#epErr').innerHTML = '';
          form.querySelector('[name=code]').focus();
          return;
        }
        const r = await api('/me', { method: 'PUT', body });
        setAuth(null, r.user); toast(T('saved')); go(U('profile'));
      } catch (err) { $('#epErr').innerHTML = errHtml(err); }
    };
  }

  function viewSupport() {
    const s = S.settings;
    app.innerHTML = `${pageHead(T('support'))}<div class="container" style="max-width:520px;padding-top:24px">
      <div class="empty" style="padding:20px"><div class="ic">${I.headset}</div></div>
      ${s.whatsapp ? `<a class="btn btn-block" style="background:#25D366;color:#fff;margin-bottom:12px" target="_blank" rel="noopener" href="https://wa.me/${esc(String(s.whatsapp).replace(/\D/g, ''))}">${I.whatsapp}${T('contactWhatsapp')}</a>` : ''}
      ${s.support_phone ? `<a class="btn btn-soft btn-block" href="tel:${esc(s.support_phone)}">${I.phone}${T('callUs')} <span class="num">${esc(s.support_phone)}</span></a>` : ''}
    </div>`;
  }

  Object.assign(RP, { viewQuick, viewLogin, viewProfile, viewOrders, viewOrder, viewAddresses, viewEditProfile, viewSupport });
})();
