// 選手タブの「○試合 ›」を押すと、その人の試合の一覧が出る(不具合の報告 #5)
const { ok, finish, launch, newPage, openFresh } = require("./lib/browser.cjs");
(async () => {
  const br = await launch();
  const { p, errs } = await newPage(br, 1280, 1000);
  await openFresh(p);
  await p.evaluate(() => App.A.sample({ dataset: { type: "demo" } })); await p.waitForTimeout(500);
  await p.evaluate(() => { App.ui.tab = "players"; App.render(); });
  const name = await p.evaluate(() => App.ev().players.find((x) => x.id === document.querySelector('.link-btn[data-action="pplayer"]').dataset.id).name);
  await p.click('.link-btn[data-action="pplayer"]'); await p.waitForTimeout(250);
  const txt = await p.evaluate(() => (document.querySelector(".modal") || {}).innerText || "");
  ok(txt.includes(name), "選手タブから、その人の試合の一覧が開く: " + txt.slice(0, 30).replace(/\n/g, " "));
  await p.click(".modal [data-action=pplayer-close], .modal .btn-ghost"); await p.waitForTimeout(200); ok(!(await p.$(".modal")), "閉じるで閉じる");
  ok(!errs.length, "エラーなし " + errs.join(" / "));
  await finish();
})();
