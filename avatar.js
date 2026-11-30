/* PROJECT ME — 캐릭터 그리기 (보석 상점 꾸미기 방식)
 *
 * 모두 개강 첫날 같은 '민무늬 스타터'(lv0 · 베이지 · 기본 표정 · 빈손)로 시작하고,
 * 출석으로 모은 보석으로 입구 태블릿 상점에서 꾸밉니다.
 *   look = { stage: 'lv0'~'lv3', color: '00_plain' | '00_rough'~'12_turquoise', face: 'BASIC' | 'ENFP'…, prop: '' | 'e1_journal'… }
 *   · color → 모자(·스카프·망토)의 파란 부분을 그 색으로 바꿔 칠함
 *   · face  → 흰 바탕 표정 그림을 곱하기(multiply)로 얼굴에 합성
 *   · prop  → 손에 든 소품 (lv1 이상, 기본 자세에서만 보임)
 *   · stage → lv0 천 베레모 · lv1 보석 베레모 · lv2 스카프·가방 · lv3 망토·고글·나침반
 * 자세(pose): idle · happy · sit · wave · walk
 *
 * 그림은 캔버스에서 한 번 만들어 기억해 둡니다 (같은 모습·자세는 다시 안 그림).
 * svg(av, opts)는 <canvas> HTML을 바로 돌려주고, 화면에 붙으면 기억한 그림을 복사해 칠합니다.
 * (PNG로 바꾸는 과정은 컴퓨터에 따라 1장에 2~3초 걸려서 쓰지 않음)
 */
