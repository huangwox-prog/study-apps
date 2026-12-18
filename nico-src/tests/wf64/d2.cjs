// 4回目のつづき: 読み直し・選手用ページ・学校ごと・審判用紙・Excel・ダーク表示・スマホ
const { open, toTop, goCat } = require("./lib2.cjs");
(async () => {
  const { ctx, p } = await open();
  const snap = () => p.evaluate(() => JSON.stringify(Object.values(App.events()).filter((e) => e.taikai).map((e) => [e.id, e.results, e.bracket && e.bracket.results, e.tie]).sort()));
  const a = await snap(); await p.reload(); await p.waitForTimeout(800); const b = await snap();
  console.log("読み直しても同じ", a === b, a.length);
  // 選手用ページ(見るだけ): 優勝者が表の結果と同じに出るか
  const d = await p.evaluate(() => { const sh = Object.values(App.events()).find((e) => e.tkShell); const kids = Object.values(App.events()).filter((e) => !e.tkShell && e.taikai && e.taikai.id === sh.taikai.id).sort((x, y) => (x.catOrder || 0) - (y.catOrder || 0)); return { kind: "taikai", name: sh.taikai.name, venue: "", date: sh.date, kids: JSON.parse(JSON.stringify(kids)) }; });
  await p.evaluate((d) => window.Share._tkTest(d), d); await p.waitForTimeout(200);
  const tabs = await p.$$eval(".tk-tabs .tab", (x) => x.map((y) => y.textContent));
  const rows = await p.$$eval(".tks-row", (x) => x.length);
  const unfinished = await p.$$eval(".tks-row:not(.is-done)", (x) => x.map((y) => y.innerText.replace(/\n/g, " ")).slice(0, 3));
  console.log("選手用ページ 種目", tabs.length, "試合", rows, "終わっていない", unfinished);
  await p.screenshot({ path: "/tmp/wf/d2-share.png" });
  await p.reload(); await p.waitForTimeout(800);
  // 学校ごとの一覧の合計
  await toTop(p);
  await p.click('[data-action="tk-print-schools"]'); await p.waitForTimeout(300);
  console.log("学校ごと", (await p.$eval("#print-area tfoot, #print-area tr:last-child", (x) => x.innerText)).replace(/\s+/g, " "));
  await p.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  // 全部終わったあとの審判用紙(まとめて)
  await goCat(p, "男子シングルス", "bracket");
  await p.click('[data-action="print-scoresheets"]'); await p.waitForTimeout(300);
  console.log("終わったあとの審判用紙(まとめて)", await p.$$eval("#print-area .ss-page", (x) => x.length), "メッセージ", await p.evaluate(() => document.querySelector(".toast")?.textContent));
  await p.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  // Excel 書き出し
  await p.click('[data-action="toggle-export"]'); await p.waitForTimeout(200);
  console.log("Excel", (await p.evaluate(() => document.querySelector(".export, .xl-box, textarea")?.value || document.querySelector(".export, .xl-box")?.innerText || "")).slice(0, 200).replace(/\n/g, " | "));
  // ダーク表示
  await p.evaluate(() => { document.documentElement.dataset.theme = "dark"; });
  await goCat(p, "男子団体", "bracket"); await p.screenshot({ path: "/tmp/wf/d2-dark-team.png" });
  await toTop(p); await p.screenshot({ path: "/tmp/wf/d2-dark-top.png" });
  await p.evaluate(() => { document.documentElement.dataset.theme = "light"; });
  console.log("errs", p.errs); await ctx.close();
})();
