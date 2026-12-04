/**
 * PROJECT ME · NOWON — 보석 상점 (입구 태블릿 전용)
 *
 * · 모두 개강 첫날 같은 스타터(단계 '스타터' · 베이지 모자 · 기본 표정 · 빈손)로 시작합니다.
 * · 보석: 출석('출석' 탭 보석 열: 출석보석 + 일찍보너스 + 첫출석보석) + '보석기록' 탭(상점 구매 -, 강사 지급 ±)
 *         → 잔액 = 두 곳의 합. '수강생' 탭 '보유 보석' 열은 같은 계산을 하는 수식입니다.
 * · 입은 모습·가진 물건은 '수강생' 탭에 한글 이름으로 저장 → 시트에서 바로 읽고 고칠 수 있습니다.
 * · 물건 목록·가격·판매 여부는 '상점' 탭에서 바꿉니다.
 * · 상점은 입구 태블릿에서 생년월일을 맞힌 직후 10분 동안만 열립니다 (본인 것만, 학생 휴대폰 화면 없음).
 */

// ───────────────────────────── 물건 목록 (코드 ↔ 시트에 보이는 이름) ─────────────────────────────
const CATALOG = {
  color: [
    ['00_rough', '원석'], ['01_garnet', '가넷'], ['02_amethyst', '자수정'], ['03_aquamarine', '아쿠아마린'], ['04_diamond', '다이아몬드'],
    ['05_emerald', '에메랄드'], ['06_pearl', '진주'], ['07_ruby', '루비'], ['08_peridot', '페리도트'], ['09_sapphire', '사파이어'],
    ['10_opal', '오팔'], ['11_topaz', '토파즈'], ['12_turquoise', '터키석'],
  ],
  face: ['ENFJ', 'ENFP', 'ENTJ', 'ENTP', 'ESFJ', 'ESFP', 'ESTJ', 'ESTP', 'INFJ', 'INFP', 'INTJ', 'INTP', 'ISFJ', 'ISFP', 'ISTJ', 'ISTP'].map(function (k) { return [k, k]; }),
  prop: [
    ['e1_journal', '다이아몬드 다이어리'], ['e2_heartjar', '하트 보석 유리병'], ['e3_trophy', '탄생석 황금 트로피'], ['e4_palette', '보석 물감 팔레트'],
    ['e5_loupe', '황동 보석 루페'], ['e6_lantern', '황동 탐험가 랜턴'], ['e7_gem', '다면 탄생석 보석'], ['e8_mallet', '황동 세공 망치'], ['e9_sprout', '토분 미니 새싹'],
    // 시즌 한정 (처음엔 판매 꺼짐 — '상점' 탭 판매 칸을 TRUE로 바꾸면 그날부터 팝니다)
    ['s1_star', '별 요술봉'], ['s2_pouch', '복주머니'], ['s3_egg', '부활절 달걀'], ['s4_fan', '여름 부채'], ['s5_cap', '졸업 학사모'], ['s6_cake', '생일 컵케이크'],
  ],
  stage: [['lv1', 'Lv1'], ['lv2', 'Lv2'], ['lv3', 'Lv3']],
  // 유료 뽐내기 포즈 (기본 5자세 idle·happy·sit·wave·walk는 모두 무료라 상점에 없음)
  pose: [['peace', '브이 포즈'], ['heart', '머리 위 하트'], ['hero', '당당 히어로'], ['dance', '신나는 댄스']],
};
const SEASON_PROPS = ['s1_star', 's2_pouch', 's3_egg', 's4_fan', 's5_cap', 's6_cake'];
const BASE_ITEM = { color: ['00_plain', '베이지'], face: ['BASIC', '기본'], stage: ['lv0', '스타터'], pose: ['', '기본'] };
const KIND_KO = { color: '모자 색', face: '표정', prop: '손 소품', stage: '단계', pose: '포즈' };
const DEFAULT_PRICE = { color: 10, face: 10, prop: 20, lv1: 0, lv2: 60, lv3: 120, peace: 30, heart: 30, hero: 35, dance: 40 };
const SHOP_COLORS = CATALOG.color.map(function (x) { return x[0]; });
const SHOP_FACES = CATALOG.face.map(function (x) { return x[0]; });
const SHOP_PROPS = CATALOG.prop.map(function (x) { return x[0]; });
const SHOP_POSES = CATALOG.pose.map(function (x) { return x[0]; });
const SHOP_STAGES = ['lv0', 'lv1', 'lv2', 'lv3'];
const STAGE_NAMES = ['스타터', 'Lv1', 'Lv2', 'Lv3'];
const STARTER_LOOK = { stage: 'lv0', color: '00_plain', face: 'BASIC', prop: '', pose: '' };
const SHOP_MINUTES = 10;
const GEM_DEFAULTS = { '출석보석': 10, '첫출석보석': 10, '생일보석': 20, '개근보석': 5 };

