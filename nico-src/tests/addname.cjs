// 名前を入れてからランクを押しても、打った名前が消えない(練習試合の選手・マイ選手)
const { ok, finish, TAB, PLAIN, serve, launch, newPage, openLogin, signIn } = require("./lib/browser.cjs");
(async () => {
  const br = await launch();
  for (const W of [1200, 390]) {
    const { p, errs } = await newPage(br, W, 900);
    await p.goto(PLAIN); await p.waitForTimeout(400);
    await p.evaluate(() => App.A.sample({ dataset: { type: "practice" } })); await p.waitForSelector(TAB());
    await p.evaluate(() => { App.ui.tab = "players"; App.render(); });
    await p.waitForSelector("#new-name");
    await p.fill("#new-name", "山田 太郎"); await p.fill('input[name="school"]', "北高");
    await p.click('.add-form [data-action="new-level"][data-lv="4"]'); await p.waitForTimeout(300);
    const st = await p.evaluate(() => ({ n: document.querySelector("#new-name").value, s: document.querySelector('.add-form input[name="school"]').value, lv: App.ui.newLevel }));
    ok(st.n === "山田 太郎" && st.s === "北高" && st.lv === 4, W + " 名前を入れてからランクを押しても消えない " + JSON.stringify(st));
    // スマホ: 名前欄にフォーカスがあるまま(キーボードが出ている状態で)ランクをタップ
    await p.fill("#new-name", "佐藤 花子"); await p.focus("#new-name");
    await p.tap?.('.add-form [data-action="new-level"][data-lv="2"]').catch(() => p.click('.add-form [data-action="new-level"][data-lv="2"]'));
    await p.waitForTimeout(300);
    const st2 = await p.evaluate(() => ({ n: document.querySelector("#new-name").value, lv: App.ui.newLevel }));
    ok(st2.n === "佐藤 花子" && st2.lv === 2, W + " フォーカスがあるままランクを押しても消えない " + JSON.stringify(st2));
    ok(!errs.length, W + " 画面のエラーなし " + errs.join(" / "));
  }
  // マイ選手の登録(ログインして開く)
  serve(8783);
  const { p } = await newPage(br, 390, 900);
  await openLogin(p, "http://localhost:8783/clear/cloud.html");
  await signIn(p);
  await p.waitForSelector('[data-action="roster-open"]'); await p.click('[data-action="roster-open"]'); await p.waitForSelector("#rs-name");
  await p.fill("#rs-name", "鈴木 一郎"); await p.fill('form[data-form="rs-add"] input[name="school"]', "南高").catch(() => {});
  await p.click('[data-action="rs-new-level"][data-lv="5"]'); await p.waitForTimeout(300);
  const st = await p.evaluate(() => ({ n: document.querySelector("#rs-name").value, s: (document.querySelector('form[data-form="rs-add"] input[name="school"]') || {}).value, lv: App.ui.rsLevel }));
  ok(st.n === "鈴木 一郎" && st.lv === 5, "マイ選手: 名前を入れてからランクを押しても消えない " + JSON.stringify(st));
  await finish();
})();
