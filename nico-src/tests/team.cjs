// 団体戦(大会運営): 1複2単・2複3単・2複1単。チームとメンバー、オーダー、試合ごとの点数で対戦の勝ちが決まる(リーグ戦・トーナメント)
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  for (const W of [1280, 390]) {
  const p = await (await br.newContext({ viewport: { width: W, height: 1000 } })).newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(400);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
  await p.click('.make-card[data-mode="taikai"]'); await p.fill('form[data-form="taikai-create"] input[name=name]', "新人戦"); await p.click('form[data-form="taikai-create"] button[type=submit]'); await p.waitForTimeout(200); await p.click('[data-action="tk-add"]');
  ok(!(await p.isVisible('form[data-form="taikai-add"] .tk-fmt')), `${W}: 団体戦を選ぶまで「団体戦の形」は出ない`);
  await p.click('form[data-form="taikai-add"] label:has(input[value="team"])');
  ok(await p.isVisible('form[data-form="taikai-add"] .tk-fmt'), `${W}: 団体戦を選ぶと形(1複2単・2複3単・2複1単)が出る`);
  await p.selectOption('form[data-form="taikai-add"] select[name=fmt]', "2d3s");
   await p.click('form[data-form="taikai-add"] button[type=submit]'); await p.waitForTimeout(200);
  const row = await p.textContent(".tk-row");
  ok(/男子団体/.test(row) && /チーム/.test(row), `${W}: 種目「男子団体」(チームの数で出る)`);
  await p.click(".tk-open"); await p.waitForTimeout(150);
  ok(/団体戦\(2複3単\)/.test(await p.textContent(".hero")), `${W}: 種目の画面に「団体戦(2複3単)」`);
  // いつもの名簿の入れ方(Excelの貼り付け): 名前・学校・ランク。同じ学校の選手が1チーム
  await p.click('[data-action="add-mode"][data-k="paste"]');
  const rows = [];
  [["東高", 5], ["西高", 5], ["南高", 3], ["北高", 1]].forEach(([t, n]) => { for (let i = 1; i <= n; i++) rows.push(`${t[0]}${i}郎\t${t}\t${3}`); });
  await p.fill("#paste-box", rows.join("\n")); await p.waitForTimeout(300); await p.click('[data-action="imp-go"]'); await p.waitForTimeout(300);
  ok((await p.$$(".tm-row")).length === 4 && /東1郎/.test(await p.textContent(".tm-list")), `${W}: いつもの名簿の入れ方で、学校ごとに4チームになる(メンバーつき)`);
  // トーナメントを作る
  await p.click('[data-action="tab"][data-tab="bracket"]'); await p.click('[data-action="build"]'); await p.waitForTimeout(200);
  const card = await p.$(".bcard");
  ok(!!card && (await card.$$(".tm-sub")).length === 5, `${W}: 1対戦の中に5試合(単1・複1・単2・複2・単3)`);
  const id = await card.evaluate((x) => x.id);
  // オーダー: 単1 の左の選手を選ぶ
  await p.selectOption(`#${id} .tm-sub:nth-of-type(1) .tm-ps:nth-of-type(1) select`, { index: 1 }).catch(() => {});
  // 点数: 単1・複1・単2 を左が2-0で勝つ
  const tie = await p.evaluate((cid) => { const n = Core.findNode(Core.bracketState(App.ev()), cid.slice(3)); return { a: n.a, b: n.b }; }, id);
  for (const i of [0, 1, 2]) for (const [g, x, y] of [[0, 15, 10], [1, 15, 12]]) {
    const k = await p.evaluate(({ a, b }) => Core.keyOf(a, b), tie);
    await p.fill(`#ts-${k}-${i}-${g}-0`, String(x)); await p.press(`#ts-${k}-${i}-${g}-0`, "Tab");
    await p.fill(`#ts-${k}-${i}-${g}-1`, String(y)); await p.press(`#ts-${k}-${i}-${g}-1`, "Tab"); await p.waitForTimeout(60);
  }
  const r = await p.evaluate((cid) => { const st = Core.bracketState(App.ev()); const n = Core.findNode(st, cid.slice(3)); const up = st.rounds[1][0]; return { w: n.o && n.o.winner, a: n.a, up: [up.a, up.b] }; }, id);
  ok(r.w === r.a && r.up.includes(r.a), `${W}: 3試合勝ったチームが対戦の勝ち → 決勝へ上がる`);
  ok(/3 − 0/.test(await p.textContent(`#${id} .tm-head`)), `${W}: 対戦の見出しに「3 − 0」`);
  // 審判用紙: 団体戦は中の試合ごとに1枚
  await p.evaluate(() => { window.print = () => {}; });
  await p.click('[data-action="print-scoresheets"]'); await p.waitForTimeout(100);
  const pages = await p.evaluate(() => document.querySelectorAll("#print-area .ss-page").length);
  ok(pages === 5, `${W}: 審判用紙は、終わっていない対戦の中の試合ごとに1枚(${pages}枚)`);
  await p.evaluate(() => { document.body.classList.remove("has-print", "print-ss"); App.printOverride = null; App.render(); });
  const tb = await p.$$('.bcard:not(.is-done) .tm-head [data-action="print-scoresheet"]');
  if (tb.length) { await tb[0].click(); await p.waitForTimeout(100); const nn = await p.evaluate(() => document.querySelectorAll("#print-area .ss-page").length); ok(nn === 5, `${W}: 団体戦の対戦カードの「スコアシートを印刷」は、その対戦の試合ぶん(${nn})`); await p.evaluate(() => { document.body.classList.remove("has-print", "print-ss"); App.printOverride = null; }); }
  await p.screenshot({ path: `/tmp/team-${W}.png`, fullPage: true });
  ok(!errs.length, `${W}: エラーなし ` + errs.join(" / "));
  }
  await br.close(); console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
})();
