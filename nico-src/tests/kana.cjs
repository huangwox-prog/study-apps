// ふりがな(名前の上)・学年(小1〜高3、並び替え、PDFだけ名前のあと)・人を抜いても並びがずれない
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const p = await (await br.newContext({ viewport: { width: 1280, height: 1600 } })).newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("dialog", (d) => d.accept());
  await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(400);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
  await p.evaluate(() => App.A.sample({ dataset: { type: "demo" } })); await p.waitForTimeout(500);
  // 学年の選択肢
  await p.evaluate(() => { App.ui.tab = "players"; App.ui.detailMode = true; App.render(); });
  const pid = await p.evaluate(() => App.ev().players[0].id);
  await p.fill(`input.kana-in[data-id="${pid}"]`, "てすと かな"); await p.press(`input.kana-in[data-id="${pid}"]`, "Tab"); await p.waitForTimeout(200);
  ok((await p.evaluate((id) => App.ev().players.find((x) => x.id === id).kana, pid)) === "てすと かな", "名簿でふりがなを入れられる");
  const opts = await p.evaluate(() => App.gradeOpts(0));
  ok(/高3[\s\S]*中1[\s\S]*小6[\s\S]*小1/.test(opts.replace(/<[^>]+>/g, " ")), "学年は 高3〜中1〜小6〜小1(高校が上)");
  await p.evaluate(() => App.A["grade-order"]());
  ok(/小1[\s\S]*小6[\s\S]*中1[\s\S]*高3/.test((await p.evaluate(() => App.gradeOpts(0))).replace(/<[^>]+>/g, " ")), "並びを逆にすると小学校が上");
  await p.evaluate((id) => { App.ev().players.find((x) => x.id === id).grade = 5; App.commit(); App.render(); }, pid);
  // 回転の画面でふりがなが名前の上に
  await p.evaluate(() => { App.ui.tab = "rounds"; App.render(); }); await p.waitForSelector(".pmatch");
  ok(await p.evaluate(() => [...document.querySelectorAll("ruby.nm rt")].some((n) => n.textContent === "てすと かな")), "対戦表の名前の上にふりがなが出る");
  ok(!(await p.evaluate(() => document.body.innerText.includes("高2"))), "画面には学年を出さない");
  // 成績のPDF
  const html = await p.evaluate(() => { App.ui.tab = "pstats"; App.ui.pView = "singles"; App.render(); window.dispatchEvent(new Event("beforeprint")); return document.getElementById("print-area").innerHTML; });
  ok(html.includes("pgrade") && html.includes("高2"), "PDF(印刷)のときだけ名前のあとに学年が出る");
  ok(!(await p.evaluate(() => document.querySelector("main").innerHTML.includes("pgrade"))), "ふだんの成績画面には学年なし");
  // 抜いても並びがずれない
  await p.evaluate(() => { App.ui.tab = "rounds"; App.render(); });
  const before = await p.evaluate(() => { const e = App.ev(), r = e.practice.rounds.at(-1); return r.matches.map((m) => m.id); });
  const ri = await p.evaluate(() => App.ev().practice.rounds.length - 1);
  await p.evaluate((ri) => document.querySelector(`.mem-x[data-r="${ri}"][data-m="0"][data-s="a"][data-p="0"]`).click(), ri); await p.waitForTimeout(250);
  const after = await p.evaluate(() => App.ev().practice.rounds.at(-1).matches.map((m) => m.id));
  ok(JSON.stringify(before) === JSON.stringify(after), "1人抜いても、試合の並び(番号)は変わらない");
  ok(await p.evaluate(() => App.ev().practice.rounds.at(-1).matches[0].a[0] === null), "抜いたところは空き枠のまま(待機の人は自動で入らない)");
  ok(!errs.length, "エラーなし " + errs.join(" / "));
  await br.close(); console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
})();
