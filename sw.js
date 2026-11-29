/* PROJECT ME — 홈 화면 앱(PWA)용 서비스 워커
 * 화면 파일만 저장해 두고, 서버(Apps Script) 요청은 절대 저장하지 않습니다.
 * 화면 파일을 고친 뒤에는 VERSION 숫자를 올려 주세요.
 */
const VERSION = 'pm-v6';
const ASSETS = ['./', './index.html', './style.css', './art.js', './app.js', './config.js', './manifest.json', './icons/favicon.svg', './icons/icon-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// 같은 주소의 화면 파일: 네트워크 먼저, 실패하면 저장본
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('./index.html')))
  );
});
