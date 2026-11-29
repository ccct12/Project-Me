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

  var ENN = {
    1: '체크리스트', 2: '하트', 3: '트로피', 4: '팔레트', 5: '돋보기', 6: '랜턴', 7: '종이비행기', 8: '깃발', 9: '새싹'
  };
  var ENN_NAME = { 1: '개혁가', 2: '조력가', 3: '성취가', 4: '예술가', 5: '탐구자', 6: '충성가', 7: '열정가', 8: '도전가', 9: '평화주의자' };

  // ───────────────────────── 대사 (MBTI별 + 애니어그램별) ─────────────────────────
  var LINES = {
    ENFP: ['오늘 뭔가 반짝이는 일이 생길 것 같아!', '다들 왔어? 같이 빛나 보자!', '나 오늘 아이디어 폭발 직전이야 ✨'],
    ENFJ: ['다들 와 줘서 고마워!', '오늘도 서로 응원하자 💛', '함께라서 더 단단해지는 것 같아.'],
    ENTP: ['오늘은 뭘 새로 깎아 볼까?', '질문 하나 생겼는데, 들어 볼래?', '다르게 생각하면 더 빛날걸?'],
    ENTJ: ['오늘 목표는 하나, 한 단계 더!', '자, 시작해 볼까?', '계획대로 착착 다듬는 중.'],
    ESFP: ['짠! 나 왔어~', '오늘 분위기 최고다!', '웃으면 보석도 더 반짝여!'],
    ESFJ: ['아직 안 온 친구 없지?', '오늘 간식 있으면 나눠 먹자!', '다들 컨디션 괜찮아?'],
    ESTP: ['일단 해 보면 알지!', '먼저 도착! 몸 풀어 둘게.', '망치 들어 볼까? 쾅쾅!'],
    ESTJ: ['시간 딱 맞췄다.', '오늘 할 일부터 정리하자.', '꾸준함이 실력이야.'],
    INFP: ['오늘의 나를 조금 더 알고 싶어.', '조용히… 그래도 반가워.', '마음속 원석이 조금 빛나는 느낌.'],
    INFJ: ['오늘 들을 말씀이 기대돼.', '천천히, 깊게 다듬어 갈래.', '모두에게 좋은 하루였으면.'],
    INTP: ['보석은 왜 빛날까… 궁금하다.', '생각 정리 중… 잠깐만.', '구조를 알면 더 잘 다듬을 수 있어.'],
    INTJ: ['오늘은 여기까지 성장할 계획.', '한 걸음씩, 정확하게.', '연단은 과정일 뿐, 결과는 빛.'],
    ISFP: ['오늘 하늘 색 예뻤어.', '나만의 색으로 빛날래.', '살살 다듬어 줘…'],
    ISFJ: ['자리 정리해 둘게.', '어제보다 조금 더 따뜻하게.', '필요한 거 있으면 말해 줘.'],
    ISTP: ['조용히 손부터 움직이는 중.', '도구 상태 확인 완료.', '말보단 결과로.'],
    ISTJ: ['출석 완료. 오늘도 성실하게.', '정해진 대로 차근차근.', 'Slowly but surely.']
  };
  var ENN_LINES = {
    1: '오늘도 바르게, 한 줄씩 체크!', 2: '도움 필요한 사람 있으면 불러 줘!', 3: '오늘 목표 달성해 보자!',
    4: '나만의 빛깔을 찾는 중이야.', 5: '오늘 배울 것, 다 알아 갈 거야.', 6: '같이 있으면 든든해.',
    7: '재밌는 거 하자, 재밌는 거!', 8: '어려운 건 내가 먼저 해 볼게.', 9: '천천히 해도 괜찮아, 다 같이 가자.'
  };
  var DEFAULT_LINES = ['안녕! 오늘도 반가워.', '조금씩, 꾸준히!', '나를 깎아 보석이 되는 중.', 'Slowly but surely!'];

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
    if (ENN_LINES[e]) pool.push(ENN_LINES[e]);
    return pick(r, pool);
  }

  function stoneOf(month) { return STONES[month] || STONES[0]; }

  /**
   * opts: { stage(0~), stages(단계 수), progress(0~1), rank(1~3 도착 순위), mood('joy'|'') }
   * 반환: SVG 문자열 (viewBox 0 0 140 170, 발 아래 중앙이 (70,166))
   */
  function svg(av, opts) {
    opts = opts || {};
    var r = rng((av.seed || 7) + 13);
    var st = stoneOf(av.month);
    var mb = av.mbti || '';
    var E = mb.charAt(0) !== 'I', N = mb.charAt(1) === 'N', T = mb.charAt(2) === 'T', P = mb.charAt(3) === 'P';
    var hasMbti = !!mb;
    var enn = Number(String(av.enn || '').charAt(0)) || 0;
    var stages = Math.max(1, opts.stages || 3);
    var stage = Math.max(0, Math.min(stages - 1, av.stage || 0));
    var grow = stages > 1 ? stage / (stages - 1) : 1; // 0 ~ 1
    var skin = SKIN[Math.floor(r() * SKIN.length)];
    var uid = 'a' + (av.id || 'x').replace(/\W/g, '') + Math.floor(r() * 1e6);

    // 얼굴 비율: 사람마다 조금씩
    var headW = 40 + r() * 5;
    var headH = 35 + r() * 4;
    var eyeGap = 13 + r() * 4;
    var eyeY = 86 + r() * 3;
    var tilt = P ? (r() < 0.5 ? -9 : 7) : 0;

    // 키: 초등 작게 → 고등 크게
    var scale = 0.78 + 0.22 * grow;
    var out = [];
    out.push('<svg viewBox="0 0 140 170" xmlns="http://www.w3.org/2000/svg" class="pm-avatar">');
    out.push('<defs>' +
      '<linearGradient id="' + uid + 'g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + st.l + '"/><stop offset=".55" stop-color="' + st.c + '"/><stop offset="1" stop-color="' + st.d + '"/></linearGradient>' +
      '<radialGradient id="' + uid + 'h" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="' + st.l + '" stop-opacity=".75"/><stop offset="1" stop-color="' + st.l + '" stop-opacity="0"/></radialGradient>' +
      '</defs>');

    // 바닥 그림자
    out.push('<ellipse cx="70" cy="164" rx="' + (30 * scale + 4) + '" ry="5" fill="#000" opacity=".16"/>');

    // 고등(마지막 단계) 이상: 뒤쪽 빛
    if (grow >= 1 && stages > 1) out.push('<circle cx="70" cy="96" r="66" fill="url(#' + uid + 'h)" class="pm-glow"/>');
    // 1~3등: 은은한 후광
    if (opts.rank >= 1 && opts.rank <= 3) out.push('<circle cx="70" cy="92" r="58" fill="' + ['#FFD54A', '#E6ECF2', '#F0B27A'][opts.rank - 1] + '" opacity=".28"/>');

    out.push('<g transform="translate(70 166) scale(' + scale.toFixed(3) + ') translate(-70 -166)">');

    // 고등: 망토 (몸 뒤)
    if (stage >= 2) {
      out.push('<path d="M42 112 Q30 150 36 162 L104 162 Q110 150 98 112 Z" fill="' + st.d + '" stroke="' + INK + '" stroke-width="2.4" stroke-linejoin="round"/>');
      out.push('<path d="M48 118 Q42 146 46 158" stroke="' + st.c + '" stroke-width="3" fill="none" opacity=".6"/>');
    }

    // 몸 + 다리
    out.push('<path d="M46 116 Q42 146 50 158 Q56 164 62 158 L64 150 L76 150 L78 158 Q84 164 90 158 Q98 146 94 116 Z" fill="' + skin + '" stroke="' + INK + '" stroke-width="2.6" stroke-linejoin="round"/>');
    // 팔 (왼쪽 내림, 오른쪽 물건 들기)
    out.push('<path d="M47 120 Q34 130 36 140 Q40 146 46 140 Q48 132 52 128" fill="' + skin + '" stroke="' + INK + '" stroke-width="2.4" stroke-linejoin="round"/>');
    out.push('<path d="M93 120 Q106 116 110 106 Q112 100 106 99 Q100 100 98 108 Q94 114 89 118" fill="' + skin + '" stroke="' + INK + '" stroke-width="2.4" stroke-linejoin="round"/>');

    // 중등 이상: 스카프 + 가방
    if (stage >= 1) {
      out.push('<path d="M52 109 Q70 120 88 109 L90 116 Q70 128 50 116 Z" fill="' + st.c + '" stroke="' + INK + '" stroke-width="2" stroke-linejoin="round"/>');
      out.push('<path d="M60 117 L54 134 L63 131 L66 120 Z" fill="' + st.l + '" stroke="' + INK + '" stroke-width="1.8" stroke-linejoin="round"/>');
      out.push('<path d="M52 112 L86 146" stroke="#8A6A4A" stroke-width="3"/>');
      out.push('<rect x="78" y="136" width="18" height="14" rx="3" fill="#E8D3A8" stroke="' + INK + '" stroke-width="1.8"/>');
      out.push('<path d="M80 139 h14" stroke="#C9A86E" stroke-width="2"/>');
      out.push('<path d="M87 141 l3 3 l-3 3 l-3 -3 z" fill="' + st.c + '"/>');
    }

    // 머리
    out.push('<ellipse cx="70" cy="82" rx="' + headW.toFixed(1) + '" ry="' + headH.toFixed(1) + '" fill="' + skin + '" stroke="' + INK + '" stroke-width="2.6"/>');

    // 볼터치
    var blush = hasMbti && !T ? 6.5 : 5;
    out.push('<ellipse cx="' + (70 - eyeGap - 7) + '" cy="' + (eyeY + 9) + '" rx="' + blush + '" ry="' + (blush * 0.62) + '" fill="#F7A1B0" opacity=".75"/>');
    out.push('<ellipse cx="' + (70 + eyeGap + 7) + '" cy="' + (eyeY + 9) + '" rx="' + blush + '" ry="' + (blush * 0.62) + '" fill="#F7A1B0" opacity=".75"/>');

    // S: 주근깨
    if (hasMbti && !N && r() < 0.6) {
      [[-1, 0], [1, 0]].forEach(function (s) {
        var x = 70 + s[0] * (eyeGap + 7);
        out.push('<circle cx="' + (x - 2) + '" cy="' + (eyeY + 6) + '" r="1" fill="#C98B6B"/><circle cx="' + (x + 2) + '" cy="' + (eyeY + 7) + '" r="1" fill="#C98B6B"/>');
      });
    }

    // 눈
    var wink = P && E && r() < 0.5;
    var calm = hasMbti && !E && r() < 0.45;
    var eyeR = E ? 5.6 : 4.4;
    var iris = r() < 0.5 ? INK : st.d;
    [-1, 1].forEach(function (s, i) {
      var x = 70 + s * eyeGap;
      if ((wink && i === 1) || opts.mood === 'joy') {
        out.push('<path d="M' + (x - 5) + ' ' + (eyeY + 1) + ' Q' + x + ' ' + (eyeY - 5) + ' ' + (x + 5) + ' ' + (eyeY + 1) + '" stroke="' + INK + '" stroke-width="2.6" fill="none" stroke-linecap="round"/>');
      } else if (calm) {
        out.push('<path d="M' + (x - 5) + ' ' + eyeY + ' Q' + x + ' ' + (eyeY + 4) + ' ' + (x + 5) + ' ' + eyeY + '" stroke="' + INK + '" stroke-width="2.6" fill="none" stroke-linecap="round"/>');
      } else {
        out.push('<ellipse cx="' + x + '" cy="' + eyeY + '" rx="' + eyeR + '" ry="' + (eyeR * 1.12) + '" fill="' + iris + '"/>');
        out.push('<circle cx="' + (x - 1.6) + '" cy="' + (eyeY - 2) + '" r="' + (eyeR * 0.38) + '" fill="#fff"/>');
        if (E) out.push('<circle cx="' + (x + 1.8) + '" cy="' + (eyeY + 1.8) + '" r="1" fill="#fff" opacity=".8"/>');
      }
      // T: 또렷한 눈썹
      if (hasMbti && T) {
        var y0 = eyeY - 10;
        out.push('<path d="M' + (x - s * 7) + ' ' + (y0 - 1) + ' L' + (x + s * 4) + ' ' + (y0 + 3) + '" stroke="' + INK + '" stroke-width="2.6" stroke-linecap="round"/>');
      }
    });

    // N: 눈가 반짝
    if (hasMbti && N) out.push(spark(70 + eyeGap + 13, eyeY - 10, 4, '#FFD54A'));

    // 입
    var mouths = E ? ['open', 'open', 'smile', 'cat'] : ['smile', 'smile', 'small', 'cat'];
    var m = hasMbti ? pick(r, mouths) : 'smile';
    if (opts.mood === 'joy') m = 'open';
    var my = eyeY + 11;
    if (m === 'open') out.push('<path d="M64 ' + my + ' Q70 ' + (my + 9) + ' 76 ' + my + ' Z" fill="#E8606F" stroke="' + INK + '" stroke-width="2" stroke-linejoin="round"/>');
    else if (m === 'cat') out.push('<path d="M63 ' + my + ' Q66.5 ' + (my + 4) + ' 70 ' + my + ' Q73.5 ' + (my + 4) + ' 77 ' + my + '" stroke="' + INK + '" stroke-width="2.2" fill="none" stroke-linecap="round"/>');
    else if (m === 'small') out.push('<path d="M67 ' + (my + 1) + ' Q70 ' + (my + 3.5) + ' 73 ' + (my + 1) + '" stroke="' + INK + '" stroke-width="2.2" fill="none" stroke-linecap="round"/>');
    else out.push('<path d="M64 ' + my + ' Q70 ' + (my + 6) + ' 76 ' + my + '" stroke="' + INK + '" stroke-width="2.4" fill="none" stroke-linecap="round"/>');

    // 보석 베레모 (탄생석)
    out.push('<g transform="rotate(' + tilt + ' 70 60)">');
    out.push(beret(st, uid, r));
    if (hasMbti && N) out.push(star(48, 56, 6, '#FFD54A'));
    // 고등: 고글
    if (stage >= 2) {
      out.push('<rect x="40" y="64" width="60" height="6" rx="3" fill="#5A4636"/>');
      out.push('<g fill="#9FB6C8" stroke="#6B5544" stroke-width="2.4"><rect x="50" y="56" width="17" height="13" rx="5"/><rect x="73" y="56" width="17" height="13" rx="5"/></g>');
      out.push('<path d="M53 59 l5 0" stroke="#fff" stroke-width="2" stroke-linecap="round"/>');
    }
    out.push('</g>');

    // 애니어그램 물건 (오른손)
    if (ENN[enn]) out.push(prop(enn, st));

    // 1~3등 왕관
    if (opts.rank >= 1 && opts.rank <= 3) out.push(crown(opts.rank, tilt));

    out.push('</g>');

    // 단계 안 성장도 → 반짝임 (최대 4개)
    var n = Math.round((opts.progress != null ? opts.progress : av.progress || 0) * 4);
    var spots = [[18, 70], [122, 64], [14, 118], [126, 116]];
    for (var k = 0; k < n; k++) out.push('<g class="pm-spark" style="animation-delay:' + (k * 0.35) + 's">' + spark(spots[k][0], spots[k][1], 5.5, st.l === '#FFFDF8' ? '#FFD54A' : st.l) + '</g>');

    out.push('</svg>');
    return out.join('');
  }

  function beret(st, uid, r) {
    // 둥근 베레모를 여러 면(삼각형)으로 나눠 보석처럼
    var s = [];
    s.push('<path d="M26 72 Q22 46 50 36 Q72 28 96 38 Q120 50 114 70 Q100 62 70 63 Q40 64 26 72 Z" fill="url(#' + uid + 'g)" stroke="' + INK + '" stroke-width="2.6" stroke-linejoin="round"/>');
    var pts = [[34, 58], [48, 44], [62, 37], [78, 36], [94, 42], [106, 54]];
    var cx = 70, cy = 50;
    for (var i = 0; i < pts.length - 1; i++) {
      var a = pts[i], b = pts[i + 1];
      var shade = i % 2 ? st.l : st.c;
      s.push('<path d="M' + cx + ' ' + cy + ' L' + a[0] + ' ' + a[1] + ' L' + b[0] + ' ' + b[1] + ' Z" fill="' + shade + '" opacity="' + (0.35 + r() * 0.3).toFixed(2) + '"/>');
    }
    s.push('<path d="M' + cx + ' ' + cy + ' L28 68 M' + cx + ' ' + cy + ' L112 66 M' + cx + ' ' + cy + ' L70 63" stroke="#fff" stroke-width="1.2" opacity=".55"/>');
    s.push('<path d="M40 44 Q52 36 62 36" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" opacity=".8"/>');
    // 띠
    s.push('<path d="M27 71 Q70 58 113 69 L112 75 Q70 65 28 77 Z" fill="' + st.d + '" stroke="' + INK + '" stroke-width="2" stroke-linejoin="round"/>');
    // 꼭지 보석
    s.push('<path d="M70 26 l5 5 l-5 6 l-5 -6 z" fill="' + st.l + '" stroke="' + INK + '" stroke-width="1.8" stroke-linejoin="round"/>');
    return s.join('');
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

  global.PMAvatar = { svg: svg, line: line, stoneOf: stoneOf, describe: describe, STONES: STONES, ENN_NAME: ENN_NAME, ENN_ITEM: ENN, esc: esc };
})(window);
