/* PROJECT ME — 입구 태블릿·교육장 모니터 공통 (서버 요청, 로그인, 미리보기용 가짜 서버) */
(function (global) {
  'use strict';

  var CFG = global.PM_CONFIG || {};
  var MOCK = /[?&]mock\b/.test(location.search);

  var MSG = {
    AUTH_FAIL: '이름 또는 생년월일(비밀번호)이 맞지 않아요.',
    LOCKED: '여러 번 틀려서 잠겼어요. {m}분 뒤에 다시 하거나 선생님께 말해 주세요.',
    INACTIVE: '지금은 출석할 수 없는 상태예요. 선생님께 말해 주세요.',
    INVALID_TOKEN: '기기 로그인이 끝났어요. 다시 로그인해 주세요.',
    DEVICE_ONLY: '기기 계정은 관리자 화면을 쓸 수 없어요.',
    FORBIDDEN: '이 계정은 이 반을 볼 수 없어요.',
    NO_CLASS: '이 계정에 담당 반이 없어요. 총괄 관리자에게 반 지정을 요청하세요.',
    NOT_FOUND: '명단에 없는 이름이에요. 새로고침해 주세요.',
    NAME_NOT_FOUND: '이 반에 그 이름이 없어요. 이름을 다시 확인해 주세요.',
    BUSY: '잠시 후 다시 눌러 주세요.',
    NETWORK: '인터넷 연결을 확인해 주세요.',
    CONFIG: 'config.js의 API_URL을 먼저 설정해 주세요.',
    SERVER: '서버 오류가 났어요. 잠시 후 다시 해 주세요.',
    BAD_REQUEST: '서버 버전이 맞지 않아요. Apps Script를 새 버전으로 배포했는지 확인하세요.',
    SHOP_CLOSED: '상점 시간이 끝났어요. 이름을 눌러 생년월일을 다시 넣어 주세요.',
    SHOP_GEMS: '보석이 {n}개 모자라요. 출석하면 보석이 모여요!',
    SHOP_OWNED: '이미 가지고 있어요.',
    SHOP_NEED: '먼저 아래 단계를 열어야 해요.',
    SHOP_NOT_OWNED: '아직 사지 않은 물건이에요.',
    SHOP_OFF: '지금은 안 파는 물건이에요.'
  };
  function errText(e) {
    var m = MSG[e.code] || MSG.SERVER;
    m = m.replace('{m}', (e.data && e.data.minutes) || 10).replace('{n}', (e.data && e.data.need) || '');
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
      '<button type="submit">로그인</button>' +
      '<a class="pm-login-home" href="./">← 처음 화면으로</a>';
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
  // ?mock 으로 열면 입구 화면과 모니터 화면이 같은 브라우저 안에서 서로 연결됩니다. (입구 비밀번호: 아무 6자리 · 000000 = 틀림 확인용)
  var NAMES = ['김하나', '이서준', '박지우', '최민서', '정하윤', '강도윤', '조서연', '윤지호', '장예준', '임수아', '한유진', '오시우', '서은우', '신지아', '권하준', '황채원', '송민재', '유나린', '홍다온', '배시온', '문가온', '남이안', '안예린', '고하람', '양서진', '류지안', '전하율', '노시현', '하은호', '구태오', '석다인', '변지율'];
  var COLORS = ['00_rough', '01_garnet', '02_amethyst', '03_aquamarine', '04_diamond', '05_emerald', '06_pearl', '07_ruby', '08_peridot', '09_sapphire', '10_opal', '11_topaz', '12_turquoise'];
  var FACES = ['ENFJ', 'ENFP', 'ENTJ', 'ENTP', 'ESFJ', 'ESFP', 'ESTJ', 'ESTP', 'INFJ', 'INFP', 'INTJ', 'INTP', 'ISFJ', 'ISFP', 'ISTJ', 'ISTP'];
  var PROPS = ['e1_journal', 'e2_heartjar', 'e3_trophy', 'e4_palette', 'e5_loupe', 'e6_lantern', 'e7_gem', 'e8_mallet', 'e9_sprout'];
  var PRICES = { color: 10, face: 10, prop: 20 };
  var NICKS = ['반짝별', '꼬마곰', '하늘빛', '민트초코', '햇살이', '구름빵', '토끼발', '별사탕', '초코칩', '무지개', '딸기우유'];
  var R = global.PMRank;
  var POSE_PRICE = { peace: 30, heart: 30, hero: 35, dance: 40 };
  var SHOWS = ['peace', 'heart', 'hero', 'dance'];
  var SEASON = ['s1_star', 's2_pouch', 's3_egg', 's4_fan', 's5_cap', 's6_cake'];
  function mockDb() {
    var raw = store('pm_mock_db');
    var db = raw ? JSON.parse(raw) : null;
    // ?mock&n=30 → 30명이 이미 출석한 상태로 시작 (테스트용)
    var want = Math.max(0, Math.min(NAMES.length, Number((location.search.match(/[?&]n=(\d+)/) || [])[1] || 6)));
    if (!db || db.date !== todayKey() || !db.v7 || db.n !== want) {
      db = { v7: 1, date: todayKey(), arrivals: [], students: NAMES.map(function (n, i) {
        // 미리보기용으로 몇 명은 이미 꾸민 상태 (단계는 아래 능력치 기록으로 정해짐)
        var lv = i % 7 === 0 ? 'lv0' : 'lv1';
        var own = { c: [], f: [], p: [], s: ['lv0'], po: [] };
        var look = { stage: lv, color: i % 5 === 0 ? '00_plain' : COLORS[(i * 5) % 13], face: i % 4 === 0 ? 'BASIC' : FACES[(i * 3) % 16], prop: lv === 'lv0' ? '' : PROPS[(i * 4) % 9], pose: '' };
        // 미리보기: 몇 명은 유료 뽐내기 포즈를 가지고 장착 (처음 도착하는 사람들 포함)
        if ([1, 3, 5, 7, 9, 12, 14].indexOf(i) >= 0) { look.pose = SHOWS[i % 4]; own.po.push(look.pose); if (i % 3 === 0) own.po.push(SHOWS[(i + 1) % 4]); }
        if (look.color !== '00_plain') own.c.push(look.color);
        if (look.face !== 'BASIC') own.f.push(look.face);
        if (look.prop) own.p.push(look.prop);
        return { id: 'S' + ('00' + (i + 1)).slice(-3), name: n, nick: i % 3 === 1 ? '' : NICKS[i % NICKS.length] + (i > 10 ? i : ''), look: look, own: own, gems: 15 + (i * 37) % 140, bday: i === 7 };   // 윤지호 = 오늘 생일
      }) };
      // 미리보기 능력치: 반 시작 = 24일 전 (지금 4주차), 사람마다 미션 몇 개씩
      db.start = new Date(Date.now() + 9 * 3600e3 - 24 * 86400e3).toISOString().slice(0, 10);
      db.statLog = [];
      db.students.forEach(function (st, i) {
        var many = [0, 3, 5, 8, 12, 2, 6, 4][i % 8];
        for (var k = 0; k < many * 2; k++) {
          var m = R.MISSIONS[(i + k) % R.MISSIONS.length];
          var day = Math.min(24, Math.floor(k * 24 / Math.max(1, many * 2)) + (i % 3));
          db.statLog.push({ id: st.id, date: new Date(Date.parse(db.start + 'T00:00:00Z') + day * 86400e3).toISOString().slice(0, 10), d: m.d.slice(), why: m.name, batch: 'seed' });
        }
      });
      db.n = want;
      var first = [3, 7, 1, 12, 5, 9];
      for (var k = 0; k < db.students.length && first.length < want; k++) if (first.indexOf(k) < 0) first.push(k);
      first.slice(0, want).forEach(function (k) { mockArrive(db, db.students[k]); });
      store('pm_mock_db', JSON.stringify(db));
    }
    mockDb.cur = db;
    return db;
  }
  /** 미리보기: 능력치 합계 → 단계 (서버와 같은 규칙) */
  function mockStats(db, id) { return (R.totals(db.statLog.filter(function (r) { return r.id === id; }))[id] || [0, 0, 0, 0, 0]); }
  function mockTier(db, st) { st.look.stage = 'lv' + R.tierIdx(mockStats(db, st.id)); if (st.look.stage === 'lv0') st.look.prop = ''; else if (!st.look.prop) st.look.prop = st.own.p[0] || ''; return st; }
  function mockAv(st) {
    mockTier(mockDb.cur, st);
    var n = Number(st.look.stage.charAt(2));
    return { id: st.id, name: st.name, nick: R.display(st), look: st.look, month: Number(st.look.color.slice(0, 2)) || 0, mbti: st.look.face === 'BASIC' ? '' : st.look.face, enn: st.look.prop ? st.look.prop.charAt(1) : '', stage: n, stageName: R.tierName(n), bday: !!st.bday, streakWeeks: MOCK_STREAK[st.id] || 0 };
  }
  var MOCK_STREAK = { S003: 4, S005: 3 };   // 미리보기: 3·5번 학생 = 4주·3주 연속 개근
  function mockArrive(db, st) {
    var order = db.arrivals.length + 1;
    var bonus = [3, 2, 1][order - 1] || 0;
    st.gems += 10 + bonus;
    db.arrivals.push({ id: st.id, order: order, time: Date.now(), today: 10 + bonus });
    return { order: order, bonus: bonus, points: 10 + bonus };
  }
  function mockState(st) {
    st.own.po = st.own.po || [];
    mockTier(mockDb.cur, st);
    var stats = mockStats(mockDb.cur, st.id), t = R.tierIdx(stats);
    st.own.s = ['lv1', 'lv2', 'lv3', 'lv4', 'lv5'].slice(0, t);
    var have = st.own.c.length + st.own.f.length + st.own.p.length + st.own.po.length;
    var price = Object.assign({}, POSE_PRICE), sale = {};
    SEASON.forEach(function (k) { sale[k] = false; price[k] = PRICES.prop; });
    return { id: st.id, name: st.name, gems: st.gems, earned: st.gems, spent: 0, look: st.look, own: st.own, prices: PRICES, price: price, sale: sale, collect: { have: have, total: 42 }, stat: R.info(stats) };
  }
  function mockBuy(st, kind, id) {
    st.own.po = st.own.po || [];
    var list = { color: st.own.c, face: st.own.f, prop: st.own.p, pose: st.own.po }[kind];
    var cost = kind === 'pose' ? POSE_PRICE[id] : PRICES[kind];
    if (SEASON.indexOf(id) >= 0) throw err('SHOP_OFF');
    if (!list || cost == null) throw err('BAD_REQUEST');
    if (kind === 'prop' && mockTier(mockDb.cur, st).look.stage === 'lv0') throw err('SHOP_NEED', { need: 'lv1' });
    if (list.indexOf(id) >= 0) throw err('SHOP_OWNED');
    if (st.gems < cost) throw err('SHOP_GEMS', { need: cost - st.gems });
    st.gems -= cost;
    list.push(id);
    if (kind === 'color') st.look.color = id;
    if (kind === 'face') st.look.face = id;
    if (kind === 'prop') st.look.prop = id;
    if (kind === 'pose') st.look.pose = id;
  }
  function mock(b) {
    var db = mockDb();
    mockDb.cur = db;
    var r = { ok: true, serverDate: db.date };
    var theme = { theme: (location.search.match(/theme=([^&]+)/) || [])[1] ? decodeURIComponent(location.search.match(/theme=([^&]+)/)[1]) : '보석 공방', title: '보석 공방', phrase: '' };
    theme.title = theme.theme;
    theme.phrase = phraseOf(theme);
    var cls = { id: 'C01', name: '월수반', daysText: '월·수', isClassDay: true };
    var byId = function (id) { return db.students.find(function (s) { return s.id === id; }); };
    try {
      if (b.action === 'aLogin') { r.token = 'mock'; r.me = { id: 'nowon', name: '미리보기', role: '총괄', classes: [] }; }
      else if (b.action === 'aMe') Object.assign(r, { me: { id: 'nowon', name: '미리보기', role: '총괄', classes: [] }, classes: [{ id: 'C01', name: '월수반', daysText: '월·수' }, { id: 'C02', name: '화목반', daysText: '화·목' }], themes: ['보석 공방', '원석 광산', '연마실', '빛의 전시실'] });
      else if (b.action === 'kRoster') {
        var done = {};
        db.arrivals.forEach(function (a) { done[a.id] = a.order; });
        Object.assign(r, { date: db.date, cls: cls, theme: theme, live: mockLive(), students: db.students.map(function (s) { return { id: s.id, name: s.name, tag: '', order: done[s.id] || 0, locked: false }; }).sort(function (a, c) { return a.name.localeCompare(c.name, 'ko'); }) });
      } else if (b.action === 'kCheckin') {
        // 미리보기: 아무 6자리나 통과, 000000만 '틀린 비밀번호' 확인용
        if (!/^\d{6}$/.test(String(b.pin)) || b.pin === '000000') return delay(Promise.reject(err('AUTH_FAIL', { left: 3 })));
        // 미리보기: 명단에 없는 이름도 통과 — 이름마다 정해진 미리보기 학생 한 명을 빌려 쓰고 이름만 입력한 대로 보여 줌
        var typed = String(b.name || '').replace(/\s+/g, ''), alias = '';
        var st = b.sid ? byId(b.sid) : db.students.filter(function (x) { return String(x.name).replace(/\s+/g, '') === typed; })[0];
        if (!st) {
          var hsh = 0;
          for (var ci = 0; ci < typed.length; ci++) hsh = (hsh * 31 + typed.charCodeAt(ci)) % 9973;
          st = db.students[hsh % db.students.length]; alias = typed;
        }
        var had = db.arrivals.find(function (a) { return a.id === st.id; });
        if (had) Object.assign(r, { already: true, order: had.order, points: had.today, avatar: mockAv(st) });
        else {
          var x = mockArrive(db, st), sw = MOCK_STREAK[st.id] || 0;
          if (sw) st.gems += 5;
          Object.assign(r, { already: false, order: x.order, bonus: x.bonus, first: 0, points: x.points, avatar: mockAv(st), streak: { n: sw * 2, weeks: sw, bonus: sw ? 5 : 0 } });
        }
        r.shop = { key: 'mockshop' + st.id, until: Date.now() + 600e3 };
        r.state = mockState(st);
        if (alias && r.avatar) r.avatar.name = alias;
      } else if (b.action === 'kShop' || b.action === 'kBuy' || b.action === 'kEquip') {
        if (b.shop !== 'mockshop' + b.sid) throw err('SHOP_CLOSED');
        var s2 = byId(b.sid);
        if (b.action === 'kBuy') { mockBuy(s2, b.kind, b.id); r.bought = { kind: b.kind, id: b.id }; }
        if (b.action === 'kEquip') {
          var v = b.look || {};
          if (!(v.color === '00_plain' || s2.own.c.indexOf(v.color) >= 0) || !(v.face === 'BASIC' || s2.own.f.indexOf(v.face) >= 0) || (v.prop && s2.own.p.indexOf(v.prop) < 0) || (v.pose && (s2.own.po || []).indexOf(v.pose) < 0)) throw err('SHOP_NOT_OWNED');
          s2.look = { stage: s2.look.stage, color: v.color, face: v.face, prop: v.prop || '', pose: v.pose || '' };
        }
        r.state = mockState(s2);
      } else if (b.action === 'sStage') {
        var hide = (location.search.match(/[?&]hidden=([\w-]+)/) || [])[1] || '';
        Object.assign(r, { date: db.date, now: Date.now(), cls: cls, theme: theme, hidden: hide,
          arrivals: db.arrivals.map(function (a) { var av = Object.assign(mockAv(byId(a.id)), a); av.name = av.nick; delete av.nick; return av; }),
          schedule: [{ slot: '아침', name: '아침 수업', start: '10:00', end: '12:00' }, { slot: '저녁', name: '저녁 수업', start: '19:30', end: '21:30' }], live: mockLive() });
        // 미리보기: stage.html?mock&crew=홍길동 목사님,이지희 간사님,  (가운데,왼쪽,오른쪽 · 빈칸 = 끄기)
        var cq = /[?&]crew=([^&]*)/.exec(location.search);
        if (cq && b.talkVer !== 'mock-crew') {
          var nm = decodeURIComponent(cq[1]).split(','), sp = ['center', 'left', 'right'], pc = ['main', 'lee', 'ahn'];
          r.crew = sp.map(function (s, i) { return { spot: s, pic: pc[i], name: (nm[i] || '').trim() }; }).filter(function (c) { return c.name; });
          r.talkVer = 'mock-crew';
        }
      } else if (b.action === 'sRank') {
        db.students.forEach(function (s) { mockTier(db, s); });
        r.rank = R.rankOf(db.students, db.statLog, db.start, b.week === 'now' ? Math.max(1, R.weekNo(db.start, db.date)) : Math.max(0, Number(b.week) || 0), cls); r.now = Date.now();
      } else if (b.action === 'kLive') {
        r.live = mockLive(); r.now = Date.now();
      } else if (b.action === 'sLive') {
        if (b.op === 'bonus' && !b.arrived) b.arrived = db.arrivals.map(function (a) { return a.id; });
        if (b.op === 'rank') { db.students.forEach(function (s) { mockTier(db, s); }); b.rankData = R.rankOf(db.students, db.statLog, db.start, b.week === 'now' ? Math.max(1, R.weekNo(db.start, db.date)) : Math.max(0, Number(b.week) || 0), cls); }
        r.live = mockLiveAct(b, function (id) { var st3 = byId(id); return st3 && { id: id, name: st3.name, nick: R.display(st3), gem: function (n) { st3.gems += n; } }; });
        if (b.op === 'spot') r.gems = r.live.spot.gems;
      }
    } catch (e) { return delay(Promise.reject(e)); }
    store('pm_mock_db', JSON.stringify(db));
    return delay(Promise.resolve(JSON.parse(JSON.stringify(r))));
  }
  function delay(p) { return new Promise(function (res) { setTimeout(res, 200); }).then(function () { return p; }); }
  // 미리보기: 쉬는 시간·생일 축하 상태 (입구·모니터·관리자 미리보기가 같은 브라우저 저장소를 함께 씀)
  var LIVE_KEY = 'pm_mock_live';
  function todayKey() { var d = new Date(Date.now() + 9 * 3600e3); return d.toISOString().slice(0, 10); }
  function mockLive() {
    var o = null;
    try { o = JSON.parse(store(LIVE_KEY) || 'null'); } catch (e) { o = null; }
    if (!o || o.date !== todayKey()) o = { date: todayKey(), brks: [], spot: null, ver: 0, bdayGot: {} };
    return o;
  }
  /** sLive 미리보기 (서버 sLive_와 같은 규칙). who(id) → { name, gem(n) } */
  function mockLiveAct(b, who) {
    var o = mockLive(), now = Date.now();
    var cur = o.brks.filter(function (x) { return now < x.e; })[0];
    if (b.op === 'break') {
      var min = Math.round(Number(b.min));
      if (!(min >= 1 && min <= 30) || cur) throw err('BAD_REQUEST');
      o.brks.push({ s: now, e: now + min * 60000, x: b.extend !== false });
      if (o.spot && now < o.spot.until) o.spot.until = now;
    } else if (b.op === 'breakAdd') {
      if (!cur) throw err('BAD_REQUEST');
      cur.e = Math.min(cur.e + Math.round(Number(b.min)) * 60000, cur.s + 3600e3);
    } else if (b.op === 'breakEnd') { if (cur) cur.e = now; }
    else if (b.op === 'spot') {
      var ids = (b.ids || []).slice(0, 4), names = [], gems = [];
      ids.forEach(function (id) {
        var w = who(id) || { name: b.names && b.names[ids.indexOf(id)] || id, gem: function () {} };
        names.push(w.nick || w.name);
        var got = o.bdayGot[id];
        gems.push(got ? 0 : 20);
        if (!got) { o.bdayGot[id] = 1; w.gem(20); }
      });
      o.spot = { at: now, until: now + 18000, ids: ids, names: names, gems: gems };
    } else if (b.op === 'spotEnd') { if (o.spot) o.spot.until = Math.min(o.spot.until, now); }
    else if (b.op === 'notice') {
      var text = String(b.text || '').replace(/\s+/g, ' ').trim().slice(0, 60), mn = Math.round(Number(b.min) || 0);
      if (!text) throw err('BAD_REQUEST');
      o.notice = { text: text, at: now, until: mn ? now + mn * 60000 : now + 12 * 3600e3 };
    } else if (b.op === 'noticeEnd') { if (o.notice) o.notice.until = now; }
    else if (b.op === 'rank') {
      o.rank = { at: now, until: now + Math.max(1, Math.min(30, Number(b.min) || 3)) * 60000, data: b.rankData || (b.rank || null) };
      if (o.spot && now < o.spot.until) o.spot.until = now;
    } else if (b.op === 'rankEnd') { if (o.rank) o.rank.until = Math.min(o.rank.until, now); }
    else if (b.op === 'bonus') {
      var ids = (b.arrived || []);
      ids.forEach(function (id) { var w2 = who(id); if (w2) w2.gem(Number(b.amount)); });
      o.cheer = { at: now, amount: Number(b.amount), n: b.n || ids.length };
    }
    else throw err('BAD_REQUEST');
    o.ver++;
    store(LIVE_KEY, JSON.stringify(o));
    return o;
  }
  function mockAddRandom() {
    var db = mockDb();
    var left = db.students.filter(function (s) { return !db.arrivals.some(function (a) { return a.id === s.id; }); });
    if (!left.length) return;
    mockArrive(db, left[Math.floor(Math.random() * left.length)]);
    store('pm_mock_db', JSON.stringify(db));
  }
  /** 미리보기: 도착한 사람 중 하나가 상점에서 산 것처럼 (모니터 실시간 반영 확인용) */
  function mockShopRandom() {
    var db = mockDb();
    if (!db.arrivals.length) return;
    var st = db.students.find(function (s) { return s.id === db.arrivals[Math.floor(Math.random() * db.arrivals.length)].id; });
    st.gems += 100;
    var opts = [['color', COLORS[Math.floor(Math.random() * 13)]], ['face', FACES[Math.floor(Math.random() * 16)]], ['prop', PROPS[Math.floor(Math.random() * 9)]], ['pose', SHOWS[Math.floor(Math.random() * 4)]]];
    for (var i = 0; i < opts.length; i++) { try { mockBuy(st, opts[i][0], opts[i][1]); } catch (e) { /* 이미 있음 */ } }
    store('pm_mock_db', JSON.stringify(db));
  }

  // 테마별 기본 부제 (시트 '주간테마' 탭의 부제 칸이 비어 있을 때 씀)
  var THEME_PHRASE = {
    '보석 공방': '나를 깎고 다듬어, 빛나는 보석이 되는 곳',
    '원석 광산': '아직 빛나지 않아도 괜찮아, 내 안의 원석을 찾는 곳',
    '연마실': '깎이는 시간도 빛나는 과정, 한 면씩 나를 다듬는 곳',
    '빛의 전시실': '다듬어진 나를 세상에 비추는 곳'
  };
  /** 부제: 시트에 적은 부제 → 없으면 테마 기본 부제 */
  function phraseOf(th) { th = th || {}; return String(th.phrase || '').trim() || THEME_PHRASE[th.theme] || ''; }

  global.PM = { mockLive: mockLive, mockLiveAct: mockLiveAct, phraseOf: phraseOf, THEME_PHRASE: THEME_PHRASE, Client: Client, loginView: loginView, errText: errText, store: store, kDate: kDate, kClock: kClock, MOCK: MOCK, mockAddRandom: mockAddRandom, mockShopRandom: mockShopRandom };
})(window);
