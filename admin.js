/* PROJECT ME — 관리자 화면 (휴대폰·PC)
 * 현황(오늘 출석) / 수강생(캐릭터 정보) / 주간 테마 / 설정(반·계정·화면 주소)
 * 미리보기: admin.html?mock
 */
(function () {
  'use strict';

  var CFG = window.PM_CONFIG || {};
  var API_URL = CFG.API_URL || '';
  var MOCK = /[?&]mock\b/.test(location.search);
  var TOKEN_KEY = 'pm_staff_v1';
  var SITE = new URL('./', location.href).href;
  var DOW = ['일', '월', '화', '수', '목', '금', '토'];
  var A = window.PMAvatar;

  var S = { token: null, me: null, classes: [], themes: [], stages: [], tab: 'dash', cache: {}, liveOpen: {}, filters: { sClass: '', sStatus: '', q: '', sSort: 'name', sView: 'card', sSel: {} } };

  function $(id) { return document.getElementById(id); }
  function store(k, v) {
    try {
      if (v === undefined) return localStorage.getItem(k);
      if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v);
    } catch (e) { return null; }
    return null;
  }

  // ───────────────────────────── DOM 도우미 ─────────────────────────────
  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else if (k === 'style') el.style.cssText = v;
      else if (k === 'value') el.value = v;
      else if (k === 'checked') el.checked = !!v;
      else el.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function add(el, c) {
    if (c === null || c === undefined || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { add(el, x); }); return; }
    el.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
  }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }
  function chip(text, kind) { return h('span', { class: 'chip' + (kind ? ' ' + kind : '') }, text); }
  function avatarBox(av, size, opts) {
    return h('div', { class: 'ava-svg', style: 'width:' + size + 'px', html: A.svg(av, Object.assign({ res: size > 100 ? 320 : 160 }, opts || {})) });
  }
  var ENN_NAME = { 1: '개혁가', 2: '조력가', 3: '성취가', 4: '예술가', 5: '탐구자', 6: '충성가', 7: '열정가', 8: '도전가', 9: '평화주의자' };
  function ownCount(o) { return o ? o.c.length + o.f.length + o.p.length + o.s.filter(function (x) { return x !== 'lv0'; }).length + (o.po || []).length : 0; }

  function toast(msg, bad) {
    var t = $('toast');
    t.textContent = msg;
    t.className = 'toast show' + (bad ? ' bad' : '');
    clearTimeout(toast.tm);
    toast.tm = setTimeout(function () { t.className = 'toast'; }, bad ? 3600 : 2200);
  }
  var loading = 0;
  function busy(on) {
    loading += on ? 1 : -1;
    $('loadbar').className = 'loadbar' + (loading > 0 ? ' on' : '');
  }

  function kDate(d) {
    if (!d) return '';
    var p = d.split('-');
    return Number(p[1]) + '/' + Number(p[2]) + ' (' + DOW[new Date(d + 'T00:00:00Z').getUTCDay()] + ')';
  }
  function kTime(ms) {
    if (!ms) return '-';
    var d = new Date(ms + 9 * 3600e3);
    return (d.getUTCMonth() + 1) + '/' + d.getUTCDate() + ' ' + ('0' + d.getUTCHours()).slice(-2) + ':' + ('0' + d.getUTCMinutes()).slice(-2);
  }
  function hhmm(ms) {
    var d = new Date(ms + 9 * 3600e3);
    return ('0' + d.getUTCHours()).slice(-2) + ':' + ('0' + d.getUTCMinutes()).slice(-2);
  }
  function todayKey() { return new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); }
  function className(id) { var c = S.classes.find(function (x) { return x.id === id; }); return c ? c.name : (id || '반 없음'); }
  function isOwner() { return S.me && S.me.role === '총괄'; }

  // ───────────────────────────── 서버 ─────────────────────────────
  var MSG = {
    AUTH_FAIL: '아이디 또는 비밀번호가 맞지 않아요.',
    LOCKED: '여러 번 틀려서 잠겼어요. 잠시 후 다시 시도하세요.',
    INVALID_TOKEN: '로그인이 끝났어요. 다시 로그인해 주세요.',
    DEVICE_ONLY: '기기 전용 계정은 관리자 화면을 쓸 수 없어요. 입구·모니터 화면에서 쓰세요.',
    FORBIDDEN: '담당 반이 아니라서 바꿀 수 없어요.',
    BAD_INPUT: '입력을 확인해 주세요.',
    NOT_FOUND: '이미 지워졌거나 없는 항목이에요. 새로고침해 주세요.',
    INACTIVE: '중지된 수강생이에요. 먼저 이용 재개를 해 주세요.',
    WEAK_PW: '비밀번호는 영문과 숫자를 섞어 8자 이상으로 해 주세요.',
    BUSY: '다른 작업과 겹쳤어요. 잠시 후 다시 눌러 주세요.',
    CONFIG: 'config.js의 API_URL을 먼저 설정해 주세요.',
    NETWORK: '서버에 연결할 수 없어요. 인터넷을 확인해 주세요.',
    SERVER: '서버 오류가 났어요. 잠시 후 다시 시도하세요.',
    BAD_REQUEST: '서버 버전이 맞지 않아요. Apps Script를 새 버전으로 배포했는지 확인하세요.'
  };
  function errText(e) {
    var m = MSG[e.code] || MSG.SERVER;
    if (e.code === 'BAD_INPUT' && e.data && e.data.field) m = e.data.field + ' — 확인해 주세요.';
    if (e.code === 'LOCKED' && e.data && e.data.minutes) m = '여러 번 틀려서 ' + e.data.minutes + '분 동안 잠겼어요.';
    if (e.code === 'AUTH_FAIL' && e.data && e.data.left > 0 && e.data.left < 3) m += ' (' + e.data.left + '번 더 틀리면 잠겨요)';
    return m;
  }
  function err(code, data) { var e = new Error(code); e.code = code; e.data = data || {}; return e; }

  function api(action, data, quiet) {
    var body = Object.assign({ action: action, token: S.token, screen: '관리자', device: matchMedia('(min-width: 960px)').matches ? 'PC' : '모바일' }, data || {});
    var p;
    if (MOCK) p = mockApi(body);
    else if (!API_URL || API_URL.indexOf('script.google.com') < 0) p = Promise.reject(err('CONFIG'));
    else {
      p = fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), redirect: 'follow', cache: 'no-store' })
        .then(function (r) { return r.json(); }, function () { throw err('NETWORK'); })
        .then(function (j) { if (!j || !j.ok) throw err((j && j.error) || 'SERVER', j); return j; });
    }
    if (!quiet) busy(true);
    return p.then(function (r) { if (!quiet) busy(false); return r; }, function (e) {
      if (!quiet) busy(false);
      if ((e.code === 'INVALID_TOKEN' || e.code === 'DEVICE_ONLY') && action !== 'aLogin') { logoutLocal(); showLogin(errText(e)); }
      throw e;
    });
  }

  // ───────────────────────────── 로그인 ─────────────────────────────
  function boot() {
    $('login-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var id = $('lg-id').value.trim(), pw = $('lg-pw').value;
      if (!id || !pw) return;
      $('lg-btn').disabled = true;
      $('lg-err').textContent = '';
      api('aLogin', { id: id, pw: pw }).then(function (r) {
        if (r.me && r.me.role === '기기') { $('lg-err').textContent = MSG.DEVICE_ONLY; return; }
        S.token = r.token;
        store(TOKEN_KEY, r.token);
        $('lg-pw').value = '';
        start();
      }).catch(function (e) { $('lg-err').textContent = errText(e); })
        .then(function () { $('lg-btn').disabled = false; });
    });
    Array.prototype.forEach.call(document.querySelectorAll('#nav button'), function (b) {
      b.addEventListener('click', function () { go(b.getAttribute('data-tab')); });
    });
    $('who').addEventListener('click', function () { go('settings'); });
    $('modal').addEventListener('click', function (e) { if (e.target.hasAttribute('data-close')) closeModal(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('modal').hidden) closeModal(); });
    window.addEventListener('popstate', function () {
      var t = (location.hash.match(/tab=(\w+)/) || [])[1];
      if (t && t !== S.tab && S.me) go(t, true);
    });
    S.token = store(TOKEN_KEY);
    if (S.token || MOCK) start(); else showLogin('');
  }

  function showLogin(msg) {
    $('shell').hidden = true;
    $('login').hidden = false;
    $('lg-err').textContent = msg || '';
    setTimeout(function () { $('lg-id').focus(); }, 50);
  }
  function logoutLocal() { S.token = null; S.me = null; S.cache = {}; store(TOKEN_KEY, null); }

  function start() {
    if (MOCK && !S.token) S.token = 'mock';
    api('aMe').then(function (r) {
      S.me = r.me; S.classes = r.classes; S.themes = r.themes; S.shop = r.shop || {}; S.gemRule = r.gemRule || {}; S.talk = r.talk || null; S.crew = r.crew || null; S.sheet = r.sheet || null; S.sheetReady = r.sheetReady !== false; S.schedule = r.schedule || []; S.monitorOpen = r.monitorOpen || '';
      $('login').hidden = true;
      $('shell').hidden = false;
      $('who').textContent = r.me.name + ' · ' + r.me.role;
      var t = (location.hash.match(/tab=(\w+)/) || [])[1];
      go(t || 'dash', true);
    }).catch(function (e) {
      if (e.code !== 'INVALID_TOKEN' && e.code !== 'DEVICE_ONLY') showLogin(errText(e));
    });
  }

  // ───────────────────────────── 탭 ─────────────────────────────
  var TABS = { dash: renderDash, students: renderStudents, mission: renderMission, themes: renderThemes, settings: renderSettings };
  function go(tab, noPush) {
    if (!TABS[tab]) tab = 'dash';
    S.tab = tab;
    Array.prototype.forEach.call(document.querySelectorAll('#nav button'), function (b) {
      b.classList.toggle('on', b.getAttribute('data-tab') === tab);
    });
    if (!noPush) try { history.pushState(null, '', '#tab=' + tab); } catch (e) { /* 무시 */ }
    var c = clear($('content'));
    window.scrollTo(0, 0);
    TABS[tab](c);
  }
  function refresh() { go(S.tab, true); }
  function skeleton(c, n) { for (var i = 0; i < (n || 4); i++) c.appendChild(h('div', { class: 'skel' })); }

  function load(key, action, data, draw, c) {
    var hit = S.cache[key];
    if (hit) draw(hit); else skeleton(c);
    return api(action, data, !!hit).then(function (r) {
      S.cache[key] = r;
      if (c.isConnected) { clear(c); draw(r); }
      return r;
    }).catch(function (e) {
      if (!hit && c.isConnected) { clear(c); c.appendChild(h('div', { class: 'empty-box' }, errText(e), h('br'), h('button', { class: 'btn sm', style: 'margin-top:10px', onclick: refresh }, '다시 시도'))); } else toast(errText(e), true);
    });
  }
  /** 이름 찾기: 글자 그대로 또는 초성(예: ㅈㅎ → 정하윤·지호) */
  var CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
  function choOf(t) { return Array.prototype.map.call(t, function (ch) { var c = ch.charCodeAt(0) - 0xAC00; return c >= 0 && c < 11172 ? CHO.charAt(Math.floor(c / 588)) : ch; }).join(''); }
  function matchName(name, q) {
    var n = String(name).replace(/\s/g, '');
    if (n.indexOf(q) >= 0) return true;
    return /^[ㄱ-ㅎ]+$/.test(q) && choOf(n).indexOf(q) >= 0;
  }
  /** 현황을 연 뒤 다른 탭 데이터를 미리 받아 두기 → 처음 눌러도 바로 보임 (이미 받은 건 건너뜀) */
  function prefetch() {
    if (prefetch.done) return;
    prefetch.done = true;
    setTimeout(function () {
      [['students', 'aStudents'], ['themes', 'aThemes']].reduce(function (p, x) {
        return p.then(function () { if (S.cache[x[0]]) return; return api(x[1], {}, true).then(function (r) { if (!S.cache[x[0]]) S.cache[x[0]] = r; }).catch(function () { /* 그 탭을 열 때 다시 */ }); });
      }, Promise.resolve()).then(function () {
        // 수강생 탭 캐릭터(46px → 160 해상도)를 미리 그려 둠 → 탭을 눌렀을 때 빈 칸 없이 바로
        var st = S.cache.students;
        ((st && st.students) || []).forEach(function (s) { if (A.prime) A.prime(s, 160); });
      });
      // 주간 테마 방 그림 미리 받기
      if (window.PMRooms && PMRooms.files) PMRooms.files().forEach(function (u) { var im = new Image(); im.decoding = 'async'; im.src = u; });
    }, 1200);
  }
  function invalidate() { Array.prototype.forEach.call(arguments, function (k) { delete S.cache[k]; }); }

  function screenLinks() {
    return h('div', { class: 'row wrap', style: 'margin-bottom:6px' },
      h('a', { class: 'btn sm', href: 'kiosk.html' + (MOCK ? '?mock' : ''), target: '_blank', rel: 'noopener' }, '입구 출석 화면 열기'),
      h('a', { class: 'btn sm', href: 'stage.html' + (MOCK ? '?mock' : ''), target: '_blank', rel: 'noopener' }, '교육장 모니터 열기'));
  }

  // ───────────────────────────── 현황 (오늘 출석) ─────────────────────────────
  function renderDash(c) {
    c.appendChild(h('div', { class: 'toolbar' }, h('div', { class: 'h1', style: 'margin:0;flex:1' }, '오늘 출석'), h('button', { class: 'btn sm', onclick: function () { invalidate('dash'); refresh(); } }, '새로고침')));
    c.appendChild(screenLinks());
    var box = h('div');
    c.appendChild(box);
    var lockBox = h('div');
    c.insertBefore(lockBox, box);
    lockedBadge(lockBox);
    load('dash', 'aDash', {}, function (r) {
      prefetch();
      box.appendChild(h('p', { class: 'small muted', style: 'margin:4px 2px 12px' }, kDate(r.date) + ' · 입구 태블릿에서 출석하면 여기와 교육장 모니터에 바로 보여요.'));
      if (!r.classes.length) { box.appendChild(h('div', { class: 'card empty-box' }, '담당 반이 없어요. 총괄 관리자에게 담당 반 지정을 요청하세요.')); return; }
      // 오늘 수업 있는 반 먼저 (같으면 도착한 사람이 많은 반 먼저) · 수업 없는 날 반의 '오늘 진행' 패널은 접어 둠
      r.classes.slice().sort(function (a, b) { return (b.isClassDay - a.isClassDay) || (b.arrived.length - a.arrived.length); }).forEach(function (k) {
        var total = k.arrived.length + k.missing.length;
        var pct = total ? Math.round(k.arrived.length / total * 100) : 0;
        var card = h('div', { class: 'card cls-card' },
          h('div', { class: 'row' }, h('h3', null, k.name), chip(k.daysText, 'gray'), h('span', { class: 'sp' }), k.isClassDay ? chip('오늘 수업', 'ok') : chip('수업 없는 날', 'gray')),
          roomRow(k, r.date),
          h('div', { class: 'bar-line' }, h('span', null, '도착'), h('b', null, k.arrived.length + ' / ' + total + '명'), h('div', { class: 'track' }, h('i', { style: 'width:' + pct + '%' }))));
        if (k.arrived.length) {
          card.appendChild(h('div', { class: 'arrive-list' }, k.arrived.map(function (a) {
            return h('button', { class: 'arrive', type: 'button', onclick: function () { arrivedSheet(a); } },
              avatarBox(a, 56, { rank: a.order <= 3 ? a.order : 0 }),
              h('div', { class: 'arrive-t' }, h('b', null, a.order + '. ' + a.name), h('span', null, hhmm(a.time) + ' · 💎 +' + (a.today || 0))));
          })));
        }
        var lp = livePanel(k);
        var busy = (k.live && ((k.live.brks || []).some(function (b) { return Date.now() < b.e; }) || (k.live.notice && Date.now() < k.live.notice.until)));
        if (k.isClassDay || busy) card.appendChild(lp);
        else card.appendChild(h('details', { class: 'live-fold' }, h('summary', null, '오늘은 수업 없는 날 · 생일·공지·보너스·쉬는 시간 펼치기'), lp));
        if (k.missing.length) {
          card.appendChild(h('div', { class: 'small muted', style: 'margin:12px 0 6px' }, '아직 안 온 사람 ' + k.missing.length + '명 — 비밀번호(생년월일)를 잊었으면 이름을 눌러 직접 출석'));
          card.appendChild(h('div', { class: 'seg' }, k.missing.map(function (m) {
            return h('button', { type: 'button', onclick: function () {
              confirmBox('직접 출석', m.name + ' 님을 지금 출석으로 처리할까요? (도착 순서는 지금 기준)', '출석 처리', function () {
                return api('aCheckin', { sid: m.id }).then(function (x) { toast(m.name + ' ' + x.order + '번째 출석'); invalidate('dash', 'students'); refresh(); });
              });
            } }, m.name);
          })));
        }
        box.appendChild(card);
      });
    }, box);
  }

  /** 반 카드: 방 테마를 여기서 바로 바꾸기 (오늘부터 이 반만 · '주간 테마' 탭과 같은 기록) */
  var ROOMS = ['보석 공방', '원석 광산', '연마실', '빛의 전시실'];
  function roomRow(k, today) {
    var th = k.theme || {};
    var sel = h('select', { class: 'room-sel', title: '방 바꾸기 (오늘부터 이 반)' }, ROOMS.map(function (n) { return h('option', { value: n }, n); }));
    sel.value = th.theme;
    sel.addEventListener('change', function () {
      var nt = sel.value, lesson = th.title && th.title !== th.theme ? th.title : nt;
      sel.disabled = true;
      var get = S.cache.themes ? Promise.resolve(S.cache.themes) : api('aThemes', {}, true).then(function (x) { S.cache.themes = x; return x; });
      get.then(function (d) {
        // 오늘 시작하는 이 반 전용 줄이 있으면 고치고, 없으면 새 줄
        var mine = (d.themes || []).filter(function (t) { return t.start === today && t.classes.length === 1 && t.classes[0] === k.id; })[0];
        return api('aThemeSave', { theme: { row: mine ? mine.row : 0, start: today, theme: nt, title: lesson, phrase: mine ? mine.phrase : (th.phrase || ''), classes: [k.id] } });
      }).then(function () {
        toast(k.name + ' 방을 ' + nt + '(으)로 바꿨어요 · 모니터에 곧 반영');
        invalidate('dash', 'themes'); refresh();
      }).catch(function (e) { sel.disabled = false; sel.value = th.theme; toast(errText(e), true); });
    });
    return h('div', { class: 'room-row small muted' }, h('span', null, '방'), sel, th.title && th.title !== th.theme ? h('span', null, '· ' + th.title) : null);
  }

  /** 오늘 진행: 🎂 생일 축하 스포트라이트 · ☕ 쉬는 시간 (모니터에는 4초 안에 보여요) */
  function livePanel(k) {
    var live = k.live || { brks: [], spot: null };
    var off = (k.now || Date.now()) - Date.now();   // 서버 시계 기준
    var now = Date.now() + off;
    var brk = (live.brks || []).filter(function (b) { return now >= b.s && now < b.e; })[0];
    var spotOn = live.spot && now < live.spot.until;
    var act = function (body, msg) {
      return api('sLive', Object.assign({ classId: k.id }, body)).then(function (r) {
        var g = (r.gems || []).filter(function (x) { return x > 0; });
        if (body.op === 'bonus') msg = '🌟 ' + (r.n || 0) + '명에게 💎 +' + body.amount + ' 지급';
        toast(msg + (body.op === 'spot' ? (g.length ? ' · 🎁 보석 +' + g[0] + ' 지급' : ' · 보석은 이미 받았거나 생일 기간이 아니라 안 줬어요') : ''));
        invalidate('dash'); refresh();
      });
    };
    var box = h('div', { class: 'live-box' });
    var dBrk = h('div', { class: 'live-drawer' }), dBday = h('div', { class: 'live-drawer' }), dNtc = h('div', { class: 'live-drawer' }), dBonus = h('div', { class: 'live-drawer' });
    // 🎂
    var bd = k.bdays || [];
    var row1 = h('div', { class: 'live-row' }, h('b', null, '🎂 생일'));
    if (spotOn) row1.appendChild(h('span', { class: 'small' }, '축하 중: ' + live.spot.names.join(', ')));
    else if (bd.length) row1.appendChild(h('span', { class: 'small' }, '오늘 생일: ' + bd.map(function (b) { return b.name + (b.arrived ? '' : ' (미도착)'); }).join(', ')));
    else row1.appendChild(h('span', { class: 'small muted' }, '오늘 생일인 사람 없음'));
    row1.appendChild(h('span', { class: 'sp' }));
    if (spotOn) row1.appendChild(h('button', { class: 'btn sm', onclick: function () { act({ op: 'spotEnd' }, '축하를 끝냈어요'); } }, '■ 축하 끝내기'));
    else if (bd.length) row1.appendChild(h('button', { class: 'btn sm dark', onclick: function () {
      var ids = bd.map(function (b) { return b.id; });
      var late = bd.filter(function (b) { return !b.arrived; });
      if (!late.length) return act({ op: 'spot', ids: ids }, '🎂 축하 이벤트를 시작했어요');
      confirmBox('생일 축하', late.map(function (b) { return b.name; }).join(', ') + ' 님은 아직 도착 전이에요. 그래도 축하할까요? (모니터에 캐릭터 없이 축하 배너만 나와요)', '축하 시작', function () { return act({ op: 'spot', ids: ids }, '🎂 축하 이벤트를 시작했어요'); });
    } }, '🎉 축하 이벤트 시작'));
    dBday.appendChild(row1);
    if (!spotOn) {
      var people = k.arrived.map(function (a) { return { id: a.id, name: a.name }; }).concat(k.missing);
      var sel = h('select', { class: 'live-sel' }, [h('option', { value: '' }, '주인공 직접 고르기 (주말 생일 등)')].concat(people.map(function (p) { return h('option', { value: p.id }, p.name); })));
      dBday.appendChild(h('div', { class: 'live-row' }, sel, h('button', { class: 'btn sm', onclick: function () {
        var id = sel.value;
        if (!id) { toast('주인공을 골라 주세요', true); return; }
        var name = sel.options[sel.selectedIndex].text;
        confirmBox('생일 주인공으로 축하하기', name + ' 님을 주인공으로 모니터에서 생일 축하를 할까요? 생일 보석은 생일 앞뒤 7일 안이고 올해 처음일 때만 줘요.', '축하 시작', function () { return act({ op: 'spot', ids: [id] }, '🎂 ' + name + ' 님 축하를 시작했어요'); });
      } }, '🎂 주인공으로 축하하기')));
    }
    // 📢 한 줄 공지
    var nt = live.notice && now < live.notice.until ? live.notice : null;
    if (nt) {
      dNtc.appendChild(h('div', { class: 'live-row' }, h('b', null, '📢 공지'), h('span', { class: 'small' }, '“' + nt.text + '”'), h('span', { class: 'sp' }),
        h('button', { class: 'btn sm', onclick: function () { act({ op: 'noticeEnd' }, '공지를 내렸어요'); } }, '✕ 내리기')));
      dNtc.appendChild(h('div', { class: 'live-row' }, h('span', { class: 'small muted' }, '모니터 맨 위에 표시 중 · ' + (nt.until - now < 12 * 3600e3 ? hhmm(nt.until) + '에 저절로 내려가요' : '내릴 때까지 계속 보여요'))));
    } else {
      var ntIn = h('input', { type: 'text', maxlength: '60', placeholder: '예: 다음 주 화요일은 휴강이에요', class: 'live-text' });
      var ntMin = h('select', { class: 'live-min2' }, [['0', '내릴 때까지'], ['5', '5분'], ['10', '10분'], ['30', '30분'], ['60', '1시간']].map(function (o) { return h('option', { value: o[0] }, o[1]); }));
      ntMin.value = '10';
      dNtc.appendChild(h('div', { class: 'live-row' }, h('b', null, '📢 공지'), ntIn, h('button', { class: 'btn sm dark', onclick: function () {
        var t = ntIn.value.trim();
        if (!t) { toast('공지 내용을 적어 주세요', true); return; }
        act({ op: 'notice', text: t, min: Number(ntMin.value) }, '📢 모니터에 공지를 띄웠어요');
      } }, '띄우기')));
      dNtc.appendChild(h('div', { class: 'live-row' }, h('span', { class: 'small' }, '보여 줄 시간'), ntMin, h('span', { class: 'small muted' }, '· 모니터 맨 위에 한 줄로 · 60자까지')));
    }
    // 💎 반 전체 보너스
    var amt = h('select', { class: 'live-min2' }, [5, 10, 20].map(function (n) { return h('option', { value: String(n) }, '+' + n); }));
    dBonus.appendChild(h('div', { class: 'live-row' }, h('span', { class: 'small muted' }, '누르면 확인창이 떠요 · 모니터에 꽃가루와 축하 배너 · 보석기록 탭에 기록돼요')));
    dBonus.insertBefore(h('div', { class: 'live-row' }, h('b', null, '🌟 반 보너스'), h('span', { class: 'small' }, '오늘 온 ' + k.arrived.length + '명 모두에게 보석'), h('span', { class: 'sp' }), amt,
      h('button', { class: 'btn sm', onclick: function () {
        if (!k.arrived.length) { toast('아직 도착한 사람이 없어요', true); return; }
        var n = Number(amt.value);
        confirmBox('반 전체 보너스', '오늘 도착한 ' + k.arrived.length + '명 모두에게 보석 +' + n + '개를 줄까요? 모니터에 꽃가루와 축하 배너가 나와요.', '+' + n + ' 주기', function () { return act({ op: 'bonus', amount: n }, ''); });
      } }, '🌟 보너스 주기')), dBonus.firstChild);
    // ☕
    var row2 = h('div', { class: 'live-row' }, h('b', null, '☕ 쉬는 시간'));
    if (brk) {
      row2.appendChild(h('span', { class: 'small' }, hhmm(brk.e) + '까지 (약 ' + Math.max(1, Math.ceil((brk.e - now) / 60000)) + '분 남음)'));
      row2.appendChild(h('span', { class: 'sp' }));
      row2.appendChild(h('button', { class: 'btn sm', onclick: function () { act({ op: 'breakAdd', min: 1 }, '1분 늘렸어요'); } }, '+1분'));
      row2.appendChild(h('button', { class: 'btn sm', onclick: function () { act({ op: 'breakAdd', min: 5 }, '5분 늘렸어요'); } }, '+5분'));
      row2.appendChild(h('button', { class: 'btn sm dark', onclick: function () { act({ op: 'breakEnd' }, '수업을 다시 시작해요'); } }, '▶ 지금 재개'));
      dBrk.appendChild(row2);
    } else {
      var minIn = h('input', { type: 'number', min: '1', max: '30', value: '10', class: 'live-min' });
      var ext = h('input', { type: 'checkbox', checked: 'checked' });
      var go = function (m) {
        m = Math.round(Number(m));
        if (!(m >= 1 && m <= 30)) { toast('1~30분 사이로 적어 주세요', true); return; }
        act({ op: 'break', min: m, extend: ext.checked }, '☕ ' + m + '분 쉬는 시간 시작');
      };
      // 두 줄: ① 5·10·15분 + 직접 입력 + 시작 ② 수업 끝 시각 미루기 + 안내
      row2.appendChild(h('span', { class: 'sp' }));
      [5, 10, 15].forEach(function (m) { row2.appendChild(h('button', { class: 'btn sm', onclick: function () { go(m); } }, m + '분')); });
      row2.appendChild(minIn);
      row2.appendChild(h('span', { class: 'small' }, '분'));
      row2.appendChild(h('button', { class: 'btn sm dark', onclick: function () { go(minIn.value); } }, '▶ 시작'));
      dBrk.appendChild(row2);
      dBrk.appendChild(h('div', { class: 'live-row' }, h('label', { class: 'small live-chk' }, ext, ' 쉬는 시간만큼 수업 끝 시각 미루기'),
        h('span', { class: 'small muted' }, '· 수업 중일 때만 모니터가 바뀌어요 (5초 안에 반영)')));
    }
    // 평소엔 버튼 4개만 한 줄 · 누른 것 하나만 아래로 펼침 (진행 중인 것이 있으면 그걸 펼쳐 둠)
    var open = S.liveOpen[k.id];
    if (open === undefined) open = brk ? 'brk' : spotOn ? 'bday' : '';
    var items = [
      ['brk', '☕ 쉬는 시간' + (brk ? ' · ' + Math.max(1, Math.ceil((brk.e - now) / 60000)) + '분 남음' : ''), dBrk, !!brk],
      ['bday', '🎂 생일 축하' + (spotOn ? ' · 축하 중' : bd.length ? ' · 오늘 ' + bd.length + '명' : ''), dBday, !!spotOn],
      ['ntc', '📢 공지' + (nt ? ' · 표시 중' : ''), dNtc, !!nt],
      ['bonus', '🌟 반 보너스', dBonus, false]
    ];
    var bar = h('div', { class: 'live-bar' });
    items.forEach(function (it) {
      bar.appendChild(h('button', { class: 'live-act' + (open === it[0] ? ' sel' : '') + (it[3] ? ' run' : ''), onclick: function () {
        S.liveOpen[k.id] = open === it[0] ? '' : it[0];
        var again = livePanel(k); box.replaceWith(again);
      } }, it[1]));
    });
    box.appendChild(bar);
    // 펼침 영역 4개를 같은 자리에 겹쳐 두고 고른 것만 보이게 → 어느 탭을 눌러도 높이가 같음 (가장 높은 것에 맞춤)
    if (open) box.appendChild(h('div', { class: 'live-drawers' }, items.map(function (it) { it[2].classList.toggle('off', open !== it[0]); return it[2]; })));
    return box;
  }

  function arrivedSheet(a) {
    openModal(a.order + '번째 · ' + a.name, [h('div', { style: 'text-align:center' }, avatarBox(a, 160, { rank: a.order <= 3 ? a.order : 0 })),
      h('dl', { class: 'kv' },
        h('dt', null, '도착'), h('dd', null, hhmm(a.time) + ' (' + a.order + '번째)'),
        h('dt', null, '오늘 보석'), h('dd', null, '💎 +' + (a.today || 0)),
        h('dt', null, '캐릭터'), h('dd', null, A.describe(a))),
      h('div', { class: 'modal-foot' }, h('button', { class: 'btn danger', onclick: function () {
        confirmBox('출석 취소', a.name + ' 님의 오늘 출석을 취소할까요? 잘못 눌렀을 때만 쓰세요. 그날 받은 출석 보석도 빠져요.', '출석 취소', function () {
          return api('aUncheck', { sid: a.id }).then(function () { toast('취소했어요'); invalidate('dash', 'students'); refresh(); });
        });
      } }, '출석 취소'), h('button', { class: 'btn primary', onclick: closeModal }, '닫기'))]);
  }

  // ───────────────────────────── 수강생 ─────────────────────────────
  function renderStudents(c) {
    var f = S.filters;
    var search = h('input', { class: 'search', type: 'search', placeholder: '이름 · 초성(예: ㅈㅎ) · MBTI(예: ENFP)', value: f.q });
    var stat = h('div', { class: 'filters' }, [['', '전체'], ['활성', '활성'], ['중지', '중지'], ['lock', '잠김'], ['starter', '아직 스타터']].map(function (o) {
      return h('button', { class: f.sStatus === o[0] ? 'on' : '', onclick: function () { f.sStatus = o[0]; refresh(); } }, o[1]);
    }));
    var box = h('div');
    var sortSel = h('select', { class: 'sort-sel', title: '정렬', onchange: function () { f.sSort = sortSel.value; if (data) draw(); } },
      [['name', '가나다순'], ['gems', '보석 많은 순'], ['days', '출석 많은 순'], ['bday', '생일 가까운 순']].map(function (o) { return h('option', { value: o[0] }, o[1]); }));
    sortSel.value = f.sSort;
    var viewSeg = h('div', { class: 'view-seg' }, [['card', '카드'], ['table', '표']].map(function (o) {
      return h('button', { type: 'button', class: f.sView === o[0] ? 'on' : '', onclick: function () { f.sView = o[0]; refresh(); } }, o[1]);
    }));
    add(c, [
      h('div', { class: 'toolbar' }, h('div', { class: 'h1', style: 'margin:0;flex:1' }, '수강생'), h('button', { class: 'btn primary', onclick: function () { studentForm(null); } }, '+ 수강생 추가')),
      h('div', { class: 'toolbar' }, search), classFilter(f.sClass, function (v) { f.sClass = v; refresh(); }), stat,
      h('div', { class: 'toolbar sort-bar' }, sortSel, viewSeg), box]);
    /** 오늘(한국 시각)부터 다음 생일까지 남은 날 (0 = 오늘) */
    function bdayIn(b) {
      if (!/^\d{6}$/.test(b || '')) return 999;
      var d = new Date(Date.now() + 9 * 3600e3), y = d.getUTCFullYear();
      var t0 = Date.UTC(y, d.getUTCMonth(), d.getUTCDate());
      var t = Date.UTC(y, Number(b.slice(2, 4)) - 1, Number(b.slice(4, 6)));
      if (t < t0) t = Date.UTC(y + 1, Number(b.slice(2, 4)) - 1, Number(b.slice(4, 6)));
      return Math.round((t - t0) / 864e5);
    }
    var SORT = {
      name: function (a, b) { return a.name.localeCompare(b.name, 'ko'); },
      gems: function (a, b) { return (b.gems - a.gems) || SORT.name(a, b); },
      days: function (a, b) { return (b.days - a.days) || SORT.name(a, b); },
      bday: function (a, b) { return (bdayIn(a.birth) - bdayIn(b.birth)) || SORT.name(a, b); }
    };
    function bdayText(b) {
      if (!/^\d{6}$/.test(b || '')) return '-';
      var n = bdayIn(b);
      return Number(b.slice(2, 4)) + '/' + Number(b.slice(4, 6)) + (n === 0 ? ' 🎂 오늘' : n <= 7 ? ' · ' + n + '일 뒤' : '');
    }
    var data = null;
    function draw() {
      clear(box);
      var q = f.q.replace(/\s/g, '');
      var list = data.students.filter(function (s) {
        if (f.sClass && s.classId !== f.sClass) return false;
        if (f.sStatus === 'lock') { if (!s.locked) return false; }
        else if (f.sStatus === 'starter') { if (ownCount(s.own)) return false; }
        else if (f.sStatus && s.status !== f.sStatus) return false;
        return !q || matchName(s.name, q) || (/^[a-zA-Z]+$/.test(q) && String(s.realMbti || '').toUpperCase().indexOf(q.toUpperCase()) >= 0);
      }).sort(SORT[f.sSort] || SORT.name);
      box.appendChild(h('div', { class: 'small muted', style: 'margin:0 2px 8px' }, list.length + '명'));
      if (!list.length) { box.appendChild(h('div', { class: 'card empty-box' }, data.students.length ? '해당하는 수강생이 없어요.' : '아직 수강생이 없어요. "+ 수강생 추가"로 등록하세요.')); return; }
      if (f.sView === 'table') {
        // 여러 명 골라 한 번에 보석 지급 (선택은 화면을 다시 그려도 유지 · 지금 목록에 보이는 사람만 대상)
        var sel = f.sSel;
        var picked = list.filter(function (s) { return sel[s.id]; });
        var allOn = picked.length === list.length;
        var allBox = h('input', { type: 'checkbox', title: '보이는 사람 모두 선택', 'aria-label': '모두 선택', onclick: function (e) { e.stopPropagation(); }, onchange: function () {
          list.forEach(function (s) { if (allBox.checked) sel[s.id] = 1; else delete sel[s.id]; }); draw();
        } });
        allBox.checked = allOn && list.length > 0;
        allBox.indeterminate = picked.length > 0 && !allOn;
        box.appendChild(h('div', { class: 'bulk-bar' + (picked.length ? ' on' : '') },
          picked.length ? [h('b', null, picked.length + '명 선택'),
            h('button', { class: 'btn sm primary', type: 'button', onclick: function () { bulkGemForm(picked, function () { f.sSel = {}; }); } }, '💎 한 번에 보석 지급·차감'),
            h('button', { class: 'btn sm', type: 'button', onclick: function () { f.sSel = {}; draw(); } }, '선택 해제')]
            : h('span', { class: 'small muted' }, '왼쪽 칸을 체크하면 여러 명에게 한 번에 보석을 줄 수 있어요 (미션 팀 등). 반 전체는 현황의 🌟 반 보너스.')));
        box.appendChild(h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl' },
          h('thead', null, h('tr', null, h('th', { class: 'chk' }, allBox), ['이름', '별명', '반', '단계', '능력치 (최소/합)', '💎 보유', '출석', '생일', '상태'].map(function (t) { return h('th', null, t); }))),
          h('tbody', null, list.map(function (s) {
            var cb = h('input', { type: 'checkbox', 'aria-label': s.name + ' 선택', onclick: function (e) { e.stopPropagation(); }, onchange: function () { if (cb.checked) sel[s.id] = 1; else delete sel[s.id]; draw(); } });
            cb.checked = !!sel[s.id];
            return h('tr', { class: (s.status === '중지' ? 'off' : '') + (sel[s.id] ? ' picked' : ''), tabindex: '0', onclick: function () { studentSheet(s); },
              onkeydown: function (e) { if (e.key === 'Enter') studentSheet(s); } },
              h('td', { class: 'chk', onclick: function (e) { e.stopPropagation(); cb.click(); } }, cb),
              h('td', null, h('b', null, s.name)), h('td', null, s.nickRaw || h('span', { class: 'muted' }, '-')), h('td', null, className(s.classId)),
              h('td', null, RK.tierName(RK.tierIdx(s.stats || [0, 0, 0, 0, 0]))),
              h('td', { class: 'num', title: statLine(s) }, Math.min.apply(null, s.stats || [0]) + ' / ' + (s.stats || []).reduce(function (a, b) { return a + b; }, 0)),
              h('td', { class: 'num' }, s.gems),
              h('td', { class: 'num' }, s.days + '일'), h('td', null, bdayText(s.birth)),
              h('td', null, s.status === '중지' ? chip('중지', 'gray') : s.locked ? chip('잠김', 'danger') : '활성'));
          })))));
        return;
      }
      box.appendChild(h('div', { class: 'list cols' }, list.map(function (s) {
        return h('button', { class: 'item' + (s.status === '중지' ? ' off' : ''), type: 'button', onclick: function () { studentSheet(s); } },
          avatarBox(s, 46),
          h('div', { class: 'main' },
            h('div', { class: 't' }, s.name, s.nickRaw ? h('span', { class: 'small', style: 'color:var(--yellow-ink, #9A6B00);font-weight:700' }, ' (' + s.nickRaw + ')') : null, h('span', { class: 'muted small' }, ' ' + className(s.classId))),
            h('div', { class: 's' }, RK.tierName(RK.tierIdx(s.stats || [0, 0, 0, 0, 0])) + ' 단계 · 💎 ' + s.gems + ' · 출석 ' + s.days + '일')),
          s.status === '중지' ? chip('중지', 'gray') : s.locked ? chip('잠김', 'danger') : null);
      })));
    }
    search.addEventListener('input', function () { f.q = search.value; if (data) draw(); });
    load('students', 'aStudents', {}, function (r) { data = r; draw(); }, box);
  }

  function classFilter(value, onPick) {
    if (S.classes.length < 2) return null;
    return h('div', { class: 'filters' },
      h('button', { class: value ? '' : 'on', onclick: function () { onPick(''); } }, '모든 반'),
      S.classes.map(function (k) { return h('button', { class: value === k.id ? 'on' : '', onclick: function () { onPick(k.id); } }, k.name); }));
  }

  function studentSheet(s) {
    var listBox = h('div', null, h('div', { class: 'skel' }));
    function act(a, label) {
      return function (e) {
        var btn = e.currentTarget;
        btn.disabled = true;
        api('aStudentAct', { sid: s.id, act: a }).then(function () { toast(label + ' 완료'); invalidate('students', 'dash'); closeModal(); refresh(); })
          .catch(function (er) { btn.disabled = false; toast(errText(er), true); });
      };
    }
    var gemBox = h('div', null);
    function again() { studentSheet(s); }
    openModal(s.name, h('div', null,
      h('div', { class: 'char-hero' }, avatarBox(s, 150), h('div', null,
        h('p', { class: 'char-desc' }, A.describe(s)),
        h('p', { class: 'small muted', style: 'margin:4px 0' }, '💎 보유 ' + s.gems + ' · 받은 보석 ' + s.earned + ' · 쓴 보석 ' + s.spent),
        h('p', { class: 'small muted', style: 'margin:4px 0' }, '상점 수집 ' + ownCount(s.own) + ' / 45개 (모습은 학생이 입구 태블릿 상점에서 직접 꾸며요)'),
        h('p', { class: 'small', style: 'margin:6px 0 0' }, '“' + A.line(s) + '”'))),
      h('dl', { class: 'kv' },
        h('dt', null, '반'), h('dd', null, className(s.classId)),
        h('dt', null, '아이디 / 비밀번호'), h('dd', null, s.name + ' / ' + s.birth + ' (생년월일)'),
        h('dt', null, '별명 (모니터)'), h('dd', null, s.nickRaw || ('없음 → ' + RK.mask(s.name))),
        h('dt', null, '단계 · 능력치'), h('dd', null, statLine(s)),
        h('dt', null, 'MBTI (참고)'), h('dd', null, s.realMbti || '미입력'),
        h('dt', null, '애니어그램 (참고)'), h('dd', null, s.realEnn ? s.realEnn + ' ' + (ENN_NAME[s.realEnn.charAt(0)] || '') : '미입력'),
        h('dt', null, '상태'), h('dd', null, s.status + (s.locked ? ' · 잠김' : '')),
        h('dt', null, '최근 출석'), h('dd', null, kTime(s.last))),
      h('div', { class: 'actions' },
        h('button', { class: 'btn primary', onclick: function () { S.subBack = again; studentForm(s); } }, '정보 수정'),
        h('button', { class: 'btn', onclick: function () { S.subBack = again; gemForm(s); } }, '💎 보석 지급·차감'),
        h('button', { class: 'btn', onclick: function () { S.subBack = again; ownForm(s); } }, '🎒 물건·모습 관리'),
        h('button', { class: 'btn', onclick: function () {
          confirmBox('모습 초기화', s.name + ' 님의 지금 모습을 개강 스타터로 되돌려요. 산 물건과 보석은 그대로이고, 학생이 상점에서 다시 입을 수 있어요.', '초기화', function () {
            return api('aLookReset', { sid: s.id }).then(function () { toast('스타터로 되돌렸어요'); invalidate('students', 'dash'); refresh(); });
          });
        } }, '모습 초기화'),
        s.locked ? h('button', { class: 'btn', onclick: act('unlock', '잠금 해제') }, '잠금 해제') : null,
        s.status === '중지' ? h('button', { class: 'btn', onclick: act('activate', '이용 재개') }, '이용 재개') :
          h('button', { class: 'btn danger', onclick: function () {
            confirmBox('이용 중지', s.name + ' 님이 더 이상 출석할 수 없게 돼요. 기록은 남고 나중에 재개할 수 있어요.', '중지', function () {
              return api('aStudentAct', { sid: s.id, act: 'suspend' }).then(function () { toast('중지했어요'); invalidate('students', 'dash'); refresh(); });
            });
          } }, '이용 중지')),
      h('div', { class: 'toolbar', style: 'margin-top:18px' }, h('div', { class: 'h2', style: 'margin:0;flex:1' }, '출석 기록 (💎 받은 보석)'),
        h('button', { class: 'btn sm', onclick: function () { S.subBack = again; attendAddForm(s); } }, '+ 지난 출석 넣기')),
      listBox,
      h('div', { class: 'h2' }, '보석 사용·지급 기록'),
      gemBox));
    api('aStudentDetail', { sid: s.id }, true).then(function (r) {
      clear(listBox);
      clear(gemBox);
      var gl = r.gemLog || [];
      gemBox.appendChild(gl.length ? h('div', { class: 'list' }, gl.map(function (x) {
        return h('div', { class: 'small', style: 'padding:6px 2px;border-bottom:1px solid var(--line)' }, kTime(x.time) + ' · ', h('b', { style: 'color:' + (x.delta < 0 ? '#C62828' : '#2E7D32') }, (x.delta > 0 ? '+' : '') + x.delta), ' · ' + x.why);
      })) : h('div', { class: 'small muted' }, '아직 없어요. (상점에서 사면 여기에 남아요)'));
      if (!r.attendance.length) { listBox.appendChild(h('div', { class: 'small muted' }, '아직 출석 기록이 없어요.')); return; }
      listBox.appendChild(h('div', { class: 'seg' }, r.attendance.map(function (x) {
        return h('span', { class: 'chip' + (x.order <= 3 ? ' warn' : ' gray'), style: 'height:30px;gap:6px' }, kDate(x.date) + ' · ' + x.order + '번째 💎+' + x.points,
          h('button', { class: 'chip-x', title: '이 출석 지우기', onclick: function () {
            confirmBox('출석 기록 지우기', s.name + ' 님의 ' + kDate(x.date) + ' 출석을 지워요. 그날 받은 보석 ' + x.points + '개도 같이 빠져요.', '지우기', function () {
              return api('aAttendDel', { sid: s.id, date: x.date }).then(function () { toast('지웠어요'); invalidate('students', 'dash'); refresh(); });
            });
          } }, '×'));
      })));
    }).catch(function (e) { clear(listBox); listBox.appendChild(h('div', { class: 'small muted' }, errText(e))); });
  }

  var BIG_GEM = 50;   // 일괄 지급에서 이 수 이상(±)이면 한 번 더 확인
  function newReqId() {
    try { if (window.crypto && crypto.randomUUID) return crypto.randomUUID().replace(/-/g, '').slice(0, 20); } catch (e) { /* 아래로 */ }
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }
  /** 일괄 지급 직후 8초 동안 '방금 작업 되돌리기' (같은 사람들에게 반대 수를 '되돌림' 사유로 기록) */
  function undoBar(list, n, reason) {
    var old = $('undo-bar'); if (old) old.remove();
    if (!list.length) return;
    var left = 8, rid = newReqId();
    var txt = h('span', null);
    var btn = h('button', { class: 'btn sm', type: 'button' }, '방금 작업 되돌리기');
    var bar = h('div', { class: 'undo-bar', id: 'undo-bar', role: 'status' }, txt, btn);
    function label() { txt.textContent = list.length + '명에게 💎 ' + (n > 0 ? '+' : '') + n + ' 기록했어요 · ' + left + '초'; }
    label();
    document.body.appendChild(bar);
    var iv = setInterval(function () { left--; if (left <= 0) { clearInterval(iv); bar.remove(); } else label(); }, 1000);
    btn.onclick = function () {
      clearInterval(iv); btn.disabled = true; txt.textContent = '되돌리는 중… 창을 닫지 마세요';
      var q = list.slice(), bad = [];
      function worker() {
        var p = q.shift();
        if (!p) return Promise.resolve();
        return api('aGemGive', { sid: p.id, amount: -n, reason: ('되돌림: ' + reason).slice(0, 60), reqId: rid + '-' + p.id }, true)
          .catch(function () { bad.push(p.name); }).then(worker);
      }
      Promise.all([worker(), worker(), worker()]).then(function () {
        bar.remove(); invalidate('students', 'dash'); refresh();
        if (bad.length) toast('되돌리지 못한 사람: ' + bad.join(', ') + ' · 학생 상세에서 직접 정정해 주세요', true);
        else toast(list.length + '명 되돌렸어요 (보석기록 탭에 "되돌림" 줄이 남아요)');
      });
    };
  }
  /** 현황 맨 위: 입구 비밀번호를 여러 번 틀려 잠긴 학생 (바로 풀기) */
  function lockedBadge(boxEl) {
    api('aStudents', {}, true).then(function (r) {
      S.cache.students = r;
      var list = (r.students || []).filter(function (s) { return s.locked && s.status !== '중지'; });
      clear(boxEl);
      if (!list.length) return;
      boxEl.appendChild(h('div', { class: 'card lock-card' },
        h('div', { class: 'row' }, h('b', null, '🔒 잠긴 학생 ' + list.length + '명'), h('span', { class: 'small muted' }, '입구 비밀번호(생년월일)를 여러 번 틀려 잠시 출석이 막혔어요')),
        h('div', { class: 'seg' }, list.map(function (s) {
          return h('button', { type: 'button', onclick: function (e) {
            var b = e.currentTarget; b.disabled = true;
            api('aStudentAct', { sid: s.id, act: 'unlock' }).then(function () { toast(s.name + ' 잠금 해제'); invalidate('students'); lockedBadge(boxEl); })
              .catch(function (er) { b.disabled = false; toast(errText(er), true); });
          } }, s.name + ' · 즉시 해제');
        }))));
    }).catch(function () { /* 다음 새로고침 때 */ });
  }

  /** 여러 명에게 한 번에 보석 지급·차감 — 서버의 1명 지급(aGemGive)을 3명씩 차례로 부름 (보석기록 탭에 사람마다 한 줄) */
  function bulkGemForm(people, onDone) {
    var amt = h('input', { type: 'number', inputmode: 'numeric', value: '5', style: 'width:120px' });
    var why = h('input', { maxlength: 60, placeholder: '예: 1조 미션 완료' });
    var errBox = h('p', { class: 'err' });
    var prog = h('div', { class: 'bulk-prog', hidden: true }, h('i'));
    var progT = h('p', { class: 'small muted', style: 'margin:6px 0 0' });
    var names = people.map(function (p) { return p.name; });
    var finished = false, batch = null, todo = people, n = 0, sure = false;
    var ok = h('button', { class: 'btn primary', type: 'button', onclick: function () {
      if (finished) { closeModal(); refresh(); return; }
      if (!batch) {   // 처음 누를 때만 값 확인 (실패자 다시 시도 때는 같은 값·같은 요청 ID)
        n = Math.round(Number(amt.value));
        errBox.textContent = '';
        if (!n || Math.abs(n) > 1000) { errBox.textContent = '보석 수를 적어 주세요 (-1000 ~ 1000). 빼려면 -5처럼 적어요.'; return; }
        if (!why.value.trim()) { errBox.textContent = '사유를 적어 주세요.'; return; }
        if (Math.abs(n) >= BIG_GEM && !sure) {   // 큰 수는 한 번 더 확인
          sure = true;
          errBox.textContent = '⚠ 보석 ' + (n > 0 ? '+' : '') + n + '개 맞나요? ' + people.length + '명 모두에게 ' + (n > 0 ? '주는' : '빼는') + ' 큰 수예요. 맞으면 한 번 더 눌러 주세요.';
          ok.textContent = '네, ' + people.length + '명에게 ' + (n > 0 ? '+' : '') + n + ' 기록';
          return;
        }
        batch = newReqId();
      }
      errBox.textContent = '';
      ok.disabled = true; amt.disabled = true; why.disabled = true;
      prog.hidden = false;
      var reason = why.value.trim(), q = todo.slice(), done = 0, failed = [], total = todo.length;
      function step() {
        prog.firstChild.style.width = (done / total * 100).toFixed(0) + '%';
        progT.textContent = done + ' / ' + total + '명 기록함' + (failed.length ? ' · 실패 ' + failed.length + '명' : '') + ' · 창을 닫지 마세요';
      }
      step();
      function worker() {
        var p = q.shift();
        if (!p) return Promise.resolve();
        // 같은 묶음·같은 사람 = 같은 요청 ID → 응답이 끊겨 다시 보내도 서버가 한 번만 기록
        return api('aGemGive', { sid: p.id, amount: n, reason: reason, reqId: batch + '-' + p.id }, true)
          .then(function () { okList.push(p); })
          .catch(function (e) { failed.push({ p: p, why: errText(e) }); })
          .then(function () { done++; step(); return worker(); });
      }
      Promise.all([worker(), worker(), worker()]).then(function () {
        invalidate('students', 'dash');
        if (!failed.length) {
          if (onDone) onDone(); closeModal(); refresh();
          undoBar(okList, n, reason);
          return;
        }
        todo = failed.map(function (x) { return x.p; });
        progT.textContent = (total - failed.length) + '명 기록, ' + failed.length + '명 실패: ' + failed.map(function (x) { return x.p.name + '(' + x.why + ')'; }).join(', ');
        if (onDone) onDone();
        ok.textContent = '실패한 ' + failed.length + '명 다시 시도'; ok.disabled = false;
        if (!closeBtn.parentNode) ok.parentNode.insertBefore(closeBtn, ok);
      });
    } }, people.length + '명에게 기록하기');
    var okList = [];
    var closeBtn = h('button', { class: 'btn', type: 'button', onclick: function () {
      closeModal(); refresh();
      if (okList.length) undoBar(okList, n, why.value.trim());
    } }, '닫기');
    openModal('💎 한 번에 보석 지급·차감 · ' + people.length + '명', [h('div', null,
      h('p', { class: 'small', style: 'margin:0 0 8px' }, h('b', null, names.slice(0, 12).join(', ') + (names.length > 12 ? ' 외 ' + (names.length - 12) + '명' : ''))),
      h('p', { class: 'small muted' }, '고른 사람 모두에게 같은 수만큼 주거나 빼요. 시트 "보석기록" 탭에 사람마다 한 줄씩 남아요. 한 사람에 1~2초 걸려요.'),
      h('label', { class: 'field' }, h('span', null, '보석 수 (빼려면 -)'), amt),
      h('label', { class: 'field' }, h('span', null, '사유'), why), errBox, prog, progT), h('div', { class: 'modal-foot' }, ok)]);
  }

  /** 보석 지급·차감 (예: 미션 완료 +5, 잘못 지급 -5) */
  function gemForm(s) {
    var amt = h('input', { type: 'number', inputmode: 'numeric', value: '5', style: 'width:120px' });
    var why = h('input', { maxlength: 60, placeholder: '예: 미션 완료, 발표, 잘못 지급 정정' });
    var errBox = h('p', { class: 'err' });
    var rid = null, last = '';
    var ok = h('button', { class: 'btn primary', type: 'button', onclick: function () {
      var n = Math.round(Number(amt.value));
      errBox.textContent = '';
      if (!n) { errBox.textContent = '보석 수를 적어 주세요. 빼려면 -5처럼 적어요.'; return; }
      if (!why.value.trim()) { errBox.textContent = '사유를 적어 주세요.'; return; }
      // 같은 값으로 다시 누르면(응답 끊김 후 재시도) 같은 요청 ID → 서버가 두 번 기록하지 않음
      var sig = n + '|' + why.value.trim();
      if (!rid || sig !== last) { rid = newReqId() + '-' + s.id; last = sig; }
      ok.disabled = true;
      api('aGemGive', { sid: s.id, amount: n, reason: why.value.trim(), reqId: rid }).then(function (r) {
        toast(s.name + ' 💎 ' + (n > 0 ? '+' : '') + n + ' (지금 ' + r.gems + ')'); invalidate('students'); closeModal(); refresh();
      }).catch(function (e) { errBox.textContent = errText(e); ok.disabled = false; });
    } }, '기록하기');
    openModal('💎 보석 지급·차감 · ' + s.name, [h('div', null,
      h('p', { class: 'small muted' }, '지금 ' + s.gems + '개. 출석 보석은 자동으로 들어가요. 미션·칭찬 보석이나 정정할 때 쓰세요. 기록은 시트 "보석기록" 탭에 남아요.'),
      h('label', { class: 'field' }, h('span', null, '보석 수 (빼려면 -)'), amt),
      h('label', { class: 'field' }, h('span', null, '사유'), why), errBox), h('div', { class: 'modal-foot' }, ok)]);
  }

  /** 지난 날짜 출석 넣기 (출석 보석은 기본만) */
  function attendAddForm(s) {
    var d = h('input', { type: 'date', value: todayKey(), max: todayKey() });
    var errBox = h('p', { class: 'err' });
    var ok = h('button', { class: 'btn primary', type: 'button', onclick: function () {
      ok.disabled = true; errBox.textContent = '';
      api('aAttendAdd', { sid: s.id, date: d.value }).then(function (r) {
        toast(kDate(r.date) + ' 출석 넣음 · 💎+' + r.points); invalidate('students', 'dash'); closeModal(); refresh();
      }).catch(function (e) { errBox.textContent = errText(e); ok.disabled = false; });
    } }, '넣기');
    openModal('지난 출석 넣기 · ' + s.name, [h('div', null,
      h('p', { class: 'small muted' }, '입구에서 깜빡하고 못 찍은 날을 넣어요. 출석 보석(일찍 온 보너스 없이)이 같이 들어가요. 시트 "출석" 탭에 기록돼요.'),
      h('label', { class: 'field' }, h('span', null, '날짜'), d), errBox), h('div', { class: 'modal-foot' }, ok)]);
  }

  /** 가진 물건·입은 모습 고치기 (보석은 그대로) */
  function ownForm(s) {
    var C5 = A.C5;
    var own = JSON.parse(JSON.stringify(s.own || { c: [], f: [], p: [], s: [] }));
    own.s = own.s.filter(function (x) { return x !== 'lv0'; });
    own.po = own.po || [];
    var look = Object.assign({}, A.lookOf(s));
    delete look.bday;
    var preview = h('div', { class: 'ava-svg', style: 'width:130px;margin:0 auto' });
    var GROUPS = [
      { k: 'c', kind: 'color', t: '모자 색', ids: Object.keys(C5.colors).filter(function (x) { return x !== '00_plain'; }), name: A.colorName },
      { k: 'f', kind: 'face', t: '표정', ids: C5.faces.filter(function (x) { return x !== 'BASIC'; }), name: function (x) { return x; } },
      { k: 'p', kind: 'prop', t: '손 소품', ids: Object.keys(C5.props), name: A.propName },
      { k: 's', kind: 'stage', t: '단계', ids: ['lv1', 'lv2', 'lv3'], name: A.stageName },
      { k: 'po', kind: 'pose', t: '뽐내기 포즈', ids: A.SHOW_POSES, name: A.poseName }
    ];
    var box = h('div');
    function fix() {
      if (own.s.indexOf('lv3') >= 0 && own.s.indexOf('lv2') < 0) own.s.push('lv2');
      if (own.s.indexOf('lv2') >= 0 && own.s.indexOf('lv1') < 0) own.s.push('lv1');
      if (own.p.length && own.s.indexOf('lv1') < 0) own.s.push('lv1');
      if (look.color !== '00_plain' && own.c.indexOf(look.color) < 0) look.color = '00_plain';
      if (look.face !== 'BASIC' && own.f.indexOf(look.face) < 0) look.face = 'BASIC';
      if (look.prop && own.p.indexOf(look.prop) < 0) look.prop = own.p[0] || '';
      if (look.stage !== 'lv0' && own.s.indexOf(look.stage) < 0) look.stage = 'lv0';
      if (look.pose && own.po.indexOf(look.pose) < 0) look.pose = '';
      if (look.stage === 'lv0') look.prop = '';
    }
    function draw() {
      fix();
      preview.innerHTML = A.svg({ look: look }, { res: 260, pose: look.pose || 'idle' });
      clear(box);
      GROUPS.forEach(function (g) {
        box.appendChild(h('div', { class: 'small', style: 'font-weight:800;margin:12px 0 6px' }, g.t + ' (' + own[g.k].length + '/' + g.ids.length + ')'));
        box.appendChild(h('div', { class: 'seg' }, g.ids.map(function (id) {
          var on = own[g.k].indexOf(id) >= 0;
          var wear = look[g.kind] === id;
          return h('button', { type: 'button', class: 'chip' + (wear ? ' warn' : on ? ' ok' : ' gray'), style: 'height:32px;cursor:pointer', title: on ? '한 번 더 누르면 입기 / 입은 것을 누르면 빼기' : '누르면 가진 것으로',
            onclick: function () {
              if (!on) own[g.k].push(id);
              else if (!wear) look[g.kind] = id;
              else if (g.kind === 'pose') { look.pose = ''; own.po = own.po.filter(function (x) { return x !== id; }); }
              else { own[g.k] = own[g.k].filter(function (x) { return x !== id; }); }
              draw();
            } }, (wear ? '👕 ' : on ? '✓ ' : '') + g.name(id));
        })));
      });
    }
    var errBox = h('p', { class: 'err' });
    var ok = h('button', { class: 'btn primary', type: 'button', onclick: function () {
      ok.disabled = true;
      api('aOwnSave', { sid: s.id, own: own, look: look }).then(function () { toast('저장했어요 (모니터에 곧 반영)'); invalidate('students'); closeModal(); refresh(); })
        .catch(function (e) { errBox.textContent = errText(e); ok.disabled = false; });
    } }, '저장');
    draw();
    openModal('🎒 물건·모습 관리 · ' + s.name, [h('div', null,
      preview,
      h('p', { class: 'small muted', style: 'text-align:center' }, '회색 = 없음 → 누르면 가진 것(✓) → 한 번 더 누르면 입기(👕) → 입은 것을 누르면 뺏기. 보석은 안 움직여요.'),
      box, errBox), h('div', { class: 'modal-foot' }, ok)]);
  }

  /** 수강생 추가·수정 (캐릭터 모습은 학생이 입구 태블릿 상점에서 꾸밈) */
  function studentForm(s) {
    var isNew = !s;
    var v = s ? { id: s.id, name: s.name, birth: s.birth, classId: s.classId, mbti: s.realMbti || '', enn: s.realEnn || '', status: s.status, nick: s.nickRaw || '' }
      : { name: '', birth: '', classId: (S.classes[0] || {}).id || '', mbti: '', enn: '', status: '활성', nick: '' };
    var preview = h('div', { class: 'ava-svg', style: 'width:130px;margin:0 auto' });
    var desc = h('p', { class: 'small muted', style: 'text-align:center;margin:4px 0 12px' });
    function paint() {
      var av = { look: s ? s.look : A.STARTER };
      preview.innerHTML = A.svg(av, { res: 300 });
      desc.textContent = isNew ? '처음엔 모두 개강 스타터 모습이에요. 출석 보석으로 입구 태블릿 상점에서 직접 꾸며요.' : A.describe(av) + ' (모습은 상점에서 바뀌어요)';
    }
    // MBTI: 네 글자를 하나씩 고르기
    var mb = (v.mbti || '____').split('');
    var mbBox = h('div', { class: 'mbti-pick' });
    [['E', 'I'], ['S', 'N'], ['T', 'F'], ['J', 'P']].forEach(function (pair, i) {
      mbBox.appendChild(segOf(pair.map(function (x) { return [x, x]; }), mb[i], function (x) { mb[i] = x; v.mbti = mb.join(''); paint(); }));
    });
    var ennMain = v.enn ? v.enn.charAt(0) : '';
    var ennWing = (v.enn.match(/w(\d)/) || [])[1] || '';
    var wingBox = h('div');
    function drawWing() {
      clear(wingBox);
      if (!ennMain) return;
      var n = Number(ennMain);
      var w1 = n === 1 ? 9 : n - 1, w2 = n === 9 ? 1 : n + 1;
      wingBox.appendChild(h('div', { class: 'field' }, h('span', null, '날개 (모르면 없음)'), segOf([['', '없음'], [String(w1), ennMain + 'w' + w1], [String(w2), ennMain + 'w' + w2]], ennWing, function (x) { ennWing = x; syncEnn(); })));
    }
    function syncEnn() { v.enn = ennMain ? ennMain + (ennWing ? 'w' + ennWing : '') : ''; paint(); }
    // 같은 반 같은 별명 경고 (막지는 않음 · 랭킹에는 '하늘빛(김*)'처럼 성을 붙여 구분)
    var nickWarn = h('small', { class: 'nick-warn', style: 'display:block;color:var(--danger);font-weight:700;margin-top:4px' });
    function nickCheck() {
      var n = String(v.nick || '').trim(), list = (S.cache.students && S.cache.students.students) || [];
      var same = n ? list.filter(function (x) { return x.id !== v.id && x.classId === v.classId && String(x.nickRaw || '').trim() === n; }) : [];
      nickWarn.textContent = same.length ? '같은 반에 별명 "' + n + '"이(가) 이미 있어요 (' + same.map(function (x) { return x.name; }).join(', ') + ') · 다른 별명을 권해요. 그대로 두면 랭킹에 "' + n + '(' + v.name.charAt(0) + '*)"처럼 나와요' : '';
    }
    nickCheck();
    var errBox = h('p', { class: 'err' });
    var save = h('button', { class: 'btn primary', type: 'button', onclick: function () {
      errBox.textContent = '';
      if (!/^[가-힣A-Za-z0-9]{2,10}$/.test(v.name.replace(/\s/g, ''))) { errBox.textContent = '이름은 띄어쓰기 없이 2~10자로 적어 주세요.'; return; }
      if (!/^\d{6}$/.test(v.birth)) { errBox.textContent = '생년월일 6자리를 적어 주세요. (예: 990126)'; return; }
      if (v.mbti && !/^[EI][SN][TF][JP]$/.test(v.mbti)) { errBox.textContent = 'MBTI 네 글자를 모두 골라 주세요. (모르면 "MBTI 지우기")'; return; }
      save.disabled = true;
      api('aStudentSave', { student: v }).then(function (r) {
        invalidate('students', 'dash');
        toast(isNew ? v.name + ' 님 추가 · 아이디 ' + v.name + ' / 비밀번호 ' + v.birth : '저장했어요'); closeModal(); refresh();
      }).catch(function (e) { errBox.textContent = errText(e); save.disabled = false; });
    } }, isNew ? '추가하기' : '저장');
    openModal(isNew ? '수강생 추가' : s.name + ' 수정', [h('div', null,
      preview, desc,
      h('div', { class: 'grid2' },
        h('label', { class: 'field' }, h('span', null, '이름'), h('input', { value: v.name, maxlength: 10, oninput: function (e) { v.name = e.target.value.replace(/\s/g, ''); paint(); } })),
        h('label', { class: 'field' }, h('span', null, '생년월일 6자리 (비밀번호)'), h('input', { value: v.birth, inputmode: 'numeric', maxlength: 6, placeholder: '990126', oninput: function (e) { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6); v.birth = e.target.value; paint(); } }))),
      h('label', { class: 'field' }, h('span', null, '반'), h('select', { onchange: function (e) { v.classId = e.target.value; nickCheck(); } }, S.classes.map(function (k) { return h('option', { value: k.id, selected: k.id === v.classId }, k.name + ' (' + k.daysText + ')'); }))),
      h('label', { class: 'field' }, h('span', null, '별명 (교육장 모니터·랭킹에 이름 대신 · 비우면 가운데를 가린 이름)'), h('input', { value: v.nick, maxlength: 12, placeholder: '예: 반짝별', oninput: function (e) { v.nick = e.target.value; nickCheck(); } }), nickWarn),
      h('p', { class: 'small muted', style: 'margin:14px 0 4px' }, 'MBTI·애니어그램은 상담·참고용 기록이에요. 캐릭터 모습과는 관계없어요.'),
      h('div', { class: 'field' }, h('span', null, 'MBTI (참고)'), mbBox, h('button', { type: 'button', class: 'btn sm', style: 'margin-top:6px', onclick: function () { mb = '____'.split(''); v.mbti = ''; Array.prototype.forEach.call(mbBox.querySelectorAll('button'), function (b) { b.classList.remove('on'); }); paint(); } }, 'MBTI 지우기')),
      h('div', { class: 'field' }, h('span', null, '애니어그램 (참고)'), segOf([['', '모름']].concat([1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (n) { return [String(n), n + ' ' + ENN_NAME[n]]; })), ennMain, function (x) { ennMain = x; ennWing = ''; drawWing(); syncEnn(); })),
      wingBox,
      !isNew ? h('div', { class: 'field' }, h('span', null, '상태'), segOf([['활성', '활성'], ['중지', '중지']], v.status, function (x) { v.status = x; })) : null,
      h('p', { class: 'small muted' }, '입구 태블릿 아이디 = 이름, 비밀번호 = 생년월일 6자리'),
      errBox), h('div', { class: 'modal-foot' }, save)]);
    drawWing();
    paint();
  }
  function hashSeed(t) {
    var x = 2166136261;
    for (var i = 0; i < t.length; i++) { x ^= t.charCodeAt(i); x = Math.imul(x, 16777619); }
    return (x >>> 0) % 1000000;
  }

  function segOf(opts, cur, onPick) {
    var box = h('div', { class: 'seg' });
    opts.forEach(function (o) {
      var b = h('button', { type: 'button', class: o[0] === cur ? 'on' : '', onclick: function () {
        Array.prototype.forEach.call(box.children, function (x) { x.classList.remove('on'); });
        b.classList.add('on');
        onPick(o[0]);
      } }, o[1]);
      box.appendChild(b);
    });
    return box;
  }

  // ───────────────────────────── 주간 테마 ─────────────────────────────
  function renderThemes(c) {
    var box = h('div');
    add(c, [
      h('div', { class: 'toolbar' }, h('div', { class: 'h1', style: 'margin:0;flex:1' }, '주간 테마'), h('button', { class: 'btn primary', onclick: function () { themeForm(null); } }, '+ 테마 추가')),
      h('p', { class: 'small muted', style: 'margin:0 2px 12px' }, '시작일부터 다음 테마 전까지 교육장 모니터의 방이 바뀌어요. 아무것도 없으면 "보석 공방"이에요.'),
      box]);
    load('themes', 'aThemes', {}, function (r) {
      if (!r.themes.length) { box.appendChild(h('div', { class: 'card empty-box' }, '아직 정한 테마가 없어요. 지금은 기본 방 "보석 공방"이 보여요.')); return; }
      var current = {};
      r.themes.forEach(function (t) {
        if (t.start > r.today) return;
        var key = t.classes.length ? t.classes.join(',') : '*';
        if (!current[key]) current[key] = t.row;
      });
      box.appendChild(h('div', { class: 'list cols' }, r.themes.map(function (t) {
        var now = Object.keys(current).some(function (k) { return current[k] === t.row; });
        return h('button', { class: 'item theme-item', type: 'button', onclick: function () { themeForm(t); } },
          h('div', { class: 'room-thumb', html: window.PMRooms.svg(t.theme) }),
          h('div', { class: 'main' },
            h('div', { class: 't' }, t.title || t.theme),
            h('div', { class: 's' }, kDate(t.start) + '부터 · ' + t.theme + ' · ' + (t.classes.length ? t.classes.map(className).join(', ') : '전체 반')),
            t.phrase ? h('div', { class: 's' }, t.phrase) : null),
          now ? chip('지금', 'ok') : t.start > r.today ? chip('예정', 'warn') : chip('지난', 'gray'));
      })));
    }, box);
  }

  function themeForm(t) {
    var isNew = !t;
    var v = t ? { row: t.row, start: t.start, theme: t.theme, title: t.title, phrase: t.phrase, classes: t.classes.slice() }
      : { start: nextMonday(), theme: S.themes[0], title: '', phrase: '', classes: isOwner() ? [] : S.me.classes.slice(0, 1) };
    var thumb = h('div', { class: 'room-thumb big', html: window.PMRooms.svg(v.theme) });
    var clsBox = h('div', { class: 'seg' });
    function drawCls() {
      clear(clsBox);
      if (isOwner()) clsBox.appendChild(h('button', { type: 'button', class: v.classes.length ? '' : 'on', onclick: function () { v.classes = []; drawCls(); } }, '전체 반'));
      S.classes.forEach(function (k) {
        var on = v.classes.indexOf(k.id) >= 0;
        clsBox.appendChild(h('button', { type: 'button', class: on ? 'on' : '', onclick: function () { v.classes = on ? v.classes.filter(function (x) { return x !== k.id; }) : v.classes.concat(k.id); drawCls(); } }, k.name));
      });
    }
    drawCls();
    var errBox = h('p', { class: 'err' });
    var save = h('button', { class: 'btn primary', onclick: function () {
      if (!v.start) { errBox.textContent = '시작일을 골라 주세요.'; return; }
      if (!isOwner() && !v.classes.length) { errBox.textContent = '대상 반을 골라 주세요.'; return; }
      save.disabled = true;
      api('aThemeSave', { theme: v }).then(function () { toast('저장했어요'); invalidate('themes', 'dash'); closeModal(); refresh(); })
        .catch(function (e) { errBox.textContent = errText(e); save.disabled = false; });
    } }, isNew ? '추가하기' : '저장');
    openModal(isNew ? '테마 추가' : '테마 수정', [h('div', null,
      thumb,
      h('div', { class: 'field', style: 'margin-top:12px' }, h('span', null, '방'), segOf(S.themes.map(function (x) { return [x, x]; }), v.theme, function (x) { v.theme = x; thumb.innerHTML = window.PMRooms.svg(x); })),
      h('label', { class: 'field' }, h('span', null, '시작일 (보통 그 주 월요일)'), h('input', { type: 'date', value: v.start, oninput: function (e) { v.start = e.target.value; } })),
      h('label', { class: 'field' }, h('span', null, '제목 (모니터 위쪽에 크게)'), h('input', { maxlength: 40, value: v.title, placeholder: '예: 1과 · 원석을 찾아서', oninput: function (e) { v.title = e.target.value; } })),
      h('label', { class: 'field' }, h('span', null, '문구 (말씀·한 줄 메시지)'), h('input', { maxlength: 120, value: v.phrase, placeholder: '예: 나를 깎고 다듬어, 빛나는 보석이 되는 곳', oninput: function (e) { v.phrase = e.target.value; } })),
      h('div', { class: 'field' }, h('span', null, '대상 반'), clsBox),
      errBox),
    h('div', { class: 'modal-foot' },
      !isNew ? h('button', { class: 'btn danger', onclick: function () {
        confirmBox('테마 삭제', '"' + (t.title || t.theme) + '" 테마를 지울까요?', '삭제', function () {
          return api('aThemeDelete', { row: t.row }).then(function () { toast('지웠어요'); invalidate('themes', 'dash'); refresh(); });
        });
      } }, '삭제') : null, save)]);
  }
  function nextMonday() {
    var d = new Date(Date.now() + 9 * 3600e3);
    var add = (8 - d.getUTCDay()) % 7 || 7;
    if (d.getUTCDay() === 1) add = 0;
    return new Date(d.getTime() + add * 86400e3).toISOString().slice(0, 10);
  }

  // ───────────────────────────── 미션 · 능력치 · 랭킹 ─────────────────────────────
  var RK = window.PMRank;
  function statLine(s) {
    var st = s.stats || [0, 0, 0, 0, 0], t = RK.tierIdx(st);
    return RK.tierName(t) + ' · ' + RK.STATS.map(function (n, k) { return n + ' ' + st[k]; }).join(' · ');
  }
  function deltaText(d) { return RK.STATS.map(function (n, k) { return d[k] ? n + (d[k] > 0 ? ' +' : ' ') + d[k] : ''; }).filter(Boolean).join(' · '); }
  function todayStart() { var t = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); return new Date(t + 'T00:00:00+09:00').getTime(); }

  function renderMission(c) {
    S.ms = S.ms || { cls: (S.classes[0] || {}).id || '', custom: [0, 0, 0, 0, 0], sel: {}, week: 'now', tvMin: 3, ov: 'brief' };
    var top = h('div'), ovBox = h('div'), rankBox = h('div');
    S.ms.ovBox = ovBox;
    add(c, [
      h('div', { class: 'toolbar' }, h('div', { class: 'h1', style: 'margin:0;flex:1' }, '능력치 · 랭킹')),
      h('p', { class: 'small muted', style: 'margin:0 2px 12px' }, '능력치를 + − 로 정하고 아이들을 체크해 한 번에 줘요. 5가지 능력치가 모두 기준치를 넘으면 단계(원석 3 → 연마 11 → 세공 23 → 광채 38 → 왕관 53)가 무료로 올라가요.'),
      top, h('div', { class: 'h2', style: 'margin-top:22px' }, '📊 능력치 현황'), ovBox, h('div', { class: 'h2', style: 'margin-top:22px' }, '🏆 주간 랭킹'), rankBox]);
    (S.cache.students ? Promise.resolve(S.cache.students) : api('aStudents', {}, true).then(function (r) { S.cache.students = r; return r; }))
      .then(function (r) { if (c.isConnected) { drawMission(top, r.students || []); drawOverview(ovBox, r.students || []); } })
      .catch(function (e) { top.appendChild(h('div', { class: 'empty-box' }, errText(e))); });
    drawRank(rankBox);
  }

  function drawMission(box, students) {
    var M = S.ms;
    clear(box);
    var ovBox = M.ovBox;
    function redrawAll() { drawMission(box, students); if (ovBox) drawOverview(ovBox, students); }
    // 반
    var clsSeg = h('div', { class: 'seg' }, S.classes.map(function (k) {
      return h('button', { type: 'button', class: M.cls === k.id ? 'on' : '', onclick: function () { M.cls = k.id; M.sel = {}; redrawAll(); drawRank(box.parentNode.lastChild); } }, k.name);
    }));
    // 능력치마다 − / + 버튼 (누른 만큼 · 빼기도 가능) — 숫자 칸은 직접 고쳐도 됨
    var sumEl = h('b');
    var rows = RK.STATS.map(function (n, k) {
      var val = h('input', { class: 'ms-val', type: 'number', inputmode: 'numeric', step: 1, min: -20, max: 20, value: M.custom[k] || 0, 'aria-label': n,
        oninput: function () { M.custom[k] = Math.max(-20, Math.min(20, Math.round(Number(val.value) || 0))); paint(); } });
      function bump(dv) { M.custom[k] = Math.max(-20, Math.min(20, (M.custom[k] || 0) + dv)); val.value = M.custom[k]; paint(); }
      var row = h('div', { class: 'ms-step' },
        h('span', { class: 'ms-step-n' }, h('span', { html: RK.statIcon(n, 'ms-ico') }), n),
        h('button', { type: 'button', class: 'ms-btn minus', 'aria-label': n + ' 빼기', onclick: function () { bump(-1); } }, '−'),
        val,
        h('button', { type: 'button', class: 'ms-btn plus', 'aria-label': n + ' 더하기', onclick: function () { bump(1); } }, '+'));
      row._k = k;
      return row;
    });
    // 학생 (오늘 온 사람 먼저)
    var t0 = todayStart();
    var mine = students.filter(function (s) { return s.classId === M.cls && s.status === '활성'; })
      .map(function (s) { return { s: s, today: (s.last || 0) >= t0 }; })
      .sort(function (a, b) { return (b.today - a.today) || a.s.name.localeCompare(b.s.name, 'ko'); });
    var countEl = h('b');
    var goBtn = h('button', { class: 'btn primary', type: 'button' });
    function has() { return M.custom.some(function (v) { return v; }); }
    function sync() {
      var n = Object.keys(M.sel).filter(function (k) { return M.sel[k]; }).length;
      countEl.textContent = n + '명';
      goBtn.disabled = !n || !has();
      goBtn.textContent = !has() ? '위에서 + − 로 능력치를 정해 주세요' : !n ? '받을 아이를 골라 주세요' : n + '명에게 ' + deltaText(M.custom) + ' 주기';
    }
    function paint() {
      rows.forEach(function (r) { var v = M.custom[r._k] || 0; r.classList.toggle('pos', v > 0); r.classList.toggle('neg', v < 0); });
      sumEl.textContent = deltaText(M.custom) || '아직 0이에요';
      sync();
    }
    var grid = h('div', { class: 'ms-kids' }, mine.map(function (x) {
      var s = x.s, st = s.stats || [0, 0, 0, 0, 0], t = RK.tierIdx(st);
      var b = h('button', { type: 'button', class: 'ms-kid' + (M.sel[s.id] ? ' on' : '') + (x.today ? ' today' : ''), onclick: function () { M.sel[s.id] = !M.sel[s.id]; b.classList.toggle('on', !!M.sel[s.id]); sync(); } },
        h('b', null, s.name), h('small', null, RK.tierName(t) + (x.today ? ' · 오늘 출석' : '')),
        h('i', { class: 'ms-mini' }, st.map(function (v) { return h('span', { style: 'height:' + Math.min(100, Math.round(v / Math.max(3, RK.TIERS[Math.min(5, t + 1)][2]) * 100)) + '%' }); })));
      return b;
    }));
    function pick(fn) { M.sel = {}; mine.forEach(function (x) { if (fn(x)) M.sel[x.s.id] = true; }); drawMission(box, students); }
    goBtn.onclick = function () {
      var ids = Object.keys(M.sel).filter(function (k) { return M.sel[k]; });
      var dd = M.custom.slice();
      if (!has()) return;
      var names = ids.map(function (id) { var s = students.find(function (x) { return x.id === id; }); return s ? s.name : id; });
      confirmBox('능력치 주기', names.length + '명(' + names.slice(0, 3).join(', ') + (names.length > 3 ? ' 외 ' + (names.length - 3) + '명' : '') + ')에게 ' + deltaText(dd) + ' 를 기록해요.', '주기', function () {
        var rid = newReqId();
        return api('aStatGive', { sids: ids, reqId: rid, d: dd, reason: '능력치 직접 지급' }).then(function (r) {
          ids.forEach(function (id) { var s = students.find(function (x) { return x.id === id; }); if (s) { s.stats = (s.stats || [0, 0, 0, 0, 0]).map(function (v, k) { return Math.max(0, v + (dd[k] || 0)); }); } });
          if (r.clamped) toast(r.clamped + '명은 0 아래로 내려가지 않게 뺀 만큼만 기록했어요');
          var up = (r.tiers || []).filter(function (x) { var s = students.find(function (y) { return y.id === x.id; }); return s && x.tier > RK.tierIdx((s.stats || []).map(function (v, k) { return v - (dd[k] || 0); })); });
          M.sel = {}; M.custom = [0, 0, 0, 0, 0];
          invalidate('rank');
          redrawAll();
          drawRank(box.parentNode.lastChild);
          statUndoBar(rid, ids.length, deltaText(dd), function () { invalidate('students', 'rank'); refresh(); });
          if (up.length) toast('🎉 단계가 올라간 아이 ' + up.length + '명!');
        });
      });
    };
    add(box, [
      h('div', { class: 'card ms-direct' },
        h('div', { class: 'field' }, h('span', null, '반'), clsSeg),
        h('div', { class: 'ms-steps' }, rows),
        h('div', { class: 'row wrap', style: 'gap:8px;align-items:center;margin-top:10px' },
          h('span', { class: 'small' }, '한 명당: ', sumEl),
          h('button', { type: 'button', class: 'btn sm', onclick: function () { M.custom = [0, 0, 0, 0, 0]; drawMission(box, students); } }, '모두 0으로'),
          h('span', { class: 'small muted' }, '− 는 빼기 · 0 아래로는 안 내려가요 · 잘못 줬으면 8초 안에 "되돌리기"'))),
      h('div', { class: 'toolbar', style: 'margin-top:14px' },
        h('div', { class: 'h2', style: 'margin:0;flex:1' }, '받을 아이 ', countEl),
        h('button', { class: 'btn sm', onclick: function () { pick(function (x) { return x.today; }); } }, '오늘 온 아이 전부'),
        h('button', { class: 'btn sm', onclick: function () { pick(function () { return true; }); } }, '전체'),
        h('button', { class: 'btn sm', onclick: function () { pick(function () { return false; }); } }, '해제')),
      mine.length ? grid : h('div', { class: 'card empty-box' }, '이 반에 활성 수강생이 없어요.'),
      h('div', { class: 'ms-go' }, goBtn)]);
    paint();
  }

  /** 📊 능력치 현황 (선택한 반 · 누적): 간략 · 종합 · 능력치별 */
  function drawOverview(box, students) {
    var M = S.ms;
    clear(box);
    var list = students.filter(function (s) { return s.classId === M.cls && s.status === '활성'; }).map(function (s) {
      var st = (s.stats || [0, 0, 0, 0, 0]).slice();
      return { s: s, st: st, sum: st.reduce(function (a, b) { return a + b; }, 0), min: Math.min.apply(null, st), t: RK.tierIdx(st) };
    });
    var seg = h('div', { class: 'seg' }, [['brief', '간략'], ['total', '종합'], ['each', '능력치별']].map(function (o) {
      return h('button', { type: 'button', class: M.ov === o[0] ? 'on' : '', onclick: function () { M.ov = o[0]; drawOverview(box, students); } }, o[1]);
    }));
    var body;
    if (!list.length) body = h('div', { class: 'empty-box' }, '이 반에 활성 수강생이 없어요.');
    else if (M.ov === 'total') {
      // 종합: 한 사람 한 줄 · 5가지 + 합계 + 단계 (합계 많은 순)
      var rows = list.slice().sort(function (a, b) { return b.sum - a.sum || a.s.name.localeCompare(b.s.name, 'ko'); });
      body = h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl ov-tbl' },
        h('thead', null, h('tr', null, h('th', null, '이름'), RK.STATS.map(function (n) { return h('th', { class: 'num' }, h('span', { html: RK.statIcon(n, 'ov-ico') }), n); }), h('th', { class: 'num' }, '합계'), h('th', null, '단계'), h('th', null, '다음 단계까지'))),
        h('tbody', null, rows.map(function (x) {
          var nx = RK.TIERS[x.t + 1];
          var lack = nx ? x.st.map(function (v, k) { return v < nx[2] ? RK.STATS[k] + ' ' + (nx[2] - v) : ''; }).filter(Boolean).join(' · ') : '최고 단계';
          return h('tr', null, h('td', null, h('b', null, x.s.name), x.s.nickRaw ? h('span', { class: 'muted small' }, ' ' + x.s.nickRaw) : null),
            x.st.map(function (v) { return h('td', { class: 'num' + (v === x.min && nx && v < nx[2] ? ' ov-low' : '') }, v); }),
            h('td', { class: 'num' }, h('b', null, x.sum)), h('td', null, RK.tierName(x.t)), h('td', { class: 'small muted' }, lack));
        }))));
    } else if (M.ov === 'each') {
      // 능력치별: 반 합계 · 평균 · 가장 많은/적은 아이 · 전원 순서
      body = h('div', { class: 'ov-each' }, RK.STATS.map(function (n, k) {
        var sorted = list.slice().sort(function (a, b) { return b.st[k] - a.st[k] || a.s.name.localeCompare(b.s.name, 'ko'); });
        var tot = list.reduce(function (a, x) { return a + x.st[k]; }, 0);
        var max = Math.max(1, sorted[0].st[k]);
        return h('div', { class: 'card ov-card' },
          h('div', { class: 'ov-card-h' }, h('span', { html: RK.statIcon(n, 'ov-ico') }), h('b', null, n), h('span', { class: 'muted small' }, '반 합계 ' + tot + ' · 평균 ' + (tot / list.length).toFixed(1))),
          h('div', { class: 'ov-bars' }, sorted.map(function (x) {
            return h('div', { class: 'ov-bar' }, h('span', { class: 'ov-n' }, x.s.name), h('i', null, h('i', { style: 'width:' + Math.round(x.st[k] / max * 100) + '%' })), h('b', null, x.st[k]));
          })));
      }));
    } else {
      // 간략: 단계별 인원 + 반 전체 능력치 합계 + 아이별 한 줄 (단계 · 최소/합)
      var byTier = RK.TIERS.map(function (t, i) { return { name: t[1], n: list.filter(function (x) { return x.t === i; }).length }; });
      var tot = RK.STATS.map(function (n, k) { return list.reduce(function (a, x) { return a + x.st[k]; }, 0); });
      body = h('div', null,
        h('div', { class: 'ov-chips' }, byTier.map(function (b) { return chip(b.name + ' ' + b.n + '명', b.n ? 'ok' : 'gray'); })),
        h('div', { class: 'ov-chips' }, RK.STATS.map(function (n, k) { return h('span', { class: 'chip' }, h('span', { html: RK.statIcon(n, 'ov-ico') }), ' ' + n + ' 합계 ' + tot[k]); })),
        h('div', { class: 'ov-brief' }, list.slice().sort(function (a, b) { return b.t - a.t || b.sum - a.sum; }).map(function (x) {
          return h('div', { class: 'ov-kid' }, h('b', null, x.s.name), h('small', null, RK.tierName(x.t) + ' · 최소 ' + x.min + ' · 합 ' + x.sum));
        })));
    }
    add(box, h('div', { class: 'card' }, h('div', { class: 'row wrap', style: 'gap:8px;align-items:center;margin-bottom:10px' }, seg,
      h('span', { class: 'small muted' }, (S.classes.filter(function (k) { return k.id === M.cls; })[0] || {}).name + ' · 지금까지 모은 누적 · ' + list.length + '명')), body));
  }

  /** 지급 직후 8초 '방금 지급 되돌리기' (같은 묶음을 반대 수로 기록 · 보너스 보석도) */
  function statUndoBar(batch, n, label, done) {
    var old = $('undo-bar'); if (old) old.remove();
    var left = 8, txt = h('span'), btn = h('button', { class: 'btn sm', type: 'button' }, '방금 지급 되돌리기');
    var bar = h('div', { class: 'undo-bar', id: 'undo-bar', role: 'status' }, txt, btn);
    function label_() { txt.textContent = n + '명에게 ' + label + ' 기록했어요 · ' + left + '초'; }
    label_();
    document.body.appendChild(bar);
    var iv = setInterval(function () { left--; if (left <= 0) { clearInterval(iv); bar.remove(); } else label_(); }, 1000);
    btn.onclick = function () {
      clearInterval(iv); btn.disabled = true; txt.textContent = '되돌리는 중…';
      api('aStatUndo', { batch: batch }).then(function () { bar.remove(); toast('되돌렸어요 (능력치기록 탭에 "되돌림" 줄이 남아요)'); done(); })
        .catch(function (e) { bar.remove(); toast(errText(e), true); });
    };
  }

  function drawRank(box) {
    var M = S.ms;
    clear(box);
    var board = h('div', { class: 'rank-wrap' }, h('div', { class: 'skel' }));
    var wkSeg = h('div', { class: 'seg' });
    var MINS = [[3, '3분'], [10, '10분'], [30, '30분'], [120, '끌 때까지']];
    var minSeg = h('div', { class: 'seg' }, MINS.map(function (o) { return h('button', { type: 'button', class: (M.tvMin || 3) === o[0] ? 'on' : '', onclick: function () { M.tvMin = o[0]; drawRank(box); } }, o[1]); }));
    var tvOn = h('button', { class: 'btn primary', type: 'button' }, '📺 교육장 모니터에 띄우기');
    var tvOff = h('button', { class: 'btn', type: 'button' }, '모니터에서 내리기');
    var bigBtn = h('button', { class: 'btn', type: 'button' }, '🖥 이 화면에서 크게 보기');
    var badge = h('span', { class: 'tv-badge', hidden: true });
    add(box, h('div', { class: 'card' },
      h('div', { class: 'field' }, h('span', null, '기간'), wkSeg),
      board,
      h('div', { class: 'field', style: 'margin-top:12px' }, h('span', null, '모니터에 띄울 시간'), minSeg),
      h('div', { class: 'row wrap', style: 'margin-top:8px;gap:8px;align-items:center' }, tvOn, tvOff, bigBtn, badge),
      h('p', { class: 'small muted', style: 'margin:8px 0 0' }, '교육장 모니터(stage.html)가 켜져 있으면 몇 초 안에 랭킹이 떠요. 첫 달 숨김 중(로고 화면)에도 랭킹은 보여요. 모니터 화면을 안 쓸 때는 "이 화면에서 크게 보기"로 이 기기(노트북·프로젝터)에 전체 화면으로 띄우세요. 이름은 별명으로 나와요.')));
    // 송출 중 배지 (이 관리자 화면에서 띄운 것 기준 · 남은 시간)
    clearInterval(drawRank.iv);
    function tvTick() {
      var left = (M.tvUntil || 0) - Date.now();
      if (!badge.isConnected) { clearInterval(drawRank.iv); return; }
      badge.hidden = left <= 0;
      if (left > 0) badge.textContent = '모니터 송출 중 · 남은 ' + Math.floor(left / 60000) + ':' + ('0' + Math.floor(left % 60000 / 1000)).slice(-2);
    }
    drawRank.iv = setInterval(tvTick, 1000); tvTick();
    var week = M.week;
    api('aRank', { classId: M.cls, week: week === 'now' ? 0 : week }, true).then(function (r0) {
      // 처음엔 '이번 주' → 서버가 알려 준 현재 주차로 다시
      var nowW = r0.rank.nowWeek;
      if (week === 'now') { week = nowW; M.week = nowW; }
      clear(wkSeg);
      var opts = [];
      for (var w = nowW; w >= Math.max(1, nowW - 5); w--) opts.push([w, w + '주차' + (w === nowW ? ' (이번 주)' : '')]);
      opts.push([0, '전체 누적']);
      opts.forEach(function (o) { wkSeg.appendChild(h('button', { type: 'button', class: o[0] === week ? 'on' : '', onclick: function () { M.week = o[0]; drawRank(box); } }, o[1])); });
      return r0.rank.week === week ? r0 : api('aRank', { classId: M.cls, week: week }, true);
    }).then(function (r) {
      board.innerHTML = RK.board(r.rank, { small: true });
      board._rank = r.rank;
    }).catch(function (e) { board.innerHTML = ''; board.appendChild(h('div', { class: 'empty-box' }, errText(e))); });
    tvOn.onclick = function () {
      tvOn.disabled = true;
      var min = M.tvMin || 3;
      api('sLive', { classId: M.cls, op: 'rank', week: M.week === 'now' ? 'now' : M.week, min: min }).then(function () {
        M.tvUntil = Date.now() + min * 60000; tvTick();
        toast('모니터에 랭킹을 보냈어요 · 몇 초 안에 떠요 (' + (min >= 120 ? '"내리기"를 누를 때까지' : min + '분 뒤 자동으로 내려가요') + ')');
      }).catch(function (e) { toast(errText(e), true); }).then(function () { tvOn.disabled = false; });
    };
    tvOff.onclick = function () { api('sLive', { classId: M.cls, op: 'rankEnd' }).then(function () { M.tvUntil = 0; tvTick(); toast('모니터에서 내렸어요'); }).catch(function (e) { toast(errText(e), true); }); };
    bigBtn.onclick = function () {
      if (!board._rank) { toast('랭킹을 불러오는 중이에요', true); return; }
      var x = h('button', { class: 'rank-full-x', type: 'button' }, '✕ 닫기 (Esc)');
      var wrap = h('div', { class: 'rank-full' }, h('div', { class: 'rank-wrap', html: RK.board(board._rank) }), x);
      function close() { document.removeEventListener('keydown', onKey); if (document.fullscreenElement) document.exitFullscreen().catch(function () {}); wrap.remove(); }
      function onKey(e) { if (e.key === 'Escape') close(); }
      x.onclick = close; document.addEventListener('keydown', onKey);
      document.body.appendChild(wrap);
      if (wrap.requestFullscreen) wrap.requestFullscreen().catch(function () { /* 전체 화면이 안 되면 창 안에서만 */ });
      document.addEventListener('fullscreenchange', function f() { if (!document.fullscreenElement && wrap.isConnected) { document.removeEventListener('fullscreenchange', f); close(); } });
    };
  }

  // ───────────────────────────── 설정 ─────────────────────────────
  function renderSettings(c) {
    var owner = isOwner();
    c.appendChild(h('div', { class: 'h1' }, '설정'));
    c.appendChild(h('div', { class: 'card row wrap' },
      h('div', { class: 'ava', style: 'width:44px;height:44px;border-radius:14px;background:var(--yellow);display:grid;place-items:center;font-weight:800' }, S.me.name.slice(0, 1)),
      h('div', { class: 'main', style: 'flex:1' }, h('b', null, S.me.name), h('div', { class: 'small muted' }, S.me.id + ' · ' + S.me.role + (owner ? ' (모든 반)' : ' · ' + S.me.classes.map(className).join(', ')))),
      h('button', { class: 'btn sm', onclick: pwForm }, '비밀번호 변경'),
      h('button', { class: 'btn sm', onclick: function () { api('aLogout').catch(function () { /* 무시 */ }).then(function () { logoutLocal(); showLogin('로그아웃했어요.'); }); } }, '로그아웃')));

    c.appendChild(h('div', { class: 'h2' }, '교육장 화면'));
    c.appendChild(h('div', { class: 'card small' },
      h('p', { style: 'margin:0 0 8px' }, h('b', null, '입구 태블릿'), ' — ', h('a', { href: SITE + 'kiosk.html', target: '_blank', rel: 'noopener' }, SITE + 'kiosk.html')),
      h('p', { style: 'margin:0 0 8px' }, h('b', null, '교육장 모니터'), ' — ', h('a', { href: SITE + 'stage.html', target: '_blank', rel: 'noopener' }, SITE + 'stage.html')),
      h('p', { class: 'muted', style: 'margin:0' }, '두 화면은 기기에서 한 번 로그인하면 30일 유지돼요. 태블릿·모니터에는 "기기" 계정을 따로 만들어 쓰는 걸 권해요. (관리자 화면은 못 열어서 안전해요)')));
    c.appendChild(monitorCard(owner));

    c.appendChild(h('div', { class: 'h2' }, '수업 시간'));
    c.appendChild(scheduleCard(owner));

    var classBox = h('div');
    c.appendChild(h('div', { class: 'toolbar', style: 'margin-top:20px' }, h('div', { class: 'h2', style: 'margin:0;flex:1' }, '반'), owner ? h('button', { class: 'btn sm primary', onclick: function () { classForm(null); } }, '+ 새 반') : null));
    c.appendChild(classBox);
    load('classes', 'aClasses', {}, function (r) {
      if (!r.classes.length) { classBox.appendChild(h('div', { class: 'card empty-box' }, owner ? '반이 없어요. "+ 새 반"으로 만드세요.' : '담당 반이 없어요.')); return; }
      classBox.appendChild(h('div', { class: 'list cols' }, r.classes.map(function (k) {
        return h('button', { class: 'item', type: 'button', onclick: function () { classForm(k); } },
          h('div', { class: 'main' },
            h('div', { class: 't' }, k.name, ' ', h('span', { class: 'muted small' }, k.id)),
            h('div', { class: 's' }, k.daysText + ' ' + slotText(k.slot) + ' · ' + kDate(k.start) + '~' + kDate(k.end) + ' · ' + k.count + '명'),
            h('div', { class: 's' }, '강사: ' + (k.teachers.join(', ') || '없음'))));
      })));
    }, classBox);

    var G = S.gemRule || {}, SH = S.shop || {}, L = S.sheet || {};
    function pr(kind) {
      var list = Object.keys(SH).filter(function (k) { return SH[k].kind === kind; });
      var ps = list.map(function (k) { return SH[k].price; }).filter(function (x, i, a) { return a.indexOf(x) === i; });
      var off = list.filter(function (k) { return !SH[k].sale; }).length;
      return (ps.length === 1 ? ps[0] : ps.length ? Math.min.apply(null, ps) + '~' + Math.max.apply(null, ps) : '-') + (off ? ' (' + off + '개 판매 중지)' : '');
    }
    function sheetLink(name, label) { return L[name] ? h('a', { class: 'btn sm', href: L[name], target: '_blank', rel: 'noopener' }, label || ('시트 ' + name + ' 탭')) : null; }
    c.appendChild(h('div', { class: 'h2' }, '구글 시트 (모든 데이터의 원본)'));
    c.appendChild(h('div', { class: 'card small' },
      !S.sheetReady && owner ? h('div', { style: 'margin-bottom:10px' },
        h('p', { style: 'margin:0 0 8px;font-weight:700;color:var(--danger)' }, '시트가 아직 옛 형식이에요. 한 번 정리하면 수강생·상점·대사 탭이 읽기 쉽게 바뀌어요. (옛 수강생 탭은 백업으로 남음)'),
        h('button', { class: 'btn primary', onclick: function (e) {
          var b = e.currentTarget;
          confirmBox('시트 정리·업데이트', '수강생 탭을 새 형식으로 옮기고(옛 탭은 백업), 상점·대사·사용법 탭을 만들고, 설정 탭의 가격 줄을 상점 탭으로 옮겨요. 데이터는 지우지 않아요.', '정리하기', function () {
            b.disabled = true;
            return api('aSetupSheets', {}).then(function (r) { openModal('시트 정리 완료', h('pre', { class: 'small', style: 'white-space:pre-wrap' }, r.report.join('\n'))); invalidate('students'); return 'keep'; });
          });
        } }, '시트 정리·업데이트')) : null,
      h('div', { class: 'seg', style: 'gap:6px' }, [sheetLink('사용법', '📘 사용법'), sheetLink('수강생', '👤 수강생'), sheetLink('출석', '✅ 출석'), sheetLink('보석기록', '💎 보석기록'), sheetLink('상점', '🛍 상점'), sheetLink('대사', '💬 대사'), sheetLink('설정', '⚙️ 설정')]),
      h('p', { class: 'muted', style: 'margin:8px 0 0' }, '관리자 화면에서 바꾼 것은 시트에 바로 기록되고, 시트에서 고친 것은 1분 안에 화면에 반영돼요.' + (L.url ? '' : ' (시트 바로가기는 총괄 계정에서만 보여요)'))));

    c.appendChild(h('div', { class: 'h2' }, '보석 · 상점'));
    c.appendChild(h('div', { class: 'card small' },
      h('div', { class: 'seg', style: 'margin-bottom:8px' }, [
        chip('출석 💎' + (G.attend != null ? G.attend : 10), 'ok'), chip('1·2·3등 +' + String(G.early || '3,2,1').replace(/,/g, '·'), 'ok'), chip('첫 출석 +' + (G.first != null ? G.first : 10), 'ok'),
        chip('모자 색 ' + pr('color'), 'gray'), chip('표정 ' + pr('face'), 'gray'), chip('손 소품 ' + pr('prop') + ' (첫 소품 = Lv1)', 'gray'),
        chip('Lv2 ' + ((SH.lv2 || {}).price != null ? SH.lv2.price : '-'), 'gray'), chip('Lv3 ' + ((SH.lv3 || {}).price != null ? SH.lv3.price : '-'), 'gray')]),
      h('p', { class: 'muted', style: 'margin:0' }, '출석 보석 숫자는 시트 "설정" 탭, 물건별 가격·판매는 시트 "상점" 탭에서 바꿔요. 미션 보석은 수강생 → 💎 보석 지급.')));

    var T = S.talk;
    c.appendChild(h('div', { class: 'h2' }, '대사 (수강생 · 강사님 · 전도사님)'));
    c.appendChild(h('div', { class: 'card small' },
      T && T.usingSheet ? h('div', { class: 'seg', style: 'margin-bottom:8px' }, Object.keys(T.by).map(function (k) { return chip(k + ' ' + T.by[k], 'gray'); })) : null,
      h('p', { class: 'muted', style: 'margin:0 0 8px' }, T && T.usingSheet
        ? '켜진 대사 ' + T.total + '줄. 시트 "대사" 탭에서 켜기 체크·추가·삭제하면 1분 안에 모니터에 반영돼요.'
        : '아직 시트 "대사" 탭이 없어서 기본 대사를 쓰는 중이에요. 위 "시트 정리·업데이트"를 하면 대사 탭이 생겨요.'),
      sheetLink('대사', '💬 대사 탭 열기')));

    var SPOT = { center: '가운데', left: '왼쪽', right: '오른쪽' };
    c.appendChild(h('div', { class: 'h2' }, '모니터 교실 강사진 (이름 · 호칭)'));
    c.appendChild(h('div', { class: 'card small' },
      h('div', { class: 'seg', style: 'margin-bottom:8px' }, (S.crew || [{ spot: 'center', name: '강사님' }, { spot: 'left', name: '이지희 전도사님' }, { spot: 'right', name: '안소현 전도사님' }]).map(function (x) { return chip(SPOT[x.spot] + ' · ' + x.name, x.spot === 'center' ? 'ok' : 'gray'); })),
      h('p', { class: 'muted', style: 'margin:0 0 8px' }, S.crew
        ? '시트 "강사진" 탭에서 이름·호칭을 고치거나 켜기 체크로 빼면 1분 안에 모니터 이름표가 바뀌어요. 가운데 분은 강사님 대사, 양옆 분은 전도사님 대사를 말해요.'
        : '아직 시트 "강사진" 탭이 없어서 기본 이름을 쓰는 중이에요. 시트 메뉴 "PROJECT ME 관리 → 시트 정리·업데이트"를 하면 탭이 생겨요.'),
      sheetLink('강사진', '🧑‍🏫 강사진 탭 열기')));

    if (owner) {
      var staffBox = h('div');
      c.appendChild(h('div', { class: 'toolbar', style: 'margin-top:20px' }, h('div', { class: 'h2', style: 'margin:0;flex:1' }, '계정 (강사·기기)'), h('button', { class: 'btn sm primary', onclick: function () { staffForm(null); } }, '+ 계정 추가')));
      c.appendChild(staffBox);
      load('staff', 'aStaffList', {}, function (r) {
        staffBox.appendChild(h('div', { class: 'list cols' }, r.staff.map(function (t) {
          return h('button', { class: 'item' + (t.status === '중지' ? ' off' : ''), type: 'button', onclick: function () { staffForm(t); } },
            h('div', { class: 'ava' }, t.role === '기기' ? '🖥' : t.name.slice(0, 1)),
            h('div', { class: 'main' }, h('div', { class: 't' }, t.name, h('span', { class: 'muted small' }, ' ' + t.id)),
              h('div', { class: 's' }, t.role === '총괄' ? '총괄 · 모든 반' : (t.classes.map(className).join(', ') || '담당 반 없음'))),
            t.status === '중지' ? chip('중지', 'gray') : chip(t.role, t.role === '총괄' ? '' : 'gray'));
        })));
      }, staffBox);
    }
    c.appendChild(h('p', { class: 'small muted', style: 'margin-top:20px' }, '관리자 화면에서 바꾼 내용은 모두 시트 "변경기록" 탭에 남아요. 시트에서 직접 고쳐도 돼요.'));
  }

  /** 아침·저녁 수업 시간. 교육장 모니터가 이 시간에 맞춰 카운트다운하고, 시작하면 교실로 이동해요. */
  function slotOf(name) { return (S.schedule || []).find(function (x) { return x.slot === name; }); }
  function slotText(slot) {
    var list = (S.schedule || []).filter(function (x) { return !slot || slot === '둘 다' || x.slot === slot; });
    return list.length ? '(' + list.map(function (x) { return x.slot + ' ' + x.start; }).join(' · ') + ')' : '';
  }
  /** 모니터 공개 (첫 달 적응 기간): 비어 있으면 숨김 · 날짜면 그날부터 · '공개'면 바로 — 시트 설정 탭 '모니터공개일'과 같은 값 */
  function monitorCard(owner) {
    var cur = S.monitorOpen || '';
    var today = todayKey();
    var shown = cur === '공개' || (cur && cur <= today);
    var dateIn = h('input', { type: 'date', value: /^\d{4}-/.test(cur) ? cur : '', disabled: !owner, style: 'max-width:180px' });
    var errBox = h('p', { class: 'err' });
    function save(v, msg) {
      errBox.textContent = '';
      api('aMonitorSave', { open: v }).then(function (r) { S.monitorOpen = r.monitorOpen || ''; toast(msg + ' (모니터는 1분 안에 반영)'); refresh(); })
        .catch(function (e) { errBox.textContent = errText(e); });
    }
    var state = shown ? chip('📺 지금 모니터에 캐릭터가 보여요', 'ok')
      : chip(/^\d{4}-/.test(cur) ? '🔒 ' + kDate(cur) + '부터 공개 (그 전엔 로고만)' : '🔒 숨김 중 (로고 화면만)', 'warn');
    return h('div', { class: 'card small' },
      h('div', { class: 'row wrap', style: 'gap:8px;align-items:center;margin-bottom:8px' }, h('b', null, '모니터 공개 (첫 달 적응 기간)'), state),
      owner ? h('div', { class: 'row wrap', style: 'gap:8px;align-items:center' },
        dateIn,
        h('button', { class: 'btn sm primary', type: 'button', onclick: function () { if (!dateIn.value) { errBox.textContent = '날짜를 골라 주세요.'; return; } save(dateIn.value, kDate(dateIn.value) + '부터 공개해요'); } }, '이 날짜부터 공개'),
        h('button', { class: 'btn sm', type: 'button', onclick: function () { save('공개', '지금 바로 공개했어요'); } }, '지금 바로 공개'),
        h('button', { class: 'btn sm', type: 'button', onclick: function () { save('', '다시 숨겼어요'); } }, '숨기기')) : null,
      errBox,
      h('p', { class: 'muted', style: 'margin:8px 0 0' }, '숨김 중에는 교육장 모니터에 로고만 나오고 누가 왔는지도 보내지 않아요. 단, 능력치·랭킹 탭의 "📺 교육장 모니터에 띄우기"로 연 랭킹과 모니터의 랭킹 전용 화면은 숨김 중에도 보여요.' + (owner ? '' : ' 공개일은 총괄만 바꿀 수 있어요.')));
  }

  function scheduleCard(owner) {
    var am = slotOf('아침') || { start: '10:00', end: '12:00' };
    var pm = slotOf('저녁') || { start: '19:30', end: '21:30' };
    var v = { amS: am.start, amE: am.end, pmS: pm.start, pmE: pm.end };
    var errBox = h('p', { class: 'err' });
    function t(key, label) {
      return h('label', { class: 'field', style: 'margin:0' }, h('span', null, label), h('input', { type: 'time', step: 300, value: v[key], disabled: !owner, oninput: function (e) { v[key] = e.target.value; } }));
    }
    var btn = owner ? h('button', { class: 'btn primary sm', onclick: function () {
      errBox.textContent = '';
      if (!v.amS || !v.amE || v.amS >= v.amE) { errBox.textContent = '아침 수업: 끝나는 시간이 시작보다 뒤여야 해요.'; return; }
      if (!v.pmS || !v.pmE || v.pmS >= v.pmE) { errBox.textContent = '저녁 수업: 끝나는 시간이 시작보다 뒤여야 해요.'; return; }
      btn.disabled = true;
      api('aScheduleSave', { schedule: { morning: v.amS + '~' + v.amE, evening: v.pmS + '~' + v.pmE } }).then(function (r) {
        S.schedule = r.schedule || S.schedule; toast('수업 시간을 저장했어요 (모니터는 1분 안에 반영)'); invalidate('classes'); refresh();
      }).catch(function (e) { errBox.textContent = errText(e); btn.disabled = false; });
    } }, '저장') : null;
    return h('div', { class: 'card small' },
      h('div', { class: 'grid2', style: 'margin-bottom:8px' },
        h('div', null, h('b', null, '☀️ 아침 수업'), h('div', { class: 'row', style: 'gap:8px;margin-top:6px' }, t('amS', '시작'), t('amE', '끝'))),
        h('div', null, h('b', null, '🌙 저녁 수업'), h('div', { class: 'row', style: 'gap:8px;margin-top:6px' }, t('pmS', '시작'), t('pmE', '끝')))),
      errBox,
      h('div', { class: 'row wrap', style: 'justify-content:space-between;gap:8px' },
        h('p', { class: 'muted', style: 'margin:0;flex:1' }, '교육장 모니터 시계 옆에 수업 시작까지 남은 시간이 나와요. 시작 시각이 되면 캐릭터들이 교실로 달려가 자리에 앉아요. 반마다 아침·저녁·둘 다 중 하나를 고르세요 (반 설정).' + (owner ? '' : ' 수업 시간은 총괄만 바꿀 수 있어요.')),
        btn));
  }

  function classForm(k) {
    var isNew = !k;
    var owner = isOwner();
    var v = k ? { id: k.id, name: k.name, start: k.start, end: k.end, days: k.days.slice(), cap: k.cap || '', memo: k.memo || '', slot: k.slot || '둘 다' }
      : { name: '', start: todayKey(), end: '', days: [], cap: '', memo: '', slot: '저녁' };
    var dayBox = h('div', { class: 'seg' });
    function drawDays() {
      clear(dayBox);
      [1, 2, 3, 4, 5, 6, 0].forEach(function (d) {
        var on = v.days.indexOf(d) >= 0;
        dayBox.appendChild(h('button', { type: 'button', class: on ? 'on' : '', onclick: function () { v.days = on ? v.days.filter(function (x) { return x !== d; }) : v.days.concat(d); drawDays(); } }, DOW[d]));
      });
    }
    drawDays();
    var errBox = h('p', { class: 'err' });
    var btn = h('button', { class: 'btn primary', onclick: function () {
      if (!v.name.trim()) { errBox.textContent = '반 이름을 적어 주세요.'; return; }
      if (!v.start || !v.end || v.end < v.start) { errBox.textContent = '기간을 확인해 주세요. (끝나는 날이 시작일보다 뒤)'; return; }
      if (!v.days.length) { errBox.textContent = '수업 요일을 하나 이상 골라 주세요.'; return; }
      btn.disabled = true;
      api('aClassSave', { cls: v }).then(function () {
        toast(isNew ? '반을 만들었어요' : '저장했어요');
        invalidate('classes', 'dash', 'students'); closeModal();
        return api('aMe', {}, true).then(function (r) { S.classes = r.classes; refresh(); });
      }).catch(function (e) { errBox.textContent = errText(e); btn.disabled = false; });
    } }, isNew ? '만들기' : '저장');
    openModal(isNew ? '새 반' : k.name, [h('div', null,
      k ? h('p', { class: 'small muted', style: 'margin:0 0 10px' }, '수강생 ' + k.count + '명 · 강사 ' + (k.teachers.join(', ') || '없음')) : null,
      h('label', { class: 'field' }, h('span', null, '반 이름'), h('input', { maxlength: 30, value: v.name, placeholder: '예: 월수 저녁반', oninput: function (e) { v.name = e.target.value; } })),
      h('div', { class: 'grid2' },
        h('label', { class: 'field' }, h('span', null, '시작일'), h('input', { type: 'date', value: v.start, oninput: function (e) { v.start = e.target.value; } })),
        h('label', { class: 'field' }, h('span', null, '종료일'), h('input', { type: 'date', value: v.end, oninput: function (e) { v.end = e.target.value; } }))),
      h('div', { class: 'field' }, h('span', null, '수업 요일 (여러 개 가능)'), dayBox),
      h('div', { class: 'field' }, h('span', null, '수업 시간대 (모니터 카운트다운·교실 이동)'), segOf([['아침', '☀️ 아침'], ['저녁', '🌙 저녁'], ['둘 다', '둘 다']], v.slot, function (x) { v.slot = x; })),
      h('label', { class: 'field' }, h('span', null, '메모 (관리자만 보여요)'), h('input', { maxlength: 200, value: v.memo, oninput: function (e) { v.memo = e.target.value; } })),
      errBox), (owner || !isNew) ? h('div', { class: 'modal-foot' }, btn) : null]);
  }

  function staffForm(t) {
    var isNew = !t;
    var v = t ? { id: t.id, name: t.name, role: t.role, classes: t.classes.slice(), status: t.status } : { isNew: true, id: '', name: '', role: '강사', classes: [], status: '활성' };
    var clsBox = h('div', { class: 'seg' });
    function drawCls() {
      clear(clsBox);
      S.classes.forEach(function (k) {
        var on = v.classes.indexOf(k.id) >= 0;
        clsBox.appendChild(h('button', { type: 'button', class: on ? 'on' : '', onclick: function () { v.classes = on ? v.classes.filter(function (x) { return x !== k.id; }) : v.classes.concat(k.id); drawCls(); } }, k.name));
      });
    }
    drawCls();
    var errBox = h('p', { class: 'err' });
    function send(resetPw) {
      errBox.textContent = '';
      if (!/^[a-z0-9_]{4,20}$/.test(v.id)) { errBox.textContent = '아이디는 영문 소문자·숫자 4~20자예요.'; return Promise.resolve(); }
      if (!v.name.trim()) { errBox.textContent = '이름을 적어 주세요.'; return Promise.resolve(); }
      return api('aStaffSave', { staff: Object.assign({}, v, { resetPw: !!resetPw }) }).then(function (r) {
        invalidate('staff', 'classes');
        if (r.tempPw) {
          openModal('임시 비밀번호', h('div', null,
            h('p', null, v.role === '기기' ? '입구 태블릿·모니터에서 이 아이디로 로그인하세요.' : v.name + ' 님께 아이디와 함께 알려 주세요. 첫 로그인 뒤 "설정 → 비밀번호 변경"을 안내하세요.'),
            h('dl', { class: 'kv' }, h('dt', null, '아이디'), h('dd', null, v.id)),
            h('div', { class: 'big-code', style: 'font-size:28px;letter-spacing:.06em' }, r.tempPw),
            h('p', { class: 'small muted' }, '이 창을 닫으면 다시 볼 수 없어요.'),
            h('div', { class: 'modal-foot' }, h('button', { class: 'btn primary', onclick: function () { closeModal(); refresh(); } }, '확인'))));
        } else { toast('저장했어요'); closeModal(); refresh(); }
      }).catch(function (e) { errBox.textContent = errText(e); });
    }
    openModal(isNew ? '계정 추가' : t.name, [h('div', null,
      h('div', { class: 'field' }, h('span', null, '종류'), segOf([['강사', '강사 (담당 반 관리)'], ['총괄', '총괄 (모든 반·계정)'], ['기기', '기기 (입구·모니터 전용)']], v.role, function (x) { v.role = x; })),
      h('label', { class: 'field' }, h('span', null, '아이디 (영문·숫자)'), h('input', { value: v.id, disabled: !isNew, autocapitalize: 'off', spellcheck: 'false', placeholder: '예: kim01, kiosk1', oninput: function (e) { e.target.value = e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''); v.id = e.target.value; } })),
      h('label', { class: 'field' }, h('span', null, '이름'), h('input', { value: v.name, maxlength: 20, placeholder: '예: 김강사, 입구 태블릿', oninput: function (e) { v.name = e.target.value; } })),
      h('div', { class: 'field' }, h('span', null, '담당 반 (총괄은 무시돼요)'), clsBox),
      !isNew ? h('div', { class: 'field' }, h('span', null, '상태'), segOf([['활성', '활성'], ['중지', '중지 (로그인 막기)']], v.status, function (x) { v.status = x; })) : null,
      errBox),
    h('div', { class: 'modal-foot' },
      !isNew ? h('button', { class: 'btn', onclick: function () {
        confirmBox('비밀번호 초기화', t.name + ' 계정의 비밀번호를 임시 비밀번호로 바꾸고 모든 기기에서 로그아웃시켜요.', '초기화', function () { return send(true).then(function () { return 'keep'; }); });
      } }, '비밀번호 초기화') : null,
      h('button', { class: 'btn primary', onclick: function (e) { e.target.disabled = true; send(false).then(function () { e.target.disabled = false; }); } }, isNew ? '만들기' : '저장'))]);
  }

  function pwForm() {
    var v = { old: '', next: '', again: '' };
    var errBox = h('p', { class: 'err' });
    var btn = h('button', { class: 'btn primary', onclick: function () {
      if (v.next !== v.again) { errBox.textContent = '새 비밀번호가 서로 달라요.'; return; }
      if (v.next.length < 8 || !/[A-Za-z]/.test(v.next) || !/\d/.test(v.next)) { errBox.textContent = MSG.WEAK_PW; return; }
      btn.disabled = true;
      api('aChangePw', { old: v.old, next: v.next }).then(function () { toast('비밀번호를 바꿨어요'); closeModal(); })
        .catch(function (e) { errBox.textContent = e.code === 'AUTH_FAIL' ? '지금 비밀번호가 맞지 않아요.' : errText(e); btn.disabled = false; });
    } }, '바꾸기');
    function pw(label, key, ac) { return h('label', { class: 'field' }, h('span', null, label), h('input', { type: 'password', autocomplete: ac, oninput: function (e) { v[key] = e.target.value; } })); }
    openModal('비밀번호 변경', [h('div', null, pw('지금 비밀번호', 'old', 'current-password'), pw('새 비밀번호 (영문+숫자 8자 이상)', 'next', 'new-password'), pw('새 비밀번호 한 번 더', 'again', 'new-password'), errBox), h('div', { class: 'modal-foot' }, btn)]);
  }

  // ───────────────────────────── 모달 ─────────────────────────────
  var lastFocus = null;
  function openModal(title, content) {
    lastFocus = lastFocus || document.activeElement;
    // 학생 상세에서 연 하위 창이면 왼쪽 위에 '← 학생 상세로' (× 는 전체 닫기 그대로)
    var back = S.subBack; S.subBack = null;
    var bb = $('modal-back');
    if (!bb) {
      bb = h('button', { id: 'modal-back', class: 'modal-back', type: 'button' }, '← 학생 상세로');
      $('modal-title').parentNode.insertBefore(bb, $('modal-title'));
    }
    bb.hidden = !back;
    bb.onclick = back || null;
    $('modal-title').textContent = title;
    add(clear($('modal-body')), content);
    $('modal').hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function closeModal() {
    $('modal').hidden = true;
    document.body.style.overflow = '';
    if (lastFocus && lastFocus.focus) try { lastFocus.focus(); } catch (e) { /* 무시 */ }
    lastFocus = null;
  }
  /** 되돌리기 어려운 일은 한 번 더 묻습니다. run()이 'keep'을 돌려주면 창을 닫지 않습니다. */
  function confirmBox(title, text, okLabel, run) {
    var errBox = h('p', { class: 'err' });
    var ok = h('button', { class: 'btn dark', onclick: function () {
      ok.disabled = true;
      Promise.resolve(run()).then(function (r) { if (r !== 'keep') closeModal(); })
        .catch(function (e) { errBox.textContent = errText(e); ok.disabled = false; });
    } }, okLabel);
    openModal(title, [h('p', null, text), errBox, h('div', { class: 'modal-foot' }, h('button', { class: 'btn', onclick: closeModal }, '취소'), ok)]);
  }

  // ───────────────────────────── 미리보기 (가짜 서버) ─────────────────────────────
  var M = null;
  function mockDb() {
    if (M) return M;
    var t = todayKey();
    var addD = function (n) { return new Date(new Date(t + 'T00:00:00Z').getTime() + n * 86400e3).toISOString().slice(0, 10); };
    var MB = ['ENFP', 'ISTJ', 'INFJ', 'ESTP', 'INTP', 'ESFJ', 'ISFP', 'ENTJ', 'INFP', 'ESTJ', 'ENTP', 'ISFJ'];
    M = {
      me: { id: 'nowon', name: '최진우', role: '총괄', classes: [] },
      classes: [
        { id: 'C01', name: '월수반', start: addD(-24), end: addD(240), days: [1, 3], daysText: '월·수', cap: 0, memo: '' },
        { id: 'C02', name: '화목반', start: addD(-24), end: addD(240), days: [2, 4], daysText: '화·목', cap: 0, memo: '' }
      ],
      prices: { color: 10, face: 10, prop: 20, lv2: 60, lv3: 120 }, gemRule: { attend: 10, first: 10, early: '3,2,1' },
      schedule: [{ slot: '아침', name: '아침 수업', start: '10:00', end: '12:00' }, { slot: '저녁', name: '저녁 수업', start: '19:30', end: '21:30' }],
      staff: [{ id: 'nowon', name: '최진우', role: '총괄', classes: [], status: '활성' }, { id: 'kim01', name: '김강사', role: '강사', classes: ['C02'], status: '활성' }, { id: 'kiosk1', name: '입구 태블릿', role: '기기', classes: ['C01', 'C02'], status: '활성' }],
      themes: [{ row: 2, start: addD(-6), theme: '원석 광산', title: '1과 · 원석을 찾아서', phrase: '숨어 있던 나를 발견하는 시간', classes: [] }, { row: 3, start: addD(1), theme: '보석 공방', title: '2과 · 불 속의 보석', phrase: '연단을 지나 단단해지는 나', classes: [] }],
      students: ['김하나', '이서준', '박지우', '최민서', '정하윤', '강도윤', '조서연', '윤지호', '장예준', '임수아', '한유진', '오시우'].map(function (n, i) {
        var COL = ['01_garnet', '05_emerald', '09_sapphire', '11_topaz', '02_amethyst', '12_turquoise'];
        var lv = ['lv0', 'lv1', 'lv2', 'lv3', 'lv1', 'lv0'][i % 6];
        var look = { stage: lv, color: i % 3 ? COL[i % 6] : '00_plain', face: i % 4 ? MB[i] : 'BASIC', prop: lv === 'lv0' ? '' : ['e1_journal', 'e5_loupe', 'e7_gem', 'e9_sprout'][i % 4] };
        var own = { c: look.color === '00_plain' ? [] : [look.color], f: look.face === 'BASIC' ? [] : [look.face], p: look.prop ? [look.prop] : [], s: ['lv0', 'lv1', 'lv2', 'lv3'].slice(0, Number(lv.charAt(2)) + 1) };
        var gems = 12 + (i * 23) % 90;
        return { id: 'S' + ('00' + (i + 1)).slice(-3), nickRaw: i % 3 === 1 ? '' : ['반짝별', '꼬마곰', '하늘빛', '민트초코', '햇살이', '구름빵'][i % 6], name: n, birth: String(990000 + ((i % 12) + 1) * 100 + 10 + i).slice(-6), realMbti: i === 4 ? '' : MB[i], realEnn: i === 4 ? '' : String((i % 9) + 1), look: look, own: own, gems: gems, earned: gems + 40, spent: 40, status: i === 9 ? '중지' : '활성', classId: i % 2 ? 'C02' : 'C01', locked: i === 5, days: 3 + i % 5, last: Date.now() - i * 3600e3 };
      }),
      arrived: ['S003', 'S001', 'S007']
    };
    // 미리보기 능력치 기록 (반 시작 = 24일 전 → 4주차)
    M.statLog = [];
    M.students.forEach(function (st, i) {
      var many = [0, 3, 5, 8, 12, 2][i % 6];
      for (var k = 0; k < many * 2; k++) {
        var m = RK.MISSIONS[(i + k) % RK.MISSIONS.length];
        M.statLog.push({ id: st.id, date: addD(-24 + Math.min(24, Math.floor(k * 24 / Math.max(1, many * 2)) + (i % 3))), d: m.d.slice(), batch: 'seed' });
      }
    });
    M.syncStats = function () {
      var tot = RK.totals(M.statLog);
      M.students.forEach(function (st) {
        st.stats = tot[st.id] || [0, 0, 0, 0, 0];
        var t = RK.tierIdx(st.stats);
        st.look.stage = 'lv' + t; if (!t) st.look.prop = ''; else if (!st.look.prop) st.look.prop = 'e7_gem';
        st.nick = RK.display({ name: st.name, nick: st.nickRaw });
      });
    };
    M.syncStats();
    return M;
  }
  function mockShop() {
    var o = {};
    Object.keys(A.C5.colors).forEach(function (k) { if (k !== '00_plain') o[k] = { kind: 'color', price: 10, sale: true }; });
    A.C5.faces.forEach(function (k) { if (k !== 'BASIC') o[k] = { kind: 'face', price: 10, sale: true }; });
    Object.keys(A.C5.props).forEach(function (k) { o[k] = { kind: 'prop', price: 20, sale: true }; });
    o.lv1 = { kind: 'stage', price: 0, sale: true }; o.lv2 = { kind: 'stage', price: 60, sale: true }; o.lv3 = { kind: 'stage', price: 120, sale: true };
    return o;
  }
  function mockApi(b) {
    var D = mockDb();
    var r = { ok: true };
    var a = b.action;
    var t = todayKey();
    if (a === 'aLogin') { r.token = 'mock'; r.me = D.me; }
    else if (a === 'aMe') Object.assign(r, { me: D.me, classes: D.classes, themes: ['보석 공방', '원석 광산', '연마실', '빛의 전시실'], shop: mockShop(), gemRule: D.gemRule, schedule: D.schedule, monitorOpen: D.monitorOpen || '', talk: { total: 306, usingSheet: true, by: { '수강생 · 혼잣말': 163, '수강생 · 두명대화': 53, '강사님 · 강의': 15 } }, sheet: { url: '#', '수강생': '#', '대사': '#', '상점': '#', '출석': '#', '보석기록': '#', '사용법': '#', '설정': '#' }, sheetReady: true });
    else if (a === 'aMonitorSave') { D.monitorOpen = b.open || ''; r.monitorOpen = D.monitorOpen; }
    else if (a === 'aScheduleSave') {
      var sp = function (x) { return x.split('~'); };
      D.schedule = [{ slot: '아침', name: '아침 수업', start: sp(b.schedule.morning)[0], end: sp(b.schedule.morning)[1] }, { slot: '저녁', name: '저녁 수업', start: sp(b.schedule.evening)[0], end: sp(b.schedule.evening)[1] }];
      r.schedule = D.schedule;
    }
    else if (a === 'sLive') r = Object.assign(r, mockLiveAct(b, D));
    else if (a === 'aMissions') { r.missions = RK.MISSIONS; r.stats = RK.STATS; }
    else if (a === 'aStatGive') {
      D.reqs = D.reqs || {};
      if (D.reqs[b.reqId]) r.dup = true;
      else {
        var mm = b.mission ? RK.MISSIONS.filter(function (x) { return x.name === b.mission; })[0] : { d: b.d, gem: 0 };
        r.clamped = 0;
        b.sids.forEach(function (id) {
          var s1 = D.students.find(function (s) { return s.id === id; }), cur = s1.stats || [0, 0, 0, 0, 0];
          var dd = mm.d.map(function (v, k) { return v < 0 ? Math.max(v, -cur[k]) : v; });
          if (dd.some(function (v, k) { return v !== mm.d[k]; })) r.clamped++;
          D.statLog.push({ id: id, date: t, d: dd, batch: b.reqId }); if (mm.gem) s1.gems += mm.gem;
        });
        D.reqs[b.reqId] = 1; D.syncStats();
      }
      r.batch = b.reqId; r.tiers = b.sids.map(function (id) { var s0 = D.students.find(function (s) { return s.id === id; }); return { id: id, tier: RK.tierIdx(s0.stats) }; });
    } else if (a === 'aStatUndo') {
      var mine = D.statLog.filter(function (x) { return x.batch === b.batch; });
      if (D.statLog.some(function (x) { return x.batch === 'undo-' + b.batch; })) return delay(Promise.reject(err('ALREADY')));
      mine.forEach(function (x) { D.statLog.push({ id: x.id, date: t, d: x.d.map(function (v) { return -v; }), batch: 'undo-' + b.batch }); });
      D.syncStats(); r.n = mine.length;
    } else if (a === 'aRank') {
      var kc = D.classes.find(function (k) { return k.id === (b.classId || 'C01'); }) || D.classes[0];
      r.rank = RK.rankOf(D.students.filter(function (s) { return s.classId === kc.id && s.status === '활성'; }), D.statLog, kc.start, Number(b.week) || 0, { id: kc.id, name: kc.name });
    }
    else if (a === 'aDash') {
      r.date = t;
      r.classes = D.classes.map(function (k) {
        var mine = D.students.filter(function (s) { return s.classId === k.id && s.status === '활성'; });
        var arrived = D.arrived.map(function (id, i) { return D.students.find(function (s) { return s.id === id; }); }).filter(function (s) { return s && s.classId === k.id; })
          .map(function (s, i) { return Object.assign({}, s, { order: i + 1, time: Date.now() - (3 - i) * 600e3, today: 10 + ([3, 2, 1][i] || 0) }); });
        var bd = mine.filter(function (s, i) { return i === 2; }).map(function (s) { return { id: s.id, name: s.name, arrived: D.arrived.indexOf(s.id) >= 0 }; });   // 미리보기: 각 반 세 번째 사람 = 오늘 생일
        return { id: k.id, name: k.name, daysText: k.daysText, isClassDay: k.days.indexOf(new Date(Date.now() + 9 * 3600e3).getUTCDay()) >= 0, theme: mockThemeFor(D, k.id, t), arrived: arrived, missing: mine.filter(function (s) { return D.arrived.indexOf(s.id) < 0; }).map(function (s) { return { id: s.id, name: s.name }; }), bdays: bd, live: mockLive(), now: Date.now() };
      });
    } else if (a === 'aStudents') r.students = D.students;
    else if (a === 'aStudentDetail') { r.attendance = [{ date: t, order: 2, points: 12 }, { date: t, order: 5, points: 10 }]; r.gemLog = [{ time: Date.now() - 3600e3, delta: -10, why: '상점: 모자 색 01_garnet', by: 'kiosk1' }, { time: Date.now() - 86400e3, delta: 5, why: '미션 완료', by: 'nowon' }]; }
    else if (a === 'aGemGive') {
      var sg = D.students.find(function (s) { return s.id === b.sid; });
      D.reqs = D.reqs || {};
      if (b.reqId && D.reqs[b.reqId]) r.dup = true; else { sg.gems += b.amount; if (b.reqId) D.reqs[b.reqId] = 1; }
      r.gems = sg.gems;
    }
    else if (a === 'aOwnSave') { var so = D.students.find(function (s) { return s.id === b.sid; }); so.own = b.own; so.look = b.look; }
    else if (a === 'aAttendAdd') { r.date = b.date; r.points = 10; }
    else if (a === 'aAttendDel') { r.date = b.date; }
    else if (a === 'aSetupSheets') { r.report = ['· 미리보기라 실제로는 바꾸지 않아요']; }
    else if (a === 'aLookReset') { D.students.find(function (s) { return s.id === b.sid; }).look = { stage: 'lv0', color: '00_plain', face: 'BASIC', prop: '' }; }
    else if (a === 'aStudentSave') {
      var v = b.student;
      if (v.id) Object.assign(D.students.find(function (s) { return s.id === v.id; }), v, { realMbti: v.mbti, realEnn: v.enn, nickRaw: v.nick || '' });
      else { D.students.push(Object.assign({ id: 'S' + (D.students.length + 1), look: { stage: 'lv0', color: '00_plain', face: 'BASIC', prop: '' }, own: { c: [], f: [], p: [], s: ['lv0'] }, gems: 0, earned: 0, spent: 0, days: 0, locked: false, last: 0, realMbti: v.mbti, realEnn: v.enn }, v)); }
    } else if (a === 'aStudentAct') {
      var s2 = D.students.find(function (s) { return s.id === b.sid; });
      if (b.act === 'unlock') s2.locked = false;
      if (b.act === 'suspend') s2.status = '중지';
      if (b.act === 'activate') s2.status = '활성';
    } else if (a === 'aCheckin') { D.arrived.push(b.sid); r.order = D.arrived.length; }
    else if (a === 'aUncheck') D.arrived = D.arrived.filter(function (x) { return x !== b.sid; });
    else if (a === 'aThemes') { r.today = t; r.themes = D.themes.slice().sort(function (x, y) { return x.start < y.start ? 1 : -1; }); }
    else if (a === 'aThemeSave') { var th = b.theme; if (th.row) Object.assign(D.themes.find(function (x) { return x.row === th.row; }), th); else D.themes.push(Object.assign({ row: D.themes.length + 2 }, th)); }
    else if (a === 'aThemeDelete') D.themes = D.themes.filter(function (x) { return x.row !== b.row; });
    else if (a === 'aClasses') r.classes = D.classes.map(function (k) { return Object.assign({}, k, { count: D.students.filter(function (s) { return s.classId === k.id; }).length, teachers: D.staff.filter(function (x) { return x.role === '강사' && x.classes.indexOf(k.id) >= 0; }).map(function (x) { return x.name; }) }); });
    else if (a === 'aClassSave') {
      var c = b.cls; var dt = c.days.slice().sort().map(function (d) { return DOW[d]; }).join('·');
      if (c.id) Object.assign(D.classes.find(function (x) { return x.id === c.id; }), c, { daysText: dt }); else D.classes.push(Object.assign({}, c, { id: 'C0' + (D.classes.length + 1), daysText: dt }));
    } else if (a === 'aStaffList') r.staff = D.staff;
    else if (a === 'aStaffSave') { var f = b.staff; var ex = D.staff.find(function (x) { return x.id === f.id; }); if (ex) Object.assign(ex, f); else D.staff.push(Object.assign({}, f)); r.tempPw = !ex || f.resetPw ? 'kqmpx-4826' : ''; }
    else if (a === 'aChangePw') { if (b.old.length < 4) return delay(Promise.reject(err('AUTH_FAIL'))); }
    return delay(Promise.resolve(JSON.parse(JSON.stringify(r))));
  }
  // 미리보기: 쉬는 시간·생일 축하 (입구·모니터 미리보기와 같은 브라우저 저장소 'pm_mock_live'를 함께 씀)
  function mockThemeFor(D, cid, today) {   // 서버 themeFor_와 같은 규칙: 오늘 이전에 시작한 줄 중 가장 늦은 것 (같으면 나중 줄)
    var best = null;
    D.themes.forEach(function (x) { if (x.start > today) return; if (x.classes && x.classes.length && x.classes.indexOf(cid) < 0) return; if (!best || x.start >= best.start) best = x; });
    best = Object.assign({}, best || D.themes[0]);
    if (!best.title) best.title = best.theme;
    return best;
  }
  function mockLive() {
    var o = null, d = todayKey();
    try { o = JSON.parse(localStorage.getItem('pm_mock_live') || 'null'); } catch (e) { o = null; }
    if (!o || o.date !== d) o = { date: d, brks: [], spot: null, ver: 0, bdayGot: {} };
    return o;
  }
  function mockLiveAct(b, D) {
    var o = mockLive(), now = Date.now(), r = {};
    var cur = o.brks.filter(function (x) { return now < x.e; })[0];
    if (b.op === 'break') { if (cur) throw err('BAD_REQUEST'); o.brks.push({ s: now, e: now + b.min * 60000, x: b.extend !== false }); if (o.spot && now < o.spot.until) o.spot.until = now; }
    else if (b.op === 'breakAdd') { if (cur) cur.e += b.min * 60000; }
    else if (b.op === 'breakEnd') { if (cur) cur.e = now; }
    else if (b.op === 'spot') {
      var names = b.ids.map(function (id) { var st = D.students.find(function (s) { return s.id === id; }); return st ? st.name : id; });
      r.gems = b.ids.map(function (id) { if (o.bdayGot[id]) return 0; o.bdayGot[id] = 1; return 20; });
      o.spot = { at: now, until: now + 18000, ids: b.ids, names: names, gems: r.gems };
    } else if (b.op === 'spotEnd') { if (o.spot) o.spot.until = Math.min(o.spot.until, now); }
    else if (b.op === 'notice') o.notice = { text: String(b.text).slice(0, 60), at: now, until: b.min ? now + b.min * 60000 : now + 12 * 3600e3 };
    else if (b.op === 'noticeEnd') { if (o.notice) o.notice.until = now; }
    else if (b.op === 'rank') {
      var kc2 = D.classes.find(function (k) { return k.id === (b.classId || 'C01'); }) || D.classes[0];
      var wk = b.week === 'now' ? Math.max(1, RK.weekNo(kc2.start, todayKey())) : Number(b.week) || 0;
      o.rank = { at: now, until: now + (b.min || 3) * 60000, data: RK.rankOf(D.students.filter(function (s) { return s.classId === kc2.id && s.status === '활성'; }), D.statLog, kc2.start, wk, { id: kc2.id, name: kc2.name }) };
    } else if (b.op === 'rankEnd') { if (o.rank) o.rank.until = Math.min(o.rank.until, now); }
    else if (b.op === 'bonus') {
      var who = D.arrived.filter(function (id) { var st2 = D.students.find(function (s) { return s.id === id; }); return st2 && st2.classId === b.classId; });
      who.forEach(function (id) { D.students.find(function (s) { return s.id === id; }).gems += b.amount; });
      o.cheer = { at: now, amount: b.amount, n: who.length }; r.n = who.length;
    }
    o.ver++;
    try { localStorage.setItem('pm_mock_live', JSON.stringify(o)); } catch (e) { /* 무시 */ }
    r.live = o;
    return r;
  }
  function delay(p) {
    var ms = Number((location.search.match(/delay=(\d+)/) || [])[1] || 200);
    return new Promise(function (res) { setTimeout(res, ms); }).then(function () { return p; });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
