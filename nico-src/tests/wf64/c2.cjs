// C2(iPhone): 試合を進めて時間を進める→休みが明ける / 結果が入った表を作り直す / 団体の1試合だけ棄権 / 種目の削除
const { open, toTop, goCat } = require("./lib2.cjs");
(async () => {
  const pw = require("/tmp/wk/node_modules/playwright");
  const { ctx, p } = await open(390, 844, false, { webkit: true, ctx: Object.assign({}, pw.devices["iPhone 13"]) });
  // 時間を動かせるようにする
  await p.evaluate(() => { window.__off = 0; const n = Date.now.bind(Date); Date.now = () => n() + window.__off; });
  // 女子S: トーナメントを作って、1回戦を2つ終わらせる
  await goCat(p, "女子シングルス", "bracket");
  await p.evaluate(() => { document.querySelector('[data-action="build"]').click(); });
  await p.waitForTimeout(300);
  const info = await p.evaluate(() => {
    const e = App.ev(); let ms = Core.bracketMatches(Core.bracketState(e)); const r0 = Math.min(...ms.map((n) => n.r));
    const ready = ms.filter((n) => n.r === r0 && n.a && n.b && n.a !== "?" && n.b !== "?" && !(n.o && n.o.winner)).slice(0, 2);
    ready.forEach((n) => [[15, 7], [15, 8]].forEach((g, i) => { Core.setBScore(e, n, i, 0, g[0]); Core.setBScore(e, n, i, 1, g[1]); }));
    App.Store.save(e);
    return { done: ready.map((n) => n.num), fin: Object.keys(e.fin || {}).length };
  });
  console.log("終わらせた", JSON.stringify(info));
  await toTop(p);
  const before = await p.$$eval(".run .rest-chip", (x) => x.map((y) => y.textContent));
  console.log("休み(直後)", before.length, before[0]);
  await p.evaluate(() => { window.__off = 16 * 60000; App.render(); }); await p.waitForTimeout(200);
  console.log("16分後の休み", await p.$$eval(".run .rest-chip", (x) => x.length));
  // 結果が入った表を「作り直す」と?
  await goCat(p, "女子シングルス", "bracket");
  const rb = await p.$eval('[data-action="build"]', (b) => b.textContent);
  await p.evaluate(() => document.querySelector('[data-action="build"]').click()); await p.waitForTimeout(300);
  const after = await p.evaluate(() => ({ results: Object.keys(App.ev().bracket.results).length, confirm: document.querySelector(".confirm, .modal")?.innerText.slice(0, 80) }));
  console.log("作り直すボタン", rb, "→", JSON.stringify(after), p.errs.filter((x) => x.startsWith("DIALOG")));
  // 男子団体(2複3単): 打ち切りオフにして、1試合だけ棄権
  await goCat(p, "男子団体", "bracket");
  await p.evaluate(() => document.querySelector('[data-action="build"]').click()); await p.waitForTimeout(300);
  const t = await p.evaluate(() => {
    const e = App.ev(); e.tieCut = false; const st = Core.bracketState(e); const n = Core.bracketMatches(st).find((x) => x.a && x.b && x.a !== "?" && x.b !== "?");
    // 複1 a勝ち, 複2 a勝ち, 単1 bが棄権(けが) → 3-0
    [0, 1].forEach((i) => [[15, 9], [15, 10]].forEach((g, gi) => { Core.tieSetScore(e, n.a, n.b, i, gi, 0, g[0]); Core.tieSetScore(e, n.a, n.b, i, gi, 1, g[1]); }));
    Core.tieSetWo(e, n.a, n.b, 2, "b");
    Core.tieGames(e, n.a, n.b).forEach(([x, y], i) => { Core.setBScore(e, n, i, 0, x); Core.setBScore(e, n, i, 1, y); });
    App.Store.save(e); App.render();
    const nn = Core.bracketMatches(Core.bracketState(e)).find((x) => x.mid === n.mid);
    return { winner: nn.o && nn.o.winner === n.a, ga: nn.o && nn.o.ga, gb: nn.o && nn.o.gb };
  });
  console.log("団体(打ち切りなし)で単1棄権", JSON.stringify(t));
  await p.waitForTimeout(200);
  console.log("残りの欄(打ち切り表示)", await p.$$eval(".tm-tie >> nth=0 >> .tm-sub.is-cut", (x) => x.length).catch(() => "?"));
  // 種目の削除(結果入りの女子S)
  await toTop(p);
  const rowsBefore = await p.$$eval(".tk-row", (r) => r.length);
  await p.evaluate(() => { const b = [...document.querySelectorAll(".tk-row [data-action]")].find((x) => /削除/.test(x.textContent) || x.dataset.action === "del-home"); b && b.click(); });
  await p.waitForTimeout(200);
  console.log("削除の確認", await p.evaluate(() => document.querySelector(".tk-row b")?.textContent));
  console.log("errs", p.errs.filter((x) => !x.startsWith("TAP"))); await ctx.close();
})();
