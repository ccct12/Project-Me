/**
 * PROJECT ME · NOWON — 관리자 메뉴와 자동 실행
 *
 * 스프레드시트를 열면 위쪽에 'PROJECT ME 관리' 메뉴가 생깁니다.
 * 메뉴로 한 작업은 모두 '변경기록' 탭에 남습니다.
 */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('PROJECT ME 관리')
    .addItem('관리자 화면 주소 보기', 'adminConsoleSite')
    .addItem('총괄 관리자 계정 만들기 / 비밀번호 초기화', 'adminCreateOwner')
    .addSeparator()
    .addItem('반별 가입코드 보기', 'adminShowSignupCode')
    .addItem('가입코드 새로 만들기 (반 탭에서 선택한 반)', 'adminNewSignupCode')
    .addItem('가입 승인 (선택한 수강생)', 'adminApprove')
    .addSeparator()
    .addItem('기기 인증 초기화 (선택한 수강생)', 'adminResetDevice')
    .addItem('잠금 해제 (선택한 수강생)', 'adminUnlock')
    .addItem('인증번호 만들기 (빈 칸만)', 'adminMakePins')
    .addSeparator()
    .addItem('오늘 출석 QR 띄우기 (시트에서)', 'adminShowTodayQR')
    .addItem('오늘 현장코드 바꾸기 (QR 유출 시)', 'adminMakeTodayCode')
    .addItem('미션 입력 점검', 'adminCheckMissions')
    .addSeparator()
    .addItem('보석 수동 지급', 'adminGrantGems')
    .addItem('제출 제외 (선택한 제출기록)', 'adminExcludeSubmission')
    .addSeparator()
    .addItem('자동 실행 설치 (처음 한 번)', 'adminInstallTriggers')
    .addToUi();
}

// ───────────────────────────── 수강생 ─────────────────────────────
function adminResetDevice() {
  const rows = selectedRows_(SHEETS.STUDENT);
  if (!rows) return;
  const ui = SpreadsheetApp.getUi();
  const names = rows.map(function (r) { return r.values[ST.NAME] + '(' + r.values[ST.ID] + ')'; }).join(', ');
  const ok = ui.alert('기기 인증 초기화', names + '\n\n이 수강생들의 기기 인증을 해제할까요? 다음 접속 때 이름과 인증번호를 다시 입력해야 합니다.', ui.ButtonSet.YES_NO);
  if (ok !== ui.Button.YES) return;
  const reason = askText_('사유', '초기화 사유를 적어 주세요. (예: 휴대폰 교체)');
  if (reason === null) return;
  rows.forEach(function (r) {
    r.sheet.getRange(r.rowNum, ST.HASH + 1, 1, 2).setValues([['', '']]);
    logChange_('기기 인증 초기화', r.values[ST.ID], '인증됨', '미인증', reason);
  });
  ui.alert('완료: ' + rows.length + '명의 기기 인증을 초기화했습니다.');
}

function adminUnlock() {
  const rows = selectedRows_(SHEETS.STUDENT);
  if (!rows) return;
  rows.forEach(function (r) {
    r.sheet.getRange(r.rowNum, ST.FAIL + 1, 1, 2).setValues([[0, '']]);
    logChange_('잠금 해제', r.values[ST.ID], '실패 ' + (r.values[ST.FAIL] || 0) + '회', '0회', '관리자 해제');
  });
  SpreadsheetApp.getUi().alert('완료: ' + rows.length + '명의 잠금을 풀었습니다.');
}

function adminMakePins() {
  const ui = SpreadsheetApp.getUi();
  const sh = sheet_(SHEETS.STUDENT);
  const data = readRows_(sh, ST.N);
  const used = {};
  data.forEach(function (r) { const p = pinOf_(r[ST.PIN]); if (p) used[p] = true; });
  const targets = [];
  data.forEach(function (r, i) {
    if (String(r[ST.ID]).trim() && !pinOf_(r[ST.PIN])) targets.push({ rowNum: i + 2, id: String(r[ST.ID]).trim() });
  });
  if (!targets.length) { ui.alert('인증번호가 비어 있는 수강생이 없습니다.'); return; }
  const ok = ui.alert('인증번호 만들기', targets.length + '명에게 겹치지 않는 4자리 인증번호를 넣을까요? 이미 있는 번호는 바꾸지 않습니다.', ui.ButtonSet.YES_NO);
  if (ok !== ui.Button.YES) return;
  targets.forEach(function (t) {
    let pin;
    do { pin = ('0000' + Math.floor(Math.random() * 10000)).slice(-4); } while (used[pin] || /^(\d)\1{3}$/.test(pin));
    used[pin] = true;
    sh.getRange(t.rowNum, ST.PIN + 1).setNumberFormat('@').setValue(pin);
    logChange_('인증번호 생성', t.id, '(빈칸)', '생성됨', '메뉴 실행');
  });
  ui.alert('완료: ' + targets.length + '명의 인증번호를 만들었습니다.');
}

