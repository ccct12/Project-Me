/**
 * PROJECT ME · NOWON — 서버 API (Apps Script 웹앱)
 *
 * 화면(GitHub Pages)은 이 웹앱의 /exec 주소로 POST 요청을 보냅니다.
 *   - Content-Type: text/plain  (브라우저 사전 확인 요청을 피하기 위함)
 *   - body: {"action": "...", "token": "...", ...}
 *
 * 날짜·권한·중복 판정은 모두 여기(서버)에서 합니다. 화면은 믿지 않습니다.
 */

// ───────────────────────────── 기본 설정 ─────────────────────────────
const DEFAULT_SHEET_ID = '1hi9DFEYwnlGBrFf-7Gj4NCaFX6eA11ikUX-EAWKGQfo';
const TZ = 'Asia/Seoul';

const SHEETS = {
  STUDENT: '수강생',
  MISSION: '미션',
  SETTING: '설정',
  SUBMIT: '제출기록',
  ACCESS: '접속기록',
  CHANGE: '변경기록',
  DECO: '꾸미기',
  CLASS: '반',
  STAFF: '강사',
};

// 열 번호(0부터). 시트 헤더 순서와 같아야 합니다.
const ST = { ID: 0, NAME: 1, BIRTH: 2, PIN: 3, STATUS: 4, HASH: 5, ISSUED: 6, LAST: 7, FAIL: 8, LOCK: 9, CLASS: 10, N: 11 };
const MI = { ID: 0, DATE: 1, STEP: 2, TITLE: 3, CONTENT: 4, TYPE: 5, GEM: 6, QTY: 7, CODE: 8, OPEN: 9, TARGET: 10, N: 11 };
const SU = { TIME: 0, DATE: 1, SID: 2, NAME: 3, MID: 4, STEP: 5, TITLE: 6, ANSWER: 7, GEM: 8, QTY: 9, EXCL: 10, CLASS: 11, N: 12 };
// 반: 반ID | 반이름 | 가입코드 | 시작일 | 종료일 | 수업요일 | 정원 | 가입허용 | 승인필요 | 메모
const CL = { ID: 0, NAME: 1, CODE: 2, START: 3, END: 4, DAYS: 5, CAP: 6, OPEN: 7, APPROVE: 8, MEMO: 9, N: 10 };
const RECURRING = '매 수업일';

const GEMS = ['시트린', '페리도트', '사파이어', '루비', '다이아몬드'];
const STEPS = ['STEP 01', 'STEP 02', 'STEP 03'];
const ADMIN_GRANT = '관리자지급';
const LIMIT = { 한줄: 100, 서술: 1000 };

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
    const staff = STAFF_HANDLERS[req.action]; // 관리자 화면은 점검모드여도 쓸 수 있음
    if (!staff && settings['점검모드'] === true) return out_({ ok: false, error: 'MAINTENANCE' });

    const handler = staff || HANDLERS[req.action];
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
  login: login_,
  today: today_,
  submit: submit_,
  gems: gems_,
  history: history_,
  logout: logout_,
  profile: profile_,
  customize: customize_,
  bootstrap: bootstrap_,
  gemsAll: gemsAll_,
  signupCheck: signupCheck_,
  signup: signup_,
};

/** 첫 화면용: 오늘의 미션 + 내 젬미 정보를 한 번에 (요청 수를 줄여 기다림을 줄임) */
function bootstrap_(req, s) {
  return { today: today_(req, s), profile: profile_(req, s) };
}

/** 보석함 탭용: 보석 + 성장 기록을 한 번에 */
function gemsAll_(req, s) {
  return { gems: gems_(req, s), history: history_(req, s) };
}

