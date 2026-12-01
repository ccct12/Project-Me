/* PROJECT ME — 입구 태블릿 출석 + 보석 상점
 * 이름 누르기(아이디) → 생년월일 6자리(비밀번호) → 출석 완료 (캐릭터와 한마디) → 💎 보석 상점(본인만, 10분)
 * 이미 출석한 사람도 이름을 누르고 인증번호를 넣으면 상점에 들어갈 수 있습니다.
 * 이 화면은 강사·기기 계정으로 로그인한 기기에서만 열리므로 교육장 밖에서는 출석할 수 없습니다.
 * 설정(반 바꾸기·로그아웃): 왼쪽 위 ◆를 2초 동안 누르기
 * 미리보기: kiosk.html?mock  (생년월일 아무 6자리, 000000 = 틀린 비밀번호)
 */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var A = window.PMAvatar;
  var client = new PM.Client('kiosk');
  var CLASS_KEY = 'pm_kiosk_class_v1';

  var S = { classId: PM.store(CLASS_KEY) || '', classes: [], roster: null, pick: null, pin: '', busy: false, doneTimer: null, last: null, shop: null };
  A.setRes(480);
  var PIN_LEN = 6;   // 비밀번호 = 생년월일 6자리

  function boot() {
    buildPad();
    $('pin-cancel').addEventListener('click', closePin);
    $('done-ok').addEventListener('click', closeDone);
    $('done-shop').addEventListener('click', function () { closeDone(); openShop(); });
    $('ks-close').addEventListener('click', function () { closeShop(''); });
    $('ks-buy').addEventListener('click', buyOrWear);
    ['pointerdown', 'keydown'].forEach(function (ev) { document.addEventListener(ev, function () { if (S.shop) S.shop.touched = Date.now(); }, true); });
    setInterval(shopTick, 1000);
    guard();
    $('menu-close').addEventListener('click', function () { $('menu').hidden = true; });
    $('menu-logout').addEventListener('click', function () { client.logout().then(function () { location.reload(); }); });
    longPress($('logo'), 2000, openMenu);
    document.addEventListener('keydown', function (e) {
      if ($('pin').hidden) return;
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('del');
      else if (e.key === 'Escape') closePin();
    });
    setInterval(function () { if (!$('kiosk').hidden && $('pin').hidden && $('done').hidden && !S.shop) loadRoster(true); }, 30000);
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
    return client.call('kRoster', { classId: S.classId }).then(function (r) {
      S.roster = r;
      if (!S.classId) { S.classId = r.cls.id; PM.store(CLASS_KEY, r.cls.id); }
      draw();
    }).catch(function (e) {
      if (e.code === 'INVALID_TOKEN' || e.code === 'DEVICE_ONLY') return showLogin(PM.errText(e));
      if (e.code === 'FORBIDDEN') { S.classId = ''; PM.store(CLASS_KEY, null); return loadRoster(quiet); }
      if (!quiet) toast(PM.errText(e));
    });
  }

  function draw() {
    var r = S.roster;
    $('k-class').textContent = r.cls.name + (r.cls.isClassDay ? '' : ' · 수업 없는 날');
    $('k-theme').textContent = r.theme.title || r.theme.theme;
    $('k-date').textContent = PM.kDate(r.date);
    var came = r.students.filter(function (s) { return s.order; }).length;
    $('k-count').textContent = came;
    $('k-total').textContent = r.students.length;
    var grid = $('grid');
    grid.innerHTML = '';
    if (!r.students.length) {
      grid.innerHTML = '<p class="k-empty">이 반에 등록된 수강생이 없어요.<br>관리자 화면 → 수강생에서 추가하세요.</p>';
      return;
    }
    r.students.forEach(function (s) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'k-name' + (s.order ? ' done' : '');
      b.innerHTML = '<span class="k-name-t">' + A.esc(s.name) + '</span>' +
        (s.tag ? '<span class="k-name-tag">' + A.esc(s.tag) + '</span>' : '') +
        (s.order ? '<span class="k-name-ok">✓ ' + s.order + '번째 · 💎 상점</span>' : '');
      b.addEventListener('click', function () { openPin(s); });
      grid.appendChild(b);
    });
  }

  // ───────────────────────────── 인증번호 ─────────────────────────────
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
  function openPin(s) {
    S.pick = s; S.pin = '';
    $('pin-name').textContent = s.name + (s.tag ? ' (' + s.tag + ')' : '');
    $('pin').querySelector('.k-pin-sub').textContent = s.order ? '생년월일 6자리 · 보석 상점 들어가기' : '생년월일 6자리 (예: 990126)';
    $('pin-err').textContent = '';
    dots();
    $('pin').hidden = false;
  }
  function closePin() { $('pin').hidden = true; S.pick = null; S.pin = ''; }
  function dots() {
    Array.prototype.forEach.call($('pin-dots').children, function (d, i) { d.className = i < S.pin.length ? 'on' : ''; });
  }
  function press(k) {
    if (S.busy || !S.pick) return;
    if (k === 'del') S.pin = S.pin.slice(0, -1);
    else if (k === 'clear') S.pin = '';
    else if (S.pin.length < PIN_LEN) S.pin += k;
    $('pin-err').textContent = '';
    dots();
    if (S.pin.length === PIN_LEN) submit();
  }
  function submit() {
    S.busy = true;
    $('pin-dots').classList.add('wait');
    var s = S.pick;
    client.call('kCheckin', { sid: s.id, pin: S.pin, classId: S.classId }).then(function (r) {
      closePin();
      S.last = { s: s, r: r };
      warmShop(r.state);
      if (r.already && s.order) openShop(); else showDone(s, r);
      loadRoster(true);
    }).catch(function (e) {
      S.pin = '';
      dots();
      $('pin-err').textContent = PM.errText(e);
      $('pin-dots').classList.add('shake');
      setTimeout(function () { $('pin-dots').classList.remove('shake'); }, 500);
      if (e.code === 'INVALID_TOKEN' || e.code === 'DEVICE_ONLY') { closePin(); showLogin(PM.errText(e)); }
    }).then(function () { S.busy = false; $('pin-dots').classList.remove('wait'); });
  }

  // ───────────────────────────── 출석 완료 ─────────────────────────────
  function showDone(s, r) {
    var a = r.avatar || { id: s.id, name: s.name };
    var rank = r.order <= 3 ? r.order : 0;
    $('done-av').innerHTML = A.svg(a, { rank: rank, pose: 'happy' });
    if (r.already) {
      $('done-title').textContent = s.name + '님은 이미 출석했어요';
      $('done-sub').textContent = '오늘 ' + r.order + '번째로 도착했어요';
    } else {
      $('done-title').textContent = s.name + '님, ' + r.order + '번째 도착!';
      var sub = ['💎 +' + r.points + ' 보석'];
      if (rank) sub.push(['🥇 금왕관', '🥈 은왕관', '🥉 동왕관'][rank - 1]);
      if (r.first) sub.push('🎁 첫 출석 선물 포함');
      $('done-sub').textContent = sub.join(' · ');
    }
    $('done-line').textContent = r.state ? '지금 보석 ' + r.state.gems + '개 · 상점에서 꾸며 볼까요?' : '“' + A.line(a) + '”';
    $('done-shop').hidden = !r.shop;
    $('done').hidden = false;
    clearTimeout(S.doneTimer);
    S.doneTimer = setTimeout(closeDone, 9000);
  }
  function closeDone() { clearTimeout(S.doneTimer); $('done').hidden = true; }

  // ───────────────────────────── 보석 상점 ─────────────────────────────
  var C5 = A.C5;
  var TABS = [
    { k: 'color', t: '🎨 모자 색', n: 13 },
    { k: 'face', t: '😊 표정', n: 16 },
    { k: 'prop', t: '✨ 손 소품', n: 9 },
    { k: 'stage', t: '🚀 승급', n: 3 }
  ];
  var POSE_NAMES = { idle: '기본', happy: '만세', sit: '착석', wave: '인사', walk: '걷기' };
  var SHOP_IDLE_MS = 60000;
  var COLORS = Object.keys(C5.colors).filter(function (k) { return k !== '00_plain'; });
  var FACES = C5.faces.filter(function (k) { return k !== 'BASIC'; });
  var PROPS = Object.keys(C5.props);

  /** 축하 화면이 떠 있는 동안 이 학생의 손 소품·승급 미리보기를 미리 그려 두기 */
  function warmShop(st) {
    if (!st || !st.look) return;
    try { itemsOf('prop', st); itemsOf('stage', st); } catch (e) { /* 무시 */ }
  }
  /** 태블릿이 쉬는 동안 상점 그림 파일을 미리 받아 두기 (처음 한 번만 오래 걸림) */
  function preloadAssets() {
    var go = function () { A.preload(A.assetList()); };
    if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 4000 }); else setTimeout(go, 2500);
  }

  function openShop() {
    var L = S.last;
    if (!L || !L.r.shop || !L.r.state) return;
    S.shop = { sid: L.s.id, key: L.r.shop.key, until: L.r.shop.until - 15000, st: L.r.state, tab: 'color', pose: 'idle', trial: null, sel: null, touched: Date.now(), busy: false };
    $('shop').hidden = false;
    $('kiosk').classList.add('blur');
    drawPoses();
    drawShop();
  }
  function closeShop(msg) {
    if (!S.shop) return;
    S.shop = null;
    $('shop').hidden = true;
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
    if (now - sh.touched > SHOP_IDLE_MS) return closeShop('한동안 안 만져서 상점을 닫았어요.');
    var left = Math.max(0, Math.ceil((sh.until - now) / 1000));
    $('ks-left').textContent = '상점 남은 시간 ' + Math.floor(left / 60) + ':' + ('0' + left % 60).slice(-2);
  }

  function owned(st, kind, id) {
    var o = st.own;
    if (kind === 'color') return id === '00_plain' || o.c.indexOf(id) >= 0;
    if (kind === 'face') return id === 'BASIC' || o.f.indexOf(id) >= 0;
    if (kind === 'prop') return o.p.indexOf(id) >= 0;
    if (kind === 'stage') return id === 'lv0' || o.s.indexOf(id) >= 0;
    return false;
  }
  function priceOf(st, kind, id) { return st.price && st.price[id] != null ? st.price[id] : kind === 'stage' ? st.prices[id] : st.prices[kind]; }
  function onSale(st, id) { return !st.sale || st.sale[id] !== false; }
  function topStage(st) { return ['lv3', 'lv2', 'lv1'].find(function (x) { return st.own.s.indexOf(x) >= 0; }) || 'lv0'; }

  /** 다음 목표(승급)까지 남은 보석 — 상점 위 진행 막대 */
  function goalOf(st) {
    var top = topStage(st);
    if (top === 'lv3') return { pct: Math.round(st.collect.have / Math.max(1, st.collect.total) * 100), html: '🏆 <b>Lv3 완성!</b> 이제 전부 모으기에 도전' };
    var next = { lv0: 'lv1', lv1: 'lv2', lv2: 'lv3' }[top];
    var cost = next === 'lv1' ? st.prices.prop : priceOf(st, 'stage', next);
    var label = next === 'lv1' ? '첫 손 소품 → Lv1' : (next === 'lv2' ? 'Lv2' : 'Lv3');
    var need = Math.max(0, cost - st.gems);
    var pct = Math.min(100, Math.round(st.gems / Math.max(1, cost) * 100));
    return { pct: pct, html: need ? '다음 목표 <b>' + label + '</b>까지 💎 <b>' + need + '</b>개' : '💎 <b>' + label + '</b> 지금 살 수 있어요!' };
  }

  /** 고른 물건을 지금 모습에 입혀 본 모습 */
  function trialOf(st, kind, id) {
    var lk = Object.assign({}, st.look);
    if (kind === 'color') lk.color = id;
    if (kind === 'face') lk.face = id;
    if (kind === 'prop') { lk.prop = id; if (lk.stage === 'lv0') lk.stage = topStage(st) === 'lv0' ? 'lv1' : topStage(st); }
    if (kind === 'stage') { lk.stage = id; if (id === 'lv0') lk.prop = ''; else if (!lk.prop) lk.prop = st.own.p[0] || 'e7_gem'; }
    return lk;
  }

  function drawShop() {
    var sh = S.shop, st = sh.st;
    $('ks-name').textContent = st.name;
    $('ks-stage').textContent = A.stageName(st.look.stage) + (st.look.stage === 'lv0' ? ' (개강 기본)' : '');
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
      b.textContent = t.t;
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
      var have = owned(st, it.kind, it.id);
      var wearing = it.wearing;
      b.className = 'ks-item' + (have ? ' have' : '') + (wearing ? ' wearing' : '') + (sh.sel && sh.sel.kind === it.kind && sh.sel.id === it.id ? ' sel' : '') + (it.lock ? ' lock' : '');
      b.innerHTML = '<span class="ks-thumb">' + it.thumb + '</span><span class="ks-iname">' + A.esc(it.name) + '</span>' +
        '<span class="ks-price">' + (wearing ? '착용 중' : have ? '보유' : it.lock ? '🔒 ' + A.esc(it.lock) : '💎 ' + it.price) + '</span>';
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
      return { kind: 'prop', id: id, name: A.propName(id), price: st.prices.prop, wearing: L.stage !== 'lv0' && L.prop === id, thumb: A.svg({ look: trialOf(st, 'prop', id) }, { res: 220 }) };
    });
    var need = { lv1: '손 소품을 처음 사면 열려요', lv2: 'Lv1 먼저', lv3: 'Lv2 먼저' };
    return ['lv0', 'lv1', 'lv2', 'lv3'].map(function (id, i) {
      var have = owned(st, 'stage', id);
      var prev = i <= 1 ? true : owned(st, 'stage', ['lv0', 'lv1', 'lv2'][i - 1]);
      var lock = !have && (id === 'lv1' || !prev) ? need[id] : '';
      return { kind: 'stage', id: id, name: id === 'lv0' ? '스타터 (천 모자)' : id === 'lv1' ? 'Lv1 보석 모자' : id === 'lv2' ? 'Lv2 스카프·가방' : 'Lv3 망토·고글', price: st.prices[id] || 0, wearing: L.stage === id, lock: lock,
        thumb: A.svg({ look: trialOf(st, 'stage', id) }, { res: 220 }) };
    });
  }

  function choose(it) {
    var sh = S.shop, st = sh.st;
    if (it.lock) { toast(it.lock === '손 소품을 처음 사면 열려요' ? '손 소품을 하나 사면 Lv1 보석 모자로 바뀌어요!' : it.lock === '지금은 안 팔아요' ? it.lock : it.lock + ' 열어야 해요.'); return; }
    sh.sel = { kind: it.kind, id: it.id };
    sh.trial = trialOf(st, it.kind, it.id);
    // 손 소품은 '기본' 자세 그림에만 있어요 → 소품·승급을 고르면 기본 자세로
    if (it.kind === 'prop' || it.kind === 'stage' || sh.pose === 'sit' || sh.pose === 'walk') { sh.pose = 'idle'; drawPoses(); }
    drawShop();
  }

  function drawPoses() {
    var box = $('ks-poses');
    box.innerHTML = '';
    A.POSES.forEach(function (p) {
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
    var lk = sh.trial || st.look;
    $('ks-av').innerHTML = A.svg({ look: lk }, { pose: sh.pose });
    var btn = $('ks-buy'), tip = $('ks-try');
    var propHint = lk.prop && lk.stage !== 'lv0' && sh.pose !== 'idle' ? '<em class="ks-hint">손 소품은 <b>기본</b> 자세에서 보여요</em>' : '';
    if (!sh.sel) {
      btn.disabled = true; btn.className = 'ks-buy'; btn.textContent = '오른쪽에서 고르면 미리 입어 볼 수 있어요';
      tip.innerHTML = descHtml(st.look) + propHint;
      return;
    }
    var it = sh.sel, have = owned(st, it.kind, it.id), price = priceOf(st, it.kind, it.id);
    var same = JSON.stringify(lk) === JSON.stringify(st.look);
    tip.innerHTML = '<span>미리 입어 보는 중</span> · ' + descHtml(lk) + propHint;
    if (sh.busy) { btn.disabled = true; btn.className = 'ks-buy busy'; btn.textContent = '처리 중…'; return; }
    if (have) {
      btn.disabled = same || sh.busy; btn.className = 'ks-buy wear';
      btn.textContent = same ? '지금 입고 있어요' : '이걸로 갈아입기';
    } else {
      var short = price - st.gems;
      btn.disabled = short > 0 || sh.busy; btn.className = 'ks-buy' + (short > 0 ? ' short' : ' go');
      btn.textContent = short > 0 ? '보석이 ' + short + '개 모자라요' : '💎 ' + price + '개로 사고 입기';
    }
  }

  function buyOrWear() {
    var sh = S.shop;
    if (!sh || !sh.sel || sh.busy) return;
    var st = sh.st, it = sh.sel, have = owned(st, it.kind, it.id);
    sh.busy = true; drawPreview();
    var req = have
      ? client.call('kEquip', { sid: sh.sid, shop: sh.key, look: sh.trial })
      : client.call('kBuy', { sid: sh.sid, shop: sh.key, kind: it.kind, id: it.id });
    req.then(function (r) {
      if (!S.shop) return;
      // 손 소품·승급은 기본 자세에서만 보이므로, 산 물건이 보이게 자세를 고름
      sh.st = r.state; sh.sel = null; sh.trial = null; sh.pose = (it.kind === 'prop' || it.kind === 'stage') ? 'idle' : 'happy';
      drawPoses(); drawShop();
      celebrate(have ? '갈아입었어요! 모니터에도 곧 보여요 ✨' : '샀어요! 💎 ' + r.state.gems + '개 남았어요');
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
    ['contextmenu', 'dragstart', 'selectstart'].forEach(function (ev) { document.addEventListener(ev, function (e) { e.preventDefault(); }); });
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