// ───────────────────────────── 회원가입 ─────────────────────────────
function settingRow_(key) {
  const sh = sheet_(SHEETS.SETTING);
  const rows = readRows_(sh, 1);
  for (let i = 0; i < rows.length; i++) if (String(rows[i][0]).trim() === key) return { sh: sh, rowNum: i + 2 };
  return null;
}

function adminShowSignupCode() {
  const list = classes_();
  if (!list.length) { SpreadsheetApp.getUi().alert("'반' 탭에 반이 없습니다. 반ID·반이름·가입코드를 먼저 적어 주세요."); return; }
  const allOff = getSettings_()['가입허용'] === false;
  const rows = list.map(function (c) {
    const state = allOff || !c.open ? '<span style="color:#C0392B">가입 막힘</span>' : (c.approve ? '승인 후 이용' : '바로 이용');
    return '<tr><td style="padding:8px 10px;font-weight:700">' + escapeHtml_(c.name) + '</td>' +
      '<td style="padding:8px 10px;font-size:34px;font-weight:800;letter-spacing:6px">' + (c.code || '—') + '</td>' +
      '<td style="padding:8px 10px;color:#736B61;font-size:13px">' + escapeHtml_(c.daysText) + '<br>' + state + '</td></tr>';
  }).join('');
  const html = HtmlService.createHtmlOutput(
    '<div style="font-family:Pretendard,Arial,sans-serif;padding:8px;background:#FFF9E8;color:#2B2620">' +
    '<div style="font-size:18px;font-weight:700;margin-bottom:6px">반별 가입코드</div>' +
    '<table style="border-collapse:collapse;width:100%;background:#fff;border-radius:10px">' + rows + '</table>' +
    '<div style="font-size:12px;color:#A39A8E;margin-top:10px">수강생 화면 → "처음 왔어요" → 자기 반 코드를 입력하면 그 반으로 가입됩니다.<br>코드가 퍼졌으면 반 탭에서 그 반 행을 선택하고 "가입코드 새로 만들기"를 누르세요.</div></div>'
  ).setWidth(560).setHeight(Math.min(560, 160 + list.length * 70));
  SpreadsheetApp.getUi().showModalDialog(html, '가입코드');
}

function adminNewSignupCode() {
  const ui = SpreadsheetApp.getUi();
  const sh = classSheet_();
  const active = SpreadsheetApp.getActiveSheet();
  if (active.getName() !== SHEETS.CLASS) { ui.alert("'반' 탭으로 가서 코드를 바꿀 반의 행을 선택한 뒤 다시 실행해 주세요."); return; }
  const rowNum = active.getActiveRange().getRow();
  if (rowNum < 2) { ui.alert('반 행(2행부터)을 선택해 주세요.'); return; }
  const id = String(sh.getRange(rowNum, CL.ID + 1).getValue()).trim();
  if (!id) { ui.alert('선택한 행에 반ID가 없습니다.'); return; }
  const ok = ui.alert('가입코드 새로 만들기', id + ' 반의 지금 코드는 더 이상 쓸 수 없게 됩니다. 새로 만들까요?\n(이미 가입한 수강생에게는 영향이 없습니다)', ui.ButtonSet.YES_NO);
  if (ok !== ui.Button.YES) return;
  sh.getRange(rowNum, CL.CODE + 1).setNumberFormat('@').setValue(newClassCode_());
  logChange_('가입코드 변경', id, '이전 코드', '새 코드', '메뉴 실행');
  MEMO = {};
  adminShowSignupCode();
}

function getSettingsFresh_() {
  CacheService.getScriptCache().remove('settings');
  return getSettings_();
}

