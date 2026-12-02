/* Smell Yeah! ERP — Financials, Reports, Setup, About */
{
const SY = window.SY, U = SY.U, S = SY.state, UI = SY.UI, C = SY.C, O = SY.O, esc = U.esc;

const histStart = () => Object.values(S.history).flatMap(m => Object.keys(m.days || {})).sort()[0] || U.addDays(U.today(), -180);
const ranges = () => { const t = U.today(); return [['mtd', 'This month', t.slice(0, 8) + '01', t], ['30', 'Last 30 days', U.addDays(t, -29), t], ['90', 'Last 90 days', U.addDays(t, -89), t], ['all', 'All history', histStart(), t]]; };
const rangeBar = (st, k) => `<div class="seg">${ranges().map(([id, l]) => `<button data-rg="${id}" class="${st.rg === id ? 'on' : ''}">${l}</button>`).join('')}</div>
  <div><label for="${k}-f">From</label><input id="${k}-f" type="date" value="${st.from}"></div><div><label for="${k}-t">To</label><input id="${k}-t" type="date" value="${st.to}"></div>`;
const bindRange = (el, st, k) => {
  el.querySelectorAll('[data-rg]').forEach(b => b.onclick = () => { const r = ranges().find(x => x[0] === b.dataset.rg); st.rg = r[0]; st.from = r[2]; st.to = r[3]; UI.render(true); });
  [k + '-f', k + '-t'].forEach(id => el.querySelector('#' + id).onchange = () => { st.rg = ''; st.from = el.querySelector('#' + k + '-f').value; st.to = el.querySelector('#' + k + '-t').value; UI.pending = false; UI.render(true); });
};

/* ================= FINANCIALS ================= */
const fs = () => UI.vs('fin', () => ({rg: '30', from: U.addDays(U.today(), -29), to: U.today(), tab: 'pnl'}));
UI.register('finance', {title: 'Financials', sub: 'Profit & loss, inventory valuation (weighted average cost) and turnover — live from every transaction', icon: 'fin',
  render() {
    const st = fs(); if (st.rg) { const r = ranges().find(x => x[0] === st.rg); if (r) { st.from = r[2]; st.to = r[3]; } }  // preset ranges always end today
    const p = C.pnl(st.from, st.to), val = C.valuation(), tv = C.turnover(90), oo = C.openOrders();
    const projNet = p.netSales + oo.net, projNoi = p.noi + oo.gp;
    const line = (l, v, cls = '', pct = '', o = 0, proj = v + o) => `<tr class="${cls}"><td>${l}</td><td class="n">${U.money(v)}</td><td class="n muted">${pct}</td><td class="n" style="color:var(--muted)">${o ? U.money(o) : '—'}</td><td class="n"><b>${U.money(proj)}</b></td></tr>`;
    const pnl = `<div class="tw"><table><thead><tr><th>Profit & loss · ${U.fmtDate(st.from)} – ${U.fmtDate(st.to)} (${p.days} days)</th><th class="n">Actual</th><th class="n">% of net sales</th><th class="n" title="Placed, not yet picked up">+ Open orders</th><th class="n">Projected</th></tr></thead><tbody>
      ${line('Gross sales', p.gross, '', '', oo.gross)}${line('Less: discounts (promo codes & rewards)', -p.disc, '', '', -oo.disc)}${line('Less: returns & allowances', -p.ret)}${line('<b>Net sales</b>', p.netSales, 'tot', '100%', oo.net)}
      ${line('Cost of goods sold (weighted average cost)', -p.cogs, '', U.pct(p.cogs / p.netSales), -oo.cogs)}${line('<b>Gross profit</b>', p.gp, 'tot', U.pct(p.gm), oo.gp)}
      ${line('Inventory write-offs (cycle counts, damage, scrapped returns)', -p.writeoffs, '', U.pct(p.writeoffs / p.netSales))}
      ${p.opexLines.map(([k, v]) => line('Operating expense — ' + esc(k), -v, '', U.pct(v / p.netSales))).join('')}
      ${line('<b>Net operating income</b>', p.noi, 'tot', U.pct(p.noi / p.netSales), oo.gp, projNoi)}
      <tr><td class="muted">Sales tax collected (owed to Utah — a liability, not revenue)</td><td class="n muted">${U.money(p.tax)}</td><td></td><td class="n muted">${oo.tax ? U.money(oo.tax) : '—'}</td><td class="n muted">${U.money(p.tax + oo.tax)}</td></tr></tbody></table></div>
      <div class="small muted" style="margin-top:6px">Actual = completed sales (register sales, picked-up orders, returns). Revenue is recognized when the customer gets the candles. <b>Open orders</b> are placed but not yet picked up; they move into Actual automatically at pickup and drop out if cancelled.</div>`;
    const ooT = `<div class="card" style="margin-top:14px"><div class="row between"><h3 style="margin:0">Open orders · booked, not yet recognized</h3><span class="muted small">${oo.count} orders · ${U.num(oo.units)} units</span></div>
      ${oo.count ? UI.table([{h: 'Order', f: r => `<a href="#" data-so="${r.id}"><b>SO-${r.o.number}</b></a>`}, {h: 'Customer', f: r => esc(S.customers[r.o.customerId]?.name || '') + (S.customers[r.o.customerId]?.guest ? ' <span class="muted small">(guest)</span>' : '')}, {h: 'Channel', f: r => esc(r.o.channel || '')}, {h: 'Placed', f: r => U.fmtTime(r.o.createdAt)}, {h: 'Pickup', f: r => U.fmtShort(r.o.dueDate)},
        {h: 'Units', n: 1, f: r => r.units}, {h: 'Net sales', n: 1, f: r => U.money(r.net)}, {h: 'COGS', n: 1, f: r => U.money(r.cogs)}, {h: 'Gross profit', n: 1, f: r => `<b>${U.money(r.gp)}</b>`}], oo.rows.sort((a, b) => b.o.number - a.o.number),
        {foot: `<td colspan="5">Total open orders</td><td class="n">${U.num(oo.units)}</td><td class="n">${U.money(oo.net)}</td><td class="n">${U.money(oo.cogs)}</td><td class="n">${U.money(oo.gp)}</td>`}) : '<div class="empty">No open orders. New orders from the shop or Sales Orders show up here instantly.</div>'}</div>`;
    const unitOf = it => { if (it.uom === 'lb') return {one: 'lb', many: 'lb', label: 'pound (lb)'}; if (it.uom === 'oz') return {one: 'oz', many: 'oz', label: 'ounce (oz)'};
      if (it.type === 'finished') return {one: 'candle', many: 'candles', label: 'candle'};
      const n = it.name.toLowerCase(), w = ['sticker', 'jar', 'wick', 'lid', 'label', 'box', 'tin', 'trimmer'].find(x => n.includes(x));
      return w === 'trimmer' || w === 'tin' || it.type === 'resale' ? {one: 'each', many: 'each', label: 'each'} : w ? {one: w, many: w + 's', label: w} : {one: 'each', many: 'each', label: 'each'}; };
    const qf = (q, it) => { const u = unitOf(it), dec = it.uom === 'ea' ? 0 : 1; return `${U.num(q, dec)} <span class="muted small">${q === 1 ? u.one : u.many}</span>`; };
    const groups = [['finished', 'Finished candles', 'Ready-to-sell 12 oz candles, counted one candle at a time.'], ['resale', 'Accessories (bought to resell)', 'Matches and wick trimmers, counted each.'],
      ['component', 'Candle-making materials', 'Raw materials we pour candles from: wax by the pound, fragrance oil by the ounce, jars, wicks, lids and labels by the piece.']];
    const ex = val.rows.filter(r => r.qty > 0 && r.it.uom === 'lb')[0] || val.rows.find(r => r.qty > 0);
    const locs = SY.locList();
    const valT = `<div class="card" style="margin-bottom:14px"><h3 style="margin-top:0">What this page measures</h3>
        <p style="margin:4px 0 10px">The dollar value of the <b>physical inventory we own</b> — candles, accessories and candle-making materials — sitting in each building. It is <b>not</b> the cost of the buildings or of storing things there (rent is an operating expense on the P&amp;L).</p>
        <div class="grid g2"><div class="note"><b>Wtd avg cost = cost of ONE unit</b><br>What we paid, on average, for one candle, one pound of wax, one ounce of oil, or one jar. Every time new stock comes in it re-averages:<br><span class="small">(old qty × old cost + new qty × new price) ÷ total qty</span></div>
        <div class="note"><b>Value = ALL units on hand</b><br>Total dollars tied up in that item:<br><b>Value = total quantity on hand × wtd avg cost</b>${ex ? `<br><span class="small">e.g. ${esc(ex.it.name)}: ${U.num(ex.qty, ex.it.uom === 'ea' ? 0 : 1)} ${unitOf(ex.it).many} × ${U.money(ex.cost, ex.cost < 1 ? 3 : 2)} per ${unitOf(ex.it).one} = <b>${U.money(ex.value)}</b></span>` : ''}</div></div></div>
      <div class="grid g3" style="margin-bottom:14px">${locs.map(l => UI.kpi('Inventory stored at ' + esc(l.name), U.money(val.byLoc[l.id], 0), `${U.pct(val.byLoc[l.id] / val.total)} of total · ${val.rows.filter(r => r.byLoc[l.id] > 0).length} items on hand`)).join('')}</div>
      <div class="tw"><table><thead><tr><th>Item</th><th>Counted in</th>${locs.map(l => `<th class="n">Qty at ${esc(l.short)}</th>`).join('')}<th class="n">Total qty on hand</th><th class="n">Wtd avg cost<div class="small muted" style="font-weight:400">per 1 unit</div></th><th class="n">Value<div class="small muted" style="font-weight:400">total qty × cost</div></th></tr></thead><tbody>
      ${groups.map(([type, title, desc]) => { const rs = val.rows.filter(r => r.it.type === type).sort((a, b) => b.value - a.value); if (!rs.length) return '';
        const sub = U.sum(rs, r => r.value);
        return `<tr class="tot"><td colspan="${5 + locs.length}"><b>${title}</b> <span class="small muted">— ${desc}</span></td></tr>` +
          rs.map(r => `<tr><td><b>${esc(r.it.name)}</b></td><td><span class="badge b-info">per ${unitOf(r.it).label}</span></td>${locs.map(l => `<td class="n">${r.byLoc[l.id] ? qf(r.byLoc[l.id], r.it) : '<span class="muted">—</span>'}</td>`).join('')}
            <td class="n">${qf(r.qty, r.it)}</td><td class="n">${U.money(r.cost, r.cost < 1 ? 3 : 2)} <span class="muted small">/ ${unitOf(r.it).one}</span></td><td class="n"><b>${U.money(r.value)}</b></td></tr>`).join('') +
          `<tr><td colspan="${4 + locs.length}" class="n small muted">Subtotal · ${title.toLowerCase()}</td><td class="n"><b>${U.money(sub)}</b></td></tr>`; }).join('')}
      </tbody><tfoot><tr><td colspan="${2 + locs.length}">Total inventory value</td><td></td><td class="small muted">${locs.map(l => `${esc(l.short)} ${U.money(val.byLoc[l.id], 0)}`).join(' · ')}</td><td class="n">${U.money(val.total)}</td></tr></tfoot></table></div>`;
    const TS = [['component', 'Candle-making materials', 'What goes into every candle: fragrance oils (oz), soy wax (lb), jars, lids, wicks, wick stickers and labels. Usage = what the candles we actually sold consumed, from each candle’s bill of materials (custom blends split across their two oils).'],
      ['finished', 'Finished candles', 'Poured candles waiting to sell — Loaf Lover, Blade, Sneakerhead, Pit Boss and the rest. Usage = candles actually sold (register, picked-up online and sales orders) minus returns. Customizable is poured to order, so it never sits in stock.'],
      ['other', 'Accessories & other stock', 'Items we buy finished and resell as-is — cabin matches and steel wick trimmers. (The trimmer is sold to customers, not used to make candles.) Anything new added to the catalog that isn’t a material or a candle lands here too.']];
    const badgeT = r => r.it.custom ? UI.badge('To order', 'info') : !r.qty && r.daily > 0 ? UI.badge('Out', 'bad') : !r.qty && !r.used ? UI.badge('Not stocked', 'info') : r.daily > 0 && r.dosAfter < 7 ? UI.badge('Restock', 'bad') : r.turns < 3 ? UI.badge('Slow', 'warn') : r.turns > 15 ? UI.badge('Fast', 'ok') : UI.badge('Healthy', 'info');
    const turnT = `<div class="card" style="margin-bottom:14px"><h3 style="margin-top:0">How to read turnover</h3>
        <div class="grid g3"><div class="note"><b>Turns per year</b><br>How many times we sell through (or use up) our average stock in a year.<br><span class="small">= annual usage at cost ÷ average inventory value</span></div>
        <div class="note"><b>Days on hand</b><br>How long today’s stock lasts at the current pace of actual sales.<br><span class="small">= qty on hand ÷ average daily usage</span></div>
        <div class="note"><b>After open orders</b><br>Days left once orders already placed (not yet picked up) take their candles.<br><span class="small">= (on hand − committed) ÷ daily usage</span></div></div>
        <div class="small muted" style="margin-top:8px">Window: last ${tv.days} days (${U.fmtShort(tv.from)} – ${U.fmtShort(tv.to)}) of actual sales and returns. Average inventory = (beginning + today) ÷ 2, with the beginning rolled back through the inventory ledger. Overall: (${U.money(tv.cogs, 0)} COGS × 365/${tv.days}) ÷ ${U.money(tv.avgInv, 0)} avg inventory = <b>${tv.turns.toFixed(1)}× per year</b>, <b>${Math.round(tv.dio)} days</b> on hand.</div></div>
      <div class="grid g3" style="margin-bottom:14px">${TS.map(([k, t]) => { const x = tv.sections[k]; return UI.kpi(t, x.turns.toFixed(1) + '× / yr', `${isFinite(x.dio) ? Math.round(x.dio) + ' days on hand' : 'no usage'} · ${U.money(x.value, 0)} in stock`); }).join('')}</div>
      ${TS.map(([k, title, desc]) => { const x = tv.sections[k]; if (!x.rows.length) return '';
        const rs = x.rows.slice().sort((a, b) => (b.daily > 0) - (a.daily > 0) || a.turns - b.turns);
        return `<div class="card" style="margin-bottom:14px"><div class="row between" style="align-items:baseline"><h3 style="margin:0">${title}</h3><span><b>${x.turns.toFixed(1)}×</b> per year · <b>${isFinite(x.dio) ? Math.round(x.dio) : '∞'}</b> days on hand</span></div>
          <p class="small muted" style="margin:4px 0 10px">${desc}</p>
          <div class="tw"><table style="font-size:13px"><thead><tr><th style="min-width:170px">Item</th><th class="n">On hand</th><th class="n">Used / sold<div class="small muted" style="font-weight:400">last ${tv.days} days</div></th><th class="n">Avg inventory<div class="small muted" style="font-weight:400">value</div></th><th class="n">Annual usage<div class="small muted" style="font-weight:400">at cost</div></th><th class="n">Turns / yr</th><th class="n">Days on hand</th><th class="n">Open orders<div class="small muted" style="font-weight:400">committed</div></th><th class="n">Days after<div class="small muted" style="font-weight:400">open orders</div></th><th></th></tr></thead><tbody>
          ${rs.map(r => `<tr><td><b>${esc(r.it.name)}</b><div class="small muted">${U.num(r.daily, r.daily < 10 ? 1 : 0)} ${unitOf(r.it).many} / day</div></td><td class="n">${qf(r.qty, r.it)}</td><td class="n">${qf(r.used, r.it)}</td><td class="n">${U.money(r.avgVal)}</td><td class="n">${U.money(r.annualCogs, 0)}</td><td class="n"><b>${r.it.custom ? '—' : r.turns.toFixed(1) + '×'}</b></td><td class="n">${r.it.custom ? '—' : isFinite(r.dos) ? Math.round(r.dos) : '∞'}</td>
            <td class="n">${r.committed ? qf(r.committed, r.it) : '<span class="muted">—</span>'}</td><td class="n">${r.it.custom ? '—' : isFinite(r.dosAfter) ? `<b>${Math.round(r.dosAfter)}</b>` : '∞'}</td><td>${badgeT(r)}</td></tr>`).join('')}
          </tbody><tfoot><tr><td colspan="3">Section total</td><td class="n">${U.money(x.avg)}</td><td class="n">${U.money(x.use, 0)}</td><td class="n">${x.turns.toFixed(1)}×</td><td class="n">${isFinite(x.dio) ? Math.round(x.dio) : '∞'}</td><td class="n">${x.committedVal ? U.money(x.committedVal, 0) : '—'}</td><td colspan="2"></td></tr></tfoot></table></div></div>`; }).join('')}`;
    return `<div class="grid g4" style="margin-bottom:14px">${UI.kpi('Net sales', U.money(p.netSales, 0), `${U.num(p.units)} units${oo.count ? ` · +${U.money(oo.net, 0)} in ${oo.count} open orders` : ''}`, 'accent')}${UI.kpi('Gross margin', U.pct(p.gm), `Gross profit ${U.money(p.gp, 0)}`)}${UI.kpi('Net operating income', U.money(p.noi, 0), `${U.pct(p.noi / p.netSales)} of sales · projected ${U.money(projNoi, 0)}`)}${UI.kpi('Inventory turnover', tv.turns.toFixed(1) + '×', `${Math.round(tv.dio)} days on hand · value ${U.money(val.total, 0)}`)}</div>
      <div class="tabs">${[['pnl', 'Profit & loss'], ['margin', 'Margin by product'], ['val', 'Inventory valuation'], ['turn', 'Inventory turnover'], ['ap', 'Accounts payable'], ['trail', 'Transactions (paper trail)']].map(([k, l]) => `<button data-tab="${k}" class="${st.tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      ${st.tab === 'pnl' ? `<div class="toolbar">${rangeBar(st, 'fn')}<span style="flex:1"></span>${UI.csvBtn('pnl')}</div>${pnl}${ooT}<div class="card" style="margin-top:14px"><h3>Monthly results</h3><div class="fig lg"><canvas id="ch-pl"></canvas></div></div>`
        : st.tab === 'margin' ? marginT(st) : st.tab === 'ap' ? apT() : st.tab === 'trail' ? trailT(st) : `<div class="row end" style="margin-bottom:10px">${UI.csvBtn(st.tab)}</div>` + (st.tab === 'val' ? valT : turnT)}`;
  },
  after(el) {
    const st = fs();
    el.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { st.tab = b.dataset.tab; UI.render(true); });
    if (st.tab === 'margin') bindRange(el, st, 'mg');
    if (st.tab === 'trail') return bindTrail(el, st);
    if (st.tab !== 'pnl') return;
    bindRange(el, st, 'fn');
    el.querySelectorAll('[data-so]').forEach(a => a.onclick = e => { e.preventDefault(); UI.soDetail?.(a.dataset.so); });
    const months = []; let d = histStart().slice(0, 7) + '-01';
    while (d <= U.today()) { const end = U.addDays(U.iso(new Date(U.parse(d).getFullYear(), U.parse(d).getMonth() + 1, 1)), -1); months.push([d, end > U.today() ? U.today() : end]); d = U.addDays(end, 1); }
    const ps = months.map(([a, b]) => C.pnl(a, b));
    UI.chart('ch-pl', {type: 'bar', data: {labels: months.map(([a]) => U.parse(a).toLocaleDateString('en-US', {month: 'short'})), datasets: [
      {label: 'Net sales', data: ps.map(p => U.r2(p.netSales)), backgroundColor: UI.col.ember, borderRadius: 4}, {label: 'COGS', data: ps.map(p => U.r2(p.cogs)), backgroundColor: UI.col.sand, borderRadius: 4},
      {type: 'line', label: 'Net operating income', data: ps.map(p => U.r2(p.noi)), borderColor: UI.col.espresso, backgroundColor: UI.col.espresso, tension: .3}]},
      options: {scales: {y: {ticks: {callback: v => '$' + (Math.abs(v) >= 1000 ? v / 1000 + 'k' : v)}}}}});
  }});

/* ---------- Transactions (paper trail) ---------- */
const TGROUPS = [['all', 'Everything'], ['sales', 'Sales & returns'], ['orders', 'Orders placed'], ['purchasing', 'Purchasing'], ['production', 'Production'], ['inventory', 'Transfers & adjustments']];
const ICON = {sale: '🛒', pickup: '📦', daysum: '🧾', return: '↩️', exchange: '🔁', order: '📝', cancel: '✖️', receive: '🚚', pay: '💵', issue: '🕯️', produce: '✅', transfer: '↔️', adjust: '⚖️', count: '🔢'};
const sm = (v, zero = '') => Math.abs(v) < 0.005 ? `<span class="muted">${zero || '—'}</span>` : `<span style="color:${v < 0 ? 'var(--bad)' : 'inherit'}">${v < 0 ? '−' : '+'}${U.money(Math.abs(v))}</span>`;
const periodKey = (at, by) => { const d = at.slice(0, 10); if (by === 'month') return d.slice(0, 7); if (by === 'week') { const x = U.parse(d), dow = (x.getDay() + 6) % 7; return U.addDays(d, -dow); } return d; };
const periodLabel = (k, by) => by === 'month' ? U.parse(k + '-01').toLocaleDateString('en-US', {month: 'long', year: 'numeric'}) : by === 'week' ? 'Week of ' + U.fmtDate(k) : U.parse(k).toLocaleDateString('en-US', {weekday: 'long', month: 'short', day: 'numeric'});
const stockLine = x => `${x.scrap ? `returned & scrapped ${x.scrap}` : x.reserve ? `reserve ${x.reserve}` : (x.qty > 0 ? '+' : '−') + U.num(Math.abs(x.qty), Math.abs(x.qty) % 1 ? 1 : 0)} ${esc(SY.item(x.itemId)?.name || x.itemId)}${x.locId ? ` <span class="muted">@ ${esc(SY.loc(x.locId)?.short || '')}</span>` : ''}`;
const trailT = st => {
  st.tby ||= 'day'; st.tf ||= 'all';
  const all = C.ledger(st.from, st.to), evs = all.filter(e => st.tf === 'all' || e.group === st.tf);
  const T = k => U.sum(evs, e => e[k] || 0), p = C.pnl(st.from, st.to);
  const opex = p.opex ?? U.sum(p.opexLines || [], x => x[1]);
  const sumBox = `<div class="grid g3" style="margin-bottom:14px">
    <div class="card"><h3 style="margin-top:0">💰 Profit trail</h3><table class="mini" style="width:100%"><tbody>
      <tr><td>Net sales</td><td class="n">${U.money(T('rev'))}</td></tr><tr><td>− Cost of goods sold</td><td class="n">${U.money(T('cogs'))}</td></tr>
      <tr class="tot"><td><b>= Gross profit</b></td><td class="n"><b>${U.money(T('gp'))}</b></td></tr><tr><td>− Inventory write-offs</td><td class="n">${U.money(T('wo'))}</td></tr>
      ${st.tf === 'all' ? `<tr><td>− Operating expenses <span class="small muted">(rent, wages… spread over ${p.days} days)</span></td><td class="n">${U.money(opex)}</td></tr><tr class="tot"><td><b>= Net operating income</b></td><td class="n"><b>${U.money(T('gp') - T('wo') - opex)}</b></td></tr>` : ''}
    </tbody></table>${st.tf === 'all' ? `<div class="small muted" style="margin-top:6px">${Math.abs(T('rev') - p.netSales) < 1 ? '✓ Ties out to the Profit & loss tab.' : ''}</div>` : ''}</div>
    <div class="card"><h3 style="margin-top:0">💵 Cash trail</h3><table class="mini" style="width:100%"><tbody>
      <tr><td>Collected from customers <span class="small muted">(incl. sales tax)</span></td><td class="n">${U.money(U.sum(evs.filter(e => e.group === 'sales' && e.cash > 0), e => e.cash))}</td></tr>
      <tr><td>Refunded to customers</td><td class="n">${sm(U.sum(evs.filter(e => e.group === 'sales' && e.cash < 0), e => e.cash))}</td></tr>
      <tr><td>Paid to suppliers</td><td class="n">${sm(U.sum(evs.filter(e => e.kind === 'pay'), e => e.cash))}</td></tr>
      <tr class="tot"><td><b>Net cash from these transactions</b></td><td class="n"><b>${sm(T('cash'))}</b></td></tr>
      <tr><td class="small muted">Sales tax inside that (owed to Utah)</td><td class="n small muted">${U.money(T('tax'))}</td></tr></tbody></table></div>
    <div class="card"><h3 style="margin-top:0">📦 Stuff trail</h3><table class="mini" style="width:100%"><tbody>
      <tr><td>Inventory value change</td><td class="n">${sm(T('inv'))}</td></tr>
      <tr><td>Owed to suppliers change</td><td class="n">${sm(T('ap'))}</td></tr>
      <tr><td>Orders booked <span class="small muted">(not revenue yet)</span></td><td class="n">${sm(T('booked'))}</td></tr>
      <tr><td>Units sold / returned</td><td class="n">${U.num(U.sum(evs.filter(e => e.group === 'sales'), e => -U.sum(e.stock.filter(x => !SY.item(x.itemId) || SY.item(x.itemId).type !== 'component'), x => x.qty)))}</td></tr>
      <tr><td>Candles poured</td><td class="n">${U.num(U.sum(evs.filter(e => e.kind === 'produce'), e => e.stock[0]?.qty || 0))}</td></tr></tbody></table></div></div>`;
  const groups = {}; evs.forEach(e => (groups[periodKey(e.at, st.tby)] ||= []).push(e));
  const keys = Object.keys(groups).sort().reverse();
  const cols = 9;
  const rowsHtml = keys.map(k => { const g = groups[k], t = f => U.sum(g, e => e[f] || 0);
    return `<tr class="tot"><td colspan="3"><b>${periodLabel(k, st.tby)}</b> <span class="muted small">· ${g.length} transaction${g.length > 1 ? 's' : ''}</span></td><td class="n">${sm(t('rev'))}</td><td class="n">${sm(t('cogs'))}</td><td class="n">${sm(t('gp'))}</td><td class="n">${sm(t('inv'))}</td><td class="n">${sm(t('cash'))}</td><td class="n">${sm(t('ap'))}</td></tr>` +
      g.map(e => `<tr data-ev="${esc(e.id)}" style="cursor:pointer"><td class="nowrap small">${st.tby === 'day' ? U.fmtTime(e.at).replace(/^.*?,\s*/, '') : U.fmtShort(e.at.slice(0, 10))}</td>
        <td><b>${ICON[e.kind] || ''} ${esc(e.label)}</b>${e.party ? ` <span class="muted small">· ${esc(e.party)}</span>` : ''}
          ${e.stock.length ? `<div class="small muted">${e.stock.slice(0, 4).map(stockLine).join(' · ')}${e.stock.length > 4 ? ` · +${e.stock.length - 4} more` : ''}</div>` : ''}${e.booked ? `<div class="small" style="color:var(--muted)">${e.booked > 0 ? 'Booked' : 'Un-booked'} ${U.money(Math.abs(e.booked))} — not revenue yet</div>` : ''}${e.wo ? `<div class="small" style="color:var(--bad)">Write-off ${U.money(e.wo)}</div>` : ''}</td>
        <td class="small">${esc(e.who || '')}</td><td class="n">${sm(e.rev)}</td><td class="n">${sm(e.cogs)}</td><td class="n">${sm(e.gp)}</td><td class="n">${sm(e.inv)}</td><td class="n">${sm(e.cash)}</td><td class="n">${sm(e.ap)}</td></tr>`).join(''); }).join('');
  return `<div class="toolbar">${rangeBar(st, 'tr')}<div class="seg">${[['day', 'Daily'], ['week', 'Weekly'], ['month', 'Monthly']].map(([k, l]) => `<button data-tby="${k}" class="${st.tby === k ? 'on' : ''}">${l}</button>`).join('')}</div><span style="flex:1"></span>${UI.csvBtn('transactions')}</div>
    <div class="seg" style="margin:0 0 12px;flex-wrap:wrap">${TGROUPS.map(([k, l]) => `<button data-tf="${k}" class="${st.tf === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <p class="small muted" style="margin:0 0 10px">Every sale, pickup, return, order, purchase, payment and pour — and exactly which numbers it moved. Click any row for the full trail. <b>+</b> = goes up, <b style="color:var(--bad)">−</b> = goes down.</p>
    ${sumBox}
    <div class="tw"><table style="font-size:13px"><thead><tr><th>When</th><th>Transaction · what moved</th><th>By</th><th class="n">Net sales</th><th class="n">COGS</th><th class="n">Gross profit</th><th class="n">Inventory $</th><th class="n">Cash</th><th class="n">Owed to suppliers</th></tr></thead>
    <tbody>${rowsHtml || `<tr><td colspan="${cols}" class="empty">No transactions in this range.</td></tr>`}</tbody>
    <tfoot><tr><td colspan="3">Total · ${evs.length} transactions</td><td class="n">${sm(T('rev'))}</td><td class="n">${sm(T('cogs'))}</td><td class="n">${sm(T('gp'))}</td><td class="n">${sm(T('inv'))}</td><td class="n">${sm(T('cash'))}</td><td class="n">${sm(T('ap'))}</td></tr></tfoot></table></div>`;
};
UI.trailDetail = (id, from = U.addDays(U.today(), -3650), to = U.today()) => {
  const all = C.ledger(from, to), e = all.find(x => x.id === id); if (!e) return;
  const arrow = (label, v, good = true) => Math.abs(v) < 0.005 ? '' : `<tr><td>${label}</td><td class="n"><b style="color:${(v > 0) === good ? 'var(--ok)' : 'var(--bad)'}">${v > 0 ? '▲ +' : '▼ −'}${U.money(Math.abs(v))}</b></td></tr>`;
  const related = all.filter(x => x.id !== e.id && (x.ref === e.ref && e.ref !== 'Daily summary' || e.related.includes(x.ref) || x.related.includes(e.ref))).sort((a, b) => (a.at > b.at ? 1 : -1));
  const m = UI.modal({title: `${ICON[e.kind] || ''} ${esc(e.label)}`, wide: true, body: `<div class="stack">
    <div class="small muted">${U.fmtTime(e.at)}${e.who ? ' · by ' + esc(e.who) : ''}${e.party ? ' · ' + esc(e.party) : ''}${e.ref ? ' · ref ' + esc(e.ref) : ''}</div>
    ${e.note ? `<div class="note">${esc(e.note)}</div>` : ''}
    <div class="grid g2"><div><h3>What it did to the numbers</h3><table class="mini" style="width:100%"><tbody>
      ${arrow('Net sales (revenue)', e.rev)}${arrow('Cost of goods sold', e.cogs, false)}${arrow('Gross profit', e.gp)}${arrow('Inventory write-offs', e.wo, false)}${arrow('Inventory value', e.inv)}${e.wip ? arrow('Work in process', e.wip) : ''}${arrow('Cash', e.cash)}${arrow('Owed to suppliers', e.ap, false)}${arrow('Sales tax owed to Utah', e.tax, false)}${arrow('Orders booked (not revenue yet)', e.booked)}
      ${[e.rev, e.cogs, e.wo, e.inv, e.cash, e.ap, e.booked, e.wip].every(v => Math.abs(v || 0) < 0.005) ? '<tr><td class="muted">No money changes — only stock moved.</td><td></td></tr>' : ''}</tbody></table></div>
    <div><h3>What physically moved</h3>${e.stock.length ? UI.table([{h: 'Item', f: x => esc(SY.item(x.itemId)?.name || x.itemId)}, {h: 'Where', f: x => esc(SY.loc(x.locId)?.name || '')}, {h: 'Qty', n: 1, f: x => x.scrap ? `${x.scrap} scrapped` : x.reserve ? `reserved ${x.reserve}` : `${x.qty > 0 ? '+' : '−'}${U.num(Math.abs(x.qty), Math.abs(x.qty) % 1 ? 2 : 0)} ${SY.item(x.itemId)?.uom === 'ea' ? '' : SY.item(x.itemId)?.uom || ''}`}, {h: 'At cost', n: 1, f: x => x.cost == null ? '' : sm(x.cost)}], e.stock) : '<div class="muted small">Nothing moved on the shelf.</div>'}</div></div>
    ${related.length ? `<div><h3>The rest of the trail</h3>${related.map(r => `<div class="row between small" style="padding:6px 0;border-bottom:1px dashed var(--line);cursor:pointer" data-rel="${esc(r.id)}"><span>${U.fmtTime(r.at)} · ${ICON[r.kind] || ''} <b>${esc(r.label)}</b></span><span>${r.rev ? 'Sales ' + sm(r.rev) + ' · ' : ''}${r.cash ? 'Cash ' + sm(r.cash) : ''}${r.booked ? 'Booked ' + sm(r.booked) : ''}</span></div>`).join('')}</div>` : ''}</div>`});
  m.$$('[data-rel]').forEach(x => x.onclick = () => { m.close(); UI.trailDetail(x.dataset.rel, from, to); });
};
const bindTrail = (el, st) => {
  bindRange(el, st, 'tr');
  el.querySelectorAll('[data-tby]').forEach(b => b.onclick = () => { st.tby = b.dataset.tby; UI.render(true); });
  el.querySelectorAll('[data-tf]').forEach(b => b.onclick = () => { st.tf = b.dataset.tf; UI.render(true); });
  el.querySelectorAll('[data-ev]').forEach(r => r.onclick = () => UI.trailDetail(r.dataset.ev));
};

const marginT = st => {
  const r = C.salesReport(st.from, st.to), rows = r.top;
  const tot = {q: U.sum(rows, x => x.q), rev: U.sum(rows, x => x.rev), cogs: U.sum(rows, x => x.cogs)};
  return `<div class="toolbar">${rangeBar(st, 'mg')}<span style="flex:1"></span>${UI.csvBtn('margin-by-product')}</div>` + UI.table([{h: 'Product', f: x => `<b>${esc(x.it.name)}</b>`}, {h: 'Units', n: 1, f: x => U.num(x.q)}, {h: 'Net sales', n: 1, f: x => U.money(x.rev)}, {h: 'Avg price', n: 1, f: x => U.money(x.q ? x.rev / x.q : 0)}, {h: 'COGS', n: 1, f: x => U.money(x.cogs)}, {h: 'Unit cost', n: 1, f: x => U.money(x.q ? x.cogs / x.q : 0)},
    {h: 'Gross profit', n: 1, f: x => `<b>${U.money(x.gp)}</b>`}, {h: 'Margin', n: 1, f: x => U.pct(x.rev ? x.gp / x.rev : 0)}, {h: 'Share of profit', f: x => `<div class="bar" style="width:110px"><i style="width:${Math.round(100 * x.gp / Math.max(1, rows[0] ? Math.max(...rows.map(y => y.gp)) : 1))}%"></i></div>`}],
    rows.slice().sort((a, b) => b.gp - a.gp), {foot: `<td>Total</td><td class="n">${U.num(tot.q)}</td><td class="n">${U.money(tot.rev)}</td><td></td><td class="n">${U.money(tot.cogs)}</td><td></td><td class="n">${U.money(tot.rev - tot.cogs)}</td><td class="n">${U.pct(tot.rev ? (tot.rev - tot.cogs) / tot.rev : 0)}</td><td></td>`});
};
const apT = () => {
  const bills = Object.values(S.suppliers).flatMap(s => (C.scorecard(s.id)?.bills || []).map(b => ({...b, s}))).sort((a, b) => (a.due > b.due ? 1 : -1));
  const buckets = [['Overdue', b => b.overdue], ['Due in 0–7 days', b => !b.overdue && b.daysLeft <= 7], ['Due in 8–30 days', b => b.daysLeft > 7 && b.daysLeft <= 30], ['Due in 31+ days', b => b.daysLeft > 30]];
  return `<div class="grid g4" style="margin-bottom:14px">${buckets.map(([l, f], i) => UI.kpi(l, U.money(U.sum(bills.filter(f), b => b.amt), 0), `${bills.filter(f).length} invoice(s)`, i === 0 && bills.some(f) ? 'accent' : '')).join('')}</div>
    <div class="row end" style="margin-bottom:10px">${UI.csvBtn('accounts-payable')}</div>` + UI.table([{h: 'Supplier', f: b => `<b>${esc(b.s.name)}</b>`}, {h: 'PO', f: b => 'PO-' + b.po.number}, {h: 'Received', f: b => U.fmtShort(b.po.receivedDate)}, {h: 'Terms', f: b => esc(b.s.terms)}, {h: 'Due', f: b => U.fmtDate(b.due)},
    {h: 'Amount', n: 1, f: b => `<b>${U.money(b.amt)}</b>`}, {h: '', f: b => b.overdue ? UI.badge(`${-b.daysLeft}d overdue`, 'bad') : UI.badge(`in ${b.daysLeft}d`, b.daysLeft <= 7 ? 'warn' : '')}, {h: '', f: b => `<button class="btn sm" data-paypo="${b.po.id}">Mark paid</button>`}], bills, {empty: 'Nothing owed to suppliers.', foot: `<td colspan="5">Total owed</td><td class="n">${U.money(U.sum(bills, b => b.amt))}</td><td colspan="2"></td>`});
};
document.addEventListener('click', e => { const b = e.target.closest?.('[data-paypo]'); if (b) UI.run(b, () => O.payPO(b.dataset.paypo), 'Payment recorded'); });

/* ================= REPORTS ================= */
const rs = () => UI.vs('rep2', () => ({rg: '90', from: U.addDays(U.today(), -89), to: U.today(), tab: 'sales', by: 'week'}));
UI.register('reports', {title: 'Manager Reports', sub: 'Sales trends, top sellers, low stock, stock by location, supplier performance, returns', icon: 'rep2', nav: 'Reports',
  render() {
    const st = rs(), r = C.salesReport(st.from, st.to);
    let body = '';
    if (st.tab === 'sales') body = `<div class="toolbar">${rangeBar(st, 'rp')}<div class="seg">${[['day', 'By day'], ['week', 'By week']].map(([k, l]) => `<button data-by="${k}" class="${st.by === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      <div class="grid g3" style="margin-bottom:14px">${UI.kpi('Net sales', U.money(r.rev, 0), `${U.fmtShort(st.from)} – ${U.fmtShort(st.to)}`, 'accent')}${UI.kpi('Gross profit', U.money(r.rev - r.cogs, 0), U.pct((r.rev - r.cogs) / r.rev) + ' margin')}${UI.kpi('Avg per open day', U.money(r.rev / Math.max(1, r.days.filter(d => d.rev).length), 0), `${r.days.filter(d => d.rev).length} selling days`)}</div>
      <div class="card"><div class="fig lg"><canvas id="ch-s"></canvas></div></div>
      <div style="margin-top:14px">${UI.table(st.by === 'week' ? [{h: 'Week of', f: w => U.fmtDate(w.w)}, {h: 'Units', n: 1, f: w => U.num(w.units)}, {h: 'Net sales', n: 1, f: w => U.money(w.rev)}, {h: 'COGS', n: 1, f: w => U.money(w.cogs)}, {h: 'Gross profit', n: 1, f: w => U.money(w.rev - w.cogs)}] : [{h: 'Date', f: d => U.parse(d.d).toLocaleDateString('en-US', {weekday: 'short', month: 'short', day: 'numeric'})}, {h: 'Units', n: 1, f: d => U.num(d.units)}, {h: 'Net sales', n: 1, f: d => U.money(d.rev)}, {h: 'Gross profit', n: 1, f: d => U.money(d.rev - d.cogs)}],
        (st.by === 'week' ? r.weeks : r.days).slice().reverse())}</div>`;
    else if (st.tab === 'top') body = `<div class="toolbar">${rangeBar(st, 'rp')}</div>${UI.table([{h: '#', f: (x, i) => i + 1}, {h: 'Item', f: x => `<b>${esc(x.it.name)}</b>`}, {h: 'Units', n: 1, f: x => U.num(x.q)}, {h: 'Net sales', n: 1, f: x => U.money(x.rev)}, {h: 'Gross profit', n: 1, f: x => U.money(x.gp)}, {h: 'Margin', n: 1, f: x => U.pct(x.gp / x.rev)}, {h: 'Share', f: x => `<div class="bar" style="width:120px"><i style="width:${Math.round(100 * x.rev / r.top[0].rev)}%"></i></div>`}], r.top)}`;
    else if (st.tab === 'low') { const low = C.lowStock(); body = `<p class="muted small">Items at or below their reorder point (inventory position ≤ ROP). Suggested quantity is EOQ-based; order-by is today because the reorder point has been reached.</p>` + UI.table([{h: 'Item', f: p => `<b>${esc(p.it.name)}</b>`}, {h: 'On hand', n: 1, f: p => U.num(p.onHand, 1)}, {h: 'Position', n: 1, f: p => U.num(p.ip, 1)}, {h: 'ROP', n: 1, f: p => U.num(p.rop, 1)}, {h: 'Suggested qty', n: 1, f: p => `<b>${U.num(p.suggest)}</b>`}, {h: 'Order by', f: p => U.fmtDate(p.orderBy)}, {h: 'Source', f: p => esc(S.suppliers[p.it.supplierId]?.name || 'Production')}, {h: 'Lead time', n: 1, f: p => p.L + ' d'}], low, {empty: 'Nothing is low.'})
      + `<h3 style="margin-top:16px">Coming up next (next order dates)</h3>` + UI.table([{h: 'Item', f: p => esc(p.it.name)}, {h: 'Position', n: 1, f: p => U.num(p.ip, 1)}, {h: 'ROP', n: 1, f: p => U.num(p.rop, 1)}, {h: 'Projected order-by', f: p => U.fmtDate(p.orderBy)}], SY.itemsList().map(i => C.policy(i.id)).filter(p => !p.below && p.orderBy && p.orderBy <= U.addDays(U.today(), 21)).sort((a, b) => (a.orderBy > b.orderBy ? 1 : -1)), {empty: 'Nothing due in the next 3 weeks.'}); }
    else if (st.tab === 'loc') { const val = C.valuation(); body = SY.locList().map(l => `<div class="card" style="margin-bottom:12px"><div class="card-h"><h3>${esc(l.name)}</h3><b>${U.money(val.byLoc[l.id])}</b></div>${UI.table([{h: 'Item', f: r => esc(r.it.name)}, {h: 'Qty', n: 1, f: r => UI.qtyFmt(r.byLoc[l.id], r.it)}, {h: 'Value', n: 1, f: r => U.money(r.byLoc[l.id] * r.cost)}], val.rows.filter(r => r.byLoc[l.id] > 0))}</div>`).join(''); }
    else if (st.tab === 'sup') { const cs = Object.values(S.suppliers).map(s => C.scorecard(s.id)); body = `<div class="card" style="margin-bottom:14px"><h3>Average actual vs quoted lead time</h3><div class="fig"><canvas id="ch-sup"></canvas></div></div>` + UI.table([{h: 'Supplier', f: c => `<b>${esc(c.s.name)}</b>`}, {h: 'Quoted LT', n: 1, f: c => c.quoted + ' d'}, {h: 'Avg actual LT', n: 1, f: c => c.avgLT == null ? '—' : c.avgLT.toFixed(1) + ' d'}, {h: 'Variance', n: 1, f: c => c.avgLT == null ? '—' : `<b style="color:var(${c.avgLT - c.quoted > 1 ? '--bad' : '--ok'})">${(c.avgLT - c.quoted >= 0 ? '+' : '') + (c.avgLT - c.quoted).toFixed(1)} d</b>`}, {h: 'On-time', n: 1, f: c => U.pct(c.onTimeRate, 0)}, {h: 'Fill rate', n: 1, f: c => U.pct(c.fill)}, {h: 'Rating', n: 1, f: c => Math.round(c.score)}, {h: '', f: c => UI.status(c.verdict)}], cs); }
    else if (st.tab === 'ret') { const lines = Object.values(S.sales).filter(s => s.type !== 'sale').flatMap(s => s.lines.filter(l => l.qty < 0)); const by = {}; lines.forEach(l => { const o = (by[l.reason] ||= {reason: l.reason, units: 0, value: 0, wo: 0}); o.units -= l.qty; o.value -= l.revenue; o.wo += l.writeoff || 0; }); body = UI.table([{h: 'Reason code', f: x => esc(x.reason)}, {h: 'Units', n: 1, f: x => x.units}, {h: 'Revenue reversed', n: 1, f: x => U.money(x.value)}, {h: 'Written off', n: 1, f: x => U.money(x.wo)}], Object.values(by).sort((a, b) => b.units - a.units), {empty: 'No returns recorded yet.'}); }
    if (st.tab === 'abc') body = abcT();
    if (st.tab === 'slow') body = slowT();
    if (st.tab === 'ret') body = retRateT(st) + `<h3 style="margin-top:16px">By reason code</h3>` + body;
    body = `<div class="row end" style="margin-bottom:8px">${UI.csvBtn('report-' + st.tab)}</div>` + body;
    return `<div class="tabs">${[['sales', 'Sales by day / week'], ['top', 'Top sellers'], ['low', 'Low stock'], ['loc', 'Inventory by location'], ['sup', 'Supplier performance'], ['ret', 'Returns'], ['abc', 'ABC analysis'], ['slow', 'Slow movers']].map(([k, l]) => `<button data-tab="${k}" class="${st.tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>${body}`;
  },
  after(el) {
    const st = rs();
    el.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { st.tab = b.dataset.tab; UI.render(true); });
    el.querySelectorAll('[data-by]').forEach(b => b.onclick = () => { st.by = b.dataset.by; UI.render(true); });
    if (el.querySelector('#rp-f')) bindRange(el, st, 'rp');
    if (st.tab === 'sales') { const r = C.salesReport(st.from, st.to), xs = st.by === 'week' ? r.weeks : r.days;
      UI.chart('ch-s', {type: 'bar', data: {labels: xs.map(x => U.fmtShort(x.w || x.d)), datasets: [{label: 'Net sales', data: xs.map(x => U.r2(x.rev)), backgroundColor: UI.col.ember, borderRadius: 3}, {type: 'line', label: 'Gross profit', data: xs.map(x => U.r2(x.rev - x.cogs)), borderColor: UI.col.espresso, backgroundColor: UI.col.espresso, pointRadius: st.by === 'day' ? 0 : 3, tension: .3}]}, options: {scales: {x: {ticks: {maxTicksLimit: 12}}}}}); }
    if (st.tab === 'sup') { const cs = Object.values(S.suppliers).map(s => C.scorecard(s.id));
      UI.chart('ch-sup', {type: 'bar', data: {labels: cs.map(c => c.s.name.split(' ').slice(0, 2).join(' ')), datasets: [{label: 'Quoted', data: cs.map(c => c.quoted), backgroundColor: UI.col.sand, borderRadius: 4}, {label: 'Actual (avg)', data: cs.map(c => U.r2(c.avgLT || 0)), backgroundColor: UI.col.ember, borderRadius: 4}]}}); }
  }});

const abcT = () => {
  const val = C.valuation(), tv = C.turnover(90);
  const rows = tv.byItem.map(r => ({...r, usage: r.annualCogs})).filter(r => r.usage > 0).sort((a, b) => b.usage - a.usage);
  const total = U.sum(rows, r => r.usage); let cum = 0;
  rows.forEach(r => { cum += r.usage; r.cum = cum / total; r.cls = r.cum - r.usage / total < 0.8 ? 'A' : r.cum - r.usage / total < 0.95 ? 'B' : 'C'; });
  const cnt = k => rows.filter(r => r.cls === k).length, sh = k => U.sum(rows.filter(r => r.cls === k), r => r.usage) / total;
  return `<p class="muted small">ABC analysis ranks items by annual dollar usage (usage × cost). <b>A</b> items (top 80% of value) deserve tight control and frequent cycle counts; <b>C</b> items can be ordered in bulk and counted rarely.</p>
    <div class="grid g3" style="margin-bottom:14px">${['A', 'B', 'C'].map(k => UI.kpi(`Class ${k}`, `${cnt(k)} items`, `${U.pct(sh(k), 0)} of annual usage value`, k === 'A' ? 'accent' : '')).join('')}</div>` +
    UI.table([{h: 'Class', f: r => UI.badge(r.cls, r.cls === 'A' ? 'ember' : r.cls === 'B' ? 'warn' : '')}, {h: 'Item', f: r => `<b>${esc(r.it.name)}</b>`}, {h: 'Type', f: r => UI.badge(r.it.type)}, {h: 'Annual usage value', n: 1, f: r => U.money(r.usage, 0)}, {h: 'Share', n: 1, f: r => U.pct(r.usage / total, 1)}, {h: 'Cumulative', n: 1, f: r => U.pct(r.cum, 1)}, {h: 'On hand value', n: 1, f: r => U.money(r.value)}, {h: 'Count every', f: r => r.cls === 'A' ? '2 weeks' : r.cls === 'B' ? 'month' : 'quarter'}], rows);
};
const slowT = () => {
  const t = U.today(), last = {};
  Object.entries(C.salesByDay(U.addDays(t, -179), t)).forEach(([d, its]) => Object.entries(its).forEach(([id, v]) => { if (v.q > 0 && (!last[id] || d > last[id])) last[id] = d; }));
  const dem = C.demandAll(90);
  const rows = SY.itemsList(i => !i.custom).map(it => { const oh = SY.onHand(it.id), avg = dem[it.id]?.avg || 0; const lastUse = it.type === 'component' ? null : last[it.id];
    return {it, oh, value: oh * (it.avgCost || 0), avg, dos: avg > 0 ? oh / avg : Infinity, lastUse}; }).filter(r => r.oh > 0 && (r.dos > 60 || (r.lastUse && U.daysBetween(r.lastUse, t) > 30))).sort((a, b) => b.value - a.value);
  return `<p class="muted small">Items with more than 60 days of supply on hand (or no sale in 30+ days). Cash tied up here could fund faster sellers. Consider a promotion, smaller orders or a lower reorder point.</p>` +
    UI.table([{h: 'Item', f: r => `<b>${esc(r.it.name)}</b>`}, {h: 'On hand', n: 1, f: r => UI.qtyFmt(r.oh, r.it)}, {h: 'Value tied up', n: 1, f: r => U.money(r.value)}, {h: 'Avg daily use', n: 1, f: r => U.num(r.avg, 2)}, {h: 'Days of supply', n: 1, f: r => isFinite(r.dos) ? `<b>${Math.round(r.dos)}</b>` : '∞'}, {h: 'Last sold', f: r => r.it.type === 'component' ? '—' : U.fmtShort(r.lastUse)}], rows, {empty: 'No slow movers — everything turns within 60 days.', foot: `<td colspan="2">Total value in slow movers</td><td class="n">${U.money(U.sum(rows, r => r.value))}</td><td colspan="3"></td>`});
};
const retRateT = st => {
  const sold = {}, ret = {}, qual = {};
  Object.values(S.sales).forEach(s => { const d = (s.at || '').slice(0, 10); if (d < st.from || d > st.to) return; s.lines.forEach(l => { if (l.qty < 0) { ret[l.itemId] = (ret[l.itemId] || 0) - l.qty; if (l.quality || /Quality/.test(l.reason || '')) qual[l.itemId] = (qual[l.itemId] || 0) - l.qty; } }); });
  C.salesReport(st.from, st.to).top.forEach(x => sold[x.id] = x.q + (ret[x.id] || 0));
  const rows = SY.itemsList(i => i.type !== 'component').map(it => ({it, sold: sold[it.id] || 0, ret: ret[it.id] || 0, qual: qual[it.id] || 0})).filter(r => r.sold || r.ret).map(r => ({...r, rate: r.sold ? r.ret / r.sold : 0})).sort((a, b) => b.rate - a.rate || b.sold - a.sold);
  return `<div class="toolbar">${rangeBar(st, 'rp')}</div><h3>Return rate by product</h3>` + UI.table([{h: 'Product', f: r => `<b>${esc(r.it.name)}</b>`}, {h: 'Units sold', n: 1, f: r => U.num(r.sold)}, {h: 'Returned', n: 1, f: r => r.ret}, {h: 'Quality returns', n: 1, f: r => r.qual}, {h: 'Return rate', n: 1, f: r => `<b style="color:var(${r.rate > 0.03 ? '--bad' : '--ink'})">${U.pct(r.rate, 2)}</b>`}], rows, {empty: 'No sales in this range.'});
};

/* ================= SETUP ================= */
UI.register('setup', {title: 'Settings', sub: 'Tax, costs, people and data · all values used in calculations are editable here', icon: 'set',
  render() {
    const set = SY.settings();
    return `<div class="grid g2"><div class="card"><h2>Business settings</h2><div class="fields">
        <div><label for="s-tax">Sales tax rate (%)</label><input id="s-tax" data-k="taxRate" data-pct type="number" step="0.01" value="${U.r2((set.taxRate || 0) * 100)}"></div>
        <div><label for="s-pl">Production lead time (days)</label><input id="s-pl" data-k="productionLeadDays" type="number" value="${set.productionLeadDays || 2}"></div>
        <div><label for="s-oc">Ordering cost ($ / order)</label><input id="s-oc" data-k="orderingCost" type="number" step="0.01" value="${set.orderingCost}"></div>
        <div><label for="s-hc">Holding cost (% / yr)</label><input id="s-hc" data-k="holdingCostPct" data-pct type="number" step="0.1" value="${U.r2((set.holdingCostPct || 0) * 100)}"></div>
        <div><label for="s-z">Service level z</label><input id="s-z" data-k="serviceZ" type="number" step="0.01" value="${set.serviceZ}"></div>
        <div><label for="s-rp">Review period (days)</label><input id="s-rp" data-k="reviewPeriodDays" type="number" value="${set.reviewPeriodDays}"></div></div>
        <h3 style="margin-top:16px">Monthly operating expenses</h3>${Object.entries(set.opex || {}).map(([k, v]) => `<div class="row" style="margin-bottom:6px"><span style="flex:1">${esc(k)}</span><input data-ox="${esc(k)}" type="number" value="${v}" style="width:130px"></div>`).join('')}</div>
      <div class="card"><h2>Staff logins</h2>${UI.table([{h: 'Name', f: s => `<input data-sn="${s.id}" value="${esc(s.name)}">`}, {h: 'Role', f: s => `<select data-sr="${s.id}">${Object.keys(UI.ROLES).concat(UI.ROLES[s.role] ? [] : [s.role]).map(r => `<option ${r === s.role ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select>`}, {h: 'PIN', f: s => `<input data-sp="${s.id}" value="${esc(s.pin)}" inputmode="numeric" style="width:90px">`}], Object.values(S.staff).sort((a, b) => a.id > b.id ? 1 : -1))}
        <details style="margin-top:12px"><summary class="small" style="cursor:pointer;font-weight:600">What each role can open</summary>${UI.table([{h: 'Role', f: ([r]) => `<b>${esc(r)}</b>`}, {h: 'Screens', f: ([, v]) => v === '*' ? 'Everything, including Settings' : v.map(x => esc(UI.views[x]?.nav || UI.views[x]?.title || x)).join(', ')}], Object.entries(UI.ROLES))}</details>
        <h2 style="margin-top:18px">Customers</h2>${UI.table([{h: 'Name', f: c => esc(c.name)}, {h: 'Email (login)', f: c => esc(c.email || '')}, {h: 'Account', f: c => c.guest ? UI.badge('Guest', 'info') : UI.badge('Rewards member', 'ok')}, {h: 'Points', n: 1, f: c => c.guest ? '—' : SY.O.points(c.id).balance}, {h: 'Phone', f: c => esc(c.phone || '')}], Object.values(S.customers).sort((x, y) => (x.guest ? 1 : 0) - (y.guest ? 1 : 0) || x.name.localeCompare(y.name)))}
        <button class="btn sm" data-addc style="margin-top:8px">${UI.icon('plus')} Add customer</button></div></div>
      <div class="card" style="margin-top:14px"><h2>Demo data</h2><p class="muted">Reloads the starting data set (27 items, 5+ BOMs, 3 locations, 6 suppliers, 10 customers, ~6 months of sales, PO and production history). Dates shift so history always ends today. Use before the demo to start clean.</p>
        <button class="btn danger" data-reset>Reset to starting data</button> <span data-prog class="small muted"></span></div>`;
  },
  after(el) {
    el.querySelectorAll('[data-k]').forEach(i => i.onchange = () => UI.run(null, () => SY.update('config', 'settings', {[i.dataset.k]: i.hasAttribute('data-pct') ? +i.value / 100 : +i.value}), 'Saved'));
    el.querySelectorAll('[data-ox]').forEach(i => i.onchange = () => UI.run(null, () => SY.update('config', 'settings', {opex: {...SY.settings().opex, [i.dataset.ox]: +i.value}}), 'Saved'));
    [['sn', 'name'], ['sr', 'role'], ['sp', 'pin']].forEach(([a, k]) => el.querySelectorAll(`[data-${a}]`).forEach(i => i.onchange = () => UI.run(null, () => SY.update('staff', i.dataset[a], {[k]: i.value.trim()}), 'Saved')));
    el.querySelector('[data-addc]').onclick = () => { const m = UI.modal({title: 'Add customer', body: `<div class="fields">${[['n', 'Name'], ['e', 'Email'], ['p', 'Phone'], ['c', 'City'], ['pin', '4-digit PIN']].map(([k, l]) => `<div><label for="c-${k}">${l}</label><input id="c-${k}"></div>`).join('')}</div>`, foot: '<button class="btn pri" data-go>Save</button>'});
      m.$('[data-go]').onclick = e => UI.run(e.currentTarget, async () => { const id = 'CUS-' + (100 + Object.keys(S.customers).length + 1); await SY.set('customers', id, {id, name: m.$('#c-n').value, email: m.$('#c-e').value.trim().toLowerCase(), phone: m.$('#c-p').value, city: m.$('#c-c').value, pin: m.$('#c-pin').value || '0000', since: U.today()}); m.close(); }, 'Customer added'); };
    el.querySelector('[data-reset]').onclick = async e => { if (!await UI.confirm('Reset all data?', 'Every sale, order, adjustment and setting goes back to the starting data set. This cannot be undone.', 'Reset')) return;
      const p = el.querySelector('[data-prog]'); UI.run(e.target, () => SY.loadSeed((d, t, note) => p.textContent = note || `Loading ${d} / ${t}…`), 'Starting data loaded'); };
  }});

/* ================= ABOUT ================= */
UI.register('about', {title: 'About this system', sub: 'How Smell Yeah! ERP was built and how its numbers are computed', icon: 'info',
  render() {
    const n = k => Object.keys(S[k]).length;
    return `<div class="grid g2"><div class="card"><h2>Built with</h2><div class="stack">
      <div><b>AI coding tool:</b> Claude (Anthropic) — Claude Opus 5.5 in the Claude app, used to design the data model, write all application code, generate the starting data, and test calculations.</div>
      ${window.SY_BACKEND === 'supabase' ? `<div><b>Database:</b> Supabase (PostgreSQL) with realtime subscriptions — every user’s screen listens for changes, so a sale on one login updates inventory on every other login within seconds.</div>
      ${window.SY_AI_OFF ? '' : '<div><b>AI features:</b> Claude via the Anthropic API, called through a Supabase Edge Function that keeps the API key secret. Powers the demand forecast and the “Ask the ERP” assistant, which reads live data through tools the app provides.</div>'}`
      : `<div><b>Database:</b> Claude Artifacts shared database — a realtime document store. Every user’s screen subscribes to live changes, so a sale on one login updates inventory on every other login within seconds.</div>
      <div><b>AI features:</b> Claude, called from inside the app, powers the demand forecast and the “Ask the ERP” assistant. It reads live data through tools the app provides.</div>`}
      <div><b>Libraries:</b> Chart.js (charts), JsBarcode (EAN-13 label rendering), ZXing (reading barcodes from phone-camera photos).</div>
      <div><b>Hosting:</b> ${window.SY_BACKEND === 'supabase' ? 'GitHub Pages (static website) — source code on GitHub, opens on any laptop or phone browser.' : 'published as a Claude artifact (web app) — opens on any laptop or phone browser.'}</div>
      <div><b>Team:</b> ${Object.values(S.staff).map(s => esc(s.name) + ' (' + esc(s.role) + ')').join(', ')}.</div></div></div>
    <div class="card"><h2>What’s in the database right now</h2>${UI.table([{h: 'Collection', f: x => x[0]}, {h: 'Records', n: 1, f: x => x[1]}], [['Items', n('items')], ['Stock records (item × location)', n('stock')], ['Locations', n('locations')], ['Suppliers', n('suppliers')], ['Customers', n('customers')], ['Sales history months (daily summaries)', n('history')], ['Live sales / returns', n('sales')], ['Sales orders', n('salesOrders')], ['Purchase orders', n('purchaseOrders')], ['Production orders', n('productionOrders')], ['Inventory movements', n('moves')]])}</div></div>
    <div class="card" style="margin-top:14px"><h2>How the modules connect</h2><div class="formula" style="white-space:pre-wrap">Sale (POS or sales order) → finished candles leave a location → revenue + COGS at weighted average cost → P&L, turnover
Usage history → average daily demand & variability → reorder point, safety stock, EOQ → purchase / production suggestions
Confirmed sales orders × bill of materials → component requirements − on hand − open POs → MRP planned orders with order-by dates
Purchase order sent → expected date = order date + quoted lead time → receipt raises stock & re-averages cost → supplier scorecard (on-time, lead time, fill, payables)
Production order released → components issued per BOM → completed → candles received at rolled-up cost (scrap absorbed) → yield / scrap / cycle-time metrics
Return / exchange → revenue & COGS reversed → item restocked, sent to studio quality inspection, or written off</div></div>`;
  }});
}
