/* Smell Yeah! ERP — Wow factors: AI demand forecast & Ask-the-ERP assistant (Claude, via the artifact `sample` capability) */
{
const SY = window.SY, U = SY.U, S = SY.state, UI = SY.UI, C = SY.C, O = SY.O, esc = U.esc;
const getSample = async () => { try { return await (window.claude?.use?.('sample') ?? null); } catch { return null; } };
const aiErr = e => ({not_granted: 'AI isn’t available here (Claude access not allowed, or the website’s AI function isn’t set up).', sampling_disabled: 'Claude isn’t available for this account.', rate_limited: 'Claude is busy or your usage limit was reached — try again in a minute.', invalid_json: 'Claude’s answer wasn’t in the expected format — try again.', cancelled: 'Stopped.'})[e?.code] || ('AI request failed' + (e?.code ? ` (${e.code})` : '') + ' — try again.');

/* ---------- weekly history & statistical baseline ---------- */
const weeklyHistory = (weeks = 26) => {
  const end = U.addDays(U.weekStart(U.today()), -1), start = U.addDays(U.weekStart(U.today()), -7 * weeks);
  const sbd = C.salesByDay(start, end);
  const ws = []; for (let k = 0; k < weeks; k++) ws.push(U.addDays(start, 7 * k));
  const fg = SY.itemsList(i => i.type === 'finished' || i.type === 'resale');
  const per = {}; fg.forEach(i => per[i.id] = ws.map(() => 0));
  Object.entries(sbd).forEach(([d, items]) => { const k = Math.floor(U.daysBetween(start, d) / 7); Object.entries(items).forEach(([id, v]) => { if (per[id] && k >= 0 && k < weeks) per[id][k] += Math.max(0, v.q); }); });
  return {ws, per, start, end};
};
const holt = (y, h = 8, a = 0.45, b = 0.15) => {
  let l = y[0], t = (y[3] - y[0]) / 3 || 0;
  for (let i = 1; i < y.length; i++) { const pl = l; l = a * y[i] + (1 - a) * (l + t); t = b * (l - pl) + (1 - b) * t; }
  return Array.from({length: h}, (_, k) => Math.max(0, l + (k + 1) * t));
};
const nthDow = (y, m, dow, n) => { const d = new Date(y, m, 1); const off = (dow - d.getDay() + 7) % 7; return U.iso(new Date(y, m, 1 + off + 7 * (n - 1))); };
const calendar = () => { const y = +U.today().slice(0, 4); const ev = [];
  [y, y + 1].forEach(Y => { ev.push(['Thanksgiving', nthDow(Y, 10, 4, 4)], ['Black Friday', U.addDays(nthDow(Y, 10, 4, 4), 1)], ['Christmas', `${Y}-12-25`], ['New Year’s Day', `${Y}-01-01`], ['Valentine’s Day', `${Y}-02-14`], ['Father’s Day', nthDow(Y, 5, 0, 3)]); });
  return ev.filter(([, d]) => d >= U.today() && d <= U.addDays(U.today(), 70)).sort((a, b) => (a[1] > b[1] ? 1 : -1)); };

/* ================= AI DEMAND FORECAST ================= */
const fst = () => UI.vs('fc', {busy: false, msg: ''});
UI.register('forecast', {ai: true,title: 'AI Demand Forecast', sub: 'Statistical baseline from 26 weeks of sales + Claude’s read of seasonality, holidays and open orders', icon: 'ai', nav: 'AI Forecast',
  render() {
    const st = fst(), f = S.forecasts.latest, wh = weeklyHistory();
    const ids = Object.keys(wh.per);
    const rows = ids.map(id => { const y = wh.per[id], base = holt(y); const ai = f?.items?.[id];
      return {it: SY.item(id), last4: U.sum(y.slice(-4)), base4: U.sum(base.slice(0, 4)), ai4: ai ? U.sum((ai.weekly || []).slice(0, 4)) : null, ai, base}; }).filter(r => r.it).sort((a, b) => b.last4 - a.last4);
    const tot = k => U.sum(rows, r => r[k] || 0);
    return `<div class="grid g4" style="margin-bottom:14px">${UI.kpi('Last 4 weeks (actual)', U.num(tot('last4')) + ' units', 'candles + accessories')}${UI.kpi('Baseline next 4 weeks', U.num(tot('base4')) + ' units', 'Holt trend smoothing')}
      ${UI.kpi('AI forecast next 4 weeks', f ? U.num(tot('ai4')) + ' units' : '—', f ? `${tot('base4') ? (tot('ai4') >= tot('base4') ? '▲ ' : '▼ ') + U.pct(Math.abs(tot('ai4') / tot('base4') - 1)) + ' vs baseline' : ''}` : 'not generated yet', 'accent')}
      ${UI.kpi('Last generated', f ? U.fmtShort(f.generatedAt.slice(0, 10)) : '—', f ? `${new Date(f.generatedAt).toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit'})} · by ${esc(f.by)}` : 'Click Generate')}</div>
    <div class="card" style="margin-bottom:14px"><div class="card-h"><h2>Weekly unit sales — history & forecast</h2>
      <div class="row"><span class="small muted">Upcoming: ${calendar().map(([n, d]) => `${n} ${U.fmtShort(d)}`).join(' · ') || '—'}</span>
      <button class="btn pri" data-gen ${st.busy ? 'disabled' : ''}>${UI.icon('ai')} ${st.busy ? 'Claude is forecasting…' : f ? 'Regenerate AI forecast' : 'Generate AI forecast'}</button></div></div>
      ${st.msg ? `<div class="note" style="margin-bottom:10px">${esc(st.msg)}</div>` : ''}<div class="fig lg"><canvas id="ch-fc"></canvas></div></div>
    ${f?.summary ? `<div class="card" style="margin-bottom:14px"><h2>Claude’s read</h2><p style="margin:0 0 8px">${esc(f.summary)}</p>${(f.risks || []).length ? `<ul style="margin:0;padding-left:18px">${f.risks.map(r => `<li>${esc(r)}</li>`).join('')}</ul>` : ''}
      <div class="row" style="margin-top:12px"><a class="btn" href="#replenish">See reorder points using this forecast →</a><span class="small muted">In Replenishment, tick “Use AI demand forecast”: average daily usage switches to the forecast and ROP / EOQ / suggested orders recalculate. Components follow through the BOMs.</span></div></div>` : ''}
    ${UI.table([{h: 'Item', f: r => `<b>${esc(r.it.name)}</b>`}, {h: 'Last 4 wks', n: 1, f: r => U.num(r.last4)}, {h: 'Baseline next 4', n: 1, f: r => U.num(r.base4)}, {h: 'AI next 4', n: 1, f: r => r.ai4 == null ? '—' : `<b>${U.num(r.ai4)}</b>`},
      {h: 'AI vs baseline', n: 1, f: r => r.ai4 == null || !r.base4 ? '—' : `<span style="color:var(${r.ai4 >= r.base4 ? '--ok' : '--bad'})">${r.ai4 >= r.base4 ? '+' : ''}${U.pct(r.ai4 / r.base4 - 1, 0)}</span>`},
      {h: 'Days of stock at AI rate', n: 1, f: r => { const d = r.ai?.daily; return d ? U.num(SY.onHand(r.it.id) / d, 0) : '—'; }}, {h: 'Why', f: r => `<span class="small">${esc(r.ai?.why || '')}</span>`}], rows)}`;
  },
  after() {
    const st = fst(), f = S.forecasts.latest, wh = weeklyHistory();
    const tot = wh.ws.map((_, k) => U.sum(Object.values(wh.per), a => a[k]));
    const base = holt(tot), fut = Array.from({length: 8}, (_, k) => U.addDays(U.weekStart(U.today()), 7 * k));
    const aiTot = f?.items ? fut.map((_, k) => U.sum(Object.values(f.items), v => (v.weekly || [])[k] || 0)) : null;
    const labels = [...wh.ws, ...fut].map(U.fmtShort), pad = n => Array(n).fill(null);
    UI.chart('ch-fc', {type: 'line', data: {labels, datasets: [{label: 'Actual', data: [...tot, ...pad(8)], borderColor: UI.col.espresso, backgroundColor: UI.col.espresso, tension: .25},
      {label: 'Baseline (Holt)', data: [...pad(tot.length - 1), tot[tot.length - 1], ...base], borderColor: UI.col.sand, borderDash: [6, 4], pointRadius: 0},
      ...(aiTot ? [{label: 'AI forecast', data: [...pad(tot.length - 1), tot[tot.length - 1], ...aiTot], borderColor: UI.col.ember, backgroundColor: UI.col.ember, borderWidth: 3, tension: .25}] : [])]},
      options: {scales: {x: {ticks: {maxTicksLimit: 12}}}}});
    const btn = document.querySelector('[data-gen]'); if (!btn) return;
    btn.onclick = async () => {
      const sample = await getSample();
      if (!sample) { st.msg = 'AI isn’t available right now (on the website, check that the Supabase “ai” function and API key are set up).'; UI.render(true); return; }
      st.busy = true; st.msg = 'Sending 26 weeks of sales, open orders and the holiday calendar to Claude… this takes 20–60 seconds.'; UI.render(true);
      try {
        const items = Object.keys(wh.per).map(id => ({id, name: SY.item(id).name, price: SY.item(id).price, weekly_units_last_26: wh.per[id], baseline_next_8: holt(wh.per[id]).map(x => Math.round(x * 10) / 10), on_hand: SY.onHand(id)}));
        const orders = Object.values(S.salesOrders).filter(o => o.status === 'Order Placed').map(o => ({due: o.dueDate, lines: o.lines.map(l => ({id: l.itemId, qty: l.qty - (l.fulfilled || 0)}))}));
        const prompt = `You are the demand planner for Smell Yeah! Candles, a small men's candle brand in Provo, Utah (storefront closed Sundays; rugged outdoorsy scents; strong gift demand). Today is ${U.today()}.
Weeks below start on Mondays; the first week begins ${wh.start}; the next forecast week begins ${fut[0]}.
Upcoming events in the next 10 weeks: ${JSON.stringify(calendar())}.
Known future demand already on confirmed sales orders (bulk gift orders, NOT included in walk-in history): ${JSON.stringify(orders)}.
Per item: weekly walk-in/online unit sales for the last 26 weeks, a Holt trend baseline for the next 8 weeks, and current on-hand units:
${JSON.stringify(items)}

Forecast weekly WALK-IN + ONLINE retail unit demand for each item for the next 8 weeks (exclude the confirmed sales orders above — those are handled by MRP). Use the seasonal pattern in the history (summer low, fall ramp), holiday gift peaks (Black Friday through Christmas for a men's gift brand), the post-Christmas January drop, and per-scent seasonality you can see in the data. Be realistic, not optimistic.
Reply with ONLY JSON: {"summary": "2-3 sentence plain-English outlook for the manager", "risks": ["up to 3 short, specific stock risks or actions"], "items": {"<item id>": {"weekly": [8 numbers], "why": "max 12 words"}}} — include every item id given.`;
        const res = await sample.json(prompt, {modelTier: 'default'});
        if (!res?.items) throw {code: 'invalid_json'};
        const out = {};
        Object.entries(res.items).forEach(([id, v]) => { if (!S.items[id]) return; const w = (v.weekly || []).slice(0, 8).map(x => Math.max(0, +x || 0)); out[id] = {weekly: w, daily: U.sum(w.slice(0, 4)) / 28, why: String(v.why || '').slice(0, 120)}; });
        await SY.set('forecasts', 'latest', {generatedAt: U.now(), by: SY.who(), summary: String(res.summary || '').slice(0, 800), risks: (res.risks || []).slice(0, 3).map(String), items: out, horizonStart: fut[0]});
        st.msg = '';
      } catch (e) { console.error(e); st.msg = aiErr(e); }
      st.busy = false; UI.render(true);
    };
  }});

/* ================= ASK THE ERP ================= */
const ch = () => UI.vs('chat', {msgs: [], busy: false});
const tools = () => [
  {name: 'get_overview', description: 'Company snapshot: last-30-day P&L, inventory value & turnover, counts of open orders, items below reorder point.', execute: () => { const t = U.today(), p = C.pnl(U.addDays(t, -29), t), tv = C.turnover(90);
    return {today: t, last30: {netSales: U.r2(p.netSales), grossProfit: U.r2(p.gp), grossMargin: U.r2(p.gm * 100) + '%', netOperatingIncome: U.r2(p.noi), units: p.units}, inventoryValue: U.r2(C.valuation().total), turnoverPerYear: U.r2(tv.turns), daysOnHand: Math.round(tv.dio),
      openSalesOrders: Object.values(S.salesOrders).filter(o => o.status === 'Order Placed').length, openPOs: Object.values(S.purchaseOrders).filter(p => p.status === 'Order Sent').length, itemsBelowROP: C.lowStock().map(p => p.it.name)}; }},
  {name: 'get_inventory', description: 'Every item with on-hand by location, avg cost, price, reorder point, EOQ, inventory position, backorders and estimated available date.', execute: () => SY.itemsList().map(i => { const p = C.policy(i.id), a = C.availability(i.id);
    return {id: i.id, name: i.name, type: i.type, onHand: Object.fromEntries(SY.locList().map(l => [l.short, U.r2(SY.qty(i.id, l.id))])), avgCost: U.r2(i.avgCost), price: i.price, avgDailyUse: U.r2(p.avg), rop: U.r2(p.rop), eoq: Math.round(p.eoq), position: U.r2(p.ip), belowROP: p.below, backordered: a.back, etaIfShort: a.eta}; })},
  {name: 'get_sales', description: 'Profit & loss and top sellers for a date range. Dates YYYY-MM-DD.', inputSchema: {type: 'object', properties: {from: {type: 'string'}, to: {type: 'string'}}, required: ['from', 'to']},
    execute: ({from, to}) => { from = String(from); to = String(to); const p = C.pnl(from, to), r = C.salesReport(from, to); return {pnl: {gross: U.r2(p.gross), discounts: U.r2(p.disc), returns: U.r2(p.ret), netSales: U.r2(p.netSales), cogs: U.r2(p.cogs), grossProfit: U.r2(p.gp), writeoffs: U.r2(p.writeoffs), opex: U.r2(p.opex), netOperatingIncome: U.r2(p.noi)}, top: r.top.slice(0, 10).map(x => ({item: x.it.name, units: x.q, revenue: U.r2(x.rev), margin: U.r2(100 * x.gp / x.rev) + '%'})), weekly: r.weeks.map(w => ({week: w.w, revenue: U.r2(w.rev)}))}; }},
  {name: 'get_suppliers', description: 'Supplier scorecards: rating, verdict (Keep/Watch/Replace), on-time rate, avg actual vs quoted lead time, fill rate, amounts owed and next due date.', execute: () => Object.values(S.suppliers).map(s => { const c = C.scorecard(s.id); return {name: s.name, terms: s.terms, rating: Math.round(c.score), verdict: c.verdict, onTime: U.r2(100 * c.onTimeRate) + '%', avgLeadDays: U.r2(c.avgLT), quotedLeadDays: c.quoted, fillRate: U.r2(100 * c.fill) + '%', owed: U.r2(c.owed), overdue: U.r2(c.overdue), nextDue: c.bills[0]?.due || null, receivedPOs: c.recd.length}; })},
  {name: 'get_mrp', description: 'Next-4-week MRP: component requirements from confirmed sales orders, planned order quantities and order-by dates, plus the parent demand.', execute: () => { const r = C.mrp({}); return {parents: r.parents.map(p => ({so: 'SO-' + p.so, item: SY.item(p.itemId).name, qty: p.qty, due: p.due})), components: r.rows.map(x => ({item: x.it.name, onHand: U.r2(x.onHand), grossNeed: U.r2(x.gross), openPOs: U.r2(x.receipts), toOrder: x.totalPlanned, orderBy: x.firstOrder?.orderBy || null, status: x.status}))}; }},
  {name: 'get_production', description: 'Production metrics and recent work orders for a date range (yield, scrap, cycle time, reasons).', inputSchema: {type: 'object', properties: {from: {type: 'string'}, to: {type: 'string'}}, required: ['from', 'to']},
    execute: ({from, to}) => { const r = C.production(String(from), String(to)); return {orders: r.orders, started: r.started, good: r.good, scrap: r.scrap, yield: U.r2(100 * r.yield) + '%', scrapRate: U.r2(100 * r.scrapRate) + '%', avgCycleHours: U.r2(r.avgCycle), scrapReasons: r.reasons, open: Object.values(S.productionOrders).filter(w => ['Planned', 'In Progress'].includes(w.status)).map(w => ({wo: 'WO-' + w.number, item: SY.item(w.itemId).name, qty: w.qtyPlanned, status: w.status, due: w.dueDate}))}; }},
  {name: 'get_orders', description: 'Open sales orders (with stock readiness) and open purchase orders (with expected dates).', execute: () => ({salesOrders: Object.values(S.salesOrders).filter(o => o.status === 'Order Placed').map(o => ({so: 'SO-' + o.number, customer: S.customers[o.customerId]?.name, due: o.dueDate, lines: o.lines.map(l => ({item: SY.item(l.itemId).name, qty: l.qty, haveAtLocation: SY.qty(l.itemId, o.locId)}))})),
    purchaseOrders: Object.values(S.purchaseOrders).filter(p => p.status === 'Order Sent').map(p => ({po: 'PO-' + p.number, supplier: S.suppliers[p.supplierId].name, ordered: p.orderDate, expected: p.expectedDate, lines: p.lines.map(l => ({item: SY.item(l.itemId).name, qty: l.qty, received: l.received}))}))})},
];
const RULES = () => `You are "Ask the ERP", the built-in assistant inside Smell Yeah! Candles' ERP (a men's candle maker in Provo, Utah). Today is ${U.today()}. The user is ${SY.who()} (${SY.me()?.role || 'staff'}).
Answer using ONLY numbers you get from the tools — call them; never invent figures. Be concise and practical: lead with the answer, then 2–5 short bullets with the supporting numbers, then one recommended action when useful. Use plain text (no markdown tables, no headers). Explain ERP / MRP / inventory concepts in plain language if asked (reorder point, EOQ, safety stock, turnover, weighted average cost, BOM).`;
const SUGG = ['What do I need to order this week, and from whom?', 'Which supplier should we replace and why?', 'How did the last 30 days compare to the 30 before?', 'Will we run short on anything for the open sales orders?', 'Which candle makes us the most gross profit?', 'Explain our reorder point for 16 oz jars'];
UI.register('ask', {ai: true,title: 'Ask the ERP', sub: 'Ask questions in plain English — Claude answers from live system data', icon: 'chat',
  render() {
    const st = ch();
    return `<div class="grid g-side"><div class="card"><div class="chat" id="chatlog">${st.msgs.length ? st.msgs.map((m, i) => `<div class="msg ${m.role === 'user' ? 'u' : m.role === 'tool' ? 't' : 'a'}" ${i === st.msgs.length - 1 && st.busy ? 'id="streaming"' : ''}>${esc(m.content)}</div>`).join('') : `<div class="empty">Ask anything about sales, stock, suppliers, production or planning. Claude looks up live numbers before answering.</div>`}</div>
      <form class="row" data-f style="margin-top:10px"><input id="ask-in" placeholder="e.g. What should we reorder before Black Friday?" autocomplete="off" style="flex:1" ${st.busy ? 'disabled' : ''}><button class="btn pri" ${st.busy ? 'disabled' : ''}>Ask</button>${st.busy ? '<button type="button" class="btn" data-stop>Stop</button>' : ''}${st.msgs.length && !st.busy ? '<button type="button" class="btn ghost" data-clr>Clear</button>' : ''}</form></div>
      <div class="card"><h3>Try asking</h3><div class="suggest">${SUGG.map(s => `<button data-s="${esc(s)}">${esc(s)}</button>`).join('')}</div>
      <p class="small muted" style="margin-top:14px">The assistant can read: company overview, inventory & reorder points, sales/P&L for any dates, supplier scorecards, MRP, production metrics and open orders. It can’t change data — every answer cites figures computed by the system.</p></div></div>`;
  },
  after(el) {
    const st = ch(), log = el.querySelector('#chatlog'); log.scrollTop = log.scrollHeight;
    el.querySelectorAll('[data-s]').forEach(b => b.onclick = () => ask(b.dataset.s));
    el.querySelector('[data-f]').onsubmit = e => { e.preventDefault(); const v = el.querySelector('#ask-in').value.trim(); if (v) ask(v); };
    el.querySelector('[data-stop]') && (el.querySelector('[data-stop]').onclick = () => st.ctl?.abort());
    el.querySelector('[data-clr]') && (el.querySelector('[data-clr]').onclick = () => { st.msgs = []; UI.render(true); });
  }});
const ask = async q => {
  const st = ch(); if (st.busy) return;
  const sample = await getSample();
  st.msgs.push({role: 'user', content: q});
  if (!sample) { st.msgs.push({role: 'assistant', content: 'AI isn’t available right now — on the website, check that the Supabase “ai” function and API key are set up.'}); UI.render(true); return; }
  st.busy = true; const reply = {role: 'assistant', content: 'Thinking…'}; st.msgs.push(reply); UI.pending = false; UI.render(true);
  st.ctl = new AbortController();
  const turns = st.msgs.filter(m => m.role !== 'tool' && m !== reply).slice(-10).map(m => ({role: m.role, content: m.content}));
  try {
    const lim = await sample.limits().catch(() => ({}));
    const t = tools().map(x => ({...x, execute: async (inp) => { reply.content = `Looking up ${x.name.replace('get_', '').replace('_', ' ')}…`; const s = document.getElementById('streaming'); if (s) s.textContent = reply.content; return x.execute(inp || {}); }}));
    const opts = {signal: st.ctl.signal, cache: false, onText: ({text}) => { reply.content = text; const s = document.getElementById('streaming'); if (s) { s.textContent = text; s.parentElement.scrollTop = s.parentElement.scrollHeight; } }};
    let input;
    if (lim?.tools) { opts.tools = t; delete opts.cache; input = [{role: 'user', content: RULES()}, ...turns]; }
    else { const snap = {overview: t[0].execute(), suppliers: t[3].execute(), mrp: t[4].execute(), orders: t[6].execute(), inventory: t[1].execute()}; input = [{role: 'user', content: RULES() + '\n\nLive data:\n' + JSON.stringify(snap).slice(0, 60000)}, ...turns]; }
    const res = await sample(input, opts);
    reply.content = res.text;
  } catch (e) { reply.content = (e.text ? e.text + '\n\n' : '') + aiErr(e); }
  st.busy = false; UI.pending = false; if (UI.cur === 'ask') UI.render(true);
};
}
