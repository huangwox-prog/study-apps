// リーグの抽選(1/2): 決め方の順でも並んだとき、抽選の結果を押して入れる → 順位・決勝トーナメント・選手の画面に出る / 点数を直して並ぶ人が変わったら使わない / 終わる前と、並んでいないときは出ない
const { ok, finish, launch, newPage, openFresh, showAllSections, shot } = require("./lib/browser.cjs");
(async () => {
  const br = await launch();
  for (const W of [1280, 390]) {
    const { p, errs } = await newPage(br, W, 900); await showAllSections(p); await openFresh(p);
    await p.evaluate(() => {
      App.newEvent("league", "見本リーグ", "singles"); const e = App.ev(), S = ["東高", "西高", "南高", "北高", "中央高", "山手高"];
      ["青井", "池田", "上原", "江口", "大野", "加藤"].forEach((n, i) => e.players.push({ id: "q" + i, name: n + " 空", school: S[i], level: 3 }));
      e.taikai = { id: "tt", name: "見本", venue: "" }; e.cat = "男子シングルス"; e.games = 1; e.points = 15; e.leagues = [{ id: "L0", ids: ["q0", "q1", "q2"] }, { id: "L1", ids: ["q3", "q4", "q5"] }];
      App.ui.tab = "overview"; App.render();
    });
    // 結果は画面のアクションでなくデータで入れる(形は今の版に合わせる)
    const set = (arr) => p.evaluate((arr) => { const e = App.ev(); arr.forEach(([a, b]) => { const k = Core.keyOf(a, b), f = k.split("__")[0] === a; e.results[k] = { g: [f ? [15, 10] : [10, 15]] }; }); App.commit(); App.render(); return Core.standings(e, e.leagues[0]).finished; }, arr);
    const n0 = await set([["q0", "q1"]]);
    ok(n0 === 1 && !(await p.$(".lot-box")), `${W}: 途中では出ない(${n0})`);
    await set([["q1", "q2"], ["q2", "q0"], ["q3", "q4"], ["q3", "q5"], ["q4", "q5"]]);
    const ranks = () => p.evaluate(() => { const e = App.ev(); return e.leagues.map((l) => Core.standings(e, l).sorted.map((r) => r.rank + r.p.name[0]).join()).join(" / "); });
    ok((await ranks()) === "1青,1池,1上 / 1江,2大,3加", `${W}: Aリーグは3人が並ぶ (${await ranks()})`);
    ok((await p.$$(".lot-box")).length === 1 && /抽選で1位になった人/.test(await p.textContent(".lot-box")), `${W}: 並んだリーグにだけ出る`);
    // 抽選を入れないで決勝を作ろうとすると、先に入れるよう勧める
    await p.click('[data-action="make-finals"]'); await p.waitForTimeout(100);
    ok(await p.$('[data-action="fin-lot"]'), `${W}: 決勝の前に知らせる`); await p.click('[data-action="fin-lot"]'); await p.waitForTimeout(500);
    await shot(p, `lot-1-${W}`);
    await p.click('[data-action="lot-pick"]:has-text("上原")'); await p.waitForTimeout(100);
    ok(/抽選で2位になった人/.test(await p.textContent(".lot-box")) && /^1青,1池,1上/.test(await ranks()), `${W}: 1人目を押すと、次は2位を聞く`);
    await p.click('[data-action="lot-pick"]:has-text("青井")'); await p.waitForTimeout(100);
    ok((await ranks()).startsWith("1上,2青,3池"), `${W}: 2人押すと、残りは3位 (${await ranks()})`);
    await shot(p, `lot-2-${W}`);
    // 保存して読み直しても残る
    ok(await p.evaluate(() => { const e = Core.normalize ? Core.normalize(JSON.parse(JSON.stringify(App.ev()))) : App.ev(); return Core.standings(e || App.ev(), (e || App.ev()).leagues[0]).sorted[0].p.name.startsWith("上原"); }), `${W}: 読み直しても残る`);
    await p.click('[data-action="make-finals"]'); await p.waitForTimeout(200);
    const fin = await p.evaluate(() => { const e = App.ev(), m = Object.fromEntries(e.players.map((x) => [x.id, x.name[0]])); return { mode: e.mode, n: e.players.map((x) => x.name[0]).sort().join(""), s: Object.entries(e.seeds).map(([k, v]) => v + m[k]).sort().join() }; });
    ok(fin.mode === "tournament" && fin.s === "1上,2江" && fin.n === ["上", "大", "江", "青"].sort().join(""), `${W}: 決勝は、抽選の1位・2位が出て、1位がシード (${JSON.stringify(fin)})`);
    // 入れ直し・点数の直し
    await p.evaluate(() => { const l = Object.values(App.events()).find((x) => x.name === "見本リーグ"); App.A["open-event"]({ dataset: { id: l.id } }); App.ui.tab = "overview"; App.render(); });
    await p.click('[data-action="lot-clear"]'); await p.waitForTimeout(100); ok((await ranks()).startsWith("1青,1池,1上"), `${W}: 入れ直せる`);
    await p.click('[data-action="lot-pick"]:has-text("池田")'); await p.click('[data-action="lot-pick"]:has-text("青井")'); await p.waitForTimeout(100);
    await p.evaluate(() => { const e = App.ev(); const k = Core.keyOf("q2", "q0"); e.results[k] = { g: [k.startsWith("q0") ? [15, 2] : [2, 15]] }; App.commit(); App.render(); });
    ok((await ranks()).startsWith("1青,2池,3上") && !(await p.$(".lot-box")), `${W}: 点数を直して並びがなくなったら、点数の順位に戻る (${await ranks()})`);
    ok((await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, `${W}: 横にはみ出さない`);
    ok(!errs.length, `${W}: エラーなし ${errs.join(" / ")}`);
  }
  finish();
})();
