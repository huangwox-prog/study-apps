// 団体戦のオーダー入力(同じ選手を2回)・印刷まわり
const { open, shot } = require("./lib.cjs");
(async () => {
  const { ctx, p } = await open();
  const goKid = async (i) => { const name = ["男子シングルス", "女子シングルス", "男子ダブルス", "女子ダブルス", "男子団体"][i]; await p.evaluate((n) => { const e = Object.values(App.events()).find((x) => x.cat === n); App.setCurrent(e.id); Object.assign(App.ui, { view: "event", tab: "players" }); App.render(); }, name); await p.waitForTimeout(250); };
  await goKid(4); await p.click('[data-action="tab"][data-tab="bracket"]'); await p.waitForTimeout(200);
  const sels = await p.$$eval(".bm-cards .bcard >> nth=0 >> select", (s) => s.length).catch(() => -1);
  const card = (await p.$$(".bm-cards .bcard"))[0];
  const ss = await card.$$("select:not([data-change=bwo]):not([data-change=twowo])");
  console.log("最初の対戦の選手欄", ss.length);
  const opts = await ss[0].$$eval("option", (o) => o.map((x) => x.value));
  console.log("選べる選手", opts.length, opts.slice(0, 6));
  // 左チーム: 複1=1,2  複2=3,4  単1=1(兼任NG) 単2=1(2回目) 単3=2
  const left = [1, 2, 3, 4, 1, 1, 2];
  for (let i = 0; i < 7; i++) { const s = (await (await p.$$(".bm-cards .bcard"))[0].$$("select:not([data-change=bwo]):not([data-change=twowo])")); const idx = [0, 1, 4, 5, 8, 10, 12][i]; if (!s[idx]) { console.log("欄がない", idx); break; } const o = await s[idx].$$eval("option", (o) => o.map((x) => x.value)); await s[idx].selectOption(o[left[i]]); await p.waitForTimeout(80); }
  const warn = await p.$$eval(".bm-cards .bcard >> nth=0", (c) => c[0] ? c[0].innerText.match(/兼|同じ|重複|注意/g) : null).catch(() => null);
  console.log("警告", warn);
  await (await p.$$(".bm-cards .bcard"))[0].screenshot({ path: "/tmp/wf/s11-tie.png" });
  // 印刷: 男子S トーナメント表(A4)
  await goKid(0); await p.click('[data-action="tab"][data-tab="bracket"]'); await p.waitForTimeout(200);
  await p.click('[data-action="print-bracket"]'); await p.waitForTimeout(300);
  await p.emulateMedia({ media: "print" }); await p.setViewportSize({ width: 794, height: 1123 });
  await p.screenshot({ path: "/tmp/wf/s11-print-ms.png", fullPage: true });
  console.log("印刷の高さ", await p.evaluate(() => document.getElementById("print-area").getBoundingClientRect().height));
  await p.emulateMedia({ media: "screen" }); await p.setViewportSize({ width: 1280, height: 900 });
  await p.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  // 審判用紙まとめて
  await p.click('[data-action="print-scoresheets"]'); await p.waitForTimeout(400);
  console.log("審判用紙の枚数", await p.$$eval("#print-area .ss-page", (x) => x.length));
  await p.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  // 大会の結果一覧・学校ごと
  await p.evaluate(() => { const t = Object.values(App.events()).find((e) => e.tkShell); Object.assign(App.ui, { view: "taikai", taikaiId: t.taikai.id }); App.render(); });
  await p.click('[data-action="tk-print-results"]'); await p.waitForTimeout(300);
  console.log("結果一覧", (await p.$eval("#print-area", (x) => x.innerText)).replace(/\n+/g, " / ").slice(0, 600));
  await p.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await p.click('[data-action="tk-print-schools"]'); await p.waitForTimeout(300);
  console.log("学校ごと", (await p.$eval("#print-area", (x) => x.innerText)).replace(/\n+/g, " / ").slice(0, 400));
  await p.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  console.log("errs", p.errs); await ctx.close();
})();
