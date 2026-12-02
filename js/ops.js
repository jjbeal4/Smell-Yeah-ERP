/* Smell Yeah! ERP — business transactions (each one updates inventory, costs and financials together) */
{
const SY = window.SY, U = SY.U, S = SY.state;
const O = SY.O = {};
const err = m => { const e = new Error(m); e.user = true; throw e; };

/* ---------- Point of sale ---------- */
// lines: [{itemId, qty, price, discPct}], orderDisc: $ off whole order
/* ---------- Promo codes & rewards ---------- */
O.PROMOS = {CANDLES10: 10, CANDLES20: 20, CANDLES30: 30, CANDLES40: 40, CANDLES50: 50};
O.promoPct = code => O.PROMOS[String(code || '').trim().toUpperCase()] || 0;
O.REWARD = {per: 100, value: 10};   // 1 point per $1 spent (after discounts, before tax) · 100 points = $10 off
O.points = cid => {
  const c = S.customers[cid]; if (!c || c.guest) return {earned: 0, redeemed: 0, balance: 0, rewards: 0, toNext: O.REWARD.per};
  const sales = Object.values(S.sales).filter(x => x.customerId === cid);
  const earned = Math.max(0, Math.floor((+c.rewardsStart || 0) + U.sum(sales, x => (x.subtotal || 0) - (x.discount || 0))));
  const redeemed = U.sum(sales, x => +x.pointsRedeemed || 0) + U.sum(Object.values(S.salesOrders).filter(o => o.customerId === cid && o.status !== 'Cancelled'), o => +o.pointsRedeemed || 0);
  const balance = Math.max(0, earned - redeemed);
  return {earned, redeemed, balance, rewards: Math.floor(balance / O.REWARD.per), toNext: O.REWARD.per - (balance % O.REWARD.per)};
};
// discounts for a cart: promo % first, then reward dollars (never more than what's left)
O.discounts = (lines, {promo = '', rewards = 0} = {}) => {
  const sub = U.sum(lines, l => l.qty * l.price), pct = O.promoPct(promo);
  const promoOff = U.r2(sub * pct / 100), rewardOff = U.r2(Math.min(rewards * O.REWARD.value, sub - promoOff));
  return {sub, pct, promoOff, rewardOff, disc: U.r2(promoOff + rewardOff)};
};
O.hashPw = async (email, pw) => { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(email).toLowerCase() + ':' + pw)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); };

/* ---------- Kits / bundles ----------
   A kit is sold at one price but is made of real items: each part leaves stock and its cost becomes COGS.
   Kit lines carry parts: [{itemId, qty}] per ONE kit (customer picks the candles). */
O.isKit = id => SY.item(id)?.type === 'kit';
O.kitParts = (kitId, picks = []) => { const k = SY.item(kitId); if (!k?.kit) return [];
  let pi = 0; const out = [];
  k.kit.forEach(slot => { if (slot.itemId) out.push({itemId: slot.itemId, qty: slot.qty || 1}); else for (let n = 0; n < (slot.qty || 1); n++) { const id = picks[pi++]; if (id) out.push({itemId: id, qty: 1}); } });
  const m = {}; out.forEach(p => m[p.itemId] = (m[p.itemId] || 0) + p.qty); return Object.entries(m).map(([itemId, qty]) => ({itemId, qty})); };
O.kitName = (kitId, parts) => `${SY.item(kitId)?.name} (${(parts || []).filter(p => SY.item(p.itemId)?.type === 'finished').map(p => (p.qty > 1 ? p.qty + '× ' : '') + SY.item(p.itemId)?.name).join(', ')})`;
O.lineName = l => SY.item(l.itemId)?.custom ? O.customName(l.blend) : O.isKit(l.itemId) ? O.kitName(l.itemId, l.parts) : SY.item(l.itemId)?.name;
// how many of this line can be filled from stock at a location (kits = limited by their scarcest part)
SY.lineAvail = (l, locId) => O.isKit(l.itemId) ? Math.min(...(l.parts || []).map(p => Math.floor(SY.qty(p.itemId, locId) / p.qty)), Infinity) : SY.item(l.itemId)?.custom ? Infinity : SY.qty(l.itemId, locId);

