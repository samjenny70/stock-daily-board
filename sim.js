/* 모의투자 화면의 뼈대: 메뉴, 저장, 차트. 화면별 코드는 sim-quiz.js, sim-flow.js, sim-trade.js, sim-learn.js
   보드가 부르는 약속: Sim.open(root, ctx), Sim.summary(), Sim.trade(코드) */
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const neg = t => t.replace(/^-(?=\d)/, '−'), nf = x => neg((Math.round(x) || 0).toLocaleString('ko-KR')), won = x => x == null || !isFinite(x) ? '-' : nf(x) + '원'; // 음수 기호는 −, 값이 없으면 -
  const pc = (x, n = 1) => x == null || !isFinite(x) ? '-' : (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toFixed(n) + '%';
  const cls = x => x > 0 ? 'up' : x < 0 ? 'dn' : 'fl', pcs = (x, n) => `<span class="num ${cls(x)}">${pc(x, n)}</span>`;
  const ymd = x => { x = String(x).replace(/-/g, ''); return `${x.slice(0, 4)}.${x.slice(4, 6)}.${x.slice(6, 8)}`; };
  const kd = x => { x = String(x).replace(/-/g, ''); return `${+x.slice(0, 4)}년 ${+x.slice(4, 6)}월 ${+x.slice(6, 8)}일`; };
  const md = x => { x = String(x).replace(/-/g, ''); return `${+x.slice(4, 6)}/${+x.slice(6, 8)}`; };
  const link = (n, u) => /^https:\/\//.test(u || '') ? `<a class="src" href="${esc(u)}" target="_blank" rel="noopener">${esc(n)}</a>` : esc(n);
  const srcs = L => L?.length ? `<div class="srcs">출처 ${L.map(x => link(x.n, x.u)).join(' ')}</div>` : '';
  const seg = (act, L, v) => `<div class="sm-seg" role="group">${L.map(([k, n]) => `<button data-act="${act}" data-v="${esc(k)}" aria-pressed="${k === v}">${esc(n)}</button>`).join('')}</div>`;
  const term = t => `<button class="sm-t" data-act="term" data-v="${esc(t)}">${esc(t)}</button>`;
  const ls = { get(k, d) { try { return JSON.parse(localStorage.getItem('sim-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('sim-' + k, JSON.stringify(v)); } catch {} } };
  const cache = {};
  const json = u => cache[u] ??= fetch(u).then(r => { if (!r.ok) throw Error(r.status); return r.json(); }).catch(e => { delete cache[u]; throw e; });

  /* ---------- 저장: 보드 db가 있으면 db, 없으면 이 브라우저 ---------- */
  const Store = {
    db: null, ready: false, a: new Map(), subs: new Set(), local: true,
    async start() {
      for (const [k, v] of Object.entries(ls.get('a', {}))) this.a.set(k, v);
      for (let i = 0; i < 40 && !(this.db = ctx.db?.()) && window.claude; i++) await new Promise(r => setTimeout(r, 250));
      if (this.db) {
        this.local = false;
        this.db.collection('sim/learn/a').onSnapshot(q => {
          if (q.metadata?.fromCache && !q.docs.length) return;
          const M = new Map(q.docs.map(s => [s.id, s.data()])); for (const [k, v] of this.a) if (!M.has(k) && v.wait) M.set(k, v);
          this.a = M; this.ready = true; this.emit();
        }, () => { this.err = true; this.emit(); });
      } else this.ready = true;
      this.emit();
    },
    emit() { for (const f of this.subs) f(); },
    async put(id, doc) {
      this.a.set(id, { ...doc, wait: 1 }); ls.set('a', Object.fromEntries(this.a));
      if (!this.db) return true;
      try { await this.db.doc('sim/learn/a/' + id).set(doc); this.a.set(id, doc); return true; } catch { toast('저장하지 못했어요. 이 브라우저에는 남아 있어요.'); return false; }
    },
  };
  let tt; const toast = t => { const e = $('#smToast', root) || root.appendChild(Object.assign(document.createElement('div'), { id: 'smToast' })); e.setAttribute('role', 'status'); e.style.cssText = 'position:fixed;left:50%;bottom:28px;transform:translateX(-50%);background:var(--ink);color:var(--bg);padding:11px 18px;border-radius:12px;font-size:15px;z-index:60;max-width:90vw'; e.textContent = t; clearTimeout(tt); tt = setTimeout(() => e.remove(), 3200); };

  /* ---------- 지표 (파이썬 쪽 계산과 같은 식) ---------- */
  const sma = (a, n) => { let s = 0; return a.map((v, i) => { s += v; if (i >= n) s -= a[i - n]; return i < n - 1 ? null : s / n; }); };
  const ewm = (a, k) => { let p = null; return a.map(v => p = p == null ? v : v * k + p * (1 - k)); };
  const rsi = (a, n = 14) => { let g = null, l = null; return a.map((v, i) => { if (!i) return null; const d = v - a[i - 1], u = Math.max(d, 0), w = Math.max(-d, 0); g = g == null ? u : (g * (n - 1) + u) / n; l = l == null ? w : (l * (n - 1) + w) / n; return i < n ? null : l ? 100 - 100 / (1 + g / l) : 100; }); };
  const macd = a => { const x = ewm(a, 2 / 13), y = ewm(a, 2 / 27), m = a.map((_, i) => x[i] - y[i]); return { m, s: ewm(m, 2 / 10) }; };
  const sdv = (a, n) => { const m = sma(a, n); return a.map((_, i) => { if (m[i] == null) return null; let s = 0; for (let j = i - n + 1; j <= i; j++) s += (a[j] - m[i]) ** 2; return Math.sqrt(s / n); }); };
  function signals(B, i) { // 기준 봉 i에서 켜진 신호 이름 (tools/case_build.py의 SIG와 같은 규칙)
    const c = B.c.slice(0, i + 1), m = {}, S = []; for (const n of [20, 60, 120]) m[n] = sma(c, n);
    const M = macd(c), r = rsi(c)[i], sd = sdv(c, 20)[i], av = B.v.slice(i - 20, i).reduce((a, b) => a + b, 0) / 20, vr = B.v[i] / av, ch = c[i] / c[i - 1] - 1, gc = (a, b) => a[i] > b[i] && a[i - 5] <= b[i - 5];
    const w = c.slice(Math.max(0, i - 240), i), hi = Math.max(...w), lo = Math.min(...w), body = Math.abs(c[i] - B.o[i]), rg = B.h[i] - B.l[i], dis = (c[i] / m[60][i] - 1) * 100;
    const t = [['정배열', m[20][i] > m[60][i] && m[60][i] > m[120][i] && c[i] > m[20][i]], ['역배열', m[20][i] < m[60][i] && m[60][i] < m[120][i] && c[i] < m[20][i]], ['골든크로스', gc(m[20], m[60])], ['데드크로스', gc(m[60], m[20])], ['과매수', r > 70], ['과매도', r < 30],
      ['볼린저 윗선 돌파', c[i] > m[20][i] + 2 * sd], ['볼린저 아랫선 이탈', c[i] < m[20][i] - 2 * sd], ['모멘텀 상향 교차', gc(M.m, M.s)], ['모멘텀 하향 교차', gc(M.s, M.m)], ['1년 신고가', w.length >= 200 && c[i] > hi], ['1년 신저가', w.length >= 200 && c[i] < lo],
      ['거래량 터진 급등', ch > .05 && vr > 3], ['거래량 터진 급락', ch < -.05 && vr > 3], ['60일선과 크게 벌어짐', dis > 30], ['긴 아래꼬리', Math.min(B.o[i], c[i]) - B.l[i] > 2.5 * body && rg / c[i] > .03 && B.h[i] - Math.max(B.o[i], c[i]) < body + .1 * rg]];
    for (const [n, on] of t) if (on) S.push(n);
    return { S, num: { rsi: Math.round(r), vr: +vr.toFixed(1), dis: +dis.toFixed(1), pos: hi > lo ? Math.round((c[i] - lo) / (hi - lo) * 100) : null, m1: +((c[i] / c[i - 21] - 1) * 100).toFixed(1), m3: +((c[i] / c[i - 63] - 1) * 100).toFixed(1) } };
  }
  function weekly(B, last) { // 일봉 → 주봉. 기준일을 넘는 날은 넣지 않는다
    const R = { dates: [], o: [], h: [], l: [], c: [], v: [], src: [] }; let k = null;
    for (let i = 0; i <= last; i++) {
      const s = String(B.dates[i]), t = Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8)), w = Math.floor((t / 864e5 + 3) / 7), j = R.c.length - 1;
      if (w !== k) { k = w; R.dates.push(B.dates[i]); R.o.push(B.o[i]); R.h.push(B.h[i]); R.l.push(B.l[i]); R.c.push(B.c[i]); R.v.push(B.v[i]); R.src.push(i); }
      else { R.h[j] = Math.max(R.h[j], B.h[i]); R.l[j] = Math.min(R.l[j], B.l[i]); R.c[j] = B.c[i]; R.v[j] += B.v[i]; R.src[j] = i; }
    }
    return R;
  }

  /* ---------- 차트 ---------- */
  const MC = { 5: '--ma5', 20: '--ma20', 60: '--ma60', 120: '--ma120', 12: '--ma5', 26: '--ma20' };
  const nice = (lo, hi, n = 4) => { const s = (hi - lo) / n, m = 10 ** Math.floor(Math.log10(s)), q = [1, 2, 2.5, 5, 10].find(x => x * m >= s) * m, r = []; for (let v = Math.ceil(lo / q) * q; v <= hi; v += q) r.push(v); return r; };
  const short = v => Math.abs(v) >= 1e6 ? nf(v / 1e4) + '만' : nf(v);
  /* s: {B:{dates,o,h,l,c,v}, last 보이는 마지막 봉, n 보이는 봉 수, cut 기준 봉, fut 빈칸 수, ma[], bb, sub, lines[{p,t,c}], ev[{i,n,dir}], pts[{i,p,t}], poly[[i,p]..], ticks[{i,t}], log} */
  const usd = v => v == null || !isFinite(v) ? '-' : neg(v.toLocaleString('ko-KR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })), money = (v, cur) => cur === 'USD' ? usd(v) + (usd(v) === '-' ? '' : '달러') : won(v);
  function candle(el, s) {
    const sh = v => s.cur === 'USD' ? usd(v) : short(v);
    const B = s.B, last = Math.min(s.last ?? B.c.length - 1, B.c.length - 1), i0 = Math.max(0, last - s.n + 1), W = Math.max(280, el.clientWidth), R = 62, T = 24, PH = s.h || (W < 560 ? 260 : 330), VH = 54, SH = s.sub ? 78 : 0, slots = last - i0 + 1 + (s.fut || 0), bw = (W - R) / slots, x = i => (i - i0 + .5) * bw;
    const H = T + PH + 10 + VH + (SH ? SH + 14 : 0) + 22; let lo = Infinity, hi = -Infinity;
    for (let i = i0; i <= last; i++) { lo = Math.min(lo, B.l[i]); hi = Math.max(hi, B.h[i]); }
    const mas = (s.ma || []).map(n => [n, sma(B.c, n)]); let bb = null;
    if (s.bb) { const m = sma(B.c, 20), d = sdv(B.c, 20); bb = [m.map((v, i) => v == null ? null : v + 2 * d[i]), m.map((v, i) => v == null ? null : v - 2 * d[i])]; for (let i = i0; i <= last; i++) if (bb[0][i] != null) { lo = Math.min(lo, bb[1][i]); hi = Math.max(hi, bb[0][i]); } }
    for (const L of s.lines || []) if (L.p > lo * .6 && L.p < hi * 1.6) { lo = Math.min(lo, L.p); hi = Math.max(hi, L.p); }
    const pad = (hi - lo) * .05 || hi * .02; lo = Math.max(lo - pad, lo * .9); hi += pad; const lg = s.log ?? hi / lo > 6, f = lg ? Math.log : v => v, a = f(lo), b = f(hi), y = p => T + PH - (f(p) - a) / (b - a) * PH;
    const path = (v, k0 = i0) => { let d = '', on = 0; for (let i = k0; i <= last; i++) { if (v[i] == null) { on = 0; continue; } d += (on ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v[i]).toFixed(1); on = 1; } return d; };
    let up = '', dn = '', uw = '', dw = '', uv = '', dv = '', vm = 1; for (let i = i0; i <= last; i++) vm = Math.max(vm, B.v?.[i] || 0);
    const cw = Math.max(1, Math.min(14, bw * .7)), v0 = T + PH + 10 + VH;
    for (let i = i0; i <= last; i++) {
      const X = x(i), g = B.c[i] >= B.o[i], t = y(Math.max(B.c[i], B.o[i])), z = Math.max(1, y(Math.min(B.c[i], B.o[i])) - t), r = `M${(X - cw / 2).toFixed(1)} ${t.toFixed(1)}h${cw.toFixed(1)}v${z.toFixed(1)}h-${cw.toFixed(1)}z`, w = `M${X.toFixed(1)} ${y(B.h[i]).toFixed(1)}V${y(B.l[i]).toFixed(1)}`;
      if (g) { up += r; uw += w; } else { dn += r; dw += w; }
      if (B.v) { const q = `M${(X - cw / 2).toFixed(1)} ${v0}h${cw.toFixed(1)}v-${((B.v[i] || 0) / vm * VH).toFixed(1)}h-${cw.toFixed(1)}z`; g ? uv += q : dv += q; }
    }
    let g = ''; const ty = lg ? [...Array(5)].map((_, k) => Math.exp(a + (b - a) * (k + .5) / 5)) : nice(lo, hi, 5);
    for (const v of ty) g += `<path d="M0 ${y(v).toFixed(1)}H${W - R}" stroke="var(--line)"/><text x="${W - R + 6}" y="${(y(v) + 4).toFixed(1)}">${sh(v)}</text>`;
    let px = -99; for (let i = i0; i <= last; i++) { const m = String(B.dates[i]).slice(0, 6), pm = i > i0 ? String(B.dates[i - 1]).slice(0, 6) : m, yr = m.slice(0, 4) !== pm.slice(0, 4), many = slots > 900 && !s.mon; if (m !== pm && (yr || !(many || s.mon)) && x(i) - px > (yr ? 34 : 46)) { px = x(i); g += `<path d="M${px.toFixed(1)} ${T}V${v0}" stroke="var(--line)" stroke-dasharray="${yr ? '' : '2 4'}"/><text x="${Math.max(px, yr ? 19 : 14).toFixed(1)}" y="${H - 5}" text-anchor="middle">${yr ? m.slice(0, 4) + '년' : +m.slice(4) + '월'}</text>`; } }
    if (s.cut != null) { const X = x(s.cut) + bw / 2; if (last > s.cut || s.fut) g += `<rect x="${X.toFixed(1)}" y="${T}" width="${Math.max(0, W - R - X).toFixed(1)}" height="${v0 - T}" fill="var(--soft)" opacity=".75"/>`; g += `<path d="M${X.toFixed(1)} ${T - 6}V${v0}" stroke="var(--ink)" stroke-width="1.5"/><text x="${(X - 5).toFixed(1)}" y="${T - 10}" text-anchor="end" style="fill:var(--ink)">어제까지</text>`; }
    let pz = s.cut != null ? x(s.cut) - 8 : -99; for (const k of s.ticks || []) { const X = x(k.i); if (X > W - R) continue; g += `<path d="M${X.toFixed(1)} ${T}V${v0}" stroke="var(--mut)" stroke-dasharray="3 4" opacity=".7"/>`; if (X - pz > 34) { g += `<text x="${X.toFixed(1)}" y="${T - 10}" text-anchor="middle">${esc(k.t)}</text>`; pz = X; } }
    g += `<path d="${uw}" stroke="var(--up)"/><path d="${dw}" stroke="var(--dn)"/><path d="${up}" fill="var(--up)"/><path d="${dn}" fill="var(--dn)"/><path d="${uv}" fill="var(--up)" opacity=".45"/><path d="${dv}" fill="var(--dn)" opacity=".45"/>`;
    if (bb) g += bb.map(v => `<path d="${path(v)}" fill="none" stroke="var(--mut)" stroke-dasharray="4 3"/>`).join('');
    for (const [n, v] of mas) g += `<path d="${path(v)}" fill="none" stroke="var(${MC[n] || '--ma5'})" stroke-width="1.8"/>`;
    if (s.poly?.length) g += `<path d="M${s.poly.map(([i, p]) => x(i).toFixed(1) + ' ' + y(p).toFixed(1)).join('L')}" fill="none" stroke="var(--pat)" stroke-width="2" opacity=".8"/>`;
    for (const p of s.pts || []) if (p.i >= i0 && p.i <= last) { const top = p.p >= B.c[Math.max(0, p.i - 3)], Y = y(p.p) + (top ? -14 : 22); g += `<circle cx="${x(p.i).toFixed(1)}" cy="${y(p.p).toFixed(1)}" r="4" fill="var(--card)" stroke="var(--pat)" stroke-width="2"/><text x="${x(p.i).toFixed(1)}" y="${Y.toFixed(1)}" text-anchor="middle" style="fill:var(--ink);font-size:15px;font-weight:700">${esc(p.t)}</text>`; }
    // 가로선 이름: 선 위에 적되, 바로 위 이름과 겹치면 자기 선 아래로 내려 띄운다
    const LN = (s.lines || []).filter(L => L.p >= lo && L.p <= hi).map(L => ({ L, y: y(L.p) })).sort((p, q) => p.y - q.y), LB = T + PH - 4; let ly = -99;
    for (const q of LN) { q.t = Math.max(T + 10, q.y - 5); if (q.t < ly + 17) q.t = Math.max(ly + 17, q.y + 15); ly = q.t; }
    ly = LB + 17; for (const q of [...LN].reverse()) { q.t = Math.min(q.t, ly - 17); ly = q.t; }
    for (const { L, y: Y } of LN) g += `<path d="M${(L.from != null ? x(L.from) : 0).toFixed(1)} ${Y.toFixed(1)}H${W - R}" stroke="${L.c || 'var(--ink)'}" stroke-width="1.5" stroke-dasharray="6 4"/>`;
    for (const { L, t } of LN) g += `<text x="${W - R - 4}" y="${t.toFixed(1)}" text-anchor="end" style="fill:var(--ink);font-weight:600;paint-order:stroke;stroke:var(--card);stroke-width:4px;stroke-linejoin:round">${esc(L.t)}</text>`;
    for (const e of s.ev || []) if (e.i >= i0 && e.i <= last) { const X = x(e.i), dnw = e.dir === 'dn', Y = dnw ? Math.min(T + PH - 12, y(B.l[e.i]) + 20) : Math.max(T + 12, y(B.h[e.i]) - 20), col = e.dir === 'buy' || e.dir === 'sell' ? 'var(--ink)' : dnw ? 'var(--dn)' : e.dir === 'up' ? 'var(--up)' : 'var(--mut)'; g += `<circle cx="${X.toFixed(1)}" cy="${Y.toFixed(1)}" r="11" fill="${col}" stroke="var(--card)" stroke-width="2"/><text x="${X.toFixed(1)}" y="${(Y + 4).toFixed(1)}" text-anchor="middle" style="fill:var(--card);font-weight:700">${esc(e.n)}</text>`; }
    if (SH) {
      const s0 = v0 + 14, k = s.sub === 'rsi' ? { v: [rsi(B.c)], lo: 0, hi: 100, g: [30, 70], n: '상대강도지수' } : (() => { const M = macd(B.c); let q = 1; for (let i = i0; i <= last; i++) q = Math.max(q, Math.abs(M.m[i]), Math.abs(M.s[i])); return { v: [M.m, M.s], lo: -q, hi: q, g: [0], n: '이동평균 수렴확산' }; })(), yy = v => s0 + SH - (v - k.lo) / (k.hi - k.lo) * SH;
      for (const v of k.g) g += `<path d="M0 ${yy(v).toFixed(1)}H${W - R}" stroke="var(--mut)" stroke-dasharray="3 4" opacity=".6"/><text x="${W - R + 6}" y="${(yy(v) + 4).toFixed(1)}">${v}</text>`;
      k.v.forEach((v, q) => { let d = ''; for (let i = i0; i <= last; i++) if (v[i] != null) d += (d ? 'L' : 'M') + x(i).toFixed(1) + ' ' + yy(v[i]).toFixed(1); g += `<path d="${d}" fill="none" stroke="var(${q ? '--ma5' : '--ma20'})" stroke-width="1.8"/>`; }); g += `<text x="4" y="${s0 + 12}">${k.n}</text>`;
    }
    el.classList.add('sm-ch'); el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(s.label || '주가 차트')}">${g}<path class="cx" stroke="var(--mut)" stroke-dasharray="2 3" d=""/></svg><div class="sm-tip" hidden></div>${mas.length || bb ? `<div class="sm-lg">${mas.map(([n]) => `<span><i style="background:var(${MC[n] || '--ma5'})"></i>${n}${s.mon ? '개월' : s.wk ? '주' : '일'} 평균</span>`).join('')}${bb ? '<span>점선: 볼린저 밴드</span>' : ''}</div>` : ''}`;
    const sv = $('svg', el), tip = $('.sm-tip', el), cx = $('.cx', el), mv = e => {
      const q = sv.getBoundingClientRect(), i = i0 + Math.floor((e.clientX - q.left) / q.width * W / bw); if (i < i0 || i > last) { tip.hidden = true; cx.setAttribute('d', ''); return; }
      const X = x(i), ch = i ? (B.c[i] / B.c[i - 1] - 1) * 100 : 0; cx.setAttribute('d', `M${X} ${T}V${v0}`); tip.hidden = false; tip.style.left = X < W / 2 ? 'auto' : '4px'; tip.style.right = X < W / 2 ? R + 'px' : 'auto';
      tip.innerHTML = `<b>${ymd(B.dates[i])}</b> ${pcs(ch)}<br>시작 ${sh(B.o[i])} · 높음 ${sh(B.h[i])}<br>낮음 ${sh(B.l[i])} · 끝 <b>${sh(B.c[i])}</b>${B.v ? `<br>거래량 ${short(B.v[i] || 0)}주` : ''}`;
    };
    sv.onpointermove = mv; sv.onpointerdown = mv; sv.onpointerleave = () => { tip.hidden = true; cx.setAttribute('d', ''); };
  }
  /* 선 차트: s {x:[날짜], S:[{n,v[],c}], cut, h, fmt, base} */
  function lines(el, s) {
    const W = Math.max(280, el.clientWidth), R = 62, T = 14, PH = s.h || 220, n = s.x.length, x = i => n < 2 ? (W - R) / 2 : 4 + i / (n - 1) * (W - R - 8); let lo = Infinity, hi = -Infinity;
    for (const q of s.S) for (const v of q.v) if (v != null) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    const p = (hi - lo) * .07 || Math.abs(hi) * .02 || 1; lo -= p; hi += p; const y = v => T + PH - (v - lo) / (hi - lo) * PH, fmt = s.fmt || short; let g = '';
    for (const v of nice(lo, hi, 4)) g += `<path d="M0 ${y(v).toFixed(1)}H${W - R}" stroke="var(--line)"/><text x="${W - R + 6}" y="${(y(v) + 4).toFixed(1)}">${fmt(v)}</text>`;
    if (s.base != null && s.base > lo && s.base < hi) g += `<path d="M0 ${y(s.base).toFixed(1)}H${W - R}" stroke="var(--mut)" stroke-dasharray="4 4"/>`;
    const st = Math.max(1, Math.floor((n - 1) / 4), Math.ceil((n - 1) * 48 / (W - R - 8))), tk = []; for (let i = 0; i < n; i += st) if (i === 0 || n - 1 - i > st * .5 || i === n - 1) tk.push(i);
    const ym = i => ymd(s.x[i]).slice(2, 7), xf = s.xf || (new Set(tk.map(ym)).size < tk.length ? md : null); // 짧은 기간은 연·월이 되풀이되므로 월/일로
    for (const i of tk) g += `<text x="${x(i).toFixed(1)}" y="${T + PH + 18}" text-anchor="${i ? 'middle' : 'start'}">${xf ? xf(s.x[i]) : ym(i)}</text>`;
    if (s.cut != null && s.cut < n - 1) g += `<rect x="${x(s.cut)}" y="${T}" width="${W - R - x(s.cut)}" height="${PH}" fill="var(--soft)" opacity=".75"/><path d="M${x(s.cut)} ${T}V${T + PH}" stroke="var(--ink)" stroke-width="1.5"/>`;
    for (const q of s.S) { let d = ''; q.v.forEach((v, i) => { if (v != null) d += (d ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1); }); g += `<path d="${d}" fill="none" stroke="${q.c}" stroke-width="2"/>`; }
    el.classList.add('sm-ch'); el.innerHTML = `<svg viewBox="0 0 ${W} ${T + PH + 24}" role="img" aria-label="${esc(s.label || '흐름 차트')}">${g}<path class="cx" stroke="var(--mut)" stroke-dasharray="2 3" d=""/></svg><div class="sm-tip" hidden></div>${s.S.length > 1 ? `<div class="sm-lg">${s.S.map(q => `<span><i style="background:${q.c}"></i>${esc(q.n)}</span>`).join('')}</div>` : ''}`;
    const sv = $('svg', el), tip = $('.sm-tip', el), cx = $('.cx', el), mv = e => { const q = sv.getBoundingClientRect(), X0 = (e.clientX - q.left) / q.width * W, i = Math.max(0, Math.min(n - 1, Math.round((X0 - 4) / (W - R - 8) * (n - 1)))), X = x(i); cx.setAttribute('d', `M${X} ${T}V${T + PH}`); tip.hidden = false; tip.style.left = X < W / 2 ? 'auto' : '4px'; tip.style.right = X < W / 2 ? R + 'px' : 'auto'; tip.innerHTML = `<b>${s.xf ? s.xf(s.x[i]) : ymd(s.x[i])}</b>` + s.S.map(z => `<br>${esc(z.n)} <b>${z.v[i] == null ? '-' : fmt(z.v[i])}</b>`).join(''); };
    sv.onpointermove = mv; sv.onpointerdown = mv; sv.onpointerleave = () => { tip.hidden = true; cx.setAttribute('d', ''); };
  }
  /* 0을 가운데 둔 막대. L: [{n, v, sub, u(비교 눈금)}] */
  const bars = (L, { max, fmt = v => pc(v), zero = true, act } = {}) => { const m = max || Math.max(...L.map(x => Math.abs(x.v)), ...L.map(x => Math.abs(x.u ?? 0)), 1); return L.map(x => { const w = Math.min(100, Math.abs(x.v) / m * 100) / (zero ? 2 : 1), u = x.u == null ? '' : `<u style="left:${zero ? 50 + x.u / m * 50 : x.u / m * 100}%"></u>`; return `<div class="sm-bar"><span>${act ? `<button class="sm-t" data-act="${act}" data-v="${esc(x.k ?? x.n)}">${esc(x.n)}</button>` : esc(x.n)}</span><span class="t"><i style="width:${w}%;left:${zero ? (x.v < 0 ? 50 - w : 50) : 0}%;background:${zero ? x.v < 0 ? 'var(--dn)' : 'var(--up)' : 'var(--nav)'}"></i>${u}</span><span class="r">${fmt(x.v)}</span></div>`; }).join(''); };
  const heat = (v, m) => { if (v == null) return 'background:var(--soft);color:var(--mut)'; const k = Math.min(1, Math.abs(v) / m), a = Math.round(8 + k * 72); return `background:color-mix(in srgb,var(${v < 0 ? '--dn' : '--up'}) ${Math.abs(v) < m * .02 ? 0 : a}%,var(--card));color:${k > .62 ? '#fff' : 'var(--ink)'}`; };

  /* ---------- 화면 틀 ---------- */
  const TABS = [['quiz', '문제 풀기'], ['flow', '주식 흐름 분석'], ['trade', '가상 매매'], ['learn', '배우기'], ['wiki', '주식 위키']];
  let root, ctx, cur = ls.get('tab', 'quiz'), booted = null; const V = {};
  const load = f => new Promise((ok, no) => { const s = document.createElement('script'); s.src = f; s.onload = ok; s.onerror = no; document.head.append(s); });
  const subsOn = () => { const o = ctx?.opt?.() || {}, L = Array.isArray(o.subs) && o.subs.length ? o.subs : null; return TABS.filter(([k]) => !L || L.includes(k)); };
  function go(t, arg) { cur = t; ls.set('tab', t); shell(); const b = document.createElement('div'); $('.sm-body', root).replaceChildren(b); b.innerHTML = '<div class="card"><p class="sm-mut">불러오고 있어요.</p></div>'; Promise.resolve(V[t]?.show(b, arg)).catch(e => { console.error(e); b.innerHTML = '<div class="card"><h2>자료를 불러오지 못했어요</h2><p>인터넷 연결을 확인하고 다시 열어 주세요.</p><button class="btn" data-act="tab" data-v="' + t + '">다시 열기</button></div>'; }); }
  function shell() {
    const L = subsOn(); if (!L.some(([k]) => k === cur)) cur = L[0]?.[0] || 'quiz';
    if (!$('.sm', root)) root.innerHTML = '<div class="sm"><div class="sm-top"></div><div class="sm-body"></div></div>';
    $('.sm-top', root).innerHTML = `<div class="sm-tabs" role="group" aria-label="모의투자 메뉴">${L.map(([k, n]) => `<button data-act="tab" data-v="${k}" aria-pressed="${k === cur}">${n}</button>`).join('')}</div><span class="sm-badge">가상 거래와 학습용이에요. 실제 주문은 나가지 않아요.</span>`;
  }
  const act = {};
  async function termBox(t) {
    let d = $('dialog.sm-dlg', root); if (!d) { d = document.createElement('dialog'); d.className = 'sm-dlg'; $('.sm', root).append(d); d.addEventListener('click', e => { if (e.target === d) d.close(); }); }
    d.innerHTML = '<p class="sm-mut">찾고 있어요.</p>'; if (!d.open) d.showModal();
    try { const w = await json('data/wiki.json'), x = V.wiki.find(w, t); d.innerHTML = x ? V.wiki.card(w, x) + '<div class="sm-row" style="margin-top:16px"><button class="btn pri" data-act="dlgx">닫고 문제로 돌아가기</button><button class="btn" data-act="wikigo" data-v="' + esc(x.id) + '">위키에서 이어 보기</button></div>' : `<h2>${esc(t)}</h2><p>아직 위키에 없는 말이에요.</p><button class="btn pri" data-act="dlgx">닫기</button>`; }
    catch { d.innerHTML = '<h2>위키를 불러오지 못했어요</h2><button class="btn pri" data-act="dlgx">닫기</button>'; }
    d.scrollTop = 0;
  }
  Object.assign(act, { tab: v => go(v), term: v => { V.quiz?.opened?.('위키'); termBox(v); }, dlgx: () => $('dialog.sm-dlg', root)?.close(), wikigo: v => { $('dialog.sm-dlg', root)?.close(); go('wiki', v); } });
  let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (root?.offsetParent) V[cur]?.redraw?.(); }, 160); });
  async function open(el, c) {
    root = el; ctx = c;
    booted ??= (async () => {
      root.innerHTML = '<div class="card"><p class="sm-mut">모의투자를 여는 중이에요.</p></div>';
      await load('sim-core.js'); await load('sim-view.js'); await load('sim-hist.js'); await load('sim-order.js'); await load('sim-coach.js'); await Promise.all(['sim-quiz.js', 'sim-flow.js', 'sim-trade.js', 'sim-learn.js'].map(load)); root.innerHTML = '';
      root.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && root.contains(b) && !b.disabled) act[b.dataset.act]?.(b.dataset.v, b, e); });
      Store.start();
    })();
    try { await booted; } catch { booted = null; root.innerHTML = '<div class="card"><h2>모의투자를 열지 못했어요</h2><p class="sub" style="margin:0">화면을 새로고침해 주세요.</p></div>'; return; }
    if (pend) { const p = pend; pend = null; go('trade', p); } else if (!$('.sm', root)) go(cur);
  }
  let pend = null;
  window.SimUI = { caseOf: id => json(`data/case_p/${Math.ceil(+id / 10)}.json`).then(j => j[id]), $, $$, esc, won, money, nf, pc, pcs, cls, ymd, kd, md, link, srcs, seg, term, ls, json, Store, toast, sma, rsi, macd, sdv, signals, weekly, candle, lines, bars, heat, V, act, go, short, get ctx() { return ctx; }, get root() { return root; } };
  window.Sim = { open, summary: async () => V.trade?.summary?.() ?? null, trade: code => { pend = code; if (booted && root?.offsetParent) { pend = null; go('trade', code); } } };
})();
