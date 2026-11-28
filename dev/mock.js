// In-memory stand-in for the claude.use() runtime, for local testing only.
(() => {
  const store = new Map(); // path -> data
  const subs = new Set();
  const colOf = p => p.split('/').slice(0, -1).join('/');
  const notify = col => setTimeout(() => subs.forEach(s => { if (s.col === col) s.fire(); }), 5);
  const snapDoc = (id, data) => ({id, exists: !!data, data: () => data && JSON.parse(JSON.stringify(data)), metadata: {fromCache: false, hasPendingWrites: false}});
  const query = (col, filters = []) => ({
    where: (f, op, v) => query(col, [...filters, [f, op, v]]), orderBy: () => query(col, filters), limit: () => query(col, filters),
    async get() { return this._snap(); },
    _snap() { const docs = [...store].filter(([p]) => colOf(p) === col).map(([p, d]) => snapDoc(p.split('/').pop(), d)); return {docs, size: docs.length, empty: !docs.length, docChanges: () => [], metadata: {fromCache: false, hasPendingWrites: false}}; },
    onSnapshot(next) { const s = {col, fire: () => next(this._snap())}; subs.add(s); setTimeout(s.fire, 20); return () => subs.delete(s); },
    doc: id => docRef(col + '/' + (id || Math.random().toString(36).slice(2))),
  });
  const docRef = path => ({id: path.split('/').pop(), path,
    async get() { return snapDoc(this.id, store.get(path)); },
    async set(d) { window.__writes = (window.__writes || 0) + 1; store.set(path, JSON.parse(JSON.stringify(d))); notify(colOf(path)); },
    async update(d) { if (!store.has(path)) throw {code: 'invalid_argument', message: 'missing'}; const cur = store.get(path); for (const k in d) cur[k] = (d[k] && typeof d[k] === 'object' && !Array.isArray(d[k]) && cur[k] && typeof cur[k] === 'object') ? {...cur[k], ...d[k]} : d[k]; window.__writes = (window.__writes || 0) + 1; notify(colOf(path)); },
    async delete() { store.delete(path); notify(colOf(path)); },
    onSnapshot(next) { const s = {col: colOf(path), fire: () => next(snapDoc(this.id, store.get(path)))}; subs.add(s); setTimeout(s.fire, 20); return () => subs.delete(s); },
  });
  const db = {doc: docRef, collection: c => query(c)};
  const user = {isOwner: async () => true, canEdit: async () => true, can: async () => true, id: async () => 'u1', me: async () => ({id: 'u1', name: 'Tester'})};
  const sample = async (input, opts = {}) => {
    if (opts.tools) { for (const t of opts.tools.slice(0, 3)) await t.execute(t.name === 'get_sales' ? {from: '2026-10-01', to: '2026-10-31'} : {}); }
    const text = 'Mock answer: ordering 16 oz jars from Great Basin Glass is the top priority.';
    opts.onText?.({text, delta: text}); return {text, truncated: false};
  };
  sample.limits = async () => ({maxPromptBytes: 262144, tools: {maxCount: 10}});
  sample.json = async (input) => { window.__lastPrompt = input; const ids = [...input.matchAll(/"id":"([A-Z0-9-]+)"/g)].map(m => m[1]);
    const items = {}; ids.forEach((id, i) => items[id] = {weekly: Array.from({length: 8}, (_, k) => 10 + i + k * 2), why: 'Holiday gift peak'});
    return {summary: 'Mock: demand ramps into Black Friday and Christmas, then drops in January.', risks: ['16 oz jars run short by early December'], items}; };
  window.__store = store;
  window.claude = {use: async n => ({db, user, sample}[n] ?? null)};
})();
