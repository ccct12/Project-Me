/**
 * PROJECT ME · NOWON — 서버 API (Apps Script 웹앱)
 *
 * 화면(GitHub Pages)은 이 웹앱 주소로 POST 요청을 보냅니다.
 *   - Content-Type: text/plain (브라우저 사전 확인 요청을 피하려고)
 *   - body: {"action": "...", "token": "...", ...}
 *
 * 구조 (휴대폰 앱 없음)
 *   · 입구 태블릿(kiosk.html): 이름 누르기(아이디) + 생년월일 6자리(비밀번호) → 출석 → 보석 상점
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
  GEM: '보석기록',
  SHOP: '상점',
  TALK: '대사',
  CREW: '강사진',
  GUIDE: '사용법',
  STAT: '능력치기록',
  MISSION: '미션목록',
};

// 수강생 (사람이 읽고 고칠 수 있게 한글 이름으로 저장)
//   A 개인ID | B 이름(=아이디) | C 생년월일(=비밀번호 6자리) | D 반ID | E 상태 | F 보유 보석(수식) | G 출석 일수(수식) | H 최근 출석
//   I 단계 | J 모자 색 | K 표정 | L 손 소품                     ← 지금 입은 모습
//   M 가진 모자 색 | N 가진 표정 | O 가진 손 소품 | P 가진 단계   ← 산 물건 (쉼표로 구분)
//   Q MBTI(참고) | R 애니어그램(참고) | S 메모 | T (옛)인증번호 | U 실패 횟수 | V 잠금 해제 시각 | W 대표 포즈 | X 가진 포즈
//   Y 별명(모니터·랭킹에 이름 대신) | Z~AD 인성·신성·지성·성실성·정신력(수식: 능력치기록 탭 합계)
//   I 단계는 수식(능력치 5가지 중 가장 낮은 값으로 원석~왕관), P 가진 단계는 안 씀
const ST = { ID: 0, NAME: 1, BIRTH: 2, CLASS: 3, STATUS: 4, GEMS: 5, DAYS: 6, LAST: 7, STAGE: 8, COLOR: 9, FACE: 10, PROP: 11, OWN_C: 12, OWN_F: 13, OWN_P: 14, OWN_S: 15, MBTI: 16, ENN: 17, MEMO: 18, PIN: 19, FAIL: 20, LOCK: 21, POSE: 22, OWN_PO: 23, NICK: 24, S0: 25, N: 30 };
const ST_HEADERS = ['개인ID', '이름 (아이디)', '생년월일 (비밀번호)', '반ID', '상태', '보유 보석', '출석 일수', '최근 출석', '단계 (자동)', '모자 색', '표정', '손 소품', '가진 모자 색', '가진 표정', '가진 손 소품', '(안 씀) 가진 단계', 'MBTI (참고)', '애니어그램 (참고)', '메모', '(옛) 인증번호', '실패 횟수', '잠금 해제 시각', '대표 포즈', '가진 포즈', '별명 (모니터 표시)', '인성', '신성', '지성', '성실성', '정신력'];
// 반: 반ID | 반이름 | 가입코드(미사용) | 시작일 | 종료일 | 수업요일 | 정원 | 가입허용(미사용) | 승인필요(미사용) | 메모 | 수업시간(아침/저녁/둘 다)
const CL = { ID: 0, NAME: 1, CODE: 2, START: 3, END: 4, DAYS: 5, CAP: 6, OPEN: 7, APPROVE: 8, MEMO: 9, SLOT: 10, N: 11 };
const SLOTS = ['아침', '저녁', '둘 다'];
// 수업 시간은 '설정' 탭의 '아침수업' · '저녁수업' 줄 (예: 10:00~12:00)
const DEFAULT_SCHEDULE = { '아침수업': '10:00~12:00', '저녁수업': '19:30~21:30' };
// 출석: 일시 | 날짜 | 개인ID | 이름 | 반ID | 순서 | 보석(그날 받은 출석 보석) | 기록한 기기·강사
const AT = { TIME: 0, DATE: 1, SID: 2, NAME: 3, CLASS: 4, ORDER: 5, POINTS: 6, BY: 7, N: 8 };
// 보석기록 (출석 보석 말고 나머지): 일시 | 날짜 | 개인ID | 이름 | 변동(+/-) | 사유 | 기록자
const GL = { TIME: 0, DATE: 1, SID: 2, NAME: 3, DELTA: 4, WHY: 5, BY: 6, N: 7 };
// 주간테마: 시작일 | 테마 | 제목 | 문구 | 대상반
const TH = { START: 0, THEME: 1, TITLE: 2, PHRASE: 3, CLASS: 4, N: 5 };

const THEMES = ['보석 공방', '원석 광산', '연마실', '빛의 전시실'];
const DEFAULT_THEME = { theme: '보석 공방', title: '보석 공방', phrase: '나를 깎고 다듬어, 빛나는 보석이 되는 곳' };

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
  kLive: kLive_,
  kCheckin: kCheckin_,
  sStage: sStage_,
  sLive: sLive_,
  kShop: kShop_,
  kBuy: kBuy_,
  kEquip: kEquip_,
};

// ───────────────────────────── 입구 태블릿 ─────────────────────────────
/** 반 명단: 이름 버튼을 만들 때 씁니다. 동명이인은 생년 두 자리를 붙입니다. */
/** 입구 태블릿이 5초마다 묻는 가벼운 확인: 진행 중 이벤트(쉬는 시간 등) + 서버 시각 (시트는 안 읽음) */
function kLive_(req) {
  const me = staffAuth_(req, true);
  const cls = pickClass_(me, req.classId);
  return { live: liveOf_(cls.id), now: Date.now() };
}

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
    live: liveOf_(cls.id),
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

