/**
 * PROJECT ME · NOWON — 보석 상점 (입구 태블릿 전용)
 *
 * · 모두 개강 첫날 같은 스타터(lv0 · 베이지 모자 · 기본 표정 · 빈손)로 시작합니다.
 * · 보석: 출석(출석보석 + 일찍보너스 + 첫출석보석, '출석' 탭 보석 열) + '보석기록' 탭(상점 구매 -, 강사 지급 ±)
 *         → 잔액 = 두 곳의 합. 출석을 취소하면 그날 보석도 함께 빠집니다.
 * · 상점은 입구 태블릿에서 인증번호를 맞힌 직후 10분 동안만 열립니다 (본인 것만, 학생 휴대폰 화면 없음).
 * · 가격은 '설정' 탭: 가격_컬러 · 가격_표정 · 가격_소품 · 가격_Lv2 · 가격_Lv3
 */

const SHOP_COLORS = ['00_rough', '01_garnet', '02_amethyst', '03_aquamarine', '04_diamond', '05_emerald', '06_pearl', '07_ruby', '08_peridot', '09_sapphire', '10_opal', '11_topaz', '12_turquoise'];
const SHOP_FACES = ['ENFJ', 'ENFP', 'ENTJ', 'ENTP', 'ESFJ', 'ESFP', 'ESTJ', 'ESTP', 'INFJ', 'INFP', 'INTJ', 'INTP', 'ISFJ', 'ISFP', 'ISTJ', 'ISTP'];
const SHOP_PROPS = ['e1_journal', 'e2_heartjar', 'e3_trophy', 'e4_palette', 'e5_loupe', 'e6_lantern', 'e7_gem', 'e8_mallet', 'e9_sprout'];
const SHOP_STAGES = ['lv0', 'lv1', 'lv2', 'lv3'];
const STAGE_NAMES = ['스타터', 'Lv1', 'Lv2', 'Lv3'];
const STARTER_LOOK = { stage: 'lv0', color: '00_plain', face: 'BASIC', prop: '' };
const SHOP_TOTAL = SHOP_COLORS.length + SHOP_FACES.length + SHOP_PROPS.length + 3;
const SHOP_MINUTES = 10;
const SHOP_DEFAULTS = {
  '출석보석': 10, '첫출석보석': 10,
  '가격_컬러': 10, '가격_표정': 10, '가격_소품': 20, '가격_Lv2': 60, '가격_Lv3': 120,
};

// ───────────────────────────── 모습 · 보유 읽기 ─────────────────────────────
function jsonOf_(v) {
  try { const o = JSON.parse(String(v || '')); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; }
}

function ownOf_(row) {
  const o = jsonOf_(row[ST.OWN]);
  const keep = function (list, allow) { return (Array.isArray(list) ? list : []).filter(function (x, i, a) { return allow.indexOf(x) >= 0 && a.indexOf(x) === i; }); };
  const own = { c: keep(o.c, SHOP_COLORS), f: keep(o.f, SHOP_FACES), p: keep(o.p, SHOP_PROPS), s: keep(o.s, SHOP_STAGES) };
  ['lv1', 'lv2'].forEach(function (lv, i) { if (own.s.indexOf(SHOP_STAGES[i + 2]) >= 0 && own.s.indexOf(lv) < 0) own.s.push(lv); }); // 위 단계가 있으면 아래도
  if (own.p.length && own.s.indexOf('lv1') < 0) own.s.push('lv1');
  return own;
}

/** 입고 있는 모습 (가진 것만 입을 수 있게 다시 확인) */
function lookOf_(row) {
  const v = jsonOf_(row[ST.LOOK]);
  const own = ownOf_(row);
  const look = {
    stage: v.stage === 'lv0' || own.s.indexOf(v.stage) >= 0 ? v.stage : 'lv0',
    color: v.color === '00_plain' || own.c.indexOf(v.color) >= 0 ? v.color : '00_plain',
    face: v.face === 'BASIC' || own.f.indexOf(v.face) >= 0 ? v.face : 'BASIC',
    prop: own.p.indexOf(v.prop) >= 0 ? v.prop : '',
  };
  if (look.stage === 'lv0') look.prop = '';
  else if (!look.prop) look.prop = own.p[0] || '';
  if (look.stage !== 'lv0' && !look.prop) look.stage = 'lv0';
  return look;
}

function pricesOf_(s) {
  const o = {};
  Object.keys(SHOP_DEFAULTS).forEach(function (k) { o[k] = setNum_(s, k, SHOP_DEFAULTS[k]); });
  return { color: o['가격_컬러'], face: o['가격_표정'], prop: o['가격_소품'], lv2: o['가격_Lv2'], lv3: o['가격_Lv3'] };
}

