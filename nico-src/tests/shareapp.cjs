// ヘッダーの紹介(拡散)ボタン: スマホは「共有」の画面、ない環境ではアドレスをコピー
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
    ok(await p.isVisible('.nav-right [data-action="app-share"]'), `${W}: ヘッダーに紹介(共有)ボタン`);
    if (W === 390) await p.locator(".topbar, header").first().screenshot({ path: "/tmp/hdr.png" }).catch(() => {});
    await p.click('[data-action="app-share"]'); await p.waitForTimeout(200);
    ok((await p.evaluate(() => navigator.clipboard.readText())) === "https://nico-system.com/", `${W}: 共有の画面がないときは、アドレスをコピー`);
    // 共有の画面があるとき(スマホ)
    const shared = await p.evaluate(async () => { let got = null; navigator.share = async (d) => { got = d; }; await App.A["app-share"](); return got; });
    ok(shared && shared.url === "https://nico-system.com/" && !shared.text, `${W}: スマホは共有の画面に、アドレスだけを渡す`);
    ok(!(await p.$(".share-app")), `${W}: はじめの画面の大きな紹介の欄はない`);
    ok(!errs.length, `${W}: エラーなし`);
  }
  await br.close(); srv.close();
  console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
})();
