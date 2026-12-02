/* Material Flow — how stuff moves: supplier → warehouse → pour studio → storefront → customer,
   and exactly what each production order consumed and produced (before / after quantities and cost roll-up). */
{
const SY = window.SY, U = SY.U, S = SY.state, UI = SY.UI, C = SY.C, O = SY.O, esc = U.esc;
const fl = () => UI.vs('flow', () => ({days: 30, wo: '', simItem: 'SY-PIT', simQty: 5}));
const qn = (q, it) => `${U.num(Math.abs(q), it?.uom === 'ea' ? 0 : Math.abs(q) % 1 ? 2 : 0)} <span class="muted small">${it?.uom === 'ea' ? (it.type === 'finished' ? (Math.abs(q) === 1 ? 'candle' : 'candles') : 'ea') : it?.uom || ''}</span>`;

const flows = days => {
  const from = U.addDays(U.today(), -(days - 1)), to = U.today(), inR = m => { const d = (m.at || '').slice(0, 10); return d >= from && d <= to; };
  const ms = Object.values(S.moves).filter(inR), val = m => Math.abs(m.delta) * (m.unitCost || 0);
  const pick = f => { const x = ms.filter(f); return {units: U.sum(x, m => Math.abs(m.delta)), value: U.sum(x, val), n: new Set(x.map(m => m.ref)).size}; };
  const comp = m => SY.item(m.itemId)?.type === 'component', fin = m => SY.item(m.itemId)?.type !== 'component';
  const sbd = C.salesByDay(from, to); let soldU = 0, soldRev = 0, soldCost = 0;
  Object.values(sbd).forEach(d => Object.values(d).forEach(v => { if (v.q > 0) { soldU += v.q; soldRev += v.rev; soldCost += v.cogs; } }));
  return {from, to,
    received: pick(m => m.type === 'receipt' && m.delta > 0),
    toStudio: pick(m => m.type === 'transfer' && m.delta > 0 && m.locId === 'STU' && comp(m)),
    issued: pick(m => m.type === 'issue' && !/^R/.test(m.ref)),
    poured: pick(m => m.type === 'produce'),
    toStore: pick(m => m.type === 'transfer' && m.delta > 0 && m.locId === 'STR' && fin(m)),
    returned: pick(m => m.type === 'return' && m.delta > 0),
    sold: {units: soldU, value: soldCost, rev: soldRev}};
};
const node = (title, sub, lines, cls = '') => `<div class="fnode ${cls}"><div class="fn-t">${title}</div><div class="small muted">${sub}</div>${lines}</div>`;
const arrow = (label, a, b = '') => `<div class="farrow"><div class="fa-l"><b>${label}</b><div class="small">${a}</div>${b ? `<div class="small muted">${b}</div>` : ''}</div><div class="fa-x">➜</div></div>`;

UI.register('flow', {title: 'Material Flow', sub: 'How materials and candles move, and what every pour used', icon: 'prod', nav: 'Material Flow',
  render() {
    const st = fl(), f = flows(st.days), val = C.valuation();
    const locVal = (id, type) => U.sum(val.rows.filter(r => !type || (type === 'component' ? r.it.type === 'component' : r.it.type !== 'component')), r => (r.byLoc[id] || 0) * r.cost);
    const locUnits = (id, type) => U.sum(val.rows.filter(r => type === 'component' ? r.it.type === 'component' : r.it.type === 'finished'), r => r.it.uom === 'ea' ? (r.byLoc[id] || 0) : 0);
    const map = `<div class="card" style="margin-bottom:14px"><div class="row between" style="align-items:center;flex-wrap:wrap;gap:8px"><h3 style="margin:0">Where everything is — and how it got there</h3>
        <div class="seg">${[7, 30, 90].map(d => `<button data-days="${d}" class="${st.days === d ? 'on' : ''}">Last ${d} days</button>`).join('')}</div></div>
      <p class="small muted" style="margin:6px 0 12px">Boxes show what is sitting in each place <b>right now</b> (at cost). Arrows show what flowed between them in the last ${st.days} days.</p>
      <div class="fmap">
        ${node('🚚 Suppliers', '6 vendors', `<div class="small" style="margin-top:6px">Wax, oils, jars, lids, wicks, labels, matches, trimmers</div>`, 'ext')}
        ${arrow('Received', `${U.money(f.received.value, 0)} · ${f.received.n} deliveries`, 'inventory ▲ · owed to supplier ▲')}
        ${node('🏭 Raw Materials Warehouse', 'stores what we buy', `<div class="fn-v">${U.money(locVal('WH'), 0)}</div><div class="small">materials ${U.money(locVal('WH', 'component'), 0)}</div>`)}
        ${arrow('Moved to studio', `${U.num(f.toStudio.units)} units · ${U.money(f.toStudio.value, 0)}`, 'no money changes')}
        ${node('🕯️ Pour Studio', 'turns materials into candles', `<div class="fn-v">${U.money(locVal('STU'), 0)}</div><div class="small">materials ${U.money(locVal('STU', 'component'), 0)} · candles ${U.num(locUnits('STU'))}</div><div class="small" style="margin-top:4px;color:var(--accent,#c4621d)">Used ${U.money(f.issued.value, 0)} of materials → poured ${U.num(f.poured.units)} candles</div>`, 'hot')}
        ${arrow('Moved to store', `${U.num(f.toStore.units)} candles · ${U.money(f.toStore.value, 0)}`, 'no money changes')}
        ${node('🏪 Provo Storefront', 'sells to customers', `<div class="fn-v">${U.money(locVal('STR'), 0)}</div><div class="small">${U.num(locUnits('STR'))} candles on the shelf</div>`)}
        ${arrow('Sold', `${U.num(f.sold.units)} items · ${U.money(f.sold.rev, 0)} sales`, `cost ${U.money(f.sold.value, 0)} → COGS${f.returned.units ? ` · ${U.num(f.returned.units)} came back` : ''}`)}
        ${node('🙋 Customers', 'walk-in + online pickup', `<div class="small" style="margin-top:6px">Revenue counts when they get the candle</div>`, 'ext')}
      </div></div>`;

    // ---- production order breakdown ----
    const wos = Object.entries(S.productionOrders).filter(([, w]) => w.startedAt).sort((a, b) => (a[1].startedAt < b[1].startedAt ? 1 : -1));
    if (!st.wo || !S.productionOrders[st.wo]) st.wo = (wos.find(([, w]) => w.status === 'Completed') || wos[0] || [''])[0];
    const w = S.productionOrders[st.wo], it = w && SY.item(w.itemId);
    let woHtml = '<div class="empty">No production orders have been started yet. Release one on the Production page and it shows up here.</div>';
    if (w) {
      const mv = Object.values(S.moves).filter(m => m.ref === st.wo);
      const bom = it.bom || [];
      const rows = (w.consumed || []).map(c => { const ci = SY.item(c.itemId), m = mv.find(x => x.itemId === c.itemId && x.type === 'issue'), per = bom.find(b => b.itemId === c.itemId)?.qty;
        return {ci, per, qty: c.qty, cost: c.qty * c.unitCost, unit: c.unitCost, before: m ? m.after - m.delta : null, after: m ? m.after : null}; });
      const mat = U.sum(rows, r => r.cost), pm = mv.find(x => x.type === 'produce');
      const good = w.qtyGood ?? null, unit = good ? mat / good : null;
      woHtml = `<div class="fstep"><div class="fs-n">1</div><div style="flex:1"><h3 style="margin:0">Materials issued from the ${esc(SY.loc(w.locId).name)}</h3>
          <p class="small muted" style="margin:4px 0 8px">Started ${U.fmtTime(w.startedAt)} · recipe × ${w.qtyStarted} candles. Every component shelf goes <b>down</b>.</p>
          <div class="tw"><table style="font-size:13px"><thead><tr><th>Component</th><th class="n">Per candle</th><th class="n">× ${w.qtyStarted} = used</th><th class="n">On shelf before</th><th class="n">After</th><th class="n">Cost each</th><th class="n">Cost used</th></tr></thead><tbody>
          ${rows.map(r => `<tr><td><b>${esc(r.ci?.name)}</b></td><td class="n">${r.per != null ? qn(r.per, r.ci) : '—'}</td><td class="n" style="color:var(--bad)">−${qn(r.qty, r.ci)}</td><td class="n">${r.before != null ? qn(r.before, r.ci) : '<span class="muted">—</span>'}</td><td class="n"><b>${r.after != null ? qn(r.after, r.ci) : '<span class="muted">—</span>'}</b></td><td class="n">${U.money(r.unit, r.unit < 1 ? 3 : 2)}</td><td class="n">${U.money(r.cost)}</td></tr>`).join('')}
          </tbody><tfoot><tr><td colspan="6">Total material cost → work in process</td><td class="n">${U.money(mat)}</td></tr></tfoot></table></div></div></div>
        <div class="fstep"><div class="fs-n">2</div><div style="flex:1"><h3 style="margin:0">Poured · work in process</h3>
          <p class="small" style="margin:4px 0">${U.money(mat)} of materials are now on the pouring table, not on any shelf. Nothing has been sold, so <b>profit and cash don’t change</b> — the value just changes form.</p></div></div>
        <div class="fstep"><div class="fs-n">3</div><div style="flex:1"><h3 style="margin:0">${good != null ? `Finished: ${good} ${esc(it.name)} into stock` : 'Not finished yet'}</h3>
          ${good != null ? `<p class="small" style="margin:4px 0">Finished ${U.fmtTime(w.finishedAt)}${w.qtyScrap ? ` · ${w.qtyScrap} scrapped (${esc(w.scrapReason || '')}) — their material cost is spread over the good candles` : ''}.</p>
          <div class="grid g3" style="margin-top:8px">${UI.kpi('Cost per candle', U.money(unit), `${U.money(mat)} ÷ ${good} good candles`)}${UI.kpi(`${esc(it.name)} on shelf`, pm ? `${U.num(pm.after - pm.delta)} → ${U.num(pm.after)}` : '+' + good, `at ${esc(SY.loc(w.locId).name)}`)}${UI.kpi('Added to finished goods', U.money(good * unit), 'same value that left the material shelves')}</div>
          <div class="note small" style="margin-top:8px">${rows.slice(0, 6).map(r => `${U.num(r.qty, r.qty % 1 ? 1 : 0)} ${esc((r.ci?.name || '').replace(/^Fragrance oil – /, '').replace(/, 12 oz$/, ''))}`).join(' + ')}${rows.length > 6 ? ' + …' : ''} <b>→ ${good} ${esc(it.name)} candles</b></div>`
          : `<p class="small muted">Complete it on the Production page to see the finished candles land on the shelf.</p>`}</div></div>`;
    }

    // ---- what-if planner ----
    const fins = SY.itemsList(i => i.type === 'finished' && !i.custom);
    const si = SY.item(st.simItem) || fins[0], q = Math.max(1, +st.simQty || 1);
    const need = (si.bom || []).map(b => { const ci = SY.item(b.itemId), n = b.qty * q, have = SY.qty(b.itemId, 'STU'); return {ci, n, have, after: have - n, cost: n * (ci.avgCost || 0)}; });
    const simCost = U.sum(need, x => x.cost), short = need.filter(x => x.after < 0);
    const sim = `<div class="row" style="gap:10px;flex-wrap:wrap;align-items:end"><div><label for="sim-i">If we pour</label><select id="sim-i">${fins.map(i => `<option value="${i.id}" ${i.id === si.id ? 'selected' : ''}>${esc(i.name)}</option>`).join('')}</select></div>
        <div><label for="sim-q">How many</label><input id="sim-q" type="number" min="1" value="${q}" style="width:90px"></div>
        <button class="btn pri" data-mkwo ${short.length ? 'disabled title="Not enough materials at the Pour Studio"' : ''}>Create this production order</button></div>
      <div class="tw" style="margin-top:10px"><table style="font-size:13px"><thead><tr><th>Component</th><th class="n">Will use</th><th class="n">At Pour Studio now</th><th class="n">Left after</th><th class="n">Cost</th></tr></thead><tbody>
        ${need.map(x => `<tr><td>${esc(x.ci.name)}</td><td class="n">−${qn(x.n, x.ci)}</td><td class="n">${qn(x.have, x.ci)}</td><td class="n" style="color:${x.after < 0 ? 'var(--bad)' : 'inherit'}"><b>${x.after < 0 ? 'short ' : ''}${qn(x.after, x.ci)}</b></td><td class="n">${U.money(x.cost)}</td></tr>`).join('')}
      </tbody><tfoot><tr><td colspan="4">${q} ${esc(si.name)} would cost ${U.money(simCost / q)} each in materials</td><td class="n">${U.money(simCost)}</td></tr></tfoot></table></div>
      ${short.length ? `<div class="note small" style="margin-top:8px">Short on ${short.map(x => esc(x.ci.name)).join(', ')} at the Pour Studio — transfer from the warehouse first (Inventory → Transfers).</div>` : ''}`;

    return `${map}
      <div class="stack"><div class="card"><div class="row between" style="align-items:center;flex-wrap:wrap;gap:8px"><h3 style="margin:0">Follow one production order</h3>
          <select id="fl-wo" style="width:auto">${wos.map(([id, x]) => `<option value="${id}" ${id === st.wo ? 'selected' : ''}>${id} · ${x.qtyStarted} ${esc(SY.item(x.itemId)?.name)} · ${esc(x.status)}</option>`).join('')}</select></div>
          <div style="margin-top:12px">${woHtml}</div></div>
        <div class="card"><h3 style="margin-top:0">What-if: plan a pour</h3><p class="small muted" style="margin-top:-4px">See exactly what a pour would use up before you start it.</p>${sim}</div></div>`;
  },
  after(el) {
    const st = fl();
    el.querySelectorAll('[data-days]').forEach(b => b.onclick = () => { st.days = +b.dataset.days; UI.render(true); });
    el.querySelector('#fl-wo') && (el.querySelector('#fl-wo').onchange = e => { st.wo = e.target.value; UI.render(true); });
    el.querySelector('#sim-i').onchange = e => { st.simItem = e.target.value; UI.render(true); };
    el.querySelector('#sim-q').onchange = e => { st.simQty = Math.max(1, Math.round(+e.target.value || 1)); UI.render(true); };
    el.querySelector('[data-mkwo]').onclick = e => UI.run(e.currentTarget, async () => { const r = await O.createWO({itemId: st.simItem, qty: st.simQty, locId: 'STU'}); UI.toast(`${r.id} created — release it on the Production page`); }, null);
  }});
}
