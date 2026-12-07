/**
 * PROJECT ME · NOWON — 시트 디자인 (한눈에 보이고 구분이 쉽게)
 *
 * setupSheets()의 마지막 단계로 실행됩니다. 데이터·수식은 건드리지 않고 보이는 모양만 바꿉니다.
 *   · 탭 색 4묶음: 노랑 = 매일 쓰는 탭 / 보라 = 화면에 나오는 것 / 파랑 = 수업 설정 / 회색 = 시스템 기록
 *   · 제목 줄: 묶음 색 + 굵게. 짙은 회색 제목 = 자동 칸(손대지 않기)
 *   · 줄 번갈아 색칠, 날짜 형식, 상황별 자동 색칠(오늘 출석·잠김·중지·판매 안 함·꺼진 대사 등)
 */

const DZ = {
  INK: '#2B2620', WHITE: '#FFFFFF',
  GROUP: {   // [제목·탭 색, 줄 번갈아 색, 제목 글자색]
    daily: ['#FFC21A', '#FFF9E6', '#2B2620'],
    screen: ['#8E5BD8', '#F6F1FD', '#FFFFFF'],
    class: ['#2F80D1', '#EEF5FC', '#FFFFFF'],
    system: ['#8A8378', '#F6F5F2', '#FFFFFF'],
  },
  TAB: { daily: '#FFC21A', screen: '#8E5BD8', class: '#2F80D1', system: '#9A948A', guide: '#2B2620' },
  AUTO_HEAD: '#5E574E', AUTO_CELL: '#F1EEE8', AUTO_TEXT: '#6B6258',
  GREEN_BG: '#E3F4E8', RED_BG: '#FDE7E4', RED: '#C5221F', GREEN: '#1E8E3E', GREY: '#9E9E9E',
};

