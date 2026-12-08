/**
 * PROJECT ME · NOWON — 관리자 화면(admin.html) API + 강사·기기 계정
 *
 * 역할
 *  · 총괄: 모든 반, 반·강사·주간 테마 관리
 *  · 강사: 담당 반의 수강생·출석·테마
 *  · 기기: 입구 태블릿·교육장 모니터 전용 (관리자 화면은 못 씀)
 * 비밀번호는 솔트를 섞어 여러 번 해시한 값만 저장합니다. 모든 변경은 '변경기록' 탭에 남습니다.
 */

// 강사: 아이디 | 이름 | 역할 | 담당반 | 상태 | 비밀번호해시 | 솔트 | 토큰해시 | 발급시각 | 실패횟수 | 잠금해제시각 | 마지막접속
const SF = { ID: 0, NAME: 1, ROLE: 2, CLASSES: 3, STATUS: 4, PWHASH: 5, SALT: 6, HASH: 7, ISSUED: 8, FAIL: 9, LOCK: 10, LAST: 11, N: 12 };
const STAFF_TOKEN_DAYS = 30;
const MAX_SESSIONS = 5; // 휴대폰·PC·입구 태블릿·모니터 등
const OWNER = '총괄';
const DEVICE = '기기';

const STAFF_HANDLERS = {
  aLogin: aLogin_,
  aLogout: aLogout_,
  aMe: aMe_,
  aChangePw: aChangePw_,
  aDash: aDash_,
  aStudents: aStudents_,
  aStudentDetail: aStudentDetail_,
  aStudentSave: aStudentSave_,
  aStudentAct: aStudentAct_,
  aCheckin: aCheckin_,
  aUncheck: aUncheck_,
  aThemes: aThemes_,
  aThemeSave: aThemeSave_,
  aThemeDelete: aThemeDelete_,
  aClasses: aClasses_,
  aClassSave: aClassSave_,
  aStaffList: aStaffList_,
  aStaffSave: aStaffSave_,
  aScheduleSave: aScheduleSave_,
  aMonitorSave: aMonitorSave_,
  aGemGive: aGemGive_,
  aLookReset: aLookReset_,
  aOwnSave: aOwnSave_,
  aAttendAdd: aAttendAdd_,
  aAttendDel: aAttendDel_,
  aSetupSheets: aSetupSheets_,
};

// ───────────────────────────── 로그인 ─────────────────────────────
function aLogin_(req) {
  const loginId = String(req.id || '').trim().toLowerCase();
  const pw = String(req.pw || '');
  if (!loginId || !pw) fail_('AUTH_FAIL');

  return withLock_(function () {
    const sh = staffSheet_();
    const rows = readRows_(sh, SF.N);
    const i = rows.findIndex(function (r) { return String(r[SF.ID]).trim().toLowerCase() === loginId; });
    if (i < 0) { pwHash_(pw, 'dummy-salt'); fail_('AUTH_FAIL'); } // 아이디 유무를 시간으로 알 수 없게
    const r = rows[i];
    const rowNum = i + 2;
    const now = new Date();
    if (r[SF.LOCK] instanceof Date && r[SF.LOCK] > now) fail_('LOCKED', { minutes: Math.ceil((r[SF.LOCK] - now) / 60000) });
    if (String(r[SF.STATUS]).trim() !== '활성') fail_('AUTH_FAIL');

    if (pwHash_(pw, String(r[SF.SALT])) !== String(r[SF.PWHASH])) {
      const n = (Number(r[SF.FAIL]) || 0) + 1;
      const lock = n >= 5 ? new Date(now.getTime() + 10 * 60000) : '';
      sh.getRange(rowNum, SF.FAIL + 1, 1, 2).setValues([[n >= 5 ? 0 : n, lock]]);
      if (lock) fail_('LOCKED', { minutes: 10 });
      fail_('AUTH_FAIL', { left: 5 - n });
    }
    const token = newToken_();
    const keep = sessionsOf_(r[SF.HASH]).filter(function (x) { return now.getTime() - x.t < STAFF_TOKEN_DAYS * 86400000; }).slice(0, MAX_SESSIONS - 1);
    keep.unshift({ h: hash_(token), t: now.getTime() });
    sh.getRange(rowNum, SF.HASH + 1, 1, 5).setValues([[sessionsText_(keep), now, 0, '', now]]);
    sheet_(SHEETS.ACCESS).appendRow([now, kstDate_(todayKST_()), loginId, '관리자 로그인 (' + String(req.screen || '관리자') + ')', deviceOf_(req.device)]);
    return { token: token, me: staffInfo_(r) };
  });
}

function aLogout_(req) {
  const me = staffAuth_(req, true);
  const h = hash_(String(req.token));
  const left = sessionsOf_(me.row[SF.HASH]).filter(function (x) { return x.h !== h; });
  me.sh.getRange(me.rowNum, SF.HASH + 1).setValue(sessionsText_(left));
  return {};
}