O.sale = async ({lines, locId, customerId = null, orderDiscPct = 0, payment = 'Card', channel = 'POS', refOrder = null, promo = '', rewards = 0, rewardOff = null, pointsRedeemed = null}) => {
  if (!lines.length) err('Cart is empty.');
  if (promo && !O.promoPct(promo)) err(`“${promo}” isn’t a valid promo code.`);
  if (rewards && pointsRedeemed == null) { if (!customerId) err('Pick the customer’s account to use rewards.'); if (O.points(customerId).rewards < rewards) err('Not enough reward points.'); pointsRedeemed = rewards * O.REWARD.per; }
  if (promo) orderDiscPct = O.promoPct(promo);
  { const g = U.sum(lines, l => l.qty * l.price * (1 - (l.discPct || 0) / 100) * (1 - (orderDiscPct || 0) / 100)); rewardOff = U.r2(Math.min(rewardOff ?? rewards * O.REWARD.value, g)); }
  const rewardShare = gross => { const base = U.sum(lines, l => l.qty * l.price * (1 - (l.discPct || 0) / 100) * (1 - (orderDiscPct || 0) / 100)); return base ? rewardOff * gross / base : 0; };
  for (const l of lines) { if (SY.item(l.itemId)?.custom) continue;
    if (O.isKit(l.itemId)) { if (!(l.parts || []).length) err('Pick what goes in the kit.'); const have = SY.lineAvail(l, locId); if (l.qty > have) err(`Only enough parts for ${have} ${SY.item(l.itemId).name} at ${SY.loc(locId).name} (short: ${l.parts.filter(p => SY.qty(p.itemId, locId) < p.qty * l.qty).map(p => SY.item(p.itemId).name).join(', ')}).`); continue; }
    const have = SY.qty(l.itemId, locId); if (l.qty > have) err(`Only ${have} of ${SY.item(l.itemId).name} at ${SY.loc(locId).name}.`); }
  // Customizable candles are poured to order at the Pour Studio: check every component (incl. the two blend oils) is there
  const need = {};
  lines.filter(l => SY.item(l.itemId)?.custom).forEach(l => { const p = O.customParts(l.itemId, l.blend, l.qty); Object.entries(p).forEach(([k, q]) => need[k] = (need[k] || 0) + q); });
  const shortC = Object.entries(need).filter(([k, q]) => SY.qty(k, 'STU') < q - 1e-9);
  if (shortC.length) err('Not enough at the Pour Studio to pour the custom candle: ' + shortC.map(([k, q]) => `${SY.item(k).name} (need ${U.num(q, 1)}, have ${U.num(SY.qty(k, 'STU'), 1)})`).join('; ') + '.');
  const set = SY.settings();
  const out = lines.map(l => {
    const it = SY.item(l.itemId);
    if (it.custom) {
      const parts = O.customParts(l.itemId, l.blend, 1);
      const cost = U.sum(Object.entries(parts), ([k, q]) => q * (SY.item(k).avgCost || 0));
      const gross = l.qty * l.price, lineDisc = gross * (l.discPct || 0) / 100, after = (gross - lineDisc) * (1 - (orderDiscPct || 0) / 100), discount = U.r2(gross - after + rewardShare(after));
      return {itemId: l.itemId, name: O.customName(l.blend), blend: l.blend, qty: l.qty, price: l.price, discount, revenue: U.r2(gross - discount), unitCost: U.r4(cost), cogs: U.r2(cost * l.qty)};
    }
    if (it.type === 'kit') {
      const cost = U.sum(l.parts, p => p.qty * (SY.item(p.itemId).avgCost || 0));
      const gross = l.qty * l.price, lineDisc = gross * (l.discPct || 0) / 100, after = (gross - lineDisc) * (1 - (orderDiscPct || 0) / 100), discount = U.r2(gross - after + rewardShare(after));
      return {itemId: l.itemId, name: O.kitName(l.itemId, l.parts), parts: l.parts.map(p => ({...p, unitCost: U.r4(SY.item(p.itemId).avgCost || 0)})), qty: l.qty, price: l.price, discount, revenue: U.r2(gross - discount), unitCost: U.r4(cost), cogs: U.r2(cost * l.qty)};
    }
    const gross = l.qty * l.price;
    const lineDisc = gross * (l.discPct || 0) / 100;
    const afterLine = gross - lineDisc;
    const orderDisc = afterLine * (orderDiscPct || 0) / 100;
    const discount = U.r2(lineDisc + orderDisc + rewardShare(afterLine - orderDisc));
    const cost = it.avgCost || 0;
    return {itemId: l.itemId, name: it.name, qty: l.qty, price: l.price, discount, revenue: U.r2(gross - discount), unitCost: U.r4(cost), cogs: U.r2(cost * l.qty)};
  });
  const subtotal = U.r2(U.sum(out, l => l.qty * l.price)), discount = U.r2(U.sum(out, l => l.discount));
  const taxable = subtotal - discount, tax = U.r2(taxable * (+set.taxRate || 0)), total = U.r2(taxable + tax);
  const number = SY.nextNumber('sales', 30000);
  const id = 'R-' + number;
  const doc = {number, type: 'sale', at: U.now(), locId, customerId, channel, payment, staff: SY.who(), lines: out, subtotal, discount, tax, total, cogs: U.r2(U.sum(out, l => l.cogs)), refOrder,
    promo: promo ? String(promo).trim().toUpperCase() : null, promoPct: promo ? orderDiscPct : 0, rewardOff: rewardOff || 0, pointsRedeemed: refOrder ? 0 : (pointsRedeemed || 0)};
  await SY.set('sales', id, doc);
  for (const l of out) {
    if (SY.item(l.itemId)?.custom) { for (const [k, q] of Object.entries(O.customParts(l.itemId, l.blend, l.qty))) await SY.moveStock({itemId: k, locId: 'STU', delta: -q, type: 'issue', ref: id, note: 'Poured to order: ' + l.name}); }
    else if (l.parts) { for (const p of l.parts) await SY.moveStock({itemId: p.itemId, locId, delta: -p.qty * l.qty, type: 'sale', ref: id, unitCost: p.unitCost, note: 'In ' + l.name}); }
    else await SY.moveStock({itemId: l.itemId, locId, delta: -l.qty, type: 'sale', ref: id, unitCost: l.unitCost});
  }
  return {id, ...doc};
};

