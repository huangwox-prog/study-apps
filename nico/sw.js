// にこシステムをホーム画面に追加したとき(PWA)用。
// 画面(index.html)はいつもネットから最新を取りに行き、つながらない・3秒で返事がないときは前回の控えを出す。
// ログイン・保存(Supabase)への通信には手を出さない。
// ログインの部品(supabase-js、cdn.jsdelivr.net)だけは控えておき、電波がなくても開けるようにする。
const CACHE = "nico-v2";
const LIB = /^https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@2/;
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
  if (r.mode === "navigate") {
    // 画面: ネットを先に。取れたら控えを更新。だめなら控え。
    // 体育館の弱い電波で返事が来ないときは、3秒で控えを出す(ネットの分は届いたら控えに入れて、次に開くとき使う)
    const net = fetch(r).then((res) => {
      if (res.ok) {
        const copy = res.clone();
        e.waitUntil(caches.open(CACHE).then((c) => c.put("./", copy)));
      }
      return res;
    });
    e.respondWith(
      caches.match("./").then((hit) => {
        if (!hit) return net;
        const wait = new Promise((ok) => setTimeout(() => ok(hit), 3000));
        return Promise.race([net.catch(() => hit), wait]);
      })
    );
    return;
  }
  // アイコンなど: 控えがあれば控え
  e.respondWith(caches.match(r).then((hit) => hit || fetch(r)));
});