function aMe_(req, s) {
  const me = staffAuth_(req, true);
  if (me.owner) ensureShopSettings_(s);
  return {
    me: me.info,
    classes: visibleClasses_(me).map(classOut_),
    themes: THEMES,
    shop: shopItems_(),
    gemRule: { attend: setNum_(s, '출석보석', 10), first: setNum_(s, '첫출석보석', 10), early: String(s['일찍보너스'] == null ? '3,2,1' : s['일찍보너스']) },
    talk: talkStats_(),
    crew: crewBook_().rows,
    sheet: me.owner ? sheetLinks_() : null,
    sheetReady: String(sheet_(SHEETS.STUDENT).getRange(1, 4).getValue()).trim() === '반ID',
    site: String(s['사이트주소'] || ''),
    schedule: scheduleOf_(s),
    monitorOpen: monitorOpenOf_(s),
  };
}

function aChangePw_(req) {
  const me = staffAuth_(req, true);
  const next = String(req.next || '');
  if (pwHash_(String(req.old || ''), String(me.row[SF.SALT])) !== String(me.row[SF.PWHASH])) fail_('AUTH_FAIL');
  checkPw_(next);
  const salt = newToken_().slice(0, 16);
  me.sh.getRange(me.rowNum, SF.PWHASH + 1, 1, 2).setValues([[pwHash_(next, salt), salt]]);
  staffLog_(me, '비밀번호 변경', me.info.id, '', '', '본인');
  return {};
}

// ───────────────────────────── 현황 (오늘 출석) ─────────────────────────────
function aDash_(req) {
  const me = staffAuth_(req);
  const date = todayKST_();
  return {
    date: date,
    classes: visibleClasses_(me).map(function (c) {
      const arrived = todayArrivals_(c.id, date);
      const came = {};
      arrived.forEach(function (a) { came[a.id] = true; });
      const missing = classStudents_(c.id)
        .filter(function (r) { return String(r[ST.STATUS]).trim() === '활성' && !came[String(r[ST.ID]).trim()]; })
        .map(function (r) { return { id: String(r[ST.ID]).trim(), name: String(r[ST.NAME]).trim() }; })
        .sort(function (a, b) { return a.name.localeCompare(b.name, 'ko'); });
      return {
        id: c.id, name: c.name, daysText: c.daysText, start: c.start, end: c.end,
        isClassDay: isClassDay_(c, date), theme: themeFor_(c.id, date),
        arrived: arrived, missing: missing,
        bdays: todayBirthdays_(c.id, came), live: liveOf_(c.id), schedule: classSchedule_(c), now: Date.now(),
      };
    }),
  };
}

// ───────────────────────────── 수강생 ─────────────────────────────
function aStudents_(req) {
  const me = staffAuth_(req);
  const ids = visibleClassIds_(me);
  const days = {};
  readRows_(sheet_(SHEETS.ATTEND), AT.N).forEach(function (a) {
    const id = String(a[AT.SID]).trim();
    days[id] = (days[id] || 0) + 1;
  });
  const gems = gemTotals_();
  const now = new Date();
  return {
    students: readRows_(sheet_(SHEETS.STUDENT), ST.N)
      .filter(function (r) { return String(r[ST.ID]).trim() && (me.owner || ids[String(r[ST.CLASS] || '').trim()]); })
      .map(function (r) {
        const id = String(r[ST.ID]).trim();
        const av = avatarOf_(r);
        const g = gems[id] || { gems: 0, earned: 0, spent: 0 };
        av.gems = g.gems; av.earned = g.earned; av.spent = g.spent;
        av.own = ownOf_(r);
        av.realMbti = mbtiOf_(r[ST.MBTI]);
        av.realEnn = ennOf_(r[ST.ENN]);
        av.birth = birthOf_(r[ST.BIRTH]);
        av.status = String(r[ST.STATUS]).trim();
        av.classId = String(r[ST.CLASS] || '').trim();
        av.locked = r[ST.LOCK] instanceof Date && r[ST.LOCK] > now;
        av.days = days[id] || 0;
        av.last = timeOf_(r[ST.LAST]);
        av.nickRaw = String(r[ST.NICK] || '').trim();
        av.stats = statsOf_(id);
        return av;
      }),
  };
}

function aStudentDetail_(req) {
  const me = staffAuth_(req);
  const st = findStudent_(me, req.sid);
  const list = readRows_(sheet_(SHEETS.ATTEND), AT.N)
    .filter(function (a) { return String(a[AT.SID]).trim() === st.id; })
    .sort(function (a, b) { return timeOf_(b[AT.TIME]) - timeOf_(a[AT.TIME]); })
    .map(function (a) { return { date: dateKey_(a[AT.DATE]), time: timeOf_(a[AT.TIME]), order: Number(a[AT.ORDER]) || 0, points: Number(a[AT.POINTS]) || 0 }; });
  const gemLog = readRows_(gemSheet_(), GL.N)
    .filter(function (r) { return String(r[GL.SID]).trim() === st.id; })
    .sort(function (a, b) { return timeOf_(b[GL.TIME]) - timeOf_(a[GL.TIME]); })
    .slice(0, 60)
    .map(function (r) { return { time: timeOf_(r[GL.TIME]), delta: Number(r[GL.DELTA]) || 0, why: String(r[GL.WHY] || ''), by: String(r[GL.BY] || '') }; });
  return { id: st.id, attendance: list, gemLog: gemLog, gems: gemsOf_(st.id).gems };
}

