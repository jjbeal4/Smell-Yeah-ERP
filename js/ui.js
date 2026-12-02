/* Smell Yeah! ERP — UI kit: shell, router, modals, tables, charts, barcode scanner */
{
const SY = window.SY, U = SY.U, S = SY.state;
const UI = SY.UI = {views: {}, order: [], viewState: {}};
const esc = U.esc;

/* ---------- icons (simple strokes) ---------- */
const P = {
  dash: 'M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 3v6h8V3z', pos: 'M3 4h18v12H3zM8 20h8M12 16v4M7 8h4M7 12h2',
  orders: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3', returns: 'M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3',
  inv: 'M3 7l9-4 9 4-9 4zM3 7v10l9 4 9-4V7M12 11v10', items: 'M4 6h16M4 12h16M4 18h10', barcode: 'M4 5v14M7 5v14M10 5v14M14 5v14M17 5v14M20 5v14',
  prod: 'M12 3c2 3 4 4.5 4 8a4 4 0 0 1-8 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-4 0-7zM6 21h12', po: 'M3 6h18l-2 9H5zM8 21a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM17 21a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM3 6 2 3',
  sup: 'M3 21V9l9-6 9 6v12M9 21v-6h6v6', rep: 'M4 4v6h6M20 20v-6h-6M5 15a7 7 0 0 0 12 3M19 9A7 7 0 0 0 7 6',
  mrp: 'M4 4h16v16H4zM4 9h16M9 4v16', ai: 'M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2zM19 15l1 2 2 1-2 1-1 2-1-2-2-1 2-1z', fin: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  rep2: 'M4 19h16M6 15l4-4 3 3 5-6', chat: 'M4 5h16v11H8l-4 4z', set: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2',
  info: 'M12 8h.01M11 12h1v5h1M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', scan: 'M3 7V3h4M17 3h4v4M21 17v4h-4M7 21H3v-4M7 8v8M10 8v8M13 8v8M17 8v8',
  menu: 'M3 6h18M3 12h18M3 18h18', out: 'M15 4h4v16h-4M10 17l5-5-5-5M15 12H3', cam: 'M4 7h3l2-3h6l2 3h3v12H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', plus: 'M12 5v14M5 12h14',
};
UI.icon = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[k] || P.info}"/></svg>`;

/* ---------- small builders ---------- */
UI.kpi = (l, v, s = '', cls = '') => `<div class="card kpi ${cls}"><div class="l">${l}</div><div class="v">${v}</div><div class="s">${s}</div></div>`;
UI.badge = (t, k = '') => `<span class="badge ${k ? 'b-' + k : ''}">${esc(t)}</span>`;
UI.status = st => UI.badge(st, {'Order Placed': 'info', 'Order Sent': 'info', Fulfilled: 'ok', Received: 'ok', Completed: 'ok', Closed: '', Cancelled: 'bad', Draft: '', Planned: 'warn', 'In Progress': 'ember',
  Keep: 'ok', Watch: 'warn', Replace: 'bad', Expedite: 'bad', 'Order now': 'warn', 'Pour now': 'warn', Covered: 'ok'}[st] ?? '');
UI.table = (cols, rows, opts = {}) => {
  if (!rows.length) return `<div class="tw"><div class="empty">${opts.empty || 'Nothing here yet.'}</div></div>`;
  return `<div class="tw"><table class="${opts.cls || ''}"><thead><tr>${cols.map(c => `<th class="${c.n ? 'n' : ''}">${c.h}</th>`).join('')}</tr></thead><tbody>${
    rows.map((r, i) => `<tr ${opts.click ? `class="click" data-k="${esc(opts.key ? opts.key(r) : i)}"` : ''}>${cols.map(c => `<td class="${c.n ? 'n' : ''} ${c.cls || ''}">${c.f(r, i)}</td>`).join('')}</tr>`).join('')
  }${opts.foot ? `<tr class="tot">${opts.foot}</tr>` : ''}</tbody></table></div>`;
};
UI.itemOptions = (pred = () => true, sel = '') => SY.itemsList(pred).map(i => `<option value="${i.id}" ${i.id === sel ? 'selected' : ''}>${esc(i.name)} (${i.sku})</option>`).join('');
UI.locOptions = (sel = '', pred = () => true) => SY.locList().filter(pred).map(l => `<option value="${l.id}" ${l.id === sel ? 'selected' : ''}>${esc(l.name)}</option>`).join('');
UI.supOptions = (sel = '') => Object.values(S.suppliers).sort((a, b) => a.name.localeCompare(b.name)).map(s => `<option value="${s.id}" ${s.id === sel ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
UI.custOptions = (sel = '') => `<option value="">Walk-in customer</option>` + Object.values(S.customers).sort((a, b) => a.name.localeCompare(b.name)).map(c => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${esc(c.name)}${c.guest ? ' (guest)' : ''}</option>`).join('');
/* promo code + rewards widgets (POS and online shop) */
UI.promoBox = (key, val = '') => { const pct = SY.O.promoPct(val);
  return `<div style="margin:10px 0"><label for="${key}-promo">Promo code</label><div class="row" style="flex-wrap:nowrap"><input id="${key}-promo" value="${esc(val)}" placeholder="CANDLES10" autocomplete="off" autocapitalize="characters" style="flex:1;text-transform:uppercase"><button type="button" class="btn sm" data-promo-apply="${key}">${val && pct ? 'Remove' : 'Apply'}</button></div>
    ${val ? (pct ? `<div class="small" style="color:var(--ok);margin-top:4px">✓ ${esc(val.toUpperCase())} applied — ${pct}% off</div>` : `<div class="small" style="color:var(--bad);margin-top:4px">“${esc(val)}” isn’t a valid promo code.</div>`) : ''}</div>`; };
