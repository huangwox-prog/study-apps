// 画面のエラーを自動で知らせる: 起きたら送る / 同じものは1回 / 1回開くあいだに3件まで / 拡張機能・電波のものは送らない / SQL の決まり
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const srv = http.createServer((q, r) => { const f = path.join(__dirname, "site", q.url.split("?")[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": f.endsWith(".js") ? "text/javascript" : "text/html; charset=utf-8" }); r.end(d); }); }).listen(8792);
const U = "http://localhost:8792/clear/cloud.html";
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const P = await (await br.newContext({ viewport: { width: 1280, height: 860 } })).newPage();
  await P.goto(U); await P.evaluate(() => localStorage.clear());
  await P.goto(U); await P.waitForSelector("#auth-form, .home-title");
  if (await P.$("#auth-form")) { await P.fill("input[name=email]", "t@example.com"); await P.fill("input[name=password]", "password1"); await P.click("button[type=submit]"); }
  await P.waitForSelector(".home-title"); await P.waitForTimeout(300);
  const errs = () => P.evaluate(() => (JSON.parse(localStorage.getItem("__mockdb")).reports || []).filter((r) => r.kind === "error"));
  const boom = (m) => P.evaluate((m) => setTimeout(() => { throw new Error(m); }, 0), m);
  await boom("テストのエラーA"); await P.waitForTimeout(400);
  let e = await errs();
  ok(e.length === 1 && /テストのエラーA/.test(e[0].body) && /画面: home/.test(e[0].body) && e[0].user_id === "u-1", "画面でエラーが起きると、中身・場所・だれかを送る");
  await boom("テストのエラーA"); await P.waitForTimeout(300);
  ok((await errs()).length === 1, "同じエラーは2回送らない");
  await P.evaluate(() => { Promise.reject(new TypeError("Failed to fetch")); });
  await P.evaluate(() => { const ev = new ErrorEvent("error", { message: "x is not defined", filename: "chrome-extension://abc/content.js" }); window.dispatchEvent(ev); });
  await P.evaluate(() => { Promise.reject({ code: "PGRST301", message: "JWT expired" }); });
  await P.waitForTimeout(400);
  ok((await errs()).length === 1, "電波・拡張機能・サーバーの返事のエラーは送らない");
  await P.evaluate(() => { Promise.reject(new Error("テストのエラーB")); }); await boom("テストのエラーC"); await boom("テストのエラーD"); await P.waitForTimeout(500);
  e = await errs();
  ok(e.length === 3 && e.some((x) => /テストのエラーB/.test(x.body)), "Promise のエラーも送る・1回開くあいだに3件まで");
  const sql = fs.readFileSync(path.join(__dirname, "..", "supabase", "error-report.sql"), "utf8");
  ok(/interval '1 day'/.test(sql) && />= 20 then return/.test(sql) && /kind <> 'error'/.test(sql), "サーバー側も同じ中身は1日1回・1時間20件まで、人の報告の数には入れない");
  const nf = fs.readFileSync(path.join(__dirname, "..", "supabase", "functions", "report-notify", "index.ts"), "utf8");
  ok(/画面でエラーが起きました/.test(nf), "メールの件名でエラーと分かる");
  await br.close(); srv.close(); console.log(ng ? `NG ${ng}` : "ALL OK"); process.exit(ng ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
