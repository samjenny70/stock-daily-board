/* 마이페이지(베타): 오른쪽 위 프로필 아이콘 → 내 루틴 · 내 정보.
   저장: 보드 db prefs/profile, prefs/routine (공개 배포본에서는 pages_store.js가 그 브라우저에만 저장).
   켜고 끄기: config/general.mypage (false면 아이콘을 숨김). 보드가 설정을 받을 때 window.MyPage.apply(설정)을 부른다.
   추천 시각은 예약 작업이 자료를 새로 넣는 시각에서 나왔다. 예약 시각을 바꾸면 FEED와 SETS도 함께 고친다. */
(() => {
  const FEED = [['07:00', '아침 업데이트', '미국장, 섹터, 뉴스, 딥서치'], ['09:40', '장중 현재가', '15:40까지 매시 40분'], ['15:50', '장 마감 자료', '종가, 일봉, 호가'], ['20:50', '등락 원인', '왜 움직였나, 투자자별 수급'], ['21:30', '폴더 분석', '내 폴더별 새 내용']];
  const GO = [['today', '홈'], ['watch', '종목'], ['sector', '섹터'], ['fav', '관심종목'], ['dsearch', '딥서치'], ['hub', '허브'], ['journal', '기록'], ['youtube', '유튜브'], ['sim', '모의투자']];
  const DAYS = [['wd', '평일'], ['all', '매일'], ['we', '주말']];
  const step = (t, name, go, min, days = 'wd') => ({ t, name, go, min, days });
  const SETS = {
    a: { name: '가볍게', sub: '하루 10분', steps: [step('07:10', '밤사이 미국장과 오늘의 섹터 보기', 'today', 5), step('21:30', '관심종목이 왜 움직였는지 읽기', 'today', 5)] },
    b: { name: '기본', sub: '하루 30분', steps: [step('07:10', '밤사이 미국장과 오늘의 섹터 보기', 'today', 10), step('15:50', '관심종목 종가와 거래량 확인', 'watch', 5), step('21:30', '왜 움직였나와 폴더 분석 읽기', 'fav', 10), step('21:40', '오늘 느낀 점 한 줄 기록', 'journal', 5), step('10:00', '모의투자 문제 5개 풀기', 'sim', 30, 'we')] },
    c: { name: '꼼꼼히', sub: '하루 60분', steps: [step('07:10', '밤사이 미국장과 오늘의 섹터 보기', 'today', 10), step('07:20', '딥서치에서 오늘 일정과 위험 확인', 'dsearch', 10), step('09:45', '장 초반 거래량이 몰린 종목 보기', 'watch', 5), step('15:50', '관심종목 종가와 차트 확인', 'watch', 10), step('21:30', '왜 움직였나와 폴더 분석 읽기', 'fav', 10), step('21:40', '예측 문제 하나 풀고 기록 남기기', 'sim', 15), step('10:00', '한 주 흐름 분석과 위키 읽기', 'sim', 40, 'we')] },
  };
  const LV = [['', '고르지 않음'], ['1', '처음이에요'], ['2', '1~3년'], ['3', '3년 넘음']], TIME = [['a', '10분'], ['b', '30분'], ['c', '60분']];
  const AIM = ['시장 흐름 알기', '관심종목 살피기', '주식 공부', '모의투자 연습', '매매 기록'];
  const KEY = 'board-mypage';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const uid = () => Math.random().toString(36).slice(2, 9);
  const own = k => (SETS[k] || SETS.b).steps.map(s => ({ ...s, id: uid() }));
  const st = { profile: {}, routine: null, tab: 'r', edit: false, db: null, on: true, saved: '' };
  try { const c = JSON.parse(localStorage.getItem(KEY) || '{}'); st.profile = c.profile || {}; st.routine = c.routine || null } catch {}
  const cache = () => { try { localStorage.setItem(KEY, JSON.stringify({ profile: st.profile, routine: st.routine })) } catch {} };

  /* 한국 시간 기준 */
  const now = () => { const d = new Date(Date.now() + 9 * 36e5); return { day: d.toISOString().slice(0, 10), t: d.toISOString().slice(11, 16), wd: d.getUTCDay() } };
  const mins = t => { const [h, m] = String(t).split(':'); return +h * 60 + +m || 0 };
  const fits = (s, wd) => s.days === 'all' || (s.days === 'we') === (wd === 0 || wd === 6);
  const steps = () => (st.routine?.steps || []).slice().sort((a, b) => mins(a.t) - mins(b.t));
  const today = () => steps().filter(s => fits(s, now().wd));
  const doneOf = day => st.routine?.done?.[day] || [];
  /* 시각이 되고 한 시간 안에 아직 표시하지 않은 할 일 */
  const due = () => { const n = now(), m = mins(n.t); return today().find(s => m >= mins(s.t) && m < mins(s.t) + 60 && !doneOf(n.day).includes(s.id)) };

  let dlg, btn, timer = 0;
  const say = t => { st.saved = t; const e = dlg?.querySelector('.mp-say'); if (e) e.textContent = t };
  let queue = Promise.resolve();
  const save = name => {
    cache(); mark();
    const data = JSON.parse(JSON.stringify({ ...st[name], ts: Date.now() }));
    if (!st.db) { say('이 브라우저에만 저장했어요'); return }
    say('저장하는 중…');
    queue = queue.then(() => st.db.doc('prefs/' + name).set(data)).then(() => say('저장했어요'), () => say('저장하지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요'));
  };
  const saveSoon = name => { clearTimeout(timer); say('입력하는 중…'); timer = setTimeout(() => { timer = 0; save(name) }, 700) };
  const setRoutine = (steps, set) => { st.routine = { ...(st.routine || {}), steps, set: set ?? st.routine?.set ?? '', done: st.routine?.done || {} } };
  const toggle = id => {
    const day = now().day, d = { ...(st.routine.done || {}) }, a = new Set(d[day] || []);
    a.has(id) ? a.delete(id) : a.add(id); d[day] = [...a];
    for (const k of Object.keys(d).sort().slice(0, -60)) delete d[k];
    st.routine.done = d; save('routine'); draw();
  };

  const opts = (list, v) => list.map(([k, n]) => `<option value="${k}"${k === v ? ' selected' : ''}>${n}</option>`).join('');
  const strip = list => { const x = t => (Math.max(360, Math.min(1380, mins(t))) - 360) / 1020 * 100;
    return `<div class="mp-strip" role="img" aria-label="하루 시간표. 자료가 들어오는 시각 ${FEED.map(f => f[0] + ' ' + f[1]).join(', ')}. 내 루틴 ${list.map(s => s.t + ' ' + esc(s.name)).join(', ') || '없음'}"><div class="mp-rail">${FEED.map(f => `<i class="f" style="left:${x(f[0])}%"></i>`).join('')}${list.map(s => `<i class="m" style="left:${x(s.t)}%"></i>`).join('')}<i class="n" style="left:${x(now().t)}%"></i></div><div class="mp-hours"><span>6시</span><span>9시</span><span>12시</span><span>15시</span><span>18시</span><span>21시</span></div><div class="mp-key"><span><i class="f"></i>자료가 들어오는 시각</span><span><i class="m"></i>내 루틴</span><span><i class="n"></i>지금</span></div></div>` };
  const week = () => { const n = now(), base = Date.parse(n.day), out = [];
    for (let i = 6; i >= 0; i--) { const d = new Date(base - i * 864e5), day = d.toISOString().slice(0, 10), all = steps().filter(s => fits(s, d.getUTCDay())), c = all.filter(s => doneOf(day).includes(s.id)).length;
      out.push(`<div class="${all.length && c === all.length ? 'full' : c ? 'some' : ''}${i ? '' : ' now'}"><span>${'일월화수목금토'[d.getUTCDay()]}</span><b>${all.length ? c + '/' + all.length : '쉼'}</b></div>`) }
    return `<div class="mp-week" aria-label="최근 7일 동안 마친 할 일">${out.join('')}</div>` };
  const pick = () => `<div class="mp-sets">${Object.entries(SETS).map(([k, s]) => `<button type="button" data-set="${k}" aria-pressed="${st.routine?.set === k}"><b>${s.name}</b><span>${s.sub}</span><span>평일 할 일 ${s.steps.filter(x => (x.days || x[4]) !== 'we').length}개</span></button>`).join('')}</div>`;

  const viewRoutine = () => {
    if (!st.routine?.steps) return `<h3>나에게 맞는 루틴을 고르세요</h3><p>보드에 새 자료가 들어온 바로 뒤에 보도록 시각을 맞춰 두었어요. 고른 뒤에 시각과 내용을 바꿀 수 있어요.</p>${pick()}${strip([])}${feed()}`;
    if (st.edit) return `<h3>루틴 고치기</h3>${steps().map(s => `<fieldset class="mp-ed" data-id="${s.id}"><legend class="mp-sr">${esc(s.name) || '새 할 일'}</legend><label class="w">할 일<input data-f="name" maxlength="60" value="${esc(s.name)}"></label><label>시각<input data-f="t" type="time" value="${esc(s.t)}"></label><label>요일<select data-f="days">${opts(DAYS, s.days)}</select></label><label>볼 화면<select data-f="go">${opts(GO, s.go)}</select></label><label>걸리는 시간(분)<input data-f="min" type="number" min="1" max="180" value="${+s.min || 5}"></label><button type="button" class="mp-b" data-del="${s.id}">이 할 일 지우기</button></fieldset>`).join('')}<div class="mp-row"><button type="button" class="mp-b" data-act="add">할 일 추가</button><button type="button" class="mp-b p" data-act="fin">고치기 마침</button></div><h3>추천 루틴으로 바꾸기</h3><p>누르면 지금 할 일 목록이 추천 루틴으로 바뀌어요.</p>${pick()}`;
    const n = now(), list = today(), d = doneOf(n.day), nx = due() || list.find(s => mins(s.t) > mins(n.t) && !d.includes(s.id));
    const total = list.reduce((a, s) => a + (+s.min || 0), 0);
    return `<h3>오늘 루틴</h3><p>${list.length ? `${list.length}개, 모두 ${total}분이에요. ${nx ? `다음은 ${esc(nx.t)} ${esc(nx.name)}` : d.length >= list.length ? '오늘 할 일을 모두 마쳤어요' : '남은 할 일을 편할 때 마무리하세요'}.` : '오늘은 정해 둔 할 일이 없어요.'}</p>
      <ul class="mp-list">${list.map(s => `<li class="${d.includes(s.id) ? 'ok' : s === nx ? 'nx' : ''}"><label><input type="checkbox" data-done="${s.id}"${d.includes(s.id) ? ' checked' : ''}><time>${esc(s.t)}</time><span>${esc(s.name)}<small>${+s.min || 0}분</small></span></label><a href="#${esc(s.go)}" data-go>${(GO.find(g => g[0] === s.go) || GO[0])[1]} 열기</a></li>`).join('')}</ul>
      ${strip(list)}<h3>최근 7일</h3>${week()}<div class="mp-row"><button type="button" class="mp-b" data-act="edit">루틴 고치기</button></div>${feed()}`;
  };
  const feed = () => `<h3>자료가 새로워지는 시각</h3><dl class="mp-feed">${FEED.map(f => `<div><dt>${f[0]}</dt><dd><b>${f[1]}</b>${f[2]}</dd></div>`).join('')}</dl><p class="mp-note">평일 기준이고, 유튜브는 매일 6시부터 23시까지 한 시간마다 확인해요. 컴퓨터가 꺼져 있으면 늦어질 수 있으니 화면의 기준 시각을 먼저 보세요. 휴장일에는 장중 자료가 바뀌지 않아요.</p>`;
  const viewInfo = () => { const p = st.profile;
    return `<h3>내 정보</h3><p>적는 대로 저장돼요. 비워 두어도 괜찮아요.</p><div class="mp-form"><label>부를 이름<input data-p="name" maxlength="20" value="${esc(p.name)}" placeholder="예: 제니" autocomplete="off"></label><label>투자 경험<select data-p="level">${opts(LV, p.level || '')}</select></label>
      <fieldset><legend>하루에 쓸 수 있는 시간</legend><div class="mp-chips">${TIME.map(([k, n]) => `<button type="button" data-time="${k}" aria-pressed="${p.time === k}">${n}</button>`).join('')}</div></fieldset>
      <fieldset><legend>보드를 쓰는 목적(여러 개 가능)</legend><div class="mp-chips">${AIM.map(a => `<button type="button" data-aim="${a}" aria-pressed="${(p.aims || []).includes(a)}">${a}</button>`).join('')}</div></fieldset>
      <label>관심 있는 업종<input data-p="sectors" maxlength="100" value="${esc(p.sectors)}" placeholder="예: 반도체, 조선"></label>
      <label>나와의 약속<textarea data-p="rule" rows="3" maxlength="300" placeholder="예: 이유를 한 줄로 쓰지 못하면 사지 않는다">${esc(p.rule)}</textarea></label></div>
      <p class="mp-note">계좌번호, 비밀번호, 주민등록번호는 적지 마세요. 보드에 필요하지 않아요.</p>` };
  const draw = () => {
    if (!dlg) return;
    const p = st.profile, top = dlg.querySelector('.mp-body').scrollTop;
    dlg.querySelector('.mp-hi').textContent = p.name ? p.name + '님의 페이지' : '마이페이지';
    dlg.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === st.tab));
    dlg.querySelector('.mp-body').innerHTML = (st.tab === 'r' && p.rule ? `<p class="mp-rule"><b>나와의 약속</b>${esc(p.rule)}</p>` : '') + (st.tab === 'r' ? viewRoutine() : viewInfo());
    dlg.querySelector('.mp-body').scrollTop = top;
  };
  const mark = () => { if (!btn) return; const s = due(); btn.classList.toggle('due', !!s); btn.title = s ? '지금 할 일: ' + s.name : '마이페이지'; btn.setAttribute('aria-label', s ? '마이페이지, 지금 할 일이 있어요' : '마이페이지') };
  const open = () => { st.edit = false; st.saved = ''; say(''); draw(); dlg.showModal(); dlg.querySelector('.mp-body').scrollTop = 0 };

  const css = `.mp-btn{position:relative;flex:none;width:44px;height:44px;margin-left:4px;padding:0;border:0;border-radius:50%;background:none;color:var(--ink);cursor:pointer;display:inline-grid;place-items:center}.mp-btn[hidden]{display:none}.mp-btn svg{width:34px;height:34px;padding:6px;box-sizing:border-box;border-radius:50%;background:var(--soft);fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round}.mp-btn:hover svg{background:var(--line)}.mp-btn.due::after{content:"";position:absolute;right:5px;top:5px;width:10px;height:10px;border-radius:50%;background:var(--up);border:2px solid var(--bg)}
.mp{position:fixed;inset:0 0 0 auto;margin:0;width:min(480px,100vw);max-width:none;height:100dvh;max-height:none;padding:0;border:0;background:var(--card);color:var(--ink);font-size:calc(16px*var(--fk,1));line-height:calc(1.6*var(--lk,1));letter-spacing:var(--ls,0);word-break:keep-all;overflow:hidden}.mp[open]{display:flex;flex-direction:column}.mp::backdrop{background:rgb(0 0 0/.4)}.mp *{box-sizing:border-box}
.mp :focus-visible,.mp-btn:focus-visible{outline:2px solid var(--nav);outline-offset:2px}.mp-head{display:flex;align-items:center;gap:10px;padding:16px 24px 8px}.mp-head h2{margin:0;font-size:calc(22px*var(--fk,1));line-height:1.35}.mp-beta{padding:1px 9px;border-radius:99px;background:var(--soft);color:var(--mut);font-size:calc(13px*var(--fk,1))}.mp-x{margin-left:auto;width:44px;height:44px;border:0;background:none;color:var(--ink);font-size:26px;line-height:1;cursor:pointer;border-radius:50%}.mp-x:hover{background:var(--soft)}
.mp-tabs{display:flex;padding:0 24px;border-bottom:1px solid var(--line)}.mp-tabs button{min-height:46px;margin-right:24px;padding:0;border:0;border-bottom:3px solid transparent;background:none;color:var(--mut);font:inherit;cursor:pointer}.mp-tabs [aria-selected=true]{color:var(--ink);font-weight:700;border-color:var(--nav)}
.mp-body{flex:1;overflow:auto;padding:20px 24px 28px}.mp-body h3{margin:28px 0 6px;font-size:calc(18px*var(--fk,1));line-height:1.4}.mp-body>h3:first-child{margin-top:0}.mp-body p{margin:0 0 14px}.mp-rule{padding:14px 16px;border-radius:var(--rad,12px);background:var(--soft);white-space:pre-wrap}.mp-rule b{display:block;font-size:calc(14px*var(--fk,1));color:var(--mut)}.mp-rule+h3{margin-top:20px}.mp-note{margin-top:14px!important;color:var(--mut);font-size:calc(14px*var(--fk,1))}.mp-say{min-height:42px;margin:0;padding:9px 24px;border-top:1px solid var(--line);color:var(--mut);font-size:calc(14px*var(--fk,1))}
.mp-list{list-style:none;margin:0;padding:0}.mp-list li{display:flex;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid var(--line)}.mp-list label{flex:1;display:flex;align-items:flex-start;gap:12px;min-height:44px;cursor:pointer}.mp-list input{flex:none;width:22px;height:22px;margin:2px 0 0;accent-color:var(--nav)}.mp-list time{flex:none;width:3.1em;font-weight:700;font-variant-numeric:tabular-nums}.mp-list small{display:block;color:var(--mut);font-size:calc(14px*var(--fk,1))}.mp-list a{flex:none;min-height:44px;display:flex;align-items:center;color:var(--nav);font-size:calc(15px*var(--fk,1));white-space:nowrap}.mp-list .ok span{color:var(--mut);text-decoration:line-through}.mp-list .ok small{text-decoration:none}.mp-list .nx time{color:var(--nav)}
.mp-strip{margin:22px 0 0}.mp-rail{position:relative;height:28px;margin:0 7px;border-radius:6px;background:var(--soft)}.mp-rail i{position:absolute;transform:translateX(-50%)}.mp-strip i.f{top:0;width:4px;height:28px;background:color-mix(in srgb,var(--nav) 38%,var(--card))}.mp-strip i.m{top:7px;width:14px;height:14px;border-radius:50%;background:var(--nav)}.mp-strip i.n{top:-4px;width:2px;height:36px;background:var(--ink)}.mp-hours{display:flex;margin:6px 7px 0;color:var(--mut);font-size:calc(13px*var(--fk,1))}.mp-hours span{width:17.647%}.mp-key{display:flex;flex-wrap:wrap;gap:4px 16px;margin-top:6px;color:var(--mut);font-size:calc(13px*var(--fk,1))}.mp-key span{display:flex;align-items:center;gap:6px}.mp-key i{position:static;transform:none;flex:none}.mp-key i.f,.mp-key i.n{height:14px!important}.mp-key i.m{width:12px!important;height:12px!important}
.mp-week{display:grid;grid-template-columns:repeat(7,1fr);gap:6px}.mp-week div{padding:8px 0;border-radius:8px;background:var(--soft);text-align:center;font-size:calc(14px*var(--fk,1));line-height:1.4}.mp-week span{display:block;color:var(--mut)}.mp-week b{font-variant-numeric:tabular-nums}.mp-week .some{background:color-mix(in srgb,var(--nav) 20%,var(--card))}.mp-week .full{background:var(--nav);color:var(--card)}.mp-week .full span{color:inherit}.mp-week .now{outline:2px solid var(--nav);outline-offset:1px}
.mp-feed{margin:0}.mp-feed div{display:flex;gap:14px;padding:7px 0;border-bottom:1px solid var(--line)}.mp-feed dt{flex:none;width:3.1em;font-weight:700;font-variant-numeric:tabular-nums}.mp-feed dd{margin:0;color:var(--mut)}.mp-feed b{color:var(--ink);font-weight:600;margin-right:10px}
.mp-sets{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.mp-sets button{padding:14px 6px;border:1px solid var(--line);border-radius:var(--rad,12px);background:var(--card);color:var(--ink);font:inherit;line-height:1.5;cursor:pointer}.mp-sets button:hover{border-color:var(--nav)}.mp-sets [aria-pressed=true]{border:2px solid var(--nav);padding:13px 5px}.mp-sets b,.mp-sets span{display:block}.mp-sets span{color:var(--mut);font-size:calc(14px*var(--fk,1))}
.mp-ed{display:grid;grid-template-columns:1fr 1fr;gap:10px 12px;margin:12px 0;padding:14px 16px;border:1px solid var(--line);border-radius:var(--rad,12px)}.mp-ed .w{grid-column:1/-1}.mp-ed label,.mp-form label,.mp-form legend{display:block;padding:0;color:var(--mut);font-size:calc(14px*var(--fk,1))}.mp-ed .mp-b{grid-column:1/-1;justify-self:start}.mp input:not([type=checkbox]),.mp select,.mp textarea{display:block;width:100%;min-height:44px;margin-top:3px;padding:8px 11px;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:var(--ink);font:inherit;font-size:calc(16px*var(--fk,1))}.mp-form{display:grid;gap:18px}.mp-form fieldset{margin:0;padding:0;border:0;min-width:0}
.mp-chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:6px}.mp-chips button,.mp-b{min-height:44px;padding:6px 16px;border:1px solid var(--line);border-radius:99px;background:var(--card);color:var(--ink);font:inherit;cursor:pointer}.mp-b{border-radius:8px}.mp-chips [aria-pressed=true],.mp-b.p{background:var(--nav);border-color:var(--nav);color:var(--card)}.mp-row{display:flex;flex-wrap:wrap;gap:10px;margin-top:18px}.mp-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
@media(max-width:720px){.mp-head{padding:12px 16px 6px}.mp-tabs{padding:0 16px}.mp-body{padding:18px 16px 24px}.mp-say{padding:9px 16px}.mp-btn{margin-left:0}}`;

  const build = () => {
    const box = document.querySelector('.hdr .meta'); if (!box || btn) return;
    const s = document.createElement('style'); s.textContent = css; document.head.append(s);
    btn = document.createElement('button'); btn.type = 'button'; btn.className = 'mp-btn'; btn.id = 'mpBtn'; btn.hidden = !st.on; btn.setAttribute('aria-haspopup', 'dialog');
    btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c.6-4.4 3.8-6.6 8-6.6s7.4 2.2 8 6.6"/></svg>';
    btn.addEventListener('click', open); box.append(btn);
    dlg = document.createElement('dialog'); dlg.className = 'mp'; dlg.setAttribute('aria-labelledby', 'mpHi');
    dlg.innerHTML = '<div class="mp-head"><h2 class="mp-hi" id="mpHi">마이페이지</h2><span class="mp-beta">베타</span><button type="button" class="mp-x" data-act="close" aria-label="닫기">×</button></div><div class="mp-tabs" role="tablist"><button type="button" role="tab" data-tab="r">내 루틴</button><button type="button" role="tab" data-tab="i">내 정보</button></div><div class="mp-body"></div><p class="mp-say" role="status"></p>';
    document.body.append(dlg);
    dlg.addEventListener('click', e => {
      if (e.target === dlg) { const r = dlg.getBoundingClientRect(); if (e.clientX < r.left) dlg.close(); return }
      const b = e.target.closest('button,a[data-go]'); if (!b) return; const d = b.dataset;
      if ('go' in d) { dlg.close(); return }
      if (d.tab) { st.tab = d.tab; draw(); dlg.querySelector('.mp-body').scrollTop = 0 }
      else if (d.act === 'close') dlg.close();
      else if (d.act === 'edit') { st.edit = true; draw(); dlg.querySelector('.mp-body').scrollTop = 0 }
      else if (d.act === 'fin') { st.edit = false; draw(); dlg.querySelector('.mp-body').scrollTop = 0 }
      else if (d.act === 'add') { setRoutine([...steps(), { ...step('20:00', '', 'today', 5), id: uid() }]); save('routine'); draw(); [...dlg.querySelectorAll('.mp-ed [data-f=name]')].find(i => !i.value)?.focus() }
      else if (d.set) { setRoutine(own(d.set), d.set); st.edit = false; save('routine'); draw(); dlg.querySelector('.mp-body').scrollTop = 0 }
      else if (d.del) { setRoutine(steps().filter(x => x.id !== d.del)); save('routine'); draw() }
      else if (d.time) { st.profile.time = d.time; if (!st.routine?.steps) setRoutine(own(d.time), d.time), save('routine'); save('profile'); draw() }
      else if (d.aim) { const a = new Set(st.profile.aims || []); a.has(d.aim) ? a.delete(d.aim) : a.add(d.aim); st.profile.aims = [...a]; save('profile'); draw() }
    });
    dlg.addEventListener('change', e => { if (e.target.dataset.done) toggle(e.target.dataset.done) });
    dlg.addEventListener('input', e => {
      const el = e.target, f = el.dataset.f, p = el.dataset.p;
      if (p) { st.profile[p] = el.value; if (p === 'name') dlg.querySelector('.mp-hi').textContent = el.value ? el.value + '님의 페이지' : '마이페이지'; saveSoon('profile') }
      else if (f) { const s = st.routine.steps.find(x => x.id === el.closest('[data-id]').dataset.id); if (!s || (f === 't' && !el.value)) return; s[f] = f === 'min' ? Math.max(1, Math.min(180, +el.value || 5)) : el.value; saveSoon('routine') }
    });
    dlg.addEventListener('close', () => { if (timer) { clearTimeout(timer); timer = 0; save('profile'); if (st.routine) save('routine') } mark() });
    mark(); setInterval(mark, 6e4);
  };
  window.MyPage = { apply: g => { st.on = g?.mypage !== false; if (btn) btn.hidden = !st.on; if (!st.on && dlg?.open) dlg.close() }, open: () => btn && open() };
  const start = async () => {
    build(); st.db = await window.claude?.use?.('db').catch(() => null);
    for (const name of ['profile', 'routine']) st.db?.doc('prefs/' + name).onSnapshot(s => {
      if (s.metadata?.fromCache || !s.exists || timer) return;
      st[name] = s.data() || {}; cache(); mark();
      if (dlg?.open && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) draw();
    }, () => {});
  };
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', start, { once: true }) : start();
})();
