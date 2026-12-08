/* PROJECT ME — 입구 태블릿 출석 + 보석 상점
 * 출석 로그인: 이름 직접 입력(아이디) + 생년월일 6자리(비밀번호, 화면 숫자판) → 출석 완료 → 💎 보석 상점(본인만)
 * 명단(누가 있는지·몇 명 왔는지)은 화면에 보여 주지 않습니다. 이미 출석한 사람도 다시 로그인하면 상점에 들어갑니다.
 * 이 화면은 강사·기기 계정으로 로그인한 기기에서만 열리므로 교육장 밖에서는 출석할 수 없습니다.
 * 설정(반 바꾸기·로그아웃): 왼쪽 위 ◆를 2초 동안 누르기
 * 미리보기: kiosk.html?mock  (아무 이름 + 아무 6자리, 000000 = 틀린 비밀번호)
 */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var A = window.PMAvatar;
  var client = new PM.Client('kiosk');
  var CLASS_KEY = 'pm_kiosk_class_v1';

  var S = { classId: PM.store(CLASS_KEY) || '', classes: [], roster: null, pin: '', busy: false, doneTimer: null, last: null, shop: null };
  A.setRes(480);
  var PIN_LEN = 6;   // 비밀번호 = 생년월일 6자리

  function boot() {
    buildPad();
    $('sign-form').addEventListener('submit', function (e) { e.preventDefault(); submit(); });
    $('sign-name').addEventListener('input', function () { $('pin-err').textContent = ''; signBtn(); });
    $('sign-name').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); this.blur(); if (S.pin.length === PIN_LEN) submit(); } });
    // 1분 동안 아무도 안 만지면 입력칸 비우기 (다음 사람이 앞사람 이름을 보지 않게)
    ['pointerdown', 'keydown'].forEach(function (ev) { document.addEventListener(ev, function () { S.signTouch = Date.now(); }, true); });
    setInterval(function () { if (S.signTouch && Date.now() - S.signTouch > 60000 && !S.busy) { S.signTouch = 0; resetSign(); } }, 5000);
    $('done-ok').addEventListener('click', closeDone);
    $('done-shop').addEventListener('click', function () { closeDone(); openShop(); });
    // 출석 완료 화면을 만지면(버튼 말고) 닫히기까지 남은 시간을 처음부터 다시
    $('done').addEventListener('pointerdown', function (e) { if (!e.target.closest('button')) doneTimer(); });
    $('ks-close').addEventListener('click', function () { closeShop(''); });
    $('ks-buy').addEventListener('click', buyOrWear);
    ['pointerdown', 'keydown'].forEach(function (ev) { document.addEventListener(ev, function () { if (S.shop) S.shop.touched = Date.now(); }, true); });
    setInterval(shopTick, 500);
    setInterval(doneLeft, 250);
    guard();
    $('menu-close').addEventListener('click', function () { $('menu').hidden = true; });
    $('menu-logout').addEventListener('click', function () { client.logout().then(function () { location.reload(); }); });
    longPress($('logo'), 2000, openMenu);
    document.addEventListener('keydown', function (e) {   // 실제 자판(테스트용): 이름칸 밖에서 숫자 = 비밀번호
      if ($('kiosk').hidden || !$('done').hidden || S.shop || document.activeElement === $('sign-name')) return;
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('del');
      else if (e.key === 'Escape') resetSign();
    });
    setInterval(function () { if (!$('kiosk').hidden && $('done').hidden && !S.shop) loadRoster(true); }, 30000);
    setInterval(drawBreak, 1000);
    // 쉬는 시간 등은 5초마다 가볍게 확인 (명단은 30초마다)
    setInterval(function () {
      if ($('kiosk').hidden || !S.roster || document.hidden) return;
      client.call('kLive', { classId: S.classId }).then(function (r) {
        S.roster.live = r.live;
        if (r.now) S.clockOff = r.now - Date.now();   // 태블릿 시계가 틀려도 서버 시각 기준으로
        drawBreak();
      }).catch(function () { /* 다음 확인 때 다시 */ });
    }, 5000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden && !$('kiosk').hidden) loadRoster(true); });
    if (!client.signedIn()) return showLogin('');
    start();
  }

  function showLogin(msg) {
    $('kiosk').hidden = true;
    $('login').hidden = false;
    PM.loginView($('login'), client, '입구 출석', function () { start(); }, msg);
  }

  function start() {
    $('login').hidden = true;
    client.call('aMe').then(function (r) {
      S.classes = r.classes || [];
      if (!S.classes.some(function (c) { return c.id === S.classId; })) S.classId = '';
      $('kiosk').hidden = false;
      loadRoster(false);
      preloadAssets();
    }).catch(function (e) { showLogin(PM.errText(e)); });
  }

  function loadRoster(quiet) {
    // 명단이 아직 없으면 빈 화면 대신 '불러오는 중' (서버가 느리거나 끊겨도 무엇이 일어나는지 보이게)
    // (빨리 오면 문구가 번쩍이지 않게 0.8초 뒤에만 보임)
    if (!S.roster) setTimeout(function () { if (!S.roster) $('pin-err').textContent = '연결하는 중…'; }, 800);
    clearTimeout(loadRoster.t);
    return client.call('kRoster', { classId: S.classId }).then(function (r) {
      S.roster = r;
      if (!S.classId) { S.classId = r.cls.id; PM.store(CLASS_KEY, r.cls.id); }
      draw();
    }).catch(function (e) {
      if (e.code === 'INVALID_TOKEN' || e.code === 'DEVICE_ONLY') return showLogin(PM.errText(e));
      if (e.code === 'FORBIDDEN') { S.classId = ''; PM.store(CLASS_KEY, null); return loadRoster(quiet); }
      if (!S.roster) {
        // 처음 명단을 못 받았으면: 이유 + 다시 시도 버튼, 15초 뒤 저절로 다시 시도
        $('pin-err').textContent = '서버에 연결하지 못했어요 (' + PM.errText(e) + ') · 인터넷 연결을 확인해 주세요 · 15초 뒤 다시 시도해요';
        loadRoster.t = setTimeout(function () { if (!S.roster) loadRoster(true); }, 15000);
        return;
      }
      if (!quiet) toast(PM.errText(e));
    });
  }

  function draw() {
    var r = S.roster;
    $('k-class').textContent = r.cls.name + (r.cls.isClassDay ? '' : ' · 수업 없는 날');
    $('k-theme').textContent = r.theme.title || r.theme.theme;
    $('k-phrase').textContent = PM.phraseOf(r.theme);
    drawBreak();
    $('k-date').textContent = PM.kDate(r.date);
    if (/연결/.test($('pin-err').textContent)) $('pin-err').textContent = '';
    if (!$('sign-av').firstChild) $('sign-av').innerHTML = A.svg({ look: A.STARTER }, { pose: 'wave' });
  }

  // ───────────────────────────── 출석 로그인 ─────────────────────────────
  function buildPad() {
    var pad = $('pad');
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'del'].forEach(function (k) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'k-key' + (k.length > 1 ? ' sub' : '');
      b.textContent = k === 'clear' ? '전체 지움' : k === 'del' ? '← 지움' : k;
      b.addEventListener('click', function () { press(k); });
      pad.appendChild(b);
    });
  }
  function nameVal() { return $('sign-name').value.replace(/\s+/g, ''); }
  function signBtn() { $('sign-go').disabled = S.busy || !nameVal() || S.pin.length !== PIN_LEN; }
  function resetSign() { $('sign-name').value = ''; S.pin = ''; $('pin-err').textContent = ''; dots(); signBtn(); }
  function dots() {
    Array.prototype.forEach.call($('pin-dots').children, function (d, i) { d.className = i < S.pin.length ? 'on' : ''; });
  }
  function press(k) {
    if (S.busy) return;
    if (document.activeElement === $('sign-name')) $('sign-name').blur();   // 숫자판을 누르면 글자 자판은 내림
    if (k === 'del') S.pin = S.pin.slice(0, -1);
    else if (k === 'clear') S.pin = '';
    else if (S.pin.length < PIN_LEN) S.pin += k;
    $('pin-err').textContent = '';
    dots(); signBtn();
    if (S.pin.length === PIN_LEN && nameVal()) submit();
  }
  function submit() {
    var name = nameVal();
    if (S.busy) return;
    if (!name) { $('pin-err').textContent = '이름을 먼저 써 주세요'; $('sign-name').focus(); return; }
    if (S.pin.length !== PIN_LEN) { $('pin-err').textContent = '생년월일 6자리를 눌러 주세요'; return; }
    S.busy = true; signBtn();
    $('pin-dots').classList.add('wait');
    client.call('kCheckin', { name: name, pin: S.pin, classId: S.classId }).then(function (r) {
      var a = r.avatar || {};
      var s = { id: a.id, name: a.name || name, order: r.order };
      resetSign();
      S.last = { s: s, r: r };
      warmShop(r.state);
      if (r.already) openShop(); else showDone(s, r);
      loadRoster(true);
    }).catch(function (e) {
      S.pin = '';
      dots();
      $('pin-err').textContent = PM.errText(e);
      $('pin-dots').classList.add('shake');
      setTimeout(function () { $('pin-dots').classList.remove('shake'); }, 500);
      if (e.code === 'INVALID_TOKEN' || e.code === 'DEVICE_ONLY') showLogin(PM.errText(e));
    }).then(function () { S.busy = false; signBtn(); $('pin-dots').classList.remove('wait'); });
  }

  // ───────────────────────────── 출석 완료 ─────────────────────────────
  function showDone(s, r) {
    var a = r.avatar || { id: s.id, name: s.name };
    var rank = r.order <= 3 ? r.order : 0;
    $('done-av').innerHTML = A.svg(a, { rank: rank, pose: 'happy' }) + (a.bday ? '<img class="k-cake" alt="" src="img/fx/emo_cake.webp">' : '');
    if (r.already) {
      $('done-title').textContent = s.name + '님은 이미 출석했어요';
      $('done-sub').textContent = '오늘 ' + r.order + '번째로 도착했어요';
    } else {
      $('done-title').textContent = s.name + '님, ' + r.order + '번째 도착!';
      var sub = ['💎 +' + r.points + ' 보석'];
      if (rank) sub.push(['🥇 금왕관', '🥈 은왕관', '🥉 동왕관'][rank - 1]);
      if (r.first) sub.push('🎁 첫 출석 선물 포함');
      if (r.streak && r.streak.bonus) sub.push('🔥 개근 +' + r.streak.bonus);
      $('done-sub').textContent = sub.join(' · ');
    }
    if (!r.already && r.streak && r.streak.weeks >= 3) $('done-title').textContent = '🔥 ' + r.streak.weeks + '주 연속 개근! ' + s.name + '님, ' + r.order + '번째 도착!';
    if (a.bday) $('done-title').textContent = '🎂 ' + s.name + '님, 생일 축하해요!' + (r.already ? '' : ' · ' + r.order + '번째 도착');
    $('done-line').textContent = r.state ? '지금 보석 ' + r.state.gems + '개 · 상점에서 꾸며 볼까요?' : '“' + A.line(a) + '”';
    $('done-shop').hidden = !r.shop;
    $('done').hidden = false;
    doneTimer();
  }
  var DONE_MS = 9000;   // 출석 완료 화면이 떠 있는 시간 (아래 진행 바가 줄어듦)
  function doneTimer() {
    clearTimeout(S.doneTimer);
    S.doneTimer = setTimeout(closeDone, DONE_MS);
    S.doneEnd = Date.now() + DONE_MS;
    doneLeft();
    var bar = $('done-bar');
    bar.style.transition = 'none'; bar.style.transform = 'scaleX(1)';
    void bar.offsetWidth;
    bar.style.transition = 'transform ' + DONE_MS + 'ms linear'; bar.style.transform = 'scaleX(0)';
  }
  /** 쉬는 시간 배너 (모니터·관리자에서 시작한 쉬는 시간 · 끝나는 시각 기준으로 1초마다) */
  function drawBreak() {
    var live = S.roster && S.roster.live, now = Date.now() + (S.clockOff || 0);
    var b = live && (live.brks || []).filter(function (x) { return now >= x.s && now < x.e; })[0];
    $('k-break').hidden = !b;
    if (!b) return;
    var sec = Math.ceil((b.e - now) / 1000);
    $('k-break-left').textContent = ('0' + Math.floor(sec / 60)).slice(-2) + ':' + ('0' + sec % 60).slice(-2);
  }
  function closeDone() { clearTimeout(S.doneTimer); S.doneEnd = 0; $('done').hidden = true; }
  /** 출석 완료 화면: 남은 초를 글자로 (진행 바만으로는 알아보기 어려움) */
  function doneLeft() {
    if (!S.doneEnd || $('done').hidden) return;
    var sec = Math.max(0, Math.ceil((S.doneEnd - Date.now()) / 1000));
    $('done-left').textContent = sec + '초 뒤 자동으로 닫혀요 · 화면을 누르면 다시 ' + DONE_MS / 1000 + '초';
  }

  // ───────────────────────────── 보석 상점 ─────────────────────────────
  var C5 = A.C5;
  var RK = window.PMRank;
  var TABS = [
    { k: 'color', t: '모자 색', n: 13, ico: 'shop_hat' },
    { k: 'face', t: '표정', n: 16, ico: 'shop_face' },
    { k: 'prop', t: '손 소품', n: 9, ico: 'shop_prop' },
    { k: 'stage', t: '단계', n: 6, ico: 'shop_level' },
    { k: 'pose', t: '포즈', n: 4, ico: 'shop_pose' }
  ];
  var POSE_NAMES = { idle: '기본', happy: '만세', sit: '착석', wave: '인사', walk: '걷기', peace: '✌️ 브이', heart: '🫶 하트', hero: '🦸 히어로', dance: '🎵 댄스' };
  var SHOP_IDLE_MS = 40000;   // 안 만지고 40초면 닫힘 (앞사람이 그냥 가도 뒷사람이 못 쓰게)
  var SHOP_WARN_MS = 10000;   // 마지막 10초는 주황 경고
  var COLORS = Object.keys(C5.colors).filter(function (k) { return k !== '00_plain'; });
  var FACES = C5.faces.filter(function (k) { return k !== 'BASIC'; });
  var PROPS = Object.keys(C5.props);

  /** 축하 화면이 떠 있는 동안 이 학생의 손 소품·승급 미리보기를 미리 그려 두기 */
  function warmShop(st) {
    if (!st || !st.look) return;
    try { itemsOf('prop', st); itemsOf('stage', st); itemsOf('pose', st); } catch (e) { /* 무시 */ }
  }
  /** 태블릿이 쉬는 동안 상점 그림 파일을 미리 받아 두기 (처음 한 번만 오래 걸림) */
  function preloadAssets() {
    var go = function () { A.preload(A.assetList()); };
    if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 4000 }); else setTimeout(go, 2500);
  }

  function openShop() {
    var L = S.last;
    if (!L || !L.r.shop || !L.r.state) return;
    S.shop = { sid: L.s.id, name: L.s.name, view: null, key: L.r.shop.key, until: L.r.shop.until - 15000, st: L.r.state, tab: 'color', pose: 'idle', trial: null, sel: null, touched: Date.now(), busy: false };
    $('shop').hidden = false;
    $('kiosk').classList.add('blur');
    drawPoses();
    drawShop();
  }
  function closeShop(msg) {
    if (!S.shop) return;
    S.shop = null;
    $('shop').hidden = true;
    $('ks-warn').hidden = true;
    $('ks-av').innerHTML = ''; $('ks-items').innerHTML = '';
    $('kiosk').classList.remove('blur');
    S.last = null;
    if (msg) toast(msg);
    loadRoster(true);
  }
  function shopTick() {
    var sh = S.shop;
    if (!sh) return;
    var now = Date.now();
    if (now > sh.until) return closeShop('상점 시간(10분)이 끝났어요. 다시 꾸미려면 이름을 눌러 주세요.');
    var idle = now - sh.touched;
    if (idle > SHOP_IDLE_MS) return closeShop('한동안 안 만져서 상점을 닫았어요.');
    var warn = $('ks-warn'), wleft = Math.ceil((SHOP_IDLE_MS - idle) / 1000);
    warn.hidden = idle < SHOP_IDLE_MS - SHOP_WARN_MS;
    if (!warn.hidden) warn.textContent = wleft + '초 뒤 상점이 닫혀요 · 계속하려면 화면을 눌러 주세요';
    var left = Math.max(0, Math.ceil((sh.until - now) / 1000));
    $('ks-left').textContent = '상점 남은 시간 ' + Math.floor(left / 60) + ':' + ('0' + left % 60).slice(-2);
  }

  function owned(st, kind, id) {
    var o = st.own;
    if (kind === 'color') return id === '00_plain' || o.c.indexOf(id) >= 0;
    if (kind === 'face') return id === 'BASIC' || o.f.indexOf(id) >= 0;
    if (kind === 'prop') return o.p.indexOf(id) >= 0;
    if (kind === 'stage') return id === 'lv0' || o.s.indexOf(id) >= 0;
    if (kind === 'pose') return id === '' || (o.po || []).indexOf(id) >= 0;
    return false;
  }
  function priceOf(st, kind, id) { return st.price && st.price[id] != null ? st.price[id] : st.prices[kind]; }
  function onSale(st, id) { return !st.sale || st.sale[id] !== false; }
  function statOf(st) { return st.stat || RK.info([0, 0, 0, 0, 0]); }
  function topStage(st) { return 'lv' + statOf(st).tier; }

  /** 다음 단계까지 — 상점 위 진행 막대 (5가지 중 가장 모자란 능력치 기준) */
  function goalOf(st) {
    var s = statOf(st), nx = s.next;
    if (!nx) return { pct: 100, html: '👑 <b>왕관 단계 완성!</b> 최고 단계예요' };
    var prev = s.tiers[s.tier].need, low = Math.min.apply(null, s.stats);
    var pct = Math.max(0, Math.min(100, Math.round((low - prev) / Math.max(1, nx.need - prev) * 100)));
    var most = 0, who = [];
    nx.short.forEach(function (v, k) { if (v > most) { most = v; who = [s.names[k]]; } else if (v && v === most) who.push(s.names[k]); });
    var lack = nx.short.filter(function (v) { return v > 0; }).length;
    return { pct: pct, html: '다음 단계 <b>' + nx.name + '</b>까지 · ' + (lack <= 2 ? who.join('·') + ' <b>' + most + 'P</b> 더!' : '능력치 ' + lack + '가지를 더 모아요') };
  }
  /** 왼쪽 아래 5대 능력치 막대 (다음 단계 기준치까지 · 단계 탭에서 고른 단계가 있으면 그 단계 기준치까지) */
  function drawStats(st, ti) {
    var s = statOf(st), prev = s.tiers[s.tier].need;
    var tgt = ti != null && s.tiers[ti] ? s.tiers[ti] : s.next;   // 기준 단계
    if (tgt && tgt.need <= prev) prev = 0;                          // 이미 지나온 단계: 0부터 그 기준치까지
    var low = Math.min.apply(null, s.stats);
    $('ks-stats').innerHTML = s.names.map(function (nm, k) {
      var v = s.stats[k], goal = tgt ? tgt.need : v;
      var pct = tgt ? Math.max(0, Math.min(100, Math.round((v - prev) / Math.max(1, goal - prev) * 100))) : 100;
      var cls = tgt && v === low && v < goal ? ' low' : v >= goal ? ' full' : '';
      return '<div class="ks-st' + cls + '"><span>' + RK.statIcon(nm, 'ks-ico') + nm + '</span><i><i style="width:' + pct + '%"></i></i><b>' + v + (tgt ? '<small>/' + goal + '</small>' : '') + '</b></div>';
    }).join('');
  }

  /** 단계 탭에서 고른 '미리 보는 단계'를 입힌 기본 모습 (다른 탭으로 가도 그 단계로 계속 미리 봄) */
  function viewLook(st) {
    var lk = Object.assign({}, st.look), v = S.shop && S.shop.view;
    if (v) { lk.stage = v; if (v === 'lv0') lk.prop = ''; else if (!lk.prop) lk.prop = st.own.p[0] || 'e7_gem'; }
    return lk;
  }
  /** 지금 화면에 보여 줄 모습 */
  function curLook() { var sh = S.shop; return sh.trial || viewLook(sh.st); }
  /** 고른 물건을 지금 모습에 입혀 본 모습 */
  function trialOf(st, kind, id) {
    var lk = viewLook(st);
    if (kind === 'color') lk.color = id;
    if (kind === 'face') lk.face = id;
    if (kind === 'prop') { lk.prop = id; if (lk.stage === 'lv0') lk.stage = 'lv1'; }
    if (kind === 'stage') { lk.stage = id; if (id === 'lv0') lk.prop = ''; else if (!lk.prop) lk.prop = st.own.p[0] || 'e7_gem'; }
    if (kind === 'pose') lk.pose = id;
    return lk;
  }

  function drawShop() {
    var sh = S.shop, st = sh.st;
    $('ks-name').textContent = sh.name || st.name;
    $('ks-stage').textContent = RK.tierName(statOf(st).tier) + ' 단계' + (statOf(st).tier ? '' : ' (개강 기본)');
    drawStats(st);
    $('ks-gems').textContent = st.gems;
    var rate = Math.round(st.collect.have / Math.max(1, st.collect.total) * 100);
    $('ks-rate').textContent = rate + '%';
    $('ks-have').textContent = st.collect.have + ' / ' + st.collect.total + '개 모음';
    var g = goalOf(st);
    $('ks-goal').innerHTML = g.html;
    $('ks-bar').style.width = g.pct + '%';
    drawPreview();
    // 탭
    var tabs = $('ks-tabs');
    tabs.innerHTML = '';
    TABS.forEach(function (t) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'ks-tab' + (sh.tab === t.k ? ' on' : '');
      b.innerHTML = '<img class="ks-tab-ico" src="img/ui/' + t.ico + '.webp" alt="">' + t.t;
      b.addEventListener('click', function () { sh.tab = t.k; drawShop(); });
      tabs.appendChild(b);
    });
    // 물건
    var box = $('ks-items');
    box.innerHTML = '';
    box.className = 'ks-items k-' + sh.tab;
    itemsOf(sh.tab, st).map(function (it) {
      // 시트 '상점' 탭의 물건별 가격 · 판매 여부
      it.price = priceOf(st, it.kind, it.id) || 0;
      if (!it.lock && !owned(st, it.kind, it.id) && !onSale(st, it.id)) it.lock = '지금은 안 팔아요';
      return it;
    }).filter(function (it) { return !(it.lock === '지금은 안 팔아요' && sh.tab !== 'stage'); }).forEach(function (it) {
      var b = document.createElement('button');
      b.type = 'button';
      var have = it.kind === 'stage' ? it.tier !== 'next' : owned(st, it.kind, it.id);
      var wearing = it.wearing;
      b.className = 'ks-item' + (have ? ' have' : '') + (wearing ? ' wearing' : '') + (sh.sel && sh.sel.kind === it.kind && sh.sel.id === it.id ? ' sel' : '') + (it.lock ? ' lock' : '');
      b.innerHTML = '<span class="ks-thumb">' + it.thumb + '</span><span class="ks-iname">' + A.esc(it.name) + '</span>' +
        '<span class="ks-price">' + (it.tier ? (it.tier === 'now' ? '지금 단계' : it.tier === 'past' ? '지나옴 ✓' : '🔒 능력치로 열림') : wearing ? '착용 중' : have ? '보유' : it.lock ? '🔒 ' + A.esc(it.lock) : '💎 ' + it.price) + '</span>';
      b.addEventListener('click', function () { choose(it); });
      box.appendChild(b);
    });
  }

  function itemsOf(tab, st) {
    var L = st.look;
    if (tab === 'color') return ['00_plain'].concat(COLORS).map(function (id) {
      return { kind: 'color', id: id, name: A.colorName(id), price: st.prices.color, wearing: L.color === id, thumb: '<i class="ks-sw" style="background:' + A.colorSwatch(id) + '"></i>' };
    });
    if (tab === 'face') return ['BASIC'].concat(FACES).map(function (id) {
      return { kind: 'face', id: id, name: id === 'BASIC' ? '기본' : id, price: st.prices.face, wearing: L.face === id, thumb: '<img alt="" src="img/c5/faces/mbti_' + id + '.webp" onload="this.classList.add(\'ok\')">' };
    });
    if (tab === 'prop') return PROPS.map(function (id) {
      var tl = trialOf(st, 'prop', id);
      return { kind: 'prop', id: id, name: A.propName(id), price: st.prices.prop, wearing: L.stage !== 'lv0' && L.prop === id, lock: statOf(st).tier ? '' : '원석 단계부터',
        thumb: A.svg({ look: tl }, { res: 220, pose: A.propPose(tl) }) };
    });
    if (tab === 'pose') return [''].concat(A.SHOW_POSES).map(function (id) {
      return { kind: 'pose', id: id, name: id ? A.poseName(id) : '기본 (해제)', price: 0, wearing: (L.pose || '') === id,
        thumb: A.svg({ look: trialOf(st, 'pose', id) }, { pose: id || 'idle', res: 220 }) };
    });
    // 단계: 사지 않음 — 5대 능력치가 모두 기준치를 넘으면 무료로 (미리 보기만 가능)
    var s = statOf(st);
    return s.tiers.map(function (t, i) {
      return { kind: 'stage', id: t.code, name: t.name + (i ? ' · 모두 ' + t.need + 'P' : ' (개강 기본)'), price: 0, wearing: i === s.tier,
        tier: i <= s.tier ? (i === s.tier ? 'now' : 'past') : 'next',
        thumb: A.svg({ look: trialOf(st, 'stage', t.code) }, { res: 220, pose: A.propPose(trialOf(st, 'stage', t.code)) }) };
    });
  }

  function choose(it) {
    var sh = S.shop, st = sh.st;
    // 잠긴 것도 미리 보기는 됨 (사기·입기 버튼만 막힘)
    if (it.kind === 'stage') sh.view = it.id === st.look.stage ? null : it.id;
    sh.sel = { kind: it.kind, id: it.id, lock: it.lock || '' };
    sh.trial = it.kind === 'stage' ? null : trialOf(st, it.kind, it.id);
    // 포즈를 고르면 그 포즈로, 소품·승급을 고르면 소품이 제일 잘 보이는 기본 자세로
    if (it.kind === 'pose') { sh.pose = it.id || 'idle'; drawPoses(); }
    else if (it.kind === 'prop' || it.kind === 'stage') { sh.pose = A.propPose(curLook()); drawPoses(); }
    else if (sh.pose === 'sit' || sh.pose === 'walk') { sh.pose = 'idle'; drawPoses(); }
    drawShop();
  }

  function drawPoses() {
    var box = $('ks-poses');
    box.innerHTML = '';
    var sh = S.shop, lk = curLook();
    var list = A.FREE_POSES.slice();
    if (lk.pose) list.push(lk.pose);                         // 입어 보는(또는 장착한) 뽐내기 포즈
    if (A.SHOW_POSES.indexOf(sh.pose) >= 0 && list.indexOf(sh.pose) < 0) sh.pose = 'idle';
    list.forEach(function (p) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'ks-pose' + (S.shop.pose === p ? ' on' : '');
      b.textContent = POSE_NAMES[p];
      b.addEventListener('click', function () { S.shop.pose = p; drawPoses(); drawPreview(); });
      box.appendChild(b);
    });
  }

  /** "베이지 모자 · ISTP 표정 · Lv1" — 낱말이 줄 중간에서 끊기지 않게 */
  function descHtml(lk) {
    return A.describe({ look: lk }).split(' · ').map(function (t) { return '<span class="nw">' + A.esc(t) + '</span>'; }).join(' · ');
  }

  function drawPreview() {
    var sh = S.shop, st = sh.st;
    var lk = curLook();
    var vti = sh.view ? Number(sh.view.charAt(2)) : null;
    var viewHint = sh.view ? '<em class="ks-hint">' + A.esc(RK.tierName(vti)) + ' 단계로 미리 보는 중 · 단계 탭에서 \'지금 단계\'를 누르면 돌아가요</em>' : '';
    $('ks-av').innerHTML = A.svg({ look: lk }, { pose: sh.pose });
    var btn = $('ks-buy'), tip = $('ks-try');
    var propHint = lk.prop && lk.stage !== 'lv0' && (sh.pose === 'peace' || sh.pose === 'heart') ? '<em class="ks-hint">이 포즈는 두 손을 써서 소품을 잠깐 내려놔요</em>' : '';
    drawStats(st, vti);
    if (!sh.sel) {
      btn.disabled = true; btn.className = 'ks-buy'; btn.textContent = '오른쪽에서 고르면 미리 입어 볼 수 있어요';
      tip.innerHTML = descHtml(lk) + propHint + viewHint;
      return;
    }
    var it = sh.sel;
    if (it.kind === 'stage') {   // 단계는 사는 게 아니라 능력치로 열림
      var ti = Number(it.id.charAt(2)), s = statOf(st);
      tip.innerHTML = '<span>미리 보는 중</span> · ' + A.esc(RK.tierName(ti)) + ' 단계';
      btn.disabled = true; btn.className = 'ks-buy wear';
      btn.textContent = ti === s.tier ? '지금 단계예요' : ti < s.tier ? '이미 지나온 단계예요' : '능력치 5가지가 모두 ' + s.tiers[ti].need + 'P면 열려요 (무료)';
      return;
    }
    var have = owned(st, it.kind, it.id), price = priceOf(st, it.kind, it.id);
    var same = JSON.stringify(wearLook(st)) === JSON.stringify(st.look) || (it.kind === 'pose' && (st.look.pose || '') === it.id);
    tip.innerHTML = '<span>미리 입어 보는 중</span> · ' + descHtml(lk) + propHint + viewHint;
    if (it.lock && !have) {
      btn.disabled = true; btn.className = 'ks-buy short';
      btn.textContent = it.lock === '원석 단계부터' ? '🔒 손 소품은 원석 단계부터 살 수 있어요' : '🔒 ' + it.lock;
      return;
    }
    if (sh.busy) { btn.disabled = true; btn.className = 'ks-buy busy'; btn.textContent = '처리 중…'; return; }
    if (have) {
      btn.disabled = same || sh.busy; btn.className = 'ks-buy wear';
      btn.textContent = same ? (it.kind === 'pose' ? '지금 대표 포즈예요' : '지금 입고 있어요') : it.kind === 'pose' ? (it.id ? '대표 포즈로 정하기' : '대표 포즈 해제하기') : '이걸로 갈아입기';
    } else {
      var short = price - st.gems;
      btn.disabled = short > 0 || sh.busy; btn.className = 'ks-buy' + (short > 0 ? ' short' : ' go');
      btn.textContent = short > 0 ? '보석이 ' + short + '개 모자라요' : '💎 ' + price + '개로 ' + (it.kind === 'pose' ? '사고 대표 포즈로' : '사고 입기');
    }
  }

  /** 실제로 입을 모습: 미리 보던 단계 말고 내 진짜 단계로 */
  function wearLook(st) {
    var lk = Object.assign({}, S.shop.trial || st.look);
    lk.stage = st.look.stage;
    if (lk.stage === 'lv0') lk.prop = '';
    return lk;
  }
  function buyOrWear() {
    var sh = S.shop;
    if (!sh || !sh.sel || sh.busy) return;
    var st = sh.st, it = sh.sel, have = owned(st, it.kind, it.id);
    sh.busy = true; drawPreview();
    var req = have
      ? client.call('kEquip', { sid: sh.sid, shop: sh.key, look: wearLook(st) })
      : client.call('kBuy', { sid: sh.sid, shop: sh.key, kind: it.kind, id: it.id });
    req.then(function (r) {
      if (!S.shop) return;
      // 손 소품·승급은 기본 자세에서만 보이므로, 산 물건이 보이게 자세를 고름
      sh.st = r.state; sh.sel = null; sh.trial = null;
      sh.pose = it.kind === 'pose' ? (it.id || 'idle') : (it.kind === 'prop' || it.kind === 'stage') ? A.propPose(viewLook(r.state)) : 'happy';
      drawPoses(); drawShop();
      if (it.kind === 'pose') celebrate(!it.id ? '대표 포즈를 해제했어요' : have ? '대표 포즈를 바꿨어요! 수업 전 로비에서 뽐내요 💃' : '샀어요! 수업 전 로비에서 뽐내요 💃 (💎 ' + r.state.gems + '개 남음)');
      else celebrate(have ? '갈아입었어요! 모니터에도 곧 보여요 ✨' : '샀어요! 💎 ' + r.state.gems + '개 남았어요');
    }).catch(function (e) {
      if (e.code === 'SHOP_CLOSED' || e.code === 'INVALID_TOKEN') return closeShop(PM.errText(e));
      toast(PM.errText(e));
    }).then(function () { if (S.shop) { sh.busy = false; drawPreview(); } });
  }
  function celebrate(msg) {
    var av = $('ks-av');
    av.classList.remove('yay'); void av.offsetWidth; av.classList.add('yay');
    toast(msg);
  }

  /** 공용 태블릿 보호: 길게 눌러 저장·드래그·우클릭·인쇄 막기, 화면을 떠나면 상점 닫기 */
  function guard() {
    ['contextmenu', 'dragstart', 'selectstart'].forEach(function (ev) { document.addEventListener(ev, function (e) { if (!(e.target && e.target.nodeName === 'INPUT')) e.preventDefault(); }); });
    // 두 손가락 확대 막기 (아이패드 사파리는 user-scalable=no를 무시함)
    ['gesturestart', 'gesturechange'].forEach(function (ev) { document.addEventListener(ev, function (e) { e.preventDefault(); }, { passive: false }); });
    document.addEventListener('touchmove', function (e) { if (e.touches && e.touches.length > 1) e.preventDefault(); }, { passive: false });
    // 뒤로가기(가장자리 스와이프·뒤로 버튼)로 입구 화면을 벗어나지 않게: 한 칸 쌓아 두고, 뒤로 가면 다시 쌓음
    if (window.top === window) try {   // 테스트 페이지(iframe) 안에서는 쓰지 않음
      history.pushState({ kiosk: 1 }, '', location.href);
      window.addEventListener('popstate', function () {
        history.pushState({ kiosk: 1 }, '', location.href);
        if (S.shop) closeShop('');
        else resetSign();
      });
    } catch (e) { /* 무시 */ }
    document.addEventListener('visibilitychange', function () { if (document.hidden) closeShop(''); });
    window.addEventListener('keydown', function (e) {
      var k = (e.key || '').toLowerCase();
      if (k === 'printscreen' || ((e.ctrlKey || e.metaKey) && ['s', 'p'].indexOf(k) >= 0)) e.preventDefault();
    });
  }

  // ───────────────────────────── 설정 ─────────────────────────────
  function openMenu() {
    var box = $('menu-classes');
    box.innerHTML = '';
    S.classes.forEach(function (c) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'k-menu-item' + (c.id === S.classId ? ' on' : '');
      b.textContent = c.name + ' · ' + c.daysText;
      b.addEventListener('click', function () { S.classId = c.id; PM.store(CLASS_KEY, c.id); $('menu').hidden = true; loadRoster(false); });
      box.appendChild(b);
    });
    $('menu').hidden = false;
  }
  function longPress(el, ms, fn) {
    var t = null;
    var startP = function (e) { e.preventDefault(); t = setTimeout(fn, ms); el.classList.add('pressing'); };
    var stop = function () { clearTimeout(t); el.classList.remove('pressing'); };
    el.addEventListener('pointerdown', startP);
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { el.addEventListener(ev, stop); });
  }
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast.t);
    toast.t = setTimeout(function () { t.classList.remove('show'); }, 2600);
  }

  boot();
})();
