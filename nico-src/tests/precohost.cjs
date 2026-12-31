// 共同開催の SQL(cohost.sql)を本番に流す前に公開しても、今までどおり使えるか(rev・nickname の列が無いとき)
const { ok, finish, serve, launch, newPage, openLogin, signIn } = require("./lib/browser.cjs");
serve(8778);
const U = "http://localhost:8778/clear/cloud.html";
(async () => {
  const br = await launch();
  const { p: P, errs } = await newPage(br, 390, 844);
  await P.goto(U); await P.evaluate(() => { localStorage.clear(); localStorage.setItem("__nocohost", "1"); });
  await openLogin(P, U);
  await signIn(P, "n@example.com", "password3");
  await P.waitForSelector(".make-grid"); ok(true, "SQL前: ニックネームの画面で止まらず、はじめの画面が出る");
  await P.evaluate(() => App.A.sample({ dataset: { type: "practice" } })); await P.waitForSelector("#new-name"); await P.waitForTimeout(1200);
  await P.evaluate(async () => { App.ev().players[0].name = "保存テスト"; App.Store.save(App.ev()); const S = App.Store, id = App.ev().id; clearTimeout(S.timers.get(id)); await S.flush(id); });
  ok(!(await P.textContent("#toast")).includes("できません"), "SQL前: 保存のエラーが出ない");
  await P.reload(); await P.waitForSelector(".make-grid");
  ok(!(await P.textContent("#toast")).includes("接続できません"), "SQL前: 開き直してもオンライン保存のまま");
  ok(await P.evaluate(() => Object.values(JSON.parse(localStorage.getItem("__mockdb")).events).some((r) => r.user_id === "u-3" && r.data.players[0].name === "保存テスト")), "SQL前: サーバーに保存されている");
  await P.click(".event-open"); await P.waitForSelector(".hero");
  ok(await P.evaluate(() => App.ev().players[0].name === "保存テスト"), "SQL前: 読みこめる");
  await P.waitForTimeout(1500); await P.click('[data-action="bell-open"]'); ok((await P.textContent(".bell-pop")).includes("まだありません"), "SQL前: ベルは出て、開くと『まだありません』(エラーなし)");
  ok(errs.length === 0, "画面のエラーなし " + errs.join(" / "));
  await finish();
})();
