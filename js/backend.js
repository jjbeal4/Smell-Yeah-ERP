/* Smell Yeah! ERP — website backend.
   The app talks to its data through `claude.use('db' | 'user' | 'sample')`.
   Inside Claude, Claude provides those. On the public website (GitHub Pages) this file provides them instead:
     db     → Supabase table `docs` (one JSON document per row) with realtime updates
     user   → everyone may write (access is controlled by the in-app staff / customer PINs)
     sample → Anthropic API through the Supabase Edge Function `ai` (keeps the API key secret)          */
{
if (!window.claude) {
  const cfg = window.SY_CONFIG || {};
  const ready = cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase;
  window.SY_BACKEND = ready ? 'supabase' : 'none';
  let sb = null;
  if (ready) sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {realtime: {params: {eventsPerSecond: 20}}});

  /* ---------- db ---------- */
  const TABLE = 'docs';
  const cache = {};            // col -> Map(id -> data)
  const loaded = {};           // col -> Promise
  const subs = {};             // col -> Set(callback)
  const docSubs = {};          // path -> Set(callback)
  const err = (code, message) => ({code, message});
  const snapDoc = (id, data) => ({id, exists: !!data, data: () => data, metadata: {fromCache: false, hasPendingWrites: false}});
  const colSnap = col => { const docs = [...(cache[col] || new Map())].map(([id, d]) => snapDoc(id, d)).sort((a, b) => (a.id > b.id ? 1 : -1)); return {docs, size: docs.length, empty: !docs.length, docChanges: () => [], metadata: {fromCache: false, hasPendingWrites: false}}; };
  const notify = (col, id) => {
    (subs[col] || []).forEach(f => { try { f(colSnap(col)); } catch (e) { console.error(e); } });
    (docSubs[col + '/' + id] || []).forEach(f => { try { f(snapDoc(id, cache[col]?.get(id))); } catch (e) { console.error(e); } });
  };
  const load = col => loaded[col] ||= (async () => {
    const m = cache[col] ||= new Map();
    for (let from = 0; ; from += 1000) {
      const {data, error} = await sb.from(TABLE).select('id,data').eq('col', col).range(from, from + 999);
      if (error) throw err('unavailable', error.message);
      data.forEach(r => m.set(r.id, r.data));
      if (data.length < 1000) break;
    }
  })();
  let channel = null;
  const listen = () => {
    if (channel || !sb) return;
    channel = sb.channel('docs-changes').on('postgres_changes', {event: '*', schema: 'public', table: TABLE}, p => {
      const row = p.eventType === 'DELETE' ? p.old : p.new; if (!row?.col) return;
      const m = cache[row.col] ||= new Map();
      if (p.eventType === 'DELETE') m.delete(row.id); else m.set(row.id, row.data);
      notify(row.col, row.id);
    }).subscribe(status => { window.SY_REALTIME = status; });
  };
  // if realtime drops (sleeping laptop, flaky wifi), re-sync every 20 s so screens never go stale
  setInterval(() => { if (!sb || document.hidden) return; Object.keys(subs).forEach(async col => {
    const {data, error} = await sb.from(TABLE).select('id,data').eq('col', col).range(0, 4999); if (error) return;
    const m = new Map(data.map(r => [r.id, r.data])), old = cache[col] || new Map();
    const same = m.size === old.size && [...m].every(([k, v]) => JSON.stringify(old.get(k)) === JSON.stringify(v));
    if (!same) { cache[col] = m; notify(col, ''); }
  }); }, 20000);
  const split = path => { const i = path.lastIndexOf('/'); return [path.slice(0, i), path.slice(i + 1)]; };
  const deepMerge = (a, b) => { for (const k in b) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object' && !Array.isArray(a[k])) a[k] = deepMerge({...a[k]}, b[k]); else a[k] = b[k]; } return a; };
  const upsert = async (col, id, data) => {
    const {error} = await sb.from(TABLE).upsert({col, id, data, updated_at: new Date().toISOString()});
    if (error) throw err(/row-level|permission/i.test(error.message) ? 'invalid_argument' : 'unavailable', error.message);
    (cache[col] ||= new Map()).set(id, data); notify(col, id);
  };
  const docRef = path => { const [col, id] = split(path); return {id, path,
    async get() { await load(col); return snapDoc(id, cache[col].get(id)); },
    set: d => upsert(col, id, JSON.parse(JSON.stringify(d))),
    async update(d) { const {data, error} = await sb.from(TABLE).select('data').eq('col', col).eq('id', id).maybeSingle();
      if (error) throw err('unavailable', error.message); if (!data) throw err('invalid_argument', 'Document does not exist: ' + path);
      return upsert(col, id, deepMerge(data.data || {}, JSON.parse(JSON.stringify(d)))); },
    async delete() { const {error} = await sb.from(TABLE).delete().eq('col', col).eq('id', id); if (error) throw err('unavailable', error.message); cache[col]?.delete(id); notify(col, id); },
    onSnapshot(next, onErr) { (docSubs[path] ||= new Set()).add(next); listen(); load(col).then(() => next(snapDoc(id, cache[col].get(id))), e => onErr?.(e)); return () => docSubs[path].delete(next); },
  }; };
  const query = col => ({path: col,
    where: () => query(col), orderBy: () => query(col), limit: () => query(col),
    async get() { await load(col); return colSnap(col); },
    onSnapshot(next, onErr) { (subs[col] ||= new Set()).add(next); listen(); load(col).then(() => next(colSnap(col)), e => onErr?.(e)); return () => subs[col].delete(next); },
    doc: id => docRef(col + '/' + (id || Math.random().toString(36).slice(2))),
    async add(d) { const r = docRef(col + '/' + Math.random().toString(36).slice(2)); await r.set(d); return r; },
  });
  const db = sb ? {doc: docRef, collection: query} : null;

  /* ---------- presence: who's signed in right now (Supabase realtime presence) ---------- */
  if (sb) {
    const key = Math.random().toString(36).slice(2), subs = new Set();
    let ch = null, joined = false, pending = null, list = [];
    const device = /Mobi|Android|iPhone/i.test(navigator.userAgent) ? 'Phone' : 'Computer';
    const ensure = () => { if (ch) return; ch = sb.channel('online-users', {config: {presence: {key}}});
      if (typeof ch.on !== 'function' || typeof ch.track !== 'function') { ch = null; return; }
      ch.on('presence', {event: 'sync'}, () => { const st = ch.presenceState(); list = Object.values(st).map(a => a[a.length - 1]).filter(Boolean); subs.forEach(f => f()); })
        .subscribe(s => { if (s === 'SUBSCRIBED') { joined = true; if (pending) ch.track(pending); } }); };
    window.SY_PRESENCE = {
      track(meta) { ensure(); if (!ch) return; const m = {...meta, device, at: new Date().toISOString()}; if (pending && pending.name === m.name && pending.view === m.view) return; pending = m; if (joined) ch.track(m); },
      list: () => list, onChange: f => subs.add(f),
    };
  }

  /* ---------- user ---------- */
  const user = {isOwner: async () => true, canEdit: async () => true, can: async () => true, id: async () => 'web', me: async () => ({id: 'web', name: 'Website user'})};

  /* ---------- sample (Claude via the `ai` Edge Function) ---------- */
  const callAI = async body => {
    const {data, error} = await sb.functions.invoke('ai', {body});
    if (error) { let msg = error.message; try { msg = (await error.context.json()).error || msg; } catch {} throw err(/rate|429|overloaded/i.test(msg) ? 'rate_limited' : 'upstream_error', msg); }
    if (data?.error) throw err(/rate|429|overloaded/i.test(data.error) ? 'rate_limited' : 'upstream_error', data.error);
    return data;
  };
  const toB64 = blob => new Promise((res, rej) => {
    // shrink photos so requests stay small
    const img = new Image(); img.onload = () => { const s = Math.min(1, 1400 / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = img.width * s; c.height = img.height * s; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', 0.85).split(',')[1]); };
    img.onerror = rej; img.src = URL.createObjectURL(blob);
  });
  const sample = async (input, opts = {}) => {
    if (!sb) throw err('not_granted', 'Website backend not configured');
    let msgs = typeof input === 'string' ? [{role: 'user', content: input}] : input.map(m => ({role: m.role, content: m.content}));
    const merged = []; msgs.forEach(m => { const last = merged[merged.length - 1]; if (last && last.role === m.role) last.content += '\n\n' + m.content; else merged.push({...m}); });
    msgs = merged;
    if (opts.images) {
      const list = opts.images instanceof Blob ? [opts.images] : [...opts.images];
      const last = msgs[msgs.length - 1];
      last.content = [...await Promise.all(list.map(async b => ({type: 'image', source: {type: 'base64', media_type: 'image/jpeg', data: await toB64(b)}}))), {type: 'text', text: last.content}];
    }
    const tools = (opts.tools || []).map(t => ({name: t.name, description: t.description, input_schema: t.inputSchema || {type: 'object', properties: {}}}));
    const tier = opts.modelTier || 'default';
    let text = '', stop = '';
    for (let round = 0; round < 6; round++) {
      if (opts.signal?.aborted) throw err('cancelled', 'Stopped');
      const res = await callAI({messages: msgs, tools: tools.length ? tools : undefined, tier, json: !!opts._json});
      const blocks = res.content || [];
      const t = blocks.filter(b => b.type === 'text').map(b => b.text).join('');
      if (t) { const delta = (text ? '\n\n' : '') + t; text += delta; opts.onText?.({text, delta}); }
      stop = res.stop_reason;
      if (stop !== 'tool_use') break;
      msgs.push({role: 'assistant', content: blocks});
      const results = [];
      for (const b of blocks.filter(b => b.type === 'tool_use')) {
        const tool = opts.tools.find(x => x.name === b.name);
        let out;
        try { out = await tool.execute(b.input || {}, {signal: opts.signal || new AbortController().signal}); out = typeof out === 'string' ? out : JSON.stringify(out); }
        catch (e) { out = 'Error: ' + (e?.message || e); }
        results.push({type: 'tool_result', tool_use_id: b.id, content: String(out).slice(0, 32000)});
      }
      msgs.push({role: 'user', content: results});
    }
    if (!text.trim()) throw err('empty_completion', 'No answer');
    return {text, truncated: stop === 'max_tokens', modelTierApplied: tier};
  };
  sample.json = async (input, opts = {}) => {
    const {text} = await sample(input, {...opts, _json: true});
    const tryParse = s => { try { return JSON.parse(s); } catch { return undefined; } };
    let v = tryParse(text.trim());
    if (v === undefined) { const f = text.match(/```(?:json)?\s*([\s\S]*?)```/); if (f) v = tryParse(f[1]); }
    if (v === undefined) { const a = text.search(/[\[{]/), b = Math.max(text.lastIndexOf('}'), text.lastIndexOf(']')); if (a >= 0 && b > a) v = tryParse(text.slice(a, b + 1)); }
    if (v === undefined) throw {code: 'invalid_json', message: 'Reply was not JSON', text};
    return v;
  };
  sample.limits = async () => ({maxPromptBytes: 262144, images: {maxCount: 4, maxInputBytes: 20e6, mediaTypes: ['image/jpeg', 'image/png', 'image/webp']}, tools: {maxCount: 16}});

  window.SY_AI_OFF = !cfg.aiEnabled;
  window.claude = {use: async name => ({db, user, sample: sb && cfg.aiEnabled ? sample : null})[name] ?? null};
}
}
