/* PROJECT ME — 캐릭터 그리기 (SVG)
 *
 * 한 사람의 캐릭터 = 탄생석(생년월일의 달) + MBTI + 애니어그램 + 성장 단계 + 고유 번호(seed)
 *  · 탄생석   → 보석 베레모 색, 이마 장식, 눈동자 빛
 *  · MBTI     → 표정 (E 큰 눈 / I 차분한 눈, T 또렷한 눈썹 / F 큰 볼터치, N 반짝 / S 주근깨, J 반듯한 모자 / P 비스듬한 모자·윙크)
 *  · 애니어그램 → 손에 든 물건 (1 체크리스트 … 9 새싹)
 *  · 성장 단계 → 키·옷차림 (초등 → 중등 스카프·가방 → 고등 망토·고글·빛)
 *  · 단계 안 성장도 → 주변 반짝임 개수
 *  · 도착 순서 1~3등 → 금·은·동 왕관
 *  · seed     → 얼굴 폭·눈 간격·입 모양·몸 색조가 사람마다 조금씩 다름
 */
(function (global) {
  'use strict';

  var STONES = {
    1: { name: '가넷', c: '#A3233A', l: '#D9546C', d: '#6B1426' },
    2: { name: '자수정', c: '#8E5BD9', l: '#BFA0F0', d: '#5B3399' },
    3: { name: '아쿠아마린', c: '#5CCAD8', l: '#A8EAF2', d: '#2A8C9C' },
    4: { name: '다이아몬드', c: '#BFD8EE', l: '#F4FAFF', d: '#7FA3C4' },
    5: { name: '에메랄드', c: '#1FA36B', l: '#6FD9A6', d: '#0F6B45' },
    6: { name: '진주', c: '#E9DFD2', l: '#FFFDF8', d: '#B9A994' },
    7: { name: '루비', c: '#D7263D', l: '#F26B7D', d: '#8E1224' },
    8: { name: '페리도트', c: '#93C83A', l: '#C9EC86', d: '#5E8A1C' },
    9: { name: '사파이어', c: '#2F5FD0', l: '#7D9CF0', d: '#1B3A8A' },
    10: { name: '오팔', c: '#EAA9CF', l: '#FBE0F0', d: '#B46A99' },
    11: { name: '토파즈', c: '#F2A93B', l: '#FAD38A', d: '#B5701A' },
    12: { name: '터키석', c: '#26B3AC', l: '#7FDDD7', d: '#14756F' },
    0: { name: '원석', c: '#F2C14E', l: '#FBE3A0', d: '#B88A1F' }
  };
  var SKIN = ['#FFFFFF', '#FFFCF6', '#FFF7EE', '#FCFAFF', '#F7FBFF', '#FFF9F3'];
  var INK = '#3B302B';
  var SHADE = '#ECE6EF'; // 몸 가장자리 아주 옅은 그림자
  

  var ENN = {
    1: '체크리스트', 2: '하트', 3: '트로피', 4: '팔레트', 5: '돋보기', 6: '랜턴', 7: '종이비행기', 8: '깃발', 9: '새싹'
  };
  var ENN_NAME = { 1: '개혁가', 2: '조력가', 3: '성취가', 4: '예술가', 5: '탐구자', 6: '충성가', 7: '열정가', 8: '도전가', 9: '평화주의자' };

  // ───────────────────────── 대사 (MBTI별 + 애니어그램별) ─────────────────────────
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
  var ENN_LINES = {
    1: ['오늘도 바르게, 한 줄씩 체크!', '조금 더 잘할 수 있어!', '정리 정돈 완료 ✔', '옳은 쪽으로 한 걸음.'],
    2: ['도움 필요한 사람 있으면 불러 줘!', '너 오늘 멋지다 💛', '내가 들어 줄게.', '같이 하자, 혼자 말고.'],
    3: ['오늘 목표 달성해 보자!', '한 단계 더 올라갈 거야!', '노력하면 빛나!', '나 오늘 반짝 모드!'],
    4: ['나만의 빛깔을 찾는 중이야.', '다르다는 건 특별한 거야.', '오늘 기분은… 보라색.', '마음을 담아 다듬을래.'],
    5: ['오늘 배울 것, 다 알아 갈 거야.', '관찰 중… 🔍', '궁금한 건 못 참아.', '조금 더 알고 싶어.'],
    6: ['같이 있으면 든든해.', '준비는 내가 확인할게.', '우리 팀 최고!', '믿을 수 있는 친구가 되고 싶어.'],
    7: ['재밌는 거 하자, 재밌는 거!', '오늘 또 뭐 하고 놀지?', '설렌다 설레!', '새로운 거 해 보자!'],
    8: ['어려운 건 내가 먼저 해 볼게.', '걱정 마, 내가 있잖아.', '힘내! 할 수 있어!', '정면 돌파!'],
    9: ['천천히 해도 괜찮아, 다 같이 가자.', '다들 사이좋게~', '평화로운 오늘 🌿', '편하게 있어, 괜찮아.']
  };
  var DEFAULT_LINES = ['안녕! 오늘도 반가워.', '조금씩, 꾸준히!', '나를 깎아 보석이 되는 중.', 'Slowly but surely!', '오늘도 와서 다행이야.', '반짝반짝 준비 완료!'];

  function rng(seed) {
    var s = (Number(seed) || 1) % 2147483647;
    if (s <= 0) s += 2147483646;
    return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  }
  function pick(r, arr) { return arr[Math.floor(r() * arr.length)]; }
  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /** 한 사람의 대사 하나 (MBTI 2 : 애니어그램 1 비율) */
  function line(av, r) {
    r = r || Math.random;
    var pool = (LINES[av.mbti] || DEFAULT_LINES).slice();
    var e = String(av.enn || '').charAt(0);
    if (ENN_LINES[e]) pool = pool.concat(ENN_LINES[e]);
    return pick(r, pool);
  }

  function stoneOf(month) { return STONES[month] || STONES[0]; }

  // ───────────────────────── 이미지 캐릭터 (Gemini 통그림 + 얼굴·소품 겹치기) ─────────────────────────
  var IMG = global.PM_IMG_BASE || 'img/';
  var P = global.PM_PARTS || {};
  var SZ = global.PM_SIZES || {};
  var FILE = { 0: '00_rough', 1: '01_garnet', 2: '02_amethyst', 3: '03_aquamarine', 4: '04_diamond', 5: '05_emerald', 6: '06_pearl', 7: '07_ruby', 8: '08_peridot', 9: '09_sapphire', 10: '10_opal', 11: '11_topaz', 12: '12_turquoise' };
  var LV_SCALE = [0.82, 0.92, 1.0];
  var TEACHERS = {
    main: { name: '강사님', file: 'teacher', poses: { idle: 1, point: 1, clap: 1 }, h: 168 },
    lee: { name: '이지희 전도사님', file: 'evangelist_lee', poses: { idle: 1, clap: 1 }, h: 160 },
    ahn: { name: '안소현 전도사님', file: 'evangelist_ahn', poses: { idle: 1, clap: 1 }, h: 160 }
  };

  function img(name, r, cls) {
    if (!r) return '';
    var t = r[4] ? ' transform="rotate(' + r[4] + ' ' + (r[0] + r[2] / 2).toFixed(1) + ' ' + (r[1] + r[3] / 2).toFixed(1) + ')"' : '';
    return '<image' + (cls ? ' class="' + cls + '"' : '') + ' href="' + IMG + name + '" x="' + r[0] + '" y="' + r[1] + '" width="' + r[2] + '" height="' + r[3] + '" preserveAspectRatio="none"' + t + '/>';
  }
  function part(name, cls) { return img('char/' + name + '.webp', P[name], cls); }

  /** 강사진: 완성된 전신 그림 한 장 */
  function teacherSvg(who, pose) {
    var t = TEACHERS[who] || TEACHERS.main;
    pose = t.poses[pose] ? pose : 'idle';
    var key = t.file + '_' + pose, sz = SZ[key] || [800, 1050];
    var h = t.h, w = h * sz[0] / sz[1];
    return '<svg viewBox="0 0 140 170" xmlns="http://www.w3.org/2000/svg" class="pm-avatar pm-teacher">' +
      '<ellipse class="pm-shadow" cx="70" cy="164" rx="36" ry="6" fill="#000" opacity=".16"/>' +
      img('teacher/' + key + '.webp', [+(70 - w / 2).toFixed(2), 166 - h, +w.toFixed(2), h, 0]) + '</svg>';
  }

  /**
   * opts: { stage(0~), stages(단계 수), progress(0~1), rank(1~3), mood('joy'|''), pin(1~8), acc(1~6), teacher('main'|'lee'|'ahn'), pose }
   * 반환: SVG 문자열 (viewBox 0 0 140 170, 발 아래 중앙이 (70,166))
   */
  function svg(av, opts) {
    opts = opts || {};
    if (opts.teacher) return teacherSvg(opts.teacher === true ? 'main' : opts.teacher, opts.pose);
    var r = rng((av.seed || 7) + 13);
    var st = stoneOf(av.month);
    var mb = av.mbti || '';
    var E = mb.charAt(0) !== 'I', N = mb.charAt(1) === 'N', T = mb.charAt(2) === 'T', P_ = mb.charAt(3) === 'P';
    var hasMbti = !!mb;
    var enn = Number(String(av.enn || '').charAt(0)) || 0;
    var stages = Math.max(1, opts.stages || 3);
    var stage = Math.max(0, Math.min(stages - 1, av.stage || 0));
    var grow = stages > 1 ? stage / (stages - 1) : 1;
    var lv = Math.round(grow * 2);                   // 0 초등 · 1 중등 · 2 고등
    var uid = 'a' + String(av.id || 'x').replace(/\W/g, '') + Math.floor(r() * 1e6);
    var scale = LV_SCALE[lv];

    var out = [];
    out.push('<svg viewBox="0 0 140 170" xmlns="http://www.w3.org/2000/svg" class="pm-avatar">');
    out.push('<defs>' +
      '<radialGradient id="' + uid + 'h" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="' + st.l + '" stop-opacity=".75"/><stop offset="1" stop-color="' + st.l + '" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="' + uid + 'c" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#FF8FA6" stop-opacity="' + (hasMbti && !T ? '.75' : '.55') + '"/><stop offset="1" stop-color="#FF8FA6" stop-opacity="0"/></radialGradient>' +
      '</defs>');
    out.push('<ellipse class="pm-shadow" cx="70" cy="164" rx="' + (40 * scale) + '" ry="6" fill="#000" opacity=".16"/>');
    if (grow >= 1 && stages > 1) out.push('<circle cx="70" cy="92" r="70" fill="url(#' + uid + 'h)" class="pm-glow"/>');
    if (opts.rank >= 1 && opts.rank <= 3) out.push('<circle cx="70" cy="88" r="62" fill="' + ['#FFD54A', '#E6ECF2', '#F0B27A'][opts.rank - 1] + '" opacity=".28"/>');

    out.push('<g transform="translate(70 166) scale(' + scale + ') translate(-70 -166)">');
    out.push('<g class="pm-body">' + img('char/full/' + FILE[STONES[av.month] && av.month ? av.month : 0] + '_lv' + (lv + 1) + '.webp', P.full) + '</g>');

    // 얼굴 (끄덕이기용 묶음)
    out.push('<g class="pm-face">');
    var bw = hasMbti && !T ? 10 : 8.5;
    out.push('<ellipse cx="41" cy="95" rx="' + bw + '" ry="' + (bw * 0.6) + '" fill="url(#' + uid + 'c)"/><ellipse cx="99" cy="95" rx="' + bw + '" ry="' + (bw * 0.6) + '" fill="url(#' + uid + 'c)"/>');
    if (hasMbti && !N && r() < 0.6) out.push(part('freckles'));
    var wink = P_ && E && r() < 0.5;
    var calm = hasMbti && !E && r() < 0.45;
    var eyes = opts.mood === 'joy' ? 'joy' : wink ? 'wink' : calm ? 'calm' : E ? 'big' : 'small';
    out.push(part('eye_' + eyes + '_L') + part('eye_' + eyes + '_R'));
    if (hasMbti && T) out.push(part('brows'));
    var mouths = E ? ['open', 'open', 'smile', 'cat'] : ['smile', 'smile', 'small', 'cat'];
    var m = hasMbti ? pick(r, mouths) : 'smile';
    if (opts.mood === 'joy') m = 'open';
    out.push(part('mouth_' + m));
    if (opts.acc) out.push(part('acc_' + opts.acc));
    out.push('</g>');

    if (opts.pin) out.push(part('pin_' + opts.pin));
    if (hasMbti && N) out.push(part('sparkle') + part('star'));
    if (ENN[enn]) out.push('<g class="pm-prop">' + part('item_' + enn) + '</g>');
    if (opts.rank >= 1 && opts.rank <= 3) out.push(part('crown_' + opts.rank));
    out.push('</g>');

    // 단계 안 성장도 → 반짝임 (최대 4개)
    var n = Math.round((opts.progress != null ? opts.progress : av.progress || 0) * 4);
    var spots = [[12, 66], [128, 60], [10, 118], [130, 116]];
    for (var k = 0; k < n; k++) out.push('<g class="pm-spark" style="animation-delay:' + (k * 0.35) + 's">' + spark(spots[k][0], spots[k][1], 5.5, st.l === '#FFFDF8' ? '#FFD54A' : st.l) + '</g>');
    out.push('</svg>');
    return out.join('');
  }

  /** 같은 탄생석+MBTI가 겹치는 사람에게 배지·얼굴 장식을 나눠 줌. list: 아바타 배열 → { id: {pin, acc} } */
  function distinct(list) {
    var groups = {}, outp = {};
    list.slice().sort(function (a, b) { return String(a.id) < String(b.id) ? -1 : 1; }).forEach(function (a) {
      var k = (a.month || 0) + '|' + (a.mbti || '');
      (groups[k] = groups[k] || []).push(a);
    });
    var ACC = [3, 4, 5, 6, 1, 2];
    Object.keys(groups).forEach(function (k) {
      groups[k].forEach(function (a, i) {
        if (!i) return;
        var s = Number(a.seed) || i * 7;
        outp[a.id] = { pin: 1 + (s + i) % 8, acc: i >= 2 ? ACC[(s + i) % ACC.length] : 0 };
      });
    });
    return outp;
  }

  function prop(n, st) {
    var g = '<g transform="translate(106 92)">';
    switch (n) {
      case 1: g += '<rect x="-9" y="-14" width="18" height="24" rx="2" fill="#F3E3C3" stroke="' + INK + '" stroke-width="2"/><rect x="-4" y="-17" width="8" height="5" rx="1.5" fill="#B88A5A" stroke="' + INK + '" stroke-width="1.5"/><path d="M-5 -6 l2 2 l4 -4 M-5 1 l2 2 l4 -4" stroke="#2E9E5B" stroke-width="2" fill="none"/>'; break;
      case 2: g += '<path d="M0 8 C-14 -2 -10 -14 -2 -10 L0 -8 L2 -10 C10 -14 14 -2 0 8 Z" fill="#F06A86" stroke="' + INK + '" stroke-width="2" stroke-linejoin="round"/>'; break;
      case 3: g += '<path d="M-9 -14 h18 v6 q0 9 -9 11 q-9 -2 -9 -11 z" fill="#F7C948" stroke="' + INK + '" stroke-width="2"/><rect x="-2" y="2" width="4" height="6" fill="#E0A82E"/><rect x="-7" y="8" width="14" height="4" rx="1" fill="#B88A2E" stroke="' + INK + '" stroke-width="1.5"/>'; break;
      case 4: g += '<path d="M-12 0 q0 -13 14 -13 q12 0 12 9 q0 5 -6 5 q-4 0 -4 4 q0 6 -7 6 q-9 0 -9 -11 z" fill="#F3E3C3" stroke="' + INK + '" stroke-width="2"/><circle cx="-5" cy="-6" r="2.4" fill="#E8606F"/><circle cx="2" cy="-8" r="2.4" fill="#4C8DF0"/><circle cx="8" cy="-4" r="2.4" fill="#F7C948"/>'; break;
      case 5: g += '<circle cx="0" cy="-6" r="9" fill="' + st.l + '" fill-opacity=".55" stroke="' + INK + '" stroke-width="2.6"/><path d="M6 1 l7 9" stroke="#7A5A3A" stroke-width="4.5" stroke-linecap="round"/>'; break;
      case 6: g += '<path d="M-6 -16 q6 -6 12 0" stroke="' + INK + '" stroke-width="2" fill="none"/><rect x="-8" y="-14" width="16" height="22" rx="4" fill="#FFE9A8" stroke="' + INK + '" stroke-width="2"/><circle cx="0" cy="-3" r="4" fill="#FFB81C"/><rect x="-9" y="6" width="18" height="4" rx="1.5" fill="#7A5A3A"/>'; break;
      case 7: g += '<path d="M-12 2 L14 -12 L4 10 L1 2 Z" fill="#fff" stroke="' + INK + '" stroke-width="2" stroke-linejoin="round"/><path d="M1 2 L14 -12" stroke="' + INK + '" stroke-width="1.4"/>'; break;
      case 8: g += '<path d="M-3 12 L-3 -20" stroke="#7A5A3A" stroke-width="3" stroke-linecap="round"/><path d="M-2 -20 L16 -15 L-2 -9 Z" fill="' + st.c + '" stroke="' + INK + '" stroke-width="2" stroke-linejoin="round"/>'; break;
      case 9: g += '<path d="M0 10 Q0 -2 0 -6" stroke="#4E9A2F" stroke-width="2.6"/><path d="M0 -4 Q-12 -6 -10 -16 Q0 -14 0 -4 Z" fill="#8CD45A" stroke="' + INK + '" stroke-width="1.8"/><path d="M0 -6 Q10 -10 12 -18 Q2 -18 0 -6 Z" fill="#A6E070" stroke="' + INK + '" stroke-width="1.8"/>'; break;
    }
    return g + '</g>';
  }

  function crown(rank, tilt) {
    var c = ['#FFC83D', '#DCE3EA', '#E39A5B'][rank - 1];
    var d = ['#C9901A', '#9AA6B2', '#A8632F'][rank - 1];
    return '<g transform="rotate(' + tilt + ' 70 60) translate(70 22)">' +
      '<path d="M-15 6 L-15 -8 L-7 -1 L0 -11 L7 -1 L15 -8 L15 6 Z" fill="' + c + '" stroke="' + d + '" stroke-width="2" stroke-linejoin="round"/>' +
      '<circle cx="0" cy="1" r="2.6" fill="#E8414F"/><circle cx="-9" cy="2" r="1.8" fill="#4C8DF0"/><circle cx="9" cy="2" r="1.8" fill="#2EAF6B"/>' +
      '<text x="0" y="-14" text-anchor="middle" font-size="9" font-weight="800" fill="' + d + '" font-family="sans-serif">' + rank + '</text></g>';
  }

  function spark(x, y, s, c) {
    return '<path d="M' + x + ' ' + (y - s) + ' Q' + x + ' ' + y + ' ' + (x + s) + ' ' + y + ' Q' + x + ' ' + y + ' ' + x + ' ' + (y + s) + ' Q' + x + ' ' + y + ' ' + (x - s) + ' ' + y + ' Q' + x + ' ' + y + ' ' + x + ' ' + (y - s) + ' Z" fill="' + c + '" stroke="#fff" stroke-width=".6"/>';
  }
  function star(x, y, s, c) {
    var p = [];
    for (var i = 0; i < 10; i++) {
      var a = -Math.PI / 2 + i * Math.PI / 5;
      var rr = i % 2 ? s * 0.45 : s;
      p.push((x + Math.cos(a) * rr).toFixed(1) + ' ' + (y + Math.sin(a) * rr).toFixed(1));
    }
    return '<path d="M' + p.join(' L') + ' Z" fill="' + c + '" stroke="' + INK + '" stroke-width="1.4" stroke-linejoin="round"/>';
  }

  /** 사람이 읽는 설명: "자수정 · ENFP · 7번 열정가" */
  function describe(av) {
    var parts = [stoneOf(av.month).name];
    if (av.mbti) parts.push(av.mbti);
    var e = String(av.enn || '');
    if (e) parts.push(e + ' ' + (ENN_NAME[e.charAt(0)] || ''));
    return parts.join(' · ');
  }

  global.PMAvatar = { svg: svg, line: line, stoneOf: stoneOf, describe: describe, distinct: distinct, TEACHERS: TEACHERS, STONES: STONES, ENN_NAME: ENN_NAME, ENN_ITEM: ENN, esc: esc };
})(window);
