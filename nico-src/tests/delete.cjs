// アカウントを削除する: 「削除」と入れないと消えない / 消すとログインの画面に戻ってお知らせ / 端末の控えも消える / もうログインできない / 失敗したら消さない
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const srv = http.createServer((q, r) => { const f = path.join(__dirname, "site", q.url.split("?")[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": f.endsWith(".js") ? "text/javascript" : "text/html; charset=utf-8" }); r.end(d); }); }).listen(8791);
const U = "http://localhost:8791/clear/cloud.html";
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const P = await (await br.newContext({ viewport: { width: 390, height: 800 } })).newPage(); const errs = []; P.on("pageerror", (e) => errs.push(e.message));
  P.on("dialog", (d) => d.accept());
  const login = async () => { await P.goto(U); await P.waitForSelector("#auth-form, .home-title");
    if (await P.$("#auth-form")) { await P.fill("input[name=email]", "t@example.com"); await P.fill("input[name=password]", "password1"); await P.click("button[type=submit]"); }
    await P.waitForSelector(".home-title"); await P.waitForTimeout(300); };
  const openSet = async () => { await P.click('[data-action="acct-menu"]'); await P.click('[data-action="acct-settings"]'); await P.waitForSelector(".acct-set"); };
  await P.goto(U); await P.evaluate(() => localStorage.clear());
  await login();
  // 試合を1つ作って、アカウントに保存しておく
  await P.evaluate(() => App.A["pick-mode"]({ dataset: { mode: "league" } })); await P.fill("input[name=name]", "消える試合"); await P.click('form[data-form="create"] button[type=submit]');
  await P.waitForTimeout(1500);
  ok(await P.evaluate(() => JSON.parse(localStorage.getItem("__mockdb")).events.some((r) => r.user_id === "u-1")), "試合がアカウントに保存された(準備)");
  ok(await P.evaluate(() => Object.keys(localStorage).some((k) => k.endsWith(":u-1"))), "この端末にもアカウント用の控えがある(準備)");
  await P.goto(U); await P.waitForSelector(".home-title");
  await openSet();
  ok(!(await P.isVisible('[data-action="acct-delete"]')), "削除のボタンは、はじめは閉じている");
  await P.click('[data-action="acct-del-toggle"]');
  ok(await P.isVisible('[data-action="acct-delete"]'), "「アカウントを削除する」を押すと、説明と削除のボタンが出る");
  const txt = await P.textContent(".acct-danger");
  ok(/元には戻せません/.test(txt) && /Excelにコピー/.test(txt), "元に戻せないこと・先に結果を取っておけることを書いている");
  // 「削除」と入れないと消えない
  await P.click('[data-action="acct-delete"]'); await P.waitForTimeout(500);
  ok(!(await P.evaluate(() => JSON.parse(localStorage.getItem("__mockdb")).deleted)), "「削除」と入れないまま押しても消えない");
  ok(/「削除」と入れてください/.test(await P.textContent("#toast")), "入れてくださいと出る");
  // 失敗したとき(お支払いを止められなかった)は消さない
  await P.evaluate(() => localStorage.setItem("__delfail", "1"));
  await P.fill("#del-word", "削除"); await P.click('[data-action="acct-delete"]'); await P.waitForTimeout(800);
  ok(/削除していません/.test(await P.textContent("#toast")) && (await P.$(".acct-set")), "お支払いを止められなかったら、消さずに知らせる");
  await P.evaluate(() => localStorage.removeItem("__delfail"));
  // 消す
  await P.fill("#del-word", "削除"); await P.click('[data-action="acct-delete"]');
  await P.waitForSelector("#auth-form", { timeout: 8000 }); await P.waitForTimeout(400);
  ok(/アカウントを削除しました/.test(await P.textContent("body")), "消したあとは、ログインの画面に「削除しました」と出る");
  const db = await P.evaluate(() => JSON.parse(localStorage.getItem("__mockdb")));
  ok(db.deleted && db.deleted.length === 1 && !db.events.some((r) => r.user_id === "u-1") && !db.users["t@example.com"], "アカウントとサーバーの試合が消えた");
  ok(!(await P.evaluate(() => Object.keys(localStorage).some((k) => k.endsWith(":u-1")))), "この端末の控えも消えた");
  await P.fill("input[name=email]", "t@example.com"); await P.fill("input[name=password]", "password1"); await P.click("button[type=submit]"); await P.waitForTimeout(800);
  ok(!(await P.$(".home-title")), "消したアカウントでは、もうログインできない");
  // サーバー側の決まり
  const fn = fs.readFileSync(path.join(__dirname, "..", "supabase", "functions", "account-delete", "index.ts"), "utf8");
  ok(/confirm !== "削除"/.test(fn) && /auth\.getUser/.test(fn) && /deleteUser\(user\.id\)/.test(fn), "Edge Function は本人だけ・「削除」のときだけ消す");
  ok(fn.indexOf("subscriptions.cancel") > 0 && fn.indexOf("subscriptions.cancel") < fn.indexOf("deleteUser("), "有料会員は、消す前に定期支払いを止める");
  const sch = fs.readFileSync(path.join(__dirname, "..", "supabase", "schema.sql"), "utf8");
  ok((sch.match(/references auth\.users \(id\) on delete cascade/g) || []).length >= 4, "表はアカウントを消すと一緒に消える(cascade)");
  ok(!errs.length, "画面のエラーなし " + errs.join(" / "));
  await br.close(); srv.close(); console.log(ng ? `NG ${ng}` : "ALL OK"); process.exit(ng ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