UI.promoWire = (el, key, cb) => { const i = el.querySelector('#' + key + '-promo'), b = el.querySelector(`[data-promo-apply="${key}"]`); if (!i || !b) return;
  b.onclick = () => cb(b.textContent === 'Remove' ? '' : i.value.trim()); i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); cb(i.value.trim()); } }; };
UI.rewardsBox = (cid, n, key, maxDollars = Infinity) => { const c = S.customers[cid]; if (!c || c.guest) return '';
  const pt = SY.O.points(cid), R = SY.O.REWARD, can = Math.min(pt.rewards, Math.floor(maxDollars / R.value)), pctBar = Math.round(((pt.balance % R.per) / R.per) * 100);
  return `<div class="rewards"><div class="row between"><b>★ Smell Yeah! Rewards</b><span><b>${pt.balance}</b> pts</span></div>
    <div class="rbar"><span style="width:${pctBar}%"></span></div><div class="small muted">${pt.toNext} pts to your next $${R.value} reward · 1 pt per $1 · ${R.per} pts = $${R.value} off</div>
    ${pt.rewards ? `<div class="row" style="margin-top:6px"><label for="${key}-rw" style="margin:0">Use rewards</label><select id="${key}-rw" style="width:auto">${Array.from({length: can + 1}, (_, k) => `<option value="${k}" ${k === n ? 'selected' : ''}>${k ? `${k * R.per} pts → $${k * R.value} off` : 'Not this time'}</option>`).join('')}</select></div>` : ''}</div>`; };
