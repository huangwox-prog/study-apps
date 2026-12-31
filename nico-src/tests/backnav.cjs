// 「最初の画面に戻れない」: スマホの戻る(スワイプ)・はじめの画面へ。顧問・コーチ用コード・選手用コードから入ったときも
const { ok, finish, serve, launch, newPage, openLogin, signIn } = require("./lib/browser.cjs");
serve(8782);
const U = "http://localhost:8782/clear/cloud.html";
(async () => {
  const W = Number(process.argv[2] || 390);
  const br = await launch();
  const { p: P, errs } = await newPage(br, W, 844); P.on("dialog", (d) => d.accept());
  const T = (ms = 400) => P.waitForTimeout(ms);
  const view = () => P.evaluate(() => (window.App && App.ui ? App.ui.view : document.querySelector(".sh-page") ? "student" : "other"));
  const login = async (em, pw) => { await P.evaluate(() => localStorage.removeItem("__mocksess")); await openLogin(P, U); await signIn(P, em, pw); await P.waitForSelector(".make-grid"); };
  await P.goto("about:blank"); await P.goto(U); await P.evaluate(() => (localStorage.clear(), localStorage.setItem("__noapprove", "1")));
  await login("t@example.com", "password1");
  await P.evaluate(() => App.A.sample({ dataset: { type: "practice" } })); await T(1200);
  // 主催: 戻るで、試合 → はじめの画面
  ok((await view()) === "event", "主催: 見本を作ると試合の画面");
  await P.goBack(); await T();
  ok((await view()) === "home" && P.url().startsWith(U), "主催: 戻るで、はじめの画面(にこシステムから出ない)");
  await P.goForward(); await T(); ok((await view()) === "event", "主催: 進むで、また試合の画面");
  await P.click('[data-action="home"]'); await T(); await P.click('[data-action="roster-open"]'); await T();
  ok((await view()) === "roster", "主催: マイ選手を開く");
  await P.goBack(); await T(); ok((await view()) === "home", "主催: 戻るで、マイ選手 → はじめの画面");
  // コード
  await P.click(".event-open"); await T();
  await P.click('[data-action="coach-open"]:visible'); await P.click('[data-action="coach-new"]'); await P.waitForSelector(".share-code.coach");
  const code = (await P.textContent(".share-code.coach")).replace(/\D/g, ""); await P.click('[data-action="share-close"]');
  await P.click('[data-action="share-open"]:visible'); await T(300); if (await P.$('[data-action="share-new"]')) { await P.click('[data-action="share-new"]'); await T(300); }
  const scode = (await P.textContent(".share-code:not(.coach)")).replace(/\D/g, ""); await P.click('[data-action="share-close"]');

  // コーチ: QR(?coach=)で開いて参加 → 戻る/はじめの画面へ
  await P.evaluate(() => localStorage.removeItem("__mocksess")); await P.goto("about:blank");
  await openLogin(P, U + "?coach=" + code);
  await signIn(P, "c@example.com", "password2");
  await P.waitForSelector('form[data-form="coach-join"]'); ok(true, "コーチ: QRで開いてログインすると参加の画面");
  await P.click('form[data-form="coach-join"] button[type=submit]'); await P.waitForSelector(".hero"); await T(600);
  ok((await view()) === "event", "コーチ: 参加すると試合の画面");
  await P.goBack(); await T();
  ok((await view()) === "home" && P.url().startsWith(U) && !(await P.$('form[data-form="coach-join"]')), "コーチ: 戻るで、はじめの画面(参加の画面はもう出ない)");
  await P.click(".event-card.is-cohost .event-open"); await T();
  await P.click('[data-action="home"]'); await T();
  ok((await view()) === "home" && !!(await P.$(".make-grid")), "コーチ: ロゴで、はじめの画面");
  await P.reload(); await P.waitForSelector(".make-grid"); await T(300);
  ok(!(await P.$('form[data-form="coach-join"]')), "コーチ: 開き直しても参加の画面がまた出ない");

  // 選手用コード(?code=)で開いた画面から、はじめの画面へ
  await P.goto(U + "?code=" + scode); await P.waitForSelector(".sh-page");
  ok(await P.isVisible('.nav [data-sh="home"].btn'), "選手の画面: 『はじめの画面へ』ボタンがある");
  await P.click('.nav button.btn[data-sh="home"]'); await P.waitForSelector(".make-grid");
  ok(!/code=/.test(P.url()), "選手の画面: はじめの画面へ(ログイン中ならいつもの画面)");
  await P.goto(U + "?code=" + scode); await P.waitForSelector(".sh-page");
  await P.click('.nav .lockup[data-sh="home"]'); await P.waitForSelector(".make-grid"); ok(true, "選手の画面: ロゴを押してもはじめの画面へ");
  // ログインしていない選手
  await P.evaluate(() => localStorage.removeItem("__mocksess"));
  await P.goto(U + "?code=" + scode); await P.waitForSelector(".sh-page");
  await P.click('[data-sh="leave"]'); await T(); ok(!!(await P.$("#sh-form")) && (await P.isVisible('[data-sh="home"]')), "選手: コードを入れ直す画面にも『はじめの画面へ』がある");
  await P.click('.link-btn[data-sh="home"]'); await P.waitForSelector(".guest-bar"); ok(true, "ログインしていない選手: はじめの画面(ログインせずに使う)へ行ける");
  // ---- 顧問・コーチ用コードで参加: ログインしていなくても出す。押すとログインへ ----
  const fresh = async () => { await P.evaluate(() => { localStorage.removeItem("__mocksess"); localStorage.removeItem("clear-guest"); sessionStorage.clear(); Object.keys(localStorage).filter((k) => /guest/i.test(k)).forEach((k) => localStorage.removeItem(k)); }); };
  await fresh(); await openLogin(P, U);
  ok(await P.isVisible("[data-auth-coach]"), "ログイン画面: 『顧問・コーチ用コードで参加』がある");
  await P.click("[data-auth-coach]"); await P.waitForSelector(".auth-msg.coach");
  ok((await P.textContent(".auth-msg")).includes("ログインしてください"), "ログイン画面: 押すとログインをうながす");
  await signIn(P, "c@example.com", "password2");
  await P.waitForSelector('form[data-form="coach-join"]'); ok(true, "ログイン画面から: ログインするとコードを入れる画面が出る");
  await P.click('[data-action="coach-join-close"]');
  // ログインせずに使う人
  await fresh(); await P.goto(U); await P.waitForSelector(".guest-bar");
  ok(await P.isVisible('[data-action="coach-join-guest"]'), "ログインせずに使う: はじめの画面に『顧問・コーチ用コードで参加』がある");
  await P.click('[data-action="coach-join-guest"]'); await P.waitForSelector("#auth-form"); await P.waitForSelector(".auth-msg.coach");
  ok((await P.textContent(".auth-msg")).includes("ログインしてください"), "ログインせずに使う: 押すとログイン画面で、ログインをうながす");
  await signIn(P, "c@example.com", "password2");
  await P.waitForSelector('form[data-form="coach-join"]'); ok(true, "ログインせずに使う: ログインするとコードを入れる画面が出る");
  await P.click('[data-action="coach-join-close"]');
  // ログインせずに使う端末で、顧問・コーチ用のQRを読んだ
  await fresh(); await P.goto(U); await P.waitForSelector(".guest-bar");
  await P.goto(U + "?coach=" + code); await P.waitForSelector(".auth-msg.coach");
  ok((await P.textContent(".auth-msg")).includes("ログインしてください"), "QRを読んだ(ログインしていない): すぐログイン画面になり、ログインをうながす");
  await signIn(P, "c@example.com", "password2");
  await P.waitForSelector('form[data-form="coach-join"]');
  ok((await P.inputValue('form[data-form="coach-join"] input[name=code]')) === code, "QRを読んだ: ログインすると、読んだコードが入った参加の画面");
  ok(errs.length === 0, "画面のエラーなし " + errs.join(" / "));
  await finish();
})();
