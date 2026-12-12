// 運営からのお知らせ(ベル): 一覧に「運営からのお知らせ」と1行目、押すと全文
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const srv = http.createServer((q, r) => { const f = path.join(__dirname, "site", q.url.split("?")[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": f.endsWith(".js") ? "text/javascript" : "text/html" }); r.end(d); }); }).listen(8783);
const U = "http://localhost:8783/clear/cloud.html";
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const P = await (await br.newContext({ viewport: { width: 1280, height: 900 } })).newPage(); const errs = []; P.on("pageerror", (e) => errs.push(e.message));
  await P.goto(U); await P.evaluate(() => { localStorage.clear(); localStorage.setItem("__mockdb", JSON.stringify({ events: [], backups: [], roster: [], users: { "t@example.com": { id: "u-1", pw: "password1" } }, profiles: { "u-1": { nickname: "てすと" } }, notices: [{ id: 1, user_id: "u-1", kind: "admin", body: "不具合のご報告ありがとうございました\n直しました。\nちょっとでも使いづらかったら教えてください！", at: new Date().toISOString(), read: false }] })); });
  await P.goto(U); await P.waitForSelector("#auth-form");
  await P.fill("input[name=email]", "t@example.com"); await P.fill("input[name=password]", "password1"); await P.click("button[type=submit]");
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
  await br.close(); srv.close(); console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
})();
