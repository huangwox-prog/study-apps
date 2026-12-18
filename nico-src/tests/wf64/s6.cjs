// 当日の進行: 試合の進行から試合開始 → 点数を入れる → かけもち・休み → 欠席
const { open, shot } = require("./lib.cjs");
(async () => {
  const { ctx, p } = await open();
  const toTop = async () => { await p.evaluate(() => { const t = Object.values(App.events()).find((e) => e.tkShell); Object.assign(App.ui, { view: "taikai", taikaiId: t.taikai.id }); App.render(); }); await p.waitForTimeout(200); };
  await toTop();
  const runInfo = async () => p.evaluate(() => ({ live: document.querySelectorAll(".run .run-row.is-live").length, next: document.querySelectorAll(".run .run-list:last-of-type .run-row").length, nextH: document.querySelector(".run h3:nth-of-type(2)")?.textContent, first: [...document.querySelectorAll(".run .run-list")][1]?.querySelector(".run-row")?.innerText.replace(/\n/g, " ").slice(0, 120) }));
  console.log("進行(はじめ)", JSON.stringify(await runInfo()));
  // 上から6試合をコート1〜6で開始
  for (let c = 1; c <= 6; c++) {
    const rows = await p.$$(".run .run-list >> nth=1 >> .run-row:not(.is-busy)");
    if (!rows.length) break;
    await rows[0].$eval("input.court-in", (i, v) => (i.value = v), String(c));
    await (await rows[0].$('[data-action="run-start"]')).click(); await p.waitForTimeout(150);
  }
  const live = await p.$$eval(".run .run-row.is-live", (r) => r.map((x) => x.innerText.replace(/\n/g, " ").slice(0, 90)));
  console.log("試合中", live.length); live.forEach((x) => console.log("  ", x));
  const busy = await p.$$eval(".run .busy-chip", (r) => r.map((x) => x.textContent.slice(0, 80)));
  console.log("かけもち表示", busy.length, busy.slice(0, 3));
  await shot(p, "s6-run", ".run");
  // 試合中の1つ目を開いて点数を入れる(UIで)
  await p.click(".run .run-row.is-live >> nth=0 >> [data-action=run-open]"); await p.waitForTimeout(300);
  const view = await p.evaluate(() => [App.ui.view, App.ui.tab, App.ev().cat]);
  console.log("開いた", view);
  const card = await p.$(".bcard.is-sel, .bcard.sel, .bm-cards .bcard");
  const ins = await p.$$(`.bcard.is-sel input[data-input="bscore"], .bcard.sel input[data-input="bscore"]`);
  console.log("選ばれたカードの点数欄", ins.length);
  if (ins.length >= 4) { await ins[0].fill("15"); await ins[1].fill("9"); await ins[2].fill("15"); await ins[3].fill("12"); await p.keyboard.press("Tab"); await p.waitForTimeout(400); }
  const after = await p.evaluate(() => { const e = App.ev(); const k = Object.keys(e.fin || {}); return { fin: k.length, results: Object.keys(e.bracket ? e.bracket.results : e.results).length }; });
  console.log("点数を入れたあと", JSON.stringify(after));
  await toTop();
  console.log("進行(1試合終わった)", JSON.stringify(await runInfo()));
  const rest = await p.$$eval(".run .rest-chip", (r) => r.map((x) => x.textContent.slice(0, 80)));
  console.log("休み表示", rest.length, rest.slice(0, 2));
  // 欠席
  await p.click("details[data-rec] summary"); await p.waitForTimeout(150);
  const who = await p.$eval("[data-action=rec-abs]", (b) => b.innerText.replace(/\n/g, " "));
  await p.click("[data-action=rec-abs] >> nth=0"); await p.waitForTimeout(300);
  console.log("欠席にした", who, "→", await p.evaluate(() => Object.values(App.events()).filter((e) => e.taikai && !e.tkShell).map((e) => `${e.cat}:${Object.keys(e.absWo || {}).length}`).join(" ")));
  await shot(p, "s6-rec", "details[data-rec]");
  console.log("errs", p.errs); await ctx.close();
})();
