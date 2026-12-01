const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const srv = http.createServer((q, r) => { const f = path.join(__dirname, "site", q.url.split("?")[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": f.endsWith(".js") ? "text/javascript" : "text/html" }); r.end(d); }); }).listen(8779);
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const ok = (c, m) => console.log((c ? "OK  " : "NG  ") + m);
  for (const W of [1200, 390]) {
    const p = await (await br.newContext({ viewport: { width: W, height: 420 } })).newPage(); const errs = [];
    p.on("pageerror", (e) => errs.push(e.message));
    await p.goto("http://localhost:8779/clear/cloud.html"); await p.waitForSelector("#auth-form");
    await p.click("[data-auth-guest]"); await p.waitForSelector(".home-title");
    ok((await p.textContent(".nav .acct")).includes("ログインしていません"), `${W} 未ログインが上に出る`);
    // 入口が消えていないか(前に2回、ボタンが見えなくなった): 試合コードで参加・選手用コード(QR)
    ok(!!(await p.$('[data-action="join-code"]')), `${W} 未ログイン: はじめの画面に「試合コードで参加」`);
    await p.evaluate(() => App.A.sample({ dataset: { type: "practice" } })); await p.waitForSelector('[data-action="tab"]');
    ok(!!(await p.$('[data-action="share-open"]')), `${W} 未ログイン: 練習試合に「選手用コード(QR)」`);
    ok(!!(await p.$('[data-action="coach-open"]')), `${W} 未ログイン: 練習試合に「コーチ用コード」`);
    await p.click('[data-action="home"]'); await p.waitForSelector(".home-title");
    await p.screenshot({ path: `/tmp/acct-off-${W}.png` });
    await p.click(".nav .acct"); await p.waitForSelector("#auth-form");
    await p.fill("input[name=email]", "t@example.com"); await p.fill("input[name=password]", "password1"); await p.click("button[type=submit]");
    await p.waitForSelector(".nav .acct-on");
    ok((await p.textContent(".nav .acct")).includes("t@example.com"), `${W} ログイン中とメールが上に出る`);
    ok(!!(await p.$('[data-action="join-code"]')), `${W} ログイン中: はじめの画面に「試合コードで参加」`);
    await p.click(".nav .acct-on"); await p.waitForSelector(".acct-pop");
    await p.screenshot({ path: `/tmp/acct-on-${W}.png` });
    console.log(errs.length ? "ERR " + errs.join(" | ") : "エラーなし");
  }
  await br.close(); srv.close();
})();
