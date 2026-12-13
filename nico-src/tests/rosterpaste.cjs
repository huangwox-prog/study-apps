// マイ選手: 男女の欄・必須のしるし・Excelから貼り付けてまとめて登録(報告 #7①・#8)。試合の「選手を入れる」は学年・県・ブロックがいつも出る
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const srv = http.createServer((q, r) => { const f = path.join(__dirname, "site", q.url.split("?")[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": f.endsWith(".js") ? "text/javascript" : "text/html" }); r.end(d); }); }).listen(8797);
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const p = await br.newPage({ viewport: { width: 1200, height: 1000 } }); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  // 試合の「選手を入れる」
  await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(400);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
  await p.evaluate(() => App.A.sample({ dataset: { type: "practice" } })); await p.waitForSelector('[data-action="tab"]');
  await p.evaluate(() => { App.ui.tab = "players"; App.ui.detailMode = false; App.render(); });
  await p.waitForSelector("#new-name");
  ok(await p.isVisible('form[data-form="add-player"] select[name="grade"]') && await p.isVisible('form[data-form="add-player"] input[name="block"]'), "選手を入れる: 「詳しく」を押さなくても学年・県・ブロックが出る");
  const req = await p.evaluate(() => [...document.querySelectorAll('form[data-form="add-player"] .req')].map((x) => x.closest(".field").querySelector("span").textContent.replace("必須", "").trim()));
  ok(req.join(",") === "名前,学校・チーム,ランク", "選手を入れる: 名前・学校・チーム・ランクに「必須」 " + req.join(","));
  const n0 = await p.evaluate(() => App.ev().players.length);
  await p.fill("#new-name", "学校なし 太郎"); await p.evaluate(() => document.querySelector('form[data-form="add-player"]').requestSubmit()); await p.waitForTimeout(200);
  ok((await p.evaluate(() => App.ev().players.length)) === n0, "学校・チームが空だと登録しない");
  await p.fill('form[data-form="add-player"] input[name="school"]', "北高"); await p.selectOption('form[data-form="add-player"] select[name="grade"]', "5");
  await p.evaluate(() => document.querySelector('form[data-form="add-player"]').requestSubmit()); await p.waitForTimeout(200);
  const np = await p.evaluate(() => App.ev().players.at(-1));
  ok(np.name === "学校なし 太郎" && np.school === "北高" && np.grade === 5, "学校を入れれば登録でき、学年も入る");
  // マイ選手(ログイン)
  const U = "http://localhost:8797/clear/cloud.html";
  await p.goto(U); await p.evaluate(() => localStorage.clear()); await p.goto(U); await p.waitForSelector("#auth-form");
  await p.fill("input[name=email]", "t@example.com"); await p.fill("input[name=password]", "password1"); await p.click("button[type=submit]");
  await p.waitForSelector('[data-action="roster-open"]'); await p.click('[data-action="roster-open"]'); await p.waitForSelector("#rs-name");
  ok(await p.isVisible('form[data-form="rs-add"] select[name="gender"]'), "マイ選手: 「男女」の欄がある");
  await p.fill("#rs-name", "鈴木 一郎"); await p.fill('form[data-form="rs-add"] input[name="school"]', "南高"); await p.selectOption('form[data-form="rs-add"] select[name="gender"]', "m");
  await p.evaluate(() => document.querySelector('form[data-form="rs-add"]').requestSubmit()); await p.waitForTimeout(300);
  ok(await p.evaluate(() => document.body.innerText.includes("男子")), "男女を入れて登録すると、一覧に「男子」と出る");
  // 貼り付け
  await p.click('[data-action="rs-paste-open"]'); await p.waitForSelector("#rs-paste");
  const TXT = "名前\tふりがな\t学年\t性別\tランク\n山田 太郎\tやまだ たろう\t高2\t男\t4\n佐藤 花子\tさとう はなこ\t1年\t女\t3\n鈴木 一郎\tすずき いちろう\t高3\t男\t5";
  await p.fill("#rs-paste", TXT); await p.waitForTimeout(300);
  const prev = await p.textContent("#rs-paste-prev");
  ok(/3人/.test(prev) && /1人はもう登録/.test(prev) && /2人をまとめて登録/.test(prev), "貼り付けると読み取り結果が出る(すでにいる人はとばす) " + prev.slice(0, 60));
  await p.click('[data-action="rs-paste-go"]'); await p.waitForTimeout(400);
  const txt = await p.evaluate(() => document.body.innerText);
  ok(txt.includes("山田 太郎") && txt.includes("佐藤 花子") && /高2/.test(txt) && /女子/.test(txt), "まとめて登録できる(ふりがな・学年・男女も)");
  ok(!errs.length, "エラーなし " + errs.join(" / "));
  await br.close(); srv.close(); console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
})();
