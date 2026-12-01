/* Smell Yeah! ERP — Login screen and customer-facing pickup portal */
{
const SY = window.SY, U = SY.U, S = SY.state, UI = SY.UI, C = SY.C, O = SY.O, esc = U.esc;

/* ================= LOGIN ================= */
const ls = () => UI.vs('login', {mode: 'staff', who: '', email: '', err: ''});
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
      : `<div class="seg" style="width:100%;margin-bottom:16px">${[['staff', 'Staff sign in'], ['cust', 'Customer pickup']].map(([k, l]) => `<button style="flex:1" data-m="${k}" class="${st.mode === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        <form data-f class="stack">${st.mode === 'staff' ? `<div><label>Who’s working?</label><div class="who">${Object.values(S.staff).sort((a, b) => a.id > b.id ? 1 : -1).map(s => `<button type="button" data-who="${s.id}" class="${st.who === s.id ? 'on' : ''}"><b>${esc(s.name)}</b><small>${esc(s.role)}</small></button>`).join('')}</div></div>
          <div><label for="l-pin">PIN</label><input id="l-pin" type="password" inputmode="numeric" autocomplete="off" placeholder="4 digits"></div>`
        : `<div><label for="l-email">Email</label><input id="l-email" type="email" value="${esc(st.email)}" placeholder="you@example.com" autocomplete="username"></div><div><label for="l-cpin">PIN</label><input id="l-cpin" type="password" inputmode="numeric" placeholder="4 digits"></div>`}
          ${st.err ? `<div class="badge b-bad" style="white-space:normal">${esc(st.err)}</div>` : ''}<button class="btn pri" style="width:100%;min-height:50px;font-size:17px">Sign in</button>
          <p class="small muted" style="margin:0">${st.mode === 'staff' ? 'Demo PINs: each staff member’s PIN is set in Settings (e.g. 1111 for the manager).' : 'Demo customer: tanner.holt@example.com · PIN 1234'}</p></form>`}
      ${!SY.status.canWrite ? '<p class="note small" style="margin-top:12px">You can view this system, but your Claude account can’t change its data. Ask the owner to invite you as an Editor.</p>' : ''}
    </div></div></div>`;
  root.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { st.mode = b.dataset.m; st.err = ''; UI.render(); });
  root.querySelectorAll('[data-who]').forEach(b => b.onclick = () => { st.who = b.dataset.who; st.err = ''; root.querySelectorAll('[data-who]').forEach(x => x.classList.toggle('on', x === b)); root.querySelector('#l-pin')?.focus(); });
  root.querySelector('[data-seed]') && (root.querySelector('[data-seed]').onclick = e => { const p = root.querySelector('[data-prog]'); UI.run(e.target, () => SY.loadSeed((d, t, note) => p.textContent = note || `Loading ${d} / ${t}…`), 'Starting data loaded').then(() => UI.render()); });
  const f = root.querySelector('[data-f]');
  f && (f.onsubmit = e => { e.preventDefault();
    if (st.mode === 'staff') { const s = S.staff[st.who]; if (!s) { st.err = 'Tap your name first.'; return UI.render(); } if (root.querySelector('#l-pin').value !== String(s.pin)) { st.err = 'Wrong PIN.'; return UI.render(); }
      SY.session = {staff: {id: s.id, name: s.name, role: s.role}}; }
    else { const em = root.querySelector('#l-email').value.trim().toLowerCase(); st.email = em; const c = Object.values(S.customers).find(c => c.email.toLowerCase() === em);
      if (!c || root.querySelector('#l-cpin').value !== String(c.pin)) { st.err = 'Email or PIN not recognized.'; return UI.render(); }
      SY.session = {customer: {id: c.id, name: c.name}}; }
    st.err = ''; U.store.set('session', SY.session); location.hash = SY.session.staff ? 'dashboard' : ''; UI.render(); });
}};

/* ================= CUSTOMER PORTAL ================= */
const ps = () => UI.vs('portal', {tab: 'shop', cart: {}, loc: 'STR', date: U.addDays(U.today(), 1), done: null});
SY.Portal = {render(root, soft) {
  const st = ps(), me = S.customers[SY.session.customer.id] || SY.session.customer;
  const prods = SY.itemsList(i => i.type === 'finished' || i.type === 'resale');
  const sell = SY.locList().filter(l => l.sellable);
  const cartLines = Object.entries(st.cart).filter(([, q]) => q > 0).map(([key, q]) => { const [id, bl] = key.split('|'); return {key, it: SY.item(id), q, blend: bl ? bl.split('+') : null}; }).filter(l => l.it);
  const lname = l => l.it.custom ? O.customName(l.blend) : l.it.name;
  const total = U.sum(cartLines, l => l.q * l.it.price), tax = total * (+SY.settings().taxRate || 0);
  const mine = Object.values(S.salesOrders).filter(o => o.customerId === me.id).sort((a, b) => b.number - a.number);
  const y = window.scrollY;
  root.innerHTML = `<div class="cust-top"><img src="assets/logo-sm.jpg" alt=""><b>Smell Yeah! Candles</b><span style="color:#cdb69e">Order online · pick up in Provo</span><span style="flex:1"></span>
      <div class="seg">${[['shop', 'Shop'], ['orders', `My orders (${mine.length})`]].map(([k, l]) => `<button data-t="${k}" class="${st.tab === k ? 'on' : ''}" style="color:${st.tab === k ? '#fff' : '#cdb69e'}">${l}</button>`).join('')}</div>
      <span>Hi, <b style="font:600 15px Barlow">${esc(me.name.split(' ')[0])}</b></span><button class="btn sm" data-out>Sign out</button></div>
    <div class="main" style="margin:0 auto">${st.tab === 'shop' ? `<div class="pos"><div><h2>Live inventory</h2><p class="muted small" style="margin-top:-6px">Stock updates in real time as the store sells and pours.</p>
      <div class="prod">${prods.map(i => { const by = sell.map(l => [l, SY.qty(i.id, l.id)]); const av = C.availability(i.id); const q = st.cart[i.id] || 0;
        return `<div class="pcard">${UI.thumb(i)}
          <b>${esc(i.name)}</b>${i.scent ? `<span class="small muted">${esc(i.scent)}</span>` : ''}<span class="cond" style="font-size:20px;font-weight:700">${U.money(i.price)}</span>
          ${i.custom ? `<div class="small">Poured to order at the Pour Studio — pick any two scents.</div><button class="btn sm pri" data-blend="${i.id}" style="margin-top:auto">Build your blend</button></div>` : `<div class="small">${by.map(([l, n]) => `<div class="row between"><span>${esc(l.name)}</span>${n > 0 ? `<b style="color:var(--ok)">${n} in stock</b>` : '<span class="muted">out</span>'}</div>`).join('')}${by.every(([, n]) => n <= 0) && av.eta ? `<div class="muted">Back ~${U.fmtShort(av.eta)}</div>` : ''}</div>
          <div class="row between" style="margin-top:auto"><div class="qty"><button data-dec="${i.id}" aria-label="Less">−</button><span>${q}</span><button data-inc="${i.id}" aria-label="More">+</button></div></div></div>`}`; }).join('')}</div></div>
      <div class="card" style="position:sticky;top:16px"><h2>Your pickup order</h2>
        ${st.done ? `<div class="note" style="margin-bottom:10px">✓ Order SO-${st.done} placed! We’ll have it ready at pickup.</div>` : ''}
        ${cartLines.length ? cartLines.map(l => `<div class="row between" style="padding:6px 0;border-bottom:1px dashed var(--line)"><span>${l.q}× ${esc(lname(l))}${l.it.custom ? ` <button class="btn sm ghost" data-rmk="${esc(l.key)}" aria-label="Remove">✕</button>` : ''}</span><b>${U.money(l.q * l.it.price)}</b></div>`).join('') : '<div class="empty">Add candles to start an order.</div>'}
        <div class="fields" style="margin-top:12px"><div><label for="pc-l">Pick up at</label><select id="pc-l">${UI.locOptions(st.loc, l => l.sellable)}</select></div><div><label for="pc-d">Pickup date</label><input id="pc-d" type="date" min="${U.today()}" value="${st.date}"></div></div>
        ${cartLines.some(l => !l.it.custom && SY.qty(l.it.id, st.loc) < l.q) ? `<div class="note small" style="margin-top:8px">Some items aren’t in stock at ${esc(SY.loc(st.loc).name)} yet — we’ll move or pour them before pickup.</div>` : ''}
        <div class="totals" style="margin-top:10px"><div><span>Subtotal</span><span>${U.money(total)}</span></div><div><span>Tax</span><span>${U.money(tax)}</span></div><div class="grand"><span>Pay at pickup</span><span>${U.money(total + tax)}</span></div></div>
        <button class="btn pri" style="width:100%;margin-top:10px;min-height:50px" data-place ${cartLines.length ? '' : 'disabled'}>Place pickup order</button></div></div>`
    : `<h2>My orders</h2>${UI.table([{h: 'Order', f: o => `<b>SO-${o.number}</b>`}, {h: 'Placed', f: o => U.fmtTime(o.createdAt)}, {h: 'Pickup', f: o => `${U.fmtShort(o.dueDate)} · ${esc(SY.loc(o.locId)?.name)}`}, {h: 'Items', f: o => o.lines.map(l => `${l.qty}× ${esc(SY.item(l.itemId)?.custom ? O.customName(l.blend) : SY.item(l.itemId)?.name)}`).join('<br>')}, {h: 'Total', n: 1, f: o => U.money(U.sum(o.lines, l => l.qty * l.price) * (1 + (+SY.settings().taxRate || 0)))},
        {h: 'Status', f: o => o.status === 'Order Placed' ? (o.lines.every(l => SY.item(l.itemId)?.custom || SY.qty(l.itemId, o.locId) >= l.qty - (l.fulfilled || 0)) ? UI.badge('Ready for pickup', 'ok') : UI.badge(o.partial ? 'Partly picked up · rest on the way' : 'Waiting on stock', 'warn')) : o.status === 'Fulfilled' ? UI.badge('Picked up', 'info') : UI.status(o.status)},
        {h: '', f: o => o.status === 'Order Placed' ? `<div class="row" style="flex-wrap:nowrap"><button class="btn sm pri" data-qr="${o.id}">Pickup code</button>${o.partial ? '' : `<button class="btn sm ghost danger" data-cxo="${o.id}">Cancel</button>`}</div>` : ''}], mine, {empty: 'No orders yet.'})}`}</div>`;
  if (soft) window.scrollTo(0, y);
  root.querySelector('[data-out]').onclick = () => { SY.session = null; U.store.del('session'); UI.render(); };
  root.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { st.tab = b.dataset.t; UI.render(); });
  root.querySelectorAll('[data-inc]').forEach(b => b.onclick = () => { st.cart[b.dataset.inc] = (st.cart[b.dataset.inc] || 0) + 1; st.done = null; UI.render(true); });
  root.querySelectorAll('[data-dec]').forEach(b => b.onclick = () => { st.cart[b.dataset.dec] = Math.max(0, (st.cart[b.dataset.dec] || 0) - 1); UI.render(true); });
  root.querySelectorAll('[data-qr]').forEach(b => b.onclick = () => { const o = S.salesOrders[b.dataset.qr];
    UI.modal({title: 'Your pickup code', body: `<div class="stack" style="text-align:center"><div style="background:#fff;border-radius:12px;padding:14px;display:inline-block;margin:0 auto;width:min(280px,100%)">${UI.qr(o.id, 7)}</div>
      <div><b style="font-size:22px">SO-${o.number}</b><div class="muted">Show this at ${esc(SY.loc(o.locId).name)}. The cashier scans it to hand over your order.</div></div>
      <div class="small">${o.lines.map(l => `${l.qty}× ${esc(SY.item(l.itemId)?.custom ? O.customName(l.blend) : SY.item(l.itemId)?.name)}`).join(' · ')}</div></div>`}); });
  root.querySelectorAll('[data-cxo]').forEach(b => b.onclick = async () => { if (await UI.confirm('Cancel this order?', 'Your pickup order will be cancelled. You can always place a new one.', 'Cancel order')) UI.run(b, () => O.setSOStatus(b.dataset.cxo, 'Cancelled'), 'Order cancelled'); });
  root.querySelectorAll('[data-blend]').forEach(b => b.onclick = () => UI.blendPicker(bl => { const k = b.dataset.blend + '|' + bl.join('+'); st.cart[k] = (st.cart[k] || 0) + 1; st.done = null; UI.render(true); }));
  root.querySelectorAll('[data-rmk]').forEach(b => b.onclick = () => { delete st.cart[b.dataset.rmk]; UI.render(true); });
  root.querySelector('#pc-l') && (root.querySelector('#pc-l').onchange = e => { st.loc = e.target.value; UI.render(true); });
  root.querySelector('#pc-d') && (root.querySelector('#pc-d').onchange = e => { st.date = e.target.value; });
  root.querySelector('[data-place]') && (root.querySelector('[data-place]').onclick = e => UI.run(e.currentTarget, async () => {
    const r = await O.createSO({customerId: me.id, locId: st.loc, dueDate: st.date, channel: 'Online pickup', lines: cartLines.map(l => ({itemId: l.it.id, qty: l.q, ...(l.blend ? {blend: l.blend} : {})}))});
    st.cart = {}; st.done = r.number; UI.render(true);
  }, 'Order placed!'));
}};
}
