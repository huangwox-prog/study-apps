// 「続きから」の試合のカードは、横に3つまで(広い画面でも4つ以上に並べない)
const { ok, finish, serve, launch, newPage, openFresh } = require("./lib/browser.cjs");

serve(8834);
(async () => {
  const br = await launch();
  for (const W of [1900, 1280, 900, 390]) {
    const { p: P } = await newPage(br, W, 900);
    await openFresh(P, "http://localhost:8834/clear/cloud.html"); await P.waitForSelector(".guest-bar");
    for (let i = 0; i < 4; i++) { await P.evaluate(() => { App.A.sample({ dataset: { type: "practice" } }); }); await P.waitForTimeout(200); await P.evaluate(() => App.A.home()); }
    await P.waitForTimeout(300);
    const n = await P.evaluate(() => getComputedStyle(document.querySelector(".event-grid")).gridTemplateColumns.split(" ").length);
    const want = W >= 900 ? 3 : 1; ok(n === want, `続きから: 幅${W}で横に${n}つ(${want}つのはず・4つ以上にしない)`);
  }
  await finish();
})();