// ───────────────────────────── 인증 ─────────────────────────────
function login_(req, s) {
  const name = normName_(req.name);
  const birth = birthOf_(req.birth);
  const pin = String(req.pin || '').trim();
  const device = deviceOf_(req.device);
  if (!name || !birth || !/^\d{4}$/.test(pin)) fail_('AUTH_FAIL');

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) fail_('BUSY');
  try {
    const sh = sheet_(SHEETS.STUDENT);
    const rows = readRows_(sh, ST.N);
    const now = new Date();

    const cands = [];
    rows.forEach(function (r, i) {
      // 이름 + 생년월일이 같은 사람만 (생년월일이 빈 칸인 수강생은 이름만으로)
      const b = birthOf_(r[ST.BIRTH]);
      if (String(r[ST.ID]).trim() && normName_(r[ST.NAME]) === name && (!b || b === birth)) cands.push({ r: r, rowNum: i + 2 });
    });
    if (!cands.length) {
      logAccess_('-', '인증실패', device);
      fail_('AUTH_FAIL'); // 이름이 명단에 없어도 같은 메시지 (명단 추측 방지)
    }

    // 잠금 확인
    const lockedUntil = cands
      .map(function (c) { return c.r[ST.LOCK]; })
      .filter(function (v) { return v instanceof Date && v > now; })
      .sort(function (a, b) { return b - a; })[0];
    if (lockedUntil) fail_('LOCKED', { minutes: Math.max(1, Math.ceil((lockedUntil - now) / 60000)) });

    const match = cands.find(function (c) { return pinOf_(c.r[ST.PIN]) === pin; });
    if (match && String(match.r[ST.STATUS]).trim() === '대기') fail_('PENDING');
    const hit = match && String(match.r[ST.STATUS]).trim() === '활성' ? match : null;

    if (!hit) {
      const max = Number(s['인증최대실패']) || 5;
      const mins = Number(s['잠금분']) || 10;
      let locked = false;
      cands.forEach(function (c) {
        const n = (Number(c.r[ST.FAIL]) || 0) + 1;
        if (n >= max) {
          sh.getRange(c.rowNum, ST.FAIL + 1, 1, 2).setValues([[0, new Date(now.getTime() + mins * 60000)]]);
          locked = true;
        } else {
          sh.getRange(c.rowNum, ST.FAIL + 1).setValue(n);
        }
      });
      logAccess_('-', locked ? '잠금' : '인증실패', device);
      if (locked) fail_('LOCKED', { minutes: mins });
      fail_('AUTH_FAIL');
    }

    // 성공: 새 토큰 발급 (이전 기기의 토큰은 자동으로 무효)
    const token = newToken_();
    sh.getRange(hit.rowNum, ST.HASH + 1, 1, 5).setValues([[hash_(token), now, now, 0, '']]);
    forget_(SHEETS.STUDENT);
    logAccess_(String(hit.r[ST.ID]), '첫인증', device);
    CacheService.getScriptCache().put(seenKey_(String(hit.r[ST.ID])), '1', 21600);

    return { token: token, name: String(hit.r[ST.NAME]) };
  } finally {
    lock.releaseLock();
  }
}

function auth_(req) {
  const token = String(req.token || '');
  if (token.length < 32) fail_('INVALID_TOKEN');
  const h = hash_(token);
  const sh = sheet_(SHEETS.STUDENT);
  const rows = readRows_(sh, ST.N);
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (r[ST.HASH] === h) {
      if (String(r[ST.STATUS]).trim() !== '활성') fail_('INVALID_TOKEN');
      return {
        id: String(r[ST.ID]).trim(),
        name: String(r[ST.NAME]).trim(),
        classId: String(r[ST.CLASS] || '').trim(),
        cls: classOfStudent_(r),
        rowNum: i + 2,
        sh: sh,
      };
    }
  }
  fail_('INVALID_TOKEN');
}

/** 하루 한 번만 접속 기록을 남깁니다. */
function markSeen_(me, device) {
  const cache = CacheService.getScriptCache();
  const key = seenKey_(me.id);
  if (cache.get(key)) return;
  cache.put(key, '1', 21600);
  me.sh.getRange(me.rowNum, ST.LAST + 1).setValue(new Date());
  logAccess_(me.id, '재접속', deviceOf_(device));
}

function logout_(req) {
  const me = auth_(req);
  me.sh.getRange(me.rowNum, ST.HASH + 1, 1, 2).setValues([['', '']]);
  forget_(SHEETS.STUDENT);
  return {};
}

// ───────────────────────────── 회원가입 ─────────────────────────────
// 수강생이 직접 가입합니다. '반' 탭의 반별 가입코드(6자리)를 알아야만 가입할 수 있고,
// 입력한 코드에 따라 반이 정해집니다. 코드가 퍼졌으면 관리자 콘솔이나 시트 메뉴에서 새로 만드세요.

/** 1단계: 가입코드만 먼저 확인 → 어느 반인지 알려 줌 (틀린 시도는 잠금에 함께 셉니다) */
function signupCheck_(req, s) {
  const cls = checkSignupCode_(req.code, s);
  return { approval: cls.approve, className: cls.name };
}

function checkSignupCode_(input, s) {
  if (s['가입허용'] === false) fail_('SIGNUP_CLOSED'); // 전체 스위치
  const cache = CacheService.getScriptCache();
  const fails = Number(cache.get('signupfail') || 0);
  if (fails >= 30) fail_('SIGNUP_LOCKED', { minutes: 10 });
  const code = String(input || '').replace(/\D/g, '');
  const cls = code.length === 6 ? classes_().find(function (c) { return c.code === code; }) : null;
  if (!cls) {
    cache.put('signupfail', String(fails + 1), 600); // 10분 동안 30번 틀리면 가입 전체 잠금
    fail_('BAD_SIGNUP_CODE');
  }
  if (!cls.open) fail_('SIGNUP_CLOSED');
  if (cls.end && todayKST_() > cls.end) fail_('SIGNUP_CLOSED');
  return cls;
}

