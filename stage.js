/* PROJECT ME — 교육장 모니터 (대형 화면 메타버스)
 * 입구 태블릿에서 출석하면 4초 안에 캐릭터가 방에 등장합니다.
 * 일찍 온 순서대로 앞줄 가운데부터 자리를 잡고, 1~3등은 왕관을 씁니다.
 * 미리보기: stage.html?mock  (?mock&theme=원석 광산 처럼 방도 바꿔 볼 수 있음)
 */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var A = window.PMAvatar, R = window.PMRooms;
  var client = new PM.Client('stage');
  var CLASS_KEY = 'pm_stage_class_v1';
  var POLL_MS = 4000;

  var S = { classId: PM.store(CLASS_KEY) || '', classes: [], data: null, theme: null, shown: {}, queue: [], busy: false, stages: 3, fails: 0, timer: null };

  // 자리: 앞줄 가운데부터 바깥으로, 앞줄이 차면 뒷줄. (x, 발 위치 y는 화면 비율, s는 크기)
  var ROWS = [
    { y: 0.95, n: 9, s: 1.0 },
    { y: 0.82, n: 10, s: 0.84 },
    { y: 0.715, n: 11, s: 0.71 },
    { y: 0.635, n: 13, s: 0.6 },
    { y: 0.575, n: 15, s: 0.5 }
  ];
  function slot(k) {
    for (var r = 0; r < ROWS.length; r++) {
      var row = ROWS[r];
      if (k < row.n) {
        var i = k; // 가운데 → 왼쪽 → 오른쪽 → …
        var off = i === 0 ? 0 : (i % 2 ? -Math.ceil(i / 2) : Math.ceil(i / 2));
        if (row.n % 2 === 0) off += 0.5 * (i === 0 ? 1 : 1); // 짝수 줄은 반 칸 밀기 (뒷줄이 앞줄 사이로 보이게)
        var gap = 10.3 * row.s;
        return { x: 50 + off * gap, y: row.y * 100, s: row.s, z: 100 - r * 10, row: r };
      }
      k -= row.n;
    }
    var extra = Math.floor(k / 14);
    return { x: 8 + (k % 14) * 6.5, y: 64 - extra * 3, s: 0.55, z: 10, row: 9 };
  }

  // ───────────────────────────── 시작 ─────────────────────────────
  function boot() {
    $('menu-btn').addEventListener('click', openMenu);
    $('menu-close').addEventListener('click', function () { $('menu').hidden = true; });
    $('menu-full').addEventListener('click', function () { toggleFull(); $('menu').hidden = true; });
    $('menu-logout').addEventListener('click', function () { client.logout().then(function () { location.reload(); }); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'f') toggleFull();
      if (e.key === 'm' || e.key === 'Escape') { if ($('menu').hidden) openMenu(); else $('menu').hidden = true; }
      if (PM.MOCK && e.key === 'n') { PM.mockAddRandom(); poll(); }
    });
    var hideBtn;
    document.addEventListener('mousemove', function () {
      $('menu-btn').classList.add('show');
      clearTimeout(hideBtn);
      hideBtn = setTimeout(function () { $('menu-btn').classList.remove('show'); }, 2500);
    });
    setInterval(function () { $('clock').textContent = PM.kClock(); }, 1000);
    $('clock').textContent = PM.kClock();
    document.addEventListener('visibilitychange', function () { if (!document.hidden) { keepAwake(); poll(); } });
    setInterval(talk, 5200);

    if (!client.signedIn()) return showLogin('');
    start();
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
    client.call('sStage', { classId: S.classId }).then(function (d) {
      S.fails = 0;
      $('offline').hidden = true;
      if (!S.classId) { S.classId = d.cls.id; PM.store(CLASS_KEY, d.cls.id); }
      if (S.data && S.data.date !== d.date) { S.shown = {}; clearCrowd(); } // 자정이 지나면 새 하루
      if (S.data && S.data.cls.id !== d.cls.id) { S.shown = {}; clearCrowd(); }
      S.data = d;
      S.stages = (d.stages || []).length || 3;
      drawHeader(d);
      if (!S.theme || S.theme.theme !== d.theme.theme) drawRoom(d.theme);
      S.theme = d.theme;
      var first = !Object.keys(S.shown).length && !$('crowd').children.length;
      d.arrivals.forEach(function (a) {
        if (S.shown[a.id]) { refresh(a); return; }
        S.shown[a.id] = true;
        if (first) place(a, false); else S.queue.push(a);
      });
      $('empty').hidden = d.arrivals.length > 0;
      runQueue();
    }).catch(function (e) {
      if (e.code === 'INVALID_TOKEN' || e.code === 'DEVICE_ONLY') { clearInterval(S.timer); return showLogin(PM.errText(e)); }
      if (e.code === 'FORBIDDEN') { S.classId = ''; PM.store(CLASS_KEY, null); return; }
      if (++S.fails >= 2) $('offline').hidden = false;
    });
  }

  function drawHeader(d) {
    $('theme-title').textContent = d.theme.title || d.theme.theme;
    $('theme-phrase').textContent = d.theme.phrase || '';
    $('kicker').textContent = d.cls.name + ' · 이번 주 방';
    $('date').textContent = PM.kDate(d.date);
    $('count').textContent = d.arrivals.length;
    $('total').textContent = '/ ' + d.total + '명';
  }

  function drawRoom(theme) {
    $('room').innerHTML = R.svg(theme.theme);
    var fx = $('fx');
    fx.innerHTML = '';
    fx.className = 'stage-fx fx-' + R.particle(theme.theme);
    for (var i = 0; i < 26; i++) {
      var p = document.createElement('i');
      p.style.left = (Math.random() * 100).toFixed(1) + '%';
      p.style.animationDelay = (Math.random() * 8).toFixed(2) + 's';
      p.style.animationDuration = (6 + Math.random() * 6).toFixed(2) + 's';
      fx.appendChild(p);
    }
  }

  // ───────────────────────────── 캐릭터 놓기 ─────────────────────────────
  function place(a, animate) {
    var sl = slot(a.order - 1);
    var el = document.createElement('div');
    el.className = 'mate' + (animate ? ' arrive' : '');
    el.id = 'mate-' + a.id;
    el.style.left = sl.x + '%';
    el.style.top = sl.y + '%';
    el.style.zIndex = String(sl.z + Math.round(sl.x / 10));
    el.style.setProperty('--s', sl.s);
    el.style.setProperty('--d', (Math.random() * 2).toFixed(2) + 's');
    el.innerHTML = mateHtml(a);
    $('crowd').appendChild(el);
    var tag = document.createElement('div');
    tag.className = 'mate-name' + (a.order <= 3 ? ' r' + a.order : '') + (animate ? ' late' : '');
    tag.id = 'name-' + a.id;
    tag.textContent = a.name;
    tag.style.left = sl.x + '%';
    tag.style.top = sl.y + '%';
    tag.style.setProperty('--s', sl.s);
    $('names').appendChild(tag);
    if (animate) burst(sl);
    return el;
  }
  function mateHtml(a) {
    var rank = a.order <= 3 ? a.order : 0;
    return '<div class="mate-bob">' + A.svg(a, { stage: a.stage, stages: S.stages, progress: a.progress, rank: rank }) + '</div>' +
      '<div class="mate-say"></div>';
  }
  function refresh(a) {
    var el = $('mate-' + a.id);
    if (!el) return;
    var key = a.stage + '|' + a.progress + '|' + a.mbti + '|' + a.enn + '|' + a.month;
    if (el.getAttribute('data-k') === key) return;
    el.setAttribute('data-k', key);
    el.innerHTML = mateHtml(a);
  }
  function clearCrowd() { $('crowd').innerHTML = ''; $('names').innerHTML = ''; }

  function runQueue() {
    if (S.busy || !S.queue.length) return;
    S.busy = true;
    var a = S.queue.shift();
    var el = place(a, true);
    el.setAttribute('data-k', a.stage + '|' + a.progress + '|' + a.mbti + '|' + a.enn + '|' + a.month);
    hello(a);
    setTimeout(function () { S.busy = false; runQueue(); }, S.queue.length ? 2600 : 4200);
  }

  function hello(a) {
    var box = $('hello');
    $('hello-av').innerHTML = A.svg(a, { stage: a.stage, stages: S.stages, progress: a.progress, rank: a.order <= 3 ? a.order : 0, mood: 'joy' });
    $('hello-name').textContent = a.name + ' 도착!';
    var sub = a.order + '번째';
    if (a.order <= 3) sub += ' · ' + ['🥇 금왕관', '🥈 은왕관', '🥉 동왕관'][a.order - 1];
    if (a.today) sub += ' · +' + a.today + '점';
    if (a.stageUp) sub += ' · 🎉 ' + a.stageName + '(으)로 성장!';
    $('hello-sub').textContent = sub;
    $('hello-line').textContent = '“' + A.line(a) + '”';
    box.hidden = false;
    box.classList.remove('show');
    void box.offsetWidth;
    box.classList.add('show');
    clearTimeout(hello.t);
    hello.t = setTimeout(function () { box.classList.remove('show'); setTimeout(function () { box.hidden = true; }, 400); }, 3800);
  }

  function burst(sl) {
    var fx = document.createElement('div');
    fx.className = 'burst';
    fx.style.left = sl.x + '%';
    fx.style.top = (sl.y - 9 * sl.s) + '%';
    for (var i = 0; i < 12; i++) {
      var p = document.createElement('i');
      p.style.setProperty('--a', (i * 30) + 'deg');
      fx.appendChild(p);
    }
    $('crowd').appendChild(fx);
    setTimeout(function () { fx.remove(); }, 1400);
  }

  // 가끔 한 명씩 한마디
  function talk() {
    if (!S.data || !S.data.arrivals.length || document.hidden) return;
    var list = S.data.arrivals;
    var a = list[Math.floor(Math.random() * list.length)];
    var el = $('mate-' + a.id);
    if (!el) return;
    var say = el.querySelector('.mate-say');
    say.textContent = A.line(a);
    el.classList.add('talking');
    setTimeout(function () { el.classList.remove('talking'); }, 3600);
  }

  // ───────────────────────────── 메뉴 ─────────────────────────────
  function openMenu() {
    var box = $('menu-classes');
    box.innerHTML = '';
    S.classes.forEach(function (c) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = c.name + ' (' + c.daysText + ')' + (c.id === S.classId ? ' ✓' : '');
      b.addEventListener('click', function () {
        S.classId = c.id; PM.store(CLASS_KEY, c.id);
        S.shown = {}; S.queue = []; clearCrowd(); S.theme = null;
        $('menu').hidden = true; poll();
      });
      box.appendChild(b);
    });
    $('menu').hidden = false;
  }
  function toggleFull() {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(function () { /* 무시 */ });
  }
  var wake = null;
  function keepAwake() {
    if (!('wakeLock' in navigator)) return;
    navigator.wakeLock.request('screen').then(function (l) { wake = l; }).catch(function () { /* 무시 */ });
  }

  boot();
})();
