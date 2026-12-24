// 課金(Stripe): ふだんは出さない / ?billing=1 で出す / 申し込み → Stripe の画面へ / 会員は「お支払い・解約の管理」/ 戻ってきたとき
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const srv = http.createServer((q, r) => { const f = path.join(__dirname, "site", q.url.split("?")[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": f.endsWith(".js") ? "text/javascript" : "text/html; charset=utf-8" }); r.end(d); }); }).listen(8783);
const U = "http://localhost:8783/clear/cloud.html";
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const P = await (await br.newContext({ viewport: { width: 1280, height: 860 } })).newPage(); const errs = []; P.on("pageerror", (e) => errs.push(e.message));
  const went = [];
  await P.route(/https:\/\/(checkout|billing)\.stripe\.com\/.*/, (r) => { went.push(r.request().url()); r.fulfill({ status: 200, contentType: "text/html", body: "<p>stripe</p>" }); });
  const login = async (q = "") => { await P.goto(U + q); await P.waitForSelector("#auth-form, .home-title");
    if (await P.$("#auth-form")) { await P.fill("input[name=email]", "t@example.com"); await P.fill("input[name=password]", "password1"); await P.click("button[type=submit]"); }
    await P.waitForSelector(".home-title"); await P.waitForTimeout(300); };
  const menu = async () => { await P.click('[data-action="acct-menu"]'); await P.waitForSelector(".acct-pop"); return P.textContent(".acct-pop"); };
  await P.goto(U); await P.evaluate(() => localStorage.clear());
  await login();
  ok(!(await menu()).includes("有料会員"), "ふだん(公開中)は、申し込みの画面を出さない");
  await login("?billing=1");
  let t = await menu();
  ok(t.includes("無料で使っています") && t.includes("有料会員になる(月500円)"), "?billing=1 で開くと、申し込みのボタンが出る");
  await P.click('[data-action="bill-start"]'); await P.waitForTimeout(600);
  ok(went.length === 1 && /checkout\.stripe\.com/.test(went[0]), "『有料会員になる』→ Stripe の支払い画面へ " + went[0]);
  // 支払いのあと(Webhook で会員になった)
  await P.goto(U); await P.evaluate(() => { const d = JSON.parse(localStorage.getItem("__mockdb")); const id = Object.keys(d.profiles).find((k) => d.profiles[k].stripe_customer_id); Object.assign(d.profiles[id], { is_subscribed: true, subscription_status: "active", current_period_end: "2027-01-04T00:00:00Z" }); localStorage.setItem("__mockdb", JSON.stringify(d)); });
  await login("?billing=done&billing=1"); await P.waitForTimeout(2500);
  ok(!/billing=done/.test(P.url()), "戻ってきたら、URL の ?billing=done は消す");
  t = await menu();
  ok(t.includes("有料会員です") && t.includes("次の更新日") && t.includes("お支払い・解約の管理") && !t.includes("有料会員になる"), "会員は『有料会員です』『お支払い・解約の管理』");
  await P.click('.acct-pop [data-action="bill-portal"]'); await P.waitForTimeout(600);
  ok(/billing\.stripe\.com/.test(went[went.length - 1] || ""), "『お支払い・解約の管理』→ Stripe のポータル(解約・カード変更)へ");
  // 解約の予約中
  await P.goto(U); await P.evaluate(() => { const d = JSON.parse(localStorage.getItem("__mockdb")); const id = Object.keys(d.profiles).find((k) => d.profiles[k].stripe_customer_id); d.profiles[id].subscription_status = "active:canceling"; localStorage.setItem("__mockdb", JSON.stringify(d)); });
  await login("?billing=1"); t = await menu();
  ok(t.includes("解約済み") && t.includes("まで使えます"), "解約したあとは『解約済み(◯まで使えます)』");
  // 会員の状態は画面から書き換えられない(本物は RLS: profiles は読むだけ)
  const rls = fs.readFileSync(path.join(__dirname, "..", "supabase", "schema.sql"), "utf8");
  ok(/create policy "profiles read own" on public\.profiles\s+for select/.test(rls) && !/on public\.profiles\s+for (update|insert|all)/.test(rls), "profiles は本人も読むだけ(会員の状態を自分で書き換えられない)");
  const wh = fs.readFileSync(path.join(__dirname, "..", "supabase", "functions", "stripe-webhook", "index.ts"), "utf8");
  ok(/constructEventAsync/.test(wh) && /bad signature/.test(wh), "Webhook は署名を確かめてから受け付ける");
  ok(errs.length === 0, "画面のエラーなし " + errs.join(" / "));
  console.log(ng ? `NG ${ng}件` : "全部OK"); await br.close(); srv.close();
})().catch((e) => { console.log("NG 例外 " + e.message); process.exit(1); });
