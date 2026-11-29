/**
 * PROJECT ME · NOWON — 관리자 화면(admin.html) API
 *
 * 강사 계정('강사' 탭)으로 로그인해서 휴대폰·PC에서 미션·수강생·반·QR을 관리합니다.
 *  · 총괄: 모든 반, 반·강사 관리, '전체' 대상 미션
 *  · 강사: 담당반만 (미션 대상반도 담당반 안에서만)
 * 비밀번호는 솔트를 섞어 여러 번 해시한 값만 저장합니다. 모든 변경은 '변경기록' 탭에 남습니다.
 */

// 강사: 아이디 | 이름 | 역할 | 담당반 | 상태 | 비밀번호해시 | 솔트 | 토큰해시 | 발급시각 | 실패횟수 | 잠금해제시각 | 마지막접속
const SF = { ID: 0, NAME: 1, ROLE: 2, CLASSES: 3, STATUS: 4, PWHASH: 5, SALT: 6, HASH: 7, ISSUED: 8, FAIL: 9, LOCK: 10, LAST: 11, N: 12 };
const STAFF_TOKEN_DAYS = 30;
const OWNER = '총괄';

const STAFF_HANDLERS = {
  aLogin: aLogin_,
  aLogout: aLogout_,
  aMe: aMe_,
  aDash: aDash_,
  aMissions: aMissions_,
  aMissionSave: aMissionSave_,
  aMissionDelete: aMissionDelete_,
  aStudents: aStudents_,
  aStudentDetail: aStudentDetail_,
  aStudentAct: aStudentAct_,
  aGrant: aGrant_,
  aClasses: aClasses_,
  aClassSave: aClassSave_,
  aClassCode: aClassCode_,
  aStaffList: aStaffList_,
  aStaffSave: aStaffSave_,
  aChangePw: aChangePw_,
  aQr: aQr_,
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
    // 휴대폰·PC를 함께 쓰도록 기기 3대까지 로그인 유지 (가장 오래된 것부터 밀려남)
    const token = newToken_();
    const keep = sessionsOf_(r[SF.HASH]).filter(function (x) { return now.getTime() - x.t < STAFF_TOKEN_DAYS * 86400000; }).slice(0, 2);
    keep.unshift({ h: hash_(token), t: now.getTime() });
    sh.getRange(rowNum, SF.HASH + 1, 1, 5).setValues([[sessionsText_(keep), now, 0, '', now]]);
    sheet_(SHEETS.ACCESS).appendRow([now, kstDate_(todayKST_()), loginId, '관리자 로그인', deviceOf_(req.device)]);
    return { token: token, me: staffInfo_(r) };
  });
}

function aLogout_(req) {
  const me = staffAuth_(req);
  const h = hash_(String(req.token));
  const left = sessionsOf_(me.row[SF.HASH]).filter(function (x) { return x.h !== h; });
  me.sh.getRange(me.rowNum, SF.HASH + 1).setValue(sessionsText_(left));
  return {};
}

/** 토큰해시 칸: '해시:발급ms,해시:발급ms' */
function sessionsOf_(v) {
  return String(v || '').split(',').map(function (p) {
    const a = p.split(':');
    return { h: a[0], t: Number(a[1]) || 0 };
  }).filter(function (x) { return x.h.length === 64; });
}

function sessionsText_(list) {
  return list.map(function (x) { return x.h + ':' + x.t; }).join(',');
}

function aMe_(req, s) {
  const me = staffAuth_(req);
  return {
    me: me.info,
    classes: visibleClasses_(me).map(classOut_),
    steps: STEPS.map(function (st) { return { step: st, name: stepName_(s, st) }; }),
    gems: GEMS,
    site: String(s['사이트주소'] || ''),
  };
}

function aChangePw_(req) {
  const me = staffAuth_(req);
  const next = String(req.next || '');
  if (pwHash_(String(req.old || ''), String(me.row[SF.SALT])) !== String(me.row[SF.PWHASH])) fail_('AUTH_FAIL');
  checkPw_(next);
  const salt = newToken_().slice(0, 16);
  me.sh.getRange(me.rowNum, SF.PWHASH + 1, 1, 2).setValues([[pwHash_(next, salt), salt]]);
  staffLog_(me, '비밀번호 변경', me.info.id, '', '', '본인');
  return {};
}