/** 너무 쉬운 번호: 같은 숫자 4개, 1234·4321 같은 연속 번호 */
function weakPin_(pin) {
  if (/^(\d)\1{3}$/.test(pin)) return true;
  const d = pin.split('').map(Number);
  const up = d.every(function (v, i) { return i === 0 || v === d[i - 1] + 1; });
  const down = d.every(function (v, i) { return i === 0 || v === d[i - 1] - 1; });
  return up || down;
}

function signup_(req, s) {
  const cls = checkSignupCode_(req.code, s);
  const name = normName_(req.name);
  if (!/^[가-힣A-Za-z0-9]{2,10}$/.test(name)) fail_('BAD_NAME_FORMAT');
  const birth = birthOf_(req.birth);
  if (!birth) fail_('BAD_BIRTH');
  const pin = String(req.pin || '').trim();
  if (!/^\d{4}$/.test(pin) || weakPin_(pin)) fail_('WEAK_PIN');
  const device = deviceOf_(req.device);

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) fail_('BUSY');
  try {
    const sh = sheet_(SHEETS.STUDENT);
    const rows = readRows_(sh, ST.N);
    // 이름 + 생년월일이 같으면 같은 사람 → 이미 가입됨
    if (rows.some(function (r) { return normName_(r[ST.NAME]) === name && birthOf_(r[ST.BIRTH]) === birth; })) fail_('ALREADY_MEMBER');

    const cap = cls.cap;
    const count = rows.filter(function (r) {
      return String(r[ST.ID]).trim() && String(r[ST.CLASS] || '').trim() === cls.id && String(r[ST.STATUS]).trim() !== '중지';
    }).length;
    if (cap && count >= cap) fail_('FULL');

    // 개인ID: S001, S002, … (T로 시작하는 테스트 ID와 겹치지 않게)
    let max = 0;
    rows.forEach(function (r) {
      const m = String(r[ST.ID]).trim().match(/^S(\d+)$/);
      if (m) max = Math.max(max, Number(m[1]));
    });
    const id = 'S' + ('00' + (max + 1)).slice(-3);

    const pending = cls.approve;
    const now = new Date();
    const token = pending ? '' : newToken_();
    sh.appendRow([id, name, birth, pin, pending ? '대기' : '활성', token ? hash_(token) : '', token ? now : '', token ? now : '', 0, '', cls.id]);
    sh.getRange(sh.getLastRow(), ST.BIRTH + 1, 1, 2).setNumberFormat('@').setValues([[birth, pin]]);
    forget_(SHEETS.STUDENT);
    logAccess_(id, '가입', device);
    sheet_(SHEETS.CHANGE).appendRow([now, '회원가입', id, '', name + ' · ' + cls.name + (pending ? ' (승인 대기)' : ''), '수강생 직접 가입']);
    if (token) CacheService.getScriptCache().put(seenKey_(id), '1', 21600);
    return { pending: pending, token: token, name: name, className: cls.name };
  } finally {
    lock.releaseLock();
  }
}

// ───────────────────────────── 오늘의 미션 ─────────────────────────────
function today_(req, s) {
  const me = auth_(req);
  markSeen_(me, req.device);

  const date = todayKST_();
  const cls = me.cls;
  const base = {
    date: date,
    name: me.name,
    className: cls.name,
    notice: String(s['공지'] || '').trim(),
    programStart: cls.start,
    programEnd: cls.end,
    classDays: cls.daysText,
    isClassDay: isClassDay_(cls, date),
    missions: [],
  };
  if (cls.end && date > cls.end) return Object.assign(base, { ended: true });
  if (cls.start && date < cls.start) return Object.assign(base, { notStarted: true });

  const done = doneMap_(mySubs_(me.id));
  base.missions = missionsFor_(cls, date).map(function (r) {
    const id = String(r[MI.ID]).trim();
    const sub = done[id + '|' + date];
    const step = String(r[MI.STEP]).trim();
    return {
      id: id,
      step: step,
      stepName: stepName_(s, step),
      title: String(r[MI.TITLE]),
      content: String(r[MI.CONTENT]),
      answerType: answerType_(r[MI.TYPE]),
      gem: String(r[MI.GEM]).trim(),
      qty: Number(r[MI.QTY]) || 1,
      needCode: codeOf_(r, date) !== '',
      submitted: !!sub,
      myAnswer: sub ? String(sub[SU.ANSWER]) : '',
    };
  });
  return base;
}

