/* PROJECT ME — 주간 테마 방 · 교실 (Gemini 배경 그림)
 *   보석 공방   — 불과 망치, 연단 (기본) · 벽면 4개 활동 구역(불 달구기 · 보석 세공 · 꾸미기 · 수다)
 *   원석 광산   — 숨은 원석 찾기 (FIND ME) · 구역: 광석 캐기 · 광차 · 랜턴
 *   연마실     — 한 면씩 다듬기 (BUILD ME) · 구역: 연마 바퀴 · 세공 책상 · 돋보기
 *   빛의 전시실 — 다듬은 내가 빛남 (MOVE ME) · 구역: 조명 무대 · 그림 이젤 · 진열장
 *   교실       — 수업 시간 (단상 · 칠판). 칠판 글씨는 화면이 씀
 * 좌표는 모두 화면 비율(%): 배경 그림을 화면에 꽉 채워 그립니다(16:9).
 */
(function (global) {
  'use strict';
  var IMG = global.PM_IMG_BASE || 'img/';

  // door: 문간 [왼, 위, 오른, 아래] · floor: 바닥 시작 y · zones: 공방 활동 구역(캐릭터가 가서 노는 곳)
  var ROOMS = {
    '보석 공방': { file: 'forge', door: [82.8, 27.1, 93.5, 68.5], floor: 70, particle: 'ember',
      zones: [{ x: 17, y: 73, name: '불 달구기', emo: '🔥', lines: ['불 앞이라 따뜻하다!', '쾅쾅! 단단해지는 중', '연단은 뜨거워도 빛나게 해 줘'] },
        { x: 44, y: 72.5, name: '보석 세공', emo: '💎', lines: ['한 면씩 깎는 중…', '반짝반짝 다듬기!', '이 면은 내 장점이야'] },
        { x: 59, y: 72.5, name: '꾸미기', emo: '✨', lines: ['오늘 모자 어때?', '거울아 거울아~', '리본 하나 달아 볼까?'] },
        { x: 73, y: 73, name: '수다', emo: '💛', lines: ['차 한잔 할래?', '오늘 있었던 일 말해 줘!', '여기 앉아서 이야기하자'] }] },
    // 광산·연마실·전시실: 바닥 뒤쪽(발 y73)에 구역 소품 그림을 세우고, 캐릭터는 그 앞(y75~)에서 놂
    //   img: rooms/ 그림 · w: 화면 가로 %  · play: 도착해서 하는 동작(nod 끄덕 · hop 점프 · spin 빙글 · show 자기 뽐내기 포즈)
    '원석 광산': { file: 'mine', door: [91.5, 30, 100, 68.5], floor: 70, particle: 'dust',
      zones: [{ x: 13, y: 75.5, img: 'mine_rock', w: 12, name: '광석 캐기', emo: '🔍', play: 'nod', lines: ['돌 속에 뭐가 숨어 있을까?', '톡톡… 원석 발견!', '숨은 내 장점 찾기 중'] },
        { x: 38, y: 75.5, img: 'mine_cart', w: 12, name: '광차', emo: '💎', play: 'hop', lines: ['보석 한가득이다!', '영차영차 밀어 보자'] },
        { x: 62, y: 75.5, img: 'mine_lamp', w: 8, name: '랜턴', emo: '💡', play: 'spin', lines: ['랜턴 덕분에 잘 보여', '어두워도 괜찮아!'] }] },
    '연마실': { file: 'polish', door: [82.8, 25.8, 94.3, 69], floor: 70, particle: 'mote',
      zones: [{ x: 11, y: 76, img: 'polish_wheel', w: 11, name: '연마 바퀴', emo: '✨', play: 'nod', lines: ['위이잉~ 한 면 더!', '천천히, 그러나 확실하게'] },
        { x: 45, y: 75.5, img: 'polish_table', w: 13, name: '세공 책상', emo: '💎', play: 'nod', lines: ['핀셋으로 콕!', '집중… 집중…'] },
        { x: 74, y: 75.5, img: 'polish_light', w: 9, name: '돋보기', emo: '🔍', play: 'hop', lines: ['돋보기로 보니 더 예쁘다', '이 면은 반짝이네!'] }] },
    '빛의 전시실': { file: 'gallery', door: [82.8, 27.1, 93.5, 68.5], floor: 70, particle: 'mote',
      zones: [{ x: 8, y: 76, img: 'gallery_spot', w: 8, name: '조명 무대', emo: '☀️', play: 'show', lines: ['조명 받으니 빛난다!', '짠! 나 좀 봐!'] },
        { x: 30, y: 75.5, img: 'gallery_frame', w: 9, name: '그림 이젤', emo: '🎨', play: 'hop', lines: ['내 모습 그려 볼까?', '액자 속 주인공은 나!'] },
        { x: 57, y: 75.5, img: 'gallery_case', w: 8, name: '진열장', emo: '😍', play: 'spin', lines: ['우와, 진짜 예쁘다', '언젠가 나도 여기에!'] }] },
    '교실': { file: 'classroom_day', night: 'classroom_night', door: [82.8, 27.1, 93.5, 68], floor: 69, particle: 'mote',
      board: [35, 18.7, 65, 50], podium: { y: 71.5, xs: [50, 37, 63] } }
  };

  function esc(t) { return String(t || '').replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function info(theme) { return ROOMS[theme] || ROOMS['보석 공방']; }

  /** 방 HTML: 배경 + 문짝(닫힘/열림) + (교실) 칠판 글씨. o: { title, phrase, kicker, night } */
  function html(theme, o) {
    o = o || {};
    var r = info(theme);
    var file = theme === '교실' && o.night ? r.night : r.file;
    var d = r.door;
    var s = '<div class="room-bg" style="background-image:url(' + IMG + 'rooms/' + file + '.webp)"></div>' +
      '<div class="room-door" style="left:' + d[0] + '%;top:' + d[1] + '%;width:' + (d[2] - d[0]) + '%;height:' + (d[3] - d[1]) + '%">' +
      '<i class="room-door-glow"></i><img src="' + IMG + 'rooms/door.webp" alt=""></div>';
    (r.zones || []).forEach(function (z) {   // 구역 소품 (그림 바닥이 발 위치 y73에 오게)
      if (z.img) s += '<img class="room-prop" alt="" src="' + IMG + 'rooms/' + z.img + '.webp" style="left:' + z.x + '%;top:' + (r.floor + 3) + '%;width:' + z.w + '%">';
    });
    if (r.board) {
      var b = r.board;
      s += '<div class="room-board" style="left:' + b[0] + '%;top:' + b[1] + '%;width:' + (b[2] - b[0]) + '%;height:' + (b[3] - b[1]) + '%">' +
        '<span class="rb-kicker">' + esc(o.kicker || '오늘의 수업') + '</span><b class="rb-title">' + esc(o.title || 'PROJECT ME') + '</b>' +
        (o.phrase ? '<span class="rb-phrase">' + esc(o.phrase) + '</span>' : '') + '<i class="rb-motto">Slowly but surely.</i></div>';
    }
    return s;
  }

  global.PMRooms = {
    html: html, svg: html, info: info,
    /** 방 그림 파일 주소 목록 (미리 받기용) */
    files: function () {
      var out = [IMG + 'rooms/door.webp'];
      Object.keys(ROOMS).forEach(function (k) { var r = ROOMS[k]; out.push(IMG + 'rooms/' + r.file + '.webp'); (r.zones || []).forEach(function (z) { if (z.img) out.push(IMG + 'rooms/' + z.img + '.webp'); }); });
      return out;
    },
    names: ['보석 공방', '원석 광산', '연마실', '빛의 전시실'],
    particle: function (t) { return info(t).particle; },
    door: function (t) { var d = info(t).door; return { x: Math.min(96, (d[0] + d[2]) / 2), y: Math.max(d[3], info(t).floor) + 1.5 }; }
  };
})(window);
