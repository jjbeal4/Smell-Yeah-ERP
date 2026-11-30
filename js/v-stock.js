/* Smell Yeah! ERP — Inventory, Items & BOMs, Barcodes, Production */
{
const SY = window.SY, U = SY.U, S = SY.state, UI = SY.UI, C = SY.C, O = SY.O, esc = U.esc;
const ADJ = ['Cycle count correction', 'Damaged in handling', 'Damaged in production', 'Theft / shrink', 'Expired / obsolete', 'Found stock', 'Sample / giveaway'];
const SCRAP = ['Sinkhole / uneven top', 'Wet spots (glass adhesion)', 'Wick off-center', 'Cracked jar', 'Frosting', 'Fragrance seepage', 'Label misprint'];
UI.ADJ = ADJ; UI.SCRAP = SCRAP;

/* ================= INVENTORY ================= */
const inv = () => UI.vs('inv', {tab: 'loc', type: 'all', q: ''});
UI.register('inventory', {title: 'Inventory', sub: 'On hand by item and location · transfers, cycle counts, receiving and backorders', icon: 'inv',
  onScan: it => scanAction(it),
  render() {
    const st = inv(), locs = SY.locList();
    const items = SY.itemsList(i => st.type === 'all' || i.type === st.type).filter(i => !st.q || (i.name + i.sku + i.barcode).toLowerCase().includes(st.q.toLowerCase()));
    const val = C.valuation();
    let body = '';
    if (st.tab === 'loc') {
      body = UI.table([{h: 'Item', f: i => `<b>${esc(i.name)}</b><div class="small muted">${i.sku} · ${i.barcode}</div>`}, {h: 'Type', f: i => UI.badge(i.type)},
        ...locs.map(l => ({h: esc(l.short || l.name), n: 1, f: i => { const q = SY.qty(i.id, l.id); return q ? UI.qtyFmt(q, i) : '<span class="muted">0</span>'; }})),
        {h: 'Total', n: 1, f: i => `<b>${UI.qtyFmt(SY.onHand(i.id), i)}</b>`}, {h: 'Avg cost', n: 1, f: i => U.money(i.avgCost, i.avgCost < 1 ? 3 : 2)},
        {h: 'Value', n: 1, f: i => U.money(SY.onHand(i.id) * i.avgCost)}, {h: 'Reorder pt', n: 1, f: i => U.num(C.policy(i.id).rop, 1)},
        {h: 'Status', f: i => stockStatus(i)}], items, {click: 1, key: i => i.id, foot: `<td colspan="2">Total inventory value</td>${locs.map(l => `<td class="n">${U.money(val.byLoc[l.id], 0)}</td>`).join('')}<td></td><td></td><td class="n">${U.money(U.sum(items, i => SY.onHand(i.id) * i.avgCost), 0)}</td><td colspan="2"></td>`});
    } else if (st.tab === 'back') {
      const rows = SY.itemsList().map(i => ({i, a: C.availability(i.id)})).filter(x => x.a.back > 0 || (x.a.alloc > 0 && x.a.atp < 0));
      body = `<p class="muted small">Backordered = open sales-order demand greater than sellable stock (Studio + Storefront). Estimated date available uses the earliest open production/purchase order, or the lead time when nothing is on order.</p>` +
        UI.table([{h: 'Item', f: x => `<b>${esc(x.i.name)}</b>`}, {h: 'Sellable on hand', n: 1, f: x => x.a.sellable}, {h: 'Committed to orders', n: 1, f: x => x.a.alloc}, {h: 'Backordered', n: 1, f: x => `<b style="color:var(--bad)">${x.a.back}</b>`},
          {h: 'Est. available', f: x => `<b>${U.fmtDate(x.a.eta)}</b>`}, {h: 'Based on', f: x => esc(x.a.source)}, {h: 'Waiting orders', f: x => Object.values(S.salesOrders).filter(o => o.status === 'Order Placed' && o.lines.some(l => l.itemId === x.i.id)).map(o => 'SO-' + o.number).join(', ')}], rows, {empty: 'Nothing is backordered right now.'});
    } else {
      const mv = Object.values(S.moves).filter(m => !st.q || (SY.item(m.itemId)?.name || '').toLowerCase().includes(st.q.toLowerCase())).sort((a, b) => (a.at > b.at ? -1 : 1)).slice(0, 200);
      body = UI.table([{h: 'When', f: m => `<span class="nowrap">${U.fmtTime(m.at)}</span>`}, {h: 'Type', f: m => UI.badge(m.type)}, {h: 'Item', f: m => esc(SY.item(m.itemId)?.name)}, {h: 'Location', f: m => esc(SY.loc(m.locId)?.short)},
        {h: 'Change', n: 1, f: m => `<b style="color:var(${m.delta >= 0 ? '--ok' : '--bad'})">${m.delta > 0 ? '+' : ''}${U.num(m.delta, 2).replace(/\.00$/, '')}</b>`}, {h: 'After', n: 1, f: m => U.num(m.after, 2).replace(/\.00$/, '')},
        {h: 'Reason / ref', f: m => esc([m.reason, m.ref, m.note].filter(Boolean).join(' · '))}, {h: 'By', f: m => esc(m.by)}], mv, {empty: 'No movements yet. Every sale, receipt, transfer, adjustment and production step is logged here.'});
    }
    return `<div class="toolbar"><div class="seg">${[['loc', 'By location'], ['back', 'Backorders'], ['ledger', 'Movement ledger']].map(([k, l]) => `<button data-tab="${k}" class="${st.tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div><input id="inv-q" placeholder="Search…" value="${esc(st.q)}"></div>
      ${st.tab === 'loc' ? `<div><select id="inv-t">${[['all', 'All types'], ['finished', 'Finished candles'], ['component', 'Components'], ['resale', 'Accessories']].map(([k, l]) => `<option value="${k}" ${st.type === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>` : ''}
      <span style="flex:1"></span><button class="btn scanbtn" data-scanrecv>${UI.icon('scan')} Scan to receive</button><button class="btn scanbtn" data-scanadj>${UI.icon('scan')} Scan to adjust</button>
      <button class="btn" data-tr>Transfer</button><button class="btn" data-adj>Adjust / count</button></div>${body}`;
  },
  after(el) {
    const st = inv();
    el.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { st.tab = b.dataset.tab; UI.render(true); });
    el.querySelector('#inv-q').onchange = e => { st.q = e.target.value; UI.pending = false; UI.render(true); };
    el.querySelector('#inv-t') && (el.querySelector('#inv-t').onchange = e => { st.type = e.target.value; UI.pending = false; UI.render(true); });
    el.querySelector('[data-tr]').onclick = () => transferForm();
    el.querySelector('[data-adj]').onclick = () => adjustForm();
    el.querySelector('[data-scanrecv]').onclick = () => UI.scan({title: 'Scan to receive', hint: 'Scan an item arriving from a supplier — we’ll find its open purchase order.', onCode: it => receiveScan(it)});
    el.querySelector('[data-scanadj]').onclick = () => UI.scan({title: 'Scan to adjust', hint: 'Scan the item you are counting or writing off.', onCode: it => adjustForm(it.id)});
    el.querySelectorAll('tr.click').forEach(tr => tr.onclick = () => UI.itemCard(SY.item(tr.dataset.k)));
  }});
const stockStatus = i => {
  const p = C.policy(i.id), a = C.availability(i.id);
  if (i.custom) return UI.badge('Poured to order', 'info');
  if (a.back > 0) return UI.badge(`Backordered ${a.back} · ${U.fmtShort(a.eta)}`, 'bad');
  if (p.onHand <= 0) return UI.badge('Out of stock', 'bad');
  if (p.below) return UI.badge('Below reorder pt', 'warn');
  return UI.badge('OK', 'ok');
};
const scanAction = it => {
  const m = UI.modal({title: esc(it.name), body: `<div class="stack"><div class="muted">On hand: ${SY.locList().map(l => `${esc(l.short)} ${UI.qtyFmt(SY.qty(it.id, l.id), it)}`).join(' · ')}</div>
    <div class="grid g3"><button class="btn pri" data-a="recv">Receive</button><button class="btn" data-a="adj">Adjust / count</button><button class="btn" data-a="tr">Transfer</button></div></div>`});
  m.$$('[data-a]').forEach(b => b.onclick = () => { m.close(); ({recv: () => receiveScan(it), adj: () => adjustForm(it.id), tr: () => transferForm(it.id)})[b.dataset.a](); });
};
const receiveScan = it => {
  const pos = Object.values(S.purchaseOrders).filter(p => p.status === 'Order Sent' && p.lines.some(l => l.itemId === it.id && l.qty > (l.received || 0)));
  if (!pos.length) { UI.toast(`No open purchase order for ${it.name}. Create a PO first, or use Adjust → Found stock.`, 'bad'); return; }
  UI.receiveForm(pos.sort((a, b) => (a.expectedDate > b.expectedDate ? 1 : -1))[0].id, it.id);
};
const transferForm = (itemId = '') => {
  const m = UI.modal({title: 'Transfer between locations', body: `<div class="stack"><div><label for="t-i">Item</label><select id="t-i">${UI.itemOptions(() => true, itemId)}</select></div>
    <div class="fields"><div><label for="t-f">From</label><select id="t-f">${UI.locOptions('WH')}</select></div><div><label for="t-t">To</label><select id="t-t">${UI.locOptions('STU')}</select></div>
    <div><label for="t-q">Quantity</label><input id="t-q" type="number" min="0" step="any" autofocus></div></div><div data-av class="small muted"></div>
    <div><label for="t-n">Note</label><input id="t-n" placeholder="Optional"></div></div>`,
    foot: `<button class="btn" data-x>Cancel</button><button class="btn pri" data-go>Transfer</button>`});
  const av = () => { const i = SY.item(m.$('#t-i').value); m.$('[data-av]').textContent = `Available at source: ${UI.qtyFmt(SY.qty(i.id, m.$('#t-f').value), i)}`; };
  ['#t-i', '#t-f'].forEach(s => m.$(s).onchange = av); av();
  if (itemId && SY.item(itemId).type === 'finished') { m.$('#t-f').value = 'STU'; m.$('#t-t').value = 'STR'; av(); }
  m.$('[data-x]').onclick = m.close;
  m.$('[data-go]').onclick = e => UI.run(e.currentTarget, async () => { await O.transfer({itemId: m.$('#t-i').value, from: m.$('#t-f').value, to: m.$('#t-t').value, qty: +m.$('#t-q').value, note: m.$('#t-n').value}); m.close(); }, 'Transfer recorded');
};
const adjustForm = (itemId = '') => {
  const m = UI.modal({title: 'Inventory adjustment', body: `<div class="stack"><div><label for="a-i">Item</label><select id="a-i">${UI.itemOptions(() => true, itemId)}</select></div>
    <div class="fields"><div><label for="a-l">Location</label><select id="a-l">${UI.locOptions(itemId && SY.item(itemId).type === 'component' ? 'WH' : 'STR')}</select></div>
    <div><label for="a-c">Counted quantity</label><input id="a-c" type="number" min="0" step="any" autofocus></div>
    <div><label for="a-r">Reason code</label><select id="a-r">${ADJ.map(r => `<option>${r}</option>`).join('')}</select></div></div>
    <div data-sys class="note"></div><div><label for="a-n">Note</label><input id="a-n" placeholder="Optional"></div></div>`,
    foot: `<button class="btn" data-x>Cancel</button><button class="btn pri" data-go>Post adjustment</button>`});
  const show = () => { const i = SY.item(m.$('#a-i').value), cur = SY.qty(i.id, m.$('#a-l').value), c = m.$('#a-c').value; const d = c === '' ? null : +c - cur;
    m.$('[data-sys]').innerHTML = `System shows <b>${UI.qtyFmt(cur, i)}</b>${d != null ? ` → change <b>${d > 0 ? '+' : ''}${U.num(d, 2)}</b> · cost impact <b>${U.money(d * i.avgCost)}</b> ${d < 0 ? '(expensed as inventory write-off)' : ''}` : ''}`; };
  ['#a-i', '#a-l'].forEach(s => m.$(s).onchange = show); m.$('#a-c').oninput = show; show();
  m.$('[data-x]').onclick = m.close;
  m.$('[data-go]').onclick = e => UI.run(e.currentTarget, async () => { await O.adjust({itemId: m.$('#a-i').value, locId: m.$('#a-l').value, counted: m.$('#a-c').value, reason: m.$('#a-r').value, note: m.$('#a-n').value}); m.close(); }, 'Adjustment posted');
};
UI.transferForm = transferForm; UI.adjustForm = adjustForm;

/* ================= ITEMS & BOMs ================= */
const its = () => UI.vs('items', {type: 'all'});
UI.register('items', {title: 'Items & Bills of Material', sub: 'Item master · barcode, cost, price, lead time · candle recipes (BOMs)', icon: 'items', nav: 'Items & BOMs',
  onScan: it => itemForm(it.id),
  render() {
    const st = its();
    const items = SY.itemsList(i => st.type === 'all' || i.type === st.type);
    return `<div class="toolbar"><div class="seg">${[['all', 'All'], ['finished', 'Candles (parents)'], ['component', 'Components'], ['resale', 'Accessories']].map(([k, l]) => `<button data-t="${k}" class="${st.type === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <span style="flex:1"></span><button class="btn pri" data-new>${UI.icon('plus')} New item</button></div>
      ${UI.table([{h: 'Item', f: i => `<b>${esc(i.name)}</b>${i.placeholderName ? ' ' + UI.badge('placeholder name') : ''}<div class="small muted">${i.sku}</div>`}, {h: 'Type', f: i => UI.badge(i.type)}, {h: 'Barcode', f: i => `<span class="nowrap">${i.barcode}</span>`},
        {h: 'Avg cost', n: 1, f: i => U.money(i.avgCost, i.avgCost < 1 ? 3 : 2)}, {h: 'Price', n: 1, f: i => U.money(i.price)}, {h: 'Margin', n: 1, f: i => i.type === 'component' ? '—' : U.pct((i.price - i.avgCost) / i.price)},
        {h: 'Lead time', n: 1, f: i => C.leadTime(i) + ' d'}, {h: 'Supplier', f: i => esc(S.suppliers[i.supplierId]?.name || (i.type === 'finished' ? 'Made in-house' : '—'))},
        {h: 'Reorder pt', n: 1, f: i => U.num(C.policy(i.id).rop, 1)}, {h: 'BOM', f: i => i.bom ? `${i.bom.length} parts · rolled ${U.money(U.sum(i.bom, b => b.qty * (SY.item(b.itemId)?.avgCost || 0)))}` : ''}], items, {click: 1, key: i => i.id})}`;
  },
  after(el) {
    el.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { its().type = b.dataset.t; UI.render(true); });
    el.querySelector('[data-new]').onclick = () => itemForm();
    el.querySelectorAll('tr.click').forEach(tr => tr.onclick = () => itemForm(tr.dataset.k));
  }});
const ean = body => { const s = [...body].reduce((a, d, i) => a + +d * (i % 2 ? 3 : 1), 0); return body + ((10 - s % 10) % 10); };
const itemForm = (id) => {
  const it = id ? U.clone(SY.item(id)) : {id: '', sku: '', name: '', type: 'finished', uom: 'ea', avgCost: 0, price: 0, leadTimeDays: 7, supplierId: '', bom: [], active: true,
    barcode: ean('2004500' + String(Object.keys(S.items).length + 1 + Math.floor(Math.random() * 900)).padStart(5, '0'))};
  it.bom ||= [];
  const m = UI.modal({title: id ? esc(it.name) : 'New item', wide: true, body: `<div class="stack">
    <div class="fields"><div><label for="f-name">Name</label><input id="f-name" value="${esc(it.name)}"></div>
      <div><label for="f-sku">SKU</label><input id="f-sku" value="${esc(it.sku)}" ${id ? 'disabled' : ''}></div>
      <div><label for="f-type">Type</label><select id="f-type" ${id ? 'disabled' : ''}>${['finished', 'component', 'resale'].map(t => `<option ${t === it.type ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      <div><label for="f-uom">Unit</label><select id="f-uom">${['ea', 'lb', 'oz'].map(t => `<option ${t === it.uom ? 'selected' : ''}>${t}</option>`).join('')}</select></div></div>
    <div class="fields"><div><label for="f-price">Price</label><input id="f-price" type="number" step="0.01" value="${it.price}"></div>
      <div><label for="f-cost">Avg cost ${id ? '(computed)' : ''}</label><input id="f-cost" type="number" step="0.0001" value="${it.avgCost}" ${id ? 'disabled' : ''}></div>
      <div><label for="f-lt">Lead time (days)</label><input id="f-lt" type="number" value="${it.leadTimeDays}"></div>
      <div><label for="f-sup">Supplier</label><select id="f-sup"><option value="">${it.type === 'finished' ? 'Made in-house' : '—'}</option>${UI.supOptions(it.supplierId)}</select></div></div>
    <div class="row"><div style="flex:1"><label for="f-bc">Barcode (EAN-13)</label><input id="f-bc" value="${esc(it.barcode)}"></div><div style="background:#fff;border-radius:8px;padding:4px">${UI.barcodeSVG(it.barcode, {height: 40})}</div></div>
    <div data-bomwrap><h3>Bill of materials <span class="muted small">(per 1 candle)</span></h3><div data-bom class="stack"></div>
      <button class="btn sm" data-addb style="margin-top:8px">${UI.icon('plus')} Add component</button><div data-roll class="note" style="margin-top:8px"></div></div></div>`,
    foot: `${id ? '<button class="btn danger" data-del>Deactivate</button>' : ''}<button class="btn" data-x>Cancel</button><button class="btn pri" data-save>Save item</button>`});
  const draw = () => {
    m.$('[data-bomwrap]').hidden = m.$('#f-type').value !== 'finished';
    m.$('[data-bom]').innerHTML = it.bom.map((b, i) => `<div class="row"><select data-bi="${i}" style="flex:3">${UI.itemOptions(x => x.type === 'component', b.itemId)}</select><input data-bq="${i}" type="number" step="any" value="${b.qty}" style="max-width:120px"><span class="muted small" style="width:110px">${UI.qtyFmt(b.qty, SY.item(b.itemId))} · ${U.money(b.qty * (SY.item(b.itemId)?.avgCost || 0))}</span><button class="btn sm ghost" data-br="${i}">✕</button></div>`).join('');
    m.$$('[data-bi]').forEach(s => s.onchange = () => { it.bom[s.dataset.bi].itemId = s.value; draw(); });
    m.$$('[data-bq]').forEach(s => s.onchange = () => { it.bom[s.dataset.bq].qty = +s.value; draw(); });
    m.$$('[data-br]').forEach(s => s.onclick = () => { it.bom.splice(s.dataset.br, 1); draw(); });
    const roll = U.sum(it.bom, b => b.qty * (SY.item(b.itemId)?.avgCost || 0)), price = +m.$('#f-price').value;
    m.$('[data-roll]').innerHTML = `Rolled-up material cost <b>${U.money(roll)}</b> · price ${U.money(price)} · margin <b>${price ? U.pct((price - roll) / price) : '—'}</b>`;
  };
  m.$('#f-type').onchange = draw; m.$('#f-price').oninput = draw;
  m.$('[data-addb]').onclick = () => { it.bom.push({itemId: SY.itemsList(x => x.type === 'component')[0].id, qty: 1}); draw(); };
  m.$('[data-x]').onclick = m.close;
  m.$('[data-del]') && (m.$('[data-del]').onclick = () => UI.run(null, async () => { await SY.update('items', id, {active: false}); m.close(); }, 'Item deactivated'));
  m.$('[data-save]').onclick = e => UI.run(e.currentTarget, async () => {
    const type = m.$('#f-type').value, sku = (m.$('#f-sku').value || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '-');
    if (!m.$('#f-name').value.trim()) throw Object.assign(new Error('Give the item a name.'), {user: true});
    if (!id && (!sku || S.items[sku])) throw Object.assign(new Error('Enter a unique SKU.'), {user: true});
    const bc = m.$('#f-bc').value.trim(); const dup = Object.values(S.items).find(x => x.barcode === bc && x.id !== (id || sku));
    if (dup) throw Object.assign(new Error('That barcode already belongs to ' + dup.name), {user: true});
    const d = {name: m.$('#f-name').value.trim(), uom: m.$('#f-uom').value, price: +m.$('#f-price').value, leadTimeDays: +m.$('#f-lt').value, supplierId: m.$('#f-sup').value || null, barcode: bc, placeholderName: false,
      bom: type === 'finished' ? it.bom.filter(b => b.itemId && b.qty > 0) : null};
    if (id) await SY.update('items', id, d);
    else { const cost = +m.$('#f-cost').value || (type === 'finished' ? U.sum(d.bom, b => b.qty * SY.item(b.itemId).avgCost) : 0);
      await SY.set('items', sku, {...d, id: sku, sku, type, avgCost: cost, stdCost: cost, active: true, category: type});
      for (const l of SY.locList()) await SY.set('stock', sku + '_' + l.id, {itemId: sku, locId: l.id, qty: 0}); }
    m.close();
  }, 'Item saved');
  draw();
};
UI.itemForm = itemForm;

/* ================= BARCODES ================= */
UI.register('barcodes', {title: 'Barcode Labels', sub: 'Every item carries an EAN-13 barcode · print these and stick them on jars and bins', icon: 'barcode',
  onScan: it => UI.itemCard(it),
  render() {
    return `<div class="note" style="margin-bottom:14px">Test any label: tap <b>Scan</b> (top right), take a photo of the printed code, and the item pops up. The printable sheet for the demo is in the team’s Google Doc; these on-screen labels scan too.</div>
      <div class="labels">${SY.itemsList().map(i => `<div class="label">${i.image ? UI.thumb(i, 'thumb sm') : ''}${UI.barcodeSVG(i.barcode)}<b>${esc(i.name)}</b><span class="small" style="color:#555">${i.sku} · ${U.money(i.price)}</span></div>`).join('')}</div>`;
  }});

/* ================= PRODUCTION ================= */
const pr = () => UI.vs('prod', {tab: 'open', from: U.addDays(U.today(), -89), to: U.today()});
UI.register('production', {title: 'Production', sub: 'Pour orders · issue consumes components per BOM · completion receives candles at rolled-up cost', icon: 'prod',
  render() {
    const st = pr();
    const all = Object.values(S.productionOrders).sort((a, b) => b.number - a.number);
    let body;
    if (st.tab === 'report') body = prodReport(st);
    else {
      const rows = all.filter(w => st.tab === 'open' ? ['Planned', 'In Progress'].includes(w.status) : ['Completed', 'Cancelled'].includes(w.status)).slice(0, 150);
      body = UI.table([{h: 'Order', f: w => `<b>WO-${w.number}</b>`}, {h: 'Candle', f: w => esc(SY.item(w.itemId)?.name)}, {h: 'Location', f: w => esc(SY.loc(w.locId)?.short)},
        {h: 'Planned', n: 1, f: w => w.qtyPlanned}, {h: 'Started', n: 1, f: w => w.qtyStarted || '—'}, {h: 'Good', n: 1, f: w => w.status === 'Completed' ? w.qtyGood : '—'}, {h: 'Scrap', n: 1, f: w => w.status === 'Completed' ? w.qtyScrap : '—'},
        {h: 'Due', f: w => `<span class="nowrap">${U.fmtShort(w.dueDate)}</span>`}, {h: 'Started at', f: w => U.fmtTime(w.startedAt)}, {h: 'Finished at', f: w => U.fmtTime(w.finishedAt)},
        {h: 'Unit cost', n: 1, f: w => w.unitCost ? U.money(w.unitCost) : '—'}, {h: 'Status', f: w => UI.status(w.status)}], rows, {click: 1, key: w => w.id, empty: st.tab === 'open' ? 'No open production orders.' : 'None yet.'});
    }
    return `<div class="toolbar"><div class="seg">${[['open', 'Open orders'], ['done', 'Completed'], ['report', 'Production report']].map(([k, l]) => `<button data-tab="${k}" class="${st.tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      ${st.tab === 'report' ? `<div><label for="pr-f">From</label><input id="pr-f" type="date" value="${st.from}"></div><div><label for="pr-t">To</label><input id="pr-t" type="date" value="${st.to}"></div>` : ''}
      <span style="flex:1"></span><button class="btn pri" data-new>${UI.icon('plus')} New production order</button></div>${body}`;
  },
  after(el) {
    const st = pr();
    el.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { st.tab = b.dataset.tab; UI.render(true); });
    el.querySelector('[data-new]').onclick = () => woForm();
    el.querySelectorAll('tr.click').forEach(tr => tr.onclick = () => woDetail(tr.dataset.k));
    ['#pr-f', '#pr-t'].forEach(s => el.querySelector(s) && (el.querySelector(s).onchange = () => { st.from = el.querySelector('#pr-f').value; st.to = el.querySelector('#pr-t').value; UI.pending = false; UI.render(true); }));
    if (st.tab === 'report') {
      const r = C.production(st.from, st.to);
      const wk = {}; r.done.forEach(w => { const k = U.weekStart(w.finishedAt.slice(0, 10)); const o = (wk[k] ||= {good: 0, scrap: 0, started: 0}); o.good += w.qtyGood; o.scrap += w.qtyScrap; o.started += w.qtyStarted; });
      const ks = Object.keys(wk).sort();
      UI.chart('ch-pw', {type: 'bar', data: {labels: ks.map(U.fmtShort), datasets: [{label: 'Good', data: ks.map(k => wk[k].good), backgroundColor: UI.col.espresso, stack: 's'}, {label: 'Scrap', data: ks.map(k => wk[k].scrap), backgroundColor: UI.col.brick, stack: 's'},
        {type: 'line', label: 'Yield %', data: ks.map(k => U.r2(100 * wk[k].good / wk[k].started)), borderColor: UI.col.ember, backgroundColor: UI.col.ember, yAxisID: 'y2', tension: .3}]},
        options: {scales: {x: {stacked: true, ticks: {maxTicksLimit: 10}}, y: {stacked: true}, y2: {position: 'right', min: 80, max: 100, grid: {display: false}, ticks: {callback: v => v + '%'}}}}});
      const rs = Object.entries(r.reasons).sort((a, b) => b[1] - a[1]);
      UI.chart('ch-pr', {type: 'bar', data: {labels: rs.map(x => x[0]), datasets: [{label: 'Units scrapped', data: rs.map(x => x[1]), backgroundColor: UI.col.brick, borderRadius: 4}]}, options: {indexAxis: 'y', plugins: {legend: {display: false}}}});
    }
  }});
const prodReport = st => {
  const r = C.production(st.from, st.to);
  return `<div class="grid g4">${UI.kpi('Yield (good ÷ started)', U.pct(r.yield), `${U.num(r.good)} good of ${U.num(r.started)} started`, 'accent')}${UI.kpi('Scrap rate', U.pct(r.scrapRate), `${U.num(r.scrap)} units · ${U.money(r.scrapCost)} material lost`)}
    ${UI.kpi('First-pass yield', U.pct(r.fpy), `${U.num(r.rework)} units needed rework`)}${UI.kpi('Avg cycle time', r.avgCycle ? r.avgCycle.toFixed(1) + ' hrs' : '—', `${r.uph ? r.uph.toFixed(1) : '—'} good units per production hour`)}</div>
    <div class="grid g4" style="margin-top:14px">${UI.kpi('Orders completed', r.orders, `${U.fmtShort(st.from)} – ${U.fmtShort(st.to)}`)}${UI.kpi('On-time completion', U.pct(r.onTimeRate), 'finished on or before due date')}
      ${UI.kpi('Avg material cost / good unit', r.unitCost ? U.money(r.unitCost) : '—', 'scrap cost absorbed by good units')}${UI.kpi('Material consumed', U.money(r.matCost, 0), 'issued to production')}</div>
    <div class="grid g-side" style="margin-top:14px"><div class="card"><h2>Weekly output & yield</h2><div class="fig"><canvas id="ch-pw"></canvas></div></div><div class="card"><h2>Scrap by reason code</h2><div class="fig"><canvas id="ch-pr"></canvas></div></div></div>
    <div class="card" style="margin-top:14px"><h2>Orders in range</h2>${UI.table([{h: 'Order', f: w => 'WO-' + w.number}, {h: 'Candle', f: w => esc(SY.item(w.itemId)?.name)}, {h: 'Started', n: 1, f: w => w.qtyStarted}, {h: 'Good', n: 1, f: w => w.qtyGood}, {h: 'Scrap', n: 1, f: w => w.qtyScrap}, {h: 'Rework', n: 1, f: w => w.qtyRework || 0},
      {h: 'Reason', f: w => esc(w.scrapReason || '')}, {h: 'Yield', n: 1, f: w => U.pct(w.qtyGood / w.qtyStarted)}, {h: 'Start', f: w => U.fmtTime(w.startedAt)}, {h: 'Finish', f: w => U.fmtTime(w.finishedAt)}, {h: 'Hours', n: 1, f: w => U.hoursBetween(w.startedAt, w.finishedAt).toFixed(1)}, {h: 'Unit cost', n: 1, f: w => U.money(w.unitCost)}], r.done.slice(0, 200))}</div>`;
};
const woForm = (pref = {}) => {
  const m = UI.modal({title: 'New production order', body: `<div class="stack"><div><label for="w-i">Candle to pour</label><select id="w-i">${UI.itemOptions(i => i.bom?.length && !i.custom, pref.itemId)}</select></div>
    <div class="fields"><div><label for="w-q">Quantity</label><input id="w-q" type="number" min="1" value="${pref.qty || 48}"></div><div><label for="w-l">Location</label><select id="w-l">${UI.locOptions('STU')}</select></div>
    <div><label for="w-d">Due</label><input id="w-d" type="date" value="${U.addDays(U.today(), +SY.settings().productionLeadDays || 2)}"></div></div><div data-req></div></div>`,
    foot: `<button class="btn" data-x>Cancel</button><button class="btn pri" data-go>Create order</button>`});
  const req = () => { const it = SY.item(m.$('#w-i').value), q = +m.$('#w-q').value || 0, loc = m.$('#w-l').value;
    m.$('[data-req]').innerHTML = `<h3>Components needed</h3>` + UI.table([{h: 'Component', f: b => esc(SY.item(b.itemId).name)}, {h: 'Per unit', n: 1, f: b => U.num(b.qty, 2)}, {h: 'Needed', n: 1, f: b => UI.qtyFmt(b.qty * q, SY.item(b.itemId))},
      {h: `At ${esc(SY.loc(loc).short)}`, n: 1, f: b => UI.qtyFmt(SY.qty(b.itemId, loc), SY.item(b.itemId))}, {h: '', f: b => SY.qty(b.itemId, loc) >= b.qty * q ? UI.badge('OK', 'ok') : UI.badge('Short', 'bad')}], it.bom) +
      `<div class="note" style="margin-top:8px">Estimated material cost ${U.money(q * U.sum(it.bom, b => b.qty * SY.item(b.itemId).avgCost))} · ${U.money(U.sum(it.bom, b => b.qty * SY.item(b.itemId).avgCost))} per candle</div>`; };
  ['#w-i', '#w-q', '#w-l'].forEach(s => m.$(s).oninput = req); req();
  m.$('[data-x]').onclick = m.close;
  m.$('[data-go]').onclick = e => UI.run(e.currentTarget, async () => { const r = await O.createWO({itemId: m.$('#w-i').value, qty: +m.$('#w-q').value, locId: m.$('#w-l').value, dueDate: m.$('#w-d').value}); m.close(); return r; }, r => `WO-${r.number} created`);
};
UI.woForm = woForm;
const woDetail = id => {
  const w = S.productionOrders[id], it = SY.item(w.itemId);
  const short = w.status === 'Planned' ? O.shortages(w.itemId, w.qtyPlanned, w.locId) : [];
  const m = UI.modal({title: `WO-${w.number} · ${esc(it.name)}`, wide: true, body: `<div class="stack">
    <div class="row">${UI.status(w.status)} <span class="muted small">at ${esc(SY.loc(w.locId).name)} · due ${U.fmtDate(w.dueDate)} · created by ${esc(w.createdBy)}${w.notes ? ' · ' + esc(w.notes) : ''}</span></div>
    ${w.status === 'Planned' ? `<h3>Bill of materials × ${w.qtyPlanned}</h3>` + UI.table([{h: 'Component', f: b => esc(SY.item(b.itemId).name)}, {h: 'Needed', n: 1, f: b => UI.qtyFmt(b.qty * w.qtyPlanned, SY.item(b.itemId))}, {h: `On hand @ ${esc(SY.loc(w.locId).short)}`, n: 1, f: b => UI.qtyFmt(SY.qty(b.itemId, w.locId), SY.item(b.itemId))}, {h: '', f: b => SY.qty(b.itemId, w.locId) >= b.qty * w.qtyPlanned ? UI.badge('OK', 'ok') : UI.badge('Short', 'bad')}], it.bom)
      + (short.length ? `<div class="note">Short at ${esc(SY.loc(w.locId).short)}: ${short.map(s => `${esc(SY.item(s.itemId).name)} (Warehouse has ${UI.qtyFmt(SY.qty(s.itemId, 'WH'), SY.item(s.itemId))})`).join(', ')}. <button class="btn sm" data-pull>Transfer shortages from Warehouse</button></div>` : '')
      + `<div class="fields"><div><label for="w-s">Quantity to start</label><input id="w-s" type="number" value="${w.qtyPlanned}"></div></div>` : ''}
    ${w.status !== 'Planned' ? `<h3>Components issued</h3>${UI.table([{h: 'Component', f: c => esc(SY.item(c.itemId)?.name)}, {h: 'Qty', n: 1, f: c => UI.qtyFmt(c.qty, SY.item(c.itemId))}, {h: 'Unit cost', n: 1, f: c => U.money(c.unitCost, 3)}, {h: 'Cost', n: 1, f: c => U.money(c.qty * c.unitCost)}], w.consumed || [], {foot: `<td colspan="3">Total material cost</td><td class="n">${U.money(w.materialCost)}</td>`})}` : ''}
    ${w.status === 'In Progress' ? `<h3>Complete the pour</h3><div class="fields"><div><label for="w-g">Good units</label><input id="w-g" type="number" value="${w.qtyStarted}"></div><div><label for="w-sc">Scrapped</label><input id="w-sc" type="number" value="0"></div>
      <div><label for="w-rw">Reworked (included in good)</label><input id="w-rw" type="number" value="0"></div><div><label for="w-r">Quality reason code</label><select id="w-r"><option value="">— none —</option>${SCRAP.map(r => `<option>${r}</option>`).join('')}</select></div></div><div data-cost class="note"></div>` : ''}
    ${w.status === 'Completed' ? `<div class="grid g4">${UI.kpi('Started', w.qtyStarted)}${UI.kpi('Good', w.qtyGood)}${UI.kpi('Scrap', w.qtyScrap, esc(w.scrapReason || ''))}${UI.kpi('Rolled-up unit cost', U.money(w.unitCost), `${U.money(w.materialCost)} ÷ ${w.qtyGood} good`)}</div>
      <div class="small muted">Started ${U.fmtTime(w.startedAt)} · finished ${U.fmtTime(w.finishedAt)} · ${U.hoursBetween(w.startedAt, w.finishedAt).toFixed(1)} hours</div>` : ''}</div>`,
    foot: w.status === 'Planned' ? `<button class="btn danger" data-cx>Cancel</button><button class="btn pri" data-rel>Release & issue components</button>` : w.status === 'In Progress' ? `<button class="btn pri" data-done>Complete & receive to stock</button>` : ''});
  m.$('[data-pull]') && (m.$('[data-pull]').onclick = e => UI.run(e.currentTarget, async () => { for (const s of short) await O.transfer({itemId: s.itemId, from: 'WH', to: w.locId, qty: Math.ceil(s.need - s.have), note: 'For WO-' + w.number}); m.close(); woDetail(id); }, 'Components moved to the studio'));
  m.$('[data-cx]') && (m.$('[data-cx]').onclick = e => UI.run(e.currentTarget, async () => { await O.cancelWO(id); m.close(); }, 'Cancelled'));
  m.$('[data-rel]') && (m.$('[data-rel]').onclick = e => UI.run(e.currentTarget, async () => { await O.releaseWO(id, +m.$('#w-s').value); m.close(); woDetail(id); }, 'Released — components issued from inventory'));
  if (m.$('[data-done]')) {
    const cost = () => { const g = +m.$('#w-g').value || 0; m.$('[data-cost]').innerHTML = `Rolled-up cost per good candle: <b>${g ? U.money(w.materialCost / g) : '—'}</b> (${U.money(w.materialCost)} materials ÷ ${g} good)`; };
    m.$('#w-g').oninput = () => { m.$('#w-sc').value = Math.max(0, w.qtyStarted - (+m.$('#w-g').value || 0)); cost(); };
    m.$('#w-sc').oninput = () => { m.$('#w-g').value = Math.max(0, w.qtyStarted - (+m.$('#w-sc').value || 0)); cost(); };
    cost();
    m.$('[data-done]').onclick = e => UI.run(e.currentTarget, async () => { await O.completeWO(id, {good: m.$('#w-g').value, scrap: m.$('#w-sc').value, rework: m.$('#w-rw').value, reason: m.$('#w-r').value || null}); m.close(); woDetail(id); }, 'Completed — candles received into stock');
  }
};
}
