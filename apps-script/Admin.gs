/**
 * PROJECT ME · NOWON — 구글 시트 메뉴 'PROJECT ME 관리' + 자동 실행
 * 대부분의 관리는 관리자 화면(admin.html)에서 합니다. 여기는 시트에서 바로 하고 싶을 때 쓰는 보조 메뉴입니다.
 */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('PROJECT ME 관리')
    .addItem('화면 주소 보기 (관리자·입구·모니터)', 'adminConsoleSite')
    .addItem('총괄 관리자 계정 만들기 / 비밀번호 초기화', 'adminCreateOwner')
    .addSeparator()
    .addItem('잠금 해제 (선택한 수강생)', 'adminUnlock')
    .addItem('인증번호 만들기 (빈 칸만)', 'adminMakePins')
    .addSeparator()
    .addItem('자동 실행 설치 (처음 한 번)', 'adminInstallTriggers')
    .addToUi();
}

function adminConsoleSite() {
  const ui = SpreadsheetApp.getUi();
  const site = String(getSettings_()['사이트주소'] || '').trim().replace(/[?#].*$/, '');
  if (!/^https:\/\//.test(site)) { ui.alert("설정 탭의 '사이트주소'에 GitHub Pages 주소(https://...)를 먼저 넣어 주세요."); return; }
  const base = site.replace(/\/?(index\.html)?$/, '/');
  const row = function (label, file, note) {
    const url = base + file;
    return '<p style="margin:0 0 4px"><b>' + label + '</b> <span style="color:#736B61">' + note + '</span></p>' +
      '<p style="margin:0 0 14px;padding:8px 10px;background:#FFF9E8;border-radius:8px;word-break:break-all"><a href="' + escapeHtml_(url) + '" target="_blank">' + escapeHtml_(url) + '</a></p>';
  };
  const html = HtmlService.createHtmlOutput(
    '<div style="font-family:Pretendard,Arial,sans-serif;padding:8px 4px;color:#2B2620;font-size:14px;line-height:1.5">' +
    row('관리자 화면', 'admin.html', '휴대폰·PC') +
    row('입구 출석', 'kiosk.html', '교육장 입구 태블릿') +
    row('교육장 모니터', 'stage.html', '대형 모니터·TV') +
    '<p style="margin:0;color:#736B61">세 화면 모두 강사 계정(또는 기기 계정)으로 로그인해야 열립니다.</p></div>'
  ).setWidth(560).setHeight(360);
  ui.showModalDialog(html, '화면 주소');
}

/** 첫 총괄 관리자 계정을 만들거나, 잊어버린 비밀번호를 초기화합니다. (시트 주인만 실행 가능) */
function adminCreateOwner() {
  const ui = SpreadsheetApp.getUi();
  const id = askText_('총괄 관리자 아이디', '로그인에 쓸 아이디를 적어 주세요. (영문·숫자 4~20자, 예: nowon)');
  if (id === null) return;
  const loginId = String(id).trim().toLowerCase();
  if (!/^[a-z0-9_]{4,20}$/.test(loginId)) { ui.alert('아이디는 영문 소문자·숫자·밑줄 4~20자로 적어 주세요.'); return; }
  const name = askText_('이름', '관리자 화면에 보일 이름을 적어 주세요.');
  if (name === null) return;
  const pw = makeTempPassword_();
  const res = staffUpsertOwner_(loginId, String(name).trim() || loginId, pw);
  logChange_(res.created ? '총괄 계정 생성' : '총괄 비밀번호 초기화', loginId, '', '총괄', '메뉴 실행');
  ui.alert((res.created ? '총괄 관리자 계정을 만들었습니다.' : '비밀번호를 초기화했습니다.') +
    '\n\n아이디: ' + loginId + '\n임시 비밀번호: ' + pw +
    '\n\n관리자 화면에 로그인한 뒤 "설정 → 비밀번호 변경"에서 바꿔 주세요.\n(이 창을 닫으면 임시 비밀번호는 다시 볼 수 없습니다)');
}

function adminUnlock() {
  const rows = selectedRows_(SHEETS.STUDENT);
  if (!rows) return;
  rows.forEach(function (r) {
    r.sheet.getRange(r.rowNum, ST.FAIL + 1, 1, 2).setValues([[0, '']]);
    logChange_('잠금 해제', r.values[ST.ID], '실패 ' + (r.values[ST.FAIL] || 0) + '회', '0회', '시트 메뉴');
  });
  SpreadsheetApp.getUi().alert('완료: ' + rows.length + '명의 잠금을 풀었습니다.');
}

function adminMakePins() {
  const ui = SpreadsheetApp.getUi();
  const sh = sheet_(SHEETS.STUDENT);
  const data = readRows_(sh, ST.N);
  const targets = [];
  data.forEach(function (r, i) {
    if (String(r[ST.ID]).trim() && !pinText_(r[ST.PIN])) targets.push({ rowNum: i + 2, id: String(r[ST.ID]).trim() });
  });
  if (!targets.length) { ui.alert('인증번호가 비어 있는 수강생이 없습니다.'); return; }
  const ok = ui.alert('인증번호 만들기', targets.length + '명에게 4자리 인증번호를 넣을까요? 이미 있는 번호는 바꾸지 않습니다.', ui.ButtonSet.YES_NO);
  if (ok !== ui.Button.YES) return;
  targets.forEach(function (t) {
    sh.getRange(t.rowNum, ST.PIN + 1).setNumberFormat('@').setValue(newPin_());
    logChange_('인증번호 생성', t.id, '(빈칸)', '생성됨', '시트 메뉴');
  });
  ui.alert('완료: ' + targets.length + '명의 인증번호를 만들었습니다.');
}

function adminInstallTriggers() {
  const keep = ['clearExpiredLocks', 'dailyMissionCheck', 'weeklyBackup'];
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (keep.indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('clearExpiredLocks').timeBased().everyDays(1).atHour(0).nearMinute(5).inTimezone(TZ).create();
  ScriptApp.newTrigger('weeklyBackup').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(3).inTimezone(TZ).create();
  SpreadsheetApp.getUi().alert('자동 실행을 설치했습니다.\n· 매일 00:05 잠금 정리\n· 매주 월요일 03:00 시트 백업');
}

/** 매일 00:05 — 시간이 지난 잠금을 정리 */
function clearExpiredLocks() {
  const sh = sheet_(SHEETS.STUDENT);
  const data = readRows_(sh, ST.N);
  const now = new Date();
  data.forEach(function (r, i) {
    if (r[ST.LOCK] instanceof Date && r[ST.LOCK] <= now) sh.getRange(i + 2, ST.FAIL + 1, 1, 2).setValues([[0, '']]);
  });
}

/** 매주 월요일 03:00 — 드라이브 'PROJECT ME 백업' 폴더에 복사본 저장, 8주 지난 백업은 휴지통으로 */
function weeklyBackup() {
  const file = DriveApp.getFileById(ss_().getId());
  const folders = DriveApp.getFoldersByName('PROJECT ME 백업');
  const folder = folders.hasNext() ? folders.next() : DriveApp.createFolder('PROJECT ME 백업');
  file.makeCopy(file.getName() + ' 백업 ' + todayKST_(), folder);
  const limit = Date.now() - 56 * 86400000;
  const files = folder.getFiles();
  while (files.hasNext()) {
    const f = files.next();
    if (f.getDateCreated().getTime() < limit) f.setTrashed(true);
  }
}

// ───────────────────────────── 도우미 ─────────────────────────────
function selectedRows_(sheetName) {
  const ui = SpreadsheetApp.getUi();
  const sh = SpreadsheetApp.getActiveSheet();
  if (sh.getName() !== sheetName) {
    ui.alert("'" + sheetName + "' 탭에서 대상 행을 선택한 뒤 다시 실행하세요.");
    return null;
  }
  const out = [];
  const seen = {};
  const ranges = sh.getActiveRangeList() ? sh.getActiveRangeList().getRanges() : [sh.getActiveRange()];
  ranges.forEach(function (rg) {
    for (let row = rg.getRow(); row < rg.getRow() + rg.getNumRows(); row++) {
      if (row < 2 || seen[row]) continue;
      seen[row] = true;
      const values = sh.getRange(row, 1, 1, ST.N).getValues()[0];
      if (String(values[0]).trim()) out.push({ sheet: sh, rowNum: row, values: values });
    }
  });
  if (!out.length) { ui.alert('선택한 행에 데이터가 없습니다. 대상 행을 선택하세요.'); return null; }
  return out;
}

function askText_(title, prompt) {
  const ui = SpreadsheetApp.getUi();
  const res = ui.prompt(title, prompt, ui.ButtonSet.OK_CANCEL);
  if (res.getSelectedButton() !== ui.Button.OK) return null;
  return res.getResponseText();
}

function logChange_(work, target, before, after, reason) {
  sheet_(SHEETS.CHANGE).appendRow([new Date(), work, String(target), String(before), String(after), safeText_(String(reason || ''))]);
}

function escapeHtml_(s) {
  return String(s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
