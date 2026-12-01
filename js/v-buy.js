/* Smell Yeah! ERP — Purchase Orders, Suppliers & Scorecards, Replenishment (ROP / EOQ / periodic review), MRP */
{
const SY = window.SY, U = SY.U, S = SY.state, UI = SY.UI, C = SY.C, O = SY.O, esc = U.esc;

/* ================= PURCHASE ORDERS ================= */
const pst = () => UI.vs('po', {f: 'open'});
const onTimeBadge = p => { if (!p.receivedDate) return p.status === 'Order Sent' && p.expectedDate < U.today() ? UI.badge(`${U.daysBetween(p.expectedDate, U.today())}d overdue`, 'bad') : ''; const d = U.daysBetween(p.expectedDate, p.receivedDate); return d <= 0 ? UI.badge(d < 0 ? `${-d}d early` : 'On time', 'ok') : UI.badge(`${d}d late`, 'bad'); };
const poValue = p => U.sum(p.lines, l => l.qty * l.unitCost);
UI.register('purchasing', {title: 'Purchase Orders', sub: 'Order Sent → Received → Closed · expected date = order date + supplier lead time', icon: 'po',
  onScan: it => { const p = Object.values(S.purchaseOrders).find(p => p.status === 'Order Sent' && p.lines.some(l => l.itemId === it.id && l.qty > (l.received || 0))); if (p) UI.receiveForm(p.id, it.id); else UI.toast('No open PO for ' + it.name, 'bad'); },
  render() {
    const st = pst();
    const rows = Object.values(S.purchaseOrders).sort((a, b) => b.number - a.number).filter(p => st.f === 'all' || (st.f === 'open' ? ['Order Sent', 'Draft'].includes(p.status) : st.f === 'recv' ? p.status === 'Received' : p.status === 'Closed'));
    return `<div class="toolbar"><div class="seg">${[['open', 'Open'], ['recv', 'Received'], ['closed', 'Closed'], ['all', 'All']].map(([k, l]) => `<button data-f="${k}" class="${st.f === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <span style="flex:1"></span><button class="btn scanbtn" data-scan>${UI.icon('scan')} Scan to receive</button><button class="btn pri" data-new>${UI.icon('plus')} New purchase order</button></div>
      ${UI.table([{h: 'PO', f: p => `<b>PO-${p.number}</b>`}, {h: 'Supplier', f: p => esc(S.suppliers[p.supplierId]?.name)}, {h: 'Ordered', f: p => `<span class="nowrap">${U.fmtShort(p.orderDate)}</span>`},
        {h: 'Expected', f: p => `<span class="nowrap">${U.fmtShort(p.expectedDate)}</span>`}, {h: 'Received', f: p => `<span class="nowrap">${U.fmtShort(p.receivedDate)}</span>`}, {h: 'Delivery', f: onTimeBadge},
        {h: 'Lines', f: p => p.lines.map(l => `${U.num(l.received || 0)}/${U.num(l.qty)} ${esc(SY.item(l.itemId)?.name)}`).join('<br>')}, {h: 'Value', n: 1, f: p => U.money(poValue(p))},
        {h: 'Payment', f: p => p.paid ? UI.badge('Paid', 'ok') : p.dueDate ? UI.badge(`Due ${U.fmtShort(p.dueDate)}`, p.dueDate < U.today() ? 'bad' : 'warn') : ''}, {h: 'Status', f: p => UI.status(p.status) + (p.partial ? ' ' + UI.badge('partial', 'warn') : '')}],
        rows, {click: 1, key: p => p.id, empty: 'No purchase orders here.'})}`;
  },
  after(el) {
    el.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { pst().f = b.dataset.f; UI.render(true); });
    el.querySelector('[data-new]').onclick = () => poForm();
    el.querySelector('[data-scan]').onclick = () => UI.scan({title: 'Scan to receive', onCode: it => UI.views.purchasing.onScan(it)});
    el.querySelectorAll('tr.click').forEach(tr => tr.onclick = () => poDetail(tr.dataset.k));
  }});

const poForm = (pref = {}) => {
  let sup = pref.supplierId || Object.keys(S.suppliers)[0];
  const lines = pref.lines || [];
  const m = UI.modal({title: 'New purchase order', wide: true, body: `<div class="stack"><div class="fields"><div><label for="p-s">Supplier</label><select id="p-s">${UI.supOptions(sup)}</select></div>
    <div><label for="p-l">Receive into</label><select id="p-l">${UI.locOptions('WH')}</select></div><div><label for="p-d">Order date</label><input id="p-d" type="date" value="${U.today()}"></div></div>
    <div data-info class="note"></div><div data-lines class="stack"></div><button class="btn sm" data-add>${UI.icon('plus')} Add line</button></div>`,
    foot: `<button class="btn" data-x>Cancel</button><button class="btn" data-draft>Save draft</button><button class="btn pri" data-send>Create & send</button>`});
  const supItems = () => SY.itemsList(i => i.supplierId === sup);
  const draw = () => {
    const s = S.suppliers[sup], od = m.$('#p-d').value;
    m.$('[data-info]').innerHTML = `${esc(s.name)} · quoted lead time <b>${s.leadTimeDays} days</b> → expected receipt <b>${U.fmtDate(U.addDays(od, s.leadTimeDays))}</b> · terms ${esc(s.terms)}`;
    if (!lines.length) supItems().slice(0, 1).forEach(i => lines.push({itemId: i.id, qty: Math.ceil(C.policy(i.id).eoq) || 1, unitCost: i.avgCost}));
    m.$('[data-lines]').innerHTML = `<div class="row small muted"><span style="flex:3">Item</span><span style="width:110px">Qty</span><span style="width:120px">Unit cost</span><span style="width:110px" class="right">Line</span><span style="width:40px"></span></div>` + lines.map((l, i) => {
      const p = C.policy(l.itemId);
      return `<div><div class="row"><select data-i="${i}" style="flex:3">${UI.itemOptions(x => x.type !== 'finished', l.itemId)}</select><input data-q="${i}" type="number" step="any" value="${l.qty}" style="width:110px"><input data-c="${i}" type="number" step="0.0001" value="${l.unitCost}" style="width:120px"><b style="width:110px" class="right">${U.money(l.qty * l.unitCost)}</b><button class="btn sm ghost" data-r="${i}">✕</button></div>
        <div class="small muted">EOQ ${U.num(p.eoq, 0)} · reorder point ${U.num(p.rop, 1)} · position ${U.num(p.ip, 1)} ${SY.item(l.itemId).supplierId !== sup ? UI.badge('usually from ' + (S.suppliers[SY.item(l.itemId).supplierId]?.name || '—'), 'warn') : ''}</div></div>`; }).join('') +
      `<div class="row end"><b>Total ${U.money(U.sum(lines, l => l.qty * l.unitCost))}</b></div>`;
    m.$$('[data-i]').forEach(s => s.onchange = () => { const l = lines[s.dataset.i]; l.itemId = s.value; l.unitCost = SY.item(s.value).avgCost; l.qty = Math.ceil(C.policy(s.value).eoq) || 1; draw(); });
    m.$$('[data-q]').forEach(s => s.onchange = () => { lines[s.dataset.q].qty = +s.value; draw(); });
    m.$$('[data-c]').forEach(s => s.onchange = () => { lines[s.dataset.c].unitCost = +s.value; draw(); });
    m.$$('[data-r]').forEach(s => s.onclick = () => { lines.splice(s.dataset.r, 1); draw(); });
  };
  m.$('#p-s').onchange = e => { sup = e.target.value; lines.length = 0; draw(); };
  m.$('#p-d').onchange = draw;
  m.$('[data-add]').onclick = () => { const used = new Set(lines.map(l => l.itemId)); const i = supItems().find(x => !used.has(x.id)) || SY.itemsList(x => x.type !== 'finished')[0]; lines.push({itemId: i.id, qty: Math.ceil(C.policy(i.id).eoq) || 1, unitCost: i.avgCost}); draw(); };
  m.$('[data-x]').onclick = m.close;
  const save = send => e => UI.run(e.currentTarget, async () => { const r = await O.createPO({supplierId: sup, lines, locId: m.$('#p-l').value, orderDate: m.$('#p-d').value, send}); m.close(); if (send) sendView(r.id); return r; }, r => `PO-${r.number} ${send ? 'sent' : 'saved as draft'}`);
  m.$('[data-draft]').onclick = save(false); m.$('[data-send]').onclick = save(true);
  draw();
};
UI.poForm = poForm;
const poText = p => { const s = S.suppliers[p.supplierId]; return `PURCHASE ORDER PO-${p.number}\nSmell Yeah! Candles · Provo, UT\nTo: ${s.name} (${s.contact}, ${s.email})\nOrder date: ${U.fmtDate(p.orderDate)}\nRequested delivery: ${U.fmtDate(p.expectedDate)} (quoted lead time ${s.leadTimeDays} days)\nTerms: ${s.terms}\nShip to: ${SY.loc(p.locId).name}\n\n${p.lines.map(l => `${U.num(l.qty)} ${SY.item(l.itemId).uom}  ${SY.item(l.itemId).name}  @ ${U.money(l.unitCost, 4)}  = ${U.money(l.qty * l.unitCost)}`).join('\n')}\n\nTOTAL ${U.money(poValue(p))}\n\nPlease confirm receipt of this order. Thank you!`; };
const sendView = id => { const p = S.purchaseOrders[id]; const s = S.suppliers[p.supplierId];
  const mail = `mailto:${encodeURIComponent(s.email)}?subject=${encodeURIComponent(`Purchase Order PO-${p.number} from Smell Yeah! Candles`)}&body=${encodeURIComponent(poText(p))}`;
  const m = UI.modal({title: `PO-${p.number} sent to ${esc(s.name)}`, body: `<p class="muted small">Email it to <b>${esc(s.email)}</b> with one click, or copy the text.</p><pre class="formula" style="white-space:pre-wrap">${esc(poText(p))}</pre>`, foot: `<button class="btn" data-c>Copy PO text</button><a class="btn pri" href="${mail}" target="_blank" rel="noopener">Email to supplier</a>`});
  m.$('[data-c]').onclick = () => navigator.clipboard?.writeText(poText(p)).then(() => UI.toast('Copied'), () => UI.toast('Select the text and copy it', 'bad')); };
const poDetail = id => {
  const p = S.purchaseOrders[id], s = S.suppliers[p.supplierId];
  const m = UI.modal({title: `PO-${p.number} · ${esc(s.name)}`, wide: true, body: `<div class="stack"><div class="row">${UI.status(p.status)} ${onTimeBadge(p)} <span class="muted small">Ordered ${U.fmtDate(p.orderDate)} · expected ${U.fmtDate(p.expectedDate)} · ${esc(s.terms)}</span></div>
    ${UI.table([{h: 'Item', f: l => esc(SY.item(l.itemId)?.name)}, {h: 'Ordered', n: 1, f: l => UI.qtyFmt(l.qty, SY.item(l.itemId))}, {h: 'Received', n: 1, f: l => UI.qtyFmt(l.received || 0, SY.item(l.itemId))}, {h: 'Fill', n: 1, f: l => U.pct((l.received || 0) / l.qty, 0)}, {h: 'Unit cost', n: 1, f: l => U.money(l.unitCost, 4)}, {h: 'Price variance', n: 1, f: l => { const it = SY.item(l.itemId), base = it?.stdCost || it?.avgCost || 0; if (!base) return '—'; const v = (l.unitCost - base) / base; return `<span style="color:var(${v > 0.02 ? '--bad' : v < -0.02 ? '--ok' : '--muted'})">${v >= 0 ? '+' : ''}${U.pct(v, 1)}</span><div class="small muted">${U.money((l.unitCost - base) * l.qty)}</div>`; }}, {h: 'Line', n: 1, f: l => U.money(l.qty * l.unitCost)}], p.lines, {foot: `<td colspan="6">Total</td><td class="n">${U.money(poValue(p))}</td>`})}
    <p class="small muted" style="margin:0">Price variance compares the PO price with the item’s standard cost (positive = paid more than standard).</p>
    ${p.receipts?.length ? `<h3>Receipts</h3>${p.receipts.map(r => `<div class="small">${U.fmtDate(r.date)} into ${esc(SY.loc(r.locId)?.name)} by ${esc(r.by)}: ${r.lines.map(l => `${U.num(l.qty)} ${esc(SY.item(l.itemId)?.name)}`).join(', ')}</div>`).join('')}` : ''}
    ${p.receivedDate ? `<div class="note">Quoted lead time ${s.leadTimeDays} days · actual ${U.daysBetween(p.orderDate, p.receivedDate)} days · invoice ${p.paid ? `paid ${U.fmtDate(p.paidDate)}` : `due ${U.fmtDate(p.dueDate)} (${esc(s.terms)} from receipt)`}</div>` : ''}</div>`,
    foot: [p.status === 'Draft' ? '<button class="btn pri" data-send>Send to supplier</button>' : '', p.status === 'Order Sent' ? '<button class="btn" data-text>View PO text</button><button class="btn pri" data-recv>Receive items</button>' : '',
      p.status === 'Received' || (p.status === 'Order Sent' && p.partial) ? '<button class="btn" data-close>Close PO</button>' : '', p.receivedDate && !p.paid ? '<button class="btn" data-pay>Mark invoice paid</button>' : ''].join('')});
  m.$('[data-send]') && (m.$('[data-send]').onclick = e => UI.run(e.currentTarget, async () => { await O.sendPO(id); m.close(); sendView(id); }));
  m.$('[data-text]') && (m.$('[data-text]').onclick = () => sendView(id));
  m.$('[data-recv]') && (m.$('[data-recv]').onclick = () => { m.close(); UI.receiveForm(id); });
  m.$('[data-close]') && (m.$('[data-close]').onclick = e => UI.run(e.currentTarget, async () => { await O.closePO(id); m.close(); }, 'PO closed'));
  m.$('[data-pay]') && (m.$('[data-pay]').onclick = e => UI.run(e.currentTarget, async () => { await O.payPO(id); m.close(); }, 'Payment recorded'));
};
UI.receiveForm = (id, focusItem) => {
  const p = S.purchaseOrders[id];
  const q = {}; p.lines.forEach(l => q[l.itemId] = focusItem && focusItem !== l.itemId ? 0 : Math.max(0, l.qty - (l.received || 0)));
  const m = UI.modal({title: `Receive PO-${p.number}`, body: `<div class="stack"><div class="fields"><div><label for="rc-l">Receive into</label><select id="rc-l">${UI.locOptions(p.locId || 'WH')}</select></div><div><label for="rc-d">Receipt date</label><input id="rc-d" type="date" value="${U.today()}"></div></div>
    <div data-ot class="note"></div>${p.lines.map(l => `<div class="row"><b style="flex:1">${esc(SY.item(l.itemId).name)}</b><span class="small muted">${U.num(l.received || 0)} of ${U.num(l.qty)} received</span><input data-q="${l.itemId}" type="number" step="any" min="0" value="${q[l.itemId]}" style="width:110px"></div>`).join('')}
    <button class="btn scanbtn" data-scan>${UI.icon('scan')} Scan items as they come off the truck</button></div>`,
    foot: `<button class="btn" data-x>Cancel</button><button class="btn pri" data-go>Post receipt</button>`});
  const ot = () => { const d = U.daysBetween(p.expectedDate, m.$('#rc-d').value); m.$('[data-ot]').innerHTML = `Expected ${U.fmtDate(p.expectedDate)} → this receipt is <b>${d <= 0 ? 'on time' : d + ' day' + (d > 1 ? 's' : '') + ' late'}</b>. Actual lead time ${U.daysBetween(p.orderDate, m.$('#rc-d').value)} days vs quoted ${S.suppliers[p.supplierId].leadTimeDays}.`; };
  m.$('#rc-d').onchange = ot; ot();
  m.$('[data-scan]').onclick = () => UI.scan({title: 'Scan received item', keepOpen: true, hint: 'Each scan adds 1 to that line.', onCode: it => { const i = m.$(`[data-q="${it.id}"]`); if (!i) { UI.toast(it.name + ' is not on this PO', 'bad'); return; } if (focusItem !== undefined && !m._scanned) { m.$$('[data-q]').forEach(x => x.value = 0); m._scanned = 1; } i.value = (+i.value || 0) + 1; }});
  m.$('[data-x]').onclick = m.close;
  m.$('[data-go]').onclick = e => UI.run(e.currentTarget, async () => { const qs = {}; m.$$('[data-q]').forEach(i => qs[i.dataset.q] = +i.value); await O.receivePO({id, locId: m.$('#rc-l').value, date: m.$('#rc-d').value, qtys: qs}); m.close(); }, 'Receipt posted — inventory and average cost updated');
};

/* ================= SUPPLIERS & SCORECARDS ================= */
UI.register('suppliers', {title: 'Suppliers & Scorecards', sub: 'Computed from purchase-order history: on-time rate, actual vs quoted lead time, fill rate, payables', icon: 'sup',
  render() {
    const cards = Object.values(S.suppliers).map(s => C.scorecard(s.id)).sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
    const owed = U.sum(cards, c => c.owed), over = U.sum(cards, c => c.overdue);
    return `<div class="grid g4" style="margin-bottom:14px">${UI.kpi('Suppliers', cards.length, `${cards.filter(c => c.verdict === 'Keep').length} keep · ${cards.filter(c => c.verdict === 'Watch').length} watch · ${cards.filter(c => c.verdict === 'Replace').length} replace`)}
      ${UI.kpi('Owed to suppliers', U.money(owed, 0), `${U.money(over, 0)} overdue`, 'accent')}${UI.kpi('On-time delivery (all)', U.pct(U.sum(cards, c => c.onTime) / Math.max(1, U.sum(cards, c => c.recd.length))), `${U.sum(cards, c => c.recd.length)} received POs`)}
      ${UI.kpi('Spend, all history', U.money(U.sum(cards, c => c.spend), 0), 'received value')}</div>
      <div class="row end" style="margin-bottom:10px"><button class="btn pri" data-new>${UI.icon('plus')} Add supplier</button></div>
      <div class="grid g3">${cards.map(c => `<div class="card click" data-s="${c.s.id}" style="cursor:pointer"><div class="card-h"><div><h3 style="margin:0">${esc(c.s.name)}</h3><span class="small muted">${esc(c.s.contact)} · ${esc(c.s.terms)}</span></div>${UI.status(c.verdict)}</div>
        <div class="row" style="align-items:flex-end;gap:16px;margin-bottom:10px"><div class="score" style="color:var(${c.verdict === 'Keep' ? '--ok' : c.verdict === 'Watch' ? '--warn' : '--bad'})">${c.score == null ? '—' : Math.round(c.score)}</div><span class="small muted">overall rating / 100<br>${c.recd.length} received POs · ${c.open} open</span></div>
        ${meter('On-time delivery', c.onTimeRate, U.pct(c.onTimeRate, 0))}${meter('Fill rate (received ÷ ordered)', c.fill, U.pct(c.fill, 1))}
        ${meter('Lead time accuracy', c.ltScore, c.avgLT == null ? '—' : `${c.avgLT.toFixed(1)}d actual vs ${c.quoted}d quoted`)}
        <div class="row between small" style="margin-top:8px"><span>Owed</span><b>${U.money(c.owed)}</b></div><div class="row between small"><span>Next payment due</span><b style="color:var(${c.bills[0]?.overdue ? '--bad' : '--ink'})">${c.bills[0] ? U.fmtShort(c.bills[0].due) + ' · ' + U.money(c.bills[0].amt, 0) : '—'}</b></div></div>`).join('')}</div>
      <p class="small muted" style="margin-top:12px">Rating = 40% on-time rate + 35% fill rate + 25% lead-time accuracy (1 − days late ÷ quoted). Keep ≥ 90 · Watch 78–89 · Replace &lt; 78.</p>`;
  },
  after(el) { el.querySelectorAll('[data-s]').forEach(c => c.onclick = () => supDetail(c.dataset.s)); el.querySelector('[data-new]').onclick = () => supEdit(); }});
const meter = (l, v, txt) => `<div style="margin:7px 0"><div class="row between small"><span>${l}</span><b>${txt}</b></div><div class="bar ${v == null ? '' : v >= .9 ? 'ok' : v >= .78 ? 'warn' : 'bad'}"><i style="width:${Math.round((v || 0) * 100)}%"></i></div></div>`;
const supDetail = id => {
  const c = C.scorecard(id), s = c.s;
  const m = UI.modal({title: esc(s.name), wide: true, body: `<div class="stack"><div class="row">${UI.status(c.verdict)} <span class="small muted">${esc(s.contact)} · ${esc(s.email)} · ${esc(s.phone)} · quoted lead time ${s.leadTimeDays} days · ${esc(s.terms)}</span></div>
    <div class="grid g4">${UI.kpi('Rating', c.score == null ? '—' : Math.round(c.score), c.verdict, 'accent')}${UI.kpi('On-time', U.pct(c.onTimeRate, 0), `${c.onTime} of ${c.recd.length} POs`)}${UI.kpi('Avg actual lead time', c.avgLT == null ? '—' : c.avgLT.toFixed(1) + ' d', `quoted ${c.quoted} d`)}${UI.kpi('Fill rate', U.pct(c.fill), `${U.num(c.got)} of ${U.num(c.ordered)} units`)}</div>
    <div class="card flat"><h3>Lead time per PO (days)</h3><div class="fig sm"><canvas id="ch-lt"></canvas></div></div>
    <h3>Payables</h3>${UI.table([{h: 'PO', f: b => 'PO-' + b.po.number}, {h: 'Received', f: b => U.fmtShort(b.po.receivedDate)}, {h: 'Amount', n: 1, f: b => U.money(b.amt)}, {h: 'Due', f: b => U.fmtShort(b.due)}, {h: '', f: b => b.overdue ? UI.badge(`${-b.daysLeft}d overdue`, 'bad') : UI.badge(`in ${b.daysLeft}d`, b.daysLeft <= 7 ? 'warn' : '')}], c.bills, {empty: 'Nothing owed.'})}
    <h3>Purchase order history</h3>${UI.table([{h: 'PO', f: p => 'PO-' + p.number}, {h: 'Ordered', f: p => U.fmtShort(p.orderDate)}, {h: 'Expected', f: p => U.fmtShort(p.expectedDate)}, {h: 'Received', f: p => U.fmtShort(p.receivedDate)}, {h: 'Delivery', f: onTimeBadge}, {h: 'Fill', n: 1, f: p => U.pct(U.sum(p.lines, l => Math.min(l.qty, l.received || 0)) / U.sum(p.lines, l => l.qty), 0)}, {h: 'Value', n: 1, f: p => U.money(poValue(p))}, {h: 'Status', f: p => UI.status(p.status)}], c.pos.slice().sort((a, b) => b.number - a.number))}</div>`,
    foot: `<button class="btn" data-edit>Edit supplier</button><button class="btn pri" data-po>New PO</button>`});
  UI.chart('ch-lt', {type: 'line', data: {labels: c.trend.map(t => U.fmtShort(t.date)), datasets: [{label: 'Actual lead time', data: c.trend.map(t => t.lt), borderColor: UI.col.ember, backgroundColor: UI.col.ember, tension: .25}, {label: 'Quoted', data: c.trend.map(() => s.leadTimeDays), borderColor: UI.col.espresso, borderDash: [5, 4], pointRadius: 0}]}});
  m.$('[data-edit]').onclick = () => { m.close(); supEdit(id); };
  m.$('[data-po]').onclick = () => { m.close(); poForm({supplierId: id}); };
};
const supEdit = id => {
  const s = id ? S.suppliers[id] : {name: '', contact: '', email: '', phone: '', leadTimeDays: 7, terms: 'Net 30', netDays: 30};
  const m = UI.modal({title: id ? 'Edit supplier' : 'Add supplier', body: `<div class="fields">${[['name', 'Company'], ['contact', 'Contact'], ['email', 'Email'], ['phone', 'Phone']].map(([k, l]) => `<div><label for="se-${k}">${l}</label><input id="se-${k}" value="${esc(s[k])}"></div>`).join('')}
    <div><label for="se-lt">Quoted lead time (days)</label><input id="se-lt" type="number" value="${s.leadTimeDays}"></div><div><label for="se-t">Payment terms</label><select id="se-t">${[15, 30, 45, 60].map(n => `<option value="${n}" ${s.netDays === n ? 'selected' : ''}>Net ${n}</option>`).join('')}</select></div></div>`,
    foot: `<button class="btn" data-x>Cancel</button><button class="btn pri" data-go>Save</button>`});
  m.$('[data-x]').onclick = m.close;
  m.$('[data-go]').onclick = e => UI.run(e.currentTarget, async () => {
    const d = {name: m.$('#se-name').value.trim(), contact: m.$('#se-contact').value, email: m.$('#se-email').value, phone: m.$('#se-phone').value, leadTimeDays: +m.$('#se-lt').value, netDays: +m.$('#se-t').value, terms: 'Net ' + m.$('#se-t').value};
    if (!d.name) throw Object.assign(new Error('Enter a company name.'), {user: true});
    if (id) await SY.update('suppliers', id, d); else { const nid = 'SUP-' + U.uid().slice(-5); await SY.set('suppliers', nid, {...d, id: nid}); }
    m.close();
  }, 'Supplier saved');
};

/* ================= REPLENISHMENT (ROP / EOQ / periodic review) ================= */
const rp = () => UI.vs('rep', {mode: 'rop', show: 'low', fc: false});
UI.register('replenish', {title: 'Replenishment', sub: 'Reorder points with lead-time demand + safety stock · EOQ from sales-history usage · periodic review', icon: 'rep',
  render() {
    const st = rp(), set = SY.settings(), hasFc = !!S.forecasts.latest;
    const rows = SY.itemsList().map(i => C.policy(i.id, {useForecast: st.fc && hasFc})).filter(p => st.show === 'all' || (st.mode === 'rop' ? p.below : p.periodicQty > 0));
    const dem = C.demandAll(set.lookbackDays);
    return `<div class="card" style="margin-bottom:14px"><div class="card-h"><h2>Policy settings</h2><span class="small muted">Stored in the system · change one and every number below recalculates</span></div>
      <div class="fields">${[['orderingCost', 'Ordering cost S ($/order)', 1], ['holdingCostPct', 'Holding cost H (% of unit cost / yr)', 0.01], ['serviceZ', 'Service level z', 0.01], ['reviewPeriodDays', 'Review period T (days)', 1], ['lookbackDays', 'Demand history window (days)', 1]].map(([k, l, stp]) =>
        `<div><label for="ps-${k}">${l}</label><input id="ps-${k}" data-set="${k}" type="number" step="${stp}" value="${k === 'holdingCostPct' ? U.r2((set[k] ?? .25) * 100) : (set[k] ?? (k === 'lookbackDays' ? 90 : ''))}"></div>`).join('')}</div>
      <div class="formula" style="margin-top:12px">d̄ = average daily usage over the last ${set.lookbackDays || 90} days (${U.fmtShort(dem._from)} – ${U.fmtShort(dem._to)}) · components use BOM-exploded candle sales<br>
      Safety stock SS = z · σ<sub>d</sub> · √L &nbsp;·&nbsp; Reorder point ROP = d̄ · L + SS &nbsp;·&nbsp; EOQ = √(2 · D · S ÷ H), D = d̄ · 365<br>
      Inventory position = on hand + on order − committed to sales orders &nbsp;·&nbsp; Periodic target = d̄(T + L) + z · σ<sub>d</sub> · √(T + L)</div></div>
    <div class="toolbar"><div class="seg">${[['rop', 'Continuous review (ROP + EOQ)'], ['per', 'Periodic review']].map(([k, l]) => `<button data-m="${k}" class="${st.mode === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="seg">${[['low', 'Needs ordering'], ['all', 'All items']].map(([k, l]) => `<button data-sh="${k}" class="${st.show === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      ${hasFc ? `<label class="row" style="margin:0;color:var(--ink)"><input type="checkbox" data-fc ${st.fc ? 'checked' : ''} style="width:20px;min-height:20px"> Use AI demand forecast for d̄</label>` : ''}
      <span style="flex:1"></span><button class="btn pri" data-create ${rows.some(p => (st.mode === 'rop' ? p.suggest : p.periodicQty) > 0) ? '' : 'disabled'}>Create suggested orders</button></div>
    ${UI.table([{h: 'Item', f: p => `<b>${esc(p.it.name)}</b><div class="small muted">${esc(S.suppliers[p.it.supplierId]?.name || 'Made in-house')}</div>`},
      {h: 'd̄ / day', n: 1, f: p => U.num(p.avg, 2) + (p.usingForecast ? ' ' + UI.badge('AI', 'ember') : '')}, {h: 'σ', n: 1, f: p => U.num(p.sd, 2)}, {h: 'L (d)', n: 1, f: p => p.L},
      {h: 'Safety stock', n: 1, f: p => U.num(p.ss, 1)}, {h: 'ROP', n: 1, f: p => `<b>${U.num(p.rop, 1)}</b>`}, {h: 'EOQ', n: 1, f: p => U.num(p.eoq, 0)},
      {h: 'On hand', n: 1, f: p => U.num(p.onHand, 1)}, {h: 'On order', n: 1, f: p => U.num(p.onOrder, 1)}, {h: 'Committed', n: 1, f: p => U.num(p.allocated, 0)}, {h: 'Position', n: 1, f: p => `<b>${U.num(p.ip, 1)}</b>`},
      ...(st.mode === 'rop' ? [{h: 'Suggested qty', n: 1, f: p => p.suggest ? `<b style="color:var(--ember2)">${U.num(p.suggest)}</b>` : '—'}, {h: 'Order by', f: p => p.below ? UI.badge('Now', 'bad') : p.orderBy ? `<span class="nowrap">${U.fmtShort(p.orderBy)}</span>` : '—'}]
        : [{h: `Target (T=${p0(set)}d)`, n: 1, f: p => U.num(p.target, 1)}, {h: 'Order qty', n: 1, f: p => p.periodicQty ? `<b style="color:var(--ember2)">${U.num(p.periodicQty)}</b>` : '—'}]),
      {h: 'Days of supply', n: 1, f: p => isFinite(p.daysSupply) ? U.num(p.daysSupply, 0) : '∞'}], rows, {empty: st.mode === 'rop' ? 'Nothing is at or below its reorder point. 👍' : 'Nothing to order this review.'})}`;
  },
  after(el) {
    const st = rp();
    el.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { st.mode = b.dataset.m; UI.render(true); });
    el.querySelectorAll('[data-sh]').forEach(b => b.onclick = () => { st.show = b.dataset.sh; UI.render(true); });
    el.querySelector('[data-fc]') && (el.querySelector('[data-fc]').onchange = e => { st.fc = e.target.checked; UI.render(true); });
    el.querySelectorAll('[data-set]').forEach(i => i.onchange = () => UI.run(null, async () => { let v = +i.value; if (i.dataset.set === 'holdingCostPct') v = v / 100; await SY.update('config', 'settings', {[i.dataset.set]: v}); UI.pending = false; }, 'Setting saved — recalculated'));
    el.querySelector('[data-create]').onclick = e => UI.run(e.currentTarget, async () => {
      const rows = SY.itemsList().map(i => C.policy(i.id, {useForecast: st.fc})).filter(p => (st.mode === 'rop' ? p.suggest : p.periodicQty) > 0);
      const bySup = {}; let wos = 0;
      for (const p of rows) { const q = st.mode === 'rop' ? p.suggest : p.periodicQty;
        if (p.it.type === 'finished') { await O.createWO({itemId: p.it.id, qty: q, notes: 'Replenishment'}); wos++; }
        else (bySup[p.it.supplierId] ||= []).push({itemId: p.it.id, qty: q, unitCost: p.it.avgCost}); }
      for (const [sid, lines] of Object.entries(bySup)) await O.createPO({supplierId: sid, lines, send: true, notes: 'From replenishment review'});
      return `${Object.keys(bySup).length} PO(s) sent and ${wos} production order(s) created`;
    }, r => r);
  }});
const p0 = set => set.reviewPeriodDays || 14;

/* ================= MRP ================= */
const mr = () => UI.vs('mrp', {netFG: false, lot: 'L4L', showAll: false, levels: 1});
UI.register('mrp', {title: 'Material Requirements Planning', sub: 'Confirmed sales orders × BOM → component requirements − on hand − open POs = what to order and when', icon: 'mrp', nav: 'MRP',
  render() {
    const st = mr(), r = C.mrp(st);
    const cell = w => `<div>${w.gross ? `Need ${U.num(w.gross, 1)}` : '<span class="muted">—</span>'}</div>${w.receipts ? `<div class="muted">PO in +${U.num(w.receipts, 1)}</div>` : ''}<div class="muted">Proj ${U.num(w.end, 1)}</div>${w.planned ? `<div class="plan">Order ${U.num(w.planned)} by ${U.fmtShort(w.orderBy)}</div>` : ''}`;
    const pcell = w => `<div>${w.gross ? `Demand ${U.num(w.gross)}` : '<span class="muted">—</span>'}</div>${w.receipts ? `<div class="muted">WO in +${U.num(w.receipts)}</div>` : ''}<div class="muted">Proj ${U.num(w.end)}</div>${w.planned ? `<div class="plan">Pour ${U.num(w.planned)} by ${U.fmtShort(w.orderBy)}</div>` : ''}`;
    const two = st.levels === 2;
    const wkHead = (w, i) => `Week ${i + 1}<div class="small" style="font-weight:400">${U.fmtShort(w.start)}–${U.fmtShort(w.end)}</div>`;
    return `<div class="grid g4" style="margin-bottom:14px">${UI.kpi('Confirmed orders in horizon', new Set(r.parents.map(p => p.so)).size, `${U.fmtShort(r.weeks[0].start)} – ${U.fmtShort(r.horizonEnd)}`)}
      ${two ? UI.kpi('Candles to pour', U.num(U.sum(r.prodPlan, x => x.totalPlanned)), `after ${U.num(U.sum(r.parents, p => p.qty))} ordered − candles on hand − open production`) : UI.kpi('Candles to build', U.num(U.sum(r.parents, p => p.qty)), st.netFG ? 'after using finished stock' : 'gross (per BOM explosion)')}
      ${UI.kpi('Components to order', r.rows.filter(x => x.totalPlanned > 0).length, `${r.rows.filter(x => x.status === 'Expedite').length} need expediting`, 'accent')}
      ${UI.kpi('Planned purchase value', U.money(U.sum(r.rows, x => x.totalPlanned * x.it.avgCost), 0), 'at current average cost')}</div>
    <div class="toolbar"><div class="seg">${[[1, 'Single-level (orders × BOM)'], [2, 'Two-level (plan pours first)']].map(([k, l]) => `<button data-lv="${k}" class="${st.levels === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      ${two ? '' : `<label class="row" style="margin:0;color:var(--ink)"><input type="checkbox" data-o="netFG" ${st.netFG ? 'checked' : ''} style="width:20px;min-height:20px"> Use finished candles on hand first</label>`}
      <label class="row" style="margin:0;color:var(--ink)"><input type="checkbox" data-o="showAll" ${st.showAll ? 'checked' : ''} style="width:20px;min-height:20px"> Show all components</label>
      <div class="seg">${[['L4L', 'Lot-for-lot'], ['EOQ', 'Round up to EOQ']].map(([k, l]) => `<button data-lot="${k}" class="${st.lot === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <span style="flex:1"></span><button class="btn pri" data-po ${r.rows.some(x => x.totalPlanned) ? '' : 'disabled'}>Create POs for planned orders</button></div>
    <div class="card" style="margin-bottom:14px"><h3>Independent demand (parents on confirmed sales orders)</h3>
      ${UI.table([{h: 'Sales order', f: p => 'SO-' + p.so}, {h: 'Customer', f: p => esc(S.customers[S.salesOrders[p.soId]?.customerId]?.name)}, {h: 'Candle (parent)', f: p => esc(SY.item(p.itemId).name)}, {h: two ? 'Qty ordered' : 'Qty to build', n: 1, f: p => p.qty}, {h: 'Due', f: p => U.fmtShort(p.due)}, {h: 'Week', f: p => 'Week ' + (p.week + 1)}], r.parents, {empty: 'No confirmed sales orders due in the next 4 weeks.'})}</div>
    ${two ? `<div class="card" style="margin-bottom:14px"><div class="card-h"><h3>Level 1 · Planned production (finished candles)</h3><button class="btn pri sm" data-wo ${r.prodPlan.some(x => x.totalPlanned) ? '' : 'disabled'}>Create production orders for planned pours</button></div>
      ${UI.table([{h: 'Candle', f: x => `<b>${esc(x.it.name)}</b><div class="small muted">On hand ${U.num(x.onHand)} · production lead time ${x.L}d</div>`}, ...r.weeks.map((w, i) => ({h: wkHead(w, i), cls: 'wk', f: x => pcell(x.weeks[i])})),
        {h: 'Total to pour', n: 1, f: x => x.totalPlanned ? `<b class="plan">${U.num(x.totalPlanned)}</b>` : '—'}, {h: 'Status', f: x => UI.status(x.status)}], r.prodPlan, {cls: 'mrp', empty: 'Finished candles on hand and open production cover every confirmed order.'})}
      <p class="small muted" style="margin:8px 0 0">Demand = candles on confirmed orders · WO in = open production orders due that week · Pour by = due date − production lead time. Each planned pour then needs its components on its pour date ↓</p></div><h3>Level 2 · Components</h3>` : ''}
    ${UI.table([{h: 'Component', f: x => `<b>${esc(x.it.name)}</b><div class="small muted">On hand ${UI.qtyFmt(x.onHand, x.it)} · LT ${x.L}d · ${esc(x.supplier?.name || '')}</div>`},
      ...r.weeks.map((w, i) => ({h: wkHead(w, i), cls: 'wk', f: x => cell(x.weeks[i])})),
      {h: 'Total to order', n: 1, f: x => x.totalPlanned ? `<b class="plan">${UI.qtyFmt(x.totalPlanned, x.it)}</b>` : '—'}, {h: 'Status', f: x => UI.status(x.status)}], r.rows, {cls: 'mrp', click: 1, key: x => x.it.id, empty: 'No component requirements in the next 4 weeks.'})}
    <p class="small muted">Per week: Need = gross requirement · PO in = open purchase-order receipts expected that week · Proj = projected on hand at week end · Order = net requirement (planned order) with order-by date = requirement date − component lead time. Click a row to see which orders drive it.</p>`;
  },
  after(el) {
    const st = mr();
    el.querySelectorAll('[data-o]').forEach(i => i.onchange = () => { st[i.dataset.o] = i.checked; UI.pending = false; UI.render(true); });
    el.querySelectorAll('[data-lot]').forEach(b => b.onclick = () => { st.lot = b.dataset.lot; UI.render(true); });
    el.querySelectorAll('[data-lv]').forEach(b => b.onclick = () => { st.levels = +b.dataset.lv; UI.render(true); });
    el.querySelector('[data-wo]') && (el.querySelector('[data-wo]').onclick = e => UI.run(e.currentTarget, async () => {
      let n = 0; for (const x of C.mrp(st).prodPlan) for (const w of x.weeks) if (w.planned) { await O.createWO({itemId: x.it.id, qty: w.planned, dueDate: w.reqDate, notes: 'From MRP for ' + x.peg.join(', ')}); n++; }
      return n;
    }, n => `${n} production order(s) created — MRP now counts them as scheduled pours`));
    el.querySelectorAll('tr.click').forEach(tr => tr.onclick = () => { const x = C.mrp(st).rows.find(r => r.it.id === tr.dataset.k);
      UI.modal({title: 'Pegging · ' + esc(x.it.name), body: UI.table([{h: 'Driven by', f: p => typeof p.so === 'number' ? 'SO-' + p.so : esc(p.so)}, {h: 'Parent', f: p => esc(p.parent)}, {h: 'Component qty', n: 1, f: p => UI.qtyFmt(p.qty, x.it)}, {h: 'Due', f: p => U.fmtShort(p.due)}], x.peg, {empty: 'No demand in horizon.'})}); });
    el.querySelector('[data-po]').onclick = e => UI.run(e.currentTarget, async () => {
      const r = C.mrp(st), bySup = {};
      r.rows.filter(x => x.totalPlanned > 0).forEach(x => (bySup[x.it.supplierId] ||= []).push({itemId: x.it.id, qty: Math.ceil(x.totalPlanned), unitCost: x.it.avgCost}));
      for (const [sid, lines] of Object.entries(bySup)) await O.createPO({supplierId: sid, lines, send: true, notes: 'From MRP'});
      return Object.keys(bySup).length;
    }, n => `${n} PO(s) sent — MRP now counts them as scheduled receipts`);
  }});
}
