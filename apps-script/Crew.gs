/**
 * PROJECT ME · NOWON — 모니터 교실의 강사진 (구글 시트 '강사진' 탭)
 *
 * 켜기 | 자리 | 그림 | 이름 | 호칭 | 화면 이름(자동) | 메모
 * · 자리: 가운데 · 왼쪽 · 오른쪽. 가운데 사람이 '강사님' 대사를, 양옆이 '전도사님' 대사를 말합니다.
 * · 그림: 강사님 그림 · 전도사님 그림 1 · 전도사님 그림 2 (그림은 이 3가지)
 * · 화면 이름 = 이름 + 호칭 (예: 홍길동 + 목사님 → "홍길동 목사님", 이름이 비면 "강사님")
 * · 켜기 체크를 끄면 그 사람은 교실에 나오지 않습니다. 1분 안에 모니터에 반영.
 * · '강사' 탭(관리자 로그인 계정)과는 다른 탭입니다.
 */
const CR = { ON: 0, SPOT: 1, PIC: 2, NAME: 3, TITLE: 4, SHOW: 5, NOTE: 6, N: 7 };
const CREW_SPOT = { '가운데': 'center', '왼쪽': 'left', '오른쪽': 'right' };
const CREW_PIC = { '강사님 그림': 'main', '전도사님 그림 1': 'lee', '전도사님 그림 2': 'ahn' };
const CREW_SEED = [
  [true, '가운데', '강사님 그림', '', '강사님', '', '수업을 이끄는 분 (강사님 대사)'],
  [true, '왼쪽', '전도사님 그림 1', '이지희', '전도사님', '', '맞장구 (전도사님 대사)'],
  [true, '오른쪽', '전도사님 그림 2', '안소현', '전도사님', '', '맞장구 (전도사님 대사)']
];

function crewShow_(name, title) {
  return [String(name || '').trim(), String(title || '').trim()].filter(String).join(' ');
}

/** 켜진 강사진 [{spot, pic, name}] + 버전 (1분 캐시). 탭이 없으면 rows=null → 모니터 기본값 */
function crewBook_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('crew');
  if (hit) return JSON.parse(hit);
  const sh = ss_().getSheetByName(SHEETS.CREW);
  let rows = null;
  if (sh) {
    const used = {};
    rows = [];
    readRows_(sh, CR.N).forEach(function (r) {
      if (!isTrue_(r[CR.ON])) return;
      const spot = CREW_SPOT[String(r[CR.SPOT]).trim()];
      if (!spot || used[spot]) return;                       // 같은 자리는 위의 줄이 먼저
      used[spot] = 1;
      const pic = CREW_PIC[String(r[CR.PIC]).trim()] || (spot === 'center' ? 'main' : spot === 'left' ? 'lee' : 'ahn');
      const name = crewShow_(r[CR.NAME], r[CR.TITLE]) || (spot === 'center' ? '강사님' : '전도사님');
      rows.push({ spot: spot, pic: pic, name: name.slice(0, 20) });
    });
  }
  const book = { ver: rows ? hash_(JSON.stringify(rows)).slice(0, 8) : 'd', rows: rows };
  cache.put('crew', JSON.stringify(book), 60);
  return book;
}

/** 시트 정리: 강사진 탭 만들기·정리 */
function setupCrew_() {
  const ss = ss_();
  let sh = ss.getSheetByName(SHEETS.CREW);
  let msg = '· 강사진: 이미 있음 (내용은 그대로)';
  if (!sh) {
    sh = ss.insertSheet(SHEETS.CREW);
    sh.getRange(1, 1, 1, CR.N).setValues([['켜기', '자리', '그림', '이름', '호칭', '화면 이름 (자동)', '메모']]);
    sh.getRange(2, 1, CREW_SEED.length, CR.N).setValues(CREW_SEED);
    msg = '· 강사진: 탭 만듦 (강사님 · 이지희 전도사님 · 안소현 전도사님)';
  }
  sh.getRange(1, 1, 1, CR.N).setNotes([[
    '체크를 끄면 교실에 안 나옴',
    '가운데 = 강사님 대사를 말함 · 왼쪽/오른쪽 = 전도사님 대사(맞장구)를 말함. 같은 자리가 두 줄이면 위의 줄만 씀',
    '캐릭터 그림 (3가지). 그림 1 = 원래 이지희 전도사님, 그림 2 = 원래 안소현 전도사님',
    '성함 (비워도 됨)',
    '강사님 · 목사님 · 전도사님 · 간사님 등 자유롭게',
    '모니터 이름표에 보이는 글자 (이름 + 호칭, 자동)',
    '자유 메모'
  ]]);
  styleHeader_(sh, CR.N, [CR.SHOW]);
  const n = 10;
  if (sh.getMaxRows() < n + 1) sh.insertRowsAfter(sh.getMaxRows(), n + 1 - sh.getMaxRows());
  const last = Math.max(sh.getLastRow() - 1, 1);
  sh.getRange(2, CR.ON + 1, last, 1).insertCheckboxes();
  sh.getRange(2, CR.SPOT + 1, n, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(Object.keys(CREW_SPOT), true).setAllowInvalid(false).build());
  sh.getRange(2, CR.PIC + 1, n, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(Object.keys(CREW_PIC), true).setAllowInvalid(false).build());
  const f = [];
  for (let r = 2; r <= n + 1; r++) f.push(['=IF(AND($D' + r + '="",$E' + r + '=""),"",TRIM($D' + r + '&" "&$E' + r + '))']);
  sh.getRange(2, CR.SHOW + 1, n, 1).setFormulas(f).setFontWeight('bold');
  protectWarn_(sh, CR.SHOW + 1, 1, '화면 이름은 자동이에요. 이름(D)·호칭(E)을 고치세요');
  [45, 70, 130, 100, 100, 170, 260].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  sh.setFrozenRows(1);
  sh.setTabColor('#FF8F00');
  return msg;
}
