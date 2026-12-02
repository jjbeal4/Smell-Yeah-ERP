/* Purchasing Schedule — "what do we order next, how much, and when?"
   Reorder point (lead-time demand + safety stock) decides WHEN; EOQ decides HOW MUCH. Every number is explained. */
{
const SY = window.SY, U = SY.U, S = SY.state, UI = SY.UI, C = SY.C, O = SY.O, esc = U.esc;
const sc = () => UI.vs('sched', () => ({horizon: 30, sup: 'all'}));
const unit = it => it.uom === 'ea' ? (it.type === 'component' ? 'ea' : 'ea') : it.uom;
const qty = (q, it, d) => `${U.num(q, d ?? (it.uom === 'ea' ? 0 : 1))} <span class="muted small">${unit(it)}</span>`;

// one schedule row per purchased item
const plan = horizon => SY.itemsList(i => i.type !== 'finished' && S.suppliers[i.supplierId]).map(i => {
  const p = C.policy(i.id); if (!p || p.avg <= 0) return null;
  const orderBy = p.below ? U.today() : p.orderBy;
  const q = p.below ? Math.max(p.suggest, Math.ceil(p.eoq)) : Math.max(1, Math.ceil(p.eoq));
  const late = p.below && p.ip < p.avg * p.L;   // even ordering today, we'll dip into safety stock
  return {p, it: i, sup: S.suppliers[i.supplierId], orderBy, q, cost: q * (i.avgCost || 0), arrives: U.addDays(orderBy < U.today() ? U.today() : orderBy, p.L), late,
    daysLeft: p.avg > 0 ? p.onHand / p.avg : Infinity, ordersPerYear: p.eoq > 0 ? p.D / p.eoq : 0};
}).filter(r => r && r.orderBy && r.orderBy <= U.addDays(U.today(), horizon)).sort((a, b) => (a.orderBy > b.orderBy ? 1 : a.orderBy < b.orderBy ? -1 : a.daysLeft - b.daysLeft));

const whenLbl = d => { const n = U.daysBetween(U.today(), d); return n <= 0 ? '<b style="color:var(--bad)">Order today</b>' : n === 1 ? '<b>Tomorrow</b>' : n < 7 ? `<b>${U.parse(d).toLocaleDateString('en-US', {weekday: 'long'})}</b>` : U.fmtDate(d); };

UI.explainEOQ = id => {
  const it = SY.item(id), p = C.policy(id), set = SY.settings(), sup = S.suppliers[it.supplierId] || {};
  const r = plan(3650).find(x => x.it.id === id);
  const u = unit(it), m = (v, d = 2) => U.money(v, d), n = (v, d = 1) => U.num(v, d);
  const step = (k, title, body) => `<div class="fstep"><div class="fs-n">${k}</div><div style="flex:1"><b>${title}</b><div class="small" style="margin-top:2px">${body}</div></div></div>`;
  UI.modal({title: `How we decide: ${esc(it.name)}`, wide: true, body: `<div class="stack">
    <div class="note">Two questions: <b>WHEN</b> to order (the reorder point) and <b>HOW MUCH</b> to order (the economic order quantity, EOQ).</div>
    <h3 style="margin:0">WHEN — the reorder point</h3>
    ${step(1, 'How fast we use it', `Average daily usage <b>d̄ = ${n(p.avg, 2)} ${u}/day</b> — from the candles we actually sold in the last ${set.lookbackDays || 90} days × how much of this goes into each candle.`)}
    ${step(2, 'How long the supplier takes', `${esc(sup.name || '')} lead time <b>L = ${p.L} days</b> (${esc(sup.terms || '')}).`)}
    ${step(3, 'What we burn while we wait', `Lead-time demand = d̄ × L = ${n(p.avg, 2)} × ${p.L} = <b>${n(p.avg * p.L)} ${u}</b>`)}
    ${step(4, 'Cushion for busy days', `Safety stock = z × σ × √L = ${p.z} × ${n(p.sd, 2)} × √${p.L} = <b>${n(p.ss)} ${u}</b> <span class="muted">(z ${p.z} ≈ ${p.z >= 1.64 && p.z < 1.66 ? '95%' : 'chosen'} service level; σ = day-to-day swing in usage)</span>`)}
    ${step(5, 'Reorder point', `ROP = lead-time demand + safety stock = ${n(p.avg * p.L)} + ${n(p.ss)} = <b>${n(p.rop)} ${u}</b>. When our position drops to this, we order.`)}
    ${step(6, 'Where we are now', `Inventory position = on hand ${n(p.onHand)} + already on order ${n(p.onOrder)} − promised to orders ${n(p.allocated)} = <b>${n(p.ip)} ${u}</b>`)}
    ${step(7, 'So we order on…', p.below ? `Position ${n(p.ip)} ≤ ROP ${n(p.rop)} → <b style="color:var(--bad)">order today</b>.` : `(${n(p.ip)} − ${n(p.rop)}) ÷ ${n(p.avg, 2)} per day = ${n((p.ip - p.rop) / p.avg, 0)} days → <b>order by ${U.fmtDate(r?.orderBy || p.orderBy)}</b>.`)}
    <h3 style="margin:8px 0 0">HOW MUCH — the EOQ</h3>
    ${step(8, 'Yearly demand', `D = d̄ × 365 = <b>${n(p.D, 0)} ${u} per year</b>`)}
    ${step(9, 'Cost to place one order', `S = <b>${m(p.S)}</b> per order (paperwork, shipping, receiving — editable in Replenishment)`)}
    ${step(10, 'Cost to hold one unit for a year', `H = ${U.pct(+set.holdingCostPct || .25)} of unit cost ${m(it.avgCost, it.avgCost < 1 ? 3 : 2)} = <b>${m(p.H, 3)}</b> per ${u} per year (storage, insurance, money tied up)`)}
    ${step(11, 'EOQ', `√(2 × D × S ÷ H) = √(2 × ${n(p.D, 0)} × ${p.S} ÷ ${n(p.H, 3)}) = <b>${n(p.eoq, 0)} ${u}</b> per order${r && r.q > Math.ceil(p.eoq) ? ` — this time ${n(r.q, 0)} to get back above the reorder point` : ''}.`)}
    ${step(12, 'Why that number', `About <b>${n(p.D / Math.max(p.eoq, 1), 1)} orders a year</b> (one every ~${n(365 / Math.max(p.D / Math.max(p.eoq, 1), .01), 0)} days). At the EOQ, yearly ordering cost ${m(p.annualOrderCost, 0)} ≈ yearly holding cost ${m(p.annualHoldCost, 0)} — the cheapest total.`)}
    ${r ? `<div class="note"><b>Bottom line:</b> order <b>${n(r.q, 0)} ${u}</b> of ${esc(it.name)} from ${esc(sup.name)} ${U.daysBetween(U.today(), r.orderBy) <= 0 ? '<b>today</b>' : 'by <b>' + U.fmtDate(r.orderBy) + '</b>'} → arrives about ${U.fmtDate(r.arrives)} · ${m(r.cost)}.</div>` : ''}</div>`});
};

UI.register('schedule', {title: 'Purchasing Schedule', sub: 'What to order next, how much, and when · reorder point + EOQ', icon: 'po', nav: 'Purchasing Schedule',
  render() {
    const st = sc(), all = plan(st.horizon), rows = all.filter(r => st.sup === 'all' || r.sup.id === st.sup);
    const today = rows.filter(r => U.daysBetween(U.today(), r.orderBy) <= 0), week = rows.filter(r => r.orderBy <= U.addDays(U.today(), 7));
    const next = rows[0];
    const bySup = {}; rows.forEach(r => (bySup[r.sup.id] ||= []).push(r));
    const sups = Object.values(S.suppliers).filter(s => all.some(r => r.sup.id === s.id));
    return `<div class="grid g4" style="margin-bottom:14px">
        ${next ? UI.kpi('Order next', `${U.num(next.q, 0)} ${unit(next.it)}`, `${esc(next.it.name)} · ${U.daysBetween(U.today(), next.orderBy) <= 0 ? 'today' : 'by ' + U.fmtShort(next.orderBy)}`, 'accent') : UI.kpi('Order next', 'Nothing due', `in the next ${st.horizon} days`, 'accent')}
        ${UI.kpi('Due today', today.length, today.length ? U.money(U.sum(today, r => r.cost), 0) + ' to spend' : 'all caught up')}
        ${UI.kpi('Due this week', week.length, U.money(U.sum(week, r => r.cost), 0) + ' total')}
        ${UI.kpi(`Next ${st.horizon} days`, rows.length + ' orders', U.money(U.sum(rows, r => r.cost), 0) + ' planned spend')}</div>
      <div class="note small" style="margin-bottom:12px"><b>How to read this:</b> each line is the next order for one material. <b>When</b> = the day our stock position hits its reorder point (usage during the supplier’s lead time + a safety cushion). <b>How much</b> = the EOQ, the order size with the lowest total ordering + holding cost. <b>Click any row</b> to see the math step by step.</div>
      <div class="toolbar"><div class="seg">${[7, 14, 30, 60].map(d => `<button data-hz="${d}" class="${st.horizon === d ? 'on' : ''}">Next ${d} days</button>`).join('')}</div>
        <select id="sc-sup" style="width:auto"><option value="all">All suppliers</option>${sups.map(s => `<option value="${s.id}" ${st.sup === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select><span style="flex:1"></span>${UI.csvBtn('purchasing-schedule')}</div>
      <div class="tw"><table style="font-size:13px"><thead><tr><th>Order by</th><th>Material</th><th>Supplier</th><th class="n">Position now</th><th class="n">Reorder point</th><th class="n">Order qty (EOQ)</th><th class="n">Cost</th><th>Arrives</th><th class="n">Days left on hand</th></tr></thead><tbody>
      ${rows.map(r => `<tr data-eoq="${r.it.id}" style="cursor:pointer"><td class="nowrap">${whenLbl(r.orderBy)}</td><td><b>${esc(r.it.name)}</b>${r.late ? '<div class="small" style="color:var(--bad)">Already into safety stock</div>' : ''}</td><td class="small">${esc(r.sup.name)}<div class="muted">${r.p.L}-day lead time</div></td>
        <td class="n">${qty(r.p.ip, r.it)}</td><td class="n">${qty(r.p.rop, r.it)}</td><td class="n"><b>${qty(r.q, r.it, 0)}</b></td><td class="n">${U.money(r.cost)}</td><td class="small nowrap">${U.fmtShort(r.arrives)}</td><td class="n">${isFinite(r.daysLeft) ? U.num(r.daysLeft, 0) : '∞'}</td></tr>`).join('') || `<tr><td colspan="9" class="empty">Nothing needs ordering in the next ${st.horizon} days.</td></tr>`}
      </tbody>${rows.length ? `<tfoot><tr><td colspan="6">${rows.length} orders planned</td><td class="n">${U.money(U.sum(rows, r => r.cost))}</td><td colspan="2"></td></tr></tfoot>` : ''}</table></div>
      ${Object.keys(bySup).length ? `<h3 style="margin-top:18px">Turn it into purchase orders</h3><p class="small muted" style="margin-top:-6px">One PO per supplier, for everything due from them in the next 7 days.</p>
      <div class="grid g3">${Object.entries(bySup).map(([sid, rs]) => { const due = rs.filter(r => r.orderBy <= U.addDays(U.today(), 7));
        return `<div class="card"><div class="row between"><b>${esc(S.suppliers[sid].name)}</b><span class="small muted">${esc(S.suppliers[sid].terms || '')}</span></div>
          <div class="small" style="margin:6px 0">${rs.map(r => `${U.num(r.q, 0)} ${unit(r.it)} ${esc(r.it.name)} <span class="muted">· ${U.daysBetween(U.today(), r.orderBy) <= 0 ? 'today' : U.fmtShort(r.orderBy)}</span>`).join('<br>')}</div>
          ${due.length ? `<button class="btn sm pri" data-mkpo="${sid}">Create PO · ${due.length} item${due.length > 1 ? 's' : ''} · ${U.money(U.sum(due, r => r.cost), 0)}</button>` : '<span class="small muted">Nothing due this week</span>'}</div>`; }).join('')}</div>` : ''}`;
  },
  after(el) {
    const st = sc();
    el.querySelectorAll('[data-hz]').forEach(b => b.onclick = () => { st.horizon = +b.dataset.hz; UI.render(true); });
    el.querySelector('#sc-sup').onchange = e => { st.sup = e.target.value; UI.render(true); };
    el.querySelectorAll('[data-eoq]').forEach(r => r.onclick = () => UI.explainEOQ(r.dataset.eoq));
    el.querySelectorAll('[data-mkpo]').forEach(b => b.onclick = () => UI.run(b, async () => {
      const due = plan(7).filter(r => r.sup.id === b.dataset.mkpo);
      const po = await O.createPO({supplierId: b.dataset.mkpo, lines: due.map(r => ({itemId: r.it.id, qty: r.q, unitCost: r.it.avgCost})), send: false, notes: 'From Purchasing Schedule (EOQ)'});
      UI.toast(`${po.id} created as a draft — review and send it on Purchase Orders`);
    }, null));
  }});
}
