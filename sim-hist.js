/* 원인 연표: 2022년부터 국내·미국 지수가 연·월·주마다 왜 움직였나 + 원인 맞히기 문제
   자료: data/hist.json(원인·출처, tools/hist_build.py), data/flow.json·flow_w.json(국내), data/flow_us.json(미국·해외) */
(() => {
  const U = SimUI, { $, esc, pc, pcs, kd, seg, link, ls, json, act, heat } = U;
  const pp = (x, n = 1) => x == null || !isFinite(x) ? '-' : (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toFixed(n) + '%p';
  const CAT = { rate: '금리·물가', eco: '경기·고용', earn: '기업 실적', tech: '기술·인공지능', war: '전쟁·외교 갈등', trade: '관세·무역', pol: '정치·정책', flow: '수급·환율', bank: '금융 불안', oil: '유가·원자재', etc: '그 밖' };
  let box, H, F, W, X, T = Object.assign({ m: 'k', u: 'y', yr: 2026, g: 's', v: 'pp', dir: '', cat: '', key: null }, ls.get('hist', {})); T.key = null;
  const UN = { y: '해', m: '달', w: '주' };
  async function load() { [H, F, W, X] = await Promise.all(['data/hist.json', 'data/flow.json', 'data/flow_w.json', 'data/flow_us.json'].map(json)); }
  /* 시장·단위별로 같은 모양으로 맞춘 표: {id[], e[끝날], a 큰 지수, b 둘째 지수, g{키:[…]}, n{키:이름}} */
  const memo = {};
  function tab(m, u) {
    if (memo[m + u]) return memo[m + u]; let D;
    const hid = (e, u) => u === 'y' ? Math.floor(e / 1e4) : u === 'm' ? Math.floor(e / 100) : e;
    if (m === 'k') { const S = u === 'w' ? W : F[u], e = S.e || S.l.map(y => y * 1e4 + 1231), ix = e.map((_, i) => i).filter(i => e[i] >= 20220103), pick = a => ix.map(i => a[i]); D = { e: pick(e), a: pick(S.k), b: pick(S.q), an: '코스피', bn: '코스닥', g: {}, n: {}, up: pick(S.up) }; for (const k in S.g) { D.g[k] = pick(S.g[k]); D.n[k] = F.g[k]?.n || k; } D.s = Object.keys(D.g).filter(k => k[0] === 'i'); D.t = Object.keys(D.g).filter(k => k[0] === 't'); }
    else { const S = X[u]; D = { e: S.e, a: S.r['^GSPC'], b: S.r['^IXIC'], an: 'S&P 500', bn: '나스닥', g: S.r, n: X.n, s: X.sec, t: X.thm, w: X.world, k: X.stk, i: X.idx }; }
    D.id = D.e.map(e => hid(e, u)); D.why = D.id.map(k => H[m][u]?.[k] || null); return memo[m + u] = D;
  }
  const name = (id, u) => u === 'y' ? id + '년' : u === 'm' ? `${Math.floor(id / 100)}년 ${id % 100}월` : `${kd(id)}에 끝난 주`, short = (id, u) => u === 'y' ? id + '년' : u === 'm' ? `${String(id).slice(2, 4)}.${+String(id).slice(4)}` : `${+String(id).slice(4, 6)}/${+String(id).slice(6)}`;
  const tags = w => (w?.c || []).map(k => `<span class="sm-tag">${CAT[k] || k}</span>`).join(' ');
  const src = w => w?.s?.length ? `<div class="srcs">출처 ${w.s.map(x => link(x[0], x[1])).join(' ')}</div>` : '';
  /* 세로 막대: 0을 가운데 두고 오름 빨강·내림 파랑. 누르면 그 기간을 고른다 */
  function cols(D, ix, sc, u) {
    const w = Math.max(300, Math.min(1100, (box.clientWidth || 700) - 40)), R = 46, Tp = 20, PH = 210, n = ix.length, V = ix.map(i => D.a[i] ?? 0); let hi = Math.max(0, ...V), lo = Math.min(0, ...V); const p = (hi - lo) * .12 || 1; if (hi) hi += p; if (lo) lo -= p;
    const y = v => Tp + (hi - v) / (hi - lo) * PH, st = (w - R) / n, bw = Math.max(2, Math.min(46, st - 2)); let g = '';
    const step = [1, 2, 5, 10, 20, 50].find(s => (hi - lo) / s <= 5) || 100; for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) g += `<path d="M0 ${y(v).toFixed(1)}H${w - R}" stroke="var(--line)" ${v ? '' : 'stroke-width="1.6"'}/><text x="${w - R + 6}" y="${(y(v) + 4).toFixed(1)}">${v}%</text>`;
    const every = Math.ceil(44 / st), lab = u === 'y' ? 1 : every, big = []; for (const [, j] of V.map((v, j) => [Math.abs(v), j]).sort((a, b) => b[0] - a[0])) if (big.length < (u === 'y' ? 9 : 5) && big.every(q => Math.abs(q - j) * st > 50 || (V[q] < 0) !== (V[j] < 0))) big.push(j);
    ix.forEach((i, j) => { const v = V[j], x = j * st + (st - bw) / 2, y0 = y(Math.max(v, 0)), h = Math.max(1.5, Math.abs(y(v) - y(0))); g += `<g data-act="hk" data-v="${D.id[i]}" style="cursor:pointer"><title>${esc(name(D.id[i], u))} ${D.an} ${pc(v)}</title><rect x="${(j * st).toFixed(1)}" y="${Tp}" width="${st.toFixed(1)}" height="${PH}" fill="${i === sc ? 'var(--soft)' : 'transparent'}"/><rect x="${x.toFixed(1)}" y="${y0.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="${Math.min(4, bw / 3)}" fill="var(${v < 0 ? '--dn' : '--up'})" ${i === sc ? '' : 'opacity=".78"'}/></g>`;
      if (j % lab === 0) g += `<text x="${Math.min(w - R - 14, Math.max(14, j * st + st / 2)).toFixed(1)}" y="${Tp + PH + 17}" text-anchor="middle">${short(D.id[i], u)}</text>`;
      if (big.includes(j)) g += `<text x="${Math.min(w - R - 18, Math.max(18, j * st + st / 2)).toFixed(1)}" y="${(v < 0 ? y(v) + 14 : y(v) - 5).toFixed(1)}" text-anchor="middle" style="fill:var(--ink);font-weight:600;paint-order:stroke;stroke:var(--card);stroke-width:3px;pointer-events:none">${pc(v)}</text>`; });
    return `<div class="sm-ch"><svg viewBox="0 0 ${w} ${Tp + PH + 26}" role="img" aria-label="${D.an} ${UN[u]}별 등락 막대그래프">${g}</svg></div>`;
  }
  const val = (D, k, i) => { const v = D.g[k]?.[i]; return v == null ? null : T.v === 'pp' ? v - D.a[i] : v; }, fv = v => T.v === 'pp' ? pp(v) : pc(v);
  function detail(D, sc) {
    const w = D.why[sc], id = D.id[sc], u = T.u, ev = T.m !== 'k' || u === 'y' ? [] : F.ev.filter(e => u === 'm' ? Math.floor(e.d / 100) === id : e.d <= id && e.d > (D.id[sc - 1] || 20211231)).sort((a, b) => a.d - b.d), gx = a => (a || []).slice(0, 2).map(z => `${esc(F.g[z[0]]?.n || z[0])} ${pc(z[1])}`).join(', '), L = D[T.g].map(k => ({ n: D.n[k], v: val(D, k, sc) })).filter(x => x.v != null).sort((a, b) => b.v - a.v), nb = L.filter(x => x.v > 0).length, top = L.slice(0, Math.min(8, Math.ceil(L.length / 2))), bot = L.slice(-Math.min(8, Math.floor(L.length / 2))).reverse(), mx = Math.max(...L.map(x => Math.abs(x.v)), 1);
    const th = T.m === 'k' && u === 'm' ? H.kg?.[id] : T.m === 'u' && u === 'm' ? H.ug?.[id] : null, st = T.m === 'k' ? u === 'y' ? F.sy[id] : u === 'm' ? F.sm[id] : null : null;
    const ST = T.m === 'u' ? D.k.map(k => ({ n: D.n[k], v: D.g[k][sc] })).filter(x => x.v != null).sort((a, b) => b.v - a.v) : null, sl = (h, A) => `<div><h3>${h}</h3>${A}</div>`;
    return `<div class="card" id="smHk"><div class="sm-row sp"><button class="btn" data-act="hmv" data-v="-1" ${sc ? '' : 'disabled'}>← 앞 ${UN[u]}</button><button class="btn" data-act="hmv" data-v="1" ${sc < D.id.length - 1 ? '' : 'disabled'}>다음 ${UN[u]} →</button></div>
      <h2 style="margin-top:12px">${name(id, u)}</h2><div class="sm-kpi"><div><span>${D.an}</span><b>${pcs(D.a[sc])}</b></div><div><span>${D.bn}</span><b>${pcs(D.b[sc])}</b></div>${T.m === 'k' ? `<div><span>오른 종목</span><b>${D.up[sc]}%</b></div>` : `<div><span>필라델피아 반도체</span><b>${pcs(D.g['^SOX'][sc])}</b></div>`}</div>
      <h3>왜 움직였나</h3>${w ? `<p class="sm-lead">${esc(w.t)}</p>${w.t2 ? `<p>가장 크게 움직인 주: ${esc(w.t2)}</p>` : ''}<div class="sm-row">${tags(w)}</div>${w.d ? '<p class="sm-mut">한 주를 정리한 기사가 없어 주 마지막 거래일 기사를 바탕으로 썼어요. 주 초의 일은 빠졌을 수 있어요.</p>' : ''}${src(w)}` : '<p>이 기간의 원인을 설명한 기사를 확인하지 못했어요.</p>'}</div>
      <div class="card"><h2>${name(id, u)}, 무엇이 오르고 내렸나</h2>${seg('hg', [['s', '업종'], ['t', '테마']], T.g)}${seg('hv', [['pp', '시장과의 차이(%p)'], ['pc', '등락률(%)']], T.v)}
      <p class="sm-mut">${T.v === 'pp' ? `${D.an} 등락률을 뺀 값이에요. ${D.an}${T.m === 'k' ? '가' : '이'} ${pc(D.a[sc])}일 때 어떤 업종이 +5%p라면 ${pc(D.a[sc] + 5)} 움직인 거예요. ` : ''}${L.length}개 가운데 ${nb}개가 ${T.v === 'pp' ? '시장보다 나았어요' : '올랐어요'}.</p>
      <div class="sm-two">${sl(T.v === 'pp' ? '시장보다 강했던 쪽' : '많이 오른 쪽', U.bars(top, { max: mx, fmt: fv }))}${sl(T.v === 'pp' ? '시장보다 약했던 쪽' : '많이 내린 쪽', U.bars(bot, { max: mx, fmt: fv }))}</div>
      ${th?.length ? `<h3 style="margin-top:18px">눈에 띈 업종·테마와 그때의 소식</h3><ul class="sm-l">${th.map(x => `<li><b>${esc(x.n)}</b> ${pcs(x.r)} <span class="sm-mut">(${pp(x.x)})</span>${x.t ? `<br>${esc(x.t)} ${x.s.map(z => link(z[0], z[1])).join(' ')}` : '<br><span class="sm-mut">가장 크게 움직인 날의 관련 기사를 찾지 못했어요.</span>'}</li>`).join('')}</ul><p class="sm-mut">그 달에 가장 크게 움직인 날 나온 관련 기사예요. 기사와 주가 움직임이 꼭 원인과 결과인 것은 아니에요.</p>` : ''}
      ${ev.length ? `<h3 style="margin-top:18px">그때의 큰 뉴스와 그날 움직인 업종</h3><ul class="sm-l">${ev.map(e => `<li><b>${kd(e.d)} ${esc(e.t)}</b><br>${esc(e.w)} ${e.src.map(z => link(z.n, z.u)).join(' ')}<br><span class="sm-mut">그날 코스피 ${pc(e.k)}, 강한 업종 ${gx(e.iu)}, 약한 업종 ${gx(e.idn)}</span></li>`).join('')}</ul>` : ''}
      ${st ? `<h3 style="margin-top:18px">종목</h3><div class="sm-two">${['up', 'dn'].map((k, j) => { const A = st[k] || []; return sl(j ? '많이 내린 종목' : '많이 오른 종목', U.bars(A.slice(0, 7).map(x => ({ n: x[1], v: x[2] })))); }).join('')}</div>` : ''}
      ${ST ? `<h3 style="margin-top:18px">큰 회사 ${ST.length}개 가운데</h3><div class="sm-two">${sl('많이 오른 종목', U.bars(ST.slice(0, 7)))}${sl('많이 내린 종목', U.bars(ST.slice(-7).reverse()))}</div><h3 style="margin-top:18px">다른 나라 지수</h3>${U.bars(D.w.map(k => ({ n: D.n[k], v: D.g[k][sc] })).filter(x => x.v != null))}` : ''}</div>`;
  }
  /* 원인 종류별 성적: 그 기간 지수와 바로 다음 기간 지수 */
  function stat(D) {
    const O = {}, n = D.a.length, base = D.a.slice(1).filter(v => v > 0).length / (n - 1) * 100;
    D.why.forEach((w, i) => (w?.c || []).slice(0, 2).forEach(c => { const o = O[c] ??= { up: 0, dn: 0, s: 0, nx: [], k: c }; D.a[i] > 0 ? o.up++ : o.dn++; o.s += D.a[i]; if (D.a[i + 1] != null) o.nx.push(D.a[i + 1]); }));
    return { L: Object.values(O).sort((a, b) => b.up + b.dn - a.up - a.dn), base };
  }
  function causes(D) {
    const { L, base } = stat(D); if (!L.length) return ''; const u = UN[T.u], mx = Math.max(...L.map(x => Math.max(x.up, x.dn)));
    return `<div class="card"><h2>무엇 때문에 오르고 내렸나 (2022년부터 전체)</h2><p class="sm-mut">${u}마다 가장 크게 다뤄진 원인을 두 개까지 셌어요. 누르면 아래 연표에서 그 원인만 보여요.</p>
      <div class="scroll"><table class="sm-tb"><thead><tr><th>원인</th><th class="r">내린 ${u}</th><th style="min-width:180px"></th><th>오른 ${u}</th><th class="r">그 ${u} 평균</th>${T.u === 'y' ? '' : `<th class="r">다음 ${u} 평균</th><th class="r">다음 ${u}에 오른 비율</th>`}</tr></thead><tbody>${L.map(x => { const nx = x.nx.length, a = x.nx.reduce((p, q) => p + q, 0) / nx, r = x.nx.filter(v => v > 0).length / nx * 100; return `<tr><td><button class="sm-t" data-act="hc" data-v="${x.k}">${CAT[x.k]}</button></td><td class="r num">${x.dn}</td><td><div class="sm-bar" style="grid-template-columns:1fr"><span class="t"><i style="right:50%;width:${x.dn / mx * 50}%;background:var(--dn)"></i><i style="left:50%;width:${x.up / mx * 50}%;background:var(--up)"></i></span></div></td><td class="num">${x.up}</td><td class="r">${pcs(x.s / (x.up + x.dn))}</td>${T.u === 'y' ? '' : `<td class="r">${nx ? pcs(a) : '-'}</td><td class="r num">${nx ? r.toFixed(0) + '%' : '-'}${nx < 15 ? ' <span class="sm-mut">(적음)</span>' : ''}</td>`}</tr>`; }).join('')}</tbody></table></div>
      ${T.u === 'y' ? '' : `<p class="sm-mut" style="margin-top:8px">아무 ${u}${T.u === 'm' ? '이나' : '나'} 골랐을 때 다음 ${u}에 오른 비율은 ${base.toFixed(0)}%예요. 이 값과 비슷하면 그 원인만으로는 다음 ${u}${T.u === 'm' ? '을' : '를'} 알 수 없다는 뜻이에요. '적음'은 15번보다 적게 나와서 우연일 수 있어요.</p>`}</div>`;
  }
  function table(D, ix) {
    const m = { y: [80, 60], m: [22, 16], w: [11, 8] }[T.u][T.v === 'pp' ? 1 : 0], ks = D[T.g].filter(k => ix.some(i => D.g[k][i] != null)), avg = k => ix.reduce((s, i) => s + (val(D, k, i) ?? 0), 0), R = ks.map(k => [k, avg(k)]).sort((a, b) => b[1] - a[1]), show = R.length > 60 && !T.all ? [...R.slice(0, 20), ...R.slice(-20)] : R;
    return `<div class="card"><h2>${T.u === 'y' ? '2022~2026년' : T.yr + '년'} ${T.g === 's' ? '업종' : '테마'}별 ${T.v === 'pp' ? '시장과의 차이(%p)' : '등락률(%)'}</h2>${seg('hg', [['s', '업종'], ['t', '테마']], T.g)}${seg('hv', [['pp', '시장과의 차이(%p)'], ['pc', '등락률(%)']], T.v)}
      <div class="sm-scr"><table class="sm-heat"><thead><tr><th>${T.g === 's' ? '업종' : '테마'}</th>${ix.map(i => `<th><button data-act="hk" data-v="${D.id[i]}">${short(D.id[i], T.u)}</button></th>`).join('')}</tr></thead><tbody><tr><td>${D.an}(%)</td>${ix.map(i => `<td style="${heat(D.a[i], m)}">${pc(D.a[i])}</td>`).join('')}</tr>${show.map(([k]) => `<tr><td title="${esc(D.n[k])}">${esc(D.n[k])}</td>${ix.map(i => { const v = val(D, k, i); return `<td style="${heat(v, m)}">${v == null ? '-' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1)}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>
      <p class="sm-mut" style="margin-top:8px">이 기간에 가장 강했던 것부터 줄 세웠어요. ${show.length < R.length ? `위쪽 20개와 아래쪽 20개만 보여요. <button class="sm-t" data-act="hall">${R.length}개 모두 보기</button>` : ''}</p></div>`;
  }
  function list(D, ix) {
    const L = ix.filter(i => (!T.dir || Math.sign(D.a[i]) === +T.dir) && (!T.cat || D.why[i]?.c?.includes(T.cat)));
    return `<div class="card"><h2>시간순 연표</h2>${seg('hd', [['', '전체'], ['1', '오른 때'], ['-1', '내린 때']], T.dir)}${T.cat ? `<div class="sm-row" style="margin-bottom:12px"><button class="sm-chip" data-act="hc" data-v="" aria-pressed="true">${CAT[T.cat]} ×</button></div>` : ''}
      <ol class="sm-tl">${L.map(i => { const w = D.why[i], v = D.a[i]; return `<li><span class="n ${v < 0 ? 'dn' : 'up'}">${v < 0 ? '▼' : '▲'}</span><div><button class="sm-t" data-act="hk" data-v="${D.id[i]}"><b>${T.u === 'w' ? short(D.id[i], 'w') + '에 끝난 주' : name(D.id[i], T.u)}</b></button> ${pcs(v)} <span class="sm-mut">${D.bn} ${pc(D.b[i])}</span><br>${w ? esc(w.t) : '<span class="sm-mut">원인 기사를 확인하지 못했어요.</span>'}<div class="m">${tags(w)}${(w?.s || []).map(x => link(x[0], x[1])).join(' ')}</div></div></li>`; }).join('') || '<li>조건에 맞는 때가 없어요.</li>'}</ol></div>`;
  }
  async function render(b, keep) {
    if (b) box = b; await load(); const D = tab(T.m, T.u); if (T.u !== 'y' && T.key != null) T.yr = +String(T.key).slice(0, 4);
    const ix = D.id.map((_, i) => i).filter(i => T.u === 'y' || +String(D.id[i]).slice(0, 4) === T.yr); let sc = D.id.indexOf(+T.key); if (sc < 0) sc = ix.at(-1);
    const all = D.why.filter(Boolean).length, sy = scrollY;
    box.innerHTML = (T.head?.() || '') + `<div class="card"><h2>왜 올랐고 왜 내렸나, 2022년부터 오늘까지</h2>${seg('hm', [['k', '국내 주식'], ['u', '미국·해외 주식']], T.m)}${seg('hu', [['y', '연도별'], ['m', '월별'], ['w', '주별']], T.u)}${T.u === 'y' ? '' : seg('hy', [2022, 2023, 2024, 2025, 2026].map(y => [String(y), y + '년']), String(T.yr))}
      ${cols(D, ix, sc, T.u)}<p class="sm-mut">${D.an} 등락률이에요. 막대를 누르면 그 ${UN[T.u]}의 원인과 업종을 보여 줘요. 원인을 확인한 ${UN[T.u]} ${all} / ${D.id.length}.</p></div>` + detail(D, sc) + table(D, ix) + causes(D) + list(D, ix) +
      `<div class="card"><p class="sm-mut">기준 ${esc(H.asof)}. ${T.m === 'k' ? '업종·테마는 지금 든 종목을 똑같은 돈으로 나눠 산 것으로 계산했어요. 상장폐지된 종목이 빠져 실제보다 조금 좋게 나와요. 시세는 네이버 증권.' : '업종·테마는 미국에 상장된 상장지수펀드의 값이에요. 배당은 뺀 가격이에요. 시세는 야후 파이낸스.'} 원인은 그때 나온 기사에서 확인해 우리말로 짧게 정리했어요. 여러 원인이 겹치는 일이 많고, 기사가 고른 이유가 전부는 아니에요. 매매 추천이 아니에요.</p></div>`;
    if (keep) scrollTo({ top: sy }); ls.set('hist', { m: T.m, u: T.u, yr: T.yr, g: T.g, v: T.v });
  }
  const go = o => { Object.assign(T, o); return render(null, true); };
  Object.assign(act, {
    hm: v => go({ m: v, key: null, cat: '' }), hu: v => go({ u: v, key: null, cat: '' }), hy: v => go({ yr: +v, key: null }), hg: v => go({ g: v, all: false }), hv: v => go({ v }), hd: v => go({ dir: v }), hall: () => go({ all: true }),
    hk: v => go({ key: +v }).then(() => $('#smHk', box)?.scrollIntoView({ block: 'start', behavior: 'smooth' })), hc: v => go({ cat: v }), hmv: v => { const D = tab(T.m, T.u), y = D.id.map((_, i) => i).filter(i => T.u === 'y' || +String(D.id[i]).slice(0, 4) === T.yr); let i = D.id.indexOf(+T.key); if (i < 0) i = y.at(-1); return go({ key: D.id[Math.max(0, Math.min(D.id.length - 1, i + +v))] }); },
  });

  /* ---------- 원인 맞히기: 달마다 한 문제, 시간순 ---------- */
  const seed = s => () => (s = (s * 16807) % 2147483647) / 2147483647, mix = (a, r) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  function make(m, id) {
    const D = tab(m, 'm'), i = D.id.indexOf(+id), w = D.why[i], r = seed(+id * (m === 'k' ? 7 : 13) + 11); if (i < 1 || !w) return null;
    const near = D.why.map((x, j) => [x, j]).filter(([x, j]) => x && j !== i && Math.sign(D.a[j]) === Math.sign(D.a[i]) && !x.c.includes(w.c[0]) && !w.c.includes(x.c[0])), o = []; for (const [x] of mix(near, r)) { if (o.length < 3 && !o.some(z => z.c[0] === x.c[0])) o.push(x); } for (const [x] of mix(near, r)) if (o.length < 3 && !o.includes(x)) o.push(x);
    const O = mix([w, ...o], r), G = D.s.map(k => [k, D.g[k][i]]).filter(x => x[1] != null).sort((a, b) => b[1] - a[1]), n = G.length, gs = mix([G[0], G[Math.floor(n * .45)], G[Math.floor(n * .7)], G[n - 1]], r);
    return { D, i, w, O, a: O.indexOf(w), gs, ga: gs.indexOf(G[0]), up: Math.sign(D.a[i]) };
  }
  const ids = m => tab(m, 'm').id.filter((_, i) => i && tab(m, 'm').why[i] && Math.abs(tab(m, 'm').a[i]) >= .05);
  let qb, qm = 'k', S = null;
  const back = '<button class="sm-t" data-act="hback">← 목록으로</button>', hide = t => t.replace(/\d{4}년/g, '그해').replace(/(^|\s)\d{1,2}월(?=[\s,은에의초말])/g, '$1그달');
  async function quiz(b, head) {
    qb = b; await load(); S = null; const A = U.Store.a, L = ids(qm), done = L.filter(x => A.get('h' + qm + x)), sum = (k, d) => done.filter(x => A.get('h' + qm + x)[k]).length, nx = L.find(x => !A.get('h' + qm + x));
    qb.innerHTML = head + `<div class="card"><h2>그 달, 왜 움직였을까</h2><p>2022년부터 달마다 한 문제예요. 지난달까지의 흐름을 보고 방향을 고른 다음, 실제 원인과 가장 강했던 업종을 맞혀요. 시간순으로 풀면 시장의 이야기가 이어져요.</p>${seg('hqm', [['k', '국내 주식'], ['u', '미국·해외 주식']], qm)}
      <div class="sm-row sp"><b>${done.length} / ${L.length} 풀었어요</b>${nx ? `<button class="btn pri" data-act="hq" data-v="${qm}${nx}">${done.length ? '이어서' : '첫 문제'} 풀기</button>` : ''}</div><div class="sm-prog"><i style="width:${done.length / L.length * 100}%"></i></div>
      ${done.length ? `<div class="sm-kpi"><div><span>방향</span><b>${(sum('d') / done.length * 100).toFixed(0)}%</b></div><div><span>원인</span><b>${(sum('c') / done.length * 100).toFixed(0)}%</b></div><div><span>강한 업종</span><b>${(sum('g') / done.length * 100).toFixed(0)}%</b></div></div><p class="sm-mut">찍었을 때는 방향 50%, 원인과 업종 25%쯤이에요. 방향보다 원인을 더 잘 맞히면 뉴스를 바르게 읽고 있는 거예요.</p>` : ''}
      ${[2022, 2023, 2024, 2025, 2026].map(y => `<h3 style="margin-top:18px">${y}년</h3><div class="sm-list" style="grid-template-columns:repeat(auto-fill,minmax(96px,1fr))">${L.filter(x => Math.floor(x / 100) === y).map(x => { const a = A.get('h' + qm + x); return `<button data-act="hq" data-v="${qm}${x}" class="${a ? 'done' : ''}"><b>${x % 100}월</b><small>${a ? `${a.d + a.c + a.g} / 3` : '안 풂'}</small></button>`; }).join('')}</div>`).join('')}</div>`;
  }
  function qdraw() {
    const s = S, { D, i, w } = s.q, id = D.id[i], lvl = [100]; for (let j = 0; j <= i; j++) lvl.push(lvl[j] * (1 + D.a[j] / 100)); const shown = s.st ? i + 1 : i, opt = (L, a, my, k) => `<div class="sm-opt">${L.map((t, j) => s.st > k ? `<button disabled class="${j === a ? 'ok' : j === my ? 'no' : ''}">${j === a ? '정답 · ' : j === my ? '내 답 · ' : ''}${esc(t)}</button>` : `<button data-act="ha" data-v="${j}">${esc(t)}</button>`).join('')}</div>`;
    let h = `<div class="card"><div class="sm-row sp" style="margin-bottom:12px">${back}<span class="sm-mut">${s.m === 'k' ? '국내' : '미국'} · ${name(id, 'm')}</span></div><h2>${name(id, 'm')}, ${D.an}${s.m === 'k' ? '는' : '은'} 어떻게 됐을까요</h2><div id="smHq"></div><p class="sm-mut">2021년 말을 100으로 놓은 ${D.an}예요.</p>
      <h3>지난달에 있었던 일</h3><p>${name(D.id[i - 1], 'm')} ${pcs(D.a[i - 1])}. ${D.why[i - 1] ? esc(D.why[i - 1].t) : '원인을 확인하지 못했어요.'}</p>
      <p class="sm-q">1. 이번 달은 올랐을까요, 내렸을까요?</p>${s.st ? `<p>${D.an} ${pcs(D.a[i])}, ${D.bn} ${pcs(D.b[i])}. <b class="${s.d ? 'sm-ok' : 'sm-no'}">${s.d ? '맞았어요' : '틀렸어요'}</b></p>` : `<div class="sm-ud" style="max-width:320px"><button data-act="ha" data-v="1">▲ 올랐다</button><button data-act="ha" data-v="-1">▼ 내렸다</button></div>`}</div>`;
    if (s.st >= 1) h += `<div class="card"><p class="sm-q">2. 이 달 시장에서 가장 크게 다뤄진 일은 무엇이었을까요?</p>${opt(s.q.O.map(x => s.st > 1 ? x.t : hide(x.t)), s.q.a, s.mc, 1)}${s.st > 1 ? src(w) : ''}</div>`;
    if (s.st >= 2) h += `<div class="card"><p class="sm-q">3. ${D.an}보다 가장 강했던 업종은 어디였을까요?</p>${opt(s.q.gs.map(g => D.n[g[0]] + (s.st > 2 ? ` ${pc(g[1])} (${pp(g[1] - D.a[i])})` : '')), s.q.ga, s.mg, 2)}</div>`;
    if (s.st > 2) { const L = ids(s.m), n = L[L.indexOf(id) + 1]; h += `<div class="card"><div class="sm-row sp"><h2 style="margin:0">3개 가운데 ${s.d + s.c + s.g}개 맞혔어요</h2><div class="sm-row"><button class="btn" data-act="hsee" data-v="${s.m}${id}">이 달 자세히 보기</button>${n ? `<button class="btn pri" data-act="hq" data-v="${s.m}${n}">다음 달</button>` : ''}</div></div></div>`; }
    const y = scrollY; qb.innerHTML = h; U.lines($('#smHq', qb), { x: [20211231, ...D.e].slice(0, shown + 1), S: [{ n: D.an, v: lvl.slice(0, shown + 1), c: 'var(--nav)' }], h: 180, base: 100, fmt: v => v.toFixed(0), label: D.an + ' 흐름' }); scrollTo({ top: s.st ? y : 0 });
  }
  Object.assign(act, {
    hback: () => U.act.qmode('why'), hqm: v => { qm = v; U.act.qmode('why'); }, hq: v => { const m = v[0], q = make(m, v.slice(1)); if (!q) return; qm = m; S = { m, q, st: 0 }; qdraw(); scrollTo({ top: qb.getBoundingClientRect().top + scrollY - 130 }); },
    ha: v => { const s = S; v = +v; if (s.st === 0) s.d = +(v === s.q.up); else if (s.st === 1) { s.mc = v; s.c = +(v === s.q.a); } else if (s.st === 2) { s.mg = v; s.g = +(v === s.q.ga); } s.st++; if (s.st === 3) U.Store.put('h' + s.m + s.q.D.id[s.q.i], { d: s.d, c: s.c, g: s.g, ts: Date.now() }); qdraw(); },
    hsee: v => { Object.assign(T, { m: v[0], u: 'm', key: +v.slice(1) }); U.go('flow', { hist: 1 }); },
  });
  window.SimHist = { render, quiz, set: f => { T.head = f; } };
})();
