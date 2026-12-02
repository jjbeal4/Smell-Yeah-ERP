/* Smell Yeah! ERP — calculation engine. Every number on screen is derived here from stored data. */
{
const SY = window.SY, U = SY.U, S = SY.state;
const C = SY.C = {};
let ver = 0; SY.onChange(() => ver++);
const memo = new Map();
const cached = (key, f) => { const k = ver + '|' + key; if (memo.has(k)) return memo.get(k); if (memo.size > 400) memo.clear(); const v = f(); memo.set(k, v); return v; };

/* ---------- sales facts (history summaries + live transactions) ---------- */
// returns { 'YYYY-MM-DD': { itemId: {q, rev, cogs, gross, disc, ret, wo} } }
C.salesByDay = (from, to) => cached('sbd' + from + to, () => {
  const out = {};
  const add = (d, id, q, rev, cogs, gross, disc, ret, wo, kq = 0) => {
    const o = ((out[d] ||= {})[id] ||= {q: 0, rev: 0, cogs: 0, gross: 0, disc: 0, ret: 0, wo: 0, kq: 0});
    o.q += q; o.rev += rev; o.cogs += cogs; o.gross += gross; o.disc += disc; o.ret += ret; o.wo += wo; o.kq += kq;
  };
  Object.values(S.history).forEach(m => Object.entries(m.days || {}).forEach(([d, items]) => {
    if (d < from || d > to) return;
    Object.entries(items).forEach(([id, [q, rev, cost, disc = 0]]) => add(d, id, q, rev, cost, rev + disc, disc, 0, 0));
  }));
  Object.values(S.sales).forEach(s => {
    const d = (s.at || '').slice(0, 10); if (d < from || d > to) return;
    (s.lines || []).forEach(l => {
      const rev = +l.revenue || 0, q = +l.qty || 0;
      add(d, l.itemId, q, rev, +l.cogs || 0, q > 0 ? q * l.price : 0, q > 0 ? (+l.discount || 0) : 0, q < 0 ? -rev : 0, +l.writeoff || 0);
      (l.parts || []).forEach(p => add(d, p.itemId, 0, 0, 0, 0, 0, 0, 0, q * p.qty));   // units used inside kits (for demand, not revenue)
    });
  });
  return out;
});

C.dateList = (from, to) => { const a = []; let d = from; while (d <= to) { a.push(d); d = U.addDays(d, 1); } return a; };

/* ---------- demand statistics (daily usage) ---------- */
C.demandAll = (lookback) => cached('dem' + lookback, () => {
  const set = SY.settings(); lookback = lookback || set.lookbackDays || 90;
  const to = U.addDays(U.today(), -1), from = U.addDays(to, -(lookback - 1));
  const sbd = C.salesByDay(from, to), days = C.dateList(from, to);
  const series = {}; Object.keys(S.items).forEach(id => series[id] = days.map(() => 0));
  days.forEach((d, i) => Object.entries(sbd[d] || {}).forEach(([id, v]) => {
    const u = v.q + (v.kq || 0);   // sold on its own + inside kits
    if (series[id]) series[id][i] += u;
    const it = S.items[id];
    if (it?.custom) Object.entries(SY.O.customParts(id, null, 1)).forEach(([k, q]) => { if (series[k]) series[k][i] += u * q; });
    else (it?.bom || []).forEach(b => { if (series[b.itemId]) series[b.itemId][i] += u * b.qty; });  // component usage via BOM
  }));
  const res = {};
  Object.entries(series).forEach(([id, arr]) => { const pos = arr.map(x => Math.max(0, x)); res[id] = {avg: U.mean(pos), sd: U.std(pos), total: U.sum(pos), days: arr.length, series: pos}; });
  res._from = from; res._to = to; res._days = days;
  return res;
});

C.leadTime = it => it.type === 'finished' ? (+SY.settings().productionLeadDays || 2) : (+it.leadTimeDays || 0);

C.openPOQty = itemId => U.sum(Object.values(S.purchaseOrders).filter(p => ['Order Sent', 'Received'].includes(p.status)),
  p => U.sum((p.lines || []).filter(l => l.itemId === itemId), l => Math.max(0, l.qty - (l.received || 0))));
C.openWOQty = itemId => U.sum(Object.values(S.productionOrders).filter(w => w.itemId === itemId && ['Planned', 'In Progress'].includes(w.status)), w => w.status === 'Planned' ? w.qtyPlanned : w.qtyStarted);
C.allocated = itemId => U.sum(Object.values(S.salesOrders).filter(o => o.status === 'Order Placed'), o => U.sum(o.lines || [], l => { const rem = Math.max(0, l.qty - (l.fulfilled || 0)); return l.itemId === itemId ? rem : U.sum((l.parts || []).filter(p => p.itemId === itemId), p => p.qty * rem); }));
C.sellableOnHand = itemId => U.sum(Object.values(S.locations).filter(l => l.sellable), l => SY.qty(itemId, l.id));

/* inventory policy: reorder point (lead-time demand + safety stock), EOQ, periodic review */
C.policy = (itemId, opts = {}) => cached('pol' + itemId + JSON.stringify(opts), () => {
  const it = S.items[itemId]; if (!it) return null;
  const set = SY.settings();
  const dem = it.custom ? {avg: 0, sd: 0} : (C.demandAll(set.lookbackDays)[itemId] || {avg: 0, sd: 0});  // made to order: no finished stock policy
  const fc = opts.useForecast && C.forecastDaily(itemId);
  const avg = fc != null && fc !== false ? fc : dem.avg;
  const sd = dem.sd;
  const L = C.leadTime(it), z = +set.serviceZ || 1.65, T = +set.reviewPeriodDays || 14;
  const S_ = +set.orderingCost || 0, Hpct = +set.holdingCostPct || 0.25;
  const H = Hpct * (it.avgCost || 0);
  const D = avg * 365;
  const ss = z * sd * Math.sqrt(L);
  const rop = avg * L + ss;
  const eoq = H > 0 && D > 0 ? Math.sqrt(2 * D * S_ / H) : 0;
  const onHand = SY.onHand(itemId);
  const onOrder = it.type === 'finished' ? C.openWOQty(itemId) : C.openPOQty(itemId);
  const allocated = C.allocated(itemId);
  const ip = onHand + onOrder - allocated;
  const below = ip <= rop && avg > 0;
  const eoqU = Math.max(1, Math.ceil(eoq));
  const suggest = below ? eoqU * Math.max(1, Math.ceil((rop - ip + 1) / eoqU)) : 0;
  const daysToRop = avg > 0 ? (ip - rop) / avg : Infinity;
  const orderBy = below ? U.today() : isFinite(daysToRop) ? U.addDays(U.today(), Math.floor(daysToRop)) : null;
  const target = avg * (T + L) + z * sd * Math.sqrt(T + L);
  const periodicQty = Math.max(0, Math.ceil(target - ip));
  const annualOrderCost = eoq > 0 ? (D / eoq) * S_ : 0, annualHoldCost = (eoq / 2) * H;
  return {it, avg, sd, L, z, ss, rop, eoq, D, H, S: S_, onHand, onOrder, allocated, ip, below, suggest, orderBy,
    daysSupply: avg > 0 ? onHand / avg : Infinity, target, periodicQty, T, annualOrderCost, annualHoldCost, usingForecast: fc != null && fc !== false};
});

/* availability & backorders */
C.availability = itemId => {
  const it = S.items[itemId];
  if (it?.custom) return {sellable: Infinity, alloc: C.allocated(itemId), atp: Infinity, back: 0, eta: null, source: 'Poured to order', custom: true};
  const sellable = C.sellableOnHand(itemId), alloc = C.allocated(itemId);
  const atp = sellable - alloc;
  const back = Math.max(0, -atp);
  let eta = null, source = '';
  if (atp <= 0 || sellable <= 0) {
    if (it.type === 'finished') {
      const w = Object.values(S.productionOrders).filter(w => w.itemId === itemId && ['Planned', 'In Progress'].includes(w.status)).sort((a, b) => (a.dueDate > b.dueDate ? 1 : -1))[0];
      if (w) { eta = w.dueDate < U.today() ? U.today() : w.dueDate; source = 'WO-' + w.number; }
      else {
        // must make: limited by slowest component availability
        const short = (it.bom || []).filter(b => SY.onHand(b.itemId) < b.qty * Math.max(1, back));
        const compLT = short.length ? Math.max(...short.map(b => C.leadTime(S.items[b.itemId] || {}))) : 0;
        eta = U.addDays(U.today(), C.leadTime(it) + compLT); source = short.length ? 'Components needed + production' : 'Production lead time';
      }
    } else {
      const p = Object.values(S.purchaseOrders).filter(p => ['Order Sent', 'Received'].includes(p.status) && p.lines.some(l => l.itemId === itemId && l.qty > (l.received || 0))).sort((a, b) => (a.expectedDate > b.expectedDate ? 1 : -1))[0];
      if (p) { eta = p.expectedDate < U.today() ? U.today() : p.expectedDate; source = 'PO-' + p.number; }
      else { eta = U.addDays(U.today(), C.leadTime(it)); source = 'Supplier lead time'; }
    }
  }
  return {sellable, alloc, atp, back, eta, source};
};

/* ---------- MRP ---------- */
C.mrp = (opts = {}) => cached('mrp' + JSON.stringify(opts), () => {
  const today = U.today();
  const weeks = [0, 1, 2, 3].map(k => ({k, start: U.addDays(today, 7 * k), end: U.addDays(today, 7 * k + 6)}));
  const horizonEnd = weeks[3].end;
  const wk = d => d <= weeks[0].end ? 0 : d <= weeks[1].end ? 1 : d <= weeks[2].end ? 2 : d <= weeks[3].end ? 3 : -1;
  const gross = {}, firstDue = {}, peg = {};
  const fgLeft = {};
  const orders = Object.values(S.salesOrders).filter(o => o.status === 'Order Placed').sort((a, b) => (a.dueDate > b.dueDate ? 1 : -1));
  const parents = [], pGross = {}, pDue = {}, pPeg = {}, prodPlan = [];
  const addComp = (itemId, qty, w, reqDate, label) => {
    if (!qty) return;
    ((gross[itemId] ||= [0, 0, 0, 0]))[w] += qty;
    const fd = (firstDue[itemId] ||= [null, null, null, null]); if (!fd[w] || reqDate < fd[w]) fd[w] = reqDate;
    (peg[itemId] ||= []).push({so: label.so, parent: label.parent, qty, due: reqDate});
  };
  // bundles: a kit is not made or bought itself — plan for the candles/accessories inside it
  const expand = l => l.parts ? l.parts.map(p => ({itemId: p.itemId, qty: p.qty * Math.max(0, l.qty - (l.fulfilled || 0)), fulfilled: 0})) : [l];
  orders.forEach(o => {
    const w = wk(o.dueDate); if (w < 0) return;
    (o.lines || []).flatMap(expand).forEach(l => {
      const it = S.items[l.itemId]; if (!it) return;
      let rem = Math.max(0, l.qty - (l.fulfilled || 0)); if (!rem) return;
      if (opts.levels === 2 && it.bom?.length && !it.custom) {
        // level 1: collect finished-candle demand; netted against candles on hand + open production below
        ((pGross[it.id] ||= [0, 0, 0, 0]))[w] += rem;
        const fd = (pDue[it.id] ||= [null, null, null, null]); if (!fd[w] || o.dueDate < fd[w]) fd[w] = o.dueDate < today ? today : o.dueDate;
        (pPeg[it.id] ||= []).push('SO-' + o.number);
        parents.push({so: o.number, soId: o.id, itemId: it.id, qty: rem, due: o.dueDate, week: w});
        return;
      }
      if (it.bom?.length) {
        if (opts.netFG) { if (fgLeft[it.id] == null) fgLeft[it.id] = Math.max(0, SY.onHand(it.id) + C.openWOQty(it.id)); const use = Math.min(fgLeft[it.id], rem); fgLeft[it.id] -= use; rem -= use; }
        parents.push({so: o.number, soId: o.id, itemId: it.id, qty: rem, due: o.dueDate, week: w});
        (it.custom ? Object.entries(SY.O.customParts(it.id, l.blend, 1)).map(([k, q]) => ({itemId: k, qty: q})) : it.bom).forEach(b => {
          const need = rem * b.qty; if (!need) return;
          ((gross[b.itemId] ||= [0, 0, 0, 0]))[w] += need;
          const fd = (firstDue[b.itemId] ||= [null, null, null, null]); if (!fd[w] || o.dueDate < fd[w]) fd[w] = o.dueDate < today ? today : o.dueDate;
          (peg[b.itemId] ||= []).push({so: o.number, parent: it.name, qty: need, due: o.dueDate});
        });
      } else if (it.type !== 'finished') {
        ((gross[it.id] ||= [0, 0, 0, 0]))[w] += rem;
        const fd = (firstDue[it.id] ||= [null, null, null, null]); if (!fd[w] || o.dueDate < fd[w]) fd[w] = o.dueDate < today ? today : o.dueDate;
        (peg[it.id] ||= []).push({so: o.number, parent: it.name + ' (resale)', qty: rem, due: o.dueDate});
      }
    });
  });
  if (opts.levels === 2) {
    // level 1 netting: finished candles on hand + open production orders, then planned pours released a production lead time early
    const PL = +SY.settings().productionLeadDays || 2;
    const wkOf = d => d <= weeks[0].end ? 0 : wk(d);
    Object.keys(pGross).forEach(pid => {
      const it = S.items[pid], g = pGross[pid];
      const sched = [0, 0, 0, 0];
      Object.values(S.productionOrders).filter(x => x.itemId === pid && ['Planned', 'In Progress'].includes(x.status)).forEach(x => { const w = wkOf(x.dueDate); if (w >= 0) sched[w] += x.status === 'Planned' ? x.qtyPlanned : x.qtyStarted; });
      let proj = SY.onHand(pid);
      const pol = C.policy(pid);
      const wkRows = weeks.map((W, i) => {
        const begin = proj, avail = begin + sched[i], net = Math.max(0, g[i] - avail);
        const planned = net > 0 ? (opts.lot === 'EOQ' ? Math.max(Math.ceil(net), Math.ceil(pol?.eoq || 0)) : Math.ceil(net)) : 0;
        const end = avail + planned - g[i]; proj = end;
        const due = (pDue[pid] || [])[i] || W.start, release = planned ? U.addDays(due, -PL) : null;
        return {begin, gross: g[i], receipts: sched[i], net, planned, end, reqDate: due, orderBy: release};
      });
      const first = wkRows.find(r => r.planned);
      prodPlan.push({it, onHand: SY.onHand(pid), L: PL, weeks: wkRows, gross: U.sum(g), receipts: U.sum(sched), totalPlanned: U.sum(wkRows, r => r.planned), firstOrder: first,
        status: !first ? 'Covered' : first.orderBy < today ? 'Expedite' : first.orderBy <= U.addDays(today, 1) ? 'Pour now' : 'Planned', peg: pPeg[pid] || []});
      // level 2: each planned pour needs its components on its release (pour) date
      wkRows.forEach(r => { if (!r.planned) return; const rd = r.orderBy < today ? today : r.orderBy, w = wkOf(rd); if (w < 0) return;
        it.bom.forEach(b => addComp(b.itemId, r.planned * b.qty, w, rd, {so: 'Planned pour', parent: `${it.name} ×${r.planned} (${(pPeg[pid] || []).join(', ')})`})); });
    });
    // production orders already planned (not yet released) will also pull components when they start
    Object.values(S.productionOrders).filter(x => x.status === 'Planned').forEach(x => { const it = S.items[x.itemId]; if (!it?.bom || it.custom) return;
      const rd0 = U.addDays(x.dueDate, -PL), rd = rd0 < today ? today : rd0, w = wkOf(rd); if (w < 0) return;
      it.bom.forEach(b => addComp(b.itemId, x.qtyPlanned * b.qty, w, rd, {so: 'WO-' + x.number, parent: `${it.name} ×${x.qtyPlanned} (planned)`})); });
    const rk = {Expedite: 0, 'Pour now': 1, Planned: 2, Covered: 3};
    prodPlan.sort((a, b) => rk[a.status] - rk[b.status] || a.it.name.localeCompare(b.it.name));
  }
  const rows = [];
  const ids = opts.showAll ? Object.values(S.items).filter(i => i.type !== 'finished').map(i => i.id) : Object.keys(gross);
  ids.forEach(id => {
    const it = S.items[id]; if (!it) return;
    const g = gross[id] || [0, 0, 0, 0];
    const receipts = [0, 0, 0, 0];
    Object.values(S.purchaseOrders).filter(p => ['Order Sent', 'Received'].includes(p.status)).forEach(p => p.lines.forEach(l => {
      if (l.itemId !== id) return; const rem = Math.max(0, l.qty - (l.received || 0)); if (!rem) return;
      const w = p.expectedDate <= weeks[0].end ? 0 : wk(p.expectedDate); if (w >= 0) receipts[w] += rem;
    }));
    const onHand = SY.onHand(id);
    const L = C.leadTime(it);
    const pol = C.policy(id);
    let proj = onHand;
    const wkRows = weeks.map((W, i) => {
      const begin = proj, avail = begin + receipts[i];
      const net = Math.max(0, g[i] - avail);
      let planned = 0;
      if (net > 0) planned = opts.lot === 'EOQ' ? Math.max(Math.ceil(net), Math.ceil(pol?.eoq || 0)) : Math.ceil(net);
      const end = avail + planned - g[i];
      proj = end;
      const reqDate = (firstDue[id] || [])[i] || W.start;
      const orderBy = planned ? U.addDays(reqDate, -L) : null;
      return {begin, gross: g[i], receipts: receipts[i], net, planned, end, reqDate, orderBy};
    });
    const totalPlanned = U.sum(wkRows, r => r.planned);
    const firstOrder = wkRows.find(r => r.planned);
    let status = 'Covered';
    if (firstOrder) status = firstOrder.orderBy < today ? 'Expedite' : firstOrder.orderBy <= U.addDays(today, 3) ? 'Order now' : 'Planned';
    rows.push({it, onHand, L, weeks: wkRows, gross: U.sum(g), receipts: U.sum(receipts), totalPlanned, firstOrder, status, peg: peg[id] || [], supplier: S.suppliers[it.supplierId]});
  });
  const rank = {Expedite: 0, 'Order now': 1, Planned: 2, Covered: 3};
  rows.sort((a, b) => rank[a.status] - rank[b.status] || a.it.name.localeCompare(b.it.name));
  return {weeks, rows, parents, horizonEnd, prodPlan, levels: opts.levels === 2 ? 2 : 1};
});

/* ---------- finance ---------- */
C.opexPerDay = () => U.sum(Object.values(SY.settings().opex || {})) * 12 / 365;
C.pnl = (from, to) => cached('pnl' + from + to, () => {
  const sbd = C.salesByDay(from, to);
  let gross = 0, disc = 0, ret = 0, cogs = 0, wo = 0, units = 0;
  Object.values(sbd).forEach(day => Object.values(day).forEach(v => { gross += v.gross; disc += v.disc; ret += v.ret; cogs += v.cogs; wo += v.wo; units += v.q; }));
  let tax = 0; Object.values(S.sales).forEach(s => { const d = (s.at || '').slice(0, 10); if (d >= from && d <= to) tax += +s.tax || 0; });
  // inventory adjustments (cycle count / damage) at cost
  let adj = 0; Object.values(S.moves).forEach(m => { const d = (m.at || '').slice(0, 10); if (m.type === 'adjust' && d >= from && d <= to) adj += -m.delta * (m.unitCost || 0); });
  const days = U.daysBetween(from, to) + 1;
  const opexLines = Object.entries(SY.settings().opex || {}).map(([k, v]) => [k, v * 12 / 365 * days]);
  const opex = U.sum(opexLines, x => x[1]);
  const netSales = gross - disc - ret;
  const gp = netSales - cogs;
  const writeoffs = wo + adj;
  const noi = gp - writeoffs - opex;
  return {from, to, days, gross, disc, ret, netSales, cogs, gp, gm: netSales ? gp / netSales : 0, writeoffs, adj, wo, opexLines, opex, noi, units, tax};
});

/* Open orders = placed but not yet picked up / fulfilled. Not revenue yet (recognized at pickup),
   but shown as booked sales so managers see what's coming. Values use the price after promo & rewards, cost at today's weighted average. */
C.openOrders = () => cached('open', () => {
  const rows = Object.entries(S.salesOrders).filter(([, o]) => o.status === 'Order Placed').map(([id, o]) => {
    let gross = 0, cogs = 0, units = 0;
    o.lines.forEach(l => { const q = Math.max(0, (+l.qty || 0) - (+l.fulfilled || 0)); if (!q) return; const it = SY.item(l.itemId); units += q; gross += q * (+l.price || it?.price || 0);
      let unit = +it?.avgCost || 0;
      if (it?.custom && SY.O.customParts) unit = U.sum(Object.entries(SY.O.customParts(l.itemId, l.blend, 1)), ([pid, pq]) => pq * (+SY.item(pid)?.avgCost || 0));
      if (l.parts) unit = U.sum(l.parts, p => p.qty * (+SY.item(p.itemId)?.avgCost || 0));
      cogs += q * unit; });
    const disc = gross * (+o.promoPct || 0) / 100 + ((o.saleIds || []).length ? 0 : Math.min(+o.rewardOff || 0, gross * (1 - (+o.promoPct || 0) / 100)));
    const net = gross - disc;
    return {id, o, units, gross, disc, net, cogs, gp: net - cogs, tax: net * (+SY.settings().taxRate || 0)};
  }).filter(r => r.units > 0);
  const t = k => U.sum(rows, r => r[k]);
  return {rows, count: rows.length, units: t('units'), gross: t('gross'), disc: t('disc'), net: t('net'), cogs: t('cogs'), gp: t('gp'), tax: t('tax')};
});

/* ---------- Transactions ledger (paper trail) ----------
   Every business event, rebuilt from its source document, with its effect on money and on stock.
   Money columns: rev (net sales), cogs, wo (inventory write-offs), inv (inventory $ on the balance sheet),
   cash (money in/out of the till or bank), ap (owed to suppliers), tax (sales tax owed to Utah), booked (orders placed, not revenue yet). */
C.ledger = (from, to) => cached('ledger' + from + to, () => {
  const ev = [], inR = at => { const d = (at || '').slice(0, 10); return d >= from && d <= to; };
  const movesBy = {}; Object.values(S.moves).forEach(m => (movesBy[m.ref] ||= []).push(m));
  const stockOf = (ref, filter = () => true) => (movesBy[ref] || []).filter(filter).map(m => ({itemId: m.itemId, locId: m.locId, qty: m.delta, cost: U.r2(m.delta * (m.unitCost || 0))}));
  const nm = id => SY.item(id)?.name || id, cust = id => S.customers[id]?.name || 'Walk-in';
  const push = e => ev.push({rev: 0, cogs: 0, wo: 0, inv: 0, cash: 0, ap: 0, tax: 0, booked: 0, stock: [], related: [], ...e});
  // 1) Register sales, picked-up orders, returns, exchanges
  Object.entries(S.sales).forEach(([id, s]) => { if (!inR(s.at)) return;
    const net = U.r2((s.subtotal || 0) - (s.discount || 0)), wo = U.r2(U.sum(s.lines || [], l => l.writeoff || 0)), stock = stockOf(id, m => Math.abs(m.delta) > 1e-9);
    (s.lines || []).filter(l => l.qty < 0 && l.disposition === 'scrap').forEach(l => stock.push({itemId: l.itemId, locId: s.locId, qty: 0, scrap: -l.qty, cost: 0}));
    const inv = stock.length ? U.r2(U.sum(stock, x => x.cost)) : -(s.cogs || 0);
    const kind = s.type === 'sale' ? (s.refOrder ? 'pickup' : 'sale') : s.type === 'exchange' || (s.lines || []).some(l => l.qty > 0) && (s.lines || []).some(l => l.qty < 0) ? 'exchange' : 'return';
    const so = s.refOrder ? S.salesOrders[s.refOrder] : null;
    const label = {sale: 'Register sale', pickup: `Order ${so ? 'SO-' + so.number : ''} picked up`, return: s.channel === 'Online return' ? 'Online return processed' : 'Return', exchange: 'Exchange'}[kind];
    push({id, at: s.at, kind, group: 'sales', label, ref: id, who: s.staff, party: cust(s.customerId), rev: net, cogs: s.cogs || 0, wo, inv, cash: s.total || 0, tax: s.tax || 0,
      stock, related: [s.refOrder, s.origId, ...(s.returned || []), s.rmaId].filter(Boolean),
      note: kind === 'pickup' ? 'Revenue is recognized now — the customer has the candles.' : kind === 'return' ? (wo ? 'Scrapped items: cost moves from COGS to write-offs.' : 'Restocked items go back into inventory at their cost.') : ''});
  });
  // 1b) Historical days (seeded sales history is kept as one summary per day, not individual receipts)
  const rate = +SY.settings().taxRate || 0;
  Object.values(S.history).forEach(m => Object.entries(m.days || {}).forEach(([d, items]) => { if (d < from || d > to) return;
    const rows = Object.entries(items), rev = U.r2(U.sum(rows, ([, v]) => v[1])), cogs = U.r2(U.sum(rows, ([, v]) => v[2])), units = U.sum(rows, ([, v]) => v[0]);
    if (!units) return;
    push({id: 'H:' + d, at: d + 'T20:00:00', kind: 'daysum', group: 'sales', label: `Store sales for the day · ${units} items (daily summary)`, ref: 'Daily summary', who: 'Register', party: '', rev, cogs, inv: -cogs, cash: U.r2(rev * (1 + rate)), tax: U.r2(rev * rate),
      stock: rows.sort((x, y) => y[1][0] - x[1][0]).map(([id, v]) => ({itemId: id, locId: 'STR', qty: -v[0], cost: -U.r2(v[2])})),
      note: 'Older sales history is stored as one total per day. Each item’s units sold, revenue and cost are listed below.'});
  }));
  // 2) Orders placed / cancelled (no revenue yet)
  Object.entries(S.salesOrders).forEach(([id, o]) => {
    const net = U.r2(U.sum(o.lines || [], l => l.qty * l.price) * (1 - (o.promoPct || 0) / 100) - (o.rewardOff || 0));
    if (inR(o.createdAt)) push({id: id + ':placed', at: o.createdAt, kind: 'order', group: 'orders', label: `${o.channel?.startsWith('Online') ? 'Online order' : 'Sales order'} SO-${o.number} placed`, ref: id, who: o.createdBy || cust(o.customerId), party: cust(o.customerId), booked: net,
      related: [...(o.saleIds || [])], note: 'Booked, not revenue yet. Shows under Open orders until it is picked up.',
      stock: (o.lines || []).map(l => ({itemId: l.itemId, locId: o.locId, qty: 0, reserve: l.qty}))});
    const cx = (o.history || []).find(h => h.status === 'Cancelled');
    if (cx && inR(cx.at)) push({id: id + ':cx', at: cx.at, kind: 'cancel', group: 'orders', label: `SO-${o.number} cancelled`, ref: id, who: cx.by, party: cust(o.customerId), booked: -net, note: 'Never became revenue, so nothing to reverse. Reserved stock is released.'});
  });
  // 3) Purchasing: received (inventory up, owed to supplier up) and paid (cash out, owed down)
  Object.entries(S.purchaseOrders).forEach(([id, po]) => { const sup = S.suppliers[po.supplierId]?.name || '';
    (po.receipts || []).forEach((r, k) => { const mv = (movesBy[id] || []).filter(m => m.type === 'receipt' && (m.at || '').slice(0, 10) === r.date);
      const at = mv[0]?.at || r.date + 'T12:00:00'; if (!inR(at)) return;
      const stock = r.lines.map(l => { const pl = po.lines.find(x => x.itemId === l.itemId); return {itemId: l.itemId, locId: r.locId, qty: l.qty, cost: U.r2(l.qty * (pl?.unitCost || 0))}; });
      const v = U.r2(U.sum(stock, x => x.cost));
      push({id: id + ':rcv' + k, at, kind: 'receive', group: 'purchasing', label: `${id} received from ${sup}`, ref: id, who: r.by, party: sup, inv: v, ap: v, stock, note: `Materials added to inventory at what we paid. We owe ${sup} until the bill is paid.`}); });
    if (po.paid && po.paidDate && inR(po.paidDate + 'T17:00:00')) { const v = U.r2(U.sum(po.lines, l => (l.received || 0) * l.unitCost));
      push({id: id + ':paid', at: po.paidDate + 'T17:00:00', kind: 'pay', group: 'purchasing', label: `Paid ${sup} for ${id}`, ref: id, who: '', party: sup, cash: -v, ap: -v, note: 'Cash goes out, and what we owe the supplier goes down by the same amount. Profit does not change.'}); }
  });
  // 4) Production: materials issued → work in process → finished candles
  Object.entries(S.productionOrders).forEach(([id, w]) => { const it = SY.item(w.itemId);
    if (w.startedAt && inR(w.startedAt)) { const stock = (w.consumed || []).map(c => ({itemId: c.itemId, locId: w.locId, qty: -c.qty, cost: -U.r2(c.qty * c.unitCost)}));
      push({id: id + ':start', at: w.startedAt, kind: 'issue', group: 'production', label: `${id} started · pouring ${w.qtyStarted} ${it?.name}`, ref: id, who: w.createdBy, party: SY.loc(w.locId)?.name, stock, inv: -U.r2(w.materialCost || 0), wip: U.r2(w.materialCost || 0),
        note: `Materials leave the shelf ($${U.r2(w.materialCost || 0).toFixed(2)}) and become work in process on the pouring table. No profit or cash changes — the value just changes form.`}); }
    if (w.finishedAt && inR(w.finishedAt)) { const v = U.r2((w.qtyGood || 0) * (w.unitCost || 0));
      push({id: id + ':done', at: w.finishedAt, kind: 'produce', group: 'production', label: `${id} finished · ${w.qtyGood} ${it?.name} into stock${w.qtyScrap ? `, ${w.qtyScrap} scrapped` : ''}`, ref: id, who: w.createdBy, party: SY.loc(w.locId)?.name,
        stock: [{itemId: w.itemId, locId: w.locId, qty: w.qtyGood || 0, cost: v}], inv: v, wip: -v,
        note: `Work in process comes back onto the shelf as ${w.qtyGood} finished candles at $${(w.unitCost || 0).toFixed(2)} each (material cost ÷ good units${w.qtyScrap ? '; scrap cost is spread over the good candles' : ''}).`}); }
  });
  // 5) Transfers, adjustments, cycle counts (from the stock ledger)
  const seen = new Set(Object.keys(S.sales).concat(Object.keys(S.purchaseOrders), Object.keys(S.productionOrders)));
  Object.entries(movesBy).forEach(([ref, ms]) => { if (seen.has(ref)) return; const at = ms[0].at; if (!inR(at)) return;
    const type = ms[0].type, stock = ms.map(m => ({itemId: m.itemId, locId: m.locId, qty: m.delta, cost: U.r2(m.delta * (m.unitCost || 0))})), inv = U.r2(U.sum(stock, x => x.cost));
    if (type === 'transfer') push({id: ref, at, kind: 'transfer', group: 'inventory', label: `Transfer ${ref.startsWith('TR-') ? ref : ''}`.trim() + ` · ${ms.filter(m => m.delta > 0).map(m => `${m.delta} ${nm(m.itemId)}`).slice(0, 3).join(', ')}`, ref, who: ms[0].by, party: '', stock, note: 'Stock moves between buildings. No money changes hands.'});
    else if (type === 'adjust') push({id: ref, at, kind: ref.startsWith('CC-') ? 'count' : 'adjust', group: 'inventory', label: ref.startsWith('CC-') ? `Cycle count ${ref}` : `Inventory adjustment · ${ms[0].reason || ''}`, ref, who: ms[0].by, party: '', stock, inv, wo: -inv,
      note: inv < 0 ? 'Lost or damaged stock: inventory goes down and the cost becomes a write-off expense.' : 'Found stock: inventory goes up and reduces write-off expense.'});
  });
  ev.forEach(e => { e.gp = U.r2(e.rev - e.cogs); e.wip ||= 0; });
  const RANK = {order: 1, sale: 2, pickup: 3, return: 4, exchange: 4, cancel: 5, receive: 1, pay: 2, issue: 1, produce: 2, transfer: 3, adjust: 3, count: 3, daysum: 0};
  return ev.sort((a, b) => a.at === b.at ? (RANK[b.kind] || 0) - (RANK[a.kind] || 0) : a.at < b.at ? 1 : -1);
});

C.valuation = () => cached('val', () => {
  const rows = SY.itemsList().map(it => {
    const byLoc = {}; SY.locList().forEach(l => byLoc[l.id] = SY.qty(it.id, l.id));
    const qty = U.sum(Object.values(byLoc));
    return {it, byLoc, qty, cost: it.avgCost || 0, value: qty * (it.avgCost || 0)};
  });
  const byLoc = {}; SY.locList().forEach(l => byLoc[l.id] = U.sum(rows, r => r.byLoc[l.id] * r.cost));
  const byType = {}; rows.forEach(r => byType[r.it.type] = (byType[r.it.type] || 0) + r.value);
  return {rows, byLoc, byType, total: U.sum(rows, r => r.value)};
});

C.turnover = (days = 90) => cached('turn' + days, () => {
  const to = U.today(), from = U.addDays(to, -(days - 1));
  const p = C.pnl(from, to);
  const val = C.valuation();
  // average inventory value: mean of (inventory value now) and (value at window start, rolled back through the inventory ledger)
  let ledgerIn = 0;  // net value of all stock movements logged during the window (receipts, production, returns, sales, adjustments)
  Object.values(S.moves).forEach(m => { const d = (m.at || '').slice(0, 10); if (d >= from && d <= to) ledgerIn += (m.delta || 0) * (m.unitCost || 0); });
  const begin = Math.max(0, val.total - ledgerIn);
  const avgInv = (begin + val.total) / 2;
  const annualCogs = p.cogs * 365 / days;
  const turns = avgInv > 0 ? annualCogs / avgInv : 0;
  const received = ledgerIn;
  const sbd = C.salesByDay(from, to);
  // units used in the window: products = units sold (net of returns); materials = what those candles consumed (BOM explosion, custom blends split by oil)
  const used = {}, add = (id, q) => used[id] = (used[id] || 0) + q;
  Object.values(sbd).forEach(d => Object.entries(d).forEach(([id, v]) => {
    const u = v.q + (v.kq || 0); add(id, u); const it = S.items[id];
    if (it?.custom) Object.entries(SY.O.customParts(id, null, 1)).forEach(([k, q]) => add(k, u * q));
    else (it?.bom || []).forEach(b => add(b.itemId, u * b.qty));
  }));
  // committed by open orders (placed, not yet picked up) — products directly, materials via BOM
  const committed = {};
  Object.values(S.salesOrders).filter(o => o.status === 'Order Placed').forEach(o => (o.lines || []).forEach(l => {
    const q = Math.max(0, (+l.qty || 0) - (+l.fulfilled || 0)); if (!q) return; const it = S.items[l.itemId];
    if (it?.custom) Object.entries(SY.O.customParts(l.itemId, l.blend, q)).forEach(([k, x]) => committed[k] = (committed[k] || 0) + x);
    else if (l.parts) l.parts.forEach(p => committed[p.itemId] = (committed[p.itemId] || 0) + q * p.qty);
    else { committed[l.itemId] = (committed[l.itemId] || 0) + q; }
  }));
  // per-item ledger rollback for the beginning quantity
  const netMove = {}; Object.values(S.moves).forEach(m => { const d = (m.at || '').slice(0, 10); if (d >= from && d <= to) netMove[m.itemId] = (netMove[m.itemId] || 0) + (m.delta || 0); });
  const byItem = val.rows.map(r => {
    const u = Math.max(0, used[r.it.id] || 0), daily = u / days;
    const beginQty = Math.max(0, r.qty - (netMove[r.it.id] || 0)), avgQty = (beginQty + r.qty) / 2, avgVal = avgQty * r.cost;
    const use = daily * 365 * r.cost;                       // annual usage at cost
    const com = committed[r.it.id] || 0, free = r.qty - com;
    return {...r, used: u, daily, beginQty, avgQty, avgVal, annualCogs: use, committed: com, free,
      turns: avgVal > 0 ? use / avgVal : 0, dos: daily > 0 ? r.qty / daily : Infinity, dosAfter: daily > 0 ? Math.max(0, free) / daily : Infinity};
  });
  const sec = type => { const rs = byItem.filter(r => r.it.type !== 'kit' && (type === 'other' ? !['component', 'finished'].includes(r.it.type) : r.it.type === type)), st = rs.filter(r => !r.it.custom);  // poured-to-order items hold no stock
    const use = U.sum(st, r => r.annualCogs), avg = U.sum(st, r => r.avgVal), now = U.sum(st, r => r.value);
    return {rows: rs, use, avg, value: now, turns: avg > 0 ? use / avg : 0, dio: use > 0 ? now / (use / 365) : Infinity, committedVal: U.sum(rs, r => r.committed * r.cost)}; };
  const sections = {component: sec('component'), finished: sec('finished'), other: sec('other')};
  return {days, from, to, cogs: p.cogs, annualCogs, begin, end: val.total, avgInv, turns, dio: turns ? 365 / turns : Infinity, byItem, received, sections};
});

/* ---------- supplier scorecard ---------- */
C.scorecard = supId => cached('sc' + supId, () => {
  const s = S.suppliers[supId]; if (!s) return null;
  const pos = Object.values(S.purchaseOrders).filter(p => p.supplierId === supId);
  const recd = pos.filter(p => p.receipts?.length);
  const firstRec = p => p.receipts.map(r => r.date).sort()[0];
  const onTime = recd.filter(p => firstRec(p) <= p.expectedDate).length;
  const lts = recd.map(p => U.daysBetween(p.orderDate, firstRec(p)));
  const ordered = U.sum(recd.filter(p => p.status === 'Closed' || p.lines.every(l => (l.received || 0) >= l.qty)), p => U.sum(p.lines, l => l.qty));
  const closedOrFull = recd.filter(p => p.status === 'Closed' || p.lines.every(l => (l.received || 0) >= l.qty));
  const got = U.sum(closedOrFull, p => U.sum(p.lines, l => Math.min(l.received || 0, l.qty)));
  const fill = ordered ? got / ordered : (recd.length ? 1 : null);
  const avgLT = lts.length ? U.mean(lts) : null;
  const today = U.today();
  const bills = recd.filter(p => !p.paid).map(p => {
    const amt = U.sum(p.lines, l => (l.received || 0) * l.unitCost);
    const due = p.dueDate || U.addDays(p.receivedDate || firstRec(p), s.netDays || 30);
    return {po: p, amt, due, overdue: due < today, daysLeft: U.daysBetween(today, due)};
  }).sort((a, b) => (a.due > b.due ? 1 : -1));
  const owed = U.sum(bills, b => b.amt), overdue = U.sum(bills.filter(b => b.overdue), b => b.amt);
  const onTimeRate = recd.length ? onTime / recd.length : null;
  const ltScore = avgLT == null ? null : Math.max(0, 1 - Math.max(0, avgLT - s.leadTimeDays) / Math.max(1, s.leadTimeDays));
  const parts = [[onTimeRate, 0.4], [fill, 0.35], [ltScore, 0.25]].filter(x => x[0] != null);
  const score = parts.length ? 100 * U.sum(parts, x => x[0] * x[1]) / U.sum(parts, x => x[1]) : null;
  const verdict = score == null ? 'No history' : score >= 90 ? 'Keep' : score >= 78 ? 'Watch' : 'Replace';
  const spend = U.sum(recd, p => U.sum(p.lines, l => (l.received || 0) * l.unitCost));
  const open = pos.filter(p => p.status === 'Order Sent').length;
  return {s, pos, recd, onTime, onTimeRate, avgLT, quoted: s.leadTimeDays, ltScore, fill, ordered, got, bills, owed, overdue, score, verdict, spend, open,
    trend: recd.sort((a, b) => (a.orderDate > b.orderDate ? 1 : -1)).map(p => ({po: p.number, date: p.orderDate, lt: U.daysBetween(p.orderDate, firstRec(p)), late: U.daysBetween(p.expectedDate, firstRec(p))}))};
});

/* ---------- production metrics ---------- */
C.production = (from, to) => cached('prod' + from + to, () => {
  const done = Object.values(S.productionOrders).filter(w => w.status === 'Completed' && w.finishedAt && w.finishedAt.slice(0, 10) >= from && w.finishedAt.slice(0, 10) <= to)
    .sort((a, b) => (a.finishedAt > b.finishedAt ? -1 : 1));
  const started = U.sum(done, w => w.qtyStarted), good = U.sum(done, w => w.qtyGood), scrap = U.sum(done, w => w.qtyScrap), rework = U.sum(done, w => w.qtyRework || 0);
  const hrs = done.map(w => U.hoursBetween(w.startedAt, w.finishedAt));
  const onTime = done.filter(w => w.finishedAt.slice(0, 10) <= w.dueDate).length;
  const reasons = {}; done.forEach(w => { if (w.qtyScrap) reasons[w.scrapReason || 'Unspecified'] = (reasons[w.scrapReason || 'Unspecified'] || 0) + w.qtyScrap; });
  const scrapCost = U.sum(done, w => w.qtyScrap * (w.materialCost / Math.max(1, w.qtyStarted)));
  const matCost = U.sum(done, w => w.materialCost);
  const byItem = {}; done.forEach(w => { const o = (byItem[w.itemId] ||= {orders: 0, started: 0, good: 0, scrap: 0}); o.orders++; o.started += w.qtyStarted; o.good += w.qtyGood; o.scrap += w.qtyScrap; });
  return {done, orders: done.length, started, good, scrap, rework, yield: started ? good / started : null, scrapRate: started ? scrap / started : null,
    fpy: started ? (good - rework) / started : null, reworkRate: started ? rework / started : null,
    avgCycle: hrs.length ? U.mean(hrs) : null, uph: U.sum(hrs) ? good / U.sum(hrs) : null, onTimeRate: done.length ? onTime / done.length : null,
    reasons, scrapCost, matCost, unitCost: good ? matCost / good : null, byItem};
});

/* ---------- sales reports ---------- */
C.salesReport = (from, to) => cached('sr' + from + to, () => {
  const sbd = C.salesByDay(from, to);
  const days = C.dateList(from, to).map(d => { const v = Object.values(sbd[d] || {}); return {d, rev: U.sum(v, x => x.rev), cogs: U.sum(v, x => x.cogs), units: U.sum(v.filter((x, i) => true), x => x.q)}; });
  const weeks = {}; days.forEach(x => { const w = U.weekStart(x.d); const o = (weeks[w] ||= {w, rev: 0, cogs: 0, units: 0}); o.rev += x.rev; o.cogs += x.cogs; o.units += x.units; });
  const items = {}; Object.values(sbd).forEach(d => Object.entries(d).forEach(([id, v]) => { const o = (items[id] ||= {id, q: 0, rev: 0, cogs: 0}); o.q += v.q; o.rev += v.rev; o.cogs += v.cogs; }));
  const top = Object.values(items).map(o => ({...o, it: S.items[o.id], gp: o.rev - o.cogs})).filter(o => o.it).sort((a, b) => b.rev - a.rev);
  const channels = {}; Object.values(S.sales).forEach(s => { const d = (s.at || '').slice(0, 10); if (d < from || d > to) return; channels[s.channel || 'POS'] = (channels[s.channel || 'POS'] || 0) + U.sum(s.lines || [], l => l.revenue); });
  let histRev = 0; Object.values(S.history).forEach(m => Object.entries(m.days || {}).forEach(([d, it]) => { if (d >= from && d <= to) histRev += U.sum(Object.values(it), v => v[1]); }));
  if (histRev) channels['Prior POS (imported history)'] = histRev;
  return {days, weeks: Object.values(weeks).sort((a, b) => (a.w > b.w ? 1 : -1)), top, channels, rev: U.sum(days, x => x.rev), cogs: U.sum(days, x => x.cogs)};
});

/* ---------- AI forecast hook ---------- */
C.forecastDaily = itemId => {
  const f = S.forecasts.latest; if (!f || !f.items) return null;
  const r = f.items[itemId]; if (!r) {
    // component: explode finished-good forecasts through BOMs
    let tot = 0, any = false;
    Object.entries(f.items).forEach(([pid, v]) => { const p = S.items[pid]; (p?.bom || []).forEach(b => { if (b.itemId === itemId) { tot += (v.daily || 0) * b.qty; any = true; } }); });
    return any ? tot : null;
  }
  return r.daily;
};

/* cycle-count accuracy: share of counted lines where the shelf matched the system */
C.countAccuracy = (days = 90) => cached('acc' + days, () => {
  const from = U.addDays(U.today(), -(days - 1));
  const cs = Object.values(S.counts).filter(c => (c.at || '').slice(0, 10) >= from).sort((a, b) => (a.at > b.at ? -1 : 1));
  const lines = cs.flatMap(c => c.lines || []);
  const matched = lines.filter(l => Math.abs(l.variance) < 1e-9).length;
  const lastByLoc = {}; Object.values(S.counts).forEach(c => { if (!lastByLoc[c.locId] || c.at > lastByLoc[c.locId]) lastByLoc[c.locId] = c.at; });
  return {counts: cs, sessions: cs.length, lines: lines.length, matched, accuracy: lines.length ? matched / lines.length : null,
    absValue: U.sum(lines, l => Math.abs(l.value || 0)), netValue: U.sum(lines, l => l.value || 0), lastByLoc};
});
/* restock suggestion: bring a location up to N days of demand from another location's stock */
C.restock = (from = 'STU', to = 'STR', days = 10) => SY.itemsList(i => (i.type === 'finished' && !i.custom) || i.type === 'resale').map(it => {
  const d = C.demandAll()[it.id]?.avg || 0, target = Math.ceil(d * days), have = SY.qty(it.id, to), avail = SY.qty(it.id, from);
  return {it, target, have, avail, qty: Math.max(0, Math.min(avail, target - have))};
}).filter(r => r.qty > 0);

/* low-stock list for dashboards & reports */
C.lowStock = (useForecast) => SY.itemsList().map(it => C.policy(it.id, {useForecast})).filter(p => p && p.below).sort((a, b) => (a.ip - a.rop) / Math.max(a.rop, 1) - (b.ip - b.rop) / Math.max(b.rop, 1));
}
