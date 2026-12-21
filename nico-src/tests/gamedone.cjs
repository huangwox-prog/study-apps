// 大会(トーナメント・リーグ・団体戦)の勝ち負けは、終わったゲームだけで数える
// 打ちかけ(11-8)や終わり方がおかしい点数(15-14)のゲームを「取った」と数えて、勝ちが決まって次の回戦へ進んでしまわないか
const fs = require("fs"), path = require("path");
const Core = new Function(fs.readFileSync(path.join(__dirname, "../src/core.js"), "utf8") + ";return Core;")();
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
const tour = (points, games) => {
  const e = Core.migrate(Core.blankEvent({ mode: "tournament", type: "singles", games: 3, points }));
  for (let i = 0; i < 4; i++) e.players.push({ id: "p" + i, name: "n" + i, school: "S" + i, level: 3 });
  e.bracket = { slots: ["p0", "p1", "p2", "p3"], results: {}, seeds: {} };
  const n = Core.bracketMatches(Core.bracketState(e))[0];
  games.forEach((g, gi) => { Core.setBScore(e, n, gi, 0, g[0]); Core.setBScore(e, n, gi, 1, g[1]); });
  const st = Core.bracketState(e);
  const nx = st.rounds[1][0].a; return { o: Core.bracketMatches(st)[0].o, next: nx === "?" ? null : nx, e };
};
let r = tour(15, [[15, 10], [11, 8]]);
ok(!r.o.winner && r.o.ga === 1 && !r.next, `打ちかけの第2ゲーム(11-8)は数えない・次の回戦へ進まない (${r.o.ga}-${r.o.gb} ${r.o.winner})`);
r = tour(15, [[15, 14], [15, 13]]);
ok(!r.o.winner && !r.next, `終わり方がおかしい点数(15-14)のゲームは数えない (${r.o.ga}-${r.o.gb} ${r.o.winner})`);
r = tour(15, [[15, 10], [16, 14]]);
ok(r.o.winner === "p0" && r.next === "p0" && r.o.ga === 2, "15-10・16-14 は勝ち");
r = tour(21, [[30, 29], [21, 19]]);
ok(r.o.winner === "p0" && r.o.pa === 51, "21点: 30-29・21-19 は勝ち(得点もそのまま)");
r = tour(15, [[15, 10], [10, 15], [21, 20]]);
ok(r.o.winner === "p0", "15点の上限: 21-20 は勝ち");
r = tour(21, [[21, 15], [5, 3]]);
ok(r.o.pa === 26 && r.o.pb === 18 && r.o.started, "打ちかけでも得点は数える(今までどおり)");
// 延長なし
{ const e = Core.migrate(Core.blankEvent({ mode: "league", type: "singles", games: 1, points: 15 })); e.noDeuce = true;
  const o = Core.outcomeOf(e, [[15, 14]], "a", "b", null, null), o2 = Core.outcomeOf(e, [[12, 9]], "a", "b", null, null);
  ok(o.winner === "a" && !o2.winner, "延長なし: 15-14 は勝ち・12-9 はまだ"); }
// 団体戦の中の試合
{ const o = Core.outcomeOf({ games: 3, points: 21 }, [[21, 10], [12, 8]], "a", "b", null, null);
  ok(!o.winner, "団体戦の試合も、打ちかけは数えない"); }
// 3ゲーム目が要るか(extraGame): 打ちかけの第2ゲームのあとに第3ゲームを入れても「もう勝負がついている」にしない
if (Core.extraGame) {
  const e = Core.migrate(Core.blankEvent({ mode: "tournament", type: "singles", games: 3, points: 21 }));
  ok(!Core.extraGame(e, [[21, 10], [12, 8], [3, 1]]), "打ちかけの第2ゲームのあとの第3ゲームは、余分なゲームにしない");
  ok(Core.extraGame(e, [[21, 10], [21, 8], [3, 1]]), "2−0 のあとの第3ゲームは余分");
}
// 団体戦の対戦そのもの(中の試合の勝ち数 [1,0] を並べたもの)は、今までどおり数える
{ const e = Core.migrate(Core.blankEvent({ mode: "tournament", type: "team", games: 3, points: 15 }));
  const o = Core.outcomeOf(e, [[1, 0], [1, 0], [null, null]], "a", "b", null, null);
  ok(o.winner === "a" && o.ga === 2, "団体戦の対戦: 中の試合の勝ち数で決まる(今までどおり)"); }
console.log(ng ? "NG " + ng : "全部OK"); process.exitCode = ng ? 1 : 0;