// 상점 탭: 종류 | 코드 | 이름 | 가격 | 판매 | 설명
const SP = { KIND: 0, CODE: 1, NAME: 2, PRICE: 3, SALE: 4, NOTE: 5, N: 6 };

/** 코드 → 이름 */
function itemName_(kind, code) {
  if (BASE_ITEM[kind] && BASE_ITEM[kind][0] === code) return BASE_ITEM[kind][1];
  const hit = (CATALOG[kind] || []).find(function (x) { return x[0] === code; });
  return hit ? hit[1] : '';
}

/** 시트에 적힌 이름(또는 코드) → 코드. 띄어쓰기·대소문자 무시, 일부만 적어도 하나로 정해지면 인정 */
function itemCode_(kind, text) {
  const t = String(text || '').replace(/\s+/g, '').toLowerCase();
  if (!t) return '';
  const all = (BASE_ITEM[kind] ? [BASE_ITEM[kind]] : []).concat(CATALOG[kind] || []);
  const exact = all.find(function (x) { return x[0].toLowerCase() === t || x[1].replace(/\s+/g, '').toLowerCase() === t; });
  if (exact) return exact[0];
  const part = all.filter(function (x) { return x[1].replace(/\s+/g, '').toLowerCase().indexOf(t) >= 0; });
  return part.length === 1 ? part[0][0] : '';
}
function listCodes_(kind, text) {
  return String(text || '').split(/[,，\n]/).map(function (x) { return itemCode_(kind, x); })
    .filter(function (x, i, a) { return x && a.indexOf(x) === i; });
}
function listNames_(kind, codes) { return codes.map(function (c) { return itemName_(kind, c); }).join(', '); }

// ───────────────────────────── 모습 · 보유 읽기 / 쓰기 ─────────────────────────────
function ownOf_(row) {
  const own = {
    c: listCodes_('color', row[ST.OWN_C]).filter(function (x) { return x !== '00_plain'; }),
    f: listCodes_('face', row[ST.OWN_F]).filter(function (x) { return x !== 'BASIC'; }),
    p: listCodes_('prop', row[ST.OWN_P]),
    s: listCodes_('stage', row[ST.OWN_S]).filter(function (x) { return x !== 'lv0'; }),
    po: listCodes_('pose', row[ST.OWN_PO]),
  };
  if (own.s.indexOf('lv3') >= 0 && own.s.indexOf('lv2') < 0) own.s.push('lv2');   // 위 단계가 있으면 아래도
  if (own.s.indexOf('lv2') >= 0 && own.s.indexOf('lv1') < 0) own.s.push('lv1');
  if (own.p.length && own.s.indexOf('lv1') < 0) own.s.push('lv1');               // 손 소품이 있으면 Lv1
  own.s.sort();
  return own;
}

