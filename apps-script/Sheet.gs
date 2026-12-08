/**
 * PROJECT ME · NOWON — 구글 시트 정리 (알아보기 쉽고 관리하기 쉽게)
 *
 * 시트 메뉴 'PROJECT ME 관리 → 시트 정리·업데이트' 또는 편집기에서 setupSheets 실행.
 * 여러 번 실행해도 안전합니다(이미 정리된 것은 건너뜀).
 *   1. 수강생 탭을 읽기 쉬운 새 형식으로 (옛 형식이면 '수강생 백업' 탭에 복사해 둔 뒤 옮김)
 *   2. 상점 탭(물건·가격·판매), 대사 탭(수강생·강사님·전도사님 대사), 사용법 탭 만들기
 *   3. 출석·보석기록·설정·반 탭 제목과 설명 정리, 드롭다운·체크박스, 보유 보석·출석 일수 자동 계산
 *   4. 탭 순서·색 정리, 안 쓰는 옛 탭 숨기기 (지우지 않음)
 *   5. 디자인(Design.gs): 탭 색 4묶음, 제목 줄 색, 줄 번갈아 색칠, 상황별 자동 색칠
 */

const OLD_ST = { ID: 0, NAME: 1, BIRTH: 2, PIN: 3, STATUS: 4, LAST: 7, FAIL: 8, LOCK: 9, CLASS: 10, MBTI: 11, ENN: 12, LOOK: 13, OWN: 14, N: 15 };
const TAB_ORDER = ['사용법', '대시보드', '수강생', '출석', '보석기록', '능력치기록', '미션목록', '상점', '대사', '강사진', '반', '주간테마', '설정', '강사', '변경기록', '접속기록'];
const OLD_TABS = ['보석함', '일별현황', '미션', '제출기록', '꾸미기', '성장단계'];
const C_EDIT = '#FFE38A', C_AUTO = '#E3E0DA', C_HEAD_TEXT = '#2B2620';

/** 시트 메뉴·편집기에서 실행 */
function setupSheets() {
  const report = setupSheets_();
  try { SpreadsheetApp.getUi().alert('시트 정리 완료\n\n' + report.join('\n')); } catch (e) { /* 편집기에서 실행 */ }
  Logger.log(report.join('\n'));
  return report;
}

function setupSheets_() {
  const out = [];
  return withLock_(function () {
    out.push(setupStats_());
    out.push(setupStudents_());
    out.push(setupAttend_());
    out.push(setupGems_());
    out.push(setupShop_());
    out.push(setupTalk_());
    out.push(setupCrew_());
    out.push(setupSettings_());
    out.push(setupClasses_());
    out.push(setupDashboard_());
    out.push(setupGuide_());
    out.push(designSheets_());
    out.push(arrangeTabs_());
    CacheService.getScriptCache().removeAll(['settings', 'talkbook', 'crew']);
    Object.keys(MEMO).forEach(function (k) { delete MEMO[k]; });
    logChange_('시트 정리', '전체', '', '', '시트 정리·업데이트 실행');
    return out.filter(Boolean);
  });
}

