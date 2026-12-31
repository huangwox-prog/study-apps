// 練習試合: 「前の回転に出ていない人に入れ替え」(Core.swapToIdle)と「次も抜く」(genMixed に渡す人)の決まり。node tests/swapidle.cjs
const vm = require("vm"), fs = require("fs"), path = require("path");
const box = { console, crypto: globalThis.crypto || require("crypto").webcrypto, structuredClone: globalThis.structuredClone };
box.window = box;
vm.createContext(box);
vm.runInContext(fs.readFileSync(path.join(__dirname, "../src/core.js"), "utf8"), box);
const C = vm.runInContext("Core", box);
let ng = 0;
const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
const ev = (n) => {
  const e = C.blankEvent();
  e.mode = "practice";
  e.players = Array.from({ length: n }, (_, i) => ({ id: "p" + i, name: "n" + i, school: "S" + (i % 4), level: 1 + (i % 5) }));
  e.pairs = [];
  e.practice = Object.assign({ tol: 1, avoidSchool: true, dayOff: [], rounds: [] }, e.practice, { rounds: [], dayOff: [] });
  return e;
};
const make = (e, off = [], day = 1, vn = "") => {
  const g = C.genMixed(e, e.practice.rounds.length, off, 7, [], day, vn);
  const r = { id: "r" + e.practice.rounds.length, day, ...(vn ? { vn } : {}), kind: "mixed", ...g };
  e.practice.rounds.push(r);
  return r;
};
const single = (e, a, b) => C.setSingle(e, e.players.slice(a, b).map((p) => p.id), true);
const pairKeys = (e) => e.pairs.map((p) => [p.a, p.b].sort().join("+")).sort().join();
const inIds = (e) => e.players.filter((p) => p.single || C.pairOfPlayer(e, p.id)).map((p) => p.id);
{
  const e = ev(64); single(e, 0, 40); make(e);
  const ids = C.swapToIdle(e, 1, "");
  ok(ids.length === 24 && inIds(e).length === 24 && inIds(e).every((id) => +id.slice(1) >= 40), "64人中40人が出た次は、残りの24人だけ");
}
{
  const e = ev(12); single(e, 0, 12); make(e);
  ok(C.idleIds(e, 1, "").length === 0, "全員が出た回転のあとは、入れ替える人がいない");
  ok(C.idleIds(ev(12), 1, "").length === 0, "回転がまだないときも、いない");
}
{
  const e = ev(12); single(e, 0, 7); const r = make(e); // 7人 → 1人あまって休み
  const ids = C.idleIds(e, 1, "");
  ok(r.autoRest.length === 1 && ids.length === 6 && ids.includes(r.autoRest[0]), "人数の余りで休みだった人は、次に入る");
}
{
  const e = ev(16); for (let i = 0; i < 6; i += 2) C.makePair(e, "p" + i, "p" + (i + 1)); single(e, 6, 8); // 3組(奇数) + 2人
  const before = pairKeys(e), r = make(e);
  ok(r.toSingles.length === 2, "ペアが奇数で、1組がシングルスに回る");
  C.swapToIdle(e, 1, ""); make(e); C.swapToIdle(e, 1, "");
  ok(pairKeys(e) === before, "シングルスに回った組も、次に入れ替えたときはペアに戻る " + pairKeys(e));
}
{
  const e = ev(16); for (let i = 0; i < 8; i += 2) C.makePair(e, "p" + i, "p" + (i + 1));
  e.pairs[0].level = 5; const before = pairKeys(e), r = make(e);
  // p0 を手で抜く(枠は空いたまま)
  r.matches.forEach((m) => ["a", "b"].forEach((s) => (m[s] = m[s].map((x) => (x === "p0" ? null : x))))); r.rest.push("p0");
  ok(!C.idleIds(e, 1, "").includes("p0") && C.idleIds(e, 1, "").length === 8, "手で抜いた人は、次の入れ替えには入れない");
  C.swapToIdle(e, 1, ""); make(e); C.swapToIdle(e, 1, "");
  ok(pairKeys(e) === before && C.pairLevel(e, C.pairOfPlayer(e, "p0")) === 5, "その次に戻るときは、抜いた人も元のペア・元のランク");
  const g = C.genMixed(e, 2, ["p0"], 7, [], 1, "");
  const p1 = g.matches.find((m) => [...m.a, ...m.b].includes("p1"));
  ok(g.rest.includes("p0") && (g.autoRest.includes("p1") || (p1 && p1.a.length === 1)), "次も抜く: 抜いた人は休み、相方はシングルス(相手がいなければ休み)");
}
{
  const e = ev(16); single(e, 0, 16);
  e.practice.venues = [{ id: "v1", day: 1, name: "A", ids: e.players.slice(0, 8).map((p) => p.id) }, { id: "v2", day: 1, name: "B", ids: e.players.slice(8).map((p) => p.id) }];
  C.setSingle(e, ["p4", "p5", "p6", "p7"], false); make(e, [], 1, "v1");
  C.makePair(e, "p3", "p12"); // 会場をまたぐペア(会場ごとにシングルス)
  const ids = C.swapToIdle(e, 1, "v1");
  ok(ids.sort().join() === "p4,p5,p6,p7", "会場を分けた日は、この会場の人だけを入れ替える");
  ok(e.players.slice(8).every((p) => p.single) && !e.players[3].single, "ほかの会場の人の出方は変わらない");
}
{
  const e = ev(8); C.makePair(e, "p0", "p4"); C.makePair(e, "p1", "p5"); make(e);
  C.setSingle(e, ["p2", "p3"], true); C.makePair(e, "p6", "p7"); // 押す前に、入る人をもう決めてあった
  C.swapToIdle(e, 1, "");
  ok(pairKeys(e) === "p6+p7" && e.players[2].single && e.players[3].single, "もう決めてある人の形は変えない");
}
console.log(ng ? `NG ${ng}` : "ALL OK");
process.exit(ng ? 1 : 0);