UI.rewardsWire = (el, key, cb) => { const s = el.querySelector('#' + key + '-rw'); if (s) s.onchange = () => cb(+s.value); };
/* open a scanned document code: receipts (R-/RT-/X-), sales orders / pickup codes (SO-) */
UI.docUrl = (kind, id) => location.origin + location.pathname + '#' + kind + '/' + encodeURIComponent(id);
UI.parseDocLink = raw => { const m = String(raw || '').match(/#(pickup|return)\/([^?#\s]+)/i); return m ? {kind: m[1].toLowerCase(), id: decodeURIComponent(m[2]).toUpperCase()} : null; };
UI.openDoc = code => {
  const lk = UI.parseDocLink(code); if (lk) code = lk.id;
  code = String(code).trim().toUpperCase();
  if (S.sales[code]) { setTimeout(() => UI.receipt({id: code, ...S.sales[code]}), 450); return 'Receipt ' + code; }
  if (S.salesOrders[code]) { setTimeout(() => UI.soDetail?.(code), 450); return 'Order ' + code; }
  if (S.rmas?.[code]) { setTimeout(() => UI.processRMA?.(code), 450); return 'Return request ' + code; }
  return null;
};
UI.qr = (text, size = 4) => { try { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({cellSize: size, margin: 2}); } catch { return ''; } };
UI.qtyFmt = (q, it) => U.num(q, it && it.uom !== 'ea' ? 1 : 0) + (it && it.uom !== 'ea' ? ' ' + it.uom : '');
UI.scentColor = it => ({C1: '#8a5a2b', P2: '#3f6b4a', L3: '#5b3a29', S4: '#8c9a6a', A5: '#c4621d'}[(it?.id || '').split('-')[1]] || '#a08a74');
UI.thumb = (it, cls = 'thumb') => it?.type === 'kit' ? `<span class="${cls} kitthumb" aria-label="${esc(it.name)}">${(it.preview || []).slice(0, 3).map(id => SY.item(id)?.image ? `<img src="${SY.item(id).image}" alt="" loading="lazy">` : '').join('')}<i>BUNDLE</i></span>` : it?.image ? `<img class="${cls}${it.type === 'resale' ? ' wide' : ''}" src="${it.image}" alt="${esc(it.name)}${it.type === 'finished' ? ' candle' : ''}" loading="lazy">` : `<span class="swatch" style="background:${UI.scentColor(it)}"></span>`;
UI.vs = (k, def) => (UI.viewState[k] ??= (typeof def === 'function' ? def() : def));

/* ---------- toast / modal / confirm ---------- */
UI.toast = (msg, kind = '') => {
  const t = document.createElement('div'); t.className = 'toast ' + kind; t.textContent = msg;
  document.getElementById('toasts').append(t); setTimeout(() => t.remove(), kind === 'bad' ? 7000 : 4000);
};
UI.modal = ({title, body, foot = '', wide = false, onMount, onClose}) => {
  const bg = document.createElement('div'); bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true"><div class="modal-h"><h2>${title}</h2><button class="x" aria-label="Close">×</button></div><div class="modal-b">${body}</div>${foot ? `<div class="modal-f">${foot}</div>` : ''}</div>`;
  document.body.append(bg);
  let onKey;
  const close = () => { document.removeEventListener('keydown', onKey); try { onClose?.(); } catch {} bg.remove(); UI.modalOpen = Math.max(0, (UI.modalOpen || 1) - 1); if (UI.pending) UI.refresh(); };
  UI.modalOpen = (UI.modalOpen || 0) + 1;
  bg.querySelector('.x').onclick = close;
  onKey = e => { if (e.key === 'Escape' && bg === [...document.querySelectorAll('.modal-bg')].pop()) close(); };
  document.addEventListener('keydown', onKey);
  bg.addEventListener('mousedown', e => { if (e.target === bg) close(); });
  const m = {el: bg.querySelector('.modal'), close, $: s => bg.querySelector(s), $$: s => [...bg.querySelectorAll(s)]};
  onMount?.(m);
  setTimeout(() => bg.querySelector('[autofocus]')?.focus(), 30);
  return m;
};
UI.confirm = (title, text, okLabel = 'Confirm') => new Promise(res => {
  const m = UI.modal({title, body: `<p style="margin:0">${text}</p>`, foot: `<button class="btn" data-n>Cancel</button><button class="btn pri" data-y>${okLabel}</button>`});
  m.$('[data-n]').onclick = () => { m.close(); res(false); };
  m.$('[data-y]').onclick = () => { m.close(); res(true); };
});
UI.run = async (btn, fn, okMsg) => {
  if (btn) btn.disabled = true;
  try { const r = await fn(); if (okMsg) UI.toast(typeof okMsg === 'function' ? okMsg(r) : okMsg, 'ok'); return r; }
  catch (e) { console.error(e); UI.toast(e.user ? e.message : (e.code === 'invalid_argument' && !SY.status.canWrite ? 'Your Claude account can view but not change this data. Ask the owner to invite you as an Editor.' : 'Something went wrong: ' + (e.message || e.code || e)), 'bad'); }
  finally { if (btn) btn.disabled = false; }
};

/* ---------- printing (works on the website; Claude's sandbox blocks it) ---------- */
UI.print = (html, title = 'Smell Yeah!') => {
  document.querySelector('.print-area')?.remove();
  const d = document.createElement('div'); d.className = 'print-area';
  d.innerHTML = `<div class="print-head"><img src="assets/logo-sm.jpg" alt=""><div><b>Smell Yeah! Candles</b><br><span>${title}</span></div></div>` + html;
  document.body.append(d);
  try { window.print(); } catch { UI.toast('Printing isn’t available here — use the website version.', 'bad'); }
  setTimeout(() => d.remove(), 1000);
};

/* ---------- CSV export of any on-screen table ---------- */
UI.csv = (table, name = 'export') => {
  if (!table) { UI.toast('Nothing to export.', 'bad'); return; }
  const rows = [...table.querySelectorAll('tr')].map(tr => [...tr.children].map(td => '"' + td.innerText.replace(/\s+/g, ' ').trim().replace(/"/g, '""') + '"').join(','));
  const blob = new Blob([rows.join('\n')], {type: 'text/csv'}), a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `smell-yeah-${name}-${U.today()}.csv`; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
};
UI.csvBtn = name => `<button class="btn sm" data-csv="${name}" title="Download this report as an Excel workbook">⬇ Export to Excel</button>`;
document.addEventListener('click', e => { const b = e.target.closest?.('[data-csv]'); if (!b) return; UI.exportXlsx(b.dataset.csv, b); });

/* ---------- Excel export (ExcelJS, loaded on first use) ----------
   Exports what is on screen for the current page/tab: summary cards + every table, with real numbers
   (currency, %, units) so the sheet can be sorted, summed and charted in Excel. */
let _xl;
const loadXL = () => _xl ||= new Promise((ok, no) => { if (window.ExcelJS) return ok(); const sc = document.createElement('script'); sc.src = 'vendor/exceljs.min.js'; sc.onload = ok; sc.onerror = () => { _xl = null; no(new Error('Could not load the Excel exporter.')); }; document.head.append(sc); });
const xlCell = raw => {
  const t = String(raw || '').replace(/[−–]/g, '-').replace(/\s+/g, ' ').trim();
  if (!t || t === '-' || t === '—') return {v: null};
  let m;
  if ((m = t.match(/^(-)?\$(-)?([\d,]+(?:\.\d+)?)\s*\/\s*([A-Za-z]+)$/))) return {v: (m[1] || m[2] ? -1 : 1) * +m[3].replace(/,/g, ''), f: `"$"#,##0.00${m[3].split('.')[1]?.length > 2 ? '0' : ''}" / ${m[4]}"`};
  if ((m = t.match(/^(-)?\$(-)?([\d,]+(?:\.\d+)?)$/))) return {v: (m[1] || m[2] ? -1 : 1) * +m[3].replace(/,/g, ''), f: (m[3].includes('.') ? (m[3].split('.')[1].length > 2 ? '"$"#,##0.000' : '"$"#,##0.00') : '"$"#,##0') + ';[Red]-' + (m[3].includes('.') ? (m[3].split('.')[1].length > 2 ? '"$"#,##0.000' : '"$"#,##0.00') : '"$"#,##0')};
  if ((m = t.match(/^([+-])?([\d,]*\.?\d+)%$/))) return {v: (m[1] === '-' ? -1 : 1) * +m[2].replace(/,/g, '') / 100, f: '0.0%'};
  if ((m = t.match(/^(-)?([\d,]*\.?\d+)\s*×(?:\s*\/\s*yr)?$/))) return {v: (m[1] ? -1 : 1) * +m[2].replace(/,/g, ''), f: '0.0"×"'};
  if ((m = t.match(/^(-)?([\d,]+(?:\.\d+)?)$/))) return {v: (m[1] ? -1 : 1) * +m[2].replace(/,/g, ''), f: m[2].includes('.') ? '#,##0.0#' : '#,##0'};
  if ((m = t.match(/^(-)?([\d,]+(?:\.\d+)?)\s+([A-Za-z][A-Za-z .()/]{0,18})$/))) { const unit = m[3].trim().replace(/"/g, ''); return {v: (m[1] ? -1 : 1) * +m[2].replace(/,/g, ''), f: (m[2].includes('.') ? '#,##0.0' : '#,##0') + ` "${unit}"`}; }
  if (t === '∞') return {v: '∞'};
  return {v: t};
};
const cellText = td => { const c = td.cloneNode(true); c.querySelectorAll('button, input, select, canvas, svg, .bar').forEach(x => x.remove()); c.querySelectorAll('div, br').forEach(x => x.before('\n')); return c.textContent.split('\n').map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean); };
UI.exportXlsx = async (name = 'export', btn) => {
  const main = document.querySelector('#main'); const tables = [...(main?.querySelectorAll('table') || [])];
  if (!main) return;
  const old = btn?.innerHTML; if (btn) { btn.disabled = true; btn.textContent = 'Preparing…'; }
  try {
    await loadXL();
    const page = document.querySelector('h1')?.firstChild?.textContent.trim() || 'Report';
    const tab = main.querySelector('.tabs button.on')?.textContent.trim() || '';
    const title = tab ? `${page} — ${tab}` : page;
    const from = main.querySelector('input[type=date][id$="-f"]')?.value, to = main.querySelector('input[type=date][id$="-t"]')?.value;
    const wb = new ExcelJS.Workbook(); wb.creator = 'Smell Yeah! ERP'; wb.created = new Date();
    const ws = wb.addWorksheet((tab || page).replace(/[\\/?*[\]:]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 31) || 'Report', {views: [{showGridLines: false}], pageSetup: {orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: {left: .4, right: .4, top: .5, bottom: .5, header: .2, footer: .2}}});
    const BROWN = 'FF2B1A12', EMBER = 'FFC4621D', SAND = 'FFF6EDE3', LINE = 'FFE2D3C2';
    const widths = [];
    const fit = (i, txt) => { widths[i] = Math.min(48, Math.max(widths[i] || 8, String(txt ?? '').length + 2)); };
    let maxCols = 4;
    ws.addRow(['Smell Yeah! Candles']).font = {bold: true, size: 16, color: {argb: EMBER}};
    ws.addRow([title]).font = {bold: true, size: 13, color: {argb: BROWN}};
    const meta = [from && to ? `Period: ${U.fmtDate(from)} – ${U.fmtDate(to)}` : null, `Exported ${new Date().toLocaleString('en-US', {month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit'})}`, SY.session?.staff ? `by ${SY.session.staff.name}` : null].filter(Boolean).join('  ·  ');
    ws.addRow([meta]).font = {italic: true, size: 10, color: {argb: 'FF7A6A5C'}};
    ws.addRow([]);
    // summary cards
    const kpis = [...main.querySelectorAll('.kpi')].filter(k => !k.closest('table'));
    if (kpis.length) {
      const h = ws.addRow(['Summary', 'Value', 'Detail']); h.eachCell(c => { c.font = {bold: true, color: {argb: 'FFFFFFFF'}}; c.fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: BROWN}}; });
      kpis.forEach(k => { const l = k.querySelector('.l')?.textContent.trim(), v = xlCell(k.querySelector('.v')?.textContent), d = k.querySelector('.s')?.textContent.replace(/\s+/g, ' ').trim();
        const r = ws.addRow([l, v.v, d]); if (v.f) r.getCell(2).numFmt = v.f; r.getCell(1).font = {bold: true}; r.getCell(2).font = {bold: true}; r.getCell(2).alignment = {horizontal: 'right'}; fit(0, l); fit(2, (d || '').slice(0, 40)); });
      ws.addRow([]);
    }
    // tables, in page order, each under its heading
    let wrote = 0, firstText = !!kpis.length;
    tables.forEach(tb => {
      const head = [...tb.querySelectorAll('thead tr')].pop(), hdr = head ? [...head.children].map(th => cellText(th).join(' ')) : [];
      const body = [...tb.querySelectorAll('tbody tr')].map(tr => [...tr.children]), foot = [...tb.querySelectorAll('tfoot tr')].map(tr => [...tr.children]);
      if (!body.length) return;
      const ncol = Math.max(hdr.length, ...body.map(r => r.length));
      // drop columns that are only buttons / bars (empty everywhere)
      const keep = [...Array(ncol).keys()].filter(i => body.some(r => r[i] && r[i].colSpan === 1 && cellText(r[i]).length));
      const card = tb.closest('.card'); let heading = card?.querySelector('h3')?.textContent.trim();
      if (!heading) { let p = tb.closest('.tw') || tb; while ((p = p.previousElementSibling)) { if (/^H[23]$/.test(p.tagName)) { heading = p.textContent.trim(); break; } if (p.querySelector?.('table')) break; } }
      if (!heading && tables.length > 1) heading = hdr[0] || '';
      if (heading) { const r = ws.addRow([heading]); r.font = {bold: true, size: 12, color: {argb: BROWN}}; }
      const ths = head ? [...head.children] : [];
      const hr = ws.addRow(keep.map(i => hdr[i] || (i === keep[keep.length - 1] ? 'Status' : 'Notes')));
      hr.height = 20; hr.eachCell((c, ci) => { c.font = {bold: true, color: {argb: 'FFFFFFFF'}}; c.fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: BROWN}}; c.alignment = {vertical: 'middle', wrapText: true, horizontal: ths[keep[ci - 1]]?.classList.contains('n') ? 'right' : 'left'}; fit(ci - 1, (hdr[keep[ci - 1]] || '').slice(0, 22)); });
      maxCols = Math.max(maxCols, keep.length);
      const addData = (rows, isFoot) => rows.forEach((cells, ri) => {
        // section-header rows inside a table (one wide cell)
        if (cells.length === 1 && cells[0].colSpan > 1) { const r = ws.addRow([cellText(cells[0]).join(' — ')]); r.font = {bold: true, color: {argb: EMBER}}; return; }
        const vals = [], fmts = []; let col = 0;
        const byIdx = {}; cells.forEach(td => { byIdx[col] = td; col += td.colSpan || 1; });
        keep.forEach((i, k) => { const td = byIdx[i]; if (!td) { vals.push(null); return; }
          const lines = cellText(td);
          if ((k === 0 && !/^\d+$/.test(lines[0] || '')) || lines.length > 1 && isNaN(xlCell(lines[0]).v)) { if (k === 0) firstText = true; vals.push(lines.join(' — ')); fit(k, lines.join(' — ')); return; }
          const c = xlCell(lines[0]); vals.push(c.v); fmts[k] = c.f; fit(k, lines[0]); });
        const r = ws.addRow(vals);
        r.eachCell({includeEmpty: true}, (c, ci) => { const k = ci - 1; if (k >= keep.length) return; if (fmts[k]) { c.numFmt = fmts[k]; c.alignment = {horizontal: 'right'}; }
          c.border = {bottom: {style: 'thin', color: {argb: LINE}}};
          if (isFoot) { c.font = {bold: true}; c.border = {top: {style: 'medium', color: {argb: BROWN}}, bottom: {style: 'double', color: {argb: BROWN}}}; c.fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: SAND}}; }
          else if (ri % 2) c.fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: 'FFFCF8F3'}}; });
        if (!isFoot && tb.querySelector('tbody')?.children[ri]?.classList.contains('tot')) r.font = {bold: true};
      });
      addData(body, false); addData(foot, true); wrote++;
      ws.addRow([]);
    });
    if (!wrote) { const msg = main.querySelector('.empty')?.textContent.trim() || 'No rows in this report right now.'; ws.addRow([msg]).font = {italic: true}; }
    ws.columns.forEach((c, i) => { c.width = widths[i] || 12; });
    ws.getColumn(1).width = firstText ? Math.max(ws.getColumn(1).width, 26) : 6;
    ws.mergeCells(1, 1, 1, Math.max(4, maxCols)); ws.mergeCells(2, 1, 2, Math.max(4, maxCols)); ws.mergeCells(3, 1, 3, Math.max(4, maxCols));
    ws.views = [{state: 'frozen', ySplit: 3, showGridLines: false}];
    ws.headerFooter.oddFooter = '&LSmell Yeah! ERP&C' + title.replace(/&/g, '&&') + '&RPage &P of &N';
    const buf = await wb.xlsx.writeBuffer();
    const blob = new Blob([buf], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `Smell-Yeah-${(tab || name).replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${U.today()}.xlsx`; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
    UI.toast('Excel file downloaded');
  } catch (err) { console.error(err); UI.toast(err.message || 'Export failed', 'bad'); }
  finally { if (btn) { btn.disabled = false; btn.innerHTML = old; } }
};