/** 입고 있는 모습 (가진 것만 입을 수 있게 다시 확인) */
function lookOf_(row) {
  const own = ownOf_(row);
  const st = itemCode_('stage', row[ST.STAGE]) || 'lv0';
  const co = itemCode_('color', row[ST.COLOR]) || '00_plain';
  const fa = itemCode_('face', row[ST.FACE]) || 'BASIC';
  const pr = itemCode_('prop', row[ST.PROP]);
  const po = itemCode_('pose', row[ST.POSE]);
  const look = {
    stage: st === 'lv0' || own.s.indexOf(st) >= 0 ? st : 'lv0',
    color: co === '00_plain' || own.c.indexOf(co) >= 0 ? co : '00_plain',
    face: fa === 'BASIC' || own.f.indexOf(fa) >= 0 ? fa : 'BASIC',
    prop: own.p.indexOf(pr) >= 0 ? pr : '',
    pose: own.po.indexOf(po) >= 0 ? po : '',
  };
  if (look.stage === 'lv0') look.prop = '';
  else if (!look.prop) look.prop = own.p[0] || '';
  return look;
}

/** '수강생' 탭 I~P열(입은 모습 4칸 + 가진 물건 4칸)에 한글로 씀 */
function saveLook_(st, look, own) {
  const vals = [
    itemName_('stage', look.stage), itemName_('color', look.color), itemName_('face', look.face), look.prop ? itemName_('prop', look.prop) : '',
    listNames_('color', own.c), listNames_('face', own.f), listNames_('prop', own.p), listNames_('stage', own.s),
  ];
  st.sh.getRange(st.rowNum, ST.STAGE + 1, 1, 8).setValues([vals]);
  for (let i = 0; i < 8; i++) st.row[ST.STAGE + i] = vals[i];
  // 대표 포즈 · 가진 포즈 (맨 뒤 W·X열)
  const pv = [look.pose ? itemName_('pose', look.pose) : '', listNames_('pose', own.po || [])];
  st.sh.getRange(st.rowNum, ST.POSE + 1, 1, 2).setValues([pv]);
  st.row[ST.POSE] = pv[0]; st.row[ST.OWN_PO] = pv[1];
  forget_(SHEETS.STUDENT);
}

// ───────────────────────────── 상점 탭 (가격 · 판매) ─────────────────────────────
/** { code: { kind, price, sale } } — 상점 탭이 없거나 빈칸이면 기본 가격 */
function shopItems_() {
  if (MEMO.__shop) return MEMO.__shop;
  const o = {};
  ['color', 'face', 'prop', 'stage', 'pose'].forEach(function (k) {
    CATALOG[k].forEach(function (x) {
      o[x[0]] = { kind: k, price: DEFAULT_PRICE[k] != null ? DEFAULT_PRICE[k] : DEFAULT_PRICE[x[0]], sale: SEASON_PROPS.indexOf(x[0]) < 0 };
    });
  });
  const sh = ss_().getSheetByName(SHEETS.SHOP);
  if (sh) {
    readRows_(sh, SP.N).forEach(function (r) {
      const code = String(r[SP.CODE] || '').trim();
      if (!o[code]) return;
      if (r[SP.PRICE] !== '' && !isNaN(Number(r[SP.PRICE]))) o[code].price = Math.max(0, Math.round(Number(r[SP.PRICE])));
      if (r[SP.SALE] !== '') o[code].sale = isTrue_(r[SP.SALE]);
    });
  }
  MEMO.__shop = o;
  return o;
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
  const items = shopItems_();
  const price = {}, sale = {};
  Object.keys(items).forEach(function (k) { price[k] = items[k].price; sale[k] = items[k].sale; });
  return {
    id: id, name: String(row[ST.NAME]).trim(),
    gems: g.gems, earned: g.earned, spent: g.spent,
    look: lookOf_(row), own: own, price: price, sale: sale,
    prices: { color: DEFAULT_PRICE.color, face: DEFAULT_PRICE.face, prop: DEFAULT_PRICE.prop, lv2: price.lv2, lv3: price.lv3 },
    collect: collectOf_(own, items),
  };
}

