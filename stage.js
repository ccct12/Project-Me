/* PROJECT ME — 교육장 모니터 (대형 화면 메타버스)
 * 입구 태블릿에서 출석하면 4초 안에 캐릭터가 방에 등장합니다.
 *  · 방(공방)에서는 캐릭터들이 돌아다니고, 둘씩 만나 대화하고, 가끔 모여서 구호를 외칩니다.
 *  · 시계 옆에 수업 시작까지 남은 시간이 보이고, 마지막 10초는 화면 가운데에 크게 셉니다.
 *  · 수업 시작 시각이 되면 다 같이 문으로 달려가 교실로 이동 → 책상에 앉고, 강사님은 가운데에 섭니다.
 *    (교실 자리: 지그재그 가로 3줄, 일찍 온 순서대로 앞줄 가운데부터)
 *  · 캐릭터 자세 5가지: 서 있기(idle) · 걷기(walk) · 인사·수다(wave) · 만세(happy) · 앉기(sit)
 *  · 상점에서 '대표 포즈'를 산 사람은 수업 전·후 로비에서 12~20초마다 3~5초씩 그 포즈로 뽐냄 (수업 중엔 앉기)
 *  · 오늘 생일인 사람은 고깔모자를 쓰고 가끔 🎂
 *  · 입구 태블릿 상점에서 꾸미면 다음 확인(4초) 때 모습이 바뀌고 만세 점프를 합니다.
 *  · 수업이 끝나면 다시 공방으로 나옵니다.
 * 미리보기: stage.html?mock   N=새 사람 도착 · B=누군가 상점에서 꾸미기 · K=12초 뒤 수업 시작(2분) · J=70초 뒤 시작 · E=수업 끝내기
 *            (?mock&theme=원석 광산 처럼 방도 바꿔 볼 수 있음)
 */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var A = window.PMAvatar, R = window.PMRooms, T = window.PMTalk;
  var client = new PM.Client('stage');
  var CLASS_KEY = 'pm_stage_class_v1';
  var POLL_MS = 4000;
  var DOOR = { x: 88, y: 70 };                     // 지금 방의 문 앞 (drawRoom에서 갱신)
  var FLOOR = { x0: 5, x1: 82, y0: 73, y1: 96 };   // 공방에서 걸어 다니는 바닥

  var S = {
    classId: PM.store(CLASS_KEY) || '', classes: [], data: null, theme: null, queue: [], busy: false, stages: 3, stageNames: [], fails: 0, timer: null,
    mates: {}, order: [], scene: 'lobby', transitioning: false, phase: '', clockOff: 0, testSched: null, teacher: null, staff: [], desks: [], chairs: [], groupOn: false, pairs: 0,
    crowdK: 1, classK: 1
  };

  // ───────────────────────────── 시작 ─────────────────────────────
  function boot() {
    $('menu-close').addEventListener('click', function () { $('menu').hidden = true; });
    $('menu-full').addEventListener('click', function () { toggleFull(); $('menu').hidden = true; });
    $('menu-start').addEventListener('click', function () { manualStart(); $('menu').hidden = true; });
    $('menu-end').addEventListener('click', function () { manualEnd(); $('menu').hidden = true; });
    $('menu-sched').addEventListener('click', function () { S.testSched = null; S.manualDay = null; $('menu').hidden = true; });
    $('menu-logout').addEventListener('click', function () { client.logout().then(function () { location.reload(); }); });
    // 단축키: F 전체 화면 · Esc 설정 메뉴 (M·B·H는 음소거·쉬는 시간·생일 축하용으로 비워 둠)
    document.addEventListener('keydown', function (e) {
      if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test((e.target && e.target.tagName) || '') || (e.target && e.target.isContentEditable)) return;
      var k = (e.key || '').length === 1 ? e.key.toLowerCase() : e.key;
      if (k === 'f') toggleFull();
      if (k === 'Escape') { if ($('menu').hidden) openMenu(); else $('menu').hidden = true; }
      if (!PM.MOCK) return;
      if (k === 'n') { PM.mockAddRandom(); poll(); }
      if (k === 's') { PM.mockShopRandom(); poll(); }
      if (k === 'k') testClass(12, 120);
      if (k === 'j') testClass(70, 120);
      if (k === 'e') manualEnd();
    });
    // 강사용 퀵 독: 평소엔 흐리게, 마우스를 움직이거나 화면을 만지면 4초 동안 또렷하게
    $('dock-start').addEventListener('click', function () { manualStart(); tick(); });
    $('dock-end').addEventListener('click', function () { manualEnd(); tick(); });
    $('dock-full').addEventListener('click', toggleFull);
    $('dock-menu').addEventListener('click', function () { if ($('menu').hidden) openMenu(); else $('menu').hidden = true; });
    var hideDock;
    function wakeDock() {
      $('dock').classList.add('show');
      clearTimeout(hideDock);
      hideDock = setTimeout(function () { $('dock').classList.remove('show'); }, 4000);
    }
    document.addEventListener('mousemove', wakeDock);
    document.addEventListener('pointerdown', wakeDock);
    wakeDock();
    document.addEventListener('visibilitychange', function () { if (!document.hidden) { keepAwake(); poll(); } });
    setInterval(tick, 250);
    setInterval(brain, 1300);
    setInterval(chatter, 2300);
    setInterval(showOff, 1000);
    requestAnimationFrame(frame);
    if (PM.MOCK) {
      var q = location.search;
      if (/[?&]class=now\b/.test(q)) S.testSched = [{ name: '테스트 수업', start: Date.now() - 60e3, end: Date.now() + 30 * 60e3 }];
      if (/[?&]class=soon\b/.test(q)) testClass(12, 120);
      if (/[?&]class=later\b/.test(q)) testClass(25 * 60, 120 * 60);
    }
    if (!client.signedIn()) return showLogin('');
    start();
  }
  function testClass(inSec, lenSec) {
    var st = nowMs() + inSec * 1000;
    S.testSched = [{ name: '테스트 수업', start: st, end: st + lenSec * 1000 }];
  }

  function showLogin(msg) {
    $('stage').hidden = true;
    $('login').hidden = false;
    PM.loginView($('login'), client, '교육장 모니터', function () { start(); }, msg);
  }

  function start() {
    $('login').hidden = true;
    client.call('aMe').then(function (r) {
      S.classes = r.classes || [];
      if (!S.classes.some(function (c) { return c.id === S.classId; })) S.classId = '';
      $('stage').hidden = false;
      keepAwake();
      poll();
      clearInterval(S.timer);
      S.timer = setInterval(poll, POLL_MS);
    }).catch(function (e) { showLogin(PM.errText(e)); });
  }

  function poll() {
    if (!client.signedIn() || $('stage').hidden) return;
    var sent = Date.now();
    client.call('sStage', { classId: S.classId, talkVer: S.talkVer || '' }).then(function (d) {
      // 구글 시트 '대사' 탭이 바뀌었을 때만 대사 목록이 같이 옴
      if ('talk' in d) T.setRows(d.talk || window.PM_TALK_DEFAULT || [], !!d.talk);
      if ('crew' in d) setCrew(d.crew);   // 시트 '강사진' 탭 (이름·호칭)
      if ('talk' in d || 'crew' in d) S.talkVer = d.talkVer;
      S.fails = 0;
      $('offline').hidden = true;
      if (d.now) S.clockOff = d.now - (sent + Date.now()) / 2; // 서버 시계에 맞춤
      if (!S.classId) { S.classId = d.cls.id; PM.store(CLASS_KEY, d.cls.id); }
      if (S.data && (S.data.date !== d.date || S.data.cls.id !== d.cls.id)) resetAll(); // 자정·반 변경
      S.data = d;
      drawHeader(d);
      if (!S.theme || S.theme.theme !== d.theme.theme || S.theme.title !== d.theme.title || S.theme.phrase !== d.theme.phrase) { S.theme = d.theme; drawRoom(); }
      S.crowdK = d.arrivals.length > 26 ? 0.82 : d.arrivals.length > 16 ? 0.9 : 1;
      var first = !S.order.length;
      d.arrivals.forEach(function (a) {
        if (S.mates[a.id]) { refresh(a); return; }
        if (first || S.queue.some(function (q) { return q.id === a.id; })) { if (first) addMate(a, 'quiet'); return; }
        S.queue.push(a);
      });
      $('empty').hidden = d.arrivals.length > 0 || S.scene === 'class';
      if (first && S.scene === 'class') seatAllNow();
      if (S.scene === 'class' && !S.transitioning) drawDesks();
      runQueue();
      tick();
    }).catch(function (e) {
      if (e.code === 'INVALID_TOKEN' || e.code === 'DEVICE_ONLY') { clearInterval(S.timer); return showLogin(PM.errText(e)); }
      if (e.code === 'FORBIDDEN') { S.classId = ''; PM.store(CLASS_KEY, null); return; }
      if (++S.fails >= 2) $('offline').hidden = false;
    });
  }

  function resetAll() {
    Object.keys(S.mates).forEach(function (id) { S.mates[id].el.remove(); });
    S.mates = {}; S.order = []; S.queue = []; S.groupOn = false; S.pairs = 0;
    clearDesks(); removeTeacher();
    S.scene = 'lobby'; S.theme = null;
  }

  function drawHeader(d) {
    var inClass = S.scene === 'class';
    $('theme-title').textContent = d.theme.title || d.theme.theme;
    $('theme-phrase').textContent = PM.phraseOf(d.theme);
    $('kicker').textContent = d.cls.name + (inClass ? ' · 수업 중' : ' · 이번 주 방');
    $('date').textContent = PM.kDate(d.date);
    $('count').textContent = d.arrivals.length;
    $('total').textContent = '/ ' + d.total + '명';
  }

  function drawRoom() {
    var th = S.theme || { theme: '보석 공방' };
    var inClass = S.scene === 'class';
    var hour = new Date(nowMs() + 9 * 3600e3).getUTCHours();
    S.room = inClass ? 'class' : 'lobby';
    $('room').innerHTML = inClass ? R.html('교실', { title: th.title || th.theme, phrase: PM.phraseOf(th), kicker: '오늘의 수업', night: hour >= 18 || hour < 6 }) : R.html(th.theme);
    DOOR = R.door(inClass ? '교실' : th.theme);
    FLOOR.y0 = R.info(inClass ? '교실' : th.theme).floor + 3;
    var fx = $('fx');
    fx.innerHTML = '';
    fx.className = 'stage-fx fx-' + R.particle(inClass ? '교실' : th.theme);
    for (var i = 0; i < (inClass ? 12 : 26); i++) {
      var p = document.createElement('i');
      p.style.left = (Math.random() * 100).toFixed(1) + '%';
      p.style.animationDelay = (Math.random() * 8).toFixed(2) + 's';
      p.style.animationDuration = (6 + Math.random() * 6).toFixed(2) + 's';
      fx.appendChild(p);
    }
  }
  function door(open) { $('room').classList.toggle('door-open', !!open); }

  // ───────────────────────────── 캐릭터 ─────────────────────────────
  // 화면 비율 좌표: x(0~100 가로 %), y(0~100 세로 %, 발 위치). 뒤(위)로 갈수록 작게.
  function scaleAt(y) { return Math.max(0.45, 0.55 + (y - 70) / 28 * 0.45); }
  function heightPct(m) { var st = $('stage'); return 10.6 * 170 / 140 * m.s * st.clientWidth / Math.max(1, st.clientHeight); }

  function slot(k) { // 공방 첫 자리: 앞줄 가운데부터
    var rows = [{ y: 94, n: 8 }, { y: 87, n: 9 }, { y: 81.5, n: 10 }, { y: 77.5, n: 11 }, { y: 74.5, n: 13 }];
    for (var r = 0; r < rows.length; r++) {
      var row = rows[r];
      if (k < row.n) {
        var off = k === 0 ? 0 : (k % 2 ? -Math.ceil(k / 2) : Math.ceil(k / 2));
        if (r % 2) off += 0.5;
        return { x: clamp(46 + off * 10.5 * scaleAt(row.y), FLOOR.x0, FLOOR.x1), y: row.y };
      }
      k -= row.n;
    }
    return randSpot();
  }
  function randSpot() { return { x: FLOOR.x0 + Math.random() * (FLOOR.x1 - FLOOR.x0), y: FLOOR.y0 + Math.random() * (FLOOR.y1 - FLOOR.y0) }; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function addMate(a, how) {
    var el = document.createElement('div');
    el.className = 'mate';
    el.id = 'mate-' + a.id;
    A.warm(a);
    el.innerHTML = '<div class="mate-flip"><div class="mate-bob" style="animation-delay:' + (Math.random() * 2).toFixed(2) + 's">' + avatarSvg(a, 'idle') + '</div></div>' +
      '<div class="mate-name' + (a.order <= 3 ? ' r' + a.order : '') + '">' + A.esc(a.name) + '</div><div class="mate-say"></div><div class="mate-emo"></div>';
    $('crowd').appendChild(el);
    var m = { a: a, el: el, bob: el.querySelector('.mate-bob'), say: el.querySelector('.mate-say'), emo: el.querySelector('.mate-emo'), x: 50, y: 80, s: 1, tx: null, ty: null, speed: 7, state: 'idle', dir: 1, done: null, idleUntil: 0, pose: 'idle' };
    el.setAttribute('data-k', keyOf(a));
    S.mates[a.id] = m;
    S.order.push(a.id);
    S.order.sort(function (p, q) { return S.mates[p].a.order - S.mates[q].a.order; });
    var p = slot(a.order - 1);
    if (S.scene === 'class') {
      if (how === 'quiet') { var seat = seatOf(m); place(m, seat.x, seat.y); sitDown(m); }
      else { place(m, DOOR.x, DOOR.y); m.state = 'busy'; goSeat(m, 0); say(m, T.late(), 2200); }
    } else {
      place(m, p.x, p.y);
      if (how === 'drop') {
        m.showAt = Date.now() + 4500;   // 입장 직후 한 번 뽐내기 (히어로 포즈가 제일 잘 어울림)
        el.classList.add('arrive');
        m.state = 'busy';
        pz(m, 'happy', 1600);
        burst(m);
        setTimeout(function () { el.classList.remove('arrive'); if (m.state === 'busy') m.state = 'idle'; m.idleUntil = Date.now() + 2500; }, 1500);
      }
    }
    return m;
  }
  function avatarSvg(a, pose) { return A.svg(a, { pose: pose || 'idle', rank: a.order <= 3 ? a.order : 0 }); }
  function keyOf(a) { return JSON.stringify(A.lookOf(a)) + '|' + a.order; }
  /** 상점에서 꾸민 모습이 바뀌면 새 모습으로 + 만세 */
  function refresh(a) {
    var m = S.mates[a.id];
    if (!m) return;
    var changed = JSON.stringify(A.lookOf(m.a)) !== JSON.stringify(A.lookOf(a));
    m.a = a;
    if (m.el.getAttribute('data-k') === keyOf(a)) return;
    m.el.setAttribute('data-k', keyOf(a));
    A.warm(a);
    m.pose = '';
    pz(m, basePose(m));
    if (changed && !S.transitioning) {
      if (m.state !== 'seated') { pz(m, 'happy', 1800); act(m, 'hop', 800); }
      burst(m);
      say(m, T.dressed(), 2400);
    }
  }
  /** 자세 바꾸기. ms가 있으면 그 시간 뒤 원래 자세로 */
  function basePose(m) { return m.state === 'seated' ? 'sit' : m.tx != null ? 'walk' : m.talkPose ? 'wave' : 'idle'; }
  function pz(m, p, ms) {
    if (m.teacher) return pose(m, p, ms);
    clearTimeout(m.poseT);
    if (ms) m.poseT = setTimeout(function () { pz(m, basePose(m)); }, ms);
    if (m.pose === p) return;
    m.pose = p;
    m.bob.innerHTML = avatarSvg(m.a, p);
  }

  function place(m, x, y) { m.x = x; m.y = y; m.tx = null; render(m); }
  function render(m) {
    m.s = m.teacher ? m.ts : S.room === 'class' ? classScale(m.y) : scaleAt(m.y) * S.crowdK;
    var st = m.el.style;
    st.left = m.x.toFixed(2) + '%';
    st.top = m.y.toFixed(2) + '%';
    st.setProperty('--s', m.s.toFixed(3));
    st.setProperty('--dir', m.dir);
    st.zIndex = String(Math.round(m.y * 5) * 3 + 1);   // 의자(+0) · 사람(+1) · 책상(+2)
  }

  /** 걸어가기. run=true면 뛰기. 도착하면 Promise 완료 */
  function walkTo(m, x, y, run) {
    if (m.done) m.done(false);
    m.tx = x; m.ty = y;
    m.speed = run ? 22 + Math.random() * 6 : 6 + Math.random() * 3;
    m.el.classList.add(run ? 'running' : 'walking');
    m.el.classList.remove(run ? 'walking' : 'running');
    if (!m.teacher) pz(m, 'walk');
    return new Promise(function (res) {
      var guard = setTimeout(function () { finish(true); }, 16000);
      function finish(ok) { clearTimeout(guard); if (m.done === finish) m.done = null; res(ok); }
      m.done = finish;
    });
  }
  function stopWalk(m) {
    var was = m.tx != null;
    m.tx = null;
    m.el.classList.remove('walking', 'running');
    if (was && !m.teacher && m.pose === 'walk') pz(m, basePose(m));
    if (m.done) { var d = m.done; m.done = null; d(true); }
  }

  var last = 0;
  function frame(t) {
    var dt = Math.min(0.05, (t - last) / 1000 || 0);
    last = t;
    var ar = 16 / 9;
    Object.keys(S.mates).forEach(function (id) { step(S.mates[id], dt, ar); });
    (S.staff || []).forEach(function (t) { step(t, dt, ar); });
    requestAnimationFrame(frame);
  }
  function step(m, dt, ar) {
    if (m.tx == null) return;
    var dx = m.tx - m.x, dy = (m.ty - m.y) / ar;
    var dist = Math.sqrt(dx * dx + dy * dy);
    var v = m.speed * (0.55 + 0.45 * m.s) * dt;
    if (Math.abs(dx) > 0.3) m.dir = dx < 0 ? -1 : 1;
    if (dist <= v || dist < 0.05) { m.x = m.tx; m.y = m.ty; render(m); stopWalk(m); return; }
    m.x += dx / dist * v;
    m.y += dy / dist * v * ar;
    render(m);
  }

  function face(m, other) { m.dir = other.x < m.x ? -1 : 1; render(m); }

  /** 말풍선. free=true(로비 혼잣말)면 자리가 날 때만: 동시에 최대 MAX_TALK개 · 옆 사람이 말하는 중이면 쉼 */
  var MAX_TALK = 3;
  function say(m, text, ms, free) {
    ms = ms || 2600;
    if (!text || !m) return Promise.resolve();   // 시트에 그 상황 대사가 없거나 그 자리 사람이 꺼져 있으면 조용히
    if (free && !roomToTalk(m)) return Promise.resolve();
    m.say.textContent = text;
    clampSay(m);
    m.el.classList.add('talking');
    clearTimeout(m.sayT);
    return new Promise(function (res) {
      m.sayT = setTimeout(function () { m.el.classList.remove('talking'); res(); }, ms);
    });
  }
  function talkers() { return list().filter(function (o) { return o.el.classList.contains('talking'); }); }
  function mateW(y) { return 7.5 * scaleAt(y) * S.crowdK; }   // 캐릭터 한 명 너비 (화면 가로 %)
  function roomToTalk(m, extra) {
    if (S.scene !== 'lobby') return true;
    var t = talkers().filter(function (o) { return o !== m; });
    if (t.length + (extra || 0) >= MAX_TALK) return false;
    return !t.some(function (o) { return Math.abs(o.x - m.x) < mateW(m.y) * 1.6 && Math.abs(o.y - m.y) < 14; });
  }
  /** 말풍선이 화면 왼쪽·오른쪽 밖으로 나가지 않게 옆으로 밀기 (꼬리는 그대로 머리 위) */
  function clampSay(m) {
    if (m.teacher) return;
    var b = m.say, st = $('stage').getBoundingClientRect();
    var was = m.el.classList.contains('talking');
    b.style.transition = 'none';
    b.style.setProperty('--bx', '0px');
    m.el.classList.add('talking');
    var r = b.getBoundingClientRect(), k = r.width / Math.max(1, b.offsetWidth);
    var pad = Math.max(16 * k, st.width * 0.012), sh = 0;
    if (r.left < st.left + pad) sh = st.left + pad - r.left;
    else if (r.right > st.right - pad) sh = st.right - pad - r.right;
    b.style.setProperty('--bx', (sh / k).toFixed(1) + 'px');
    if (!was) m.el.classList.remove('talking');
    void b.offsetWidth;
    b.style.transition = '';
  }
  /** (x, y)에 섰을 때 가장 가까운 사람과의 간격 (캐릭터 너비 배수 · 앞뒤로 먼 사람은 안 셈) */
  function roominess(x, y, self) {
    var best = 99;
    list().forEach(function (o) {
      if (o === self || o.el.classList.contains('gone')) return;
      var ox = o.tx != null ? o.tx : o.x, oy = o.ty != null ? o.ty : o.y;
      if (Math.abs(oy - y) > 6) return;
      best = Math.min(best, Math.abs(ox - x) / mateW(y));
    });
    return best;
  }
  /** 다른 사람과 0.85명 너비 이상 떨어진 빈자리 (못 찾으면 가장 넓은 곳) */
  function freeSpot(m, near) {
    var best = null, bestR = -1;
    for (var i = 0; i < 10; i++) {
      var p = near && i < 6 ? { x: clamp(m.x + (Math.random() - 0.5) * 36, FLOOR.x0, FLOOR.x1), y: clamp(m.y + (Math.random() - 0.5) * 14, FLOOR.y0, FLOOR.y1) } : randSpot();
      var r = roominess(p.x, p.y, m);
      if (r >= 0.85) return p;
      if (r > bestR) { best = p; bestR = r; }
    }
    return best;
  }
  /** 머리 위 이모지 */
  var EMO = { '🙌': 'highfive', '💛': 'heart', '💖': 'heart', '✨': 'sparkle', '😆': 'laugh', '🤣': 'laugh', '🎵': 'music', '💎': 'gem', '💡': 'idea', '✏️': 'pencil', '📝': 'pencil', '🙏': 'pray', '👀': 'eyes', '💫': 'swirl', '👏': 'clap', '😍': 'heart', '☺️': 'heart', '😊': 'sparkle',
    '🔥': 'fire', '🔍': 'search', '🔎': 'search', '🌱': 'sprout', '🌿': 'sprout', '🎨': 'palette', '👍': 'thumbsup', '☀️': 'sun', '🌅': 'sun', '👑': 'crown', '✌️': 'victory', '✌': 'victory',
    '🥇': 'medal1', '🥈': 'medal2', '🥉': 'medal3', '🏃': 'run', '✔': 'check', '✔️': 'check', '✅': 'check', '🎂': 'cake' };
  /** 글자 속 이모지 하나 → 그림 (변형 선택자 차이도 인정) */
  function emoKey(ch) { return EMO[ch] ? ch : EMO[String(ch).replace(/\uFE0F/g, '')] ? String(ch).replace(/\uFE0F/g, '') : EMO[ch + '\uFE0F'] ? ch + '\uFE0F' : ''; }
  function emoHtml(ch) { var k = emoKey(ch); return k ? '<img src="img/fx/emo_' + EMO[k] + '.webp" alt="">' : A.esc(ch); }
  function emote(m, ch, ms) {
    m.emo.innerHTML = emoHtml(ch);
    m.el.classList.remove('emo-on'); void m.el.offsetWidth; m.el.classList.add('emo-on');
    clearTimeout(m.emoT);
    m.emoT = setTimeout(function () { m.el.classList.remove('emo-on'); }, ms || 1600);
  }
  function act(m, cls, ms) {
    m.el.classList.remove(cls); void m.el.offsetWidth; m.el.classList.add(cls);
    setTimeout(function () { m.el.classList.remove(cls); }, ms || 900);
    if (m.teacher || m.state === 'seated' || m.tx != null) return;
    if (cls === 'hop' || cls === 'dance') pz(m, 'happy', (ms || 900) + 200);     // 만세 점프
    else if (cls === 'wave' || cls === 'bow') pz(m, 'wave', (ms || 900) + 300);  // 손 인사
  }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  // ───────────────────────────── 도착 ─────────────────────────────
  function runQueue() {
    if (S.busy || !S.queue.length || S.transitioning) return;
    S.busy = true;
    var a = S.queue.shift();
    if (!S.mates[a.id]) addMate(a, 'drop');
    hello(a);
    if (S.scene === 'class' && S.teacher) setTimeout(function () { pose(S.teacher, 'wave', 2400); say(S.teacher, T.welcome(a), 2400); }, 900);
    setTimeout(function () { S.busy = false; runQueue(); }, S.queue.length ? 2600 : 4200);
  }

  function hello(a) {
    var box = $('hello');
    $('hello-av').innerHTML = avatarSvg(a, 'happy');
    $('hello-name').textContent = a.name + ' 도착!';
    var sub = a.order + '번째';
    if (a.order <= 3) sub += ' · ' + ['🥇 금왕관', '🥈 은왕관', '🥉 동왕관'][a.order - 1];
    if (a.today) sub += ' · 💎 +' + a.today;
    if (a.bday) sub += ' · 🎂 생일 축하해요!';
    $('hello-sub').textContent = sub;
    var hl = A.line(a);
    $('hello-line').textContent = hl ? '“' + hl + '”' : '';
    box.hidden = false;
    box.classList.remove('show');
    void box.offsetWidth;
    box.classList.add('show');
    clearTimeout(hello.t);
    hello.t = setTimeout(function () { box.classList.remove('show'); setTimeout(function () { box.hidden = true; }, 400); }, 3800);
  }

  function burst(m, kind) {
    var fx = document.createElement('div');
    fx.className = 'burst' + (kind ? ' ' + kind : '');
    fx.style.left = m.x + '%';
    fx.style.top = (m.y - heightPct(m) * 0.6) + '%';
    for (var i = 0; i < 12; i++) {
      var p = document.createElement('i');
      p.style.setProperty('--a', (i * 30) + 'deg');
      fx.appendChild(p);
    }
    $('crowd').appendChild(fx);
    setTimeout(function () { fx.remove(); }, 1400);
  }
  function floatFx(x, y, ch) {
    var f = document.createElement('div');
    f.className = 'float-fx';
    f.innerHTML = emoHtml(ch);
    f.style.left = x + '%';
    f.style.top = y + '%';
    $('crowd').appendChild(f);
    setTimeout(function () { f.remove(); }, 1600);
  }

  // ───────────────────────────── 공방에서 놀기 ─────────────────────────────
  function list() { return S.order.map(function (id) { return S.mates[id]; }).filter(Boolean); }
  function idle() { var now = Date.now(); return list().filter(function (m) { return m.state === 'idle' && m.tx == null && now > m.idleUntil; }); }
  function any(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function ctx() { return { theme: (S.theme || {}).theme, hour: new Date(nowMs() + 9 * 3600e3).getUTCHours() }; }

  function brain() {
    if (S.scene !== 'lobby' || S.transitioning || document.hidden) return;
    var free = idle();
    if (!free.length) return;
    if (S.phase === 'soon') { // 수업 1분 전: 문 쪽으로 모이기
      var m0 = any(free);
      var near = m0.x > 54 && m0.y < 85;
      if (!near) { m0.state = 'walk'; walkTo(m0, 56 + Math.random() * 30, 66 + Math.random() * 18).then(function () { m0.state = 'idle'; if (Math.random() < 0.5) say(m0, T.soon(), 2200, true); }); }
      else if (Math.random() < 0.4) { say(m0, T.soon(), 2200, true); act(m0, 'hop', 700); }
      return;
    }
    // 너무 붙어 선 사람(0.6명 너비 안)이 있으면 그 사람부터 빈자리로
    var stuck = free.filter(function (m) { return roominess(m.x, m.y, m) < 0.6; });
    if (stuck.length) return wander(any(stuck));
    var r = Math.random();
    var zones = R.info((S.theme || {}).theme).zones;
    if (zones && r < 0.14) return zoneAct(any(free), any(zones));
    var maxPairs = 1 + Math.floor(list().length / 7);
    if (r < 0.38 && free.length >= 2 && S.pairs < maxPairs) return pairAct(free);
    if (r < 0.46 && free.length >= 4 && !S.groupOn) return groupAct(free);
    if (r < 0.85) return wander(any(free));
    soloAct(any(free));
  }

  function wander(m) {
    var p = freeSpot(m, Math.random() < 0.7);
    m.state = 'walk';
    walkTo(m, p.x, p.y).then(function () { m.state = 'idle'; m.idleUntil = Date.now() + 1500 + Math.random() * 3000; });
  }

  /** 공방 활동 구역(불 달구기 · 보석 세공 · 꾸미기 · 수다)에 가서 놀기 */
  function zoneAct(m, z) {
    m.state = 'busy';
    walkTo(m, clamp(z.x + (Math.random() - 0.5) * 7, FLOOR.x0, FLOOR.x1), z.y + Math.random() * 2.5).then(function () {
      if (S.scene !== 'lobby' || S.transitioning) return;
      m.dir = z.x < m.x ? -1 : 1; render(m);
      emote(m, z.emo, 2000);
      if (z.play === 'show') pz(m, A.lookOf(m.a).pose || 'happy', 2600);   // 조명 무대: 자기 대표 포즈(없으면 만세)
      else act(m, z.play || 'hop', z.play === 'nod' ? 1400 : 800);
      return say(m, T.zone(z.name, m.a) || any(z.lines || ['']), 2600, true);
    }).then(function () { if (m.state === 'busy') { m.state = 'idle'; m.idleUntil = Date.now() + 2500; } });
  }

  function soloAct(m) {
    var k = Math.floor(Math.random() * 5);
    if (k === 0) { act(m, 'hop', 700); emote(m, any(['✨', '🎵', '💎', '😊'])); }
    else if (k === 1) { act(m, 'wave', 1400); say(m, any(['안녕~!', '여기야 여기!', '하이!', '반가워!']), 1800, true); }
    else if (k === 2) { act(m, 'spin', 900); emote(m, '💫'); }
    else if (k === 3) { m.dir = -m.dir; render(m); setTimeout(function () { m.dir = -m.dir; render(m); }, 900); emote(m, '👀'); }
    else { say(m, A.line(m.a), 2600, true); }
    m.idleUntil = Date.now() + 2000;
  }

  function pairAct(free) {
    var a = any(free);
    var others = free.filter(function (x) { return x !== a; }).sort(function (p, q) { return Math.abs(p.x - a.x) - Math.abs(q.x - a.x); });
    var b = others[Math.floor(Math.random() * Math.min(3, others.length))];
    if (!b || !roomToTalk(a, 1) || !roomToTalk(b, 1)) return;
    var talk = T.pair(a.a, b.a, ctx());
    if (!talk) return;
    a.state = b.state = 'busy';
    S.pairs++;
    var side = a.x < b.x ? -1 : 1;
    var gap = 7.5 * scaleAt(b.y) * S.crowdK;
    var tx = clamp(b.x + side * gap, FLOOR.x0, FLOOR.x1 + 4);
    if (Math.abs(tx - b.x) < gap * 0.6) tx = clamp(b.x - side * gap, FLOOR.x0, FLOOR.x1 + 4);
    walkTo(a, tx, b.y + 0.3).then(function () {
      if (S.scene !== 'lobby' || S.transitioning) return;
      face(a, b); face(b, a);
      a.talkPose = b.talkPose = true; pz(a, 'wave'); pz(b, 'wave');   // 서로 보고 손 흔들며 수다
      var who = [a, b];
      var seq = Promise.resolve();
      talk.lines.forEach(function (l) {
        seq = seq.then(function () { if (S.transitioning) return; act(who[l[0]], 'nod', 500); return say(who[l[0]], l[1], Math.max(1700, 900 + l[1].length * 85)); });
      });
      return seq.then(function () { if (!S.transitioning) return pairFx(a, b, talk.fx); });
    }).then(function () {
      S.pairs = Math.max(0, S.pairs - 1);
      [a, b].forEach(function (m) { m.talkPose = false; if (m.state === 'busy') { m.state = 'idle'; m.idleUntil = Date.now() + 1500 + Math.random() * 2500; } if (m.pose === 'wave') pz(m, basePose(m)); });
    });
  }

  function pairFx(a, b, fx) {
    var mx = (a.x + b.x) / 2, my = Math.min(a.y, b.y) - heightPct(a) * 0.55;
    if (fx === 'highfive') { act(a, 'hop', 700); act(b, 'hop', 700); act(a, 'wave', 900); act(b, 'wave', 900); floatFx(mx, my, '🙌'); burst({ x: mx, y: my + heightPct(a) * 0.6, s: a.s }, 'small'); }
    else if (fx === 'heart') { floatFx(mx, my, '💛'); emote(a, '☺️'); emote(b, '☺️'); }
    else if (fx === 'spark') { floatFx(mx, my, '✨'); act(a, 'hop', 700); }
    else if (fx === 'laugh') { act(a, 'giggle', 1200); act(b, 'giggle', 1200); emote(a, '😆'); emote(b, '🤣'); }
    else if (fx === 'dance') { act(a, 'dance', 1800); act(b, 'dance', 1800); floatFx(mx, my, '🎵'); }
    else if (fx === 'gem') { floatFx(mx, my, '💎'); act(b, 'hop', 700); emote(b, '😍'); }
    else if (fx === 'bow') { act(a, 'bow', 1000); act(b, 'bow', 1000); }
    return wait(1300);
  }

  function groupAct(free) {
    var n = Math.min(free.length, 3 + Math.floor(Math.random() * 3));
    var team = free.slice().sort(function () { return Math.random() - 0.5; }).slice(0, n);
    var c = { x: 18 + Math.random() * 58, y: 72 + Math.random() * 16 };
    var g = T.group();
    if (!g || talkers().length) return;
    S.groupOn = true;
    team.forEach(function (m) { m.state = 'busy'; });
    var leader = team[0];
    say(leader, g.call, 2200);
    Promise.all(team.map(function (m, i) {
      var ang = (i / team.length) * Math.PI * 2 + Math.PI / 2;
      return walkTo(m, clamp(c.x + Math.cos(ang) * 6.5, FLOOR.x0, FLOOR.x1), clamp(c.y + Math.sin(ang) * 4, FLOOR.y0, FLOOR.y1), Math.random() < 0.4);
    })).then(function () {
      if (S.transitioning || S.scene !== 'lobby') return;
      team.forEach(function (m) { m.dir = m.x < c.x ? 1 : -1; render(m); });
      return wait(400).then(function () {
        team.forEach(function (m, i) { setTimeout(function () { act(m, 'hop', 700); if (i < MAX_TALK) say(m, g.chorus[i % g.chorus.length], 2000); else emote(m, '✨', 1800); }, i * 120); });   // 말풍선은 최대 3개, 나머지는 이모지
        floatFx(c.x, c.y - 20, '✨');
        return wait(2400);
      });
    }).then(function () {
      S.groupOn = false;
      team.forEach(function (m) { if (m.state === 'busy') { m.state = 'idle'; m.idleUntil = Date.now() + 1000 + Math.random() * 3000; } });
    });
  }

  // ───────────────────────────── 뽐내기 포즈 (상점에서 산 대표 포즈) · 생일 ─────────────────────────────
  // 수업 전 로비·수업 끝 자유 시간에만. 걷던 사람은 잠깐 멈춰서 3~5초 포즈 + 이모트, 12~20초마다
  function showOff() {
    if (S.scene !== 'lobby' || S.transitioning || document.hidden) return;
    var now = Date.now();
    list().forEach(function (m) {
      var lk = A.lookOf(m.a);
      if (lk.bday && (!m.cakeAt || now > m.cakeAt)) {   // 생일: 25~40초마다 🎂
        if (m.cakeAt && m.state !== 'busy') emote(m, '🎂', 2200);
        m.cakeAt = now + 25000 + Math.random() * 15000;
      }
      if (!lk.pose) return;
      if (!m.showAt) { m.showAt = now + 3000 + Math.random() * 15000; return; }   // 처음엔 사람마다 엇갈리게
      if (now < m.showAt) return;
      if (m.state !== 'idle' && m.state !== 'walk') { m.showAt = now + 2000; return; }   // 대화·놀이 중이면 조금 뒤에
      if (m.el.classList.contains('talking')) { m.showAt = now + 2000; return; }
      var ms = 3000 + Math.random() * 2000;
      if (m.tx != null) stopWalk(m);
      m.state = 'busy';
      pz(m, lk.pose, ms);
      emote(m, A.SHOW[lk.pose].emo, Math.min(ms, 2600));
      if (lk.pose === 'hero' && m.a.order <= 3) burst(m, 'small');   // 왕관 쓴 히어로는 반짝
      setTimeout(function () { if (m.state === 'busy') { m.state = 'idle'; m.idleUntil = Date.now() + 1200; } }, ms);
      m.showAt = now + ms + 12000 + Math.random() * 8000;
    });
  }

  // 혼잣말: 아무나 가끔 한마디 (대화 중이 아닌 사람)
  function chatter() {
    if (document.hidden || S.transitioning) return;
    var pool = list().filter(function (m) { return (m.state === 'idle' || m.state === 'walk' || m.state === 'seated') && !m.el.classList.contains('talking'); });
    if (!pool.length) return;
    var m = any(pool);
    if (S.scene === 'class') return classAct(m);
    say(m, S.phase === 'soon' ? T.soon() : T.line(m.a, ctx()), 2600, true);
  }

  // ───────────────────────────── 시계 · 수업 시간 ─────────────────────────────
  function nowMs() { return Date.now() + S.clockOff; }
  function todayStartMs() { var d = new Date(nowMs() + 9 * 3600e3); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - 9 * 3600e3; }
  function hm(t) { var p = String(t).split(':'); return (Number(p[0]) * 60 + Number(p[1])) * 60e3; }
  function sessions() {
    if (S.testSched) return S.testSched;
    return realSessions();
  }
  function realSessions() {
    if (!S.data || !S.data.cls.isClassDay) return [];
    var base = todayStartMs();
    return (S.data.schedule || []).map(function (x) { return { name: x.name, start: base + hm(x.start), end: base + hm(x.end), startText: x.start, endText: x.end }; });
  }
  function two(n) { return ('0' + n).slice(-2); }
  function hhmm(ms) { var d = new Date(ms + 9 * 3600e3); return two(d.getUTCHours()) + ':' + two(d.getUTCMinutes()); }
  function left(ms) {
    var s = Math.max(0, Math.ceil(ms / 1000));
    if (s >= 3600) return Math.floor(s / 3600) + '시간 ' + two(Math.floor(s % 3600 / 60)) + '분';
    return two(Math.floor(s / 60)) + ':' + two(s % 60);
  }

  /** 강사님이 모니터 메뉴에서 직접: 지금 수업 시작 (다음 수업을 당겨서, 없으면 2시간) */
  function manualStart() {
    var now = nowMs(), list = sessions();
    if (list.some(function (x) { return now >= x.start && now < x.end; })) return;
    var next = list.find(function (x) { return now < x.start; });
    var mine = { name: next ? next.name : '수업', start: now - 1000, end: next ? next.end : now + 120 * 60e3 };
    S.testSched = list.filter(function (x) { return x !== next; }).concat([mine]).sort(function (a, b) { return a.start - b.start; });
    S.manualDay = PM.MOCK ? null : todayStartMs();
  }
  /** 지금 수업 끝 (진행 중인 수업만 2초 뒤에 끝냄, 나머지 시간표는 그대로) */
  function manualEnd() {
    var now = nowMs(), list = sessions();
    var cur = list.find(function (x) { return now >= x.start && now < x.end; });
    if (!cur) return;
    S.testSched = list.map(function (x) { return x === cur ? Object.assign({}, x, { end: now + 1500 }) : x; });
    if (!PM.MOCK) S.manualDay = todayStartMs();
  }

  function tick() {
    var now = nowMs();
    if (S.manualDay && todayStartMs() !== S.manualDay) { S.testSched = null; S.manualDay = null; }   // 다음 날엔 시간표대로
    var d = new Date(now + 9 * 3600e3);
    $('clock').textContent = two(d.getUTCHours()) + ':' + two(d.getUTCMinutes());
    $('clock-s').textContent = ':' + two(d.getUTCSeconds());
    if (!S.data) return;
    var list = sessions();
    var cur = list.find(function (x) { return now >= x.start && now < x.end; });
    var next = list.find(function (x) { return now < x.start; });
    var phase = cur ? 'class' : next ? (next.start - now <= 60e3 ? 'soon' : 'before') : list.length ? 'done' : 'none';
    var box = $('timer');
    box.className = 'stage-timer ' + phase;
    if (cur) {
      $('t-label').textContent = cur.name + ' 중 · ' + hhmm(cur.end) + ' 끝';
      $('t-value').textContent = left(cur.end - now);
      $('t-bar').style.width = ((now - cur.start) / (cur.end - cur.start) * 100).toFixed(1) + '%';
    } else if (next) {
      $('t-label').textContent = next.name + ' ' + hhmm(next.start) + ' 시작까지';
      $('t-value').textContent = left(next.start - now);
      $('t-bar').style.width = Math.max(0, 100 - (next.start - now) / 3600e3 * 100).toFixed(1) + '%';
    } else if (list.length) {
      $('t-label').textContent = '오늘 수업 끝';
      $('t-value').textContent = '수고했어요 👏';
      $('t-bar').style.width = '100%';
    } else {
      $('t-label').textContent = S.data.cls.isClassDay ? '수업 시간 미설정' : '오늘은 수업 없는 날';
      $('t-value').textContent = S.data.cls.daysText || '';
      $('t-bar').style.width = '0%';
    }
    // 마지막 10초: 화면 가운데에 크게
    var big = $('big-count');
    var remain = next ? Math.ceil((next.start - now) / 1000) : 99;
    if (next && remain <= 10 && remain >= 1 && S.scene === 'lobby') {
      if (big.textContent !== String(remain)) { big.textContent = String(remain); big.hidden = false; big.classList.remove('pop'); void big.offsetWidth; big.classList.add('pop'); }
    } else if (!big.hidden && big.textContent !== '') { big.hidden = true; big.textContent = ''; }

    $('dock-start').hidden = phase === 'class';
    $('dock-end').hidden = phase !== 'class';
    var prev = S.phase;
    S.phase = phase;
    if (S.transitioning) return;
    if (phase === 'class' && S.scene !== 'class') {
      var fresh = cur && now - cur.start < 120e3 && prev && prev !== 'class';
      goClass(!fresh);
    } else if (phase !== 'class' && S.scene === 'class') {
      var ended = prev === 'class';
      goLobby(!ended);
    }
  }

  // ───────────────────────────── 수업 시작: 문으로 달려가 교실로 ─────────────────────────────
  function banner(text, sub) {
    var b = $('banner');
    $('banner-t').textContent = text;
    $('banner-s').textContent = sub || '';
    b.hidden = false;
    b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
    clearTimeout(banner.t);
    banner.t = setTimeout(function () { b.classList.remove('show'); setTimeout(function () { b.hidden = true; }, 500); }, 2600);
  }
  function wipe(mid) {
    var w = $('wipe');
    w.hidden = false;
    w.classList.remove('go'); void w.offsetWidth; w.classList.add('go');
    setTimeout(mid, 650);
    setTimeout(function () { w.hidden = true; w.classList.remove('go'); }, 1400);
  }

  /** 모두 문으로 뛰어가서 사라지기 */
  function rushOut(leaving) {
    door(true);
    var ms = list().sort(function (p, q) { return Math.hypot(p.x - DOOR.x, (p.y - DOOR.y) * 0.56) - Math.hypot(q.x - DOOR.x, (q.y - DOOR.y) * 0.56); });
    ms.forEach(function (m) { m.state = 'busy'; m.el.classList.remove('seated'); pz(m, 'idle'); });
    labelDesks();
    return Promise.all(ms.map(function (m, i) {
      return wait(i * 110 + Math.random() * 120).then(function () {
        if (Math.random() < 0.4) say(m, leaving ? T.back() : T.rush(), 1600);
        return walkTo(m, DOOR.x - 1 + Math.random() * 2, DOOR.y + Math.random() * 1.5, true);
      }).then(function () { m.el.classList.add('gone'); });
    }));
  }

  function goClass(instant) {
    S.scene = 'class';
    $('empty').hidden = true;
    if (instant) {
      drawRoom(); drawHeader(S.data); addTeacher(); drawDesks(); seatAllNow();
      return;
    }
    S.transitioning = true;
    $('big-count').hidden = true;
    banner('수업 시작!', '다 같이 교실로 출발 🏃');
    list().forEach(function (m) { stopWalk(m); });
    var timeout = wait(9000);
    Promise.race([rushOut(), timeout]).then(function () {
      wipe(function () {
        drawRoom(); drawHeader(S.data); door(true);
        addTeacher(); drawDesks();
        list().forEach(function (m) { m.el.classList.remove('gone'); place(m, DOOR.x, DOOR.y); m.el.classList.add('hidden-in'); });
      });
      return wait(900);
    }).then(function () {
      say(S.teacher, T.start(), 2600);
      S.staff.forEach(function (t) { pose(t, 'wave', 2600); });
      return Promise.all(list().map(function (m, i) { return wait(i * 180).then(function () { m.el.classList.remove('hidden-in'); return goSeat(m, 0); }); }));
    }).then(function () {
      door(false);
      S.transitioning = false;
      setTimeout(function () { if (S.teacher) say(S.teacher, '자, 오늘 수업 시작할게요!', 3000); }, 600);
    });
  }

  function goLobby(instant) {
    S.scene = 'lobby';
    if (instant) {
      removeTeacher(); clearDesks(); drawRoom(); drawHeader(S.data);
      list().forEach(function (m) { m.el.classList.remove('seated', 'gone', 'hidden-in'); var p = slot(m.a.order - 1); m.state = 'idle'; place(m, p.x, p.y); pz(m, 'idle'); });
      $('empty').hidden = list().length > 0;
      return;
    }
    S.transitioning = true;
    banner('수업 끝!', '오늘도 수고했어요 👏');
    if (S.teacher) say(S.teacher, T.end(), 2400);
    S.staff.forEach(function (t) { pose(t, t === S.teacher ? 'cheer' : 'clap', 2600); });
    S.scene = 'class'; // 나가는 동안은 교실 대사
    wait(1600).then(function () { return Promise.race([rushOut(true), wait(9000)]); }).then(function () {
      S.scene = 'lobby';
      wipe(function () {
        removeTeacher(); clearDesks(); drawRoom(); drawHeader(S.data); door(true);
        list().forEach(function (m) { m.el.classList.remove('gone', 'seated'); place(m, DOOR.x, DOOR.y); m.el.classList.add('hidden-in'); });
      });
      return wait(900);
    }).then(function () {
      return Promise.all(list().map(function (m, i) {
        return wait(i * 150).then(function () {
          m.el.classList.remove('hidden-in');
          var p = randSpot();
          if (Math.random() < 0.35) say(m, T.back(), 2000);
          return walkTo(m, p.x, p.y, Math.random() < 0.3);
        }).then(function () { m.state = 'idle'; m.idleUntil = Date.now() + 1500; });
      }));
    }).then(function () { door(false); S.transitioning = false; $('empty').hidden = list().length > 0; });
  }

  // ───────────────────────────── 교실 ─────────────────────────────
  // 지그재그 가로 3줄 (뒷줄 y70 · 가운데줄 y81 반 칸 어긋남 · 앞줄 y92). 겹치지 않게 사람 수에 맞춰 간격·크기를 정함.
  // 일찍 온 순서대로 앞줄 가운데부터 → 가운데줄 → 뒷줄. 의자 → 사람 → 책상 순서로 겹침.
  // (가이드 기준 y70/81/92 · 교단 y55~56을 이 교실 그림의 바닥선에 맞춰 조금 내림)
  var CROWS = [{ y: 93, x0: 10, x1: 90 }, { y: 82.5, x0: 10, x1: 90, half: true }, { y: 72, x0: 10, x1: 90 }];
  // 강사진 자리 · 기본값 (시트 '강사진' 탭이 있으면 그 이름·호칭·그림으로 바뀜)
  var SPOT_POS = { center: { x: 50, y: 61.5, s: 0.98 }, left: { x: 34, y: 62.5, s: 0.9 }, right: { x: 66, y: 62.5, s: 0.9 } };
  var DEFAULT_CREW = [
    { spot: 'center', pic: 'main', name: '강사님' },
    { spot: 'left', pic: 'lee', name: '이지희 전도사님' },
    { spot: 'right', pic: 'ahn', name: '안소현 전도사님' }
  ];
  S.crew = DEFAULT_CREW;
  function setCrew(list) {
    var ok = (list || []).filter(function (c) { return SPOT_POS[c.spot] && A.TEACHERS[c.pic]; });
    S.crew = list ? ok : DEFAULT_CREW;
    var main = S.crew.filter(function (c) { return c.spot === 'center'; })[0];
    T.setCrew(main ? main.name : '강사님');
    if (S.staff && S.staff.length) { removeTeacher(); addTeacher(); }   // 교실에 서 있으면 바로 바꿔 세움
  }
  var SIT_K = 0.68;  // 앉은 사람은 책상 크기에 맞게 작게 (앞줄 머리가 뒷줄을 가리지 않게)
  function perRow(n) { var k = 5; while (k < 12 && 3 * k + 1 < n) k++; return k; }
  function seats(n) {
    var k = perRow(n), sp = 80 / (k - 1), out = [];
    S.classK = Math.min(1, sp / (9.4 * 0.98 * SIT_K));
    CROWS.forEach(function (row, r) {
      var xs = [];
      if (row.half) for (var i = 0; i <= k; i++) xs.push(row.x0 - sp / 2 + i * sp);
      else for (var j = 0; j < k; j++) xs.push(row.x0 + j * sp);
      xs.sort(function (a, b) { return Math.abs(a - 50) - Math.abs(b - 50) || a - b; });   // 가운데부터
      xs.forEach(function (x) { out.push({ x: x, y: row.y, row: r }); });
    });
    return out.slice(0, Math.max(n, 1));
  }
  function classScale(y) { return (0.78 + (y - 72) / 21 * 0.2) * S.classK * SIT_K; }
  function seatCount() { var d = S.data || { total: 0, arrivals: [] }; return Math.max(12, Math.min(37, Math.max(d.total || 0, d.arrivals.length))); }
  function seatOf(m) {
    var all = seats(seatCount());
    var k = S.order.indexOf(m.a.id);
    return all[k] || { x: 8 + (k % 12) * 7, y: 97 };
  }
  function goSeat(m) {
    var seat = seatOf(m);
    m.state = 'busy';
    m.el.classList.remove('seated');
    // 책상 줄 사이로: 먼저 자기 책상 바로 앞(아래) 통로로, 그다음 의자로
    return walkTo(m, seat.x, Math.min(99, seat.y + 4.5), false).then(function () {
      return walkTo(m, seat.x, seat.y);
    }).then(function () { sitDown(m); });
  }
  function sitDown(m) { stopWalk(m); m.state = 'seated'; m.dir = 1; m.el.classList.add('seated'); render(m); pz(m, 'sit'); labelDesks(); }
  function seatAllNow() { list().forEach(function (m) { var s = seatOf(m); place(m, s.x, s.y); sitDown(m); }); }

  function drawDesks() {
    var all = seats(seatCount());
    if (S.desks.length === all.length) return;
    clearDesks();
    all.forEach(function (p) {
      var s = classScale(p.y) / SIT_K * 0.84, z = Math.round(p.y * 5) * 3;
      var ch = document.createElement('div');
      ch.className = 'chair';
      ch.style.cssText = 'left:' + p.x + '%;top:' + (p.y - 0.6) + '%;--s:' + s.toFixed(3) + ';z-index:' + z;
      ch.innerHTML = '<img src="img/class/chair.webp" alt="">';
      var d = document.createElement('div');
      d.className = 'desk';
      d.style.cssText = 'left:' + p.x + '%;top:' + (p.y + 0.9) + '%;--s:' + s.toFixed(3) + ';z-index:' + (z + 2);
      d.innerHTML = '<img src="img/class/desk.webp" alt=""><div class="desk-name"></div>';
      $('crowd').appendChild(ch);
      $('crowd').appendChild(d);
      S.desks.push(d); S.chairs.push(ch);
    });
    list().forEach(function (m) { if (m.state === 'seated') { var s = seatOf(m); place(m, s.x, s.y); } });
    labelDesks();
  }
  /** 앉은 사람 이름은 책상 앞판 아래 반투명 캡슐에 */
  function labelDesks() {
    S.desks.forEach(function (d, i) {
      var m = S.mates[S.order[i]];
      var tag = d.querySelector('.desk-name');
      var on = m && m.state === 'seated';
      tag.textContent = on ? m.a.name : '';
      tag.className = 'desk-name' + (on && m.a.order <= 3 ? ' r' + m.a.order : '');
    });
  }
  function clearDesks() { S.desks.concat(S.chairs).forEach(function (d) { d.remove(); }); S.desks = []; S.chairs = []; }

  // 강사진: 가운데(강사님 대사) + 양옆(전도사님 대사) — 교단, 학생 뒷줄과 통로로 떨어짐. 이름·호칭은 시트 '강사진' 탭
  function addTeacher() {
    if (S.staff && S.staff.length) return;
    S.staff = S.crew.map(function (c) {
      var sp = SPOT_POS[c.spot];
      var el = document.createElement('div');
      el.className = 'mate teacher spot-' + c.spot + (c.spot === 'center' ? '' : ' assist');
      el.innerHTML = '<div class="mate-flip"><div class="mate-bob">' + A.svg({}, { teacher: c.pic }) + '</div></div>' +
        '<div class="mate-name r1">' + A.esc(c.name) + '</div><div class="mate-say"></div><div class="mate-emo"></div>';
      $('crowd').appendChild(el);
      var m = { a: { id: 'staff-' + c.spot, name: c.name }, who: c.pic, spot: c.spot, el: el, bob: el.querySelector('.mate-bob'), say: el.querySelector('.mate-say'), emo: el.querySelector('.mate-emo'), x: sp.x, y: sp.y, s: sp.s, ts: sp.s, tx: null, ty: null, speed: 5, state: 'teacher', dir: 1, teacher: true, tpose: 'idle' };
      render(m);
      return m;
    });
    S.teacher = S.staff.filter(function (m) { return m.spot === 'center'; })[0] || null;
    clearInterval(S.lectureT);
    S.lectureT = setInterval(lecture, 6500);
  }
  function removeTeacher() {
    clearInterval(S.lectureT);
    (S.staff || []).forEach(function (m) { m.el.remove(); });
    S.staff = []; S.teacher = null;
  }
  /** 강사진 자세 (강사님: idle · point · clap · cheer · wave · talk · book / 전도사님: idle · clap · cheer · wave · point) */
  function pose(m, p, ms) {
    if (!m) return;
    if (!A.TEACHERS[m.who].poses[p]) p = p === 'point' ? 'wave' : 'idle';
    clearTimeout(m.poseT);
    if (ms) m.poseT = setTimeout(function () { pose(m, 'idle'); }, ms);
    if (m.tpose === p) return;
    m.tpose = p;
    m.bob.innerHTML = A.svg({}, { teacher: m.who, pose: p });
  }
  function lecture() {
    var t = S.teacher;
    if (S.transitioning || document.hidden) return;
    var side = S.staff.filter(function (m) { return m !== t; });
    if (!t) {   // 가운데가 꺼져 있으면 양옆 분들만 가끔 맞장구
      if (side.length && Math.random() < 0.3) { var e0 = any(side); pose(e0, any(['clap', 'cheer', 'wave', 'point']), 2200); say(e0, T.amen(), 2000); }
      return;
    }
    var r = Math.random();
    if (r < 0.28) { pose(t, 'point', 3200); act(t, 'point', 1200); }
    else if (r < 0.48) pose(t, 'talk', 3400);                         // 설명하기
    else if (r < 0.62) { pose(t, 'book', 3600); emote(t, '📝', 2000); }   // 책 읽어 주기
    else if (r < 0.74) { pose(t, 'clap', 2000); emote(t, '👏'); }
    else if (r < 0.84) { pose(t, 'cheer', 1800); emote(t, any(['💡', '✨', '👍'])); }
    say(t, T.lecture(), 3200);
    // 전도사님들: 가끔 박수·맞장구·가리키기
    if (Math.random() < 0.35 && side.length) {
      var e = any(side);
      setTimeout(function () { pose(e, any(['clap', 'cheer', 'wave', 'point']), 2200); if (Math.random() < 0.3) emote(e, '👍'); say(e, T.amen(), 2000); }, 1800);
    }
  }

  function classAct(m) {
    if (m.state !== 'seated') return;
    var r = Math.random();
    if (r < 0.18) {
      act(m, 'hand', 2400); say(m, T.hand(), 2200);
      if (S.teacher) setTimeout(function () { pose(S.teacher, any(['point', 'talk']), 2400); say(S.teacher, T.reply(m.a), 2400); }, 1300);
    } else if (r < 0.32) { emote(m, '💡'); say(m, '아하!', 1500); act(m, 'hop', 600); }
    else if (r < 0.48) { emote(m, '✏️', 2200); act(m, 'write', 2200); }
    else if (r < 0.62) { act(m, 'nod', 1400); act(m, 'nod2', 1400); }
    else if (r < 0.72) { emote(m, any(['💛', '🙏', '😊', '📝'])); }
    else say(m, T.cls(), 2200);
  }

  // ───────────────────────────── 메뉴 ─────────────────────────────
  function openMenu() {
    $('menu-sched').hidden = !S.testSched;
    var box = $('menu-classes');
    box.innerHTML = '';
    S.classes.forEach(function (c) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = c.name + ' (' + c.daysText + ')' + (c.id === S.classId ? ' ✓' : '');
      b.addEventListener('click', function () {
        S.classId = c.id; PM.store(CLASS_KEY, c.id);
        resetAll();
        $('menu').hidden = true; poll();
      });
      box.appendChild(b);
    });
    $('menu').hidden = false;
  }
  function toggleFull() {
    if (window.PMFit) return PMFit.toggle();
    if (document.fullscreenElement) document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(function () { /* 무시 */ });
  }
  function keepAwake() {
    if (!('wakeLock' in navigator)) return;
    navigator.wakeLock.request('screen').catch(function () { /* 무시 */ });
  }

  boot();
})();
