// リーグを全部終わらせる → 決勝トーナメントを作る(UI)
const { open, shot } = require("./lib.cjs");
(async () => {
  const { ctx, p } = await open();
  await p.evaluate(() => {
    Object.values(App.events()).filter((e) => e.taikai && e.mode === "league").forEach((e) => {
      e.leagues.forEach((l) => Core.roundRobin(l.ids).forEach((r) => r.pairs.forEach(([a, b]) => { if (Core.outcome(e, a, b).winner) return; const w = Math.random() < 0.5; Core.setScore(e, a, b, 0, 0, w ? 15 : 11); Core.setScore(e, a, b, 0, 1, w ? 11 : 15); Core.setScore(e, a, b, 1, 0, w ? 15 : 13); Core.setScore(e, a, b, 1, 1, w ? 13 : 15); })));
      App.Store.save(e);
    });
  });
  for (const i of [1, 3]) {
    await p.evaluate(() => { const t = Object.values(App.events()).find((e) => e.tkShell); Object.assign(App.ui, { view: "taikai", taikaiId: t.taikai.id }); App.render(); });
    await p.click(`.tk-row .tk-open >> nth=${i}`); await p.waitForTimeout(250);
    console.log("tabs", await p.$$eval('[data-action="tab"]', (a) => a.map((x) => x.dataset.tab + ":" + x.textContent.trim()).join(",")));
    await p.click('[data-action="tab"][data-tab="overview"]'); await p.waitForTimeout(250);
    console.log("overview actions", await p.$$eval("main [data-action], main [data-change]", (a) => [...new Set(a.map((x) => (x.dataset.action || x.dataset.change) + ":" + (x.textContent || "").trim().slice(0, 18)))].filter((x) => !/open-event|open-taikai|home|tab:|tk-mode|toggle|ev-|kid-rest|pick-league/.test(x)).join(" | ")));
    await p.screenshot({ path: `/tmp/wf/s9-ov${i}.png`, fullPage: true });
  }
  console.log("errs", p.errs); await ctx.close();
})();
