// B4: 団体リーグ(2複1単)の結果と順位・女子Dの決勝T+下位T・途中棄権の表示・結果を変えたときの知らせ
const { open, toTop, goCat } = require("./lib2.cjs");
(async () => {
  const { ctx, p } = await open();
  const r = await p.evaluate(() => {
    const e = Object.values(App.events()).find((x) => x.cat === "女子団体");
    const em = Core.entryMap(e); const l = e.leagues[0];
    const out = [];
    Core.roundRobin(l.ids).forEach((rd) => rd.pairs.forEach(([a, b]) => {
      const ta = em[a], tb = em[b];
      // 複1: aが勝つ / 単: bが勝つ / 複2: aが勝つ(3つめまで)
      Core.tieSetPlayers(e, a, b, 0, 0, ta.members.slice(0, 2)); Core.tieSetPlayers(e, a, b, 0, 1, tb.members.slice(0, 2));
      Core.tieSetPlayers(e, a, b, 1, 0, [ta.members[4]]); Core.tieSetPlayers(e, a, b, 1, 1, [tb.members[4]]);
      Core.tieSetPlayers(e, a, b, 2, 0, ta.members.slice(2, 4)); Core.tieSetPlayers(e, a, b, 2, 1, tb.members.slice(2, 4));
      [[0, [[15, 10], [15, 11]]], [1, [[9, 15], [10, 15]]], [2, [[15, 13], [15, 12]]]].forEach(([i, gs]) => gs.forEach((g, gi) => { Core.tieSetScore(e, a, b, i, gi, 0, g[0]); Core.tieSetScore(e, a, b, i, gi, 1, g[1]); }));
      Core.tieSync(e, a, b);
    }));
    App.Store.save(e);
    const st = Core.standings(e, l);
    return st.sorted.map((r) => `${r.rank}位 ${r.p.name} ${r.w}勝${r.l}敗 ゲーム${r.gw}-${r.gl}${r.lots ? " 抽選" : ""}`).join(" / ");
  });
  console.log("女子団体の順位", r);
  await goCat(p, "女子団体", "overview"); await p.screenshot({ path: "/tmp/wf/b4-tov.png", fullPage: false });
  console.log("順位一覧の注記", await p.$$eval(".tie-note", (x) => x.map((y) => y.textContent)));
  // 女子D: 全部入れて 上位1組で決勝T + 下位T
  await p.evaluate(() => { const e = Object.values(App.events()).find((x) => x.cat === "女子ダブルス"); e.leagues.forEach((l) => Core.roundRobin(l.ids).forEach((r) => r.pairs.forEach(([a, b], k) => { Core.setScore(e, a, b, 0, 0, 15); Core.setScore(e, a, b, 0, 1, 10 + k); Core.setScore(e, a, b, 1, 0, 15); Core.setScore(e, a, b, 1, 1, 9); }))); App.Store.save(e); });
  await goCat(p, "女子ダブルス", "overview");
  await p.selectOption('[data-change="fin-top"]', "1"); await p.waitForTimeout(150);
  await p.click('[data-action="make-finals"]'); await p.waitForTimeout(400);
  const f = await p.evaluate(() => { const e = App.ev(); return `${e.cat} ${e.pairs.length}組 シード${Object.keys(e.seeds || {}).length} 試合${Core.bracketMatches(Core.bracketState(e)).length}`; });
  await goCat(p, "女子ダブルス", "overview");
  await p.click('[data-action="make-lower"]'); await p.waitForTimeout(400);
  const lw = await p.evaluate(() => { const e = App.ev(); return `${e.cat} ${e.pairs.length}組 試合${e.bracket ? Core.bracketMatches(Core.bracketState(e)).length : "未"}`; });
  console.log("決勝T", f, "| 下位T", lw);
  await toTop(p);
  console.log("種目の並び", await p.$$eval(".tk-row", (r) => r.map((x) => x.innerText.split("\n")[0]).join(" / ")));
  // 途中棄権の表示(男子S)
  await goCat(p, "男子シングルス", "bracket");
  console.log("途中棄権のチップ", await p.$$eval(".chip-warn", (x) => x.map((y) => y.textContent)));
  // 前の試合を変えたときの知らせ
  const msg = await p.evaluate(async () => {
    const e = App.ev(); const st = Core.bracketState(e);
    const done2 = Core.bracketMatches(st).find((n) => n.o && n.o.winner && !n.o.wo && Core.bracketMatches(st).some((m) => m.o && m.o.winner && (m.a === n.o.winner || m.b === n.o.winner) && m.r > n.r));
    if (!done2) { // つくる
      return "前後の試合が見つからない";
    }
    return "ok";
  });
  console.log("知らせのテスト準備", msg);
  console.log("errs", p.errs); await ctx.close();
})();
