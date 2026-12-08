/* PROJECT ME — 5대 능력치 · 단계(원석~왕관) · 주간 랭킹 보드 (모니터 · 관리자 · 입구가 함께 씀)
 *
 * · 서버(Stat.gs)와 같은 규칙: 단계 = 5가지 능력치 중 가장 낮은 값이 기준치 이상 (3·11·23·38·53)
 * · board(data)는 랭킹 6장(인성·신성·지성·성실성·정신력·종합) HTML을 돌려줌. 크기는 .rank-wrap 너비 기준(cqw)
 * · 미리보기(?mock)용 계산도 여기 (rankOf · weekNo)
 */
(function (global) {
  'use strict';

  var STATS = ['인성', '신성', '지성', '성실성', '정신력'];
  var TIERS = [['lv0', '스타터', 0], ['lv1', '원석', 3], ['lv2', '연마', 11], ['lv3', '세공', 23], ['lv4', '광채', 38], ['lv5', '왕관', 53]];
  // 미리보기용 미션 (실제는 시트 '미션목록' 탭)
  var MISSIONS = [
    { name: '말씀 암송', d: [0, 2, 1, 0, 0], gem: 0, on: true },
    { name: '친구 돕기', d: [2, 0, 0, 0, 1], gem: 0, on: true },
    { name: 'QT 일주일 완주', d: [0, 1, 0, 2, 1], gem: 5, on: true },
    { name: '독서 미션', d: [0, 0, 2, 1, 0], gem: 0, on: true },
    { name: '봉사 활동', d: [2, 0, 0, 1, 1], gem: 0, on: true }
  ];

  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function tierIdx(s) {
    var low = Math.min.apply(null, s || [0]), t = 0;
    for (var i = 1; i < TIERS.length; i++) if (low >= TIERS[i][2]) t = i;
    return t;
  }
  function tierName(i) { return (TIERS[i] || TIERS[0])[1]; }
  function mask(n) {
    var c = Array.from(String(n || ''));
    if (c.length <= 1) return c.join('');
    if (c.length === 2) return c[0] + '*';
    return c[0] + new Array(c.length - 1).join('*') + c[c.length - 1];
  }
  function display(st) { return String(st.nick || '').trim() || mask(st.name); }
  function dayMs(key) { return new Date(key + 'T00:00:00Z').getTime(); }
  function weekNo(start, key) { return Math.floor((dayMs(key) - dayMs(start)) / (7 * 86400e3)) + 1; }
  /** log: [{ id, date, d:[5] }] → { id: [5] } */
  function totals(log) {
    var o = {};
    (log || []).forEach(function (r) {
      var t = o[r.id] || (o[r.id] = [0, 0, 0, 0, 0]);
      for (var k = 0; k < 5; k++) t[k] += Number(r.d[k]) || 0;
    });
    return o;
  }
  /** 다음 단계까지 (상점·관리자 화면) */
  function info(stats) {
    var t = tierIdx(stats), nx = TIERS[t + 1];
    return {
      stats: stats, names: STATS, tier: t, tiers: TIERS.map(function (x) { return { code: x[0], name: x[1], need: x[2] }; }),
      next: nx ? { name: nx[1], need: nx[2], short: stats.map(function (v) { return Math.max(0, nx[2] - v); }) } : null
    };
  }
  /** 미리보기 랭킹 (서버 rankData_와 같은 규칙) */
  function rankOf(students, log, start, week, cls) {
    var rows = {};
    students.forEach(function (s) { rows[s.id] = s; });
    var dup = {};
    Object.keys(rows).forEach(function (id) { var n = display(rows[id]); dup[n] = (dup[n] || 0) + 1; });
    function nameOf(id) { var n = display(rows[id]); return dup[n] > 1 ? n + '(' + String(rows[id].name || '').charAt(0) + '*)' : n; }
    var sum = {};
    (log || []).forEach(function (r) {
      if (!rows[r.id]) return;
      if (week && weekNo(start, r.date) !== week) return;
      var t = sum[r.id] || (sum[r.id] = [0, 0, 0, 0, 0]);
      for (var k = 0; k < 5; k++) t[k] += Number(r.d[k]) || 0;
    });
    var cards = STATS.concat(['종합']).map(function (label, k) {
      var list = Object.keys(sum).map(function (id) {
        return { id: id, v: k < 5 ? sum[id][k] : sum[id].reduce(function (a, b) { return a + b; }, 0) };
      }).filter(function (x) { return x.v > 0; }).sort(function (a, b) { return b.v - a.v || (nameOf(a.id) < nameOf(b.id) ? -1 : 1); });
      var top = [];
      list.forEach(function (x) {
        var g = top.filter(function (t) { return t.v === x.v; })[0];
        if (g) g.ids.push(x.id); else if (top.length < 3) top.push({ v: x.v, ids: [x.id] });
      });
      return {
        label: label,
        top: top.map(function (g, i) {
          var names = g.ids.map(nameOf);
          var o = { rank: i + 1, score: g.v, names: names.length <= 2 ? names : [names[0] + ' 외 ' + (names.length - 1) + '명'], n: names.length };
          if (i === 0) o.look = rows[g.ids[0]].look;
          return o;
        })
      };
    });
    var today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
    return { cls: cls || { id: 'C01', name: '월수반' }, week: week, nowWeek: Math.max(1, weekNo(start, today)), cards: cards };
  }

  // ───────────────────────── 시상식 보드 ─────────────────────────
  var ICON = { '인성': 'insung', '신성': 'sinsung', '지성': 'jisung', '성실성': 'sungsil', '정신력': 'jungsin', '종합': 'total' };
  /** 5대 능력치·종합 아이콘 (img/ui/stat_*.webp) */
  function statIcon(label, cls) { return ICON[label] ? '<img class="' + (cls || 'rk-ico') + '" alt="" src="' + (global.PM_IMG_BASE || 'img/') + 'ui/stat_' + ICON[label] + '.webp">' : ''; }
  var CARD_TITLE = { '인성': '인성이 가장 자란 친구', '신성': '신성이 가장 자란 친구', '지성': '지성이 가장 자란 친구', '성실성': '가장 성실했던 친구', '정신력': '정신력이 가장 자란 친구', '종합': '종합 MVP' };
  function weekLabel(d) { return d.week ? d.week + '주차 랭킹' : '전체 누적 랭킹'; }
  function board(d, opts) {
    opts = opts || {};
    var A = global.PMAvatar;
    var cards = (d.cards || []).map(function (c, ci) {
      var rows = [0, 1, 2].map(function (i) {
        var t = c.top[i];
        var medal = '<i class="rk-medal rk-m' + (i + 1) + '">' + (i + 1) + '</i>';
        if (!t) return '<div class="rk-row rk-r' + (i + 1) + ' rk-empty">' + medal + '<span class="rk-bar"><b>—</b></span></div>';
        if (t.rank !== i + 1) return '';
        var face = '';
        if (i === 0 && t.look && A) face = '<span class="rk-av">' + A.svg({ look: t.look }, { pose: 'happy', res: 256 }) + '</span>';
        return '<div class="rk-row rk-r' + (i + 1) + '">' + medal + face + '<span class="rk-bar"><b>' + esc(t.names.join(' · ')) + '</b><em>+' + t.score + 'P</em></span></div>';
      }).join('');
      var any = c.top.length;
      return '<section class="rk-card' + (c.label === '종합' ? ' rk-mvp' : '') + '" style="--i:' + ci + '">' +
        '<h3>' + statIcon(c.label) + '<span>' + esc(c.label) + '</span><small>' + esc(CARD_TITLE[c.label] || '') + '</small></h3>' +
        (any ? rows : '<p class="rk-none">아직 기록이 없어요</p>') + '</section>';
    }).join('');
    return '<div class="rank-board' + (opts.small ? ' small' : '') + '">' +
      '<header class="rk-head"><h2>RANKING</h2><p><b>' + esc((d.cls && d.cls.name) || '') + '</b> · ' + esc(weekLabel(d)) + '</p></header>' +
      '<div class="rk-grid">' + cards + '</div>' +
      '<p class="rk-foot">이번 주에 가장 많이 자란 친구들이에요 · 이름은 별명으로 나와요</p></div>';
  }

  global.PMRank = { STATS: STATS, TIERS: TIERS, MISSIONS: MISSIONS, tierIdx: tierIdx, tierName: tierName, mask: mask, display: display, weekNo: weekNo, totals: totals, info: info, rankOf: rankOf, board: board, weekLabel: weekLabel, statIcon: statIcon };
})(window);
