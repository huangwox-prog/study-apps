const { open, toTop, goCat } = require("./lib2.cjs");
(async () => {
  const { ctx, p } = await open();
  await goCat(p, "混合ダブルス", "bracket");
  const mid = await p.evaluate(() => {
    const e = App.ev();
    const win = (n, side) => [[15, 8], [15, 9]].forEach((g, i) => { Core.setBScore(e, n, i, 0, side ? g[1] : g[0]); Core.setBScore(e, n, i, 1, side ? g[0] : g[1]); });
    let ms = Core.bracketMatches(Core.bracketState(e)); const r0 = Math.min(...ms.map((n) => n.r));
    const [m1, m2] = ms.filter((n) => n.r === r0); win(m1, 0); win(m2, 0); App.Store.save(e);
    ms = Core.bracketMatches(Core.bracketState(e)); const s = ms.find((n) => n.r === r0 + 1 && n.a !== "?" && n.b !== "?" && n.a && n.b); win(s, 0); App.Store.save(e); App.render();
    return m1.mid;
  });
  await p.waitForTimeout(200);
  // UIで1回戦の右側の「勝ち」を押す
  const btn = await p.$(`[id="bm-${mid}"] [data-action="bqwin"]:not(.on) , [id="bm-${mid}"] .qwin:not([aria-pressed="true"])`);
  console.log("ボタン", !!btn);
  await btn.click(); await p.waitForTimeout(500);
  const t = await p.evaluate(() => document.querySelector(".toast")?.textContent);
  console.log("知らせ", t);
  console.log("errs", p.errs); await ctx.close();
})();