// ───────────────────────────── 제출 ─────────────────────────────
function submit_(req, s) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) fail_('BUSY');
  try {
    const me = auth_(req);
    const date = todayKST_(); // 제출하는 "순간"의 한국 날짜
    const missionId = String(req.missionId || '').trim();

    const mission = missionsFor_(me.cls, date).find(function (r) { return String(r[MI.ID]).trim() === missionId; });
    if (!mission) fail_('EXPIRED'); // 어제 미션·다른 반 미션·없는 미션·비공개 미션 모두 여기서 막힘

    if (codeOf_(mission, date) && !codeOk_(mission, date, req.code)) fail_('WRONG_CODE');

    const type = answerType_(mission[MI.TYPE]);
    let answer = String(req.answer || '').replace(/\r\n/g, '\n').trim();
    if (type === '없음') {
      answer = '';
    } else {
      if (!answer) fail_('EMPTY_ANSWER');
      if (answer.length > LIMIT[type]) fail_('TOO_LONG', { max: LIMIT[type] });
      if (type === '한줄') answer = answer.replace(/\s*\n\s*/g, ' ');
    }

    // 같은 미션 + 같은 날짜는 한 번만 ('매 수업일' 미션은 수업일마다 한 번씩)
    if (doneMap_(mySubs_(me.id))[missionId + '|' + date]) fail_('ALREADY');

    const gem = String(mission[MI.GEM]).trim();
    const qty = Number(mission[MI.QTY]) || 1;
    sheet_(SHEETS.SUBMIT).appendRow([
      new Date(),
      kstDate_(date),
      me.id,
      me.name,
      missionId,
      String(mission[MI.STEP]).trim(),
      String(mission[MI.TITLE]),
      safeText_(answer),
      gem,
      qty,
      false,
      me.classId,
    ]);
    SpreadsheetApp.flush();
    forget_(SHEETS.SUBMIT);

    const t = gemTotals_(me.id);
    const expNow = expOf_(t.totals);
    const gain = (EXP_PER_GEM[gem] || 10) * qty;
    const before = levelInfo_(expNow - gain).level;
    const after = levelInfo_(expNow);
    return { gem: gem, qty: qty, totals: t.totals, expGain: gain, level: after.level, leveledUp: after.level > before };
  } finally {
    lock.releaseLock();
  }
}

// ───────────────────────────── 보석함 ─────────────────────────────
function gems_(req) {
  const me = auth_(req);
  const t = gemTotals_(me.id);
  const together = allSubs_().reduce(function (sum, r) {
    if (me.classId && String(r[SU.CLASS] || '').trim() !== me.classId) return sum;
    return sum + (Number(r[SU.QTY]) || 0);
  }, 0);
  return { name: me.name, className: me.cls.name, totals: t.totals, total: t.total, recent: t.recent, together: together };
}

function gemTotals_(id) {
  const totals = {};
  GEMS.forEach(function (g) { totals[g] = 0; });
  const mine = mySubs_(id);
  let total = 0;
  mine.forEach(function (r) {
    const g = String(r[SU.GEM]).trim();
    const q = Number(r[SU.QTY]) || 0;
    if (totals[g] !== undefined) totals[g] += q;
    total += q;
  });
  const recent = mine
    .slice()
    .sort(function (a, b) { return timeOf_(b[SU.TIME]) - timeOf_(a[SU.TIME]); })
    .slice(0, 5)
    .map(function (r) {
      return { date: dateKey_(r[SU.DATE]), gem: String(r[SU.GEM]).trim(), qty: Number(r[SU.QTY]) || 0, special: String(r[SU.MID]).trim() === ADMIN_GRANT };
    });
  return { totals: totals, total: total, recent: recent };
}

// ───────────────────────────── 성장 기록 ─────────────────────────────
// 미션 제목·내용은 보내지 않습니다 (자정 이후 열람 불가 규칙).
function history_(req, s) {
  const me = auth_(req);
  const date = todayKST_();
  const mine = mySubs_(me.id).sort(function (a, b) { return timeOf_(a[SU.TIME]) - timeOf_(b[SU.TIME]); });

  const items = mine.map(function (r) {
    return {
      date: dateKey_(r[SU.DATE]),
      step: String(r[SU.STEP]).trim(),
      gem: String(r[SU.GEM]).trim(),
      qty: Number(r[SU.QTY]) || 0,
      special: String(r[SU.MID]).trim() === ADMIN_GRANT,
    };
  });

  // 반 기간 동안 오늘까지 열렸던 미션(날짜별)을 STEP별로 셈
  const done = doneMap_(mine);
  const per = {};
  STEPS.forEach(function (st) { per[st] = { done: 0, total: 0 }; });
  const days = missionDays_(me.cls, date);
  Object.keys(days).forEach(function (d) {
    days[d].forEach(function (r) {
      const st = String(r[MI.STEP]).trim();
      if (!per[st]) return;
      per[st].total++;
      if (done[String(r[MI.ID]).trim() + '|' + d]) per[st].done++;
    });
  });
  const steps = STEPS.map(function (st) { return { step: st, name: stepName_(s, st), done: per[st].done, total: per[st].total }; });

  return {
    date: date,
    className: me.cls.name,
    programStart: me.cls.start,
    programEnd: me.cls.end,
    steps: steps,
    items: items,
  };
}