// ───────────────────────────── 현황 ─────────────────────────────
function aDash_(req) {
  const me = staffAuth_(req);
  const date = todayKST_();
  const classes = visibleClasses_(me);
  const students = readRows_(sheet_(SHEETS.STUDENT), ST.N).filter(function (r) { return String(r[ST.ID]).trim(); });
  const subs = allSubs_();
  const todayDone = {};
  subs.forEach(function (r) { if (dateKey_(r[SU.DATE]) === date) todayDone[String(r[SU.MID]).trim() + '|' + String(r[SU.SID]).trim()] = true; });

  const pending = [];
  const out = classes.map(function (c) {
    const mine = students.filter(function (r) { return String(r[ST.CLASS] || '').trim() === c.id; });
    const active = mine.filter(function (r) { return String(r[ST.STATUS]).trim() === '활성'; });
    mine.forEach(function (r) {
      if (String(r[ST.STATUS]).trim() === '대기') pending.push({ id: String(r[ST.ID]).trim(), name: String(r[ST.NAME]), classId: c.id, className: c.name });
    });
    const missions = missionsFor_(c, date).map(function (m) {
      const id = String(m[MI.ID]).trim();
      const done = active.filter(function (r) { return todayDone[id + '|' + String(r[ST.ID]).trim()]; }).length;
      return { id: id, title: String(m[MI.TITLE]), step: String(m[MI.STEP]).trim(), code: String(m[MI.CODE]).trim(), done: done };
    });
    return {
      id: c.id, name: c.name, daysText: c.daysText, start: c.start, end: c.end,
      isClassDay: isClassDay_(c, date), active: active.length, total: mine.length, missions: missions,
    };
  });

  const ids = {};
  classes.forEach(function (c) { ids[c.id] = true; });
  const recent = subs
    .filter(function (r) { return me.owner || ids[String(r[SU.CLASS] || '').trim()]; })
    .sort(function (a, b) { return timeOf_(b[SU.TIME]) - timeOf_(a[SU.TIME]); })
    .slice(0, 20)
    .map(function (r) {
      return {
        time: timeOf_(r[SU.TIME]), name: String(r[SU.NAME]), title: String(r[SU.TITLE]),
        gem: String(r[SU.GEM]).trim(), qty: Number(r[SU.QTY]) || 0, answer: String(r[SU.ANSWER] || '').slice(0, 140),
        grant: String(r[SU.MID]).trim() === ADMIN_GRANT,
      };
    });
  return { date: date, classes: out, pending: pending, recent: recent };
}

// ───────────────────────────── 미션 ─────────────────────────────
function aMissions_(req) {
  const me = staffAuth_(req);
  const date = todayKST_();
  const subs = allSubs_();
  const count = {};
  subs.forEach(function (r) { const k = String(r[SU.MID]).trim(); count[k] = (count[k] || 0) + 1; });
  const list = readRows_(sheet_(SHEETS.MISSION), MI.N)
    .filter(function (r) { return String(r[MI.ID]).trim() && canSeeMission_(me, r); })
    .map(function (r) {
      const m = missionOut_(r);
      m.subs = count[m.id] || 0;
      m.editable = canEditTargets_(me, m.targets);
      return m;
    });
  list.sort(function (a, b) {
    if (a.recurring !== b.recurring) return a.recurring ? -1 : 1;
    return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.id < b.id ? -1 : 1);
  });
  return { date: date, missions: list };
}

