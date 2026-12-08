/* PROJECT ME — 캐릭터 그리기 (보석 상점 꾸미기 방식)
 *
 * 모두 개강 첫날 같은 '민무늬 스타터'(lv0 · 베이지 · 기본 표정 · 빈손)로 시작하고,
 * 출석으로 모은 보석으로 입구 태블릿 상점에서 꾸밉니다.
 *   look = { stage: 'lv0'~'lv3', color: '00_plain' | '00_rough'~'12_turquoise', face: 'BASIC' | 'ENFP'…, prop: '' | 'e1_journal'…, pose: '' | 'peace'… }
 *   · color → 모자(·스카프·망토)의 파란 부분을 그 색으로 바꿔 칠함
 *   · face  → 흰 바탕 표정 그림을 곱하기(multiply)로 얼굴에 합성
 *   · prop  → 손에 든 소품 (lv1 이상). 기본 자세는 소품을 든 그림(bases/), 다른 자세는 소품 그림(props/)을 손 위치에 겹침
 *   · pose  → 상점에서 산 '대표 포즈' (수업 전·후 로비에서 가끔 뽐냄)
 *   · stage → lv0 천 베레모 · lv1 보석 베레모 · lv2 스카프·가방 · lv3 망토·고글·나침반
 * 자세: 무료 idle · happy · sit · wave · walk / 유료 뽐내기 peace · heart · hero · dance
 * 생일(av.bday)이면 생일 전용 통짜 그림(poses_birthday/ · 딸기핑크 생일 베레모)으로 바꿔 그림
 *   (모자를 따로 겹치지 않음 · 표정 좌표는 C5.anchorsBday · 모자 색은 생일 그림 그대로)
 *
 * 그림은 캔버스에서 한 번 만들어 기억해 둡니다 (같은 모습·자세는 다시 안 그림).
 * svg(av, opts)는 <canvas> HTML을 바로 돌려주고, 화면에 붙으면 기억한 그림을 복사해 칠합니다.
 * (PNG로 바꾸는 과정은 컴퓨터에 따라 1장에 2~3초 걸려서 쓰지 않음)
 */
