/* PROJECT ME — 모니터 대사집 (두 명 대화 · 단체 · 수업 시간)
 * 두 사람이 만나면 MBTI·애니어그램·탄생석·왕관·성장 단계를 보고 어울리는 대화를 고릅니다.
 * lines: [[말하는 사람(0=먼저 다가간 사람, 1=상대), 대사], …]   fx: 끝나고 함께 하는 동작
 *   highfive 하이파이브 · heart 하트 · spark 반짝 · laugh 깔깔 · dance 같이 춤 · gem 보석 주고받기 · bow 꾸벅
 */
(function (global) {
  'use strict';

  var A = global.PMAvatar;
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function short(name) { name = String(name || ''); return name.length === 3 ? name.slice(1) : name; }
  function has(av, i, ch) { return String(av.mbti || '').charAt(i) === ch; }
  function enn(av) { return Number(String(av.enn || '').charAt(0)) || 0; }

  // c: 조건(a, b, ctx) — 없으면 누구나. w: 가중치
  var PAIRS = [
    // ── 누구나
    { lines: [[0, '{b}! 안녕~'], [1, '{a}! 반가워 😊']], fx: 'highfive' },
    { lines: [[0, '오늘 기분 어때?'], [1, '너 보니까 더 좋아졌어!'], [0, 'ㅎㅎ 나도!']], fx: 'heart' },
    { lines: [[0, '우리 같이 앉을래?'], [1, '좋아, 옆자리 찜!']], fx: 'highfive' },
    { lines: [[0, '지난주에 배운 거 기억나?'], [1, '응! 나를 깎아서 보석이 되는 거!']], fx: 'spark' },
    { lines: [[0, '하이파이브!'], [1, '짝!!']], fx: 'highfive' },
    { lines: [[0, '오늘도 와 줘서 고마워.'], [1, '너도! 같이 있어서 든든해.']], fx: 'heart' },
    { lines: [[0, '우리 언제 이렇게 친해졌지?'], [1, '처음부터였던 것 같은데? ㅋㅋ']], fx: 'laugh' },
    { lines: [[0, '내 모자 반짝이는 거 봤어?'], [1, '완전 보석이다 ✨'], [0, '네 것도!']], fx: 'spark' },
    { lines: [[0, '춤 한번 출까?'], [1, '하나 둘 셋!']], fx: 'dance' },
    { lines: [[0, 'Slowly…'], [1, '…but surely!']], fx: 'highfive' },
    { lines: [[0, '이거 너 줄게 💎'], [1, '우와, 고마워! 나도 이거!']], fx: 'gem' },
    { lines: [[0, '오늘 끝나고 뭐 해?'], [1, '집 가서 오늘 배운 거 생각해 보려고.'], [0, '멋지다!']], fx: 'spark' },
    { lines: [[0, '배고프다…'], [1, '수업 끝나고 같이 먹자!']], fx: 'laugh' },
    { lines: [[0, '요즘 나 좀 자란 것 같지 않아?'], [1, '응! 키도 마음도!']], fx: 'heart' },
    { lines: [[0, '{b}, 오늘 표정 좋다!'], [1, '진짜? 좋은 일 있었거든 ㅎㅎ']], fx: 'spark' },
    { lines: [[0, '꾸벅, 오늘도 잘 부탁해!'], [1, '나도 잘 부탁해!']], fx: 'bow' },

    // ── 같은 모자 색 · 같은 표정 (상점에서 산 것)
    { c: function (a, b) { return a.month && a.month === b.month; }, w: 4, lines: [[0, '어? 너도 {stone} 모자야?'], [1, '모자 색 쌍둥이다!!'], [0, '보석 쌍둥이 ✨']], fx: 'gem' },
    { c: function (a, b) { return a.mbti && a.mbti === b.mbti; }, w: 4, lines: [[0, '어, 우리 표정 똑같다!'], [1, '헉, 같은 거 샀네 ㅋㅋ'], [0, '취향 통했다!']], fx: 'laugh' },
    // ── 보석 상점
    { c: function (a, b) { return (b.stage || 0) === 0; }, w: 2, lines: [[0, '보석 모아서 뭐 살 거야?'], [1, '음… 모자 색부터 바꿀래!'], [0, '나도 고민 중이야 ㅎㅎ']], fx: 'gem' },
    { c: function (a, b) { return b.month && b.month !== a.month; }, w: 2, lines: [[0, '{b}, 모자 새로 샀어? 예쁘다!'], [1, '헤헤, 출석 보석 모아서 샀지!']], fx: 'heart' },
    { c: function (a, b) { return b.enn && !a.enn; }, w: 2, lines: [[0, '손에 든 거 뭐야? 멋있다!'], [1, '상점에서 샀어! 너도 하나 골라 봐.']], fx: 'spark' },
    { lines: [[0, '오늘 보석 몇 개 받았어?'], [1, '출석하고 일찍 와서 더 받았어!'], [0, '나도 내일 일찍 와야지!']], fx: 'gem' },
    // ── E ↔ I
    { c: function (a, b) { return has(a, 0, 'E') && has(b, 0, 'I'); }, w: 2, lines: [[0, '오늘 무슨 일 있었는지 다 말해 줘!'], [1, '음… 조용히 하나만 말해 줄게 😊'], [0, '그거면 충분해!']], fx: 'heart' },
    { c: function (a, b) { return has(a, 0, 'I') && has(b, 0, 'E'); }, w: 2, lines: [[0, '저기… 안녕.'], [1, '와! 먼저 인사해 줘서 너무 좋아!']], fx: 'heart' },
    { c: function (a, b) { return has(a, 0, 'E') && has(b, 0, 'E'); }, w: 2, lines: [[0, '야아아 안녕!!'], [1, '안녀어엉!!'], [0, '텐션 최고!']], fx: 'dance' },
    { c: function (a, b) { return has(a, 0, 'I') && has(b, 0, 'I'); }, w: 2, lines: [[0, '(조용히 손 흔들기)'], [1, '(조용히 같이 흔들기)'], [0, '…좋다.']], fx: 'heart' },
    // ── T ↔ F
    { c: function (a, b) { return has(a, 2, 'T') && has(b, 2, 'F'); }, w: 2, lines: [[0, '그 고민, 이렇게 하면 풀릴 거야.'], [1, '그렇게 말해 주니까 마음이 편해졌어!']], fx: 'highfive' },
    { c: function (a, b) { return has(a, 2, 'F') && has(b, 2, 'T'); }, w: 2, lines: [[0, '요즘 힘든 거 없어?'], [1, '음… 사실 조금. 들어 줄래?'], [0, '당연하지!']], fx: 'heart' },
    // ── J ↔ P
    { c: function (a, b) { return has(a, 3, 'J') && has(b, 3, 'P'); }, w: 2, lines: [[0, '오늘 계획 세웠어?'], [1, '계획은… 지금 세우면 되지!'], [0, 'ㅋㅋ 같이 세우자.']], fx: 'laugh' },
    { c: function (a, b) { return has(a, 3, 'P') && has(b, 3, 'J'); }, w: 2, lines: [[0, '우리 갑자기 뭐 재밌는 거 할까?'], [1, '좋아, 10분만!'], [0, '역시 믿음직해 👍']], fx: 'dance' },
    // ── N ↔ N, S ↔ S
    { c: function (a, b) { return has(a, 1, 'N') && has(b, 1, 'N'); }, w: 2, lines: [[0, '만약 우리가 진짜 보석이면 무슨 빛일까?'], [1, '나는 새벽빛! 너는?'], [0, '난 노을빛 🌅']], fx: 'spark' },
    { c: function (a, b) { return has(a, 1, 'S') && has(b, 1, 'S'); }, w: 2, lines: [[0, '오늘 날씨 딱 좋지?'], [1, '응, 오는 길에 하늘 봤어.']], fx: 'heart' },
    { c: function (a, b) { return has(a, 1, 'N') && has(b, 1, 'S'); }, w: 1, lines: [[0, '우주 끝엔 뭐가 있을까?'], [1, '일단 지금 여기 간식부터 ㅋㅋ']], fx: 'laugh' },
    // ── 애니어그램 시너지
    { c: function (a) { return enn(a) === 2; }, w: 2, lines: [[0, '도와줄 거 없어?'], [1, '마침 필요했어! 고마워 💛']], fx: 'heart' },
    { c: function (a) { return enn(a) === 8; }, w: 2, lines: [[0, '걱정 마, 내가 앞장설게!'], [1, '너랑 있으면 든든해.']], fx: 'highfive' },
    { c: function (a, b) { return enn(a) === 7 && enn(b) === 9; }, w: 4, lines: [[0, '재밌는 거 하자 재밌는 거!'], [1, '좋아, 천천히 같이 하자~']], fx: 'dance' },
    { c: function (a, b) { return enn(a) === 5; }, w: 2, lines: [[0, '보석은 왜 빛나는지 알아?'], [1, '음… 다듬어서?'], [0, '정답! 빛을 여러 번 꺾어서래 🔍']], fx: 'spark' },
    { c: function (a) { return enn(a) === 3; }, w: 2, lines: [[0, '오늘 목표 하나씩 말해 보자!'], [1, '난 질문 하나 하기!'], [0, '좋아, 꼭 하자!']], fx: 'highfive' },
    { c: function (a) { return enn(a) === 6; }, w: 2, lines: [[0, '준비물 챙겼어?'], [1, '앗… 같이 봐도 돼?'], [0, '물론이지!']], fx: 'heart' },
    { c: function (a) { return enn(a) === 4; }, w: 2, lines: [[0, '너만의 색깔이 있어서 좋아.'], [1, '헤헤, 너도 정말 특별해.']], fx: 'heart' },
    { c: function (a) { return enn(a) === 1; }, w: 2, lines: [[0, '모자 비뚤어졌어, 내가 고쳐 줄게.'], [1, '오, 완벽해졌다!']], fx: 'spark' },
    { c: function (a) { return enn(a) === 9; }, w: 2, lines: [[0, '오늘은 다 같이 사이좋게~'], [1, '평화 그 자체 🌿']], fx: 'heart' },
    // ── 왕관 · 성장
    { c: function (a, b) { return b.order === 1; }, w: 5, lines: [[0, '오늘 1등 축하해! 금왕관 멋지다 👑'], [1, '고마워! 내일은 네가 써 봐!']], fx: 'highfive' },
    { c: function (a, b) { return b.order >= 2 && b.order <= 3; }, w: 3, lines: [[0, '왕관 반짝반짝하다!'], [1, '일찍 오니까 좋더라 ㅎㅎ']], fx: 'spark' },
    { c: function (a, b) { return (b.stage || 0) > (a.stage || 0); }, w: 3, lines: [[0, '와, 너 벌써 {bstage}야?'], [1, '보석 꾸준히 모았더니 됐어!'], [0, '나도 곧 따라갈게!']], fx: 'spark' },
    { c: function (a, b) { return (b.stage || 0) === 3; }, w: 3, lines: [[0, '망토랑 고글 진짜 멋있다!'], [1, 'Lv3까지 오래 걸렸어 ㅎㅎ'], [0, 'Slowly but surely!']], fx: 'dance' },
    // ── 방 테마
    { c: function (a, b, x) { return x.theme === '보석 공방'; }, w: 2, lines: [[0, '망치질 같이 해 볼래?'], [1, '쾅! 쾅! 단단해지는 중!']], fx: 'highfive' },
    { c: function (a, b, x) { return x.theme === '보석 공방'; }, w: 1, lines: [[0, '불 앞에 있으니까 따뜻하다.'], [1, '연단은 뜨겁지만, 그래서 빛나는 거래.']], fx: 'spark' },
    { c: function (a, b, x) { return x.theme === '원석 광산'; }, w: 2, lines: [[0, '여기 원석 있다! 너 닮았어.'], [1, '진짜? 아직 거칠지만 빛날 거야!']], fx: 'gem' },
    { c: function (a, b, x) { return x.theme === '연마실'; }, w: 2, lines: [[0, '한 면씩 다듬는 중이야.'], [1, '나도! 매주 한 면씩!']], fx: 'spark' },
    { c: function (a, b, x) { return x.theme === '빛의 전시실'; }, w: 2, lines: [[0, '우리도 저기 전시될 수 있을까?'], [1, '이미 반짝이는걸?']], fx: 'spark' },
    // ── 아침 · 저녁
    { c: function (a, b, x) { return x.hour < 12; }, w: 2, lines: [[0, '좋은 아침!'], [1, '아침부터 반짝반짝하네 ☀️']], fx: 'highfive' },
    { c: function (a, b, x) { return x.hour >= 17; }, w: 2, lines: [[0, '저녁은 먹고 왔어?'], [1, '응! 힘 넘쳐!']], fx: 'laugh' }
  ];

  function pair(a, b, ctx) {
    ctx = ctx || {};
    var list = [], total = 0;
    PAIRS.forEach(function (p) {
      if (p.c && !p.c(a, b, ctx)) return;
      var w = p.w || 1;
      list.push([p, w]); total += w;
    });
    var r = Math.random() * total, chosen = list[0][0];
    for (var i = 0; i < list.length; i++) { r -= list[i][1]; if (r <= 0) { chosen = list[i][0]; break; } }
    var map = {
      '{a}': short(a.name), '{b}': short(b.name),
      '{stone}': A.colorName(((a.look || {}).color) || ''), '{mbti}': a.mbti || '',
      '{bstage}': ['스타터', 'Lv1', 'Lv2', 'Lv3'][b.stage || 0]
    };
    return {
      lines: chosen.lines.map(function (l) { return [l[0], l[1].replace(/\{\w+\}/g, function (k) { return map[k] != null ? map[k] : k; })]; }),
      fx: chosen.fx
    };
  }

  var GROUP = [
    { call: '다 같이 모여 봐!', chorus: ['Slowly but surely!', '파이팅!', '오늘도 반짝!'] },
    { call: 'PROJECT ME 하나 둘 셋!', chorus: ['화이팅!!', 'ME!!', '반짝!!'] },
    { call: '우리 사진 찍자! 김치~', chorus: ['김치~!', '브이 ✌️', '치즈~!'] },
    { call: '동그랗게 서 보자!', chorus: ['짠!', '완성!', '보석 반지 모양!'] },
    { call: '오늘의 구호 한번 할까?', chorus: ['천천히, 그러나 확실히!', 'Slowly but surely!', '나를 깎아 보석으로!'] },
    { call: '기차놀이 할 사람~', chorus: ['칙칙폭폭!', '나도 나도!', '출발~!'] }
  ];

  var SOON = ['곧 수업이다!', '교실 갈 준비~', '자리 맡으러 가자!', '두근두근!', '오늘 수업 기대돼!', '책 챙겼지?', '문 앞으로 가자!'];
  var RUSH = ['가자아!!', '수업이다!', '나 먼저!', '뛰지 말고… 아니 뛰자!', '같이 가!', '앞자리!', '출발~!'];
  var BACK = ['수고했어!', '오늘 좋았다!', '다음 시간에 또 봐!', '배운 거 꼭 기억할래.', '마음이 반짝해졌어.', '끝났다~ 쉬자!'];

  var CLASS = ['메모 메모…', '아하!', '그렇구나…', '오 이거 중요하다!', '(끄덕끄덕)', '받아 적는 중 ✏️', '나도 그런 적 있어.', '질문 있어요!', '마음에 남는다.', '오늘 말씀 좋다…', '정리해 둬야지.', '와, 몰랐어!'];
  var HAND = ['저요!', '질문 있어요!', '제 생각은요…', '저도 해 볼래요!'];
  var LECTURE = [
    '자, 오늘도 반가워요!', '나는 어떤 사람일까요?', '천천히, 그러나 확실하게!', '보석은 깎일수록 빛나요.',
    '오늘 말씀을 같이 읽어 볼까요?', '옆 친구에게 한마디 해 볼까요?', '좋은 질문이에요!', '잘하고 있어요 👏',
    '한 사람씩 생각을 나눠 볼게요.', '말씀이 나를 세워요.', '이번 주에 해 볼 한 가지를 적어 봐요.', '오늘 나는 어떻게 움직일까요?',
    '조금 어려워도 괜찮아요.', '서로를 응원해 주세요.', '다 같이 박수!'
  ];
  var TEACHER_REPLY = ['좋아요, {n}!', '{n}, 멋진 생각이에요!', '{n}, 말해 볼까요?', '{n}, 고마워요!'];
  var WELCOME = ['어서 와요, {n}!', '{n}, 자리에 앉아요~', '{n} 왔구나, 반가워요!'];

  global.PMTalk = {
    pair: pair, short: short, pick: pick,
    group: function () { return pick(GROUP); },
    soon: function () { return pick(SOON); },
    rush: function () { return pick(RUSH); },
    back: function () { return pick(BACK); },
    cls: function () { return pick(CLASS); },
    hand: function () { return pick(HAND); },
    lecture: function () { return pick(LECTURE); },
    reply: function (name) { return pick(TEACHER_REPLY).replace('{n}', short(name)); },
    welcome: function (name) { return pick(WELCOME).replace('{n}', short(name)); },
    count: PAIRS.length
  };
})(window);
