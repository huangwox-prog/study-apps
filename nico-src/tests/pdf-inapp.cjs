// LINEの中でPDFを押したときの案内(12/27): 選手用ページでは、先生向けの「この端末で作った試合は見えません」を出さない。
const { ok, finish, openDom } = require("./lib/dom.cjs");
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari Line/14.0.0";
function run(player) {
  const { w, D } = openDom({ before(w) { Object.defineProperty(w.navigator, "userAgent", { get: () => UA }); } });
  if (player) { const m = D.createElement("main"); m.className = "page sh-page"; D.body.appendChild(m); }
  w.print();
  const n = D.getElementById("inapp-print");
  return n ? n.textContent : "";
}

const a = run(true), b = run(false);
ok(/LINEの中のブラウザでは、印刷・PDFが使えません/.test(a), "選手用ページ: LINEの案内が出る");
ok(/Safariで開く/.test(a), "選手用ページ: Safariで開くボタンがある");
ok(!/この端末で作った試合/.test(a), "選手用ページ: 先生向けの一文は出ない");
ok(/この端末で作った試合/.test(b), "先生の画面: 一文はこれまでどおり出る");
finish();