(function (global) {
  'use strict';

  var C5 = global.PM_C5 || { anchors: {}, colors: {}, props: {}, faces: [], w: 512, h: 640, foot: 0.94 };
  // 생일 전용 그림(poses_birthday/)은 옛 그림체라 12/8 v2 그림과 안 맞아 잠시 끔 → 생일에도 평소 그림 (새 생일 그림이 오면 C5.anchorsBday로 다시 켬)
  var BDAY = {};
  var IMG = global.PM_IMG_BASE || 'img/';
  var STARTER = { stage: 'lv0', color: '00_plain', face: 'BASIC', prop: '', pose: '' };
  var STAGE_NAME = { lv0: '스타터', lv1: '원석', lv2: '연마', lv3: '세공', lv4: '광채', lv5: '왕관' };
  // 그림이 있는 단계. 광채(lv4)·왕관(lv5) 그림이 오면 여기에 추가 → 그 전에는 세공(lv3) 그림으로 그림
  var ART = { lv0: 1, lv1: 1, lv2: 1, lv3: 1, lv4: 1, lv5: 1 };
  function artStage(st) { var n = Number(String(st).charAt(2)) || 0; for (; n > 0; n--) if (ART['lv' + n]) return 'lv' + n; return 'lv0'; }
  var FREE_POSES = ['idle', 'happy', 'sit', 'wave', 'walk'];
  var SHOW_POSES = ['peace', 'heart', 'hero', 'dance'];
  var POSES = FREE_POSES.concat(SHOW_POSES);
  var SHOW = {   // 유료 뽐내기 포즈: 이름 · 머리 위 이모트
    peace: { name: '브이 포즈', emo: '✌️' },
    heart: { name: '머리 위 하트', emo: '💖' },
    hero: { name: '당당 히어로', emo: '✨' },
    dance: { name: '신나는 댄스', emo: '🎵' }
  };
  // 시즌 한정 손 소품 (그림은 props/에만 있음 — 판매는 시트 '상점' 탭에서 켜고 끔)
  // 12/8 v2 그림: s1~s5는 5대 능력치 소품으로 바뀜 (파일 이름은 그대로)
  var SEASON = { s1_star: '빛의 별빛 촛불', s2_pouch: '원석 보석 주머니', s3_egg: '지혜의 보석 두루마리', s4_fan: '성실의 황금 모래시계', s5_cap: '단단한 보석 방패', s6_cake: '생일 딸기 컵케이크' };
  Object.keys(SEASON).forEach(function (k) { if (!C5.props[k]) C5.props[k] = '시즌 한정 · ' + SEASON[k]; });
  // 소품을 쥔 손 위치 (512×640 그림 기준 · 소품 바닥 중앙). 브이·하트는 두 손이 바빠서 소품을 숨김
  // 12/8 v2 그림(캐릭터가 전보다 조금 작음) 기준으로 다시 잼 — 화면 오른쪽 손
  var HAND = { idle: [377, 454], happy: [407, 322], wave: [389, 468], walk: [383, 443], hero: [376, 420], dance: [128, 300], sit: [322, 530] };
  var PROP_SIZE = 118;
  var TEACHERS = {
    main: { name: '강사님', file: 'teacher', poses: { idle: 1, point: 1, clap: 1, cheer: 1, wave: 1, talk: 1, book: 1 } },
    lee: { name: '이지희 전도사님', file: 'evangelist_lee', poses: { idle: 1, clap: 1, cheer: 1, wave: 1, point: 1 } },
    ahn: { name: '안소현 전도사님', file: 'evangelist_ahn', poses: { idle: 1, clap: 1, cheer: 1, wave: 1, point: 1 } }
  };

  // ───────────────────────── 이름표 ─────────────────────────
  var COLOR_SHORT = {};
  Object.keys(C5.colors).forEach(function (k) {
    COLOR_SHORT[k] = String(C5.colors[k].name).replace(/^\d+월\s*/, '').replace(/\s*\(.*\)$/, '');
  });
  COLOR_SHORT['00_plain'] = '베이지';
  var PROP_SHORT = {};
  Object.keys(C5.props).forEach(function (k) { PROP_SHORT[k] = String(C5.props[k]).split('·').pop().trim(); });

  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pick(r, arr) { return arr[Math.floor(r() * arr.length)]; }

  function lookOf(av) {
    var l = (av && av.look) || {};
    var o = {
      stage: /^lv[0-5]$/.test(l.stage) ? artStage(l.stage) : 'lv0',
      color: C5.colors[l.color] ? l.color : '00_plain',
      face: C5.faces.indexOf(l.face) >= 0 ? l.face : 'BASIC',
      prop: C5.props[l.prop] ? l.prop : '',
      pose: SHOW[l.pose] ? l.pose : ''
    };
    if (o.stage === 'lv0') o.prop = '';
    if (av && av.bday) o.bday = 1;
    return o;
  }

  /** 혼잣말 한 줄 (대사는 talk.js · 구글 시트 '대사' 탭) */
  function line(av) { return global.PMTalk ? global.PMTalk.line(av) : ''; }

  // ───────────────────────── 캔버스 그리기 ─────────────────────────
  var RES = 384;                    // 만드는 그림 가로 픽셀 (모니터 384, 태블릿 상점은 setRes로 키움)
  var imgs = {}, urls = {}, jobs = [], working = false;

  function load(src) {
    if (!imgs[src]) imgs[src] = new Promise(function (res, rej) {
      var i = new Image();
      i.decoding = 'async';
      i.onload = function () { res(i); };
      i.onerror = function () { rej(new Error('이미지 없음: ' + src)); };
      i.src = src;
    });
    return imgs[src];
  }

  function hasBase(prop) { return /^e\d_/.test(prop || ''); }
  // 소품을 든 기본 자세 그림(bases/): Lv1·Lv2도 12/1 서 있는 그림과 같은 비율로 다시 그려져 Lv1~Lv3 모두 씀
  // 생일 날은 bases/ 그림이 일반 모자라서 안 쓰고, 생일 그림 + 소품 겹치기
  var BASE_STAGES = {};   // 12/8 v2: 옛 '소품 든 기본자세' 그림은 안 씀 → 소품은 늘 손에 겹쳐 그림
  function isBday(lk, pose) { return !!lk.bday && !!BDAY[lk.stage + '_' + pose]; }
  function useBase(lk, pose) { return pose === 'idle' && !lk.bday && BASE_STAGES[lk.stage] && hasBase(lk.prop); }
  function baseOf(lk, pose) {
    if (useBase(lk, pose)) return 'bases/' + lk.stage + '_' + lk.prop;
    return (isBday(lk, pose) ? 'poses_birthday/' : 'poses/') + lk.stage + '_' + pose;
  }
  /** 표정 좌표 [가운데 x, 가운데 y, 너비] (512×640 기준) */
  function anchorOf(lk, pose) {
    return isBday(lk, pose) ? BDAY[lk.stage + '_' + pose] : C5.anchors[baseOf(lk, pose).split('/')[1]];
  }
  /** 손 소품 위치: 생일 그림은 캐릭터 위치가 조금 달라서, 표정 좌표 차이만큼 옮기고 크기를 맞춤 */
  function handOf(lk, pose) {
    var h = HAND[pose], n = C5.anchors[lk.stage + '_' + pose], b = isBday(lk, pose) && BDAY[lk.stage + '_' + pose];
    if (!b || !n) return { x: h[0], y: h[1], s: 1 };
    var s = b[2] / n[2];
    return { x: b[0] + (h[0] - n[0]) * s, y: b[1] + (h[1] - n[1]) * s, s: s };
  }
  /** 따로 겹칠 손 소품 (bases/ 그림을 쓸 때는 이미 들어 있음) */
  function overlayOf(lk, pose) {
    if (!lk.prop || lk.stage === 'lv0' || !HAND[pose] || useBase(lk, pose)) return '';
    return 'props/prop_' + lk.prop;
  }
  function keyOf(lk, pose, res) { return [lk.stage, lk.color, lk.face, lk.prop || '-', pose, lk.bday ? 'b' : '-', res || RES].join('.'); }

  /** 모자 파란 부분을 색 띠(ramp)로 다시 칠하기 (engine_5616.js와 같은 계산) */
  function recolor(d, ramp) {
    if (!ramp) return;
    var c0 = ramp[0], c1 = ramp[1], c2 = ramp[2];
    for (var i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      var r = d[i], g = d[i + 1], b = d[i + 2];
      if (b <= r || b <= g) continue;                        // 파랑 계열만 (빠른 걸러내기)
      var mx = b, mn = r < g ? r : g, dd = mx - mn;
      if (dd < 1) continue;
      var h = r >= g ? 240 + 60 * (r - g) / dd : 240 - 60 * (g - r) / dd;
      var s = dd / mx, v = mx / 255;
      var w = Math.max(0, Math.min(1, 1 - Math.abs(h - 224) / 36)) * Math.max(0, Math.min(1, (s - 0.15) / 0.16)) * Math.max(0, Math.min(1, (v - 0.16) / 0.10));
      if (w <= 0.001) continue;
      var t = Math.max(0, Math.min(1, ((0.299 * r + 0.587 * g + 0.114 * b) / 255 - 0.16) / 0.76));
      var tr, tg, tb, u;
      if (t < 0.45) { u = t / 0.45; tr = c0[0] + (c1[0] - c0[0]) * u; tg = c0[1] + (c1[1] - c0[1]) * u; tb = c0[2] + (c1[2] - c0[2]) * u; }
      else if (t < 0.82) { u = (t - 0.45) / 0.37; tr = c1[0] + (c2[0] - c1[0]) * u; tg = c1[1] + (c2[1] - c1[1]) * u; tb = c1[2] + (c2[2] - c1[2]) * u; }
      else { u = (t - 0.82) / 0.18; tr = c2[0] + (255 - c2[0]) * u; tg = c2[1] + (255 - c2[1]) * u; tb = c2[2] + (255 - c2[2]) * u; }
      d[i] = Math.round(r + (tr - r) * w); d[i + 1] = Math.round(g + (tg - g) * w); d[i + 2] = Math.round(b + (tb - b) * w);
    }
  }

  function draw(lk, pose, res) {
    var base = baseOf(lk, pose);
    var an = anchorOf(lk, pose);
    var ov = overlayOf(lk, pose);
    var extra = [ov ? load(IMG + 'c5/' + ov + '.webp').catch(function () { return null; }) : null];
    return Promise.all([load(IMG + 'c5/' + base + '.webp'), load(IMG + 'c5/faces/mbti_' + lk.face + '.webp')].concat(extra)).then(function (pair) {
      var W = res, H = Math.round(res * C5.h / C5.w), k = W / C5.w;
      var cv = document.createElement('canvas');
      cv.width = W; cv.height = H;
      var cx = cv.getContext('2d', { willReadFrequently: true });
      cx.drawImage(pair[0], 0, 0, W, H);
      var id = cx.getImageData(0, 0, W, H);
      if (base.indexOf('poses_birthday/') !== 0) recolor(id.data, (C5.colors[lk.color] || {}).ramp);   // 생일 그림은 딸기핑크 그대로
      cx.putImageData(id, 0, 0);
      if (an) {
        var fw = an[2] * k;   // 새 기본 표정은 다른 표정과 같은 크기라 0.8배 보정을 뺌
        var fh = pair[1].height * fw / pair[1].width;
        cx.globalCompositeOperation = 'multiply';
        cx.drawImage(pair[1], an[0] * k - fw / 2, an[1] * k - fh / 2, fw, fh);
        cx.globalCompositeOperation = 'source-over';
      }
      if (pair[2]) {   // 손 소품 (바닥 중앙을 손에)
        var h = handOf(lk, pose), ps = PROP_SIZE * h.s * k;
        cx.drawImage(pair[2], h.x * k - ps / 2, h.y * k - ps * 0.62, ps, ps);
      }
      return cv;
    });
  }

  /** 그리기 예약 (한 번에 하나씩, 화면이 버벅이지 않게) */
  // 그려 둔 그림은 최대 MAX_KEEP장만 기억 (하루 종일 켜 둬도 메모리가 계속 늘지 않게) · 오래 안 쓴 것부터, 화면에 있는 건 남김
  var MAX_KEEP = 240, used = [];
  function touch(key) { var i = used.indexOf(key); if (i >= 0) used.splice(i, 1); used.push(key); }
  function trim() {
    if (used.length <= MAX_KEEP) return;
    var onScreen = {};
    document.querySelectorAll('canvas.pmc-img[data-avk]').forEach(function (c) { onScreen[c.getAttribute('data-avk')] = 1; });
    for (var i = 0; i < used.length && used.length > MAX_KEEP; ) {
      var k = used[i];
      if (onScreen[k]) { i++; continue; }
      delete urls[k]; used.splice(i, 1);
    }
  }
  function want(lk, pose, res, first) {
    var key = keyOf(lk, pose, res);
    if (urls[key]) { touch(key); return key; }
    if (jobs.some(function (j) { return j.key === key; })) return key;
    var job = { key: key, lk: lk, pose: pose, res: res || RES };
    if (first) jobs.unshift(job); else jobs.push(job);
    pump();
    return key;
  }
  function pump() {
    if (working || !jobs.length) return;
    working = true;
    var j = jobs.shift();
    draw(j.lk, j.pose, j.res).then(function (cv) {
      urls[j.key] = cv;
      touch(j.key); trim();
      paint();
    }).catch(function (e) { if (global.console) console.warn(e); }).then(function () {
      working = false;
      setTimeout(pump, 0);
    });
  }
  /** 아직 안 칠한 캔버스에 기억한 그림 칠하기 (없으면 같은 모습의 다른 자세로 임시로) */
  var paintQ = false;
  function paint() {
    paintQ = false;
    var list = document.querySelectorAll('canvas.pmc-img[data-avk]:not(.on)');
    for (var i = 0; i < list.length; i++) {
      var el = list[i], key = el.getAttribute('data-avk'), cv = urls[key];
      var tmp = !cv && el.getAttribute('data-tmp') !== key ? fallback(key) : null;
      if (!cv && !tmp) continue;
      var src = cv || tmp;
      el.width = src.width; el.height = src.height;
      el.getContext('2d').drawImage(src, 0, 0);
      if (cv) el.classList.add('on'); else { el.classList.add('tmp'); el.setAttribute('data-tmp', key); }
    }
  }
  function later() { if (!paintQ) { paintQ = true; Promise.resolve().then(paint); } }
  // 새 캔버스가 화면에 붙자마자(그려지기 전에) 칠하기 → 자세 바꿀 때 깜빡임 없음
  if (global.MutationObserver) new MutationObserver(function () { if (document.querySelector('canvas.pmc-img:not(.on)')) paint(); })
    .observe(document.documentElement, { childList: true, subtree: true });
  function fallback(key) {
    var k = key.split('.');
    for (var i = 0; i < POSES.length; i++) { k[4] = POSES[i]; if (urls[k.join('.')]) return urls[k.join('.')]; }
    return null;
  }
  /** 자주 쓰는 자세(서 있기·걷기·기뻐하기)만 미리 그려 두기. 나머지는 쓸 때 그림 */
  function warm(av, res) {
    var lk = lookOf(av);
    ['idle', 'walk', 'happy'].forEach(function (p) { want(lk, p, res); });   // happy: 생일·보너스 축하 때 모두가 쓰는 자세
    if (lk.pose) want(lk, lk.pose, res);   // 뽐내기 포즈도 미리
    if (lk.bday) ['happy', 'dance'].forEach(function (p) { want(lk, p, res); });   // 생일 축하 때 바로 보이게
  }
  function setRes(n) { RES = n; }
  /** 한 자세만 미리 그려 두기 (관리자 수강생 목록 등 · 화면에 나오기 전에) */
  function prime(av, res, pose) { want(lookOf(av), pose || 'idle', res); }


  /**
   * 캐릭터 HTML. opts: { pose, rank(1~3), teacher('main'|'lee'|'ahn'), res }
   * (이름은 예전 SVG 방식 때문에 svg로 남겨 둠)
   */
  function svg(av, opts) {
    opts = opts || {};
    if (opts.teacher) {
      var t = TEACHERS[opts.teacher === true ? 'main' : opts.teacher] || TEACHERS.main;
      var p = t.poses[opts.pose] ? opts.pose : 'idle';
      return '<div class="pmc pmc-teacher"><i class="pmc-shadow"></i><img class="pmc-img on" alt="" src="' + IMG + 'teacher/' + t.file + '_' + p + '.webp"></div>';
    }
    var lk = lookOf(av);
    var want_ = opts.mood === 'joy' ? 'happy' : opts.pose === 'show' ? (lk.pose || 'happy') : opts.pose;
    var pose = POSES.indexOf(want_) >= 0 ? want_ : 'idle';
    var res = opts.res || RES;
    var key = want(lk, pose, res, true);
    later();
    var an = anchorOf(lk, pose) || [256, 280, 200];
    var crown = opts.rank >= 1 && opts.rank <= 3
      ? '<img class="pmc-crown" alt="" src="' + IMG + 'fx/crown_' + ['', '1st', '2nd', '3rd'][opts.rank] + '.webp" style="left:' + (an[0] / C5.w * 100).toFixed(1) + '%">' : '';
    return '<div class="pmc pmc-' + lk.stage + ' pose-' + pose + '"><i class="pmc-shadow"></i>' +
      '<canvas class="pmc-img" data-avk="' + key + '"></canvas>' + crown + '</div>';
  }

  /** 사람이 읽는 설명: "가넷 모자 · ENFP 표정 · 루페 · Lv2" */
  function describe(av) {
    var lk = lookOf(av);
    var parts = [COLOR_SHORT[lk.color] + ' 모자'];
    parts.push(lk.face === 'BASIC' ? '기본 표정' : lk.face + ' 표정');
    if (lk.prop) parts.push(PROP_SHORT[lk.prop]);
    if (lk.pose) parts.push(SHOW[lk.pose].name);
    parts.push(STAGE_NAME[lk.stage]);
    return parts.join(' · ');
  }
  function colorName(id) { return COLOR_SHORT[id] || id; }
  function propName(id) { return PROP_SHORT[id] || SEASON[id] || id; }
  /** 손 소품이 제일 잘 보이는 자세: 소품 든 그림이 있으면 기본, 없으면(시즌 소품) 손을 든 인사 */
  function propPose(lk) { lk = lookOf({ look: lk }); return !lk.prop || useBase(lk, 'idle') ? 'idle' : 'wave'; }
  function poseName(id) { return SHOW[id] ? SHOW[id].name : '기본'; }
  function stageName(id) { return STAGE_NAME[id] || id; }
  function colorSwatch(id) { var c = (C5.colors[id] || {}).ramp; return c ? 'rgb(' + c[1].join(',') + ')' : '#ccc'; }

  /** 그림 파일 미리 받기 (한 번에 3개씩, 실패는 무시) — 입구 태블릿 상점의 첫 흰 칸 줄이기 */
  function preload(files) {
    var q = files.slice(), n = 0;
    function next() {
      if (!q.length) return;
      n++;
      load(IMG + 'c5/' + q.shift() + '.webp').catch(function () { /* 없음 */ }).then(function () { n--; next(); });
    }
    for (var i = 0; i < 3; i++) next();
  }
  /** 상점·키오스크용: 그림 파일 목록 (표정 · 소품 든 기본 자세 · 자세) */
  function assetList() {
    var out = ['faces/mbti_BASIC'];
    (C5.faces || []).forEach(function (f) { out.push('faces/mbti_' + f); });
    Object.keys(BASE_STAGES).forEach(function (lv) { Object.keys(C5.props).filter(hasBase).forEach(function (p) { out.push('bases/' + lv + '_' + p); }); });
    Object.keys(ART).forEach(function (lv) { POSES.forEach(function (p) { out.push('poses/' + lv + '_' + p); }); });
    Object.keys(C5.props).forEach(function (p) { out.push('props/prop_' + p); });
    return out;
  }

  global.PMAvatar = {
    svg: svg, preload: preload, assetList: assetList, line: line, describe: describe, esc: esc, warm: warm, prime: prime, setRes: setRes, lookOf: lookOf,
    recolorData: recolor, rampOf: function (id) { return (C5.colors[id] || {}).ramp; }, faceUrl: function (f) { return IMG + 'c5/faces/mbti_' + (f || 'BASIC') + '.webp'; },
    colorName: colorName, propName: propName, poseName: poseName, propPose: propPose, stageName: stageName, colorSwatch: colorSwatch,
    STARTER: STARTER, POSES: POSES, FREE_POSES: FREE_POSES, SHOW_POSES: SHOW_POSES, SHOW: SHOW, SEASON: SEASON, TEACHERS: TEACHERS, C5: C5
  };
})(window);
