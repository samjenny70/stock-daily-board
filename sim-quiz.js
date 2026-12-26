/* 문제 풀기: 실전 예측 120 · 기초 문제 150 · 오늘의 예측 · 내 실력 */
(() => {
  const U = SimUI, { $, $$, esc, won, pc, pcs, kd, md, ymd, seg, term, srcs, link, ls, json, Store, toast, V, act } = U;
  const HZ = [1, 3, 7, 21, 63, 126], HN = ['1일', '3일', '7일', '1개월', '3개월', '6개월'], COST = .23, COST_US = .5, costOf = x => x?.cur ? COST_US : COST, mkt = m => ({ KOSPI: '코스피', KOSDAQ: '코스닥', NYSE: '미국 뉴욕거래소', NASDAQ: '미국 나스닥' })[m] || m;
  let box, mode = ls.get('qmode', 'case'), S = null, C = null, Q = null, filt = { sec: '', left: false, t: '' };
  const lab = r => `${r ? HN[r] : '오늘'}<small>${HZ[r]}거래일 뒤</small>`, WN = ['1개월 안', '1~3개월 사이', '3~6개월 사이'], wb = d => d <= 21 ? 0 : d <= 63 ? 1 : 2;
  const ext = (B, cut) => { let h = cut, l = cut; for (let i = cut + 1; i <= Math.min(B.c.length - 1, cut + 126); i++) { if (B.c[i] > B.c[h]) h = i; if (B.c[i] < B.c[l]) l = i; } return { h, l }; }; // 종가로 가장 높은 날, 낮은 날
  const A = id => Store.a.get(id);
  const head = () => `<div class="card" style="padding-bottom:4px">${seg('qmode', [['case', '실전 예측 120'], ['why', '원인 맞히기'], ['base', '기초 문제 150'], ['view', '오늘 기준 전망'], ['today', '오늘의 예측'], ['me', '내 실력']], mode)}</div>`;

  /* ---------- 계획대로 사고팔기 ---------- */
  function runPlan(B, cut, p) { // B 전체 봉. 체결은 불리한 쪽으로: 같은 날 목표와 손절에 모두 닿으면 손절로 본다
    if (p.how === 'none') return { none: true };
    const end = Math.min(B.c.length - 1, cut + 126); let b = -1, px = 0;
    for (let i = cut + 1; i <= Math.min(end, cut + 21); i++) {
      if (p.how === 'open') { b = i; px = B.o[i]; break; }
      if (p.how === 'dip' && B.l[i] <= p.px) { b = i; px = Math.min(B.o[i], p.px); break; }
      if (p.how === 'brk' && B.h[i] >= p.px) { b = i; px = Math.max(B.o[i], p.px); break; }
    }
    if (b < 0) return { miss: true };
    const tp = px * (1 + p.tp / 100), sl = px * (1 - p.sl / 100), lim = Math.min(end, b + p.hold); let s = lim, sp = B.c[lim], how = 'time';
    for (let i = b; i <= lim; i++) {
      const o = i > b ? B.o[i] : px;
      if (o <= sl || B.l[i] <= sl) { s = i; sp = Math.min(o, sl); how = 'sl'; break; }
      if (o >= tp || B.h[i] >= tp) { s = i; sp = Math.max(o, tp); how = 'tp'; break; }
    }
    return { b, px, s, sp, how, r: (sp / px - 1) * 100 - (B.cost ?? COST), days: s - b };
  }
  const HOW = { tp: '목표 가격에 닿아서 팔았어요', sl: '손절 가격에 닿아서 팔았어요', time: '정한 기간이 끝나서 팔았어요' };
  function planScore(R, hold) {
    if (R.none || R.miss) return hold < 0 ? [20, '들고 있었으면 손실이 났을 구간을 피했어요.'] : [R.miss ? 6 : 0, '오르는 구간을 놓쳤어요. 안 사는 것도 선택이지만 이번에는 기회가 있었어요.'];
    if (R.r > 0) return R.r >= hold ? [20, '이익을 냈고, 그냥 들고 있는 것보다 나았어요.'] : [15, '이익을 냈어요. 다만 끝까지 들고 있었으면 더 컸어요.'];
    return R.r > hold ? [10, '손실이 났지만 그냥 들고 있는 것보다 적게 잃었어요.'] : [0, '손실이 났어요. 산 가격과 손절 폭을 다시 살펴보세요.'];
  }

  /* ---------- 실전 예측 ---------- */
  async function list() {
    C = await json('data/case.json'); const done = C.q.filter(x => A('c' + x.id)?.sc), sc = done.length ? done.reduce((a, x) => a + A('c' + x.id).sc.t, 0) / done.length : 0, secs = [...new Set(C.q.map(x => x.sec))].sort();
    const L = C.q.filter(x => (!filt.sec || x.sec === filt.sec) && (!filt.left || !A('c' + x.id)?.sc)), next = C.q.find(x => !A('c' + x.id)?.sc);
    box.innerHTML = head() + `<div class="card"><h2>어제까지의 차트로 앞날 맞히기</h2>
      <p>실제 종목의 차트가 어느 날에서 멈춰 있어요. 그날을 '어제'라고 생각하고 1일부터 6개월 뒤까지 오를지 내릴지 고른 다음, 언제 사고 언제 팔지 계획을 세워 보세요. 채점한 뒤에 실제 결과와 그때 왜 움직였는지를 기사 근거와 함께 보여 줘요.</p>
      <div class="sm-row sp"><b>${done.length} / ${C.q.length} 풀었어요${done.length ? ` · 평균 ${sc.toFixed(0)}점` : ''}</b>${next ? `<button class="btn pri" data-act="case" data-v="${next.id}">${done.length ? '이어서' : '첫 문제'} 풀기</button>` : ''}</div>
      <div class="sm-prog"><i style="width:${done.length / C.q.length * 100}%"></i></div>
      <div class="sm-row" style="margin-bottom:14px"><select data-ch="sec" aria-label="업종" style="width:auto"><option value="">모든 업종</option>${secs.map(x => `<option ${x === filt.sec ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select><button class="sm-chip" data-act="left" aria-pressed="${filt.left}">안 푼 문제만</button></div>
      <p class="sm-mut">어제 날짜가 이른 문제부터 시간순으로 놓았어요. 차례로 풀면 시장이 바뀌어 온 흐름이 보여요.</p>${[...new Set(L.map(x => Math.floor(x.cut / 1e4)))].map(y => { const G = L.filter(x => Math.floor(x.cut / 1e4) === y), n = G.filter(x => A('c' + x.id)?.sc).length; return `<h3 style="margin-top:18px">${y}년 <span class="sm-mut">${G.length}문제${n ? ` · ${n}개 풀었어요` : ''}</span></h3><div class="sm-list">${G.map(x => { const a = A('c' + x.id)?.sc; return `<button data-act="case" data-v="${x.id}" class="${a ? 'done' : ''}"><small>${x.id}번 · ${esc(x.sec)}</small><b>${esc(x.n)}</b><small>${kd(x.cut)}이 '어제'</small>${a ? `<small><b class="${a.t >= 60 ? 'sm-ok' : 'sm-no'}">${a.t}점</b></small>` : ''}</button>`; }).join('')}</div>`; }).join('') || '<p class="sm-mut">조건에 맞는 문제가 없어요.</p>'}</div>`;
  }
  const VIEW = [['60', '3개월'], ['120', '6개월'], ['250', '1년'], ['500', '2년'], ['w', '주봉'], ['m', '월봉(전체)']];
  async function openCase(id) {
    C = await json('data/case.json'); const [x, W] = await Promise.all([U.caseOf(id), SimView.Q()]), a = A('c' + id), days = x.days || C.days.slice(x.a, x.a + x.cl.length);
    S = { k: 'case', x, id: 'c' + id, B: { dates: days, o: x.o, h: x.h, l: x.l, c: x.cl, v: x.v, cost: costOf(x), cur: x.cur }, cut: x.cut, st: a?.sc ? 'done' : 'ask', d: a?.d?.slice() || Array(6).fill(0), w: a?.w?.slice() || [null, null], plan: a?.plan ? { ...a.plan } : { how: 'open', px: 0, tp: 20, sl: 8, hold: 63 }, rs: a?.rs?.slice() || [], why: a?.why ?? null, open: new Set(a?.open || []), view: innerWidth < 600 ? '120' : '250', ov: { ma: true }, sub: '' };
    S.v3 = { v: W.c[id], view: x.view, sig: x.sig.map(q => C.sig.find(z => z.n === q.n)), pick: a?.sv ?? null, kind: 'case' }; S.R = S.st === 'done' ? runPlan(S.B, S.cut, S.plan) : null; draw(); scrollTo({ top: box.getBoundingClientRect().top + scrollY - 130 });
  }
  function chartCtl(s) {
    return `<div class="sm-row sp" style="margin-top:10px">${seg('view', s.x.mon?.length ? VIEW : VIEW.slice(0, 5), s.view)}</div><div class="sm-row" style="margin-bottom:4px"><span class="sm-mut">겹쳐 보기</span>${[['ma', '평균선'], ['bb', '볼린저 밴드'], ['pt', '모양 찾기'], ['sr', '지지·저항']].map(([k, n]) => `<button class="sm-chip" data-act="ov" data-v="${k}" aria-pressed="${!!s.ov[k]}">${n}</button>`).join('')}<button class="sm-chip" data-act="sub" data-v="rsi" aria-pressed="${s.sub === 'rsi'}">상대강도지수</button><button class="sm-chip" data-act="sub" data-v="macd" aria-pressed="${s.sub === 'macd'}">이동평균 수렴확산</button></div><p class="sm-mut" id="smPat"></p>`;
  }
  function levels(B, i) { // 최근 120봉에서 되돌아선 자리가 겹치는 가격
    const c = [], w = 5; for (let k = Math.max(w, i - 119); k <= i - w; k++) { const L = B.l.slice(k - w, k + w + 1), H = B.h.slice(k - w, k + w + 1); if (B.l[k] === Math.min(...L)) c.push(B.l[k]); if (B.h[k] === Math.max(...H)) c.push(B.h[k]); }
    const g = []; for (const p of c.sort((a, b) => a - b)) { const q = g.at(-1); if (q && p / q[0] < 1.03) q.push(p); else g.push([p]); }
    const z = g.filter(q => q.length >= 2).map(q => ({ p: q.reduce((a, b) => a + b, 0) / q.length, n: q.length })), now = B.c[i], up = z.filter(q => q.p > now * 1.005).sort((a, b) => a.p - b.p)[0], dn = z.filter(q => q.p < now * .995).sort((a, b) => b.p - a.p)[0];
    return [up && { ...up, t: `저항 ${U.money(up.p, B.cur)}(${up.n}번)` }, dn && { ...dn, t: `지지 ${U.money(dn.p, B.cur)}(${dn.n}번)` }].filter(Boolean);
  }
  function paint() {
    SimView.paint(); const el = $('#smChart', box); if (!el || !S) return; const s = S, done = s.st !== 'ask', end = done ? Math.min(s.B.c.length - 1, s.cut + 126) : s.cut, o = { label: `${s.x.n} 차트`, ma: s.ov.ma ? [5, 20, 60, 120] : [], bb: s.ov.bb, sub: s.sub, cur: s.x.cur }, note = $('#smPat', box); let msg = '';
    if (s.view === 'm') { const M = s.x.mon, B = { dates: M.map(r => r[0]), o: M.map(r => r[1]), h: M.map(r => r[2]), l: M.map(r => r[3]), c: M.map(r => r[4]) }; U.candle(el, { ...o, B, n: B.c.length, mon: 1, ma: s.ov.ma ? [5, 20, 60] : [] }); note.textContent = `${kd(M[0][0]).slice(0, -3)}부터 기준일이 든 달까지의 월봉이에요. 앞날은 일봉에서 보여 줘요.`; return; }
    if (s.view === 'w') { const B = U.weekly(s.B, end), k = B.src.findIndex(i => i >= s.cut); U.candle(el, { ...o, B, n: B.c.length, cut: done ? k : null, wk: 1, ma: s.ov.ma ? [5, 20, 60] : [] }); note.textContent = ''; return; }
    const n = Math.min(+s.view, s.cut + 1), L = [], ev = []; let pts = [], poly = null;
    if (s.ov.sr) L.push(...levels(s.B, s.cut).map(q => ({ p: q.p, t: q.t, c: 'var(--mut)' })));
    if (s.ov.pt) { const bars = s.B.c.slice(0, s.cut + 1).map((c, i) => ({ d: i, o: s.B.o[i], h: s.B.h[i], l: s.B.l[i], c, v: s.B.v[i] || 1 })), F = SimCore.patterns(bars, .07).filter(q => q.pts.length); if (F[0]) { pts = F[0].pts.map(q => ({ i: q.d, p: q.p, t: q.label || '' })); poly = pts.map(q => [q.i, q.p]); msg = `찾은 모양: ${F.map(q => q.name).join(', ')}. 규칙으로 찾은 것이라 사람 눈과 다를 수 있어요.`; } else msg = '최근 160일 안에서 규칙에 맞는 모양을 찾지 못했어요.'; }
    if (s.st === 'ask' && s.plan.how !== 'none' && s.showPlan) { const e = s.plan.how === 'open' ? s.B.c[s.cut] : s.plan.px || s.B.c[s.cut]; L.push({ p: e, t: '사는 가격', from: s.cut }, { p: e * (1 + s.plan.tp / 100), t: '목표', c: 'var(--up)', from: s.cut }, { p: e * (1 - s.plan.sl / 100), t: '손절', c: 'var(--dn)', from: s.cut }); }
    if (done && s.k === 'case') { if (s.R?.b) ev.push({ i: s.R.b, n: '산', dir: 'buy' }, { i: s.R.s, n: '판', dir: 'sell' }); if (s.st === 'done') (s.x.why?.after || []).forEach((r, q) => { const i = s.B.dates.indexOf(r.d); if (i >= 0) ev.push({ i, n: q + 1, dir: r.dir }); }); }
    U.candle(el, { ...o, B: s.B, last: end, n: n + (done ? end - s.cut : 0), cut: s.cut, fut: done || s.k === 'today' && s.pastOnly ? 0 : Math.min(130, Math.max(30, Math.round(n * .5))), ticks: HZ.map((h, q) => ({ i: s.cut + h, t: HN[q] })).slice(n > 130 ? 3 : 0), lines: L, ev, pts, poly }); note.textContent = msg;
  }
  const sigTbl = (names, base, sig) => { const M = new Map(sig.map(x => [x.n, x])); return `<div class="scroll"><table class="sm-tb"><thead><tr><th>신호</th><th>교과서 풀이</th>${HN.map(h => `<th class="r">${h} 뒤</th>`).join('')}</tr></thead><tbody>${names.map(n => { const x = M.get(n); return `<tr><td><b>${esc(n)}</b><br><span class="sm-mut">${esc(x.txt)}. ${term(x.term)}</span></td><td>${x.lean > 0 ? '<span class="up">오른다</span>' : '<span class="dn">내린다</span>'}</td>${x.r.map(r => `<td class="r num">${r[1]}%</td>`).join('')}</tr>`; }).join('')}<tr><td><b>아무 날이나</b></td><td></td>${base.map(r => `<td class="r num">${r[1]}%</td>`).join('')}</tr></tbody></table></div><p class="sm-mut">숫자는 그 신호가 나온 뒤 올라 있던 비율이에요(국내 시가총액 상위 350종목, 2020~2026년). 지금 상장된 종목만 세어 실제보다 조금 좋게 나와요.</p>`; };
  const hzTbl = s => `<div class="sm-hz">${HZ.map((h, q) => { const r = s.x.ret[q], ok = Math.sign(r) === s.d[q]; return `<div><b>${q ? HN[q] : '오늘'}</b><small>지수 ${pc(s.x.idx[q])}</small><b>${pcs(r)}</b><span class="${ok ? 'sm-ok' : 'sm-no'}">${s.d[q] ? ok ? '맞음' : '틀림' : '안 고름'}</span></div>`; }).join('')}</div>`;
  function ask(s) {
    const x = s.x, num = x.num, today = s.k === 'today', near = s.x.cur ? s.B.c[s.cut] : Math.round(s.B.c[s.cut]);
    return `<div class="card"><h2>1. 자료 찾아보기</h2><p class="sm-mut">안 열고 풀어도 돼요. 연 자료는 기록해서 '내 실력'에서 정답률을 비교해 줘요.</p>
      <div class="sm-row" style="margin-bottom:12px">${(today ? [['news', '최근에 왜 움직였나'], ['sig', '차트가 보낸 신호'], ['num', '숫자로 보기']] : [['news', '그때까지의 소식'], ['sig', '차트가 보낸 신호'], ['num', '숫자로 보기']]).map(([k, n]) => `<button class="sm-chip" data-act="mat" data-v="${k}" aria-pressed="${s.mat === k}">${n}</button>`).join('')}</div>
      ${s.mat === 'news' ? newsBox(s) : s.mat === 'sig' ? (x.sig.length || x.pat ? sigTbl(x.sig.map(q => q.n || q), C.base, C.sig) : '<p>이날은 정해 둔 16가지 신호가 하나도 켜지지 않았어요. 신호가 없는 날이 더 많아요.</p>') : s.mat === 'num' ? `<div class="sm-kpi"><div><span>최근 1개월</span><b>${pcs(num.m1)}</b></div><div><span>최근 3개월</span><b>${pcs(num.m3)}</b></div><div><span>${term('상대강도지수')}</span><b>${num.rsi}</b></div><div><span>거래량(평소 대비)</span><b>${num.vr}배</b></div><div><span>60일 평균과의 ${term('이격도')}</span><b>${pcs(num.dis)}</b></div><div><span>1년 범위에서의 자리</span><b>${num.pos == null ? '-' : num.pos + '%'}</b></div></div><p class="sm-mut">1년 범위에서의 자리는 최저가를 0%, 최고가를 100%로 본 값이에요. 100%를 넘으면 최고가를 새로 쓴 거예요.</p>` : ''}</div>
      ${v3(false, '2. ')}
      <div class="card"><h2>3. 오를까, 내릴까</h2><p class="sm-mut">어제 종가 ${U.money(near, s.x.cur)}보다 높으면 오른 것으로 봐요. 6개를 모두 골라 주세요.</p>
      <div class="sm-hz">${HZ.map((h, q) => `<div><b>${lab(q)}</b><div class="sm-ud"><button data-act="ud" data-q="${q}" data-v="1" aria-pressed="${s.d[q] === 1}">▲ 오른다</button><button data-act="ud" data-q="${q}" data-v="-1" aria-pressed="${s.d[q] === -1}">▼ 내린다</button></div></div>`).join('')}</div>
      ${[['가장 비싼 때는 언제일까요?', 0], ['가장 싼 때는 언제일까요?', 1]].map(([t, k]) => `<h3 style="margin-top:18px">앞으로 6개월 가운데 ${t}</h3><div class="sm-seg" role="group">${WN.map((n, i) => `<button data-act="wn" data-q="${k}" data-v="${i}" aria-pressed="${s.w[k] === i}">${n}</button>`).join('')}</div>`).join('')}</div>
      <div class="card"><h2>4. 사고파는 계획 세우기</h2><p class="sm-mut">채점할 때 이 계획을 그 뒤 실제 가격에 그대로 돌려 봐요. ${s.x.cur ? `사고파는 비용으로 ${COST_US}%를 빼요. 증권사마다 수수료가 달라 연습용으로 정한 값이에요. 환율 변화와 양도소득세는 넣지 않았어요.` : `세금과 수수료로 ${COST}%를 빼요(2026년 세율).`}</p>
      <div class="sm-f"><label>언제 살까<select data-ch="how">${[['open', '다음 거래일 시작 가격에'], ['dip', '이 가격까지 내리면'], ['brk', '이 가격을 넘으면'], ['none', '사지 않는다']].map(([k, n]) => `<option value="${k}" ${s.plan.how === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      ${s.plan.how === 'dip' || s.plan.how === 'brk' ? `<label>가격(${s.x.cur ? '달러' : '원'})<input inputmode="${s.x.cur ? 'decimal' : 'numeric'}" data-ch="px" value="${s.x.cur ? +(+s.plan.px).toFixed(2) : Math.round(s.plan.px)}"></label>` : ''}
      ${s.plan.how === 'none' ? '' : `<label><span>오르면 <b id="smTp">+${s.plan.tp}%</b>에서 판다</span><input type="range" min="3" max="100" data-in="tp" value="${s.plan.tp}"></label><label><span>내리면 <b id="smSl">−${s.plan.sl}%</b>에서 판다</span><input type="range" min="2" max="40" data-in="sl" value="${s.plan.sl}"></label><label>가장 오래 들고 있을 기간<select data-ch="hold">${[[7, '7거래일'], [21, '1개월'], [63, '3개월'], [126, '6개월']].map(([k, n]) => `<option value="${k}" ${s.plan.hold === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`}</div>
      <p class="sm-mut" id="smRR" style="margin-top:12px"></p></div>
      <div class="card"><h2>5. 가장 크게 본 근거</h2><p class="sm-mut">왜 그렇게 봤는지 골라 두면, 어떤 근거가 잘 맞았는지 나중에 보여 줘요.</p><div class="sm-row">${[...x.sig.map(q => q.n || q), '모양', '평균선 흐름', '거래량', '지지·저항', '그때의 소식', '시장 분위기', '느낌'].map(n => `<button class="sm-chip" data-act="rs" data-v="${esc(n)}" aria-pressed="${s.rs.includes(n)}">${esc(n)}</button>`).join('')}</div>
      <div class="sm-row" style="margin-top:20px"><button class="btn pri" data-act="submit">${today ? '예측 저장하기' : '채점하기'}</button><span class="sm-msg er" id="smMsg" role="status"></span></div></div>`;
  }
  function newsBox(s) {
    if (s.k === 'today') return s.news?.length ? `<ol class="sm-tl">${s.news.map((r, q) => `<li><span class="n ${r.dir}">${q + 1}</span><div>${esc(r.text)}<div class="m"><span>${esc(r.d)}</span>${r.url ? link(r.src, r.url) : ''}</div></div></li>`).join('')}</ol>` : '<p>이 종목은 아직 모아 둔 원인 기사가 없어요. 관심종목으로 등록하면 저녁마다 원인을 정리해 둬요.</p>';
    const w = s.x.why; return w?.before?.length ? tl(w.before, s) : `<p>이 문제의 소식은 아직 정리하지 못했어요. 크게 움직인 날: ${s.x.mv.before.map(r => `${ymd(r.d)} ${pcs(r.r)}`).join(', ')}</p>`;
  }
  const none = L => L?.length ? `<p class="sm-mut">크게 움직였지만 원인 기사를 찾지 못한 날: ${L.map(r => `${ymd(r[0])} ${pcs(r[1])}`).join(', ')}</p>` : '';
  const tl = (L, s) => `<ol class="sm-tl">${L.map((r, q) => { const i = s.B.dates.indexOf(r.d), ch = i > 0 ? (s.B.c[i] / s.B.c[i - 1] - 1) * 100 : null; return `<li><span class="n ${r.dir}">${q + 1}</span><div>${esc(r.text)}<div class="m"><span>${ymd(r.d)}</span>${ch != null ? `<span>그날 ${pcs(ch)}</span>` : ''}<span class="sm-tag">${esc(r.kind)}</span>${(i < 0 || i > s.cut + 126) && String(r.d) > String(s.B.dates[s.cut]) ? '<span class="sm-tag">6개월이 지난 뒤</span>' : ''}${r.sure === '해석' ? '<span class="sm-tag">날짜를 맞춰 본 해석</span>' : ''}${link(r.src, r.url)}</div></div></li>`; }).join('')}</ol>`;
  function result(s) {
    const x = s.x, R = s.R, a = A(s.id), hold = (s.B.c[s.cut + 126] / s.B.o[s.cut + 1] - 1) * 100 - costOf(x), [ps, pt] = planScore(R, hold), hs = HZ.reduce((n, _, q) => n + (Math.sign(x.ret[q]) === s.d[q] ? 8 : 0), 0), E = ext(s.B, s.cut), eb = [wb(E.h - s.cut), wb(E.l - s.cut)], es = [0, 1].reduce((n, k) => n + (s.w[k] === eb[k] ? 6 : 0), 0), qz = x.why?.quiz, D = i => ymd(s.B.dates[i]);
    const cmp = [{ n: '내 계획', v: R.b ? R.r : 0 }, { n: '6개월 그대로', v: hold }, { n: x.ixn || mkt(x.m), v: x.idx[5] }, { n: '지나고 본 최선', v: x.best.r }];
    let h = `<div class="card"><h2>실제 결과</h2><p class="sm-mut">어제 종가와 견준 값이에요. 6개 가운데 ${hs / 8}개를 맞혔어요.</p>${hzTbl(s)}<div class="scroll"><table class="sm-tb"><thead><tr><th></th><th>실제 날짜</th><th class="r">어제 종가보다</th><th>내 답</th><th></th></tr></thead><tbody>${[['가장 비싼 때', E.h], ['가장 싼 때', E.l]].map(([n, i], k) => `<tr><td><b>${n}</b></td><td class="num">${D(i)} (${WN[eb[k]]})</td><td class="r">${pcs((s.B.c[i] / s.B.c[s.cut] - 1) * 100)}</td><td>${WN[s.w[k]] || '안 고름'}</td><td class="${s.w[k] === eb[k] ? 'sm-ok' : 'sm-no'}">${s.w[k] === eb[k] ? '맞음' : '틀림'}</td></tr>`).join('')}</tbody></table></div></div>
      <div class="card"><h2>내 계획의 결과: ${R.none ? '사지 않음' : R.miss ? '사지 못함' : pcs(R.r)}</h2><p>${R.none ? '사지 않기로 했어요. ' : R.miss ? '정한 가격에 한 달 안에 닿지 않아 사지 못했어요. ' : `${D(R.b)}에 ${U.money(R.px, x.cur)}에 사서 ${R.days}거래일 뒤 ${D(R.s)}에 ${U.money(R.sp, x.cur)}에 팔았어요. ${HOW[R.how]}. `}${pt}</p>
      ${U.bars(cmp)}<p class="sm-mut" style="margin-top:10px">지나고 본 최선은 ${D(s.cut + x.best.b)} 시작 가격에 사서 ${D(s.cut + x.best.s)} 종가에 판 값이에요. 그때는 아무도 알 수 없던 답이라, 닿아야 할 목표가 아니라 얼마나 움직였는지 보는 눈금으로 쓰세요.</p></div>`;
    if (qz && s.st === 'why') return h + `<div class="card"><h2>왜 이렇게 움직였을까요</h2><p class="sm-q">${esc(qz.q)}</p><div class="sm-opt">${qz.o.map((o, q) => `<button data-act="why" data-v="${q}">${esc(o)}</button>`).join('')}</div></div>`;
    const ws = qz ? s.why === qz.a ? 20 : 0 : null, tot = qz ? hs + es + ps + ws : Math.round((hs + es + ps) / 80 * 100);
    if (qz) h += `<div class="card"><h2>왜 이렇게 움직였나</h2><p class="sm-q">${esc(qz.q)}</p><div class="sm-opt">${qz.o.map((o, q) => `<button disabled class="${q === qz.a ? 'ok' : q === s.why ? 'no' : ''}">${q === qz.a ? '정답 · ' : q === s.why ? '내 답 · ' : ''}${esc(o)}</button>`).join('')}</div><p>${esc(qz.w)}</p></div>`;
    if (x.why) h += `<div class="card"><h2>근거: 그 뒤 6개월 동안 있었던 일</h2><p class="sm-lead">${esc(x.why.why)}</p>${tl(x.why.after, s)}${none(x.why.miss?.after)}<p class="sm-mut">번호는 위 차트의 동그라미와 같아요. 6개월이 지난 뒤의 일은 차트에 나오지 않아요.</p><h3>기준일까지 알 수 있던 것</h3>${tl(x.why.before, s)}${none(x.why.miss?.before)}<div class="sm-box"><p><b>미리 알아챌 실마리</b><br>${esc(x.why.clue)}</p><p><b>다음에 확인할 것</b><br>${esc(x.why.lesson)}</p></div>${x.why.note ? `<p class="sm-mut">찾지 못한 것: ${esc(x.why.note)}</p>` : ''}</div>`;
    else h += '<div class="card"><h2>움직인 이유</h2><p>이 문제의 원인 기사는 아직 정리하지 못했어요.</p></div>';
    h += v3(true);
    const hit = x.sig.map(q => ({ ...q, ok: q.lean === Math.sign(x.ret[3]) }));
    h += `<div class="card"><h2>차트 신호는 맞았나</h2>${hit.length ? `<ul class="sm-l">${hit.map(q => `<li><b>${esc(q.n)}</b>: 교과서는 ${q.lean > 0 ? '오른다' : '내린다'}고 봐요. 1개월 뒤 실제로는 ${pcs(x.ret[3])}라서 <span class="${q.ok ? 'sm-ok' : 'sm-no'}">${q.ok ? '맞았어요' : '틀렸어요'}</span>. ${term(q.term)}</li>`).join('')}</ul>${sigTbl(x.sig.map(q => q.n), C.base, C.sig)}` : '<p>이날은 정해 둔 신호가 켜지지 않았어요.</p>'}</div>
      <div class="card"><div class="sm-row sp"><div><h2>${tot}점</h2><p class="sm-mut" style="margin:0">방향 ${hs}/48 · 시기 ${es}/12 · 계획 ${ps}/20${qz ? ` · 이유 ${ws}/20` : ' · 이유 문제가 없어 100점으로 환산'}</p></div><div class="sm-row">${x.cur ? '' : `<button class="btn" data-act="replay" data-v="${x.id}">하루씩 넘기며 매매 연습</button>`}<button class="btn" data-act="redo">다시 풀기</button>${x.id < C.q.length ? `<button class="btn pri" data-act="case" data-v="${x.id + 1}">다음 문제</button>` : ''}</div></div></div>`;
    s.tot = { h: hs, e: es, p: ps, w: ws, t: tot }; return h;
  }
  function draw() {
    const s = S, x = s.x, px = s.B.c[s.cut], ch = (px / s.B.c[s.cut - 1] - 1) * 100;
    box.innerHTML = `<div class="card"><div class="sm-row sp" style="margin-bottom:12px"><button class="sm-t" data-act="qmode" data-v="${s.k === 'today' ? 'today' : 'case'}">← 목록으로</button><span class="sm-mut">${s.k === 'case' ? `${x.id}번 · ${mkt(x.m)} · ${esc(x.sec)}` : '오늘의 예측'}</span></div>
      <div class="sm-hd"><b>${esc(x.n)}</b><span class="px num">${SimUI.money(px, x.cur)}</span>${pcs(ch)}<span class="sm-mut">${kd(s.B.dates[s.cut])}이 '어제'예요</span></div><div id="smChart"></div>${chartCtl(s)}
      <p class="sm-mut">${s.k === 'case' ? '주식 나누기 등을 반영해 고친 가격이라 당시 화면과 다를 수 있어요.' : ''}</p></div><div id="smStep">${s.st === 'ask' ? ask(s) : result(s)}</div>`;
    if (s.st === 'done' && s.k === 'case' && s.tot && !A(s.id)?.sc) save(); paint(); rr();
  }
  const step = () => { $('#smStep', box).innerHTML = S.st === 'ask' ? ask(S) : result(S); paint(); rr(); };
  const v3 = (done, no) => { const o = S.v3; if (!o) return ''; const c = S.B.c, k = S.cut; Object.assign(o, { done, pre: SimView.rel(c, k - 60, k, c[k]), real: done && c.length > k + 126 ? SimView.rel(c, k + 1, k + 126, c[k]) : null, label: `${S.x.n} 앞날의 폭` }); SimView.set(o); return SimView.card(o).replace('<h2>세 입장', `<h2>${no || ''}세 입장`); };
  const rr = () => { const e = $('#smRR', box); if (!e) return; const p = S.plan; if (p.how === 'none') { e.textContent = '사지 않으면 그 뒤 6개월이 내렸을 때 점수를 얻어요.'; return; } const k = p.tp / p.sl; e.innerHTML = `${term('손익비')} ${k.toFixed(1)}배. 이 계획은 ${Math.ceil(100 / (1 + k))}% 넘게 맞혀야 본전이에요.${S.x.num?.vol && p.sl < S.x.num.vol * 1.5 ? ` 이 주식은 하루에 보통 ${S.x.num.vol}%씩 흔들려서 손절 폭이 좁아요.` : ''}`; };
  const save = () => Store.put(S.id, { d: S.d, w: S.w, plan: S.plan, rs: S.rs, sv: S.v3?.pick ?? null, why: S.why, open: [...S.open], sc: S.tot, sec: S.x.sec, ts: Date.now() });

  /* ---------- 오늘의 예측 ---------- */
  const TDY = () => [...Store.a].filter(([k]) => k[0] === 'f').map(([k, v]) => ({ id: k, ...v })).sort((a, b) => b.ts - a.ts);
  const shard = c => json(`data/s/${String([...c].reduce((a, x) => a + x.charCodeAt(0), 0) % 32).padStart(2, '0')}.json`);
  V.quiz = V.quiz || {};
  async function barsOf(c) { const s = await shard(c), b = SimCore.unpack(s[c]?.c); return { dates: b.map(r => +r.d.replace(/-/g, '')), o: b.map(r => r.o), h: b.map(r => r.h), l: b.map(r => r.l), c: b.map(r => r.c), v: b.map(r => r.v) }; }
  U.barsOf = barsOf; U.shard = shard;
  async function today() {
    const st = U.ctx.stocks?.() || await json('data/stocks.json'), w = (U.ctx.watch?.() || []).map(x => x.id || x.c), L = TDY(); C = await json('data/case.json');
    const G = await Promise.all(L.map(async f => { try { const B = await barsOf(f.c), i = B.dates.indexOf(f.day); return { ...f, r: HZ.map(h => i >= 0 && B.c[i + h] ? (B.c[i + h] / B.c[i] - 1) * 100 : null) }; } catch { return { ...f, r: HZ.map(() => null) }; } }));
    box.innerHTML = head() + `<div class="card"><h2>진짜 어제까지의 차트로 예측하기</h2><p>아직 답이 없는 문제예요. 종목을 고르고 예측을 저장해 두면, 날이 지날 때마다 실제 가격으로 자동 채점해요.</p>
      <div class="sm-sug" style="max-width:420px"><input id="smFind" placeholder="종목 이름이나 코드" autocomplete="off" aria-label="종목 찾기"></div>${w.length ? `<div class="sm-row" style="margin-top:12px"><span class="sm-mut">내 관심종목</span>${w.slice(0, 12).map(c => { const x = st.items.find(y => y.c === c); return x ? `<button class="sm-chip" data-act="today" data-v="${c}">${esc(x.n)}</button>` : ''; }).join('')}</div>` : ''}</div>
      <div class="card"><h2>내가 저장한 예측</h2>${G.length ? `<div class="scroll"><table class="sm-tb"><thead><tr><th>종목</th><th>기준일</th>${HN.map(h => `<th class="r">${h}</th>`).join('')}<th></th></tr></thead><tbody>${G.map(f => `<tr><td><b>${esc(f.n)}</b></td><td class="num">${ymd(f.day)}</td>${f.r.map((r, q) => `<td class="r num">${f.d[q] > 0 ? '▲' : '▼'} ${r == null ? '<span class="sm-mut">기다림</span>' : `${pcs(r)}<br><span class="${Math.sign(r) === f.d[q] ? 'sm-ok' : 'sm-no'}">${Math.sign(r) === f.d[q] ? '맞음' : '틀림'}</span>`}</td>`).join('')}<td><button class="sm-t" data-act="fdel" data-v="${f.id}">지우기</button></td></tr>`).join('')}</tbody></table></div>` : '<p>아직 저장한 예측이 없어요. 위에서 종목을 골라 시작해 보세요.</p>'}</div>`;
    suggest($('#smFind', box), st.items, c => openToday(c));
  }
  function suggest(inp, items, pick) { // 종목 찾기 목록
    const wrap = inp.parentElement; let ul = null; const close = () => { ul?.remove(); ul = null; };
    inp.addEventListener('input', () => { const q = inp.value.trim().toLowerCase(); close(); if (!q) return; const L = items.filter(x => x.n.toLowerCase().includes(q) || x.c.toLowerCase().startsWith(q)).sort((a, b) => (b.n.toLowerCase().startsWith(q) - a.n.toLowerCase().startsWith(q)) || (b.cap || 0) - (a.cap || 0)).slice(0, 8); ul = document.createElement('ul'); ul.innerHTML = L.map(x => `<li><button type="button" data-c="${esc(x.c)}"><span>${esc(x.n)}</span><span class="sm-mut num">${won(x.pc ?? x.p)}</span></button></li>`).join('') || '<li class="sm-mut" style="padding:8px">찾는 종목이 없어요.</li>'; wrap.append(ul); });
    wrap.addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (b) { const c = b.dataset.c; inp.value = items.find(x => x.c === c).n; close(); pick(c); } });
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); wrap.querySelector('[data-c]')?.click(); } if (e.key === 'Escape') close(); });
  }
  U.suggest = suggest;
  const deepView = (z, asof) => { // 딥서치의 시나리오를 세 입장 형식으로
    return z ? { t: z.text || '', srcs: z.src || [], asof, watch: z.watch || [] } : null;
  };
  async function openToday(c) {
    const st = U.ctx.stocks?.() || await json('data/stocks.json'), it = st.items.find(x => x.c === c), B = await barsOf(c); if (!it || B.c.length < 130) { toast('일봉이 6개월치보다 적어 예측 문제로 만들 수 없어요.'); return; }
    C = await json('data/case.json'); const t = SimCore.kst(Date.now()); let i = B.c.length - 1; if (String(B.dates[i]) === t.d.replace(/-/g, '') && t.m < 940) i--; const g = U.signals(B, i), M = new Map(C.sig.map(x => [x.n, x])); let news = [];
    try { const m = await json('data/moves.json'); for (const d of m.days) for (const y of d.items) if (y.c === c) for (const r of y.reasons || []) if (news.length < 6 && r.url !== null) news.push({ d: r.d || d.date, dir: y.r > 0 ? 'up' : 'dn', text: r.text, src: r.src?.name || r.src?.n || r.src, url: r.src?.url || r.src?.u || r.url }); } catch {}
    const r = B.c.slice(i - 59, i + 1).map((v, k) => v / B.c[i - 60 + k] - 1), mr = r.reduce((a, b) => a + b, 0) / 60; g.num.vol = +(Math.sqrt(r.reduce((a, b) => a + (b - mr) ** 2, 0) / 60) * 100).toFixed(1);
    const [v, D] = await Promise.all([SimView.Q().then(() => SimView.today(B, i, c, it.m)), json('data/deep.json').catch(() => ({}))]), sc = D[c]?.analysis?.scenarios; let view = null;
    if (sc) { view = {}; for (const [k, q] of [['bull', 'bull'], ['mid', 'base'], ['bear', 'bear']]) view[k] = deepView(sc[q], D[c].analysis.asof); }
    S = { k: 'today', x: { n: it.n, c, m: it.m, sec: '', sig: g.S.map(n => M.get(n)), num: g.num, mon: [] }, id: 'f' + c + '-' + B.dates[i], B, cut: i, st: 'ask', d: Array(6).fill(0), w: [null, null], plan: { how: 'open', px: 0, tp: 20, sl: 8, hold: 63 }, rs: [], open: new Set(), view: '120', ov: { ma: true }, sub: '', news }; S.v3 = { v, view, sig: S.x.sig, pick: null, kind: 'today' }; draw(); scrollTo({ top: box.getBoundingClientRect().top + scrollY - 130 });
  }

  /* ---------- 기초 문제 ---------- */
  async function baseList() {
    Q = await json('data/quiz.json'); const T = [...new Set(Q.q.map(x => x.t))], done = Q.q.filter(x => A('q' + x.id)), ok = done.filter(x => A('q' + x.id).ok).length, next = Q.q.find(x => !A('q' + x.id) && (!filt.t || x.t === filt.t)), L = Q.q.filter(x => (!filt.t || x.t === filt.t) && (!filt.left || !A('q' + x.id)));
    box.innerHTML = head() + `<div class="card"><h2>기초 문제 ${Q.q.length}</h2><p>실전 예측에 쓰는 생각을 하나씩 떼어 연습해요. 정답은 실제 주가와 재무 자료로 계산했고, 문제마다 이유와 출처가 있어요.</p><div class="sm-row sp"><b>${done.length} / ${Q.q.length} 풀었어요${done.length ? ` · ${ok}개 맞음` : ''}</b>${next ? `<button class="btn pri" data-act="base" data-v="${next.id}">${done.length ? '이어서' : '첫 문제'} 풀기</button>` : ''}</div><div class="sm-prog"><i style="width:${done.length}%"></i></div>
      ${seg('bt', [['', '전체'], ...T.map(t => [t, t])], filt.t)}<button class="sm-chip" data-act="left" aria-pressed="${filt.left}" style="margin-bottom:14px">안 푼 문제만</button>
      <div class="sm-list">${L.map(x => { const a = A('q' + x.id); return `<button data-act="base" data-v="${x.id}" class="${a ? 'done' : ''}"><small>${x.id}번 · ${esc(x.t)}</small><b>${esc(x.n)}</b><small>${['', '쉬움', '보통', '어려움'][x.lv]}${a ? ` · <b class="${a.ok ? 'sm-ok' : 'sm-no'}">${a.ok ? '맞음' : '틀림'}</b>` : ''}</small></button>`; }).join('') || '<p class="sm-mut">조건에 맞는 문제가 없어요.</p>'}</div></div>`;
  }
  async function openBase(id) { Q = await json('data/quiz.json'); const W = (await SimView.Q()).b[id]; const x = Q.q[id - 1], a = A('q' + id); S = { k: 'base', x, id: 'q' + id, a: a?.a ?? null, open: new Set(a?.open || []), mat: null, W }; drawBase(); scrollTo({ top: box.getBoundingClientRect().top + scrollY - 130 }); }
  function drawBase() {
    const s = S, x = s.x, done = s.a != null;
    box.innerHTML = `<div class="card"><div class="sm-row sp" style="margin-bottom:12px"><button class="sm-t" data-act="qmode" data-v="base">← 목록으로</button><span class="sm-mut">${x.id}번 · ${esc(x.t)} · ${['', '쉬움', '보통', '어려움'][x.lv]}</span></div><p class="sm-q">${esc(x.q)}</p>
      <div class="sm-row" style="margin:14px 0"><span class="sm-mut">자료 열기</span>${x.ch && (x.ch.o || done) && x.t !== '차트 읽기' ? `<button class="sm-chip" data-act="bmat" data-v="ch" aria-pressed="${s.mat === 'ch'}">그날까지의 차트</button>` : ''}${x.k.map(k => `<button class="sm-chip" data-act="term" data-v="${esc(k)}">${esc(k)}</button>`).join('')}</div>
      ${x.ch && (x.t === '차트 읽기' || x.t === '숲 보기' || s.mat === 'ch' || done) ? '<div id="smChart"></div>' : ''}
      <div class="sm-opt">${x.o.map((o, i) => `<button data-act="ans" data-v="${i}" ${done ? 'disabled' : ''} class="${done ? i === x.a ? 'ok' : i === s.a ? 'no' : '' : ''}">${done && i === x.a ? '정답 · ' : done && i === s.a ? '내 답 · ' : ''}${esc(o)}</button>`).join('')}</div>
      ${done ? `<h2 class="${s.a === x.a ? 'sm-ok' : 'sm-no'}">${s.a === x.a ? '맞았어요' : '틀렸어요'}</h2><p class="sm-lead">${esc(x.w)}</p><h3>근거가 된 숫자</h3><ul class="sm-l">${x.e.map(e => `<li>${esc(e)}</li>`).join('')}</ul>${x.af ? `<p><b>그 뒤에는</b> ${esc(x.af)}</p>` : ''}<div class="sm-box"><p><b>다음에 이렇게 보세요</b><br>${esc(x.tip)}</p></div>${srcs(x.s)}
      <div class="sm-row" style="margin-top:20px">${x.id < Q.q.length ? `<button class="btn pri" data-act="base" data-v="${x.id + 1}">다음 문제</button>` : ''}${x.fl ? `<button class="btn" data-act="flowgo" data-v="${esc(x.fl)}">주식 흐름 분석에서 보기</button>` : ''}<button class="btn" data-act="redo">다시 풀기</button></div>` : ''}</div>` + (done ? baseV3(s) : '<p class="sm-mut" style="padding:0 4px">답을 고르면 이 문제를 낙관·중립·비관 세 입장에서 어떻게 읽는지 보여 줘요. 먼저 보면 답이 드러나서 뒤에 뒀어요.</p>');
    paintBase(); if (done) SimView.paint();
  }
  function baseV3(s) {
    const x = s.x, h = x.ch, W = s.W, c = !h ? null : W.line || h.c, k = W.line ? W.c : h?.cut, b = c?.[k];
    const o = s.v3 ??= { v: W.v, view: { bull: W.t[0], mid: W.t[1], bear: W.t[2] }, kind: W.line ? 'ix' : 'base', noPick: 1 }; if (W.v && c) Object.assign(o, { pre: SimView.rel(c, k - 60, k, b), real: c.length > k + 126 ? SimView.rel(c, k + 1, k + 126, b) : null, label: `${W.n} 앞날의 폭` }); SimView.set(o); return SimView.card(o);
  }
  function paintBase() {
    const el = $('#smChart', box), s = S, h = s.x.ch; if (!el) return; const done = s.a != null, dates = Q.days.slice(h.a, h.a + (h.line || h.c).length);
    if (h.line) { const n = done ? h.line.length : h.cut + 1; U.lines(el, { x: dates.slice(0, n), S: [{ n: h.name, v: h.line.slice(0, n), c: 'var(--nav)' }], cut: done ? h.cut : null, label: h.name + ' 흐름' }); el.insertAdjacentHTML('beforeend', `<p class="sm-mut">${esc(h.name)}${h.name === '코스피' ? '' : ' 업종. 기준일을 100으로 본 값이에요'}</p>`); return; }
    const last = done ? h.c.length - 1 : h.cut; U.candle(el, { B: { dates, o: h.o, h: h.h, l: h.l, c: h.c, v: h.v }, last, n: last + 1, cut: done ? h.cut : null, ma: h.ma, pts: h.mk.map(([i, t]) => ({ i, p: h.c[i], t })), poly: h.mk.length > 2 && h.mk[0][1] !== 'A' ? h.mk.map(([i]) => [i, h.c[i]]) : null });
  }

  /* ---------- 내 실력 ---------- */
  const st = L => { if (!L.length) return ''; const W = SimView.N, n = [0, 0, 0], ok = [0, 0, 0], re = [0, 0, 0]; for (const r of L) { const z = r.real; n[r.a.sv]++; re[z]++; if (z === r.a.sv) ok[z]++; } return `<div class="card"><h2>나는 어느 쪽으로 기우나</h2><div class="scroll"><table class="sm-tb"><thead><tr><th>입장</th><th class="r">내가 고른 횟수</th><th class="r">그중 맞은 것</th><th class="r">실제로 그렇게 된 횟수</th></tr></thead><tbody>${W.map((w, k) => `<tr><td><b>${w}</b></td><td class="r num">${n[k]}</td><td class="r num">${ok[k]}</td><td class="r num">${re[k]}</td></tr>`).join('')}</tbody></table></div><p class="sm-mut">고른 횟수가 실제 횟수보다 훨씬 많은 쪽이 내가 기우는 쪽이에요. 다음에는 반대쪽 근거를 먼저 읽어 보세요.</p></div>`; };
  async function me() {
    C = await json('data/case.json'); Q = await json('data/quiz.json'); const W = await SimView.Q(); const X = C.q.map(x => ({ x, a: A('c' + x.id) })).filter(r => r.a?.sc), Y = Q.q.map(x => ({ x, a: A('q' + x.id) })).filter(r => r.a), rate = (L, f) => L.length ? 100 * L.filter(f).length / L.length : null;
    if (!X.length && !Y.length) { box.innerHTML = head() + '<div class="card"><h2>아직 푼 문제가 없어요</h2><p>문제를 풀면 어느 기간을 잘 맞히는지, 어떤 근거가 잘 통했는지, 자료를 열고 풀었을 때 얼마나 나아지는지 보여 줘요.</p><button class="btn pri" data-act="case" data-v="1">첫 문제 풀기</button></div>'; return; }
    const hz = HZ.map((_, q) => ({ n: HN[q] + ' 뒤', v: rate(X, r => Math.sign(r.x.ret[q]) === r.a.d[q]) ?? 0, u: 50 })), opn = r => r.a.open?.length, hit = r => r.a.sc.h / 48 * 100, avg = L => L.length ? L.reduce((a, b) => a + b, 0) / L.length : null, rs = {}; for (const r of X) for (const k of r.a.rs || []) (rs[k] ??= []).push(hit(r));
    const K = {}; for (const r of Y) (K[r.x.t] ??= []).push(r.a.ok), 0; const wk = {}; for (const r of Y) if (!r.a.ok) for (const k of r.x.k) wk[k] = (wk[k] || 0) + 1; const pl = X.map(r => r.a.sc.p), w = Object.entries(wk).sort((a, b) => b[1] - a[1]).slice(0, 8), pr = (L, u) => L.map(([n, a, b]) => `<tr><td>${n}</td><td class="r num">${a.length ? avg(a).toFixed(0) + u : '-'} <span class="sm-mut">(${a.length}문제)</span></td><td class="r num">${b.length ? avg(b).toFixed(0) + u : '-'} <span class="sm-mut">(${b.length}문제)</span></td></tr>`).join('');
    box.innerHTML = head() + `<div class="card"><h2>내 실력</h2><div class="sm-kpi"><div><span>실전 예측 평균</span><b>${X.length ? avg(X.map(r => r.a.sc.t)).toFixed(0) + '점' : '-'}</b></div><div><span>방향 맞힌 비율</span><b>${X.length ? avg(X.map(hit)).toFixed(0) + '%' : '-'}</b></div><div><span>계획 점수</span><b>${pl.length ? avg(pl).toFixed(0) + ' / 20' : '-'}</b></div><div><span>기초 문제 정답률</span><b>${Y.length ? rate(Y, r => r.a.ok).toFixed(0) + '%' : '-'}</b></div></div>
      <h3>자료를 열고 풀었을 때와 안 열고 풀었을 때</h3><div class="scroll"><table class="sm-tb"><thead><tr><th></th><th class="r">자료를 열고</th><th class="r">안 열고</th></tr></thead><tbody>${pr([['실전 예측 점수', X.filter(opn).map(r => r.a.sc.t), X.filter(r => !opn(r)).map(r => r.a.sc.t)]], '점')}${pr([['기초 문제 정답률', Y.filter(opn).map(r => r.a.ok ? 100 : 0), Y.filter(r => !opn(r)).map(r => r.a.ok ? 100 : 0)]], '%')}</tbody></table></div><p class="sm-mut">문제 수가 적으면 차이가 우연일 수 있어요. 한쪽에 20문제는 쌓인 뒤에 견줘 보세요.</p></div>
      ${X.length ? `<div class="card"><h2>기간별로 방향을 맞힌 비율</h2><p class="sm-mut">세로 선은 동전 던지기(50%)예요.</p>${U.bars(hz, { zero: false, max: 100, fmt: v => v.toFixed(0) + '%' })}</div>${Object.keys(rs).length ? `<div class="card"><h2>내가 고른 근거와 정답률</h2>${U.bars(Object.entries(rs).map(([n, L]) => ({ n: `${n} (${L.length})`, v: avg(L), u: 50 })).sort((a, b) => b.v - a.v), { zero: false, max: 100, fmt: v => v.toFixed(0) + '%' })}</div>` : ''}` : ''}
      ${st(X.filter(r => r.a.sv != null && W.c[r.x.id]).map(r => ({ ...r, real: W.c[r.x.id].real })))}
      ${Y.length ? `<div class="card"><h2>기초 문제 분야별 정답률</h2>${U.bars(Object.entries(K).map(([n, L]) => ({ n: `${n} (${L.length})`, v: 100 * L.filter(Boolean).length / L.length })), { zero: false, max: 100, fmt: v => v.toFixed(0) + '%' })}${w.length ? `<h3 style="margin-top:18px">틀린 문제에 많이 나온 말</h3><p class="sm-mut">눌러서 바로 찾아보세요.</p><div class="sm-row">${w.map(([k, n]) => `<button class="sm-chip" data-act="term" data-v="${esc(k)}">${esc(k)} ${n}번</button>`).join('')}</div>` : ''}</div>` : ''}`;
  }

  const home = () => mode === 'why' ? SimHist.quiz(box, head()).catch(e => { console.error(e); box.innerHTML = head() + '<div class="card"><h2>원인 자료를 불러오지 못했어요</h2><p>잠시 뒤에 다시 열어 주세요.</p></div>'; }) : mode === 'view' ? SimView.outlook(box, head()).catch(e => { console.error(e); box.innerHTML = head() + '<div class="card"><h2>전망 자료를 불러오지 못했어요</h2><p>잠시 뒤에 다시 열어 주세요.</p></div>'; }) : mode === 'case' ? list() : mode === 'base' ? baseList() : mode === 'today' ? today() : me();
  Object.assign(act, {
    qmode: v => { mode = v; ls.set('qmode', v); S = null; home(); }, case: v => openCase(+v), base: v => openBase(+v), today: v => openToday(v), left: () => { filt.left = !filt.left; home(); }, bt: v => { filt.t = v; home(); },
    view: v => { S.view = v; for (const b of $$('[data-act=view]', box)) b.setAttribute('aria-pressed', b.dataset.v === v); paint(); }, ov: (v, b) => { S.ov[v] = !S.ov[v]; b.setAttribute('aria-pressed', S.ov[v]); paint(); }, sub: v => { S.sub = S.sub === v ? '' : v; for (const b of $$('[data-act=sub]', box)) b.setAttribute('aria-pressed', b.dataset.v === S.sub); paint(); },
    mat: v => { S.mat = S.mat === v ? null : v; if (S.mat) S.open.add(v); step(); }, bmat: v => { S.mat = S.mat === v ? null : v; if (S.mat) S.open.add(v); drawBase(); },
    ud: (v, b) => { S.d[+b.dataset.q] = +v; for (const z of $$(`[data-act=ud][data-q="${b.dataset.q}"]`, box)) z.setAttribute('aria-pressed', z === b); }, wn: (v, b) => { S.w[+b.dataset.q] = +v; for (const z of $$(`[data-act=wn][data-q="${b.dataset.q}"]`, box)) z.setAttribute('aria-pressed', z === b); }, rs: (v, b) => { S.rs = S.rs.includes(v) ? S.rs.filter(x => x !== v) : [...S.rs, v]; b.setAttribute('aria-pressed', S.rs.includes(v)); },
    submit: async () => {
      const m = $('#smMsg', box); if (S.d.some(v => !v)) { m.textContent = '6개 기간을 모두 골라 주세요.'; return; } if (S.w.some(v => v == null)) { m.textContent = '가장 비싼 때와 가장 싼 때를 골라 주세요.'; return; } if ((S.plan.how === 'dip' || S.plan.how === 'brk') && !(S.plan.px > 0)) { m.textContent = '살 가격을 넣어 주세요.'; return; }
      if (S.k === 'today') { await Store.put(S.id, { c: S.x.c, n: S.x.n, day: S.B.dates[S.cut], px: S.B.c[S.cut], d: S.d, w: S.w, plan: S.plan, rs: S.rs, sv: S.v3?.pick ?? null, open: [...S.open], ts: Date.now() }); toast('예측을 저장했어요. 날이 지나면 자동으로 채점해요.'); mode = 'today'; today(); return; }
      S.R = runPlan(S.B, S.cut, S.plan); S.st = S.x.why?.quiz ? 'why' : 'done'; S.view = S.view === 'w' || S.view === 'm' ? '120' : S.view; draw(); scrollTo({ top: box.getBoundingClientRect().top + scrollY - 130 });
    },
    why: v => { S.why = +v; S.st = 'done'; const y = scrollY; draw(); scrollTo({ top: y }); }, redo: () => { if (S.k === 'base') { S.a = null; S.open = new Set(); S.mat = null; drawBase(); } else { S.st = 'ask'; S.d = Array(6).fill(0); S.w = [null, null]; S.rs = []; S.why = null; S.open = new Set(); S.mat = null; S.tot = null; if (S.v3) S.v3.pick = null; Store.a.set(S.id, {}); draw(); } scrollTo({ top: box.getBoundingClientRect().top + scrollY - 130 }); },
    ans: v => { S.a = +v; Store.put(S.id, { a: S.a, ok: S.a === S.x.a, open: [...S.open], ts: Date.now() }); drawBase(); }, flowgo: v => U.go('flow', { ev: v }), replay: v => U.go('trade', { replay: +v }),
    fdel: async v => { Store.a.delete(v); ls.set('a', Object.fromEntries(Store.a)); try { await Store.db?.doc('sim/learn/a/' + v).delete(); } catch { toast('지우지 못했어요.'); } today(); },
  });
  V.quiz = {
    show(b, arg) { box = b; b.onchange = ch; b.oninput = inp; if (arg?.case) return openCase(arg.case); if (S) { S.k === 'base' ? drawBase() : draw(); return; } return home(); }, redraw: () => S ? S.k === 'base' ? (paintBase(), S.a != null && SimView.paint()) : paint() : SimView.paint(), opened: k => S?.open?.add(k), runPlan, planScore,
  };
  const ch = e => { const k = e.target.dataset.ch; if (!k) return; if (k === 'sec') { filt.sec = e.target.value; list(); return; } const v = e.target.value; S.showPlan = true; if (k === 'how') { S.plan.how = v; const c = S.B.c[S.cut]; const ft = S.x.cur ? p => Math.floor(p * 100 + 1e-6) / 100 : SimCore.floorTick; S.plan.px = v === 'dip' ? ft(c * .95) : v === 'brk' ? ft(c * 1.05) : 0; step(); } else { S.plan[k] = +String(v).replace(/[^\d.]/g, ''); paint(); rr(); } };
  const inp = e => { const k = e.target.dataset.in; if (!k) return; S.plan[k] = +e.target.value; S.showPlan = true; $(k === 'tp' ? '#smTp' : '#smSl', box).textContent = (k === 'tp' ? '+' : '−') + e.target.value + '%'; paint(); rr(); };
  Store.subs.add(() => { if (!S && box?.isConnected && box.offsetParent && $('[data-act=qmode]', box)) home(); });
})();