// ───────────────────────────── 캐릭터 성장 (젬미) ─────────────────────────────
// 보석은 쓰지 않고 쌓입니다. 쌓인 보석으로 경험치·레벨·아이템이 정해집니다.
// 화면(app.js/art.js)은 아이템 id로 그림을 그립니다. 아이템을 추가하면 art.js에도 그림을 추가하세요.

const EXP_PER_GEM = { 시트린: 10, 페리도트: 10, 사파이어: 10, 루비: 10, 다이아몬드: 30 };
const MAX_LEVEL = 30;
const STAGES = [
  { min: 1, name: '원석' },
  { min: 3, name: '꼬마 젬미' },
  { min: 6, name: '젬미' },
  { min: 10, name: '빛나는 젬미' },
  { min: 15, name: '전설의 젬미' },
];
const SLOTS = ['hat', 'face', 'body', 'hand', 'wall', 'floor', 'left', 'right', 'deco'];
const DEFAULT_EQUIP = { hat: 'hat_none', face: 'face_blush', body: 'body_none', hand: 'hand_none', wall: 'wall_cream', floor: 'floor_wood', left: 'left_none', right: 'right_none', deco: 'deco_window' };
const DEFAULT_PET_NAME = '젬미';

// req: free | gem(보석 n개) | level | streak(최고 연속 출석) | total(보석 총합)
const CATALOG = [
  ['hat_none', 'hat', '없음', 'free'],
  ['hat_beanie', 'hat', '노란 털모자', 'free'],
  ['hat_sprout', 'hat', '새싹 머리핀', 'gem', '페리도트', 2],
  ['hat_ribbon', 'hat', '빨간 리본', 'gem', '루비', 2],
  ['hat_cap', 'hat', '학사모', 'gem', '사파이어', 3],
  ['hat_wizard', 'hat', '마법사 모자', 'level', '', 8],
  ['hat_crown', 'hat', '보석 왕관', 'gem', '다이아몬드', 2],

  ['face_none', 'face', '없음', 'free'],
  ['face_blush', 'face', '볼터치', 'free'],
  ['face_glasses', 'face', '동그란 안경', 'gem', '사파이어', 1],
  ['face_star', 'face', '별 스티커', 'level', '', 5],
  ['face_shades', 'face', '선글라스', 'gem', '루비', 3],

  ['body_none', 'body', '없음', 'free'],
  ['body_scarf', 'body', '초록 스카프', 'gem', '페리도트', 4],
  ['body_cape', 'body', '노란 망토', 'gem', '시트린', 5],
  ['body_hood', 'body', '파란 후드', 'gem', '사파이어', 5],
  ['body_hero', 'body', '히어로 망토', 'gem', '루비', 5],
  ['body_robe', 'body', '별빛 로브', 'level', '', 12],

  ['hand_none', 'hand', '없음', 'free'],
  ['hand_pencil', 'hand', '연필', 'gem', '시트린', 2],
  ['hand_book', 'hand', '책', 'gem', '사파이어', 2],
  ['hand_magnifier', 'hand', '돋보기', 'gem', '페리도트', 3],
  ['hand_flag', 'hand', '깃발', 'gem', '루비', 4],
  ['hand_trophy', 'hand', '트로피', 'gem', '다이아몬드', 1],

  ['wall_cream', 'wall', '크림 벽지', 'free'],
  ['wall_stripe', 'wall', '민트 줄무늬', 'gem', '페리도트', 3],
  ['wall_sunset', 'wall', '노을 벽지', 'streak', '', 5],
  ['wall_night', 'wall', '밤하늘 벽지', 'gem', '사파이어', 6],

  ['floor_wood', 'floor', '나무 바닥', 'free'],
  ['floor_check', 'floor', '체크 타일', 'gem', '시트린', 4],
  ['floor_grass', 'floor', '잔디', 'gem', '페리도트', 6],

  ['left_none', 'left', '없음', 'free'],
  ['left_plant', 'left', '화분', 'gem', '페리도트', 1],
  ['left_lamp', 'left', '스탠드', 'gem', '시트린', 3],
  ['left_shelf', 'left', '책장', 'gem', '사파이어', 4],

  ['right_none', 'right', '없음', 'free'],
  ['right_sofa', 'right', '소파', 'level', '', 4],
  ['right_bed', 'right', '침대', 'level', '', 6],
  ['right_cabinet', 'right', '보석 진열장', 'gem', '다이아몬드', 3],

  ['deco_window', 'deco', '창문', 'free'],
  ['deco_frame', 'deco', '액자', 'level', '', 3],
  ['deco_clock', 'deco', '시계', 'streak', '', 3],
  ['deco_garland', 'deco', '별 가랜드', 'level', '', 7],
  ['deco_poster', 'deco', '슬로건 포스터', 'gem', '시트린', 7],
].map(function (a) { return { id: a[0], slot: a[1], name: a[2], type: a[3], gem: a[4] || '', need: a[5] || 0 }; });