/** 출석: 이름(아이디, 직접 입력) + 생년월일 6자리(비밀번호). 하루 한 번.
 *  req.name: 이 반의 활성 수강생 중 이름이 같은 사람(띄어쓰기 무시). 동명이인은 생년월일이 맞는 사람.
 *  (예전 방식 req.sid도 받음) */
function kCheckin_(req, s) {
  const me = staffAuth_(req, true);
  const pin = String(req.pin || '').trim();
  if (!/^\d{6}$/.test(pin)) fail_('AUTH_FAIL');
  let sid = String(req.sid || '').trim();
  if (!sid) {
    const name = normName_(req.name);
    if (!name) fail_('NAME_NOT_FOUND');
    const cls = pickClass_(me, req.classId);
    const same = classStudents_(cls.id).filter(function (r) { return String(r[ST.STATUS]).trim() === '활성' && normName_(r[ST.NAME]) === name; });
    if (!same.length) fail_('NAME_NOT_FOUND');
    const hit = same.filter(function (r) { return birthOf_(r[ST.BIRTH]) === pin; })[0];
    sid = String((hit || same[0])[ST.ID]).trim();   // 아무도 안 맞으면 첫 사람에게 틀린 횟수를 셈
  }
  return withLock_(function () {
    const st = findStudent_(me, sid);
    const r = st.row;
    const now = new Date();
    if (String(r[ST.STATUS]).trim() !== '활성') fail_('INACTIVE');
    if (r[ST.LOCK] instanceof Date && r[ST.LOCK] > now) fail_('LOCKED', { minutes: Math.ceil((r[ST.LOCK] - now) / 60000) });
    if (birthOf_(r[ST.BIRTH]) !== pin) {
      const max = Number(s['인증최대실패']) || 5;
      const n = (Number(r[ST.FAIL]) || 0) + 1;
      const lock = n >= max ? new Date(now.getTime() + (Number(s['잠금분']) || 10) * 60000) : '';
      st.sh.getRange(st.rowNum, ST.FAIL + 1, 1, 2).setValues([[n >= max ? 0 : n, lock]]);
      if (lock) fail_('LOCKED', { minutes: Number(s['잠금분']) || 10 });
      fail_('AUTH_FAIL', { left: max - n });
    }
    if (Number(r[ST.FAIL]) > 0) st.sh.getRange(st.rowNum, ST.FAIL + 1, 1, 2).setValues([[0, '']]);
    const res = recordAttendance_(st, me, s, now);
    // 비밀번호(생년월일)를 맞힌 사람만 10분 동안 상점 이용 (태블릿에서만, 본인 것만)
    res.shop = openShop_(st.id);
    res.state = shopState_(st.row, s);
    return res;
  });
}

