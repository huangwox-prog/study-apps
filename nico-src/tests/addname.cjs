const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  for (const W of [1200, 390]) {
  const p = await br.newPage({ viewport: { width: W, height: 900 } }); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto("file:///home/claude/study-apps/nico-src/tests/site/clear/plain.html"); await p.waitForTimeout(400);
  await p.evaluate(() => App.A.sample({ dataset: { type: "practice" } })); await p.waitForSelector('[data-action="tab"]');
  await p.evaluate(() => { App.ui.tab = "players"; App.render(); });
  await p.waitForSelector("#new-name");
  await p.fill("#new-name", "山田 太郎"); await p.fill('input[name="school"]', "北高");
  await p.click('.add-form [data-action="new-level"][data-lv="4"]'); await p.waitForTimeout(300);
  const st = await p.evaluate(() => ({ n: document.querySelector("#new-name").value, s: document.querySelector('.add-form input[name="school"]').value, lv: App.ui.newLevel }));
  console.log((st.n === "山田 太郎" && st.s === "北高" && st.lv === 4 ? "OK  " : "NG  ") + W + " 名前を入れてからランクを押しても消えない " + JSON.stringify(st));
  // スマホ: 名前欄にフォーカスがあるまま(キーボードが出ている状態で)ランクをタップ
  await p.fill("#new-name", "佐藤 花子"); await p.focus("#new-name");
  await p.tap?.('.add-form [data-action="new-level"][data-lv="2"]').catch(() => p.click('.add-form [data-action="new-level"][data-lv="2"]'));
  await p.waitForTimeout(300);
  const st2 = await p.evaluate(() => ({ n: document.querySelector("#new-name").value, lv: App.ui.newLevel }));
  console.log((st2.n === "佐藤 花子" && st2.lv === 2 ? "OK  " : "NG  ") + W + " フォーカスがあるままランクを押しても消えない " + JSON.stringify(st2));
  console.log(errs.length ? "ERR " + errs.join(" | ") : "エラーなし"); }
  // マイ選手の登録(ログインして開く)
  const http = require("http"), fs = require("fs"), path = require("path");
  const srv = http.createServer((q, r) => { const f = path.join(__dirname, "site", q.url.split("?")[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": f.endsWith(".js") ? "text/javascript" : "text/html" }); r.end(d); }); }).listen(8783);
  const p = await br.newPage({ viewport: { width: 390, height: 900 } });
  await p.goto("http://localhost:8783/clear/cloud.html"); await p.waitForSelector("#auth-form");
  await p.fill("input[name=email]", "t@example.com"); await p.fill("input[name=password]", "password1"); await p.click("button[type=submit]");
  await p.waitForSelector('[data-action="roster-open"]'); await p.click('[data-action="roster-open"]'); await p.waitForSelector("#rs-name");
  await p.fill("#rs-name", "鈴木 一郎"); await p.fill('form[data-form="rs-add"] input[name="school"]', "南高").catch(() => {});
  await p.click('[data-action="rs-new-level"][data-lv="5"]'); await p.waitForTimeout(300);
  const st = await p.evaluate(() => ({ n: document.querySelector("#rs-name").value, s: (document.querySelector('form[data-form="rs-add"] input[name="school"]') || {}).value, lv: App.ui.rsLevel }));
  console.log((st.n === "鈴木 一郎" && st.lv === 5 ? "OK  " : "NG  ") + "マイ選手: 名前を入れてからランクを押しても消えない " + JSON.stringify(st));
  await br.close(); srv.close();
})();