function aMissionSave_(req) {
  const me = staffAuth_(req);
  const m = req.mission || {};
  const recurring = m.recurring === true;
  const date = recurring ? RECURRING : dateKey_(m.date);
  if (!date) fail_('BAD_INPUT', { field: '공개날짜' });
  const step = String(m.step || '').trim();
  if (STEPS.indexOf(step) < 0) fail_('BAD_INPUT', { field: 'STEP' });
  const title = String(m.title || '').trim().slice(0, 60);
  if (!title) fail_('BAD_INPUT', { field: '미션 제목' });
  const content = String(m.content || '').trim().slice(0, 2000);
  const type = answerType_(m.type);
  const gem = String(m.gem || '').trim();
  if (GEMS.indexOf(gem) < 0) fail_('BAD_INPUT', { field: '보석' });
  const qty = Math.round(Number(m.qty));
  if (!(qty >= 1 && qty <= 10)) fail_('BAD_INPUT', { field: '수량(1~10)' });
  let code = String(m.code || '').trim();
  if (code.toUpperCase() === 'QR') code = 'QR';
  if (code && code !== '자동' && code !== 'QR' && !/^\d{4}$/.test(code)) fail_('BAD_INPUT', { field: '현장코드' });
  const targets = (Array.isArray(m.targets) ? m.targets : []).map(function (t) { return String(t).trim(); }).filter(String);
  targets.forEach(function (t) { if (!classById_(t)) fail_('BAD_INPUT', { field: '대상반' }); });
  const targetText = targets.length ? targets.join(',') : '전체';
  if (!canEditTargets_(me, targets.length ? targets : ['*'])) fail_('FORBIDDEN');

  return withLock_(function () {
    const sh = sheet_(SHEETS.MISSION);
    const rows = readRows_(sh, MI.N);
    const id = String(m.id || '').trim();
    const values = [id, date, step, safeText_(title), safeText_(content), type, gem, qty, code, m.open !== false, targetText];
    if (id) {
      const i = rows.findIndex(function (r) { return String(r[MI.ID]).trim() === id; });
      if (i < 0) fail_('NOT_FOUND');
      const old = missionOut_(rows[i]);
      if (!canEditTargets_(me, old.targets)) fail_('FORBIDDEN');
      writeMissionRow_(sh, i + 2, values, recurring);
      staffLog_(me, '미션 수정', id, old.title + ' / ' + (old.recurring ? RECURRING : old.date), title + ' / ' + date, '관리자 화면');
    } else {
      let max = 0;
      rows.forEach(function (r) { const n = Number(String(r[MI.ID]).replace(/\D/g, '')); if (n > max) max = n; });
      values[0] = 'M' + ('00' + (max + 1)).slice(-3);
      const last = rows.length + 2;
      writeMissionRow_(sh, last, values, recurring);
      staffLog_(me, '미션 추가', values[0], '', title + ' / ' + date, '관리자 화면');
    }
    forget_(SHEETS.MISSION);
    return { id: values[0] };
  });
}

function writeMissionRow_(sh, rowNum, values, recurring) {
  const row = values.slice();
  if (!recurring) row[MI.DATE] = kstDate_(row[MI.DATE]);
  sh.getRange(rowNum, MI.CODE + 1).setNumberFormat('@');
  sh.getRange(rowNum, 1, 1, MI.N).setValues([row]);
  if (!recurring) sh.getRange(rowNum, MI.DATE + 1).setNumberFormat('yyyy-mm-dd');
  sh.getRange(rowNum, MI.OPEN + 1).insertCheckboxes();
  if (row[MI.OPEN] === true) sh.getRange(rowNum, MI.OPEN + 1).check();
}

/** 제출 기록이 있는 미션은 지울 수 없습니다 (보석 기록 보호). 대신 '비공개'로 바꾸세요. */
function aMissionDelete_(req) {
  const me = staffAuth_(req);
  const id = String(req.id || '').trim();
  return withLock_(function () {
    const sh = sheet_(SHEETS.MISSION);
    const rows = readRows_(sh, MI.N);
    const i = rows.findIndex(function (r) { return String(r[MI.ID]).trim() === id; });
    if (i < 0) fail_('NOT_FOUND');
    const old = missionOut_(rows[i]);
    if (!canEditTargets_(me, old.targets)) fail_('FORBIDDEN');
    if (allSubs_().some(function (r) { return String(r[SU.MID]).trim() === id; })) fail_('HAS_SUBMISSIONS');
    sh.deleteRow(i + 2);
    forget_(SHEETS.MISSION);
    staffLog_(me, '미션 삭제', id, old.title, '(삭제)', '관리자 화면');
    return {};
  });
}

