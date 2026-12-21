// 日本時間の朝(9時より前)に大会を作っても、開催日の初期値が前の日にならない(UTC の日付を使っていた)
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const ctx = await br.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: "Asia/Tokyo" });
  const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.clock.setFixedTime(new Date("2026-12-21T07:30:00+09:00"));
  await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(400);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
  await p.click('.make-card[data-mode="taikai"]'); await p.waitForTimeout(200);
  const v = await p.inputValue('form[data-form="taikai-create"] input[name=date]');
  ok(v === "2026-12-21", `朝7時半: 大会を作る欄の開催日は今日 (${v})`);
  const sd = await p.evaluate(() => { App.A["sample-taikai"](); const e = Object.values(App.events()).find((x) => x.taikai && /見本/.test(x.taikai.name || "")); return e ? e.date : "(見本なし)"; });
  ok(sd === "2026-12-21", `朝7時半: 見本の大会の日付も今日 (${sd})`);
  ok(!errs.length, "画面のエラーなし " + errs.join(" / "));
  await br.close(); process.exitCode = ng ? 1 : 0;
})();
