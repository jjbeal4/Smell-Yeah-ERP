/* Smell Yeah! ERP — core: live database, state, write helpers, utilities */
{
const SY = window.SY = window.SY || {};

/* ---------- utilities ---------- */
const U = SY.U = {};
U.esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
U.money = (n, d = 2) => (n < 0 ? '−$' : '$') + Math.abs(+n || 0).toLocaleString('en-US', {minimumFractionDigits: d, maximumFractionDigits: d});
U.num = (n, d = 0) => (+n || 0).toLocaleString('en-US', {minimumFractionDigits: d, maximumFractionDigits: d});
U.pct = (n, d = 1) => isFinite(n) ? (n * 100).toFixed(d) + '%' : '—';
U.r2 = n => Math.round((+n || 0) * 100) / 100;
U.r4 = n => Math.round((+n || 0) * 10000) / 10000;
U.today = () => U.iso(new Date());
U.iso = d => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')}`; };
U.now = () => { const d = new Date(); return `${U.iso(d)}T${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}:${String(d.getSeconds()).padStart(2,'0')}`; };
U.parse = s => { if (!s) return null; const [y,m,d] = s.slice(0,10).split('-').map(Number); return new Date(y, m-1, d); };
U.addDays = (s, n) => { const d = U.parse(s); d.setDate(d.getDate() + Math.round(n)); return U.iso(d); };
U.daysBetween = (a, b) => Math.round((U.parse(b) - U.parse(a)) / 86400000);
U.hoursBetween = (a, b) => (new Date(b) - new Date(a)) / 3600000;
U.fmtDate = s => s ? U.parse(s).toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric'}) : '—';
U.fmtShort = s => s ? U.parse(s).toLocaleDateString('en-US', {month: 'short', day: 'numeric'}) : '—';
U.fmtTime = s => s ? new Date(s).toLocaleString('en-US', {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'}) : '—';
U.uid = (p = '') => p + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase();
U.sum = (a, f = x => x) => a.reduce((s, x) => s + (+f(x) || 0), 0);
U.mean = a => a.length ? U.sum(a) / a.length : 0;
U.std = a => { if (a.length < 2) return 0; const m = U.mean(a); return Math.sqrt(U.sum(a, x => (x - m) ** 2) / (a.length - 1)); };
U.weekStart = s => { const d = U.parse(s); const k = (d.getDay() + 6) % 7; d.setDate(d.getDate() - k); return U.iso(d); };
U.clone = o => JSON.parse(JSON.stringify(o));
U.debounce = (f, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; };
U.sleep = ms => new Promise(r => setTimeout(r, ms));
U.store = {
  get(k) { try { return JSON.parse(sessionStorage.getItem('sy.' + k)); } catch { return null; } },
  set(k, v) { try { sessionStorage.setItem('sy.' + k, JSON.stringify(v)); } catch {} },
  del(k) { try { sessionStorage.removeItem('sy.' + k); } catch {} },
};

/* ---------- live state ---------- */
const COLS = ['items', 'stock', 'locations', 'suppliers', 'customers', 'staff', 'history', 'purchaseOrders',
  'productionOrders', 'salesOrders', 'sales', 'moves', 'config', 'forecasts', 'counts', 'transfers', 'rmas'];
const S = SY.state = {}; COLS.forEach(c => S[c] = {});
SY.status = {ready: false, connected: false, error: null, loaded: new Set(), canWrite: true};
const listeners = new Set();
SY.onChange = f => listeners.add(f);
const emit = U.debounce(() => listeners.forEach(f => { try { f(); } catch (e) { console.error(e); } }), 60);

SY.settings = () => S.config.settings || {};
SY.item = id => S.items[id];
SY.loc = id => S.locations[id];
SY.qty = (itemId, locId) => (S.stock[itemId + '_' + locId] || {}).qty || 0;
SY.onHand = itemId => U.sum(Object.values(S.locations), l => SY.qty(itemId, l.id));
const TR = {finished: 0, resale: 1, component: 2};
SY.itemsList = (pred = () => true) => Object.values(S.items).filter(i => i.active !== false).filter(pred).sort((a, b) => ((TR[a.type] ?? 3) - (TR[b.type] ?? 3)) || a.name.localeCompare(b.name));
SY.locList = () => ['WH', 'STU', 'STR'].map(id => S.locations[id]).filter(Boolean).concat(Object.values(S.locations).filter(l => !['WH','STU','STR'].includes(l.id)));
SY.byBarcode = code => Object.values(S.items).find(i => i.barcode === String(code).trim() || i.sku === String(code).trim().toUpperCase());

SY.connect = async () => {
  const db = SY.db = await (window.claude?.use?.('db') ?? null);
  SY.userCap = await (window.claude?.use?.('user') ?? null);
  if (!db) { SY.status.error = 'offline'; emit(); return false; }
  try { const w = await SY.userCap?.can?.('data.write'); if (w === false) SY.status.canWrite = false; } catch {}
  const timer = setTimeout(() => { if (!SY.status.ready) { SY.status.slow = true; emit(); } }, 10000);
  COLS.forEach(c => {
    db.collection(c).onSnapshot(snap => {
      const o = {}; snap.docs.forEach(d => { if (d.exists) o[d.id] = {id: d.id, ...d.data(), _id: d.id}; });
      S[c] = o;
      if (!snap.metadata.fromCache) SY.status.loaded.add(c);
      if (SY.status.loaded.size >= COLS.length && !SY.status.ready) { SY.status.ready = true; clearTimeout(timer); }
      SY.status.connected = true; emit();
    }, e => { SY.status.error = e.code; console.warn(c, e); emit(); });
  });
  return true;
};

/* ---------- writes ---------- */
const queue = new Map(); // serialize writes per doc
SY.write = async (col, id, data, mode = 'set') => {
  const key = col + '/' + id;
  const prev = queue.get(key) || Promise.resolve();
  const p = prev.catch(() => {}).then(async () => {
    const ref = SY.db.doc(key);
    // optimistic local update so chained operations see the new value immediately
    if (mode === 'delete') delete S[col][id];
    else if (mode === 'update') S[col][id] = deepMerge({...(S[col][id] || {})}, data);
    else S[col][id] = {id, ...data, _id: id};
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        if (mode === 'delete') await ref.delete();
        else if (mode === 'update') await ref.update(clean(data));
        else await ref.set(clean(data));
        return;
      } catch (e) {
        if (e?.code === 'unavailable' && attempt === 0) { await U.sleep(400 + Math.random() * 400); continue; }
        if (e?.code === 'resource_exhausted' && attempt === 0) { await U.sleep(2500); continue; }
        if (e?.code === 'invalid_argument' && mode !== 'delete') SY.status.canWrite = false;
        throw e;
      }
    }
  });
  queue.set(key, p);
  emit();
  return p;
};
function clean(o) { const x = {...o}; delete x._id; return JSON.parse(JSON.stringify(x)); }
function deepMerge(a, b) { for (const k in b) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object') a[k] = deepMerge({...a[k]}, b[k]); else a[k] = b[k]; } return a; }
SY.set = (c, id, d) => SY.write(c, id, d, 'set');
SY.update = (c, id, d) => SY.write(c, id, d, 'update');
SY.del = (c, id) => SY.write(c, id, null, 'delete');

SY.me = () => SY.session?.staff || null;
SY.presence = window.SY_PRESENCE || null;
let _pt; SY.presence?.onChange(() => { clearTimeout(_pt); _pt = setTimeout(() => { const b = document.querySelector('[data-online]'); if (b) b.textContent = '● ' + Math.max(1, SY.presence.list().length) + ' online'; }, 100); });
SY.who = () => SY.session?.staff?.name || SY.session?.customer?.name || 'System';

/* stock change + ledger entry */
SY.moveStock = async ({itemId, locId, delta, type, ref = '', reason = '', unitCost, note = ''}) => {
  if (!delta) return;
  const id = itemId + '_' + locId;
  const cur = SY.qty(itemId, locId);
  const qty = U.r4(cur + delta);
  await SY.set('stock', id, {itemId, locId, qty});
  const it = SY.item(itemId);
  const mid = U.uid('M');
  await SY.set('moves', mid, {at: U.now(), itemId, locId, delta, type, ref, reason, note,
    unitCost: U.r4(unitCost ?? it?.avgCost ?? 0), by: SY.who(), after: qty});
};

/* weighted-average cost update on inbound receipts */
SY.receiveCost = async (itemId, qtyIn, unitCost) => {
  const it = SY.item(itemId); if (!it || qtyIn <= 0) return;
  const oh = Math.max(0, SY.onHand(itemId));
  const avg = oh + qtyIn > 0 ? (oh * (it.avgCost || 0) + qtyIn * unitCost) / (oh + qtyIn) : unitCost;
  await SY.update('items', itemId, {avgCost: U.r4(avg)});
};

SY.nextNumber = (col, base) => Math.max(base, ...Object.values(S[col]).map(x => +x.number || 0)) + 1;

/* ---------- seed / reset (owner only) ---------- */
SY.loadSeed = async (onProgress = () => {}) => {
  const seed = await (await fetch('data/seed.json')).json();
  // shift dates so the data always ends "yesterday"
  const shift = U.daysBetween(seed.today, U.today());
  const sh = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}/.test(s) ? U.addDays(s.slice(0, 10), shift) + s.slice(10) : s;
  const shiftObj = o => { if (Array.isArray(o)) return o.map(shiftObj); if (o && typeof o === 'object') { const r = {}; for (const k in o) r[k] = (k === 'days') ? Object.fromEntries(Object.entries(o[k]).map(([d, v]) => [sh(d), v])) : shiftObj(o[k]); return r; } return sh(o); };
  const data = shift ? shiftObj(seed) : seed;
  const histDocs = {};
  data.history.forEach(m => Object.entries(m.days).forEach(([d, v]) => { const k = d.slice(0, 7); (histDocs[k] ||= {month: k, days: {}}).days[d] = v; }));
  const jobs = [];
  jobs.push(['config', 'settings', data.settings]);
  data.locations.forEach(x => jobs.push(['locations', x.id, x]));
  data.suppliers.forEach(x => jobs.push(['suppliers', x.id, x]));
  data.items.forEach(x => jobs.push(['items', x.id, x]));
  data.stock.forEach(x => jobs.push(['stock', x.itemId + '_' + x.locId, x]));
  Object.values(histDocs).forEach(x => jobs.push(['history', x.month, x]));
  data.customers.forEach(x => jobs.push(['customers', x.id, x]));
  data.staff.forEach(x => jobs.push(['staff', x.id, x]));
  data.purchaseOrders.forEach(x => jobs.push(['purchaseOrders', x.id, x]));
  data.productionOrders.forEach(x => jobs.push(['productionOrders', x.id, x]));
  data.salesOrders.forEach(x => jobs.push(['salesOrders', x.id, x]));
  (data.counts || []).forEach(x => jobs.push(['counts', x.id, x]));
  // clear transactional collections
  const wipe = [];
  ['sales', 'moves', 'forecasts', 'history', 'purchaseOrders', 'productionOrders', 'salesOrders', 'counts', 'transfers', 'rmas'].forEach(c => Object.keys(S[c]).forEach(id => wipe.push([c, id])));
  // remove old products and their stock that are no longer in the starting data
  const keep = new Set(jobs.map(([c, id]) => c + '/' + id));
  ['items', 'stock'].forEach(c => Object.keys(S[c]).forEach(id => { if (!keep.has(c + '/' + id)) wipe.push([c, id]); }));
  const total = wipe.length + jobs.length; let done = 0;
  const retry = async f => { for (let a = 0; ; a++) { try { return await f(); } catch (e) { if (a >= 4 || !['resource_exhausted', 'unavailable'].includes(e?.code)) throw e; onProgress(done, total, 'Pausing for the database rate limit…'); await U.sleep(3000 * (a + 1)); } } };
  for (const [c, id] of wipe) { await retry(() => SY.del(c, id)); onProgress(++done, total); await U.sleep(30); }
  for (const [c, id, d] of jobs) { await retry(() => SY.set(c, id, d)); onProgress(++done, total); await U.sleep(30); }
};
}