// 탭별 디자인 (열 번호는 0부터). 다른 파일의 SHEETS를 쓰므로 함수로 (파일 순서와 무관하게)
function dzTabs_() { return [
  { n: SHEETS.STUDENT, g: 'daily', nc: 30, auto: [0, 5, 6, 7, 8, 19, 20, 21, 25, 26, 27, 28, 29],
    heads: { '#FFC21A': [1, 2, 3, 4, 24], '#B79BEA': [9, 10, 11, 22], '#DCCDF6': [12, 13, 14, 15, 23], '#BFD9F2': [16, 17, 18], '#9ED9A8': [8, 25, 26, 27, 28, 29] },
    center: [0, 2, 3, 4, 5, 6, 8, 16, 17, 19, 20, 22, 25, 26, 27, 28, 29], dates: { 7: 'm/d (ddd) hh:mm', 21: 'm/d (ddd) hh:mm' }, sections: [5, 8, 12, 16, 19, 22, 24, 25] },
  { n: SHEETS.STAT, g: 'daily', nc: 13, auto: [12], w: [132, 104, 56, 64, 84, 200, 48, 48, 48, 56, 56, 100, 150], center: [1, 2, 3, 6, 7, 8, 9, 10], dates: { 0: 'm/d (ddd) hh:mm', 1: 'yyyy-mm-dd (ddd)' }, nums: { 6: '+0;-0;0', 7: '+0;-0;0', 8: '+0;-0;0', 9: '+0;-0;0', 10: '+0;-0;0' } },
  { n: SHEETS.MISSION, g: 'screen', nc: 9, auto: [], w: [200, 52, 52, 52, 56, 56, 80, 52, 260], center: [1, 2, 3, 4, 5, 6, 7] },
  { n: SHEETS.ATTEND, g: 'daily', nc: 8, auto: [], w: [132, 104, 64, 84, 56, 52, 56, 140], center: [1, 2, 4, 5, 6], dates: { 0: 'm/d (ddd) hh:mm', 1: 'yyyy-mm-dd (ddd)' } },
  { n: SHEETS.GEM, g: 'daily', nc: 7, auto: [], w: [132, 104, 64, 84, 64, 320, 110], center: [1, 2, 4], dates: { 0: 'm/d (ddd) hh:mm', 1: 'yyyy-mm-dd (ddd)' }, nums: { 4: '+0;-0;0' } },
  { n: SHEETS.SHOP, g: 'screen', nc: 6, auto: [0, 1, 2], center: [0, 1, 3, 4] },
  { n: SHEETS.TALK, g: 'screen', nc: 8, auto: [], center: [0, 1, 5, 6], wrap: [4] },
  { n: SHEETS.CREW, g: 'screen', nc: 6, auto: [5], w: [50, 70, 130, 110, 110, 180], center: [0, 1] },
  { n: SHEETS.CLASS, g: 'class', nc: 11, auto: [], w: [56, 90, 90, 104, 104, 80, 50, 64, 64, 220, 80], center: [0, 5, 6, 7, 8, 10], dates: { 3: 'yyyy-mm-dd (ddd)', 4: 'yyyy-mm-dd (ddd)' }, hide: [[2, 1]] },
  { n: SHEETS.THEME, g: 'class', nc: 5, auto: [], w: [132, 100, 220, 380, 80], center: [1, 4] },
  { n: SHEETS.SETTING, g: 'class', nc: 3, auto: [0], w: [140, 220, 560], center: [], edit: 1 },
  { n: SHEETS.STAFF, g: 'system', nc: 12, auto: [5, 6, 7, 8, 9, 10, 11], heads: { '#9A948A': [0, 1, 2, 3, 4] },
    w: [90, 80, 60, 100, 60, 120, 90, 140, 128, 64, 128, 128], center: [2, 4, 9], dates: { 8: 'm/d hh:mm', 10: 'm/d hh:mm', 11: 'm/d (ddd) hh:mm' }, hide: [[5, 3]] },
  { n: SHEETS.CHANGE, g: 'system', nc: 6, auto: [], w: [140, 120, 90, 170, 220, 340], center: [], dates: { 0: 'yyyy-mm-dd hh:mm' } },
  { n: SHEETS.ACCESS, g: 'system', nc: 5, auto: [], w: [140, 104, 80, 220, 90], center: [1, 2, 4], dates: { 0: 'yyyy-mm-dd hh:mm', 1: 'yyyy-mm-dd (ddd)' } },
]; }

function designSheets_() {
  const ss = ss_();
  let n = 0;
  dzTabs_().forEach(function (t) {
    const sh = ss.getSheetByName(t.n);
    if (!sh) return;
    designTab_(sh, t);
    sh.setConditionalFormatRules(dzRules_(sh, t.n));
    n++;
  });
  designDashboard_(ss);
  return '· 디자인: ' + n + '개 탭 색·제목·줄 색·자동 색칠 정리';
}

