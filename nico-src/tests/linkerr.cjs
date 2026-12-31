// 期限切れのメールのリンクを開いたとき、ログインの画面でわけが出る
const { ok, finish, serve, launch, newPage, openLogin } = require("./lib/browser.cjs");
serve(8835);
(async () => {
  const br = await launch();
  const { p, errs } = await newPage(br, 1280, 900);
  await openLogin(p, "http://localhost:8835/clear/cloud.html#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired");
  const t = await p.textContent(".auth-msg").catch(() => "");
  ok(t.includes("期限"), "期限切れのリンク: わけが出る " + t.slice(0, 30));
  ok(!errs.length, "画面のエラーなし " + errs.join(" / "));
  await finish();
})();
