/* 모든 차트의 커서 가로·세로선. tpl.js가 두 디자인에서 불러온다.
   차트마다 따로 만들지 않고 화면에 그려진 눈금(가로줄과 숫자)을 읽어 커서 높이의 값을 계산한다.
   새 차트는 <svg role="img">로 만들고 눈금 숫자를 가로줄 y의 4 아래(또는 위)에 두면 저절로 적용된다.
   눈금이 없는 차트는 선만 보인다. 펼침 차트(lightweight-charts)는 자체 가로·세로선을 쓴다. */
(() => {
  const css = document.createElement('style');
  css.textContent = '.cxl{position:fixed;z-index:4;pointer-events:none;margin:0}.cxh{height:0;border-top:1px dashed var(--mut)}.cxv{width:0;border-left:1px dashed var(--mut)}.cxt{padding:2px 6px;border-radius:4px;background:var(--ink);color:var(--card);font:600 12px/1.4 "IBM Plex Sans KR",Pretendard,system-ui,sans-serif;font-variant-numeric:tabular-nums;white-space:nowrap;transform:translateY(-50%)}.cxl[hidden]{display:none}.sp,.spk,svg[role=img]{cursor:crosshair}';
  document.head.append(css);
  const mk = c => { const e = document.createElement('div'); e.className = 'cxl ' + c; e.hidden = true; e.setAttribute('aria-hidden', 'true'); document.documentElement.append(e); return e };
  const H = mk('cxh'), V = mk('cxv'), T = mk('cxt'), hide = () => { H.hidden = V.hidden = T.hidden = true };
  const num = t => { const m = String(t).trim().replace(/−/g, '-').match(/^([+-]?[\d,]*\.?\d+)\s*(만|%)?$/); return m ? { v: +m[1].replace(/,/g, '') * (m[2] === '만' ? 1e4 : 1), pc: m[2] === '%' } : null };
  const off = () => document.documentElement.classList.contains('nocross');
  /* 가로 눈금줄: [y, x1, x2] */
  const rows = s => [...s.querySelectorAll('line,path')].map(e => {
    if (e.nodeName === 'line') { const g = k => +e.getAttribute(k); return g('y1') === g('y2') ? [g('y1'), g('x1'), g('x2')] : null }
    const m = (e.getAttribute('d') || '').match(/^M(-?[\d.]+) (-?[\d.]+)H(-?[\d.]+)$/); return m ? [+m[2], +m[1], +m[3]] : null;
  }).filter(Boolean);
  const ys = s => { const p = s.querySelector('polyline'); return p ? p.getAttribute('points').trim().split(/\s+/).map(a => +a.split(',')[1]) : [] };
  /* 차트 하나의 눈금 {y 화면 위치, v 값}과 선이 움직일 가로 범위 */
  function scale(el) {
    const r = el.getBoundingClientRect(), o = { r, x1: r.left, x2: r.right, t: [] };
    if (el.matches('.pl')) { o.t = [...el.parentElement.querySelectorAll('.gl')].map(g => ({ y: r.top + parseFloat(g.style.top) / 100 * r.height, n: num(g.textContent) })); return o }
    if (el.matches('.sp,.spk')) {
      /* 작은 그래프: 보드가 적어 둔 최저,최고(data-lh)를 선의 맨 아래와 맨 위에 맞춘다 */
      const s = el.matches('.spk') ? el : el.querySelector('svg'), m = s?.dataset.lh?.split(',').map(Number), y = s ? ys(s) : [], k = r.height / (s?.viewBox.baseVal.height || 1);
      if (m && y.length) o.t = [{ y: r.top + Math.min(...y) * k, n: { v: m[1] } }, { y: r.top + Math.max(...y) * k, n: { v: m[0] } }];
      return o;
    }
    const vb = el.viewBox?.baseVal, W = vb?.width || el.clientWidth, h = vb?.height || el.clientHeight, ky = r.height / h, kx = r.width / W, L = rows(el), tx = [...el.querySelectorAll('text')].map(t => ({ y: +t.getAttribute('y'), n: num(t.textContent) })).filter(t => t.n);
    for (const l of L) { const t = tx.find(t => Math.abs(Math.abs(t.y - l[0]) - 4) < .15); if (t) { o.t.push({ y: r.top + l[0] * ky, n: t.n }); l.on = 1 } }
    const on = L.filter(l => l.on);
    if (on.length) { o.x1 = r.left + Math.min(...on.map(l => l[1])) * kx; o.x2 = r.left + Math.max(...on.map(l => l[2])) * kx }
    else if (el.matches('.yln')) {
      const m = el.querySelector(':scope>title')?.textContent.match(/최저 ([\d,.]+) 최고 ([\d,.]+)/), y = ys(el);
      if (m && y.length) o.t = [{ y: r.top + Math.min(...y) * ky, n: num(m[2]) }, { y: r.top + Math.max(...y) * ky, n: num(m[1]) }];
      else o.t = [...el.querySelectorAll('g')].map(g => ({ y: r.top + g.querySelector('circle')?.getAttribute('cy') * ky, n: num(g.querySelectorAll('text')[1]?.textContent || '') }));
    }
    return o;
  }
  /* 커서 높이의 값. 한 차트에 눈금이 둘 이상(가격, 보조지표)이면 커서가 있는 쪽 눈금만 쓴다 */
  function value(t, y) {
    t = t.filter(a => a.n && Number.isFinite(a.y)).sort((a, b) => a.y - b.y).filter((a, i, l) => !i || a.y - l[i - 1].y > .5);
    const G = []; for (const a of t) { const g = G.at(-1); g && g.at(-1).n.v > a.n.v && !g.at(-1).n.pc === !a.n.pc ? g.push(a) : G.push([a]) }
    for (const g of G) {
      if (g.length < 2) continue;
      const a = g[0], b = g.at(-1), gap = Math.max(...g.slice(1).map((q, i) => q.y - g[i].y));
      if (y < a.y - gap || y > b.y + gap) continue;
      const at = (f, i) => q => i(f(a.n.v) + (f(b.n.v) - f(a.n.v)) * (q - a.y) / (b.y - a.y)), lin = at(v => v, v => v), log = b.n.v > 0 ? at(Math.log, Math.exp) : null;
      const err = f => g.reduce((s, q) => s + Math.abs(f(q.y) - q.n.v), 0), f = log && g.length > 2 && err(log) < err(lin) * .5 ? log : lin;
      const v = f(y), st = Math.abs(a.n.v - b.n.v) / (g.length - 1), dp = st >= 50 ? 0 : st >= 5 ? 1 : 2;
      return (a.n.pc && v > 0 ? '+' : '') + v.toLocaleString('ko-KR', { minimumFractionDigits: dp, maximumFractionDigits: dp }) + (a.n.pc ? '%' : '');
    }
    return '';
  }
  const px = (e, o) => { for (const k in o) e.style[k] = o[k] + 'px'; e.hidden = false };
  function move(e) {
    const el = e.target instanceof Element && e.target.closest('.nbp .pl,.sp,.spk,svg[role=img]');
    if (!el || off()) return hide();
    const s = scale(el), x = e.clientX, y = e.clientY;
    if (x < s.x1 - 1 || x > s.x2 + 1) return hide();
    px(H, { left: s.x1, top: y, width: s.x2 - s.x1 });
    /* 날짜에 맞춰 움직이는 세로선이 이미 있는 차트에는 겹쳐 그리지 않는다 */
    if (el.querySelector('.cx')) V.hidden = true;
    else {
      let vx = x, top = s.r.top, bot = s.r.bottom;
      if (el.id === 'cs' || el.id === 'os') {
        const c = document.getElementById('cs'), g = c._g, q = c.getBoundingClientRect(), k = q.width / c.clientWidth;
        if (g) vx = q.left + (g.pl + g.bw * (Math.max(0, Math.min(g.d.length - 1, Math.floor(((x - q.left) / k - g.pl) / g.bw))) + .5)) * k;
        top = q.top; bot = document.getElementById('os').getBoundingClientRect().bottom;
      }
      px(V, { left: vx, top, height: bot - top });
    }
    const v = value(s.t, y);
    if (!v) { T.hidden = true; return }
    T.textContent = v; T.hidden = false;
    const w = T.offsetWidth, vw = document.documentElement.clientWidth;
    px(T, { left: Math.min(s.x2 + 2, vw - w - 2), top: y });
  }
  document.addEventListener('pointermove', move, { passive: true }); document.addEventListener('pointerdown', move, { passive: true });
  document.addEventListener('pointerleave', hide); document.addEventListener('pointercancel', hide);
  document.addEventListener('pointerup', e => { if (e.pointerType === 'touch') hide() });
  addEventListener('scroll', hide, { capture: true, passive: true }); addEventListener('hashchange', hide); addEventListener('blur', hide);
})();