/* ---------- charts ---------- */
const charts = new Map();
UI.chart = (id, cfg) => {
  const el = document.getElementById(id); if (!el || !window.Chart) return;
  charts.get(id)?.destroy();
  const probe = v => { const d = document.createElement('i'); d.style.color = `var(${v})`; document.body.append(d); const c = getComputedStyle(d).color; d.remove(); return c; };
  Chart.defaults.font.family = 'Barlow, system-ui, sans-serif'; Chart.defaults.color = probe('--muted') || '#7a6555';
  Chart.defaults.borderColor = probe('--line') || '#e6d9c6';
  cfg.options = Object.assign({responsive: true, maintainAspectRatio: false, animation: {duration: 250}, plugins: {legend: {labels: {boxWidth: 12, boxHeight: 12}}}}, cfg.options || {});
  charts.set(id, new Chart(el, cfg));
};
UI.col = {ember: '#c4621d', espresso: '#5b3a29', pine: '#3f6b4a', sage: '#8c9a6a', amber: '#d9a441', slate: '#4a5d78', brick: '#b23a2a', sand: '#cbb89c'};

/* ---------- barcode ---------- */
UI.barcodeSVG = (code, opts = {}) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  try { JsBarcode(s, code, Object.assign({format: code.length === 13 ? 'EAN13' : 'CODE128', width: 2, height: 56, fontSize: 15, margin: 6, background: '#ffffff', lineColor: '#111'}, opts)); } catch (e) { return ''; }
  return s.outerHTML;
};