/** 수강생 추가·수정. 아이디 = 이름, 비밀번호 = 생년월일 6자리 */
function aStudentSave_(req) {
  const me = staffAuth_(req);
  const v = req.student || {};
  const name = normName_(v.name).slice(0, 10);
  if (!/^[가-힣A-Za-z0-9]{2,10}$/.test(name)) fail_('BAD_INPUT', { field: '이름(띄어쓰기 없이 2~10자)' });
  const birth = birthOf_(v.birth);
  if (!birth) fail_('BAD_INPUT', { field: '생년월일 6자리' });
  const cls = classById_(v.classId);
  if (!cls || !canClass_(me, cls.id)) fail_('BAD_INPUT', { field: '반' });
  const mbti = v.mbti ? mbtiOf_(v.mbti) : '';
  if (v.mbti && !mbti) fail_('BAD_INPUT', { field: 'MBTI' });
  const enn = v.enn ? ennOf_(v.enn) : '';
  if (v.enn && !enn) fail_('BAD_INPUT', { field: '애니어그램(1~9, 예: 4 또는 4w5)' });
  const status = ['활성', '중지'].indexOf(v.status) >= 0 ? v.status : '활성';
  const nick = String(v.nick == null ? '' : v.nick).replace(/\s+/g, ' ').trim().slice(0, 12);

  return withLock_(function () {
    const sh = sheet_(SHEETS.STUDENT);
    const rows = readRows_(sh, ST.N);
    const dup = rows.findIndex(function (r) {
      return normName_(r[ST.NAME]) === name && birthOf_(r[ST.BIRTH]) === birth && String(r[ST.ID]).trim() !== String(v.id || '');
    });
    if (dup >= 0) fail_('BAD_INPUT', { field: '같은 이름·생년월일 수강생이 이미 있음' });
    if (v.id) {
      const st = findStudent_(me, v.id);
      const old = st.row;
      sh.getRange(st.rowNum, ST.BIRTH + 1).setNumberFormat('@');
      sh.getRange(st.rowNum, 1, 1, 5).setValues([[st.id, name, birth, cls.id, status]]);
      sh.getRange(st.rowNum, ST.MBTI + 1, 1, 2).setValues([[mbti, enn]]);
      if (v.nick !== undefined) sh.getRange(st.rowNum, ST.NICK + 1).setValue(safeText_(nick));
      forget_(SHEETS.STUDENT);
      staffLog_(me, '수강생 수정', st.id, String(old[ST.NAME]) + ' ' + String(old[ST.CLASS]) + ' ' + String(old[ST.MBTI]) + ' ' + String(old[ST.ENN]), name + ' ' + cls.id + ' ' + mbti + ' ' + enn + ' ' + status, '관리자 화면');
      return { id: st.id };
    }
    let max = 0;
    rows.forEach(function (r) { const n = Number(String(r[ST.ID]).replace(/\D/g, '')); if (n > max) max = n; });
    const id = 'S' + ('00' + (max + 1)).slice(-3);
    const rowNum = rows.length + 2;
    sh.getRange(rowNum, ST.BIRTH + 1).setNumberFormat('@');
    sh.getRange(rowNum, 1, 1, 5).setValues([[id, name, birth, cls.id, status]]);
    sh.getRange(rowNum, ST.GEMS + 1, 1, 2).setFormulas([studentFormulas_(rowNum)]);
    sh.getRange(rowNum, ST.COLOR + 1, 1, 3).setValues([['베이지', '기본', '']]);
    setStatFormulas_(sh, rowNum);
    sh.getRange(rowNum, ST.MBTI + 1, 1, 2).setValues([[mbti, enn]]);
    sh.getRange(rowNum, ST.FAIL + 1).setValue(0);
    if (nick) sh.getRange(rowNum, ST.NICK + 1).setValue(safeText_(nick));
    forget_(SHEETS.STUDENT);
    staffLog_(me, '수강생 추가', id, '', name + ' ' + cls.id + ' ' + mbti + ' ' + enn, '관리자 화면');
    return { id: id };
  });
}

