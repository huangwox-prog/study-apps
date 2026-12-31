// 日本時間の朝(9時より前)に大会を作っても、開催日の初期値が前の日にならない(UTC の日付を使っていた)
const { ok, finish, launch, newPage, openFresh } = require("./lib/browser.cjs");
(async () => {
  const br = await launch();
  const { p, errs } = await newPage(br, 1280, 900, { timezoneId: "Asia/Tokyo" });
  await p.clock.setFixedTime(new Date("2026-12-21T07:30:00+09:00"));
  await openFresh(p);
  await p.click('.make-card[data-mode="taikai"]'); await p.waitForTimeout(200);
  const v = await p.inputValue('form[data-form="taikai-create"] input[name=date]');
  ok(v === "2026-12-21", `朝7時半: 大会を作る欄の開催日は今日 (${v})`);
  const sd = await p.evaluate(() => { App.A["sample-taikai"](); const e = Object.values(App.events()).find((x) => x.taikai && /見本/.test(x.taikai.name || "")); return e ? e.date : "(見本なし)"; });
  ok(sd === "2026-12-21", `朝7時半: 見本の大会の日付も今日 (${sd})`);
  ok(!errs.length, "画面のエラーなし " + errs.join(" / "));
  await finish();
})();
