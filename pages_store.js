/* GitHub Pages 배포본에서만 쓰는 저장소. Claude 밖에서는 보드 db가 없어 이 브라우저(localStorage)에 저장한다.
   처음 값은 pages_seed.json, 사용자가 바꾼 것만 'board-db'에 남긴다(null은 지운 것). */
(() => {
  if (window.claude) return;
  const KEY = 'board-db', subs = new Set(), copy = v => JSON.parse(JSON.stringify(v));
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  let mine = read();
  const seedP = fetch('pages_seed.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : {}).catch(() => ({}));
  const open = seedP.then(seed => {
    const at = p => p in mine ? mine[p] : seed[p] ?? null;
    const docSnap = p => { const v = at(p); return { id: p.split('/').pop(), exists: v !== null, data: () => v === null ? undefined : copy(v), metadata: { fromCache: false } }; };
    const write = async ch => {
      const next = { ...read(), ...ch };
      localStorage.setItem(KEY, JSON.stringify(next)); mine = next; tell(Object.keys(ch));
    };
    const tell = ps => { for (const s of [...subs]) if (ps.some(s.hit)) s.run(); };
    const watch = (hit, get, fn) => { const s = { hit, run: () => Promise.resolve().then(() => subs.has(s) && fn(get())) }; subs.add(s); s.run(); return () => subs.delete(s); };
    const doc = p => ({
      id: p.split('/').pop(), path: p,
      get: async () => docSnap(p),
      set: (v, o) => write({ [p]: o?.merge ? { ...(at(p) || {}), ...copy(v) } : copy(v) }),
      update: async v => { if (at(p) === null) throw Error('없는 문서'); return write({ [p]: { ...at(p), ...copy(v) } }); },
      delete: () => write({ [p]: null }),
      onSnapshot: fn => watch(x => x === p, () => docSnap(p), fn),
    });
    const collection = (c, o = {}) => {
      const inC = p => p.startsWith(c + '/') && !p.slice(c.length + 1).includes('/');
      const get = () => {
        let docs = [...new Set([...Object.keys(seed), ...Object.keys(mine)])].filter(p => inC(p) && at(p) !== null).map(docSnap);
        if (o.by) { const k = o.dir === 'desc' ? -1 : 1, f = d => d.data()[o.by]; docs.sort((a, b) => (f(a) > f(b) ? 1 : f(a) < f(b) ? -1 : 0) * k); }
        if (o.n) docs = docs.slice(0, o.n);
        return { docs, size: docs.length, empty: !docs.length, metadata: { fromCache: false } };
      };
      return { doc: id => doc(c + '/' + id), get: async () => get(), onSnapshot: fn => watch(inC, get, fn), orderBy: (by, dir) => collection(c, { ...o, by, dir }), limit: n => collection(c, { ...o, n }) };
    };
    addEventListener('storage', e => { if (e.key !== KEY) return; const old = mine; mine = read(); tell([...new Set([...Object.keys(old), ...Object.keys(mine)])]); });
    return { doc, collection };
  });
  window.claude = { use: async n => n === 'db' ? open : null };
})();