// ───────────────────────────── 수강생 ─────────────────────────────
function setupStudents_() {
  const sh = sheet_(SHEETS.STUDENT);
  const head = sh.getRange(1, 1, 1, Math.max(4, sh.getLastColumn())).getValues()[0].map(String);
  let msg;
  if (String(head[3]).trim() === '인증번호') {
    // 옛 형식 → 새 형식 (먼저 통째로 백업)
    const backup = sh.copyTo(ss_()).setName('수강생 백업 ' + todayKST_().slice(2).replace(/-/g, ''));
    backup.hideSheet();
    const last = sh.getLastRow();
    const old = last < 2 ? [] : sh.getRange(2, 1, last - 1, Math.min(OLD_ST.N, sh.getMaxColumns())).getValues()
      .filter(function (r) { return String(r[OLD_ST.ID]).trim(); });
    const rows = old.map(function (r) {
      while (r.length < OLD_ST.N) r.push('');
      const own = oldOwn_(r[OLD_ST.OWN]);
      const look = oldLook_(r[OLD_ST.LOOK], own);
      return [
        String(r[OLD_ST.ID]).trim(), String(r[OLD_ST.NAME]).trim(), birthOf_(r[OLD_ST.BIRTH]) || String(r[OLD_ST.BIRTH]),
        String(r[OLD_ST.CLASS] || '').trim(), String(r[OLD_ST.STATUS] || '활성').trim() || '활성', '', '', r[OLD_ST.LAST],
        itemName_('stage', look.stage), itemName_('color', look.color), itemName_('face', look.face), look.prop ? itemName_('prop', look.prop) : '',
        listNames_('color', own.c), listNames_('face', own.f), listNames_('prop', own.p), listNames_('stage', own.s),
        mbtiOf_(r[OLD_ST.MBTI]), ennOf_(r[OLD_ST.ENN]), '', pinText_(r[OLD_ST.PIN]), Number(r[OLD_ST.FAIL]) || 0, r[OLD_ST.LOCK] || '', '', '',
        '', '', '', '', '', '',
      ];
    });
    if (sh.getMaxColumns() < ST.N) sh.insertColumnsAfter(sh.getMaxColumns(), ST.N - sh.getMaxColumns());
    sh.getRange(1, 1, Math.max(sh.getMaxRows(), 2), sh.getMaxColumns()).clearContent().clearDataValidations().clearNote();
    sh.getRange(2, ST.BIRTH + 1, sh.getMaxRows() - 1, 1).setNumberFormat('@');
    sh.getRange(2, ST.PIN + 1, sh.getMaxRows() - 1, 1).setNumberFormat('@');
    if (rows.length) sh.getRange(2, 1, rows.length, ST.N).setValues(rows);
    msg = '· 수강생: ' + rows.length + '명을 새 형식으로 옮김 (옛 탭은 "' + backup.getName() + '"으로 숨겨 둠)';
  } else {
    if (sh.getMaxColumns() < ST.N) sh.insertColumnsAfter(sh.getMaxColumns(), ST.N - sh.getMaxColumns());
    msg = '· 수강생: 이미 새 형식 (제목·수식·드롭다운만 다시 정리)';
  }
  // 제목 · 설명
  sh.getRange(1, 1, 1, ST.N).setValues([ST_HEADERS]);
  const notes = {};
  notes[ST.ID] = '자동으로 정해지는 번호(S001…). 바꾸지 마세요.';
  notes[ST.NAME] = '입구 태블릿에서 누르는 이름 = 아이디';
  notes[ST.BIRTH] = '입구 태블릿 비밀번호. 생년월일 6자리(예: 990126)';
  notes[ST.CLASS] = "'반' 탭의 반ID (C01 …)";
  notes[ST.STATUS] = '활성 / 중지 (중지하면 입구에 안 보임)';
  notes[ST.GEMS] = '자동 계산: 출석 탭 보석 + 보석기록 탭 변동. 고치려면 보석기록 탭에 줄을 넣거나 관리자 화면 → 보석 지급·차감';
  notes[ST.DAYS] = '자동 계산: 출석 탭에 있는 줄 수';
  notes[ST.LAST] = '자동 기록';
  notes[ST.STAGE] = '자동 계산: 인성·신성·지성·성실성·정신력이 모두 3 / 11 / 23 / 38 / 53 이상이면 원석 / 연마 / 세공 / 광채 / 왕관 (무료). 기록이 줄면 내려감';
  notes[ST.COLOR] = '지금 쓴 모자 색. 가진 모자 색 중에서 (기본: 베이지)';
  notes[ST.FACE] = '지금 표정. 가진 표정 중에서 (기본: 기본)';
  notes[ST.PROP] = '지금 손에 든 소품 (스타터는 빈손)';
  notes[ST.OWN_C] = '산 모자 색, 쉼표로 (예: 가넷, 루비)';
  notes[ST.OWN_F] = '산 표정, 쉼표로 (예: ENFP, ISTJ)';
  notes[ST.OWN_P] = '산 손 소품, 쉼표로 (예: 황동 보석 루페). 하나라도 있으면 Lv1';
  notes[ST.OWN_S] = '예전에 보석으로 산 단계 (지금은 안 씀 — 단계는 능력치로 자동)';
  notes[ST.MBTI] = '상담·참고용. 캐릭터와 관계없음';
  notes[ST.ENN] = '상담·참고용. 캐릭터와 관계없음';
  notes[ST.PIN] = '예전 4자리 인증번호(지금은 생년월일을 씀). 기록용';
  notes[ST.FAIL] = '비밀번호 틀린 횟수 (자동)';
  notes[ST.LOCK] = '여러 번 틀려 잠긴 경우 풀리는 시각 (자동). 지우면 바로 풀림';
  notes[ST.POSE] = '수업 전·후 로비에서 뽐내는 포즈. 가진 포즈 중에서 (빈칸 = 기본)';
  notes[ST.OWN_PO] = '산 유료 포즈, 쉼표로 (예: 브이 포즈, 신나는 댄스)';
  notes[ST.NICK] = '모니터·랭킹에 실명 대신 나오는 별명 (최대 12자). 비우면 가운데를 가린 이름(최*우)으로 나옴. 입구 태블릿은 실명';
  STATS.forEach(function (x, k) { notes[ST.S0 + k] = '자동 계산: 능력치기록 탭의 ' + x[1] + ' 합계. 고치려면 능력치기록 탭 줄을 고치거나 관리자 화면 → 미션'; });
  sh.getRange(1, 1, 1, ST.N).setNotes([ST_HEADERS.map(function (h, i) { return notes[i] || ''; })]);
  styleHeader_(sh, ST.N, [ST.ID, ST.GEMS, ST.DAYS, ST.LAST, ST.STAGE, ST.FAIL, ST.LOCK, ST.S0, ST.S0 + 1, ST.S0 + 2, ST.S0 + 3, ST.S0 + 4]);
  // 자동 계산 수식 (데이터가 있는 줄만)
  const n = Math.max(0, sh.getLastRow() - 1);
  if (n) {
    const f = [];
    for (let i = 0; i < n; i++) f.push(studentFormulas_(i + 2));
    sh.getRange(2, ST.GEMS + 1, n, 2).setFormulas(f);
    sh.getRange(2, ST.GEMS + 1, n, 2).setBackground('#F6F4F0');
    const sf = [], tf = [];
    for (let i = 0; i < n; i++) { sf.push(statFormulas_(i + 2)); tf.push([tierFormula_(i + 2)]); }
    sh.getRange(2, ST.S0 + 1, n, 5).setFormulas(sf).setBackground('#F6F4F0').setNumberFormat('0');
    sh.getRange(2, ST.STAGE + 1, n, 1).clearDataValidations().setFormulas(tf).setBackground('#F6F4F0');
  }
  if (sh.getMaxRows() > 1) {
    sh.getRange(2, ST.GEMS + 1, sh.getMaxRows() - 1, 2).setNumberFormat('0');
    sh.getRange(2, ST.FAIL + 1, sh.getMaxRows() - 1, 1).setNumberFormat('0');
  }
  // 드롭다운
  const rows = Math.max(sh.getMaxRows() - 1, 1);
  const list = function (col, values) {
    sh.getRange(2, col + 1, rows, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(values, true).setAllowInvalid(false).build());
  };
  list(ST.STATUS, ['활성', '중지']);
  list(ST.COLOR, [BASE_ITEM.color[1]].concat(CATALOG.color.map(function (x) { return x[1]; })));
  list(ST.FACE, [BASE_ITEM.face[1]].concat(SHOP_FACES));
  list(ST.PROP, CATALOG.prop.map(function (x) { return x[1]; }));
  list(ST.POSE, [BASE_ITEM.pose[1]].concat(CATALOG.pose.map(function (x) { return x[1]; })));
  sh.getRange(2, ST.CLASS + 1, rows, 1).setDataValidation(SpreadsheetApp.newDataValidation()
    .requireValueInRange(sheet_(SHEETS.CLASS).getRange('A2:A'), true).setAllowInvalid(true).build());
  sh.getRange(2, ST.BIRTH + 1, rows, 1).setNumberFormat('@');
  sh.getRange(2, ST.LAST + 1, rows, 1).setNumberFormat('yyyy-mm-dd hh:mm');
  sh.getRange(2, ST.LOCK + 1, rows, 1).setNumberFormat('yyyy-mm-dd hh:mm');
  // 자동 열은 실수로 고치면 경고
  protectWarn_(sh, ST.GEMS + 1, 2, '보유 보석·출석 일수는 자동 계산입니다');
  protectWarn_(sh, ST.STAGE + 1, 1, '단계는 능력치로 자동 계산됩니다');
  protectWarn_(sh, ST.S0 + 1, 5, '능력치는 능력치기록 탭 합계로 자동 계산됩니다');
  const widths = [60, 80, 110, 55, 50, 70, 70, 120, 70, 80, 60, 130, 160, 160, 200, 110, 80, 90, 160, 90, 70, 120, 100, 180, 110, 52, 52, 52, 56, 56];
  widths.forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  sh.setFrozenRows(1);
  sh.setFrozenColumns(2);
  sh.setTabColor('#FFC21A');
  return msg;
}

