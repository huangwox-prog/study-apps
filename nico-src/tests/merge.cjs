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
console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
