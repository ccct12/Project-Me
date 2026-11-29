/* PROJECT ME — 관리자 화면 (휴대폰·PC)
 * 강사 계정으로 로그인 → 현황 / 미션 / 수강생 / 출석 QR / 설정
 * 미리보기: admin.html?mock  (아이디 nowon, 비밀번호 아무거나 8자 이상)
 */
(function () {
  'use strict';

  var CFG = window.PM_CONFIG || {};
  var API_URL = CFG.API_URL || '';
  var MOCK = /[?&]mock\b/.test(location.search);
  var TOKEN_KEY = 'pm_staff_v1';
  var SITE = new URL('./', location.href).href; // 수강생 사이트 = 같은 폴더
  var GEM_COLOR = { 시트린: '#F5B700', 페리도트: '#8BC34A', 사파이어: '#3F6FD8', 루비: '#D9304F', 다이아몬드: '#9FD8F0' };
  var DOW = ['일', '월', '화', '수', '목', '금', '토'];

  var S = { token: null, me: null, classes: [], steps: [], gems: [], tab: 'dash', cache: {}, filters: { mClass: '', mWhen: 'up', sClass: '', sStatus: '', q: '' } };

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
      else if (k === 'text') el.textContent = v;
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
  function gemDot(g) { return h('span', { class: 'gem-dot', style: 'background:' + (GEM_COLOR[g] || '#ccc') }); }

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
    var w = new Date(d + 'T00:00:00Z').getUTCDay();
    return Number(p[1]) + '/' + Number(p[2]) + ' (' + DOW[w] + ')';
  }
  function kTime(ms) {
    if (!ms) return '-';
    var d = new Date(ms + 9 * 3600e3);
    return (d.getUTCMonth() + 1) + '/' + d.getUTCDate() + ' ' + ('0' + d.getUTCHours()).slice(-2) + ':' + ('0' + d.getUTCMinutes()).slice(-2);
  }
  function todayKey() { return new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); }
  function className(id) { var c = S.classes.find(function (x) { return x.id === id; }); return c ? c.name : (id || '반 없음'); }
  function stepLabel(st) { var o = S.steps.find(function (x) { return x.step === st; }); return st + (o && o.name ? ' · ' + o.name : ''); }

  // ───────────────────────────── 서버 ─────────────────────────────
  var MSG = {
    AUTH_FAIL: '아이디 또는 비밀번호가 맞지 않아요.',
    LOCKED: '여러 번 틀려서 잠겼어요. 잠시 후 다시 시도하세요.',
    INVALID_TOKEN: '로그인이 끝났어요. 다시 로그인해 주세요.',
    FORBIDDEN: '담당 반이 아니라서 바꿀 수 없어요.',
    BAD_INPUT: '입력을 확인해 주세요.',
    NOT_FOUND: '이미 지워졌거나 없는 항목이에요. 새로고침해 주세요.',
    HAS_SUBMISSIONS: '제출 기록이 있는 미션은 지울 수 없어요. 대신 "공개"를 끄세요.',
    WEAK_PW: '비밀번호는 영문과 숫자를 섞어 8자 이상으로 해 주세요.',
    BUSY: '다른 작업과 겹쳤어요. 잠시 후 다시 눌러 주세요.',
    CONFIG: 'config.js의 API_URL을 먼저 설정해 주세요.',
    NETWORK: '서버에 연결할 수 없어요. 인터넷을 확인해 주세요.',
    SERVER: '서버 오류가 났어요. 잠시 후 다시 시도하세요.',
    BAD_REQUEST: '서버 버전이 맞지 않아요. Apps Script를 새 버전으로 배포했는지 확인하세요.'
  };
  function errText(e) {
    var m = MSG[e.code] || MSG.SERVER;
    if (e.code === 'BAD_INPUT' && e.data && e.data.field) m = e.data.field + ' 칸을 확인해 주세요.';
    if (e.code === 'LOCKED' && e.data && e.data.minutes) m = '여러 번 틀려서 ' + e.data.minutes + '분 동안 잠겼어요.';
    if (e.code === 'AUTH_FAIL' && e.data && e.data.left > 0 && e.data.left < 3) m += ' (' + e.data.left + '번 더 틀리면 잠겨요)';
    return m;
  }
  function err(code, data) { var e = new Error(code); e.code = code; e.data = data || {}; return e; }

  function api(action, data, quiet) {
    var body = Object.assign({ action: action, token: S.token, device: matchMedia('(min-width: 960px)').matches ? 'PC' : '모바일' }, data || {});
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
      if (e.code === 'INVALID_TOKEN' && action !== 'aLogin') { logoutLocal(); showLogin(MSG.INVALID_TOKEN); }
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
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (!$('kiosk').hidden) closeKiosk(); else if (!$('modal').hidden) closeModal();
    });
    window.addEventListener('popstate', function () {
      var t = (location.hash.match(/tab=(\w+)/) || [])[1];
      if (t && t !== S.tab && S.me) go(t, true);
    });
    kioskInit();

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
      S.me = r.me; S.classes = r.classes; S.steps = r.steps; S.gems = r.gems;
      $('login').hidden = true;
      $('shell').hidden = false;
      $('who').textContent = r.me.name + ' · ' + r.me.role;
      var t = (location.hash.match(/tab=(\w+)/) || [])[1];
      go(t || 'dash', true);
    }).catch(function (e) {
      if (e.code !== 'INVALID_TOKEN') showLogin(errText(e));
    });
  }

  // ───────────────────────────── 탭 ─────────────────────────────
  function go(tab, noPush) {
    if (tab === 'qr') { openKiosk(); return; }
    S.tab = tab;
    Array.prototype.forEach.call(document.querySelectorAll('#nav button'), function (b) {
      b.classList.toggle('on', b.getAttribute('data-tab') === tab);
    });
    if (!noPush) try { history.pushState(null, '', '#tab=' + tab); } catch (e) { /* 무시 */ }
    var c = clear($('content'));
    window.scrollTo(0, 0);
    ({ dash: renderDash, missions: renderMissions, students: renderStudents, settings: renderSettings })[tab](c);
  }
  function refresh() { go(S.tab, true); }

  function skeleton(c, n) { for (var i = 0; i < (n || 4); i++) c.appendChild(h('div', { class: 'skel' })); }

  // 같은 데이터를 다시 받는 동안 이전 화면을 먼저 보여 줍니다.
  function load(key, action, data, draw, c) {
    var hit = S.cache[key];
    if (hit) draw(hit); else skeleton(c);
    return api(action, data, !!hit).then(function (r) {
      S.cache[key] = r;
      if (S.tab && c.isConnected) { clear(c); draw(r); }
      return r;
    }).catch(function (e) { if (!hit && c.isConnected) { clear(c); c.appendChild(h('div', { class: 'empty-box' }, errText(e), h('br'), h('button', { class: 'btn sm', style: 'margin-top:10px', onclick: refresh }, '다시 시도'))); } else toast(errText(e), true); });
  }
  function invalidate() { Array.prototype.forEach.call(arguments, function (k) { delete S.cache[k]; }); }

  // ───────────────────────────── 현황 ─────────────────────────────
  function renderDash(c) {
    load('dash', 'aDash', {}, function (r) {
      var active = 0, done = 0, missionsToday = 0;
      r.classes.forEach(function (k) { active += k.active; k.missions.forEach(function (m) { missionsToday++; done += m.done; }); });
      c.appendChild(h('div', { class: 'h1' }, '오늘 현황 ', h('span', { class: 'muted small' }, kDate(r.date))));
      c.appendChild(h('div', { class: 'stats' },
        stat(r.classes.length, '담당 반'),
        stat(active, '활성 수강생'),
        stat(missionsToday, '오늘 열린 미션'),
        stat(r.pending.length, '승인 대기')));

      var left = h('div'), right = h('div');
      c.appendChild(h('div', { class: 'two' }, left, right));

      left.appendChild(h('div', { class: 'h2' }, '반별 오늘 미션'));
      if (!r.classes.length) left.appendChild(h('div', { class: 'card empty-box' }, '담당 반이 없어요. 총괄 관리자에게 담당 반 지정을 요청하세요.'));
      r.classes.forEach(function (k) {
        var card = h('div', { class: 'card cls-card' },
          h('div', { class: 'row' }, h('h3', null, k.name), chip(k.daysText, 'gray'), h('span', { class: 'sp' }), k.isClassDay ? chip('오늘 수업', 'ok') : chip('수업 없는 날', 'gray')),
          h('div', { class: 'small muted' }, '활성 ' + k.active + '명 · ' + kDate(k.start) + ' ~ ' + kDate(k.end)));
        if (!k.missions.length) card.appendChild(h('div', { class: 'small muted', style: 'margin-top:10px' }, '오늘 열린 미션이 없어요.'));
        k.missions.forEach(function (m) {
          var pct = k.active ? Math.round(m.done / k.active * 100) : 0;
          card.appendChild(h('div', { class: 'bar-line' },
            h('span', null, m.title, m.code ? h('span', { class: 'muted small' }, ' · ' + (m.code === 'QR' ? 'QR' : '코드')) : null),
            h('b', null, m.done + '/' + k.active),
            h('div', { class: 'track' }, h('i', { style: 'width:' + pct + '%' }))));
        });
        left.appendChild(card);
      });

      right.appendChild(h('div', { class: 'h2' }, '승인 대기 ', r.pending.length ? chip(r.pending.length + '명', 'warn') : null));
      if (!r.pending.length) right.appendChild(h('div', { class: 'card small muted' }, '승인을 기다리는 수강생이 없어요.'));
      else right.appendChild(h('div', { class: 'list' }, r.pending.map(function (p) {
        return h('div', { class: 'item' }, h('div', { class: 'ava' }, p.name.slice(0, 1)),
          h('div', { class: 'main' }, h('div', { class: 't' }, p.name), h('div', { class: 's' }, p.className)),
          h('button', { class: 'btn sm primary', onclick: function (e) {
            e.target.disabled = true;
            api('aStudentAct', { sid: p.id, act: 'approve' }).then(function () { toast(p.name + ' 승인 완료'); invalidate('dash', 'students'); refresh(); })
              .catch(function (er) { e.target.disabled = false; toast(errText(er), true); });
          } }, '승인'));
      })));

      right.appendChild(h('div', { class: 'h2' }, '최근 제출'));
      if (!r.recent.length) right.appendChild(h('div', { class: 'card small muted' }, '아직 제출이 없어요.'));
      else right.appendChild(h('div', { class: 'list' }, r.recent.map(function (x) {
        return h('div', { class: 'item' },
          h('div', { class: 'main' },
            h('div', { class: 't' }, x.name, h('span', { class: 'muted small' }, ' · ' + x.title)),
            x.answer ? h('div', { class: 's' }, x.answer) : null),
          h('div', { class: 'small', style: 'text-align:right' }, gemDot(x.gem), x.qty, h('div', { class: 'muted' }, kTime(x.time))));
      })));
    }, c);
  }
  function stat(n, label) { return h('div', { class: 'stat' }, h('b', null, n), h('span', null, label)); }

  // ───────────────────────────── 미션 ─────────────────────────────
  function renderMissions(c) {
    var f = S.filters;
    var tools = h('div', { class: 'toolbar' },
      h('div', { class: 'h1', style: 'margin:0;flex:1' }, '미션'),
      h('button', { class: 'btn primary', onclick: function () { missionForm(null); } }, '+ 새 미션'));
    var when = h('div', { class: 'filters' }, [['up', '오늘·예정'], ['rec', '매 수업일'], ['past', '지난 미션'], ['all', '전체']].map(function (o) {
      return h('button', { class: f.mWhen === o[0] ? 'on' : '', onclick: function () { f.mWhen = o[0]; refresh(); } }, o[1]);
    }));
    var cls = classFilter(f.mClass, function (v) { f.mClass = v; refresh(); });
    var box = h('div');
    add(c, [tools, when, cls, box]);

    load('missions', 'aMissions', {}, function (r) {
      var today = r.date;
      var list = r.missions.filter(function (m) {
        if (f.mClass && m.targets.length && m.targets.indexOf(f.mClass) < 0) return false;
        if (f.mWhen === 'rec') return m.recurring;
        if (f.mWhen === 'up') return m.recurring || m.date >= today;
        if (f.mWhen === 'past') return !m.recurring && m.date < today;
        return true;
      });
      if (f.mWhen === 'past') list.reverse();
      if (!list.length) { box.appendChild(h('div', { class: 'card empty-box' }, '해당하는 미션이 없어요.', h('br'), h('button', { class: 'btn sm primary', style: 'margin-top:10px', onclick: function () { missionForm(null); } }, '+ 새 미션 만들기'))); return; }
      var lastKey = null, group = null;
      list.forEach(function (m) {
        var key = m.recurring ? 'REC' : m.date;
        if (key !== lastKey) {
          lastKey = key;
          box.appendChild(h('div', { class: 'day-head' + (key === today ? ' today' : '') }, m.recurring ? '매 수업일 (반복)' : kDate(m.date)));
          group = h('div', { class: 'list cols' });
          box.appendChild(group);
        }
        group.appendChild(h('button', { class: 'item' + (m.open ? '' : ' off'), type: 'button', onclick: function () { missionForm(m); } },
          h('div', { class: 'ava', style: 'background:' + (GEM_COLOR[m.gem] || '#eee') + '33' }, gemDot(m.gem)),
          h('div', { class: 'main' },
            h('div', { class: 't' }, m.title),
            h('div', { class: 's' }, [m.step, m.type === '없음' ? '답변 없음' : m.type, m.gem + ' ' + m.qty, m.targets.length ? m.targets.map(className).join('·') : '전체 반'].join(' · '))),
          h('div', { class: 'row', style: 'flex-direction:column;align-items:flex-end;gap:4px' },
            m.code ? chip(m.code === 'QR' ? 'QR' : m.code === '자동' ? '자동코드' : '코드 ' + m.code) : null,
            !m.open ? chip('비공개', 'gray') : null,
            m.subs ? h('span', { class: 'small muted' }, '제출 ' + m.subs) : null)));
      });
    }, box);
  }

  function classFilter(value, onPick) {
    if (S.classes.length < 2) return null;
    return h('div', { class: 'filters' },
      h('button', { class: value ? '' : 'on', onclick: function () { onPick(''); } }, '모든 반'),
      S.classes.map(function (k) { return h('button', { class: value === k.id ? 'on' : '', onclick: function () { onPick(k.id); } }, k.name); }));
  }

  function missionForm(m) {
    var isNew = !m;
    var owner = S.me.role === '총괄';
    var editable = isNew || m.editable;
    var v = m ? JSON.parse(JSON.stringify(m)) : {
      recurring: false, date: todayKey(), step: (S.steps[0] || {}).step || 'STEP 01', title: '', content: '', type: '없음',
      gem: S.gems[0] || '시트린', qty: 1, code: '', open: true, targets: owner ? [] : S.me.classes.slice(0, 1)
    };

    var dateField = h('label', { class: 'field' }, h('span', null, '공개 날짜'), h('input', { type: 'date', value: v.date, oninput: function (e) { v.date = e.target.value; } }));
    var recHelp = h('div', { class: 'help', style: 'margin:-6px 0 12px' }, '대상 반의 수업 요일마다 자동으로 열려요. (예: 수업 출석 QR)');
    function syncRec() { dateField.hidden = v.recurring; recHelp.hidden = !v.recurring; }

    var codeInput = h('input', { inputmode: 'numeric', maxlength: 4, placeholder: '4자리', value: /^\d{4}$/.test(v.code) ? v.code : '', style: 'max-width:120px', oninput: function (e) { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4); v.code = e.target.value; } });
    var codeMode = /^\d{4}$/.test(v.code) ? 'num' : (v.code || 'none');
    codeInput.hidden = codeMode !== 'num';

    var targetBox = h('div', { class: 'seg' });
    function drawTargets() {
      clear(targetBox);
      if (owner) targetBox.appendChild(h('button', { type: 'button', class: v.targets.length ? '' : 'on', onclick: function () { v.targets = []; drawTargets(); } }, '전체 반'));
      S.classes.forEach(function (k) {
        if (!owner && S.me.classes.indexOf(k.id) < 0) return;
        var on = v.targets.indexOf(k.id) >= 0;
        targetBox.appendChild(h('button', { type: 'button', class: on ? 'on' : '', onclick: function () {
          if (on) v.targets = v.targets.filter(function (x) { return x !== k.id; }); else v.targets = v.targets.concat(k.id);
          drawTargets();
        } }, k.name + ' ' + k.daysText));
      });
    }
    drawTargets();

    var errBox = h('p', { class: 'err' });
    var body = h('div', null,
      !editable ? h('div', { class: 'card small', style: 'margin-bottom:12px;background:var(--warn-bg)' }, '다른 반도 함께 쓰는 미션이라 총괄 관리자만 고칠 수 있어요.') : null,
      h('div', { class: 'field' }, h('span', null, '언제 열까요?'), segOf([['date', '날짜 하루'], ['rec', '매 수업일']], v.recurring ? 'rec' : 'date', function (x) { v.recurring = x === 'rec'; syncRec(); })),
      dateField, recHelp,
      h('div', { class: 'field' }, h('span', null, '대상 반'), targetBox),
      h('label', { class: 'field' }, h('span', null, '미션 제목'), h('input', { maxlength: 60, value: v.title, placeholder: '예: 나를 소개하는 단어', oninput: function (e) { v.title = e.target.value; } })),
      h('label', { class: 'field' }, h('span', null, '미션 내용'), h('textarea', { maxlength: 2000, placeholder: '수강생에게 보일 설명', oninput: function (e) { v.content = e.target.value; } }, v.content)),
      h('div', { class: 'grid2' },
        h('label', { class: 'field' }, h('span', null, 'STEP'), h('select', { onchange: function (e) { v.step = e.target.value; } }, S.steps.map(function (s) { return h('option', { value: s.step, selected: s.step === v.step }, stepLabel(s.step)); }))),
        h('label', { class: 'field' }, h('span', null, '수량 (1~10)'), h('input', { type: 'number', min: 1, max: 10, value: v.qty, inputmode: 'numeric', oninput: function (e) { v.qty = Number(e.target.value); } }))),
      h('div', { class: 'field' }, h('span', null, '답변'), segOf([['없음', '없음'], ['한줄', '한 줄'], ['서술', '서술']], v.type, function (x) { v.type = x; })),
      h('div', { class: 'field' }, h('span', null, '보석'), segOf(S.gems.map(function (g) { return [g, g]; }), v.gem, function (x) { v.gem = x; })),
      h('div', { class: 'field' }, h('span', null, '현장코드 (교육장에서만 제출 가능)'),
        h('div', { class: 'row wrap' }, segOf([['none', '없음'], ['QR', 'QR (몇 초마다 바뀜)'], ['자동', '자동 (날마다)'], ['num', '직접 입력']], codeMode, function (x) {
          codeMode = x; codeInput.hidden = x !== 'num';
          v.code = x === 'none' ? '' : x === 'num' ? codeInput.value : x;
          if (x === 'num') codeInput.focus();
        }), codeInput)),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: v.open, onchange: function (e) { v.open = e.target.checked; } }), '공개 (끄면 수강생에게 안 보여요)'),
      errBox);
    syncRec();

    var save = h('button', { class: 'btn primary', type: 'button', disabled: !editable, onclick: function () {
      errBox.textContent = '';
      if (!v.title.trim()) { errBox.textContent = '미션 제목을 적어 주세요.'; return; }
      if (!v.recurring && !v.date) { errBox.textContent = '공개 날짜를 골라 주세요.'; return; }
      if (!owner && !v.targets.length) { errBox.textContent = '대상 반을 하나 이상 골라 주세요.'; return; }
      if (codeMode === 'num' && !/^\d{4}$/.test(v.code)) { errBox.textContent = '현장코드는 숫자 4자리예요.'; return; }
      save.disabled = true;
      api('aMissionSave', { mission: v }).then(function () {
        toast(isNew ? '미션을 만들었어요' : '저장했어요');
        invalidate('missions', 'dash'); closeModal(); refresh();
      }).catch(function (e) { errBox.textContent = errText(e); save.disabled = false; });
    } }, isNew ? '만들기' : '저장');

    var foot = h('div', { class: 'modal-foot' },
      !isNew && editable ? h('button', { class: 'btn danger', type: 'button', onclick: function () {
        if (m.subs) { errBox.textContent = MSG.HAS_SUBMISSIONS; return; }
        confirmBox('미션 삭제', '"' + m.title + '" 미션을 지울까요? 되돌릴 수 없어요.', '삭제', function () {
          return api('aMissionDelete', { id: m.id }).then(function () { toast('지웠어요'); invalidate('missions', 'dash'); refresh(); });
        });
      } }, '삭제') : null,
      save);
    openModal(isNew ? '새 미션' : '미션 ' + m.id, [body, foot]);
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

  // ───────────────────────────── 수강생 ─────────────────────────────
  function renderStudents(c) {
    var f = S.filters;
    var search = h('input', { class: 'search', type: 'search', placeholder: '이름으로 찾기', value: f.q });
    var stat = h('div', { class: 'filters' }, [['', '전체'], ['대기', '승인 대기'], ['활성', '활성'], ['중지', '중지'], ['lock', '잠김']].map(function (o) {
      return h('button', { class: f.sStatus === o[0] ? 'on' : '', onclick: function () { f.sStatus = o[0]; refresh(); } }, o[1]);
    }));
    var box = h('div');
    add(c, [h('div', { class: 'h1' }, '수강생'), h('div', { class: 'toolbar' }, search), classFilter(f.sClass, function (v) { f.sClass = v; refresh(); }), stat, box]);

    var data = null;
    function draw() {
      clear(box);
      var q = f.q.replace(/\s/g, '');
      var list = data.students.filter(function (s) {
        if (f.sClass && s.classId !== f.sClass) return false;
        if (f.sStatus === 'lock') { if (!s.locked) return false; } else if (f.sStatus && s.status !== f.sStatus) return false;
        return !q || s.name.replace(/\s/g, '').indexOf(q) >= 0;
      });
      list.sort(function (a, b) { return (a.status === '대기' ? 0 : 1) - (b.status === '대기' ? 0 : 1) || a.name.localeCompare(b.name, 'ko'); });
      box.appendChild(h('div', { class: 'small muted', style: 'margin:0 2px 8px' }, list.length + '명'));
      if (!list.length) { box.appendChild(h('div', { class: 'card empty-box' }, '해당하는 수강생이 없어요.')); return; }
      box.appendChild(h('div', { class: 'list cols' }, list.map(function (s) {
        return h('button', { class: 'item' + (s.status === '중지' ? ' off' : ''), type: 'button', onclick: function () { studentSheet(s); } },
          h('div', { class: 'ava' }, s.name.slice(0, 1)),
          h('div', { class: 'main' },
            h('div', { class: 't' }, s.name, h('span', { class: 'muted small' }, ' ' + s.birth.slice(0, 2) + '년생')),
            h('div', { class: 's' }, className(s.classId) + ' · 보석 ' + s.gems + ' · 출석 ' + s.days + '일')),
          s.status === '대기' ? chip('승인 대기', 'warn') : s.status === '중지' ? chip('중지', 'gray') : s.locked ? chip('잠김', 'danger') : null);
      })));
    }
    search.addEventListener('input', function () { f.q = search.value; if (data) draw(); });
    load('students', 'aStudents', {}, function (r) { data = r; draw(); }, box);
  }

  function studentSheet(s) {
    var owner = S.me.role === '총괄';
    var subsBox = h('div', null, h('div', { class: 'skel' }));
    function act(a, label, extra, after) {
      return function (e) {
        var btn = e.currentTarget;
        btn.disabled = true;
        return api('aStudentAct', Object.assign({ sid: s.id, act: a }, extra || {})).then(function (r) {
          toast(label + ' 완료');
          invalidate('students', 'dash');
          if (after) after(r); else { closeModal(); refresh(); }
        }).catch(function (er) { btn.disabled = false; toast(errText(er), true); });
      };
    }
    var moveSel = h('select', null, S.classes.filter(function (k) { return owner || S.me.classes.indexOf(k.id) >= 0; }).map(function (k) {
      return h('option', { value: k.id, selected: k.id === s.classId }, k.name);
    }));
    var body = h('div', null,
      h('dl', { class: 'kv' },
        h('dt', null, '반'), h('dd', null, className(s.classId)),
        h('dt', null, '생년월일'), h('dd', null, s.birth),
        h('dt', null, '상태'), h('dd', null, s.status + (s.locked ? ' · 잠김' : '') + (s.device ? ' · 기기 인증됨' : ' · 기기 미인증')),
        h('dt', null, '최근 접속'), h('dd', null, kTime(s.last)),
        h('dt', null, '보석 / 출석'), h('dd', null, s.gems + '개 / ' + s.days + '일')),
      h('div', { class: 'actions' },
        s.status === '대기' ? h('button', { class: 'btn primary', onclick: act('approve', '승인') }, '가입 승인') : null,
        s.status === '중지' ? h('button', { class: 'btn primary', onclick: act('activate', '이용 재개') }, '이용 재개') : null,
        s.locked ? h('button', { class: 'btn', onclick: act('unlock', '잠금 해제') }, '잠금 해제') : null,
        s.device ? h('button', { class: 'btn', onclick: function () {
          confirmBox('기기 인증 초기화', s.name + ' 님은 다음 접속 때 이름·생년월일·인증번호를 다시 입력해야 해요. (휴대폰을 바꿨을 때)', '초기화', function () {
            return api('aStudentAct', { sid: s.id, act: 'resetDevice' }).then(function () { toast('초기화 완료'); invalidate('students'); refresh(); });
          });
        } }, '기기 초기화') : null,
        h('button', { class: 'btn', onclick: function () {
          confirmBox('인증번호 재발급', s.name + ' 님의 인증번호를 새로 만들어요. 지금 쓰는 번호는 더 이상 안 돼요.', '재발급', function () {
            return api('aStudentAct', { sid: s.id, act: 'resetPin' }).then(function (r) {
              invalidate('students');
              openModal('새 인증번호', h('div', null, h('p', null, s.name + ' 님께 알려 주세요.'), h('div', { class: 'big-code' }, r.pin), h('p', { class: 'small muted' }, '이 창을 닫으면 다시 볼 수 없어요. (시트 수강생 탭에는 남아 있어요)'), h('div', { class: 'modal-foot' }, h('button', { class: 'btn primary', onclick: function () { closeModal(); refresh(); } }, '확인'))));
              return 'keep';
            });
          });
        } }, '인증번호 재발급'),
        h('button', { class: 'btn', onclick: function () { grantForm(s); } }, '보석 지급'),
        s.status !== '중지' && s.status !== '대기' ? h('button', { class: 'btn danger', onclick: function () {
          confirmBox('이용 중지', s.name + ' 님이 더 이상 로그인할 수 없게 돼요. 기록은 남고, 나중에 다시 재개할 수 있어요.', '중지', function () {
            return api('aStudentAct', { sid: s.id, act: 'suspend' }).then(function () { toast('중지했어요'); invalidate('students', 'dash'); refresh(); });
          });
        } }, '이용 중지') : null),
      S.classes.length > 1 ? h('div', { class: 'field' }, h('span', null, '반 이동'), h('div', { class: 'row' }, moveSel, h('button', { class: 'btn', onclick: function (e) {
        if (moveSel.value === s.classId) return;
        act('moveClass', '반 이동', { classId: moveSel.value })(e);
      } }, '이동'))) : null,
      h('div', { class: 'h2' }, '제출 기록'),
      subsBox);
    openModal(s.name, body);
    api('aStudentDetail', { sid: s.id }, true).then(function (r) {
      clear(subsBox);
      if (!r.subs.length) { subsBox.appendChild(h('div', { class: 'small muted' }, '아직 제출이 없어요.')); return; }
      subsBox.appendChild(h('div', { class: 'list' }, r.subs.map(function (x) {
        return h('div', { class: 'card', style: 'padding:12px' },
          h('div', { class: 'row' }, h('b', null, x.title), h('span', { class: 'sp' }), gemDot(x.gem), h('span', { class: 'small' }, x.qty)),
          h('div', { class: 'small muted' }, kDate(x.date) + (x.grant ? ' · 특별 지급' : ' · ' + x.step)),
          x.answer ? h('div', { class: 'answer' }, x.answer) : null);
      })));
    }).catch(function (e) { clear(subsBox); subsBox.appendChild(h('div', { class: 'small muted' }, errText(e))); });
  }

  function grantForm(s) {
    var v = { gem: S.gems[0], qty: 1, reason: '' };
    var errBox = h('p', { class: 'err' });
    var btn = h('button', { class: 'btn primary', onclick: function () {
      if (!v.reason.trim()) { errBox.textContent = '사유를 적어 주세요. (수강생 기록에 보여요)'; return; }
      btn.disabled = true;
      api('aGrant', { sid: s.id, gem: v.gem, qty: v.qty, reason: v.reason }).then(function () {
        toast(s.name + ' 님께 ' + v.gem + ' ' + v.qty + '개 지급'); invalidate('students', 'dash'); closeModal(); refresh();
      }).catch(function (e) { errBox.textContent = errText(e); btn.disabled = false; });
    } }, '지급하기');
    openModal('보석 지급 · ' + s.name, [h('div', null,
      h('div', { class: 'field' }, h('span', null, '보석'), segOf(S.gems.map(function (g) { return [g, g]; }), v.gem, function (x) { v.gem = x; })),
      h('label', { class: 'field' }, h('span', null, '수량 (1~20)'), h('input', { type: 'number', min: 1, max: 20, value: 1, inputmode: 'numeric', oninput: function (e) { v.qty = Number(e.target.value); } })),
      h('label', { class: 'field' }, h('span', null, '사유'), h('input', { maxlength: 100, placeholder: '예: 발표 우수', oninput: function (e) { v.reason = e.target.value; } })),
      errBox), h('div', { class: 'modal-foot' }, btn)]);
  }

  // ───────────────────────────── 설정 ─────────────────────────────
  function renderSettings(c) {
    var owner = S.me.role === '총괄';
    c.appendChild(h('div', { class: 'h1' }, '설정'));
    c.appendChild(h('div', { class: 'card row wrap' },
      h('div', { class: 'ava', style: 'width:44px;height:44px;border-radius:14px;background:var(--yellow);display:grid;place-items:center;font-weight:800' }, S.me.name.slice(0, 1)),
      h('div', { class: 'main', style: 'flex:1' }, h('b', null, S.me.name), h('div', { class: 'small muted' }, S.me.id + ' · ' + S.me.role + (owner ? ' (모든 반)' : ' · ' + S.me.classes.map(className).join(', ')))),
      h('button', { class: 'btn sm', onclick: pwForm }, '비밀번호 변경'),
      h('button', { class: 'btn sm', onclick: function () {
        api('aLogout').catch(function () { /* 무시 */ }).then(function () { logoutLocal(); showLogin('로그아웃했어요.'); });
      } }, '로그아웃')));

    var classBox = h('div');
    c.appendChild(h('div', { class: 'toolbar', style: 'margin-top:20px' }, h('div', { class: 'h2', style: 'margin:0;flex:1' }, '반'), owner ? h('button', { class: 'btn sm primary', onclick: function () { classForm(null); } }, '+ 새 반') : null));
    c.appendChild(classBox);
    load('classes', 'aClasses', {}, function (r) {
      S.classes = r.classes.map(function (k) { return Object.assign({}, k); }).concat(S.classes.filter(function (x) { return !r.classes.some(function (y) { return y.id === x.id; }); }));
      if (!r.classes.length) { classBox.appendChild(h('div', { class: 'card empty-box' }, owner ? '반이 없어요. "+ 새 반"으로 만드세요.' : '담당 반이 없어요.')); return; }
      classBox.appendChild(h('div', { class: 'list cols' }, r.classes.map(function (k) {
        return h('button', { class: 'item', type: 'button', onclick: function () { classSheet(k); } },
          h('div', { class: 'main' },
            h('div', { class: 't' }, k.name, ' ', h('span', { class: 'muted small' }, k.id)),
            h('div', { class: 's' }, k.daysText + ' · ' + kDate(k.start) + '~' + kDate(k.end) + ' · ' + k.count + '명' + (k.cap ? '/' + k.cap : '')),
            h('div', { class: 's' }, '강사: ' + (k.teachers.join(', ') || '없음'))),
          h('div', { style: 'text-align:right' }, h('div', { style: 'font-weight:800;letter-spacing:.08em;font-variant-numeric:tabular-nums' }, k.code || '—'), !k.open ? chip('가입 막힘', 'gray') : k.approve ? chip('승인제', 'warn') : null));
      })));
    }, classBox);

    if (owner) {
      var staffBox = h('div');
      c.appendChild(h('div', { class: 'toolbar', style: 'margin-top:20px' }, h('div', { class: 'h2', style: 'margin:0;flex:1' }, '강사 계정'), h('button', { class: 'btn sm primary', onclick: function () { staffForm(null); } }, '+ 강사 추가')));
      c.appendChild(staffBox);
      load('staff', 'aStaffList', {}, function (r) {
        staffBox.appendChild(h('div', { class: 'list cols' }, r.staff.map(function (t) {
          return h('button', { class: 'item' + (t.status === '중지' ? ' off' : ''), type: 'button', onclick: function () { staffForm(t); } },
            h('div', { class: 'ava' }, t.name.slice(0, 1)),
            h('div', { class: 'main' }, h('div', { class: 't' }, t.name, h('span', { class: 'muted small' }, ' ' + t.id)),
              h('div', { class: 's' }, t.role === '총괄' ? '총괄 · 모든 반' : (t.classes.map(className).join(', ') || '담당 반 없음'))),
            t.status === '중지' ? chip('중지', 'gray') : chip(t.role, t.role === '총괄' ? '' : 'gray'));
        })));
      }, staffBox);
    }

    c.appendChild(h('div', { class: 'card small muted', style: 'margin-top:20px' },
      '수강생 사이트: ', h('a', { href: SITE, target: '_blank', rel: 'noopener' }, SITE), h('br'),
      '시트에서 직접 고쳐도 돼요. 관리자 화면에서 바꾼 내용은 모두 시트 "변경기록" 탭에 남아요.'));
  }

  function classSheet(k) {
    var owner = S.me.role === '총괄';
    var codeEl = h('div', { class: 'big-code' }, k.code || '—');
    openModal(k.name, h('div', null,
      h('p', { class: 'small muted', style: 'margin:0' }, '가입코드 — 수강생이 "처음 왔어요"에서 이 코드를 넣으면 이 반으로 가입돼요.'),
      codeEl,
      h('dl', { class: 'kv' },
        h('dt', null, '기간'), h('dd', null, kDate(k.start) + ' ~ ' + kDate(k.end)),
        h('dt', null, '수업 요일'), h('dd', null, k.daysText),
        h('dt', null, '인원'), h('dd', null, k.count + '명' + (k.cap ? ' / 정원 ' + k.cap : '')),
        h('dt', null, '가입'), h('dd', null, !k.open ? '막힘' : k.approve ? '관리자 승인 후 이용' : '바로 이용'),
        h('dt', null, '강사'), h('dd', null, k.teachers.join(', ') || '없음'),
        k.memo ? h('dt', null, '메모') : null, k.memo ? h('dd', null, k.memo) : null),
      h('div', { class: 'modal-foot' },
        h('button', { class: 'btn', onclick: function () {
          confirmBox('가입코드 바꾸기', '지금 코드는 더 이상 쓸 수 없어요. (이미 가입한 수강생은 괜찮아요) 코드가 밖으로 퍼졌을 때 쓰세요.', '새 코드 만들기', function () {
            return api('aClassCode', { id: k.id }).then(function (r) { k.code = r.code; invalidate('classes'); toast('새 가입코드: ' + r.code); refresh(); });
          });
        } }, '가입코드 바꾸기'),
        h('button', { class: 'btn primary', onclick: function () { classForm(k); } }, '수정'))));
    if (!owner && S.me.classes.indexOf(k.id) < 0) closeModal();
  }

  function classForm(k) {
    var isNew = !k;
    var v = k ? { id: k.id, name: k.name, start: k.start, end: k.end, days: k.days.slice(), cap: k.cap || '', open: k.open, approve: k.approve, memo: k.memo || '' }
      : { name: '', start: todayKey(), end: '', days: [], cap: '', open: true, approve: false, memo: '' };
    var dayBox = h('div', { class: 'seg' });
    function drawDays() {
      clear(dayBox);
      [1, 2, 3, 4, 5, 6, 0].forEach(function (d) {
        var on = v.days.indexOf(d) >= 0;
        dayBox.appendChild(h('button', { type: 'button', class: on ? 'on' : '', onclick: function () {
          v.days = on ? v.days.filter(function (x) { return x !== d; }) : v.days.concat(d); drawDays();
        } }, DOW[d]));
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
        toast(isNew ? '반을 만들었어요. 가입코드가 생겼어요.' : '저장했어요');
        invalidate('classes', 'dash', 'missions', 'students'); closeModal();
        return api('aMe', {}, true).then(function (r) { S.classes = r.classes; refresh(); });
      }).catch(function (e) { errBox.textContent = errText(e); btn.disabled = false; });
    } }, isNew ? '만들기' : '저장');
    openModal(isNew ? '새 반' : k.name + ' 수정', [h('div', null,
      h('label', { class: 'field' }, h('span', null, '반 이름'), h('input', { maxlength: 30, value: v.name, placeholder: '예: 월수 저녁반', oninput: function (e) { v.name = e.target.value; } })),
      h('div', { class: 'grid2' },
        h('label', { class: 'field' }, h('span', null, '시작일'), h('input', { type: 'date', value: v.start, oninput: function (e) { v.start = e.target.value; } })),
        h('label', { class: 'field' }, h('span', null, '종료일'), h('input', { type: 'date', value: v.end, oninput: function (e) { v.end = e.target.value; } }))),
      h('div', { class: 'field' }, h('span', null, '수업 요일 (여러 개 가능)'), dayBox),
      h('label', { class: 'field' }, h('span', null, '정원 (비우면 제한 없음)'), h('input', { type: 'number', min: 0, inputmode: 'numeric', value: v.cap, oninput: function (e) { v.cap = e.target.value; } })),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: v.open, onchange: function (e) { v.open = e.target.checked; } }), '가입 받기'),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: v.approve, onchange: function (e) { v.approve = e.target.checked; } }), '가입하면 관리자 승인 후 이용'),
      h('label', { class: 'field' }, h('span', null, '메모 (관리자만 보여요)'), h('input', { maxlength: 200, value: v.memo, oninput: function (e) { v.memo = e.target.value; } })),
      errBox), h('div', { class: 'modal-foot' }, btn)]);
  }

  function staffForm(t) {
    var isNew = !t;
    var v = t ? { id: t.id, name: t.name, role: t.role, classes: t.classes.slice(), status: t.status } : { isNew: true, id: '', name: '', role: '강사', classes: [], status: '활성' };
    var clsBox = h('div', { class: 'seg' });
    function drawCls() {
      clear(clsBox);
      S.classes.forEach(function (k) {
        var on = v.classes.indexOf(k.id) >= 0;
        clsBox.appendChild(h('button', { type: 'button', class: on ? 'on' : '', onclick: function () {
          v.classes = on ? v.classes.filter(function (x) { return x !== k.id; }) : v.classes.concat(k.id); drawCls();
        } }, k.name));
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
            h('p', null, v.name + ' 님께 아이디와 함께 알려 주세요. 첫 로그인 뒤 "설정 → 비밀번호 변경"을 안내하세요.'),
            h('dl', { class: 'kv' }, h('dt', null, '아이디'), h('dd', null, v.id), h('dt', null, '관리자 주소'), h('dd', { style: 'word-break:break-all' }, location.href.split('#')[0].replace(/\?.*$/, ''))),
            h('div', { class: 'big-code', style: 'font-size:28px;letter-spacing:.06em' }, r.tempPw),
            h('p', { class: 'small muted' }, '이 창을 닫으면 다시 볼 수 없어요.'),
            h('div', { class: 'modal-foot' }, h('button', { class: 'btn primary', onclick: function () { closeModal(); refresh(); } }, '확인'))));
        } else { toast('저장했어요'); closeModal(); refresh(); }
      }).catch(function (e) { errBox.textContent = errText(e); });
    }
    openModal(isNew ? '강사 추가' : t.name, [h('div', null,
      h('label', { class: 'field' }, h('span', null, '아이디 (로그인용, 영문·숫자)'), h('input', { value: v.id, disabled: !isNew, autocapitalize: 'off', spellcheck: 'false', placeholder: '예: kim01', oninput: function (e) { e.target.value = e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''); v.id = e.target.value; } })),
      h('label', { class: 'field' }, h('span', null, '이름'), h('input', { value: v.name, maxlength: 20, oninput: function (e) { v.name = e.target.value; } })),
      h('div', { class: 'field' }, h('span', null, '역할'), segOf([['강사', '강사 (담당 반만)'], ['총괄', '총괄 (모든 반·계정 관리)']], v.role, function (x) { v.role = x; })),
      h('div', { class: 'field' }, h('span', null, '담당 반'), clsBox),
      !isNew ? h('div', { class: 'field' }, h('span', null, '상태'), segOf([['활성', '활성'], ['중지', '중지 (로그인 막기)']], v.status, function (x) { v.status = x; })) : null,
      errBox),
    h('div', { class: 'modal-foot' },
      !isNew ? h('button', { class: 'btn', onclick: function () {
        confirmBox('비밀번호 초기화', t.name + ' 님의 비밀번호를 임시 비밀번호로 바꾸고 모든 기기에서 로그아웃시켜요.', '초기화', function () { return send(true).then(function () { return 'keep'; }); });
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
    $('modal-title').textContent = title;
    add(clear($('modal-body')), content);
    $('modal').hidden = false;
    document.body.style.overflow = 'hidden';
    var first = $('modal-body').querySelector('input:not([disabled]),textarea,select');
    if (first && matchMedia('(min-width: 720px)').matches) setTimeout(function () { first.focus(); }, 60);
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

  // ───────────────────────────── 출석 QR 전체 화면 ─────────────────────────────
  var K = { data: null, offset: 0, sel: 0, lastCode: null, lastDone: -1, timer: null, poll: null, wake: null };
  function kioskInit() {
    $('k-close').addEventListener('click', closeKiosk);
    $('k-full').addEventListener('click', function () {
      var d = document.documentElement;
      if (document.fullscreenElement) document.exitFullscreen();
      else if (d.requestFullscreen) d.requestFullscreen().catch(function () { /* 무시 */ });
    });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && !$('kiosk').hidden) { keepAwake(); kFetch(); }
    });
  }
  function openKiosk() {
    $('kiosk').hidden = false;
    document.body.style.overflow = 'hidden';
    K.lastCode = null; K.lastDone = -1;
    clear($('k-qr'));
    $('k-code').textContent = '····';
    keepAwake();
    kFetch().then(function () {
      clearInterval(K.timer); K.timer = setInterval(kTick, 250);
      clearInterval(K.poll); K.poll = setInterval(kFetch, 15000);
      kTick();
    }).catch(function (e) { toast(errText(e), true); closeKiosk(); });
  }
  function closeKiosk() {
    clearInterval(K.timer); clearInterval(K.poll);
    if (document.fullscreenElement) document.exitFullscreen().catch(function () { /* 무시 */ });
    if (K.wake) { try { K.wake.release(); } catch (e) { /* 무시 */ } K.wake = null; }
    $('kiosk').hidden = true;
    document.body.style.overflow = '';
  }
  function kFetch() {
    var sent = Date.now();
    return api('aQr', {}, true).then(function (d) {
      K.offset = d.now + (Date.now() - sent) / 2 - Date.now();
      K.data = d;
      if (K.sel >= d.missions.length) K.sel = 0;
      kStatic();
      return d;
    });
  }
  function kStatic() {
    var d = K.data;
    $('k-date').textContent = kDate(d.date);
    var has = d.missions.length > 0;
    $('k-stage').hidden = !has;
    $('k-empty').hidden = has;
    if (!has) return;
    var m = d.missions[K.sel];
    $('k-kicker').textContent = (m.classNames.join(' · ') || m.step);
    $('k-title').textContent = m.title;
    $('k-total').textContent = '/ ' + m.active + '명';
    if (m.done !== K.lastDone) {
      var el = $('k-done');
      el.textContent = m.done;
      if (K.lastDone >= 0 && m.done > K.lastDone) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
      K.lastDone = m.done;
    }
    var sw = clear($('k-switch'));
    if (d.missions.length > 1) d.missions.forEach(function (mm, i) {
      sw.appendChild(h('button', { type: 'button', class: i === K.sel ? 'on' : '', onclick: function () { K.sel = i; K.lastCode = null; K.lastDone = -1; kStatic(); kTick(); } }, mm.title));
    });
  }
  function kTick() {
    var d = K.data;
    if (!d || !d.missions.length) return;
    var m = d.missions[K.sel];
    var t = Date.now() + K.offset;
    var cur = m.codes.filter(function (c) { return t >= c.from && t < c.to; })[0];
    var card = $('k-qr');
    var stale = card.querySelector('.stale');
    if (!cur) {
      if (!stale) card.appendChild(h('div', { class: 'stale' }, '새 QR을 받는 중…'));
      kFetch().catch(function () { /* 다음에 재시도 */ });
      return;
    }
    if (stale) card.removeChild(stale);
    if (cur.code !== K.lastCode) {
      K.lastCode = cur.code;
      drawQR(SITE + '?c=' + cur.code + '&m=' + encodeURIComponent(m.id));
      $('k-code').textContent = cur.code;
    }
    $('k-timer').hidden = !m.rotating;
    if (m.rotating) {
      var left = Math.max(0, cur.to - t);
      $('k-sec').textContent = Math.ceil(left / 1000) + '초';
      $('k-bar').style.width = (left / (cur.to - cur.from) * 100).toFixed(1) + '%';
    }
  }
  function drawQR(text) {
    var card = $('k-qr');
    card.classList.remove('fade'); void card.offsetWidth; card.classList.add('fade');
    if (window.qrcode) {
      var q = window.qrcode(0, 'M');
      q.addData(text);
      q.make();
      card.innerHTML = q.createSvgTag({ cellSize: 8, margin: 2, scalable: true });
    } else {
      card.innerHTML = '';
      card.appendChild(h('img', { alt: '출석 QR', src: 'https://api.qrserver.com/v1/create-qr-code/?size=600x600&margin=10&data=' + encodeURIComponent(text) }));
    }
  }
  function keepAwake() {
    if (!('wakeLock' in navigator)) return;
    navigator.wakeLock.request('screen').then(function (l) { K.wake = l; }).catch(function () { /* 무시 */ });
  }

  // ───────────────────────────── 미리보기 (가짜 서버) ─────────────────────────────
  var M = null;
  function mockDb() {
    if (M) return M;
    var t = todayKey();
    var add = function (n) { return new Date(new Date(t + 'T00:00:00Z').getTime() + n * 86400e3).toISOString().slice(0, 10); };
    M = {
      me: { id: 'nowon', name: '최진우', role: '총괄', classes: [] },
      classes: [
        { id: 'C01', name: '월수반', code: '482915', start: add(-3), end: add(240), days: [1, 3], daysText: '월·수', cap: 30, open: true, approve: false, memo: '' },
        { id: 'C02', name: '화목반', code: '739264', start: add(-3), end: add(240), days: [2, 4], daysText: '화·목', cap: 30, open: true, approve: true, memo: '저녁 7시' }
      ],
      staff: [{ id: 'nowon', name: '최진우', role: '총괄', classes: [], status: '활성', last: Date.now() }, { id: 'kim01', name: '김강사', role: '강사', classes: ['C02'], status: '활성', last: 0 }],
      students: [],
      missions: [
        { id: 'M001', recurring: true, date: '', step: 'STEP 01', title: '수업 출석', content: 'QR을 찍어 주세요.', type: '없음', gem: '시트린', qty: 1, code: 'QR', open: true, targets: ['C01', 'C02'], subs: 41 },
        { id: 'M002', recurring: false, date: t, step: 'STEP 01', title: '나를 소개하는 단어', content: '세 단어로 적어 주세요.', type: '한줄', gem: '페리도트', qty: 1, code: '', open: true, targets: [], subs: 12 },
        { id: 'M003', recurring: false, date: add(1), step: 'STEP 01', title: '내가 좋아하는 공간', content: '사진 대신 글로 묘사해 보세요.', type: '서술', gem: '사파이어', qty: 2, code: '', open: true, targets: ['C01'], subs: 0 },
        { id: 'M004', recurring: false, date: add(-1), step: 'STEP 01', title: '첫 만남 소감', content: '', type: '서술', gem: '루비', qty: 1, code: '', open: true, targets: [], subs: 30 },
        { id: 'M005', recurring: false, date: add(3), step: 'STEP 02', title: '현장 미션', content: '', type: '없음', gem: '다이아몬드', qty: 1, code: '자동', open: false, targets: ['C02'], subs: 0 }
      ]
    };
    var names = ['김하나', '이서준', '박지우', '최민서', '정하윤', '강도윤', '조서연', '윤지호', '장예준', '임수아', '한유진', '오시우', '서은우', '신지아', '권하준', '황채원'];
    names.forEach(function (n, i) {
      M.students.push({ id: 'S' + ('00' + (i + 1)).slice(-3), name: n, birth: String(980000 + i * 37 + 101), status: i === 3 ? '대기' : i === 9 ? '중지' : '활성', classId: i % 2 ? 'C02' : 'C01', device: i % 3 !== 0, locked: i === 5, last: Date.now() - i * 3600e3, gems: (i * 7) % 23, days: (i * 5) % 9 });
    });
    return M;
  }
  function mockApi(b) {
    var D = mockDb();
    var t = todayKey();
    var r = { ok: true };
    var vis = D.classes;
    var a = b.action;
    if (a === 'aLogin') {
      if (!b.pw || b.pw.length < 4) return delay(Promise.reject(err('AUTH_FAIL', { left: 3 })));
      r.token = 'mock'; r.me = D.me;
    } else if (a === 'aMe') {
      Object.assign(r, { me: D.me, classes: vis, steps: [{ step: 'STEP 01', name: 'FIND ME' }, { step: 'STEP 02', name: 'KNOW ME' }, { step: 'STEP 03', name: 'BE ME' }], gems: ['시트린', '페리도트', '사파이어', '루비', '다이아몬드'] });
    } else if (a === 'aDash') {
      var dow = new Date(t + 'T00:00:00Z').getUTCDay();
      r.date = t;
      r.classes = vis.map(function (k) {
        var act = D.students.filter(function (s) { return s.classId === k.id && s.status === '활성'; }).length;
        var isDay = k.days.indexOf(dow) >= 0;
        return { id: k.id, name: k.name, daysText: k.daysText, start: k.start, end: k.end, isClassDay: isDay, active: act, total: act + 1,
          missions: D.missions.filter(function (m) { return m.open && (!m.targets.length || m.targets.indexOf(k.id) >= 0) && (m.recurring ? isDay : m.date === t); })
            .map(function (m) { return { id: m.id, title: m.title, step: m.step, code: m.code, done: Math.min(act, 3 + m.id.charCodeAt(3) % 4) }; }) };
      });
      r.pending = D.students.filter(function (s) { return s.status === '대기'; }).map(function (s) { return { id: s.id, name: s.name, classId: s.classId, className: className(s.classId) }; });
      r.recent = D.students.slice(0, 6).map(function (s, i) { return { time: Date.now() - i * 900e3, name: s.name, title: i % 2 ? '수업 출석' : '나를 소개하는 단어', gem: i % 2 ? '시트린' : '페리도트', qty: 1, answer: i % 2 ? '' : '차분함, 호기심, 꾸준함' }; });
    } else if (a === 'aMissions') {
      r.date = t;
      r.missions = D.missions.map(function (m) { return Object.assign({ editable: true }, m); });
    } else if (a === 'aMissionSave') {
      var m = b.mission;
      if (m.id) Object.assign(D.missions.find(function (x) { return x.id === m.id; }), m, { date: m.recurring ? '' : m.date });
      else D.missions.push(Object.assign({}, m, { id: 'M' + ('00' + (D.missions.length + 1)).slice(-3), subs: 0, date: m.recurring ? '' : m.date }));
    } else if (a === 'aMissionDelete') {
      D.missions = D.missions.filter(function (x) { return x.id !== b.id; });
    } else if (a === 'aStudents') {
      r.students = D.students;
    } else if (a === 'aStudentDetail') {
      var st = D.students.find(function (s) { return s.id === b.sid; });
      r.id = st.id; r.name = st.name;
      r.subs = st.gems ? [{ time: Date.now() - 3600e3, date: t, title: '나를 소개하는 단어', step: 'STEP 01', answer: '차분함, 호기심, 꾸준함', gem: '페리도트', qty: 1 }, { time: Date.now() - 90000e3, date: t, title: '수업 출석', step: 'STEP 01', answer: '', gem: '시트린', qty: 1 }] : [];
    } else if (a === 'aStudentAct') {
      var s2 = D.students.find(function (s) { return s.id === b.sid; });
      if (b.act === 'approve' || b.act === 'activate') s2.status = '활성';
      if (b.act === 'suspend') { s2.status = '중지'; s2.device = false; }
      if (b.act === 'resetDevice') s2.device = false;
      if (b.act === 'unlock') s2.locked = false;
      if (b.act === 'moveClass') s2.classId = b.classId;
      if (b.act === 'resetPin') { r.pin = '5831'; s2.device = false; }
    } else if (a === 'aGrant') {
      D.students.find(function (s) { return s.id === b.sid; }).gems += b.qty;
    } else if (a === 'aClasses') {
      r.classes = vis.map(function (k) {
        return Object.assign({}, k, { count: D.students.filter(function (s) { return s.classId === k.id && s.status !== '중지'; }).length, teachers: D.staff.filter(function (x) { return x.classes.indexOf(k.id) >= 0; }).map(function (x) { return x.name; }) });
      });
    } else if (a === 'aClassSave') {
      var c = b.cls;
      var daysText = c.days.slice().sort().map(function (d) { return DOW[d]; }).join('·');
      if (c.id) Object.assign(D.classes.find(function (x) { return x.id === c.id; }), c, { daysText: daysText, cap: Number(c.cap) || 0 });
      else D.classes.push(Object.assign({}, c, { id: 'C0' + (D.classes.length + 1), code: String(100000 + Math.floor(Math.random() * 900000)), daysText: daysText, cap: Number(c.cap) || 0 }));
    } else if (a === 'aClassCode') {
      r.code = String(100000 + Math.floor(Math.random() * 900000));
      D.classes.find(function (x) { return x.id === b.id; }).code = r.code;
    } else if (a === 'aStaffList') {
      r.staff = D.staff;
    } else if (a === 'aStaffSave') {
      var f = b.staff;
      var ex = D.staff.find(function (x) { return x.id === f.id; });
      if (ex) Object.assign(ex, f); else D.staff.push(Object.assign({}, f, { last: 0 }));
      r.tempPw = !ex || f.resetPw ? 'kq7mp-x4n2r' : '';
    } else if (a === 'aChangePw') {
      if (b.old.length < 4) return delay(Promise.reject(err('AUTH_FAIL')));
    } else if (a === 'aQr') {
      var step = 20, now = Date.now(), w = Math.floor(now / 1000 / step), codes = [];
      for (var k = 0; k < 6; k++) codes.push({ from: (w + k) * step * 1000, to: (w + k + 1) * step * 1000, code: ('000' + ((w + k) * 7919 % 10000)).slice(-4) });
      K.mockDone = (K.mockDone || 11) + (Math.random() < 0.5 ? 1 : 0);
      Object.assign(r, { date: t, now: now, step: step, grace: 120, missions: [{ id: 'M001', title: '수업 출석', step: 'STEP 01', rotating: true, codes: codes, done: Math.min(K.mockDone, 24), active: 24, classNames: ['월수반'] }] });
    } else if (a === 'aLogout') {
      // 없음
    }
    return delay(Promise.resolve(r));
  }
  function delay(p) {
    var ms = Number((location.search.match(/delay=(\d+)/) || [])[1] || 250);
    return new Promise(function (res) { setTimeout(res, ms); }).then(function () { return p; });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
