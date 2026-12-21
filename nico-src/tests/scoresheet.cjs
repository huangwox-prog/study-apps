// 審判用紙(スコアシート)の印刷: にこ先生の見本と同じ並び。1試合 A4横 1枚。終わっていない・相手が決まっている試合だけ
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const { execSync } = require("child_process");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const p = await (await br.newContext({ viewport: { width: 1280, height: 1000 } })).newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(400);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
  await p.click('.make-card[data-mode="taikai"]'); await p.fill('form[data-form="taikai-create"] input[name=name]', "新人戦 地区予選"); await p.fill('form[data-form="taikai-create"] input[name=venue]', "市民体育館"); await p.click('form[data-form="taikai-create"] button[type=submit]'); await p.waitForTimeout(200); await p.click('[data-action="tk-add"]');
  await p.click('form[data-form="taikai-add"] label:has(input[value="doubles"])');
   await p.click('form[data-form="taikai-add"] button[type=submit]'); await p.waitForTimeout(200); await p.click(".tk-open"); await p.waitForTimeout(150);
  await p.evaluate(() => { const e = App.ev(); e.games = 3; for (let i = 0; i < 16; i++) e.players.push({ id: "s" + i, name: "山田" + "一二三四五六七八九十"[i % 10] + i, school: "学校" + (i % 4), level: 3 }); for (let i = 0; i < 8; i++) e.pairs.push({ id: "pr" + i, a: "s" + 2 * i, b: "s" + (2 * i + 1), level: 3 }); App.makeBracket(e); e.ct = { "b:r1-0": "3" }; App.ui.tab = "bracket"; App.render(); });
  await p.evaluate(() => { window.print = () => {}; });
  await p.click('[data-action="print-scoresheets"]'); await p.waitForTimeout(200);
  const info = await p.evaluate(() => { const a = document.getElementById("print-area"); return { n: a.querySelectorAll(".ss-page").length, txt: a.textContent }; });
  ok(info.n === 4, `ダブルス8組: 1回戦の4試合ぶん、4枚 (${info.n})`);
  ok(/新人戦 地区予選/.test(info.txt) && /男子ダブルス/.test(info.txt) && /第1試合/.test(info.txt) && /市民体育館/.test(info.txt) && /主審署名/.test(info.txt) && /コール時間/.test(info.txt) && /勝者署名/.test(info.txt), "大会名・種目・試合番号・会場・勝者署名・主審署名・コール時間が入る");
  ok(!/サービスジャッジ/.test(info.txt) && (info.txt.match(/勝者/g) || []).length === 4, "見本どおり: サービスジャッジ欄はなく、勝者の欄は勝者署名の1つだけ");
  ok(await p.evaluate(() => [...document.querySelectorAll("#print-area .ss-page:first-child .ss-game")].every((g) => g.querySelectorAll("table.ss-grid").length === 2 && g.querySelectorAll("table.ss-cont tr").length === 2 && g.querySelectorAll("table.ss-cont th").length === 0 && g.querySelectorAll("th.ss-gn").length === 2)), "1ゲームは、名前の枠2つ+マス目の段と、マス目だけの続きの段(どちらも2行。名前の空の枠はない)");
  ok(/コート3/.test(info.txt.replace(/\s/g, "")), "入れたコート番号が入る");
  ok(await p.evaluate(() => document.querySelectorAll("#print-area .ss-page:first-child .ss-game").length === 3), "3ゲームマッチは、ゲームのマス目が3つ");
  await p.emulateMedia({ media: "print" }); await p.pdf({ path: "/tmp/ss.pdf", preferCSSPageSize: true });
  const pages = +execSync("pdfinfo /tmp/ss.pdf").toString().match(/Pages:\s+(\d+)/)[1];
  ok(pages === 4, `PDFは1試合1枚 (${pages}枚)`);
  const t1 = execSync("pdftotext -f 1 -l 1 /tmp/ss.pdf -").toString();
  ok((t1.match(/にこシステムで作成/g) || []).length === 1, "どの紙にも「にこシステムで作成」が1回");
  await p.emulateMedia({ media: "screen" });
  // 1試合だけ
  await p.evaluate(() => { document.body.classList.remove("has-print", "print-ss"); App.render(); });
  const ssb = await p.$('.bcard .m-scores [data-action="print-scoresheet"]');
  ok(!!ssb && /スコアシートを印刷/.test(await ssb.textContent()), "カードのまん中(点数の上)に「スコアシートを印刷」");
  await ssb.click(); await p.waitForTimeout(100);
  ok(await p.evaluate(() => document.querySelectorAll("#print-area .ss-page").length === 1), "カードの「スコアシートを印刷」は、その試合の1枚だけ");
  ok(!errs.length, "エラーなし " + errs.join(" / "));
  await br.close(); console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
})();