function designTab_(sh, t) {
  const g = DZ.GROUP[t.g];
  const rows = Math.max(sh.getMaxRows() - 1, 1);
  if (sh.getMaxColumns() < t.nc) return;
  sh.setTabColor(DZ.TAB[t.g]);
  sh.setFrozenRows(1);
  sh.getRange(2, 1, rows, t.nc).setVerticalAlignment('middle').setFontSize(10);
  // 제목 줄
  sh.getRange(1, 1, 1, t.nc).setBackground(g[0]).setFontColor(g[2]).setFontWeight('bold').setFontSize(10)
    .setHorizontalAlignment('center').setVerticalAlignment('middle').setWrap(true)
    .setBorder(null, null, true, null, null, null, DZ.INK, SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
  Object.keys(t.heads || {}).forEach(function (color) {
    const dark = color === '#9A948A';
    t.heads[color].forEach(function (c) { sh.getRange(1, c + 1).setBackground(color).setFontColor(dark ? DZ.WHITE : DZ.INK); });
  });
  t.auto.forEach(function (c) {
    sh.getRange(1, c + 1).setBackground(DZ.AUTO_HEAD).setFontColor(DZ.WHITE);
    sh.getRange(2, c + 1, rows, 1).setBackground(DZ.AUTO_CELL).setFontColor(DZ.AUTO_TEXT);
  });
  sh.setRowHeight(1, 38);
  sh.setRowHeights(2, rows, 26);
  (t.sections || []).forEach(function (c) {
    sh.getRange(1, c + 1, rows + 1, 1).setBorder(null, true, null, null, null, null, '#8A8378', SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
  });
  t.center.forEach(function (c) { sh.getRange(2, c + 1, rows, 1).setHorizontalAlignment('center'); });
  Object.keys(t.dates || {}).forEach(function (c) { sh.getRange(2, Number(c) + 1, rows, 1).setNumberFormat(t.dates[c]); });
  Object.keys(t.nums || {}).forEach(function (c) { sh.getRange(2, Number(c) + 1, rows, 1).setNumberFormat(t.nums[c]); });
  (t.wrap || []).forEach(function (c) { sh.getRange(2, c + 1, rows, 1).setWrap(true); });
  if (t.edit != null) sh.getRange(2, t.edit + 1, rows, 1).setBackground('#FFF4CC').setFontWeight('bold').setFontColor(DZ.INK);
  (t.w || []).forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  (t.hide || []).forEach(function (h) { sh.hideColumns(h[0] + 1, h[1]); });
  // 줄 번갈아 색칠 (제목 줄 제외)
  sh.getBandings().forEach(function (b) { b.remove(); });
  sh.getRange(2, 1, rows, t.nc).applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, false, false)
    .setFirstRowColor(DZ.WHITE).setSecondRowColor(g[1]);
}

/** 탭별 자동 색칠 규칙 (시트에 있던 규칙은 이걸로 바꿈) */
function dzRules_(sh, name) {
  const R = [];
  const rg = function (c0, ncol) { return sh.getRange(2, c0 + 1, Math.max(sh.getMaxRows() - 1, 1), ncol); };
  const f = function (range, formula) { return SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied(formula).setRanges([range]); };
  if (name === SHEETS.STUDENT) {
    R.push(f(rg(0, 1), '=AND($A2<>"",COUNTIF($A$2:$A,$A2)>1)').setBackground(DZ.RED_BG).setFontColor(DZ.RED).setBold(true).build());
    R.push(f(rg(0, 22), '=$E2="중지"').setFontColor(DZ.GREY).setStrikethrough(true).build());
    R.push(f(rg(1, 1), '=AND($H2<>"",INT($H2)=TODAY())').setBackground('#C8EBD2').setFontColor('#14532D').setBold(true).build());
    R.push(f(rg(0, 22), '=AND($V2<>"",$V2>NOW())').setBackground(DZ.RED_BG).setFontColor(DZ.RED).setBold(true).build());
    R.push(SpreadsheetApp.newConditionalFormatRule().setRanges([rg(5, 1)])
      .setGradientMinpointWithValue('#FFFFFF', SpreadsheetApp.InterpolationType.NUMBER, '0')
      .setGradientMaxpointWithValue('#FFC21A', SpreadsheetApp.InterpolationType.NUMBER, '150').build());
  } else if (name === SHEETS.ATTEND) {
    R.push(f(rg(5, 1), '=AND($B2=TODAY(),$F2=1)').setBackground('#FFD54A').setBold(true).build());
    R.push(f(rg(5, 1), '=AND($B2=TODAY(),$F2=2)').setBackground('#DDE3EA').setBold(true).build());
    R.push(f(rg(5, 1), '=AND($B2=TODAY(),$F2=3)').setBackground('#F2C9A0').setBold(true).build());
    R.push(f(rg(0, 8), '=$B2=TODAY()').setBackground(DZ.GREEN_BG).build());
  } else if (name === SHEETS.GEM) {
    R.push(f(rg(4, 1), '=$E2>0').setFontColor(DZ.GREEN).setBold(true).build());
    R.push(f(rg(4, 1), '=$E2<0').setFontColor(DZ.RED).setBold(true).build());
    R.push(f(rg(0, 7), '=$B2=TODAY()').setBackground(DZ.GREEN_BG).build());
  } else if (name === SHEETS.SHOP) {
    R.push(f(rg(0, 6), '=AND($B2<>"",$E2=FALSE)').setFontColor(DZ.GREY).setStrikethrough(true).build());
    [['모자 색', '#FFE9A8'], ['표정', '#D6E6FA'], ['손 소품', '#F8D9D2'], ['단계', '#D5EFDC'], ['포즈', '#FAD6EC']].forEach(function (k) {
      R.push(f(rg(0, 1), '=$A2="' + k[0] + '"').setBackground(k[1]).setFontColor(DZ.INK).setBold(true).build());
    });
  } else if (name === SHEETS.TALK) {
    R.push(f(rg(0, 8), '=AND($E2<>"",$A2=FALSE)').setFontColor(DZ.GREY).setStrikethrough(true).build());
    [['수강생', '#FFE9A8'], ['강사님', '#D6E6FA'], ['전도사님', '#D5EFDC']].forEach(function (k) {
      R.push(f(rg(1, 1), '=$B2="' + k[0] + '"').setBackground(k[1]).setFontColor(DZ.INK).setBold(true).build());
    });
  } else if (name === SHEETS.CREW) {
    R.push(f(rg(0, 6), '=AND($B2<>"",$A2=FALSE)').setFontColor(DZ.GREY).setStrikethrough(true).build());
  } else if (name === SHEETS.CLASS) {
    R.push(f(rg(0, 11), '=AND($E2<>"",$E2<TODAY())').setFontColor(DZ.GREY).build());
  } else if (name === SHEETS.THEME) {
    R.push(f(rg(0, 5), '=AND($A2<>"",$A2>TODAY())').setFontColor('#2F80D1').build());
    R.push(f(rg(0, 5), '=AND($A2<>"",$A2=MAXIFS($A$2:$A,$A$2:$A,"<="&TODAY()))').setBackground(DZ.GREEN_BG).setBold(true).build());
  } else if (name === SHEETS.STAFF) {
    R.push(f(rg(0, 12), '=$E2="중지"').setFontColor(DZ.GREY).setStrikethrough(true).build());
  }
  return R;
}

/** 대시보드: 큰 제목, 요약 띠, 표 머리, 14일 출석 막대그래프 */
function designDashboard_(ss) {
  const sh = ss.getSheetByName('대시보드');
  if (!sh) return;
  sh.setTabColor(DZ.TAB.guide);
  sh.setHiddenGridlines(true);
  sh.getRange('A1').setFontSize(20).setFontWeight('bold').setFontColor(DZ.INK);
  sh.getRange('A2').setFontSize(10).setFontColor(DZ.AUTO_TEXT);
  sh.getRange('A3:F3').setBackground('#FFC21A').setFontWeight('bold').setFontSize(12).setFontColor(DZ.INK).setVerticalAlignment('middle');
  sh.setRowHeight(3, 34);
  sh.getRange('A5:C5').setBackground(DZ.INK).setFontColor(DZ.WHITE).setFontWeight('bold').setHorizontalAlignment('center');
  sh.getRange('E5:F5').setBackground(DZ.INK).setFontColor(DZ.WHITE).setFontWeight('bold').setHorizontalAlignment('center');
  sh.getRange('B6:C30').setHorizontalAlignment('center');
  sh.getRange('E6:F19').setHorizontalAlignment('center');
  sh.getRange('E6:E19').setNumberFormat('m/d (ddd)');
  [140, 90, 100, 24, 110, 90].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  if (!sh.getCharts().length) {
    const chart = sh.newChart().asColumnChart().addRange(sh.getRange('E5:F19'))
      .setPosition(5, 8, 0, 0).setOption('title', '최근 14일 출석 인원').setOption('legend', { position: 'none' })
      .setOption('colors', ['#FFC21A']).setOption('hAxis', { direction: -1 }).setOption('width', 520).setOption('height', 300).build();
    sh.insertChart(chart);
  }
}
