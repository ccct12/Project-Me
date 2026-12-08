/**
 * PROJECT ME · 화면 글자 속 이모지를 통일된 일러스트 아이콘으로 바꾸기 (img/ui/)
 *   🔒 잠김 · 💎 보석 · ☕ 쉬는 시간 · 🎂 생일 · 📢 공지 · 🌟 보너스 · 🔊🔈 소리 켜짐 · 🔇 소리 꺼짐 · 🔥 개근
 * 코드는 이모지 그대로 쓰고, 화면에 붙는 순간 이 파일이 <img class="ico">로 바꿈 (입력칸·선택 상자 안은 그대로)
 */
(function (global) {
  'use strict';
  var BASE = (global.PM_IMG_BASE || 'img/') + 'ui/';
  var MAP = { '💎': 'ui_gem', '☕': 'ui_break', '🎂': 'ui_birthday', '📢': 'ui_notice', '🌟': 'ui_bonus', '🔊': 'ui_sound_on', '🔈': 'ui_sound_on', '🔇': 'ui_sound_off', '🔥': 'ui_streak', '🔒': 'ui_lock' };
  var RE = /(💎|☕️?|🎂|📢|🌟|🔊|🔈|🔇|🔥|🔒)/;
  var SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, OPTION: 1, SELECT: 1, TITLE: 1, INPUT: 1, BUTTON_NOICO: 1 };
  function fix(node) {
    if (node.nodeType === 3) {
      var v = node.nodeValue;
      if (!v || !RE.test(v)) return;
      var p = node.parentNode;
      if (!p || SKIP[p.nodeName] || (p.closest && p.closest('[data-noico]'))) return;
      var parts = v.split(RE), frag = document.createDocumentFragment();
      for (var i = 0; i < parts.length; i++) {
        var t = parts[i];
        if (i % 2) {
          var im = document.createElement('img');
          im.className = 'ico';
          im.alt = t;
          im.decoding = 'async';
          im.src = BASE + MAP[t.replace('️', '')] + '.webp';
          frag.appendChild(im);
        } else if (t) frag.appendChild(document.createTextNode(t));
      }
      p.replaceChild(frag, node);
    } else if (node.nodeType === 1 && !SKIP[node.nodeName]) {
      for (var c = node.firstChild; c;) { var n = c.nextSibling; fix(c); c = n; }
    }
  }
  function start() {
    fix(document.body);
    new MutationObserver(function (recs) {
      for (var i = 0; i < recs.length; i++) {
        var r = recs[i];
        if (r.type === 'characterData') { if (r.target.parentNode) fix(r.target); continue; }
        for (var j = 0; j < r.addedNodes.length; j++) if (r.addedNodes[j].parentNode) fix(r.addedNodes[j]);
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})(typeof window !== 'undefined' ? window : this);
