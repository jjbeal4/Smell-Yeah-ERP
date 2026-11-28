/* Smell Yeah! ERP — business transactions (each one updates inventory, costs and financials together) */
{
const SY = window.SY, U = SY.U, S = SY.state;
const O = SY.O = {};
const err = m => { const e = new Error(m); e.user = true; throw e; };

/* ---------- Point of sale ---------- */
// lines: [{itemId, qty, price, discPct}], orderDisc: $ off whole order
O.sale = async ({lines, locId, customerId = null, orderDiscPct = 0, payment = 'Card', channel = 'POS', refOrder = null}) => {
  if (!lines.length) err('Cart is empty.');
  for (const l of lines) { const have = SY.qty(l.itemId, locId); if (l.qty > have) err(`Only ${have} of ${SY.item(l.itemId).name} at ${SY.loc(locId).name}.`); }
  const set = SY.settings();
  const out = lines.map(l => {
    const it = SY.item(l.itemId);
    const gross = l.qty * l.price;
    const lineDisc = gross * (l.discPct || 0) / 100;
    const afterLine = gross - lineDisc;
    const orderDisc = afterLine * (orderDiscPct || 0) / 100;
    const discount = U.r2(lineDisc + orderDisc);
    const cost = it.avgCost || 0;
    return {itemId: l.itemId, name: it.name, qty: l.qty, price: l.price, discount, revenue: U.r2(gross - discount), unitCost: U.r4(cost), cogs: U.r2(cost * l.qty)};
  });
  const subtotal = U.r2(U.sum(out, l => l.qty * l.price)), discount = U.r2(U.sum(out, l => l.discount));
  const taxable = subtotal - discount, tax = U.r2(taxable * (+set.taxRate || 0)), total = U.r2(taxable + tax);
  const number = SY.nextNumber('sales', 30000);
  const id = 'R-' + number;
  const doc = {number, type: 'sale', at: U.now(), locId, customerId, channel, payment, staff: SY.who(), lines: out, subtotal, discount, tax, total, cogs: U.r2(U.sum(out, l => l.cogs)), refOrder};
  await SY.set('sales', id, doc);
  for (const l of out) await SY.moveStock({itemId: l.itemId, locId, delta: -l.qty, type: 'sale', ref: id, unitCost: l.unitCost});
  return {id, ...doc};
};

/* ---------- Returns & exchanges ---------- */
// returns: [{itemId, qty, price, unitCost, reason, disposition:'restock'|'scrap'}], exchange: [{itemId, qty, price}]
O.returnOrExchange = async ({origId = null, locId, returns, exchange = [], customerId = null, payment = 'Card'}) => {
  if (!returns.length) err('Add at least one item being returned.');
  for (const l of exchange) { const have = SY.qty(l.itemId, locId); if (l.qty > have) err(`Only ${have} of ${SY.item(l.itemId).name} at ${SY.loc(locId).name} for the exchange.`); }
  const set = SY.settings(), rate = +set.taxRate || 0;
  const orig = origId ? S.sales[origId] : null;
  const retLines = returns.map(r => {
    const it = SY.item(r.itemId);
    const ol = orig?.lines.find(x => x.itemId === r.itemId);
    const unitRev = ol ? ol.revenue / ol.qty : (r.price ?? it.price);
    const unitCost = ol ? ol.unitCost : (r.unitCost ?? it.avgCost);
    const scrap = r.disposition === 'scrap';
    return {itemId: r.itemId, name: it.name, qty: -r.qty, price: U.r2(unitRev), discount: 0, revenue: U.r2(-unitRev * r.qty), unitCost: U.r4(unitCost),
      cogs: U.r2(-unitCost * r.qty), reason: r.reason, quality: !!r.quality, disposition: r.disposition, restockLoc: scrap ? null : (r.restockLoc || locId), writeoff: scrap ? U.r2(unitCost * r.qty) : 0};
  });
  const exLines = exchange.map(l => { const it = SY.item(l.itemId); return {itemId: l.itemId, name: it.name, qty: l.qty, price: l.price, discount: 0, revenue: U.r2(l.qty * l.price), unitCost: U.r4(it.avgCost), cogs: U.r2(it.avgCost * l.qty)}; });
  const lines = [...retLines, ...exLines];
  const net = U.r2(U.sum(lines, l => l.revenue));
  const tax = U.r2(net * rate);
  const number = SY.nextNumber('sales', 30000);
  const id = (exchange.length ? 'X-' : 'RT-') + number;
  const doc = {number, type: exchange.length ? 'exchange' : 'return', at: U.now(), locId, customerId: customerId ?? orig?.customerId ?? null, channel: 'POS',
    payment, staff: SY.who(), origId, lines, subtotal: net, discount: 0, tax, total: U.r2(net + tax), cogs: U.r2(U.sum(lines, l => l.cogs))};
  await SY.set('sales', id, doc);
  for (const l of retLines) {
    if (l.disposition === 'scrap') await SY.set('moves', U.uid('M'), {at: U.now(), itemId: l.itemId, locId, delta: 0, type: 'return-scrap', ref: id, reason: l.reason, unitCost: l.unitCost, by: SY.who(), note: `${-l.qty} returned & scrapped`, after: SY.qty(l.itemId, locId)});
    else { await SY.receiveCost(l.itemId, -l.qty, l.unitCost); await SY.moveStock({itemId: l.itemId, locId: l.restockLoc || locId, delta: -l.qty, type: 'return', ref: id, reason: l.reason, unitCost: l.unitCost, note: l.restockLoc && l.restockLoc !== locId ? 'Quality inspection / rework' : ''}); }
  }
  for (const l of exLines) await SY.moveStock({itemId: l.itemId, locId, delta: -l.qty, type: 'exchange', ref: id, unitCost: l.unitCost});
  if (orig) await SY.update('sales', origId, {returned: [...(orig.returned || []), id]});
  return {id, ...doc};
};

/* ---------- Inventory ---------- */
O.transfer = async ({itemId, from, to, qty, note = ''}) => {
  if (!(qty > 0)) err('Enter a quantity greater than zero.');
  if (from === to) err('Pick two different locations.');
  if (SY.qty(itemId, from) < qty) err(`Only ${SY.qty(itemId, from)} available at ${SY.loc(from).name}.`);
  const ref = 'TR-' + U.uid().slice(-6);
  await SY.moveStock({itemId, locId: from, delta: -qty, type: 'transfer', ref, note: 'To ' + SY.loc(to).name + (note ? ' · ' + note : '')});
  await SY.moveStock({itemId, locId: to, delta: qty, type: 'transfer', ref, note: 'From ' + SY.loc(from).name + (note ? ' · ' + note : '')});
};
O.adjust = async ({itemId, locId, counted, delta, reason, note = ''}) => {
  if (!reason) err('Pick a reason code.');
  const cur = SY.qty(itemId, locId);
  const d = counted != null && counted !== '' ? +counted - cur : +delta;
  if (!d) err('No change: the count matches what the system shows.');
  if (cur + d < 0) err('That would make stock negative.');
  await SY.moveStock({itemId, locId, delta: d, type: 'adjust', ref: 'ADJ-' + U.uid().slice(-6), reason, note});
};

/* ---------- Purchasing ---------- */
O.createPO = async ({supplierId, lines, locId = 'WH', orderDate = U.today(), notes = '', send = true}) => {
  const s = S.suppliers[supplierId]; if (!s) err('Pick a supplier.');
  lines = lines.filter(l => l.qty > 0); if (!lines.length) err('Add at least one line.');
  const number = SY.nextNumber('purchaseOrders', 1000);
  const id = 'PO-' + number;
  const doc = {number, supplierId, status: send ? 'Order Sent' : 'Draft', orderDate, expectedDate: U.addDays(orderDate, s.leadTimeDays), locId,
    lines: lines.map(l => ({itemId: l.itemId, qty: +l.qty, unitCost: U.r4(+l.unitCost || SY.item(l.itemId).avgCost), received: 0})),
    receipts: [], receivedDate: null, dueDate: null, paid: false, paidDate: null, createdBy: SY.who(), notes, sentAt: send ? U.now() : null};
  await SY.set('purchaseOrders', id, doc);
  return {id, ...doc};
};
O.sendPO = async id => SY.update('purchaseOrders', id, {status: 'Order Sent', orderDate: U.today(), expectedDate: U.addDays(U.today(), S.suppliers[S.purchaseOrders[id].supplierId].leadTimeDays), sentAt: U.now()});
O.receivePO = async ({id, locId, date = U.today(), qtys}) => {
  const po = U.clone(S.purchaseOrders[id]); if (!po) err('PO not found.');
  const s = S.suppliers[po.supplierId];
  const rec = [];
  for (const l of po.lines) {
    const q = +(qtys[l.itemId] || 0); if (q <= 0) continue;
    await SY.receiveCost(l.itemId, q, l.unitCost);
    await SY.moveStock({itemId: l.itemId, locId, delta: q, type: 'receipt', ref: id, unitCost: l.unitCost});
    l.received = U.r4((l.received || 0) + q);
    rec.push({itemId: l.itemId, qty: q});
  }
  if (!rec.length) err('Enter a received quantity.');
  po.receipts.push({date, locId, lines: rec, by: SY.who()});
  const first = po.receipts.map(r => r.date).sort()[0];
  const full = po.lines.every(l => l.received >= l.qty);
  await SY.update('purchaseOrders', id, {lines: po.lines, receipts: po.receipts, receivedDate: first, dueDate: U.addDays(date, s.netDays || 30), status: full ? 'Received' : 'Order Sent', partial: !full});
};
O.closePO = async id => SY.update('purchaseOrders', id, {status: 'Closed', closedAt: U.now()});
O.payPO = async id => SY.update('purchaseOrders', id, {paid: true, paidDate: U.today()});

/* ---------- Sales orders ---------- */
O.createSO = async ({customerId, locId, dueDate, lines, channel = 'Sales order', notes = ''}) => {
  lines = lines.filter(l => l.qty > 0); if (!lines.length) err('Add at least one item.');
  if (!customerId) err('Pick a customer.');
  const number = SY.nextNumber('salesOrders', 7000);
  const id = 'SO-' + number;
  const doc = {number, customerId, locId, dueDate, channel, notes, status: 'Order Placed', createdAt: U.now(), createdBy: SY.who(),
    lines: lines.map(l => ({itemId: l.itemId, qty: +l.qty, price: +l.price || SY.item(l.itemId).price, fulfilled: 0})),
    history: [{status: 'Order Placed', at: U.now(), by: SY.who()}]};
  await SY.set('salesOrders', id, doc);
  return {id, ...doc};
};
O.fulfillSO = async id => {
  const o = S.salesOrders[id];
  const lines = o.lines.map(l => ({itemId: l.itemId, qty: l.qty - (l.fulfilled || 0), price: l.price})).filter(l => l.qty > 0);
  const short = lines.filter(l => SY.qty(l.itemId, o.locId) < l.qty);
  if (short.length) err('Not enough stock at ' + SY.loc(o.locId).name + ' for: ' + short.map(l => `${SY.item(l.itemId).name} (have ${SY.qty(l.itemId, o.locId)}, need ${l.qty})`).join('; ') + '. Transfer or produce first.');
  const r = await O.sale({lines, locId: o.locId, customerId: o.customerId, channel: o.channel || 'Sales order', refOrder: id, payment: 'On account'});
  await SY.update('salesOrders', id, {status: 'Fulfilled', lines: o.lines.map(l => ({...l, fulfilled: l.qty})), saleId: r.id, fulfilledAt: U.now(), history: [...(o.history || []), {status: 'Fulfilled', at: U.now(), by: SY.who()}]});
  return r;
};
O.setSOStatus = async (id, status) => { const o = S.salesOrders[id]; await SY.update('salesOrders', id, {status, history: [...(o.history || []), {status, at: U.now(), by: SY.who()}]}); };

/* ---------- Production ---------- */
O.createWO = async ({itemId, qty, locId = 'STU', dueDate, notes = ''}) => {
  const it = SY.item(itemId); if (!it?.bom?.length) err('Pick an item that has a bill of materials.');
  if (!(qty > 0)) err('Enter a quantity.');
  const number = SY.nextNumber('productionOrders', 5000);
  const id = 'WO-' + number;
  const doc = {number, itemId, locId, qtyPlanned: +qty, qtyStarted: 0, qtyGood: 0, qtyScrap: 0, qtyRework: 0, scrapReason: null, status: 'Planned',
    dueDate: dueDate || U.addDays(U.today(), +SY.settings().productionLeadDays || 2), createdAt: U.now(), startedAt: null, finishedAt: null,
    consumed: [], materialCost: 0, unitCost: 0, createdBy: SY.who(), notes};
  await SY.set('productionOrders', id, doc);
  return {id, ...doc};
};
O.shortages = (itemId, qty, locId) => (SY.item(itemId).bom || []).map(b => ({...b, need: U.r4(b.qty * qty), have: SY.qty(b.itemId, locId)})).filter(x => x.have < x.need);
O.releaseWO = async (id, qtyStarted) => {
  const w = S.productionOrders[id]; const it = SY.item(w.itemId);
  qtyStarted = +qtyStarted || w.qtyPlanned;
  const short = O.shortages(w.itemId, qtyStarted, w.locId);
  if (short.length) err('Not enough components at ' + SY.loc(w.locId).name + ': ' + short.map(s => `${SY.item(s.itemId).name} need ${U.num(s.need, 1)}, have ${U.num(s.have, 1)}`).join('; ') + '. Transfer from the warehouse first.');
  const consumed = [];
  for (const b of it.bom) {
    const q = U.r4(b.qty * qtyStarted), c = SY.item(b.itemId).avgCost || 0;
    await SY.moveStock({itemId: b.itemId, locId: w.locId, delta: -q, type: 'issue', ref: id, unitCost: c});
    consumed.push({itemId: b.itemId, qty: q, unitCost: U.r4(c)});
  }
  const mat = U.r2(U.sum(consumed, c => c.qty * c.unitCost));
  await SY.update('productionOrders', id, {status: 'In Progress', qtyStarted, startedAt: U.now(), consumed, materialCost: mat});
};
O.completeWO = async (id, {good, scrap = 0, rework = 0, reason = null}) => {
  const w = S.productionOrders[id];
  good = +good; scrap = +scrap; rework = +rework;
  if (good + scrap !== w.qtyStarted) err(`Good (${good}) + scrapped (${scrap}) must equal quantity started (${w.qtyStarted}).`);
  if ((scrap > 0 || rework > 0) && !reason) err('Pick a quality reason code for the scrap/rework.');
  const unit = good > 0 ? w.materialCost / good : 0;   // scrap cost rolls into good units
  if (good > 0) {
    await SY.receiveCost(w.itemId, good, unit);
    await SY.moveStock({itemId: w.itemId, locId: w.locId, delta: good, type: 'produce', ref: id, unitCost: unit});
  }
  await SY.update('productionOrders', id, {status: 'Completed', qtyGood: good, qtyScrap: scrap, qtyRework: rework, scrapReason: reason, finishedAt: U.now(), unitCost: U.r4(unit)});
};
O.cancelWO = async id => { const w = S.productionOrders[id]; if (w.status !== 'Planned') err('Only planned orders can be cancelled.'); await SY.update('productionOrders', id, {status: 'Cancelled'}); };
}
