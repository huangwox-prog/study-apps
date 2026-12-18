const { open, shot } = require("./lib.cjs");
(async () => {
  const { ctx, p } = await open();
  const goKid = async (i) => { await p.evaluate(() => { const t = Object.values(App.events()).find((e) => e.tkShell); Object.assign(App.ui, { view: "taikai", taikaiId: t.taikai.id }); App.render(); }); await p.click(`.tk-row .tk-open >> nth=${i}`); await p.waitForTimeout(250); };
  // 男子S: シードを開いて見る
  await goKid(0);
  await p.click('[data-action="tab"][data-tab="bracket"]'); await p.waitForTimeout(200);
  await p.click("details.seedbox:not(.drawpri) summary"); await p.waitForTimeout(200);
  await shot(p, "s3-seed", "details.seedbox:not(.drawpri)");
  console.log("seed actions", await p.$$eval("details.seedbox:not(.drawpri) [data-action], details.seedbox:not(.drawpri) select", (a) => [...new Set(a.map((x) => (x.dataset.action || x.tagName) + ":" + (x.textContent || "").trim().slice(0, 16)))].slice(0, 12).join(" | ")));
  await p.click("details.drawpri summary"); await p.waitForTimeout(200);
  await shot(p, "s3-pri", "details.drawpri");
  console.log("errs", p.errs); await ctx.close();
})();
