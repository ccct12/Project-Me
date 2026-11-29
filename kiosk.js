/* PROJECT ME — 입구 태블릿 출석
 * 이름 누르기 → 인증번호 4자리 → 출석 완료 (캐릭터와 한마디)
 * 이 화면은 강사·기기 계정으로 로그인한 기기에서만 열리므로 교육장 밖에서는 출석할 수 없습니다.
 * 설정(반 바꾸기·로그아웃): 왼쪽 위 ◆를 2초 동안 누르기
 * 미리보기: kiosk.html?mock  (인증번호 1234)
 */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var A = window.PMAvatar;
  var client = new PM.Client('kiosk');
  var CLASS_KEY = 'pm_kiosk_class_v1';

  var S = { classId: PM.store(CLASS_KEY) || '', classes: [], nStages: 3, roster: null, pick: null, pin: '', busy: false, doneTimer: null };

  function boot() {
    buildPad();
    $('pin-cancel').addEventListener('click', closePin);
    $('done-ok').addEventListener('click', closeDone);
    $('menu-close').addEventListener('click', function () { $('menu').hidden = true; });
    $('menu-logout').addEventListener('click', function () { client.logout().then(function () { location.reload(); }); });
    longPress($('logo'), 2000, openMenu);
    document.addEventListener('keydown', function (e) {
      if ($('pin').hidden) return;
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('del');
      else if (e.key === 'Escape') closePin();
    });
    setInterval(function () { if (!$('kiosk').hidden && $('pin').hidden && $('done').hidden) loadRoster(true); }, 30000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden && !$('kiosk').hidden) loadRoster(true); });
    if (!client.signedIn()) return showLogin('');
    start();
  }

  function showLogin(msg) {
    $('kiosk').hidden = true;
    $('login').hidden = false;
    PM.loginView($('login'), client, '입구 출석', function () { start(); }, msg);
  }

  function start() {
    $('login').hidden = true;
    client.call('aMe').then(function (r) {
      S.classes = r.classes || [];
      S.nStages = (r.stages || []).length || 3;
      if (!S.classes.some(function (c) { return c.id === S.classId; })) S.classId = '';
      $('kiosk').hidden = false;
      loadRoster(false);
    }).catch(function (e) { showLogin(PM.errText(e)); });
  }

  function loadRoster(quiet) {
    return client.call('kRoster', { classId: S.classId }).then(function (r) {
      S.roster = r;
      if (!S.classId) { S.classId = r.cls.id; PM.store(CLASS_KEY, r.cls.id); }
      draw();
    }).catch(function (e) {
      if (e.code === 'INVALID_TOKEN' || e.code === 'DEVICE_ONLY') return showLogin(PM.errText(e));
      if (e.code === 'FORBIDDEN') { S.classId = ''; PM.store(CLASS_KEY, null); return loadRoster(quiet); }
      if (!quiet) toast(PM.errText(e));
    });
  }

  function draw() {
    var r = S.roster;
    $('k-class').textContent = r.cls.name + (r.cls.isClassDay ? '' : ' · 수업 없는 날');
    $('k-theme').textContent = r.theme.title || r.theme.theme;
    $('k-date').textContent = PM.kDate(r.date);
    var came = r.students.filter(function (s) { return s.order; }).length;
    $('k-count').textContent = came;
    $('k-total').textContent = r.students.length;
    var grid = $('grid');
    grid.innerHTML = '';
    if (!r.students.length) {
      grid.innerHTML = '<p class="k-empty">이 반에 등록된 수강생이 없어요.<br>관리자 화면 → 수강생에서 추가하세요.</p>';
      return;
    }
    r.students.forEach(function (s) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'k-name' + (s.order ? ' done' : '');
      b.innerHTML = '<span class="k-name-t">' + A.esc(s.name) + '</span>' +
        (s.tag ? '<span class="k-name-tag">' + A.esc(s.tag) + '</span>' : '') +
        (s.order ? '<span class="k-name-ok">✓ ' + s.order + '번째</span>' : '');
      b.addEventListener('click', function () {
        if (s.order) { toast(s.name + '님은 오늘 이미 ' + s.order + '번째로 출석했어요.'); return; }
        openPin(s);
      });
      grid.appendChild(b);
    });
  }

  // ───────────────────────────── 인증번호 ─────────────────────────────
  function buildPad() {
    var pad = $('pad');
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'del'].forEach(function (k) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'k-key' + (k.length > 1 ? ' sub' : '');
      b.textContent = k === 'clear' ? '전체 지움' : k === 'del' ? '← 지움' : k;
      b.addEventListener('click', function () { press(k); });
      pad.appendChild(b);
    });
  }
  function openPin(s) {
    S.pick = s; S.pin = '';
    $('pin-name').textContent = s.name + (s.tag ? ' (' + s.tag + ')' : '');
    $('pin-err').textContent = '';
    dots();
    $('pin').hidden = false;
  }
  function closePin() { $('pin').hidden = true; S.pick = null; S.pin = ''; }
  function dots() {
    Array.prototype.forEach.call($('pin-dots').children, function (d, i) { d.className = i < S.pin.length ? 'on' : ''; });
  }
  function press(k) {
    if (S.busy || !S.pick) return;
    if (k === 'del') S.pin = S.pin.slice(0, -1);
    else if (k === 'clear') S.pin = '';
    else if (S.pin.length < 4) S.pin += k;
    $('pin-err').textContent = '';
    dots();
    if (S.pin.length === 4) submit();
  }
  function submit() {
    S.busy = true;
    $('pin-dots').classList.add('wait');
    var s = S.pick;
    client.call('kCheckin', { sid: s.id, pin: S.pin, classId: S.classId }).then(function (r) {
      closePin();
      showDone(s, r);
      loadRoster(true);
    }).catch(function (e) {
      S.pin = '';
      dots();
      $('pin-err').textContent = PM.errText(e);
      $('pin-dots').classList.add('shake');
      setTimeout(function () { $('pin-dots').classList.remove('shake'); }, 500);
      if (e.code === 'INVALID_TOKEN' || e.code === 'DEVICE_ONLY') { closePin(); showLogin(PM.errText(e)); }
    }).then(function () { S.busy = false; $('pin-dots').classList.remove('wait'); });
  }

  // ───────────────────────────── 출석 완료 ─────────────────────────────
  function showDone(s, r) {
    var a = r.avatar || { id: s.id, name: s.name };
    var rank = r.order <= 3 ? r.order : 0;
    $('done-av').innerHTML = A.svg(a, { stage: a.stage, stages: S.nStages, progress: a.progress, rank: rank, mood: 'joy' });
    if (r.already) {
      $('done-title').textContent = s.name + '님은 이미 출석했어요';
      $('done-sub').textContent = '오늘 ' + r.order + '번째로 도착했어요';
    } else {
      $('done-title').textContent = s.name + '님, ' + r.order + '번째 도착!';
      var sub = [];
      if (rank) sub.push(['🥇 금왕관', '🥈 은왕관', '🥉 동왕관'][rank - 1]);
      sub.push('+' + r.points + '점');
      if (r.stageUp) sub.push('🎉 ' + a.stageName + '(으)로 성장했어요!');
      else if (a.stageName) sub.push(a.stageName + ' 단계');
      $('done-sub').textContent = sub.join(' · ');
    }
    $('done-line').textContent = '“' + A.line(a) + '”';
    $('done').hidden = false;
    $('done').classList.toggle('levelup', !!r.stageUp);
    clearTimeout(S.doneTimer);
    S.doneTimer = setTimeout(closeDone, r.stageUp ? 7000 : 4500);
  }
  function closeDone() { clearTimeout(S.doneTimer); $('done').hidden = true; }

  // ───────────────────────────── 설정 ─────────────────────────────
  function openMenu() {
    var box = $('menu-classes');
    box.innerHTML = '';
    S.classes.forEach(function (c) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'k-menu-item' + (c.id === S.classId ? ' on' : '');
      b.textContent = c.name + ' · ' + c.daysText;
      b.addEventListener('click', function () { S.classId = c.id; PM.store(CLASS_KEY, c.id); $('menu').hidden = true; loadRoster(false); });
      box.appendChild(b);
    });
    $('menu').hidden = false;
  }
  function longPress(el, ms, fn) {
    var t = null;
    var startP = function (e) { e.preventDefault(); t = setTimeout(fn, ms); el.classList.add('pressing'); };
    var stop = function () { clearTimeout(t); el.classList.remove('pressing'); };
    el.addEventListener('pointerdown', startP);
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { el.addEventListener(ev, stop); });
  }
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast.t);
    toast.t = setTimeout(function () { t.classList.remove('show'); }, 2600);
  }

  boot();
})();
