// 決勝の枠(2027-01-02): 予選リーグの前に「Aリーグ1位」の表と予定を出し、終わったリーグから名前を入れる(部品なしで動く)
const { ok, finish } = require("./lib/check.cjs");
const w = require("./lib/html.cjs")(), { App, Core } = w, A = App.A;
let said = "", saves = 0; App.toast = (m) => (said = m); App.addEventObj = (e) => ((App.events()[e.id] = e), App.setCurrent(e.id), true); App.Store.save = () => saves++;
const SCH = ["桜高", "青葉高", "若葉高", "緑高", "白樺高"];
const mk = (type, leagues, per) => {
  Object.keys(App.events()).forEach((k) => delete App.events()[k]);
  const base = (x) => Core.blankEvent(Object.assign({ date: "2027-01-10", taikai: { id: "T", name: "見本", venue: "" }, games: 3, points: 15 }, x));
  App.events().SH = base({ id: "SH", mode: "league", type: "singles", tkShell: true, plan: { start: "09:00", courts: 4, matchMin: 20, teamMin: 60, lunch: "", lunchMin: 45 } });
  const e = base({ id: "L", mode: "league", type, name: "予選", cat: "男子", catOrder: 1, teamFmt: "1d2s" }), n = leagues * per;
  for (let i = 0; i < n * (type === "singles" ? 1 : type === "doubles" ? 2 : 4); i++) e.players.push({ id: "p" + i, name: "選手" + i, school: type === "team" ? `学校${Math.floor(i / 4)}` : SCH[i % 5], level: 3 });
  if (type === "doubles") for (let i = 0; i < n; i++) e.pairs.push({ id: "d" + i, a: "p" + 2 * i, b: "p" + (2 * i + 1) });
  const ids = Core.entries(e).map((x) => x.id);
  e.leagues = Array.from({ length: leagues }, (_, g) => ({ id: "g" + g, ids: ids.filter((_, i) => i % leagues === g) }));
  App.events().L = e; App.setCurrent("L"); App.ui.taikaiId = "T"; App.ui.finTop = 2; App.ui.finAsk = null; App.ui.tkPlanOpen = true; App.ui.tkPlanEdit = ""; App.ui.tkPlanNow = false;
  return e;
};
// リーグ li を、並びの順のとおりの順位で終わらせる(rev なら逆)
const play = (e, li, rev) => { const ids = e.leagues[li].ids.slice(); if (rev) ids.reverse(); ids.forEach((a, i) => ids.slice(i + 1).forEach((b) => Core.setWin(e, a, b, a))); };
const fin = () => Object.values(App.events()).find((x) => x.fromLeague === "L" && x.stage !== "lower");
const names = (f) => { const st = Core.bracketState(f), F = Core.faces(f, st); return F.slots.filter(Boolean).map((id) => F.em[id].name); };
for (const type of ["singles", "doubles", "team"]) {
  const e = mk(type, 4, 3); A["make-finals"](); const f = fin(), ns = names(f), st = Core.bracketState(f);
  ok(f && f.cat === "男子 決勝T" && ns.length === 8 && new Set(ns).size === 8 && ns.every((x) => /^[A-D]リーグ[12]位$/.test(x)), `${type}: 1試合も終わっていなければ、聞かずに枠の表ができる ${ns.join(" ")}`);
  ok(st.rounds[0].every((n) => n.L.wait[0] !== n.R.wait[0]) && ["A", "B", "C", "D"].every((l) => new Set(ns.map((x, i) => (x[0] === l ? i < 4 : null)).filter((x) => x !== null)).size === 2), `${type}: 同じリーグの1位と2位は反対の山`);
  ok(ns[0] === "Aリーグ1位" && ns[7] === "Bリーグ1位", `${type}: Aリーグ1位がいちばん上、Bリーグ1位がいちばん下`);
  ok(Core.bracketMatches(st).every((n) => n.a === "?" && n.b === "?") && !App.tkMatchesOf("T").some((x) => x.e === f && x.ready), `${type}: 名前が入るまで、試合は始められない`);
  const v = App.views.bracket(f);
  ok(v.includes("Aリーグ1位") && !v.includes(">表を作り直す<") && v.includes("リーグが終わると名前が入ります"), `${type}: 画面の表に枠の名前が出る`);
  const pl = App.tkPlanOf("T", App.events().SH.plan), fp = pl.filter((x) => x.e === f), last = Math.max(...pl.filter((x) => x.e === e).map((x) => x.end));
  ok(fp.length === 7 && fp.every((x) => x.start >= last) && App.tkPlanHTML("T").includes("Aリーグ1位"), `${type}: タイムテーブルに、リーグのあとの決勝${fp.length}試合が出る`);
  const num = Core.bracketMatches(st).map((n) => n.num).join(), s0 = Core.frameOf(f.bracket).at.slice();
  play(e, 0); saves = 0; App.beforeRender();
  const want = (li, k) => Core.entryMap(e)[e.leagues[li].ids[k]].name;
  ok(names(f).includes(want(0, 0)) && names(f).includes(want(0, 1)) && Core.frameLeft(f).left === 6 && saves === 1, `${type}: Aリーグが終わると、Aの2つだけ名前になる`);
  saves = 0; App.beforeRender(); App.beforeRender(); ok(saves === 0, `${type}: 変わっていなければ何もしない`);
  // サーバーや端末にしまって読み直しても、枠が残る
  const back = Core.migrate(JSON.parse(JSON.stringify(f))); ok(names(back).join() === names(f).join(), `${type}: 保存して読み直しても同じ`);
  // 順位を直す → 入れ直す
  play(e, 0, true); App.beforeRender();
  ok(names(f).includes(want(0, 2)) && !names(f).includes(want(0, 0)) && f.players.length === (type === "singles" ? 2 : type === "doubles" ? 4 : 8), `${type}: 点数を直して順位が変わると、表の名前も変わる(前の人は残らない)`);
  play(e, 0); play(e, 1); play(e, 2); play(e, 3); App.beforeRender();
  const st2 = Core.bracketState(f);
  ok(Core.frameLeft(f).left === 0 && Core.bracketMatches(st2).filter((n) => n.a !== "?" && n.b !== "?").length === 4 && Core.bracketMatches(st2).map((n) => n.num).join() === num && JSON.stringify(s0) === JSON.stringify(Core.frameOf(f.bracket).at), `${type}: 全部終わると1回戦4試合が始められる。試合の番号と場所は枠のまま`);
  ok(Object.keys(f.bracket.seeds).length === 5 && f.bracket.seeds[e.leagues[0].ids[0]] === 1 && App.views.bracket(f).includes(">表を作り直す<"), `${type}: リーグ1位にシードの印、作り直すボタンも戻る`);
  // 決勝が始まってから順位が変わった
  const n1 = Core.bracketMatches(st2).find((n) => [n.a, n.b].includes(e.leagues[0].ids[0])); Core.setBWin(f, n1, n1.a);
  const before = names(f).join(); play(e, 0, true); App.beforeRender();
  ok(names(f).join() === before && App.frameNoteHTML(f).includes("もう試合が始まっている"), `${type}: 決勝が始まったあとは、名前を変えずに知らせる`);
}
{
  const e = mk("singles", 3, 4); play(e, 0); App.ui.finAsk = null; A["make-finals"]();
  ok(!fin() && App.ui.finAsk === false, "途中まで進んでいるときは、枠で作るか今の順位で作るかを聞く");
  App.ui.finTop = 3; A["fin-frame"](); const f = fin(), ns = names(f);
  ok(ns.length === 9 && ns.filter((x) => /^選手/.test(x)).length === 3 && Core.frameLeft(f).left === 6, `3位まで・3リーグ(9枠): 終わったAだけ名前 ${ns.join(" ")}`);
  const st = Core.bracketState(f); ok(Core.bracketMatches(st).length === 8 && st.rounds[0].every((n) => !n.real || (n.L.wait || "A")[0] !== (n.R.wait || "A")[0]), "不戦勝のある表でも、1回戦で同じリーグは当たらない");
  App.setCurrent("L"); ok(App.views.leagues && A["make-lower"]() === undefined && App.ui.finAsk === true, "下位も同じように聞く");
  A["fin-frame"](); const lo = Object.values(App.events()).find((x) => x.stage === "lower"); ok(lo && names(lo).length === 3 && names(lo).some((x) => x === "Bリーグ4位"), "下位トーナメントの枠は4位から");
  // 手で入れ替えた枠は、そのリーグの順位のまま動く
  const F0 = Core.faces(f, Core.bracketState(f)).slots, i = F0.findIndex((x) => x === "?" + F0.indexOf(x)), at = Core.frameOf(f.bracket).at, b1 = at.findIndex((x) => x && x[0] === 1 && x[1] === 1), c1 = at.findIndex((x) => x && x[0] === 2 && x[1] === 1);
  Core.swapSlots(f, b1, c1); play(e, 1); play(e, 2); App.beforeRender();
  ok(f.bracket.slots[c1] === e.leagues[1].ids[0] && f.bracket.slots[b1] === e.leagues[2].ids[0], "枠を入れ替えてから終わると、入れ替えた場所に名前が入る");
  f.bracket.slots[b1] = e.leagues[0].ids[3]; f.players.push({ id: e.leagues[0].ids[3], name: "代わり", school: "", level: 3 }); play(e, 2, true); App.beforeRender();
  ok(f.bracket.slots[b1] === e.leagues[0].ids[3], "手で差し替えた人は、そのまま");
}
{
  const e = mk("singles", 2, 3); A["make-finals"](); const f = fin(), [a, b, c] = e.leagues[0].ids;
  Core.setWin(e, a, b, a); Core.setWin(e, b, c, b); Core.setWin(e, a, c, c); App.beforeRender(); // 三すくみ = 抽選
  ok(Core.frameLeft(f).left === 4 && App.frameNoteHTML(f).includes("抽選"), "抽選がいるリーグは、勝手に入れずに知らせる");
  App.setCurrent(f.id); A["frame-lot"]();
  ok(Core.frameLeft(f).left === 2 && !App.frameNoteHTML(f).includes("抽選"), "「順位表の並びのまま入れる」で入る");
}
{
  const e = mk("singles", 20, 3); App.ui.finTop = 3; for (let i = 0; i < 6; i++) e.leagues.push({ id: "x" + i, ids: [] }); e.leagues.length = 20; A["make-finals"](); App.events().L.leagues.length;
  const e2 = mk("singles", 26, 3); App.ui.finTop = 3; A["make-finals"](); const f = fin();
  ok(names(f).length === 78, "26リーグの3位まで(78枠)も作れる"); const pr = App.bkPaperHTML ? App.bkPaperHTML(f) : ""; ok(typeof pr === "string", "大きい表の紙の欄も出せる");
}
finish();
