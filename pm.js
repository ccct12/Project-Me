/* PROJECT ME — 입구 태블릿·교육장 모니터 공통 (서버 요청, 로그인, 미리보기용 가짜 서버) */
(function (global) {
  'use strict';

  var CFG = global.PM_CONFIG || {};
  var MOCK = /[?&]mock\b/.test(location.search);

  var MSG = {
    AUTH_FAIL: '인증번호가 맞지 않아요.',
    LOCKED: '여러 번 틀려서 잠겼어요. {m}분 뒤에 다시 하거나 선생님께 말해 주세요.',
    INACTIVE: '지금은 출석할 수 없는 상태예요. 선생님께 말해 주세요.',
    INVALID_TOKEN: '기기 로그인이 끝났어요. 다시 로그인해 주세요.',
    DEVICE_ONLY: '기기 계정은 관리자 화면을 쓸 수 없어요.',
    FORBIDDEN: '이 계정은 이 반을 볼 수 없어요.',
    NO_CLASS: '이 계정에 담당 반이 없어요. 총괄 관리자에게 반 지정을 요청하세요.',
    NOT_FOUND: '명단에 없는 이름이에요. 새로고침해 주세요.',
    BUSY: '잠시 후 다시 눌러 주세요.',
    NETWORK: '인터넷 연결을 확인해 주세요.',
    CONFIG: 'config.js의 API_URL을 먼저 설정해 주세요.',
    SERVER: '서버 오류가 났어요. 잠시 후 다시 해 주세요.',
    BAD_REQUEST: '서버 버전이 맞지 않아요. Apps Script를 새 버전으로 배포했는지 확인하세요.'
  };
  function errText(e) {
    var m = MSG[e.code] || MSG.SERVER;
    m = m.replace('{m}', (e.data && e.data.minutes) || 10);
    if (e.code === 'AUTH_FAIL' && e.data && e.data.left > 0 && e.data.left <= 3) m += ' (' + e.data.left + '번 더 틀리면 잠겨요)';
    return m;
  }
  function err(code, data) { var e = new Error(code); e.code = code; e.data = data || {}; return e; }

  function Client(screen) {
    this.screen = screen;
    this.key = 'pm_' + screen + '_token_v1';
    this.token = store(this.key);
  }
  Client.prototype.call = function (action, data) {
    var self = this;
    var body = Object.assign({ action: action, token: this.token, screen: this.screen === 'kiosk' ? '입구' : '모니터', device: 'PC' }, data || {});
    var p;
    if (MOCK) p = mock(body);
    else if (!CFG.API_URL || CFG.API_URL.indexOf('script.google.com') < 0) p = Promise.reject(err('CONFIG'));
    else p = fetch(CFG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), redirect: 'follow', cache: 'no-store' })
      .then(function (r) { return r.json(); }, function () { throw err('NETWORK'); })
      .then(function (j) { if (!j || !j.ok) throw err((j && j.error) || 'SERVER', j); return j; });
    return p.catch(function (e) {
      if ((e.code === 'INVALID_TOKEN' || e.code === 'DEVICE_ONLY') && action !== 'aLogin') self.logoutLocal();
      throw e;
    });
  };
  Client.prototype.login = function (id, pw) {
    var self = this;
    return this.call('aLogin', { id: id, pw: pw }).then(function (r) { self.token = r.token; store(self.key, r.token); return r; });
  };
  Client.prototype.logoutLocal = function () { this.token = null; store(this.key, null); };
  Client.prototype.logout = function () {
    var self = this;
    return this.call('aLogout').catch(function () { /* 무시 */ }).then(function () { self.logoutLocal(); });
  };
  Client.prototype.signedIn = function () { return MOCK || !!this.token; };

  function store(k, v) {
    try {
      if (v === undefined) return localStorage.getItem(k);
      if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v);
    } catch (e) { /* 저장 안 되는 브라우저 */ }
    return null;
  }

  /** 기기 로그인 화면 (강사 계정 또는 '기기' 계정) */
  function loginView(root, client, title, onDone, msg) {
    root.innerHTML = '';
    var box = document.createElement('form');
    box.className = 'pm-login';
    box.innerHTML =
      '<div class="pm-login-logo">◆</div>' +
      '<h1>' + title + '</h1>' +
      '<p class="pm-login-sub">이 기기에서 한 번만 로그인하면 30일 동안 유지돼요.<br>강사 계정 또는 기기 전용 계정으로 로그인하세요.</p>' +
      '<label><span>아이디</span><input name="id" autocomplete="username" autocapitalize="off" spellcheck="false" required></label>' +
      '<label><span>비밀번호</span><input name="pw" type="password" autocomplete="current-password" required></label>' +
      '<p class="pm-login-err" role="alert"></p>' +
      '<button type="submit">로그인</button>';
    root.appendChild(box);
    var errEl = box.querySelector('.pm-login-err');
    errEl.textContent = msg || '';
    box.addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = box.querySelector('button');
      btn.disabled = true;
      errEl.textContent = '';
      client.login(box.id.value.trim(), box.pw.value).then(function (r) { onDone(r); })
        .catch(function (er) { errEl.textContent = er.code === 'AUTH_FAIL' ? '아이디 또는 비밀번호가 맞지 않아요.' : errText(er); btn.disabled = false; });
    });
    setTimeout(function () { box.id.focus(); }, 50);
  }

  function kDate(d) {
    var p = d.split('-');
    return Number(p[1]) + '월 ' + Number(p[2]) + '일 (' + '일월화수목금토'.charAt(new Date(d + 'T00:00:00Z').getUTCDay()) + ')';
  }
  function kClock() {
    var d = new Date(Date.now() + 9 * 3600e3);
    return ('0' + d.getUTCHours()).slice(-2) + ':' + ('0' + d.getUTCMinutes()).slice(-2);
  }
  function todayKey() { return new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); }

  // ───────────────────────────── 미리보기 (가짜 서버) ─────────────────────────────
  // ?mock 으로 열면 입구 화면과 모니터 화면이 같은 브라우저 안에서 서로 연결됩니다.
  var MB = ['ENFP', 'ISTJ', 'INFJ', 'ESTP', 'INTP', 'ESFJ', 'ISFP', 'ENTJ', 'INFP', 'ESTJ', 'ENTP', 'ISFJ', 'ESFP', 'INTJ', 'ENFJ', 'ISTP'];
  var NAMES = ['김하나', '이서준', '박지우', '최민서', '정하윤', '강도윤', '조서연', '윤지호', '장예준', '임수아', '한유진', '오시우', '서은우', '신지아', '권하준', '황채원', '송민재', '유나린', '홍다온', '배시온', '문가온', '남이안'];
  function mockDb() {
    var raw = store('pm_mock_db');
    var db = raw ? JSON.parse(raw) : null;
    if (!db || db.date !== todayKey()) {
      db = { date: todayKey(), arrivals: [], students: NAMES.map(function (n, i) {
        return { id: 'S' + ('00' + (i + 1)).slice(-3), name: n, month: (i * 5) % 12 + 1, mbti: MB[i % 16], enn: String((i * 4) % 9 + 1), seed: (i + 1) * 7919, points: (i * 7) % 30 };
      }) };
      // 미리 몇 명 도착
      [3, 7, 1, 12, 5].forEach(function (k) { mockArrive(db, db.students[k]); });
      store('pm_mock_db', JSON.stringify(db));
    }
    return db;
  }
  function mockGrowth(points) {
    var mins = [0, 12, 24];
    var i = points >= 24 ? 2 : points >= 12 ? 1 : 0;
    var next = mins[i + 1];
    return { stage: i, stageName: ['초등', '중등', '고등'][i], progress: next ? Math.round((points - mins[i]) / (next - mins[i]) * 100) / 100 : 1 };
  }
  function mockArrive(db, st) {
    var order = db.arrivals.length + 1;
    var bonus = [3, 2, 1][order - 1] || 0;
    var before = mockGrowth(st.points).stage;
    st.points += 1 + bonus;
    var g = mockGrowth(st.points);
    var av = Object.assign({}, st, g, { order: order, time: Date.now(), today: 1 + bonus, stageUp: g.stage > before });
    db.arrivals.push(av);
    return { av: av, bonus: bonus };
  }
  function mock(b) {
    var db = mockDb();
    var r = { ok: true, serverDate: db.date };
    var theme = { theme: (location.search.match(/theme=([^&]+)/) || [])[1] ? decodeURIComponent(location.search.match(/theme=([^&]+)/)[1]) : '보석 공방', title: '보석 공방', phrase: '나를 깎고 다듬어, 빛나는 보석이 되는 곳' };
    theme.title = theme.theme;
    var cls = { id: 'C01', name: '월수반', daysText: '월·수', isClassDay: true };
    if (b.action === 'aLogin') { r.token = 'mock'; r.me = { id: 'nowon', name: '미리보기', role: '총괄', classes: [] }; }
    else if (b.action === 'aMe') Object.assign(r, { me: { id: 'nowon', name: '미리보기', role: '총괄', classes: [] }, classes: [{ id: 'C01', name: '월수반', daysText: '월·수' }, { id: 'C02', name: '화목반', daysText: '화·목' }], themes: ['보석 공방', '원석 광산', '연마실', '빛의 전시실'] });
    else if (b.action === 'kRoster') {
      var done = {};
      db.arrivals.forEach(function (a) { done[a.id] = a.order; });
      Object.assign(r, { date: db.date, cls: cls, theme: theme, students: db.students.map(function (s) { return { id: s.id, name: s.name, tag: '', order: done[s.id] || 0, locked: false }; }).sort(function (a, c) { return a.name.localeCompare(c.name, 'ko'); }) });
    } else if (b.action === 'kCheckin') {
      if (b.pin !== '1234') return delay(Promise.reject(err('AUTH_FAIL', { left: 3 })));
      var st = db.students.find(function (s) { return s.id === b.sid; });
      var had = db.arrivals.find(function (a) { return a.id === b.sid; });
      if (had) Object.assign(r, { already: true, order: had.order, avatar: had, stageUp: false });
      else { var x = mockArrive(db, st); Object.assign(r, { already: false, order: x.av.order, bonus: x.bonus, points: 1 + x.bonus, avatar: x.av, stageUp: x.av.stageUp }); }
      store('pm_mock_db', JSON.stringify(db));
    } else if (b.action === 'sStage') {
      Object.assign(r, { date: db.date, now: Date.now(), cls: cls, theme: theme, total: db.students.length, arrivals: db.arrivals, stages: ['초등', '중등', '고등'],
        schedule: [{ slot: '아침', name: '아침 수업', start: '10:00', end: '12:00' }, { slot: '저녁', name: '저녁 수업', start: '19:30', end: '21:30' }] });
    }
    return delay(Promise.resolve(JSON.parse(JSON.stringify(r))));
  }
  function delay(p) { return new Promise(function (res) { setTimeout(res, 200); }).then(function () { return p; }); }
  function mockAddRandom() {
    var db = mockDb();
    var left = db.students.filter(function (s) { return !db.arrivals.some(function (a) { return a.id === s.id; }); });
    if (!left.length) return;
    mockArrive(db, left[Math.floor(Math.random() * left.length)]);
    store('pm_mock_db', JSON.stringify(db));
  }

  global.PM = { Client: Client, loginView: loginView, errText: errText, store: store, kDate: kDate, kClock: kClock, MOCK: MOCK, mockAddRandom: mockAddRandom };
})(window);
