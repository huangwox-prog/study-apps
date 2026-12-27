// ベルの赤い丸(12/27): アプリに戻ったら(visibilitychange・pageshow)すぐ読み直す / 開いたあとに届いた分にも「新しい」の色(jsdom。node tests/prepare.mjs のあと JSDOM=…/node_modules/jsdom node tests/bellbadge.cjs)
const jsd = require(process.env.JSDOM || "jsdom"), fs = require("fs"), path = require("path");
const T = __dirname;
const mock = fs.readFileSync(path.join(T, "mock-supabase.js"), "utf8");
const html = fs.readFileSync(path.join(T, "site/clear/cloud.html"), "utf8").replace(/<script src="\/mock-supabase\.js"><\/script>/, () => `<script>${mock}</script>`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 6000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (f()) return true; } catch (x) {} await sleep(40); } return false; };
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
function open(notices) {
  const db = { events: [], backups: [], roster: [], users: { "t@example.com": { id: "u-1", pw: "password1" } }, profiles: { "u-1": { nickname: "てすと" } }, notices };
  const vc = new jsd.VirtualConsole(); vc.on("jsdomError", (e) => { const s = String((e && e.message) || e); if (!/parse CSS|Not implemented/.test(s)) { ng++; console.log("ERR", s.slice(0, 200)); } });
  const dom = new jsd.JSDOM(html, { runScripts: "dangerously", pretendToBeVisual: true, url: "http://localhost/clear/cloud.html", virtualConsole: vc,
    beforeParse(w) {
      w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
      w.scrollTo = () => {}; w.scrollBy = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {}; w.print = () => {}; w.confirm = () => true;
      w.CSS = { escape: (s) => String(s).replace(/["\\]/g, "\\$&"), supports: () => true };
      w.localStorage.clear(); w.localStorage.setItem("nico-welcome-off", "1");
      w.localStorage.setItem("__mockdb", JSON.stringify(db));
      w.localStorage.setItem("__mocksess", JSON.stringify({ user: { id: "u-1", email: "t@example.com" } }));
      let vis = "visible"; Object.defineProperty(w.document, "visibilityState", { configurable: true, get: () => vis }); w.__setVis = (v) => { vis = v; w.document.dispatchEvent(new w.Event("visibilitychange")); };
    } });
  return dom.window;
}
const badge = (w) => { const b = w.document.querySelector(".bell-badge"); return b ? b.textContent : ""; };
const note = (id) => ({ id, user_id: "u-1", kind: "admin", body: "今週のアップデートのお知らせ\n本文", at: new Date().toISOString(), read: false });
(async () => {
  // 1: 裏に回っている間に届く → 戻ってきたらすぐ赤い丸
  let w = open([]);
  await until(() => w.document.querySelector(".bell-btn")); await sleep(1200);
  ok(badge(w) === "", "届く前は赤い丸なし");
  w.__setVis("hidden"); await sleep(100);
  w.__mockdb.notices.push(note(9));
  await sleep(300);
  ok(badge(w) === "", "裏にいる間は読み直さない");
  w.__setVis("visible");
  ok(await until(() => badge(w) === "1", 1500), "アプリに戻るとすぐ赤い丸「1」(30秒待たない): " + badge(w));
  // 2: pageshow でも読み直す
  w.__mockdb.notices.push(note(10));
  w.dispatchEvent(new w.Event("pageshow"));
  ok(await until(() => badge(w) === "2", 1500), "pageshow で読み直し: " + badge(w));
  // 3: 読み込む前にベルを開いた → 届いた分に「新しい」の色、開いたら既読、赤い丸は消える
  w = open([]);
  await until(() => w.document.querySelector(".bell-btn")); await sleep(1200);
  w.__mockdb.notices.push(note(11));
  w.document.querySelector(".bell-btn").dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
  ok(await until(() => w.document.querySelector(".bell-item")), "開いたあとに届いた分が一覧に出る");
  await sleep(300);
  const it = w.document.querySelector(".bell-item");
  ok(it && it.classList.contains("is-new"), "開いたあとに届いた分にも「新しい」の色");
  ok(w.__mockdb.notices.every((n) => n.read || n.read_at), "開いているので既読になる");
  w.document.querySelector('[data-action="bell-close"]').dispatchEvent(new w.MouseEvent("click", { bubbles: true })); await sleep(200);
  ok(badge(w) === "", "閉じたあとは赤い丸なし");
  // 4: ふつうに開いたとき(もう届いている)は今までどおり
  w = open([note(12)]);
  await until(() => w.document.querySelector(".bell-btn"));
  ok(await until(() => badge(w) === "1", 3000), "開いたときに届いていれば赤い丸「1」");
  console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
})();
