// ロボット対策(Cloudflare Turnstile): サイトキーを入れたときだけ出る / 確認が済むまで送れない / ログイン・登録・再設定に確認の札(トークン)を付ける
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const http = require("http"), fs = require("fs"), path = require("path");
let withKey = false;
const srv = http.createServer((q, r) => { const f = path.join(__dirname, "site", q.url.split("?")[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; }
  let b = d; if (f.endsWith(".html")) b = Buffer.from(String(d).replace(/const TURNSTILE_SITE_KEY = "[^"]*"/, withKey ? 'const TURNSTILE_SITE_KEY = "1x00000000000000000000AA"' : 'const TURNSTILE_SITE_KEY = ""'));
  r.writeHead(200, { "content-type": f.endsWith(".js") ? "text/javascript" : "text/html; charset=utf-8" }); r.end(b); }); }).listen(8784);
const U = "http://localhost:8784/clear/cloud.html";
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
// Turnstile のかわり: 0.3秒後に札を渡す。何回目かで札の名前を変える
const FAKE = `window.turnstile={n:0,render(el,o){el.innerHTML='<div class="fake-ts">確認中</div>';const k=++this.n;setTimeout(()=>{el.innerHTML='<div class="fake-ts">確認済み</div>';o.callback('tok-'+k)},300);return k},reset(){}};setTimeout(()=>window.__tsReady&&window.__tsReady(),0);`;
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const P = await (await br.newContext({ viewport: { width: 390, height: 844 } })).newPage(); const errs = []; P.on("pageerror", (e) => errs.push(e.message));
  let loads = 0; await P.route(/challenges\.cloudflare\.com/, (r) => { loads++; r.fulfill({ status: 200, contentType: "text/javascript", body: FAKE }); });
  await P.goto(U); await P.evaluate(() => localStorage.clear()); await P.goto(U); await P.waitForSelector("#auth-form");
  ok(!(await P.$("#auth-cap")) && loads === 0, "サイトキーが空のあいだは出さない(読み込みもしない)");
  withKey = true; await P.goto(U); await P.waitForSelector("#auth-cap");
  ok(loads === 1, "サイトキーを入れると、ログインの画面に確認が出る");
  await P.fill("input[name=email]", "t@example.com"); await P.fill("input[name=password]", "password1");
  await P.click("button[type=submit]"); await P.waitForTimeout(50);
  ok(!(await P.$(".home-title")), "確認が済む前は、ログインしない");
  ok((await P.textContent(".auth-msg")).includes("ロボットでないか"), "『確認が終わるまで待って』と出る");
  await P.waitForSelector(".fake-ts:text('確認済み')"); await P.waitForTimeout(100);
  await P.fill("input[name=password]", "password1"); await P.click("button[type=submit]"); await P.waitForSelector(".home-title");
  ok(/^tok-/.test(await P.evaluate(() => window.__lastCaptcha || "")), "確認が済んだら、札を付けてログインできる");
  await P.evaluate(() => Cloud.signOut && 0); await P.evaluate(() => localStorage.removeItem("sb-mock")); 
  await P.goto(U); await P.evaluate(() => { const d = JSON.parse(localStorage.getItem("__mockdb") || "{}"); localStorage.clear(); localStorage.setItem("__mockdb", JSON.stringify(d)); }); await P.goto(U); await P.waitForSelector("#auth-form");
  await P.click('[data-auth-go="signup"]'); await P.waitForSelector("#auth-cap .fake-ts:text('確認済み')");
  await P.fill("input[name=nick]", "テスト"); await P.fill("input[name=email]", "cap@example.com"); await P.fill("input[name=password]", "password9");
  await P.click("button[type=submit]"); await P.waitForTimeout(500);
  ok(/^tok-/.test(await P.evaluate(() => window.__lastCaptcha || "")) && (await P.evaluate(() => (window.__lastSignUp || {}).email)) === "cap@example.com", "新規登録にも札が付く");
  await P.goto(U); await P.waitForSelector("#auth-form");
  if (await P.$('[data-auth-go="reset"]')) { await P.click('[data-auth-go="reset"]'); await P.waitForSelector("#auth-cap .fake-ts:text('確認済み')");
    await P.fill("input[name=email]", "t@example.com"); await P.evaluate(() => (window.__lastCaptcha = "")); await P.click("button[type=submit]"); await P.waitForTimeout(300);
    ok(/^tok-/.test(await P.evaluate(() => window.__lastCaptcha || "")), "パスワードの再設定にも札が付く"); }
  await P.screenshot({ path: "captcha.png" });
  ok(errs.length === 0, "画面のエラーなし " + errs.join(" / "));
  console.log(ng ? `NG ${ng}件` : "全部OK"); await br.close(); srv.close();
})().catch((e) => { console.log("NG 例外 " + e.message); process.exit(1); });
