// ログインしていないとき・しているときの表示(上の「未ログイン」・試合コードで参加・選手用コード・コーチ用コード)
const { ok, finish, TAB, serve, launch, newPage, openLogin, signIn, shot } = require("./lib/browser.cjs");
serve(8779);
(async () => {
  const br = await launch();
  for (const W of [1200, 390]) {
    const { p, errs } = await newPage(br, W, 420);
    await openLogin(p, "http://localhost:8779/clear/cloud.html");
    await p.click("[data-auth-guest]"); await p.waitForSelector(".home-title");
    ok((await p.textContent(".nav .acct")).includes("ログインしていません"), `${W} 未ログインが上に出る`);
    // 入口が消えていないか(前に2回、ボタンが見えなくなった): 試合コードで参加・選手用コード(QR)
    ok(!!(await p.$('[data-action="join-code"]')), `${W} 未ログイン: はじめの画面に「試合コードで参加」`);
    await p.evaluate(() => App.A.sample({ dataset: { type: "practice" } })); await p.waitForSelector(TAB());
    ok(!!(await p.$('[data-action="share-open"]')), `${W} 未ログイン: 練習試合に「選手用コード(QR)」`);
    ok(!!(await p.$('[data-action="coach-open"]')), `${W} 未ログイン: 練習試合に「コーチ用コード」`);
    await p.click('[data-action="home"]'); await p.waitForSelector(".home-title");
    await shot(p, `acct-off-${W}`);
    await p.click(".nav .acct"); await p.waitForSelector("#auth-form");
    await signIn(p);
    await p.waitForSelector(".nav .acct-on");
    ok((await p.textContent(".nav .acct")).includes("t@example.com"), `${W} ログイン中とメールが上に出る`);
    ok(!!(await p.$('[data-action="join-code"]')), `${W} ログイン中: はじめの画面に「試合コードで参加」`);
    await p.click(".nav .acct-on"); await p.waitForSelector(".acct-pop");
    await shot(p, `acct-on-${W}`);
    ok(!errs.length, "画面のエラーなし " + errs.join(" / "));
  }
  await finish();
})();
