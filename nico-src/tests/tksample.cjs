// 見本の大会運営(結果入り): ホームから開ける。3つの実施種目に結果が入っていて、画面・印刷がエラーなく出る
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  for (const W of [1280, 390]) {
  const p = await (await br.newContext({ viewport: { width: W, height: 1000 } })).newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(400);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
  await p.click('[data-action="sample-taikai"]'); await p.waitForTimeout(400);
  const cats = await p.$$eval(".tk-row .tk-open b", (b) => b.map((x) => x.textContent));
  ok(cats.join("|") === "男子シングルス|女子ダブルス|男子団体", `${W}: 見本の大会に実施種目が3つ (${cats})`);
  const r = await p.evaluate(() => Object.values(App.events()).filter((x) => !x.tkShell).map((x) => { const q = Core.totals(x); return x.cat + ":" + q.finished + "/" + q.total; }));
  ok(r.every((x) => !/:0\//.test(x)), `${W}: どの種目にも結果が入っている ${r}`);
  for (let i = 1; i <= 3; i++) {
    await p.click(`.tk-row:nth-child(${i}) .tk-open`); await p.waitForTimeout(200);
    const tabs = await p.$$eval('[data-action="tab"]', (a) => a.map((x) => x.dataset.tab));
    for (const t of tabs) { await p.click(`[data-action="tab"][data-tab="${t}"]`); await p.waitForTimeout(120); }
    await p.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
    await p.click('.tk-crumb [data-action="open-taikai"]'); await p.waitForTimeout(150);
  }
  ok(!errs.length, `${W}: 全部のタブと印刷を開いてもエラーなし ` + errs.join(" / "));
  await p.click('[data-action="home"]'); await p.waitForTimeout(150);
  ok((await p.$$(".tk-card")).length === 1, `${W}: ホームに見本の大会のカード`);
  }
  await br.close(); console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
})();