/** 출석 기록 (입구 태블릿·관리자 직접 출석 공통). 반드시 잠금 안에서 부릅니다. */
function recordAttendance_(st, me, s, now) {
  const date = todayKST_();
  const classId = String(st.row[ST.CLASS] || '').trim();
  const rows = readRows_(sheet_(SHEETS.ATTEND), AT.N);
  const mine = rows.filter(function (a) { return String(a[AT.SID]).trim() === st.id; });
  const already = mine.find(function (a) { return dateKey_(a[AT.DATE]) === date; });
  if (already) {
    return { already: true, order: Number(already[AT.ORDER]) || 0, avatar: avatarOf_(st.row), points: Number(already[AT.POINTS]) || 0 };
  }
  const order = rows.filter(function (a) { return dateKey_(a[AT.DATE]) === date && String(a[AT.CLASS] || '').trim() === classId; }).length + 1;
  const bonus = earlyBonus_(s, order);
  const first = mine.length ? 0 : setNum_(s, '첫출석보석', 10);
  const points = setNum_(s, '출석보석', 10) + bonus + first;
  const newRow = [now, kstDate_(date), st.id, String(st.row[ST.NAME]), classId, order, points, me.info.id];
  sheet_(SHEETS.ATTEND).appendRow(newRow);
  st.sh.getRange(st.rowNum, ST.LAST + 1).setValue(now);
  forget_(SHEETS.ATTEND);
  // 연속 출석: 3주 이상이면 특별 배너, 새로 한 주를 채운 날(3주째부터)엔 보너스 보석
  const n = streakFn_(classId, rows.concat([newRow]))(st.id), per = perWeek_(classId), weeks = Math.floor(n / per);
  const streak = { n: n, weeks: weeks, bonus: 0 };
  if (weeks >= 3 && n % per === 0) {
    const why = STREAK_WHY + ' ' + weeks + '주 (' + date + ')';
    const amount = setNum_(s, '개근보석', 5);
    const dup = readRows_(gemSheet_(), GL.N).some(function (r) { return String(r[GL.SID]).trim() === st.id && String(r[GL.WHY]) === why; });
    if (amount && !dup) { addGems_(st.id, String(st.row[ST.NAME]), amount, why, me.info.id); streak.bonus = amount; }
  }
  const av = avatarOf_(st.row);
  if (weeks >= 3) av.streakWeeks = weeks;
  return { already: false, order: order, bonus: bonus, first: first, points: points, avatar: av, streak: streak };
}

/** 설정 숫자 (빈칸이면 기본값, 0은 0) */
function setNum_(s, key, def) {
  const v = s[key];
  if (v === '' || v == null || isNaN(Number(v))) return def;
  return Number(v);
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
  // 모니터에는 실명 대신 별명(없으면 가운데를 가린 이름) · 반 정원(전체 인원)은 보내지 않음
  const arrived = todayArrivals_(cls.id, date).map(function (a) { a.name = a.nick || maskName_(a.name); delete a.nick; return a; });
  // 모니터 공개(첫 달 적응 기간 보호): '모니터공개일'이 비어 있으면 숨김. 날짜면 그날부터, '공개'라고 쓰면 바로 공개
  const open = String(getSettings_()['모니터공개일'] || '').trim();
  const isDay = /^\d{4}-\d{2}-\d{2}$/.test(open);
  const shown = open === '공개' || (isDay && date >= open);
  const out = {
    date: date,
    now: Date.now(),
    cls: { id: cls.id, name: cls.name, daysText: cls.daysText, isClassDay: isClassDay_(cls, date) },
    theme: themeFor_(cls.id, date),
    hidden: shown ? '' : isDay ? open : 'off',
    arrivals: shown ? arrived : [],   // 숨김 동안에는 누가 왔는지도 보내지 않음
    schedule: classSchedule_(cls),
    live: liveOf_(cls.id),
  };
  // 구글 시트 '대사' 탭: 모니터가 가진 것과 다를 때만 같이 보냄
  // '강사진' 탭(모니터 교실의 강사님·전도사님 이름·호칭)도 같은 방식으로
  const talk = talkBook_(), crew = crewBook_();
  out.talkVer = talk.ver + '.' + crew.ver;
  if (req.talkVer !== out.talkVer) { out.talk = talk.rows; out.crew = crew.rows; }
  return out;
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
  const byId = {};
  readRows_(sheet_(SHEETS.STUDENT), ST.N).forEach(function (r) { byId[String(r[ST.ID]).trim()] = r; });
  const streak = streakFn_(classId, rows), per = perWeek_(classId);
  return rows
    .filter(function (a) { return dateKey_(a[AT.DATE]) === date && String(a[AT.CLASS] || '').trim() === classId; })
    .sort(function (a, b) { return (Number(a[AT.ORDER]) || 0) - (Number(b[AT.ORDER]) || 0); })
    .map(function (a) {
      const id = String(a[AT.SID]).trim();
      const row = byId[id];
      const av = row ? avatarOf_(row) : { id: id, name: String(a[AT.NAME]), look: STARTER_LOOK };
      av.order = Number(a[AT.ORDER]) || 0;
      av.time = timeOf_(a[AT.TIME]);
      av.today = Number(a[AT.POINTS]) || 0;
      const w = Math.floor(streak(id) / per);
      if (w >= 3) av.streakWeeks = w;
      return av;
    });
}

