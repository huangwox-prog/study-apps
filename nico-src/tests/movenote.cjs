// アドレスの引っ越しの案内: 前のアドレスで開いたときだけ出る(通しの確認は moveto.cjs)
const { ok, finish, serve, launch, newPage, openLogin } = require("./lib/browser.cjs");
serve(8811);
const U = "http://localhost:8811/clear/cloud.html";
(async () => {
  const br = await launch();
  const { p: P, errs } = await newPage(br, 1200, 900);
  await P.goto(U); await P.evaluate(() => localStorage.clear()); await openLogin(P, U);
  await P.click("[data-auth-guest]");
  await P.waitForSelector(".make-grid", { timeout: 8000 }).catch(() => {});
  const guest = await P.evaluate(() => !!(window.Cloud && window.Cloud.guest));
  ok(guest, "ログインせずに使う");
  ok(!(await P.$(".move-note")), "新しいアドレスでは、引っ越しの案内は出ない");
  await P.evaluate(() => { App.forceOldSite = true; App.render(); });
  const t = await P.evaluate(() => (document.querySelector(".move-note") || {}).innerText || "");
  ok(/nico-system\.com/.test(t) && /引っ越しました/.test(t), "前のアドレスでは、引っ越しの案内が出る");
  ok(await P.isVisible('.move-note [data-action="move-out"]'), "「新しいアドレスへ移る」ボタンがある");
  ok(!errs.length, "エラーなし " + errs.join(" / "));
  await finish();
})();
