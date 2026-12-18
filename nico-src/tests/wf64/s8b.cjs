const { open } = require("./lib.cjs");
(async () => {
  const { ctx, p } = await open();
  await p.evaluate(() => { const t = Object.values(App.events()).find((e) => e.tkShell); Object.assign(App.ui, { view: "taikai", taikaiId: t.taikai.id }); App.render(); });
  await p.click(".run .run-row.is-live >> nth=0 >> [data-action=run-open]"); await p.waitForTimeout(300);
  console.log(await p.evaluate(() => { const m = document.querySelector(".match"); return m.outerHTML.slice(0, 900); }));
  await ctx.close();
})();