// ───────────────────────────── 지금 진행 중인 이벤트 (쉬는 시간 · 생일 축하) ─────────────────────────────
// 반마다 스크립트 속성 'live:반ID'에 JSON으로 (그날만 유효)
//   brks: [{ s: 시작ms, e: 끝ms, x: 수업 끝 시각을 쉰 만큼 미룰지 }]   ← 모니터가 수업을 두 토막으로 나눠 그림
//   spot: { at: 시작ms, until: 끝ms, ids: [개인ID], names: [이름] }     ← 생일 주인공 스포트라이트
// 남은 초가 아니라 끝나는 시각(ms)을 저장 → 모니터를 새로고침해도, 다른 기기에서 눌러도 같은 시간
const SPOT_MS = 18000;
const BDAY_WHY = '🎂 생일 축하';

function liveKey_(classId) { return 'live:' + classId; }
function liveOf_(classId) {
  let o = null;
  try { o = JSON.parse(PropertiesService.getScriptProperties().getProperty(liveKey_(classId)) || 'null'); } catch (e) { o = null; }
  if (!o || o.date !== todayKST_()) o = { date: todayKST_(), brks: [], spot: null, ver: 0 };
  return o;
}
function liveSave_(classId, o) {
  o.ver = (Number(o.ver) || 0) + 1;
  PropertiesService.getScriptProperties().setProperty(liveKey_(classId), JSON.stringify(o));
  return o;
}

/**
 * 모니터 퀵 독 · 관리자 현황에서 누르는 버튼
 *   op: 'break'(min 1~30, extend) · 'breakAdd'(min) · 'breakEnd' · 'spot'(ids) · 'spotEnd'
 */
