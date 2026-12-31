// sw.js の動き: アプリの画面だけ控えを作る。/about/ などほかのページには手を出さない
// 使い方: node sw.cjs [確かめたい sw.js。書かなければ ../../nico/sw.js]。12/26 紹介ページを nico-system.com/about/ に置いたときに追加
const { ok, finish } = require("./lib/check.cjs");
const fs = require("fs"), vm = require("vm");
const code = fs.readFileSync(process.argv[2] || require("path").join(__dirname, "../../nico/sw.js"), "utf8");

function run(base) {
  const listeners = {}, puts = [];
  const caches = { open: async () => ({ put: (k, v) => puts.push(k), addAll: async () => {} }), match: async () => "CACHED", keys: async () => [] };
  const self = { addEventListener: (t, f) => (listeners[t] = f), skipWaiting() {}, clients: { claim() {} } };
  const ctx = { self, caches, location: new URL(base + "sw.js"), URL, Response: { error: () => "ERR" }, fetch: async () => ({ ok: true, clone() { return "copy"; } }) };
  vm.runInNewContext(code, ctx);
  return async (url, mode) => {
    let responded = null;
    listeners.fetch({ request: { url, method: "GET", mode }, respondWith: (p) => (responded = p) });
    if (responded) await responded; await new Promise((r) => setTimeout(r, 5));
    return { responded: !!responded, puts: puts.splice(0) };
  };
}
(async () => {
  const n = run("https://nico-system.com/");
  let r = await n("https://nico-system.com/?code=12345678", "navigate");
  ok(r.responded && r.puts.join() === "./", "nico-system.com のアプリの画面: 控えを更新");
  r = await n("https://nico-system.com/about/", "navigate");
  ok(!r.responded && r.puts.length === 0, "nico-system.com/about/: 手を出さない(アプリの控えを上書きしない)");
  r = await n("https://nico-system.com/about/guide/kumiawase.html", "navigate");
  ok(!r.responded && r.puts.length === 0, "読みもの: 手を出さない");
  r = await n("https://nico-system.com/icon-192.png", "no-cors");
  ok(r.responded, "アイコン: 今までどおり控えを使う");
  const o = run("https://huangwox-prog.github.io/study-apps/nico/");
  r = await o("https://huangwox-prog.github.io/study-apps/nico/?school=1", "navigate");
  ok(r.responded && r.puts.join() === "./", "前のアドレスのアプリの画面: 控えを更新");
  r = await o("https://huangwox-prog.github.io/study-apps/nico/index.html", "navigate");
  ok(r.responded, "前のアドレス index.html: 控えを更新");
  finish();
})();