/* ---------- Customizable (build-your-own blend) ---------- */
O.scents = () => SY.itemsList(i => i.type === 'finished' && !i.custom && i.bom?.some(b => b.itemId.startsWith('CMP-OIL-')));
O.oilOf = scentId => SY.item(scentId)?.bom?.find(b => b.itemId.startsWith('CMP-OIL-'))?.itemId;
O.customName = blend => 'Customizable' + (blend?.length ? ' (' + blend.map(b => SY.item(b)?.name || b).join(' + ') + ')' : '');
// components for qty custom candles: base BOM + blend oil split evenly between the chosen scents (unknown blend = average of all scents)
O.customParts = (itemId, blend, qty) => {
  const it = SY.item(itemId), parts = {};
  (it.bom || []).forEach(b => parts[b.itemId] = (parts[b.itemId] || 0) + b.qty * qty);
  const oz = (+it.blendOz || 1.2) * qty;
  const oils = (blend?.length ? blend : O.scents().map(s => s.id)).map(O.oilOf).filter(Boolean);
  oils.forEach(o => parts[o] = (parts[o] || 0) + oz / oils.length);
  Object.keys(parts).forEach(k => parts[k] = U.r4(parts[k]));
  return parts;
};

/* ---------- Returns & exchanges ---------- */
// returns: [{itemId, qty, price, unitCost, reason, disposition:'restock'|'scrap'}], exchange: [{itemId, qty, price}]
O.returnOrExchange = async ({origId = null, locId, returns, exchange = [], customerId = null, payment = 'Card', channel = 'POS', rmaId = null}) => {
  if (!returns.length) err('Add at least one item being returned.');
  for (const l of exchange) { const have = SY.qty(l.itemId, locId); if (l.qty > have) err(`Only ${have} of ${SY.item(l.itemId).name} at ${SY.loc(locId).name} for the exchange.`); }
  const set = SY.settings(), rate = +set.taxRate || 0;
  const orig = origId ? S.sales[origId] : null;
  if (orig) { // never refund more than was sold on this receipt, counting earlier returns of it
    const prev = (orig.returned || []).map(x => S.sales[x]).filter(Boolean);
    for (const r of returns) {
      const sold = U.sum(orig.lines.filter(l => l.itemId === r.itemId && l.qty > 0), l => l.qty);
      const back = U.sum(prev.flatMap(p => p.lines.filter(l => l.itemId === r.itemId && l.qty < 0)), l => -l.qty) + U.sum(returns.filter(x => x !== r && x.itemId === r.itemId), x => x.qty);
      if (r.qty > sold - back) err(sold - back > 0 ? `Receipt #${orig.number} only has ${sold - back} more ${SY.item(r.itemId).name} that can be returned (${back} already returned).` : `${SY.item(r.itemId).name} on receipt #${orig.number} was already returned.`);
    }
  }
  const retLines = returns.map(r => {
    const it = SY.item(r.itemId);
    const ol = orig?.lines.find(x => x.itemId === r.itemId);
    const unitRev = ol ? ol.revenue / ol.qty : (r.price ?? it.price);
    const unitCost = ol ? ol.unitCost : (r.unitCost ?? it.avgCost);
    const scrap = r.disposition === 'scrap';
    return {itemId: r.itemId, name: ol?.name || it.name, ...(ol?.parts ? {parts: ol.parts} : {}), qty: -r.qty, price: U.r2(unitRev), discount: 0, revenue: U.r2(-unitRev * r.qty), unitCost: U.r4(unitCost),
      cogs: U.r2(-unitCost * r.qty), reason: r.reason, quality: !!r.quality, disposition: r.disposition, restockLoc: scrap ? null : (r.restockLoc || locId), writeoff: scrap ? U.r2(unitCost * r.qty) : 0};
  });
  const exLines = exchange.map(l => { const it = SY.item(l.itemId); return {itemId: l.itemId, name: it.name, qty: l.qty, price: l.price, discount: 0, revenue: U.r2(l.qty * l.price), unitCost: U.r4(it.avgCost), cogs: U.r2(it.avgCost * l.qty)}; });
  const lines = [...retLines, ...exLines];
  const net = U.r2(U.sum(lines, l => l.revenue));
  const tax = U.r2(net * rate);
  const number = SY.nextNumber('sales', 30000);
  const id = (exchange.length ? 'X-' : 'RT-') + number;
  const doc = {number, type: exchange.length ? 'exchange' : 'return', at: U.now(), locId, customerId: customerId ?? orig?.customerId ?? null, channel, rmaId,
    payment, staff: SY.who(), origId, lines, subtotal: net, discount: 0, tax, total: U.r2(net + tax), cogs: U.r2(U.sum(lines, l => l.cogs))};
  await SY.set('sales', id, doc);
  for (const l of retLines) {
    if (l.disposition === 'scrap') await SY.set('moves', U.uid('M'), {at: U.now(), itemId: l.itemId, locId, delta: 0, type: 'return-scrap', ref: id, reason: l.reason, unitCost: l.unitCost, by: SY.who(), note: `${-l.qty} returned & scrapped`, after: SY.qty(l.itemId, locId)});
    else if (l.parts) { for (const pt of l.parts) { const q = pt.qty * -l.qty, c = pt.unitCost ?? SY.item(pt.itemId).avgCost; await SY.receiveCost(pt.itemId, q, c); await SY.moveStock({itemId: pt.itemId, locId: l.restockLoc || locId, delta: q, type: 'return', ref: id, reason: l.reason, unitCost: c, note: 'From returned ' + l.name}); } }
    else { await SY.receiveCost(l.itemId, -l.qty, l.unitCost); await SY.moveStock({itemId: l.itemId, locId: l.restockLoc || locId, delta: -l.qty, type: 'return', ref: id, reason: l.reason, unitCost: l.unitCost, note: l.restockLoc && l.restockLoc !== locId ? 'Quality inspection / rework' : ''}); }
  }
  for (const l of exLines) await SY.moveStock({itemId: l.itemId, locId, delta: -l.qty, type: 'exchange', ref: id, unitCost: l.unitCost});
  if (orig) await SY.update('sales', origId, {returned: [...(orig.returned || []), id]});
  return {id, ...doc};
};