const CATALOG_BY_ID = {};
CATALOG.forEach(function (it) { CATALOG_BY_ID[it.id] = it; });

function expOf_(totals) {
  let exp = 0;
  Object.keys(totals).forEach(function (g) { exp += (EXP_PER_GEM[g] || 10) * (Number(totals[g]) || 0); });
  return exp;
}

/** 레벨 n → n+1 필요 경험치: 20, 30, 40, … */
function levelInfo_(exp) {
  let level = 1;
  let start = 0;
  let need = 20;
  while (exp >= start + need && level < MAX_LEVEL) {
    start += need;
    level++;
    need = 20 + 10 * (level - 1);
  }
  return { level: level, exp: exp, levelStart: start, nextAt: level >= MAX_LEVEL ? start : start + need };
}

function stageOf_(level) {
  let idx = 0;
  STAGES.forEach(function (s, i) { if (level >= s.min) idx = i; });
  return idx;
}

/** 내 반에 미션이 있던 날을 기준으로 연속 출석 계산 (오늘 아직 안 했으면 어제까지로 계산) */
function streakOf_(mySubsList, today, cls) {
  const missionDays = missionDays_(cls, today);
  const done = {};
  mySubsList.forEach(function (r) {
    if (String(r[SU.MID]).trim() !== ADMIN_GRANT) done[dateKey_(r[SU.DATE])] = true;
  });
  const days = Object.keys(missionDays).sort();

  let best = 0;
  let run = 0;
  days.forEach(function (d) {
    if (done[d]) { run++; best = Math.max(best, run); } else if (d !== today) run = 0;
  });

  let current = 0;
  for (let i = days.length - 1; i >= 0; i--) {
    const d = days[i];
    if (done[d]) current++;
    else if (d === today) continue;
    else break;
  }
  return { current: current, best: best, days: Object.keys(done).length };
}

function unlockState_(it, ctx) {
  if (it.type === 'free') return { unlocked: true, have: 0, need: 0 };
  let have = 0;
  if (it.type === 'gem') have = ctx.totals[it.gem] || 0;
  else if (it.type === 'level') have = ctx.level;
  else if (it.type === 'streak') have = ctx.bestStreak;
  else if (it.type === 'total') have = ctx.total;
  return { unlocked: have >= it.need, have: Math.min(have, it.need), need: it.need };
}

function readDeco_(id) {
  const sh = decoSheet_();
  const rows = readRows_(sh, 4);
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][0]).trim() === id) {
      let equip = {};
      try { equip = JSON.parse(rows[i][2] || '{}'); } catch (e) { equip = {}; }
      return { rowNum: i + 2, petName: String(rows[i][1] || '').trim(), equip: equip };
    }
  }
  return { rowNum: 0, petName: '', equip: {} };
}