// ───────────────────────────── 수강생 ─────────────────────────────
function aStudents_(req) {
  const me = staffAuth_(req);
  const ids = visibleClassIds_(me);
  const subs = allSubs_();
  const gem = {};
  const days = {};
  subs.forEach(function (r) {
    const sid = String(r[SU.SID]).trim();
    gem[sid] = (gem[sid] || 0) + (Number(r[SU.QTY]) || 0);
    if (String(r[SU.MID]).trim() !== ADMIN_GRANT) (days[sid] = days[sid] || {})[dateKey_(r[SU.DATE])] = true;
  });
  const now = new Date();
  const list = readRows_(sheet_(SHEETS.STUDENT), ST.N)
    .filter(function (r) {
      const c = String(r[ST.CLASS] || '').trim();
      return String(r[ST.ID]).trim() && (me.owner || ids[c]);
    })
    .map(function (r) {
      const sid = String(r[ST.ID]).trim();
      return {
        id: sid,
        name: String(r[ST.NAME]),
        birth: birthOf_(r[ST.BIRTH]),
        status: String(r[ST.STATUS]).trim(),
        classId: String(r[ST.CLASS] || '').trim(),
        device: !!String(r[ST.HASH] || ''),
        locked: r[ST.LOCK] instanceof Date && r[ST.LOCK] > now,
        last: timeOf_(r[ST.LAST]),
        gems: gem[sid] || 0,
        days: Object.keys(days[sid] || {}).length,
      };
    });
  return { students: list };
}

function aStudentDetail_(req) {
  const me = staffAuth_(req);
  const st = findStudent_(me, req.sid);
  const subs = mySubs_(st.id)
    .sort(function (a, b) { return timeOf_(b[SU.TIME]) - timeOf_(a[SU.TIME]); })
    .map(function (r) {
      return {
        time: timeOf_(r[SU.TIME]), date: dateKey_(r[SU.DATE]), title: String(r[SU.TITLE]), step: String(r[SU.STEP]).trim(),
        answer: String(r[SU.ANSWER] || ''), gem: String(r[SU.GEM]).trim(), qty: Number(r[SU.QTY]) || 0,
        grant: String(r[SU.MID]).trim() === ADMIN_GRANT,
      };
    });
  return { id: st.id, name: String(st.row[ST.NAME]), subs: subs };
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
    if (act === 'approve' || act === 'activate') {
      sh.getRange(n, ST.STATUS + 1).setValue('활성');
      staffLog_(me, act === 'approve' ? '가입 승인' : '이용 재개', st.id, status, '활성', '관리자 화면');
    } else if (act === 'suspend') {
      sh.getRange(n, ST.STATUS + 1).setValue('중지');
      sh.getRange(n, ST.HASH + 1, 1, 2).setValues([['', '']]);
      staffLog_(me, '이용 중지', st.id, status, '중지', String(req.reason || '관리자 화면'));
    } else if (act === 'resetDevice') {
      sh.getRange(n, ST.HASH + 1, 1, 2).setValues([['', '']]);
      staffLog_(me, '기기 인증 초기화', st.id, '인증됨', '미인증', String(req.reason || '관리자 화면'));
    } else if (act === 'unlock') {
      sh.getRange(n, ST.FAIL + 1, 1, 2).setValues([[0, '']]);
      staffLog_(me, '잠금 해제', st.id, '실패 ' + (st.row[ST.FAIL] || 0) + '회', '0회', '관리자 화면');
    } else if (act === 'resetPin') {
      let pin;
      do { pin = ('0000' + Math.floor(Math.random() * 10000)).slice(-4); } while (weakPin_(pin));
      sh.getRange(n, ST.PIN + 1).setNumberFormat('@').setValue(pin);
      sh.getRange(n, ST.HASH + 1, 1, 2).setValues([['', '']]);
      sh.getRange(n, ST.FAIL + 1, 1, 2).setValues([[0, '']]);
      staffLog_(me, '인증번호 재발급', st.id, '', '새 번호', '관리자 화면');
      result = { pin: pin };
    } else if (act === 'moveClass') {
      const to = classById_(req.classId);
      if (!to || !canClass_(me, to.id)) fail_('FORBIDDEN');
      sh.getRange(n, ST.CLASS + 1).setValue(to.id);
      staffLog_(me, '반 이동', st.id, String(st.row[ST.CLASS] || '(없음)'), to.id, '관리자 화면');
    } else {
      fail_('BAD_REQUEST');
    }
    forget_(SHEETS.STUDENT);
    return result;
  });
}

function aGrant_(req) {
  const me = staffAuth_(req);
  const gem = String(req.gem || '').trim();
  const qty = Math.round(Number(req.qty));
  const reason = String(req.reason || '').trim().slice(0, 100);
  if (GEMS.indexOf(gem) < 0 || !(qty >= 1 && qty <= 20)) fail_('BAD_INPUT', { field: '보석·수량' });
  if (!reason) fail_('BAD_INPUT', { field: '사유' });
  return withLock_(function () {
    const st = findStudent_(me, req.sid);
    const now = new Date();
    sheet_(SHEETS.SUBMIT).appendRow([now, kstDate_(todayKST_()), st.id, String(st.row[ST.NAME]), ADMIN_GRANT, '', '특별 보석', safeText_(reason), gem, qty, false, String(st.row[ST.CLASS] || '')]);
    forget_(SHEETS.SUBMIT);
    staffLog_(me, '보석 지급', st.id, '', gem + ' ' + qty + '개', reason);
    return {};
  });
}

