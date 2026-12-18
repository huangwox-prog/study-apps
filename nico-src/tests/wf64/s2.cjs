const { open, shot } = require("./lib.cjs");
(async () => {
  const { ctx, p } = await open();
  await p.evaluate(() => { const t = Object.values(App.events()).find((e) => e.tkShell); Object.assign(App.ui, { view: "taikai", taikaiId: t.taikai.id }); App.render(); });
  await p.click('.tk-row .tk-open >> nth=0'); await p.waitForTimeout(300);
  console.log("tabs", await p.$$eval('[data-action="tab"]', (a) => a.map((x) => x.dataset.tab + ":" + x.textContent.trim()).join(" | ")));
  await shot(p, "s2-kidtop");
  await p.click('[data-action="tab"][data-tab="bracket"]'); await p.waitForTimeout(300);
  console.log("bracket actions", await p.$$eval("main [data-action]", (a) => [...new Set(a.map((x) => x.dataset.action + ":" + x.textContent.trim().slice(0, 20)))].join(" | ")));
  await p.screenshot({ path: "/tmp/wf/s2-bracket.png", fullPage: true });
  console.log("errs", p.errs); await ctx.close();
})();
