/**
 * PROJECT ME · NOWON — 5대 능력치 · 무료 단계(원석~왕관) · 미션 지급 · 주간 랭킹
 *
 * · 원본은 '능력치기록' 탭 (한 줄 = 한 사람 한 번 지급). '수강생' 탭의 인성~정신력 열과 '단계' 열은 이 탭을 더하는 수식입니다.
 *   → 기록 줄을 고치거나 지우면 합계와 단계가 저절로 다시 계산됩니다 (기준치 아래로 내려가면 단계도 내려감).
 * · 단계: 5가지 능력치가 '모두' 기준치 이상이면 무료로 올라갑니다 (보석 안 씀).
 * · 미션 프리셋은 '미션목록' 탭 (미션 이름 · 능력치 5칸 · 보너스 보석 · 사용).
 * · 주차: 그 반 '반' 탭 시작일이 1주차 첫날. 기록 줄의 날짜로 계산하므로 주차를 따로 적지 않습니다.
 * · 모니터에는 실명 대신 '수강생' 탭 별명(비어 있으면 가운데를 가린 이름)이 나옵니다.
 */

const STATS = [['insung', '인성'], ['sinsung', '신성'], ['jisung', '지성'], ['sungsil', '성실성'], ['jungsin', '정신력']];
// 단계: 코드 · 이름 · 5가지 모두 이 값 이상 (누적)
const TIERS = [['lv0', '스타터', 0], ['lv1', '원석', 3], ['lv2', '연마', 11], ['lv3', '세공', 23], ['lv4', '광채', 38], ['lv5', '왕관', 53]];
// 능력치기록: 일시 | 날짜 | 반ID | 개인ID | 이름 | 미션·사유 | 인성 | 신성 | 지성 | 성실성 | 정신력 | 기록자 | 묶음ID
const SL = { TIME: 0, DATE: 1, CLASS: 2, SID: 3, NAME: 4, WHY: 5, S0: 6, BY: 11, BATCH: 12, N: 13 };
const SL_HEADERS = ['일시', '날짜', '반ID', '개인ID', '이름', '미션·사유', '인성', '신성', '지성', '성실성', '정신력', '기록자', '묶음ID'];
// 미션목록: 미션 | 인성 | 신성 | 지성 | 성실성 | 정신력 | 보너스 보석 | 사용 | 메모
const MS = { NAME: 0, S0: 1, GEM: 6, ON: 7, MEMO: 8, N: 9 };
const MS_HEADERS = ['미션', '인성', '신성', '지성', '성실성', '정신력', '보너스 보석', '사용', '메모'];
const MISSION_SAMPLES = [
  ['말씀 암송', 0, 2, 1, 0, 0, 0, true, '예시 — 고치거나 지워도 됩니다'],
  ['친구 돕기', 2, 0, 0, 0, 1, 0, true, '예시'],
  ['QT 일주일 완주', 0, 1, 0, 2, 1, 5, true, '예시'],
];

STAFF_HANDLERS.aMissions = aMissions_;
STAFF_HANDLERS.aStatGive = aStatGive_;
STAFF_HANDLERS.aStatUndo = aStatUndo_;
STAFF_HANDLERS.aRank = aRank_;
STAFF_HANDLERS.sRank = sRank_;