function decoSheet_() {
  const ss = ss_();
  let sh = ss.getSheetByName(SHEETS.DECO);
  if (!sh) {
    sh = ss.insertSheet(SHEETS.DECO);
    sh.getRange(1, 1, 1, 4).setValues([['개인ID', '캐릭터이름', '착용', '수정시각']]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function profile_(req) {
  const me = auth_(req);
  const date = todayKST_();
  const mine = mySubs_(me.id);
  const t = gemTotals_(me.id);
  const info = levelInfo_(expOf_(t.totals));
  const streak = streakOf_(mine, date, me.cls);
  const ctx = { totals: t.totals, total: t.total, level: info.level, bestStreak: streak.best };

  const catalog = CATALOG.map(function (it) {
    const u = unlockState_(it, ctx);
    return { id: it.id, slot: it.slot, name: it.name, type: it.type, gem: it.gem, need: it.need, unlocked: u.unlocked, have: u.have };
  });
  const unlocked = {};
  catalog.forEach(function (c) { if (c.unlocked) unlocked[c.id] = true; });

  const saved = readDeco_(me.id);
  const equip = {};
  SLOTS.forEach(function (slot) {
    const want = saved.equip[slot];
    const it = CATALOG_BY_ID[want];
    equip[slot] = it && it.slot === slot && unlocked[want] ? want : DEFAULT_EQUIP[slot];
  });

  // 가장 많이 모은 보석 = 이마 보석 색
  let crest = '시트린';
  let most = 0;
  GEMS.forEach(function (g) { if (t.totals[g] > most) { most = t.totals[g]; crest = g; } });

  const today = missionsFor_(me.cls, date);
  const done = doneMap_(mine);
  const pending = today.filter(function (r) { return !done[String(r[MI.ID]).trim() + '|' + date]; });

  const stage = stageOf_(info.level);
  return {
    name: me.name,
    className: me.cls.name,
    classDays: me.cls.daysText,
    petName: saved.petName || DEFAULT_PET_NAME,
    level: info.level,
    exp: info.exp,
    levelStart: info.levelStart,
    nextAt: info.nextAt,
    maxLevel: MAX_LEVEL,
    stage: stage,
    stageName: STAGES[stage].name,
    nextStage: STAGES[stage + 1] ? { min: STAGES[stage + 1].min, name: STAGES[stage + 1].name } : null,
    crest: crest,
    totals: t.totals,
    total: t.total,
    streak: streak.current,
    bestStreak: streak.best,
    days: streak.days,
    equip: equip,
    catalog: catalog,
    todayTotal: today.length,
    todayDone: today.length - pending.length,
    todayNeedCode: pending.filter(function (r) { return codeOf_(r, date) !== ''; }).length,
  };
}

function customize_(req) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) fail_('BUSY');
  try {
    const me = auth_(req);
    const p = profile_(req);
    const unlocked = {};
    p.catalog.forEach(function (c) { if (c.unlocked) unlocked[c.id] = true; });

    const equip = Object.assign({}, p.equip);
    const want = req.equip || {};
    SLOTS.forEach(function (slot) {
      if (want[slot] === undefined) return;
      const it = CATALOG_BY_ID[want[slot]];
      if (!it || it.slot !== slot) fail_('BAD_ITEM');
      if (!unlocked[it.id]) fail_('LOCKED_ITEM');
      equip[slot] = it.id;
    });

    let petName = p.petName;
    if (req.petName !== undefined) {
      petName = String(req.petName).replace(/[<>"'`\\]/g, '').replace(/\s+/g, ' ').trim();
      if (!petName || petName.length > 8) fail_('BAD_NAME');
    }

    const sh = decoSheet_();
    const saved = readDeco_(me.id);
    const row = [me.id, safeText_(petName), JSON.stringify(equip), new Date()];
    if (saved.rowNum) sh.getRange(saved.rowNum, 1, 1, 4).setValues([row]);
    else sh.appendRow(row);
    forget_(SHEETS.DECO);
    return { equip: equip, petName: petName };
  } finally {
    lock.releaseLock();
  }
}

// ───────────────────────────── 현장코드 ─────────────────────────────
// 미션 시트의 현장코드 칸:
//   비움   → 코드 없음
//   4자리  → 그 코드
//   자동   → 날마다 바뀌는 코드 (시트 메뉴 '오늘 출석 QR 띄우기')
//   QR     → 몇 초마다 바뀌는 코드 (관리자 QR 사이트 admin.html)
function codeOf_(missionRow, date) {
  const raw = String(missionRow[MI.CODE]).trim();
  if (!raw) return '';
  const id = String(missionRow[MI.ID]).trim();
  if (raw === '자동') return autoCode_(date, id);
  if (raw.toUpperCase() === 'QR') return windowCode_(date, id, currentWindow_(getSettings_()));
  return pinOf_(raw);
}

function codeOk_(missionRow, date, input) {
  const raw = String(missionRow[MI.CODE]).trim();
  const v = pinOf_(input);
  if (!/^\d{4}$/.test(v)) return false;
  if (raw.toUpperCase() !== 'QR') return codeOf_(missionRow, date) === v;
  // 회전 코드: 지금 코드와 'QR유효초' 안에 지나간 코드까지 인정 (찍고 → 로그인 → 제출하는 시간)
  const s = getSettings_();
  const w = currentWindow_(s);
  const back = Math.ceil(qrGrace_(s) / qrStep_(s));
  const id = String(missionRow[MI.ID]).trim();
  for (let k = 0; k <= back; k++) {
    if (windowCode_(date, id, w - k) === v) return true;
  }
  return false;
}

function qrStep_(s) { return Math.min(300, Math.max(10, Number(s['QR갱신초']) || 20)); }
function qrGrace_(s) { return Math.min(900, Math.max(qrStep_(s), Number(s['QR유효초']) || 120)); }
function currentWindow_(s) { return Math.floor(Date.now() / 1000 / qrStep_(s)); }

function windowCode_(date, missionId, w) {
  const h = hash_(codeSecret_() + '|QR|' + date + '|' + missionId + '|' + w);
  return ('0000' + (parseInt(h.slice(0, 8), 16) % 10000)).slice(-4);
}

function autoCode_(date, missionId) {
  const h = hash_(codeSecret_() + '|' + date + '|' + missionId);
  return ('0000' + (parseInt(h.slice(0, 8), 16) % 10000)).slice(-4);
}

function codeSecret_() {
  const props = PropertiesService.getScriptProperties();
  let s = props.getProperty('CODE_SECRET');
  if (!s) {
    s = newToken_();
    props.setProperty('CODE_SECRET', s);
  }
  return s;
}

// ───────────────────────────── 데이터 읽기 ─────────────────────────────
// ───────────────────────────── 반 (수강 반) ─────────────────────────────
// 반마다 기간(시작일~종료일)과 수업요일이 다릅니다.
// 미션의 '대상반' 칸: 비우거나 '전체' → 모든 반, 'C01' 또는 'C01,C02' → 그 반만.
// 미션의 '공개날짜' 칸: 날짜 → 그날 하루, '매 수업일' → 대상 반의 수업요일마다 자동으로 열림.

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

function targetsOf_(row) {
  const t = String(row[MI.TARGET] || '').trim();
  if (!t || t === '전체') return ['*'];
  return t.split(/[,\s]+/).filter(String);
}

function isRecurring_(row) { return String(row[MI.DATE]).trim() === RECURRING; }

/** 이 미션이 이 반에게 이 날짜에 열리는지 */
function missionFor_(row, cls, date) {
  if (!String(row[MI.ID]).trim() || row[MI.OPEN] !== true) return false;
  const t = targetsOf_(row);
  if (t.indexOf('*') < 0 && t.indexOf(cls.id) < 0) return false;
  if (!inPeriod_(cls, date)) return false;
  if (isRecurring_(row)) return isClassDay_(cls, date);
  return dateKey_(row[MI.DATE]) === date;
}

function missionsFor_(cls, date) {
  return readRows_(sheet_(SHEETS.MISSION), MI.N).filter(function (r) { return missionFor_(r, cls, date); });
}

/** 반 시작일(없으면 90일 전)부터 오늘까지, 미션이 있던 날 → 그날 미션 목록 */
function missionDays_(cls, today) {
  const key = '__days|' + cls.id + '|' + today;
  if (MEMO[key]) return MEMO[key];
  const rows = readRows_(sheet_(SHEETS.MISSION), MI.N);
  const out = {};
  let d = cls.start || addDays_(today, -90);
  let guard = 0;
  while (d <= today && guard++ < 400) {
    const list = rows.filter(function (r) { return missionFor_(r, cls, d); });
    if (list.length) out[d] = list;
    d = addDays_(d, 1);
  }
  MEMO[key] = out;
  return out;
}

function addDays_(date, n) {
  return Utilities.formatDate(new Date(kstDate_(date).getTime() + n * 86400000), TZ, 'yyyy-MM-dd');
}

/** 오늘 어느 반에든 열린 미션 (관리자 메뉴용, 중복 제거) */
function todayMissions_(date) {
  const list = classes_().slice();
  if (!list.length) list.push(classOfStudent_([]));
  const seen = {};
  const out = [];
  list.forEach(function (c) {
    missionsFor_(c, date).forEach(function (r) {
      const id = String(r[MI.ID]).trim();
      if (!seen[id]) { seen[id] = true; out.push(r); }
    });
  });
  return out;
}

function newClassCode_() {
  const used = {};
  classes_().forEach(function (c) { used[c.code] = true; });
  let code;
  do { code = String(100000 + Math.floor(Math.random() * 900000)); } while (used[code]);
  return code;
}

/** 제출 기록 → '미션ID|날짜' 지도 */
function doneMap_(subs) {
  const m = {};
  subs.forEach(function (r) { m[String(r[SU.MID]).trim() + '|' + dateKey_(r[SU.DATE])] = r; });
  return m;
}

function classSheet_() {
  const ss = ss_();
  let sh = ss.getSheetByName(SHEETS.CLASS);
  if (!sh) {
    sh = ss.insertSheet(SHEETS.CLASS);
    sh.getRange(1, 1, 1, CL.N).setValues([['반ID', '반이름', '가입코드', '시작일', '종료일', '수업요일', '정원', '가입허용', '승인필요', '메모']]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function allSubs_() {
  return readRows_(sheet_(SHEETS.SUBMIT), SU.N).filter(function (r) {
    return String(r[SU.SID]).trim() && !isTrue_(r[SU.EXCL]);
  });
}

function mySubs_(id) {
  return allSubs_().filter(function (r) { return String(r[SU.SID]).trim() === id; });
}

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

function pinOf_(v) {
  if (typeof v === 'number') return ('0000' + Math.round(v)).slice(-4);
  return String(v || '').trim();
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

function answerType_(v) {
  const t = String(v || '').trim();
  return t === '한줄' || t === '서술' ? t : '없음';
}

function stepName_(s, step) {
  return String(s[String(step).replace(/\s+/g, '')] || '').trim();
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

function seenKey_(id) {
  return 'seen:' + id + ':' + todayKST_();
}