function studentFormulas_(r) {
  return [
    '=IF($A' + r + '="","",SUMIF(\'출석\'!$C:$C,$A' + r + ',\'출석\'!$G:$G)+SUMIF(\'보석기록\'!$C:$C,$A' + r + ',\'보석기록\'!$E:$E))',
    '=IF($A' + r + '="","",COUNTIF(\'출석\'!$C:$C,$A' + r + '))',
  ];
}

function oldJson_(v) { try { const o = JSON.parse(String(v || '')); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
function oldOwn_(v) {
  const o = oldJson_(v);
  const keep = function (list, allow) { return (Array.isArray(list) ? list : []).filter(function (x, i, a) { return allow.indexOf(x) >= 0 && a.indexOf(x) === i; }); };
  const own = { c: keep(o.c, SHOP_COLORS), f: keep(o.f, SHOP_FACES), p: keep(o.p, SHOP_PROPS), s: keep(o.s, ['lv1', 'lv2', 'lv3']) };
  if (own.s.indexOf('lv3') >= 0 && own.s.indexOf('lv2') < 0) own.s.push('lv2');
  if (own.s.indexOf('lv2') >= 0 && own.s.indexOf('lv1') < 0) own.s.push('lv1');
  if (own.p.length && own.s.indexOf('lv1') < 0) own.s.push('lv1');
  own.s.sort();
  return own;
}
function oldLook_(v, own) { return checkLook_(Object.assign({}, STARTER_LOOK, oldJson_(v)), own) || STARTER_LOOK; }

// ───────────────────────────── 출석 · 보석기록 ─────────────────────────────
function setupAttend_() {
  const sh = sheet_(SHEETS.ATTEND);
  sh.getRange(1, 1, 1, AT.N).setValues([['일시', '날짜', '개인ID', '이름', '반ID', '순서', '보석', '기록한 기기·강사']]);
  sh.getRange(1, 1, 1, AT.N).setNotes([['출석한 시각', '출석 날짜', '수강생 개인ID', '이름(기록용)', '반ID', '그날 그 반 도착 순서 (1~3등 왕관)',
    '그날 받은 출석 보석 (출석보석 + 일찍보너스 + 첫출석보석). 줄을 지우면 그 보석도 빠짐', '입구 태블릿 계정 또는 직접 출석시킨 강사 아이디']]);
  styleHeader_(sh, AT.N, []);
  sh.getRange(2, 1, Math.max(sh.getMaxRows() - 1, 1), 1).setNumberFormat('yyyy-mm-dd hh:mm');
  sh.getRange(2, 2, Math.max(sh.getMaxRows() - 1, 1), 1).setNumberFormat('yyyy-mm-dd');
  sh.setFrozenRows(1);
  sh.setTabColor('#FFC21A');
  return '· 출석: 제목·설명 정리 (성장점수 → 보석)';
}

function setupGems_() {
  const sh = gemSheet_();
  sh.getRange(1, 1, 1, GL.N).setValues([['일시', '날짜', '개인ID', '이름', '변동', '사유', '기록자']]);
  sh.getRange(1, 1, 1, GL.N).setNotes([['', '', '수강생 개인ID (수강생 탭 A열)', '', '+면 받음, -면 씀 (상점 구매는 자동으로 -)', '예: 미션 완료, 상점: 모자 색 가넷', '기록한 강사·기기 아이디']]);
  styleHeader_(sh, GL.N, []);
  sh.getRange(2, 1, Math.max(sh.getMaxRows() - 1, 1), 1).setNumberFormat('yyyy-mm-dd hh:mm');
  sh.getRange(2, 2, Math.max(sh.getMaxRows() - 1, 1), 1).setNumberFormat('yyyy-mm-dd');
  sh.setFrozenRows(1);
  sh.setTabColor('#FFC21A');
  return '· 보석기록: 정리 (시트에서 직접 줄을 넣어 지급·차감해도 됨)';
}

// ───────────────────────────── 상점 ─────────────────────────────
function setupShop_() {
  const ss = ss_();
  let sh = ss.getSheetByName(SHEETS.SHOP);
  let msg = '· 상점: 이미 있음 (가격·판매는 그대로)';
  if (!sh) {
    sh = ss.insertSheet(SHEETS.SHOP);
    const s = getSettings_();
    const p = function (key, def) { return setNum_(s, key, def); };
    const rows = [];
    CATALOG.color.forEach(function (x) { rows.push(['모자 색', x[0], x[1], p('가격_컬러', DEFAULT_PRICE.color), true, '']); });
    CATALOG.face.forEach(function (x) { rows.push(['표정', x[0], x[1], p('가격_표정', DEFAULT_PRICE.face), true, '']); });
    CATALOG.prop.filter(function (x) { return SEASON_PROPS.indexOf(x[0]) < 0; })
      .forEach(function (x) { rows.push(['손 소품', x[0], x[1], p('가격_소품', DEFAULT_PRICE.prop), true, '']); });
    sh.getRange(1, 1, 1, SP.N).setValues([['종류', '코드', '이름', '가격 (보석)', '판매', '설명']]);
    sh.getRange(2, 1, rows.length, SP.N).setValues(rows);
    msg = '· 상점: 물건 ' + rows.length + '개 목록 만듦 (설정 탭의 가격을 옮겨 옴)';
  }
  // 단계는 이제 능력치로 무료 → 옛 '단계' 줄 지우기
  const oldRows = readRows_(sh, SP.N);
  let removedStage = 0;
  for (let i = oldRows.length - 1; i >= 0; i--) if (String(oldRows[i][SP.KIND]).trim() === '단계') { sh.deleteRow(i + 2); removedStage++; }
  if (removedStage) { forget_(SHEETS.SHOP); msg += ' · 단계 줄 ' + removedStage + '개 지움 (단계는 능력치로 무료)'; }
  // 새로 생긴 물건(유료 포즈 · 시즌 소품)이 목록에 없으면 맨 아래에 추가 — 이미 있는 줄은 건드리지 않음
  const have = {};
  readRows_(sh, SP.N).forEach(function (r) { have[String(r[SP.CODE]).trim()] = 1; });
  const add = [];
  const POSE_NOTE = { peace: '수업 전·후 로비에서 브이 ✌️', heart: '머리 위로 큰 하트 🫶', hero: '허리에 손, 당당하게 🦸', dance: '리듬 타며 춤 🎵' };
  CATALOG.pose.forEach(function (x) { if (!have[x[0]]) add.push(['포즈', x[0], x[1], DEFAULT_PRICE[x[0]], true, POSE_NOTE[x[0]] + ' · 사면 바로 대표 포즈']); });
  CATALOG.prop.forEach(function (x) { if (!have[x[0]] && SEASON_PROPS.indexOf(x[0]) >= 0) add.push(['손 소품', x[0], x[1], DEFAULT_PRICE.prop, false, '시즌 한정 — 판매 체크를 켜면 그날부터 팝니다']); });
  if (add.length) {
    sh.getRange(sh.getLastRow() + 1, 1, add.length, SP.N).setValues(add);
    forget_(SHEETS.SHOP);
    msg += ' · 새 물건 ' + add.length + '개 추가 (포즈·시즌 소품)';
  }
  sh.getRange(1, 1, 1, SP.N).setNotes([['', '프로그램이 쓰는 코드. 바꾸지 마세요', '화면에 보이는 이름. 바꾸지 마세요 (수강생 탭과 연결됨)', '이 물건 값. 0이면 공짜', '체크를 끄면 상점에서 안 팔림 (이미 가진 사람은 계속 입을 수 있음)', '']]);
  styleHeader_(sh, SP.N, [SP.KIND, SP.CODE, SP.NAME]);
  const n = Math.max(sh.getLastRow() - 1, 1);
  sh.getRange(2, SP.SALE + 1, n, 1).insertCheckboxes();
  protectWarn_(sh, SP.KIND + 1, 3, '종류·코드·이름은 프로그램과 연결돼 있어요. 가격과 판매만 바꾸세요');
  [70, 110, 160, 90, 60, 320].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  sh.setFrozenRows(1);
  sh.setTabColor('#8E5BD8');
  return msg;
}

// ───────────────────────────── 대사 ─────────────────────────────
function setupTalk_() {
  const ss = ss_();
  let sh = ss.getSheetByName(SHEETS.TALK);
  let msg = '· 대사: 이미 있음 (내용은 그대로)';
  if (!sh) {
    sh = ss.insertSheet(SHEETS.TALK);
    sh.getRange(1, 1, 1, TK.N).setValues([['켜기', '누가', '언제', '조건', '대사', '끝동작', '가중치', '메모']]);
    const rows = TALK_SEED.map(function (r) { return [true, r[0], r[1], r[2], r[3], r[4], r[5], '']; });
    if (sh.getMaxRows() < rows.length + 50) sh.insertRowsAfter(sh.getMaxRows(), rows.length + 50 - sh.getMaxRows());
    sh.getRange(2, 1, rows.length, TK.N).setValues(rows);
    msg = '· 대사: 기본 대사 ' + rows.length + '줄 넣음 (수강생·강사님·전도사님)';
  }
  // 새로 생긴 상황(광산·연마실·전시실 구역 놀이) 대사가 시트에 하나도 없으면 기본 대사를 맨 아래에 추가
  const whens = {};
  readRows_(sh, TK.N).forEach(function (r) { whens[String(r[TK.WHO]).trim() + '|' + String(r[TK.WHEN]).trim()] = 1; });
  const addTalk = TALK_SEED.filter(function (r) { return String(r[1]).indexOf('구역:') === 0 && !whens[r[0] + '|' + r[1]]; })
    .map(function (r) { return [true, r[0], r[1], r[2], r[3], r[4], r[5], '새 구역 소품 기본 대사']; });
  if (addTalk.length) {
    sh.getRange(sh.getLastRow() + 1, 1, addTalk.length, TK.N).setValues(addTalk);
    forget_(SHEETS.TALK);
    msg += ' · 새 구역 대사 ' + addTalk.length + '줄 추가';
  }
  sh.getRange(1, 1, 1, TK.N).setNotes([[
    '체크를 끄면 그 대사는 안 나옴',
    '수강생 / 강사님 / 전도사님',
    '혼잣말 · 두명대화 · 단체구호 · 수업전 · 교실로 · 수업중 · 손들기 · 수업끝 · 지각 · 꾸민뒤 · 구역:불 달구기(보석 세공/꾸미기/수다 · 광석 캐기/광차/랜턴 · 연마 바퀴/세공 책상/돋보기 · 진열장/그림 이젤/조명 무대) · 강의 · 환영 · 대답 · 수업시작 · 맞장구',
    '빈칸 = 누구나. 쉼표로 여러 개(모두 맞아야 함)\n혼잣말: ENFP(표정) · 기본표정 · 소품1~9 · 소품있음 · 스타터 · Lv1~3 · E/I/S/N/T/F/J/P · 1등 · 왕관\n두명대화: A:조건 · B:조건 (A=말 거는 사람) · 같은모자 · 같은표정 · B:모자다름 · B:단계높음\n공통: 테마:보석 공방 · 아침 · 오후 · 저녁',
    '자리표시: {A} {B} {이름} {모자색} {B단계}\n두명대화: "A: 안녕! / B: 반가워!"\n단체구호: "구호 → 대답1 / 대답2"',
    '두명대화가 끝나고 같이 하는 동작: 하이파이브 · 하트 · 반짝 · 깔깔 · 춤 · 보석 · 꾸벅',
    '숫자가 클수록 자주 나옴 (빈칸 = 1)',
    '자유 메모'
  ]]);
  styleHeader_(sh, TK.N, []);
  const n = Math.max(sh.getMaxRows() - 1, 1);
  sh.getRange(2, TK.ON + 1, Math.max(sh.getLastRow() - 1, 1), 1).insertCheckboxes();
  sh.getRange(2, TK.WHO + 1, n, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(TALK_WHO, true).setAllowInvalid(false).build());
  sh.getRange(2, TK.WHEN + 1, n, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(TALK_WHEN, true).setAllowInvalid(true).build());
  sh.getRange(2, TK.FX + 1, n, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(TALK_FX, true).setAllowInvalid(false).build());
  [45, 70, 110, 150, 520, 80, 60, 160].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  sh.getRange(2, TK.TEXT + 1, n, 1).setWrap(true);
  sh.setFrozenRows(1);
  sh.setTabColor('#8E5BD8');
  if (!sh.getFilter()) sh.getRange(1, 1, Math.max(sh.getLastRow(), 2), TK.N).createFilter();
  return msg;
}

// ───────────────────────────── 설정 · 반 · 대시보드 ─────────────────────────────
function setupSettings_() {
  const sh = sheet_(SHEETS.SETTING);
  if (sh.getMaxColumns() < 3) sh.insertColumnsAfter(sh.getMaxColumns(), 3 - sh.getMaxColumns());
  const rows = readRows_(sh, 3);
  const remove = ['출석점수', '가격_컬러', '가격_표정', '가격_소품', '가격_Lv2', '가격_Lv3'];
  const removed = [];
  for (let i = rows.length - 1; i >= 0; i--) {
    const k = String(rows[i][0]).trim();
    if (remove.indexOf(k) >= 0) { sh.deleteRow(i + 2); removed.push(k); }
  }
  forget_(SHEETS.SETTING);
  const DESC = {
    '출석보석': '출석 1번에 받는 보석',
    '첫출석보석': '처음 출석한 날 더 받는 보석',
    '생일보석': '생일 축하 이벤트 때 주인공이 받는 보석 (생일 앞뒤 7일 안 · 한 해 한 번 · 없애려면 0)',
    '개근보석': '3주 이상 빠짐없이 출석하면 한 주를 채울 때마다 더 받는 보석 (휴강한 날은 저절로 빠짐 · 없애려면 0)',
    '일찍보너스': '도착 1·2·3등이 더 받는 보석 (쉼표로, 예: 3,2,1 / 없애려면 0)',
    '인증최대실패': '입구에서 생년월일을 이 횟수만큼 틀리면 잠깁니다',
    '잠금분': '잠금 유지 시간(분)',
    '아침수업': '아침 수업 시간 (예: 10:00~12:00) — 관리자 화면 설정에서도 바꿀 수 있음',
    '저녁수업': '저녁 수업 시간 (예: 19:30~21:30)',
    '모니터공개일': '이 날짜(예: 2027-01-05)부터 교육장 모니터에 캐릭터가 나옵니다. 그 전에는 로고 화면만 (첫 달 적응 기간). 비어 있으면 계속 숨김, \'공개\'라고 쓰면 바로 공개',
  };
  const now = readRows_(sh, 3);
  const have = {};
  now.forEach(function (r, i) {
    const k = String(r[0]).trim();
    have[k] = true;
    if (DESC[k] && String(r[2]).trim() !== DESC[k]) sh.getRange(i + 2, 3).setValue(DESC[k]);
  });
  [['출석보석', 10], ['첫출석보석', 10], ['생일보석', 20], ['개근보석', 5], ['아침수업', DEFAULT_SCHEDULE['아침수업']], ['저녁수업', DEFAULT_SCHEDULE['저녁수업']], ['모니터공개일', '']].forEach(function (x) {
    if (!have[x[0]]) sh.appendRow([x[0], x[1], DESC[x[0]]]);
  });
  sh.getRange(1, 1, 1, 3).setValues([['항목', '값', '설명']]);
  sh.getRange(2, 2, Math.max(sh.getLastRow() - 1, 1), 1).setNumberFormat('@');
  styleHeader_(sh, 3, [0, 2]);
  sh.setColumnWidth(1, 110); sh.setColumnWidth(2, 260); sh.setColumnWidth(3, 420);
  sh.setFrozenRows(1);
  sh.setTabColor('#2F80D1');
  return '· 설정: 설명 정리' + (removed.length ? ', 안 쓰는 줄 삭제(' + removed.join(', ') + ' — 가격은 상점 탭으로 옮김)' : '');
}

function setupClasses_() {
  const sh = classSheet_();
  if (sh.getMaxColumns() < CL.N) sh.insertColumnsAfter(sh.getMaxColumns(), CL.N - sh.getMaxColumns());
  sh.getRange(1, CL.SLOT + 1).setValue('수업시간');
  sh.getRange(1, CL.SLOT + 1).setNote('아침 / 저녁 / 둘 다 — 모니터 카운트다운이 이 반의 수업 시간을 씁니다');
  sh.getRange(2, CL.SLOT + 1, Math.max(sh.getMaxRows() - 1, 1), 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(SLOTS, true).setAllowInvalid(false).build());
  styleHeader_(sh, CL.N, []);
  sh.setFrozenRows(1);
  sh.setTabColor('#2F80D1');
  return '· 반: 수업시간 열(아침/저녁/둘 다) 드롭다운';
}

function setupDashboard_() {
  const sh = ss_().getSheetByName('대시보드');
  if (!sh) return '';
  // 반별 활성 수강생: 수강생 탭 반ID가 D열로 옮겨짐
  sh.getRange('C6').setFormula("=IFERROR(MAP(FILTER('반'!A2:A,'반'!A2:A<>\"\"),LAMBDA(c,COUNTIFS('수강생'!D2:D,c,'수강생'!E2:E,\"활성\"))),\"\")");
  sh.getRange('A2').setValue('반·수강생·출석·보석 탭을 자동으로 집계합니다. 수강생별 보석·출석 일수는 수강생 탭 F·G열.');
  sh.setTabColor('#2B2620');
  return '· 대시보드: 수강생 탭 새 형식에 맞춰 수식 고침';
}

// ───────────────────────────── 사용법 탭 ─────────────────────────────
function setupGuide_() {
  const ss = ss_();
  let sh = ss.getSheetByName(SHEETS.GUIDE);
  if (!sh) sh = ss.insertSheet(SHEETS.GUIDE, 0);
  sh.clear();
  sh.getBandings().forEach(function (b) { b.remove(); });
  const L = GUIDE_ROWS;
  sh.getRange(1, 1, L.length, 2).setValues(L.map(function (r) { return [r[0], r[1]]; }));
  sh.getRange(1, 1, L.length, 2).setFontSize(10).setVerticalAlignment('middle').setWrap(true).setFontColor('#2B2620');
  sh.getRange('A1:B1').merge().setBackground('#2B2620').setFontColor('#FFFFFF').setFontSize(18).setFontWeight('bold');
  sh.setRowHeight(1, 48);
  sh.getRange('A2:B2').merge().setFontColor('#6B6258');
  L.forEach(function (r, i) {
    const row = i + 1, kind = r[2] || '';
    if (kind === 'sec') sh.getRange(row, 1, 1, 2).setBackground('#EFEAE0').setFontWeight('bold').setFontSize(12);
    else if (kind === 'head') sh.getRange(row, 1, 1, 2).setBackground('#2B2620').setFontColor('#FFFFFF').setFontWeight('bold');
    else if (kind.charAt(0) === '#') sh.getRange(row, 1).setBackground(kind).setFontColor(kind === '#FFC21A' || kind === '#E3F4E8' ? '#2B2620' : '#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');
    else if (row > 2 && r[0]) sh.getRange(row, 1).setFontWeight('bold');
  });
  sh.setRowHeights(3, L.length - 2, 26);
  sh.setColumnWidth(1, 180); sh.setColumnWidth(2, 820);
  sh.setHiddenGridlines(true);
  sh.setTabColor('#2B2620');
  return '· 사용법 탭: 색 보는 법 + 각 탭 설명';
}

/** 사용법 탭 내용: [왼쪽, 오른쪽, 꾸밈] — 꾸밈: sec(구역 제목) · head(표 머리) · #색(색 견본) */
const GUIDE_ROWS = [
  ['PROJECT ME · NOWON 운영 시트', ''],
  ['이 시트가 모든 데이터의 원본입니다. 관리자 화면·입구 태블릿·모니터가 모두 이 시트를 읽고 씁니다. 모양이 흐트러지면 메뉴 PROJECT ME 관리 → 시트 정리·업데이트', ''],
  ['', ''],
  ['🎨 색 보는 법', '', 'sec'],
  ['노랑 탭', '매일 쓰는 탭 — 수강생 · 출석 · 보석기록', '#FFC21A'],
  ['보라 탭', '화면에 나오는 것 — 상점 · 대사 · 강사진', '#8E5BD8'],
  ['파랑 탭', '수업 설정 — 반 · 주간테마 · 설정', '#2F80D1'],
  ['회색 탭', '시스템 기록 — 강사 · 변경기록 · 접속기록 (보통은 보기만)', '#9A948A'],
  ['짙은 회색 제목', '자동으로 채워지거나 프로그램과 연결된 칸 — 고치지 마세요 (칸 바탕도 회색)', '#5E574E'],
  ['초록 칸·줄', '오늘 일 (오늘 출석한 사람 · 오늘 기록 · 지금 주간 테마)', '#E3F4E8'],
  ['빨강 칸·줄', '확인 필요 (비밀번호 잠김 · 개인ID 겹침 · 보석 차감)', '#C5221F'],
  ['회색 취소선', '중지된 수강생 · 판매 안 하는 물건 · 꺼진 대사·강사진', '#9E9E9E'],
  ['', ''],
  ['📑 탭 안내', '', 'sec'],
  ['탭', '무엇을 하나요', 'head'],
  ['대시보드', '반별 오늘 출석 · 최근 14일 출석 (자동, 그래프)'],
  ['수강생', '한 줄 = 한 사람. 이름(B) = 입구 아이디, 생년월일(C, 6자리) = 비밀번호. 구역: 기본 정보(노랑) | 자동(회색) | 지금 모습(진보라) | 가진 물건(연보라, 쉼표로) | 참고(하늘) | 자동(회색). 보유 보석이 많을수록 F열이 진한 노랑'],
  ['출석', '출석 한 번 = 한 줄 (입구·관리자 화면이 자동 기록). G열 = 그날 받은 보석. 오늘 1~3등은 금·은·동. 잘못된 출석은 줄을 지우면 보석도 같이 빠짐'],
  ['보석기록', '출석 말고 보석이 움직인 기록 (+초록 / −빨강). 상점 구매는 자동. 미션·칭찬 보석은 관리자 화면 → 💎 보석 지급, 또는 여기에 줄 추가(개인ID·변동·사유)'],
  ['상점', '태블릿 상점 물건 41개. D열 가격, E열 판매 체크만 바꾸세요 (종류·코드·이름은 프로그램과 연결)'],
  ['대사', '모니터 대사. A열 체크로 켜고 끄기, 줄 추가·삭제 자유, 1분 안에 반영. 제목 칸에 마우스를 올리면 조건·형식 설명'],
  ['강사진', '모니터 교실의 강사님·전도사님. 이름(D)·호칭(E)을 바꾸면 이름표가 바뀜. 켜기 체크를 끄면 안 나옴'],
  ['반', '반 목록. 수업요일(월,수 / 매일), 수업시간(아침/저녁/둘 다). 기간이 끝난 반은 회색'],
  ['주간테마', '주마다 모니터 방 테마와 제목·문구. 지금 테마는 초록, 앞으로 올 테마는 파란 글씨'],
  ['설정', '출석보석·일찍보너스·첫출석보석·잠금·수업 시간. B열(노란 칸) 값만 바꾸세요'],
  ['강사', '관리자·기기 로그인 계정. 추가·수정은 관리자 화면 → 설정 (비밀번호 해시·토큰 열은 숨겨 둠)'],
  ['변경기록 · 접속기록', '누가 무엇을 바꿨는지, 누가 로그인했는지 (자동)'],
  ['', ''],
  ['🛠 자주 하는 일', '', 'sec'],
  ['수강생 추가', '관리자 화면 → 수강생 → + 수강생 추가 (시트에 직접 줄을 넣어도 되지만 개인ID가 겹치면 빨갛게 표시됨)'],
  ['비밀번호를 잊은 수강생', '생년월일이 비밀번호. 5번 틀려 잠기면(빨간 줄) 10분 뒤 자동으로 풀리거나, 수강생 탭 U·V열을 지우면 바로 풀림'],
  ['보석 주기·빼기', '관리자 화면 → 수강생 → 💎 보석 지급·차감 (또는 보석기록 탭에 줄 추가)'],
  ['물건 주기·뺏기', '관리자 화면 → 수강생 → 🎒 물건·모습 관리 (또는 수강생 탭 M~P열 직접 수정)'],
  ['강사님 성함·호칭 바꾸기', '강사진 탭 D열(이름)·E열(호칭)'],
  ['수업이 늦게 시작·일찍 끝날 때', '교육장 모니터 오른쪽 아래 퀵 독(마우스를 움직이면 보임) → ▶ 수업 시작 / ■ 수업 끝 (그 모니터만, 다음 날 자동으로 시간표대로)'],
  ['시트가 흐트러졌을 때', "메뉴 'PROJECT ME 관리 → 시트 정리·업데이트' (데이터는 그대로, 제목·드롭다운·수식·색만 다시 정리)"],
];

// ───────────────────────────── 탭 순서 · 숨기기 ─────────────────────────────
function arrangeTabs_() {
  const ss = ss_();
  TAB_ORDER.forEach(function (name, i) {
    const sh = ss.getSheetByName(name);
    if (!sh) return;
    if (sh.isSheetHidden()) sh.showSheet();
    ss.setActiveSheet(sh);
    ss.moveActiveSheet(i + 1);
  });
  const hidden = [];
  OLD_TABS.forEach(function (name) {
    const sh = ss.getSheetByName(name);
    if (sh && !sh.isSheetHidden()) { sh.hideSheet(); hidden.push(name); }
  });
  const g = ss.getSheetByName(SHEETS.GUIDE);
  if (g) ss.setActiveSheet(g);
  return '· 탭 순서 정리' + (hidden.length ? ', 안 쓰는 옛 탭 숨김(' + hidden.join(', ') + ')' : '');
}

// ───────────────────────────── 도우미 ─────────────────────────────
/** 제목 줄 꾸미기. autoCols(0부터) = 자동으로 채워지는 열(회색) */
function styleHeader_(sh, n, autoCols) {
  const rg = sh.getRange(1, 1, 1, n);
  rg.setFontWeight('bold').setFontColor(C_HEAD_TEXT).setBackground(C_EDIT).setVerticalAlignment('middle').setWrap(true);
  autoCols.forEach(function (c) { sh.getRange(1, c + 1).setBackground(C_AUTO); });
  sh.setRowHeight(1, 34);
}

/** 고치면 '정말 고칠까요?' 경고만 (막지는 않음) */
function protectWarn_(sh, col, ncol, why) {
  const exist = sh.getProtections(SpreadsheetApp.ProtectionType.RANGE).some(function (p) { return p.getDescription() === why; });
  if (exist) return;
  sh.getRange(1, col, sh.getMaxRows(), ncol).protect().setDescription(why).setWarningOnly(true);
}

/** 관리자 화면에서 시트 탭으로 바로 가는 주소 */
function sheetLinks_() {
  const ss = ss_();
  const url = ss.getUrl();
  const o = { url: url };
  [SHEETS.STUDENT, SHEETS.ATTEND, SHEETS.GEM, SHEETS.SHOP, SHEETS.TALK, SHEETS.CREW, SHEETS.GUIDE, SHEETS.SETTING].forEach(function (n) {
    const sh = ss.getSheetByName(n);
    if (sh) o[n] = url + '#gid=' + sh.getSheetId();
  });
  return o;
}

// ───────────────────────────── 능력치기록 · 미션목록 ─────────────────────────────
function setupStats_() {
  const sh = statSheet_();
  sh.getRange(1, 1, 1, SL.N).setValues([SL_HEADERS]);
  sh.getRange(1, 1, 1, SL.N).setNotes([['', '이 날짜로 주차가 정해짐 (반 시작일 = 1주차)', '반ID', '수강생 개인ID', '이름(기록용)', '미션 이름 또는 사유',
    '+면 받음, -면 뺌', '', '', '', '', '기록한 강사 아이디', '한 번에 지급한 묶음 (되돌리기에 씀)']]);
  styleHeader_(sh, SL.N, [SL.BATCH]);
  sh.getRange(2, 1, Math.max(sh.getMaxRows() - 1, 1), 1).setNumberFormat('yyyy-mm-dd hh:mm');
  sh.getRange(2, 2, Math.max(sh.getMaxRows() - 1, 1), 1).setNumberFormat('yyyy-mm-dd');
  [132, 104, 56, 64, 84, 200, 48, 48, 48, 56, 56, 100, 150].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  sh.setFrozenRows(1);
  sh.setTabColor('#1E8E3E');
  const ms = missionSheet_();
  ms.getRange(1, 1, 1, MS.N).setValues([MS_HEADERS]);
  ms.getRange(1, 1, 1, MS.N).setNotes([['관리자 화면 미션 탭에 나오는 이름', '이 미션을 하면 받는 인성', '신성', '지성', '성실성', '정신력', '같이 주는 보석 (0이면 안 줌)', '체크를 끄면 목록에서 숨김', '']]);
  styleHeader_(ms, MS.N, []);
  ms.getRange(2, MS.ON + 1, Math.max(ms.getLastRow() - 1, 1), 1).insertCheckboxes();
  [200, 52, 52, 52, 56, 56, 80, 52, 260].forEach(function (w, i) { ms.setColumnWidth(i + 1, w); });
  ms.setFrozenRows(1);
  ms.setTabColor('#1E8E3E');
  return '· 능력치기록·미션목록 탭 정리 (미션은 미션목록 탭에 줄을 추가하면 관리자 화면에 바로 나옴)';
}