// ───────────────────────────── 보석 ─────────────────────────────
function gemSheet_() {
  const ss = ss_();
  let sh = ss.getSheetByName(SHEETS.GEM);
  if (!sh) {
    sh = ss.insertSheet(SHEETS.GEM);
    sh.getRange(1, 1, 1, GL.N).setValues([['일시', '날짜', '개인ID', '이름', '변동', '사유', '기록자']]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

/** 모든 사람의 보석: { id: { gems, earned, spent } } */
function gemTotals_() {
  if (MEMO.__gems) return MEMO.__gems;
  const o = {};
  const add = function (id, n) {
    const g = o[id] || (o[id] = { gems: 0, earned: 0, spent: 0 });
    g.gems += n;
    if (n > 0) g.earned += n; else g.spent -= n;
  };
  readRows_(sheet_(SHEETS.ATTEND), AT.N).forEach(function (a) { add(String(a[AT.SID]).trim(), Number(a[AT.POINTS]) || 0); });
  readRows_(gemSheet_(), GL.N).forEach(function (r) { add(String(r[GL.SID]).trim(), Number(r[GL.DELTA]) || 0); });
  MEMO.__gems = o;
  return o;
}
function gemsOf_(id) { return gemTotals_()[id] || { gems: 0, earned: 0, spent: 0 }; }

function addGems_(id, name, delta, why, by) {
  gemSheet_().appendRow([new Date(), kstDate_(todayKST_()), id, name, delta, safeText_(String(why || '')), by]);
  forget_(SHEETS.GEM);
  delete MEMO.__gems;
}

/** 태블릿 상점 화면에 보내는 값 */
function shopState_(row, s) {
  const id = String(row[ST.ID]).trim();
  const own = ownOf_(row);
  const g = gemsOf_(id);
  const have = own.c.length + own.f.length + own.p.length + own.s.filter(function (x) { return x !== 'lv0'; }).length;
  return {
    id: id, name: String(row[ST.NAME]).trim(),
    gems: g.gems, earned: g.earned, spent: g.spent,
    look: lookOf_(row), own: own, prices: pricesOf_(s),
    collect: { have: have, total: SHOP_TOTAL },
  };
}

// ───────────────────────────── 상점 열쇠 (인증번호 맞힌 뒤 10분) ─────────────────────────────
function openShop_(sid) {
  const key = newToken_();
  CacheService.getScriptCache().put('shop:' + key, sid, SHOP_MINUTES * 60);
  return { key: key, until: Date.now() + SHOP_MINUTES * 60000 };
}

function shopStudent_(req) {
  const me = staffAuth_(req, true);
  const sid = String(req.sid || '').trim();
  const key = String(req.shop || '');
  if (!sid || !/^[0-9a-f]{64}$/.test(key) || CacheService.getScriptCache().get('shop:' + key) !== sid) fail_('SHOP_CLOSED');
  const st = findStudent_(me, sid);
  if (String(st.row[ST.STATUS]).trim() !== '활성') fail_('INACTIVE');
  return { me: me, st: st };
}

function kShop_(req, s) {
  const x = shopStudent_(req);
  return { state: shopState_(x.st.row, s) };
}

/** 사기: kind = color | face | prop | stage, id. 사면 바로 입습니다. */
function kBuy_(req, s) {
  const kind = String(req.kind || '');
  const id = String(req.id || '');
  return withLock_(function () {
    const x = shopStudent_(req);
    const st = x.st;
    ensureStudentCols_();
    const own = ownOf_(st.row);
    const look = lookOf_(st.row);
    const price = pricesOf_(s);
    let cost, list, why;
    if (kind === 'color' && SHOP_COLORS.indexOf(id) >= 0) { cost = price.color; list = own.c; why = '모자 색'; }
    else if (kind === 'face' && SHOP_FACES.indexOf(id) >= 0) { cost = price.face; list = own.f; why = '표정'; }
    else if (kind === 'prop' && SHOP_PROPS.indexOf(id) >= 0) { cost = price.prop; list = own.p; why = '손 소품'; }
    else if (kind === 'stage' && (id === 'lv2' || id === 'lv3')) {
      cost = price[id]; list = own.s; why = '승급';
      const need = id === 'lv2' ? 'lv1' : 'lv2';
      if (own.s.indexOf(need) < 0) fail_('SHOP_NEED', { need: need });
    } else fail_('BAD_REQUEST');
    if (list.indexOf(id) >= 0) fail_('SHOP_OWNED');
    const g = gemsOf_(st.id);
    if (g.gems < cost) fail_('SHOP_GEMS', { need: cost - g.gems });
    list.push(id);
    if (kind === 'prop' && own.s.indexOf('lv1') < 0) own.s.push('lv1');   // 첫 손 소품 = Lv1 승급
    // 바로 입기
    if (kind === 'color') look.color = id;
    if (kind === 'face') look.face = id;
    if (kind === 'prop') { look.prop = id; if (look.stage === 'lv0') look.stage = topStage_(own); }
    if (kind === 'stage') { look.stage = id; if (!look.prop) look.prop = own.p[0] || ''; }
    addGems_(st.id, String(st.row[ST.NAME]), -cost, '상점: ' + why + ' ' + id, x.me.info.id);
    saveLook_(st, look, own);
    st.row[ST.LOOK] = JSON.stringify(look); st.row[ST.OWN] = JSON.stringify(own);
    return { state: shopState_(st.row, s), bought: { kind: kind, id: id, cost: cost } };
  });
}

/** 가진 것 중에서 갈아입기 */
function kEquip_(req, s) {
  return withLock_(function () {
    const x = shopStudent_(req);
    const st = x.st;
    ensureStudentCols_();
    const own = ownOf_(st.row);
    const v = req.look || {};
    const look = {
      stage: v.stage === 'lv0' || own.s.indexOf(v.stage) >= 0 ? v.stage : null,
      color: v.color === '00_plain' || own.c.indexOf(v.color) >= 0 ? v.color : null,
      face: v.face === 'BASIC' || own.f.indexOf(v.face) >= 0 ? v.face : null,
      prop: !v.prop || own.p.indexOf(v.prop) >= 0 ? (v.prop || '') : null,
    };
    if (look.stage === null || look.color === null || look.face === null || look.prop === null) fail_('SHOP_NOT_OWNED');
    if (look.stage === 'lv0') look.prop = '';
    else if (!look.prop) look.prop = own.p[0] || '';
    saveLook_(st, look, own);
    st.row[ST.LOOK] = JSON.stringify(look);
    return { state: shopState_(st.row, s) };
  });
}

function topStage_(own) {
  for (let i = SHOP_STAGES.length - 1; i > 0; i--) if (own.s.indexOf(SHOP_STAGES[i]) >= 0) return SHOP_STAGES[i];
  return 'lv0';
}

function saveLook_(st, look, own) {
  st.sh.getRange(st.rowNum, ST.LOOK + 1, 1, 2).setValues([[JSON.stringify(look), JSON.stringify(own)]]);
  forget_(SHEETS.STUDENT);
}

/** 수강생 탭에 '꾸미기' · '보유' 열 제목이 없으면 만듭니다. */
function ensureStudentCols_() {
  const sh = sheet_(SHEETS.STUDENT);
  if (sh.getMaxColumns() < ST.N) sh.insertColumnsAfter(sh.getMaxColumns(), ST.N - sh.getMaxColumns());
  const head = sh.getRange(1, ST.LOOK + 1, 1, 2).getValues()[0];
  if (!String(head[0]).trim() || !String(head[1]).trim()) sh.getRange(1, ST.LOOK + 1, 1, 2).setValues([[ST_HEADERS[ST.LOOK], ST_HEADERS[ST.OWN]]]).setFontWeight('bold');
}

/** '설정' 탭에 상점 줄이 없으면 기본값으로 추가 (총괄 관리자 로그인 때 한 번) */
function ensureShopSettings_(s) {
  const missing = Object.keys(SHOP_DEFAULTS).filter(function (k) { return s[k] === undefined; });
  if (!missing.length) return;
  const sh = sheet_(SHEETS.SETTING);
  missing.forEach(function (k) { sh.appendRow([k, SHOP_DEFAULTS[k]]); });
  CacheService.getScriptCache().remove('settings');
}

// ───────────────────────────── 관리자: 보석 지급·차감 ─────────────────────────────
function aGemGive_(req) {
  const me = staffAuth_(req);
  const n = Math.round(Number(req.amount));
  const why = String(req.reason || '').trim().slice(0, 60);
  if (!n || Math.abs(n) > 1000) fail_('BAD_INPUT', { field: '보석 수 (-1000 ~ 1000, 0 제외)' });
  if (!why) fail_('BAD_INPUT', { field: '사유 (예: 미션 완료)' });
  return withLock_(function () {
    const st = findStudent_(me, req.sid);
    addGems_(st.id, String(st.row[ST.NAME]), n, why, me.info.id);
    staffLog_(me, n > 0 ? '보석 지급' : '보석 차감', st.id, '', (n > 0 ? '+' : '') + n, why);
    return { gems: gemsOf_(st.id).gems };
  });
}

/** 관리자: 모습을 스타터로 되돌리기 (산 물건은 그대로, 보석 환불 없음) */
function aLookReset_(req) {
  const me = staffAuth_(req);
  return withLock_(function () {
    const st = findStudent_(me, req.sid);
    ensureStudentCols_();
    saveLook_(st, STARTER_LOOK, ownOf_(st.row));
    staffLog_(me, '모습 초기화', st.id, String(st.row[ST.LOOK] || ''), '스타터', '관리자 화면');
    return {};
  });
}