function adminApprove() {
  const rows = selectedRows_(SHEETS.STUDENT);
  if (!rows) return;
  const targets = rows.filter(function (r) { return String(r.values[ST.STATUS]).trim() === '대기'; });
  if (!targets.length) { SpreadsheetApp.getUi().alert("선택한 행 중에 상태가 '대기'인 수강생이 없습니다."); return; }
  targets.forEach(function (r) {
    r.sheet.getRange(r.rowNum, ST.STATUS + 1).setValue('활성');
    logChange_('가입 승인', r.values[ST.ID], '대기', '활성', '메뉴 실행');
  });
  SpreadsheetApp.getUi().alert('승인했습니다: ' + targets.map(function (r) { return r.values[ST.NAME]; }).join(', '));
}

// ───────────────────────────── 미션 ─────────────────────────────
function adminMakeTodayCode() {
  const ui = SpreadsheetApp.getUi();
  const date = todayKST_();
  const sh = sheet_(SHEETS.MISSION);
  const data = readRows_(sh, MI.N);
  const openIds = {};
  todayMissions_(date).forEach(function (r) { openIds[String(r[MI.ID]).trim()] = true; });
  const today = [];
  data.forEach(function (r, i) {
    if (openIds[String(r[MI.ID]).trim()]) today.push({ rowNum: i + 2, r: r });
  });
  if (!today.length) { ui.alert('오늘(' + date + ') 열린 미션이 없습니다.'); return; }

  const list = today.map(function (t) {
    const c = String(t.r[MI.CODE]).trim();
    return t.r[MI.ID] + '  ' + t.r[MI.TITLE] + (c ? '  (현재 코드 ' + c + ')' : '');
  }).join('\n');
  const id = askText_('오늘 현장코드 만들기', '오늘 미션:\n' + list + '\n\n코드를 만들 미션ID를 입력하세요. (기존 코드는 새 코드로 바뀝니다)');
  if (id === null) return;
  const target = today.find(function (t) { return String(t.r[MI.ID]).trim() === id.trim(); });
  if (!target) { ui.alert('오늘 미션 중에 ' + id + ' 가 없습니다.'); return; }

  const before = String(target.r[MI.CODE]).trim();
  const code = ('0000' + Math.floor(1000 + Math.random() * 9000)).slice(-4);
  sh.getRange(target.rowNum, MI.CODE + 1).setNumberFormat('@').setValue(code);
  logChange_('현장코드 변경', id, before || '(빈칸)', code, '메뉴 실행');
  target.r[MI.CODE] = code;
  showQrDialog_([{ id: id.trim(), title: String(target.r[MI.TITLE]), code: code }]);
}

/** 오늘 현장코드가 있는 미션의 출석 QR을 크게 띄웁니다. 교육장 화면에 띄워 두세요. */
function adminShowTodayQR() {
  const ui = SpreadsheetApp.getUi();
  const date = todayKST_();
  const today = todayMissions_(date);
  const rotating = today.filter(function (r) { return String(r[MI.CODE]).trim().toUpperCase() === 'QR'; });
  const list = today
    .filter(function (r) { return String(r[MI.CODE]).trim().toUpperCase() !== 'QR'; })
    .map(function (r) { return { id: String(r[MI.ID]).trim(), title: String(r[MI.TITLE]), code: codeOf_(r, date) }; })
    .filter(function (m) { return m.code; });
  if (!list.length) {
    ui.alert(rotating.length
      ? '오늘 미션은 몇 초마다 바뀌는 QR(현장코드 "QR")이라 시트에서는 띄울 수 없습니다.\n메뉴 "관리자 QR 사이트 주소 보기"의 주소를 교육장 화면에 여세요.'
      : '오늘(' + date + ') 공개된 미션 중 현장코드가 있는 미션이 없습니다.\n미션 탭 현장코드 칸에 "QR"(몇 초마다 변경) 또는 "자동"(날마다 변경)을 적으세요.');
    return;
  }
  showQrDialog_(list);
}