function aStudentAct_(req) {
  const me = staffAuth_(req);
  const act = String(req.act || '');
  return withLock_(function () {
    const st = findStudent_(me, req.sid);
    const sh = st.sh;
    const n = st.rowNum;
    const status = String(st.row[ST.STATUS]).trim();
    let result = {};
    if (act === 'activate') {
      sh.getRange(n, ST.STATUS + 1).setValue('활성');
      staffLog_(me, '이용 재개', st.id, status, '활성', '관리자 화면');
    } else if (act === 'suspend') {
      sh.getRange(n, ST.STATUS + 1).setValue('중지');
      staffLog_(me, '이용 중지', st.id, status, '중지', String(req.reason || '관리자 화면'));
    } else if (act === 'unlock') {
      sh.getRange(n, ST.FAIL + 1, 1, 2).setValues([[0, '']]);
      staffLog_(me, '잠금 해제', st.id, '실패 ' + (st.row[ST.FAIL] || 0) + '회', '0회', '관리자 화면');
    } else {
      fail_('BAD_REQUEST');
    }
    forget_(SHEETS.STUDENT);
    return result;
  });
}

/** 인증번호를 잊은 수강생을 강사가 직접 출석 처리 */
function aCheckin_(req, s) {
  const me = staffAuth_(req);
  return withLock_(function () {
    const st = findStudent_(me, req.sid);
    if (String(st.row[ST.STATUS]).trim() !== '활성') fail_('INACTIVE');
    const r = recordAttendance_(st, me, s, new Date());
    if (!r.already) staffLog_(me, '직접 출석', st.id, '', r.order + '번째', '관리자 화면');
    return r;
  });
}

/** 잘못 찍힌 오늘 출석 취소 (오늘 것만) */
function aUncheck_(req) {
  const me = staffAuth_(req);
  return withLock_(function () {
    const st = findStudent_(me, req.sid);
    const date = todayKST_();
    const sh = sheet_(SHEETS.ATTEND);
    const rows = readRows_(sh, AT.N);
    const i = rows.findIndex(function (a) { return String(a[AT.SID]).trim() === st.id && dateKey_(a[AT.DATE]) === date; });
    if (i < 0) fail_('NOT_FOUND');
    sh.deleteRow(i + 2);
    forget_(SHEETS.ATTEND);
    staffLog_(me, '출석 취소', st.id, date + ' ' + rows[i][AT.ORDER] + '번째', '(취소)', String(req.reason || '관리자 화면'));
    return {};
  });
}

function newPin_() {
  let pin;
  do { pin = ('0000' + Math.floor(Math.random() * 10000)).slice(-4); } while (weakPin_(pin));
  return pin;
}

// ───────────────────────────── 주간 테마 ─────────────────────────────
function aThemes_(req) {
  const me = staffAuth_(req);
  const sh = themeSheet_();
  const ids = visibleClassIds_(me);
  return {
    today: todayKST_(),
    themes: readRows_(sh, TH.N).map(function (r, i) {
      return { row: i + 2, start: dateKey_(r[TH.START]), theme: themeName_(r[TH.THEME]), title: String(r[TH.TITLE] || ''), phrase: String(r[TH.PHRASE] || ''), classes: classListOf_(r[TH.CLASS] === '전체' ? '' : r[TH.CLASS]) };
    }).filter(function (t) {
      return t.start && (me.owner || !t.classes.length || t.classes.some(function (c) { return ids[c]; }));
    }).sort(function (a, b) { return a.start < b.start ? 1 : -1; }),
  };
}

function aThemeSave_(req) {
  const me = staffAuth_(req);
  const t = req.theme || {};
  const start = dateKey_(t.start);
  if (!start) fail_('BAD_INPUT', { field: '시작일' });
  const theme = themeName_(t.theme);
  const title = String(t.title || '').trim().slice(0, 40);
  const phrase = String(t.phrase || '').trim().slice(0, 120);
  const classes = (Array.isArray(t.classes) ? t.classes : []).filter(function (c) { return classById_(c); });
  if (!me.owner && (!classes.length || !classes.every(function (c) { return canClass_(me, c); }))) fail_('FORBIDDEN');
  return withLock_(function () {
    const sh = themeSheet_();
    const rows = readRows_(sh, TH.N);
    const row = [kstDate_(start), theme, safeText_(title || theme), safeText_(phrase), classes.length ? classes.join(',') : '전체'];
    let rowNum = Number(t.row) || 0;
    if (rowNum) {
      if (rowNum < 2 || rowNum > rows.length + 1) fail_('NOT_FOUND');
      const old = rows[rowNum - 2];
      const oldCls = classListOf_(old[TH.CLASS] === '전체' ? '' : old[TH.CLASS]);
      if (!me.owner && (!oldCls.length || !oldCls.every(function (c) { return canClass_(me, c); }))) fail_('FORBIDDEN');
    } else {
      rowNum = rows.length + 2;
    }
    sh.getRange(rowNum, 1, 1, TH.N).setValues([row]);
    sh.getRange(rowNum, TH.START + 1).setNumberFormat('yyyy-mm-dd (ddd)');
    forget_(SHEETS.THEME);
    staffLog_(me, t.row ? '테마 수정' : '테마 추가', start, '', theme + ' · ' + (title || theme), '관리자 화면');
    return {};
  });
}

