// 有料化前のデータ: 有料化の日が空のあいだは何もしない / 日を入れると前の試合を折りたたむ / 開ける / 上の一覧に戻せる(保存される)
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const srv = http.createServer((q, r) => { const f = path.join(__dirname, "site", q.url.split("?")[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": f.endsWith(".js") ? "text/javascript" : "text/html; charset=utf-8" }); r.end(d); }); }).listen(8793);
const U = "http://localhost:8793/clear/cloud.html";
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const P = await (await br.newContext({ viewport: { width: 1280, height: 860 } })).newPage(); const errs = []; P.on("pageerror", (e) => errs.push(e.message));
  await P.goto(U); await P.evaluate(() => localStorage.clear());
  await P.goto(U); await P.waitForSelector("#auth-form, .home-title");
  if (await P.$("#auth-form")) { await P.fill("input[name=email]", "t@example.com"); await P.fill("input[name=password]", "password1"); await P.click("button[type=submit]"); }
  await P.waitForSelector(".home-title"); await P.waitForTimeout(300);
  const make = async (n) => { await P.evaluate(() => App.A["pick-mode"]({ dataset: { mode: "league" } })); await P.fill("input[name=name]", n); await P.click('form[data-form="create"] button[type=submit]'); await P.waitForTimeout(300); await P.click('[data-action="home"]').catch(() => {}); await P.waitForTimeout(300); };
  await make("昔の試合1"); await make("昔の試合2"); await make("新しい試合");
  await P.waitForTimeout(1200);
  // 2つを「有料化の前」にする(日付と最後に使った日を昔に)
  await P.evaluate(() => { Object.values(App.events()).forEach((x) => { if (/昔/.test(x.name)) { x.date = "2026-10-01"; x.updatedAt = Date.parse("2026-10-01"); } }); App.render(); });
  ok(!(await P.$(".legacy")), "有料化の日が空のあいだは、折りたたまない(今まで通り)");
  await P.evaluate(() => { App.LAUNCH = "2026-12-01"; App.render(); });
  ok(await P.$(".legacy"), "有料化の日を入れると「有料化前のデータ」が出る");
  ok(/2件/.test(await P.textContent(".legacy summary")), "前の試合が2件まとまる");
  const top = await P.$$eval(".event-grid", (g) => g.map((x) => x.closest(".legacy") ? "" : x.textContent).join(""));
  ok(/新しい試合/.test(top) && !/昔の試合/.test(top), "上の一覧には新しい試合だけ");
  ok(!(await P.isVisible('.legacy [data-action="legacy-in-all"]')), "はじめは閉じている");
  await P.click(".legacy summary");
  ok(await P.isVisible('.legacy [data-action="legacy-in-all"]') && /昔の試合1/.test(await P.textContent(".legacy")), "開くと中が見える");
  const id = await P.getAttribute('.legacy [data-action="legacy-in"]', "data-id");
  await P.click('.legacy [data-action="legacy-in"]'); await P.waitForTimeout(1500);
  ok(/1件/.test(await P.textContent(".legacy summary")), "「上の一覧に戻す」で1件戻る");
  ok(await P.evaluate((id) => JSON.parse(localStorage.getItem("__mockdb")).events.some((r) => r.id === id && r.data.legacyIn), id), "戻したことはアカウントに保存される");
  await P.click('.legacy [data-action="legacy-in-all"]'); await P.waitForTimeout(500);
  ok(!(await P.$(".legacy")), "「全部を上の一覧に戻す」で折りたたみがなくなる");
  ok(!errs.length, "画面のエラーなし " + errs.join(" / "));
  await br.close(); srv.close(); console.log(ng ? `NG ${ng}` : "ALL OK"); process.exit(ng ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
