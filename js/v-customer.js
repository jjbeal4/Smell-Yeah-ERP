/* Smell Yeah! ERP — Login screen and customer-facing pickup portal */
{
const SY = window.SY, U = SY.U, S = SY.state, UI = SY.UI, C = SY.C, O = SY.O, esc = U.esc;

/* ================= LOGIN ================= */
const ls = () => UI.vs('login', {who: '', err: ''});
SY.Login = {render(root) {
  const st = ls(), ready = SY.status.ready || Object.keys(S.items).length > 0;
  const empty = SY.status.ready && !Object.keys(S.items).length;
  root.innerHTML = `<div class="login"><div class="hero"><img src="assets/logo.jpg" alt="Smell Yeah! Candles — mountain and campfire badge logo"><h1 style="font-size:40px">Smell Yeah! ERP</h1>
      <p>Point of sale, inventory, production, purchasing, MRP and financials for a candle company that pours its own — all in one live system.</p></div>
    <div class="form"><div class="box">
      ${!SY.db ? `<div class="card"><h2>Connecting…</h2><p class="muted">${SY.status.error === 'offline' ? (window.SY_BACKEND === 'none' ? 'The database isn’t configured yet: add the Supabase URL and anon key to js/config.js (see README).' : 'This app needs to be opened on claude.ai while signed in, so it can reach its shared database.') : 'Opening the shared database.'}</p></div>`
      : empty ? `<div class="card"><h2>Database is empty</h2><p class="muted">Load the starting data set: 27 items with barcodes, candle BOMs, 3 locations, 6 suppliers, 10 customers and 6 months of sales, purchasing and production history.</p>
        <button class="btn pri" data-seed style="width:100%">Load starting data</button><div data-prog class="small muted" style="margin-top:8px"></div></div>`
      : !ready ? `<div class="card"><h2>Loading data…</h2><p class="muted">${SY.status.slow ? 'Still waiting for the database. Check your connection.' : 'Just a moment.'}</p></div>`
      : `<div class="row between" style="margin-bottom:16px"><h2 style="margin:0">Employee login</h2><button type="button" class="btn sm ghost" data-shop>← Back to shop</button></div>
        <form data-f class="stack">${true ? `<div><label>Who’s working?</label><div class="who">${Object.values(S.staff).sort((a, b) => a.id > b.id ? 1 : -1).map(s => `<button type="button" data-who="${s.id}" class="${st.who === s.id ? 'on' : ''}"><b>${esc(s.name)}</b><small>${esc(s.role)}</small></button>`).join('')}</div></div>
          <div><label for="l-pin">PIN</label><input id="l-pin" type="password" inputmode="numeric" autocomplete="off" placeholder="4 digits"></div>`
        : `<div><label for="l-email">Email</label><input id="l-email" type="email" value="${esc(st.email)}" placeholder="you@example.com" autocomplete="username"></div><div><label for="l-cpin">PIN</label><input id="l-cpin" type="password" inputmode="numeric" placeholder="4 digits"></div>`}
          ${st.err ? `<div class="badge b-bad" style="white-space:normal">${esc(st.err)}</div>` : ''}<button class="btn pri" style="width:100%;min-height:50px;font-size:17px">Sign in</button>
          <p class="small muted" style="margin:0">Demo PINs: each staff member’s PIN is set in Settings (e.g. 1111 for the manager).</p></form>`}
      ${!SY.status.canWrite ? '<p class="note small" style="margin-top:12px">You can view this system, but your Claude account can’t change its data. Ask the owner to invite you as an Editor.</p>' : ''}
    </div></div></div>`;
  root.querySelector('[data-shop]') && (root.querySelector('[data-shop]').onclick = () => { SY.staffLogin = false; st.err = ''; if (UI.parseDocLink(location.hash)) history.replaceState(null, '', location.pathname); UI.render(); });
  root.querySelectorAll('[data-who]').forEach(b => b.onclick = () => { st.who = b.dataset.who; st.err = ''; root.querySelectorAll('[data-who]').forEach(x => x.classList.toggle('on', x === b)); root.querySelector('#l-pin')?.focus(); });
  root.querySelector('[data-seed]') && (root.querySelector('[data-seed]').onclick = e => { const p = root.querySelector('[data-prog]'); UI.run(e.target, () => SY.loadSeed((d, t, note) => p.textContent = note || `Loading ${d} / ${t}…`), 'Starting data loaded').then(() => UI.render()); });
  const f = root.querySelector('[data-f]');
  f && (f.onsubmit = e => { e.preventDefault();
    { const s = S.staff[st.who]; if (!s) { st.err = 'Tap your name first.'; return UI.render(); } if (root.querySelector('#l-pin').value !== String(s.pin)) { st.err = 'Wrong PIN.'; return UI.render(); }
      SY.session = {staff: {id: s.id, name: s.name, role: s.role}}; }
    st.err = ''; SY.staffLogin = false; U.store.set('session', SY.session); if (UI.parseDocLink(location.hash)) UI.render(); else location.hash = 'dashboard'; UI.render(); });
}};

/* ================= CUSTOMER SHOP (opens by default · guest checkout · accounts · rewards) ================= */
const ps = () => UI.vs('portal', {tab: 'shop', cart: {}, loc: 'STR', date: U.addDays(U.today(), 1), done: null, promo: '', rewards: 0, gname: '', gphone: ''});
const guestOrders = () => U.store.get('guestOrders') || [];
const signOut = () => { SY.session = null; U.store.del('session'); const st = ps(); st.rewards = 0; st.tab = 'shop'; UI.render(); };
const newCustId = () => 'CUS-' + (Math.max(100, ...Object.keys(S.customers).filter(k => /^CUS-\d+$/.test(k)).map(k => +k.slice(4))) + 1);

UI.accountModal = (mode = 'in') => {
  const m = UI.modal({title: mode === 'in' ? 'Sign in' : 'Create your account', body: `<form data-af class="stack">
      <div class="seg" style="width:100%">${[['in', 'Sign in'], ['up', 'Create account']].map(([k, l]) => `<button type="button" style="flex:1" data-am="${k}" class="${mode === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      ${mode === 'up' ? `<div><label for="a-n">Full name</label><input id="a-n" autocomplete="name" required></div>` : ''}
      <div><label for="a-e">Email</label><input id="a-e" type="email" autocomplete="username" placeholder="you@example.com" required></div>
      ${mode === 'up' ? `<div><label for="a-ph">Phone (optional)</label><input id="a-ph" type="tel" autocomplete="tel"></div>` : ''}
      <div><label for="a-p">Password</label><input id="a-p" type="password" autocomplete="${mode === 'up' ? 'new-password' : 'current-password'}" required ${mode === 'up' ? 'minlength="6" placeholder="At least 6 characters"' : ''}></div>
      ${mode === 'up' ? `<div><label for="a-p2">Confirm password</label><input id="a-p2" type="password" autocomplete="new-password" required></div>
        <div class="note small">★ Earn 1 point for every $1 you spend. Every 100 points = $10 off.</div>` : '<p class="small muted" style="margin:0">Demo account: tanner.holt@example.com · password 1234</p>'}
      <div data-amsg></div><button class="btn pri" style="width:100%;min-height:48px">${mode === 'in' ? 'Sign in' : 'Create account'}</button></form>`});
  m.$$('[data-am]').forEach(b => b.onclick = () => { m.close(); UI.accountModal(b.dataset.am); });
  const msg = t => m.$('[data-amsg]').innerHTML = `<div class="badge b-bad" style="white-space:normal">${esc(t)}</div>`;
  m.$('[data-af]').onsubmit = async e => { e.preventDefault();
    const email = m.$('#a-e').value.trim().toLowerCase(), pw = m.$('#a-p').value;
    const found = Object.values(S.customers).find(c => !c.guest && (c.email || '').toLowerCase() === email);
    if (mode === 'in') {
      if (!found) return msg('No account with that email. Create one instead?');
      const ok = found.pwHash ? found.pwHash === await O.hashPw(email, pw) : pw === String(found.pin);
      if (!ok) return msg('Wrong password.');
      SY.session = {customer: {id: found.id, name: found.name}};
    } else {
      const name = m.$('#a-n').value.trim();
      if (!name) return msg('Enter your name.'); if (!/^\S+@\S+\.\S+$/.test(email)) return msg('Enter a valid email.');
      if (found) return msg('That email already has an account. Sign in instead.');
      if (pw.length < 6) return msg('Password must be at least 6 characters.'); if (pw !== m.$('#a-p2').value) return msg('Passwords don’t match.');
      const id = newCustId();
      await SY.set('customers', id, {id, name, email, phone: m.$('#a-ph').value.trim(), city: '', pwHash: await O.hashPw(email, pw), rewardsStart: 0, since: U.today()});
      SY.session = {customer: {id, name}}; UI.toast('Welcome to Smell Yeah! Rewards');
    }
    U.store.set('session', SY.session); m.close(); UI.render();
  };
};

const storeAddr = id => { const l = SY.loc(id) || {}; return `<div class="small"><b>${esc(l.name || '')}</b>${l.address ? `<br>${esc(l.address)}` : ''}${l.hours ? `<br><span class="muted">${esc(l.hours)}</span>` : ''}</div>`; };
UI.storeAddr = storeAddr;
const retWindowOk = o => { const d = (o.fulfilledAt || o.history?.slice().reverse().find(h => /ulfilled/.test(h.status))?.at || o.createdAt || '').slice(0, 10); return d && U.daysBetween(d, U.today()) <= O.RETURN_DAYS; };
UI.returnRequestModal = soId => {
  const o = S.salesOrders[soId], can = O.returnable(soId).filter(c => c.max > 0);
  const swaps = SY.itemsList(i => i.type === 'finished' && !i.custom);
  const st = {type: 'return', loc: o.locId, lines: can.map(c => ({...c, qty: 0, reason: O.RETURN_REASONS[0], replaceWith: c.itemId}))};
  const nm = l => O.lineName(l);
  const m = UI.modal({title: `Return or exchange · SO-${o.number}`, wide: true, body: '<div data-rb></div>', foot: `<button class="btn" data-x>Cancel</button><button class="btn pri" data-go>Submit request</button>`});
  const draw = () => {
    m.$('[data-rb]').innerHTML = `<div class="stack">
      <div class="seg" style="width:100%">${[['return', 'Return for a refund'], ['exchange', 'Exchange for another scent']].map(([k, l]) => `<button type="button" style="flex:1" data-ty="${k}" class="${st.type === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      ${st.lines.map((l, i) => `<div class="card flat" style="padding:10px"><div class="row between"><b>${esc(nm(l))}</b><span class="small muted">You can send back up to ${l.max}</span></div>
        <div class="fields" style="margin-top:6px"><div><label>How many?</label><select data-q="${i}">${Array.from({length: l.max + 1}, (_, k) => `<option ${k === l.qty ? 'selected' : ''}>${k}</option>`).join('')}</select></div>
        <div><label>What’s wrong?</label><select data-r="${i}">${O.RETURN_REASONS.map(r => `<option ${r === l.reason ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></div>
        ${st.type === 'exchange' ? `<div><label>Swap for</label><select data-w="${i}">${swaps.map(x => `<option value="${x.id}" ${x.id === l.replaceWith ? 'selected' : ''}>${esc(x.name)}${SY.qty(x.id, st.loc) > 0 ? '' : ' (out at that store)'}</option>`).join('')}</select></div>` : ''}</div></div>`).join('')}
      <div><label for="rr-l">Bring it to</label><select id="rr-l">${UI.locOptions(st.loc, l => l.sellable)}</select></div>
      <div class="note small">Bring the candle to the store and show your <b>return code</b>. ${st.type === 'exchange' ? 'We’ll swap it for your new scent at no charge.' : 'We refund what you paid (including any promo or reward discount) to your original payment.'} Quality problems are inspected by our pour team so we can fix the cause.</div>
      <div data-msg></div></div>`;
    m.$$('[data-ty]').forEach(b => b.onclick = () => { st.type = b.dataset.ty; draw(); });
    m.$$('[data-q]').forEach(x => x.onchange = () => { st.lines[x.dataset.q].qty = +x.value; });
    m.$$('[data-r]').forEach(x => x.onchange = () => { st.lines[x.dataset.r].reason = x.value; });
    m.$$('[data-w]').forEach(x => x.onchange = () => { st.lines[x.dataset.w].replaceWith = x.value; });
    m.$('#rr-l').onchange = e => { st.loc = e.target.value; draw(); };
  };
  draw();
  m.$('[data-x]').onclick = m.close;
  m.$('[data-go]').onclick = e => UI.run(e.currentTarget, async () => {
    const r = await O.createRMA({soId, type: st.type, locId: st.loc, lines: st.lines.filter(l => l.qty > 0).map(l => ({idx: l.idx, itemId: l.itemId, qty: l.qty, reason: l.reason, replaceWith: l.replaceWith}))});
    m.close(); ps().tab = 'orders'; UI.render(); UI.returnCode(r.id);
  }, 'Request sent');
};
UI.returnCode = id => { const r = S.rmas[id] || {}; UI.modal({title: 'Your return code', body: `<div class="stack" style="text-align:center"><div style="background:#fff;border-radius:12px;padding:14px;display:inline-block;margin:0 auto;width:min(280px,100%)">${UI.qr(UI.docUrl('return', id), 6)}</div>
  <div><b style="font-size:22px">${esc(id)}</b><div class="muted">Bring the item${(r.lines || []).length > 1 ? 's' : ''} to ${esc(SY.loc(r.locId)?.name || 'the store')} and show this code. The cashier scans it to finish your ${r.type === 'exchange' ? 'exchange' : 'return'}.</div></div></div>`}); };

SY.Portal = {render(root, soft) {
  const st = ps(), me = SY.session?.customer ? (S.customers[SY.session.customer.id] || SY.session.customer) : null;
  const prods = SY.itemsList(i => i.type === 'finished' || i.type === 'resale' || i.type === 'kit').sort((a, b) => (a.type === 'kit' ? 0 : 1) - (b.type === 'kit' ? 0 : 1));
  const sell = SY.locList().filter(l => l.sellable);
  const cartLines = Object.entries(st.cart).filter(([, q]) => q > 0).map(([key, q]) => { const [id, bl] = key.split('|'); const kit = bl?.startsWith('k='); return {key, it: SY.item(id), q, blend: bl && !kit ? bl.split('+') : null, parts: kit ? bl.slice(2).split('+').map(x => { const [itemId, n] = x.split('*'); return {itemId, qty: +n}; }) : null}; }).filter(l => l.it);
  const lname = l => O.lineName({itemId: l.it.id, blend: l.blend, parts: l.parts});
  const rate = +SY.settings().taxRate || 0;
  const pt = me ? O.points(me.id) : null;
  if (!me || st.rewards > (pt?.rewards || 0)) st.rewards = 0;
  const d = O.discounts(cartLines.map(l => ({qty: l.q, price: l.it.price})), {promo: O.promoPct(st.promo) ? st.promo : '', rewards: st.rewards});
  const tax = (d.sub - d.disc) * rate;
  const gIds = guestOrders();
  const mine = Object.values(S.salesOrders).filter(o => me ? o.customerId === me.id : gIds.includes(o.id)).sort((a, b) => b.number - a.number);
  const myRmas = Object.entries(S.rmas).map(([id, r]) => ({...r, id})).filter(r => mine.some(o => o.id === r.soId)).sort((a, b) => b.number - a.number);
  const soTotal = o => { const sub = U.sum(o.lines, l => l.qty * l.price), off = sub * (o.promoPct || 0) / 100 + (o.rewardOff || 0); return (sub - off) * (1 + rate); };
  const y = window.scrollY;
  root.innerHTML = `<div class="cust-top"><img src="assets/logo-sm.jpg" alt=""><b>Smell Yeah! Candles</b><span style="color:#cdb69e">Order online · pick up in Provo</span><span style="flex:1"></span>
      <div class="seg">${[['shop', 'Shop'], ['orders', `My orders${mine.length ? ` (${mine.length})` : ''}`], ...(me ? [['rewards', `★ ${pt.balance} pts`]] : [])].map(([k, l]) => `<button data-t="${k}" class="${st.tab === k ? 'on' : ''}" style="color:${st.tab === k ? '#fff' : '#cdb69e'}">${l}</button>`).join('')}</div>
      ${me ? `<span>Hi, <b style="font:600 15px Barlow">${esc(me.name.split(' ')[0])}</b></span><button class="btn sm" data-out>Sign out</button>`
        : `<button class="btn sm" data-acct="in">Sign in</button><button class="btn sm pri" data-acct="up">Create account</button>`}
      <button class="btn sm ghost" data-staff style="color:#cdb69e">Employee login</button></div>
    <div class="main cust-main" style="margin:0 auto">${st.tab === 'shop' ? `<div class="pos"><div>
      ${!me ? `<div class="note" style="margin-bottom:14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap"><span style="flex:1">★ <b>Smell Yeah! Rewards:</b> create a free account and earn 1 point per $1 — every 100 points is $10 off.</span><button class="btn sm pri" data-acct="up">Join free</button></div>` : ''}
      <h2>Live inventory</h2><p class="muted small" style="margin-top:-6px">Stock updates in real time as the store sells and pours.</p>
      <div class="prod">${prods.map(i => { const by = sell.map(l => [l, SY.qty(i.id, l.id)]); const av = C.availability(i.id); const q = st.cart[i.id] || 0;
        return `<div class="pcard">${UI.thumb(i)}
          <b>${esc(i.name)}</b>${i.scent ? `<span class="small muted">${esc(i.scent)}</span>` : ''}<span class="cond" style="font-size:20px;font-weight:700">${U.money(i.price)}</span>
          ${i.type === 'kit' ? `<div class="small">${esc(i.desc || '')}</div><button class="btn sm pri" data-kit="${i.id}" style="margin-top:auto">Build your bundle</button></div>` : i.custom ? `<div class="small">Poured to order at the Pour Studio — pick any two scents.</div><button class="btn sm pri" data-blend="${i.id}" style="margin-top:auto">Build your blend</button></div>` : `<div class="small">${by.map(([l, n]) => `<div class="row between"><span>${esc(l.name)}</span>${n > 0 ? `<b style="color:var(--ok)">${n} in stock</b>` : '<span class="muted">out</span>'}</div>`).join('')}${by.every(([, n]) => n <= 0) && av.eta ? `<div class="muted">Back ~${U.fmtShort(av.eta)}</div>` : ''}</div>
          <div class="row between" style="margin-top:auto"><div class="qty"><button data-dec="${i.id}" aria-label="Less">−</button><span>${q}</span><button data-inc="${i.id}" aria-label="More">+</button></div></div></div>`}`; }).join('')}</div></div>
      <div class="card" style="position:sticky;top:16px"><h2>Your pickup order</h2>
        ${st.done ? `<div class="note" style="margin-bottom:10px">✓ Order SO-${st.done} placed! See <b>My orders</b> for your pickup code.</div>` : ''}
        ${cartLines.length ? cartLines.map(l => `<div class="row between" style="padding:6px 0;border-bottom:1px dashed var(--line)"><span>${l.q}× ${esc(lname(l))}${l.it.custom || l.parts ? ` <button class="btn sm ghost" data-rmk="${esc(l.key)}" aria-label="Remove">✕</button>` : ''}</span><b>${U.money(l.q * l.it.price)}</b></div>`).join('') : '<div class="empty">Add candles to start an order.</div>'}
        <div class="fields" style="margin-top:12px"><div><label for="pc-l">Pick up at</label><select id="pc-l">${UI.locOptions(st.loc, l => l.sellable)}</select></div><div><label for="pc-d">Pickup date</label><input id="pc-d" type="date" min="${U.today()}" value="${st.date}"></div></div>
        ${!me ? `<div class="fields" style="margin-top:8px"><div><label for="pc-n">Your name</label><input id="pc-n" value="${esc(st.gname)}" autocomplete="name" placeholder="For the pickup order"></div><div><label for="pc-p">Phone</label><input id="pc-p" type="tel" value="${esc(st.gphone)}" autocomplete="tel" placeholder="801-555-0100"></div></div>
          <div class="small muted" style="margin-top:4px">Checking out as a guest — no account needed. <a href="#" data-acct="up">Create an account</a> to earn ${cartLines.length ? Math.floor(d.sub - d.disc) + ' points on this order' : 'points on every order'}.</div>` : ''}
        ${cartLines.some(l => !l.it.custom && SY.lineAvail({itemId: l.it.id, parts: l.parts}, st.loc) < l.q) ? `<div class="note small" style="margin-top:8px">Some items aren’t in stock at ${esc(SY.loc(st.loc).name)} yet — we’ll move or pour them before pickup.</div>` : ''}
        ${UI.promoBox('pc', st.promo)}
        ${me ? UI.rewardsBox(me.id, st.rewards, 'pc', d.sub - d.promoOff) : ''}
        <div class="totals" style="margin-top:10px"><div><span>Subtotal</span><span>${U.money(d.sub)}</span></div>${d.promoOff ? `<div><span>Promo ${esc(st.promo.toUpperCase())} (${d.pct}% off)</span><span>−${U.money(d.promoOff)}</span></div>` : ''}${d.rewardOff ? `<div><span>Rewards</span><span>−${U.money(d.rewardOff)}</span></div>` : ''}<div><span>Tax</span><span>${U.money(tax)}</span></div><div class="grand"><span>Pay at pickup</span><span>${U.money(d.sub - d.disc + tax)}</span></div></div>
        ${me && cartLines.length ? `<div class="small" style="margin-top:6px;color:var(--ok)">★ You’ll earn ${Math.floor(d.sub - d.disc)} points when you pick this up.</div>` : ''}
        <button class="btn pri" style="width:100%;margin-top:10px;min-height:50px" data-place ${cartLines.length ? '' : 'disabled'}>Place pickup order</button></div></div>`
    : st.tab === 'rewards' && me ? `<div class="card" style="max-width:640px;margin:0 auto"><h2>★ Smell Yeah! Rewards</h2>
        <div class="row between"><span class="muted">Your balance</span><b style="font-size:34px" class="cond">${pt.balance} pts</b></div>
        <div class="rbar" style="height:12px"><span style="width:${Math.round((pt.balance % O.REWARD.per) / O.REWARD.per * 100)}%"></span></div>
        <div class="small muted">${pt.toNext} more points to your next $${O.REWARD.value} reward</div>
        ${pt.rewards ? `<div class="note" style="margin-top:12px">🎉 You have <b>${pt.rewards} reward${pt.rewards > 1 ? 's' : ''}</b> ready — $${pt.rewards * O.REWARD.value} off. Use it at checkout online or tell the cashier in store.</div>` : ''}
        <div class="kpis" style="margin-top:14px">${UI.kpi('Points earned', pt.earned)}${UI.kpi('Points used', pt.redeemed)}${UI.kpi('Rewards available', '$' + pt.rewards * O.REWARD.value)}</div>
        <h3>How it works</h3><ul class="small"><li>Earn 1 point for every $1 you spend (after discounts, before tax), online or in store.</li><li>Every 100 points = $10 off your order.</li><li>Points from pickup orders post when you pick up.</li><li>Have a promo code like <b>CANDLES10</b>? Use it at checkout too.</li></ul></div>`
    : `<h2>My orders</h2>${!me && !mine.length ? '<div class="empty">No orders yet. Guest orders placed on this device show up here — or sign in to see all your orders.</div>' : UI.table([{h: 'Order', f: o => `<b>SO-${o.number}</b>`}, {h: 'Placed', f: o => U.fmtTime(o.createdAt)}, {h: 'Pickup', f: o => `${U.fmtShort(o.dueDate)} · ${esc(SY.loc(o.locId)?.name)}`}, {h: 'Items', f: o => o.lines.map(l => `${l.qty}× ${esc(O.lineName(l))}`).join('<br>') + (o.promo ? `<div class="small muted">Promo ${esc(o.promo)}</div>` : '') + (o.pointsRedeemed ? `<div class="small muted">${o.pointsRedeemed} pts used</div>` : '')}, {h: 'Total', n: 1, f: o => U.money(soTotal(o))},
        {h: 'Status', f: o => o.status === 'Order Placed' ? (o.lines.every(l => SY.lineAvail(l, o.locId) >= l.qty - (l.fulfilled || 0)) ? UI.badge('Ready for pickup', 'ok') : UI.badge(o.partial ? 'Partly picked up · rest on the way' : 'Waiting on stock', 'warn')) : o.status === 'Fulfilled' ? UI.badge('Picked up', 'info') : UI.status(o.status)},
        {h: '', f: o => `<div class="row" style="flex-wrap:nowrap">${o.status === 'Order Placed' ? `<button class="btn sm pri" data-qr="${o.id}">Pickup code</button>${o.partial ? '' : `<button class="btn sm ghost danger" data-cxo="${o.id}">Cancel</button>`}` : ''}${(o.saleIds || []).length ? `<button class="btn sm" data-rcpt="${o.saleIds[o.saleIds.length - 1]}">Receipt</button>` : ''}${(o.saleIds || []).length && retWindowOk(o) && O.returnable(o.id).some(c => c.max > 0) ? `<button class="btn sm" data-ret="${o.id}">Return / exchange</button>` : ''}</div>`}], mine, {empty: 'No orders yet.'})}
      ${myRmas.length ? `<h2 style="margin-top:22px">Returns & exchanges</h2>${UI.table([{h: 'Request', f: r => `<b>${esc(r.id)}</b>`}, {h: 'Order', f: r => 'SO-' + (S.salesOrders[r.soId]?.number || '')}, {h: 'Type', f: r => r.type === 'exchange' ? 'Exchange' : 'Return'}, {h: 'Items', f: r => r.lines.map(l => `${l.qty}× ${esc(SY.item(l.itemId)?.custom ? O.customName(l.blend) : SY.item(l.itemId)?.name)}${l.replaceWith ? ' → ' + esc(SY.item(l.replaceWith)?.name) : ''}<div class="small muted">${esc(l.reason)}</div>`).join('')},
        {h: 'Status', f: r => r.status === 'Requested' ? UI.badge('Bring it in', 'warn') : r.status === 'Completed' ? UI.badge(r.type === 'exchange' ? 'Exchanged' : 'Refunded ' + U.money(-U.sum((r.resultIds || []).map(x => S.sales[x]).filter(Boolean), x => x.total)), 'ok') : UI.badge(r.status, 'info')},
        {h: '', f: r => r.status === 'Requested' ? `<div class="row" style="flex-wrap:nowrap"><button class="btn sm pri" data-rcode="${r.id}">Return code</button><button class="btn sm ghost danger" data-rcx="${r.id}">Cancel</button></div>` : ''}], myRmas)}` : ''}`}</div>`;
  if (soft) window.scrollTo(0, y);
  const $ = q => root.querySelector(q), $$ = q => root.querySelectorAll(q);
  $('[data-out]') && ($('[data-out]').onclick = signOut);
  $('[data-staff]').onclick = () => { if (SY.session?.customer) { SY.session = null; U.store.del('session'); } SY.staffLogin = true; UI.render(); window.scrollTo(0, 0); };
  $$('[data-acct]').forEach(b => b.onclick = e => { e.preventDefault(); UI.accountModal(b.dataset.acct); });
  $$('[data-t]').forEach(b => b.onclick = () => { st.tab = b.dataset.t; UI.render(); });
  $$('[data-inc]').forEach(b => b.onclick = () => { st.cart[b.dataset.inc] = (st.cart[b.dataset.inc] || 0) + 1; st.done = null; UI.render(true); });
  $$('[data-dec]').forEach(b => b.onclick = () => { st.cart[b.dataset.dec] = Math.max(0, (st.cart[b.dataset.dec] || 0) - 1); UI.render(true); });
  $$('[data-qr]').forEach(b => b.onclick = () => { const o = S.salesOrders[b.dataset.qr];
    UI.modal({title: 'Your pickup code', body: `<div class="stack" style="text-align:center"><div style="background:#fff;border-radius:12px;padding:14px;display:inline-block;margin:0 auto;width:min(280px,100%)">${UI.qr(UI.docUrl('pickup', o.id), 6)}</div>
      <div><b style="font-size:22px">SO-${o.number}</b><div class="muted">Show this at pickup — the cashier scans it to hand over your order. Scanning it with any phone camera opens this order.</div></div>
      <div class="card flat" style="text-align:left;padding:10px">📍 Pick up at ${storeAddr(o.locId)}<div class="small" style="margin-top:4px">Pickup date: <b>${U.fmtDate(o.dueDate)}</b></div></div>
      <div class="small">${o.lines.map(l => `${l.qty}× ${esc(SY.item(l.itemId)?.custom ? O.customName(l.blend) : SY.item(l.itemId)?.name)}`).join(' · ')}</div></div>`}); });
  $$('[data-cxo]').forEach(b => b.onclick = async () => { if (await UI.confirm('Cancel this order?', 'Your pickup order will be cancelled. Any reward points used go back to your balance.', 'Cancel order')) UI.run(b, () => O.setSOStatus(b.dataset.cxo, 'Cancelled'), 'Order cancelled'); });
  $$('[data-rcpt]').forEach(b => b.onclick = () => UI.receipt({id: b.dataset.rcpt, ...S.sales[b.dataset.rcpt]}));
  $$('[data-ret]').forEach(b => b.onclick = () => UI.returnRequestModal(b.dataset.ret));
  $$('[data-rcode]').forEach(b => b.onclick = () => UI.returnCode(b.dataset.rcode));
  $$('[data-rcx]').forEach(b => b.onclick = async () => { if (await UI.confirm('Cancel this request?', 'You can start a new return later if you change your mind.', 'Cancel request')) UI.run(b, () => O.setRMAStatus(b.dataset.rcx, 'Cancelled', 'Customer'), 'Request cancelled'); });
  $$('[data-kit]').forEach(b => b.onclick = () => UI.kitPicker(SY.item(b.dataset.kit), null, parts => { const k = b.dataset.kit + '|k=' + parts.map(p => p.itemId + '*' + p.qty).join('+'); st.cart[k] = (st.cart[k] || 0) + 1; st.done = null; UI.render(true); }));
  $$('[data-blend]').forEach(b => b.onclick = () => UI.blendPicker(bl => { const k = b.dataset.blend + '|' + bl.join('+'); st.cart[k] = (st.cart[k] || 0) + 1; st.done = null; UI.render(true); }));
  $$('[data-rmk]').forEach(b => b.onclick = () => { delete st.cart[b.dataset.rmk]; UI.render(true); });
  $('#pc-l') && ($('#pc-l').onchange = e => { st.loc = e.target.value; UI.render(true); });
  $('#pc-d') && ($('#pc-d').onchange = e => { st.date = e.target.value; });
  $('#pc-n') && ($('#pc-n').oninput = e => { st.gname = e.target.value; });
  $('#pc-p') && ($('#pc-p').oninput = e => { st.gphone = e.target.value; });
  UI.promoWire(root, 'pc', v => { st.promo = v; UI.pending = false; UI.render(true); });
  UI.rewardsWire(root, 'pc', n => { st.rewards = n; UI.pending = false; UI.render(true); });
  $('[data-place]') && ($('[data-place]').onclick = e => UI.run(e.currentTarget, async () => {
    if (st.promo && !O.promoPct(st.promo)) throw Object.assign(new Error(`“${st.promo}” isn’t a valid promo code — fix or remove it.`), {user: true});
    let cid = me?.id;
    if (!me) {
      if (!st.gname.trim()) throw Object.assign(new Error('Enter your name so we know whose order it is.'), {user: true});
      if (!/\d{7,}/.test(st.gphone.replace(/\D/g, ''))) throw Object.assign(new Error('Enter a phone number so we can text you when it’s ready.'), {user: true});
      cid = 'CUS-G' + Date.now().toString(36).toUpperCase();
      await SY.set('customers', cid, {id: cid, name: st.gname.trim(), phone: st.gphone.trim(), email: '', guest: true, since: U.today()});
    }
    const r = await O.createSO({customerId: cid, locId: st.loc, dueDate: st.date, channel: me ? 'Online pickup' : 'Online pickup (guest)', promo: O.promoPct(st.promo) ? st.promo : '', rewards: st.rewards,
      lines: cartLines.map(l => ({itemId: l.it.id, qty: l.q, ...(l.blend ? {blend: l.blend} : {}), ...(l.parts ? {parts: l.parts} : {})}))});
    if (!me) U.store.set('guestOrders', [...guestOrders(), r.id]);
    st.cart = {}; st.promo = ''; st.rewards = 0; st.done = r.number; UI.render(true);
  }, 'Order placed!'));
}};

/* ---------- public page a QR code opens: #pickup/SO-xxxx or #return/RMA-xxx ---------- */
SY.PickupPage = {render(root, link) {
  const isRet = link.kind === 'return', d = isRet ? S.rmas[link.id] : S.salesOrders[link.id];
  const nm = l => O.lineName(l);
  const status = !d ? '' : isRet ? ({Requested: 'Bring it in', Completed: 'Done', Cancelled: 'Cancelled', Declined: 'Declined'}[d.status] || d.status)
    : d.status === 'Order Placed' ? (d.lines.every(l => SY.lineAvail(l, d.locId) >= l.qty - (l.fulfilled || 0)) ? 'Ready for pickup' : 'Being prepared') : d.status === 'Fulfilled' || d.status === 'Closed' ? 'Picked up' : d.status;
  root.innerHTML = `<div class="cust-top"><img src="assets/logo-sm.jpg" alt=""><b>Smell Yeah! Candles</b><span style="flex:1"></span><button class="btn sm" data-shop>Shop</button><button class="btn sm ghost" data-staff style="color:#cdb69e">Employee login</button></div>
    <div class="main cust-main" style="max-width:560px;margin:0 auto"><div class="card" style="text-align:center">
    ${!d ? `<h2>Code not found</h2><p class="muted">We couldn’t find ${esc(link.id)}. Check the link or ask a team member.</p>` : `
      <div class="small muted">${isRet ? 'Return / exchange' : 'Pickup order'}</div><h1 style="margin:2px 0">${isRet ? esc(link.id) : 'SO-' + d.number}</h1>
      <div style="margin:6px 0 12px">${UI.badge(status, /Ready|Done|Picked/.test(status) ? 'ok' : /Cancel|Declin/.test(status) ? 'bad' : 'warn')}</div>
      <div style="background:#fff;border-radius:12px;padding:12px;display:inline-block;width:min(240px,100%)">${UI.qr(UI.docUrl(link.kind, link.id), 5)}</div>
      <p class="small muted">Show this screen to the cashier — they scan it to ${isRet ? 'finish your return' : 'hand over your order'}.</p>
      <div class="card flat" style="text-align:left;padding:12px;margin-top:8px"><b>${isRet ? 'Bringing back' : 'Your order'}</b><div class="small" style="margin-top:4px">${d.lines.map(l => `${l.qty}× ${esc(nm(l))}${l.replaceWith ? ' → ' + esc(SY.item(l.replaceWith)?.name) : ''}`).join('<br>')}</div>
        ${!isRet ? `<div class="small" style="margin-top:6px">Pickup date: <b>${U.fmtDate(d.dueDate)}</b></div>` : ''}</div>
      <div class="card flat" style="text-align:left;padding:12px;margin-top:8px">📍 ${UI.storeAddr(d.locId)}</div>`}
    </div></div>`;
  root.querySelector('[data-shop]').onclick = () => { history.replaceState(null, '', location.pathname); UI.render(); };
  root.querySelector('[data-staff]').onclick = () => { if (SY.session?.customer) { SY.session = null; U.store.del('session'); } SY.staffLogin = true; UI.render(); };
}};
}
