const { open, shot } = require("./lib.cjs");
(async () => {
  const { ctx, p } = await open();
  await p.evaluate(() => { const t = Object.values(App.events()).find((e) => e.tkShell); Object.assign(App.ui, { view: "taikai", taikaiId: t.taikai.id }); App.render(); });
  await p.click(`.tk-row .tk-open >> nth=1`); await p.waitForTimeout(250);
  await p.click('[data-action="tab"][data-tab="overview"]'); await p.waitForTimeout(200);
  await p.click('[data-action="make-finals"]'); await p.waitForTimeout(500);
  const r = await p.evaluate(() => {
    const e = App.ev(); const st = Core.bracketState(e); const em = Core.entryMap(e); const N = e.bracket ? e.bracket.slots.length : 0;
    return { cat: e.cat, mode: e.mode, n: e.players.length, built: !!e.bracket, view: App.ui.view, tab: App.ui.tab, seeds: Object.keys(e.seeds || {}).length, slots: e.bracket ? e.bracket.slots.map((id) => em[id] ? em[id].name : "-").join(",") : "", kids: Object.values(App.events()).filter((x) => x.taikai && !x.tkShell).map((x) => x.cat).join("/") };
  });
  console.log(JSON.stringify(r, null, 1));
  await p.screenshot({ path: "/tmp/wf/s10.png", fullPage: false });
  console.log("errs", p.errs); await ctx.close();
})();