/** 수집률: 지금 파는 물건 + 이미 가진 물건(판매 끝난 시즌 소품 포함) 중 가진 개수 */
function collectOf_(own, items) {
  const mine = [].concat(own.c, own.f, own.p, own.s, own.po || []);
  let total = 0;
  Object.keys(items).forEach(function (k) { if (items[k].sale || mine.indexOf(k) >= 0) total++; });
  return { have: mine.length, total: total };
}

// ───────────────────────────── 상점 열쇠 (생년월일 맞힌 뒤 10분) ─────────────────────────────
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
    const own = ownOf_(st.row);
    const look = lookOf_(st.row);
    const item = shopItems_()[id];
    const list = { color: own.c, face: own.f, prop: own.p, stage: own.s, pose: own.po }[kind];
    if (!item || item.kind !== kind || !list || id === 'lv1') fail_('BAD_REQUEST');
    if (!item.sale) fail_('SHOP_OFF');
    if (kind === 'stage') {
      const need = id === 'lv2' ? 'lv1' : 'lv2';
      if (own.s.indexOf(need) < 0) fail_('SHOP_NEED', { need: need });
    }
    if (list.indexOf(id) >= 0) fail_('SHOP_OWNED');
    const cost = item.price;
    const g = gemsOf_(st.id);
    if (g.gems < cost) fail_('SHOP_GEMS', { need: cost - g.gems });
    list.push(id);
    if (kind === 'prop' && own.s.indexOf('lv1') < 0) own.s.push('lv1');   // 첫 손 소품 = Lv1 승급
    if (kind === 'color') look.color = id;
    if (kind === 'face') look.face = id;
    if (kind === 'prop') { look.prop = id; if (look.stage === 'lv0') look.stage = topStage_(own); }
    if (kind === 'stage') { look.stage = id; if (!look.prop) look.prop = own.p[0] || ''; }
    if (kind === 'pose') look.pose = id;   // 사면 바로 대표 포즈로
    if (cost) addGems_(st.id, String(st.row[ST.NAME]), -cost, '상점: ' + KIND_KO[kind] + ' ' + itemName_(kind, id), x.me.info.id);
    saveLook_(st, look, own);
    return { state: shopState_(st.row, s), bought: { kind: kind, id: id, cost: cost } };
  });
}

/** 가진 것 중에서 갈아입기 */
function kEquip_(req, s) {
  return withLock_(function () {
    const x = shopStudent_(req);
    const st = x.st;
    const own = ownOf_(st.row);
    const look = checkLook_(req.look || {}, own);
    if (!look) fail_('SHOP_NOT_OWNED');
    saveLook_(st, look, own);
    return { state: shopState_(st.row, s) };
  });
}

/** 입으려는 모습이 가진 것인지 확인 → 고친 모습 또는 null */
function checkLook_(v, own) {
  const look = {
    stage: v.stage === 'lv0' || own.s.indexOf(v.stage) >= 0 ? v.stage : null,
    color: v.color === '00_plain' || own.c.indexOf(v.color) >= 0 ? v.color : null,
    face: v.face === 'BASIC' || own.f.indexOf(v.face) >= 0 ? v.face : null,
    prop: !v.prop || own.p.indexOf(v.prop) >= 0 ? (v.prop || '') : null,
    pose: !v.pose || (own.po || []).indexOf(v.pose) >= 0 ? (v.pose || '') : null,
  };
  if (look.stage === null || look.color === null || look.face === null || look.prop === null || look.pose === null) return null;
  if (look.stage === 'lv0') look.prop = '';
  else if (!look.prop) look.prop = own.p[0] || '';
  return look;
}

function topStage_(own) {
  for (let i = SHOP_STAGES.length - 1; i > 0; i--) if (own.s.indexOf(SHOP_STAGES[i]) >= 0) return SHOP_STAGES[i];
  return 'lv0';
}