// ───────────────────────────── 탭 ─────────────────────────────
function statSheet_() {
  const ss = ss_();
  let sh = ss.getSheetByName(SHEETS.STAT);
  if (!sh) {
    sh = ss.insertSheet(SHEETS.STAT);
    sh.getRange(1, 1, 1, SL.N).setValues([SL_HEADERS]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}
function missionSheet_() {
  const ss = ss_();
  let sh = ss.getSheetByName(SHEETS.MISSION);
  if (!sh) {
    sh = ss.insertSheet(SHEETS.MISSION);
    sh.getRange(1, 1, 1, MS.N).setValues([MS_HEADERS]).setFontWeight('bold');
    sh.getRange(2, 1, MISSION_SAMPLES.length, MS.N).setValues(MISSION_SAMPLES);
    sh.setFrozenRows(1);
  }
  return sh;
}

// ───────────────────────────── 합계 · 단계 ─────────────────────────────
/** { 개인ID: [인성, 신성, 지성, 성실성, 정신력] } */
function statTotals_() {
  if (MEMO.__stats) return MEMO.__stats;
  const o = {};
  readRows_(statSheet_(), SL.N).forEach(function (r) {
    const id = String(r[SL.SID]).trim();
    if (!id) return;
    const t = o[id] || (o[id] = [0, 0, 0, 0, 0]);
    for (let k = 0; k < 5; k++) t[k] += Number(r[SL.S0 + k]) || 0;
  });
  MEMO.__stats = o;
  return o;
}
function statsOf_(id) { return (statTotals_()[id] || [0, 0, 0, 0, 0]).slice(); }

/** 5가지 중 가장 낮은 값으로 정해지는 단계 번호 (0~5) */
function tierIdx_(stats) {
  const low = Math.min.apply(null, stats);
  let t = 0;
  for (let i = 1; i < TIERS.length; i++) if (low >= TIERS[i][2]) t = i;
  return t;
}
function tierOfId_(id) { return tierIdx_(statsOf_(id)); }

/** 상점 화면용: 능력치 · 지금 단계 · 다음 단계까지 */
function statInfo_(id) {
  const stats = statsOf_(id);
  const t = tierIdx_(stats);
  const next = TIERS[t + 1] || null;
  return {
    stats: stats,
    names: STATS.map(function (x) { return x[1]; }),
    tier: t,
    tiers: TIERS.map(function (x) { return { code: x[0], name: x[1], need: x[2] }; }),
    next: next ? { name: next[1], need: next[2], short: stats.map(function (v) { return Math.max(0, next[2] - v); }) } : null,
  };
}

/** 모니터·랭킹에 보이는 이름: 별명 → 없으면 가운데를 가린 이름 (최진우 → 최*우) */
function displayName_(row) {
  const nick = String(row[ST.NICK] || '').trim();
  return nick ? nick.slice(0, 12) : maskName_(String(row[ST.NAME] || '').trim());
}
function maskName_(n) {
  const c = Array.from(n);
  if (c.length <= 1) return n;
  if (c.length === 2) return c[0] + '*';
  return c[0] + '*'.repeat(c.length - 2) + c[c.length - 1];
}

/** '수강생' 탭 수식: 인성~정신력 5칸 + 단계 1칸 */
function statFormulas_(r) {
  const cols = ['G', 'H', 'I', 'J', 'K'];
  return cols.map(function (c) {
    return '=IF($A' + r + '="","",SUMIF(\'' + SHEETS.STAT + '\'!$D:$D,$A' + r + ',\'' + SHEETS.STAT + '\'!$' + c + ':$' + c + '))';
  });
}
function tierFormula_(r) {
  const rg = colLetter_(ST.S0 + 1) + r + ':' + colLetter_(ST.S0 + 5) + r;
  // 높은 단계부터 검사: IF(MIN>=53,"왕관",IF(MIN>=38,"광채",…,"스타터"))
  let f = '';
  for (let i = TIERS.length - 1; i >= 1; i--) f += 'IF(MIN(' + rg + ')>=' + TIERS[i][2] + ',"' + TIERS[i][1] + '",';
  f += '"' + TIERS[0][1] + '"' + ')'.repeat(TIERS.length - 1);
  return '=IF($A' + r + '="","",' + f + ')';
}
function colLetter_(n) {
  let s = '';
  while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
  return s;
}

/** 한 줄(행 번호)에 능력치·단계 수식 넣기 */
function setStatFormulas_(sh, rowNum) {
  sh.getRange(rowNum, ST.S0 + 1, 1, 5).setFormulas([statFormulas_(rowNum)]);
  sh.getRange(rowNum, ST.STAGE + 1).setFormula(tierFormula_(rowNum));
}

// ───────────────────────────── 미션 프리셋 ─────────────────────────────
function missions_() {
  return readRows_(missionSheet_(), MS.N).map(function (r) {
    const name = String(r[MS.NAME] || '').trim();
    if (!name) return null;
    const d = [];
    for (let k = 0; k < 5; k++) d.push(Math.max(-20, Math.min(20, Math.round(Number(r[MS.S0 + k]) || 0))));
    return { name: name, d: d, gem: Math.max(0, Math.min(100, Math.round(Number(r[MS.GEM]) || 0))), on: r[MS.ON] === '' ? true : isTrue_(r[MS.ON]), memo: String(r[MS.MEMO] || '') };
  }).filter(Boolean);
}

function aMissions_(req) {
  staffAuth_(req);
  return { missions: missions_(), stats: STATS.map(function (x) { return x[1]; }), tiers: TIERS.map(function (x) { return { code: x[0], name: x[1], need: x[2] }; }) };
}

// ───────────────────────────── 지급 · 되돌리기 ─────────────────────────────
/**
 * 여러 명에게 한 번에: { sids:[…], mission:'말씀 암송' 또는 d:[5칸], reason, reqId }
 * reqId가 같으면(응답이 끊겨 다시 보냄) 한 번만 기록. 묶음ID = reqId (되돌리기에 씀)
 */
function aStatGive_(req) {
  const me = staffAuth_(req);
  const sids = (Array.isArray(req.sids) ? req.sids : []).map(String).filter(function (x, i, a) { return x && a.indexOf(x) === i; });
  if (!sids.length || sids.length > 80) fail_('BAD_INPUT', { field: '받을 사람 (1~80명)' });
  const rid = /^[\w-]{8,60}$/.test(String(req.reqId || '')) ? String(req.reqId) : '';
  if (!rid) fail_('BAD_REQUEST');
  let d, gem = 0, why;
  if (req.mission) {
    const m = missions_().find(function (x) { return x.name === String(req.mission); });
    if (!m) fail_('NOT_FOUND');
    d = m.d; gem = m.gem; why = m.name;
    if (req.reason) why += ' · ' + String(req.reason).trim().slice(0, 40);
  } else {
    d = (Array.isArray(req.d) ? req.d : []).slice(0, 5).map(function (v) { return Math.round(Number(v) || 0); });
    while (d.length < 5) d.push(0);
    if (d.some(function (v) { return Math.abs(v) > 20; })) fail_('BAD_INPUT', { field: '능력치 (-20 ~ 20)' });
    why = String(req.reason || '').trim().slice(0, 60);
    if (!why) fail_('BAD_INPUT', { field: '사유 (예: 미션 완료)' });
  }
  if (!d.some(function (v) { return v; }) && !gem) fail_('BAD_INPUT', { field: '능력치 (하나 이상)' });
  return withLock_(function () {
    const cache = CacheService.getScriptCache();
    if (cache.get('stat:' + rid)) return { dup: true, batch: rid, n: sids.length };
    const people = sids.map(function (sid) { const st = findStudent_(me, sid); return { id: st.id, name: String(st.row[ST.NAME]).trim(), cls: String(st.row[ST.CLASS] || '').trim() }; });
    const sh = statSheet_(), now = new Date(), day = kstDate_(todayKST_());
    let clamped = 0;
    if (d.some(function (v) { return v; })) {
      // 빼기는 0 아래로 내려가지 않게 사람마다 맞춤 (예: 정신력 1인데 -2 → -1만)
      const lines = people.map(function (p) {
        const cur = statsOf_(p.id);
        const dd = d.map(function (v, k) { return v < 0 ? Math.max(v, -(Number(cur[k]) || 0)) : v; });
        if (dd.some(function (v, k) { return v !== d[k]; })) clamped++;
        return dd.some(function (v) { return v; }) ? [now, day, p.cls, p.id, p.name, safeText_(why)].concat(dd).concat([me.info.id, rid]) : null;
      }).filter(Boolean);
      if (lines.length) sh.getRange(sh.getLastRow() + 1, 1, lines.length, SL.N).setValues(lines);
      forget_(SHEETS.STAT); delete MEMO.__stats;
    }
    if (gem) addGemsMany_(people.map(function (p) { return [p.id, p.name]; }), gem, '미션: ' + why, me.info.id);
    cache.put('stat:' + rid, JSON.stringify({ gem: gem, why: why, ids: people.map(function (p) { return p.id; }) }), 21600);
    statBump_();
    staffLog_(me, '능력치 지급', people.length + '명', '', d.join('/') + (gem ? ' +💎' + gem : ''), why);
    return { batch: rid, n: people.length, d: d, gem: gem, clamped: clamped, tiers: people.map(function (p) { return { id: p.id, tier: tierOfId_(p.id) }; }) };
  });
}

/** 묶음 되돌리기: 같은 묶음ID 줄을 반대 수로 한 번 더 기록 (원래 줄은 남김 · 보너스 보석도 되돌림) */
function aStatUndo_(req) {
  const me = staffAuth_(req);
  const batch = String(req.batch || '');
  if (!/^[\w-]{8,60}$/.test(batch)) fail_('BAD_REQUEST');
  return withLock_(function () {
    const rows = readRows_(statSheet_(), SL.N);
    if (rows.some(function (r) { return String(r[SL.BATCH]) === 'undo-' + batch; })) fail_('ALREADY');
    const mine = rows.filter(function (r) { return String(r[SL.BATCH]) === batch; });
    const info = (function () { try { return JSON.parse(CacheService.getScriptCache().get('stat:' + batch) || 'null'); } catch (e) { return null; } })();
    if (!mine.length && !(info && info.gem)) fail_('NOT_FOUND');
    const sh = statSheet_(), now = new Date(), day = kstDate_(todayKST_());
    if (mine.length) {
      sh.getRange(sh.getLastRow() + 1, 1, mine.length, SL.N).setValues(mine.map(function (r) {
        const neg = [];
        for (let k = 0; k < 5; k++) neg.push(-(Number(r[SL.S0 + k]) || 0));
        return [now, day, r[SL.CLASS], r[SL.SID], r[SL.NAME], safeText_(('되돌림: ' + r[SL.WHY]).slice(0, 70))].concat(neg).concat([me.info.id, 'undo-' + batch]);
      }));
      forget_(SHEETS.STAT); delete MEMO.__stats;
    }
    if (info && info.gem && info.ids && info.ids.length) {
      const names = {};
      mine.forEach(function (r) { names[String(r[SL.SID])] = String(r[SL.NAME]); });
      addGemsMany_(info.ids.map(function (id) { return [id, names[id] || id]; }), -info.gem, '되돌림: 미션: ' + info.why, me.info.id);
    }
    statBump_();
    staffLog_(me, '능력치 되돌림', (mine.length || info.ids.length) + '명', batch, '', '');
    return { n: mine.length || info.ids.length };
  });
}

// ───────────────────────────── 주간 랭킹 ─────────────────────────────
function statBump_() { CacheService.getScriptCache().put('statver', String(Date.now()), 21600); }
function weekStart_(cls) { return cls.start || todayKST_(); }
/** 날짜 → 그 반 몇 주차 (시작일 = 1주차 첫날) */
function weekNo_(cls, dateKey) {
  const a = kstDate_(weekStart_(cls)).getTime(), b = kstDate_(dateKey).getTime();
  return Math.floor((b - a) / (7 * 86400000)) + 1;
}

/**
 * 랭킹 6장: 인성·신성·지성·성실성·정신력·종합. week 0 = 전체 누적, 그 외 = 그 주에 얻은 양.
 * 같은 점수는 같은 등수 (2명까지 이름 같이, 3명 이상은 'OOO 외 N명'). 1등 첫 사람은 캐릭터 모습도.
 */
function rankData_(cls, week) {
  const cache = CacheService.getScriptCache();
  const key = 'rank:' + cls.id + ':' + week + ':' + (cache.get('statver') || '0') + ':' + todayKST_();
  const hit = cache.get(key);
  if (hit) { try { return JSON.parse(hit); } catch (e) { /* 다시 계산 */ } }
  const rows = {};
  classStudents_(cls.id).filter(function (r) { return String(r[ST.STATUS]).trim() === '활성'; })
    .forEach(function (r) { rows[String(r[ST.ID]).trim()] = r; });
  // 같은 반에 같은 별명(표시 이름)이 둘 이상이면 '하늘빛(김*)'처럼 성을 붙여 구분
  const dup = {};
  Object.keys(rows).forEach(function (id) { const n = displayName_(rows[id]); dup[n] = (dup[n] || 0) + 1; });
  const nameOf = function (id) {
    const n = displayName_(rows[id]);
    return dup[n] > 1 ? n + '(' + String(rows[id][ST.NAME] || '').trim().charAt(0) + '*)' : n;
  };
  const sum = {};
  readRows_(statSheet_(), SL.N).forEach(function (r) {
    const id = String(r[SL.SID]).trim();
    if (!rows[id]) return;
    if (week && weekNo_(cls, dateKey_(r[SL.DATE])) !== week) return;
    const t = sum[id] || (sum[id] = [0, 0, 0, 0, 0]);
    for (let k = 0; k < 5; k++) t[k] += Number(r[SL.S0 + k]) || 0;
  });
  const cards = STATS.map(function (x) { return x[1]; }).concat(['종합']).map(function (label, k) {
    const list = Object.keys(sum).map(function (id) {
      const v = k < 5 ? sum[id][k] : sum[id].reduce(function (a, b) { return a + b; }, 0);
      return { id: id, v: v };
    }).filter(function (x) { return x.v > 0; }).sort(function (a, b) { return b.v - a.v || (nameOf(a.id) < nameOf(b.id) ? -1 : 1); });
    const top = [];
    list.forEach(function (x) {
      const g = top.find(function (t) { return t.v === x.v; });
      if (g) g.ids.push(x.id); else if (top.length < 3) top.push({ v: x.v, ids: [x.id] });
    });
    return {
      label: label,
      top: top.map(function (g, i) {
        const names = g.ids.map(nameOf);
        const o = { rank: i + 1, score: g.v, names: names.length <= 2 ? names : [names[0] + ' 외 ' + (names.length - 1) + '명'], n: names.length };
        if (i === 0) o.look = lookOf_(rows[g.ids[0]]);
        return o;
      }),
    };
  });
  const now = weekNo_(cls, todayKST_());
  const out = { cls: { id: cls.id, name: cls.name }, week: week, nowWeek: Math.max(1, now), cards: cards };
  try { cache.put(key, JSON.stringify(out), 21600); } catch (e) { /* 너무 크면 캐시 안 함 */ }
  return out;
}

/** 모니터 '랭킹 전용 화면'용 (모니터 기기 계정도 가능): week 'now' = 이번 주, 0 = 전체 누적 */
function sRank_(req) {
  const me = staffAuth_(req, true);
  const cls = pickClass_(me, req.classId);
  const week = req.week === 'now' ? Math.max(1, weekNo_(cls, todayKST_())) : Math.max(0, Math.min(60, Math.round(Number(req.week) || 0)));
  return { rank: rankData_(cls, week), now: Date.now() };
}

function aRank_(req) {
  const me = staffAuth_(req);
  const cls = pickClass_(me, req.classId);
  const week = Math.max(0, Math.min(60, Math.round(Number(req.week) || 0)));
  return { rank: rankData_(cls, week) };
}