/* ---------- Customer return / exchange requests (RMA) ----------
   Customer asks online → brings the item to the store → staff inspects and processes it.
   Processing runs the same return/exchange logic as the register: stock back in (or scrapped), revenue & cost reversed. */
O.QUALITY_REASONS = ['Quality – won’t stay lit / tunneling', 'Quality – cracked or chipped jar', 'Quality – weak scent throw', 'Quality – soot / smoke'];
O.RETURN_REASONS = [...O.QUALITY_REASONS, 'Wrong item', 'Unwanted gift', 'Changed mind'];
O.RETURN_DAYS = 30;
// units of each order line that can still be returned (picked up, not already returned or requested)
O.returnable = soId => { const o = S.salesOrders[soId]; if (!o) return [];
  const open = Object.values(S.rmas).filter(r => r.soId === soId && r.status !== 'Declined' && r.status !== 'Cancelled');
  return o.lines.map((l, idx) => ({idx, itemId: l.itemId, blend: l.blend, max: Math.max(0, (l.fulfilled || 0) - U.sum(open, r => U.sum(r.lines.filter(x => x.idx === idx), x => x.qty)))})); };
O.createRMA = async ({soId, type, locId, lines, note = ''}) => {
  const o = S.salesOrders[soId]; if (!o) err('Order not found.');
  lines = lines.filter(l => l.qty > 0); if (!lines.length) err('Pick at least one item to send back.');
  const can = O.returnable(soId);
  for (const l of lines) { const c = can.find(x => x.idx === l.idx); if (!c || l.qty > c.max) err(`You can return up to ${c?.max || 0} of ${SY.item(l.itemId).name}.`); if (!l.reason) err('Pick a reason for each item.'); if (type === 'exchange' && !l.replaceWith) err('Pick a replacement candle for each item.'); }
  const number = SY.nextNumber('rmas', 500), id = 'RMA-' + number;
  const doc = {number, soId, customerId: o.customerId, type, locId: locId || o.locId, note, status: 'Requested', createdAt: U.now(),
    lines: lines.map(l => ({idx: l.idx, itemId: l.itemId, qty: +l.qty, reason: l.reason, quality: O.QUALITY_REASONS.includes(l.reason), ...(o.lines[l.idx]?.blend ? {blend: o.lines[l.idx].blend} : {}), ...(type === 'exchange' ? {replaceWith: l.replaceWith} : {})})),
    history: [{status: 'Requested', at: U.now(), by: S.customers[o.customerId]?.name || 'Customer'}]};
  await SY.set('rmas', id, doc);
  return {id, ...doc};
};
// dispositions: {lineIndexInRma: 'restock' | 'studio' | 'scrap'}
O.processRMA = async (id, disp = {}) => {
  const r = S.rmas[id]; if (!r || r.status !== 'Requested') err('This return was already handled.');
  const o = S.salesOrders[r.soId], sales = (o.saleIds || [o.saleId]).filter(Boolean).map(x => [x, S.sales[x]]).filter(([, s]) => s);
  const groups = {};   // original sale id -> {returns, exchange}
  r.lines.forEach((l, i) => {
    const hit = sales.find(([, s]) => s.lines.some(x => x.itemId === l.itemId && x.qty > 0)) || [null];
    const g = groups[hit[0] || ''] ||= {returns: [], exchange: []};
    const d = disp[i] || (SY.item(l.itemId)?.custom ? 'scrap' : l.quality ? 'studio' : 'restock');
    g.returns.push({itemId: l.itemId, qty: l.qty, price: o.lines[l.idx]?.price, reason: l.reason, quality: l.quality, disposition: d === 'scrap' ? 'scrap' : 'restock', restockLoc: d === 'studio' ? 'STU' : r.locId});
    if (r.type === 'exchange') { const ol = hit[1]?.lines.find(x => x.itemId === l.itemId && x.qty > 0); g.exchange.push({itemId: l.replaceWith, qty: l.qty, price: U.r2(ol ? ol.revenue / ol.qty : SY.item(l.replaceWith).price)}); }
  });
  const done = [];
  for (const [orig, g] of Object.entries(groups)) done.push(await O.returnOrExchange({origId: orig || null, locId: r.locId, returns: g.returns, exchange: g.exchange, customerId: r.customerId, payment: 'Original payment', channel: 'Online return', rmaId: id}));
  await SY.update('rmas', id, {status: 'Completed', resultIds: done.map(x => x.id), processedAt: U.now(), dispositions: r.lines.map((l, i) => disp[i] || null),
    history: [...(r.history || []), {status: 'Completed', at: U.now(), by: SY.who()}]});
  return done;
};
O.setRMAStatus = async (id, status, by) => { const r = S.rmas[id]; await SY.update('rmas', id, {status, history: [...(r.history || []), {status, at: U.now(), by: by || SY.who()}]}); };

