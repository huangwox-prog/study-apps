// 点数をUIで入れる: 試合中の6試合のうち4つを終わらせる → 休み・次の試合の並び
const { open, shot } = require("./lib.cjs");
(async () => {
  const { ctx, p } = await open();
  const toTop = async () => { await p.evaluate(() => { const t = Object.values(App.events()).find((e) => e.tkShell); Object.assign(App.ui, { view: "taikai", taikaiId: t.taikai.id }); App.render(); }); await p.waitForTimeout(200); };
  for (let i = 0; i < 4; i++) {
    await toTop();
    const k = await p.$eval(".run .run-row.is-live >> nth=0 >> [data-action=run-open]", (b) => b.dataset.k);
    await p.click(".run .run-row.is-live >> nth=0 >> [data-action=run-open]"); await p.waitForTimeout(300);
    const ins = await p.$$(".match.is-sel input.score, .match.sel input.score, .match.is-live input.score");
    const sel = (k.startsWith("b:") ? "bm-" : "m-") + k.slice(2);
    const box = await p.$$(`[id="${sel}"] input.score`); if (box.length < 4) { console.log("見つからない", sel, box.length, await p.evaluate((s) => document.getElementById(s)?.outerHTML.slice(0, 300), sel)); break; }
    const sc = [["15", "9"], ["15", "12"]];
    const ids = await Promise.all(box.map((b) => b.getAttribute("id")));
    for (let g = 0; g < 2; g++) { await p.click(`[id="${ids[g * 2]}"]`); await p.keyboard.type(sc[g][0]); await p.click(`[id="${ids[g * 2 + 1]}"]`); await p.keyboard.type(sc[g][1]); }
    console.log("  フォーカス", await p.evaluate(() => document.activeElement && document.activeElement.id));
    await p.keyboard.press("Tab"); await p.waitForTimeout(300);
    console.log("入れた", sel, await p.$eval(`[id="${sel}"]`, (m) => m.innerText.replace(/\n/g, " ").slice(0, 80)));
  }
  await toTop();
  const st = await p.evaluate(() => ({ live: document.querySelectorAll(".run .run-row.is-live").length, rest: [...document.querySelectorAll(".run .rest-chip")].map((x) => x.textContent).slice(0, 3), firstNext: [...document.querySelectorAll(".run .run-list")][1].querySelectorAll(".run-row")[0].innerText.replace(/\n/g, " ").slice(0, 100), fins: Object.values(App.events()).filter((e) => e.fin).map((e) => e.cat + ":" + Object.keys(e.fin).length) }));
  console.log(JSON.stringify(st, null, 1));
  await shot(p, "s8-run", ".run");
  console.log("errs", p.errs); await ctx.close();
})();
