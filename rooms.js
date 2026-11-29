/* PROJECT ME — 주간 테마 방 (SVG, 1600 × 900)
 * 콘셉트: 나를 깎고 다듬어 보석이 되는 곳. "연단(불)과 망치로 아름다움을 만드는 프로젝트"
 *   보석 공방   — 불과 모루, 망치: 연단 (기본)
 *   원석 광산   — 숨은 원석을 찾는 곳: 발견 (FIND ME)
 *   연마실     — 빛을 받아 면을 다듬는 곳: 세움 (BUILD ME)
 *   빛의 전시실 — 다듬은 보석이 빛나는 곳: 움직임·드러냄 (MOVE ME)
 * 바닥(캐릭터가 서는 곳)은 y 560~900 입니다.
 */
(function (global) {
  'use strict';

  var W = 1600, H = 900;

  function gem(x, y, s, c, l, d) {
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')">' +
      '<path d="M-20 -8 L-10 -20 L10 -20 L20 -8 L0 22 Z" fill="' + c + '" stroke="' + d + '" stroke-width="2" stroke-linejoin="round"/>' +
      '<path d="M-20 -8 L20 -8 M-10 -20 L-6 -8 L0 22 L6 -8 L10 -20" stroke="' + l + '" stroke-width="1.6" fill="none" opacity=".8"/>' +
      '<path d="M-13 -14 L-8 -18" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></g>';
  }
  function crystal(x, y, s, c, l) {
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')">' +
      '<path d="M-26 0 L-30 -40 L-20 -60 L-12 -30 L-10 0 Z" fill="' + c + '" stroke="' + l + '" stroke-width="2" opacity=".9"/>' +
      '<path d="M-10 0 L-12 -70 L0 -100 L12 -70 L10 0 Z" fill="' + c + '" stroke="' + l + '" stroke-width="2"/>' +
      '<path d="M10 0 L14 -36 L24 -54 L30 -30 L24 0 Z" fill="' + c + '" stroke="' + l + '" stroke-width="2" opacity=".85"/>' +
      '<path d="M0 -100 L0 0 M-12 -70 L12 -70" stroke="' + l + '" stroke-width="1.5" opacity=".7"/>' +
      '<path d="M-6 -80 L-4 -40" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".7"/></g>';
  }
  function planks(y0, c1, c2, line) {
    var s = '<rect x="0" y="' + y0 + '" width="' + W + '" height="' + (H - y0) + '" fill="' + c1 + '"/>';
    for (var y = y0, i = 0; y < H; y += 48, i++) {
      s += '<rect x="0" y="' + y + '" width="' + W + '" height="48" fill="' + (i % 2 ? c1 : c2) + '"/>';
      s += '<path d="M0 ' + y + ' H' + W + '" stroke="' + line + '" stroke-width="2"/>';
      for (var x = (i % 2) * 120; x < W; x += 240) s += '<path d="M' + x + ' ' + y + ' V' + (y + 48) + '" stroke="' + line + '" stroke-width="2"/>';
    }
    return s;
  }

  // ───────────────────────── 보석 공방 (연단) ─────────────────────────
  function forge() {
    var s = '';
    s += '<defs>' +
      '<linearGradient id="fw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4A3226"/><stop offset="1" stop-color="#7A5038"/></linearGradient>' +
      '<radialGradient id="ff" cx=".5" cy=".7" r=".6"><stop offset="0" stop-color="#FFE58A"/><stop offset=".45" stop-color="#FF8A2B"/><stop offset="1" stop-color="#B8321A" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="fg" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#FFB45A" stop-opacity=".55"/><stop offset="1" stop-color="#FFB45A" stop-opacity="0"/></radialGradient>' +
      '</defs>';
    s += '<rect width="' + W + '" height="' + H + '" fill="url(#fw)"/>';
    // 돌벽
    for (var row = 0; row < 11; row++) {
      for (var col = -1; col < 15; col++) {
        var x = col * 120 + (row % 2) * 60, y = row * 52;
        s += '<rect x="' + (x + 4) + '" y="' + (y + 4) + '" width="112" height="44" rx="10" fill="#8A5E44" opacity="' + (0.25 + ((row * 7 + col * 3) % 5) * 0.06) + '"/>';
      }
    }
    // 들보
    s += '<rect x="0" y="0" width="' + W + '" height="46" fill="#3A261C"/><rect x="180" y="0" width="34" height="560" fill="#5A3A28"/><rect x="1386" y="0" width="34" height="560" fill="#5A3A28"/>';
    // 화덕 (왼쪽)
    s += '<circle cx="250" cy="420" r="260" fill="url(#fg)" class="rm-flicker"/>';
    s += '<path d="M90 560 L90 300 Q90 230 160 230 L340 230 Q410 230 410 300 L410 560 Z" fill="#5E4034" stroke="#2E1E16" stroke-width="6"/>';
    s += '<path d="M150 560 L150 360 Q150 310 200 310 L300 310 Q350 310 350 360 L350 560 Z" fill="#1E120D"/>';
    s += '<ellipse cx="250" cy="500" rx="110" ry="80" fill="url(#ff)" class="rm-flicker"/>';
    s += '<path d="M200 540 Q210 470 240 450 Q236 490 262 470 Q256 430 290 410 Q300 470 310 540 Z" fill="#FFB238" class="rm-flame"/>';
    s += '<path d="M228 540 Q236 500 252 488 Q254 512 272 500 Q284 520 282 540 Z" fill="#FFE58A" class="rm-flame"/>';
    s += '<path d="M120 230 L160 140 L340 140 L380 230 Z" fill="#4A3228" stroke="#2E1E16" stroke-width="6"/>';
    s += '<rect x="215" y="40" width="70" height="100" fill="#4A3228" stroke="#2E1E16" stroke-width="6"/>';
    // 모루와 망치 (가운데 뒤)
    s += '<g transform="translate(800 520)">' +
      '<path d="M-120 -60 L120 -60 Q150 -60 160 -40 L60 -40 L50 0 L70 40 L-70 40 L-50 0 L-60 -40 L-140 -40 Q-150 -60 -120 -60 Z" fill="#4B4F57" stroke="#22252A" stroke-width="6" stroke-linejoin="round"/>' +
      '<path d="M-110 -56 L110 -56" stroke="#8A919C" stroke-width="5"/>' +
      gem(0, -84, 1.4, '#E0476A', '#FF9DB2', '#7A1B32') +
      '<g transform="rotate(-28 120 -120)"><rect x="70" y="-150" width="16" height="130" rx="6" fill="#9B6B43" stroke="#4A3020" stroke-width="5"/><rect x="40" y="-176" width="80" height="36" rx="8" fill="#5D636D" stroke="#22252A" stroke-width="5"/></g>' +
      '</g>';
    // 작업대 (오른쪽)
    s += '<rect x="1150" y="420" width="380" height="24" rx="6" fill="#9B6B43" stroke="#4A3020" stroke-width="5"/>';
    s += '<rect x="1170" y="444" width="20" height="116" fill="#7A5236"/><rect x="1490" y="444" width="20" height="116" fill="#7A5236"/>';
    s += gem(1220, 396, 0.9, '#8E5BD9', '#C9AEF5', '#4E2C8A') + gem(1290, 400, 0.7, '#26B3AC', '#8FE3DE', '#11635E') + gem(1350, 394, 1, '#F2A93B', '#FAD38A', '#9A5C12');
    s += '<path d="M1410 418 Q1420 380 1450 384 Q1480 380 1490 418 Z" fill="#8C8C8C" stroke="#444" stroke-width="4"/>'; // 원석 덩어리
    // 걸린 도구
    s += '<path d="M1180 120 H1520" stroke="#3A261C" stroke-width="8"/>';
    [1220, 1290, 1360, 1440].forEach(function (x, i) {
      s += '<path d="M' + x + ' 120 V' + (180 + i * 10) + '" stroke="#2E1E16" stroke-width="3"/>';
      s += i % 2 ? '<rect x="' + (x - 18) + '" y="' + (180 + i * 10) + '" width="36" height="16" rx="4" fill="#5D636D"/><rect x="' + (x - 4) + '" y="' + (196 + i * 10) + '" width="8" height="60" fill="#9B6B43"/>' :
        '<circle cx="' + x + '" cy="' + (196 + i * 10) + '" r="18" fill="none" stroke="#8A919C" stroke-width="6"/>';
    });
    // 바닥
    s += planks(560, '#8A5A3A', '#94643F', '#6B4429');
    s += '<rect x="0" y="556" width="' + W + '" height="10" fill="#4A3020"/>';
    return s;
  }

  // ───────────────────────── 원석 광산 (발견) ─────────────────────────
  function mine() {
    var s = '<defs><linearGradient id="mw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1E1B33"/><stop offset="1" stop-color="#3B3258"/></linearGradient>' +
      '<radialGradient id="ml" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#FFD27A" stop-opacity=".6"/><stop offset="1" stop-color="#FFD27A" stop-opacity="0"/></radialGradient></defs>';
    s += '<rect width="' + W + '" height="' + H + '" fill="url(#mw)"/>';
    // 동굴 벽 덩어리
    s += '<path d="M0 0 H1600 V140 Q1500 200 1400 160 Q1300 120 1200 190 Q1080 260 960 170 Q820 90 700 180 Q560 260 440 170 Q320 100 200 170 Q100 220 0 160 Z" fill="#141226"/>';
    s += '<path d="M0 160 Q90 260 60 420 Q40 520 0 560 Z" fill="#191630"/><path d="M1600 140 Q1500 260 1540 420 Q1560 520 1600 560 Z" fill="#191630"/>';
    // 갱목
    [300, 800, 1300].forEach(function (x) {
      s += '<rect x="' + (x - 140) + '" y="150" width="280" height="30" rx="4" fill="#7A5236" stroke="#3E2918" stroke-width="5"/>';
      s += '<rect x="' + (x - 140) + '" y="170" width="28" height="390" fill="#6B4429" stroke="#3E2918" stroke-width="5"/><rect x="' + (x + 112) + '" y="170" width="28" height="390" fill="#6B4429" stroke="#3E2918" stroke-width="5"/>';
      s += '<circle cx="' + x + '" cy="250" r="120" fill="url(#ml)" class="rm-flicker"/>';
      s += '<path d="M' + x + ' 180 V214" stroke="#222" stroke-width="3"/><rect x="' + (x - 16) + '" y="214" width="32" height="42" rx="8" fill="#FFE9A8" stroke="#3E2918" stroke-width="4"/><circle cx="' + x + '" cy="236" r="8" fill="#FFB81C"/>';
    });
    // 빛나는 결정들
    s += crystal(110, 560, 1.6, '#8E5BD9', '#D6C2FA') + crystal(1500, 560, 1.4, '#26B3AC', '#9BEAE5') + crystal(560, 300, 0.7, '#5CCAD8', '#C8F4FA') +
      crystal(1060, 290, 0.8, '#D7263D', '#F7A0AC') + crystal(1220, 560, 0.9, '#93C83A', '#D7F2A8') + crystal(380, 560, 0.8, '#F2A93B', '#FCE0A8');
    // 광차
    s += '<g transform="translate(1290 470)"><path d="M-90 -50 L90 -50 L70 40 L-70 40 Z" fill="#6E5A4A" stroke="#2E2418" stroke-width="6"/>' +
      '<path d="M-70 -50 Q-40 -96 0 -84 Q40 -100 76 -50 Z" fill="#8C8C9C" stroke="#444" stroke-width="4"/>' + gem(-20, -66, 0.6, '#8E5BD9', '#D6C2FA', '#4E2C8A') + gem(28, -70, 0.5, '#26B3AC', '#9BEAE5', '#11635E') +
      '<circle cx="-46" cy="48" r="18" fill="#333" stroke="#111" stroke-width="5"/><circle cx="46" cy="48" r="18" fill="#333" stroke="#111" stroke-width="5"/></g>';
    // 바닥: 돌바닥 + 레일
    s += '<rect x="0" y="560" width="' + W + '" height="340" fill="#4A4060"/>';
    for (var i = 0; i < 40; i++) s += '<ellipse cx="' + ((i * 173) % 1600) + '" cy="' + (590 + (i * 67) % 300) + '" rx="' + (40 + (i * 13) % 50) + '" ry="' + (10 + (i * 7) % 12) + '" fill="#5A4E74" opacity=".7"/>';
    s += '<path d="M1080 560 L1600 640 M1080 600 L1600 700" stroke="#8A7E9C" stroke-width="8"/>';
    s += '<rect x="0" y="556" width="' + W + '" height="8" fill="#2A2440"/>';
    return s;
  }

  // ───────────────────────── 연마실 (세움) ─────────────────────────
  function polish() {
    var s = '<defs><linearGradient id="pw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E6F1FA"/><stop offset="1" stop-color="#CFE2F0"/></linearGradient>' +
      '<linearGradient id="pb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF" stop-opacity=".75"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></linearGradient></defs>';
    s += '<rect width="' + W + '" height="' + H + '" fill="url(#pw)"/>';
    // 큰 창
    s += '<rect x="560" y="70" width="480" height="380" rx="20" fill="#BFE3FF" stroke="#7FA3C4" stroke-width="10"/>';
    s += '<path d="M800 70 V450 M560 260 H1040" stroke="#7FA3C4" stroke-width="10"/>';
    s += '<circle cx="940" cy="160" r="44" fill="#FFE9A8"/>';
    s += '<path d="M600 450 L380 900 L1220 900 L1000 450 Z" fill="url(#pb)" class="rm-beam"/>';
    // 연마 바퀴 (왼쪽)
    s += '<g transform="translate(280 420)"><rect x="-110" y="40" width="220" height="100" rx="12" fill="#7FA3C4" stroke="#3E5A78" stroke-width="6"/>' +
      '<circle cx="0" cy="-10" r="90" fill="#DCE8F2" stroke="#3E5A78" stroke-width="8" class="rm-spin"/><circle cx="0" cy="-10" r="20" fill="#3E5A78"/>' +
      '<path d="M0 -100 V80 M-90 -10 H90" stroke="#A9C1D6" stroke-width="6" class="rm-spin"/></g>';
    // 확대경 스탠드
    s += '<g transform="translate(1250 300)"><path d="M0 260 V60 L120 -10" stroke="#3E5A78" stroke-width="10" fill="none" stroke-linecap="round"/>' +
      '<circle cx="140" cy="10" r="56" fill="#E6F7FF" fill-opacity=".7" stroke="#3E5A78" stroke-width="10"/><ellipse cx="0" cy="262" rx="70" ry="14" fill="#3E5A78"/></g>';
    // 보석 선반
    s += '<rect x="1340" y="160" width="220" height="14" fill="#A9C1D6"/><rect x="1340" y="260" width="220" height="14" fill="#A9C1D6"/>';
    s += gem(1380, 140, 0.6, '#2F5FD0', '#8FB0F5', '#1B3A8A') + gem(1440, 140, 0.6, '#1FA36B', '#7FE0B2', '#0F6B45') + gem(1500, 140, 0.6, '#D7263D', '#F7A0AC', '#8E1224') +
      gem(1390, 240, 0.6, '#8E5BD9', '#D6C2FA', '#4E2C8A') + gem(1460, 240, 0.6, '#F2A93B', '#FCE0A8', '#9A5C12');
    // 칠판: 다듬기 순서
    s += '<rect x="80" y="90" width="380" height="200" rx="14" fill="#2F4A3E" stroke="#8A6A4A" stroke-width="10"/>' +
      '<path d="M120 150 L180 130 L240 150 L210 210 Z" fill="none" stroke="#fff" stroke-width="4"/><path d="M260 170 H300" stroke="#fff" stroke-width="4" marker-end=""/>' +
      '<path d="M320 150 L350 128 L390 128 L420 150 L370 220 Z" fill="none" stroke="#FFE58A" stroke-width="4"/>';
    // 바닥 타일
    s += '<rect x="0" y="560" width="' + W + '" height="340" fill="#DDE7EF"/>';
    for (var y = 560, i = 0; y < H; y += 60, i++) for (var x = (i % 2) * 60; x < W; x += 120) s += '<rect x="' + x + '" y="' + y + '" width="60" height="60" fill="#C6D6E3"/>';
    s += '<rect x="0" y="556" width="' + W + '" height="8" fill="#9DB4C8"/>';
    return s;
  }

  // ───────────────────────── 빛의 전시실 (드러냄) ─────────────────────────
  function gallery() {
    var s = '<defs><linearGradient id="gw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1F1A3A"/><stop offset="1" stop-color="#3A2E5E"/></linearGradient>' +
      '<linearGradient id="gs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF4C2" stop-opacity=".7"/><stop offset="1" stop-color="#FFF4C2" stop-opacity="0"/></linearGradient></defs>';
    s += '<rect width="' + W + '" height="' + H + '" fill="url(#gw)"/>';
    // 벽 패널 + 액자
    for (var i = 0; i < 4; i++) {
      var x = 120 + i * 360;
      s += '<rect x="' + x + '" y="100" width="280" height="200" rx="6" fill="#2C2550" stroke="#D9B45A" stroke-width="10"/>';
      s += gem(x + 140, 200, 1.6, ['#8E5BD9', '#D7263D', '#26B3AC', '#F2A93B'][i], '#fff', '#2C2550');
      s += '<path d="M' + (x + 140) + ' 40 L' + (x + 40) + ' 560 L' + (x + 240) + ' 560 Z" fill="url(#gs)" class="rm-beam" style="animation-delay:' + (i * 0.6) + 's"/>';
    }
    // 진열대 + 유리관
    [260, 800, 1340].forEach(function (x, k) {
      s += '<rect x="' + (x - 70) + '" y="430" width="140" height="130" fill="#EDE6F7" stroke="#B9A8D9" stroke-width="5"/>';
      s += '<rect x="' + (x - 60) + '" y="320" width="120" height="110" rx="8" fill="#DDEFFF" fill-opacity=".35" stroke="#E6F2FF" stroke-width="4"/>';
      s += gem(x, 380, 1.3, ['#5CCAD8', '#E0476A', '#93C83A'][k], '#fff', '#3A2E5E');
    });
    // 레드 카펫 바닥
    s += '<rect x="0" y="560" width="' + W + '" height="340" fill="#2E2650"/>';
    s += '<path d="M560 560 L1040 560 L1240 900 L360 900 Z" fill="#B3263C"/><path d="M580 560 L1020 560 L1210 900 L390 900 Z" fill="none" stroke="#E6B85C" stroke-width="5"/>';
    s += '<rect x="0" y="556" width="' + W + '" height="8" fill="#D9B45A"/>';
    return s;
  }

  var ROOMS = { '보석 공방': forge, '원석 광산': mine, '연마실': polish, '빛의 전시실': gallery };
  var PARTICLES = { '보석 공방': 'ember', '원석 광산': 'dust', '연마실': 'mote', '빛의 전시실': 'mote' };

  function svg(theme) {
    var f = ROOMS[theme] || forge;
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" class="pm-room">' + f() + '</svg>';
  }

  global.PMRooms = { svg: svg, names: Object.keys(ROOMS), particle: function (t) { return PARTICLES[t] || 'ember'; }, W: W, H: H, FLOOR: 560 };
})(window);
