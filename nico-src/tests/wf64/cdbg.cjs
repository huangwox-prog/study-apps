const { open } = require("./lib2.cjs");
(async () => {
  const pw = require("/tmp/wk/node_modules/playwright");
  const { ctx, p } = await open(390, 844, false, { webkit: true, ctx: Object.assign({}, pw.devices["iPhone 13"]) });
  await p.waitForTimeout(3000);
  console.log(await p.evaluate(() => JSON.stringify({ cls: document.documentElement.className, hOv: getComputedStyle(document.documentElement).overflow, bOv: getComputedStyle(document.body).overflow, sh: document.documentElement.scrollHeight, ih: innerHeight, splash: !!document.getElementById("nico-splash"), app: getComputedStyle(document.getElementById("app")).opacity, view: App.ui.view, txt: document.body.innerText.slice(0, 120) })));
  await p.screenshot({ path: "/tmp/wf/cdbg.png" });
  await ctx.close();
})();