function aThemeDelete_(req) {
  const me = staffAuth_(req);
  return withLock_(function () {
    const sh = themeSheet_();
    const rows = readRows_(sh, TH.N);
    const rowNum = Number(req.row) || 0;
    if (rowNum < 2 || rowNum > rows.length + 1) fail_('NOT_FOUND');
    const old = rows[rowNum - 2];
    const oldCls = classListOf_(old[TH.CLASS] === '전체' ? '' : old[TH.CLASS]);
    if (!me.owner && (!oldCls.length || !oldCls.every(function (c) { return canClass_(me, c); }))) fail_('FORBIDDEN');
    sh.deleteRow(rowNum);
    forget_(SHEETS.THEME);
    staffLog_(me, '테마 삭제', dateKey_(old[TH.START]), String(old[TH.TITLE]), '(삭제)', '관리자 화면');
    return {};
  });
}

function themeSheet_() {
  const ss = ss_();
  let sh = ss.getSheetByName(SHEETS.THEME);
  if (!sh) {
    sh = ss.insertSheet(SHEETS.THEME);
    sh.getRange(1, 1, 1, TH.N).setValues([['시작일', '테마', '제목', '문구', '대상반']]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

// ───────────────────────────── 반 ─────────────────────────────
function aClasses_(req) {
  const me = staffAuth_(req);
  const students = readRows_(sheet_(SHEETS.STUDENT), ST.N);
  const staff = readRows_(staffSheet_(), SF.N);
  return {
    classes: visibleClasses_(me).map(function (c) {
      const o = classOut_(c);
      o.count = students.filter(function (r) { return String(r[ST.CLASS] || '').trim() === c.id && String(r[ST.STATUS]).trim() === '활성'; }).length;
      o.teachers = staff.filter(function (r) {
        return String(r[SF.STATUS]).trim() === '활성' && String(r[SF.ROLE]).trim() !== DEVICE && classListOf_(r[SF.CLASSES]).indexOf(c.id) >= 0;
      }).map(function (r) { return String(r[SF.NAME]); });
      return o;
    }),
  };
}

function aClassSave_(req) {
  const me = staffAuth_(req);
  const c = req.cls || {};
  const id = String(c.id || '').trim();
  if (!me.owner && !(id && canClass_(me, id))) fail_('FORBIDDEN');
  const name = String(c.name || '').trim().slice(0, 30);
  if (!name) fail_('BAD_INPUT', { field: '반 이름' });
  const start = dateKey_(c.start);
  const end = dateKey_(c.end);
  if (!start || !end || end < start) fail_('BAD_INPUT', { field: '기간' });
  const days = (Array.isArray(c.days) ? c.days : []).map(Number).filter(function (d) { return d >= 0 && d <= 6; });
  if (!days.length) fail_('BAD_INPUT', { field: '수업 요일' });
  const daysText = days.length === 7 ? '매일' : days.sort().map(function (d) { return DOW_NAMES[d]; }).join(',');
  const cap = Math.max(0, Math.round(Number(c.cap) || 0));
  const slot = SLOTS.indexOf(String(c.slot || '')) >= 0 ? String(c.slot) : '둘 다';

  return withLock_(function () {
    const sh = classSheet_();
    const rows = readRows_(sh, CL.N);
    let rowNum;
    let newId = id;
    if (id) {
      const i = rows.findIndex(function (r) { return String(r[CL.ID]).trim() === id; });
      if (i < 0) fail_('NOT_FOUND');
      rowNum = i + 2;
    } else {
      let max = 0;
      rows.forEach(function (r) { const n = Number(String(r[CL.ID]).replace(/\D/g, '')); if (n > max) max = n; });
      newId = 'C' + ('0' + (max + 1)).slice(-2);
      rowNum = rows.length + 2;
    }
    sh.getRange(rowNum, 1, 1, 2).setValues([[newId, safeText_(name)]]);
    sh.getRange(rowNum, CL.START + 1, 1, 4).setValues([[kstDate_(start), kstDate_(end), daysText, cap || '']]);
    sh.getRange(rowNum, CL.MEMO + 1, 1, 2).setValues([[safeText_(String(c.memo || '').slice(0, 200)), slot]]);
    if (!String(sh.getRange(1, CL.SLOT + 1).getValue()).trim()) sh.getRange(1, CL.SLOT + 1).setValue('수업시간').setFontWeight('bold');
    sh.getRange(rowNum, CL.START + 1, 1, 2).setNumberFormat('yyyy-mm-dd (ddd)');
    forget_(SHEETS.CLASS);
    delete MEMO.__classes;
    staffLog_(me, id ? '반 수정' : '반 추가', newId, '', name + ' ' + start + '~' + end + ' ' + daysText + ' ' + slot, '관리자 화면');
    return { id: newId };
  });
}

// ───────────────────────────── 수업 시간 (총괄만) ─────────────────────────────
/** req.schedule: { morning: '10:00~12:00', evening: '19:30~21:30' } → 설정 탭 '아침수업' · '저녁수업' */
function aScheduleSave_(req) {
  const me = staffAuth_(req);
  if (!me.owner) fail_('FORBIDDEN');
  const v = req.schedule || {};
  const pairs = [['아침수업', v.morning], ['저녁수업', v.evening]];
  pairs.forEach(function (p) { if (!parseRange_(p[1])) fail_('BAD_INPUT', { field: p[0] + ' 시간 (시작이 끝보다 앞)' }); });
  return withLock_(function () {
    const sh = sheet_(SHEETS.SETTING);
    const rows = readRows_(sh, 2);
    pairs.forEach(function (p) {
      const text = parseRange_(p[1]).join('~');
      const i = rows.findIndex(function (r) { return String(r[0]).trim() === p[0]; });
      const old = i >= 0 ? String(rows[i][1]) : '';
      if (i >= 0) sh.getRange(i + 2, 2).setNumberFormat('@').setValue(text);
      else { sh.appendRow([p[0], text]); sh.getRange(sh.getLastRow(), 2).setNumberFormat('@').setValue(text); }
      if (old !== text) staffLog_(me, '수업 시간 변경', p[0], old, text, '관리자 화면');
    });
    forget_(SHEETS.SETTING);
    CacheService.getScriptCache().remove('settings');
    return { schedule: scheduleOf_(getSettings_()) };
  });
}

// ───────────────────────────── 모니터 공개 (첫 달 숨김) ─────────────────────────────
/** 설정 탭 '모니터공개일' 값: '' = 숨김 · 'YYYY-MM-DD' = 그날부터 · '공개' = 바로 */
function monitorOpenOf_(s) {
  const v = String(s['모니터공개일'] || '').trim();
  return v === '공개' || /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
}
/** req.open: '' | 'YYYY-MM-DD' | '공개' → 설정 탭 '모니터공개일' (총괄만) */
function aMonitorSave_(req) {
  const me = staffAuth_(req);
  if (!me.owner) fail_('FORBIDDEN');
  const v = String(req.open || '').trim();
  if (v && v !== '공개' && !/^\d{4}-\d{2}-\d{2}$/.test(v)) fail_('BAD_INPUT', { field: '모니터 공개일' });
  return withLock_(function () {
    const sh = sheet_(SHEETS.SETTING);
    const rows = readRows_(sh, 2);
    const i = rows.findIndex(function (r) { return String(r[0]).trim() === '모니터공개일'; });
    const old = i >= 0 ? (rows[i][1] instanceof Date ? dateKey_(rows[i][1]) : String(rows[i][1])) : '';
    if (i >= 0) sh.getRange(i + 2, 2).setNumberFormat('@').setValue(v);
    else { sh.appendRow(['모니터공개일', '']); sh.getRange(sh.getLastRow(), 2).setNumberFormat('@').setValue(v); }
    if (old !== v) staffLog_(me, '모니터 공개일 변경', '모니터공개일', old, v || '(숨김)', '관리자 화면');
    forget_(SHEETS.SETTING);
    CacheService.getScriptCache().remove('settings');
    return { monitorOpen: monitorOpenOf_(getSettings_()) };
  });
}

// ───────────────────────────── 강사·기기 계정 (총괄만) ─────────────────────────────
function aStaffList_(req) {
  const me = staffAuth_(req);
  if (!me.owner) fail_('FORBIDDEN');
  return {
    staff: readRows_(staffSheet_(), SF.N).filter(function (r) { return String(r[SF.ID]).trim(); }).map(function (r) {
      const o = staffInfo_(r);
      o.status = String(r[SF.STATUS]).trim();
      o.last = timeOf_(r[SF.LAST]);
      return o;
    }),
  };
}

function aStaffSave_(req) {
  const me = staffAuth_(req);
  if (!me.owner) fail_('FORBIDDEN');
  const t = req.staff || {};
  const loginId = String(t.id || '').trim().toLowerCase();
  if (!/^[a-z0-9_]{4,20}$/.test(loginId)) fail_('BAD_INPUT', { field: '아이디(영문·숫자 4~20자)' });
  const name = String(t.name || '').trim().slice(0, 20);
  if (!name) fail_('BAD_INPUT', { field: '이름' });
  const role = t.role === OWNER ? OWNER : t.role === DEVICE ? DEVICE : '강사';
  const cls = (Array.isArray(t.classes) ? t.classes : []).filter(function (c) { return classById_(c); });
  const status = t.status === '중지' ? '중지' : '활성';
  if (loginId === me.info.id && (role !== OWNER || status !== '활성')) fail_('BAD_INPUT', { field: '내 계정은 총괄·활성으로 유지' });

  return withLock_(function () {
    const sh = staffSheet_();
    const rows = readRows_(sh, SF.N);
    const i = rows.findIndex(function (r) { return String(r[SF.ID]).trim().toLowerCase() === loginId; });
    if (t.isNew && i >= 0) fail_('BAD_INPUT', { field: '이미 있는 아이디' });
    if (!t.isNew && i < 0) fail_('NOT_FOUND');
    let temp = '';
    if (i < 0) {
      temp = makeTempPassword_();
      const salt = newToken_().slice(0, 16);
      sh.appendRow([loginId, safeText_(name), role, cls.join(','), status, pwHash_(temp, salt), salt, '', '', 0, '', '']);
      staffLog_(me, '계정 추가', loginId, '', name + ' ' + role + ' ' + cls.join(','), '관리자 화면');
    } else {
      const rowNum = i + 2;
      sh.getRange(rowNum, SF.NAME + 1, 1, 4).setValues([[safeText_(name), role, cls.join(','), status]]);
      if (status !== '활성') sh.getRange(rowNum, SF.HASH + 1, 1, 2).setValues([['', '']]);
      if (t.resetPw) {
        temp = makeTempPassword_();
        const salt = newToken_().slice(0, 16);
        sh.getRange(rowNum, SF.PWHASH + 1, 1, 2).setValues([[pwHash_(temp, salt), salt]]);
        sh.getRange(rowNum, SF.HASH + 1, 1, 2).setValues([['', '']]);
        sh.getRange(rowNum, SF.FAIL + 1, 1, 2).setValues([[0, '']]);
      }
      staffLog_(me, t.resetPw ? '계정 수정·비밀번호 초기화' : '계정 수정', loginId, '', name + ' ' + role + ' ' + cls.join(',') + ' ' + status, '관리자 화면');
    }
    forget_(SHEETS.STAFF);
    return { tempPw: temp };
  });
}

// ───────────────────────────── 권한·도우미 ─────────────────────────────
/** allowDevice: 입구 태블릿·모니터처럼 '기기' 계정도 쓸 수 있는 요청이면 true */
function staffAuth_(req, allowDevice) {
  const token = String(req.token || '');
  if (token.length < 32) fail_('INVALID_TOKEN');
  const h = hash_(token);
  const sh = staffSheet_();
  const rows = readRows_(sh, SF.N);
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const sess = sessionsOf_(r[SF.HASH]).find(function (x) { return x.h === h; });
    if (!sess) continue;
    if (String(r[SF.STATUS]).trim() !== '활성') fail_('INVALID_TOKEN');
    if (Date.now() - sess.t > STAFF_TOKEN_DAYS * 86400000) fail_('INVALID_TOKEN');
    const info = staffInfo_(r);
    if (info.role === DEVICE && !allowDevice) fail_('DEVICE_ONLY');
    return { row: r, rowNum: i + 2, sh: sh, info: info, owner: info.role === OWNER, classes: info.classes };
  }
  fail_('INVALID_TOKEN');
}

/** 토큰해시 칸: '해시:발급ms,해시:발급ms' (기기 여러 대 로그인 유지) */
function sessionsOf_(v) {
  return String(v || '').split(',').map(function (p) {
    const a = p.split(':');
    return { h: a[0], t: Number(a[1]) || 0 };
  }).filter(function (x) { return x.h.length === 64; });
}

function sessionsText_(list) {
  return list.map(function (x) { return x.h + ':' + x.t; }).join(',');
}

function staffInfo_(r) {
  const role = String(r[SF.ROLE]).trim();
  return {
    id: String(r[SF.ID]).trim().toLowerCase(),
    name: String(r[SF.NAME]).trim(),
    role: role === OWNER ? OWNER : role === DEVICE ? DEVICE : '강사',
    classes: classListOf_(r[SF.CLASSES]),
  };
}

function classListOf_(v) {
  return String(v || '').split(/[,\s]+/).map(function (x) { return x.trim(); }).filter(String);
}

function visibleClasses_(me) {
  return classes_().filter(function (c) { return me.owner || me.classes.indexOf(c.id) >= 0; });
}

function visibleClassIds_(me) {
  const o = {};
  visibleClasses_(me).forEach(function (c) { o[c.id] = true; });
  return o;
}

function canClass_(me, classId) { return me.owner || me.classes.indexOf(classId) >= 0; }

function classOut_(c) {
  return { id: c.id, name: c.name, start: c.start, end: c.end, days: c.days, daysText: c.daysText, cap: c.cap, memo: c.memo, slot: c.slot };
}

function findStudent_(me, sid) {
  sid = String(sid || '').trim();
  const sh = sheet_(SHEETS.STUDENT);
  const rows = readRows_(sh, ST.N);
  const i = rows.findIndex(function (r) { return String(r[ST.ID]).trim() === sid; });
  if (i < 0) fail_('NOT_FOUND');
  const c = String(rows[i][ST.CLASS] || '').trim();
  if (!me.owner && me.classes.indexOf(c) < 0) fail_('FORBIDDEN');
  return { id: sid, row: rows[i], rowNum: i + 2, sh: sh };
}

function staffLog_(me, work, target, before, after, reason) {
  sheet_(SHEETS.CHANGE).appendRow([new Date(), work, target, before, after, reason + ' · ' + me.info.name + '(' + me.info.id + ')']);
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) fail_('BUSY');
  try { return fn(); } finally { lock.releaseLock(); }
}

function pwHash_(pw, salt) {
  let h = hash_(salt + '|' + pw);
  for (let i = 0; i < 300; i++) h = hash_(h + salt);
  return h;
}

function checkPw_(pw) {
  if (pw.length < 8 || pw.length > 64 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) fail_('WEAK_PW');
}

function makeTempPassword_() {
  const chars = 'abcdefghjkmnpqrstuvwxyz';
  const nums = '23456789';
  let out = '';
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  for (let i = 0; i < 4; i++) out += nums[Math.floor(Math.random() * nums.length)];
  return out.slice(0, 5) + '-' + out.slice(5);
}

function staffSheet_() {
  const ss = ss_();
  let sh = ss.getSheetByName(SHEETS.STAFF);
  if (!sh) {
    sh = ss.insertSheet(SHEETS.STAFF);
    sh.getRange(1, 1, 1, SF.N).setValues([['아이디', '이름', '역할', '담당반', '상태', '비밀번호해시', '솔트', '토큰해시', '발급시각', '실패횟수', '잠금해제시각', '마지막접속']]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

/** 시트 메뉴에서 호출: 총괄 계정 만들기 / 비밀번호 초기화 */
function staffUpsertOwner_(loginId, name, pw) {
  return withLock_(function () {
    const sh = staffSheet_();
    const rows = readRows_(sh, SF.N);
    const i = rows.findIndex(function (r) { return String(r[SF.ID]).trim().toLowerCase() === loginId; });
    const salt = newToken_().slice(0, 16);
    if (i < 0) {
      sh.appendRow([loginId, safeText_(name), OWNER, '', '활성', pwHash_(pw, salt), salt, '', '', 0, '', '']);
      forget_(SHEETS.STAFF);
      return { created: true };
    }
    sh.getRange(i + 2, SF.ROLE + 1, 1, 9).setValues([[OWNER, rows[i][SF.CLASSES], '활성', pwHash_(pw, salt), salt, '', '', 0, '']]);
    forget_(SHEETS.STAFF);
    return { created: false };
  });
}

// ───────────────────────────── 출석 기록 고치기 (지난 날짜 포함) ─────────────────────────────
/** 지난 출석 넣기 (출석 보석은 기본 출석보석만, 순서는 그날 마지막) */
function aAttendAdd_(req, s) {
  const me = staffAuth_(req);
  const date = dateKey_(req.date);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || date > todayKST_()) fail_('BAD_INPUT', { field: '날짜 (오늘 또는 지난 날)' });
  return withLock_(function () {
    const st = findStudent_(me, req.sid);
    const rows = readRows_(sheet_(SHEETS.ATTEND), AT.N);
    if (rows.some(function (a) { return String(a[AT.SID]).trim() === st.id && dateKey_(a[AT.DATE]) === date; })) fail_('BAD_INPUT', { field: '그날은 이미 출석 기록이 있음' });
    const cls = String(st.row[ST.CLASS] || '').trim();
    const order = rows.filter(function (a) { return dateKey_(a[AT.DATE]) === date && String(a[AT.CLASS] || '').trim() === cls; }).length + 1;
    const first = rows.some(function (a) { return String(a[AT.SID]).trim() === st.id; }) ? 0 : setNum_(s, '첫출석보석', 10);
    const points = setNum_(s, '출석보석', 10) + first;
    sheet_(SHEETS.ATTEND).appendRow([new Date(date + 'T12:00:00+09:00'), kstDate_(date), st.id, String(st.row[ST.NAME]), cls, order, points, me.info.id + '(직접)']);
    forget_(SHEETS.ATTEND); delete MEMO.__gems;
    staffLog_(me, '지난 출석 추가', st.id, '', date + ' +' + points, '관리자 화면');
    return { date: date, order: order, points: points };
  });
}

/** 출석 기록 지우기 (그날 받은 출석 보석도 같이 빠짐) */
function aAttendDel_(req) {
  const me = staffAuth_(req);
  const date = dateKey_(req.date);
  return withLock_(function () {
    const st = findStudent_(me, req.sid);
    const sh = sheet_(SHEETS.ATTEND);
    const rows = readRows_(sh, AT.N);
    for (let i = rows.length - 1; i >= 0; i--) {
      if (String(rows[i][AT.SID]).trim() === st.id && dateKey_(rows[i][AT.DATE]) === date) {
        sh.deleteRow(i + 2);
        forget_(SHEETS.ATTEND); delete MEMO.__gems;
        staffLog_(me, '출석 기록 삭제', st.id, date + ' +' + (rows[i][AT.POINTS] || 0), '(삭제)', '관리자 화면');
        return { date: date };
      }
    }
    fail_('NOT_FOUND');
  });
}

/** 총괄: 시트 정리·업데이트 (관리자 화면 버튼) */
function aSetupSheets_(req) {
  const me = staffAuth_(req);
  if (!me.owner) fail_('FORBIDDEN');
  return { report: setupSheets_() };
}
