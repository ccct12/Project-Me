/**
 * PROJECT ME · NOWON — 서버 API (Apps Script 웹앱)
 *
 * 화면(GitHub Pages)은 이 웹앱 주소로 POST 요청을 보냅니다.
 *   - Content-Type: text/plain (브라우저 사전 확인 요청을 피하려고)
 *   - body: {"action": "...", "token": "...", ...}
 *
 * 구조 (휴대폰 앱 없음)
 *   · 입구 태블릿(kiosk.html): 이름 누르기 + 인증번호 4자리 → 출석
 *   · 교육장 모니터(stage.html): 출석한 사람의 캐릭터가 방에 하나씩 등장
 *   · 관리자 화면(admin.html): 수강생·반·주간 테마·강사 관리
 * 세 화면 모두 강사 계정(또는 '기기' 계정)으로 로그인한 기기에서만 동작합니다.
 * → 교육장 밖에서는 출석할 수 없습니다.
 */

// ───────────────────────────── 기본 설정 ─────────────────────────────
const DEFAULT_SHEET_ID = '1hi9DFEYwnlGBrFf-7Gj4NCaFX6eA11ikUX-EAWKGQfo';
const TZ = 'Asia/Seoul';

const SHEETS = {
  STUDENT: '수강생',
  SETTING: '설정',
  ACCESS: '접속기록',
  CHANGE: '변경기록',
  CLASS: '반',
  STAFF: '강사',
  ATTEND: '출석',
  GROWTH: '성장단계',
  THEME: '주간테마',
};

// 수강생: 개인ID | 이름 | 생년월일 | 인증번호 | 상태 | (미사용) | (미사용) | 최근출석 | 실패횟수 | 잠금해제시각 | 반ID | MBTI | 애니어그램
const ST = { ID: 0, NAME: 1, BIRTH: 2, PIN: 3, STATUS: 4, LAST: 7, FAIL: 8, LOCK: 9, CLASS: 10, MBTI: 11, ENN: 12, N: 13 };
// 반: 반ID | 반이름 | 가입코드(미사용) | 시작일 | 종료일 | 수업요일 | 정원 | 가입허용(미사용) | 승인필요(미사용) | 메모 | 수업시간(아침/저녁/둘 다)
const CL = { ID: 0, NAME: 1, CODE: 2, START: 3, END: 4, DAYS: 5, CAP: 6, OPEN: 7, APPROVE: 8, MEMO: 9, SLOT: 10, N: 11 };
const SLOTS = ['아침', '저녁', '둘 다'];
// 수업 시간은 '설정' 탭의 '아침수업' · '저녁수업' 줄 (예: 10:00~12:00)
const DEFAULT_SCHEDULE = { '아침수업': '10:00~12:00', '저녁수업': '19:30~21:30' };
// 출석: 일시 | 날짜 | 개인ID | 이름 | 반ID | 순서 | 성장점수 | 기기
const AT = { TIME: 0, DATE: 1, SID: 2, NAME: 3, CLASS: 4, ORDER: 5, POINTS: 6, BY: 7, N: 8 };
// 성장단계: 단계 이름 | 필요 성장점수 | 설명
const GR = { NAME: 0, MIN: 1, DESC: 2, N: 3 };
// 주간테마: 시작일 | 테마 | 제목 | 문구 | 대상반
const TH = { START: 0, THEME: 1, TITLE: 2, PHRASE: 3, CLASS: 4, N: 5 };

const THEMES = ['보석 공방', '원석 광산', '연마실', '빛의 전시실'];
const DEFAULT_THEME = { theme: '보석 공방', title: '보석 공방', phrase: '나를 깎고 다듬어, 빛나는 보석이 되는 곳' };
const DEFAULT_GROWTH = [
  { name: '초등', min: 0, desc: '' },
  { name: '중등', min: 12, desc: '' },
  { name: '고등', min: 24, desc: '' },
];

// ───────────────────────────── 진입점 ─────────────────────────────
function doGet() {
  return out_({ ok: true, service: 'PROJECT ME API', time: nowText_() });
}

function doPost(e) {
  let req;
  try {
    req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return out_({ ok: false, error: 'BAD_REQUEST' });
  }

  MEMO = {};
  try {
    const settings = getSettings_();
    const handler = HANDLERS[req.action] || STAFF_HANDLERS[req.action];
    if (!handler) return out_({ ok: false, error: 'BAD_REQUEST' });
    const data = handler(req, settings);
    return out_(Object.assign({ ok: true, serverDate: todayKST_() }, data));
  } catch (err) {
    if (err && err.code) return out_(Object.assign({ ok: false, error: err.code }, err.extra || {}));
    console.error(err && err.stack ? err.stack : err);
    return out_({ ok: false, error: 'SERVER' });
  }
}