/* decode a barcode from a photo (ZXing → BarcodeDetector fallback) */
UI.decodeImage = async file => {
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
  const W = img.naturalWidth, H = img.naturalHeight;
  // draw a (cropped, rotated, scaled) view of the photo into a canvas
  const view = (crop, deg, target) => {
    const cw = W * crop, chh = H * crop, sx = (W - cw) / 2, sy = (H - chh) / 2;
    const sc = Math.min(1.5, target / Math.max(cw, chh));
    const w = Math.round(cw * sc), h = Math.round(chh * sc);
    const c = document.createElement('canvas'); const g = c.getContext('2d', {willReadFrequently: true});
    if (deg === 90) { c.width = h; c.height = w; g.translate(h / 2, w / 2); g.rotate(Math.PI / 2); g.drawImage(img, sx, sy, cw, chh, -w / 2, -h / 2, w, h); }
    else { c.width = w; c.height = h; g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.translate(w / 2, h / 2); g.rotate(deg * Math.PI / 180); g.drawImage(img, sx, sy, cw, chh, -w / 2, -h / 2, w, h); }
    return c;
  };
  const tries = [];
  for (const crop of [1, 0.6, 0.38]) for (const deg of [0, -6, 6, 90, -12, 12]) for (const t of [1400, 2200]) tries.push([crop, deg, t]);
  if (window.ZXing) {
    const hints = new Map();
    hints.set(ZXing.DecodeHintType.TRY_HARDER, true);
    hints.set(ZXing.DecodeHintType.POSSIBLE_FORMATS, [ZXing.BarcodeFormat.EAN_13, ZXing.BarcodeFormat.CODE_128, ZXing.BarcodeFormat.UPC_A, ZXing.BarcodeFormat.EAN_8, ZXing.BarcodeFormat.QR_CODE]);
    const reader = new ZXing.MultiFormatReader(); reader.setHints(hints);
    const t0 = performance.now();
    for (const [crop, deg, t] of tries) {
      if (performance.now() - t0 > 6000) break;
      try {
        const lum = new ZXing.HTMLCanvasElementLuminanceSource(view(crop, deg, t));
        for (const Bin of [ZXing.HybridBinarizer, ZXing.GlobalHistogramBinarizer]) {
          try { const r = reader.decode(new ZXing.BinaryBitmap(new Bin(lum))); if (r) return r.getText(); } catch {}
        }
      } catch {}
      await new Promise(r => setTimeout(r, 0));
    }
  }
  if ('BarcodeDetector' in window) {
    try { const d = new BarcodeDetector(); const r = await d.detect(img); if (r[0]) return r[0].rawValue; } catch {}
  }
  return null;
};

