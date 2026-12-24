// 請求書払い・領収書と請求書: ?billing=1 で出る / 宛名なしでは作れない / 作ると請求書のリンク / 一覧 / Stripe 以外のリンクは出さない / 領収書の印刷
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const srv = http.createServer((q, r) => { const f = path.join(__dirname, "site", q.url.split("?")[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": f.endsWith(".js") ? "text/javascript" : "text/html; charset=utf-8" }); r.end(d); }); }).listen(8784);
const U = "http://localhost:8784/clear/cloud.html";
const W = Number(process.argv[2]) || 1280;
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const P = await (await br.newContext({ viewport: { width: W, height: 860 } })).newPage(); const errs = []; P.on("pageerror", (e) => errs.push(e.message));
  await P.addInitScript(() => { window.__printed = 0; window.print = () => { window.__printed++; window.__printHTML = document.getElementById("print-area").innerHTML; }; });
  const login = async (q = "") => { await P.goto(U + q); await P.waitForSelector("#auth-form, .home-title");
    if (await P.$("#auth-form")) { await P.fill("input[name=email]", "t@example.com"); await P.fill("input[name=password]", "password1"); await P.click("button[type=submit]"); }
    await P.waitForSelector(".home-title"); await P.waitForTimeout(300); };
  const menu = async () => { await P.click('[data-action="acct-menu"]'); await P.waitForSelector(".acct-pop"); return P.textContent(".acct-pop"); };
  await P.goto(U); await P.evaluate(() => localStorage.clear());
  await login();
  ok(!(await menu()).includes("学校の経費で払う"), "ふだん(公開中)は、請求書払いのボタンを出さない");
  await login("?billing=1");
  let t = await menu();
  ok(t.includes("学校の経費で払う(請求書・銀行振込)") && !t.includes("領収書・請求書"), "?billing=1: 請求書払いのボタンが出る(まだ一覧は出さない)");
  await P.click('[data-action="bill-inv"]'); await P.waitForSelector('form[data-form="bill-inv"]');
  const conf = await P.textContent('form[data-form="bill-inv"]');
  ok(/月500円\(税込\)/.test(conf) && conf.includes("解約") && conf.includes("30日後") && conf.includes("適格請求書発行事業者ではない"), "最終確認: 金額・期限・解約の方法・登録番号なしを出す");
  ok((await P.inputValue('form[data-form="bill-inv"] input[name=email]')) === "t@example.com", "送り先メールは、ログインのアドレスが最初から入っている");
  await P.fill("#inv-name", ""); await P.evaluate(() => document.getElementById("inv-name").removeAttribute("required"));
  await P.click('form[data-form="bill-inv"] button[type=submit]'); await P.waitForTimeout(300);
  ok(!(await P.evaluate(() => (JSON.parse(localStorage.getItem("__mockdb")).invCalls || []).length)), "宛名が空なら、作らない");
  await P.fill("#inv-name", "西高等学校 バドミントン部");
  await P.click('form[data-form="bill-inv"] button[type=submit]'); await P.waitForSelector(".bill-modal a");
  const calls = await P.evaluate(() => JSON.parse(localStorage.getItem("__mockdb")).invCalls);
  ok(calls.length === 1 && calls[0].action === "start" && calls[0].name === "西高等学校 バドミントン部" && calls[0].email === "t@example.com", "申し込み: 宛名と送り先を送る");
  const links = await P.$$eval(".bill-modal a", (a) => a.map((x) => [x.textContent, x.href, x.target]));
  ok(links.length === 2 && links[0][1].startsWith("https://pay.stripe.com/") && links[1][1].startsWith("https://invoice.stripe.com/") && links.every((l) => l[2] === "_blank"), "作ったあと: 請求書PDF と 振込先のページ を別のタブで開ける");
  await P.click('[data-action="bill-inv-close"]'); await P.waitForTimeout(200);
  t = await menu();
  ok(t.includes("領収書・請求書"), "申し込んだあとは、メニューに『領収書・請求書』");
  await P.click('[data-action="bill-docs"]'); await P.waitForSelector(".bill-item");
  const items = await P.$$eval(".bill-item", (l) => l.map((x) => x.textContent));
  ok(items.length === 2 && items[0].includes("お支払い待ち") && items[0].includes("期限") && items[1].includes("支払い済み"), "一覧: お支払い待ち(期限)・支払い済み");
  ok(items[0].includes("¥1,000") && items[1].includes("2027年1月4日〜2027年2月3日分"), "金額と利用期間(終わりは更新日の前の日)");
  const hrefs = await P.$$eval(".bill-modal a", (a) => a.map((x) => x.getAttribute("href")));
  ok(hrefs.length === 2 && hrefs.every((h) => /^https:\/\/[a-z.]*stripe\.com\//.test(h)), "Stripe 以外のリンク(javascript: やほかのサイト)は出さない");
  ok((await P.$$('.bill-item [data-action="bill-rcpt"]')).length === 1, "領収書は支払い済みのものだけ");
  ok((await P.inputValue("#docs-name")) === "西高等学校 バドミントン部", "宛名は申し込みのときのものが入っている");
  await P.fill("#docs-name", "東中学校 バドミントン部"); await P.click('form[data-form="bill-name"] button[type=submit]'); await P.waitForTimeout(300);
  ok(await P.evaluate(() => { const c = JSON.parse(localStorage.getItem("__mockdb")).invCalls; const l = c[c.length - 1]; return l.action === "name" && l.name === "東中学校 バドミントン部"; }), "宛名を保存できる");
  await P.click('[data-action="bill-rcpt"]'); await P.waitForTimeout(200);
  const pr = await P.evaluate(() => window.__printHTML || "");
  ok(pr.includes("領収書") && pr.includes("東中学校 バドミントン部") && pr.includes("¥1,000-") && pr.includes("にこシステム利用料") && pr.includes("銀行振込") && pr.includes("にこシステム運営") && pr.includes("登録番号はありません"), "領収書: 宛名・金額・但し書き・支払い方法・発行者・登録番号なし");
  // 宛名に HTML を入れても動かない
  await P.fill("#docs-name", '<img src=x onerror="window.__x=1">'); await P.click('[data-action="bill-rcpt"]'); await P.waitForTimeout(200);
  ok(!(await P.evaluate(() => window.__x)) && (await P.evaluate(() => window.__printHTML)).includes("&lt;img"), "宛名に HTML を入れても、文字として出る");
  await P.click('[data-action="bill-docs-close"]');
  // もう会員なら請求書払いのボタンは出ない
  await P.evaluate(() => { const d = JSON.parse(localStorage.getItem("__mockdb")); const id = Object.keys(d.profiles).find((k) => d.profiles[k].stripe_customer_id); Object.assign(d.profiles[id], { is_subscribed: true, subscription_status: "active" }); localStorage.setItem("__mockdb", JSON.stringify(d)); });
  await login("?billing=1"); t = await menu();
  ok(!t.includes("学校の経費で払う") && t.includes("領収書・請求書") && t.includes("お支払い・解約の管理"), "会員: 請求書払いのボタンは出さず、『領収書・請求書』と『お支払い・解約の管理』");
  if (W < 500) { const ov = await P.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1); ok(!ov, "スマホ幅で横にはみ出さない"); }
  ok(errs.length === 0, "画面のエラーなし " + errs.join(" / "));
  console.log(ng ? `NG ${ng}件` : "全部OK"); await br.close(); srv.close();
})().catch((e) => { console.log("NG 例外 " + e.message); process.exit(1); });