// ───────────────────────────── 반 ─────────────────────────────
function aClasses_(req) {
  const me = staffAuth_(req);
  const students = readRows_(sheet_(SHEETS.STUDENT), ST.N);
  const staff = readRows_(staffSheet_(), SF.N);
  return {
    classes: visibleClasses_(me).map(function (c) {
      const o = classOut_(c);
      o.count = students.filter(function (r) { return String(r[ST.CLASS] || '').trim() === c.id && String(r[ST.STATUS]).trim() !== '중지'; }).length;
      o.teachers = staff.filter(function (r) {
        return String(r[SF.STATUS]).trim() === '활성' && classListOf_(r[SF.CLASSES]).indexOf(c.id) >= 0;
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

  return withLock_(function () {
    const sh = classSheet_();
    const rows = readRows_(sh, CL.N);
    let rowNum;
    let newId = id;
    let code;
    if (id) {
      const i = rows.findIndex(function (r) { return String(r[CL.ID]).trim() === id; });
      if (i < 0) fail_('NOT_FOUND');
      rowNum = i + 2;
      code = String(rows[i][CL.CODE]).replace(/\D/g, '') || newClassCode_();
    } else {
      let max = 0;
      rows.forEach(function (r) { const n = Number(String(r[CL.ID]).replace(/\D/g, '')); if (n > max) max = n; });
      newId = 'C' + ('0' + (max + 1)).slice(-2);
      rowNum = rows.length + 2;
      code = newClassCode_();
    }
    sh.getRange(rowNum, CL.CODE + 1).setNumberFormat('@');
    sh.getRange(rowNum, 1, 1, CL.N).setValues([[newId, safeText_(name), code, kstDate_(start), kstDate_(end), daysText, cap || '', c.open !== false, c.approve === true, safeText_(String(c.memo || '').slice(0, 200))]]);
    sh.getRange(rowNum, CL.START + 1, 1, 2).setNumberFormat('yyyy-mm-dd');
    sh.getRange(rowNum, CL.OPEN + 1, 1, 2).insertCheckboxes();
    if (c.open !== false) sh.getRange(rowNum, CL.OPEN + 1).check();
    if (c.approve === true) sh.getRange(rowNum, CL.APPROVE + 1).check();
    forget_(SHEETS.CLASS);
    delete MEMO.__classes;
    staffLog_(me, id ? '반 수정' : '반 추가', newId, '', name + ' ' + start + '~' + end + ' ' + daysText, '관리자 화면');
    return { id: newId };
  });
}

function aClassCode_(req) {
  const me = staffAuth_(req);
  const c = classById_(req.id);
  if (!c || !canClass_(me, c.id)) fail_('FORBIDDEN');
  return withLock_(function () {
    const code = newClassCode_();
    classSheet_().getRange(c.rowNum, CL.CODE + 1).setNumberFormat('@').setValue(code);
    forget_(SHEETS.CLASS);
    delete MEMO.__classes;
    staffLog_(me, '가입코드 변경', c.id, '이전 코드', '새 코드', '관리자 화면');
    return { code: code };
  });
}

// ───────────────────────────── 강사 계정 (총괄만) ─────────────────────────────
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
  const role = t.role === OWNER ? OWNER : '강사';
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
      staffLog_(me, '강사 추가', loginId, '', name + ' ' + role + ' ' + cls.join(','), '관리자 화면');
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
      staffLog_(me, t.resetPw ? '강사 수정·비밀번호 초기화' : '강사 수정', loginId, '', name + ' ' + role + ' ' + cls.join(',') + ' ' + status, '관리자 화면');
    }
    forget_(SHEETS.STAFF);
    return { tempPw: temp };
  });
}

// ───────────────────────────── 출석 QR ─────────────────────────────
/** 담당반 오늘 미션 중 현장코드가 있는 미션: 앞으로 몇 분치 코드와 출석 인원 */
function aQr_(req, s) {
  const me = staffAuth_(req);
  const date = todayKST_();
  const now = Date.now();
  const step = qrStep_(s);
  const w = currentWindow_(s);
  const ahead = Math.max(4, Math.ceil(120 / step));
  const dayEnd = kstDate_(date).getTime() + 86400000;
  const classes = visibleClasses_(me);
  const students = readRows_(sheet_(SHEETS.STUDENT), ST.N).filter(function (r) { return String(r[ST.STATUS]).trim() === '활성'; });
  const subs = allSubs_();

  const seen = {};
  const missions = [];
  classes.forEach(function (c) {
    missionsFor_(c, date).forEach(function (r) {
      const id = String(r[MI.ID]).trim();
      if (seen[id] || String(r[MI.CODE]).trim() === '') return;
      seen[id] = true;
      const forIds = classes.filter(function (k) { return missionFor_(r, k, date); }).map(function (k) { return k.id; });
      const rotating = String(r[MI.CODE]).trim().toUpperCase() === 'QR';
      const codes = [];
      if (rotating) {
        for (let k = 0; k < ahead; k++) codes.push({ from: (w + k) * step * 1000, to: (w + k + 1) * step * 1000, code: windowCode_(date, id, w + k) });
      } else {
        codes.push({ from: now, to: dayEnd, code: codeOf_(r, date) });
      }
      const who = {};
      subs.forEach(function (x) {
        if (String(x[SU.MID]).trim() === id && dateKey_(x[SU.DATE]) === date) who[String(x[SU.SID]).trim()] = true;
      });
      const active = students.filter(function (st) { return forIds.indexOf(String(st[ST.CLASS] || '').trim()) >= 0; }).length;
      missions.push({
        id: id, title: String(r[MI.TITLE]), step: String(r[MI.STEP]).trim(), rotating: rotating, codes: codes,
        done: Object.keys(who).length, active: active,
        classNames: classes.filter(function (k) { return forIds.indexOf(k.id) >= 0; }).map(function (k) { return k.name; }),
      });
    });
  });
  return { date: date, now: now, step: step, grace: qrGrace_(s), missions: missions };
}

// ───────────────────────────── 권한·도우미 ─────────────────────────────
function staffAuth_(req) {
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
    return { row: r, rowNum: i + 2, sh: sh, info: info, owner: info.role === OWNER, classes: info.classes };
  }
  fail_('INVALID_TOKEN');
}

