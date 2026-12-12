// 選手タブの「○試合 ›」を押すと、その人の試合の一覧が出る(不具合の報告 #5)
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const p = await (await br.newContext({ viewport: { width: 1280, height: 1000 } })).newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(400);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
  await p.evaluate(() => App.A.sample({ dataset: { type: "demo" } })); await p.waitForTimeout(500);
  await p.evaluate(() => { App.ui.tab = "players"; App.render(); });
  const name = await p.evaluate(() => App.ev().players.find((x) => x.id === document.querySelector('.link-btn[data-action="pplayer"]').dataset.id).name);
  await p.click('.link-btn[data-action="pplayer"]'); await p.waitForTimeout(250);
  const txt = await p.evaluate(() => (document.querySelector(".modal") || {}).innerText || "");
  ok(txt.includes(name), "選手タブから、その人の試合の一覧が開く: " + txt.slice(0, 30).replace(/\n/g, " "));
  await p.click(".modal [data-action=pplayer-close], .modal .btn-ghost"); await p.waitForTimeout(200); ok(!(await p.$(".modal")), "閉じるで閉じる");
  ok(!errs.length, "エラーなし " + errs.join(" / "));
  await br.close(); console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
})();