const HANDLERS = {
  kRoster: kRoster_,
  kCheckin: kCheckin_,
  sStage: sStage_,
};

// ───────────────────────────── 입구 태블릿 ─────────────────────────────
/** 반 명단: 이름 버튼을 만들 때 씁니다. 동명이인은 생년 두 자리를 붙입니다. */
function kRoster_(req) {
  const me = staffAuth_(req, true);
  const cls = pickClass_(me, req.classId);
  const date = todayKST_();
  const arrived = todayArrivals_(cls.id, date);
  const done = {};
  arrived.forEach(function (a) { done[a.id] = a.order; });
  const now = new Date();
  const list = classStudents_(cls.id).filter(function (r) { return String(r[ST.STATUS]).trim() === '활성'; });
  const count = {};
  list.forEach(function (r) { const n = normName_(r[ST.NAME]); count[n] = (count[n] || 0) + 1; });
  return {
    date: date,
    cls: { id: cls.id, name: cls.name, daysText: cls.daysText, isClassDay: isClassDay_(cls, date) },
    theme: themeFor_(cls.id, date),
    students: list.map(function (r) {
      const id = String(r[ST.ID]).trim();
      const name = String(r[ST.NAME]).trim();
      const birth = birthOf_(r[ST.BIRTH]);
      return {
        id: id,
        name: name,
        tag: count[normName_(name)] > 1 && birth ? birth.slice(0, 2) + '년생' : '',
        order: done[id] || 0,
        locked: r[ST.LOCK] instanceof Date && r[ST.LOCK] > now,
      };
    }).sort(function (a, b) { return a.name.localeCompare(b.name, 'ko'); }),
  };
}

/** 출석: 이름(개인ID) + 인증번호 4자리. 하루 한 번. */
function kCheckin_(req, s) {
  const me = staffAuth_(req, true);
  const sid = String(req.sid || '').trim();
  const pin = String(req.pin || '').trim();
  if (!/^\d{4}$/.test(pin)) fail_('AUTH_FAIL');
  return withLock_(function () {
    const st = findStudent_(me, sid);
    const r = st.row;
    const now = new Date();
    if (String(r[ST.STATUS]).trim() !== '활성') fail_('INACTIVE');
    if (r[ST.LOCK] instanceof Date && r[ST.LOCK] > now) fail_('LOCKED', { minutes: Math.ceil((r[ST.LOCK] - now) / 60000) });
    if (pinText_(r[ST.PIN]) !== pin) {
      const max = Number(s['인증최대실패']) || 5;
      const n = (Number(r[ST.FAIL]) || 0) + 1;
      const lock = n >= max ? new Date(now.getTime() + (Number(s['잠금분']) || 10) * 60000) : '';
      st.sh.getRange(st.rowNum, ST.FAIL + 1, 1, 2).setValues([[n >= max ? 0 : n, lock]]);
      if (lock) fail_('LOCKED', { minutes: Number(s['잠금분']) || 10 });
      fail_('AUTH_FAIL', { left: max - n });
    }
    if (Number(r[ST.FAIL]) > 0) st.sh.getRange(st.rowNum, ST.FAIL + 1, 1, 2).setValues([[0, '']]);
    return recordAttendance_(st, me, s, now);
  });
}

/** 출석 기록 (입구 태블릿·관리자 직접 출석 공통). 반드시 잠금 안에서 부릅니다. */
function recordAttendance_(st, me, s, now) {
  const date = todayKST_();
  const classId = String(st.row[ST.CLASS] || '').trim();
  const rows = readRows_(sheet_(SHEETS.ATTEND), AT.N);
  const mine = rows.filter(function (a) { return String(a[AT.SID]).trim() === st.id; });
  const already = mine.find(function (a) { return dateKey_(a[AT.DATE]) === date; });
  const before = growthOf_(sumPoints_(mine));
  if (already) {
    return { already: true, order: Number(already[AT.ORDER]) || 0, avatar: avatarOf_(st.row, sumPoints_(mine)), stageUp: false };
  }
  const order = rows.filter(function (a) { return dateKey_(a[AT.DATE]) === date && String(a[AT.CLASS] || '').trim() === classId; }).length + 1;
  const bonus = earlyBonus_(s, order);
  const points = (Number(s['출석점수']) || 1) + bonus;
  sheet_(SHEETS.ATTEND).appendRow([now, kstDate_(date), st.id, String(st.row[ST.NAME]), classId, order, points, me.info.id]);
  st.sh.getRange(st.rowNum, ST.LAST + 1).setValue(now);
  forget_(SHEETS.ATTEND);
  const total = sumPoints_(mine) + points;
  const after = growthOf_(total);
  return { already: false, order: order, bonus: bonus, points: points, avatar: avatarOf_(st.row, total), stageUp: after.index > before.index };
}