/** 관리자 화면(admin.html) 주소를 보여 줍니다. 휴대폰·PC 어디서나 강사 계정으로 로그인합니다. */
function adminConsoleSite() {
  const ui = SpreadsheetApp.getUi();
  const site = String(getSettings_()['사이트주소'] || '').trim().replace(/[?#].*$/, '');
  if (!/^https:\/\//.test(site)) { ui.alert("설정 탭의 '사이트주소'에 GitHub Pages 주소(https://...)를 먼저 넣어 주세요."); return; }
  const url = site.replace(/\/?(index\.html)?$/, '/') + 'admin.html';
  const html = HtmlService.createHtmlOutput(
    '<div style="font-family:Pretendard,Arial,sans-serif;padding:8px 4px;color:#2B2620;font-size:14px;line-height:1.6">' +
    '<p style="margin:0 0 8px"><b>관리자 화면 주소</b> — 휴대폰·PC 어디서나 열 수 있습니다.</p>' +
    '<p style="margin:0 0 12px;padding:10px;background:#FFF9E8;border-radius:8px;word-break:break-all"><a href="' + escapeHtml_(url) + '" target="_blank">' + escapeHtml_(url) + '</a></p>' +
    '<p style="margin:0;color:#736B61">강사 아이디와 비밀번호로 로그인합니다. 수강생 화면 아래 "관리자" 링크로도 들어갈 수 있습니다.</p></div>'
  ).setWidth(560).setHeight(220);
  ui.showModalDialog(html, '관리자 화면');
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
    '\n\n관리자 화면에 로그인한 뒤 "내 계정"에서 비밀번호를 바꿔 주세요.\n(이 창을 닫으면 임시 비밀번호는 다시 볼 수 없습니다)');
}

function showQrDialog_(list) {
  const s = getSettings_();
  const site = String(s['사이트주소'] || '').trim().replace(/\?.*$/, '');
  if (!/^https:\/\//.test(site)) {
    SpreadsheetApp.getUi().alert("설정 탭의 '사이트주소'에 GitHub Pages 주소(https://...)를 먼저 넣어 주세요.\n\n오늘 코드: " +
      list.map(function (m) { return m.title + ' ' + m.code; }).join(', '));
    return;
  }
  const items = list.map(function (m) {
    return { title: m.title, code: m.code, url: site + (site.indexOf('?') >= 0 ? '&' : '?') + 'c=' + m.code + '&m=' + encodeURIComponent(m.id) };
  });
  const t = HtmlService.createTemplate(
    '<!doctype html><html><head><meta charset="utf-8">' +
    '<script src="https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js"></script>' +
    '<style>body{margin:0;font-family:Pretendard,Arial,sans-serif;background:#FFF9E8;color:#2B2620;text-align:center}' +
    '.box{padding:18px 12px 24px;border-bottom:2px dashed #EFE6D2}.t{font-size:20px;font-weight:800;margin:4px 0 10px}' +
    '.qr{width:360px;height:360px;margin:0 auto;background:#fff;padding:12px;border-radius:16px;box-sizing:border-box}.qr svg,.qr img{width:100%;height:100%}' +
    '.code{font-size:56px;font-weight:800;letter-spacing:14px;margin-top:8px}.hint{font-size:14px;color:#736B61}.f{font-size:12px;letter-spacing:.14em;color:#A39A8E;padding:12px}</style></head><body>' +
    '<? items.forEach(function(it, i){ ?><div class="box"><div class="t"><?= it.title ?> · 출석 QR</div>' +
    '<div class="qr" id="qr<?= i ?>" data-url="<?= it.url ?>"></div><div class="code"><?= it.code ?></div>' +
    '<div class="hint">휴대폰 카메라로 QR을 비추면 출석이 됩니다. QR이 안 되면 위 숫자를 입력하세요.</div></div><? }); ?>' +
    '<div class="f">PROJECT ME · NOWON</div>' +
    '<script>document.querySelectorAll(".qr").forEach(function(el){var u=el.getAttribute("data-url");' +
    'try{var q=qrcode(0,"M");q.addData(u);q.make();el.innerHTML=q.createSvgTag({cellSize:8,margin:2,scalable:true});}' +
    'catch(e){var im=new Image();im.alt="QR";im.src="https://api.qrserver.com/v1/create-qr-code/?size=600x600&margin=10&data="+encodeURIComponent(u);el.appendChild(im);}});</script>' +
    '</body></html>');
  t.items = items;
  const html = t.evaluate().setWidth(640).setHeight(Math.min(900, 560 * items.length));
  SpreadsheetApp.getUi().showModalDialog(html, '오늘의 출석 QR');
}

function adminCheckMissions() {
  const data = readRows_(sheet_(SHEETS.MISSION), MI.N);
  const problems = [];
  const seen = {};
  data.forEach(function (r, i) {
    const row = i + 2;
    const id = String(r[MI.ID]).trim();
    if (!id) {
      if (r.some(function (v) { return v !== '' && v !== false; })) problems.push(row + '행: 미션ID가 비어 있습니다.');
      return;
    }
    if (seen[id]) problems.push(row + '행: 미션ID ' + id + ' 가 ' + seen[id] + '행과 겹칩니다.');
    seen[id] = row;
    if (!(r[MI.DATE] instanceof Date) && !isRecurring_(r)) problems.push(row + '행(' + id + '): 공개날짜는 날짜이거나 "매 수업일"이어야 합니다.');
    targetsOf_(r).forEach(function (t) {
      if (t !== '*' && !classById_(t)) problems.push(row + '행(' + id + '): 대상반 ' + t + ' 이(가) 반 탭에 없습니다.');
    });
    if (STEPS.indexOf(String(r[MI.STEP]).trim()) < 0) problems.push(row + '행(' + id + '): STEP 값이 올바르지 않습니다.');
    if (!String(r[MI.TITLE]).trim()) problems.push(row + '행(' + id + '): 미션제목이 비어 있습니다.');
    if (['없음', '한줄', '서술'].indexOf(String(r[MI.TYPE]).trim()) < 0) problems.push(row + '행(' + id + '): 답변유형은 없음/한줄/서술 중 하나여야 합니다.');
    if (GEMS.indexOf(String(r[MI.GEM]).trim()) < 0) problems.push(row + '행(' + id + '): 보석 이름이 올바르지 않습니다.');
    const q = Number(r[MI.QTY]);
    if (!(q >= 1 && q <= 10 && Math.round(q) === q)) problems.push(row + '행(' + id + '): 수량은 1~10 정수여야 합니다.');
    const c = String(r[MI.CODE]).trim();
    if (c && c !== '자동' && c.toUpperCase() !== 'QR' && !/^\d{4}$/.test(c)) problems.push(row + '행(' + id + '): 현장코드는 비우거나, 숫자 4자리, "자동", "QR" 중 하나여야 합니다.');
  });

  let msg = problems.length ? '고칠 곳 ' + problems.length + '건\n' + problems.slice(0, 30).join('\n') : '입력 오류가 없습니다.';
  if (problems.length > 30) msg += '\n… 외 ' + (problems.length - 30) + '건';
  const gaps = emptyClassDays_(14);
  msg += '\n\n앞으로 14일 중 수업일인데 미션이 없는 날:\n' + (gaps.length ? gaps.join('\n') : '없음');
  SpreadsheetApp.getUi().alert('미션 입력 점검', msg, SpreadsheetApp.getUi().ButtonSet.OK);
}

// ───────────────────────────── 보석 ─────────────────────────────
function adminGrantGems() {
  const ui = SpreadsheetApp.getUi();
  const id = askText_('보석 수동 지급 (1/4)', '받을 수강생의 개인ID를 입력하세요.');
  if (id === null) return;
  const st = readRows_(sheet_(SHEETS.STUDENT), ST.N).find(function (r) { return String(r[ST.ID]).trim() === id.trim(); });
  if (!st) { ui.alert('개인ID를 찾을 수 없습니다: ' + id); return; }

  const gem = askText_('보석 수동 지급 (2/4)', '보석 종류를 입력하세요.\n' + GEMS.join(' / '));
  if (gem === null) return;
  if (GEMS.indexOf(gem.trim()) < 0) { ui.alert('보석 이름이 올바르지 않습니다: ' + gem); return; }

  const qtyText = askText_('보석 수동 지급 (3/4)', '수량을 입력하세요. (1~10)');
  if (qtyText === null) return;
  const qty = Number(qtyText);
  if (!(qty >= 1 && qty <= 10 && Math.round(qty) === qty)) { ui.alert('수량은 1~10 정수여야 합니다.'); return; }

  const reason = askText_('보석 수동 지급 (4/4)', '지급 사유를 적어 주세요. (예: 12/2 서버 오류로 미지급)');
  if (reason === null || !reason.trim()) { ui.alert('사유가 없어 취소했습니다.'); return; }

  const name = String(st[ST.NAME]).trim();
  const ok = ui.alert('확인', name + '(' + id.trim() + ')에게 ' + gem.trim() + ' ' + qty + '개를 지급할까요?', ui.ButtonSet.YES_NO);
  if (ok !== ui.Button.YES) return;

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    sheet_(SHEETS.SUBMIT).appendRow([
      new Date(), kstDate_(todayKST_()), id.trim(), name, ADMIN_GRANT, '', safeText_('관리자 지급: ' + reason.trim()), '', gem.trim(), qty, false,
    ]);
  } finally {
    lock.releaseLock();
  }
  logChange_('보석 수동 지급', id.trim(), '', gem.trim() + ' ' + qty + '개', reason.trim());
  ui.alert('지급했습니다.');
}

function adminExcludeSubmission() {
  const rows = selectedRows_(SHEETS.SUBMIT);
  if (!rows) return;
  const ui = SpreadsheetApp.getUi();
  const list = rows.map(function (r) { return r.values[SU.NAME] + ' / ' + r.values[SU.MID] + ' / ' + r.values[SU.GEM] + ' ' + r.values[SU.QTY] + '개'; }).join('\n');
  const ok = ui.alert('제출 제외', list + '\n\n이 제출들을 보석 합계에서 뺄까요? 기록은 지워지지 않습니다.', ui.ButtonSet.YES_NO);
  if (ok !== ui.Button.YES) return;
  const reason = askText_('사유', '제외 사유를 적어 주세요.');
  if (reason === null) return;
  rows.forEach(function (r) {
    r.sheet.getRange(r.rowNum, SU.EXCL + 1).setValue(true);
    logChange_('제출 제외', r.values[SU.SID] + ' / ' + r.values[SU.MID], r.values[SU.GEM] + ' ' + r.values[SU.QTY] + '개', '제외', reason);
  });
  ui.alert('완료: ' + rows.length + '건을 제외했습니다.');
}

// ───────────────────────────── 자동 실행 ─────────────────────────────
function adminInstallTriggers() {
  const keep = ['clearExpiredLocks', 'dailyMissionCheck', 'weeklyBackup'];
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (keep.indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('clearExpiredLocks').timeBased().everyDays(1).atHour(0).nearMinute(5).inTimezone(TZ).create();
  ScriptApp.newTrigger('dailyMissionCheck').timeBased().everyDays(1).atHour(7).inTimezone(TZ).create();
  ScriptApp.newTrigger('weeklyBackup').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(3).inTimezone(TZ).create();
  SpreadsheetApp.getUi().alert('자동 실행을 설치했습니다.\n· 매일 00:05 잠금 정리\n· 매일 07:00 반별 오늘 미션 확인(없으면 메일)\n· 매주 월요일 03:00 백업');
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

/** 매일 07:00 — 오늘 공개 미션이 없으면 관리자에게 메일 */
function dailyMissionCheck() {
  const date = todayKST_();
  const gaps = emptyClassDays_(1);
  if (!gaps.length) return;
  const to = Session.getEffectiveUser().getEmail();
  if (!to) return;
  MailApp.sendEmail(to, '[PROJECT ME] 오늘(' + date + ') 미션이 없는 반이 있습니다',
    '오늘 수업일인데 공개된 미션이 없는 반:\n' + gaps.join('\n') + '\n\n쉬는 날이면 이 메일은 무시하세요.\n\n' + ss_().getUrl());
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
      const values = sh.getRange(row, 1, 1, sheetName === SHEETS.STUDENT ? ST.N : SU.N).getValues()[0];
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

/** 앞으로 n일 동안, 반마다 수업일인데 공개 미션이 없는 날 목록 */
function emptyClassDays_(n) {
  const out = [];
  const today = todayKST_();
  classes_().forEach(function (c) {
    const miss = [];
    for (let k = 0; k < n; k++) {
      const d = addDays_(today, k);
      if (isClassDay_(c, d) && !missionsFor_(c, d).length) miss.push(d.slice(5));
    }
    if (miss.length) out.push('· ' + c.name + ': ' + miss.join(', '));
  });
  return out;
}
