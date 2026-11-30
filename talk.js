/* PROJECT ME — 대사 고르기 (수강생 · 강사님 · 전도사님)
 *
 * 대사는 구글 시트 '대사' 탭에서 관리합니다. (켜기 · 누가 · 언제 · 조건 · 대사 · 끝동작 · 가중치)
 * 모니터는 서버에서 대사 목록을 받아 setRows()로 넣고, 받기 전·시트가 없을 때는 talk-data.js 기본 대사를 씁니다.
 *
 * 조건 (쉼표로 여러 개 = 모두 맞아야 함, 빈칸 = 누구나)
 *   혼잣말: ENFP 같은 표정 · 기본표정 · 소품1~9 · 소품있음 · 소품없음 · 스타터 · Lv1~3 · E/I/S/N/T/F/J/P(표정 글자) · 1등 · 왕관(1~3등)
 *   두명대화: A:조건 · B:조건 (A = 먼저 말 거는 사람, B = 상대) · 같은모자 · 같은표정 · B:모자다름 · B:단계높음
 *   공통: 테마:보석 공방 · 아침(12시 전) · 오후 · 저녁(17시부터)
 * 대사 안 자리표시: {A} {B} {이름} {모자색} {B단계} {강사}
 * 두명대화 대사 형식: "A: 안녕! / B: 반가워!"     단체구호 형식: "구호 → 대답1 / 대답2 / 대답3"
 * 끝동작: 하이파이브 · 하트 · 반짝 · 깔깔 · 춤 · 보석 · 꾸벅
 */
