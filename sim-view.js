/* 세 입장으로 보기: 낙관 · 중립 · 비관. 계산 자료는 tools/view_build.py(data/view.json, data/view_q.json) */
(() => {
  const U = SimUI, { $, $$, esc, pc, pcs, ymd, term, link, seg, json, act, V } = U;
  const HZ = [1, 3, 7, 21, 63, 126], HN = ['1일', '3일', '7일', '1개월', '3개월', '6개월'], K = ['bull', 'mid', 'bear'], N = ['낙관', '중립', '비관'], COL = ['var(--up)', 'var(--mut)', 'var(--dn)'];
  const sgn = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1) + '%', cl = (y, b) => y > b ? 0 : y < -b ? 2 : 1, dot = k => `<i class="sm-dot" style="background:${COL[k]}"></i>`;

  /* 지금과 비슷했던 때 200번 찾기 (tools/view_build.py의 near와 같은 식) */
  let T = null;
  async function table() { if (T) return T; const j = await json('data/view.json'), b = atob(j.b), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return T = { ...j, a: new Int16Array(u.buffer) }; }
  const r1 = v => Math.round(v * 10) / 10, q = (a, p) => { const k = (a.length - 1) * p, i = Math.floor(k); return a[i] + (a[Math.min(a.length - 1, i + 1)] - a[i]) * (k - i); };
  function feat(B, i, ix) {
    const p = B.c.slice(Math.max(0, i - 240), i + 1), n = p.length, v = B.v.slice(i - 59, i + 1), lo = Math.min(...p), hi = Math.max(...p), c = p[n - 1], av = a => a.reduce((x, y) => x + y, 0) / a.length, r = p.slice(-20).map((x, k) => x / p[n - 21 + k] - 1), m = av(r);
    return [100 * (c / p[n - 22] - 1), 100 * (c / p[n - 64] - 1), 100 * (c / av(p.slice(-60)) - 1), hi > lo ? 100 * (c - lo) / (hi - lo) : 50, 100 * Math.log((av(v.slice(-5)) + 1) / (av(v) + 1)), 100 * Math.sqrt(av(r.map(x => (x - m) ** 2))), ix].map(r1);
  }
  function near(t, x, code) {
    const w = t.w, n = t.n, d = [], me = t.codes.indexOf(code), cut = t.days.length - 1, cp = v => Math.max(-4, Math.min(4, v));
    for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < 7; k++) s += Math.abs(cp(t.a[i * w + k] / 10 / t.sc[k]) - cp(x[k] / t.sc[k])) ** 1.5; d.push([s, i]); }
    d.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const cs = {}, ct = {}, out = [];
    for (const [, i] of d) { const s = t.a[i * w + 13], e = t.a[i * w + 14]; if (s === me && Math.abs(e - cut) < 130 || (cs[s] || 0) >= t.ps || (ct[e] || 0) >= t.pd) continue; cs[s] = (cs[s] || 0) + 1; ct[e] = (ct[e] || 0) + 1; out.push(i); if (out.length === t.k) break; }
    return out;
  }
  async function today(B, i, code, mkt) {
    const t = await table(), M = mkt === 'KOSPI' ? 'KOSPI' : 'KOSDAQ', di = t.days.indexOf(B.dates[i]); let ix = t.ix[M].at(-1);
    if (di >= 0) ix = t.ix[M][di]; else try { const h = (await json('data/charts.json'))[M].candles, cc = h.map(r => r.c), k = h.map(r => r.d).lastIndexOf(U.md(B.dates[i])); if (k >= 119) ix = 100 * (cc[k] / (cc.slice(k - 119, k + 1).reduce((a, b) => a + b, 0) / 120) - 1); } catch {}
    const x = feat(B, i, ix); if (x.some(v => !isFinite(v))) return null; const n = near(t, x, code), y = (r, h) => t.a[r * t.w + 7 + h] / 10, b = Math.max(5, x[5] * Math.sqrt(63) * .5), sh = [0, 0, 0], s0 = [0, 0, 0]; for (const r of n) sh[cl(y(r, 4), b)]++; for (let r = 0; r < t.n; r++) s0[cl(y(r, 4), b)]++;
    const ex = []; for (let k = 0; k < 3; k++) { const seen = new Set(); for (const r of n) { const s = t.a[r * t.w + 13]; if (cl(y(r, 4), b) === k && !seen.has(s) && seen.size < 2) { seen.add(s); ex.push([k, t.names[s], t.days[t.a[r * t.w + 14]], y(r, 4)]); } } }
    return { n: n.length, b: r1(b), q: HZ.map((_, h) => { const a = n.map(r => y(r, h)).sort((p, z) => p - z); return [.1, .25, .5, .75, .9].map(p => r1(q(a, p))); }), up: HZ.map((_, h) => Math.round(100 * n.filter(r => y(r, h) > 0).length / n.length)), sh: sh.map(v => Math.round(100 * v / n.length)), s0: s0.map(v => Math.round(100 * v / t.n)), ex, f: x };
  }

  /* 부채꼴 그래프: 지난 값 pre(%), 앞날 폭 v.q, 실제 값 act(%) */
  function fan(el, v, { pre, real, sel, label }) {
    const W = Math.max(280, el.clientWidth), R = 92, TT = 26, PH = W < 560 ? 250 : 290, P0 = pre.length - 1, n = P0 + 126, x = i => 4 + i / n * (W - R - 8), HX = [0, ...HZ]; let lo = Math.min(...pre, ...v.q.map(r => r[0]), 0), hi = Math.max(...pre, ...v.q.map(r => r[4]), 0); if (real) { lo = Math.min(lo, ...real); hi = Math.max(hi, ...real); }
    const pd = (hi - lo) * .05; lo -= pd; hi += pd; const y = a => TT + PH - (a - lo) / (hi - lo) * PH, pt = (h, k) => `${x(P0 + HX[h]).toFixed(1)} ${y(h ? v.q[h - 1][k] : 0).toFixed(1)}`, line = k => 'M' + HX.map((_, h) => pt(h, k)).join('L'), area = (a, b) => 'M' + HX.map((_, h) => pt(h, a)).join('L') + 'L' + HX.map((_, h) => pt(6 - h, b)).join('L') + 'z';
    let g = '', lab = ''; const st = [5, 10, 20, 25, 50, 100, 200, 500].find(s => (hi - lo) / s <= 5) || 1000; for (let a = Math.ceil(lo / st) * st; a <= hi; a += st) g += `<path d="M0 ${y(a).toFixed(1)}H${W - R}" stroke="${a ? 'var(--line)' : 'var(--mut)'}"/>`, lab += `<text x="4" y="${(y(a) - 4).toFixed(1)}" style="paint-order:stroke;stroke:var(--card);stroke-width:5px;stroke-linejoin:round">${a > 0 ? '+' : a < 0 ? '−' : ''}${Math.abs(a)}%</text>`;
    g += `<path d="${area(0, 4)}" fill="var(--nav)" opacity=".10"/><path d="${area(1, 3)}" fill="var(--nav)" opacity=".18"/>`; [3, 2, 1].forEach((k, s) => { g += `<path d="${line(k)}" fill="none" stroke="${COL[s]}" stroke-width="${sel === s ? 3.5 : 2}" stroke-dasharray="${s === 1 ? '6 4' : ''}"/>`; });
    let px = x(P0); [3, 4, 5].forEach(h => { const X = x(P0 + HZ[h]); g += `<path d="M${X.toFixed(1)} ${TT}V${TT + PH}" stroke="var(--mut)" stroke-dasharray="3 4" opacity=".6"/>`; if (X - px > 38) { g += `<text x="${X.toFixed(1)}" y="${TT + PH + 18}" text-anchor="middle">${HN[h]} 뒤</text>`; px = X; } });
    g += `<path d="M${pre.map((a, i) => x(i).toFixed(1) + ' ' + y(a).toFixed(1)).join('L')}" fill="none" stroke="var(--ink)" stroke-width="2"/><path d="M${x(P0).toFixed(1)} ${TT - 6}V${TT + PH}" stroke="var(--ink)" stroke-width="1.5"/><text x="${(x(P0) - 5).toFixed(1)}" y="${TT - 10}" text-anchor="end" style="fill:var(--ink)">어제까지</text>`;
    if (real) g += `<path d="M${[0, ...real].map((a, i) => x(P0 + i).toFixed(1) + ' ' + y(a).toFixed(1)).join('L')}" fill="none" stroke="var(--card)" stroke-width="5"/><path d="M${[0, ...real].map((a, i) => x(P0 + i).toFixed(1) + ' ' + y(a).toFixed(1)).join('L')}" fill="none" stroke="var(--ink)" stroke-width="2.5"/>`;
    const E = [3, 2, 1].map((k, s) => ({ s, y: y(v.q[5][k]) + 4, t: `${N[s]} ${sgn(v.q[5][k])}` })); for (let i = 1; i < 3; i++) if (E[i].y - E[i - 1].y < 17) E[i].y = E[i - 1].y + 17; const ov = E[2].y - (TT + PH); if (ov > 0) E.forEach(e => e.y -= ov); for (const e of E) g += `<circle cx="${W - R + 5}" cy="${(e.y - 4).toFixed(1)}" r="4" fill="${COL[e.s]}"/><text x="${W - R + 13}" y="${e.y.toFixed(1)}" style="fill:var(--ink);font-weight:${sel === e.s ? 700 : 500}">${e.t}</text>`;
    el.classList.add('sm-ch'); el.innerHTML = `<svg viewBox="0 0 ${W} ${TT + PH + 26}" role="img" aria-label="${esc(label || '앞날의 폭')}">${g}${lab}<path class="cx" stroke="var(--mut)" stroke-dasharray="2 3" d=""/></svg><div class="sm-tip" hidden></div>`;
    const sv = $('svg', el), tip = $('.sm-tip', el), cx = $('.cx', el), mv = e => { const b = sv.getBoundingClientRect(), i = Math.max(0, Math.min(n, Math.round(((e.clientX - b.left) / b.width * W - 4) / (W - R - 8) * n))), X = x(i); cx.setAttribute('d', `M${X} ${TT}V${TT + PH}`); tip.hidden = false; tip.style.left = X < W / 2 ? 'auto' : '4px'; tip.style.right = X < W / 2 ? '4px' : 'auto';
      if (i <= P0) tip.innerHTML = `<b>${P0 - i ? P0 - i + '거래일 전' : '어제'}</b><br>어제보다 ${pcs(pre[i])}`; else { const h = HZ.reduce((a, z, k) => Math.abs(z - (i - P0)) < Math.abs(HZ[a] - (i - P0)) ? k : a, 0), r = v.q[h], z = real?.[Math.min(real.length, HZ[h]) - 1]; tip.innerHTML = `<b>${HN[h]} 뒤</b><br>낙관 ${pcs(r[3])}<br>가운데 ${pcs(r[2])}<br>비관 ${pcs(r[1])}<br>오른 비율 ${v.up[h]}%${real ? `<br><b>실제 ${pcs(z)}</b>` : ''}`; } };
    sv.onpointermove = mv; sv.onpointerdown = mv; sv.onpointerleave = () => { tip.hidden = true; cx.setAttribute('d', ''); };
  }
  const stack = (L, h) => `<div class="sm-stk" style="height:${h || 26}px">${L.map((v, k) => v ? `<span style="flex:${v};background:${k === 1 ? 'light-dark(#6b7280,#8b93a1)' : COL[k]}">${v >= 14 ? v + '%' : ''}</span>` : '').join('')}</div>`;

  /* 같은 숫자를 두 쪽에서 읽기 */
  function reads(f) {
    const [m1, m3, dis, pos, , vol, ix] = f, L = [];
    L.push([`최근 3개월 ${sgn(m3)}`, m3 > 0 ? '사려는 힘이 석 달째 이어졌다' : '나쁜 소식이 값에 꽤 담겼다', m3 > 0 ? '좋은 소식이 값에 꽤 담겼다' : '팔려는 힘이 석 달째 이어졌다']);
    L.push([`60일 평균보다 ${sgn(dis)}`, dis > 0 ? '최근 석 달에 산 사람 대부분이 이익이라 급히 팔 이유가 적다' : '평균으로 돌아가려는 힘이 위로 작용한다', dis > 0 ? '평균으로 돌아가려는 힘이 아래로 작용한다' : '최근 석 달에 산 사람 대부분이 손실이라 오르면 본전 매물이 나온다']);
    L.push([`1년 범위의 ${Math.round(pos)}% 자리`, pos > 60 ? '위에 물린 사람이 적다' : '크게 오를 자리가 남았다', pos > 60 ? '떨어질 자리가 많이 남았다' : '위에 물린 사람이 많다']);
    L.push([`시장 지수가 120일 평균보다 ${sgn(ix)}`, ix > 0 ? '시장이 등을 밀어 준다' : '시장이 돌아서면 함께 되돌릴 수 있다', ix > 0 ? '시장이 식으면 함께 내려온다' : '시장이 발목을 잡는다']);
    return `<div class="scroll"><table class="sm-tb sm-rd"><thead><tr><th>같은 숫자</th><th>${dot(0)}낙관은 이렇게 읽어요</th><th>${dot(2)}비관은 이렇게 읽어요</th></tr></thead><tbody>${L.map(r => `<tr>${r.map((c, i) => `<td>${i ? '' : '<b>'}${c}${i ? '' : '</b>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="sm-mut">중립은 어느 쪽 말이 맞는지 정하지 않고, 하루에 보통 ${vol.toFixed(1)}%씩 흔들리는 주식이라는 점부터 봐요. 이보다 작은 움직임은 뜻이 없을 수 있어요.</p>`;
  }
  const evs = L => L?.length ? `<ul class="sm-ev">${L.map(e => `<li>${esc(e.text)}<div class="m"><span>${ymd(e.d)}</span>${e.sure === '해석' ? '<span class="sm-tag">날짜를 맞춰 본 해석</span>' : ''}${link(e.src, e.url)}</div></li>`).join('')}</ul>` : '';
  const say = (o, k) => { const x = o.view?.[K[k]]; return typeof x === 'string' ? `<p class="sm-lead">${esc(x)}</p>` : x?.srcs ? `<p class="sm-lead">${esc(x.t)}</p>${x.watch.length ? `<p><b>확인할 것</b> ${esc(x.watch.join(', '))}</p>` : ''}<div class="srcs">${esc(String(x.asof).slice(0, 10).replace(/-/g, '.'))} 딥서치 · 출처 ${x.srcs.map(s => link(s.name, s.url)).join(' ')}</div>` : x ? `<p class="sm-lead">${esc(x.t)}</p>${evs(x.ev) || '<p class="sm-mut">이 입장에 맞는 기사는 찾지 못했어요. 차트와 숫자로만 읽은 거예요.</p>'}<p><b>이 말이 맞으려면</b> ${esc(x.need)}</p>` : ''; };
  function body(o) {
    const v = o.v, k = o.sel, sg = (o.sig || []).filter(s => k === 0 ? s.lean > 0 : k === 2 ? s.lean < 0 : 0), ex = v?.ex.filter(e => e[0] === k) || [];
    return `${say(o, k)}${k !== 1 && o.sig ? sg.length ? `<p><b>${N[k]} 쪽 차트 신호</b> ${sg.map(s => `${esc(s.n)} ${s.r[3][1]}%`).join(', ')} <span class="sm-mut">(국내 종목에서 이 신호 뒤 1개월에 오른 비율, 아무 날이나 50%쯤)</span> ${[...new Set(sg.map(s => s.term))].map(term).join(' ')}</p>` : `<p class="sm-mut">이날 ${N[k]} 쪽 차트 신호는 켜지지 않았어요.</p>` : ''}${v ? `<p>${o.kind === 'ix' ? '같은 상태였던 날' : '비슷했던 때'} 가운데 3개월 뒤 <b>${N[k]}대로 된 것은 ${v.sh[k]}%</b>예요(${k === 0 ? `+${v.b}%보다 더 오름` : k === 2 ? `−${v.b}%보다 더 내림` : `±${v.b}% 안`}). ${ex.length ? `예: ${ex.map(e => `${esc(e[1])} ${ymd(e[2])} ${pcs(e[3])}`).join(', ')}.` : '그런 예가 없었어요.'}</p>` : ''}`;
  }
  /* o {v, view, sig, sel, pick, pre, real, kind, noPick, key} */
  function card(o) {
    const v = o.v, ts = Vt; o.sel ??= 0;
    return `<div class="card sm-v3"><h2>세 입장으로 보기</h2><p>${o.kind === 'ix' ? '같은 차트도 보는 쪽에 따라 다르게 읽혀요. 이 지수가 지금과 같은 상태였던 날들의 실제 결과를 근거로 나눴어요.' : v ? '같은 차트도 보는 쪽에 따라 다르게 읽혀요. 과거에 이 차트와 가장 비슷했던 때의 실제 결과를 근거로 나눴어요.' : '같은 일도 보는 쪽에 따라 다르게 읽혀요. 그때 나온 소식과 숫자를 근거로 나눴어요.'}</p>
      ${v ? `<div class="sm-fan" id="smFan"></div><p class="sm-mut">세로는 어제 종가와 견준 값이에요. 진한 띠에 비슷했던 때의 절반이, 옅은 띠까지 80%가 들어가요. 낙관선 위로 간 것이 4분의 1, 비관선 아래로 간 것이 4분의 1이에요.${o.real ? ' 굵은 검은 선이 실제로 간 길이에요.' : ''}</p>
      <h3>3개월 뒤 어느 쪽이 많았나</h3><div class="sm-sh"><span>비슷했던 때</span>${stack(v.sh)}<span>아무 때나</span>${stack(v.s0, 22)}</div><p class="sm-lg">${N.map((n, k) => `<span>${dot(k)}${n} ${v.sh[k]}%</span>`).join('')}</p>` : `<p class="sm-mut">${o.kind === 'case' ? '비슷했던 때를 찾는 자료가 국내 종목뿐이라, 미국 문제에는 그 숫자를 넣지 않았어요. 생각하는 방법을 견줘 봐요.' : '주가 차트가 없는 문제라 숫자 대신 생각하는 방법을 견줘 봐요.'}</p>`}
      <div class="sm-3" role="group" aria-label="입장 고르기">${N.map((n, k) => `<button data-act="v3" data-v="${k}" aria-pressed="${k === o.sel}">${dot(k)}${n}</button>`).join('')}</div><div id="smV3b">${body(o)}</div>
      ${v?.f ? `<h3 style="margin-top:20px">같은 숫자, 다른 읽기</h3>${reads(v.f)}` : ''}
      ${o.noPick ? '' : `<h3 style="margin-top:20px">3개월 뒤, 나는 어느 쪽인가요?</h3><div class="sm-3">${N.map((n, k) => `<button data-act="v3p" data-v="${k}" aria-pressed="${k === o.pick}" ${o.done ? 'disabled' : ''}>${dot(k)}${n}</button>`).join('')}</div><p class="sm-mut" id="smV3m">${o.done && v?.real != null ? `실제로는 <b>${N[v.real]}</b>이었어요. ${o.pick == null ? '입장을 고르지 않았어요.' : o.pick === v.real ? '내 입장과 같아요.' : `내 입장은 ${N[o.pick]}이었어요.`}` : '점수에는 넣지 않고, 내가 어느 쪽으로 기우는지 내 실력에서 보여 줘요.'}</p>`}
      ${v ? `<details class="sm-dt"><summary>얼마나 믿을 수 있나</summary><p>${o.kind === 'ix' ? `이 지수가 120일 평균과 3개월 등락으로 볼 때 지금과 같은 상태였던 ${v.n}일을 셌어요. 이어진 날들을 한 덩어리로 보면 ${v.runs}번뿐이라 우연이 많이 섞여 있어요.` : `시가총액이 큰 350종목의 7년 기록에서 1개월·3개월 등락, 60일 평균과의 차이, 1년 범위 자리, 거래량, 흔들림, 시장 상태가 가장 비슷한 ${v.n}번을 골랐어요.${v.late ? ' 이 날짜 앞의 기록이 모자라 뒤의 기록도 함께 썼어요. 앞뒤 6개월은 뺐어요.' : o.kind === 'case' ? ' 그날 이전에 결과가 나온 기록만 썼어요.' : ''}`}</p>
        ${o.kind !== 'ix' && ts ? `<p>${ts.n.toLocaleString()}번 시험해 봤어요. 가장 많은 쪽을 골라 맞힌 비율은 ${ts.pick}%로, 비슷한 때를 찾지 않았을 때(${ts.pick0}%)와 ${ts.pick === ts.pick0 ? '같았어요' : '비슷했어요'}. <b>방향을 알려 주는 도구가 아니에요.</b> 움직이는 폭은 나았어요. 80%가 들어가야 할 옅은 띠에 실제로 ${Math.min(...ts.in80)}~${Math.max(...ts.in80)}%가 들어갔으니, 띠보다 조금 더 넓게 생각하세요.</p>` : ''}
        <div class="scroll"><table class="sm-tb"><thead><tr><th></th>${HN.map(h => `<th class="r">${h}</th>`).join('')}</tr></thead><tbody>${[['낙관선', 3], ['가운데', 2], ['비관선', 1]].map(([n, k]) => `<tr><td>${n}</td>${v.q.map(r => `<td class="r num">${pcs(r[k])}</td>`).join('')}</tr>`).join('')}<tr><td>오른 비율</td>${v.up.map(u => `<td class="r num">${u}%</td>`).join('')}</tr></tbody></table></div><p class="sm-mut">지금 상장된 종목만 세어 실제보다 조금 좋게 나와요. 배당과 비용은 넣지 않았어요.</p></details>` : ''}</div>`;
  }
  let O = null, Vt = null;
  const paint = () => { const el = $('#smFan', U.root); if (el && O?.v) fan(el, O.v, O); };
  act.v3 = v => { O.sel = +v; for (const b of $$('[data-act=v3]', U.root)) b.setAttribute('aria-pressed', b.dataset.v === v); $('#smV3b', U.root).innerHTML = body(O); paint(); O.onOpen?.(); };
  act.v3p = v => { O.pick = +v; O.onPick?.(+v); for (const b of $$('[data-act=v3p]', U.root)) b.setAttribute('aria-pressed', b.dataset.v === v); };
  const Q = () => json('data/view_q.json').then(j => { Vt = j.test; return j; });
  const rel = (c, a, b, z) => c.slice(Math.max(0, a), b + 1).map(v => (v / z - 1) * 100);

  /* ---------- 오늘 기준 전망 ---------- */
  const ID = { '국내 증시 전체': 'market', 코스닥: 'kosdaq', 반도체: 'semi', '2차전지': 'battery', 이차전지: 'battery', 자동차: 'auto', 조선: 'ship', 방위산업: 'defense', 전력기기: 'power', 바이오: 'bio', '인터넷과 게임': 'internet', '은행과 증권': 'bank', '화장품과 음식료': 'beauty', 로봇: 'robot' }; let cur = 'market';
  const kid = x => ID[x.n] || (x.id === 'market' || x.id === 'kosdaq' ? x.id : null);
  async function outlook(box, head) {
    const [j, o, C] = await Promise.all([Q(), json('data/outlook.json'), json('data/case.json')]), x = o.items.find(i => i.id === cur) || o.items[0], m = j.m[kid(x)]; cur = x.id;
    const rows = o.items.map(i => ({ i, m: j.m[kid(i)] })).filter(r => r.m?.v);
    box.innerHTML = head + `<div class="card"><h2>오늘 기준 전망: 세 입장으로 읽기</h2><p>${esc(o.asof.replace(/-/g, '.'))} 기준으로 조사한 내용이에요. 어느 쪽이 맞는지 정하지 않았어요. 세 입장의 근거를 모두 읽고, 무엇이 확인되면 생각을 바꿀지 미리 적어 두는 데 쓰세요. 사고팔라는 권유가 아니에요.</p>
      <h3>지금과 같은 상태였을 때, 3개월 뒤 결과</h3><div class="sm-ov">${rows.map(r => `<button data-act="ol" data-v="${esc(r.i.id)}" aria-pressed="${r.i.id === cur}"><span>${esc(r.i.n)}</span>${stack(r.m.v.sh, 22)}<small>${r.m.v.runs}번의 시기</small></button>`).join('')}</div><p class="sm-lg">${N.map((n, k) => `<span>${dot(k)}${n}</span>`).join('')}</p><p class="sm-mut">상태는 120일 평균보다 위인지 아래인지, 최근 3개월에 올랐는지 내렸는지로 나눴어요. 2019년 말부터의 기록이라 시기 수가 적은 곳은 참고만 하세요.${rows.some(r => r.m.n !== r.i.n) ? ' 업종은 이름이 가장 가까운 한 업종으로 계산했어요.' : ''}</p></div>
      <div class="card"><div class="sm-row" style="margin-bottom:14px">${o.items.map(i => `<button class="sm-chip" data-act="ol" data-v="${esc(i.id)}" aria-pressed="${i.id === cur}">${esc(i.n)}</button>`).join('')}</div><h2>${esc(x.n)}</h2><p class="sm-lead">${esc(x.now)}</p>${x.nowsrc?.length ? `<div class="srcs">출처 ${x.nowsrc.map(s => link(s.n, s.u)).join(' ')}</div>` : ''}
      <div class="sm-c3">${N.map((n, k) => { const z = x[K[k]]; return `<section><h3>${dot(k)}${n}</h3><p>${esc(z.t)}</p>${evs(z.ev)}<div class="sm-box"><p><b>이 말이 맞으려면</b><br>${esc(z.need)}</p></div></section>`; }).join('')}</div>${x.watch?.length ? `<h3>확인할 일정</h3><ul class="sm-l">${x.watch.map(w => `<li><b>${esc(w.d)}</b> ${esc(w.text)} ${link(w.src, w.url)}</li>`).join('')}</ul>` : ''}${x.note ? `<p class="sm-mut">찾지 못한 것: ${esc(x.note)}</p>` : ''}</div>
      ${m?.v ? card(O = { v: m.v, kind: 'ix', noPick: 1, sel: 0, pre: rel(m.line, m.line.length - 61, m.line.length - 1, m.line.at(-1)), label: `${m.n} 앞날의 폭` }).replace('세 입장으로 보기</h2>', `${esc(m.n)} 지수의 지난 기록으로 본 폭</h2>`) : (O = null, '')}`;
    const G = { us: [['SPX', 'S&P 500']], rate: [['USDKRW', '원·달러 환율'], ['US10Y', '미국 10년 국채 금리']] }[x.id]; if (G) { const ch = await json('data/charts.json'); for (const [k, n] of G) if (ch[k]?.candles?.length) { const d = document.createElement('div'), c = ch[k].candles; d.className = 'card'; d.innerHTML = `<h2>${n} 최근 흐름</h2><div></div><p class="sm-mut">${esc(ch[k].asof || '')} 기준. ${link(ch[k].src.name, ch[k].src.url)}</p>`; box.append(d); U.lines(d.children[1], { x: c.map(r => r.d), S: [{ n, v: c.map(r => r.c), c: 'var(--nav)' }], xf: v => v, fmt: v => v.toLocaleString('ko-KR', { maximumFractionDigits: k === 'US10Y' ? 2 : 0 }), label: n + ' 흐름' }); } }
    act.ol = v => { cur = v; const y = scrollY; outlook(box, head).then(() => scrollTo({ top: y })); }; paint();
  }
  window.SimView = { card, paint, set: o => O = o, get: () => O, Q, today, outlook, rel, near, table, feat, N };
})();
