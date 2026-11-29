/* PROJECT ME — 캐릭터 '젬미'와 방 그림 (모두 SVG 문자열)
 * 캐릭터 좌표: 발바닥 가운데가 (0,0), 몸 꼭대기가 y=-110.
 * 방 좌표: 360 × 280. 벽 0~190, 바닥 190~280, 캐릭터는 (180, 236)에 섭니다.
 * 서버 Code.gs의 CATALOG에 있는 아이템 id마다 여기에 그림이 있어야 합니다.
 */
(function () {
  'use strict';

  var INK = '#2B2620';
  var GEMC = { 시트린: '#F2A900', 페리도트: '#7DBB2E', 사파이어: '#2F64D6', 루비: '#D7263D', 다이아몬드: '#7FD3F7' };
  var BODY = '#FFE27A';
  var BODY_SHADE = '#F5C94A';

  function gem(x, y, s, color) {
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ') translate(-32 -33)">' +
      '<polygon points="16,8 48,8 60,24 32,58 4,24" fill="' + color + '"/>' +
      '<polygon points="16,8 48,8 60,24 4,24" fill="#fff" fill-opacity=".32"/>' +
      '<polygon points="44,24 60,24 32,58" fill="#000" fill-opacity=".2"/>' +
      '<polygon points="16,8 48,8 60,24 32,58 4,24" fill="none" stroke="#000" stroke-opacity=".15" stroke-width="2.5" stroke-linejoin="round"/></g>';
  }

  function star(cx, cy, r, fill, cls) {
    var pts = [];
    for (var i = 0; i < 10; i++) {
      var a = -Math.PI / 2 + i * Math.PI / 5;
      var rr = i % 2 ? r * 0.45 : r;
      pts.push((cx + Math.cos(a) * rr).toFixed(1) + ',' + (cy + Math.sin(a) * rr).toFixed(1));
    }
    return '<polygon ' + (cls ? 'class="' + cls + '" ' : '') + 'points="' + pts.join(' ') + '" fill="' + fill + '"/>';
  }

  function sparkle(x, y, r, delay) {
    return '<path class="pm-twinkle" style="animation-delay:' + delay + 's" d="M' + x + ',' + (y - r) + ' Q' + x + ',' + y + ' ' + (x + r) + ',' + y +
      ' Q' + x + ',' + y + ' ' + x + ',' + (y + r) + ' Q' + x + ',' + y + ' ' + (x - r) + ',' + y + ' Q' + x + ',' + y + ' ' + x + ',' + (y - r) + 'Z" fill="#FFF3B0"/>';
  }

  // ───────────────────────────── 캐릭터 아이템 ─────────────────────────────
  var HAT = {
    hat_none: '',
    hat_beanie: '<path d="M-43,-100 Q-46,-152 0,-152 Q46,-152 43,-100 Z" fill="#FFC21A"/>' +
      '<path d="M-30,-128 l6,6 6,-6 6,6 6,-6 6,6 6,-6 6,6 6,-6 6,6 6,-6 M-24,-142 l6,6 6,-6 6,6 6,-6 6,6 6,-6 6,6 6,-6" stroke="#E5A800" stroke-width="2" fill="none" stroke-opacity=".7" stroke-linejoin="round"/>' +
      '<rect x="-47" y="-112" width="94" height="17" rx="8.5" fill="#E5A800"/>' +
      '<path d="M-36,-110 v13 M-27,-111 v15 M-18,-111 v15 M-9,-111 v15 M0,-111 v15 M9,-111 v15 M18,-111 v15 M27,-111 v15 M36,-110 v13" stroke="#C99200" stroke-width="2"/>' +
      '<circle cx="0" cy="-155" r="11" fill="#FFF3C4"/><circle cx="-4" cy="-158" r="3" fill="#fff"/>',
    hat_sprout: '<path d="M0,-108 Q-3,-122 2,-134" stroke="#4E8F1E" stroke-width="4" fill="none" stroke-linecap="round"/>' +
      '<ellipse cx="-11" cy="-136" rx="12" ry="6.5" transform="rotate(-25 -11 -136)" fill="#7DBB2E"/>' +
      '<ellipse cx="13" cy="-138" rx="12" ry="6.5" transform="rotate(25 13 -138)" fill="#93D63E"/>',
    hat_ribbon: '<g transform="translate(30 -102) rotate(15)"><polygon points="0,0 -20,-11 -20,11" fill="#D7263D"/><polygon points="0,0 20,-11 20,11" fill="#D7263D"/>' +
      '<polygon points="0,0 -20,-11 -14,0" fill="#000" fill-opacity=".15"/><circle r="5.5" fill="#B01E30"/></g>',
    hat_cap: '<path d="M-30,-102 L-30,-118 Q0,-124 30,-118 L30,-102 Q0,-96 -30,-102Z" fill="#2B2620"/>' +
      '<polygon points="-52,-122 0,-139 52,-122 0,-106" fill="#3A332B"/><circle cx="0" cy="-123" r="3" fill="#FFC21A"/>' +
      '<path d="M0,-123 L36,-118 L38,-98" stroke="#FFC21A" stroke-width="2.5" fill="none"/><rect x="34" y="-100" width="8" height="10" rx="2" fill="#FFC21A"/>',
    hat_wizard: '<path d="M-30,-104 Q-10,-148 8,-182 Q12,-150 30,-104 Z" fill="#3F4DB0"/>' +
      '<path d="M-48,-104 Q0,-118 48,-104 Q0,-90 -48,-104Z" fill="#2E3A8C"/>' + star(-6, -128, 7, '#FFC21A') + star(12, -152, 5, '#FFF3B0') + star(16, -116, 4, '#FFF3B0'),
    hat_crown: '<polygon points="-32,-100 -36,-134 -17,-115 0,-140 17,-115 36,-134 32,-100" fill="#FFC21A" stroke="#E5A800" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<rect x="-32" y="-106" width="64" height="8" fill="#E5A800"/>' + gem(-18, -112, 0.16, GEMC.루비) + gem(0, -114, 0.2, GEMC.다이아몬드) + gem(18, -112, 0.16, GEMC.사파이어) +
      '<circle cx="-36" cy="-136" r="3.5" fill="#FFF3B0"/><circle cx="0" cy="-142" r="3.5" fill="#FFF3B0"/><circle cx="36" cy="-136" r="3.5" fill="#FFF3B0"/>'
  };

  var FACE = {
    face_none: '',
    face_blush: '<ellipse cx="-32" cy="-46" rx="8" ry="5" fill="#FF9EAA" fill-opacity=".75"/><ellipse cx="32" cy="-46" rx="8" ry="5" fill="#FF9EAA" fill-opacity=".75"/>',
    face_glasses: '<g fill="#fff" fill-opacity=".25" stroke="' + INK + '" stroke-width="3"><circle cx="-18" cy="-58" r="13"/><circle cx="18" cy="-58" r="13"/></g>' +
      '<path d="M-5,-60 Q0,-64 5,-60" stroke="' + INK + '" stroke-width="3" fill="none"/>',
    face_star: '<ellipse cx="-32" cy="-46" rx="8" ry="5" fill="#FF9EAA" fill-opacity=".6"/>' + star(33, -46, 9, '#FFC21A'),
    face_shades: '<rect x="-35" y="-68" width="29" height="19" rx="8" fill="' + INK + '"/><rect x="6" y="-68" width="29" height="19" rx="8" fill="' + INK + '"/>' +
      '<path d="M-6,-62 L6,-62" stroke="' + INK + '" stroke-width="3"/><path d="M-30,-63 L-22,-63 M11,-63 L19,-63" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-opacity=".7"/>'
  };

  var CAPE = 'M-38,-66 L38,-66 L66,-4 Q0,10 -66,-4 Z';
  var BODY_BACK = {
    body_cape: '<path d="' + CAPE + '" fill="#FFC21A" stroke="#E5A800" stroke-width="2"/>',
    body_hero: '<path d="' + CAPE + '" fill="#D7263D" stroke="#B01E30" stroke-width="2"/>',
    body_hood: '<path d="M0,-128 C52,-128 68,-88 66,-50 L-66,-50 C-68,-88 -52,-128 0,-128Z" fill="#2F64D6"/>'
  };
  var BODY_FRONT = {
    body_none: '',
    body_cape: '<circle cx="-30" cy="-42" r="5" fill="#E5A800"/><circle cx="30" cy="-42" r="5" fill="#E5A800"/>',
    body_hero: '<circle cx="0" cy="-26" r="11" fill="#FFC21A" stroke="#B01E30" stroke-width="2"/>' + star(0, -26, 7, '#D7263D'),
    body_hood: '<path d="M-14,-38 L-16,-18 M14,-38 L16,-18" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/><circle cx="-16" cy="-16" r="3" fill="#fff"/><circle cx="16" cy="-16" r="3" fill="#fff"/>',
    body_scarf: '<path d="M-48,-40 Q0,-26 48,-40 L48,-27 Q0,-13 -48,-27 Z" fill="#7DBB2E"/>' +
      '<path d="M18,-30 L26,-4 L38,-8 L32,-32 Z" fill="#6AA626"/><path d="M-30,-34 L-26,-22 M-10,-31 L-8,-19 M10,-31 L8,-19" stroke="#B6E07A" stroke-width="3"/>',
    body_robe: '<path d="M-53,-40 Q0,-30 53,-40 L55,-18 Q34,2 0,2 Q-34,2 -55,-18 Z" fill="#4B3FA0"/>' +
      star(-24, -20, 5, '#FFF3B0') + star(16, -14, 4, '#FFF3B0') + star(34, -28, 3.5, '#FFC21A') + star(-4, -32, 3, '#FFC21A')
  };

  var HAND = {
    hand_none: '',
    hand_pencil: '<g transform="translate(64 -50) rotate(28)"><rect x="-4.5" y="-26" width="9" height="34" fill="#FFC21A"/><rect x="-4.5" y="-33" width="9" height="8" rx="2" fill="#FF9EAA"/>' +
      '<polygon points="-4.5,8 4.5,8 0,17" fill="#E8C9A0"/><polygon points="-1.6,13 1.6,13 0,17" fill="' + INK + '"/></g>',
    hand_book: '<g transform="translate(64 -40) rotate(-10)"><rect x="-15" y="-19" width="30" height="36" rx="3" fill="#2F64D6"/><rect x="-15" y="13" width="30" height="4" fill="#fff"/>' +
      '<rect x="-9" y="-12" width="18" height="4" rx="2" fill="#fff" fill-opacity=".6"/></g>',
    hand_magnifier: '<g transform="translate(66 -54) rotate(-30)"><rect x="-3" y="11" width="6" height="22" rx="3" fill="#7A5A2E"/>' +
      '<circle r="12" fill="#DFF3FF" fill-opacity=".7" stroke="#7A5A2E" stroke-width="4"/><path d="M-5,-5 Q-2,-8 2,-8" stroke="#fff" stroke-width="2.5" fill="none"/></g>',
    hand_flag: '<g transform="translate(64 -28)"><rect x="-2" y="-66" width="4" height="70" rx="2" fill="#7A5A2E"/><path d="M2,-66 L36,-55 L2,-43 Z" fill="#D7263D"/>' + star(14, -55, 4, '#FFF3B0') + '</g>',
    hand_trophy: '<g transform="translate(66 -42)"><path d="M-13,-20 L13,-20 L11,-4 Q0,7 -11,-4 Z" fill="#FFC21A" stroke="#E5A800" stroke-width="2"/>' +
      '<path d="M-13,-16 Q-21,-14 -12,-6 M13,-16 Q21,-14 12,-6" stroke="#E5A800" stroke-width="3" fill="none"/>' +
      '<rect x="-3" y="2" width="6" height="8" fill="#E5A800"/><rect x="-10" y="9" width="20" height="5" rx="2" fill="#E5A800"/>' + star(0, -10, 4.5, '#FFF3B0') + '</g>'
  };

  // ───────────────────────────── 캐릭터 ─────────────────────────────
  var STAGE_SCALE = [0.8, 0.82, 0.95, 1.04, 1.1];

  function eyes(mood) {
    if (mood === 'sleep') {
      return '<path d="M-26,-58 Q-18,-51 -10,-58 M10,-58 Q18,-51 26,-58" stroke="' + INK + '" stroke-width="3.5" fill="none" stroke-linecap="round"/>' +
        '<g class="pm-zzz" font-family="Pretendard,Arial,sans-serif" font-weight="800" fill="#7A8CC8"><text x="40" y="-104" font-size="18">Z</text><text x="56" y="-122" font-size="13">z</text><text x="66" y="-136" font-size="10">z</text></g>';
    }
    if (mood === 'joy') {
      return '<path d="M-26,-55 Q-18,-67 -10,-55 M10,-55 Q18,-67 26,-55" stroke="' + INK + '" stroke-width="4" fill="none" stroke-linecap="round"/>';
    }
    return '<g class="pm-eyes"><ellipse cx="-18" cy="-58" rx="7" ry="9" fill="' + INK + '"/><ellipse cx="18" cy="-58" rx="7" ry="9" fill="' + INK + '"/>' +
      '<circle cx="-15.5" cy="-62" r="2.7" fill="#fff"/><circle cx="20.5" cy="-62" r="2.7" fill="#fff"/></g>';
  }

  function mouth(mood) {
    if (mood === 'sleep') return '<ellipse cx="0" cy="-42" rx="4" ry="3" fill="' + INK + '" fill-opacity=".7"/>';
    if (mood === 'joy') return '<path d="M-11,-45 Q0,-28 11,-45 Z" fill="#8A3B2E"/><path d="M-6,-37 Q0,-33 6,-37" fill="#FF8A8A"/>';
    return '<path d="M-8,-45 Q0,-38 8,-45" stroke="' + INK + '" stroke-width="3" fill="none" stroke-linecap="round"/>';
  }

  function rock() {
    return '<polygon points="-50,0 -57,-38 -38,-84 0,-106 38,-88 57,-40 49,0" fill="#CFC6B5" stroke="#A79E8D" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<polygon points="-38,-84 0,-106 -6,-70" fill="#fff" fill-opacity=".35"/><polygon points="38,-88 57,-40 30,-50" fill="#000" fill-opacity=".1"/>' +
      '<path d="M8,-100 L0,-82 L10,-72" stroke="#FFC21A" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="M-42,-24 L-30,-30 L-34,-14" stroke="#FFC21A" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>';
  }

  function blob(stage) {
    var s = '';
    if (stage >= 2) {
      s += '<ellipse cx="-55" cy="-40" rx="9" ry="14" transform="rotate(20 -55 -40)" fill="' + BODY + '" stroke="#000" stroke-opacity=".12" stroke-width="2"/>' +
        '<ellipse cx="55" cy="-40" rx="9" ry="14" transform="rotate(-20 55 -40)" fill="' + BODY + '" stroke="#000" stroke-opacity=".12" stroke-width="2"/>';
    }
    s += '<ellipse cx="-22" cy="-2" rx="15" ry="7" fill="' + BODY_SHADE + '"/><ellipse cx="22" cy="-2" rx="15" ry="7" fill="' + BODY_SHADE + '"/>';
    s += '<path d="M0,-110 C40,-110 54,-76 54,-48 C54,-16 34,0 0,0 C-34,0 -54,-16 -54,-48 C-54,-76 -40,-110 0,-110 Z" fill="' + BODY + '" stroke="#000" stroke-opacity=".12" stroke-width="2"/>' +
      '<path d="M-50,-30 C-40,-6 40,-6 50,-30 C44,-8 28,0 0,0 C-28,0 -44,-8 -50,-30Z" fill="' + BODY_SHADE + '" fill-opacity=".6"/>' +
      '<ellipse cx="-22" cy="-88" rx="9" ry="13" transform="rotate(25 -22 -88)" fill="#fff" fill-opacity=".55"/>';
    return s;
  }

  /** o: { stage 0~4, crest 보석이름, equip {hat,face,body,hand}, mood 'joy' } */
  function character(o) {
    var e = o.equip || {};
    var stage = o.stage || 0;
    var s = '<defs><radialGradient id="pmAura§"><stop offset="0" stop-color="#FFF3B0" stop-opacity=".9"/><stop offset="1" stop-color="#FFF3B0" stop-opacity="0"/></radialGradient></defs>';
    if (stage >= 3) {
      s += '<ellipse cx="0" cy="-60" rx="92" ry="86" fill="url(#pmAura§)"/>' + sparkle(-70, -110, 8, 0) + sparkle(74, -86, 6, 0.7) + sparkle(-80, -30, 5, 1.3);
    }
    if (stage >= 4) {
      s += '<path d="M-42,-72 Q-104,-118 -100,-52 Q-90,-28 -48,-40 Z" fill="#fff" stroke="#7FD3F7" stroke-width="3"/>' +
        '<path d="M42,-72 Q104,-118 100,-52 Q90,-28 48,-40 Z" fill="#fff" stroke="#7FD3F7" stroke-width="3"/>' +
        '<path d="M-56,-62 Q-80,-74 -84,-56 M56,-62 Q80,-74 84,-56" stroke="#7FD3F7" stroke-width="2" fill="none"/>';
    }
    s += BODY_BACK[e.body] || '';
    s += stage === 0 ? rock() : blob(stage);
    s += eyes(o.mood) + mouth(o.mood);
    if (stage >= 1) s += gem(0, -80, 0.3, GEMC[o.crest] || GEMC.시트린);
    s += FACE[e.face] || '';
    s += BODY_FRONT[e.body] || '';
    s += HAT[e.hat] || '';
    s += HAND[e.hand] || '';
    return '<g class="pm-char">' + s + '</g>';
  }

  // ───────────────────────────── 방 아이템 ─────────────────────────────
  var STARS_BG = [[30, 20], [90, 60], [140, 24], [210, 70], [250, 30], [330, 90], [60, 140], [190, 130], [300, 150], [120, 100], [345, 30], [20, 90]];

  var WALL = {
    wall_cream: '<rect width="360" height="190" fill="#FFF1D0"/><rect width="360" height="190" fill="url(#pmDots§)"/>',
    wall_stripe: '<rect width="360" height="190" fill="url(#pmStripe§)"/>',
    wall_sunset: '<rect width="360" height="190" fill="url(#pmSunset§)"/><circle cx="300" cy="150" r="34" fill="#FFE27A" fill-opacity=".8"/>',
    wall_night: '<rect width="360" height="190" fill="#22325E"/>' +
      STARS_BG.map(function (p, i) { return '<circle class="pm-twinkle" style="animation-delay:' + (i % 5) * 0.4 + 's" cx="' + p[0] + '" cy="' + p[1] + '" r="' + (i % 3 ? 1.6 : 2.4) + '" fill="#fff"/>'; }).join('') +
      '<circle cx="318" cy="46" r="18" fill="#FFF3B0"/><circle cx="326" cy="40" r="16" fill="#22325E"/>'
  };

  var FLOOR = {
    floor_wood: '<rect y="190" width="360" height="90" fill="#D9A86C"/><path d="M0,212 H360 M0,236 H360 M0,260 H360" stroke="#C08F55" stroke-width="2"/>' +
      '<path d="M70,190 V212 M200,212 V236 M120,236 V260 M290,190 V212 M40,260 V280 M260,260 V280" stroke="#C08F55" stroke-width="2"/>',
    floor_check: '<rect y="190" width="360" height="90" fill="url(#pmCheck§)"/>',
    floor_grass: '<rect y="190" width="360" height="90" fill="#8CCB5E"/>' +
      [[30, 210], [110, 250], [250, 214], [320, 258], [70, 270], [200, 268]].map(function (p) {
        return '<path d="M' + p[0] + ',' + p[1] + ' l4,-10 l3,10 l4,-8 l2,8" stroke="#6AA626" stroke-width="2.5" fill="none" stroke-linejoin="round"/>';
      }).join('') + '<circle cx="150" cy="224" r="4" fill="#fff"/><circle cx="150" cy="224" r="1.8" fill="#FFC21A"/><circle cx="300" cy="236" r="4" fill="#FF9EAA"/>'
  };

  function garland() {
    var s = '<path d="M0,20 Q180,74 360,20" stroke="#7A5A2E" stroke-width="2" fill="none"/>';
    var cols = [GEMC.시트린, GEMC.페리도트, GEMC.사파이어, GEMC.루비, GEMC.다이아몬드];
    for (var i = 0; i < 9; i++) {
      var t = 0.1 + i * 0.1;
      var x = 2 * (1 - t) * t * 180 + t * t * 360;
      var y = (1 - t) * (1 - t) * 20 + 2 * (1 - t) * t * 74 + t * t * 20;
      s += '<polygon points="' + (x - 9).toFixed(1) + ',' + y.toFixed(1) + ' ' + (x + 9).toFixed(1) + ',' + y.toFixed(1) + ' ' + x.toFixed(1) + ',' + (y + 18).toFixed(1) + '" fill="' + cols[i % 5] + '"/>';
    }
    return s;
  }

  var DECO = {
    deco_window: '',
    deco_frame: '<rect x="38" y="32" width="72" height="62" rx="4" fill="#FFF9E8" stroke="#B07A3E" stroke-width="7"/>' +
      '<path d="M44,88 L62,64 L74,78 L84,68 L104,88 Z" fill="#7DBB2E"/><circle cx="92" cy="48" r="7" fill="#FFC21A"/>',
    deco_clock: '<circle cx="74" cy="64" r="32" fill="#fff" stroke="' + INK + '" stroke-width="5"/>' +
      '<path d="M74,38 V44 M74,84 V90 M48,64 H54 M94,64 H100" stroke="' + INK + '" stroke-width="3"/>' +
      '<path d="M74,64 L74,46 M74,64 L88,70" stroke="' + INK + '" stroke-width="4" stroke-linecap="round"/><circle cx="74" cy="64" r="3.5" fill="#D7263D"/>',
    deco_garland: garland(),
    deco_poster: '<rect x="34" y="28" width="82" height="76" rx="4" fill="#FFC21A"/><rect x="62" y="22" width="26" height="10" fill="#fff" fill-opacity=".7" transform="rotate(-4 75 27)"/>' +
      '<text x="75" y="56" text-anchor="middle" font-family="Pretendard,Arial,sans-serif" font-size="13" font-weight="800" fill="' + INK + '">Slowly</text>' +
      '<text x="75" y="72" text-anchor="middle" font-family="Pretendard,Arial,sans-serif" font-size="11" font-weight="700" fill="' + INK + '">but</text>' +
      '<text x="75" y="89" text-anchor="middle" font-family="Pretendard,Arial,sans-serif" font-size="13" font-weight="800" fill="' + INK + '">surely.</text>'
  };

  var LEFT = {
    left_none: '',
    left_plant: '<path d="M58,196 Q30,168 40,148 Q56,166 58,196Z" fill="#6AA626"/><path d="M58,196 Q84,164 78,140 Q60,164 58,196Z" fill="#7DBB2E"/>' +
      '<path d="M58,196 Q58,160 60,132 Q68,166 58,196Z" fill="#93D63E"/>' +
      '<rect x="36" y="192" width="44" height="9" rx="3" fill="#B65E37"/><path d="M40,200 L76,200 L71,230 L45,230 Z" fill="#C96F45"/>',
    left_lamp: '<ellipse cx="60" cy="229" rx="20" ry="5" fill="#7A5A2E"/><rect x="57" y="142" width="6" height="86" fill="#7A5A2E"/>' +
      '<ellipse class="pm-glow" cx="60" cy="160" rx="40" ry="30" fill="#FFF3B0" fill-opacity=".45"/>' +
      '<path d="M38,120 L82,120 L76,146 L44,146 Z" fill="#FFC21A" stroke="#E5A800" stroke-width="2"/>',
    left_shelf: '<rect x="16" y="110" width="88" height="120" rx="4" fill="#B07A3E"/><rect x="22" y="116" width="76" height="108" fill="#8E5F2D"/>' +
      '<path d="M22,152 H98 M22,188 H98" stroke="#B07A3E" stroke-width="5"/>' +
      ['#2F64D6,26,124,9,27', '#D7263D,37,128,8,23', '#7DBB2E,47,122,10,29', '#FFC21A,60,126,8,25', '#7FD3F7,26,162,10,25', '#F2A900,38,158,8,29', '#4B3FA0,48,164,9,23', '#D7263D,26,196,9,27', '#7DBB2E,37,200,10,23']
        .map(function (b) { var p = b.split(','); return '<rect x="' + p[1] + '" y="' + p[2] + '" width="' + p[3] + '" height="' + p[4] + '" rx="1.5" fill="' + p[0] + '"/>'; }).join('') +
      gem(80, 140, 0.25, GEMC.사파이어) + gem(82, 213, 0.22, GEMC.시트린)
  };

  var RIGHT = {
    right_none: '',
    right_sofa: '<rect x="254" y="156" width="92" height="40" rx="12" fill="#F2A900"/><rect x="248" y="182" width="104" height="36" rx="10" fill="#FFC21A"/>' +
      '<rect x="242" y="172" width="18" height="48" rx="8" fill="#F2A900"/><rect x="340" y="172" width="18" height="48" rx="8" fill="#F2A900"/>' +
      '<rect x="268" y="166" width="30" height="22" rx="7" fill="#FF9EAA"/><rect x="254" y="218" width="6" height="10" fill="#7A5A2E"/><rect x="340" y="218" width="6" height="10" fill="#7A5A2E"/>',
    right_bed: '<rect x="330" y="140" width="16" height="90" rx="4" fill="#B07A3E"/><rect x="244" y="190" width="96" height="26" rx="4" fill="#fff"/>' +
      '<rect x="244" y="212" width="96" height="10" fill="#B07A3E"/><ellipse cx="320" cy="184" rx="18" ry="10" fill="#fff" stroke="#E8DCC8" stroke-width="2"/>' +
      '<path d="M244,192 Q260,178 300,182 L306,216 L244,216 Z" fill="#2F64D6"/><path d="M256,198 H296 M254,206 H300" stroke="#7FD3F7" stroke-width="2"/>' +
      '<rect x="246" y="220" width="6" height="10" fill="#7A5A2E"/>',
    right_cabinet: '<rect x="262" y="112" width="80" height="118" rx="4" fill="#E8D6B4" stroke="#B07A3E" stroke-width="4"/>' +
      '<rect x="270" y="120" width="64" height="100" fill="#DFF3FF" fill-opacity=".7"/><path d="M270,153 H334 M270,187 H334" stroke="#B07A3E" stroke-width="3"/>' +
      gem(286, 140, 0.22, GEMC.시트린) + gem(302, 140, 0.22, GEMC.루비) + gem(318, 140, 0.22, GEMC.사파이어) +
      '<g transform="translate(302 178) scale(.8)"><path d="M-13,-20 L13,-20 L11,-4 Q0,7 -11,-4 Z" fill="#FFC21A"/><rect x="-10" y="4" width="20" height="5" rx="2" fill="#E5A800"/></g>' +
      gem(290, 208, 0.22, GEMC.페리도트) + gem(314, 208, 0.26, GEMC.다이아몬드)
  };

  // 창밖 하늘: 아침·낮·저녁·밤
  var SKY = { morning: '#D6F0FF', day: '#BFE6FF', evening: '#FFB98A', night: '#26386B' };
  function windowDeco(tod) {
    var sky = SKY[tod] || SKY.day;
    var s = '<rect x="30" y="30" width="86" height="72" rx="6" fill="' + sky + '" stroke="#fff" stroke-width="6"/>';
    if (tod === 'night') s += '<circle cx="98" cy="46" r="8" fill="#FFF3B0"/><circle cx="102" cy="43" r="7" fill="' + sky + '"/>' +
      '<circle class="pm-twinkle" cx="46" cy="44" r="1.8" fill="#fff"/><circle class="pm-twinkle" style="animation-delay:.8s" cx="60" cy="86" r="1.5" fill="#fff"/><circle class="pm-twinkle" style="animation-delay:1.4s" cx="92" cy="80" r="1.6" fill="#fff"/>';
    else if (tod === 'evening') s += '<circle cx="96" cy="84" r="12" fill="#FF8A5B"/><ellipse cx="54" cy="50" rx="12" ry="5" fill="#FFE2CC"/>';
    else s += '<circle cx="98" cy="46" r="8" fill="#FFE27A"/><ellipse cx="54" cy="50" rx="12" ry="6" fill="#fff"/><ellipse cx="64" cy="46" rx="9" ry="6" fill="#fff"/>';
    return s + '<path d="M73,30 V102 M30,66 H116" stroke="#fff" stroke-width="4"/><rect x="24" y="100" width="98" height="7" rx="3" fill="#E8D6B4"/>';
  }

  var DEFS = '<defs>' +
    '<pattern id="pmDots§" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="6" cy="6" r="2" fill="#F7DFA8"/><circle cx="18" cy="18" r="2" fill="#F7DFA8"/></pattern>' +
    '<pattern id="pmStripe§" width="28" height="190" patternUnits="userSpaceOnUse"><rect width="28" height="190" fill="#DDF3EA"/><rect width="13" height="190" fill="#C6EBDD"/></pattern>' +
    '<pattern id="pmCheck§" width="30" height="30" patternUnits="userSpaceOnUse"><rect width="30" height="30" fill="#FFF6DA"/><rect width="15" height="15" fill="#FFE08A"/><rect x="15" y="15" width="15" height="15" fill="#FFE08A"/></pattern>' +
    '<linearGradient id="pmSunset§" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF9FB0"/><stop offset="1" stop-color="#FFC27A"/></linearGradient>' +
    '</defs>';

  var uid = 0;
  function uniq(svg) { var k = '_' + (++uid); return svg.replace(/§/g, k); }

  /** o: { equip(9칸), stage, crest, mood, showChar(기본 true), label } */
  function room(o) {
    var e = o.equip || {};
    var s = '<svg class="pm-room" viewBox="' + (o.viewBox || '0 0 360 280') + '" role="img" aria-label="' + (o.label || '내 방') + '" xmlns="http://www.w3.org/2000/svg">' + DEFS;
    s += WALL[e.wall] || WALL.wall_cream;
    s += FLOOR[e.floor] || FLOOR.floor_wood;
    s += '<rect y="186" width="360" height="6" fill="#000" fill-opacity=".08"/>';
    s += e.deco === 'deco_window' ? windowDeco(o.tod) : (DECO[e.deco] || '');
    s += LEFT[e.left] || '';
    s += RIGHT[e.right] || '';
    if (o.tod === 'night') s += '<rect width="360" height="280" fill="#1B2550" fill-opacity=".22"/>';
    else if (o.tod === 'evening') s += '<rect width="360" height="280" fill="#FF9A5C" fill-opacity=".08"/>';
    if (o.showChar !== false) {
      var sc = STAGE_SCALE[o.stage || 0];
      s += '<ellipse cx="180" cy="238" rx="' + Math.round(48 * sc) + '" ry="8" fill="#000" fill-opacity=".13"/>';
      s += '<g transform="translate(180 236)"><g class="pm-char-wrap"><g transform="scale(' + sc + ')">' + character(o) + '</g></g></g>';
    }
    return uniq(s + '</svg>');
  }

  /** 캐릭터만 (레벨업 화면 등) */
  function portrait(o) {
    return uniq('<svg class="pm-portrait" viewBox="-110 -200 220 210" xmlns="http://www.w3.org/2000/svg"><g class="pm-char-wrap">' + character(o) + '</g></svg>');
  }

  var ROOM_CROP = { wall: '0 0 360 280', floor: '0 120 360 160', deco: '0 6 150 116', left: '0 96 130 140', right: '232 104 128 130' };
  var BASE_ROOM = { wall: 'wall_cream', floor: 'floor_wood', deco: '', left: '', right: '' };

  /** 꾸미기 목록용 작은 그림 */
  function thumb(item) {
    var slot = item.slot;
    if (/_none$/.test(item.id)) {
      return '<svg viewBox="0 0 60 60"><circle cx="30" cy="30" r="16" fill="none" stroke="#C9BFAE" stroke-width="3"/><path d="M19,41 L41,19" stroke="#C9BFAE" stroke-width="3"/></svg>';
    }
    if (slot === 'hat' || slot === 'face' || slot === 'body' || slot === 'hand') {
      var eq = {}; eq[slot] = item.id;
      var vb = slot === 'hat' ? '-78 -190 156 156' : slot === 'face' ? '-62 -112 124 124' : slot === 'hand' ? '-40 -112 136 124' : '-82 -140 164 150';
      return uniq('<svg viewBox="' + vb + '">' + character({ stage: 2, crest: '시트린', equip: eq }) + '</svg>');
    }
    var e = Object.assign({}, BASE_ROOM);
    e[slot] = item.id;
    return room({ equip: e, showChar: false, viewBox: ROOM_CROP[slot], label: item.name });
  }

  window.PMArt = { room: room, portrait: portrait, thumb: thumb, gem: gem, GEMC: GEMC };
})();
