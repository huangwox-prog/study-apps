const { chromium } = require(process.env.PLAYWRIGHT);
(async () => {
  // 1280 のデータをスマホ幅で見る(同じプロファイル)
  const ctx = await chromium.launchPersistentContext("/tmp/wf/profile-1280", { executablePath: process.env.CHROME, args: ["--no-sandbox"], viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const p = ctx.pages()[0] || (await ctx.newPage()); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto("file:///home/claude/study-apps/nico-src/tests/site/clear/plain.html"); await p.waitForTimeout(4000);
  await p.evaluate(() => { const t = Object.values(App.events()).find((e) => e.tkShell); Object.assign(App.ui, { view: "taikai", taikaiId: t.taikai.id }); App.render(); });
  await p.waitForTimeout(300);
  const ov = await p.evaluate(() => [...document.querySelectorAll("body *")].filter((x) => x.getBoundingClientRect().right > innerWidth + 2 && getComputedStyle(x).position !== "fixed").slice(0, 5).map((x) => x.className + ":" + Math.round(x.getBoundingClientRect().right)));
  console.log("はみ出し", ov);
  await (await p.$(".run")).screenshot({ path: "/tmp/wf/s12-run.png" });
  await p.evaluate(() => { const e = Object.values(App.events()).find((x) => x.cat === "男子団体"); App.setCurrent(e.id); Object.assign(App.ui, { view: "event", tab: "bracket" }); App.render(); });
  await p.waitForTimeout(300);
  await (await p.$(".bm-cards .bcard")).screenshot({ path: "/tmp/wf/s12-tie.png" });
  const ov2 = await p.evaluate(() => [...document.querySelectorAll("body *")].filter((x) => x.getBoundingClientRect().right > innerWidth + 2 && !x.closest(".bracket-wrap") && getComputedStyle(x).position !== "fixed").slice(0, 5).map((x) => x.tagName + "." + x.className + ":" + Math.round(x.getBoundingClientRect().right)));
  console.log("団体はみ出し", ov2, errs);
  await ctx.close();
})();