/* AI fallback: Claude reads the digits printed under the bars */
UI.aiReadBarcode = async file => {
  const sample = await (window.claude?.use?.('sample') ?? null); if (!sample) return null;
  const lim = await sample.limits().catch(() => null); if (!lim?.images) return null;
  const known = Object.values(S.items).map(i => i.barcode).join(', ');
  const r = await sample.json(`This photo shows a product barcode label. Read the 13-digit number printed under the bars. Valid codes in this store: ${known}. Reply with only JSON {"code": "<13 digits or empty string if unreadable>"}`, {images: [file], modelTier: 'quick'});
  return /^\d{8,14}$/.test(r?.code || '') ? r.code : null;
};

/* scanner dialog: live camera (website), photo (fallback), or keyboard / USB scanner entry */
let zxReader = null;
const decodeCanvas = c => {
  if (!window.ZXing) return null;
  if (!zxReader) { const h = new Map(); h.set(ZXing.DecodeHintType.TRY_HARDER, true); h.set(ZXing.DecodeHintType.POSSIBLE_FORMATS, [ZXing.BarcodeFormat.EAN_13, ZXing.BarcodeFormat.CODE_128, ZXing.BarcodeFormat.UPC_A, ZXing.BarcodeFormat.EAN_8, ZXing.BarcodeFormat.QR_CODE]); zxReader = new ZXing.MultiFormatReader(); zxReader.setHints(h); }
  const lum = new ZXing.HTMLCanvasElementLuminanceSource(c);
  for (const Bin of [ZXing.HybridBinarizer, ZXing.GlobalHistogramBinarizer]) { try { const r = zxReader.decode(new ZXing.BinaryBitmap(new Bin(lum))); if (r) return r.getText(); } catch {} }
  return null;
};
const beep = () => { try { const a = new (window.AudioContext || window.webkitAudioContext)(), o = a.createOscillator(), g = a.createGain(); o.frequency.value = 1320; g.gain.value = 0.08; o.connect(g); g.connect(a.destination); o.start(); o.stop(a.currentTime + 0.09); setTimeout(() => a.close(), 300); } catch {} try { navigator.vibrate?.(60); } catch {} };
UI.scan = ({title = 'Scan barcode', onCode, onRaw, keepOpen = false, hint = ''} = {}) => {
  let stream = null, timer = null, last = '', lastAt = 0, detector = null;
  const stop = () => { clearInterval(timer); timer = null; stream?.getTracks().forEach(t => t.stop()); stream = null; };
  const m = UI.modal({title, onClose: stop, body: `
    <div class="stack">
      ${hint ? `<div class="note">${hint}</div>` : ''}
      <div class="cam" data-camwrap hidden><video data-video playsinline muted autoplay></video><div class="cam-guide"></div><div class="cam-msg" data-cammsg>Point the camera at a barcode</div></div>
      <button class="btn pri" data-camstart style="min-height:56px;font-size:17px" hidden>${UI.icon('cam')} Start camera scanner</button>
      <label class="btn" data-photo style="cursor:pointer">${UI.icon('cam')} Take a photo instead
        <input type="file" accept="image/*" capture="environment" hidden data-file></label>
      <div><label for="scan-txt">Or type / use a USB scanner</label>
      <form class="row" data-f><input id="scan-txt" inputmode="numeric" autocomplete="off" placeholder="Barcode or SKU" style="flex:1"><button class="btn dark">Add</button></form></div>
      <div data-out class="small"></div>
    </div>`});
  const out = m.$('[data-out]');
  const handle = (code, fromCam) => {
    const now = Date.now(); if (fromCam && code === last && now - lastAt < 1800) return; last = code; lastAt = now;
    if (onRaw) { const label = onRaw(code); if (label) { if (fromCam) beep(); out.innerHTML = `<span class="badge b-ok">✓ ${esc(label)}</span>`; if (!keepOpen) setTimeout(m.close, 400); return; } }
    const it = SY.byBarcode(code);
    if (!it) { out.innerHTML = `<span class="badge b-bad">No item with barcode ${esc(code)}</span>`; return; }
    if (fromCam) beep();
    out.innerHTML = `<span class="badge b-ok">✓ ${esc(it.name)}</span>`;
    const msg = m.$('[data-cammsg]'); if (msg) { msg.textContent = '✓ ' + it.name; msg.classList.add('hit'); setTimeout(() => { msg.classList.remove('hit'); msg.textContent = 'Point the camera at a barcode'; }, 1200); }
    onCode(it, code);
    if (!keepOpen) setTimeout(m.close, 400);
  };
  const startCam = async () => {
    const video = m.$('[data-video]'), wrap = m.$('[data-camwrap]');
    try {
      stream = await navigator.mediaDevices.getUserMedia({video: {facingMode: {ideal: 'environment'}, width: {ideal: 1280}, height: {ideal: 720}}, audio: false});
    } catch (e) { m.$('[data-camstart]').hidden = true; out.innerHTML = `<span class="badge b-warn">Camera not available here (${esc(e.name || 'blocked')}). Use a photo or type the number.</span>`; return; }
    if (!document.body.contains(m.el)) { stop(); return; }
    video.srcObject = stream; wrap.hidden = false; m.$('[data-camstart]').hidden = true;
    await video.play().catch(() => {});
    if ('BarcodeDetector' in window) { try { detector = new BarcodeDetector({formats: ['ean_13', 'code_128', 'upc_a', 'ean_8', 'qr_code']}); } catch { detector = null; } }
    const c = document.createElement('canvas'), g = c.getContext('2d', {willReadFrequently: true});
    let busy = false;
    timer = setInterval(async () => {
      if (busy || !video.videoWidth) return; busy = true;
      try {
        let code = null;
        if (detector) { const r = await detector.detect(video).catch(() => []); code = r[0]?.rawValue || null; }
        if (!code) {
          // centre band of the frame, where the guide box is
          const vw = video.videoWidth, vh = video.videoHeight, cw = Math.round(vw * 0.9), ch = Math.round(vh * 0.6);
          const sc = Math.min(1, 1000 / cw); c.width = Math.round(cw * sc); c.height = Math.round(ch * sc);
          g.drawImage(video, (vw - cw) / 2, (vh - ch) / 2, cw, ch, 0, 0, c.width, c.height);
          code = decodeCanvas(c);
        }
        if (code) handle(code, true);
      } finally { busy = false; }
    }, 220);
  };
  m.$('[data-f]').onsubmit = e => { e.preventDefault(); const v = m.$('#scan-txt').value.trim(); if (v) { handle(v); m.$('#scan-txt').value = ''; } };
  m.$('[data-file]').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    out.innerHTML = '<span class="badge b-info">Reading barcode…</span>';
    let code = await UI.decodeImage(f).catch(() => null);
    if (!code) { out.innerHTML = '<span class="badge b-info">Trying AI vision…</span>'; code = await UI.aiReadBarcode(f).catch(() => null); }
    if (code) handle(code);
    else out.innerHTML = '<span class="badge b-bad">Couldn’t read that photo. Get closer, keep it flat and in focus, or type the number under the bars.</span>';
    e.target.value = '';
  };
  const canCam = !!navigator.mediaDevices?.getUserMedia && window.isSecureContext;
  if (canCam) { m.$('[data-camstart]').hidden = false; m.$('[data-camstart]').onclick = startCam; startCam(); }
  else setTimeout(() => m.$('#scan-txt')?.focus(), 50);
  return m;
};

