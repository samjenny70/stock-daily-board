/* 모의투자 핵심 계산 (화면 없음). 가상 거래만 다룬다.
   - 돈과 수량은 모두 정수(원, 주). 계좌 상태는 따로 저장하지 않고 '체결된 주문'을 차례로 더해 계산한다.
   - 규칙의 출처: 한국거래소 매매거래제도(호가가격단위, 가격제한폭, 거래시간), 증권거래세법 시행령 제5조, 농어촌특별세 0.15% */
(() => {
  const DAY = 864e5, KST = 9 * 36e5;
  const OPEN = 540, CLOSE = 930, SETTLE = 940; // 09:00, 15:30, 자료가 들어오는 15:40
  const pad = n => String(n).padStart(2, '0');
  const kst = ts => {
    const d = new Date(ts + KST);
    return { d: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`, m: d.getUTCHours() * 60 + d.getUTCMinutes(), w: d.getUTCDay() };
  };
  const tsOf = (day, min) => Date.parse(day + 'T00:00:00Z') - KST + min * 6e4;
  const addDays = (day, n) => new Date(Date.parse(day + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
  const asofTs = s => { const x = /^(\d{4}-\d\d-\d\d) (\d\d):(\d\d)/.exec(s || ''); return x ? tsOf(x[1], +x[2] * 60 + +x[3]) : 0; };

  /* ---------- 가격 규칙 ---------- */
  const TICKS = [[2000, 1], [5000, 5], [20000, 10], [50000, 50], [200000, 100], [500000, 500], [Infinity, 1000]];
  const tick = p => TICKS.find(([lim]) => p < lim)[1];
  const floorTick = p => Math.floor(p / tick(p)) * tick(p);
  const onTick = p => Number.isInteger(p) && p > 0 && p % tick(p) === 0;
  const step = (p, n) => { // 호가를 n칸 위(+)나 아래(-)로
    for (let i = 0; i < Math.abs(n); i++) {
      if (n > 0) p = floorTick(p) + tick(floorTick(p));
      else { const t = tick(Math.max(1, p - 1)), q = Math.ceil(p / t) * t - t; p = Math.max(1, q); }
    }
    return p;
  };
  const limits = base => { const t = tick(base), w = Math.floor(Math.floor(base * 3 / 10) / t) * t; return { up: floorTick(base + w), dn: Math.max(1, floorTick(base - w)) }; };

  /* ---------- 비용 (만분율) ---------- */
  const TAX = [ // 매도할 때만. from부터 적용. 늦은 날짜를 앞에 둔다
    { from: '2026-01-01', KOSPI: { stt: 5, rural: 15 }, KOSDAQ: { stt: 20, rural: 0 } },
  ];
  const taxRate = (m, day) => { const r = TAX.find(x => x.from <= day) || TAX.at(-1); return r[m] || r.KOSDAQ; };
  const part = (amt, bp) => Math.floor(amt * bp / 1e4 + 1e-7); // 원 미만은 버림
  const cost = (side, amt, m, day, feeBp) => {
    const fee = part(amt, feeBp), r = taxRate(m, day);
    return { fee, tax: side === 'S' ? part(amt, r.stt) + part(amt, r.rural) : 0 };
  };

  /* ---------- 일봉 ---------- */
  function unpack(p) {
    if (!p?.c?.length) return [];
    const out = []; let d = `${p.t0.slice(0, 4)}-${p.t0.slice(4, 6)}-${p.t0.slice(6, 8)}`, c = 0;
    for (let i = 0; i < p.c.length; i++) {
      if (i) d = addDays(d, p.g[i]);
      c = i ? c + p.c[i] : p.c[0];
      out.push({ d, o: c + p.o[i], h: c + p.h[i], l: c + p.l[i], c, v: p.v[i] });
    }
    return out;
  }

  /* ---------- 지금 시세 ---------- */
  function market(stocks, now) {
    const t = kst(now), q = asofTs(stocks?.asof), qd = kst(q);
    const live = !!stocks?.live && qd.d === t.d && t.m >= OPEN && t.m < CLOSE;
    const phase = t.w % 6 === 0 ? 'post' : t.m < OPEN ? 'pre' : t.m < CLOSE ? 'in' : 'post';
    return { now, day: t.d, min: t.m, phase, live, asof: stocks?.asof || '', asofTs: q };
  }
  /* 화면에 쓰는 가격: 장중이면 마지막 갱신 현재가, 아니면 한국거래소 확정 종가(시간외 가격은 쓰지 않음) */
  function quote(it, stocks, now = Date.now()) {
    if (!it) return null;
    // 장중 자료가 지금 장의 것일 때만 '장중 가격'이다. 장이 끝났는데 종가가 아직 안 들어왔으면(stale) 확정된 가격이 아니다
    const live = market(stocks, now).live, stale = !!stocks?.live && !live, p = live || stale ? it.p : (it.pc ?? it.p);
    if (!(p > 0)) return null;
    const day = live || stale ? kst(asofTs(stocks.asof)).d : String(it.pcd || '').replace(/^(\d{4})(\d\d)(\d\d)$/, '$1-$2-$3');
    const base = it.base > 0 ? it.base : p;
    return { p, base, d: p - base, r: (p / base - 1) * 100, h: it.h, l: it.l, o: it.o, v: it.v, live, stale, day, next: live ? base : p, halted: !it.v };
  }

  /* ---------- 체결 규칙 ----------
     o: {ts, side:'B'|'S', type:'mkt'|'lim'|'stop', p, q, valid:'day'|'gtc', q0}
     돌려주는 값: null(계속 대기) | {fill:{px,d,ts,how}} | {end:'expired'} */
  const slipPx = (side, p, n) => step(p, side === 'B' ? n : -n);
  const clamp = (px, base) => { if (!(base > 0)) return px; const L = limits(base); return Math.max(L.dn, Math.min(L.up, px)); };
  function touch(o, b, slip, base) { // 주문보다 뒤에 시작한 하루 봉 전체. base = 전날 종가
    const at = (px, how, min) => ({ px: how === 'stop' ? clamp(px, base) : px, how, d: b.d, ts: tsOf(b.d, min) });
    if (!b.v || !(b.o > 0)) return null; // 거래 없는 날
    if (base > 0 && b.h === b.l) { const L = limits(base); if (o.side === 'B' ? b.l >= L.up : b.h <= L.dn) return null; } // 하루 내내 상한가(사기)·하한가(팔기)에 묶이면 체결되지 않는다
    if (o.type === 'mkt') return at(b.o, 'open', OPEN);
    if (o.type === 'stop') return b.o <= o.p ? at(b.o, 'gap', OPEN) : b.l <= o.p ? at(Math.max(b.l, slipPx('S', o.p, slip)), 'stop', 720) : null;
    if (o.side === 'B') return b.o <= o.p ? at(b.o, 'gap', OPEN) : b.l <= o.p ? at(o.p, 'limit', 720) : null;
    return b.o >= o.p ? at(b.o, 'gap', OPEN) : b.h >= o.p ? at(o.p, 'limit', 720) : null;
  }
  function evalOrder(o, { bars, item, stocks, now, slip = 1 }) {
    const t0 = kst(o.ts), nowK = kst(now), phase = t0.w % 6 === 0 ? 'post' : t0.m < OPEN ? 'pre' : t0.m < CLOSE ? 'in' : 'post';
    const until = o.valid === 'day' ? null : addDays(t0.d, 30);
    const done = (bars || []).filter(b => b.d < nowK.d || nowK.m >= SETTLE); // 아직 안 끝난 오늘 봉은 쓰지 않는다
    const M = stocks ? market(stocks, now) : null;
    const live = item && M && stocks.live && M.asofTs > o.ts ? { d: kst(M.asofTs).d, ts: M.asofTs, p: item.p, h: item.h, l: item.l, o: item.o, v: item.v } : null;
    const same = o.q0?.live && o.q0.d === t0.d ? o.q0 : null; // 주문할 때 본 그날의 고가·저가
    const base0 = item?.base, mid = (x, ts, how) => { // 주문한 날의 나머지 시간: 주문 뒤에 새로 생긴 고가·저가나 지금 가격으로만 판단
      if (!x.v) return null;
      const lo = same && x.l < same.l ? Math.min(x.l, x.p) : x.p, hi = same && x.h > same.h ? Math.max(x.h, x.p) : x.p;
      const at = px => ({ px, how, d: x.d, ts });
      if (o.type === 'mkt') return at(how === 'live' ? clamp(slipPx(o.side, x.p, slip), base0) : x.p);
      if (o.type === 'stop') return lo <= o.p ? { ...at(how === 'live' ? clamp(slipPx('S', o.p, slip), base0) : slipPx('S', o.p, slip)), how: 'stop' } : null;
      return (o.side === 'B' ? lo <= o.p : hi >= o.p) ? { ...at(o.p), how: 'limit' } : null;
    };
    if (phase === 'in') {
      const b = done.find(x => x.d === t0.d);
      if (b) { const f = mid({ ...b, p: b.c }, tsOf(b.d, CLOSE), 'close'); if (f) return { fill: f }; if (o.valid === 'day') return { end: 'expired' }; }
      else if (live && live.d === t0.d) { const f = mid(live, live.ts, 'live'); if (f) return { fill: f }; }
      // 장중에 넣은 하루짜리 주문은 그날로 끝난다. 그날 봉이 늦게 들어오면 기다린다
      if (!b && o.valid === 'day' && same) return done.some(x => x.d > t0.d) || (live && live.d > t0.d) ? { end: 'expired' } : null;
    }
    const from = phase === 'pre' ? t0.d : addDays(t0.d, 1);
    for (let i = 0; i < done.length; i++) {
      const b = done[i]; if (b.d < from) continue;
      if (until && b.d > until) return { end: 'expired' };
      const f = touch(o, b, slip, done[i - 1]?.c); if (f) return { fill: f };
      if (o.valid === 'day') return { end: 'expired' };
    }
    if (live && live.d >= from && !(until && live.d > until) && !done.some(b => b.d === live.d) && !(o.valid === 'day' && done.length && item.base > 0 && Math.abs(done.at(-1).c / item.base - 1) > .001)) { // 마지막 봉과 오늘 기준가가 다르면 사이의 봉이 빠진 것이라 기다린다 // 다음 장이 지금 열려 있음
      const f = touch(o, { d: live.d, o: live.o, h: live.h, l: live.l, v: live.v }, slip, item.base);
      if (f) return { fill: { ...f, ts: Math.min(f.ts, live.ts) } };
    }
    if (until && nowK.d > until) return { end: 'expired' };
    return null;
  }
  /* 넣자마자 체결되는 경우 (장중 갱신 시세가 있거나, 마감 뒤 '지금 종가로 바로'를 고른 경우) */
  function instant(o, qt, mk, slip = 1) {
    if (mk.live && qt.live) {
      if (qt.halted) return null;
      const at = (px, how) => ({ px, how, d: mk.day, ts: o.ts });
      if (o.type === 'mkt') { const L = limits(qt.base); return at(Math.max(L.dn, Math.min(L.up, slipPx(o.side, qt.p, slip))), 'live'); }
      if (o.type === 'lim' && (o.side === 'B' ? qt.p <= o.p : qt.p >= o.p)) return at(o.side === 'B' ? Math.min(o.p, slipPx('B', qt.p, slip)) : Math.max(o.p, slipPx('S', qt.p, slip)), 'live');
      return null;
    }
    if (o.now && !mk.live && !qt.stale && o.type === 'mkt' && !qt.halted) return { px: qt.p, how: 'last', d: qt.day, ts: o.ts };
    return null;
  }
  const fillDoc = (o, f, feeBp, q = o.q) => { const amt = f.px * q, c = cost(o.side, amt, o.m, f.d, feeBp); return { p: f.px, q, amt, fee: c.fee, tax: c.tax, d: f.d, ts: f.ts, how: f.how }; };

  /* ---------- 계좌: 체결을 차례로 더한다 ---------- */
  function reserve(o, qt, feeBp) { // 매수 대기 주문이 묶어 두는 돈: 지정가는 그 가격, 시장가는 상한가
    if (o.side !== 'B') return 0;
    const p = o.type === 'lim' ? o.p : limits(qt?.next || o.q0?.p || 0).up, amt = p * o.q;
    return amt + part(amt, feeBp);
  }
  const byFill = (a, b) => a.fill.ts - b.fill.ts || a.ts - b.ts || (a.id < b.id ? -1 : 1);
  function fold(acct, orders, until = null) {
    const s = { cash: acct.start, pos: new Map(), realized: 0, fees: 0, taxes: 0, trades: [], open: [], frac: [], rsv: 0 };
    const L = orders.filter(o => o.ep === acct.ep);
    const F = L.filter(o => o.status === 'filled' && o.fill && (!until || o.fill.d <= until)).sort(byFill);
    const lastFr = new Map(); for (const o of L.filter(o => o.status === 'filled' && o.fill?.fr).sort(byFill)) for (const e of o.fill.fr) lastFr.set(o.c + '|' + e.d, o.id ?? o); // 합친 뒤 남는 1주 미만을 정산할 자리
    for (const o of F) {
      const f = o.fill; s.fees += f.fee; s.taxes += f.tax;
      let x = s.pos.get(o.c);
      if (o.side === 'B') {
        if (!x) s.pos.set(o.c, x = { c: o.c, n: o.n, m: o.m, q: 0, amt: 0, cost: 0, since: f.d, rsv: 0, buys: 0, last: f });
        s.cash -= f.amt + f.fee; x.q += f.q; x.amt += f.amt; x.cost += f.amt + f.fee; x.buys++; x.last = f;
        s.trades.push({ o, f });
      } else {
        s.cash += f.amt - f.fee - f.tax;
        const all = !x || f.q >= x.q - 1e-6, cs = !x ? 0 : all ? x.cost : Math.round(x.cost * f.q / x.q), as = !x ? 0 : all ? x.amt : Math.round(x.amt * f.q / x.q);
        const pnl = f.amt - f.fee - f.tax - cs; s.realized += pnl;
        s.trades.push({ o, f, pnl, cost: cs, pct: cs ? pnl / cs * 100 : 0, held: x ? Math.round((Date.parse(f.d) - Date.parse(x.since)) / DAY) : 0 });
        if (x) { if (all) s.pos.delete(o.c); else { x.q -= f.q; x.cost -= cs; x.amt -= as; x.last = f; } }
      }
      for (const e of f.fr || []) { // 1주 미만은 합친 기준의 종가로 현금 정산
        x = s.pos.get(o.c); if (!x || lastFr.get(o.c + '|' + e.d) !== (o.id ?? o) || until && until < e.d) continue;
        const w = x.q / e.u, left = (w - Math.floor(w + 1e-6)) * e.u; if (left < 1e-6) { if (e.u === 1) x.q = Math.round(x.q); continue; }
        const pay = Math.round(left * e.p), all = left >= x.q - 1e-6, cs = all ? x.cost : Math.round(x.cost * left / x.q), as = all ? x.amt : Math.round(x.amt * left / x.q);
        s.cash += pay; s.realized += pay - cs; s.frac.push({ c: o.c, n: o.n, d: e.d, q: left, amt: pay, pnl: pay - cs });
        if (all) s.pos.delete(o.c); else { x.q = +(x.q - left).toFixed(6); x.cost -= cs; x.amt -= as; }
      }
    }
    if (!until) for (const o of L) if (o.status === 'open') { s.open.push(o); if (o.side === 'B') s.rsv += o.rsv || 0; else { const x = s.pos.get(o.c); if (x) x.rsv += o.q; } }
    s.avail = s.cash - s.rsv;
    return s;
  }
  function value(s, priceOf) { // 평가
    let stock = 0; const rows = [];
    for (const x of s.pos.values()) {
      const p = priceOf(x.c), miss = !(p > 0), px = miss ? x.last.p : p, val = px * x.q; stock += val;
      rows.push({ ...x, px, miss, val, avg: x.amt / x.q, pnl: val - x.cost, pct: x.cost ? (val / x.cost - 1) * 100 : 0 });
    }
    const total = s.cash + stock;
    for (const r of rows) r.w = total ? r.val / total * 100 : 0;
    return { stock, total, rows: rows.sort((a, b) => b.val - a.val), unreal: rows.reduce((a, r) => a + r.pnl, 0) };
  }
  /* 주문을 넣을 수 있는지. 막는 이유는 여러 개일 수 있다 */
  /* 주식 나누기·합치기·무상증자: 일봉이 새 기준으로 모두 고쳐지므로, 기억해 둔 날의 종가가 바뀌면 그 비율로 수량과 가격을 맞춘다 */
  /* 이 주문을 맞춰야 하는가. r = 기억해 둔 {d, c}, B = 새 기준 일봉. true/false, 그날 봉이 아직 없으면 null */
  function needScale(o, r, B, key) {
    if (o.ak === key) return false; // 이미 맞춘 주문(중간에 끊겨도 두 번 맞추지 않는다)
    const f = o.fill || (o.status === 'open' ? o.q0 && { d: o.q0.d, p: o.q0.p } || { d: kst(o.ts).d } : null); if (!f) return false; if (f.d <= r.d) return true;
    const b = B.find(x => x.d === f.d); return b ? f.p > b.h * 1.1 || f.p < b.l * .9 : null; // 기억한 날 뒤의 주문은 그날 가격대와 견준다
  }
  /* 종가는 원 단위로 반올림돼 있어 비율이 조금 어긋난다. 5대 1, 1대 10 같은 간단한 비율이 그 오차 안에 있으면 그것으로 본다 */
  function ratio(b, r) { const x = r / b, e = Math.max(.001, .6 / Math.min(b, r)); if (x < 1) for (let n = 1; n <= 200; n++) if (Math.abs(1 / x / n - 1) <= e) return n; for (let n = 1; n <= 20; n++) { const m = Math.round(x * n); if (m && Math.abs(m / n / x - 1) <= e) return n / m; } return b / r; }
  function rescale(o, k, key, ev) { // k = 새 종가 / 옛 종가, ev = 1주 미만을 정산할 날과 가격 {d, p}
    const live = o.status === 'open', n = v => { const x = +(v / k).toFixed(6); return live ? Math.floor(x + 1e-6) : x; }, y = { ...o, q: n(o.q), adj: [...(o.adj || []), +k.toFixed(6)], ...(key ? { ak: key } : {}) };
    if (o.p) y.p = floorTick(Math.round(o.p * k)); if (o.fill) y.fill = { ...o.fill, q: n(o.fill.q), p: o.fill.amt / n(o.fill.q) }; if (o.q0) y.q0 = null;
    if (o.fill && (ev || o.fill.fr)) y.fill.fr = [...(o.fill.fr || []).map(e => ({ d: e.d, p: e.p * k, u: e.u / k })), ...(ev ? [{ d: ev.d, p: ev.p, u: 1 }] : [])];
    if (live && y.q < 1) { y.q = o.q; y.status = 'cancelled'; y.msg = '주식을 합친 뒤 1주가 되지 않아 주문을 취소했어요'; }
    return y;
  }
  function check(o, { state, qt, feeBp }) {
    const e = [];
    if (!qt) return [{ k: 'noquote', t: '이 종목의 시세가 없어 주문할 수 없어요.' }];
    if (qt.halted) e.push({ k: 'halt', t: '최근 거래일에 거래가 없었던 종목이에요. 거래정지일 수 있어 주문을 받지 않아요.' });
    if (o.side === 'B' && qt.p < 1000) e.push({ k: 'penny', t: '1,000원보다 싼 종목은 살 수 없어요(모의투자 규정). 가진 주식을 파는 것은 돼요.' });
    if (!Number.isInteger(o.q) || o.q < 1) e.push({ k: 'qty', t: '수량은 1주 이상 정수로 넣어 주세요.' });
    if (o.type !== 'mkt') {
      const L = limits(qt.next);
      if (!Number.isInteger(o.p) || o.p < 1) e.push({ k: 'price', t: '가격을 넣어 주세요.' });
      else if (!onTick(o.p)) e.push({ k: 'tick', t: `이 가격대는 ${tick(o.p).toLocaleString('ko-KR')}원 단위로만 주문할 수 있어요.` });
      else if (o.valid === 'day' && (o.p > L.up || o.p < L.dn)) e.push({ k: 'band', t: `하루에 움직일 수 있는 범위(${L.dn.toLocaleString('ko-KR')}~${L.up.toLocaleString('ko-KR')}원)를 벗어난 가격이에요.` });
      if (o.type === 'stop' && o.p >= qt.p) e.push({ k: 'stop', t: '손절 예약 가격은 지금 가격보다 낮아야 해요.' });
    }
    if (o.q >= 1 && !e.some(x => x.k === 'price')) {
      if (o.side === 'B') { const need = reserve(o, qt, feeBp); if (need > state.avail) e.push({ k: 'cash', t: `주문 가능한 돈이 ${(need - state.avail).toLocaleString('ko-KR')}원 모자라요.`, need }); }
      else { const x = state.pos.get(o.c), have = x ? x.q - x.rsv : 0; if (o.q > have) e.push({ k: 'hold', t: x ? `팔 수 있는 수량은 ${have.toLocaleString('ko-KR')}주예요.${x.rsv ? ` ${x.rsv.toLocaleString('ko-KR')}주는 다른 매도 주문에 묶여 있어요.` : ''}` : '가지고 있지 않은 종목이라 팔 수 없어요.' }); }
    }
    return e;
  }
  const maxBuy = (avail, p, feeBp) => { let q = Math.max(0, Math.floor(avail / (p * (1 + feeBp / 1e4)))); while (q > 0 && p * q + part(p * q, feeBp) > avail) q--; while (p * (q + 1) + part(p * (q + 1), feeBp) <= avail) q++; return q; };

  /* 날짜별 총자산 (보유했던 종목의 일봉이 필요) */
  function curve(acct, orders, barsOf, days) {
    const px = {}, idx = {};
    return days.map(d => {
      const s = fold(acct, orders, d);
      const v = value(s, c => { const B = barsOf(c) || []; let i = idx[c] ?? -1; while (i + 1 < B.length && B[i + 1].d <= d) i++; idx[c] = i; return px[c] = i >= 0 ? B[i].c : 0; });
      return { d, v: v.total };
    });
  }

  /* ---------- 그래프 모형 찾기 (tools/build_charts.ps1과 같은 기준) ---------- */
  function zig(c, th) {
    const P = []; let dir = 0, e = 0;
    for (let i = 1; i < c.length; i++) {
      if (dir === 1 && c[i].h > c[e].h) e = i;
      if (dir === -1 && c[i].l < c[e].l) e = i;
      if (!dir) { if (c[i].h > c[0].l * (1 + th)) { P.push({ i: 0, p: c[0].l, k: 'L' }); dir = 1; e = i; } else if (c[i].l < c[0].h * (1 - th)) { P.push({ i: 0, p: c[0].h, k: 'H' }); dir = -1; e = i; } continue; }
      if (i === e) continue;
      if (dir === 1 && c[i].l < c[e].h * (1 - th)) { P.push({ i: e, p: c[e].h, k: 'H' }); dir = -1; e = i; }
      else if (dir === -1 && c[i].h > c[e].l * (1 + th)) { P.push({ i: e, p: c[e].l, k: 'L' }); dir = 1; e = i; }
    }
    if (dir) P.push({ i: e, p: dir === 1 ? c[e].h : c[e].l, k: dir === 1 ? 'H' : 'L' });
    return P;
  }
  const HARM = { gartley: ['가틀리', .618, .786], bat: ['배트', .45, .886], butterfly: ['버터플라이', .786, 1.27], crab: ['크랩', .618, 1.618] };
  function harmonicKind(ab, bc, ad) {
    if (bc < .35 || bc > .95) return null; const near = (v, t, x) => Math.abs(v - t) <= x;
    return near(ab, .618, .08) && near(ad, .786, .08) ? 'gartley' : ab >= .36 && ab <= .52 && near(ad, .886, .06) ? 'bat' : near(ab, .786, .08) && ad >= 1.2 && ad <= 1.66 ? 'butterfly' : ab >= .36 && ab <= .65 && near(ad, 1.618, .12) ? 'crab' : null;
  }
  function patterns(bars, th = .06) {
    const c = bars.filter(b => b.v).slice(-160), out = []; if (c.length < 30) return out;
    const P = zig(c, th), n = P.length, last = c.at(-1).c, pt = (x, label) => ({ d: c[x.i].d, p: x.p, label });
    if (n >= 5) {
      const [a, b, m, d, e] = P.slice(-5), XA = Math.abs(b.p - a.p), AB = Math.abs(m.p - b.p);
      if (XA && AB) { const k = harmonicKind(AB / XA, Math.abs(d.p - m.p) / AB, Math.abs(b.p - e.p) / XA); if (k) out.push({ type: 'harmonic', sub: k, name: `${HARM[k][0]} (${e.k === 'L' ? '상승 반전형' : '하락 반전형'})`, pts: [pt(a, 'X'), pt(b, 'A'), pt(m, 'B'), pt(d, 'C'), pt(e, 'D')] }); }
      const sim = Math.abs(a.p - e.p) / m.p < .06, neck = (b.p + d.p) / 2, five = t => [pt(a, '왼어깨'), pt(b, ''), pt(m, '머리'), pt(d, ''), pt(e, '오른어깨')];
      if (a.k === 'L' && m.p < a.p && m.p < e.p && sim) out.push({ type: 'inverse_hs', name: '역헤드앤숄더', state: last > neck ? '목선 위' : '목선 아래', neck, pts: five() });
      if (a.k === 'H' && m.p > a.p && m.p > e.p && sim) out.push({ type: 'hs', name: '헤드앤숄더', state: last < neck ? '목선 아래' : '목선 위', neck, pts: five() });
    }
    const H = P.filter(x => x.k === 'H').slice(-2), L = P.filter(x => x.k === 'L').slice(-2);
    if (n >= 5 && L.length === 2 && Math.abs(L[0].p - L[1].p) / L[0].p < .025 && L[1].i > c.length - 60) out.push({ type: 'double_bottom', name: '쌍바닥', pts: [pt(L[0], '바닥 1'), pt(L[1], '바닥 2')] });
    if (n >= 5 && H.length === 2 && Math.abs(H[0].p - H[1].p) / H[0].p < .025 && H[1].i > c.length - 60) out.push({ type: 'double_top', name: '쌍봉', pts: [pt(H[0], '천장 1'), pt(H[1], '천장 2')] });
    if (H.length === 2 && L.length === 2) {
      const e = c.length - 1, s = Math.min(H[0].i, L[0].i), at = (A, x) => A[0].p + (A[1].p - A[0].p) / (A[1].i - A[0].i) * (x - A[0].i), dh = H[1].p / H[0].p - 1, dl = L[1].p / L[0].p - 1;
      const w0 = at(H, s) - at(L, s), w1 = at(H, e) - at(L, e), tri = dh <= -.01 && dl >= .01 ? '대칭' : Math.abs(dh) < .01 && dl >= .015 ? '상승' : Math.abs(dl) < .01 && dh <= -.015 ? '하락' : null;
      if (tri && w1 > 0 && w0 > 0 && w1 / w0 <= .8 && e - s >= 10) out.push({ type: 'triangle', name: `삼각수렴 (${tri})`, state: last > at(H, e) ? '윗선 위' : last < at(L, e) ? '아랫선 아래' : '수렴 중', lines: [[pt(H[0], ''), { d: c[e].d, p: at(H, e) }], [pt(L[0], ''), { d: c[e].d, p: at(L, e) }]], pts: [] });
    }
    return out;
  }

  /* ---------- 지표 ---------- */
  const sma = (a, n) => { let s = 0; return a.map((v, i) => { s += v; if (i >= n) s -= a[i - n]; return i < n - 1 ? null : s / n; }); };
  const ema = (a, n) => { const k = 2 / (n + 1); let p = null, s = 0, c = 0; return a.map(v => { if (v == null) return null; if (p == null) { s += v; if (++c === n) return p = s / n; return null; } return p = v * k + p * (1 - k); }); };
  const rma = (a, n) => { let p = null, s = 0, c = 0; return a.map(v => { if (v == null) return null; if (p == null) { s += v; if (++c === n) return p = s / n; return null; } return p = (p * (n - 1) + v) / n; }); };
  const rsi = (a, n = 14) => { const ch = a.map((v, i) => i ? v - a[i - 1] : null), g = rma(ch.map(v => v == null ? null : Math.max(v, 0)), n), l = rma(ch.map(v => v == null ? null : Math.max(-v, 0)), n); return g.map((v, i) => v == null ? null : l[i] === 0 ? (v === 0 ? 50 : 100) : 100 - 100 / (1 + v / l[i])); };
  const sd = (a, n) => { const m = sma(a, n); return a.map((_, i) => { if (m[i] == null) return null; let s = 0; for (let j = i - n + 1; j <= i; j++) s += (a[j] - m[i]) ** 2; return Math.sqrt(s / n); }); };
  const macd = (a, f = 12, s = 26, g = 9) => { const x = ema(a, f), y = ema(a, s), m = a.map((_, i) => x[i] == null || y[i] == null ? null : x[i] - y[i]), sg = ema(m, g); return { m, sg, h: m.map((v, i) => v == null || sg[i] == null ? null : v - sg[i]) }; };
  const stoch = (b, n = 14, s = 3, d = 3) => { const k = b.map((x, i) => { if (i < n - 1) return null; const w = b.slice(i - n + 1, i + 1), h = Math.max(...w.map(y => y.h)), l = Math.min(...w.map(y => y.l)); return h === l ? 50 : (x.c - l) / (h - l) * 100; }); const avg = (a, z) => a.map((_, i) => { const w = a.slice(Math.max(0, i - z + 1), i + 1); return w.length < z || w.some(v => v == null) ? null : w.reduce((p, q) => p + q, 0) / z; }); const kk = avg(k, s); return { k: kk, d: avg(kk, d) }; };

  globalThis.SimCore = { DAY, OPEN, CLOSE, kst, tsOf, addDays, asofTs, tick, floorTick, onTick, step, limits, TAX, taxRate, part, cost, unpack, market, quote, evalOrder, instant, fillDoc, reserve, needScale, ratio, rescale, fold, value, check, maxBuy, curve, zig, HARM, harmonicKind, patterns, sma, ema, rma, rsi, sd, macd, stoch };
})();
