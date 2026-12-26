/* GitHub Pages 배포본에서만: 디자인(화이트 버전·아이보리 버전)마다 색을 따로 기억한다. tpl.js보다 먼저 실행된다.
   처음 색은 디자인 이름과 같고, 다른 색(다크 등)을 고르면 그 디자인에만 남는다. */
(() => {
  const FIRST = { bench: 'white', classic: 'light' }, L = localStorage, T = 'board-theme';
  try {
    const now = FIRST[L.getItem('board-tpl')] ? L.getItem('board-tpl') : 'bench', old = L.getItem('pages-mode');
    if (old === now && L.getItem(T)) return;
    const cur = L.getItem(T + '-v') === '2' ? L.getItem(T) : null;
    if (old && cur) L.setItem('pages-theme:' + old, cur);
    L.setItem(T, (old ? L.getItem('pages-theme:' + now) : cur) || FIRST[now]);
    L.setItem(T + '-v', '2'); L.setItem('pages-mode', now);
  } catch {}
  /* 휴대폰: 디자인 이름(화이트 버전·아이보리 버전)이 잘리거나 두 줄이 되지 않게 제목 줄을 좁힌다 */
  document.addEventListener('DOMContentLoaded', () => {
    const st = document.createElement('style');
    const n = L.getItem('board-tpl') === 'classic' ? [13, 102, 80, 374] : [12.5, 88, 63, 600]; // 글자, 디자인 칸, 색 칸 너비, 이 너비까지 적용
    st.textContent = '@media(max-width:600px){.hdr{column-gap:6px!important}}@media(max-width:400px){.hdr .brand{font-size:15px!important;flex:none}}' +
    // 360px 안팎(갤럭시 등): 두 칸의 이름이 잘리지 않고 제목과 한 줄에 놓이게 글자를 줄인다
    '@media(max-width:' + n[3] + 'px){html .hdr #tplSel,html .hdr #themeSel{font-size:' + n[0] + 'px!important;letter-spacing:-.4px!important;padding-left:5px!important;background-position:right 2px center!important}html .hdr #tplSel{width:' + n[1] + 'px!important;flex:none}html .hdr #themeSel{width:' + n[2] + 'px!important;flex:none}.hdr .meta{gap:4px!important}}';
    document.head.append(st);
  });
})();
