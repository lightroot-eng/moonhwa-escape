// 학생 화면
(function () {
  var E = window.EscapeCommon, C = E.C, D = window.ESCAPE_DATA;
  var esc = E.escapeHtml;
  function fld(form, name) { return form.querySelector('[name="' + name + '"]'); }
  var SKEY = 'escape27_state', QKEY = 'escape27_queue';
  var WAIT = (C.WRONG_WAIT_SECONDS != null ? C.WRONG_WAIT_SECONDS : 60) * 1000;
  var HINTS = C.HINTS_PER_TEAM != null ? C.HINTS_PER_TEAM : 2;
  var TEAMS = C.TEAM_COUNT || 10;
  var app = document.getElementById('app');
  var N = D.missions.length;

  // ---------- 상태 ----------
  function blank(keep) {
    keep = keep || {};
    return { team: keep.team || null, teamName: keep.teamName || '', device: keep.device || E.rid(),
      session: keep.session || '', startedAt: null, m: {}, hintsUsed: 0, final: null };
  }
  function load() {
    try { var s = JSON.parse(localStorage.getItem(SKEY)); if (s && s.device) return s; } catch (e) {}
    return blank();
  }
  var S = load();
  function save() { try { localStorage.setItem(SKEY, JSON.stringify(S)); } catch (e) {} }
  function ms(n) { return S.m[n] || (S.m[n] = { code: null, released: false, key: null, wrongUntil: 0, hint: false }); }
  var opened = {}; // n -> {title, note, html, keyQuestion}
  var view = { name: S.team ? 'home' : 'join', n: null };
  var flash = '';
  var lastOk = 0, lastFail = 0;

  function mission(n) { return D.missions[n - 1]; }
  function countSolved() { var c = 0; for (var i = 1; i <= N; i++) if (ms(i).code) c++; return c; }
  function countKeys() { var c = 0; for (var i = 1; i <= N; i++) if (ms(i).key != null) c++; return c; }

  // ---------- 기록 보내기 (연결이 끊겨도 기기에 쌓아 두었다가 다시 보냄) ----------
  function queue() { try { return JSON.parse(localStorage.getItem(QKEY) || '[]'); } catch (e) { return []; } }
  function setQueue(q) { try { localStorage.setItem(QKEY, JSON.stringify(q)); } catch (e) {} }
  function logEvent(type, mission, value) {
    if (!C.API_URL) return;
    var q = queue();
    q.push({ id: E.rid(), type: type, mission: mission || '', value: value == null ? '' : String(value),
      t: Date.now(), team: S.team, teamName: S.teamName, session: S.session || '' });
    setQueue(q);
    setTimeout(flush, 50);
  }
  var flushing = false;
  async function flush() {
    if (flushing || !C.API_URL) return;
    var q = queue();
    if (!q.length) { updateSync(); return; }
    flushing = true;
    var first = q[0];
    var batch = q.filter(function (e) { return e.session === first.session; }).slice(0, 40);
    var r = await E.api({ action: 'log', device: S.device, session: first.session, events: batch });
    flushing = false;
    if (r && r.ok) {
      lastOk = Date.now();
      var done = {};
      (r.accepted || batch.map(function (e) { return e.id; })).forEach(function (id) { done[id] = 1; });
      var rest = queue().filter(function (e) { return !done[e.id]; });
      setQueue(rest);
      if (rest.length) setTimeout(flush, 300);
    } else {
      lastFail = Date.now();
    }
    updateSync();
  }

  // ---------- 선생님 공개·새 회차 확인 ----------
  async function poll() {
    if (!C.API_URL || !S.team) return;
    var r = await E.api({ action: 'status', team: S.team }, 12000);
    if (!r || !r.ok) { lastFail = Date.now(); updateSync(); return; }
    lastOk = Date.now();
    if (r.session) {
      if (S.session && r.session !== S.session) {
        S = blank({ team: S.team, teamName: S.teamName, device: S.device, session: r.session });
        opened = {};
        setQueue([]);
        S.startedAt = Date.now();
        save();
        logEvent('start');
        flash = '선생님이 새 회차를 시작해서 처음부터 다시 시작해요.';
        view = { name: 'home' };
        render();
      } else if (!S.session) {
        S.session = r.session;
        save();
      }
    }
    if (r.codes) await applyRelease(r.codes);
    updateSync();
  }
  async function applyRelease(codes) {
    var changed = false;
    for (var n = 1; n <= N; n++) {
      var st = ms(n);
      if (st.code || !codes[n]) continue;
      var txt = await E.decryptBox(mission(n).card, E.normNum(codes[n]));
      if (txt) { opened[n] = JSON.parse(txt); st.code = E.normNum(codes[n]); st.released = true; changed = true; }
    }
    if (changed) {
      save();
      flash = '선생님이 남은 정보 카드를 열어 주었어요. 열쇠 질문을 풀어 보세요.';
      if (view.name !== 'mission' || !document.activeElement || document.activeElement.tagName !== 'INPUT') render();
    }
  }

  // ---------- 화면 ----------
  function syncHtml() {
    if (!C.API_URL) return '<span class="sync off">기록 없이 사용 중</span>';
    var pending = queue().length;
    if (lastFail > lastOk) return '<span class="sync bad">연결이 잠시 끊겼어요. 계속 풀어도 돼요' + (pending ? ' (보낼 기록 ' + pending + '건)' : '') + '</span>';
    if (pending) return '<span class="sync wait">기록 보내는 중 ' + pending + '건</span>';
    if (lastOk) return '<span class="sync ok">기록 연결됨</span>';
    return '<span class="sync wait">연결 확인 중</span>';
  }
  function updateSync() { var el = document.getElementById('sync'); if (el) el.innerHTML = syncHtml(); }

  function header() {
    var name = S.team + '조' + (S.teamName ? ' · ' + esc(S.teamName) : '');
    return '<header class="top"><div><div class="team">' + name + '</div>' +
      '<div class="stats">카드 ' + countSolved() + '/' + N + ' · 열쇠 ' + countKeys() + '/' + N +
      ' · 힌트 ' + Math.max(0, HINTS - S.hintsUsed) + '장 남음</div></div><div id="sync">' + syncHtml() + '</div></header>' +
      (flash ? '<div class="flash">' + esc(flash) + '</div>' : '');
  }

  function renderJoin() {
    var opts = '';
    for (var i = 1; i <= TEAMS; i++) opts += '<option value="' + i + '"' + (S.team == i ? ' selected' : '') + '>' + i + '조</option>';
    app.innerHTML =
      '<section class="hero"><p class="eyebrow">2027 예비 규장각</p><h1>수학 방탈출<br>문화고 사용설명서</h1>' +
      '<p>수학 문제 7개를 풀면 문화고 생활 정보 카드 7장이 열려요. 카드 속 열쇠 숫자를 모아 마지막 암호를 풀어 보세요.</p></section>' +
      '<form id="join" class="panel"><label>우리 조 번호<select name="team" required>' + opts + '</select></label>' +
      '<label>조 이름 (없어도 돼요)<input name="teamName" maxlength="20" value="' + esc(S.teamName) + '" placeholder="예: 질문왕"></label>' +
      '<button class="primary" type="submit">시작하기</button></form>' +
      (E.hasCrypto() ? '' : '<p class="warn">이 브라우저에서는 정답 확인이 되지 않아요. 주소가 https로 시작하는지 확인하거나 다른 브라우저를 써 주세요.</p>');
    document.getElementById('join').onsubmit = function (ev) {
      ev.preventDefault();
      var f = ev.target;
      var team = Number(fld(f, 'team').value), name = fld(f, 'teamName').value.trim();
      if (S.team && S.team !== team && countSolved() > 0 && !confirm(team + '조로 바꾸면 이 기기에 저장된 ' + S.team + '조 기록이 지워져요. 바꿀까요?')) return;
      if (S.team !== team) { S = blank({ device: S.device, session: S.session }); opened = {}; }
      S.team = team; S.teamName = name;
      if (!S.startedAt) { S.startedAt = Date.now(); save(); logEvent('start'); } else save();
      view = { name: 'home' };
      render();
      poll();
    };
  }

  function tile(n) {
    var m = mission(n), st = ms(n), cls = 'tile', badge = '';
    if (st.key != null) { cls += ' done'; badge = '열쇠 ' + esc(st.key); }
    else if (st.code) { cls += ' open'; badge = '카드 열림'; }
    else badge = '도전하기';
    return '<button class="' + cls + '" data-n="' + n + '"><span class="num">미션 ' + n + '</span><span class="topic">' +
      esc(m.topic) + '</span><span class="badge">' + badge + '</span></button>';
  }
  function renderHome() {
    var tiles = '';
    for (var i = 1; i <= N; i++) tiles += tile(i);
    var finalCls = 'tile final' + (S.final ? ' done' : '');
    var finalBadge = S.final ? '탈출 성공' : (countKeys() === N ? '암호 입력하기' : '열쇠 ' + countKeys() + '/' + N);
    app.innerHTML = header() +
      '<p class="lead">어떤 순서로 풀어도 돼요. 막히면 다른 미션부터 풀어 보세요.</p>' +
      '<div class="grid">' + tiles + '<button class="' + finalCls + '" data-final="1"><span class="num">최종</span><span class="topic">마지막 암호</span><span class="badge">' + finalBadge + '</span></button></div>' +
      '<p class="foot"><button class="link" id="switch">조 바꾸기</button></p>';
    app.querySelectorAll('.tile').forEach(function (b) {
      b.onclick = function () {
        flash = '';
        view = b.dataset.final ? { name: 'final' } : { name: 'mission', n: Number(b.dataset.n) };
        render(); window.scrollTo(0, 0);
      };
    });
    document.getElementById('switch').onclick = function () { view = { name: 'join' }; render(); };
  }

  function fillMap(html) {
    var MAP = C.MAP || {}, BL = D.mapBlanks || {};
    return html.replace(/\{\{([^}]+)\}\}/g, function (_, k) {
      var v = String(MAP[k] || '').trim();
      return esc(v || BL[k] || '(  )');
    });
  }

  var tick = null;
  function renderMission(n) {
    var m = mission(n), st = ms(n), card = opened[n];
    var h = header() + '<button class="link back" id="back">← 미션 목록</button>' +
      '<section class="panel"><p class="eyebrow">미션 ' + n + ' · ' + esc(m.math) + '</p><h2>' + esc(m.topic) + '</h2>' +
      '<p class="problem">' + esc(m.problem) + '</p>';
    if (st.hint) h += '<div class="hint"><b>힌트</b> ' + esc(m.hint) + '</div>';
    if (!st.code) {
      var wait = st.wrongUntil - Date.now();
      h += '<form id="ans" class="answer"><label>' + esc(m.answerLabel) + '<input name="a" inputmode="numeric" autocomplete="off" ' +
        (wait > 0 ? 'disabled' : '') + ' placeholder="정답을 숫자로"></label>' +
        '<button class="primary" type="submit" ' + (wait > 0 ? 'disabled' : '') + '>정답 확인</button></form>' +
        (wait > 0 ? '<p class="wrong" id="cool">틀렸어요. <span id="sec">' + Math.ceil(wait / 1000) + '</span>초 뒤에 다시 확인할 수 있어요.</p>' : '<p class="msg" id="msg"></p>');
      if (!st.hint) {
        var left = HINTS - S.hintsUsed;
        h += left > 0 ? '<button class="ghost" id="hintBtn">힌트 보기 (남은 힌트 ' + left + '장)</button>'
          : '<p class="muted">힌트를 모두 썼어요.</p>';
      }
    }
    h += '</section>';
    if (st.code) {
      if (!card) {
        h += '<section class="card"><p class="muted">카드를 여는 중…</p></section>';
      } else {
        h += '<section class="card"><p class="eyebrow">정보 카드 ' + n + (st.released ? ' · 선생님이 열어 준 카드' : '') + '</p>' +
          '<h2>' + esc(card.title) + '</h2>' + (card.note ? '<p class="note">(' + esc(card.note) + ')</p>' : '') +
          '<div class="cardbody">' + fillMap(card.html) + '</div>' +
          '<div class="keyq"><p><b>열쇠 질문.</b> ' + esc(card.keyQuestion) + '</p>';
        if (st.key == null) {
          h += '<form id="keyf" class="answer"><label>열쇠 숫자 (한 자리)<input name="k" inputmode="numeric" maxlength="2" autocomplete="off" placeholder="0~9"></label>' +
            '<button class="primary" type="submit">열쇠 확인</button></form><p class="msg" id="kmsg"></p>';
        } else {
          h += '<p class="keyok">열쇠 숫자 <b>' + esc(st.key) + '</b>. 기록지 ' + n + '번 칸에 적어 두세요.</p>';
        }
        h += '</div></section>';
      }
    }
    app.innerHTML = h;
    document.getElementById('back').onclick = function () { view = { name: 'home' }; render(); };

    var ans = document.getElementById('ans');
    if (ans) ans.onsubmit = async function (ev) {
      ev.preventDefault();
      var v = E.normNum(fld(ans, 'a').value), msg = document.getElementById('msg');
      if (!v) { if (msg) msg.textContent = '숫자로 입력해 주세요.'; return; }
      ans.querySelector('button').disabled = true;
      var txt = await E.decryptBox(m.card, v);
      if (txt) {
        opened[n] = JSON.parse(txt); st.code = v; save(); logEvent('solve', n, v);
        flash = '정답! 정보 카드 ' + n + '이 열렸어요.';
        render();
      } else {
        st.wrongUntil = Date.now() + WAIT; save(); logEvent('wrong', n, v);
        render();
      }
    };
    var hb = document.getElementById('hintBtn');
    if (hb) hb.onclick = function () {
      if (!confirm('힌트를 쓰면 조 힌트가 1장 줄어요. 미션 ' + n + ' 힌트를 볼까요?')) return;
      st.hint = true; S.hintsUsed++; save(); logEvent('hint', n, S.hintsUsed);
      render();
    };
    var kf = document.getElementById('keyf');
    if (kf) kf.onsubmit = async function (ev) {
      ev.preventDefault();
      var v = E.normNum(fld(kf, 'k').value), kmsg = document.getElementById('kmsg');
      if (v.length !== 1) { kmsg.textContent = '숫자 하나만 입력해 주세요.'; return; }
      var h2 = await E.sha256Hex(D.salt + '|key|' + n + '|' + v);
      if (h2 === m.keyHash) {
        st.key = v; save(); logEvent('key', n, v);
        flash = countKeys() === N ? '열쇠 숫자 7개를 모두 모았어요. 마지막 암호에 도전하세요!' : '열쇠 숫자를 찾았어요.';
        render();
      } else {
        kmsg.textContent = '아니에요. 카드를 다시 읽어 보세요.'; fld(kf, 'k').value = ''; logEvent('keywrong', n, v);
      }
    };
    if (tick) clearInterval(tick);
    if (!st.code && st.wrongUntil > Date.now()) {
      tick = setInterval(function () {
        var left = st.wrongUntil - Date.now(), sec = document.getElementById('sec');
        if (left <= 0) { clearInterval(tick); tick = null; if (view.name === 'mission' && view.n === n) render(); }
        else if (sec) sec.textContent = Math.ceil(left / 1000);
      }, 500);
    }
    if (st.code && !card) openCard(n).then(function () { if (view.name === 'mission' && view.n === n) render(); });
  }

  function renderFinal() {
    var missing = [];
    for (var i = 1; i <= N; i++) if (ms(i).key == null) missing.push(i);
    var h = header() + '<button class="link back" id="back">← 미션 목록</button>';
    if (S.final) {
      h += '<section class="panel win"><p class="eyebrow">탈출 성공</p><h2>마지막 봉투</h2><p class="problem">' + esc(S.final.message) + '</p>' +
        (S.startedAt ? '<p class="muted">걸린 시간 ' + E.fmtDuration(S.final.at - S.startedAt) + '</p>' : '') + '</section>';
    } else {
      h += '<section class="panel"><h2>마지막 암호</h2>' +
        '<p>열쇠 숫자 7개를 <b>미션 번호 순서대로</b> 이어 쓰면 최종 암호예요. 확인용으로 일곱 숫자의 합도 함께 써요.</p>' +
        (missing.length ? '<p class="muted">아직 열쇠를 찾지 않은 미션: ' + missing.join(', ') + '</p>' : '') +
        '<form id="fin" class="answer"><label>최종 암호 (' + D.final.length + '자리)<input name="c" inputmode="numeric" autocomplete="off" maxlength="12"></label>' +
        '<label>일곱 숫자의 합<input name="s" inputmode="numeric" autocomplete="off" maxlength="4"></label>' +
        '<button class="primary" type="submit">마지막 봉투 열기</button></form><p class="msg" id="fmsg"></p></section>';
    }
    app.innerHTML = h;
    document.getElementById('back').onclick = function () { view = { name: 'home' }; render(); };
    var fin = document.getElementById('fin');
    if (fin) fin.onsubmit = async function (ev) {
      ev.preventDefault();
      var code = String(fld(fin, 'c').value).replace(/[^0-9]/g, ''), sum = E.normNum(fld(fin, 's').value), fmsg = document.getElementById('fmsg');
      if (code.length !== D.final.length) { fmsg.textContent = '최종 암호는 ' + D.final.length + '자리예요.'; return; }
      if (!sum) { fmsg.textContent = '일곱 숫자의 합도 써 주세요.'; return; }
      fin.querySelector('button').disabled = true;
      var txt = await E.decryptBox(D.final.box, code);
      var sumOk = (await E.sha256Hex(D.salt + '|sum|' + sum)) === D.final.sumHash;
      fin.querySelector('button').disabled = false;
      if (txt && sumOk) {
        S.final = { at: Date.now(), message: JSON.parse(txt).message }; save();
        logEvent('final', '', S.startedAt ? Math.round((S.final.at - S.startedAt) / 1000) : '');
        render();
      } else {
        logEvent('finalwrong', '', code + '/' + sum);
        fmsg.textContent = txt ? '암호는 맞았는데 합이 달라요. 다시 더해 보세요.'
          : (sumOk ? '합은 맞았는데 암호가 달라요. 열쇠 숫자 순서를 확인해 보세요.' : '아직 아니에요. 열쇠 숫자와 순서를 다시 확인해 보세요.');
      }
    };
  }

  async function openCard(n) {
    var st = ms(n);
    if (!st.code || opened[n]) return;
    var txt = await E.decryptBox(mission(n).card, st.code);
    if (txt) opened[n] = JSON.parse(txt);
  }

  function render() {
    if (tick && view.name !== 'mission') { clearInterval(tick); tick = null; }
    if (view.name === 'join' || !S.team) return renderJoin();
    if (view.name === 'mission') return renderMission(view.n);
    if (view.name === 'final') return renderFinal();
    return renderHome();
  }

  render();
  // 저장된 카드 미리 열어 두기
  (async function () { for (var i = 1; i <= N; i++) await openCard(i); })();
  if (C.API_URL) {
    flush(); poll();
    setInterval(flush, 10000);
    setInterval(poll, (C.STATUS_POLL_SECONDS || 15) * 1000);
    window.addEventListener('online', function () { flush(); poll(); });
  }
  // 테스트용
  window.__escape = { state: function () { return S; }, queue: queue, flush: flush, poll: poll };
})();