function staffInfo_(r) {
  return {
    id: String(r[SF.ID]).trim().toLowerCase(),
    name: String(r[SF.NAME]).trim(),
    role: String(r[SF.ROLE]).trim() === OWNER ? OWNER : '강사',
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

/** 강사는 대상반이 모두 자기 담당반인 미션만 고칠 수 있습니다. '전체' 미션은 총괄만. */
function canEditTargets_(me, targets) {
  if (me.owner) return true;
  if (!targets.length || targets.indexOf('*') >= 0) return false;
  return targets.every(function (t) { return me.classes.indexOf(t) >= 0; });
}

function canSeeMission_(me, row) {
  if (me.owner) return true;
  const t = targetsOf_(row);
  return t.indexOf('*') >= 0 || t.some(function (x) { return me.classes.indexOf(x) >= 0; });
}

function missionOut_(r) {
  const t = targetsOf_(r);
  return {
    id: String(r[MI.ID]).trim(),
    recurring: isRecurring_(r),
    date: isRecurring_(r) ? '' : dateKey_(r[MI.DATE]),
    step: String(r[MI.STEP]).trim(),
    title: String(r[MI.TITLE]),
    content: String(r[MI.CONTENT]),
    type: answerType_(r[MI.TYPE]),
    gem: String(r[MI.GEM]).trim(),
    qty: Number(r[MI.QTY]) || 1,
    code: String(r[MI.CODE]).trim(),
    open: r[MI.OPEN] === true,
    targets: t.indexOf('*') >= 0 ? [] : t,
  };
}

function classOut_(c) {
  return { id: c.id, name: c.name, code: c.code, start: c.start, end: c.end, days: c.days, daysText: c.daysText, cap: c.cap, open: c.open, approve: c.approve, memo: c.memo };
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
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let out = '';
  for (let i = 0; i < 10; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out.slice(0, 5) + '-' + out.slice(5).replace(/^[a-z]/, '7'); // 영문+숫자가 섞이도록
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
