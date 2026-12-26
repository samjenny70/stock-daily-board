/* 가상 매매의 주문 계산: 시간대 · 호가 · 정정 · 예수금 · 기간별 손익 · 매매 문제 채점 · 과제 · 되짚기 거르기. 화면은 그리지 않는다 */
(() => {
  const K = globalThis.SimCore, DAY = 864e5;
  const week = d => new Date(d + 'T00:00:00Z').getUTCDay();

  /* ---------- 시간대 (한국투자증권 모의투자 이용안내의 시간표. 공휴일은 알 수 없다) ---------- */
  function session(ts) {
    const k = K.kst(ts), m = k.m, off = k.w === 0 || k.w === 6;
    if (off) return { k: 'off', n: '쉬는 날', t: '지금 넣은 주문은 다음 거래일에 처리해요.' };
    if (m < 450) return { k: 'rsv', n: '예약주문 시간', t: '지금 넣은 주문은 장이 열리면 처리해요.' };
    if (m < 510) return { k: 'wait', n: '장 준비 시간', t: '08:30부터 동시호가가 시작돼요.' };
    if (m < 540) return { k: 'auc', n: '장 시작 동시호가', t: '주문을 모아 09:00에 한 가격으로 체결해요.' };
    if (m < 920) return { k: 'reg', n: '정규장', t: '보드 시세는 한 시간마다 새로워져요.' };
    if (m < 930) return { k: 'auc', n: '장 마감 동시호가', t: '주문을 모아 15:30에 한 가격으로 체결해요.' };
    if (m < 940) return { k: 'wait', n: '장 마감 정리 시간', t: '15:40부터 예약주문 시간이에요.' };
    return { k: 'rsv', n: '예약주문 시간', t: '지금 넣은 주문은 다음 거래일에 처리해요.' };
  }

  /* ---------- 호가창 ---------- */
  /* 저장된 5단계 호가의 날짜가 시세 날짜와 같고 장중이 아니면 그대로 쓴다. 아니면 가격 칸만 만들고 잔량은 비운다 */
  function ladder(qt, ob, obDay) {
    const ok = r => Array.isArray(r) && r[0] > 0, sell = (ob?.sell || []).filter(ok), buy = (ob?.buy || []).filter(ok);
    if (!qt.live && obDay === qt.day && (sell.length || buy.length)) return { real: true, sell: sell.map(r => ({ p: r[0], q: r[1] })), buy: buy.map(r => ({ p: r[0], q: r[1] })), ts: ob.ts, tb: ob.tb };
    const L = K.limits(qt.next || qt.base || qt.p), S = [], B = [];
    for (let i = 5; i >= 1; i--) { const p = K.step(qt.p, i); if (p <= L.up) S.push({ p, q: null }); }
    for (let i = 0; i < 5; i++) { const p = K.step(qt.p, -i); if (p >= L.dn && p > 0) B.push({ p, q: null }); }
    return { real: false, sell: S, buy: B };
  }
  /* 최유리: 상대편의 가장 좋은 값, 최우선: 내 편의 가장 앞선 값 */
  function kindPrice(kind, side, lad, qt) {
    const low = lad.sell.length ? Math.min(...lad.sell.map(r => r.p)) : 0, high = lad.buy.length ? Math.max(...lad.buy.map(r => r.p)) : 0;
    return ((kind === 'best') === (side === 'B') ? low : high) || qt.p;
  }

  /* ---------- 정정 ---------- */
  function amend(o, { p, q, valid }, qt, feeBp, now) {
    const y = { ...o, q: q || o.q, ts: now, ts0: o.ts0 || o.ts, hist: [{ at: now, p: o.p, q: o.q }, ...(o.hist || [])].slice(0, 20) };
    if (o.type !== 'mkt') { y.p = p || o.p; if (valid) y.valid = valid; if (y.p !== o.p) delete y.kind; }
    y.q0 = qt ? { p: qt.p, live: !!qt.live, d: qt.day, h: qt.h ?? null, l: qt.l ?? null } : null;
    y.rsv = K.reserve(y, qt, feeBp);
    for (const k in y) if (y[k] === undefined) delete y[k];
    return y;
  }

  /* ---------- 예수금: 산 돈과 판 돈은 체결한 날부터 세 번째 거래일(D+2)에 오간다 ---------- */
  function addTrading(d, n, days = []) { // 아는 거래일은 그대로, 앞날은 주말만 빼고 센다
    const last = days.at(-1) || '';
    while (n > 0) { d = K.addDays(d, 1); if (d <= last && d >= days[0] ? days.includes(d) : week(d) % 6 !== 0) n--; }
    return d;
  }
  function deposits(acct, orders, now, days = []) {
    const S = K.fold(acct, orders), today = K.kst(now).d, d1 = addTrading(today, 1, days), d2 = addTrading(today, 2, days);
    let w1 = 0, w2 = 0;
    for (const { o, f } of S.trades) { const net = o.side === 'B' ? -(f.amt + f.fee) : f.amt - f.fee - f.tax, s = addTrading(f.d, 2, days); if (s > today) w1 += net; if (s > d1) w2 += net; }
    return { d0: S.cash - w1, d1: S.cash - w2, d2: S.cash, day1: d1, day2: d2 };
  }

  /* ---------- 기간별 손익 ---------- */
  function periods(trades, P, start) {
    const make = n => {
      const M = new Map(), at = k => M.get(k) || M.set(k, { k, pnl: 0, sells: 0, wins: 0, buy: 0, sell: 0, cost: 0, end: null, chg: null }).get(k);
      for (const { o, f, pnl } of trades) { const x = at(f.d.slice(0, n)); x.cost += f.fee + (f.tax || 0); if (o.side === 'B') x.buy += f.amt; else { x.sell += f.amt; x.sells++; x.pnl += pnl; if (pnl > 0) x.wins++; } }
      let prev = start, cur = null;
      for (const p of P || []) { const k = p.d.slice(0, n); if (cur && cur.k !== k) prev = cur.end; cur = at(k); cur.end = p.v; cur.chg = p.v - prev; cur.pct = prev ? (p.v / prev - 1) * 100 : 0; }
      return [...M.values()].sort((a, b) => a.k < b.k ? 1 : -1);
    };
    return { day: make(10), month: make(7) };
  }

  /* ---------- 투자 기간 ---------- */
  function endDay(acct) {
    if (!acct?.months) return null;
    const [y, m, d] = K.kst(acct.ep).d.split('-').map(Number), last = new Date(Date.UTC(y, m - 1 + acct.months + 1, 0)).getUTCDate();
    return new Date(Date.UTC(y, m - 1 + acct.months, Math.min(d, last))).toISOString().slice(0, 10);
  }
  const ended = (acct, now) => { const e = endDay(acct); return !!e && K.kst(now).d > e; };

  /* ---------- 매매 문제 채점 ---------- */
  const FLAT = 2; // ±2% 안은 '비슷'
  const dirOf = r => r > FLAT ? 'up' : r < -FLAT ? 'down' : 'flat';
  function grade(o, bars, orders) {
    const g = o.plan; if (!g) return null;
    if (o.status === 'open') return { state: 'wait' };
    if (o.status !== 'filled' || !o.fill) return { state: 'none' };
    const i = bars.findIndex(b => b.d >= o.fill.d), n = g.n || 5;
    if (i < 0) return { state: 'run', left: n };
    // 체결일의 봉이 아직 없으면 첫 봉은 이미 하루 뒤다
    const s = bars[i].d === o.fill.d ? i : i - 1, z = Math.min(bars.length - 1, s + n), r = (bars[z].c / o.fill.p - 1) * 100, left = s + n - z;
    const out = { state: left > 0 ? 'run' : 'done', left, r, day: bars[z].d, dir: dirOf(r) };
    if (!left) out.ok = out.dir === g.x;
    if (o.side === 'B' && g.sp > 0) {
      const line = o.fill.p * (1 - g.sp / 100), h = bars.findIndex((b, j) => j > s && b.l <= line); out.line = line;
      if (h < 0) out.stop = 'safe';
      else {
        const sells = orders.filter(x => x.ep === o.ep && x.c === o.c && x.side === 'S' && x.status === 'filled' && x.fill && x.fill.ts > o.fill.ts), next = bars[h + 1]?.d;
        out.hit = bars[h].d;
        out.stop = sells.some(x => x.fill.d < out.hit) ? 'out' : sells.some(x => x.fill.d === out.hit || x.fill.d === next) ? 'kept' : next ? 'broken' : 'due';
      }
    }
    return out;
  }

  /* ---------- 단계별 과제 ---------- */
  function tasks(acct, orders, grades = []) { // grades: [{o, g}]
    const O = orders.filter(o => o.ep === acct.ep), F = O.filter(o => o.status === 'filled' && o.fill), T = acct.tasks || {}, S = K.fold(acct, orders);
    const byDay = {}; for (const o of F) if (o.side === 'B') (byDay[o.c] ||= new Set()).add(o.fill.d);
    const px = [...S.pos.values()], inv = px.reduce((a, x) => a + x.cost, 0), done = grades.filter(x => x.g?.state === 'done').length;
    return [
      { id: 'mkt', lv: 1, t: '시장가로 1주 사기', d: '시장가는 값을 정하지 않아요. 체결된 뒤 주문할 때 본 값과 얼마나 다른지 비교해 보세요.', ok: F.some(o => o.side === 'B' && o.type === 'mkt'), go: 'mkt' },
      { id: 'lim', lv: 1, t: '지정가로 체결시키기', d: '원하는 값을 정해 두고 그 값에 닿을 때까지 기다려 보세요. 닿지 않으면 체결되지 않아요.', ok: F.some(o => o.type === 'lim'), go: 'lim' },
      { id: 'tick', lv: 1, t: '호가 단위 문제 풀기', d: '값이 비쌀수록 한 칸의 크기가 커져요. 주문할 수 있는 값을 골라 보세요.', ok: !!T.tick, quiz: 'tick' },
      { id: 'amend', lv: 2, t: '기다리는 주문 정정하기', d: '값이나 수량을 바꾸면 주문을 새로 넣은 것처럼 줄의 맨 뒤로 가요.', ok: O.some(o => o.hist?.length), go: 'fix' },
      { id: 'cancel', lv: 2, t: '기다리는 주문 취소하기', d: '취소하면 묶여 있던 돈이 바로 풀려요.', ok: O.some(o => o.status === 'cancelled'), go: 'fix' },
      { id: 'cost', lv: 2, t: '비용 계산 문제 풀기', d: '사고팔 때 드는 수수료와 세금을 직접 계산해 보세요.', ok: !!T.cost, quiz: 'cost' },
      { id: 'split', lv: 3, t: '다른 날 두 번에 나눠 사기', d: '같은 종목을 서로 다른 날에 나눠 사고 평균 산 값이 어떻게 바뀌는지 보세요.', ok: Object.values(byDay).some(s => s.size > 1), go: 'lim' },
      { id: 'stop', lv: 3, t: '손절 예약 걸어 두기', d: '가진 주식에 이 값 아래로 내리면 판다는 예약을 걸어 보세요. 우리 연습용 기능이에요.', ok: O.some(o => o.type === 'stop'), go: 'stop' },
      { id: 'keep', lv: 3, t: '손절 계획 지키기', d: '매매 문제에서 정한 손절선에 닿으면 그날이나 다음 거래일에 파는지 봐요.', ok: grades.some(x => x.g?.stop === 'kept'), go: 'plan' },
      { id: 'div', lv: 4, t: '세 종목에 나눠 담기', d: '세 종목 넘게 갖고, 한 종목에 들인 돈이 전체 주식의 40%를 넘지 않게 해 보세요.', ok: px.length >= 3 && Math.max(...px.map(x => x.cost)) / inv <= .4, go: 'lim' },
      { id: 'plan5', lv: 4, t: `매매 문제 5개 채점받기 (${Math.min(done, 5)}/5)`, d: '근거와 예상을 고르고 산 뒤 5거래일이 지나면 채점돼요.', ok: done >= 5, go: 'plan' },
    ];
  }
  /* 문제형 과제: 정답은 계산으로 낸다 */
  function quiz(kind, rnd = Math.random) {
    if (kind === 'tick') {
      const b = [3000, 12000, 35000, 120000, 300000][Math.floor(rnd() * 5)], u = K.tick(b), a = b + u * (1 + Math.floor(rnd() * 8)), half = u / 2;
      const O = [a, a + (u > 5 ? half : 2), a + u + (u > 5 ? half / 5 || 1 : 3)].map(v => Math.round(v)), o = [...new Set(O)];
      const k = Math.floor(rnd() * o.length); [o[0], o[k]] = [o[k], o[0]];
      return { q: '아래에서 실제로 주문할 수 있는 값은 어느 것일까요?', o, a: o.indexOf(a), w: `이 가격대는 ${u.toLocaleString()}원 단위로만 주문할 수 있어요.` };
    }
    const p = [10000, 20000, 50000][Math.floor(rnd() * 3)], q = [10, 50, 100][Math.floor(rnd() * 3)], amt = p * q, c = K.cost('S', amt, 'KOSPI', '2026-06-01', 1.42), a = c.fee + c.tax;
    const o = [a, c.fee, a * 3]; const k = Math.floor(rnd() * 3); [o[0], o[k]] = [o[k], o[0]];
    return { q: `코스피 종목 ${q}주를 ${p.toLocaleString()}원에 팔았어요. 수수료 0.0142%와 2026년 세금 0.20%를 합하면 얼마일까요?`, o, a: o.indexOf(a), w: `판 돈 ${amt.toLocaleString()}원에서 수수료 ${c.fee.toLocaleString()}원과 세금 ${c.tax.toLocaleString()}원을 빼요. 이익이 없어도 세금은 내요.` };
  }

  /* ---------- 되짚기 글 거르기: 권하는 말과 우리가 준 자료에 없는 숫자가 든 문장은 버린다 ---------- */
  const BAN = /(매수|매도|사|팔|추가로 사|들고 가|보유하)(는 것이|는 게|는 편이)? ?(좋|낫|유리)|(사|파|팔|매수하|매도하|보유하)(세요|십시오|시길|야 합니다|야 해요)|추천|권합|권해|권장|목표가|확실|보장|반드시 (오|내)|무조건|수익을 낼 수|오를 것|내릴 것|상승할 것|하락할 것/;
  const nums = t => (String(t).match(/\d[\d,]*(?:\.\d+)?/g) || []).map(x => +x.replace(/,/g, ''));
  function cleanReview(v, source) {
    const has = new Set(nums(source)), pick = (a, n) => (Array.isArray(a) ? a : []).filter(x => typeof x === 'string').map(x => x.replace(/\s+/g, ' ').trim().slice(0, 220)).filter(x => x && !BAN.test(x) && nums(x.replace(/[1-9] ?(가지|번째|단계)/g, '')).every(k => has.has(k))).slice(0, n);
    const r = { see: pick(v?.see, 4), check: pick(v?.check, 4), ask: pick(v?.ask, 3) };
    return r.see.length + r.check.length + r.ask.length ? r : null;
  }

  globalThis.SimOrder = { session, ladder, kindPrice, amend, addTrading, deposits, periods, endDay, ended, grade, dirOf, FLAT, tasks, quiz, cleanReview };
})();
