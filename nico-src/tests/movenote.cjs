// アドレスの引っ越しのお知らせ: ログインせずに作った試合がある人にだけ出る
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const srv = http.createServer((q, r) => { const f = path.join(__dirname, "site", q.url.split("?")[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": f.endsWith(".js") ? "text/javascript" : "text/html" }); r.end(d); }); }).listen(8811);
const U = "http://localhost:8811/clear/cloud.html";
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const P = await (await br.newContext({ viewport: { width: 1200, height: 900 } })).newPage(); const errs = []; P.on("pageerror", (e) => errs.push(e.message));
  await P.goto(U); await P.evaluate(() => localStorage.clear()); await P.goto(U); await P.waitForSelector("#auth-form");
  await P.click("[data-auth-guest]");
  await P.waitForSelector(".make-grid", { timeout: 8000 }).catch(() => {});
  const guest = await P.evaluate(() => !!(window.Cloud && window.Cloud.guest));
  ok(guest, "ログインせずに使う");
  await P.evaluate(() => { App.forceOldSite = true; App.render(); });
  ok(!(await P.$(".move-note")), "試合がないときは、お知らせは出ない");
  await P.evaluate(() => { App.newEvent("practice", "うちの練習"); App.A.home && App.A.home(); App.render(); });
  await P.waitForTimeout(300);
  const t = await P.evaluate(() => (document.querySelector(".move-note") || {}).innerText || "");
  ok(/アドレスが変わります/.test(t) && /1件/.test(t) && /アカウントに取り込む/.test(t), "ログインせずに作った試合があると、引っ越しのお知らせが出る");
  ok(!(await P.$('.move-note [data-action="move-out"]')), "新しいアドレスが決まるまでは「新しいアドレスへ移す」は出ない");
  await P.evaluate(() => { App.MOVE.to = "https://example.com/nico/"; App.MOVE.date = "12月20日"; App.render(); });
  ok(await P.isVisible('.move-note [data-action="move-out"]') && /12月20日に/.test(await P.textContent(".move-note")), "新しいアドレスと日にちを入れると、日にちと「新しいアドレスへ移す」が出る");
  ok(!errs.length, "エラーなし " + errs.join(" / "));
  await br.close(); srv.close(); console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
})();