function earlyBonus_(s, order) {
  const list = String(s['일찍보너스'] == null ? '3,2,1' : s['일찍보너스']).split(/[,\s]+/).map(Number);
  return Number(list[order - 1]) || 0;
}

// ───────────────────────────── 교육장 모니터 ─────────────────────────────
/** 오늘 이 반에 도착한 사람들 (도착 순서대로) + 방 테마 */
function sStage_(req) {
  const me = staffAuth_(req, true);
  const cls = pickClass_(me, req.classId);
  const date = todayKST_();
  const arrived = todayArrivals_(cls.id, date);
  const total = classStudents_(cls.id).filter(function (r) { return String(r[ST.STATUS]).trim() === '활성'; }).length;
  return {
    date: date,
    now: Date.now(),
    cls: { id: cls.id, name: cls.name, daysText: cls.daysText, isClassDay: isClassDay_(cls, date) },
    theme: themeFor_(cls.id, date),
    total: total,
    arrivals: arrived,
    stages: growthStages_().map(function (g) { return g.name; }),
    schedule: classSchedule_(cls),
  };
}

/** 이 반의 오늘 수업 시간: [{ name: '아침 수업', start: '10:00', end: '12:00' }, …] */
function classSchedule_(cls) {
  const all = scheduleOf_(getSettings_());
  const slot = cls.slot || '둘 다';
  return all.filter(function (x) { return slot === '둘 다' || x.slot === slot; });
}

function scheduleOf_(s) {
  return [['아침', '아침수업'], ['저녁', '저녁수업']].map(function (p) {
    const t = parseRange_(s[p[1]] == null || s[p[1]] === '' ? DEFAULT_SCHEDULE[p[1]] : s[p[1]]);
    return t ? { slot: p[0], name: p[0] + ' 수업', start: t[0], end: t[1] } : null;
  }).filter(Boolean);
}

