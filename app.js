/* PROJECT ME · NOWON — 수강생 화면
 * 서버(Apps Script)가 날짜·권한·중복·아이템 해금을 모두 판정합니다. 이 파일은 보여주기만 합니다.
 *
 * 빠르게 보이게 하는 방법
 *  1) 첫 화면은 서버 요청 1번(bootstrap)으로 미션 + 젬미 정보를 함께 받습니다.
 *  2) 마지막으로 받은 내용을 기기에 저장해 두고, 다시 열면 먼저 그려 놓은 뒤 뒤에서 새로 받습니다.
 *  3) 보석함 탭은 첫 화면이 뜬 뒤 미리 받아 둡니다.
 *
 * 미리보기: 주소 뒤에 ?mock   QR 출석: 사이트주소?c=코드&m=미션ID
 */
(function () {
  'use strict';

  var ART = window.PMArt;
  var CFG = window.PM_CONFIG || {};
  var API_URL = CFG.API_URL || '';
  var MOCK = CFG.MOCK === true || /[?&]mock\b/.test(location.search);
  var TOKEN_KEY = 'pm_token_v1';
  var NAME_KEY = 'pm_name_v1';
  var SEEN_KEY = 'pm_seen_v1';
  var QR_KEY = 'pm_qr_v1';
  var CACHE_PREFIX = 'pm_cache_v1:';
  var DRAFT_KEY = 'pm_drafts_v1';
  var GREET_KEY = 'pm_greet_v1';
  var STALE_MS = 60 * 1000;

  var GEMS = [
    { key: '시트린', color: '#F2A900', mean: '꾸준함' },
    { key: '페리도트', color: '#7DBB2E', mean: '발견' },
    { key: '사파이어', color: '#2F64D6', mean: '지혜' },
    { key: '루비', color: '#D7263D', mean: '용기' },
    { key: '다이아몬드', color: '#7FD3F7', mean: '성취' }
  ];
  var GEM = {};
  GEMS.forEach(function (g) { GEM[g.key] = g; });
  var EXP_PER_GEM = { 시트린: 10, 페리도트: 10, 사파이어: 10, 루비: 10, 다이아몬드: 30 };

  var SLOT_NAMES = { hat: '모자', face: '얼굴', body: '옷', hand: '손', wall: '벽지', floor: '바닥', deco: '벽 장식', left: '왼쪽 가구', right: '오른쪽 가구' };
  var CHAR_SLOTS = ['hat', 'face', 'body', 'hand'];
  var ROOM_SLOTS = ['wall', 'floor', 'deco', 'left', 'right'];

  var BADGES = [
    { name: '첫 보석', color: '#F2A900', test: function (p) { return p.total >= 1; } },
    { name: '3일 연속', color: '#FF7A1C', test: function (p) { return p.bestStreak >= 3; } },
    { name: '7일 연속', color: '#E0561B', test: function (p) { return p.bestStreak >= 7; } },
    { name: '14일 연속', color: '#C2410C', test: function (p) { return p.bestStreak >= 14; } },
    { name: '보석 10개', color: '#7DBB2E', test: function (p) { return p.total >= 10; } },
    { name: '보석 50개', color: '#2F64D6', test: function (p) { return p.total >= 50; } },
    { name: '보석 100개', color: '#4B3FA0', test: function (p) { return p.total >= 100; } },
    { name: '다섯 빛깔', color: '#D7263D', test: function (p) { return GEMS.every(function (g) { return (p.totals[g.key] || 0) > 0; }); } },
    { name: 'Lv.5', color: '#FFC21A', test: function (p) { return p.level >= 5; } },
    { name: 'Lv.10', color: '#FFC21A', test: function (p) { return p.level >= 10; } },
    { name: '전설의 젬미', color: '#7FD3F7', test: function (p) { return p.level >= 15; } },
    { name: '아이템 20개', color: '#7DBB2E', test: function (p) { return p.catalog.filter(function (c) { return c.unlocked; }).length >= 20; } }
  ];

  var SAYINGS = ['오늘도 반가워!', '보석 모으러 가자!', 'Slowly but surely!', '조금씩, 꾸준히!', '간지러워!', '같이 자라자!', '너를 믿어!', '헤헤, 기분 좋아!'];
  var DAILY = [
    '어제보다 한 걸음이면 충분해.', '천천히 가도 멈추지만 않으면 돼.', '오늘의 나를 칭찬해 줘!', '작은 반짝임이 모여 보석이 돼.',
    '나를 알아가는 하루, 멋져!', '오늘도 와 줘서 고마워.', '꾸준함이 제일 센 힘이야.', '용기 한 스푼 넣어 볼까?',
    '모르는 건 배우면 되지!', '지금 이대로도 충분히 빛나.'
  ];

  var MESSAGES = {
    AUTH_FAIL: '이름, 생년월일 또는 인증번호가 맞지 않아요.',
    LOCKED: '여러 번 틀려서 잠시 잠겼어요. {m}분 뒤에 다시 시도해 주세요.',
    INVALID_TOKEN: '다른 기기에서 인증했거나 인증이 해제되었어요. 다시 입력해 주세요.',
    EXPIRED: '이 미션은 마감되었어요.',
    WRONG_CODE: '코드가 맞지 않거나 시간이 지났어요. 교육장 화면의 최신 QR을 다시 찍어 주세요.',
    ALREADY: '이미 제출한 미션이에요.',
    EMPTY_ANSWER: '답변을 입력해 주세요.',
    TOO_LONG: '답변이 너무 길어요. {max}자 안으로 줄여 주세요.',
    BUSY: '지금 제출하는 사람이 많아요. 잠시 후 다시 눌러 주세요.',
    MAINTENANCE: '지금은 점검 중이에요. 잠시 후 다시 들어와 주세요.',
    NETWORK: '인터넷 연결을 확인해 주세요.',
    CONFIG: '서버 주소가 설정되지 않았어요. 관리자에게 알려 주세요.',
    SERVER: '잠시 문제가 생겼어요. 다시 시도해 주세요.',
    BAD_REQUEST: '잘못된 요청이에요. 새로고침 해 주세요.',
    LOCKED_ITEM: '아직 열리지 않은 아이템이에요.',
    BAD_ITEM: '알 수 없는 아이템이에요. 새로고침 해 주세요.',
    BAD_NAME: '이름은 1~8자로 지어 주세요.',
    PENDING: '가입 승인을 기다리고 있어요. 선생님이 승인하면 로그인할 수 있어요.',
    SIGNUP_CLOSED: '지금은 가입을 받지 않아요. 선생님께 문의해 주세요.',
    SIGNUP_LOCKED: '가입 시도가 너무 많아 잠시 막혔어요. {m}분 뒤에 다시 해 주세요.',
    BAD_SIGNUP_CODE: '가입코드가 맞지 않아요. 교육장에서 안내받은 6자리를 확인해 주세요.',
    BAD_NAME_FORMAT: '이름은 띄어쓰기 없이 한글·영문 2~10자로 적어 주세요.',
    WEAK_PIN: '너무 쉬운 번호예요. 1111, 1234 같은 번호 말고 다른 번호로 정해 주세요.',
    DUPLICATE: '같은 이름에 같은 번호가 이미 있어요. 다른 번호로 정해 주세요.',
    BAD_BIRTH: '생년월일 6자리를 확인해 주세요. (예: 990126)',
    ALREADY_MEMBER: '이미 가입된 이름과 생년월일이에요. 로그인해 주세요. 번호를 잊었다면 선생님께 알려 주세요.',
    FULL: '정원이 다 찼어요. 선생님께 문의해 주세요.'
  };

  // ───────────────────────────── 저장소 ─────────────────────────────
  var store = (function () {
    try {
      window.localStorage.setItem('__pm__', '1');
      window.localStorage.removeItem('__pm__');
      return {
        get: function (k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } },
        set: function (k, v) { try { window.localStorage.setItem(k, v); } catch (e) { /* 용량 초과 등 무시 */ } },
        del: function (k) { try { window.localStorage.removeItem(k); } catch (e) { /* 무시 */ } },
        keys: function () { try { return Object.keys(window.localStorage); } catch (e) { return []; } }
      };
    } catch (e) {
      var m = {};
      return {
        get: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
        set: function (k, v) { m[k] = String(v); },
        del: function (k) { delete m[k]; },
        keys: function () { return Object.keys(m); }
      };
    }
  })();
  var session = (function () {
    try { window.sessionStorage.setItem('__t', '1'); window.sessionStorage.removeItem('__t'); return window.sessionStorage; } catch (e) { return null; }
  })();
  function readJSON(k) { try { return JSON.parse(store.get(k) || 'null'); } catch (e) { return null; } }

  // ───────────────────────────── 상태 ─────────────────────────────
  var state = {
    token: store.get(TOKEN_KEY),
    name: store.get(NAME_KEY) || '',
    tab: 'home',
    today: null,
    profile: null,
    gems: null,
    history: null,
    mainAt: 0,
    gemsAt: 0,
    calMonth: null,
    drafts: {},
    pin: '',
    busy: false,
    mode: 'login',
    su: { step: 1, pin1: '', pin: '', name: '', code: '' },
    closet: { mode: 'char', slot: 'hat', draft: null },
    qr: null,
    qrBusy: false,
    inflight: {},
    loading: 0
  };

  // ───────────────────────────── DOM 도우미 ─────────────────────────────
  function $(id) { return document.getElementById(id); }

  /** 안전한 요소 생성: 문자열 자식은 항상 텍스트로 들어갑니다. html 속성은 고정 SVG에만 씁니다. */
  function h(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k === 'class') node.className = v;
        else if (k === 'style') node.setAttribute('style', v);
        else if (k.indexOf('on') === 0) node.addEventListener(k.slice(2), v);
        else if (k === 'html') node.innerHTML = v;
        else if (v === true) node.setAttribute(k, '');
        else node.setAttribute(k, v);
      });
    }
    for (var i = 2; i < arguments.length; i++) add(node, arguments[i]);
    return node;
  }
  function add(node, child) {
    if (child === null || child === undefined || child === false) return;
    if (Array.isArray(child)) { child.forEach(function (c) { add(node, c); }); return; }
    node.appendChild(typeof child === 'string' || typeof child === 'number' ? document.createTextNode(String(child)) : child);
  }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

  var gemCache = {};
  function gemSvg(key) {
    if (gemCache[key]) return gemCache[key];
    var g = GEM[key] || { color: '#BDB5A8' };
    gemCache[key] = '<svg viewBox="0 0 64 64" aria-hidden="true">' +
      '<polygon points="16,8 48,8 60,24 32,58 4,24" fill="' + g.color + '"/>' +
      '<polygon points="16,8 48,8 60,24 4,24" fill="#fff" fill-opacity=".28"/>' +
      '<polygon points="24,8 40,8 44,24 20,24" fill="#fff" fill-opacity=".25"/>' +
      '<polygon points="4,24 20,24 32,58" fill="#000" fill-opacity=".10"/>' +
      '<polygon points="44,24 60,24 32,58" fill="#000" fill-opacity=".22"/>' +
      '<polygon points="16,8 48,8 60,24 32,58 4,24" fill="none" stroke="#000" stroke-opacity=".12" stroke-width="1.5" stroke-linejoin="round"/>' +
      '<path d="M26 14l4-3" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-opacity=".9"/></svg>';
    return gemCache[key];
  }
  var thumbCache = {};
  function thumbSvg(it) { return thumbCache[it.id] || (thumbCache[it.id] = ART.thumb(it)); }

  function gemChip(key, qty, extra) {
    return h('span', { class: 'gem-chip', html: gemSvg(key) }, (GEM[key] ? key : '보석') + (qty > 1 ? ' ×' + qty : '') + (extra || ''));
  }
  var ICON = {
    flame: '<svg viewBox="0 0 24 24"><path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-4-1-6 1-9z" fill="#FF7A1C"/><path d="M12 13c2 1 3 3 3 5a3 3 0 0 1-6 0c0-2 2-3 3-5z" fill="#FFC21A"/></svg>',
    lock: '<svg viewBox="0 0 24 24"><path d="M7 10V8a5 5 0 0 1 10 0v2h1v11H6V10zm2 0h6V8a3 3 0 0 0-6 0z"/></svg>',
    pen: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4"/></svg>',
    check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#2E7D32" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    qr: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2z"/></svg>'
  };
  function medalSvg(color) {
    return '<svg viewBox="0 0 48 48"><path d="M14 2h8l4 12h-8zM34 2h-8l-4 12h8z" fill="#D9CDB6"/><circle cx="24" cy="30" r="15" fill="' + color + '"/>' +
      '<circle cx="24" cy="30" r="11" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2"/><path d="M24 22l2.4 5 5.4.6-4 3.7 1.1 5.3L24 34l-4.9 2.6 1.1-5.3-4-3.7 5.4-.6z" fill="#fff"/></svg>';
  }

  var toastTimer;
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2800);
  }

  function message(err) {
    var code = (err && err.code) || 'SERVER';
    var d = (err && err.data) || {};
    return (MESSAGES[code] || MESSAGES.SERVER).replace('{m}', d.minutes || 10).replace('{max}', d.max || '');
  }

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** 숫자가 올라가는 효과 */
  function countUp(el, to, from) {
    from = from || 0;
    if (reduceMotion || to === from) { el.textContent = Number(to).toLocaleString('ko-KR'); return; }
    var start = null;
    var dur = Math.min(900, 300 + Math.abs(to - from) * 20);
    function step(t) {
      if (!start) start = t;
      var k = Math.min(1, (t - start) / dur);
      var v = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)));
      el.textContent = v.toLocaleString('ko-KR');
      if (k < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
    setTimeout(function () { el.textContent = Number(to).toLocaleString('ko-KR'); }, dur + 150); // 탭이 가려져 애니메이션이 멈춰도 최종값 보장
  }

  // ───────────────────────────── 날짜·시간 (한국 시간) ─────────────────────────────
  var DOW = ['일', '월', '화', '수', '목', '금', '토'];
  function kstNow() { return new Date(Date.now() + 9 * 3600e3); }
  function kstToday() { return kstNow().toISOString().slice(0, 10); }
  function kstHour() { return kstNow().getUTCHours(); }
  function timeOfDay() { var hh = kstHour(); return hh >= 6 && hh < 11 ? 'morning' : hh >= 11 && hh < 17 ? 'day' : hh >= 17 && hh < 20 ? 'evening' : 'night'; }
  function isSleepTime() { var hh = kstHour(); return hh >= 0 && hh < 6; }
  function parseKey(key) { var p = key.split('-').map(Number); return new Date(Date.UTC(p[0], p[1] - 1, p[2])); }
  function dowOf(key) { return DOW[parseKey(key).getUTCDay()]; }
  function fmtLong(key) { var p = key.split('-').map(Number); return p[1] + '월 ' + p[2] + '일 (' + dowOf(key) + ')'; }
  function fmtShort(key) { var p = key.split('-').map(Number); return p[1] + '.' + p[2] + ' (' + dowOf(key) + ')'; }
  function msToKstMidnight() { var now = Date.now() + 9 * 3600e3; return 86400e3 - (now % 86400e3); }

  // ───────────────────────────── 서버 통신 ─────────────────────────────
  function apiError(code, data) { var e = new Error(code); e.code = code; e.data = data || {}; return e; }
  function device() { return /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ? '모바일' : 'PC'; }

  function setLoading(delta) {
    state.loading = Math.max(0, state.loading + delta);
    $('loadbar').classList.toggle('on', state.loading > 0);
  }

  function api(action, data) {
    setLoading(1);
    var p = MOCK ? mockApi(action, data || {}) : realApi(action, data || {});
    return p.then(function (r) { setLoading(-1); setOffline(false); return r; }, function (e) {
      setLoading(-1);
      if (e.code === 'NETWORK') setOffline(true);
      throw e;
    });
  }

  function realApi(action, data) {
    if (!API_URL || API_URL.indexOf('script.google.com') < 0) return Promise.reject(apiError('CONFIG'));
    var payload = Object.assign({ action: action, token: state.token, device: device() }, data);
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 25000);
    return fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
      redirect: 'follow',
      cache: 'no-store',
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (res) {
      clearTimeout(timer);
      return res.json().catch(function () { throw apiError('SERVER'); });
    }, function () {
      clearTimeout(timer);
      throw apiError('NETWORK');
    }).then(function (json) {
      if (!json || !json.ok) throw apiError((json && json.error) || 'SERVER', json);
      return json;
    });
  }

  /** 같은 요청이 진행 중이면 그걸 함께 기다립니다 (중복 요청 방지). */
  function once(key, fn) {
    if (state.inflight[key]) return state.inflight[key];
    var p = fn().then(function (r) { delete state.inflight[key]; return r; }, function (e) { delete state.inflight[key]; throw e; });
    state.inflight[key] = p;
    return p;
  }

  // 마지막으로 받은 내용 (오늘 날짜만 사용)
  function cacheKey(k) { return CACHE_PREFIX + (state.name || '') + ':' + k; }
  function cacheGet(k) { var c = readJSON(cacheKey(k)); return c && c.date === kstToday() ? c.data : null; }
  function cacheSet(k, d) { store.set(cacheKey(k), JSON.stringify({ date: kstToday(), data: d })); }
  function cacheClearAll() { store.keys().forEach(function (k) { if (k.indexOf(CACHE_PREFIX) === 0) store.del(k); }); }

  function setOffline(on) { $('offline').hidden = !on; }

  function handleCommonError(err) {
    if (err.code === 'INVALID_TOKEN') { signOut(message(err)); return true; }
    if (err.code === 'MAINTENANCE') { renderMaintenance(); return true; }
    return false;
  }

  // ───────────────────────────── 화면 전환 ─────────────────────────────
  function show(screen) {
    ['boot', 'login', 'main'].forEach(function (s) { $('screen-' + s).hidden = s !== screen; });
    window.scrollTo(0, 0);
  }

  /** 생년월일 6자리(YYMMDD)가 실제 날짜인지 */
  function validBirth(v) {
    if (!/^\d{6}$/.test(v)) return false;
    var m = Number(v.slice(2, 4));
    var d = Number(v.slice(4, 6));
    return m >= 1 && m <= 12 && d >= 1 && d <= [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
  }
  function digitsOnly(input, max, onFull) {
    input.addEventListener('input', function () {
      input.value = input.value.replace(/\D/g, '').slice(0, max);
      if (input.value.length === max && onFull) onFull();
    });
  }

  // ───────────────────────────── 인증 화면 ─────────────────────────────
  function initLogin() {
    $('login-pet').innerHTML = ART.portrait({ stage: 2, crest: '시트린', equip: { hat: 'hat_beanie', face: 'face_blush', hand: 'hand_pencil' } });
    if (CFG.SLOGAN) $('login-slogan').textContent = CFG.SLOGAN;

    var pad = $('keypad');
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back'].forEach(function (k) {
      pad.appendChild(h('button', {
        type: 'button',
        class: 'key' + (k.length > 1 ? ' key-sub' : ''),
        'aria-label': k === 'back' ? '한 글자 지우기' : k === 'clear' ? '모두 지우기' : k,
        onclick: function () { pressKey(k); }
      }, k === 'clear' ? '전체 지움' : k === 'back' ? '← 지움' : k));
    });

    // 로그인 / 처음 왔어요 전환
    $('mode-login').addEventListener('click', function () { setAuthMode('login'); });
    $('mode-signup').addEventListener('click', function () { setAuthMode('signup'); });

    // 회원가입 키패드
    var suPad = $('su-keypad');
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back'].forEach(function (k) {
      suPad.appendChild(h('button', {
        type: 'button', class: 'key' + (k.length > 1 ? ' key-sub' : ''),
        'aria-label': k === 'back' ? '한 글자 지우기' : k === 'clear' ? '모두 지우기' : k,
        onclick: function () { suPress(k); }
      }, k === 'clear' ? '전체 지움' : k === 'back' ? '← 지움' : k));
    });
    $('su-code').addEventListener('input', function () { this.value = this.value.replace(/\D/g, '').slice(0, 6); $('su-msg1').textContent = ''; });
    $('su-name').addEventListener('input', function () { $('su-msg1').textContent = ''; });
    $('su-name').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); $('su-birth').focus(); } });
    $('signup-form').addEventListener('submit', function (e) { e.preventDefault(); if (state.su.step === 1) suCheck(); });
    $('su-back').addEventListener('click', function () { suStep(1); });

    $('login-name').addEventListener('input', updateLoginButton);
    $('login-name').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); $('login-birth').focus(); }
    });
    // 생년월일 6자리를 다 넣으면 키패드(인증번호)로
    digitsOnly($('login-birth'), 6, function () {
      if (!validBirth($('login-birth').value)) { $('login-msg').textContent = MESSAGES.BAD_BIRTH; return; }
      $('login-msg').textContent = '';
      $('login-birth').blur();
    });
    $('login-birth').addEventListener('input', updateLoginButton);
    $('login-birth').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } });
    digitsOnly($('su-birth'), 6, function () { $('su-code').focus(); });
    $('su-birth').addEventListener('input', function () { $('su-msg1').textContent = ''; });
    $('login-form').addEventListener('submit', function (e) { e.preventDefault(); doLogin(); });
    document.addEventListener('keydown', function (e) {
      if ($('screen-login').hidden) return;
      if (state.mode === 'signup') {
        if (state.su.step < 2) return;
        if (/^\d$/.test(e.key)) suPress(e.key);
        else if (e.key === 'Backspace') suPress('back');
        return;
      }
      if (document.activeElement === $('login-name') || document.activeElement === $('login-birth')) return;
      if (/^\d$/.test(e.key)) pressKey(e.key);
      else if (e.key === 'Backspace') pressKey('back');
      else if (e.key === 'Enter') doLogin();
    });
  }

  function pressKey(k) {
    if (state.busy) return;
    if (k === 'back') state.pin = state.pin.slice(0, -1);
    else if (k === 'clear') state.pin = '';
    else if (state.pin.length < 4) state.pin += k;
    $('login-msg').textContent = '';
    drawDots();
    updateLoginButton();
    if (state.pin.length === 4 && $('login-name').value.trim() && validBirth($('login-birth').value)) doLogin();
  }

  function drawDots() {
    var dots = $('pin-dots').children;
    for (var i = 0; i < dots.length; i++) dots[i].classList.toggle('on', i < state.pin.length);
  }

  function updateLoginButton() {
    $('login-submit').disabled = !($('login-name').value.trim() && validBirth($('login-birth').value) && state.pin.length === 4) || state.busy;
  }

  // ───────────────────────────── 회원가입 ─────────────────────────────
  function setAuthMode(mode) {
    state.mode = mode;
    $('mode-login').classList.toggle('on', mode === 'login');
    $('mode-signup').classList.toggle('on', mode === 'signup');
    $('mode-login').setAttribute('aria-selected', mode === 'login' ? 'true' : 'false');
    $('mode-signup').setAttribute('aria-selected', mode === 'signup' ? 'true' : 'false');
    $('login-form').hidden = mode !== 'login';
    $('signup-form').hidden = mode !== 'signup';
    if (mode === 'signup') suStep(1);
  }

  function suStep(n) {
    var su = state.su;
    su.step = n;
    su.pin = '';
    if (n <= 2) su.pin1 = n === 2 ? '' : su.pin1;
    $('su-step1').hidden = n !== 1;
    $('su-step2').hidden = n === 1;
    var bars = document.querySelectorAll('#signup-form .steps i');
    for (var i = 0; i < bars.length; i++) bars[i].classList.toggle('on', i < n);
    $('su-msg1').textContent = '';
    $('su-msg2').textContent = '';
    if (n === 1) {
      setTimeout(function () { ($('su-name').value ? $('su-code') : $('su-name')).focus(); }, 50);
    } else {
      $('su-pin-title').textContent = n === 2 ? '인증번호 4자리를 정해 주세요' : '확인을 위해 한 번 더 눌러 주세요';
      $('su-pin-sub').textContent = n === 2 ? su.name + '님, 로그인할 때 쓰는 번호예요. 1111, 1234 같은 쉬운 번호는 안 돼요.' : '방금 정한 번호를 똑같이 눌러 주세요.';
      if (document.activeElement) document.activeElement.blur();
    }
    suDots();
  }

  function suDots() {
    var dots = $('su-dots').children;
    for (var i = 0; i < dots.length; i++) dots[i].classList.toggle('on', i < state.su.pin.length);
  }

  function weakPin(pin) {
    if (/^(\d)\1{3}$/.test(pin)) return true;
    var d = pin.split('').map(Number);
    var up = true, down = true;
    for (var i = 1; i < 4; i++) { if (d[i] !== d[i - 1] + 1) up = false; if (d[i] !== d[i - 1] - 1) down = false; }
    return up || down;
  }

  function suShake(msg) {
    $('su-msg2').textContent = msg;
    var dots = $('su-dots');
    dots.classList.remove('shake'); void dots.offsetWidth; dots.classList.add('shake');
    state.su.pin = '';
    suDots();
  }

  /** 1단계: 이름 형식 + 가입코드를 서버에서 확인 */
  function suCheck() {
    var su = state.su;
    var name = $('su-name').value.replace(/\s+/g, '');
    var code = $('su-code').value.replace(/\D/g, '');
    var birth = $('su-birth').value;
    if (!/^[가-힣A-Za-z0-9]{2,10}$/.test(name)) { $('su-msg1').textContent = MESSAGES.BAD_NAME_FORMAT; $('su-name').focus(); return; }
    if (!validBirth(birth)) { $('su-msg1').textContent = MESSAGES.BAD_BIRTH; $('su-birth').focus(); return; }
    if (code.length !== 6) { $('su-msg1').textContent = '가입코드 6자리를 입력해 주세요.'; $('su-code').focus(); return; }
    if (state.busy) return;
    state.busy = true;
    var btn = $('su-next');
    btn.disabled = true;
    clear(btn);
    btn.appendChild(h('span', { class: 'spinner' }));
    btn.appendChild(document.createTextNode('확인 중'));
    api('signupCheck', { code: code }).then(function (res) {
      su.name = name;
      su.birth = birth;
      su.code = code;
      su.approval = !!res.approval;
      var cl = $('su-class');
      cl.hidden = !res.className;
      cl.textContent = res.className ? res.className + '으로 가입해요' : '';
      suStep(2);
    }).catch(function (err) {
      $('su-msg1').textContent = message(err);
      if (err.code === 'BAD_SIGNUP_CODE') { $('su-code').value = ''; $('su-code').focus(); }
    }).then(function () {
      state.busy = false;
      btn.disabled = false;
      btn.textContent = '다음';
    });
  }

  function suPress(k) {
    var su = state.su;
    if (state.busy || su.step < 2) return;
    if (k === 'back') su.pin = su.pin.slice(0, -1);
    else if (k === 'clear') su.pin = '';
    else if (su.pin.length < 4) su.pin += k;
    $('su-msg2').textContent = '';
    suDots();
    if (su.pin.length < 4) return;
    if (su.step === 2) {
      if (weakPin(su.pin)) { suShake(MESSAGES.WEAK_PIN); return; }
      su.pin1 = su.pin;
      suStep(3); // 바로 넘어가야 빠르게 눌러도 숫자가 빠지지 않음
    } else if (su.pin !== su.pin1) {
      suStep(2);
      suShake('두 번 누른 번호가 달라요. 처음부터 다시 정해 주세요.');
    } else {
      doSignup();
    }
  }

  function doSignup() {
    var su = state.su;
    state.busy = true;
    $('su-pin-title').textContent = '가입하는 중…';
    api('signup', { name: su.name, birth: su.birth, pin: su.pin1, code: su.code }).then(function (res) {
      state.name = res.name;
      store.set(NAME_KEY, res.name);
      $('su-name').value = '';
      $('su-birth').value = '';
      $('su-code').value = '';
      if (res.pending || !res.token) {
        setAuthMode('login');
        showLogin('가입 신청을 마쳤어요! 선생님이 승인하면 이 번호로 로그인할 수 있어요.');
        return;
      }
      state.token = res.token;
      store.set(TOKEN_KEY, res.token);
      resetData();
      setAuthMode('login');
      enterMain();
      showWelcome(res.name);
    }).catch(function (err) {
      if (err.code === 'ALREADY_MEMBER') {
        setAuthMode('login');
        showLogin(message(err));
        return;
      }
      if (err.code === 'BAD_SIGNUP_CODE' || err.code === 'SIGNUP_CLOSED' || err.code === 'SIGNUP_LOCKED' || err.code === 'BAD_NAME_FORMAT' || err.code === 'BAD_BIRTH') {
        suStep(1);
        $('su-msg1').textContent = message(err);
      } else {
        suStep(2);
        suShake(message(err));
      }
    }).then(function () { state.busy = false; });
  }

  /** 가입 직후: 젬미(원석)가 태어나는 환영 화면 */
  function showWelcome(name) {
    $('levelup-kicker').textContent = 'WELCOME';
    $('levelup-pet').innerHTML = ART.portrait({ stage: 0, crest: '시트린', equip: { face: 'face_blush' }, mood: 'joy' });
    $('levelup-title').textContent = name + '님의 젬미가 태어났어요!';
    $('levelup-sub').textContent = '지금은 작은 원석이에요. 미션으로 보석을 모으면 자라고, 옷과 방 꾸미기 아이템이 하나씩 열려요.';
    clear($('levelup-items'));
    $('levelup-go').hidden = true;
    var conf = $('confetti');
    clear(conf);
    if (!reduceMotion) {
      var colors = GEMS.map(function (g) { return g.color; });
      for (var i = 0; i < 40; i++) conf.appendChild(h('i', { style: 'left:' + Math.random() * 100 + '%;background:' + colors[i % 5] + ';animation-duration:' + (1.8 + Math.random() * 1.6).toFixed(2) + 's;animation-delay:' + (Math.random() * 0.6).toFixed(2) + 's' }));
    }
    $('levelup-close').textContent = '시작하기';
    $('levelup-close').className = 'btn btn-primary';
    $('levelup').hidden = false;
  }

  function showLogin(msg) {
    state.pin = '';
    drawDots();
    $('login-name').value = state.name || '';
    $('login-birth').value = '';
    $('login-msg').textContent = msg || '';
    $('qr-wait').hidden = !state.qr;
    updateLoginButton();
    show('login');
    if (!/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)) setTimeout(function () { (state.name ? $('login-birth') : $('login-name')).focus(); }, 50);
  }

  function doLogin() {
    var name = $('login-name').value.trim();
    if (state.busy) return;
    var birth = $('login-birth').value;
    if (!name) { $('login-msg').textContent = '이름을 먼저 입력해 주세요.'; $('login-name').focus(); return; }
    if (!validBirth(birth)) { $('login-msg').textContent = MESSAGES.BAD_BIRTH; $('login-birth').focus(); return; }
    if (state.pin.length !== 4) { $('login-msg').textContent = '인증번호 4자리를 눌러 주세요.'; return; }

    state.busy = true;
    var btn = $('login-submit');
    btn.disabled = true;
    clear(btn);
    btn.appendChild(h('span', { class: 'spinner' }));
    btn.appendChild(document.createTextNode('확인 중'));

    api('login', { name: name, birth: birth, pin: state.pin }).then(function (res) {
      state.token = res.token;
      state.name = res.name;
      store.set(TOKEN_KEY, res.token);
      store.set(NAME_KEY, res.name);
      resetData();
      enterMain();
    }).catch(function (err) {
      $('login-msg').textContent = message(err);
      $('pin-dots').classList.remove('shake');
      void $('pin-dots').offsetWidth;
      $('pin-dots').classList.add('shake');
      state.pin = '';
      drawDots();
    }).then(function () {
      state.busy = false;
      btn.textContent = '시작하기';
      updateLoginButton();
    });
  }

  function resetData() {
    state.today = state.profile = state.gems = state.history = null;
    state.mainAt = state.gemsAt = 0;
    state.closet.draft = null;
  }

  function signOut(msg) {
    store.del(TOKEN_KEY);
    cacheClearAll();
    store.del(DRAFT_KEY);
    state.token = null;
    state.drafts = {};
    resetData();
    showLogin(msg);
  }

  // ───────────────────────────── 데이터 불러오기 ─────────────────────────────
  /** 미션 + 젬미 정보 (요청 1번). 캐시가 있으면 먼저 그려 둡니다. */
  function loadMain(force) {
    if (!state.profile) {
      var c = cacheGet('main');
      if (c) applyMain(c, true);
    }
    if (!force && state.profile && Date.now() - state.mainAt < STALE_MS) return Promise.resolve();
    return once('main', function () { return api('bootstrap'); }).then(function (res) {
      applyMain(res, false);
      cacheSet('main', { today: res.today, profile: res.profile });
      celebrate(res.profile);
      processQR();
      setTimeout(prefetchGems, 1200);
    }).catch(function (err) {
      if (handleCommonError(err)) return;
      if (state.profile) { if (err.code !== 'NETWORK') toast(message(err)); }
      else errorCard($('panel-' + state.tab), err, function () { loadMain(true); });
    });
  }

  function applyMain(res, fromCache) {
    var t = res.today;
    var p = res.profile;
    if (!t || !p) return;
    state.today = t;
    state.profile = p;
    if (!fromCache) state.mainAt = Date.now();
    if (p.name) { state.name = p.name; store.set(NAME_KEY, p.name); }
    setNotice(t.notice);
    updateDots();
    renderCurrent();
  }

  function loadGems(force) {
    if (!state.gems) {
      var c = cacheGet('gems');
      if (c) { state.gems = c.gems; state.history = c.history; if (state.tab === 'gems') renderCurrent(); }
    }
    if (!force && state.gems && Date.now() - state.gemsAt < STALE_MS) return Promise.resolve();
    return once('gems', function () { return api('gemsAll'); }).then(function (res) {
      state.gems = res.gems;
      state.history = res.history;
      state.gemsAt = Date.now();
      if (!state.calMonth) state.calMonth = res.history.date.slice(0, 7);
      cacheSet('gems', { gems: res.gems, history: res.history });
      if (state.tab === 'gems') renderCurrent();
    }).catch(function (err) {
      if (handleCommonError(err)) return;
      if (state.tab === 'gems' && !state.gems) errorCard($('panel-gems'), err, function () { loadGems(true); });
    });
  }

  function prefetchGems() { if (!state.gems || Date.now() - state.gemsAt > STALE_MS) loadGems(false); }

  // ───────────────────────────── 메인 화면 ─────────────────────────────
  function initMain() {
    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (btn) {
      btn.addEventListener('click', function () {
        var tab = btn.getAttribute('data-tab');
        if (tab === state.tab) { refresh(true); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
        selectTab(tab);
      });
    });

    $('btn-menu').addEventListener('click', function () {
      $('sheet-name').textContent = (state.name || '') + '님';
      $('sheet').hidden = false;
    });
    $('sheet-close').addEventListener('click', function () { $('sheet').hidden = true; });
    $('sheet').addEventListener('click', function (e) { if (e.target === $('sheet')) $('sheet').hidden = true; });
    $('btn-logout').addEventListener('click', function () {
      $('sheet').hidden = true;
      if (state.token) api('logout').catch(function () { /* 이미 해제됨 */ });
      signOut('로그아웃했어요.');
    });

    $('reward-ok').addEventListener('click', closeReward);
    $('levelup-close').addEventListener('click', function () { $('levelup').hidden = true; });
    $('levelup-go').addEventListener('click', function () { $('levelup').hidden = true; selectTab('closet'); });

    $('btn-qr').addEventListener('click', openScanner);
    $('scan-close').addEventListener('click', closeScanner);
    $('scan-manual').addEventListener('click', function () {
      closeScanner();
      selectTab('mission');
      setTimeout(function () {
        var input = document.querySelector('.code-input');
        if (input) input.focus(); else toast('오늘은 현장코드가 필요한 미션이 없어요.');
      }, 300);
    });

    $('rename-cancel').addEventListener('click', function () { $('rename').hidden = true; });
    $('rename-form').addEventListener('submit', function (e) { e.preventDefault(); saveRename(); });

    // Esc로 열린 창 닫기
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      ['sheet', 'rename', 'levelup'].forEach(function (id) { $(id).hidden = true; });
      if (!$('scanner').hidden) closeScanner();
      if (!$('reward').hidden) closeReward();
    });

    window.addEventListener('online', function () { setOffline(false); if (!$('screen-main').hidden) refresh(true); });
    window.addEventListener('offline', function () { setOffline(true); });
  }

  function enterMain() {
    show('main');
    selectTab(state.qr ? 'mission' : 'home');
  }

  function selectTab(tab) {
    state.tab = tab;
    ['home', 'mission', 'closet', 'gems'].forEach(function (t) {
      var on = t === tab;
      $('panel-' + t).hidden = !on;
      var b = $('tab-' + t);
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    window.scrollTo(0, 0);
    renderCurrent();
    refresh(false);
  }

  function refresh(force) {
    loadMain(force);
    if (state.tab === 'gems') loadGems(force);
  }

  function renderCurrent() {
    var tab = state.tab;
    var panel = $('panel-' + tab);
    if (tab === 'home') { if (state.profile) renderHome(state.profile); else skeleton(panel); }
    else if (tab === 'mission') { if (state.today) renderToday(state.today); else skeleton(panel); }
    else if (tab === 'closet') { if (state.profile) renderCloset(state.profile); else skeleton(panel); }
    else { if (state.gems && state.history && state.profile) renderGems(); else skeleton(panel); }
  }

  function skeleton(panel) {
    clear(panel);
    panel.appendChild(h('div', { class: 'cols' },
      h('div', { class: 'col' }, h('div', { class: 'skeleton sk-card', style: 'height:260px' }), h('div', { class: 'skeleton sk-card', style: 'height:120px' })),
      h('div', { class: 'col' }, h('div', { class: 'skeleton sk-card', style: 'height:110px' }), h('div', { class: 'skeleton sk-card', style: 'height:180px' }))
    ));
  }

  function errorCard(panel, err, retry) {
    clear(panel);
    panel.appendChild(h('div', { class: 'card empty narrow' },
      h('p', { class: 'empty-title' }, '불러오지 못했어요'),
      h('p', { class: 'empty-sub' }, message(err)),
      h('button', { class: 'btn btn-primary', type: 'button', onclick: retry }, '다시 시도')
    ));
  }

  function renderMaintenance() {
    var panel = $('panel-' + state.tab);
    clear(panel);
    panel.appendChild(h('div', { class: 'card empty narrow' },
      h('span', { html: gemSvg('시트린') }),
      h('p', { class: 'empty-title' }, '점검 중이에요'),
      h('p', { class: 'empty-sub' }, '잠시 후 다시 들어와 주세요.'),
      h('button', { class: 'btn btn-primary', type: 'button', onclick: function () { refresh(true); } }, '새로고침')
    ));
  }

  function setNotice(text) { var n = $('notice'); n.textContent = text || ''; n.hidden = !text; }

  // ───────────────────────────── 레벨업·새 아이템 감지 ─────────────────────────────
  function unlockedIds(p) { return p.catalog.filter(function (c) { return c.unlocked; }).map(function (c) { return c.id; }); }
  function writeSeen(obj) { store.set(SEEN_KEY, JSON.stringify(obj)); }

  function celebrate(p) {
    var seen = readJSON(SEEN_KEY);
    var ids = unlockedIds(p);
    if (!seen || seen.user !== state.name) {
      writeSeen({ user: state.name, level: p.level, stage: p.stage, items: ids, viewed: ids });
      return;
    }
    var fresh = ids.filter(function (id) { return seen.items.indexOf(id) < 0; });
    if ((p.level > seen.level || fresh.length) && $('reward').hidden) showLevelUp(seen, p, fresh);
    else if (!$('reward').hidden) return; // 보상 창을 닫은 뒤 다시 확인
    seen.level = Math.max(seen.level, p.level);
    seen.stage = Math.max(seen.stage || 0, p.stage);
    seen.items = ids;
    writeSeen(seen);
    updateDots();
  }

  function unviewedIds(p) {
    var seen = readJSON(SEEN_KEY);
    if (!seen || seen.user !== state.name) return [];
    var viewed = seen.viewed || [];
    return unlockedIds(p).filter(function (id) { return viewed.indexOf(id) < 0 && !/_none$/.test(id); });
  }

  function markViewed(ids) {
    var seen = readJSON(SEEN_KEY);
    if (!seen) return;
    var v = seen.viewed || [];
    var changed = false;
    ids.forEach(function (id) { if (v.indexOf(id) < 0) { v.push(id); changed = true; } });
    if (!changed) return;
    seen.viewed = v;
    writeSeen(seen);
    updateDots();
  }

  function updateDots() {
    var p = state.profile;
    $('dot-closet').hidden = !(p && unviewedIds(p).length);
    $('dot-mission').hidden = !(p && p.todayTotal > p.todayDone);
  }

  function condText(it) {
    if (it.type === 'gem') return it.gem + ' ' + it.need + '개';
    if (it.type === 'level') return 'Lv.' + it.need;
    if (it.type === 'streak') return '연속 출석 ' + it.need + '일';
    if (it.type === 'total') return '보석 ' + it.need + '개';
    return '';
  }

  function itemById(p, id) { return p.catalog.filter(function (c) { return c.id === id; })[0]; }

  // ───────────────────────────── 홈 ─────────────────────────────
  var lastHome = { exp: null, total: null };

  function renderHome(p) {
    var panel = $('panel-home');
    clear(panel);
    var left = h('div', { class: 'col' });
    var right = h('div', { class: 'col' });
    panel.appendChild(h('div', { class: 'cols cols-home' }, left, right));

    // 방 + 캐릭터
    var sleeping = isSleepTime();
    var tod = timeOfDay();
    var bubble = h('div', { class: 'bubble' });
    var scene = h('div', { class: 'scene', role: 'button', tabindex: '0', 'aria-label': p.petName + ' 쓰다듬기' });
    var drawRoom = function (mood) { return ART.room({ equip: p.equip, stage: p.stage, crest: p.crest, mood: mood, tod: tod, label: p.petName + '의 방' }); };
    scene.innerHTML = drawRoom(sleeping ? 'sleep' : '');
    var doneToday = p.todayTotal > 0 && p.todayDone >= p.todayTotal;
    scene.appendChild(h('div', { class: 'scene-top' },
      h('span', { class: 'lv-badge' }, 'Lv.' + p.level),
      h('span', { class: 'scene-chips' },
        doneToday ? h('span', { class: 'streak ok', html: ICON.check }, '오늘 완료') : null,
        p.streak > 0 ? h('span', { class: 'streak', html: ICON.flame }, p.streak + '일 연속') : null)
    ));
    scene.appendChild(bubble);
    scene.appendChild(h('span', { class: 'tap-hint' }, sleeping ? '쉿, 자는 중이에요' : '톡 눌러 보세요'));
    var woke = false;
    var tap = function (e) {
      if (sleeping && !woke) { woke = true; scene.querySelector('svg').outerHTML = drawRoom('joy'); }
      petTap(scene, bubble, p, e);
    };
    scene.addEventListener('click', tap);
    scene.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(e); } });
    left.appendChild(scene);

    // 이름·레벨·경험치
    var span = Math.max(1, p.nextAt - p.levelStart);
    var inLevel = p.exp - p.levelStart;
    var maxed = p.level >= p.maxLevel;
    var expNum = h('span', null, maxed ? 'MAX' : inLevel + ' / ' + span);
    var bar = h('i', { style: 'width:0%' });
    left.appendChild(h('div', { class: 'card' },
      h('div', { class: 'pet-row' },
        h('h2', { class: 'pet-name' }, p.petName),
        h('button', { class: 'pen', type: 'button', 'aria-label': '이름 바꾸기', html: ICON.pen, onclick: openRename }),
        h('span', { class: 'chip stage-chip' }, p.stageName)
      ),
      h('div', { class: 'exp-row' }, h('span', null, 'Lv.' + p.level + '  EXP'), expNum),
      h('div', { class: 'bar exp' }, bar),
      h('p', { class: 'evo-hint' }, maxed ? '최고 레벨이에요. 정말 멋져요!' :
        '다음 레벨까지 ' + (p.nextAt - p.exp) + ' EXP' + (p.nextStage ? ' · Lv.' + p.nextStage.min + '에 \'' + p.nextStage.name + '\'(으)로 진화' : ''))
    ));
    requestAnimationFrame(function () { bar.style.width = (maxed ? 100 : Math.round(inLevel / span * 100)) + '%'; });

    // 오늘
    right.appendChild(todayCard(p));

    // 능력치
    var max = Math.max(5, Math.max.apply(null, GEMS.map(function (g) { return p.totals[g.key] || 0; })));
    var power = h('b', null, '0');
    var stats = h('div', { class: 'card' }, h('div', { class: 'card-head' }, h('h3', null, '능력치'), h('span', null, '총 파워 ', power)));
    GEMS.forEach(function (g) {
      var n = p.totals[g.key] || 0;
      var fill = h('i', { style: 'width:0%' });
      stats.appendChild(h('div', { class: 'stat', style: '--c:' + g.color },
        h('span', { html: gemSvg(g.key) }),
        h('span', null, g.mean),
        h('div', { class: 'bar' }, fill),
        h('b', null, String(n))
      ));
      requestAnimationFrame(function () { fill.style.width = Math.round(n / max * 100) + '%'; });
    });
    right.appendChild(stats);
    countUp(power, p.exp, lastHome.exp === null ? 0 : lastHome.exp);
    lastHome.exp = p.exp;

    // 다음 보상
    var next = nextReward(p);
    if (next) {
      right.appendChild(h('div', { class: 'card clickable', role: 'button', tabindex: '0', onclick: function () { openClosetAt(next.slot); } },
        h('div', { class: 'card-head' }, h('h3', null, '다음 보상'), h('span', null, SLOT_NAMES[next.slot] + ' ›')),
        h('div', { class: 'next-reward' },
          h('div', { class: 'thumb', html: thumbSvg(next) }),
          h('div', { class: 'nr-main' },
            h('p', { class: 'nr-name' }, next.name),
            h('p', { class: 'nr-cond' }, condText(next) + ' 달성 시 열려요 (' + next.have + '/' + next.need + ')'),
            h('div', { class: 'bar' }, h('i', { style: 'width:' + Math.round(next.have / next.need * 100) + '%' }))
          )
        )
      ));
    }

    // 하루 첫 인사
    var greeted = store.get(GREET_KEY);
    if (greeted !== kstToday() && !sleeping) {
      store.set(GREET_KEY, kstToday());
      var d = parseKey(kstToday()).getTime() / 86400e3;
      setTimeout(function () { say(bubble, DAILY[d % DAILY.length], 3800); }, 500);
    }
  }

  function todayCard(p) {
    var card = h('div', { class: 'card today-card' });
    var done = p.todayDone;
    var total = p.todayTotal;
    var pct = total ? done / total : 1;
    var c = 2 * Math.PI * 22;
    var main = h('div', { class: 't-main' });
    if (!total) {
      main.appendChild(h('p', { class: 't-big' }, '오늘은 쉬는 날'));
      main.appendChild(h('p', { class: 't-small' }, p.petName + '와 방을 꾸며 볼까요?'));
      card.appendChild(main);
      card.appendChild(h('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: function () { selectTab('closet'); } }, '꾸미기'));
      return card;
    }
    card.appendChild(h('span', { class: 'ring', html: '<svg viewBox="0 0 54 54" class="ring"><circle cx="27" cy="27" r="22" fill="none" stroke="#F1E8D3" stroke-width="7"/>' +
      '<circle cx="27" cy="27" r="22" fill="none" stroke="#FFC21A" stroke-width="7" stroke-linecap="round" stroke-dasharray="' + (c * pct).toFixed(1) + ' ' + c.toFixed(1) + '" transform="rotate(-90 27 27)"/>' +
      '<text x="27" y="32" text-anchor="middle" font-size="14" font-weight="800" fill="#2B2620">' + done + '/' + total + '</text></svg>' }));
    if (done >= total) {
      main.appendChild(h('p', { class: 't-big' }, '오늘 미션 완료!'));
      main.appendChild(h('p', { class: 't-small' }, p.streak > 1 ? p.streak + '일 연속 출석 중이에요. 내일도 만나요!' : '내일도 ' + p.petName + '와 만나요.'));
      card.appendChild(main);
      return card;
    }
    main.appendChild(h('p', { class: 't-big' }, '오늘의 미션 ' + (total - done) + '개 남음'));
    main.appendChild(h('p', { class: 't-small' }, p.streak > 0 ? '오늘 하면 ' + (p.streak + 1) + '일 연속!' : '자정(00:00)에 마감돼요'));
    card.appendChild(main);
    card.appendChild(p.todayNeedCode
      ? h('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: openScanner, html: ICON.qr }, 'QR 출석')
      : h('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: function () { selectTab('mission'); } }, '하러 가기'));
    return card;
  }

  function nextReward(p) {
    var best = null;
    p.catalog.forEach(function (c) {
      if (c.unlocked || !c.need) return;
      var ratio = c.have / c.need;
      if (!best || ratio > best.ratio || (ratio === best.ratio && c.need < best.c.need)) best = { c: c, ratio: ratio };
    });
    return best ? best.c : null;
  }

  function say(bubble, text, ms) {
    bubble.textContent = text;
    bubble.classList.add('show');
    clearTimeout(bubble._t);
    bubble._t = setTimeout(function () { bubble.classList.remove('show'); }, ms || 2200);
  }

  function petTap(scene, bubble, p, e) {
    scene.classList.remove('jump');
    void scene.offsetWidth;
    scene.classList.add('jump');
    var lines = SAYINGS.slice();
    if (p.streak >= 2) lines.push(p.streak + '일 연속 출석! 최고야!');
    if (p.level < p.maxLevel) lines.push('레벨업까지 ' + (p.nextAt - p.exp) + ' EXP!');
    if (p.todayTotal > p.todayDone) lines.push('오늘 미션 같이 하자!');
    if (isSleepTime()) lines = ['으음… 깼다!', '졸려… 같이 자자', '벌써 아침이야?'];
    say(bubble, lines[Math.floor(Math.random() * lines.length)]);
    // 하트
    var rect = scene.getBoundingClientRect();
    var x = e && e.clientX ? e.clientX - rect.left : rect.width / 2;
    var y = e && e.clientY ? e.clientY - rect.top : rect.height / 2;
    for (var i = 0; i < 4; i++) {
      var heart = h('span', { class: 'heart', style: 'left:' + (x - 10 + (i - 1.5) * 14) + 'px;top:' + (y - 10) + 'px;animation-delay:' + i * 0.08 + 's' }, '♥');
      scene.appendChild(heart);
      setTimeout(function (n) { return function () { if (n.parentNode) n.parentNode.removeChild(n); }; }(heart), 1300);
    }
    if (navigator.vibrate) { try { navigator.vibrate(15); } catch (er) { /* 무시 */ } }
  }

  function openRename() {
    $('rename-input').value = state.profile ? state.profile.petName : '';
    $('rename-msg').textContent = '';
    $('rename').hidden = false;
    setTimeout(function () { $('rename-input').focus(); $('rename-input').select(); }, 100);
  }

  function saveRename() {
    var name = $('rename-input').value.trim();
    if (!name || name.length > 8) { $('rename-msg').textContent = MESSAGES.BAD_NAME; return; }
    api('customize', { petName: name }).then(function (res) {
      state.profile.petName = res.petName;
      cacheSet('main', { today: state.today, profile: state.profile });
      $('rename').hidden = true;
      toast('이제 이름은 \'' + res.petName + '\'!');
      renderCurrent();
    }).catch(function (err) {
      if (handleCommonError(err)) return;
      $('rename-msg').textContent = message(err);
    });
  }

  // ───────────────────────────── 오늘의 미션 ─────────────────────────────
  function loadDrafts() {
    var d = readJSON(DRAFT_KEY);
    state.drafts = d && d.date === kstToday() && d.user === state.name ? d.drafts : {};
  }
  var draftTimer;
  function flushDrafts() { clearTimeout(draftTimer); store.set(DRAFT_KEY, JSON.stringify({ date: kstToday(), user: state.name, drafts: state.drafts })); }
  function saveDrafts() { clearTimeout(draftTimer); draftTimer = setTimeout(flushDrafts, 300); }
  // 창을 닫거나 새로고침할 때 바로 저장
  window.addEventListener('pagehide', function () { if (draftTimer) flushDrafts(); });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden' && draftTimer) flushDrafts(); });

  function renderToday(data) {
    var panel = $('panel-mission');
    // 입력 중인 칸이 있으면 다시 그리지 않음 (키보드가 닫히는 문제 방지)
    var active = document.activeElement;
    if (active && panel.contains(active) && /INPUT|TEXTAREA/.test(active.tagName) && panel.childNodes.length) return;
    clear(panel);
    var wrap = h('div', { class: 'narrow' });
    panel.appendChild(wrap);
    var missions = data.missions || [];
    var done = missions.filter(function (m) { return m.submitted; }).length;

    wrap.appendChild(h('div', { class: 'page-head' },
      h('h1', { class: 'page-title' }, '오늘의 미션'),
      h('p', { class: 'page-sub' }, fmtLong(data.date) + ' · ' + greeting(missions.length, done))
    ));

    if (data.notStarted) {
      wrap.appendChild(emptyCard('곧 시작해요', (data.programStart ? fmtLong(data.programStart) + '에 ' : '') + '첫 미션이 열려요.'));
      return;
    }
    if (data.ended) {
      wrap.appendChild(emptyCard('여정을 모두 마쳤어요', '그동안 키운 젬미와 보석은 그대로 남아 있어요.',
        h('button', { class: 'btn btn-primary', type: 'button', onclick: function () { selectTab('home'); } }, '젬미 보러 가기')));
      return;
    }
    if (!missions.length) {
      wrap.appendChild(emptyCard('오늘은 쉬어 가는 날이에요', '방을 꾸미며 쉬어 가는 건 어때요?',
        h('button', { class: 'btn btn-primary', type: 'button', onclick: function () { selectTab('closet'); } }, '꾸미러 가기')));
      return;
    }
    if (missions.length > 1) {
      wrap.appendChild(h('div', { class: 'progress-today' },
        h('span', null, missions.length + '개 중 ' + done + '개 완료'),
        h('div', { class: 'bar' }, h('i', { style: 'width:' + Math.round(done / missions.length * 100) + '%' }))
      ));
    }
    missions.forEach(function (m) { wrap.appendChild(missionCard(m)); });
  }

  function greeting(total, done) {
    if (!total) return '오늘도 반가워요.';
    if (done === total) return '모두 마쳤어요!';
    if (done > 0) return '조금만 더 힘내요.';
    return '오늘의 보석을 모아 볼까요?';
  }

  function emptyCard(title, sub, action) {
    var p = state.profile;
    return h('div', { class: 'card empty' },
      h('div', { class: 'levelup-pet', style: 'width:120px;height:112px', html: ART.portrait({ stage: p ? p.stage : 1, crest: p ? p.crest : '시트린', equip: p ? p.equip : {} }) }),
      h('p', { class: 'empty-title' }, title), h('p', { class: 'empty-sub' }, sub), action || null);
  }

  function missionCard(m) {
    var g = GEM[m.gem] || GEMS[0];
    var exp = (EXP_PER_GEM[m.gem] || 10) * (m.qty || 1);
    var card = h('article', { class: 'card mission' + (m.submitted ? ' is-done' : ''), style: '--gem:' + g.color, id: 'mission-' + m.id });

    card.appendChild(h('div', { class: 'mission-meta' },
      h('span', { class: 'step-badge' }, m.step + (m.stepName ? ' · ' + m.stepName : '')),
      m.submitted ? h('span', { class: 'stamp' }, '완료') : gemChip(m.gem, m.qty, ' · +' + exp + ' EXP')
    ));
    card.appendChild(h('h2', { class: 'mission-title' }, m.title));
    if (m.content) card.appendChild(h('p', { class: 'mission-body' }, m.content));

    if (m.submitted) {
      card.appendChild(h('div', { class: 'done-box' },
        h('div', { class: 'done-row', html: gemSvg(m.gem) }, m.gem + ' ' + m.qty + '개 · +' + exp + ' EXP'),
        m.myAnswer ? h('p', { class: 'my-answer' }, m.myAnswer) : null
      ));
      return card;
    }

    var form = h('form', { class: 'mission-form', novalidate: true });
    var draft = state.drafts[m.id] || { answer: '', code: '' };
    state.drafts[m.id] = draft;
    var answerEl = null;
    var codeEl = null;

    if (m.answerType === '한줄') {
      answerEl = h('input', { class: 'input', type: 'text', maxlength: '100', placeholder: '한 줄로 적어 주세요', 'aria-label': '답변', enterkeyhint: 'done' });
    } else if (m.answerType === '서술') {
      answerEl = h('textarea', { class: 'textarea', maxlength: '1000', placeholder: '자유롭게 적어 주세요', 'aria-label': '답변' });
    }
    if (answerEl) {
      answerEl.value = draft.answer;
      var max = m.answerType === '한줄' ? 100 : 1000;
      var counter = h('p', { class: 'counter' }, draft.answer.length + ' / ' + max);
      answerEl.addEventListener('input', function () {
        draft.answer = answerEl.value;
        counter.textContent = answerEl.value.length + ' / ' + max;
        saveDrafts();
      });
      if (m.answerType === '서술') {
        answerEl.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) form.requestSubmit ? form.requestSubmit() : btn.click(); });
      }
      form.appendChild(answerEl);
      if (m.answerType === '서술') form.appendChild(h('div', { class: 'counter-row' }, h('span', { class: 'hint-inline' }, draft.answer ? '임시 저장됨' : ''), counter));
    }

    if (m.needCode) {
      form.appendChild(h('div', { class: 'code-row' },
        h('label', { class: 'label', for: 'code-' + m.id, style: 'margin:0' }, '현장코드'),
        h('button', { class: 'chip chip-btn', type: 'button', onclick: openScanner, html: ICON.qr }, 'QR 찍기')
      ));
      codeEl = h('input', { id: 'code-' + m.id, class: 'input code-input', type: 'text', inputmode: 'numeric', pattern: '[0-9]*', maxlength: '4', autocomplete: 'one-time-code', placeholder: '····' });
      codeEl.value = draft.code || '';
      codeEl.addEventListener('input', function () { codeEl.value = codeEl.value.replace(/\D/g, '').slice(0, 4); draft.code = codeEl.value; });
      form.appendChild(codeEl);
    }

    var msg = h('p', { class: 'form-msg', role: 'alert' });
    var label = m.answerType === '없음' && !m.needCode ? '완료하고 보석 받기' : '제출하고 보석 받기';
    var btn = h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, label);
    form.appendChild(msg);
    form.appendChild(btn);
    form.appendChild(h('p', { class: 'deadline' }, '오늘 자정(00:00)에 마감돼요'));

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (btn.disabled) return;
      msg.textContent = '';
      var answer = answerEl ? answerEl.value.trim() : '';
      var code = codeEl ? codeEl.value.trim() : '';
      if (answerEl && !answer) { msg.textContent = MESSAGES.EMPTY_ANSWER; answerEl.focus(); return; }
      if (codeEl && !/^\d{4}$/.test(code)) { msg.textContent = '현장코드 4자리를 입력하거나 QR을 찍어 주세요.'; codeEl.focus(); return; }
      if (document.activeElement) document.activeElement.blur();

      btn.disabled = true;
      clear(btn);
      btn.appendChild(h('span', { class: 'spinner' }));
      btn.appendChild(document.createTextNode('보내는 중'));

      submitMission(m, answer, code).catch(function (err) {
        btn.disabled = false;
        btn.textContent = label;
        if (handleCommonError(err)) return;
        if (err.code === 'EXPIRED' || err.code === 'ALREADY') { toast(message(err)); loadMain(true); return; }
        if (err.code === 'WRONG_CODE' && codeEl) { codeEl.value = ''; draft.code = ''; codeEl.focus(); }
        msg.textContent = message(err);
      });
    });

    card.appendChild(form);
    return card;
  }

  function submitMission(m, answer, code) {
    var before = state.profile ? { exp: state.profile.exp, levelStart: state.profile.levelStart, nextAt: state.profile.nextAt, level: state.profile.level } : null;
    return api('submit', { missionId: m.id, answer: answer, code: code }).then(function (res) {
      m.submitted = true;
      m.myAnswer = answer || '';
      delete state.drafts[m.id];
      saveDrafts();
      var gain = res.expGain || (EXP_PER_GEM[m.gem] || 10) * m.qty;
      // 화면 숫자는 바로 올려 두고, 정확한 값은 곧 서버에서 다시 받음
      if (state.profile) {
        var p = state.profile;
        p.exp += gain;
        p.todayDone = Math.min(p.todayTotal, p.todayDone + 1);
        p.total += res.qty || m.qty;
        p.totals[res.gem || m.gem] = (p.totals[res.gem || m.gem] || 0) + (res.qty || m.qty);
        if (p.todayNeedCode && m.needCode) p.todayNeedCode--;
      }
      state.mainAt = 0;
      state.gemsAt = 0;
      updateDots();
      showReward(res.gem || m.gem, res.qty || m.qty, gain, before, res.leveledUp);
      if (state.tab === 'mission') renderToday(state.today);
      return res;
    });
  }

  function showReward(gemKey, qty, exp, before, leveledUp) {
    var g = GEM[gemKey] || GEMS[0];
    var box = $('reward-gem');
    box.innerHTML = gemSvg(gemKey);
    box.style.animation = 'none'; void box.offsetWidth; box.style.animation = '';
    Array.prototype.forEach.call(document.querySelectorAll('.sparkles i'), function (i) {
      i.style.background = g.color; i.style.animation = 'none'; void i.offsetWidth; i.style.animation = '';
    });
    $('reward-title').textContent = gemKey + ' ' + qty + '개를 얻었어요';
    $('reward-sub').textContent = g.mean + ' 능력치가 올랐어요';
    $('reward-exp').textContent = '+' + exp + ' EXP';

    var fill = $('reward-bar');
    var label = $('reward-lv');
    if (before) {
      var span = Math.max(1, before.nextAt - before.levelStart);
      var from = (before.exp - before.levelStart) / span;
      var to = leveledUp ? 1 : Math.min(1, (before.exp + exp - before.levelStart) / span);
      fill.style.transition = 'none';
      fill.style.width = Math.round(from * 100) + '%';
      label.textContent = 'Lv.' + before.level;
      $('reward-progress').hidden = false;
      setTimeout(function () {
        fill.style.transition = '';
        fill.style.width = Math.round(to * 100) + '%';
        if (leveledUp) setTimeout(function () { label.textContent = 'LEVEL UP!'; label.classList.add('up'); }, 700);
        else label.classList.remove('up');
      }, 450);
    } else {
      $('reward-progress').hidden = true;
    }
    $('reward').hidden = false;
    $('reward-ok').focus();
    if (navigator.vibrate) { try { navigator.vibrate(30); } catch (e) { /* 무시 */ } }
  }

  function closeReward() {
    $('reward').hidden = true;
    $('reward-lv').classList.remove('up');
    loadMain(true);
  }

  // ───────────────────────────── 레벨업 화면 ─────────────────────────────
  function showLevelUp(seen, p, freshIds) {
    var leveled = p.level > seen.level;
    var evolved = p.stage > (seen.stage || 0);
    $('levelup-kicker').textContent = evolved ? 'EVOLUTION' : leveled ? 'LEVEL UP' : 'NEW ITEM';
    $('levelup-pet').innerHTML = ART.portrait({ stage: p.stage, crest: p.crest, equip: p.equip, mood: 'joy' });
    $('levelup-title').textContent = evolved ? p.petName + '가 \'' + p.stageName + '\'(으)로 진화했어요!' :
      leveled ? 'Lv.' + seen.level + ' → Lv.' + p.level : '새 아이템이 열렸어요!';
    $('levelup-sub').textContent = freshIds.length ? '새 아이템 ' + freshIds.length + '개를 꾸미기에서 써 보세요.' : '꾸준함이 힘이 되고 있어요.';
    var list = $('levelup-items');
    clear(list);
    freshIds.slice(0, 6).forEach(function (id) {
      var it = itemById(p, id);
      if (!it) return;
      list.appendChild(h('div', { class: 'ni' }, h('div', { class: 'thumb', html: thumbSvg(it) }), it.name));
    });
    $('levelup-go').hidden = !freshIds.length;
    $('levelup-close').textContent = '닫기';
    $('levelup-close').className = 'btn btn-ghost';
    var conf = $('confetti');
    clear(conf);
    if (!reduceMotion) {
      var colors = GEMS.map(function (g) { return g.color; });
      for (var i = 0; i < 40; i++) {
        conf.appendChild(h('i', { style: 'left:' + Math.random() * 100 + '%;background:' + colors[i % 5] + ';animation-duration:' + (1.8 + Math.random() * 1.6).toFixed(2) + 's;animation-delay:' + (Math.random() * 0.6).toFixed(2) + 's' }));
      }
    }
    $('levelup').hidden = false;
    $('levelup-close').focus();
    if (navigator.vibrate) { try { navigator.vibrate([30, 60, 30]); } catch (e) { /* 무시 */ } }
  }

  // ───────────────────────────── 꾸미기 ─────────────────────────────
  function openClosetAt(slot) {
    state.closet.mode = CHAR_SLOTS.indexOf(slot) >= 0 ? 'char' : 'room';
    state.closet.slot = slot;
    selectTab('closet');
  }

  function renderCloset(p) {
    var panel = $('panel-closet');
    var cl = state.closet;
    if (!cl.draft) cl.draft = Object.assign({}, p.equip);
    var keepScroll = window.scrollY;
    clear(panel);

    var left = h('div', { class: 'col col-sticky' });
    var right = h('div', { class: 'col' });
    panel.appendChild(h('div', { class: 'cols cols-closet' }, left, right));

    var preview = h('div', { class: 'scene closet-preview', html: ART.room({ equip: cl.draft, stage: p.stage, crest: p.crest, tod: timeOfDay(), label: '미리보기', viewBox: '0 46 360 200' }) });
    preview.appendChild(h('div', { class: 'scene-top' }, h('span', { class: 'lv-badge' }, 'Lv.' + p.level), h('span')));
    left.appendChild(preview);

    var unseen = unviewedIds(p);
    var seg = h('div', { class: 'seg', role: 'tablist' });
    [['char', '캐릭터'], ['room', '방']].forEach(function (m) {
      var hasNew = p.catalog.some(function (c) { return (m[0] === 'char' ? CHAR_SLOTS : ROOM_SLOTS).indexOf(c.slot) >= 0 && unseen.indexOf(c.id) >= 0; });
      seg.appendChild(h('button', { type: 'button', role: 'tab', 'aria-selected': cl.mode === m[0] ? 'true' : 'false', class: cl.mode === m[0] ? 'on' : '', onclick: function () {
        cl.mode = m[0];
        cl.slot = m[0] === 'char' ? 'hat' : 'wall';
        renderCloset(p);
      } }, m[1], hasNew ? h('i', { class: 'tab-dot inline' }) : null));
    });
    right.appendChild(seg);

    var slots = cl.mode === 'char' ? CHAR_SLOTS : ROOM_SLOTS;
    var chips = h('div', { class: 'slot-chips' });
    slots.forEach(function (slot) {
      var hasNew = p.catalog.some(function (c) { return c.slot === slot && unseen.indexOf(c.id) >= 0; });
      chips.appendChild(h('button', { type: 'button', class: cl.slot === slot ? 'on' : '', onclick: function () { cl.slot = slot; renderCloset(p); } },
        SLOT_NAMES[slot], hasNew ? h('i', { class: 'tab-dot' }) : null));
    });
    right.appendChild(chips);

    var items = p.catalog.filter(function (c) { return c.slot === cl.slot; });
    var got = items.filter(function (c) { return c.unlocked; }).length;
    right.appendChild(h('p', { class: 'page-sub', style: 'margin:0 2px' }, SLOT_NAMES[cl.slot] + ' ' + got + ' / ' + items.length + '개 모음'));

    var grid = h('div', { class: 'item-grid' });
    items.forEach(function (it) {
      var cls = 'item' + (it.unlocked ? '' : ' locked') + (cl.draft[it.slot] === it.id ? ' sel' : '');
      grid.appendChild(h('button', {
        type: 'button', class: cls, 'aria-pressed': cl.draft[it.slot] === it.id ? 'true' : 'false',
        'aria-label': it.name + (it.unlocked ? '' : ', 잠김: ' + condText(it)),
        onclick: function () {
          if (!it.unlocked) { toast(condText(it) + '을(를) 모으면 열려요 (' + it.have + '/' + it.need + ')'); return; }
          cl.draft[it.slot] = it.id;
          renderCloset(p);
        }
      },
        h('div', { class: 'thumb', html: thumbSvg(it) }),
        it.unlocked ? null : h('span', { class: 'lock', html: ICON.lock }),
        unseen.indexOf(it.id) >= 0 ? h('span', { class: 'new' }, 'NEW') : null,
        h('span', { class: 'name' }, it.name),
        it.unlocked ? null : h('span', { class: 'cond' }, condText(it)),
        it.unlocked ? null : h('span', { class: 'mini-bar' }, h('i', { style: 'width:' + Math.round(it.have / it.need * 100) + '%' }))
      ));
    });
    right.appendChild(grid);

    var dirty = Object.keys(cl.draft).some(function (k) { return cl.draft[k] !== p.equip[k]; });
    if (dirty) {
      var saveBtn = h('button', { class: 'btn btn-primary', type: 'button' }, '이대로 저장');
      saveBtn.addEventListener('click', function () {
        saveBtn.disabled = true;
        var prev = Object.assign({}, p.equip);
        p.equip = Object.assign({}, cl.draft); // 먼저 반영하고 실패하면 되돌림
        toast(p.petName + '가 좋아해요!');
        renderCloset(p);
        api('customize', { equip: cl.draft }).then(function (res) {
          p.equip = res.equip;
          cacheSet('main', { today: state.today, profile: p });
        }).catch(function (err) {
          p.equip = prev;
          if (handleCommonError(err)) return;
          toast('저장하지 못했어요. ' + message(err));
          if (state.tab === 'closet') renderCloset(p);
        });
      });
      right.appendChild(h('div', { class: 'save-bar' },
        h('button', { class: 'btn btn-ghost', type: 'button', onclick: function () { cl.draft = Object.assign({}, p.equip); renderCloset(p); } }, '되돌리기'),
        saveBtn
      ));
    }

    window.scrollTo(0, keepScroll);
    markViewed(items.filter(function (c) { return c.unlocked; }).map(function (c) { return c.id; }));
  }

  // ───────────────────────────── 보석함 ─────────────────────────────
  function renderGems() {
    var panel = $('panel-gems');
    var data = state.gems;
    var p = state.profile;
    var totals = data.totals || {};
    clear(panel);
    var left = h('div', { class: 'col' });
    var right = h('div', { class: 'col' });
    panel.appendChild(h('div', { class: 'page-head' },
      h('h1', { class: 'page-title' }, '보석함'),
      h('p', { class: 'page-sub' }, (state.name ? state.name + '님이 ' : '') + '하루하루 모은 보석이에요.')
    ));
    panel.appendChild(h('div', { class: 'cols' }, left, right));

    var stack = h('div', { class: 'gem-stack' });
    GEMS.forEach(function (g) { if (totals[g.key] > 0) stack.insertAdjacentHTML('beforeend', gemSvg(g.key)); });
    var totalNum = h('span', null, '0');
    left.appendChild(h('div', { class: 'card gem-total' },
      h('div', null, h('p', { class: 'gem-total-label' }, '내 보석'), h('p', { class: 'gem-total-num' }, totalNum, h('small', null, '개'))),
      stack
    ));
    countUp(totalNum, data.total || 0, lastHome.total === null ? 0 : lastHome.total);
    lastHome.total = data.total || 0;

    var grid = h('div', { class: 'gem-grid' });
    GEMS.forEach(function (g) {
      var n = totals[g.key] || 0;
      grid.appendChild(h('div', { class: 'card gem-card' + (n ? '' : ' zero') },
        h('span', { html: gemSvg(g.key) }),
        h('div', null, h('p', { class: 'gem-name' }, g.key), h('p', { class: 'gem-mean' }, g.mean)),
        h('span', { class: 'gem-count' }, String(n))
      ));
    });
    left.appendChild(grid);

    var together = h('span', null, '0');
    left.appendChild(h('div', { class: 'card together' },
      h('span', { html: gemSvg('다이아몬드') }),
      h('div', null, h('p', { class: 't-label' }, '우리가 함께 모은 보석'), h('p', { class: 't-num' }, together, '개'))
    ));
    countUp(together, Number(data.together || 0));

    var earned = BADGES.filter(function (b) { return b.test(p); }).length;
    var badges = h('div', { class: 'badge-grid' });
    BADGES.forEach(function (b) {
      var on = b.test(p);
      badges.appendChild(h('div', { class: 'medal' + (on ? '' : ' off'), html: medalSvg(b.color), title: b.name }, b.name));
    });
    var owned = p.catalog.filter(function (c) { return c.unlocked && !/_none$/.test(c.id); }).length;
    var all = p.catalog.filter(function (c) { return !/_none$/.test(c.id); }).length;
    left.appendChild(h('div', { class: 'card' },
      h('div', { class: 'card-head' }, h('h3', null, '업적'), h('span', null, earned + ' / ' + BADGES.length)),
      badges,
      h('div', { class: 'exp-row', style: 'margin:16px 0 6px' }, h('span', null, '아이템 도감'), h('span', null, owned + ' / ' + all)),
      h('div', { class: 'bar' }, h('i', { style: 'width:' + Math.round(owned / all * 100) + '%' }))
    ));

    renderHistoryInto(right, state.history, p);
  }

  function renderHistoryInto(col, data, p) {
    var grouped = groupByDate(data.items || []);
    var steps = h('div', { class: 'card' }, h('div', { class: 'card-head' }, h('h3', null, '성장 기록'), h('span', null, '연속 ' + (p.streak || 0) + '일 · 최고 ' + (p.bestStreak || 0) + '일')));
    (data.steps || []).forEach(function (s) {
      var pct = s.total ? Math.round(s.done / s.total * 100) : 0;
      steps.appendChild(h('div', { class: 'step-item' },
        h('div', { class: 'step-head' }, h('b', null, s.step + (s.name ? ' · ' + s.name : '')), h('span', null, s.total ? s.done + ' / ' + s.total : '아직 시작 전')),
        h('div', { class: 'bar' }, h('i', { style: 'width:' + pct + '%' }))
      ));
    });
    col.appendChild(steps);
    col.appendChild(calendarCard(data, grouped));

    var dates = Object.keys(grouped).sort().reverse();
    var list = h('div', { class: 'card', style: 'padding:6px 18px' });
    col.appendChild(h('h2', { class: 'section-title' }, '보석 기록'));
    if (!dates.length) {
      list.appendChild(h('p', { class: 'muted', style: 'padding:12px 0' }, '첫 보석을 모으면 여기에 기록돼요.'));
      col.appendChild(list);
      return;
    }
    var ul = h('ul', { class: 'timeline' });
    var shown = 14;
    function draw() {
      clear(ul);
      dates.slice(0, shown).forEach(function (d) {
        var gems = h('div', { class: 't-gems' });
        grouped[d].forEach(function (it) {
          gems.appendChild(gemChip(it.gem, it.qty));
          if (it.special) gems.appendChild(h('span', { class: 'chip' }, '특별 지급'));
        });
        ul.appendChild(h('li', null, h('span', { class: 't-date' }, fmtShort(d)), gems));
      });
    }
    draw();
    list.appendChild(ul);
    if (dates.length > shown) {
      var more = h('button', { class: 'btn btn-ghost btn-block btn-sm', type: 'button', style: 'margin:8px 0 10px' }, '더 보기');
      more.addEventListener('click', function () { shown += 30; draw(); if (shown >= dates.length) more.remove(); });
      list.appendChild(more);
    }
    col.appendChild(list);
  }

  function groupByDate(items) {
    var out = {};
    items.forEach(function (it) { if (it.date) (out[it.date] = out[it.date] || []).push(it); });
    return out;
  }

  function calendarCard(data, grouped) {
    var month = state.calMonth || data.date.slice(0, 7);
    var minMonth = (data.programStart || data.date).slice(0, 7);
    var maxMonth = data.date.slice(0, 7);
    if (month < minMonth) month = minMonth;
    if (month > maxMonth) month = maxMonth;
    state.calMonth = month;
    var y = Number(month.slice(0, 4));
    var mo = Number(month.slice(5, 7));
    var first = new Date(Date.UTC(y, mo - 1, 1));
    var daysIn = new Date(Date.UTC(y, mo, 0)).getUTCDate();

    var card = h('div', { class: 'card' });
    card.appendChild(h('div', { class: 'cal-head' },
      h('button', { class: 'cal-nav', type: 'button', 'aria-label': '이전 달', disabled: month <= minMonth, onclick: function () { moveMonth(-1); } }, '‹'),
      h('b', null, y + '년 ' + mo + '월'),
      h('button', { class: 'cal-nav', type: 'button', 'aria-label': '다음 달', disabled: month >= maxMonth, onclick: function () { moveMonth(1); } }, '›')
    ));
    var grid = h('div', { class: 'cal' });
    DOW.forEach(function (d) { grid.appendChild(h('span', { class: 'dow' }, d)); });
    for (var i = 0; i < first.getUTCDay(); i++) grid.appendChild(h('span', { class: 'day out' }));
    for (var d = 1; d <= daysIn; d++) {
      var key = month + '-' + ('0' + d).slice(-2);
      var list = grouped[key] || [];
      var dots = h('span', { class: 'dots' });
      var seen = {};
      list.forEach(function (it) {
        if (seen[it.gem] || Object.keys(seen).length >= 4) return;
        seen[it.gem] = true;
        dots.appendChild(h('i', { style: 'background:' + ((GEM[it.gem] || {}).color || '#BDB5A8') }));
      });
      var cls = 'day' + (list.length ? ' has' : '') + (key === data.date ? ' today' : '') +
        ((data.programStart && key < data.programStart) || key > data.date ? ' out' : '');
      grid.appendChild(h('span', { class: cls, 'aria-label': fmtLong(key) + (list.length ? ', 보석 ' + list.length + '번' : '') }, String(d), dots));
    }
    card.appendChild(grid);
    return card;
  }

  function moveMonth(step) {
    var p = state.calMonth.split('-').map(Number);
    state.calMonth = new Date(Date.UTC(p[0], p[1] - 1 + step, 1)).toISOString().slice(0, 7);
    renderGems();
  }

  // ───────────────────────────── QR 출석 ─────────────────────────────
  function captureQRFromUrl() {
    var params = new URLSearchParams(location.search);
    var code = (params.get('c') || '').replace(/\D/g, '');
    if (code.length === 4) {
      setQR({ c: code, m: params.get('m') || '', t: Date.now() });
      params.delete('c'); params.delete('m');
      var rest = params.toString();
      try { history.replaceState(null, '', location.pathname + (rest ? '?' + rest : '') + location.hash); } catch (e) { /* 무시 */ }
    } else if (session) {
      try {
        var saved = JSON.parse(session.getItem(QR_KEY) || 'null');
        if (saved && Date.now() - saved.t < 30 * 60e3) state.qr = saved;
      } catch (e) { /* 무시 */ }
    }
  }

  function setQR(qr) {
    state.qr = qr;
    if (session) { try { if (qr) session.setItem(QR_KEY, JSON.stringify(qr)); else session.removeItem(QR_KEY); } catch (e) { /* 무시 */ } }
  }

  function parseQRText(text) {
    var code = '';
    var mission = '';
    try {
      var u = new URL(text);
      code = (u.searchParams.get('c') || '').replace(/\D/g, '');
      mission = u.searchParams.get('m') || '';
    } catch (e) {
      code = String(text).replace(/\D/g, '');
    }
    return code.length === 4 ? { c: code, m: mission, t: Date.now() } : null;
  }

  /** 서버에서 받은 오늘 미션으로 처리합니다. 답변이 없는 미션은 바로 제출, 답변이 있는 미션은 코드만 채웁니다. */
  function processQR() {
    var qr = state.qr;
    if (!qr || state.qrBusy || !state.today || !state.mainAt) return;
    if (Date.now() - qr.t > 30 * 60e3) { setQR(null); return; }
    var pending = (state.today.missions || []).filter(function (m) { return m.needCode && !m.submitted && (!qr.m || m.id === qr.m); });
    if (!pending.length) {
      setQR(null);
      var any = (state.today.missions || []).some(function (m) { return m.needCode; });
      toast(any ? '오늘 출석은 이미 완료했어요.' : '오늘은 QR 출석 미션이 없어요.');
      return;
    }
    state.qrBusy = true;
    if (state.tab !== 'mission') selectTab('mission');
    var auto = pending.filter(function (m) { return m.answerType === '없음'; });
    var manual = pending.filter(function (m) { return m.answerType !== '없음'; });
    manual.forEach(function (m) { state.drafts[m.id] = Object.assign(state.drafts[m.id] || { answer: '' }, { code: qr.c }); });
    if (!auto.length) {
      state.qrBusy = false;
      setQR(null);
      renderToday(state.today);
      toast('현장코드를 채웠어요. 답변을 적고 제출해 주세요.');
      return;
    }
    toast('QR 출석 확인 중…');
    var chain = Promise.resolve();
    auto.forEach(function (m) {
      chain = chain.then(function () {
        return submitMission(m, '', qr.c).catch(function (err) {
          if (handleCommonError(err)) throw err;
          if (err.code === 'ALREADY') { m.submitted = true; return; }
          toast(err.code === 'WRONG_CODE' ? 'QR 시간이 지났어요. 교육장 화면의 최신 QR을 다시 찍어 주세요.' : message(err));
        });
      });
    });
    chain.catch(function () { /* 처리됨 */ }).then(function () {
      state.qrBusy = false;
      setQR(null);
      if (state.tab === 'mission' && state.today) renderToday(state.today);
    });
  }

  var scan = { stream: null, timer: null, detector: null };

  function openScanner() {
    $('scanner').hidden = false;
    var view = $('scan-view');
    var msg = $('scan-msg');
    view.classList.remove('off');
    msg.textContent = '교육장 화면의 QR을 네모 안에 비춰 주세요.';
    var supported = 'BarcodeDetector' in window && navigator.mediaDevices && navigator.mediaDevices.getUserMedia;
    if (!supported) {
      view.classList.add('off');
      msg.textContent = /iPhone|iPad/i.test(navigator.userAgent)
        ? '아이폰은 기본 카메라 앱으로 교육장 QR을 비추면 바로 출석돼요. 또는 QR 아래 숫자를 직접 입력하세요.'
        : '이 브라우저는 앱 안에서 QR을 읽을 수 없어요. 휴대폰 기본 카메라로 QR을 비추거나, QR 아래 숫자를 직접 입력하세요.';
      return;
    }
    try { scan.detector = new window.BarcodeDetector({ formats: ['qr_code'] }); } catch (e) { scan.detector = null; }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }).then(function (stream) {
      scan.stream = stream;
      var video = $('scan-video');
      video.srcObject = stream;
      return video.play();
    }).then(function () {
      scan.timer = setInterval(scanFrame, 300);
    }).catch(function () {
      view.classList.add('off');
      msg.textContent = '카메라를 쓸 수 없어요. 휴대폰 기본 카메라로 QR을 비추거나, QR 아래 숫자를 직접 입력하세요.';
    });
  }

  function scanFrame() {
    var video = $('scan-video');
    if (!scan.detector || video.readyState < 2) return;
    scan.detector.detect(video).then(function (codes) {
      if (!codes || !codes.length) return;
      var qr = parseQRText(codes[0].rawValue || '');
      if (!qr) { $('scan-msg').textContent = 'PROJECT ME 출석 QR이 아니에요.'; return; }
      closeScanner();
      if (navigator.vibrate) { try { navigator.vibrate(40); } catch (e) { /* 무시 */ } }
      setQR(qr);
      if (state.today && state.mainAt) processQR(); else loadMain(true);
    }).catch(function () { /* 다음 프레임 */ });
  }

  function closeScanner() {
    $('scanner').hidden = true;
    clearInterval(scan.timer);
    if (scan.stream) scan.stream.getTracks().forEach(function (t) { t.stop(); });
    scan.stream = null;
  }

  // ───────────────────────────── 자정·복귀 처리 ─────────────────────────────
  // 화면은 자정에 다시 불러오기만 합니다. 실제 마감 판정은 서버가 합니다.
  var loadedDay = kstToday();
  function newDayCheck() {
    if (kstToday() === loadedDay) return false;
    loadedDay = kstToday();
    resetData();
    state.drafts = {};
    store.del(DRAFT_KEY);
    return true;
  }

  function scheduleMidnight() {
    setTimeout(function () {
      if (newDayCheck() && !$('screen-main').hidden) { renderCurrent(); refresh(true); toast('새로운 하루가 시작됐어요'); }
      scheduleMidnight();
    }, msToKstMidnight() + 1500);
  }

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'visible' || $('screen-main').hidden) return;
    if (newDayCheck()) renderCurrent();
    refresh(false); // 1분 넘게 지났으면 새로 받음
  });

  // ───────────────────────────── 미리보기용 가짜 서버 (?mock) ─────────────────────────────
  var mock = null;
  function mockApi(action, data) {
    var today = kstToday();
    if (!mock) {
      var d = function (n) { return new Date(parseKey(today).getTime() - n * 86400e3).toISOString().slice(0, 10); };
      mock = {
        missions: [
          { id: 'M001', step: 'STEP 01', stepName: 'FIND ME', title: '출석하기', content: '교육장 화면의 QR을 찍거나 현장코드 4자리를 입력해 주세요.', answerType: '없음', gem: '시트린', qty: 1, needCode: true, code: '4827', submitted: false, myAnswer: '' },
          { id: 'M002', step: 'STEP 01', stepName: 'FIND ME', title: '나를 소개하는 단어', content: '지금의 나를 설명하는 단어를 세 개 적어 주세요.', answerType: '한줄', gem: '페리도트', qty: 1, needCode: false, submitted: false, myAnswer: '' }
        ],
        items: [
          [9, '시트린'], [9, '페리도트'], [8, '시트린'], [7, '사파이어'], [6, '시트린'], [6, '루비'], [5, '시트린'], [5, '페리도트'],
          [3, '사파이어'], [3, '시트린'], [2, '시트린'], [2, '루비'], [1, '시트린'], [1, '페리도트'], [1, '사파이어']
        ].map(function (a) { return { date: d(a[0]), step: 'STEP 01', gem: a[1], qty: 1 }; }),
        start: d(20),
        equip: { hat: 'hat_sprout', face: 'face_blush', body: 'body_none', hand: 'hand_pencil', wall: 'wall_cream', floor: 'floor_wood', left: 'left_plant', right: 'right_none', deco: 'deco_window' },
        petName: '젬미'
      };
    }
    var delay = MOCK_DELAY;
    var wait = function (fn) { return new Promise(function (res, rej) { setTimeout(function () { try { res(Object.assign({ ok: true }, fn())); } catch (e) { rej(e); } }, delay); }); };
    var totals = function () { var t = {}; GEMS.forEach(function (g) { t[g.key] = 0; }); mock.items.forEach(function (it) { t[it.gem] += it.qty; }); return t; };
    var expOf = function (t) { var e = 0; Object.keys(t).forEach(function (k) { e += (EXP_PER_GEM[k] || 10) * t[k]; }); return e; };
    var lvl = function (exp) { var l = 1, s = 0, n = 20; while (exp >= s + n && l < 30) { s += n; l++; n = 20 + 10 * (l - 1); } return { level: l, levelStart: s, nextAt: s + n }; };
    var CAT = [
      ['hat_none', 'hat', '없음', 'free'], ['hat_beanie', 'hat', '노란 털모자', 'free'], ['hat_sprout', 'hat', '새싹 머리핀', 'gem', '페리도트', 2], ['hat_ribbon', 'hat', '빨간 리본', 'gem', '루비', 2], ['hat_cap', 'hat', '학사모', 'gem', '사파이어', 3], ['hat_wizard', 'hat', '마법사 모자', 'level', '', 8], ['hat_crown', 'hat', '보석 왕관', 'gem', '다이아몬드', 2],
      ['face_none', 'face', '없음', 'free'], ['face_blush', 'face', '볼터치', 'free'], ['face_glasses', 'face', '동그란 안경', 'gem', '사파이어', 1], ['face_star', 'face', '별 스티커', 'level', '', 5], ['face_shades', 'face', '선글라스', 'gem', '루비', 3],
      ['body_none', 'body', '없음', 'free'], ['body_scarf', 'body', '초록 스카프', 'gem', '페리도트', 4], ['body_cape', 'body', '노란 망토', 'gem', '시트린', 5], ['body_hood', 'body', '파란 후드', 'gem', '사파이어', 5], ['body_hero', 'body', '히어로 망토', 'gem', '루비', 5], ['body_robe', 'body', '별빛 로브', 'level', '', 12],
      ['hand_none', 'hand', '없음', 'free'], ['hand_pencil', 'hand', '연필', 'gem', '시트린', 2], ['hand_book', 'hand', '책', 'gem', '사파이어', 2], ['hand_magnifier', 'hand', '돋보기', 'gem', '페리도트', 3], ['hand_flag', 'hand', '깃발', 'gem', '루비', 4], ['hand_trophy', 'hand', '트로피', 'gem', '다이아몬드', 1],
      ['wall_cream', 'wall', '크림 벽지', 'free'], ['wall_stripe', 'wall', '민트 줄무늬', 'gem', '페리도트', 3], ['wall_sunset', 'wall', '노을 벽지', 'streak', '', 5], ['wall_night', 'wall', '밤하늘 벽지', 'gem', '사파이어', 6],
      ['floor_wood', 'floor', '나무 바닥', 'free'], ['floor_check', 'floor', '체크 타일', 'gem', '시트린', 4], ['floor_grass', 'floor', '잔디', 'gem', '페리도트', 6],
      ['left_none', 'left', '없음', 'free'], ['left_plant', 'left', '화분', 'gem', '페리도트', 1], ['left_lamp', 'left', '스탠드', 'gem', '시트린', 3], ['left_shelf', 'left', '책장', 'gem', '사파이어', 4],
      ['right_none', 'right', '없음', 'free'], ['right_sofa', 'right', '소파', 'level', '', 4], ['right_bed', 'right', '침대', 'level', '', 6], ['right_cabinet', 'right', '보석 진열장', 'gem', '다이아몬드', 3],
      ['deco_window', 'deco', '창문', 'free'], ['deco_frame', 'deco', '액자', 'level', '', 3], ['deco_clock', 'deco', '시계', 'streak', '', 3], ['deco_garland', 'deco', '별 가랜드', 'level', '', 7], ['deco_poster', 'deco', '슬로건 포스터', 'gem', '시트린', 7]
    ];
    function profile() {
      var t = totals();
      var total = mock.items.reduce(function (s, it) { return s + it.qty; }, 0);
      var exp = expOf(t);
      var L = lvl(exp);
      var stage = L.level >= 15 ? 4 : L.level >= 10 ? 3 : L.level >= 6 ? 2 : L.level >= 3 ? 1 : 0;
      var names = ['원석', '꼬마 젬미', '젬미', '빛나는 젬미', '전설의 젬미'];
      var mins = [1, 3, 6, 10, 15];
      var best = 4;
      var catalog = CAT.map(function (a) {
        var it = { id: a[0], slot: a[1], name: a[2], type: a[3], gem: a[4] || '', need: a[5] || 0 };
        var have = it.type === 'gem' ? t[it.gem] : it.type === 'level' ? L.level : it.type === 'streak' ? best : 0;
        it.unlocked = it.type === 'free' || have >= it.need;
        it.have = Math.min(have || 0, it.need);
        return it;
      });
      var crest = GEMS.slice().sort(function (a, b) { return t[b.key] - t[a.key]; })[0].key;
      var done = mock.missions.filter(function (m) { return m.submitted; }).length;
      return {
        name: state.name, petName: mock.petName, level: L.level, exp: exp, levelStart: L.levelStart, nextAt: L.nextAt, maxLevel: 30,
        stage: stage, stageName: names[stage], nextStage: stage < 4 ? { min: mins[stage + 1], name: names[stage + 1] } : null,
        crest: crest, totals: t, total: total, streak: 2, bestStreak: best, days: 8, equip: Object.assign({}, mock.equip), catalog: catalog,
        todayTotal: mock.missions.length, todayDone: done, todayNeedCode: mock.missions.filter(function (m) { return m.needCode && !m.submitted; }).length
      };
    }
    function todayData() {
      return { date: today, name: state.name || '홍길동', notice: '', programStart: mock.start, missions: JSON.parse(JSON.stringify(mock.missions)).map(function (m) { delete m.code; return m; }) };
    }
    function gemsData() {
      var total = mock.items.reduce(function (s, it) { return s + it.qty; }, 0);
      return { name: state.name, totals: totals(), total: total, recent: mock.items.slice().reverse().slice(0, 5), together: 1284 + total };
    }
    function historyData() {
      return { date: today, programStart: mock.start, items: mock.items,
        steps: [{ step: 'STEP 01', name: 'FIND ME', done: mock.items.length, total: 20 }, { step: 'STEP 02', name: '', done: 0, total: 0 }, { step: 'STEP 03', name: '', done: 0, total: 0 }] };
    }

    if (action === 'login') {
      if (data.pin !== '1234' || !validBirth(data.birth || '')) return new Promise(function (_, rej) { setTimeout(function () { rej(apiError('AUTH_FAIL')); }, delay); });
      return wait(function () { return { token: 'mock-token-0000000000000000000000000000', name: data.name }; });
    }
    if (action === 'logout') return wait(function () { return {}; });
    if (action === 'signupCheck') {
      if (data.code !== '123456') return new Promise(function (_, r) { setTimeout(function () { r(apiError('BAD_SIGNUP_CODE')); }, delay); });
      return wait(function () { return { approval: false, className: '월수반' }; });
    }
    if (action === 'signup') {
      if (data.code !== '123456') return new Promise(function (_, r) { setTimeout(function () { r(apiError('BAD_SIGNUP_CODE')); }, delay); });
      if (weakPin(data.pin)) return new Promise(function (_, r) { setTimeout(function () { r(apiError('WEAK_PIN')); }, delay); });
      return wait(function () { return { pending: false, token: 'mock-token-0000000000000000000000000000', name: data.name }; });
    }
    if (action === 'bootstrap') return wait(function () { return { today: todayData(), profile: profile() }; });
    if (action === 'gemsAll') return wait(function () { return { gems: gemsData(), history: historyData() }; });
    if (action === 'submit') {
      var m = mock.missions.filter(function (x) { return x.id === data.missionId; })[0];
      var rej = function (c) { return new Promise(function (_, r) { setTimeout(function () { r(apiError(c)); }, delay); }); };
      if (!m) return rej('EXPIRED');
      if (m.submitted) return rej('ALREADY');
      if (m.needCode && data.code !== m.code) return rej('WRONG_CODE');
      return wait(function () {
        var before = lvl(expOf(totals())).level;
        m.submitted = true; m.myAnswer = data.answer || '';
        mock.items.push({ date: today, step: m.step, gem: m.gem, qty: m.qty });
        var after = lvl(expOf(totals())).level;
        return { gem: m.gem, qty: m.qty, totals: totals(), expGain: (EXP_PER_GEM[m.gem] || 10) * m.qty, level: after, leveledUp: after > before };
      });
    }
    if (action === 'customize') {
      return wait(function () {
        if (data.equip) mock.equip = Object.assign(mock.equip, data.equip);
        if (data.petName) mock.petName = data.petName;
        return { equip: Object.assign({}, mock.equip), petName: mock.petName };
      });
    }
    return Promise.reject(apiError('BAD_REQUEST'));
  }
  var MOCK_DELAY = Number((location.search.match(/[?&]delay=(\d+)/) || [])[1] || 300);

  // ───────────────────────────── 시작 ─────────────────────────────
  function boot() {
    $('boot-gem').innerHTML = gemSvg('시트린');
    captureQRFromUrl();
    loadDrafts();
    initLogin();
    initMain();
    scheduleMidnight();
    if (MOCK) document.title = 'PROJECT ME (미리보기)';
    if (navigator.onLine === false) setOffline(true);

    if (state.token) {
      enterMain(); // 저장된 내용이 있으면 바로 보이고, 없으면 뼈대가 보입니다
    } else {
      setTimeout(function () { showLogin(MOCK ? '미리보기: 아무 이름 + 생년월일 + 1234 · 가입코드 123456' : ''); }, 250);
    }

    if ('serviceWorker' in navigator && location.protocol === 'https:' && !MOCK) {
      navigator.serviceWorker.register('sw.js').catch(function () { /* 무시 */ });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