function sLive_(req, s) {
  const me = staffAuth_(req, true);
  const cls = pickClass_(me, req.classId);
  return withLock_(function () {
    const o = liveOf_(cls.id);
    const now = Date.now();
    const cur = o.brks.find(function (b) { return now < b.e; });
    const res = {};
    if (req.op === 'break') {
      const min = Math.round(Number(req.min));
      if (!(min >= 1 && min <= 30)) fail_('BAD_REQUEST');
      if (cur) fail_('BAD_REQUEST');
      o.brks.push({ s: now, e: now + min * 60000, x: req.extend !== false });
      if (o.spot && now < o.spot.until) o.spot.until = now;   // 생일 축하 중이었으면 끝내고 쉬는 시간으로 (배너 겹침 방지)
    } else if (req.op === 'breakAdd') {
      const add = Math.round(Number(req.min));
      if (!cur || !(add >= 1 && add <= 10)) fail_('BAD_REQUEST');
      cur.e = Math.min(cur.e + add * 60000, cur.s + 60 * 60000);
    } else if (req.op === 'breakEnd') {
      if (cur) cur.e = now;
    } else if (req.op === 'spot') {
      const ids = (Array.isArray(req.ids) ? req.ids : []).map(String).slice(0, 4);
      if (!ids.length) fail_('BAD_REQUEST');
      const rows = {};
      classStudents_(cls.id).forEach(function (r) { rows[String(r[ST.ID]).trim()] = r; });
      if (!ids.every(function (id) { return rows[id]; })) fail_('NOT_FOUND');
      o.spot = { at: now, until: now + SPOT_MS, ids: ids, names: ids.map(function (id) { return displayName_(rows[id]); }) };
      res.gems = ids.map(function (id) { return bdayGems_(rows[id], s, me); });
      o.spot.gems = res.gems;
    } else if (req.op === 'spotEnd') {
      if (o.spot) o.spot.until = Math.min(o.spot.until, now);
    } else if (req.op === 'notice') {
      // 한 줄 공지: min 0 = 오늘 끝까지(✕로 내림), 1~180분
      const text = String(req.text || '').replace(/\s+/g, ' ').trim().slice(0, 60);
      const min = Math.round(Number(req.min) || 0);
      if (!text || min < 0 || min > 180) fail_('BAD_REQUEST');
      o.notice = { text: text, at: now, until: min ? now + min * 60000 : kstDate_(addDays_(todayKST_(), 1)).getTime() };
    } else if (req.op === 'rank') {
      // 주간 랭킹 시상식: week 0 = 전체 누적. min 동안 모니터 전체 화면 (기본 3분 · 최대 120분, ✕로 닫음) · 모니터 숨김 기간에도 보임
      const week = req.week === 'now' ? Math.max(1, weekNo_(cls, todayKST_())) : Math.max(0, Math.min(60, Math.round(Number(req.week) || 0)));
      const min = Math.max(1, Math.min(120, Math.round(Number(req.min) || 3)));
      o.rank = { at: now, until: now + min * 60000, data: rankData_(cls, week) };
      if (o.spot && now < o.spot.until) o.spot.until = now;
    } else if (req.op === 'rankEnd') {
      if (o.rank) o.rank.until = Math.min(o.rank.until, now);
    } else if (req.op === 'noticeEnd') {
      if (o.notice) o.notice.until = now;
    } else if (req.op === 'bonus') {
      // 반 전체 보너스: 오늘 도착한 사람 모두에게 (관리자·강사 계정만 · 모니터 기기 계정은 안 됨)
      if (me.info.role === DEVICE) fail_('DEVICE_ONLY');
      const amount = Math.round(Number(req.amount));
      if (!(amount >= 1 && amount <= 50)) fail_('BAD_REQUEST');
      const arrived = todayArrivals_(cls.id, todayKST_());
      if (!arrived.length) fail_('NOT_FOUND');
      addGemsMany_(arrived.map(function (a) { return [a.id, a.name]; }), amount, '🌟 반 전체 보너스', me.info.id);
      o.cheer = { at: now, amount: amount, n: arrived.length };
      res.n = arrived.length;
    } else fail_('BAD_REQUEST');
    res.live = liveSave_(cls.id, o);
    return res;
  });
}

/** 생일 축하 보석: 생일 앞뒤 7일 안일 때만, 한 해에 한 번 ('보석기록' 탭 사유로 확인). 준 보석 수(못 주면 0) */
function bdayGems_(row, s, me) {
  const n = setNum_(s, '생일보석', 20);
  if (!n) return 0;
  const b = birthOf_(row[ST.BIRTH]);
  const today = todayKST_();
  if (!b) return 0;
  const y = Number(today.slice(0, 4));
  const near = [y - 1, y, y + 1].some(function (yy) {
    const d = Date.UTC(yy, Number(b.slice(2, 4)) - 1, Number(b.slice(4, 6)));
    return Math.abs(d - Date.UTC(y, Number(today.slice(5, 7)) - 1, Number(today.slice(8, 10)))) <= 7 * 86400000;
  });
  if (!near) return 0;
  const id = String(row[ST.ID]).trim();
  const got = readRows_(gemSheet_(), GL.N).some(function (r) {
    return String(r[GL.SID]).trim() === id && String(r[GL.WHY]).indexOf(BDAY_WHY) === 0 && dateKey_(r[GL.DATE]).slice(0, 4) === today.slice(0, 4);
  });
  if (got) return 0;
  addGems_(id, String(row[ST.NAME]).trim(), n, BDAY_WHY + ' (' + today.slice(0, 4) + ')', me.info.id);
  return n;
}

