// はじめの画面の「ほかの先生に紹介する」(アドレス・紹介文のコピー、LINE・メール)
const pw = require(process.env.PLAYWRIGHT);
const http = require("http"), fs = require("fs"), path = require("path");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
const srv = http.createServer((q, r) => { const f = path.join(__dirname, "site", q.url.split("?")[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": f.endsWith(".js") ? "text/javascript" : "text/html" }); r.end(d); }); }).listen(8789);
(async () => {
  const br = await pw.chromium.launch({ executablePath: process.env.CHROME });
  for (const W of [390, 1280]) {
    const c = await br.newContext({ viewport: { width: W, height: 900 } }); await c.grantPermissions(["clipboard-read", "clipboard-write"], { origin: "http://localhost:8789" });
    const p = await c.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
    await p.goto("http://localhost:8789/clear/plain.html"); await p.waitForTimeout(3000);
    const el = await p.$(".share-app"); await el.scrollIntoViewIfNeeded(); ok(await el.isVisible(), `${W}: はじめの画面に「ほかの先生に紹介する」`);
    await p.click('[data-action="app-copy"][data-k="url"]'); await p.waitForTimeout(200);
    const u = await p.evaluate(() => navigator.clipboard.readText());
    await p.click('[data-action="app-copy"][data-k="pitch"]'); await p.waitForTimeout(200);
    const t = await p.evaluate(() => navigator.clipboard.readText());
    const line = await p.getAttribute(".share-line", "href");
    ok(u === "https://nico-system.com/", `${W}: 「アドレスをコピー」でアドレスだけ`);
    ok(t.includes("にこシステム") && t.endsWith("https://nico-system.com/"), `${W}: 「紹介文をコピー」で紹介文とアドレス`);
    ok(/^https:\/\/line\.me\/R\/share\?text=/.test(line) && decodeURIComponent(line).includes("https://nico-system.com/"), `${W}: LINEで送るのリンク`);
    ok(!errs.length, `${W}: エラーなし`);
  }
  await br.close(); srv.close();
  console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
})();
