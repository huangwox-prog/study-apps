// トーナメントのシード位置(協会の規程)・ペアを反対の山・同じ学校を分ける — core だけで確かめる
const C = require("../src/core.js");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
const mk = (n, schools) => {
  const e = C.blankEvent({ mode: "tournament", type: "singles" });
  for (let i = 0; i < n; i++) e.players.push({ id: "p" + i, name: "選手" + i, school: schools ? schools[i % schools.length] : "学校" + i, level: 3 });
  return e;
};
for (const n of [8, 13, 16, 27, 32]) {
  for (let t = 0; t < 20; t++) {
    const e = mk(n); const ns = Math.min(16, n);
    for (let s = 1; s <= ns; s++) e.seeds["p" + (s - 1)] = s;
    C.buildBracket(e, t * 97 + n);
    const sl = e.bracket.slots, N = sl.length, pos = (s) => sl.indexOf("p" + (s - 1));
    const half = N / 2;
    const okPos = pos(1) === 0 && pos(2) === N - 1 && [half - 1, half].includes(pos(3)) && [half - 1, half].includes(pos(4)) && pos(3) !== pos(4);
    if (!okPos) { ok(false, `${n}人: 1が一番上・2が一番下・3と4がまん中 ${sl}`); break; }
    // 5〜8: 4つに分けた区切りの端(1〜4がいない方の端)
    if (ns >= 8 && N >= 8) {
      const q = N / 4, ends = [q - 1, q, 3 * q - 1, 3 * q];
      const p58 = [5, 6, 7, 8].map(pos);
      if (!p58.every((x) => ends.includes(x))) { ok(false, `${n}人: 5〜8シードが4分の1の端 ${p58} / ${ends}`); break; }
    }
    // 不戦勝は上のシードから
    const byes = N - n;
    for (let s = 1; s <= byes && s <= ns; s++) if (sl[pos(s) ^ 1] !== null) { ok(false, `${n}人: 第${s}シードに不戦勝`); break; }
    if (t === 19) ok(true, `${n}人: 20回作って、シードの位置がいつも規程どおり・不戦勝は上のシードから`);
  }
}
// 3と4は抽選(どちらにも入る)
const seen = new Set();
for (let t = 0; t < 30; t++) { const e = mk(16); [1, 2, 3, 4].forEach((s) => (e.seeds["p" + (s - 1)] = s)); C.buildBracket(e, t); seen.add(e.bracket.slots.indexOf("p2")); }
ok(seen.size === 2, "第3シードは上半分の下・下半分の上のどちらにも入る(抽選) " + [...seen]);
// ダブルスのペアは反対の山
let sep = 0;
for (let t = 0; t < 20; t++) {
  const e = mk(16, ["A", "B", "C", "D", "E", "F", "G", "H"]);
  e.partnerOf = { p0: "p8", p8: "p0", p1: "p9", p9: "p1", p2: "p10", p10: "p2" };
  C.buildBracket(e, t);
  const sl = e.bracket.slots, h = (id) => (sl.indexOf(id) < sl.length / 2 ? 0 : 1);
  if (h("p0") !== h("p8") && h("p1") !== h("p9") && h("p2") !== h("p10")) sep++;
}
ok(sep === 20, `ダブルスのペアの2人は、いつも反対の山(${sep}/20)`);
// 同じ学校: 4校×4人なら、1回戦で同じ学校どうしが当たらない
let clean = 0;
for (let t = 0; t < 20; t++) {
  const e = mk(16, ["A", "B", "C", "D"]); C.buildBracket(e, t);
  const sl = e.bracket.slots, sc = (id) => e.players.find((p) => p.id === id).school;
  let bad = 0; for (let i = 0; i < 16; i += 2) if (sc(sl[i]) === sc(sl[i + 1])) bad++;
  for (let i = 0; i < 16; i += 4) { const s = new Set(sl.slice(i, i + 4).map(sc)); if (s.size < 4) bad++; }
  if (!bad) clean++;
}
ok(clean === 20, `同じ学校は、4人ずつの区切りの中で重ならない(${clean}/20)`);
// 同じ県: 県が2つなら、1回戦はできるだけ別の県と
let prefOk = 0;
for (let t = 0; t < 10; t++) {
  const e = mk(8); e.players.forEach((p, i) => (p.pref = i < 4 ? "山形県" : "宮城県")); C.buildBracket(e, t);
  const sl = e.bracket.slots, pf = (id) => e.players.find((p) => p.id === id).pref;
  let same = 0; for (let i = 0; i < 8; i += 2) if (pf(sl[i]) === pf(sl[i + 1])) same++;
  if (!same) prefOk++;
}
ok(prefOk === 10, `同じ県は1回戦で当たらない(${prefOk}/10)`);
// 優先順位: 学校と県がぶつかるとき、上にしたほうを守る
{
  // 8人: 学校A×4(県X)、学校B×4(県X以外にY)… 県と学校が反対の組み方になるよう作る
  const mk2 = () => { const e = C.blankEvent({ mode: "tournament", type: "singles" }); for (let i = 0; i < 8; i++) e.players.push({ id: "q" + i, name: "q" + i, school: i % 2 ? "学校A" : "学校B", pref: i < 4 ? "県X" : "県Y", level: 3 }); return e; };
  const firstRound = (e, f) => { let bad = 0; const sl = e.bracket.slots, pm = {}; e.players.forEach((p) => (pm[p.id] = p)); for (let i = 0; i < 8; i += 2) if (f(pm[sl[i]]) === f(pm[sl[i + 1]])) bad++; return bad; };
  let sOk = 0, pOk = 0;
  for (let t = 0; t < 10; t++) {
    const a = mk2(); a.drawPri = ["school", "pref", "pair", "block", "rank"]; C.buildBracket(a, t); if (firstRound(a, (p) => p.school) === 0) sOk++;
    const b = mk2(); b.drawPri = ["pref", "school", "pair", "block", "rank"]; C.buildBracket(b, t); if (firstRound(b, (p) => p.pref) === 0) pOk++;
  }
  ok(sOk === 10 && pOk === 10, `優先順位を上にしたほうが守られる(学校が上: 1回戦に同じ学校なし ${sOk}/10、県が上: 1回戦に同じ県なし ${pOk}/10)`);
}
console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
