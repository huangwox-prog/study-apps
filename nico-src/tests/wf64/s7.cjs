const { open, shot } = require("./lib.cjs");
(async () => {
  const { ctx, p } = await open();
  await p.evaluate(() => { const t = Object.values(App.events()).find((e) => e.tkShell); Object.assign(App.ui, { view: "taikai", taikaiId: t.taikai.id }); App.render(); });
  await p.waitForTimeout(200);
  await p.click(".run .run-row.is-live >> nth=0 >> [data-action=run-open]"); await p.waitForTimeout(300);
  const info = await p.evaluate(() => { const a = document.activeElement; const sc = window.scrollY; const els = [...document.querySelectorAll("[id^='m-']")].slice(0, 2).map((x) => x.id + ":" + x.className); return { sc, els, sel: document.querySelector(".is-sel, .sel")?.className }; });
  console.log(JSON.stringify(info));
  await p.screenshot({ path: "/tmp/wf/s7.png" });
  console.log("errs", p.errs); await ctx.close();
})();
