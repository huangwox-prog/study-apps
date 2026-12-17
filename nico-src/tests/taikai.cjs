// 大会運営: ホームの「大会運営」から大会を作り、種目を足し、種目を開いて大会にもどる
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  for (const W of [1280, 390]) {
  const p = await (await br.newContext({ viewport: { width: W, height: 900 } })).newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(400);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
  const cards = await p.$$eval(".make-card", (b) => b.map((x) => x.dataset.mode));
  ok(cards.join() === "practice,taikai", `${W}: ホームの作るものは 練習試合・大会運営 (${cards})`);
  await p.click('.make-card[data-mode="taikai"]');
  await p.fill('form[data-form="taikai-create"] input[name=name]', "新人戦");
  await p.fill('form[data-form="taikai-create"] input[name=venue]', "市民体育館");
  await p.click('form[data-form="taikai-create"] label:has(input[value="女子"])');
  await p.click('form[data-form="taikai-create"] button[type=submit]'); await p.waitForTimeout(200);
  ok(await p.evaluate(() => App.ui.view === "taikai" && document.querySelectorAll(".tk-row").length === 1), `${W}: 作ると、まず大会の画面(種目の一覧)が出る`);
  await p.click(".tk-open"); await p.waitForTimeout(150);
  let s = await p.evaluate(() => { const e = App.ev(); return { mode: e.mode, cat: e.cat, name: e.name, t: e.taikai, back: !!document.querySelector('[data-action="open-taikai"]') }; });
  ok(s.mode === "tournament" && s.cat === "女子シングルス" && s.name === "新人戦 女子シングルス" && s.t.venue === "市民体育館" && s.back, `${W}: 最初の種目(女子シングルス・トーナメント)を押すと種目の画面`);
  await p.click('[data-action="open-taikai"]'); await p.waitForTimeout(150);
  await p.click('[data-action="tk-add"]');
  await p.click('form[data-form="taikai-add"] label:has(input[value="男子"])');
  await p.click('form[data-form="taikai-add"] label:has(input[value="doubles"])');
  await p.click('form[data-form="taikai-add"] label:has(input[value="league"])');
  await p.click('form[data-form="taikai-add"] button[type=submit]'); await p.waitForTimeout(200);
  ok(await p.evaluate(() => App.ui.view === "taikai"), `${W}: 種目を足したあとも種目の一覧`);
  await p.click(".tk-row:nth-child(2) .tk-open"); await p.waitForTimeout(150);
  s = await p.evaluate(() => { const e = App.ev(); return { mode: e.mode, type: e.type, cat: e.cat }; });
  ok(s.mode === "league" && s.type === "doubles" && s.cat === "男子ダブルス", `${W}: 種目を足せる(男子ダブルス・リーグ戦)`);
  await p.click('[data-action="open-taikai"]'); await p.waitForTimeout(150);
  ok((await p.$$(".tk-row")).length === 2, `${W}: 大会の画面に種目が2つ`);
  await p.fill(".tk-name", "新人戦 地区予選"); await p.press(".tk-name", "Tab"); await p.waitForTimeout(150);
  const names = await p.evaluate(() => Object.values(App.events()).map((x) => x.name).sort());
  ok(names.join("|") === "新人戦 地区予選 女子シングルス|新人戦 地区予選 男子ダブルス", `${W}: 大会名を変えると種目の名前もそろって変わる`);
  await p.click('[data-action="home"]'); await p.waitForTimeout(150);
  const hc = await p.$$eval(".event-card", (c) => c.map((x) => x.textContent));
  ok(hc.length === 1 && /大会運営/.test(hc[0]) && /2種目/.test(hc[0]), `${W}: ホームでは大会が1枚のカードにまとまる`);
  await p.click('[data-action="open-taikai"]'); await p.waitForTimeout(150);
  await p.goBack(); await p.waitForTimeout(150);
  ok(await p.evaluate(() => App.ui.view === "home"), `${W}: スマホの「戻る」で大会からホームへ`);
  await p.goForward(); await p.waitForTimeout(150);
  ok(await p.evaluate(() => App.ui.view === "taikai"), `${W}: 「進む」で大会へ`);
  // 削除: 種目を全部消すと大会もなくなる
  for (let i = 0; i < 2; i++) { await p.click('.tk-row [data-action="del-home"]'); await p.click('[data-action="del-home-yes"]'); await p.waitForTimeout(150); }
  await p.waitForTimeout(100);
  ok(await p.evaluate(() => App.ui.view === "home" && !Object.keys(App.events()).length), `${W}: 種目を全部消すと大会もなくなってホームへ`);
  const shot = `/tmp/tk-${W}.png`; await p.click('.make-card[data-mode="taikai"]'); await p.screenshot({ path: shot, fullPage: true });
  ok(!errs.length, `${W}: エラーなし ` + errs.join(" / "));
  }
  await br.close(); console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
})();