/* ---------- Inventory ---------- */
/* multi-line transfer document (TR-####) with a printable slip */
O.transferDoc = async ({from, to, lines, note = ''}) => {
  if (from === to) err('Pick two different locations.');
  lines = lines.filter(l => l.itemId && +l.qty > 0).map(l => ({itemId: l.itemId, qty: +l.qty}));
  if (!lines.length) err('Add at least one item with a quantity.');
  const tot = {}; lines.forEach(l => tot[l.itemId] = (tot[l.itemId] || 0) + l.qty);
  const short = Object.entries(tot).filter(([id, q]) => SY.qty(id, from) < q - 1e-9);
  if (short.length) err('Not enough at ' + SY.loc(from).name + ': ' + short.map(([id, q]) => `${SY.item(id).name} (need ${U.num(q, 1)}, have ${U.num(SY.qty(id, from), 1)})`).join('; ') + '.');
  const number = SY.nextNumber('transfers', 2000), id = 'TR-' + number;
  for (const l of lines) {
    await SY.moveStock({itemId: l.itemId, locId: from, delta: -l.qty, type: 'transfer', ref: id, note: 'To ' + SY.loc(to).name + (note ? ' · ' + note : '')});
    await SY.moveStock({itemId: l.itemId, locId: to, delta: l.qty, type: 'transfer', ref: id, note: 'From ' + SY.loc(from).name + (note ? ' · ' + note : '')});
  }
  const doc = {number, from, to, note, at: U.now(), by: SY.who(), lines: lines.map(l => ({...l, unitCost: U.r4(SY.item(l.itemId).avgCost || 0)}))};
  await SY.set('transfers', id, doc);
  return {id, ...doc};
};
/* cycle count: post every counted line, write variances with reason codes, keep the count record for accuracy KPIs */
O.postCount = async ({locId, lines, blind = false}) => {
  const counted = lines.filter(l => l.counted !== '' && l.counted != null && !isNaN(+l.counted));
  if (!counted.length) err('Enter at least one counted quantity.');
  const number = SY.nextNumber('counts', 900), id = 'CC-' + number;
  const out = [];
  for (const l of counted) {
    const cur = SY.qty(l.itemId, locId), variance = U.r4(+l.counted - cur), it = SY.item(l.itemId);
    if (variance && !l.reason) err('Pick a reason code for ' + it.name + '.');
    if (variance) await SY.moveStock({itemId: l.itemId, locId, delta: variance, type: 'adjust', ref: id, reason: l.reason, note: 'Cycle count'});
    out.push({itemId: l.itemId, system: cur, counted: +l.counted, variance, value: U.r2(variance * (it.avgCost || 0)), reason: variance ? l.reason : null});
  }
  const matched = out.filter(l => Math.abs(l.variance) < 1e-9).length;
  const doc = {number, locId, at: U.now(), by: SY.who(), blind, lines: out, items: out.length, variances: out.length - matched, accuracy: U.r4(matched / out.length), value: U.r2(U.sum(out, l => l.value))};
  await SY.set('counts', id, doc);
  return {id, ...doc};
};
/* backorder from the register: an open sales order promised for the estimated available date */
O.backorder = async ({itemId, qty, customerId, locId, eta, notes = ''}) => {
  if (!customerId) err('Pick or add the customer for the backorder.');
  return O.createSO({customerId, locId, dueDate: eta || U.addDays(U.today(), C_lead(itemId)), channel: 'Backorder (POS)', notes: notes || 'Backordered at the register', lines: [{itemId, qty}]});
};
const C_lead = id => SY.C.leadTime(SY.item(id));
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
O.createSO = async ({customerId, locId, dueDate, lines, channel = 'Sales order', notes = '', promo = '', rewards = 0}) => {
  lines = lines.filter(l => l.qty > 0); if (!lines.length) err('Add at least one item.');
  if (!customerId) err('Pick a customer.');
  if (promo && !O.promoPct(promo)) err(`“${promo}” isn’t a valid promo code.`);
  if (rewards && O.points(customerId).rewards < rewards) err('Not enough reward points.');
  const dsc = O.discounts(lines.map(l => ({qty: +l.qty, price: +l.price || SY.item(l.itemId).price})), {promo, rewards});
  const number = SY.nextNumber('salesOrders', 7000);
  const id = 'SO-' + number;
  const doc = {number, customerId, locId, dueDate, channel, notes, status: 'Order Placed', createdAt: U.now(), createdBy: SY.who(),
    lines: lines.map(l => ({itemId: l.itemId, qty: +l.qty, price: +l.price || SY.item(l.itemId).price, fulfilled: 0, ...(l.blend ? {blend: l.blend} : {}), ...(l.parts ? {parts: l.parts} : {})})),
    history: [{status: 'Order Placed', at: U.now(), by: SY.who()}],
    promo: promo ? String(promo).trim().toUpperCase() : null, promoPct: dsc.pct, rewardOff: dsc.rewardOff, pointsRedeemed: rewards ? rewards * O.REWARD.per : 0};
  await SY.set('salesOrders', id, doc);
  return {id, ...doc};
};
O.fulfillSO = async (id, {partial = false} = {}) => {
  const o = S.salesOrders[id];
  let lines = o.lines.map((l, idx) => ({idx, itemId: l.itemId, qty: l.qty - (l.fulfilled || 0), price: l.price, blend: l.blend, ...(l.parts ? {parts: l.parts} : {})})).filter(l => l.qty > 0);
  const short = lines.filter(l => !SY.item(l.itemId)?.custom && SY.lineAvail(l, o.locId) < l.qty);
  if (partial) { lines = lines.map(l => SY.item(l.itemId)?.custom ? l : {...l, qty: Math.min(l.qty, Math.max(0, SY.lineAvail(l, o.locId)))}).filter(l => l.qty > 0); if (!lines.length) err('Nothing on this order is in stock at ' + SY.loc(o.locId).name + ' yet.'); }
  else if (short.length) err('Not enough stock at ' + SY.loc(o.locId).name + ' for: ' + short.map(l => `${O.lineName(l)} (have ${SY.lineAvail(l, o.locId)}, need ${l.qty})`).join('; ') + '. Transfer, produce, or ship what’s available.');
  const firstSale = !(o.saleIds || []).length;
  const r = await O.sale({lines, locId: o.locId, customerId: o.customerId, channel: o.channel || 'Sales order', refOrder: id, payment: 'On account', orderDiscPct: o.promoPct || 0, promo: o.promo || '', rewardOff: firstSale ? (o.rewardOff || 0) : 0, pointsRedeemed: 0});
  const newLines = o.lines.map((l, i) => ({...l, fulfilled: (l.fulfilled || 0) + U.sum(lines.filter(x => x.idx === i), x => x.qty)}));
  const done = newLines.every(l => l.fulfilled >= l.qty);
  await SY.update('salesOrders', id, {status: done ? 'Fulfilled' : 'Order Placed', partial: !done, lines: newLines, saleId: r.id, saleIds: [...(o.saleIds || []), r.id], fulfilledAt: done ? U.now() : null,
    history: [...(o.history || []), {status: done ? 'Fulfilled' : 'Partially fulfilled', at: U.now(), by: SY.who(), note: lines.map(l => `${l.qty}× ${O.lineName(l)}`).join(', ')}]});
  return r;
};
O.setSOStatus = async (id, status) => { const o = S.salesOrders[id]; await SY.update('salesOrders', id, {status, history: [...(o.history || []), {status, at: U.now(), by: SY.who()}]}); };

/* ---------- Production ---------- */
O.createWO = async ({itemId, qty, locId = 'STU', dueDate, notes = ''}) => {
  const it = SY.item(itemId); if (!it?.bom?.length) err('Pick an item that has a bill of materials.');
  if (it.custom) err('Customizable candles are poured to order when sold — no production order needed.');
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
