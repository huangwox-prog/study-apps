const { open, goCat } = require("./lib2.cjs");
(async () => {
  const pw = require("/tmp/wk/node_modules/playwright");
  const { ctx, p } = await open(390, 844, false, { webkit: true, ctx: Object.assign({}, pw.devices["iPhone 13"]) });
  await goCat(p, "女子シングルス", "bracket");
  const r = await p.evaluate(async () => { const b = document.querySelector('[data-action="build"]'); b.scrollIntoView({ block: "center" }); await new Promise((r) => setTimeout(r, 200)); const rc = b.getBoundingClientRect(); const top = document.elementFromPoint(rc.x + rc.width / 2, rc.y + rc.height / 2); return { rc: [Math.round(rc.x), Math.round(rc.y)], top: top && (top.tagName + "." + top.className + (top.dataset.action || "")), sy: scrollY, bst: document.body.scrollTop }; });
  console.log(JSON.stringify(r));
  await ctx.close();
})();
