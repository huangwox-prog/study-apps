// ロボット対策(Cloudflare Turnstile): サイトキーを入れたときだけ出る / 確認が済むまで送れない / ログイン・登録・再設定に確認の札(トークン)を付ける
const { ok, finish, serve, launch, newPage, openLogin, shot } = require("./lib/browser.cjs");
let withKey = false;
// キーあり = cloud-cap.html(prepare.mjs がテスト用のキーを入れて作る) / キーなし = cloud.html
serve(8784, (u) => (withKey ? u.replace("/cloud.html", "/cloud-cap.html") : u));
const U = "http://localhost:8784/clear/cloud.html";

// Turnstile のかわり: 0.3秒後に札を渡す。何回目かで札の名前を変える
const FAKE = `window.turnstile={n:0,render(el,o){el.innerHTML='<div class="fake-ts">確認中</div>';const k=++this.n;setTimeout(()=>{el.innerHTML='<div class="fake-ts">確認済み</div>';o.callback('tok-'+k)},300);return k},reset(){}};setTimeout(()=>window.__tsReady&&window.__tsReady(),0);`;
(async () => {
  const br = await launch();
  const { p: P, errs } = await newPage(br, 390, 844);
  let loads = 0; await P.route(/challenges\.cloudflare\.com/, (r) => { loads++; r.fulfill({ status: 200, contentType: "text/javascript", body: FAKE }); });
  await P.goto(U); await P.evaluate(() => localStorage.clear()); await openLogin(P, U);
  ok(!(await P.$("#auth-cap")) && loads === 0, "サイトキーが空のあいだは出さない(読み込みもしない)");
  withKey = true; await openLogin(P, U); await P.waitForSelector("#auth-cap");
  ok(loads === 1, "サイトキーを入れると、ログインの画面に確認が出る");
  await P.fill("input[name=email]", "t@example.com"); await P.fill("input[name=password]", "password1");
  ok(await P.$eval("button[type=submit]", (b) => b.disabled && b.textContent.includes("確認中")), "確認が済む前は、ログインのボタンを押せない(『確認中…』と出る。しだ 12/29)");
  ok(!(await P.$(".home-title")), "確認が済む前は、ログインしない");
  await P.waitForSelector(".fake-ts:text('確認済み')"); await P.waitForTimeout(100);
  await P.fill("input[name=password]", "password1"); await P.click("button[type=submit]"); await P.waitForSelector(".home-title");
  ok(/^tok-/.test(await P.evaluate(() => window.__lastCaptcha || "")), "確認が済んだら、札を付けてログインできる");
  await P.evaluate(() => Cloud.signOut && 0); await P.evaluate(() => localStorage.removeItem("sb-mock"));
  await P.goto(U); await P.evaluate(() => { const d = JSON.parse(localStorage.getItem("__mockdb") || "{}"); localStorage.clear(); localStorage.setItem("__mockdb", JSON.stringify(d)); }); await openLogin(P, U);
  await P.click('[data-auth-go="signup"]'); await P.waitForSelector("#auth-cap .fake-ts:text('確認済み')");
  await P.fill("input[name=nick]", "テスト"); await P.fill("input[name=email]", "cap@example.com"); await P.fill("input[name=password]", "password9");
  await P.click("button[type=submit]"); await P.waitForTimeout(500);
  ok(/^tok-/.test(await P.evaluate(() => window.__lastCaptcha || "")) && (await P.evaluate(() => (window.__lastSignUp || {}).email)) === "cap@example.com", "新規登録にも札が付く");
  await openLogin(P, U);
  if (await P.$('[data-auth-go="reset"]')) { await P.click('[data-auth-go="reset"]'); await P.waitForSelector("#auth-cap .fake-ts:text('確認済み')");
    await P.fill("input[name=email]", "t@example.com"); await P.evaluate(() => (window.__lastCaptcha = "")); await P.click("button[type=submit]"); await P.waitForTimeout(300);
    ok(/^tok-/.test(await P.evaluate(() => window.__lastCaptcha || "")), "パスワードの再設定にも札が付く"); }
  await shot(P, "captcha");
  ok(errs.length === 0, "画面のエラーなし " + errs.join(" / "));
  await finish();
})();
