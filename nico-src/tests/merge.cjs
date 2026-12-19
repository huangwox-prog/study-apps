// 大会(リーグ戦・トーナメント)を2人の顧問・コーチで同時に入れても、両方の点数が残る — core だけで確かめる
const C = require("../src/core.js");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
const clone = (x) => JSON.parse(JSON.stringify(x));
// トーナメント
const e = C.blankEvent({ mode: "tournament", type: "singles", games: 3, points: 15 });
for (let i = 0; i < 8; i++) e.players.push({ id: "p" + i, name: "選手" + i, school: "学校" + i, level: 3 });
e.bracket = { slots: ["p0", "p1", "p2", "p3", "p4", "p5", "p6", "p7"], results: {}, seeds: {} };
const base = clone(e);
const ms = (x) => C.bracketMatches(C.bracketState(x));
const win = (x, n) => [[15, 5], [15, 6]].forEach((g, i) => { C.setBScore(x, n, i, 0, g[0]); C.setBScore(x, n, i, 1, g[1]); });
const A = clone(base), B = clone(base);
win(A, ms(A)[0]); A.ct = { ["b:" + ms(A)[0].mid]: "1" }; // 先生Aは第1試合
win(B, ms(B)[1]); B.lv = { ["b:" + ms(B)[1].mid]: true }; // 先生Bは第2試合
ok(C.structKey(A) === C.structKey(base), "点数・コートは組み立てに入らない");
// Aが先にサーバーへ。Bが保存するとき、サーバー(A)と合わせる
const merged = clone(B);
C.mergeShared(merged, A, base);
const w = ms(merged).filter((n) => n.o && n.o.winner).map((n) => n.num);
ok(w.includes(1) && w.includes(2), "トーナメント: 2人が別々の試合を入れても両方残る " + w);
ok(merged.ct && merged.ct["b:" + ms(merged)[0].mid] === "1" && merged.lv["b:" + ms(merged)[1].mid] === true, "コート・試合中も両方残る");
// 同じ試合をちがう点で → こちら(後から保存)が残る
const A2 = clone(base), B2 = clone(base);
win(A2, ms(A2)[0]);
[[5, 15], [6, 15]].forEach((g, i) => { C.setBScore(B2, ms(B2)[0], i, 0, g[0]); C.setBScore(B2, ms(B2)[0], i, 1, g[1]); });
const m2 = clone(B2); C.mergeShared(m2, A2, base);
ok(ms(m2)[0].o.winner === "p1", "同じ試合を2人が入れたら、後から保存した方");
// リーグ戦
const L = C.blankEvent({ mode: "league", type: "singles", games: 3, points: 15 });
for (let i = 0; i < 4; i++) L.players.push({ id: "q" + i, name: "q" + i, school: "s" + i, level: 3 });
L.leagues = [{ id: "L", ids: ["q0", "q1", "q2", "q3"] }];
const LB = clone(L), LA = clone(L), LC = clone(L);
C.setScore(LA, "q0", "q1", 0, 0, 15); C.setScore(LA, "q0", "q1", 0, 1, 3);
C.setScore(LC, "q2", "q3", 0, 0, 15); C.setScore(LC, "q2", "q3", 0, 1, 4);
const lm = clone(LC); C.mergeShared(lm, LA, LB);
ok(lm.results[C.keyOf("q0", "q1")] && lm.results[C.keyOf("q2", "q3")], "リーグ戦: 2人の点数が両方残る");
// 組み立てを変えた(選手を足した)ら組み立てが変わる
const LS = clone(LB); LS.players.push({ id: "q9", name: "x", school: "y", level: 3 });
ok(C.structKey(LS) !== C.structKey(LB), "選手を足すのは組み立ての変更");
// 団体戦: 同じ対戦の別の試合を、審判(サーバー)と本部(この端末)が同時に入れても、両方残る
for (const mode of ["league", "tournament"]) {
  const T = C.migrate(Object.assign(C.blankEvent({ mode, type: "team", points: 21 }), { teamFmt: "1d2s" }));
  ["一高", "二高"].forEach((sc, j) => { for (let i = 0; i < 4; i++) T.players.push({ id: `t${j}${i}`, name: `${sc}${i}`, school: sc, level: 3 }); });
  const [ta, tb] = ["T_一高", "T_二高"];
  if (mode === "league") T.leagues = [{ id: "L1", name: "A", ids: [ta, tb] }];
  else T.bracket = { slots: [ta, tb], results: {}, seeds: {} };
  C.tieSetPlayers(T, ta, tb, 0, 0, ["一高0", "一高1"]); C.tieSetPlayers(T, ta, tb, 0, 1, ["二高0", "二高1"]);
  const TB = clone(T), TS = clone(T), TL = clone(T);
  const put = (x, i, g) => { g.forEach((v, gi) => { C.tieSetScore(x, ta, tb, i, gi, 0, v[0]); C.tieSetScore(x, ta, tb, i, gi, 1, v[1]); }); C.tieSyncAny(x, ta, tb); };
  put(TS, 0, [[21, 10], [21, 12]]); // 審判がサーバーへ(ダブルス)
  C.tieSetPlayers(TS, ta, tb, 1, 1, ["二高2"]); // 監督が第1シングルスの選手を入れた
  put(TL, 1, [[21, 5], [21, 6]]); // 本部がこの端末で第1シングルス
  const TM = clone(TL);
  C.mergeShared(TM, TS, TB);
  const subs = C.tieOf(TM, ta, tb);
  ok(subs[0].o.winner === "a" && subs[1].o.winner === "a", `団体戦(${mode}): 審判の試合と本部の試合の点数が両方残る`);
  ok((subs[1].pb || [])[0] === "二高2", `団体戦(${mode}): 監督が入れた選手も残る`);
  const r = mode === "league" ? TM.results[C.keyOf(ta, tb)] : TM.bracket.results[C.bracketMatches(C.bracketState(TM))[0].mid];
  ok(r && JSON.stringify(r.g.slice(0, 2)) === "[[2,0],[2,0]]", `団体戦(${mode}): 対戦の結果も2−0にそろう ` + JSON.stringify(r && r.g));
  // 同じ試合を両方が変えたら、この端末の方(あとから保存した方)が残る
  const TS2 = clone(TB), TL2 = clone(TB); put(TS2, 0, [[21, 10], [21, 12]]); put(TL2, 0, [[10, 21], [12, 21]]);
  const TM2 = clone(TL2); C.mergeShared(TM2, TS2, TB);
  ok(C.tieOf(TM2, ta, tb)[0].o.winner === "b", `団体戦(${mode}): 同じ試合はこの端末の方`);
}
console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