/** '설정' 탭에 보석 줄이 없으면 기본값으로 추가 (총괄 관리자 로그인 때) */
function ensureShopSettings_(s) {
  const missing = Object.keys(GEM_DEFAULTS).filter(function (k) { return s[k] === undefined; });
  if (!missing.length) return;
  const sh = sheet_(SHEETS.SETTING);
  missing.forEach(function (k) { sh.appendRow([k, GEM_DEFAULTS[k]]); });
  CacheService.getScriptCache().remove('settings');
}

// ───────────────────────────── 관리자: 보석 · 물건 ─────────────────────────────
function aGemGive_(req) {
  const me = staffAuth_(req);
  const n = Math.round(Number(req.amount));
  const why = String(req.reason || '').trim().slice(0, 60);
  if (!n || Math.abs(n) > 1000) fail_('BAD_INPUT', { field: '보석 수 (-1000 ~ 1000, 0 제외)' });
  if (!why) fail_('BAD_INPUT', { field: '사유 (예: 미션 완료)' });
  // 요청 ID: 응답이 끊겨 관리자 화면이 같은 요청을 다시 보내도 한 번만 기록 (6시간 기억)
  const rid = /^[\w-]{8,80}$/.test(String(req.reqId || '')) ? 'gem:' + req.reqId : '';
  return withLock_(function () {
    const st = findStudent_(me, req.sid);
    const cache = CacheService.getScriptCache();
    if (rid && cache.get(rid)) return { gems: gemsOf_(st.id).gems, dup: true };
    addGems_(st.id, String(st.row[ST.NAME]), n, why, me.info.id);
    if (rid) cache.put(rid, '1', 21600);
    staffLog_(me, n > 0 ? '보석 지급' : '보석 차감', st.id, '', (n > 0 ? '+' : '') + n, why);
    return { gems: gemsOf_(st.id).gems };
  });
}

/** 관리자: 모습을 스타터로 되돌리기 (산 물건은 그대로, 보석 환불 없음) */
function aLookReset_(req) {
  const me = staffAuth_(req);
  return withLock_(function () {
    const st = findStudent_(me, req.sid);
    saveLook_(st, STARTER_LOOK, ownOf_(st.row));   // 대표 포즈도 기본으로
    staffLog_(me, '모습 초기화', st.id, '', '스타터', '관리자 화면');
    return {};
  });
}

/** 관리자: 가진 물건·입은 모습 고치기 (보석은 움직이지 않음 — 필요하면 보석 지급·차감으로) */
function aOwnSave_(req) {
  const me = staffAuth_(req);
  const o = req.own || {};
  const keep = function (list, allow) { return (Array.isArray(list) ? list : []).filter(function (x, i, a) { return allow.indexOf(x) >= 0 && a.indexOf(x) === i; }); };
  const own = { c: keep(o.c, SHOP_COLORS), f: keep(o.f, SHOP_FACES), p: keep(o.p, SHOP_PROPS), s: keep(o.s, ['lv1', 'lv2', 'lv3']), po: keep(o.po, SHOP_POSES) };
  if (own.s.indexOf('lv3') >= 0 && own.s.indexOf('lv2') < 0) own.s.push('lv2');
  if (own.s.indexOf('lv2') >= 0 && own.s.indexOf('lv1') < 0) own.s.push('lv1');
  if (own.p.length && own.s.indexOf('lv1') < 0) own.s.push('lv1');
  own.s.sort();
  const look = checkLook_(req.look || STARTER_LOOK, own) || STARTER_LOOK;
  return withLock_(function () {
    const st = findStudent_(me, req.sid);
    const before = [st.row[ST.STAGE], st.row[ST.COLOR], st.row[ST.FACE], st.row[ST.PROP], st.row[ST.POSE]].join('/');
    saveLook_(st, look, own);
    staffLog_(me, '물건·모습 수정', st.id, before, [st.row[ST.STAGE], st.row[ST.COLOR], st.row[ST.FACE], st.row[ST.PROP], st.row[ST.POSE]].join('/'), '관리자 화면');
    return { look: look, own: own };
  });
}
