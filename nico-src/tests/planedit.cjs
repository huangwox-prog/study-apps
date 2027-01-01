// タイムテーブルを手で直す(2027-01-02): 入れ替え・後ろへずらす・ほかは動かない・前の試合より前には置けない・自動に戻すと前と同じ(部品なしで動く)
const { ok, finish } = require("./lib/check.cjs");
const w = require("./lib/html.cjs")(), { App, Core } = w, A = App.A;
let said = ""; App.render = () => {}; App.toast = (m) => (said = m);
const SCH = ["桜高", "青葉高", "若葉高", "緑高", "白樺高", "若松高", "千歳高", "星見高"];
const mk = (kids, plan, venues) => {
  Object.keys(App.events()).forEach((k) => delete App.events()[k]);
  const base = (x) => Core.blankEvent(Object.assign({ date: "2027-01-10", taikai: { id: "T", name: "見本", venue: "" } }, x));
  const sh = base({ id: "SH", mode: "league", type: "singles", tkShell: true, plan: Object.assign({ start: "09:00", courts: 4, matchMin: 20, teamMin: 60, lunch: "12:00", lunchMin: 40 }, plan) });
  if (venues) sh.venues = venues;
  App.events().SH = sh;
  kids.forEach(([id, mode, type, n, more], i) => {
    const e = base(Object.assign({ id, mode, type, name: id, cat: id, catOrder: i + 1, games: 3, points: 15 }, more));
    for (let k = 0; k < n; k++) e.players.push({ id: id + k, name: "選手" + (k + 1), school: SCH[k % 8], level: 3 }); // 名前と学校が同じ人は、種目をまたいで同じ選手
    if (mode === "tournament") Core.buildBracket(e, 5); else e.leagues = [0, 1].map((g) => ({ id: "L" + g, ids: e.players.filter((_, k) => k % 2 === g).map((p) => p.id) }));
    App.events()[id] = e;
  });
  App.ui.taikaiId = "T"; App.ui.tkPlanOpen = true; App.ui.tkPlanEdit = ""; App.ui.tkPlanNow = false;
  return sh;
};
const plan = () => App.tkPlanOf("T", Object.assign({ start: "09:00", courts: 8, matchMin: 20, teamMin: 60, lunch: "", lunchMin: 45 }, App.events().SH.plan));
const id = (it) => it.e.id + "|" + it.key, ck = (it) => (it.cl ? `${it.v}:${it.court}` : String(it.court));
const snap = (pl) => new Map(pl.map((it) => [id(it), `${Core.hm(it.start)}/${ck(it)}`]));
const diff = (a, b) => [...a.keys()].filter((k) => a.get(k) !== b.get(k));
// 置いた表がおかしくないか: 同じコートの重なり・前の回より前・同じ選手の重なり
const bad = (pl) => {
  const out = [];
  pl.forEach((x) => { x.deps.forEach((d) => d.end > x.start && out.push(`前の回 ${id(x)}`)); pl.forEach((y) => { if (x === y || x.start > y.start || x.end <= y.start) return; if (ck(x) === ck(y)) out.push(`コート ${id(x)} ${id(y)}`); if (x.people.some((p) => y.people.includes(p))) out.push(`選手 ${id(x)} ${id(y)}`); }); });
  return out;
};
const move = (it, t, c) => { const r = App.tkPlanMove("T", id(it), t, c); if (r.fix) App.events().SH.plan.fix = r.fix; return r; };
{
  const sh = mk([["単", "tournament", "singles", 16]]), p0 = plan(), s0 = snap(p0);
  const a = p0.find((x) => Core.hm(x.start) === "9:00" && x.court === 1), b = p0.filter((x) => x.e === a.e && !x.deps.length && x.start > a.start && !x.people.some((q) => a.people.includes(q))).pop();
  const r = move(a, Core.hm(b.start).padStart(5, "0"), ck(b)), p1 = plan(), s1 = snap(p1), d = diff(s0, s1);
  ok(r.Y && id(r.Y) === id(b) && s1.get(id(a)) === s0.get(id(b)) && s1.get(id(b)) === s0.get(id(a)), `同じ時刻とコートに試合があれば入れ替わる: ${s0.get(id(a))} ⇔ ${s0.get(id(b))}`);
  ok(d.length === 2 + r.moved && !bad(p1).length, `動いたのは2試合と、次の回のために後ろへずれた${r.moved}試合だけ。重なりなし ${bad(p1)}`);
  delete sh.plan.fix;
  ok(!diff(s0, snap(plan())).length, "自動に戻すと、前と同じ表");
  const c = p0[0], r2 = move(c, "09:05", ck(c)), p2 = plan();
  ok(r2.fix && snap(p2).get(id(c)) === `9:05/${ck(c)}` && !bad(p2).length && diff(s0, snap(p2)).length < p0.length, `5分だけ後ろへ: 重なる試合だけが後ろへ(${r2.moved}/${p0.length}試合)`);
  delete sh.plan.fix;
  App.ui.tkPlanEdit = id(c);
  const box = { dataset: { plform: id(c) }, querySelector: (q) => ({ value: q === "#pl-t" ? "09:10" : ck(c) }) };
  A["plan-move"]({ closest: () => box });
  ok(App.events().SH.plan.fix && !App.ui.tkPlanEdit && App.tkPlanHTML("T").includes("1つ前に戻す"), "「動かす」を押すと保存して欄を閉じ、「1つ前に戻す」が出る");
  A["plan-back"]();
  ok(!App.events().SH.plan.fix && !diff(s0, snap(plan())).length, "「1つ前に戻す」で、動かす前の表に戻る");
  const fin = plan().find((x) => x.label === "決勝"), r3 = App.tkPlanMove("T", id(fin), "09:00", "1");
  ok(r3.err && /後にしてください/.test(r3.err), `決勝を9:00には置けない: ${r3.err}`);
  ok(App.tkPlanMove("T", id(c), Core.hm(c.start).padStart(5, "0"), ck(c)).same, "同じ時刻とコートなら何もしない");
  ok(App.tkPlanMove("T", id(c), "", "1").err, "時刻が空なら動かさない");
}
// でたらめに何度も直しても、重なった表にならない
for (const [name, kids, venues] of [
  ["トーナメント2つ", [["単", "tournament", "singles", 30, { tThird: true }], ["複", "tournament", "singles", 21]]],
  ["リーグと団体戦", [["リ", "league", "singles", 12], ["団", "tournament", "team", 40, { teamFmt: "1d2s" }]]],
  ["2会場", [["単", "tournament", "singles", 24, { venue: "B" }], ["複", "tournament", "singles", 16]], [{ id: "A", name: "中央", courts: 3 }, { id: "B", name: "西", courts: 2 }]],
]) {
  let s = 7, n = 0, err = 0, stay = 0; const bads = [], rnd = (k) => (s = (s * 1103515245 + 12345) & 0x7fffffff) % k;
  const sh = mk(kids, {}, venues);
  for (let i = 0; i < 150; i++) {
    if (i % 25 === 0) delete sh.plan.fix;
    const pl = plan(), x = pl[rnd(pl.length)], cs = [...new Set(pl.filter((y) => y.v === x.v).map(ck))], t = x.start + (rnd(40) - 15) * 5 * 60000, r = move(x, Core.hm(t).padStart(5, "0"), cs[rnd(cs.length)]);
    if (r.err) { err++; continue; }
    if (r.same) continue;
    n++;
    const q = plan(); if (q.length !== pl.length) bads.push("数が違う"); bads.push(...bad(q)); if (q.find((y) => id(y) === id(x)).start !== r.at) bads.push("決めた時刻とちがう");
    if (!r.late && Core.hm(r.at) !== Core.hm(t)) bads.push("late"); stay += diff(snap(pl), snap(q)).length;
  }
  ok(n > 60 && !bads.length, `${name}: ${n}回直して(置けないと断ったのは${err}回)、重なり0 ${bads.slice(0, 3)} 1回で動いた試合は平均${(stay / n).toFixed(1)}`);
}
{
  const sh = mk([["単", "tournament", "singles", 16]]), p0 = plan(), x = p0[3];
  move(x, "10:30", "4"); const s1 = snap(plan());
  sh.plan.start = "10:00"; const p2 = plan();
  ok(p2.every((y) => y.start - p2.t0 === (() => { const [h, m] = s1.get(id(y)).split("/")[0].split(":"); return ((+h - 9) * 60 + +m) * 60000; })()), "開始を1時間おそくすると、直した表ごと1時間ずれる");
  sh.plan.start = "09:00";
  const e2 = Core.blankEvent({ id: "後", mode: "league", type: "singles", name: "後", cat: "後", date: "2027-01-10", taikai: { id: "T", name: "見本" } });
  for (let k = 0; k < 4; k++) e2.players.push({ id: "z" + k, name: "後から" + k, school: "夕凪高", level: 3 }); e2.leagues = [{ id: "L", ids: e2.players.map((p) => p.id) }]; App.events()["後"] = e2;
  const p3 = plan(), s3 = snap(p3);
  ok(p3.length === p0.length + 6 && [...s1.keys()].every((k) => s3.get(k) === s1.get(k)) && !bad(p3).length, "あとから種目を増やすと、直した試合はそのままで、空いている所へ入る");
  const h = App.tkPlanHTML("T");
  ok(h.includes("手で直したタイムテーブルです") && (h.match(/data-action="plan-edit"/g) || []).length === p3.length && (h.match(/pl-pen on/g) || []).length === 1, "画面: 行ごとに鉛筆・直した行は印・自動に戻すボタン");
  App.ui.tkPlanEdit = id(x); const h2 = App.tkPlanHTML("T");
  ok(h2.includes('id="pl-t" value="10:30"') && /<option value="4" selected>/.test(h2), "鉛筆を押した行の下に、今の時刻とコートが入った欄");
  const n = plan(), first = n.slice().sort((a, b) => a.start - b.start).map(id); // 今の時刻から組み直すときも、直した順番で呼ぶ
  const now = App.tkPlanOf("T", Object.assign({}, sh.plan, { now: n.t0 + 3600000 }));
  ok(now.length === n.length && now.every((y) => y.start >= n.t0 + 3600000), `今の時刻から組み直す: 残り${now.length}試合が全部入る`);
  App.events()["単"].players.push({ id: "n1", name: "追加", school: "追加高", level: 1 }); Core.buildBracket(App.events()["単"], 9);
  const p5 = plan(); ok(!p5.some((y) => y.e.id === "単" && y.fx) && !p5.some((y) => y.warn), "組み合わせの大きさが変わった種目は、自動で入れ直す");
}
finish();
