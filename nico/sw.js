// にこシステムをホーム画面に追加したとき(PWA)用。
// 画面(index.html)はいつもネットから最新を取りに行き、つながらないときだけ前回の控えを出す。
// ログイン・保存(Supabase)への通信には手を出さない。
// ログインの部品(supabase-js、cdn.jsdelivr.net)だけは控えておき、電波がなくても開けるようにする。
const CACHE = "nico-v2";
const LIB = /^https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@2/;
const APP = new URL("./", location.href).pathname; // この sw.js がある場所 = アプリの画面(nico-system.com は "/"、前のアドレスは "/study-apps/nico/")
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
  if (LIB.test(r.url)) {
    // ログインの部品: ネットを先に(新しい版を使う)。だめなら控え
    e.respondWith(
      fetch(r)
        .then((res) => {
          if (res && (res.ok || res.type === "opaque")) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(r, copy));
          }
          return res;
        })
        .catch(() => caches.match(r).then((hit) => hit || Response.error()))
    );
    return;
  }
  if (u.origin !== location.origin) return;
  // アプリの画面のほかのページ(nico-system.com/about/ の紹介ページなど、12/26 から)には手を出さない(アプリの控えを上書きしないように)
  if (r.mode === "navigate" && u.pathname !== APP && u.pathname !== APP + "index.html") return;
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
