/* PROJECT ME — 화면 맞춤 (입구 태블릿 · 교육장 모니터 · 관리자 공통)
 *  - 전체 화면: PMFit.toggle() · [data-fs] 버튼은 자동 연결
 *  - 가로 전용 화면(입구·모니터): 휴대폰·태블릿을 세로로 들면 "가로로 돌려 주세요" 안내
 *    (body에 data-fit="landscape" 가 있을 때. 로그인 화면에서는 안내하지 않음)
 *  - 전체 화면에 들어가면 안드로이드는 가로로 고정합니다 (아이폰·아이패드는 기기 회전 잠금으로)
 */
(function () {
  'use strict';
  var d = document, de = d.documentElement;
  var ua = navigator.userAgent || '';
  var iOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var iPhone = /iPhone|iPod/.test(ua);
  var canFull = !!(de.requestFullscreen || de.webkitRequestFullscreen);
  var standalone = (window.matchMedia && matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches) || navigator.standalone === true;

  function isFull() { return !!(d.fullscreenElement || d.webkitFullscreenElement); }
  function lockLandscape() {
    if (d.body.getAttribute('data-fit') !== 'landscape') return;
    try { var p = screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape'); if (p && p.catch) p.catch(function () {}); } catch (e) { /* 지원 안 함 */ }
  }
  function enter() {
    try {
      var p = de.requestFullscreen ? de.requestFullscreen({ navigationUI: 'hide' }) : de.webkitRequestFullscreen();
      if (p && p.then) p.then(lockLandscape).catch(function () {}); else setTimeout(lockLandscape, 300);
    } catch (e) { /* 무시 */ }
  }
  function exit() {
    try { if (d.exitFullscreen) d.exitFullscreen(); else if (d.webkitExitFullscreen) d.webkitExitFullscreen(); } catch (e) { /* 무시 */ }
  }
  function toggle() { if (isFull()) exit(); else enter(); }

  var embedded = (function () { try { return window.self !== window.top; } catch (e) { return true; } })();
  function sync() {
    var on = isFull() || standalone;
    de.classList.toggle('pm-full', on);
    var bs = d.querySelectorAll('[data-fs]');
    for (var i = 0; i < bs.length; i++) {
      bs[i].hidden = !canFull || standalone || embedded;   // 테스트 사이트처럼 다른 화면 안에 들어가 있으면 바깥 '전체 화면'만 씀
      var t = bs[i].querySelector('[data-fs-t]');
      if (t) t.textContent = isFull() ? '전체 화면 끄기' : '전체 화면';
      bs[i].setAttribute('aria-label', isFull() ? '전체 화면 끄기' : '전체 화면');
    }
  }

  function rotateCard() {
    if (d.body.getAttribute('data-fit') !== 'landscape' || d.getElementById('pm-rotate')) return;
    var el = d.createElement('div');
    el.id = 'pm-rotate'; el.className = 'pm-rotate';
    var tip = !canFull && iPhone
      ? '<p class="pm-rotate-tip">주소창 없이 보려면 Safari 아래 <b>공유 → 홈 화면에 추가</b> 후 그 아이콘으로 여세요.</p>'
      : (iOS ? '<p class="pm-rotate-tip">돌려도 그대로면 제어 센터에서 <b>화면 회전 잠금</b>을 꺼 주세요.</p>'
             : '<p class="pm-rotate-tip">전체 화면을 누르면 가로로 고정돼요.</p>');
    el.innerHTML =
      '<div class="pm-rotate-box">' +
        '<div class="pm-rotate-phone" aria-hidden="true"><i></i></div>' +
        '<p class="pm-rotate-t">화면을 <b>가로로</b> 돌려 주세요</p>' +
        '<p class="pm-rotate-s">이 화면은 가로 화면에 맞춰져 있어요</p>' +
        (canFull ? '<button type="button" class="pm-rotate-btn" data-fs><span data-fs-t>전체 화면</span></button>' : '') +
        tip +
      '</div>';
    d.body.appendChild(el);
  }

  function init() {
    rotateCard();
    d.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-fs]');
      if (b) { e.preventDefault(); toggle(); }
    });
    ['fullscreenchange', 'webkitfullscreenchange'].forEach(function (ev) { d.addEventListener(ev, sync); });
    sync();
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', init); else init();

  window.PMFit = { toggle: toggle, enter: enter, exit: exit, isFull: isFull, canFull: canFull, iOS: iOS };
})();
