// 「続きから」の試合のカードは、横に3つまで(広い画面でも4つ以上に並べない)
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const D = __dirname; let ng = 0;
const srv = http.createServer((q, r) => { const f = path.join(D, "site", q.url.split("?")[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": f.endsWith(".js") ? "text/javascript" : "text/html; charset=utf-8" }); r.end(d); }); }).listen(8783);
(async () => { const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  for (const W of [1900, 1280, 900, 390]) { const P = await (await br.newContext({ viewport: { width: W, height: 900 } })).newPage();
    await P.goto("http://localhost:8783/clear/cloud.html"); await P.evaluate(() => localStorage.clear()); await P.goto("http://localhost:8783/clear/cloud.html");
    await P.click("[data-auth-guest]"); await P.waitForSelector(".guest-bar");
    for (let i = 0; i < 4; i++) { await P.evaluate(() => { App.A.sample({ dataset: { type: "practice" } }); }); await P.waitForTimeout(200); await P.evaluate(() => App.A.home()); }
    await P.waitForTimeout(300);
    const n = await P.evaluate(() => getComputedStyle(document.querySelector(".event-grid")).gridTemplateColumns.split(" ").length); const want = W >= 900 ? 3 : 1; if (n !== want) ng++; console.log((n === want ? "OK  " : "NG  ") + `続きから: 幅${W}で横に${n}つ(${want}つのはず・4つ以上にしない)`);
  }
  console.log(ng ? "NG " + ng + "件" : "全部OK");
  await br.close(); srv.close(); })();
