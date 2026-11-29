/* 예전 수강생 앱의 서비스 워커를 스스로 지우는 파일입니다. (휴대폰 화면은 없어졌습니다) */
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) { return Promise.all(keys.map(function (k) { return caches.delete(k); })); })
    .then(function () { return self.registration.unregister(); })
    .then(function () { return self.clients.matchAll(); })
    .then(function (list) { list.forEach(function (c) { c.navigate(c.url); }); }));
});
