/* Smell Yeah! ERP — Dashboard, Point of Sale, Sales Orders, Returns & Exchanges */
{
const SY = window.SY, U = SY.U, S = SY.state, UI = SY.UI, C = SY.C, O = SY.O, esc = U.esc;

/* ================= DASHBOARD ================= */
UI.register('dashboard', {title: 'Dashboard', sub: 'Live snapshot of Smell Yeah! — every number is computed from stored transactions', icon: 'dash',
  render() {
    const t = U.today(), d30 = U.addDays(t, -29), p30a = U.addDays(t, -59), p30b = U.addDays(t, -30);
    const today = C.pnl(t, t), m = C.pnl(d30, t), prev = C.pnl(p30a, p30b);
    const val = C.valuation(), tv = C.turnover(90), low = C.lowStock(), mrp = C.mrp();
    const chg = prev.netSales ? (m.netSales - prev.netSales) / prev.netSales : 0;
    const openSO = Object.values(S.salesOrders).filter(o => o.status === 'Order Placed');
    const lateWO = Object.values(S.productionOrders).filter(w => w.status !== 'Completed' && w.status !== 'Cancelled' && w.dueDate < t);
    const latePO = Object.values(S.purchaseOrders).filter(p => p.status === 'Order Sent' && p.expectedDate < t);
    const bills = Object.values(S.suppliers).flatMap(s => C.scorecard(s.id)?.bills || []).filter(b => b.daysLeft <= 7);
    const exp = mrp.rows.filter(r => r.status === 'Expedite' || r.status === 'Order now');
    const actions = [
      ...exp.map(r => [`MRP: order ${UI.qtyFmt(r.totalPlanned, r.it)} of ${esc(r.it.name)} by ${U.fmtShort(r.firstOrder.orderBy)}`, r.status === 'Expedite' ? 'bad' : 'warn', 'mrp']),
      ...low.slice(0, 5).map(p => [`Below reorder point: ${esc(p.it.name)} (position ${U.num(p.ip, 1)} vs ROP ${U.num(p.rop, 1)})`, 'warn', 'replenish']),
      ...latePO.map(p => [`PO-${p.number} from ${esc(S.suppliers[p.supplierId]?.name)} is late (expected ${U.fmtShort(p.expectedDate)})`, 'bad', 'purchasing']),
      ...lateWO.map(w => [`WO-${w.number} ${esc(SY.item(w.itemId)?.name)} past due`, 'bad', 'production']),
      ...bills.map(b => [`Pay ${esc(S.suppliers[b.po.supplierId]?.name)} ${U.money(b.amt)} — due ${U.fmtShort(b.due)}`, b.overdue ? 'bad' : 'info', 'suppliers']),
    ];
    const feed = Object.values(S.moves).sort((a, b) => (a.at > b.at ? -1 : 1)).slice(0, 14);
    return `<div class="grid g4">
      ${UI.kpi('Net sales today', U.money(today.netSales), `${U.num(today.units)} units · ${Object.values(S.sales).filter(s => s.at?.startsWith(t)).length} transactions`, 'accent')}
      ${UI.kpi('Net sales, last 30 days', U.money(m.netSales, 0), `<span style="color:var(${chg >= 0 ? '--ok' : '--bad'})">${chg >= 0 ? '▲' : '▼'} ${U.pct(Math.abs(chg))}</span> vs prior 30 days`)}
      ${UI.kpi('Gross margin, 30 days', U.pct(m.gm), `Gross profit ${U.money(m.gp, 0)}`)}
      ${UI.kpi('Inventory value', U.money(val.total, 0), `Turnover ${tv.turns.toFixed(1)}× / yr · ${Math.round(tv.dio)} days on hand`)}
    </div>
    <div class="grid g-side" style="margin-top:14px">
      <div class="card"><div class="card-h"><h2>Weekly sales</h2><span class="muted small">Last 26 weeks · net sales and gross profit</span></div><div class="fig"><canvas id="ch-week"></canvas></div></div>
      <div class="card"><div class="card-h"><h2>Needs attention</h2><span class="badge b-ember">${actions.length}</span></div>
        <div class="feed">${actions.length ? actions.slice(0, 12).map(([txt, k, go]) => `<div><span class="badge b-${k}" style="flex:none">●</span><a href="#${go}" style="color:inherit;text-decoration:none">${txt}</a></div>`).join('') : '<div class="empty">All clear.</div>'}</div></div>
    </div>
    <div class="grid g3" style="margin-top:14px">
      <div class="card"><div class="card-h"><h2>Top sellers · 30 days</h2></div><div class="fig sm"><canvas id="ch-top"></canvas></div></div>
      <div class="card"><div class="card-h"><h2>Pipeline</h2></div><div class="stack">
        <div class="row between"><span>Open sales orders</span><b>${openSO.length} · ${U.money(U.sum(openSO, o => U.sum(o.lines, l => l.qty * l.price)), 0)}</b></div>
        <div class="row between"><span>Open purchase orders</span><b>${Object.values(S.purchaseOrders).filter(p => p.status === 'Order Sent').length}</b></div>
        <div class="row between"><span>Production in progress</span><b>${Object.values(S.productionOrders).filter(w => w.status === 'In Progress').length} orders</b></div>
        <div class="row between"><span>Items below reorder point</span><b>${low.length}</b></div>
        <div class="row between"><span>Inventory accuracy (cycle counts, 90 days)</span><b><a href="#inventory" style="color:inherit">${(a => a.accuracy == null ? '—' : U.pct(a.accuracy))(C.countAccuracy(90))}</a></b></div>
        <div class="row between"><span>Backordered items</span><b>${SY.itemsList().filter(i => C.availability(i.id).back > 0).length}</b></div>
        <div class="row between"><span>Owed to suppliers</span><b>${U.money(U.sum(Object.values(S.suppliers), s => C.scorecard(s.id)?.owed || 0), 0)}</b></div></div></div>
      <div class="card"><div class="card-h"><h2>Live activity</h2><span class="muted small">All users</span></div>
        <div class="feed">${feed.length ? feed.map(mv => `<div><b>${esc(mv.by)}</b> ${moveText(mv)}<time>${U.fmtTime(mv.at)}</time></div>`).join('') : '<div class="empty">No activity yet — ring up a sale and it shows here on every screen.</div>'}</div></div>
    </div>`;
  },
  after() {
    const t = U.today(), r = C.salesReport(U.addDays(U.weekStart(t), -7 * 25), t);
    UI.chart('ch-week', {type: 'bar', data: {labels: r.weeks.map(w => U.fmtShort(w.w)), datasets: [
      {label: 'Net sales', data: r.weeks.map(w => U.r2(w.rev)), backgroundColor: UI.col.ember, borderRadius: 4},
      {label: 'Gross profit', data: r.weeks.map(w => U.r2(w.rev - w.cogs)), backgroundColor: UI.col.espresso, borderRadius: 4}]},
      options: {scales: {y: {ticks: {callback: v => '$' + (v >= 1000 ? v / 1000 + 'k' : v)}}, x: {ticks: {maxRotation: 0, autoSkip: true, maxTicksLimit: 9}}}}});
    const top = C.salesReport(U.addDays(t, -29), t).top.filter(x => x.it.type === 'finished').slice(0, 6);
    UI.chart('ch-top', {type: 'bar', data: {labels: top.map(x => x.it.name), datasets: [{label: 'Units', data: top.map(x => x.q), backgroundColor: top.map(x => UI.scentColor(x.it)), borderRadius: 4}]},
      options: {indexAxis: 'y', plugins: {legend: {display: false}}}});
  }});

const moveText = mv => {
  const it = SY.item(mv.itemId), q = UI.qtyFmt(Math.abs(mv.delta), it), loc = SY.loc(mv.locId)?.short || mv.locId;
  return ({sale: `sold ${q} ${esc(it?.name)} at ${loc}`, return: `returned ${q} ${esc(it?.name)} → ${loc}`, 'return-scrap': `scrapped returned ${esc(it?.name)}`, exchange: `exchanged out ${q} ${esc(it?.name)}`,
    transfer: `${mv.delta > 0 ? 'moved in' : 'moved out'} ${q} ${esc(it?.name)} at ${loc}`, adjust: `adjusted ${esc(it?.name)} ${mv.delta > 0 ? '+' : '−'}${q} at ${loc} (${esc(mv.reason)})`,
    receipt: `received ${q} ${esc(it?.name)} into ${loc} (${mv.ref})`, issue: `issued ${q} ${esc(it?.name)} to ${mv.ref}`, produce: `completed ${q} ${esc(it?.name)} (${mv.ref})`}[mv.type] || `${mv.type} ${esc(it?.name)}`);
};
UI.moveText = moveText;

/* ================= POINT OF SALE ================= */
const pos = () => UI.vs('pos', {cart: [], loc: 'STR', cust: '', promo: '', rewards: 0, pay: 'Card', q: '', cat: 'all'});
const addToCart = (it, n = 1, blend = null, parts = null) => {
  const st = pos();
  if (!['finished', 'resale', 'kit'].includes(it.type)) { UI.toast(`${it.name} is a raw material — not sold at the register.`, 'bad'); return; }
  if (it.type === 'kit') {
    if (!parts) { UI.kitPicker(it, st.loc, p => addToCart(it, n, null, p)); return; }
    const key = it.id + ':' + parts.map(p => p.itemId + 'x' + p.qty).join('+');
    const l = st.cart.find(x => x.parts && (x.itemId + ':' + x.parts.map(p => p.itemId + 'x' + p.qty).join('+')) === key);
    const have = SY.lineAvail({itemId: it.id, parts}, st.loc), inCart = l ? l.qty : 0;
    if (inCart + n > have) { UI.toast(`Only enough parts for ${have} of that ${it.name} at ${SY.loc(st.loc).short}.`, 'bad'); return; }
    if (l) l.qty += n; else st.cart.push({itemId: it.id, qty: n, price: it.price, discPct: 0, parts});
    UI.render(true); return;
  }
  if (it.custom && !blend) { UI.blendPicker(b => addToCart(it, n, b)); return; }
  const key = it.id + (blend ? ':' + blend.join('+') : '');
  const l = st.cart.find(x => (x.itemId + (x.blend ? ':' + x.blend.join('+') : '')) === key);
  if (it.custom) { if (l) l.qty += n; else st.cart.push({itemId: it.id, qty: n, price: it.price, discPct: 0, blend}); UI.render(true); return; }
  const have = SY.qty(it.id, st.loc), inCart = l ? l.qty : 0;
  if (inCart + n > have) { UI.backorderDialog(it, inCart + n - have, st.loc); return; }
  if (l) l.qty += n; else st.cart.push({itemId: it.id, qty: n, price: it.price, discPct: 0});
  UI.render(true);
};
/* Out of stock at the register: pull from another location, or backorder it with a promised date */
UI.backorderDialog = (it, short, locId) => {
  const st = pos();
  const a = C.availability(it.id);
  const others = SY.locList().filter(l => l.id !== locId && SY.qty(it.id, l.id) > 0);
  const eta = a.eta || U.addDays(U.today(), C.leadTime(it) + (it.type === 'finished' ? 0 : 0));
  const m = UI.modal({title: `${esc(it.name)} is out of stock here`, body: `<div class="stack">
    <div class="row">${UI.thumb(it, 'thumb lg')}<div><b>${esc(SY.loc(locId).name)} has ${SY.qty(it.id, locId)}</b><div class="muted small">Need ${short} more for this sale.</div>
      <div style="margin-top:6px">Estimated available: <b>${U.fmtDate(eta)}</b><div class="small muted">${esc(a.source || (it.type === 'finished' ? 'Production lead time' : 'Supplier lead time'))}</div></div></div></div>
    ${others.length ? `<div class="note">${others.map(l => `<b>${SY.qty(it.id, l.id)}</b> at ${esc(l.name)}`).join(' · ')} — move some here now and keep selling.
      <div class="row" style="margin-top:8px">${others.map(l => `<button class="btn sm pri" data-pull="${l.id}">Transfer ${Math.min(SY.qty(it.id, l.id), Math.max(short, 6))} from ${esc(l.short)}</button>`).join('')}</div></div>` : ''}
    <h3 style="margin:6px 0 0">Or backorder it for the customer</h3>
    <div class="fields"><div><label for="bo-c">Customer</label><select id="bo-c"><option value="">Choose…</option>${Object.values(S.customers).sort((x, y) => x.name.localeCompare(y.name)).map(c => `<option value="${c.id}" ${c.id === st.cust ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}<option value="_new">+ New customer…</option></select></div>
      <div><label for="bo-q">Quantity</label><input id="bo-q" type="number" min="1" value="${short}"></div><div><label for="bo-d">Promise date</label><input id="bo-d" type="date" value="${eta}"></div></div>
    <div class="fields" data-new hidden><div><label for="bo-n">Name</label><input id="bo-n"></div><div><label for="bo-e">Email</label><input id="bo-e" type="email"></div><div><label for="bo-p">Phone</label><input id="bo-p"></div></div></div>`,
    foot: `<button class="btn" data-x>Cancel</button><button class="btn pri" data-bo>Create backorder</button>`});
  m.$('#bo-c').onchange = e => m.$('[data-new]').hidden = e.target.value !== '_new';
  m.$('[data-x]').onclick = m.close;
  m.$$('[data-pull]').forEach(b => b.onclick = e => UI.run(e.currentTarget, async () => {
    const from = b.dataset.pull, q = Math.min(SY.qty(it.id, from), Math.max(short, 6));
    const r = await O.transferDoc({from, to: locId, lines: [{itemId: it.id, qty: q}], note: 'Pulled to register for a sale'}); m.close(); addToCart(it, short); return r;
  }, r => `${r.id}: moved ${r.lines[0].qty} to ${SY.loc(locId).short} — added to cart`));
  m.$('[data-bo]').onclick = e => UI.run(e.currentTarget, async () => {
    let cid = m.$('#bo-c').value;
    if (cid === '_new') { const name = m.$('#bo-n').value.trim(); if (!name) throw Object.assign(new Error('Enter the new customer’s name.'), {user: true});
      cid = 'CUS-' + (100 + Object.keys(S.customers).length + 1); await SY.set('customers', cid, {id: cid, name, email: m.$('#bo-e').value.trim().toLowerCase(), phone: m.$('#bo-p').value, city: 'Provo', pin: String(1000 + Math.floor(Math.random() * 9000)), since: U.today()}); }
    const r = await O.backorder({itemId: it.id, qty: +m.$('#bo-q').value, customerId: cid, locId, eta: m.$('#bo-d').value});
    m.close(); backorderSlip(r); return r;
  }, r => `Backorder SO-${r.number} created`);
};
const backorderSlip = o => {
  const c = S.customers[o.customerId], l = o.lines[0], it = SY.item(l.itemId);
  const html = `<div class="receipt"><div class="c"><b style="font-size:16px">SMELL YEAH! CANDLES</b><br>BACKORDER CONFIRMATION<br>${U.fmtTime(o.createdAt)}</div><hr>
    <div class="r"><span>Order SO-${o.number}</span><span>${esc(SY.who())}</span></div><div>Customer: ${esc(c?.name || '')}</div><hr>
    <div class="r"><span>${l.qty} × ${esc(it.name)}</span><span>${U.money(l.qty * l.price)}</span></div><hr>
    <div class="r" style="font-weight:700"><span>Ready for pickup by</span><span>${U.fmtDate(o.dueDate)}</span></div><div>Pickup at ${esc(SY.loc(o.locId).name)} · pay at pickup</div><hr><div class="c">We’ll have it poured and waiting.</div></div>`;
  const m = UI.modal({title: 'Backorder created', body: html, foot: `<button class="btn" data-p>Print</button><a class="btn pri" href="#orders">View in Sales Orders</a>`});
  m.$('[data-p]').onclick = () => UI.print(html, 'Backorder confirmation');
  m.$('a').onclick = () => m.close();
};

/* Customizable: pick two of the ten scents to blend */
UI.blendPicker = (onPick, title = 'Build your blend') => {
  const sc = O.scents();
  const m = UI.modal({title, body: `<p class="muted" style="margin-top:0">Pick two scents. We pour the candle to order at the Pour Studio, half and half.</p>
    <div class="fields"><div><label for="bl-a">Scent 1</label><select id="bl-a">${sc.map((s, i) => `<option value="${s.id}" ${i === 0 ? 'selected' : ''}>${esc(s.name)} — ${esc(s.scent)}</option>`).join('')}</select></div>
    <div><label for="bl-b">Scent 2</label><select id="bl-b">${sc.map((s, i) => `<option value="${s.id}" ${i === 1 ? 'selected' : ''}>${esc(s.name)} — ${esc(s.scent)}</option>`).join('')}</select></div></div><div data-msg class="small" style="margin-top:8px"></div>`,
    foot: `<button class="btn" data-x>Cancel</button><button class="btn pri" data-ok>Add custom candle</button>`});
  m.$('[data-x]').onclick = m.close;
  m.$('[data-ok]').onclick = () => { const a = m.$('#bl-a').value, b = m.$('#bl-b').value; if (a === b) { m.$('[data-msg]').innerHTML = UI.badge('Pick two different scents', 'bad'); return; } m.close(); onPick([a, b]); };
};
UI.kitPicker = (kit, locId, onPick) => {
  const slots = kit.kit.filter(x => !x.itemId), fixed = kit.kit.filter(x => x.itemId);
  const nPick = U.sum(slots, x => x.qty || 1), cands = SY.itemsList(i => i.type === 'finished' && !i.custom);
  const value = U.sum(fixed, f => (f.qty || 1) * SY.item(f.itemId).price) + nPick * (cands[0]?.price || 24);
  const m = UI.modal({title: kit.name, body: `<p class="muted" style="margin-top:0">${esc(kit.desc || '')}</p>
    <div class="note small">Separately ${U.money(value)} → bundle <b>${U.money(kit.price)}</b> · save ${U.money(value - kit.price)}</div>
    ${fixed.length ? `<div class="small" style="margin:10px 0 4px"><b>Always included:</b> ${fixed.map(f => `${f.qty || 1}× ${esc(SY.item(f.itemId).name)}`).join(', ')}</div>` : ''}
    <div class="fields">${Array.from({length: nPick}, (_, i) => `<div><label for="kp-${i}">Candle ${nPick > 1 ? i + 1 : ''}</label><select id="kp-${i}">${cands.map((c, j) => `<option value="${c.id}" ${j === i % cands.length ? 'selected' : ''}>${esc(c.name)} — ${esc(c.scent)}${locId ? ` (${SY.qty(c.id, locId)} here)` : ''}</option>`).join('')}</select></div>`).join('')}</div>
    <div data-msg class="small" style="margin-top:8px"></div>`, foot: `<button class="btn" data-x>Cancel</button><button class="btn pri" data-ok>Add ${esc(kit.name)}</button>`});
  m.$('[data-x]').onclick = m.close;
  m.$('[data-ok]').onclick = () => { const picks = Array.from({length: nPick}, (_, i) => m.$('#kp-' + i).value), parts = O.kitParts(kit.id, picks);
    if (locId) { const short = parts.filter(p => SY.qty(p.itemId, locId) < p.qty); if (short.length) { m.$('[data-msg]').innerHTML = UI.badge('Not enough at ' + SY.loc(locId).short + ': ' + short.map(p => SY.item(p.itemId).name).join(', '), 'bad'); return; } }
    m.close(); onPick(parts); };
};
const cartTotals = () => {
  const st = pos(), rate = +SY.settings().taxRate || 0;
  const d = O.discounts(st.cart, {promo: O.promoPct(st.promo) ? st.promo : '', rewards: st.cust ? st.rewards : 0});
  const tax = (d.sub - d.disc) * rate;
  return {...d, tax, total: d.sub - d.disc + tax, rate};
};
UI.register('pos', {title: 'Point of Sale', sub: 'Scan or tap items · completing a sale reduces stock and records revenue & cost', icon: 'pos', nav: 'Point of Sale',
  onScan: it => { UI.go('pos'); addToCart(it); },
  render() {
    const st = pos(), t = cartTotals();
    const sellables = SY.itemsList(i => i.type === 'finished' || i.type === 'resale' || i.type === 'kit')
      .filter(i => st.cat === 'all' || (st.cat === 'candles' ? i.type === 'finished' : st.cat === 'kits' ? i.type === 'kit' : i.type === 'resale'))
      .filter(i => !st.q || (i.name + i.sku + i.barcode).toLowerCase().includes(st.q.toLowerCase()));
    return `<div class="pos">
      <div class="stack">
        <div class="row"><input id="pos-q" placeholder="Search items or type a barcode…" value="${esc(st.q)}" style="flex:1;min-width:200px">
          <button class="btn scanbtn" data-scanpos>${UI.icon('scan')} Scan to add</button></div>
        <div class="seg">${[['all', 'All'], ['candles', 'Candles'], ['kits', 'Bundles'], ['acc', 'Accessories']].map(([k, l]) => `<button data-cat="${k}" class="${st.cat === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        <div class="tiles">${sellables.map(i => { const q = SY.qty(i.id, st.loc); return `<button class="tile ${q <= 0 && !i.custom && i.type !== 'kit' ? 'out' : ''}" data-add="${i.id}">
          ${UI.thumb(i)}<b>${esc(i.name)}</b><span class="q">${i.type === 'kit' ? esc(i.tagline || 'Bundle') : i.custom ? 'Poured to order · pick 2 scents' : esc(i.scent ? i.scent + ' · ' : '') + q + ' at ' + SY.loc(st.loc)?.short}</span><span class="p">${U.money(i.price)}</span></button>`; }).join('') || '<div class="empty">No items match.</div>'}</div>
      </div>
      <div class="card" style="position:sticky;top:90px">
        <div class="fields" style="margin-bottom:6px">
          <div><label for="pos-loc">Register location</label><select id="pos-loc">${UI.locOptions(st.loc, l => l.sellable)}</select></div>
          <div><label for="pos-cust">Customer</label><select id="pos-cust">${UI.custOptions(st.cust)}</select></div></div>
        <div>${st.cart.length ? st.cart.map((l, i) => { const it = SY.item(l.itemId); return `<div class="cart-line"><div><b>${esc(O.lineName(l))}</b><div class="small muted">${U.money(l.price)} ea</div></div>
          <div class="qty"><button data-dec="${i}" aria-label="Less">−</button><span>${l.qty}</span><button data-inc="${i}" aria-label="More">+</button></div>
          <b class="nowrap">${U.money(l.qty * l.price)}</b></div>`; }).join('') : '<div class="empty">Scan or tap an item to start a sale.</div>'}</div>
        ${UI.promoBox('pos', st.promo)}
        ${st.cust ? UI.rewardsBox(st.cust, st.rewards, 'pos', t.sub - t.promoOff) : ''}
        <div class="totals"><div><span>Subtotal</span><span>${U.money(t.sub)}</span></div>${t.promoOff ? `<div><span>Promo ${esc(st.promo.toUpperCase())} (${t.pct}% off)</span><span>−${U.money(t.promoOff)}</span></div>` : ''}${t.rewardOff ? `<div><span>Rewards (${st.rewards * O.REWARD.per} pts)</span><span>−${U.money(t.rewardOff)}</span></div>` : ''}
          <div><span>Sales tax (${U.pct(t.rate, 2)})</span><span>${U.money(t.tax)}</span></div><div class="grand"><span>Total</span><span>${U.money(t.total)}</span></div></div>
        <div class="row" style="margin-top:12px"><div class="seg">${['Card', 'Cash'].map(p => `<button data-pay="${p}" class="${st.pay === p ? 'on' : ''}">${p}</button>`).join('')}</div>
          <button class="btn ghost sm" data-clear ${st.cart.length ? '' : 'disabled'}>Clear</button>
          <button class="btn pri" style="flex:1" data-checkout ${st.cart.length ? '' : 'disabled'}>Complete sale · ${U.money(t.total)}</button></div>
      </div></div>`;
  },
  after(el) {
    const st = pos();
    const q = el.querySelector('#pos-q');
    q.oninput = U.debounce(() => { st.q = q.value; const hit = SY.byBarcode(q.value); if (hit && /^\d{8,}$/.test(q.value)) { st.q = ''; addToCart(hit); } else { UI.pending = false; UI.render(true); el.querySelector('#pos-q').focus(); const v = el.querySelector('#pos-q'); v.setSelectionRange(v.value.length, v.value.length); } }, 250);
    el.querySelector('[data-scanpos]').onclick = () => UI.scan({title: 'Scan to add', keepOpen: true, hint: 'Keep scanning — each item is added to the cart. Close when done.', onCode: it => addToCart(it)});
    el.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { st.cat = b.dataset.cat; UI.render(true); });
    el.querySelectorAll('[data-add]').forEach(b => b.onclick = () => addToCart(SY.item(b.dataset.add)));
    el.querySelectorAll('[data-inc]').forEach(b => b.onclick = () => { const l = st.cart[b.dataset.inc]; addToCart(SY.item(l.itemId), 1, l.blend || null, l.parts || null); });
    el.querySelectorAll('[data-dec]').forEach(b => b.onclick = () => { const l = st.cart[b.dataset.dec]; l.qty--; if (l.qty <= 0) st.cart.splice(b.dataset.dec, 1); UI.render(true); });
    UI.promoWire(el, 'pos', v => { st.promo = v; UI.pending = false; UI.render(true); });
    UI.rewardsWire(el, 'pos', n => { st.rewards = n; UI.pending = false; UI.render(true); });
    el.querySelector('#pos-loc').onchange = e => { st.loc = e.target.value; st.cart = []; UI.pending = false; UI.render(true); };
    el.querySelector('#pos-cust').onchange = e => { st.cust = e.target.value; st.rewards = 0; UI.pending = false; UI.render(true); };
    el.querySelectorAll('[data-pay]').forEach(b => b.onclick = () => { st.pay = b.dataset.pay; UI.render(true); });
    el.querySelector('[data-clear]').onclick = () => { st.cart = []; UI.render(true); };
    el.querySelector('[data-checkout]').onclick = e => UI.run(e.currentTarget, async () => {
      const r = await O.sale({lines: st.cart, locId: st.loc, customerId: st.cust || null, promo: O.promoPct(st.promo) ? st.promo : '', rewards: st.cust ? st.rewards : 0, payment: st.pay});
      st.cart = []; st.promo = ''; st.rewards = 0; UI.render(true); UI.receipt(r);
    });
  }});

/* plain-text receipt for texting / emailing */
UI.receiptText = r => {
  const cust = r.customerId ? S.customers[r.customerId] : null, L = SY.loc(r.locId) || {};
  const lines = [`SMELL YEAH! CANDLES`, `${L.name || ''}${L.address ? ' · ' + L.address : ''}`, U.fmtTime(r.at), '',
    `${r.type === 'sale' ? 'Receipt' : r.type === 'exchange' ? 'Exchange' : 'Return'} #${r.number}${cust ? ' · ' + cust.name : ''}`, ''];
  r.lines.forEach(l => lines.push(`${l.qty} × ${l.name}  ${U.money(l.revenue)}`));
  lines.push('', `Subtotal  ${U.money(r.subtotal)}`);
  if (r.discount) lines.push(`Discount${r.promo ? ' (' + r.promo + ')' : ''}${r.rewardOff ? ' (rewards)' : ''}  −${U.money(r.discount)}`);
  lines.push(`Tax  ${U.money(r.tax)}`, `${r.total < 0 ? 'REFUND' : 'TOTAL'}  ${U.money(Math.abs(r.total))}  (${r.payment})`);
  if (cust && !cust.guest && r.type === 'sale') { const pt = O.points(cust.id); lines.push('', `★ Rewards: +${Math.max(0, Math.floor(r.subtotal - r.discount))} pts · balance ${pt.balance} pts`); }
  lines.push('', r.total < 0 ? 'Sorry it wasn’t a match — we made it right. Come smell us again.' : 'Thanks for lighting one up 🔥 Smell you later.');
  return lines.join('\n');
};
const sendLog = r => (S.sales[r.id]?.receiptSent || r.receiptSent || []).map(x => `<div class="small muted">✓ ${x.via === 'sms' ? 'Texted' : 'Emailed'} to ${esc(x.to)} · ${U.fmtTime(x.at)}</div>`).join('');
UI.sendReceipt = async (r, via, to) => {
  to = String(to || '').trim();
  if (via === 'sms' && to.replace(/\D/g, '').length < 10) throw Object.assign(new Error('Enter a 10-digit phone number.'), {user: true});
  if (via === 'email' && !/^\S+@\S+\.\S+$/.test(to)) throw Object.assign(new Error('Enter a valid email address.'), {user: true});
  const body = UI.receiptText(r), subj = `Your Smell Yeah! receipt #${r.number}`;
  const href = via === 'sms' ? `sms:${to.replace(/[^\d+]/g, '')}${/iPhone|iPad|Mac/.test(navigator.userAgent) ? '&' : '?'}body=${encodeURIComponent(body)}` : `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(body)}`;
  const a = document.createElement('a'); a.href = href; a.target = '_blank'; a.rel = 'noopener'; document.body.append(a); a.click(); a.remove();
  const cust = r.customerId ? S.customers[r.customerId] : null;
  if (cust && !cust.guest) { if (via === 'sms' && !cust.phone) await SY.update('customers', r.customerId, {phone: to}); if (via === 'email' && !cust.email) await SY.update('customers', r.customerId, {email: to}); }
  if (r.id && S.sales[r.id]) await SY.update('sales', r.id, {receiptSent: [...(S.sales[r.id].receiptSent || []), {via, to, at: U.now(), by: SY.who?.() || 'Customer'}]});
};
UI.receipt = r => {
  const cust = r.customerId ? S.customers[r.customerId] : null;
  UI.modal({title: (r.type === 'sale' ? 'Sale complete' : r.type === 'exchange' ? 'Exchange complete' : 'Return complete'), body: `<div class="receipt">
    <div class="c"><b style="font-size:16px">SMELL YEAH! CANDLES</b><br>${esc(SY.loc(r.locId)?.name)}<br>${esc(SY.loc(r.locId)?.address || 'Provo, UT')}<br>${U.fmtTime(r.at)}</div><hr>
    <div class="r"><span>${r.type.toUpperCase()} #${r.number}</span><span>${esc(r.staff)}</span></div>${cust ? `<div>Customer: ${esc(cust.name)}</div>` : ''}<hr>
    ${r.lines.map(l => `<div>${esc(l.name)}</div><div class="r"><span>&nbsp;&nbsp;${l.qty} × ${U.money(l.price)}${l.discount ? ` (−${U.money(l.discount)})` : ''}</span><span>${U.money(l.revenue)}</span></div>${l.reason ? `<div>&nbsp;&nbsp;Reason: ${esc(l.reason)}</div>` : ''}`).join('')}<hr>
    <div class="r"><span>Subtotal</span><span>${U.money(r.subtotal)}</span></div>${r.discount ? `<div class="r"><span>Discount${r.promo ? ' · ' + esc(r.promo) : ''}${r.rewardOff ? ' · rewards' : ''}</span><span>−${U.money(r.discount)}</span></div>` : ''}
    <div class="r"><span>Tax ${U.pct(+SY.settings().taxRate, 2)}</span><span>${U.money(r.tax)}</span></div>
    <div class="r" style="font-weight:700;font-size:15px"><span>${r.total < 0 ? 'REFUND' : 'TOTAL'}</span><span>${U.money(Math.abs(r.total))}</span></div>
    <div class="r"><span>Paid by</span><span>${esc(r.payment)}</span></div>${cust && !cust.guest && r.type === 'sale' ? (pt => `<hr><div class="r"><span>Points earned</span><span>+${Math.max(0, Math.floor(r.subtotal - r.discount))}</span></div>${r.pointsRedeemed ? `<div class="r"><span>Points used</span><span>−${r.pointsRedeemed}</span></div>` : ''}<div class="r"><span>Rewards balance</span><span>${pt.balance} pts</span></div>`)(O.points(cust.id)) : ''}<hr><div class="c">${r.total < 0 ? 'Sorry it wasn’t a match — we made it right.' : 'Thanks for lighting one up 🔥 Smell you later.'}<br>Returns within 30 days with receipt.</div>${r.id ? `<div class="c" style="margin-top:8px">${UI.barcodeSVG(r.id, {height: 40, fontSize: 12, width: 1.6})}</div>` : ''}</div>`,
    foot: `<button class="btn" data-copy>Copy</button><button class="btn" data-print>Print</button>`, onMount: m => {
      m.$('[data-copy]').onclick = () => navigator.clipboard?.writeText(UI.receiptText(r)).then(() => UI.toast('Copied'), () => {}); m.$('[data-print]').onclick = () => UI.print(m.$('.receipt').outerHTML, 'Receipt');
      const box = document.createElement('div'); box.className = 'sendrc';
      box.innerHTML = `<b>Send the receipt</b><div class="row" style="flex-wrap:nowrap;margin-top:6px"><input id="rc-ph" type="tel" placeholder="Phone number" value="${esc(cust?.phone || '')}" style="flex:1"><button class="btn sm pri" data-sms>💬 Text</button></div>
        <div class="row" style="flex-wrap:nowrap;margin-top:6px"><input id="rc-em" type="email" placeholder="Email address" value="${esc(cust?.email || '')}" style="flex:1"><button class="btn sm pri" data-mail>✉️ Email</button></div><div data-log style="margin-top:4px">${sendLog(r)}</div>`;
      m.$('.receipt').before(box);
      const go = (via, el) => e => UI.run(e.currentTarget, async () => { await UI.sendReceipt(r, via, m.$(el).value); m.$('[data-log]').innerHTML = sendLog({...r, receiptSent: S.sales[r.id]?.receiptSent}); }, via === 'sms' ? 'Opening Messages…' : 'Opening Mail…');
      m.$('[data-sms]').onclick = go('sms', '#rc-ph'); m.$('[data-mail]').onclick = go('email', '#rc-em');
    }});
};

/* ================= SALES ORDERS ================= */
const soState = () => UI.vs('so', {f: 'open'});
UI.register('orders', {title: 'Sales Orders', sub: 'Order Placed → Fulfilled → Closed (or Cancelled) · confirmed orders drive MRP', icon: 'orders',
  render() {
    const st = soState();
    const all = Object.values(S.salesOrders).sort((a, b) => b.number - a.number);
    const rows = all.filter(o => st.f === 'all' || (st.f === 'open' ? o.status === 'Order Placed' : st.f === 'done' ? ['Fulfilled', 'Closed'].includes(o.status) : o.status === 'Cancelled'));
    return `<div class="toolbar"><div class="seg">${[['open', 'Open'], ['done', 'Fulfilled / closed'], ['cx', 'Cancelled'], ['all', 'All']].map(([k, l]) => `<button data-f="${k}" class="${st.f === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <span style="flex:1"></span><button class="btn scanbtn" data-scanpick>${UI.icon('scan')} Scan pickup code</button><button class="btn pri" data-new>${UI.icon('plus')} New sales order</button></div>
      ${UI.table([{h: 'Order', f: o => `<b>SO-${o.number}</b>`}, {h: 'Customer', f: o => esc(S.customers[o.customerId]?.name || '—')}, {h: 'Channel', f: o => esc(o.channel)},
        {h: 'Location', f: o => esc(SY.loc(o.locId)?.short)}, {h: 'Due', f: o => `<span class="nowrap">${U.fmtShort(o.dueDate)}</span>`}, {h: 'Items', f: o => o.lines.map(l => `${l.qty}× ${esc(SY.item(l.itemId)?.custom ? O.customName(l.blend) : SY.item(l.itemId)?.name)}`).join('<br>')},
        {h: 'Value', n: 1, f: o => U.money(U.sum(o.lines, l => l.qty * l.price))}, {h: 'Stock check', f: o => o.status === 'Order Placed' ? stockBadge(o) : ''}, {h: 'Status', f: o => UI.status(o.status) + (o.partial ? ' ' + UI.badge('partial', 'warn') : '')}],
        rows, {click: 1, key: o => o.id, empty: 'No orders in this view.'})}`;
  },
  after(el) {
    el.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { soState().f = b.dataset.f; UI.render(true); });
    el.querySelector('[data-new]').onclick = () => soForm();
    el.querySelector('[data-scanpick]').onclick = () => UI.scan({title: 'Scan customer pickup code', hint: 'Scan the pickup barcode on the customer’s phone or the barcode on a pick list.', onRaw: UI.openDoc, onCode: it => UI.toast('That’s an item barcode — scan the order’s pickup code.', 'bad')});
    el.querySelectorAll('tr.click').forEach(tr => tr.onclick = () => soDetail(tr.dataset.k));
  }});
UI.soDetail = id => soDetail(id);
const soShort = o => o.lines.filter(l => !SY.item(l.itemId)?.custom).map(l => ({...l, need: l.qty - (l.fulfilled || 0), have: SY.lineAvail(l, o.locId)})).filter(l => l.need > l.have);
const stockBadge = o => { const s = soShort(o); return s.length ? UI.badge(`${s.length} short`, 'warn') : UI.badge('Ready to fulfill', 'ok'); };

const soForm = (pref = {}) => {
  const lines = pref.lines || [{itemId: '', qty: 1}];
  const m = UI.modal({title: 'New sales order', wide: true, body: `<div class="stack">
    <div class="fields"><div><label for="so-c">Customer</label><select id="so-c"><option value="">Choose…</option>${Object.values(S.customers).map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></div>
      <div><label for="so-l">Fulfill from</label><select id="so-l">${UI.locOptions('STR', l => l.sellable)}</select></div>
      <div><label for="so-d">Due date</label><input id="so-d" type="date" value="${U.addDays(U.today(), 7)}"></div></div>
    <div><label>Items</label><div data-lines class="stack"></div><button class="btn sm" data-add style="margin-top:8px">${UI.icon('plus')} Add line</button> <button class="btn sm scanbtn" data-scan>${UI.icon('scan')} Scan item</button></div>
    <div><label for="so-n">Notes</label><input id="so-n" placeholder="e.g. Groomsmen gifts"></div><div data-sum class="note"></div></div>`,
    foot: `<button class="btn" data-x>Cancel</button><button class="btn pri" data-save>Place order</button>`});
  const draw = () => {
    m.$('[data-lines]').innerHTML = lines.map((l, i) => `<div class="row"><select data-i="${i}" style="flex:3">${'<option value="">Item…</option>' + UI.itemOptions(it => it.type !== 'component', l.itemId)}</select>
      <input data-q="${i}" type="number" min="1" value="${l.qty}" style="flex:1;max-width:110px"><button class="btn sm ghost" data-rm="${i}" aria-label="Remove">✕</button></div>`).join('');
    m.$$('[data-i]').forEach(s => s.onchange = () => { lines[s.dataset.i].itemId = s.value; sum(); });
    m.$$('[data-q]').forEach(s => s.oninput = () => { lines[s.dataset.q].qty = +s.value; sum(); });
    m.$$('[data-rm]').forEach(b => b.onclick = () => { lines.splice(b.dataset.rm, 1); draw(); });
    sum();
  };
  const sum = () => {
    const loc = m.$('#so-l').value;
    const ok = lines.filter(l => l.itemId && l.qty > 0);
    m.$('[data-sum]').innerHTML = ok.length ? `Order value <b>${U.money(U.sum(ok, l => l.qty * SY.item(l.itemId).price))}</b> · ` + ok.map(l => { const a = C.availability(l.itemId), h = SY.qty(l.itemId, loc); return h >= l.qty ? `${esc(SY.item(l.itemId).name)}: in stock` : `${esc(SY.item(l.itemId).name)}: ${h} on hand, est. available ${U.fmtShort(a.eta || U.addDays(U.today(), C.leadTime(SY.item(l.itemId))))}`; }).join(' · ') : 'Add items to see value and availability.';
  };
  m.$('#so-l').onchange = sum;
  m.$('[data-add]').onclick = () => { lines.push({itemId: '', qty: 1}); draw(); };
  m.$('[data-scan]').onclick = () => UI.scan({onCode: it => { const e = lines.find(l => l.itemId === it.id); if (e) e.qty++; else { const blank = lines.find(l => !l.itemId); if (blank) blank.itemId = it.id; else lines.push({itemId: it.id, qty: 1}); } draw(); }});
  m.$('[data-x]').onclick = m.close;
  m.$('[data-save]').onclick = e => UI.run(e.currentTarget, async () => {
    const r = await O.createSO({customerId: m.$('#so-c').value, locId: m.$('#so-l').value, dueDate: m.$('#so-d').value, notes: m.$('#so-n').value, lines: lines.filter(l => l.itemId).map(l => ({itemId: l.itemId, qty: l.qty}))});
    m.close(); return r;
  }, r => `SO-${r.number} placed`);
  draw();
};

const soDetail = id => {
  const o = S.salesOrders[id]; if (!o) return;
  const short = soShort(o);
  const m = UI.modal({title: `SO-${o.number} · ${esc(S.customers[o.customerId]?.name || '')}`, wide: true, body: `<div class="stack">
    <div class="row">${UI.status(o.status)} ${UI.badge(o.channel)} <span class="muted small">Due ${U.fmtDate(o.dueDate)} · from ${esc(SY.loc(o.locId)?.name)} · created ${U.fmtTime(o.createdAt)} by ${esc(o.createdBy)}</span></div>
    ${o.notes ? `<div class="note">${esc(o.notes)}</div>` : ''}
    ${UI.table([{h: 'Item', f: l => esc(O.lineName(l)) + (l.parts ? `<div class="small muted">${l.parts.map(p => `${p.qty}× ${esc(SY.item(p.itemId)?.name)}`).join(' + ')}</div>` : '')}, {h: 'Qty', n: 1, f: l => l.qty}, {h: 'Price', n: 1, f: l => U.money(l.price)}, {h: 'Line', n: 1, f: l => U.money(l.qty * l.price)},
      {h: `On hand @ ${esc(SY.loc(o.locId)?.short)}`, n: 1, f: l => l.parts ? `${SY.lineAvail(l, o.locId)} kits` : SY.qty(l.itemId, o.locId)},
      {h: 'Availability', f: l => { if (o.status !== 'Order Placed') return `${l.fulfilled || 0} fulfilled`; if (SY.item(l.itemId)?.custom) return UI.badge('Poured to order', 'info'); const need = l.qty - (l.fulfilled || 0), h = SY.lineAvail(l, o.locId); if (l.parts) return h >= need ? UI.badge('Ready', 'ok') : UI.badge(`Short parts for ${need - h}`, 'warn'); if (h >= need) return UI.badge('Ready', 'ok'); const a = C.availability(l.itemId), elsewhere = C.sellableOnHand(l.itemId) - h; return `${UI.badge(`Backordered ${need - h}`, 'warn')}<div class="small muted">${elsewhere > 0 ? `${elsewhere} at other locations — transfer · ` : ''}est. ${U.fmtShort(a.eta || U.addDays(U.today(), C.leadTime(SY.item(l.itemId))))}${a.source ? ' via ' + esc(a.source) : ''}</div>`; }}], o.lines)}
    <div><h3>Status history</h3>${(o.history || []).map(h => `<div class="small">${UI.status(h.status)} ${U.fmtTime(h.at)} · ${esc(h.by)}</div>`).join('')}</div></div>`,
    foot: o.status === 'Order Placed' ? `<button class="btn danger" data-cx>Cancel order</button><button class="btn" data-pick>Print pick list</button>${short.filter(s => SY.item(s.itemId).bom).length ? '<button class="btn" data-make>Production orders for shortages</button>' : ''}${short.length && o.lines.some(l => SY.lineAvail(l, o.locId) > 0 && l.qty > (l.fulfilled || 0)) ? '<button class="btn" data-part>Ship what’s in stock</button>' : ''}<button class="btn pri" data-ful ${short.length ? 'disabled title="Not enough stock at this location"' : ''}>Fulfill order</button>`
      : o.status === 'Fulfilled' ? `<button class="btn pri" data-close>Close order</button>` : ''});
  m.$('[data-cx]') && (m.$('[data-cx]').onclick = async e => { if (await UI.confirm('Cancel order?', `SO-${o.number} will be cancelled and removed from MRP demand.`, 'Cancel order')) UI.run(null, () => O.setSOStatus(id, 'Cancelled'), 'Order cancelled').then(m.close); });
  m.$('[data-ful]') && (m.$('[data-ful]').onclick = e => UI.run(e.currentTarget, async () => { const r = await O.fulfillSO(id); m.close(); UI.receipt(r); }));
  m.$('[data-part]') && (m.$('[data-part]').onclick = e => UI.run(e.currentTarget, async () => { const r = await O.fulfillSO(id, {partial: true}); m.close(); UI.receipt(r); }, 'Shipped what’s in stock — the rest stays on backorder'));
  m.$('[data-pick]') && (m.$('[data-pick]').onclick = () => UI.print(`<h2>Pick list · SO-${o.number}</h2><p><b>Customer:</b> ${esc(S.customers[o.customerId]?.name || '')} &nbsp; <b>Pick from:</b> ${esc(SY.loc(o.locId).name)} &nbsp; <b>Due:</b> ${U.fmtDate(o.dueDate)}${o.notes ? '<br><b>Notes:</b> ' + esc(o.notes) : ''}</p>
    <table><thead><tr><th>✓</th><th>Item</th><th>SKU</th><th class="n">Qty to pick</th><th class="n">On shelf</th></tr></thead><tbody>${o.lines.filter(l => l.qty > (l.fulfilled || 0)).flatMap(l => l.parts ? l.parts.map(p => ({itemId: p.itemId, q: p.qty * (l.qty - (l.fulfilled || 0)), nm: SY.item(p.itemId)?.name + ' — for ' + O.lineName(l)})) : [{itemId: l.itemId, q: l.qty - (l.fulfilled || 0), nm: SY.item(l.itemId)?.custom ? O.customName(l.blend) + ' (pour at Studio)' : SY.item(l.itemId)?.name, custom: SY.item(l.itemId)?.custom}]).map(x => `<tr><td style="width:30px"></td><td>${esc(x.nm)}</td><td>${x.itemId}</td><td class="n">${x.q}</td><td class="n">${x.custom ? '—' : SY.qty(x.itemId, o.locId)}</td></tr>`).join('')}</tbody></table>
    <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:24px"><p>Picked by: <span class="blank" style="min-width:200px"></span></p>${UI.barcodeSVG('SO-' + o.number, {height: 40, width: 1.6})}</div>`, 'Pick list'));
  m.$('[data-close]') && (m.$('[data-close]').onclick = e => UI.run(e.currentTarget, async () => { await O.setSOStatus(id, 'Closed'); m.close(); }, 'Order closed'));
  m.$('[data-make]') && (m.$('[data-make]').onclick = e => UI.run(e.currentTarget, async () => { for (const s of short.filter(s => SY.item(s.itemId).bom)) await O.createWO({itemId: s.itemId, qty: s.need - s.have, dueDate: U.addDays(o.dueDate, -1), notes: 'For SO-' + o.number}); m.close(); }, 'Production orders created — see Production'));
};
UI.soForm = soForm;

/* ================= RETURNS & EXCHANGES ================= */
const REASONS = [['Quality – won’t stay lit / tunneling', 1], ['Quality – cracked or chipped jar', 1], ['Quality – weak scent throw', 1], ['Quality – soot / smoke', 1], ['Wrong item', 0], ['Unwanted gift', 0], ['Changed mind', 0]];
UI.REASONS = REASONS;
const rs = () => UI.vs('ret', {mode: 'return', orig: '', loc: 'STR', lines: [], ex: [], pay: 'Card'});
UI.register('returns', {title: 'Returns & Exchanges', sub: 'Returned items go back into inventory (or scrap) · revenue and cost are reversed', icon: 'returns',
  onScan: it => { const st = rs(); UI.go('returns'); const l = st.lines.find(x => x.itemId === it.id); if (l) l.qty++; else st.lines.push({itemId: it.id, qty: 1, reason: REASONS[0][0], disp: 'studio'}); UI.render(true); },
  render() {
    const st = rs(), orig = st.orig ? S.sales[st.orig] : null;
    const recent = Object.entries(S.sales).filter(([, s]) => s.type === 'sale').sort((a, b) => (a[1].at > b[1].at ? -1 : 1)).slice(0, 40);
    const rets = Object.entries(S.sales).filter(([, s]) => s.type !== 'sale').sort((a, b) => (a[1].at > b[1].at ? -1 : 1));
    const rate = +SY.settings().taxRate || 0;
    const retVal = U.sum(st.lines, l => l.qty * unitRev(l, orig)), exVal = U.sum(st.ex, l => l.qty * SY.item(l.itemId).price), net = exVal - retVal;
    const qret = rets.flatMap(([, s]) => s.lines.filter(l => l.qty < 0));
    return `<div class="grid g-side"><div class="card">
      <div class="card-h"><div class="seg">${[['return', 'Return'], ['exchange', 'Exchange']].map(([k, l]) => `<button data-mode="${k}" class="${st.mode === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        <div class="row"><button class="btn sm scanbtn" data-scanrcpt>${UI.icon('scan')} Scan receipt</button><button class="btn sm scanbtn" data-scanret>${UI.icon('scan')} Scan returned item</button></div></div>
      <div class="fields"><div><label for="r-orig">Original receipt (optional)</label><select id="r-orig"><option value="">No receipt — use current price</option>${recent.map(([id, s]) => `<option value="${id}" ${id === st.orig ? 'selected' : ''}>#${s.number} · ${U.fmtTime(s.at)} · ${U.money(s.total)}</option>`).join('')}</select></div>
        <div><label for="r-loc">Returned at</label><select id="r-loc">${UI.locOptions(st.loc, l => l.sellable)}</select></div></div>
      ${orig ? (left => `<div class="small muted" style="margin:8px 0">Receipt #${orig.number}: ${orig.lines.filter(l => l.qty > 0).map(l => left(l) > 0 ? `<button class="btn sm" data-pick="${l.itemId}">${left(l)}× ${esc(l.name)}${left(l) < l.qty ? ` <span class="muted">(${l.qty - left(l)} already returned)</span>` : ''}</button>` : `<span class="badge b-info">${l.qty}× ${esc(l.name)} · returned</span>`).join(' ')}</div>`)(l => l.qty - U.sum((orig.returned || []).map(x => S.sales[x]).filter(Boolean).flatMap(p => p.lines.filter(x => x.itemId === l.itemId && x.qty < 0)), x => -x.qty)) : ''}
      <h3 style="margin-top:14px">Items coming back</h3>
      ${st.lines.length ? st.lines.map((l, i) => `<div class="card flat" style="padding:10px;margin-bottom:8px"><div class="row between"><b>${esc(SY.item(l.itemId).name)}</b><span>${U.money(unitRev(l, orig))} ea</span></div>
        <div class="fields" style="margin-top:6px"><div><label>Qty</label><input data-rq="${i}" type="number" min="1" value="${l.qty}"></div>
        <div><label>Reason code</label><select data-rr="${i}">${REASONS.map(([r]) => `<option ${r === l.reason ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></div>
        <div><label>Disposition</label><select data-rd="${i}"><option value="restock" ${l.disp === 'restock' ? 'selected' : ''}>Restock here (sellable)</option><option value="studio" ${l.disp === 'studio' ? 'selected' : ''}>To Pour Studio – quality inspection</option><option value="scrap" ${l.disp === 'scrap' ? 'selected' : ''}>Scrap (write off)</option></select></div></div>
        <button class="btn sm ghost danger" data-rrm="${i}">Remove</button></div>`).join('') : '<div class="empty">Scan the returned item or pick it from the receipt.</div>'}
      <div class="row"><select id="r-add" style="flex:1"><option value="">Add returned item…</option>${UI.itemOptions(i => i.type !== 'component')}</select></div>
      ${st.mode === 'exchange' ? `<h3 style="margin-top:16px">Replacement items</h3>
        ${st.ex.map((l, i) => `<div class="row" style="margin-bottom:6px"><b style="flex:1">${esc(SY.item(l.itemId).name)}</b><span class="muted small">${SY.qty(l.itemId, st.loc)} in stock</span><input data-eq="${i}" type="number" min="1" value="${l.qty}" style="width:90px"><span>${U.money(SY.item(l.itemId).price)}</span><button class="btn sm ghost" data-erm="${i}">✕</button></div>`).join('')}
        <select id="r-exadd"><option value="">Add replacement item…</option>${UI.itemOptions(i => i.type !== 'component')}</select>` : ''}
      <div class="totals" style="margin-top:14px"><div><span>Credit for returned items</span><span>${U.money(retVal)}</span></div>${st.mode === 'exchange' ? `<div><span>Replacement items</span><span>${U.money(exVal)}</span></div>` : ''}
        <div><span>Tax</span><span>${U.money(net * rate)}</span></div><div class="grand"><span>${net * (1 + rate) < 0 ? 'Refund to customer' : 'Customer pays'}</span><span>${U.money(Math.abs(net * (1 + rate)))}</span></div></div>
      <div class="row end" style="margin-top:12px"><button class="btn" data-rclear>Clear</button><button class="btn pri" data-rgo ${st.lines.length ? '' : 'disabled'}>Process ${st.mode}</button></div>
    </div>
    <div class="stack">${(reqs => `<div class="card"><div class="row between"><h3 style="margin:0">Customer return requests</h3>${reqs.length ? UI.badge(reqs.length + ' waiting', 'warn') : ''}</div>
        ${reqs.length ? reqs.map(([id, r]) => `<div class="small" style="padding:8px 0;border-bottom:1px dashed var(--line)"><div class="row between"><b>${esc(id)} · ${r.type === 'exchange' ? 'Exchange' : 'Return'}</b><button class="btn sm pri" data-rma="${id}">Process</button></div>
          ${esc(S.customers[r.customerId]?.name || '')} · SO-${S.salesOrders[r.soId]?.number || ''} · at ${esc(SY.loc(r.locId)?.short || '')}<br>${r.lines.map(l => `${l.qty}× ${esc(SY.item(l.itemId)?.custom ? O.customName(l.blend) : SY.item(l.itemId)?.name)}${l.replaceWith ? ' → ' + esc(SY.item(l.replaceWith)?.name) : ''} — <i>${esc(l.reason)}</i>${l.quality ? ' ' + UI.badge('quality', 'bad') : ''}`).join('<br>')}</div>`).join('')
        : '<div class="empty small">No requests. Customers start returns from My orders in the online shop.</div>'}
        <button class="btn sm scanbtn" data-scanrma style="margin-top:8px">${UI.icon('scan')} Scan return code</button></div>`)(Object.entries(S.rmas).filter(([, r]) => r.status === 'Requested').sort((a, b) => a[1].number - b[1].number))}
      ${UI.kpi('Quality-related returns', `${U.num(U.sum(qret.filter(l => l.quality || /Quality/.test(l.reason)), l => -l.qty))} units`, `of ${U.num(U.sum(qret, l => -l.qty))} returned units · ${U.money(U.sum(qret, l => l.writeoff || 0))} written off`)}
      <div class="card"><h3>Recent returns & exchanges</h3>${rets.length ? rets.slice(0, 12).map(([id, s]) => `<div class="small" style="padding:7px 0;border-bottom:1px dashed var(--line)"><b>${s.type === 'exchange' ? 'Exchange' : 'Return'} #${s.number}</b> · ${U.fmtTime(s.at)} · ${U.money(s.total)}<br>${s.lines.map(l => `${l.qty}× ${esc(l.name)}${l.reason ? ` — <i>${esc(l.reason)}</i> (${l.disposition === 'scrap' ? 'scrapped' : 'to ' + (SY.loc(l.restockLoc)?.short || 'stock')})` : ''}`).join('<br>')}</div>`).join('') : '<div class="empty">No returns yet.</div>'}</div></div></div>`;
  },
  after(el) {
    const st = rs(), r = () => { UI.pending = false; UI.render(true); };
    el.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { st.mode = b.dataset.mode; r(); });
    el.querySelector('#r-orig').onchange = e => { st.orig = e.target.value; const o = S.sales[st.orig]; if (o) { st.loc = o.locId; st.lines = []; } r(); };
    el.querySelector('#r-loc').onchange = e => { st.loc = e.target.value; r(); };
    el.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => { if (!st.lines.find(l => l.itemId === b.dataset.pick)) st.lines.push({itemId: b.dataset.pick, qty: 1, reason: REASONS[0][0], disp: 'studio'}); r(); });
    el.querySelector('#r-add').onchange = e => { if (e.target.value) st.lines.push({itemId: e.target.value, qty: 1, reason: REASONS[0][0], disp: 'studio'}); r(); };
    el.querySelector('#r-exadd') && (el.querySelector('#r-exadd').onchange = e => { if (e.target.value) st.ex.push({itemId: e.target.value, qty: 1}); r(); });
    el.querySelectorAll('[data-rq]').forEach(i => i.onchange = () => { st.lines[i.dataset.rq].qty = Math.max(1, +i.value); r(); });
    el.querySelectorAll('[data-rr]').forEach(i => i.onchange = () => { st.lines[i.dataset.rr].reason = i.value; const q = REASONS.find(x => x[0] === i.value)?.[1]; st.lines[i.dataset.rr].disp = q ? 'studio' : 'restock'; r(); });
    el.querySelectorAll('[data-rd]').forEach(i => i.onchange = () => { st.lines[i.dataset.rd].disp = i.value; });
    el.querySelectorAll('[data-rrm]').forEach(b => b.onclick = () => { st.lines.splice(b.dataset.rrm, 1); r(); });
    el.querySelectorAll('[data-eq]').forEach(i => i.onchange = () => { st.ex[i.dataset.eq].qty = Math.max(1, +i.value); r(); });
    el.querySelectorAll('[data-erm]').forEach(b => b.onclick = () => { st.ex.splice(b.dataset.erm, 1); r(); });
    el.querySelector('[data-scanrcpt]').onclick = () => UI.scan({title: 'Scan the receipt barcode', hint: 'The barcode is at the bottom of every receipt.', onRaw: code => { code = String(code).trim().toUpperCase(); const s = S.sales[code]; if (!s || s.type !== 'sale') return null; Object.assign(st, {orig: code, loc: s.locId, lines: []}); setTimeout(r, 450); return 'Receipt #' + s.number; }, onCode: () => UI.toast('That’s an item — scan the barcode at the bottom of the receipt.', 'bad')});
    el.querySelector('[data-scanret]').onclick = () => UI.scan({title: 'Scan returned item', onCode: it => UI.views.returns.onScan(it)});
    el.querySelectorAll('[data-rma]').forEach(b => b.onclick = () => UI.processRMA(b.dataset.rma));
    el.querySelector('[data-scanrma]').onclick = () => UI.scan({title: 'Scan return code', hint: 'Scan the return barcode on the customer’s phone.', onRaw: UI.openDoc, onCode: () => UI.toast('That’s an item — scan the customer’s return code.', 'bad')});
    el.querySelector('[data-rclear]').onclick = () => { Object.assign(st, {orig: '', lines: [], ex: []}); r(); };
    el.querySelector('[data-rgo]').onclick = e => UI.run(e.currentTarget, async () => {
      const orig = st.orig ? S.sales[st.orig] : null;
      if (orig) for (const l of st.lines) { const ol = orig.lines.find(x => x.itemId === l.itemId); if (!ol) throw Object.assign(new Error(`${SY.item(l.itemId).name} is not on receipt #${orig.number}.`), {user: true}); if (l.qty > ol.qty) throw Object.assign(new Error(`Receipt #${orig.number} only has ${ol.qty} of ${SY.item(l.itemId).name}.`), {user: true}); }
      const res = await O.returnOrExchange({origId: st.orig || null, locId: st.loc, returns: st.lines.map(l => ({itemId: l.itemId, qty: l.qty, price: SY.item(l.itemId).price, reason: l.reason, quality: !!REASONS.find(x => x[0] === l.reason)?.[1], disposition: l.disp === 'scrap' ? 'scrap' : 'restock', restockLoc: l.disp === 'studio' ? 'STU' : st.loc})), exchange: st.mode === 'exchange' ? st.ex : []});
      Object.assign(st, {orig: '', lines: [], ex: []}); r(); UI.receipt(res);
    });
  }});
const unitRev = (l, orig) => { const ol = orig?.lines.find(x => x.itemId === l.itemId); return ol ? ol.revenue / ol.qty : SY.item(l.itemId).price; };

/* staff: finish a customer's online return / exchange request */
UI.processRMA = id => {
  const r = S.rmas[id]; if (!r) return;
  const o = S.salesOrders[r.soId], c = S.customers[r.customerId];
  const disp = r.lines.map(l => SY.item(l.itemId)?.custom ? 'scrap' : l.quality ? 'studio' : 'restock');
  const nm = l => O.lineName(l);
  const m = UI.modal({title: `${id} · ${r.type === 'exchange' ? 'Exchange' : 'Return'} for ${esc(c?.name || '')}`, wide: true, body: `<div class="stack">
    <div class="small muted">From order SO-${o?.number} · requested ${U.fmtTime(r.createdAt)} · returned at ${esc(SY.loc(r.locId)?.name)}</div>
    ${r.status !== 'Requested' ? `<div class="note">This request is ${esc(r.status.toLowerCase())}.</div>` : ''}
    ${r.lines.map((l, i) => `<div class="card flat" style="padding:10px"><div class="row between"><b>${l.qty}× ${esc(nm(l))}</b>${l.quality ? UI.badge('Quality failure', 'bad') : UI.badge('Not a defect', 'info')}</div>
      <div class="small">Reason: <b>${esc(l.reason)}</b>${l.replaceWith ? ` · Swap for <b>${esc(SY.item(l.replaceWith)?.name)}</b> (${SY.qty(l.replaceWith, r.locId)} in stock here)` : ''}</div>
      <div style="margin-top:6px"><label>Inspect & decide</label><select data-d="${i}"><option value="restock" ${disp[i] === 'restock' ? 'selected' : ''}>Good condition – restock at ${esc(SY.loc(r.locId)?.short)}</option><option value="studio" ${disp[i] === 'studio' ? 'selected' : ''}>Send to Pour Studio – quality inspection / rework</option><option value="scrap" ${disp[i] === 'scrap' ? 'selected' : ''}>Scrap – write off the cost</option></select></div></div>`).join('')}
    <div class="note small">Processing reverses the revenue and cost of goods from the original sale (at the price the customer actually paid), puts good items back in stock, and ${r.type === 'exchange' ? 'takes the replacement candles out of stock at the same price — an even swap.' : 'records the refund.'} The customer’s reward points adjust automatically.</div></div>`,
    foot: r.status === 'Requested' ? `<button class="btn ghost danger" data-dec>Decline</button><button class="btn" data-x>Close</button><button class="btn pri" data-go>Process ${r.type}</button>` : `<button class="btn" data-x>Close</button>`});
  m.$$('[data-d]').forEach(x => x.onchange = () => { disp[x.dataset.d] = x.value; });
  m.$('[data-x]').onclick = m.close;
  m.$('[data-dec]') && (m.$('[data-dec]').onclick = async () => { if (await UI.confirm('Decline this request?', 'The customer will see it as declined. Nothing changes in stock or revenue.', 'Decline')) { await O.setRMAStatus(id, 'Declined'); m.close(); UI.toast('Request declined'); } });
  m.$('[data-go]') && (m.$('[data-go]').onclick = e => UI.run(e.currentTarget, async () => { const res = await O.processRMA(id, Object.fromEntries(disp.map((d, i) => [i, d]))); m.close(); UI.render(true); if (res[0]) UI.receipt(res[0]); }));
};
}