(function (global) {
  'use strict';

  var C5 = global.PM_C5 || { anchors: {}, colors: {}, props: {}, faces: [], w: 512, h: 640, foot: 0.94 };
  var IMG = global.PM_IMG_BASE || 'img/';
  var STARTER = { stage: 'lv0', color: '00_plain', face: 'BASIC', prop: '' };
  var STAGE_NAME = { lv0: '스타터', lv1: 'Lv1', lv2: 'Lv2', lv3: 'Lv3' };
  var POSES = ['idle', 'happy', 'sit', 'wave', 'walk'];
  var TEACHERS = {
    main: { name: '강사님', file: 'teacher', poses: { idle: 1, point: 1, clap: 1, cheer: 1, wave: 1 } },
    lee: { name: '이지희 전도사님', file: 'evangelist_lee', poses: { idle: 1, clap: 1, cheer: 1, wave: 1 } },
    ahn: { name: '안소현 전도사님', file: 'evangelist_ahn', poses: { idle: 1, clap: 1, cheer: 1, wave: 1 } }
  };

  // ───────────────────────── 이름표 ─────────────────────────
  var COLOR_SHORT = {};
  Object.keys(C5.colors).forEach(function (k) {
    COLOR_SHORT[k] = String(C5.colors[k].name).replace(/^\d+월\s*/, '').replace(/\s*\(.*\)$/, '');
  });
  COLOR_SHORT['00_plain'] = '베이지';
  var PROP_SHORT = {};
  Object.keys(C5.props).forEach(function (k) { PROP_SHORT[k] = String(C5.props[k]).split('·').pop().trim(); });

  // ───────────────────────── 대사 (표정별 + 소품별) ─────────────────────────
  var LINES = {
    ENFP: ['오늘 뭔가 반짝이는 일이 생길 것 같아!', '다들 왔어? 같이 빛나 보자!', '나 오늘 아이디어 폭발 직전이야 ✨', '우와, 오늘 방 분위기 너무 좋다!', '누구랑 먼저 인사하지? 다 반가워!', '새로운 나를 찾으러 왔어!', '같이 하면 두 배로 재밌어!', '오늘의 나, 어제보다 반짝 +1!'],
    ENFJ: ['다들 와 줘서 고마워!', '오늘도 서로 응원하자 💛', '함께라서 더 단단해지는 것 같아.', '처음 온 친구 있으면 나한테 와!', '너 오늘 표정 좋다!', '우리 다 같이 성장하자!', '네 이야기 듣고 싶어.', '오늘도 누군가에게 힘이 되고 싶어.'],
    ENTP: ['오늘은 뭘 새로 깎아 볼까?', '질문 하나 생겼는데, 들어 볼래?', '다르게 생각하면 더 빛날걸?', '이거 반대로 해 보면 어때?', '토론할 사람 구함! ㅎㅎ', '규칙 안에서 제일 재밌게!', '왜? 라고 물으면 보석이 빛나.', '아이디어 하나 던져 본다!'],
    ENTJ: ['오늘 목표는 하나, 한 단계 더!', '자, 시작해 볼까?', '계획대로 착착 다듬는 중.', '이번 주 목표 다들 정했지?', '시간은 금, 아니 보석!', '앞장설게, 따라와!', '결과로 보여 주자.', '오늘도 한 칸 전진!'],
    ESFP: ['짠! 나 왔어~', '오늘 분위기 최고다!', '웃으면 보석도 더 반짝여!', '노래 한 곡 부를까? 🎵', '나랑 사진 찍을 사람!', '오늘 옷 어때? 반짝이지?', '신난다 신나!', '지금 이 순간이 제일 좋아!'],
    ESFJ: ['아직 안 온 친구 없지?', '오늘 간식 있으면 나눠 먹자!', '다들 컨디션 괜찮아?', '자리 맡아 둘까?', '물 마시고 시작하자~', '어제 아팠던 친구 괜찮아?', '같이 앉자!', '서로 챙기는 게 제일 멋져.'],
    ESTP: ['일단 해 보면 알지!', '먼저 도착! 몸 풀어 둘게.', '망치 들어 볼까? 쾅쾅!', '누가 더 빨리 가나 시합!', '오늘도 액션 모드!', '가만있으면 근질근질해~', '도전? 좋지!', '움직여야 빛이 나!'],
    ESTJ: ['시간 딱 맞췄다.', '오늘 할 일부터 정리하자.', '꾸준함이 실력이야.', '출석 체크 완료!', '준비물 다 챙겼지?', '약속은 지키라고 있는 거지.', '한 줄로 서 볼까?', '오늘도 바르게!'],
    INFP: ['오늘의 나를 조금 더 알고 싶어.', '조용히… 그래도 반가워.', '마음속 원석이 조금 빛나는 느낌.', '오늘 하늘이 내 마음 같아.', '천천히 가도 괜찮겠지?', '좋은 말 한마디 들으면 하루가 반짝해.', '나만의 이야기를 찾는 중.', '여기 오면 마음이 편해.'],
    INFJ: ['오늘 들을 말씀이 기대돼.', '천천히, 깊게 다듬어 갈래.', '모두에게 좋은 하루였으면.', '네 마음도 괜찮은지 궁금해.', '조용히 기도하고 왔어.', '보이지 않는 곳도 다듬는 중.', '오늘 깨달은 거 나중에 나눌게.', '의미 있는 하루가 될 거야.'],
    INTP: ['보석은 왜 빛날까… 궁금하다.', '생각 정리 중… 잠깐만.', '구조를 알면 더 잘 다듬을 수 있어.', '음, 그건 경우의 수가 많아.', '흥미로운 가설이 떠올랐어.', '질문 저장 중… 3개째.', '원리를 알면 재밌어져.', '조금만 더 생각해 볼게.'],
    INTJ: ['오늘은 여기까지 성장할 계획.', '한 걸음씩, 정확하게.', '연단은 과정일 뿐, 결과는 빛.', '장기 계획 점검 중.', '효율적으로 다듬자.', '목표가 분명하면 흔들리지 않아.', '오늘 배울 것 미리 정리했어.', '조용히, 그러나 확실히.'],
    ISFP: ['오늘 하늘 색 예뻤어.', '나만의 색으로 빛날래.', '살살 다듬어 줘…', '이 방 색감 좋다.', '그림 그리고 싶어지는 날.', '편하게 있어도 되지?', '작은 것도 예뻐 보여.', '내 속도대로 갈게.'],
    ISFJ: ['자리 정리해 둘게.', '어제보다 조금 더 따뜻하게.', '필요한 거 있으면 말해 줘.', '오늘 일찍 와서 준비했어.', '조용히 도와줄게.', '다들 밥은 먹었어?', '익숙한 얼굴 보니 좋다.', '꼼꼼하게, 다정하게.'],
    ISTP: ['조용히 손부터 움직이는 중.', '도구 상태 확인 완료.', '말보단 결과로.', '이거 고치는 법 알아.', '흠, 괜찮네.', '필요하면 불러.', '직접 해 봐야 알지.', '집중 모드 on.'],
    ISTJ: ['출석 완료. 오늘도 성실하게.', '정해진 대로 차근차근.', 'Slowly but surely.', '어제 배운 거 복습했어.', '빠짐없이 오는 게 내 목표.', '기록은 정확하게.', '늘 하던 대로, 꾸준히.', '오늘도 제시간!']
  };
  var PROP_LINES = {
    1: ['다이어리에 오늘 할 일 적었어!', '한 줄씩 체크 ✔', '오늘 배운 거 꼭 적어 둘래.'],
    2: ['하트 유리병에 고마운 마음 모으는 중 💛', '도움 필요한 사람 있으면 불러 줘!', '너 오늘 멋지다!'],
    3: ['트로피처럼 반짝이고 싶어!', '오늘 목표 달성해 보자!', '한 단계 더 올라갈 거야!'],
    4: ['나만의 색으로 칠해 볼래 🎨', '다르다는 건 특별한 거야.', '마음을 담아 다듬을래.'],
    5: ['루페로 자세히 들여다보는 중 🔍', '궁금한 건 못 참아.', '조금 더 알고 싶어.'],
    6: ['랜턴으로 길 비춰 줄게!', '같이 있으면 든든해.', '우리 팀 최고!'],
    7: ['이 보석 좀 봐, 반짝반짝!', '오늘 또 뭐 하고 놀지?', '설렌다 설레!'],
    8: ['망치로 쾅쾅, 나를 다듬는 중!', '어려운 건 내가 먼저 해 볼게.', '정면 돌파!'],
    9: ['새싹처럼 천천히 자라는 중 🌱', '천천히 해도 괜찮아, 다 같이 가자.', '평화로운 오늘 🌿']
  };
  var STARTER_LINES = ['안녕! 오늘도 반가워.', '조금씩, 꾸준히!', '나를 깎아 보석이 되는 중.', 'Slowly but surely!', '보석 모아서 꾸밀 거야!', '어떤 색 모자 살까~?', '반짝반짝 준비 완료!', '오늘도 와서 다행이야.'];

  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pick(r, arr) { return arr[Math.floor(r() * arr.length)]; }

  function lookOf(av) {
    var l = (av && av.look) || {};
    var o = {
      stage: /^lv[0-3]$/.test(l.stage) ? l.stage : 'lv0',
      color: C5.colors[l.color] ? l.color : '00_plain',
      face: C5.faces.indexOf(l.face) >= 0 ? l.face : 'BASIC',
      prop: C5.props[l.prop] ? l.prop : ''
    };
    if (o.stage === 'lv0') o.prop = '';
    return o;
  }

  /** 대사 하나 (표정 2 : 소품 1) */
  function line(av, r) {
    r = r || Math.random;
    var lk = lookOf(av);
    var pool = (LINES[lk.face] || STARTER_LINES).slice();
    var n = lk.prop ? Number(lk.prop.charAt(1)) : 0;
    if (PROP_LINES[n]) pool = pool.concat(PROP_LINES[n]);
    return pick(r, pool);
  }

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

  function baseOf(lk, pose) {
    if (pose === 'idle' && lk.stage !== 'lv0' && lk.prop) return 'bases/' + lk.stage + '_' + lk.prop;
    if (pose === 'idle' && lk.stage !== 'lv0') return 'poses/' + lk.stage + '_wave';  // 소품이 없으면 인사 자세
    return 'poses/' + lk.stage + '_' + pose;
  }
  function keyOf(lk, pose, res) { return [lk.stage, lk.color, lk.face, lk.prop || '-', pose, res || RES].join('.'); }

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
    var an = C5.anchors[base.split('/')[1]];
    return Promise.all([load(IMG + 'c5/' + base + '.webp'), load(IMG + 'c5/faces/mbti_' + lk.face + '.webp')]).then(function (pair) {
      var W = res, H = Math.round(res * C5.h / C5.w), k = W / C5.w;
      var cv = document.createElement('canvas');
      cv.width = W; cv.height = H;
      var cx = cv.getContext('2d', { willReadFrequently: true });
      cx.drawImage(pair[0], 0, 0, W, H);
      var id = cx.getImageData(0, 0, W, H);
      recolor(id.data, (C5.colors[lk.color] || {}).ramp);
      cx.putImageData(id, 0, 0);
      if (an) {
        var fw = (lk.face === 'BASIC' ? an[2] * 0.8 : an[2]) * k;
        var fh = pair[1].height * fw / pair[1].width;
        cx.globalCompositeOperation = 'multiply';
        cx.drawImage(pair[1], an[0] * k - fw / 2, an[1] * k - fh / 2, fw, fh);
      }
      return cv;
    });
  }

  /** 그리기 예약 (한 번에 하나씩, 화면이 버벅이지 않게) */
  function want(lk, pose, res, first) {
    var key = keyOf(lk, pose, res);
    if (urls[key] || jobs.some(function (j) { return j.key === key; })) return key;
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
  /** 자주 쓰는 자세(서 있기·걷기)만 미리 그려 두기. 나머지는 쓸 때 그림 */
  function warm(av, res) { var lk = lookOf(av); ['idle', 'walk'].forEach(function (p) { want(lk, p, res); }); }
  function setRes(n) { RES = n; }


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
    var pose = POSES.indexOf(opts.mood === 'joy' ? 'happy' : opts.pose) >= 0 ? (opts.mood === 'joy' ? 'happy' : opts.pose) : 'idle';
    var res = opts.res || RES;
    var key = want(lk, pose, res, true);
    later();
    var an = C5.anchors[baseOf(lk, pose).split('/')[1]] || [256, 280, 200];
    var crown = opts.rank >= 1 && opts.rank <= 3
      ? '<img class="pmc-crown" alt="" src="' + IMG + 'char/crown_' + opts.rank + '.webp" style="left:' + (an[0] / C5.w * 100).toFixed(1) + '%">' : '';
    return '<div class="pmc pmc-' + lk.stage + ' pose-' + pose + '"><i class="pmc-shadow"></i>' +
      '<canvas class="pmc-img" data-avk="' + key + '"></canvas>' + crown + '</div>';
  }

  /** 사람이 읽는 설명: "가넷 모자 · ENFP 표정 · 루페 · Lv2" */
  function describe(av) {
    var lk = lookOf(av);
    var parts = [COLOR_SHORT[lk.color] + ' 모자'];
    parts.push(lk.face === 'BASIC' ? '기본 표정' : lk.face + ' 표정');
    if (lk.prop) parts.push(PROP_SHORT[lk.prop]);
    parts.push(STAGE_NAME[lk.stage]);
    return parts.join(' · ');
  }
  function colorName(id) { return COLOR_SHORT[id] || id; }
  function propName(id) { return PROP_SHORT[id] || id; }
  function stageName(id) { return STAGE_NAME[id] || id; }
  function colorSwatch(id) { var c = (C5.colors[id] || {}).ramp; return c ? 'rgb(' + c[1].join(',') + ')' : '#ccc'; }

  global.PMAvatar = {
    svg: svg, line: line, describe: describe, esc: esc, warm: warm, setRes: setRes, lookOf: lookOf,
    colorName: colorName, propName: propName, stageName: stageName, colorSwatch: colorSwatch,
    STARTER: STARTER, POSES: POSES, TEACHERS: TEACHERS, C5: C5
  };
})(window);
