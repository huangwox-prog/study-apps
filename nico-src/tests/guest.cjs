// ログインせずに使う(いまは試してもらう段階なので、制限なし)
const { ok, finish, serve, launch, newPage, openLogin, signIn, shot } = require("./lib/browser.cjs");
serve(8769);
(async () => {
  const br = await launch();
  const { p, errs } = await newPage(br, 390, 844); p.on("dialog", (d) => d.accept());

  const players = () => p.evaluate(() => App.ev().players.length);
  const add = async (n) => { await p.fill("#new-name", n); if (!(await p.inputValue(`form[data-form="add-player"] input[name="school"]`))) await p.fill(`form[data-form="add-player"] input[name="school"]`, "北高"); await p.click('form[data-form="add-player"] button[type=submit]'); await p.waitForTimeout(150); };
  // 前のデータ(1件)を用意して、ログインせずに使う
  await p.goto("http://localhost:8769/clear/plain.html"); await p.waitForSelector(".home-title");
  await p.evaluate(() => App.A.sample({ dataset: { type: "practice" } })); await p.waitForTimeout(300);
  await openLogin(p, "http://localhost:8769/clear/cloud.html");
  await p.click("[data-auth-guest]"); await p.waitForSelector(".home-title");
  const modes = await p.$$eval('.make-grid [data-action="pick-mode"]', (a) => a.map((x) => x.dataset.mode));
  ok(modes.join() === "practice,taikai", "ゲスト: 練習試合・大会運営を作れる " + modes);
  ok(!(await p.textContent(".home-head")).includes("あと"), "ゲスト: 「あと○試合」の制限表示なし");
  await shot(p, "guest-home", { fullPage: true });
  ok((await p.$$(".event-card")).length === 1, "ゲスト: 前のデータが開ける");
  // 前のデータ・見本にも何人でも足せる
  await p.click(".event-open"); await p.waitForSelector("#new-name");
  const b0 = await players(); for (const n of ["あ1", "あ2", "あ3", "あ4", "あ5"]) await add(n);
  ok((await players()) === b0 + 5, "前のデータ: 4人以上足せる");
  await p.click('[data-action="home"]'); await p.evaluate(() => App.A.sample({ dataset: { type: "practice" } })); await p.waitForSelector("#new-name");
  const s0 = await players(); for (const n of ["い1", "い2", "い3", "い4"]) await add(n);
  ok((await players()) === s0 + 4 && !(await p.$(".note.warn")), "見本: 4人以上足せる・残り人数の表示なし");
  // 選手用コード:ボタンは出て、押すとログインを案内
  ok(await p.isVisible('[data-action="share-open"]:visible'), "ゲスト: 「選手用コード(QR)」ボタンが出る");
  await p.click('[data-action="share-open"]:visible'); await p.waitForSelector(".modal");
  ok((await p.textContent(".modal")).includes("ログインすると使えます") && !!(await p.$('.modal [data-action="go-login"]')), "ゲスト: 押すとログインを案内する");
  await p.click('.modal [data-action="share-close"]');
  // 4つ以上作れる(練習試合・リーグ戦・トーナメント)
  for (const [k, mode] of [[1, "practice"], [2, "league"], [3, "tournament"], [4, "practice"]]) {
    await p.click('[data-action="home"]');
    if (mode === "practice") {
      await p.click(`[data-action="pick-mode"][data-mode="${mode}"]`); await p.waitForSelector('form[data-form="create"]');
      await p.fill('form[data-form="create"] input[name=name]', "ゲストの" + k); await p.click('form[data-form="create"] button[type=submit]'); await p.waitForSelector("#new-name");
    } else {
      // リーグ戦・トーナメントは「大会運営」から
      await p.click('[data-action="pick-mode"][data-mode="taikai"]'); await p.waitForSelector('form[data-form="taikai-create"]');
      await p.fill('form[data-form="taikai-create"] input[name=name]', "ゲストの" + k); await p.click('form[data-form="taikai-create"] button[type=submit]'); await p.waitForTimeout(200); await p.click('[data-action="tk-add"]');
       await p.click('form[data-form="taikai-add"] button[type=submit]'); await p.click(".tk-open"); if (mode === "league") await p.click('[data-action="tk-mode"][data-v="league"]'); await p.waitForSelector("#new-name");
    }
    for (const n of ["か1", "か2", "か3", "か4", "か5"]) await add(n);
    ok((await p.evaluate(() => App.ev().mode)) === mode && (await players()) === 5, `ゲスト: ${k}つ目(${mode})を作って5人入れられる`);
  }
  // リーグ戦を組める
  await p.click('[data-action="home"]'); await p.click('.event-open:has-text("ゲストの2")'); await p.click(".tk-open"); await p.waitForSelector("#new-name");
  const tabs = await p.$$eval('[data-action="tab"]', (a) => a.map((x) => x.dataset.tab)); ok(tabs.length >= 2, "リーグ戦: タブが出る " + tabs);
  // ログインしたら作るボタンが出る
  await p.click('[data-action="home"]'); await p.click('[data-action="go-login"]'); await p.waitForSelector("#auth-form");
  await signIn(p);
  await p.waitForSelector(".make-grid"); ok(true, "ログイン後: 作るボタンが出る");
  ok(!errs.length, "画面のエラーなし " + errs.join(" / "));
  await finish();
})();
