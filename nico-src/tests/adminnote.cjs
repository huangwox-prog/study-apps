// 運営からのお知らせ(ベル): 一覧に「運営からのお知らせ」と1行目、押すと全文
const { ok, finish, serve, launch, newPage, openLogin, signIn } = require("./lib/browser.cjs");
serve(8832);
const U = "http://localhost:8832/clear/cloud.html";
(async () => {
  const br = await launch();
  const { p: P, errs } = await newPage(br, 1280, 900);
  await P.goto(U); await P.evaluate(() => { localStorage.clear(); localStorage.setItem("__mockdb", JSON.stringify({ events: [], backups: [], roster: [], users: { "t@example.com": { id: "u-1", pw: "password1" } }, profiles: { "u-1": { nickname: "てすと" } }, notices: [{ id: 1, user_id: "u-1", kind: "admin", body: "不具合のご報告ありがとうございました\n直しました。\nちょっとでも使いづらかったら教えてください！", at: new Date().toISOString(), read: false }] })); });
  await openLogin(P, U);
  await signIn(P);
  await P.waitForSelector(".make-grid"); await P.waitForSelector(".bell-btn"); await P.waitForTimeout(800);
  await P.click(".bell-btn"); await P.waitForSelector(".bell-item");
  const t = await P.textContent(".bell-item");
  ok(t.includes("運営からのお知らせ") && t.includes("不具合のご報告ありがとうございました") && !t.includes("直しました"), "一覧には「運営からのお知らせ」と1行目だけ: " + t);
  await P.click(".bell-item"); await P.waitForSelector(".admin-note");
  const body = await P.textContent(".admin-note .admin-body");
  ok(body.includes("直しました") && body.includes("教えてください"), "押すと全文が出る");
  await P.click(".admin-note [data-close]"); await P.waitForTimeout(150);
  ok(!(await P.$(".admin-note")), "閉じるで閉じる");
  ok(!errs.length, "エラーなし " + errs.join(" / "));
  await finish();
})();