/* USB scanner "keyboard wedge": fast digits + Enter anywhere outside inputs */
let wedge = '', wedgeT = 0;
document.addEventListener('keydown', e => {
  const t = e.target; if (t.matches?.('input,textarea,select') || UI.modalOpen) return;
  const now = Date.now(); if (now - wedgeT > 80) wedge = ''; wedgeT = now;
  if (e.key === 'Enter' && wedge.length >= 6) { const it = SY.byBarcode(wedge); const v = UI.views[UI.cur]; if (it && v?.onScan) v.onScan(it); else if (it) UI.toast('Scanned ' + it.name); wedge = ''; return; }
  if (/^[0-9A-Za-z-]$/.test(e.key)) wedge += e.key;
});

/* ---------- router & shell ---------- */
UI.register = (id, v) => { UI.views[id] = {id, ...v}; UI.order.push(id); };
UI.go = id => { if (location.hash !== '#' + id) location.hash = id; else UI.render(); };
window.addEventListener('hashchange', () => { UI.closeMenu(); UI.render(); window.scrollTo(0, 0); });
UI.closeMenu = () => { document.querySelector('.rail')?.classList.remove('open'); document.querySelector('.scrim')?.remove(); };

UI.refresh = () => {
  const a = document.activeElement;
  if (a && a.closest?.('#main, .cust-main') && a.matches('input,textarea,select')) { UI.pending = true; return; }
  UI.pending = false; UI.render(true);
};
document.addEventListener('focusout', () => setTimeout(() => { if (UI.pending) UI.refresh(); }, 250));

/* ---------- role-based access ---------- */
UI.ROLES = {
  'Manager': '*',
  'Cashier': ['dashboard', 'pos', 'orders', 'returns', 'inventory', 'barcodes'],
  'Production Lead': ['dashboard', 'production', 'flow', 'mrp', 'inventory', 'items', 'barcodes', 'orders'],
  'Purchasing': ['dashboard', 'flow', 'schedule', 'purchasing', 'suppliers', 'replenish', 'mrp', 'inventory', 'items', 'barcodes'],
  'Inventory Clerk': ['dashboard', 'flow', 'inventory', 'barcodes', 'items', 'purchasing', 'orders', 'production'],
  'Finance': ['dashboard', 'flow', 'schedule', 'finance', 'reports', 'suppliers', 'purchasing', 'orders', 'returns'],
};
UI.can = (view, role = SY.session?.staff?.role) => { if (view === 'about') return true; const r = UI.ROLES[role]; if (!r) return view !== 'setup'; return r === '*' || r.includes(view); };
UI.groups = [['Overview', ['dashboard']], ['Sell', ['pos', 'orders', 'returns']], ['Stock', ['inventory', 'items', 'barcodes']], ['Make', ['production', 'flow']],
  ['Buy', ['schedule', 'purchasing', 'suppliers', 'replenish']], ['Plan', ['mrp', 'forecast']], ['Money', ['finance', 'reports']], ['Assist', ['ask']], ['System', ['setup', 'about']]];

