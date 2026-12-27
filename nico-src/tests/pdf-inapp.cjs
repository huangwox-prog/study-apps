// LINEの中でPDFを押したときの案内(12/27): 選手用ページでは、先生向けの「この端末で作った試合は見えません」を出さない。
// 使い方: node build.mjs のあと JSDOM=…/node_modules/jsdom node tests/pdf-inapp.cjs nico-new/index.html
const jsd = require(process.env.JSDOM || "jsdom"), fs = require("fs");
const html = fs.readFileSync(process.argv[2], "utf8");
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari Line/14.0.0";
function run(player) {
  const vc = new jsd.VirtualConsole();
  const dom = new jsd.JSDOM(html, { runScripts: "dangerously", pretendToBeVisual: true, url: "http://localhost/clear/plain.html", virtualConsole: vc,
    beforeParse(w) { Object.defineProperty(w.navigator, "userAgent", { get: () => UA }); w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }); w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {}; w.print = () => {}; w.CSS = { escape: (s) => String(s), supports: () => true }; } });
  const w = dom.window, D = w.document;
  if (player) { const m = D.createElement("main"); m.className = "page sh-page"; D.body.appendChild(m); }
  w.print();
  const n = D.getElementById("inapp-print");
  return n ? n.textContent : "";
}
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
const a = run(true), b = run(false);
ok(/LINEの中のブラウザでは、印刷・PDFが使えません/.test(a), "選手用ページ: LINEの案内が出る");
ok(/Safariで開く/.test(a), "選手用ページ: Safariで開くボタンがある");
ok(!/この端末で作った試合/.test(a), "選手用ページ: 先生向けの一文は出ない");
ok(/この端末で作った試合/.test(b), "先生の画面: 一文はこれまでどおり出る");
console.log(ng ? `NG ${ng}` : "ALL OK");
process.exit(ng ? 1 : 0);
