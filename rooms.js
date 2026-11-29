/* PROJECT ME — 주간 테마 방 · 교실 (Gemini 배경 그림)
 *   보석 공방   — 불과 망치, 연단 (기본) · 벽면 4개 활동 구역(불 달구기 · 보석 세공 · 꾸미기 · 수다)
 *   원석 광산   — 숨은 원석 찾기 (FIND ME)
 *   연마실     — 한 면씩 다듬기 (BUILD ME)
 *   빛의 전시실 — 다듬은 내가 빛남 (MOVE ME)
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
    '원석 광산': { file: 'mine', door: [91.5, 30, 100, 68.5], floor: 70, particle: 'dust' },
    '연마실': { file: 'polish', door: [82.8, 25.8, 94.3, 69], floor: 70, particle: 'mote' },
    '빛의 전시실': { file: 'gallery', door: [82.8, 27.1, 93.5, 68.5], floor: 70, particle: 'mote' },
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
    names: ['보석 공방', '원석 광산', '연마실', '빛의 전시실'],
    particle: function (t) { return info(t).particle; },
    door: function (t) { var d = info(t).door; return { x: Math.min(96, (d[0] + d[2]) / 2), y: Math.max(d[3], info(t).floor) + 1.5 }; }
  };
})(window);