UI.render = (soft) => {
  const root = document.getElementById('root');
  const ready = (SY.status.ready || Object.keys(S.items).length > 0) && Object.keys(S.items).length > 0;
  // QR deep links: #pickup/SO-7009 or #return/RMA-501
  const link = UI.parseDocLink(location.hash);
  if (link && ready) {
    if (SY.session?.staff) { history.replaceState(null, '', '#' + (link.kind === 'pickup' ? 'orders' : 'returns')); UI.render(); UI.openDoc(link.id); return; }
    if (!SY.staffLogin) return SY.PickupPage.render(root, link);
  }
  if (!SY.session) return SY.staffLogin || !SY.db || !ready ? SY.Login.render(root) : SY.Portal.render(root, soft);
  if (SY.session.customer) return SY.Portal.render(root, soft);
  let id = (location.hash || '').slice(1); if (!UI.views[id] || (window.SY_AI_OFF && UI.views[id].ai)) id = 'dashboard';
  const denied = !UI.can(id);
  UI.cur = id; const v = UI.views[id];
  const me = SY.session.staff;
  if (!root.querySelector('.app')) {
    root.innerHTML = `<div class="app"><aside class="rail"><div class="brand"><img src="assets/logo-sm.jpg" alt="Smell Yeah! Candles logo"><div><b>Smell Yeah!</b><small>Candle ERP</small></div></div><nav class="nav" id="nav"></nav></aside>
      <div><header class="top" id="top"></header><main class="main" id="main"></main></div></div>`;
  }
  const counts = {orders: Object.values(S.salesOrders).filter(o => o.status === 'Order Placed').length, purchasing: Object.values(S.purchaseOrders).filter(p => p.status === 'Order Sent').length,
    returns: Object.values(S.rmas).filter(r => r.status === 'Requested').length, production: Object.values(S.productionOrders).filter(w => ['Planned', 'In Progress'].includes(w.status)).length, replenish: C_low()};
  document.getElementById('nav').innerHTML = UI.groups.filter(([, ids]) => ids.some(i => UI.views[i] && !(window.SY_AI_OFF && UI.views[i].ai) && UI.can(i))).map(([g, ids]) => `<div class="nav-h">${g}</div>` + ids.filter(i => UI.views[i] && !(window.SY_AI_OFF && UI.views[i].ai) && UI.can(i)).map(i => `<a href="#${i}" class="${i === id ? 'on' : ''}">${UI.icon(UI.views[i].icon)}<span>${UI.views[i].nav || UI.views[i].title}</span>${counts[i] ? `<span class="pill">${counts[i]}</span>` : ''}</a>`).join('')).join('');
  const st = SY.status;
  document.getElementById('top').innerHTML = `<button class="btn ghost menu-btn" aria-label="Menu" data-menu>${UI.icon('menu')}</button>
    <h1>${v.title}<span class="sub">${v.sub || ''}</span></h1>
    <div class="live" title="Changes from other users appear automatically"><span class="dot ${st.connected ? '' : 'off'}"></span>${st.connected ? 'Live' : 'Connecting…'}</div>
    ${SY.presence ? `<button class="btn sm ghost" data-online title="Who’s signed in right now">● ${Math.max(1, SY.presence.list().length)} online</button>` : ''}
    <button class="btn sm scanbtn" data-scan>${UI.icon('scan')} Scan</button>
    <div class="chip"><span><b>${esc(me.name)}</b> <small>· ${esc(me.role)}</small></span><button class="btn sm ghost" data-out title="Sign out" aria-label="Sign out">${UI.icon('out')}</button></div>`;
  const top = document.getElementById('top');
  top.querySelector('[data-out]').onclick = () => { SY.session = null; U.store.del('session'); UI.render(); };
  top.querySelector('[data-menu]').onclick = () => { const r = document.querySelector('.rail'); r.classList.add('open'); const s = document.createElement('div'); s.className = 'scrim'; s.onclick = UI.closeMenu; document.body.append(s); };
  top.querySelector('[data-online]') && (top.querySelector('[data-online]').onclick = () => UI.modal({title: 'Who’s online', body: UI.table([{h: 'Name', f: p => `<b>${esc(p.name)}</b>`}, {h: 'Role', f: p => esc(p.role || '')}, {h: 'Looking at', f: p => esc(UI.views[p.view]?.title || p.view || '')}, {h: 'Device', f: p => esc(p.device || '')}], SY.presence.list(), {empty: 'Just you.'})}));
  SY.presence?.track({name: me.name, role: me.role, view: id});
  top.querySelector('[data-scan]').onclick = () => UI.scan({title: 'Scan item, receipt or pickup code', onCode: it => v.onScan ? v.onScan(it) : UI.itemCard(it), onRaw: UI.openDoc});
  const main = document.getElementById('main');
  const y = window.scrollY;
  if (denied) { main.innerHTML = `<div class="card" style="max-width:560px"><h2>No access</h2><p>Your role, <b>${esc(me.role)}</b>, can’t open <b>${esc(v.title)}</b>. A manager can change roles in Settings.</p><a class="btn pri" href="#dashboard">Back to dashboard</a></div>`; return; }
  try { main.innerHTML = v.render(); v.after?.(main); }
  catch (e) { console.error(e); main.innerHTML = `<div class="card"><h2>This screen hit an error</h2><pre class="small">${esc(e.stack || e)}</pre></div>`; }
  if (soft) window.scrollTo(0, y);
};
const C_low = () => { try { return SY.C.lowStock().length; } catch { return 0; } };

/* quick item card (from scan anywhere) */
UI.itemCard = it => {
  const a = SY.C.availability(it.id), p = SY.C.policy(it.id);
  UI.modal({title: esc(it.name), body: `<div class="stack">${it.image ? `<div class="row">${UI.thumb(it, 'thumb lg')}<div><b>${esc(it.scent || '')}</b><div class="muted small">${esc(it.size || '')} · ${U.money(it.price)}${it.custom ? ' · poured to order' : ''}</div></div></div>` : ''}<div class="row">${UI.badge(it.type)} ${UI.badge(it.sku)} <span class="muted small">Barcode ${it.barcode}</span></div>
    ${UI.table([{h: 'Location', f: l => esc(l.name)}, {h: 'On hand', n: 1, f: l => UI.qtyFmt(SY.qty(it.id, l.id), it)}], SY.locList())}
    <div class="grid g3">${UI.kpi('Avg cost', U.money(it.avgCost))}${UI.kpi('Price', U.money(it.price))}${UI.kpi('Reorder point', U.num(p.rop, 1))}</div>
    ${a.back ? `<div class="note">Backordered ${U.num(a.back)} · est. available ${U.fmtDate(a.eta)} (${a.source})</div>` : ''}</div>`});
};
}