/** 여러 명에게 같은 보석 (보석기록 탭에 한 번에 여러 줄) */
function addGemsMany_(people, delta, why, by) {
  if (!people.length) return;
  const sh = gemSheet_(), now = new Date(), d = kstDate_(todayKST_());
  sh.getRange(sh.getLastRow() + 1, 1, people.length, GL.N).setValues(people.map(function (p) { return [now, d, p[0], p[1], delta, safeText_(String(why)), by]; }));
  forget_(SHEETS.GEM);
  delete MEMO.__gems;
}

// ───────────────────────────── 연속 출석 (개근) ─────────────────────────────
// '수업한 날' = 그 반에서 한 명이라도 출석한 날 → 휴강한 날은 저절로 빠짐 (따로 적을 필요 없음)
// 가장 최근 수업한 날부터 거꾸로 세어, 빠짐없이 온 횟수. 주 = 횟수 ÷ 그 반 주당 수업 횟수
const STREAK_WHY = '🔥 연속 개근';
function streakFn_(classId, rows) {
  const days = {}, byId = {};
  rows.forEach(function (a) {
    if (String(a[AT.CLASS] || '').trim() !== classId) return;
    const d = dateKey_(a[AT.DATE]), id = String(a[AT.SID]).trim();
    days[d] = 1;
    (byId[id] || (byId[id] = {}))[d] = 1;
  });
  const list = Object.keys(days).sort().reverse();
  return function (id) {
    const mine = byId[id] || {};
    let n = 0;
    for (let i = 0; i < list.length; i++) { if (mine[list[i]]) n++; else break; }
    return n;
  };
}
function perWeek_(classId) {
  const c = classes_().find(function (x) { return x.id === classId; });
  return Math.max(1, c && c.days ? c.days.length : 1);
}

/** 관리자 현황용: 이 반에서 오늘 생일인 사람 (도착 여부 포함) */
function todayBirthdays_(classId, arrivedIds) {
  return classStudents_(classId)
    .filter(function (r) { return String(r[ST.STATUS]).trim() === '활성' && isBirthday_(r); })
    .map(function (r) { const id = String(r[ST.ID]).trim(); return { id: id, name: String(r[ST.NAME]).trim(), arrived: !!arrivedIds[id] }; });
}

// ───────────────────────────── 캐릭터 ─────────────────────────────
/** 화면에서 캐릭터를 그리는 데 필요한 값. 모습은 상점에서 산 것(꾸미기 열)으로만 정해집니다. */
function avatarOf_(row) {
  const look = lookOf_(row);
  const n = Number(look.stage.charAt(2));
  return {
    id: String(row[ST.ID]).trim(),
    name: String(row[ST.NAME]).trim(),
    look: look,
    // 대화 고르기용 (모니터 talk.js): 모자 색 번호 · 표정 · 소품 번호 · 단계
    month: Number(look.color.slice(0, 2)) || 0,
    mbti: look.face === 'BASIC' ? '' : look.face,
    enn: look.prop ? look.prop.charAt(1) : '',
    stage: n,
    stageName: STAGE_NAMES[n],
    nick: displayName_(row),
    seed: seedOf_(String(row[ST.ID]).trim() + '|' + String(row[ST.NAME])),
    bday: isBirthday_(row),
  };
}

/** 오늘(한국 시간)이 생일인지 — 생년월일 자체는 화면에 보내지 않고 true/false만 */
function isBirthday_(row) {
  const b = birthOf_(row[ST.BIRTH]);
  const t = todayKST_();
  return !!b && b.slice(2, 6) === t.slice(5, 7) + t.slice(8, 10);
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
  const w = Math.min(ncol, sh.getMaxColumns());
  const rows = last < 2 ? [] : sh.getRange(2, 1, last - 1, w).getValues();
  if (w < ncol) rows.forEach(function (r) { while (r.length < ncol) r.push(''); }); // 아직 없는 열은 빈칸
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

