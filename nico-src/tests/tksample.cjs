// 見本の大会運営(結果入り): ホームから開ける。3つの実施種目に結果が入っていて、画面・印刷がエラーなく出る
const { ok, finish, TAB, launch, newPage, openFresh } = require("./lib/browser.cjs");
(async () => {
  const br = await launch();
  for (const W of [1280, 390]) {
  const { p, errs } = await newPage(br, W, 1000);
  await openFresh(p);
  await p.click('[data-action="sample-taikai"]'); await p.waitForTimeout(400);
  const cats = await p.$$eval(".tk-row .tk-open b", (b) => b.map((x) => x.textContent));
  ok(cats.join("|") === "男子シングルス|女子ダブルス|男子団体", `${W}: 見本の大会に実施種目が3つ (${cats})`);
  const r = await p.evaluate(() => Object.values(App.events()).filter((x) => !x.tkShell).map((x) => { const q = Core.totals(x); return x.cat + ":" + q.finished + "/" + q.total; }));
  ok(r.every((x) => !/:0\//.test(x)), `${W}: どの種目にも結果が入っている ${r}`);
  for (let i = 1; i <= 3; i++) {
    await p.click(`.tk-row:nth-child(${i}) .tk-open`); await p.waitForTimeout(200);
    const tabs = await p.$$eval('[data-action="tab"]', (a) => a.map((x) => x.dataset.tab));
    for (const t of tabs) { await p.click(TAB(t)); await p.waitForTimeout(120); }
    await p.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
    await p.click('.tk-crumb [data-action="open-taikai"]'); await p.waitForTimeout(150);
  }
  ok(!errs.length, `${W}: 全部のタブと印刷を開いてもエラーなし ` + errs.join(" / "));
  await p.click('[data-action="home"]'); await p.waitForTimeout(150);
  ok((await p.$$(".tk-card")).length === 1, `${W}: ホームに見本の大会のカード`);
  }
  await finish();
})();
