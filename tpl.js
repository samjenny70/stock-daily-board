/* 보드 디자인 바꾸기. 고른 디자인은 보드 db config/template {id, at}에 저장돼 모든 기기에 같이 적용되고,
   이 브라우저의 board-tpl은 다음에 열 때 깜빡이지 않게 하는 사본이다.
   파일이 없는 첫 디자인(bench)은 board.html 그대로, 나머지는 tpl/<id>.html을 통째로 불러온다.
   w는 휴대폰에서 고르는 칸 두 개(디자인, 색)의 너비.
   디자인 추가: tpl/<id>.html을 넣고(tpl.js 줄은 빼기) 아래 LIST에 한 줄 더한다. 편집기 목록은 여기서 자동으로 따라간다. */
(() => {
  const LIST = [
    { id: 'bench', name: '화이트 버전', w: [100, 70] },
    { id: 'classic', name: '아이보리 버전', w: [110, 78], file: 'tpl/classic.html' },
  ];
  const KEY = 'board-tpl', MARK = 'board-tpl:', has = id => LIST.some(t => t.id === id);
  const read = () => {
    try { const v = localStorage.getItem(KEY); if (has(v)) return v } catch {}
    try { const v = String(window.name).startsWith(MARK) ? window.name.slice(MARK.length) : ''; if (has(v)) return v } catch {}
    return LIST[0].id;
  };
  const save = id => { try { localStorage.setItem(KEY, id) } catch {} try { window.name = MARK + id } catch {} return read() === id };
  const T = window.BoardTpl = { list: LIST.map(({ id, name }) => ({ id, name })), now: read(), set: async () => {} };
  const say = t => { const e = document.getElementById('tplMsg'); if (e) { e.textContent = t; e.hidden = !t } };
  let db = null, busy = false;
  const go = id => { if (id === T.now) return; if (save(id)) location.reload(); else { busy = false; say('이 브라우저에서는 디자인을 바꿀 수 없어요') } };
  T.set = async id => {
    if (!has(id) || id === T.now || busy) return;
    busy = true; say('디자인을 바꾸는 중…');
    try { if (db) await db.doc('config/template').set({ id, at: new Date().toISOString() }) }
    catch { busy = false; const s = document.getElementById('tplSel'); if (s) s.value = T.now; say('디자인을 저장하지 못했어요. 다시 골라 주세요'); return }
    go(id);
  };
  const start = async () => {
    const box = document.querySelector('.hdr .meta');
    const st = document.createElement('style'), w = LIST.find(t => t.id === T.now).w;
    st.textContent = '#tplMsg{position:fixed;left:50%;bottom:76px;transform:translateX(-50%);z-index:99;max-width:calc(100vw - 32px);padding:10px 16px;border-radius:10px;background:var(--ink);color:var(--card);font-size:15px}#tplMsg[hidden]{display:none}@media(max-width:600px){.hdr .meta{flex-wrap:nowrap;gap:6px;min-width:0}.hdr .meta .tbtn{min-width:0;padding-left:6px;padding-right:0;font-size:13px;text-overflow:ellipsis}.hdr .meta .tbtn{background-position:right 4px center}#tplSel{width:' + w[0] + 'px}#themeSel{width:' + w[1] + 'px}}';
    document.head.append(st);
    const cr = document.createElement('script'); cr.src = 'cross.js'; document.head.append(cr); /* 모든 차트의 가로·세로선 */
    const ap = document.createElement('script'); ap.src = 'app.js'; document.head.append(ap); /* 컴퓨터 앱 설치와 자료 맞추기 */
    if (box && !document.getElementById('tplSel')) {
      const s = document.createElement('select'), m = document.createElement('span');
      s.id = 'tplSel'; s.className = 'tbtn'; s.setAttribute('aria-label', '보드 디자인'); s.title = '보드 디자인';
      for (const t of LIST) s.add(new Option(t.name, t.id));
      s.value = T.now; s.addEventListener('change', () => T.set(s.value));
      m.id = 'tplMsg'; m.setAttribute('role', 'status'); m.hidden = true;
      box.insertBefore(s, document.getElementById('themeSel')); box.insertBefore(m, s);
      if (T.failed) say('고른 디자인을 불러오지 못해 처음 디자인으로 열었어요');
    }
    db = await window.claude?.use?.('db').catch(() => null);
    db?.doc('config/template').onSnapshot(s => {
      if (s.metadata?.fromCache || !s.exists || busy || T.failed) return;
      const id = s.data()?.id;
      /* 다른 기기에서 바꿨을 때: 글을 쓰는 중이면 지우지 않도록 다음에 열 때 바꾼다 */
      if (!has(id) || id === T.now) return;
      if (/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || '')) save(id); else go(id);
    }, () => {});
  };
  const cur = LIST.find(t => t.id === T.now), after = f => document.readyState === 'loading' ? addEventListener('DOMContentLoaded', f, { once: true }) : f();
  if (!cur.file || document.readyState !== 'loading') { T.now = LIST[0].id; after(start); return }
  /* board.html의 나머지는 실행하지 않고 넘긴 뒤 고른 디자인을 그 자리에 놓는다 */
  document.write('<plaintext id="tplSkip" style="display:none">');
  const ready = new Promise(after), text = fetch(cur.file, { cache: 'no-cache' }).then(r => { if (!r.ok) throw Error(r.status); return r.text() });
  (async () => {
    let doc;
    try { doc = new DOMParser().parseFromString(await text, 'text/html'); if (!doc.querySelector('.hdr')) throw Error('빈 디자인') }
    catch {
      await ready; T.failed = true; T.now = LIST[0].id;
      doc = new DOMParser().parseFromString('<!DOCTYPE html><html><head>' + document.getElementById('tplSkip').textContent, 'text/html');
    }
    await ready;
    const run = [], keep = n => { if (n.nodeName === 'SCRIPT') { run.push(n); return null } return document.importNode(n, true) };
    if (doc.title) document.title = doc.title;
    const css = [];
    for (const n of [...doc.head.children]) {
      if (n.nodeName === 'TITLE' || n.matches('meta[charset]')) continue;
      const c = keep(n); if (!c) continue;
      if (c.nodeName === 'LINK' && c.rel === 'stylesheet') css.push(new Promise(r => { c.onload = c.onerror = r; setTimeout(r, 4000) }));
      document.head.append(c);
    }
    await Promise.all(css);
    document.getElementById('tplSkip').remove();
    for (const a of doc.body.attributes) document.body.setAttribute(a.name, a.value);
    for (const n of [...doc.body.childNodes]) { const c = keep(n); if (c) document.body.append(c) }
    for (const o of run) await new Promise(r => {
      const s = document.createElement('script');
      for (const a of o.attributes) s.setAttribute(a.name, a.value);
      s.async = false;
      if (o.src || o.getAttribute('src')) { s.onload = s.onerror = r; document.body.append(s) } else { s.textContent = o.textContent; document.body.append(s); r() }
    });
    start();
  })();
})();
