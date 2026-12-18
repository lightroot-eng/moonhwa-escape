// 교사 진행판
(function () {
  var E = window.EscapeCommon, C = E.C, esc = E.escapeHtml;
  function fld(form, name) { return form.querySelector('[name="' + name + '"]'); }
  var app = document.getElementById('app');
  var PWKEY = 'escape27_teacher_pw', TKEY = 'escape27_timer';
  var N = 7, H = C.HINTS_PER_TEAM != null ? C.HINTS_PER_TEAM : 2;
  var pw = sessionStorage.getItem(PWKEY) || '';
  var board = null, lastOk = 0, lastFail = 0, busy = false;
  var PHASES = [[0, 8, '안내·조 편성'], [8, 63, '조별 미션 7개'], [63, 70, '최종 암호'], [70, 80, '나누기·소감']];

  function renderLogin(msg) {
    app.innerHTML = '<section class="hero"><p class="eyebrow">수학 방탈출</p><h1>교사 진행판</h1></section>' +
      (C.API_URL ? '' : '<p class="warn">config.js에 API_URL(앱스크립트 웹앱 주소)이 아직 없어요. 설치 안내 3단계를 먼저 해 주세요.</p>') +
      '<form id="login" class="panel"><label>교사 비밀번호<input name="pw" type="password" autocomplete="current-password"></label>' +
      '<button class="primary" type="submit">들어가기</button><p class="msg" id="lmsg">' + esc(msg || '') + '</p></form>';
    document.getElementById('login').onsubmit = async function (ev) {
      ev.preventDefault();
      var v = fld(ev.target, 'pw').value, lm = document.getElementById('lmsg');
      lm.textContent = '확인 중…';
      var r = await E.api({ action: 'board', pw: v });
      if (r && r.ok) { pw = v; sessionStorage.setItem(PWKEY, v); board = r; lastOk = Date.now(); renderMain(); }
      else lm.textContent = errText(r);
    };
  }
  function errText(r) {
    if (!r) return '응답이 없어요.';
    if (r.error === 'bad-password') return '비밀번호가 달라요.';
    if (r.error === 'no-password') return '앱스크립트 Code.gs의 TEACHER_PASSWORD가 비어 있어요.';
    if (r.error === 'no-api') return 'config.js에 API_URL이 없어요.';
    if (r.error === 'network') return '앱스크립트에 연결하지 못했어요. 주소와 배포 설정(액세스: 모든 사용자)을 확인해 주세요.';
    return '오류: ' + (r.message || r.error || '알 수 없음');
  }

  // ---------- 타이머 ----------
  function timer() { try { return JSON.parse(localStorage.getItem(TKEY)) || { start: null, acc: 0 }; } catch (e) { return { start: null, acc: 0 }; } }
  function setTimer(t) { localStorage.setItem(TKEY, JSON.stringify(t)); drawTimer(); }
  function elapsed() { var t = timer(); return t.acc + (t.start ? Date.now() - t.start : 0); }
  function mmss(ms) { var s = Math.max(0, Math.floor(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  function drawTimer() {
    var el = document.getElementById('tclock'); if (!el) return;
    var e = elapsed(), min = e / 60000, ph = null;
    PHASES.forEach(function (p) { if (min >= p[0] && min < p[1]) ph = p; });
    el.textContent = mmss(e);
    document.getElementById('tphase').textContent = ph
      ? ph[2] + ' · 이 단계 남은 시간 ' + mmss(ph[1] * 60000 - e)
      : (min >= 80 ? '80분이 지났어요' : '');
    document.getElementById('tstart').textContent = timer().start ? '일시정지' : (e > 0 ? '이어서' : '시작');
  }

  // ---------- 진행판 ----------
  function cellHtml(t, n, released) {
    if (t.keys.indexOf(n) >= 0) return '<span class="cell key" title="열쇠 완료">' + n + '</span>';
    if (t.solved.indexOf(n) >= 0) return '<span class="cell solved" title="카드 열림">' + n + '</span>';
    if (released) return '<span class="cell rel" title="선생님 공개">' + n + '</span>';
    return '<span class="cell" title="아직">' + n + '</span>';
  }
  function clock(ms) {
    if (!ms) return '';
    var d = new Date(ms);
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ':' + String(d.getSeconds()).padStart(2, '0');
  }
  function boardHtml() {
    if (!board) return '<p class="muted">불러오는 중…</p>';
    var teams = board.teams || [], byNo = {};
    teams.forEach(function (t) { byNo[t.team] = t; });
    var count = Math.max(C.TEAM_COUNT || 10, teams.reduce(function (a, t) { return Math.max(a, t.team); }, 0));
    var relTeams = board.releasedTeams || [];
    var started = 0, finished = 0;
    var rows = '';
    for (var no = 1; no <= count; no++) {
      var t = byNo[no] || { team: no, name: '', solved: [], keys: [], hints: [], wrong: 0, start: null, last: null, final: null };
      var released = board.releasedAll || relTeams.indexOf(no) >= 0;
      if (t.start || t.last) started++;
      if (t.final) finished++;
      var cells = '';
      for (var n = 1; n <= N; n++) cells += cellHtml(t, n, released) + ' ';
      var ago = t.last ? Math.max(0, Math.round((board.serverNow - t.last) / 1000)) : null;
      rows += '<tr class="' + (t.final ? 'finished' : '') + '"><td><b>' + no + '조</b></td><td class="name">' + esc(t.name || '') + '</td>' +
        '<td>' + cells + '</td><td>' + t.keys.length + '/' + N + '</td><td>' + t.hints.length + '/' + H + '</td><td>' + t.wrong + '</td>' +
        '<td>' + (t.final ? '<b>' + E.fmtDuration(t.final - (t.start || t.first)) + '</b><br><span class="muted">' + clock(t.final) + '</span>' : '') + '</td>' +
        '<td class="muted">' + (ago == null ? '' : ago < 60 ? ago + '초 전' : Math.floor(ago / 60) + '분 전') + '</td>' +
        '<td>' + (!released && (t.start || t.last) && t.solved.length < N
          ? '<button class="btn" data-rel="' + no + '">남은 카드 열기</button>' : (released ? '<span class="muted">공개함</span>' : '')) + '</td></tr>';
    }
    return '<div class="summary"><span>시작한 조 <b>' + started + '</b></span><span>탈출 성공 <b>' + finished + '</b></span>' +
      (board.releasedAll ? '<span class="warn">모든 조에 남은 카드 공개함</span>' : '') + '</div>' +
      '<p class="legend"><span class="cell">1</span> 아직 <span class="cell solved">1</span> 카드 열림 <span class="cell key">1</span> 열쇠 완료 <span class="cell rel">1</span> 선생님 공개</p>' +
      '<div class="scroll"><table class="board"><thead><tr><th>조</th><th>이름</th><th>미션</th><th>열쇠</th><th>힌트</th><th>오답</th><th>탈출</th><th>마지막 기록</th><th></th></tr></thead><tbody>' +
      rows + '</tbody></table></div>';
  }
  function syncText() {
    if (lastFail > lastOk) return '<span class="sync bad">연결 안 됨 · 다시 시도 중</span>';
    return '<span class="sync ok">' + (board ? '갱신 ' + clock(lastOk) : '연결됨') + '</span>';
  }

  function renderMain() {
    app.innerHTML =
      '<header class="top"><div><div class="team">교사 진행판</div><div class="stats">수학 방탈출: 문화고 사용설명서' +
      (board && board.session ? ' · 회차 ' + esc(board.session) : '') + '</div></div><div id="tsync">' + syncText() + '</div></header>' +
      '<section class="panel"><div class="tbar"><span class="timer" id="tclock">0:00</span><span class="phase" id="tphase"></span></div>' +
      '<div class="tbar"><button id="tstart" class="btn main">시작</button><button id="treset" class="btn">타이머 초기화</button></div></section>' +
      '<section id="board">' + boardHtml() + '</section>' +
      '<section class="panel"><div class="tbar">' +
      '<button id="relall" class="btn">모든 조에 남은 카드 공개</button>' +
      (board && board.sheetUrl ? '<a class="btn" href="' + esc(board.sheetUrl) + '" target="_blank" rel="noopener">기록 시트 열기</a>' : '') +
      '<button id="newsess" class="btn danger">새 회차 시작</button><button id="logout" class="btn">나가기</button></div>' +
      '<p class="muted">남은 카드 공개는 55분이 지나도 못 푼 조를 위한 기능이에요. 학생 화면은 ' + (C.STATUS_POLL_SECONDS || 15) +
      '초 안에 카드가 열려요. 새 회차를 시작하면 진행판이 비고, 학생 기기도 처음부터 시작해요. 이전 기록은 시트의 이전 탭에 남아요.</p></section>';
    bind();
    drawTimer();
  }
  function bind() {
    document.getElementById('tstart').onclick = function () {
      var t = timer();
      if (t.start) setTimer({ start: null, acc: t.acc + Date.now() - t.start });
      else setTimer({ start: Date.now(), acc: t.acc });
    };
    document.getElementById('treset').onclick = function () { if (confirm('타이머를 0:00으로 되돌릴까요?')) setTimer({ start: null, acc: 0 }); };
    document.getElementById('relall').onclick = async function () {
      if (!confirm('모든 조의 남은 정보 카드를 공개할까요? 학생들은 열쇠 질문만 풀면 돼요.')) return;
      await act({ action: 'release', all: true });
    };
    document.getElementById('newsess').onclick = async function () {
      if (!confirm('새 회차를 시작할까요? 진행판이 비고 학생 기기도 처음부터 시작해요. (기존 기록은 시트에 남아요)')) return;
      await act({ action: 'newSession' });
    };
    document.getElementById('logout').onclick = function () { sessionStorage.removeItem(PWKEY); pw = ''; renderLogin(); };
    bindBoard();
  }
  function bindBoard() {
    document.querySelectorAll('[data-rel]').forEach(function (b) {
      b.onclick = async function () {
        var no = Number(b.dataset.rel);
        if (!confirm(no + '조의 남은 정보 카드를 공개할까요?')) return;
        await act({ action: 'release', team: no });
      };
    });
  }
  async function act(payload) {
    payload.pw = pw;
    var r = await E.api(payload);
    if (!r || !r.ok) { alert(errText(r)); return; }
    await refresh(true);
  }
  async function refresh(full) {
    if (busy || !pw) return;
    busy = true;
    var r = await E.api({ action: 'board', pw: pw }, 12000);
    busy = false;
    if (r && r.ok) {
      var sessionChanged = !board || board.session !== r.session || board.sheetUrl !== r.sheetUrl;
      board = r; lastOk = Date.now();
      if (full || sessionChanged) renderMain();
      else { document.getElementById('board').innerHTML = boardHtml(); bindBoard(); }
    } else if (r && r.error === 'bad-password') {
      sessionStorage.removeItem(PWKEY); pw = ''; renderLogin('비밀번호가 바뀌었어요. 다시 들어와 주세요.'); return;
    } else {
      lastFail = Date.now();
    }
    var s = document.getElementById('tsync'); if (s) s.innerHTML = syncText();
  }

  if (pw) { renderMain(); refresh(true); } else renderLogin();
  setInterval(function () { if (pw) refresh(false); }, (C.BOARD_POLL_SECONDS || 5) * 1000);
  setInterval(drawTimer, 250);
})();
