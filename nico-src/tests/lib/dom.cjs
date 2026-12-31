// ブラウザなし(jsdom)で動かすテストの共通の準備。画面の位置や大きさは確かめられない代わりに、Chrome が要らず速い
// jsdom の場所は環境変数 JSDOM で変えられる
const { ok, finish } = require("./check.cjs");
const jsd = require(process.env.JSDOM || "jsdom"), fs = require("fs"), path = require("path");
const SITE = process.env.SITE || path.join(__dirname, "..", "site");
const mock = () => fs.readFileSync(path.join(__dirname, "..", "mock-supabase.js"), "utf8");
/** 既定のページ。コマンドの1つ目の引数で、公開用に作った index.html なども試せる */
const plainHTML = () => fs.readFileSync(process.argv[2] || path.join(SITE, "clear", "plain.html"), "utf8");
/** ログインあり(偽の Supabase)の版。偽物をページの中に埋めこむ */
const cloudHTML = () => {
  const html = fs.readFileSync(process.argv[2] || path.join(SITE, "clear", "cloud.html"), "utf8").replace(/<script src="\/mock-supabase\.js"><\/script>/, () => `<script>${mock()}</script>`);
  if (!/__mockdb/.test(html)) { ok(false, "偽の Supabase が入ったページではない(node tests/prepare.mjs で作った cloud.html を渡す)"); finish(); }
  return html;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** ページを開く。before(w) はページのコードが動く前に呼ばれる(データの用意・時計の差し替えなど) */
const openDom = ({ html = plainHTML(), url = "http://localhost/clear/plain.html", before = () => {} } = {}) => {
  const errs = [], vc = new jsd.VirtualConsole();
  vc.on("jsdomError", (e) => { const s = String((e && e.message) || e); if (!/parse CSS|Not implemented/.test(s)) errs.push(s.slice(0, 300)); });
  const { window: w } = new jsd.JSDOM(html, { runScripts: "dangerously", pretendToBeVisual: true, url, virtualConsole: vc, beforeParse(w) {
    // jsdom に無いもの
    w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
    w.scrollTo = w.scrollBy = w.print = w.alert = () => {}; w.confirm = () => true; w.HTMLElement.prototype.scrollIntoView = () => {};
    w.CSS = { escape: (s) => String(s).replace(/["\\]/g, "\\$&"), supports: () => true };
    before(w);
  } });
  const D = w.document;
  return { w, D, errs, q: (s) => D.querySelector(s), qa: (s) => [...D.querySelectorAll(s)], click: (el) => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true })), change: (el, v) => { el.value = v; el.dispatchEvent(new w.Event("change", { bubbles: true })); } };
};
module.exports = { ok, finish, sleep, plainHTML, cloudHTML, openDom };