/** '19:30~21:30', '19:30-21:30', '오후 7:30 ~ 9:30' 대신 24시간 표기만 받습니다. 시간 셀(Date)도 받음. */
function parseRange_(v) {
  if (v instanceof Date) return null;
  const m = String(v || '').match(/(\d{1,2}):(\d{2})\s*[~\-–]\s*(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const a = Number(m[1]) * 60 + Number(m[2]);
  const b = Number(m[3]) * 60 + Number(m[4]);
  if (a >= b || b > 24 * 60) return null;
  const f = function (n) { return ('0' + Math.floor(n / 60)).slice(-2) + ':' + ('0' + (n % 60)).slice(-2); };
  return [f(a), f(b)];
}

function todayArrivals_(classId, date) {
  const rows = readRows_(sheet_(SHEETS.ATTEND), AT.N);
  const points = {};
  const todayPts = {};
  rows.forEach(function (a) {
    const id = String(a[AT.SID]).trim();
    points[id] = (points[id] || 0) + (Number(a[AT.POINTS]) || 0);
    if (dateKey_(a[AT.DATE]) === date) todayPts[id] = (todayPts[id] || 0) + (Number(a[AT.POINTS]) || 0);
  });
  const byId = {};
  readRows_(sheet_(SHEETS.STUDENT), ST.N).forEach(function (r) { byId[String(r[ST.ID]).trim()] = r; });
  return rows
    .filter(function (a) { return dateKey_(a[AT.DATE]) === date && String(a[AT.CLASS] || '').trim() === classId; })
    .sort(function (a, b) { return (Number(a[AT.ORDER]) || 0) - (Number(b[AT.ORDER]) || 0); })
    .map(function (a) {
      const id = String(a[AT.SID]).trim();
      const row = byId[id];
      const av = row ? avatarOf_(row, points[id] || 0) : { id: id, name: String(a[AT.NAME]) };
      av.order = Number(a[AT.ORDER]) || 0;
      av.time = timeOf_(a[AT.TIME]);
      av.today = Number(a[AT.POINTS]) || 0;
      av.stageUp = row ? growthOf_((points[id] || 0) - (todayPts[id] || 0)).index < av.stage : false;
      return av;
    });
}

// ───────────────────────────── 캐릭터 · 성장 ─────────────────────────────
/** 화면에서 캐릭터를 그리는 데 필요한 값 (탄생석은 생년월일의 달로 화면에서 정합니다) */
function avatarOf_(row, points) {
  const birth = birthOf_(row[ST.BIRTH]);
  const g = growthOf_(points);
  return {
    id: String(row[ST.ID]).trim(),
    name: String(row[ST.NAME]).trim(),
    month: birth ? Number(birth.slice(2, 4)) : 0,
    mbti: mbtiOf_(row[ST.MBTI]),
    enn: ennOf_(row[ST.ENN]),
    points: points,
    stage: g.index,
    stageName: g.name,
    progress: g.progress, // 이 단계 안에서 얼마나 자랐는지 0~1 (반짝임 개수)
    seed: seedOf_(String(row[ST.ID]).trim() + '|' + String(row[ST.NAME])),
  };
}

function growthStages_() {
  if (MEMO.__growth) return MEMO.__growth;
  let list = [];
  const sh = ss_().getSheetByName(SHEETS.GROWTH);
  if (sh) {
    list = readRows_(sh, GR.N)
      .filter(function (r) { return String(r[GR.NAME]).trim(); })
      .map(function (r) { return { name: String(r[GR.NAME]).trim(), min: Number(r[GR.MIN]) || 0, desc: String(r[GR.DESC] || '') }; })
      .sort(function (a, b) { return a.min - b.min; });
  }
  if (!list.length) list = DEFAULT_GROWTH.slice();
  MEMO.__growth = list;
  return list;
}

function growthOf_(points) {
  const list = growthStages_();
  let i = 0;
  list.forEach(function (g, k) { if (points >= g.min) i = k; });
  const next = list[i + 1];
  const progress = next ? Math.max(0, Math.min(1, (points - list[i].min) / Math.max(1, next.min - list[i].min))) : 1;
  return { index: i, name: list[i].name, progress: Math.round(progress * 100) / 100, nextAt: next ? next.min : null };
}

function sumPoints_(rows) {
  return rows.reduce(function (n, a) { return n + (Number(a[AT.POINTS]) || 0); }, 0);
}

function mbtiOf_(v) {
  const t = String(v || '').trim().toUpperCase();
  return /^[EI][SN][TF][JP]$/.test(t) ? t : '';
}

function ennOf_(v) {
  const t = String(v == null ? '' : v).trim().toLowerCase();
  const m = t.match(/^([1-9])(?:w([1-9]))?$/);
  return m ? m[0] : '';
}

function seedOf_(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) % 1000000;
}

function pinText_(v) {
  if (typeof v === 'number') return ('0000' + Math.round(v)).slice(-4);
  return String(v || '').trim();
}

function weakPin_(pin) {
  if (/^(\d)\1{3}$/.test(pin)) return true;
  const up = '0123456789';
  const down = '9876543210';
  return up.indexOf(pin) >= 0 || down.indexOf(pin) >= 0;
}

// ───────────────────────────── 주간 테마 ─────────────────────────────
/** 오늘 날짜 기준, 이 반에 맞는 가장 최근 테마 (없으면 보석 공방) */
function themeFor_(classId, date) {
  const sh = ss_().getSheetByName(SHEETS.THEME);
  if (!sh) return DEFAULT_THEME;
  let best = null;
  readRows_(sh, TH.N).forEach(function (r) {
    const start = dateKey_(r[TH.START]);
    if (!start || start > date) return;
    const target = String(r[TH.CLASS] || '').trim();
    if (target && target !== '전체' && target.split(/[,\s]+/).indexOf(classId) < 0) return;
    if (!best || start >= best.start) best = { start: start, theme: themeName_(r[TH.THEME]), title: String(r[TH.TITLE] || '').trim(), phrase: String(r[TH.PHRASE] || '').trim() };
  });
  if (!best) return DEFAULT_THEME;
  if (!best.title) best.title = best.theme;
  return best;
}

function themeName_(v) {
  const t = String(v || '').trim();
  return THEMES.indexOf(t) >= 0 ? t : THEMES[0];
}

// ───────────────────────────── 수강생 도우미 ─────────────────────────────
function classStudents_(classId) {
  return readRows_(sheet_(SHEETS.STUDENT), ST.N).filter(function (r) {
    return String(r[ST.ID]).trim() && String(r[ST.CLASS] || '').trim() === classId;
  });
}

/** 요청한 반이 내가 볼 수 있는 반인지 확인. 없으면 오늘 수업 있는 첫 반. */
function pickClass_(me, classId) {
  const list = visibleClasses_(me);
  if (!list.length) fail_('NO_CLASS');
  if (classId) {
    const c = list.find(function (x) { return x.id === String(classId).trim(); });
    if (!c) fail_('FORBIDDEN');
    return c;
  }
  const today = todayKST_();
  return list.find(function (c) { return isClassDay_(c, today); }) || list[0];
}

// ───────────────────────────── 반 ─────────────────────────────
const DOW_KO = { 일: 0, 월: 1, 화: 2, 수: 3, 목: 4, 금: 5, 토: 6 };
const DOW_NAMES = ['일', '월', '화', '수', '목', '금', '토'];

function classes_() {
  if (MEMO.__classes) return MEMO.__classes;
  const rows = readRows_(classSheet_(), CL.N);
  const list = [];
  rows.forEach(function (r, i) {
    const id = String(r[CL.ID]).trim();
    if (!id) return;
    const days = parseDays_(r[CL.DAYS]);
    list.push({
      id: id,
      name: String(r[CL.NAME]).trim() || id,
      code: String(r[CL.CODE]).replace(/\D/g, ''),
      start: dateKey_(r[CL.START]),
      end: dateKey_(r[CL.END]),
      days: days,
      daysText: days.length === 7 ? '매일' : days.map(function (d) { return DOW_NAMES[d]; }).join('·'),
      cap: Number(r[CL.CAP]) || 0,
      open: r[CL.OPEN] !== false && String(r[CL.OPEN]).toUpperCase() !== 'FALSE',
      approve: isTrue_(r[CL.APPROVE]),
      memo: String(r[CL.MEMO] || ''),
      slot: SLOTS.indexOf(String(r[CL.SLOT] || '').trim()) >= 0 ? String(r[CL.SLOT]).trim() : '둘 다',
      rowNum: i + 2,
    });
  });
  MEMO.__classes = list;
  return list;
}

function classById_(id) {
  id = String(id || '').trim();
  return classes_().find(function (c) { return c.id === id; }) || null;
}

/** 반이 없는 수강생(예전 방식)은 설정 탭의 프로그램 기간, 매일 수업으로 봅니다. */
function classOfStudent_(row) {
  const cls = classById_(row[ST.CLASS]);
  if (cls) return cls;
  const s = getSettings_();
  return { id: '', name: '', code: '', start: dateKey_(s['프로그램시작일']), end: dateKey_(s['프로그램종료일']), days: [0, 1, 2, 3, 4, 5, 6], daysText: '매일', cap: 0, open: false, approve: false };
}

function parseDays_(v) {
  const t = String(v || '').trim();
  if (!t || t === '매일') return [0, 1, 2, 3, 4, 5, 6];
  const out = [];
  t.replace(/[일월화수목금토]/g, function (ch) { if (out.indexOf(DOW_KO[ch]) < 0) out.push(DOW_KO[ch]); return ch; });
  return out.sort();
}

function dowOf_(date) { return new Date(date + 'T00:00:00Z').getUTCDay(); }

function inPeriod_(cls, date) {
  return (!cls.start || date >= cls.start) && (!cls.end || date <= cls.end);
}

function isClassDay_(cls, date) {
  return inPeriod_(cls, date) && cls.days.indexOf(dowOf_(date)) >= 0;
}

function addDays_(date, n) {
  return Utilities.formatDate(new Date(kstDate_(date).getTime() + n * 86400000), TZ, 'yyyy-MM-dd');
}

function newClassCode_() {
  const used = {};
  classes_().forEach(function (c) { used[c.code] = true; });
  let code;
  do { code = String(100000 + Math.floor(Math.random() * 900000)); } while (used[code]);
  return code;
}

function classSheet_() {
  const ss = ss_();
  let sh = ss.getSheetByName(SHEETS.CLASS);
  if (!sh) {
    sh = ss.insertSheet(SHEETS.CLASS);
    sh.getRange(1, 1, 1, CL.N).setValues([['반ID', '반이름', '가입코드', '시작일', '종료일', '수업요일', '정원', '가입허용', '승인필요', '메모', '수업시간']]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}


// ───────────────────────────── 설정 · 공통 도우미 ─────────────────────────────
function getSettings_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('settings');
  if (hit) {
    const o = JSON.parse(hit);
    ['프로그램시작일', '프로그램종료일'].forEach(function (k) { if (o[k]) o[k] = String(o[k]); });
    return o;
  }
  const rows = readRows_(sheet_(SHEETS.SETTING), 2);
  const o = {};
  rows.forEach(function (r) {
    const k = String(r[0]).trim();
    if (!k) return;
    o[k] = r[1] instanceof Date ? dateKey_(r[1]) : r[1];
  });
  cache.put('settings', JSON.stringify(o), 60); // 1분 캐시 (설정 변경은 1분 안에 반영)
  return o;
}

// ───────────────────────────── 기록 쓰기 ─────────────────────────────
function logAccess_(id, kind, device) {
  sheet_(SHEETS.ACCESS).appendRow([new Date(), kstDate_(todayKST_()), id, kind, device]);
}

// ───────────────────────────── 도우미 ─────────────────────────────
function ss_() {
  const id = PropertiesService.getScriptProperties().getProperty('SHEET_ID') || DEFAULT_SHEET_ID;
  return SpreadsheetApp.openById(id);
}

function sheet_(name) {
  const sh = ss_().getSheetByName(name);
  if (!sh) throw new Error('시트를 찾을 수 없음: ' + name);
  return sh;
}

// 한 요청 안에서 같은 시트를 여러 번 읽지 않도록 기억해 둡니다 (Apps Script 시트 읽기는 느림).
var MEMO = {};

function readRows_(sh, ncol) {
  const key = sh.getName() + '|' + ncol;
  if (MEMO[key]) return MEMO[key];
  const last = sh.getLastRow();
  const rows = last < 2 ? [] : sh.getRange(2, 1, last - 1, ncol).getValues();
  MEMO[key] = rows;
  return rows;
}

/** 시트에 쓴 뒤에는 기억해 둔 값을 버립니다. */
function forget_(name) {
  Object.keys(MEMO).forEach(function (k) { if (k.indexOf(name + '|') === 0) delete MEMO[k]; });
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function fail_(code, extra) {
  const e = new Error(code);
  e.code = code;
  e.extra = extra;
  throw e;
}

function todayKST_() {
  return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
}

function nowText_() {
  return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss');
}

/** 'yyyy-MM-dd' → 한국 자정 Date (시트에 날짜로 저장) */
function kstDate_(key) {
  return new Date(key + 'T00:00:00+09:00');
}

function dateKey_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, TZ, 'yyyy-MM-dd');
  const m = String(v || '').trim().match(/^(\d{4})[-./]\s?(\d{1,2})[-./]\s?(\d{1,2})/);
  if (!m) return '';
  return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
}

function timeOf_(v) {
  return v instanceof Date ? v.getTime() : 0;
}

function normName_(v) {
  return String(v || '').replace(/\s+/g, '').trim();
}

/** 생년월일 → 'YYMMDD' (실제 있는 날짜만). 990126, 19990126, 1999-01-26, 날짜 셀 모두 받음 */
function birthOf_(v) {
  let digits;
  if (v instanceof Date) digits = Utilities.formatDate(v, TZ, 'yyMMdd');
  else if (typeof v === 'number') digits = ('000000' + Math.round(v)).slice(-6);
  else digits = String(v || '').replace(/\D/g, '');
  if (digits.length === 8) digits = digits.slice(2);
  if (!/^\d{6}$/.test(digits)) return '';
  const m = Number(digits.slice(2, 4));
  const d = Number(digits.slice(4, 6));
  if (m < 1 || m > 12 || d < 1 || d > [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]) return '';
  return digits;
}

function isTrue_(v) {
  return v === true || String(v).toUpperCase() === 'TRUE';
}

function deviceOf_(v) {
  return v === 'PC' ? 'PC' : '모바일';
}

/** 시트에서 수식으로 실행되지 않도록 앞에 ' 를 붙입니다. */
function safeText_(text) {
  return /^[=+\-@]/.test(text) ? "'" + text : text;
}

function hash_(text) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

function newToken_() {
  return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
}

