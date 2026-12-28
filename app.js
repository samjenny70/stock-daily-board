/* 보드를 컴퓨터 앱으로 설치하기와 자료 맞추기 (tpl.js가 두 디자인에 함께 불러온다).
   - Claude 데스크톱 앱에서 열었을 때만 '앱으로 설치'·'앱 열기' 단추가 나온다. 브라우저·휴대폰·배포본에서는 아무것도 보이지 않는다.
   - 기록과 설정은 보드 db로 바로 맞춰지고, 새 자료를 게시하면 열린 화면이 새 버전으로 바뀐다.
     여기서는 절전에서 깨거나 인터넷이 다시 이어졌을 때 놓친 자료가 없는지만 한 번 더 확인한다. */
/* ---- 앱 설치 ---- 자료 확인을 기다리지 않고 먼저 한다(단추와 아이콘이 늦지 않게) */
(async () => {
  const use = window.claude?.use;
  if (!use) return;
  const desktop = await use('desktop').catch(() => null);
  if (!desktop) return;
  if (desktop.fs) { /* 설치한 앱 창 */
    try {
      const c = document.createElement('canvas'), g = c.getContext('2d');
      c.width = c.height = 256;
      g.fillStyle = '#1f3a5f'; g.beginPath(); g.roundRect(12, 12, 232, 232, 52); g.fill();
      g.lineWidth = 10; g.lineCap = 'round';
      for (const [x, top, bot, a, b, col] of [[76, 118, 200, 134, 184, '#6ea8ff'], [128, 80, 184, 98, 160, '#ff6b6b'], [180, 50, 150, 68, 126, '#ff6b6b']]) {
        g.strokeStyle = g.fillStyle = col;
        g.beginPath(); g.moveTo(x, top); g.lineTo(x, bot); g.stroke();
        g.beginPath(); g.roundRect(x - 17, a, 34, b - a, 6); g.fill();
      }
      await desktop.app?.dock?.setIcon(c.toDataURL('image/png'));
    } catch {}
    return;
  }
  const box = document.querySelector('.hdr .meta');
  if (!box || !desktop.install) return;
  const b = document.createElement('button');
  b.type = 'button'; b.id = 'appBtn'; b.className = 'tbtn'; b.hidden = true;
  /* 좁은 창에서는 제목을 가리므로 숨긴다(Claude 앱의 보드 메뉴에서도 설치할 수 있다) */
  const css = document.createElement('style');
  css.textContent = '#appBtn{white-space:nowrap}@media(max-width:900px){#appBtn{display:none}}';
  document.head.append(css);
  box.prepend(b);
  let st = '';
  const show = async () => {
    try { st = await desktop.install.state() } catch { st = '' }
    b.hidden = !(st === 'available' || (st === 'installed' && desktop.install.open));
    b.textContent = st === 'installed' ? '앱 열기' : '앱으로 설치';
    b.title = st === 'installed' ? '설치한 보드 앱을 엽니다' : '보드를 이 컴퓨터에 앱으로 설치합니다';
  };
  b.addEventListener('click', async () => {
    try {
      const r = st === 'installed' ? await desktop.install.open() : await desktop.install.request();
      const v = typeof r === 'string' ? r : r?.outcome || r?.status || r?.state;
      if (v === 'failed') { b.textContent = '설치하지 못했어요. 다시 누르기'; return }
    } catch { b.textContent = '열지 못했어요. 다시 누르기'; return }
    show();
  });
  show();
})();

/* ---- 자료 맞추기 ---- */
(async () => {
  const use = window.claude?.use;
  if (!use) return;
  const FILES = ['data/stocks.json', 'data/market.json', 'data/moves.json'], GAP = 5 * 6e4, EVERY = 15 * 6e4;
  const stamp = async () => {
    const a = await Promise.all(FILES.map(async f => {
      try { const r = await fetch(f, { cache: 'no-store' }); return r.ok ? (await r.json()).asof || null : null } catch { return null }
    }));
    return a.map(v => v && JSON.stringify(v));
  };
  let base = await stamp(), last = Date.now(), touch = 0, due = false, busy = false;
  for (const e of ['pointerdown', 'keydown', 'wheel', 'touchmove']) addEventListener(e, () => { touch = Date.now() }, { passive: true, capture: true });
  /* 편집기 안에 끼워 넣은 보드는 새로 열지 않는다(저장 전 미리보기가 사라지지 않게) */
  const em = await use('embed').catch(() => null);
  const preview = () => { try { return !!em?.input?.() } catch { return false } };
  const typing = () => { const a = document.activeElement; return !!a && (/^(TEXTAREA|SELECT)$/.test(a.tagName) || a.tagName === 'INPUT' || a.isContentEditable) };
  /* 쓰던 글이 있으면 지우지 않도록 새로 여는 것을 미룬다 */
  const written = () => [...document.querySelectorAll('textarea,input:not([type]),input[type=text],input[type=number]')].some(e => e.offsetParent && e.value !== e.defaultValue);
  const flush = () => { if (due && !preview() && !typing() && !written() && Date.now() - touch > 3e4) location.reload() };
  const check = async force => {
    if (busy || due || document.hidden || !navigator.onLine || Date.now() - last < (force ? GAP : EVERY)) return;
    busy = true; last = Date.now();
    const now = await stamp();
    /* 못 읽은 파일은 비교하지 않는다(지난 자료를 그대로 둔다) */
    due = now.some((v, i) => v && base[i] && v !== base[i]);
    base = base.map((v, i) => v || now[i]);
    busy = false; flush();
  };
  document.addEventListener('visibilitychange', () => check(true));
  addEventListener('online', () => check(true));
  setInterval(() => { check(false); flush() }, 6e4);
})();