(function (global) {
  'use strict';

  var A = global.PMAvatar;
  var FX = { '하이파이브': 'highfive', '하트': 'heart', '반짝': 'spark', '깔깔': 'laugh', '춤': 'dance', '보석': 'gem', '꾸벅': 'bow' };
  var MB_POS = { E: 0, I: 0, S: 1, N: 1, T: 2, F: 2, J: 3, P: 3 };
  var BOOK = {};          // '누가|언제' → [{cond:[...], text, fx, w}]
  var fromSheet = false;  // 시트에서 받은 대사를 쓰는 중이면 true (없는 상황은 조용히)

  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function short(name) { name = String(name || ''); return name.length === 3 ? name.slice(1) : name; }

  /** 줄 목록 넣기: [[누가, 언제, 조건, 대사, 끝동작, 가중치], …] 또는 [{who, when, cond, text, fx, w}] */
  function setRows(rows, sheet) {
    var book = {};
    (rows || []).forEach(function (r) {
      var o = Array.isArray(r) ? { who: r[0], when: r[1], cond: r[2], text: r[3], fx: r[4], w: r[5] } : r;
      var text = String(o.text || '').trim();
      if (!text) return;
      var key = String(o.who || '').trim() + '|' + String(o.when || '').trim();
      (book[key] = book[key] || []).push({
        cond: String(o.cond || '').split(/[,，]/).map(function (t) { return t.trim(); }).filter(Boolean),
        text: text, fx: FX[String(o.fx || '').trim()] || String(o.fx || '').trim(), w: Math.max(0.1, Number(o.w) || 1)
      });
    });
    BOOK = book;
    fromSheet = !!sheet;
  }
  setRows(global.PM_TALK_DEFAULT || []);

  function rowsOf(who, when) { return BOOK[who + '|' + when] || []; }

  // ───────── 조건 ─────────
  function stageOf(x) { return Number(x && x.stage) || 0; }
  function one(tok, X, Y, ctx) {
    X = X || {};
    if (/^[EISNTFJP]$/.test(tok)) return String(X.mbti || '').charAt(MB_POS[tok]) === tok;
    if (/^[EI][SN][TF][JP]$/.test(tok)) return X.mbti === tok;
    if (tok === '기본표정') return !X.mbti;
    var m = /^소품([1-9])$/.exec(tok);
    if (m) return String(X.enn || '').charAt(0) === m[1];
    if (tok === '소품있음') return !!X.enn;
    if (tok === '소품없음') return !X.enn;
    if (tok === '스타터' || tok === 'Lv0') return stageOf(X) === 0;
    m = /^Lv([1-3])$/i.exec(tok);
    if (m) return stageOf(X) === Number(m[1]);
    if (tok === '1등') return X.order === 1;
    if (tok === '왕관') return X.order >= 1 && X.order <= 3;
    if (tok === '모자다름') return !!X.month && !!Y && X.month !== Y.month;
    if (tok === '단계높음') return !!Y && stageOf(X) > stageOf(Y);
    return false;
  }
  function ok(cond, a, b, ctx) {
    ctx = ctx || {};
    for (var i = 0; i < cond.length; i++) {
      var t = cond[i], m;
      var hit;
      if (t === '같은모자') hit = !!(a && b && a.month && a.month === b.month);
      else if (t === '같은표정') hit = !!(a && b && a.mbti && a.mbti === b.mbti);
      else if ((m = /^테마[:：]\s*(.+)$/.exec(t))) hit = ctx.theme === m[1].trim();
      else if (t === '아침') hit = ctx.hour < 12;
      else if (t === '오후') hit = ctx.hour >= 12 && ctx.hour < 17;
      else if (t === '저녁') hit = ctx.hour >= 17;
      else if ((m = /^([AB])[:：]\s*(.+)$/i.exec(t))) hit = m[1].toUpperCase() === 'A' ? one(m[2].trim(), a, b, ctx) : one(m[2].trim(), b, a, ctx);
      else hit = one(t, a, b, ctx);
      if (!hit) return false;
    }
    return true;
  }
  function choose(list) {
    if (!list.length) return null;
    var total = 0;
    list.forEach(function (r) { total += r.w; });
    var x = Math.random() * total;
    for (var i = 0; i < list.length; i++) { x -= list[i].w; if (x <= 0) return list[i]; }
    return list[list.length - 1];
  }
  // {강사} = 교실 가운데 선 분의 화면 이름 (시트 '강사진' 탭)
  var CREW = { '강사': '강사님' };
  function setCrew(main) { CREW['강사'] = main || '강사님'; }
  function fill(text, v) {
    return String(text).replace(/\{([^}]+)\}/g, function (k, name) { return v[name] != null ? v[name] : CREW[name] != null ? CREW[name] : k; });
  }
  function vars(a, b) {
    return {
      A: short(a && a.name), B: short(b && b.name), '이름': short(a && a.name),
      '모자색': A && a ? A.colorName(((a.look || {}).color) || '') : '', 'B단계': ['스타터', 'Lv1', 'Lv2', 'Lv3'][stageOf(b)]
    };
  }

  /** 한 줄 대사. 없으면 '' */
  function say(who, when, a, ctx) {
    var r = choose(rowsOf(who, when).filter(function (x) { return ok(x.cond, a, null, ctx); }));
    return r ? fill(r.text, vars(a || {}, null)) : '';
  }

  /** 두 명 대화 → { lines: [[0|1, 대사]], fx } 또는 null */
  function pair(a, b, ctx) {
    var r = choose(rowsOf('수강생', '두명대화').filter(function (x) { return ok(x.cond, a, b, ctx); }));
    if (!r) return null;
    var v = vars(a, b);
    var turn = 0;
    var lines = r.text.split(/\s+\/\s+/).map(function (part) {
      var m = /^\s*([AB])\s*[:：]\s*(.*)$/i.exec(part);
      var who = m ? (m[1].toUpperCase() === 'A' ? 0 : 1) : turn;
      turn = 1 - who;
      return [who, fill(m ? m[2] : part, v)];
    }).filter(function (l) { return l[1]; });
    return lines.length ? { lines: lines, fx: r.fx || 'highfive' } : null;
  }

  /** 단체 구호 → { call, chorus[] } 또는 null */
  function group() {
    var r = choose(rowsOf('수강생', '단체구호'));
    if (!r) return null;
    var p = r.text.split(/\s*(?:→|->)\s*/);
    var chorus = (p[1] || '').split(/\s+\/\s+/).filter(Boolean);
    return { call: p[0], chorus: chorus.length ? chorus : [p[0]] };
  }

  global.PMTalk = {
    setRows: setRows, setCrew: setCrew, pair: pair, group: group, say: say, short: short, pick: pick,
    usingSheet: function () { return fromSheet; },
    count: function () { var n = 0; Object.keys(BOOK).forEach(function (k) { n += BOOK[k].length; }); return n; },
    line: function (av, ctx) { return say('수강생', '혼잣말', av, ctx); },
    soon: function () { return say('수강생', '수업전'); },
    rush: function () { return say('수강생', '교실로'); },
    back: function () { return say('수강생', '수업끝'); },
    cls: function () { return say('수강생', '수업중'); },
    hand: function () { return say('수강생', '손들기'); },
    late: function () { return say('수강생', '지각'); },
    dressed: function () { return say('수강생', '꾸민뒤'); },
    zone: function (name, av) { return say('수강생', '구역:' + name, av); },
    lecture: function () { return say('강사님', '강의'); },
    reply: function (av) { return say('강사님', '대답', av); },
    welcome: function (av) { return say('강사님', '환영', av); },
    start: function () { return say('강사님', '수업시작'); },
    end: function () { return say('강사님', '수업끝'); },
    amen: function () { return say('전도사님', '맞장구'); }
  };
})(window);
