// 大会: 選手用コード(見るだけ)をサーバー(偽)経由で開く + 顧問・コーチの連絡が大会全体で1つ
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const srv = http.createServer((q, r) => { const f = path.join(__dirname, "site", q.url.split("?")[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": f.endsWith(".js") ? "text/javascript" : "text/html; charset=utf-8" }); r.end(d); }); }).listen(8779);
const U = "http://localhost:8779/clear/cloud.html";
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 } });
  const errs = [];
  const T = await ctx.newPage(); T.on("pageerror", (e) => errs.push(e.message));
  await T.goto(U); await T.waitForSelector("#auth-form");
  await T.fill("input[name=email]", "t@example.com"); await T.fill("input[name=password]", "password1"); await T.click("button[type=submit]");
  await T.waitForSelector(".make-grid");
  await T.click('[data-action="sample-taikai"]'); await T.waitForSelector('[data-action="tk-share"]');
  await T.waitForTimeout(1500); // 保存を待つ
  await T.click('[data-action="tk-share"]'); await T.waitForSelector('[data-action="share-new"]');
  ok((await T.textContent(".modal")).includes("点数は入れられません"), "先生: 見るだけの説明");
  await T.click('[data-action="share-new"]'); await T.waitForSelector(".share-code");
  const code = (await T.textContent(".share-code")).replace(/\D/g, "");
  ok(/^\d{8}$/.test(code), "先生: 大会の選手用コード " + code);
  await T.click('[data-action="share-close"]');
  const S = await ctx.newPage(); S.on("pageerror", (e) => errs.push(e.message));
  await S.goto(U + "?code=" + code); await S.waitForSelector(".tks", { timeout: 8000 }).catch(() => {});
  ok(!!(await S.$(".tks")), "選手: コードで大会のページが開く");
  ok((await S.$$(".tks-row")).length >= 16, "選手: 試合が並ぶ");
  ok(!(await S.$(".sh-court, [data-sh='edit'], .pmatch")), "選手: 点数を入れる所はない");
  // 連絡: もう1人の先生を大会の顧問・コーチにする(偽サーバーに直接)
  await T.evaluate(() => { const sh = Object.values(App.events()).find((e) => e.tkShell); window.__mockdb.users["c@example.com"] = window.__mockdb.users["c@example.com"] || { id: "u-coach2", pw: "password1" }; window.__mockdb.event_coaches.push({ owner: window.Cloud.user.id, event_id: sh.id, coach: "u-coach2" }); });
  await T.evaluate(() => localStorage.setItem("__mockdb", JSON.stringify(window.__mockdb))); await T.reload(); await T.waitForSelector(".make-grid");
  await T.click('[data-action="open-taikai"]'); await T.waitForTimeout(1500);
  await T.evaluate(() => App.render()); await T.waitForTimeout(800);
  ok(!!(await T.$('[data-action="chat-open"]')), "先生: 大会の画面に連絡ボタン");
  await T.click('[data-action="chat-open"]'); await T.waitForSelector(".chat-panel");
  const quick = await T.$$eval('[data-action="chat-quick"]', (b) => b.map((x) => x.textContent));
  ok(quick.includes("コートが空きました"), "先生: 大会向けの定型文 " + quick.join("/"));
  if (await T.$("#chat-nick")) { await T.fill("#chat-nick", "山田"); await T.click('form[data-form="chat-nick"] button'); await T.waitForTimeout(400); }
  await T.click('[data-action="chat-quick"] >> nth=0'); await T.waitForTimeout(800);
  ok((await T.textContent(".chat-msgs")).includes("コートが空きました"), "先生: 連絡を送れた");
  await T.click('[data-action="chat-close"]');
  // 種目の画面からも同じ連絡
  await T.click(".tk-row .tk-open >> nth=0"); await T.waitForTimeout(800);
  await T.click('[data-action="chat-open"]'); await T.waitForSelector(".chat-panel"); await T.waitForTimeout(500);
  ok((await T.textContent(".chat-msgs")).includes("コートが空きました"), "先生: 種目の画面でも同じ連絡が見える");
  ok(!errs.length, "エラーなし " + errs.join(" / "));
  await br.close(); srv.close(); console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
})();
