// にこシステムをホーム画面に追加したとき(PWA)用。
// 画面(index.html)はいつもネットから最新を取りに行き、つながらないときだけ前回の控えを出す。
// ログイン・保存(Supabase)などほかのサイトへの通信には手を出さない。
const CACHE = "nico-v1";
const SHELL = ["./", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png"];
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});
self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET") return;
  const u = new URL(r.url);
  if (u.origin !== location.origin) return;
  if (r.mode === "navigate") {
    // 画面: ネットを先に。取れたら控えを更新。だめなら控え
    e.respondWith(
      fetch(r)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put("./", copy));
          }
          return res;
        })
        .catch(() => caches.match("./"))
    );
    return;
  }
  // アイコンなど: 控えがあれば控え
  e.respondWith(caches.match(r).then((hit) => hit || fetch(r)));
});
