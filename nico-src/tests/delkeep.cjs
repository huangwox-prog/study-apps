// 選手・ペアを消したときに、表と結果が黙って消えないか(2027-01-02): トーナメント・リーグ・ダブルス・団体戦(部品なしで動く)
const { ok, finish } = require("./lib/check.cjs");
const w = require("./lib/html.cjs")(), { App, Core } = w, J = (x) => JSON.stringify(x);
// 確認の窓と、下に出る知らせを受け取る
let asks = [], toasts = [], answer = true;
w.confirm = (m) => (asks.push(m), answer);
const T = { classList: { add() {}, remove() {} }, set textContent(v) { toasts.push(v); } }, qs0 = w.document.querySelector;
w.document.querySelector = (s) => (s === "#toast" ? T : s === "#app" ? w.document.getElementById("app") : qs0(s));
const act = (a, id, yes = true) => { asks = []; toasts = []; answer = yes; App.A[a]({ dataset: { id } }); };
const change = (c, id, value) => { asks = []; toasts = []; App.Ch[c]({ dataset: { id }, value }); };
let no = 0;
/** 大会に1種目。n人(組・チーム)、学校は4つ */
const mk = (mode, type, n, opt = {}) => {
  const t = opt.t || "T" + ++no, taikai = { id: t, name: "見本", venue: "" }, id = "E" + ++no;
  if (!opt.alone && !opt.t) App.events()["S" + t] = Core.blankEvent({ id: "S" + t, mode: "league", type: "singles", name: "見本", tkShell: true, taikai });
  const e = Core.blankEvent({ id, mode, type, name: "見本 " + id, cat: opt.cat || "種目", games: 3, points: 15, teamFmt: "1d2s", subGames: 3, ...(opt.alone ? {} : { taikai }) });
  const P = (i, name, school) => e.players.push({ id: id + "p" + i, name, school, level: 3 });
  if (type === "team") for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) P(i * 3 + k, `選手${i}-${k}`, `${i}高`);
  else for (let i = 0; i < n * (type === "doubles" ? 2 : 1); i++) P(i, "選手" + i, "ABCD"[(type === "doubles" ? i >> 1 : i) % 4] + "高");
  if (type === "doubles") for (let i = 0; i < n; i++) e.pairs.push({ id: id + "w" + i, a: id + "p" + 2 * i, b: id + "p" + (2 * i + 1), level: 3 });
  App.events()[id] = e; App.setCurrent(id); App.ui.view = "event"; App.ui.taikaiId = t; App.ui.sel = []; App.ui.confirm = null;
  if (mode === "tournament") Core.buildBracket(e, 1); else Core.autoAssign(e, 1);
  App.Store.save(e);
  return e;
};
const ms = (e) => Core.bracketMatches(Core.bracketState(e));
const win = (e, n, side = 0) => [0, 1].forEach((g) => { Core.setBScore(e, n, g, side, 15); Core.setBScore(e, n, g, 1 - side, 7 + g); });
const won = (e) => ms(e).filter((n) => n.o && n.o.winner).map((n) => [n.num, n.o.winner, n.g]);
const reload = (e) => Core.normalize2(JSON.parse(J(e)));

{ // ---- トーナメント(シングルス) ----
  const e = mk("tournament", "singles", 16);
  ms(e).slice(0, 6).forEach((n) => win(e, n)); App.Store.save(e);
  const before = J(won(e)), slots = J(e.bracket.slots), n7 = ms(e)[6], who = n7.a;
  act("del-player", who, false);
  ok(asks.length === 1 && e.bracket && J(won(e)) === before && e.players.length === 16, "6試合終わった表: まだ試合のない人を「消す」→ 先に聞く。「いいえ」なら何も変わらない");
  ok(!(App.events()["S" + e.taikai.id].absent || []).length, "「いいえ」なら欠席にもならない");
  act("del-player", who);
  ok(J(e.bracket.slots) === slots && e.players.length === 16 && J(won(e).filter((x) => x[0] !== n7.num)) === before, "「はい」→ 欠席になるだけ。表と6試合の結果はそのまま");
  const r7 = ms(e).find((n) => n.num === n7.num);
  ok(r7.o.wo === who && r7.o.winner === n7.b, "その人の試合は棄権(相手の不戦勝)になる");
  ok(J(won(reload(e))) === J(won(e)), "開き直しても同じ");
  act("del-player", who);
  ok(!asks.length && /もう欠席/.test(toasts[0]) && r7.o.winner && ms(e).find((n) => n.num === n7.num).o.wo === who, "もう一度押しても、出席に戻ったり消えたりしない");
  App.A["rec-abs"]({ dataset: { k: App.events()["S" + e.taikai.id].absent[0] } });
  ok(J(won(e)) === before, "出欠確認でもう一度押すと、元に戻る");
  const lost = ms(e)[0].b;
  act("del-player", lost);
  ok(!asks.length && /消せません/.test(toasts[0]) && J(won(e)) === before, "もう負けた人: 消せないことを知らせる");
  const winner = ms(e)[0].a;
  act("del-player", winner);
  ok(asks.length === 1 && J(won(e).slice(0, 6)) === before, "勝ち残っている人: 欠席にしても、終わった試合の結果はそのまま");
}
{ // 点数が途中まで・棄権が1つだけ・「試合中」だけでも、結果があるとみなす
  [["途中の点数", (e, n) => Core.setBScore(e, n, 0, 0, 8)], ["棄権が1つ", (e, n) => Core.setBWo(e, n, n.a)], ["試合中", (e, n) => (e.lv = { ["b:" + n.mid]: true })]].forEach(([t, f]) => {
    const e = mk("tournament", "singles", 8); f(e, ms(e)[0]); const s = J(e.bracket);
    act("del-player", ms(e)[3].a, false);
    ok(asks.length === 1 && /欠席/.test(asks[0]) && J(e.bracket) === s, `${t}だけの表でも、消さずに欠席を聞く`);
  });
}
{ // ---- 結果がまだない表 ----
  const e = mk("tournament", "singles", 8), s = J(e), id = ms(e)[1].a, mate = ms(e)[1].b;
  act("del-player", id, false);
  ok(asks.length === 1 && J(e) === s, "結果のない表: 先に聞く。「いいえ」なら何も変わらない");
  act("del-player", id);
  ok(e.players.length === 7 && e.bracket && !e.bracket.slots.includes(id) && e.bracket.slots.filter(Boolean).length === 7, "「はい」→ その人だけ消えて、表は残る(枠は空き)");
  ok(Core.bracketState(e).rounds[0].find((n) => n.a === mate || n.b === mate).out === mate, "相手は不戦勝");
  e.players.push({ id: "late", name: "あと", school: "E高", level: 3 }); act("del-player", "late");
  ok(!asks.length && e.players.length === 7 && e.bracket.slots.filter(Boolean).length === 7, "表に入っていない人は、今までどおりそのまま消える。表は変わらない");
  while (e.players.length > 1) act("del-player", e.players[0].id);
  ok(e.bracket === null, "残りが1人になったら、表はなくなる");
}
{ // ---- 出欠確認のない大会・同じ名前と学校が2人 ----
  const e = mk("tournament", "singles", 8, { alone: true }); win(e, ms(e)[0]); const s = J(e.bracket);
  act("del-player", ms(e)[2].a);
  ok(!asks.length && /棄権/.test(toasts[0]) && J(e.bracket) === s && e.players.length === 8, "出欠確認のない大会: 消せないことと、棄権の付け方を知らせる");
  const d = mk("tournament", "singles", 8), m = ms(d); win(d, m[0]);
  const a = d.players.find((p) => p.id === m[2].a), b = d.players.find((p) => p.id === m[3].a); Object.assign(b, { name: a.name, school: a.school });
  const s2 = J(d.bracket); act("del-player", a.id);
  ok(!asks.length && J(d.bracket) === s2 && !(App.events()["S" + d.taikai.id].absent || []).length, "同じ名前・学校の人が2人いるとき: 2人とも欠席になることはない");
}
{ // ---- ほかの種目も一緒に棄権になることを知らせる ----
  const e = mk("tournament", "singles", 8, { cat: "男子シングルス" }), d = mk("tournament", "doubles", 4, { t: e.taikai.id, cat: "男子ダブルス" });
  App.setCurrent(e.id); win(e, ms(e)[0]);
  const p = e.players.find((x) => [ms(e)[1].a, ms(e)[1].b, ms(e)[2].a].includes(x.id)), q = d.players[2]; Object.assign(q, { name: p.name, school: p.school });
  act("del-player", p.id);
  ok(/「男子ダブルス」/.test(asks[0]) && ms(d).some((n) => n.o && n.o.wo), "ほかの種目にも出ている人: 種目の名前を出して聞いてから、そちらも棄権");
}
{ // ---- トーナメント(ダブルス) ----
  const e = mk("tournament", "doubles", 8), m = ms(e), pr = (id) => e.pairs.find((x) => x.id === id); win(e, m[0]); App.Store.save(e);
  const s = J([e.bracket.slots, won(e), e.pairs]);
  act("del-player", pr(m[2].a).b, false);
  ok(asks.length === 1 && J([e.bracket.slots, won(e), e.pairs]) === s, "ダブルスの片方を「消す」→ 先に聞く。表とペアはそのまま");
  act("pair-del", m[0].a);
  ok(!asks.length && /変えられません/.test(toasts[0]) && J([e.bracket.slots, won(e), e.pairs]) === s, "結果のあるペアの「解除」: 止める");
  act("pair-del", m[2].a, false);
  ok(asks.length === 1 && J([e.bracket.slots, won(e), e.pairs]) === s, "まだ試合のないペアの「解除」: 先に聞く");
  const x = pr(m[0].a), y = pr(m[2].a);
  App.ui.sel = [x.a, y.a]; App.ui.confirm = "cross:"; act("pair-go");
  ok(/変えられません/.test(toasts[0]) && J([e.bracket.slots, won(e), e.pairs]) === s, "結果のあるペアの人を、別の人と組み直す: 止める");
  App.ui.sel = [y.a, y.b]; act("pair-go");
  ok(J([e.bracket.slots, won(e), e.pairs]) === s, "もう組んでいる2人をもう一度ペアにしても、何も変わらない");
  e.players.push({ id: "new", name: "かわり", school: e.players.find((p) => p.id === y.a).school, level: 3 });
  App.ui.sel = [y.a, "new"]; App.ui.confirm = null; const w0 = J(won(e)), at = e.bracket.slots.indexOf(y.id); act("pair-go");
  ok(asks.length === 1 && J(won(e)) === w0 && e.bracket.slots[at] === null, "当日にペアの片方が替わる: 聞いてから組み直し、ほかの結果は残る");
  act("late-in", e.pairs[e.pairs.length - 1].id);
  ok(e.bracket.slots[at] === e.pairs[e.pairs.length - 1].id && J(won(e)) === w0, "新しいペアを、空いた枠に入れられる");
}
{ // ---- リーグ ----
  const e = mk("league", "singles", 8), [a, b, c] = e.leagues[0].ids; [0, 1].forEach((g) => { Core.setScore(e, a, b, g, 0, 15); Core.setScore(e, a, b, g, 1, 5); });
  const s = J([e.leagues, e.results, e.players]);
  act("del-player", a, false);
  ok(/結果も消えて/.test(asks[0]) && J([e.leagues, e.results, e.players]) === s, "リーグで結果のある人: 結果も消えると聞いてから");
  act("del-player", c, false);
  ok(asks.length === 1 && J([e.leagues, e.results, e.players]) === s, "リーグで結果のない人も、先に聞く");
  act("del-player", c);
  ok(Core.outcome(reload(e), a, b).winner === a && !e.leagues[0].ids.includes(c), "「はい」→ その人だけ外れて、ほかの結果は残る");
  const d = mk("league", "doubles", 6), [x, y] = d.leagues[0].ids; [0, 1].forEach((g) => { Core.setScore(d, x, y, g, 0, 15); Core.setScore(d, x, y, g, 1, 5); });
  const s2 = J([d.leagues, d.results, d.pairs]);
  act("del-player", d.pairs.find((q) => q.id === x).a, false);
  ok(/結果も消えて/.test(asks[0]) && J([d.leagues, d.results, d.pairs]) === s2, "リーグのダブルスで、結果のあるペアの片方: 先に聞く");
  act("pair-del", x, false);
  ok(/結果も消えて/.test(asks[0]) && J([d.leagues, d.results, d.pairs]) === s2, "リーグで結果のあるペアの「解除」: 先に聞く");
}
{ // ---- 表の中で動かす ----
  const e = mk("tournament", "singles", 8), m = ms(e); win(e, m[0]); win(e, m[1]);
  const s = J([e.bracket.slots, won(e)]), at = (id) => e.bracket.slots.indexOf(id), drop = (a, b, yes) => { asks = []; answer = yes; App.drops.slot(a, b); };
  const [i, j] = [at(m[0].a), at(m[2].a)];
  drop(i, j, false); ok(asks.length === 1 && J([e.bracket.slots, won(e)]) === s, "結果のある人を表でつかんで動かす: 先に聞く");
  drop(i, j, true); ok(won(e).length === 1, "「はい」→ 入れ替わって、その試合の結果が外れる");
  drop(i, j, true); ok(J([e.bracket.slots, won(e)]) === s, "元の場所に戻すと、結果もまた出る");
  drop(at(m[2].a), at(m[3].a), true); ok(!asks.length, "結果のない人どうしは、今までどおり聞かない");
  const l = mk("league", "singles", 8), [a, b, c] = l.leagues[0].ids; Core.setScore(l, a, b, 0, 0, 15); Core.setScore(l, a, b, 0, 1, 5);
  const s2 = J(l.leagues); answer = false; asks = []; App.drops.member(a, 1); App.Ch.move({ dataset: { id: a }, value: "-1" });
  ok(asks.length === 2 && J(l.leagues) === s2, "リーグで結果のある人を動かす・外す: 先に聞く");
  asks = []; App.drops.member(c, 1); ok(!asks.length && l.leagues[1].ids.includes(c), "結果のない人は、今までどおり動かせる");
}
{ // ---- 団体戦 ----
  const e = mk("tournament", "team", 4), n = ms(e)[0], m2 = ms(e)[1];
  Core.tieSetScore(e, n.a, n.b, 0, 0, 0, 15); Core.tieSetScore(e, n.a, n.b, 0, 0, 1, 9); Core.tieSyncAny(e, n.a, n.b);
  const of = (id) => e.players.filter((p) => "T_" + p.school === id), L = of(m2.a), s = J(e.bracket.slots);
  act("del-player", L[0].id); act("del-player", L[1].id);
  ok(!asks.length && J(e.bracket.slots) === s, "団体戦の選手を消しても、チームが残るあいだは今までどおり");
  act("del-player", L[2].id);
  ok(!asks.length && /消せません/.test(toasts[0]) && J(e.bracket.slots) === s && of(m2.a).length === 1, "チームの最後の1人は、結果が入った表では消せない");
  const A = of(n.a);
  change("p-school", A[0].id, "新しい高");
  ok(/変えられません/.test(toasts[0]) && A[0].school === n.a.slice(2), "結果が入ったあとは、チームの名前が変わる直し方を止める");
  change("p-school", A[0].id, n.b.slice(2));
  ok(!toasts.length && A[0].school === n.b.slice(2) && J(e.bracket.slots) === s, "もうあるほかのチームへ移すのは、今までどおりできる");
  const f = mk("tournament", "team", 4), t0 = f.bracket.slots[0], F = f.players.filter((p) => "T_" + p.school === t0);
  change("p-school", F[0].id, "新しい高"); change("p-school", F[1].id, "新しい高");
  ok(!asks.length && f.bracket.slots[0] === t0, "結果がない団体戦: 学校名は直せる");
  answer = false; change("p-school", F[2].id, "新しい高");
  ok(asks.length === 1 && F[2].school === t0.slice(2) && f.bracket.slots[0] === t0, "最後の1人で、表から外れることを先に聞く");
}
{ // ---- 決勝の枠(予選が終わる前のトーナメント) ----
  const t = "TF1", taikai = { id: t, name: "見本", venue: "" };
  App.events()["S" + t] = Core.blankEvent({ id: "S" + t, mode: "league", type: "singles", name: "見本", tkShell: true, taikai });
  const pre = Core.blankEvent({ id: "PRE", mode: "league", type: "singles", name: "予選", cat: "予選", games: 3, points: 15, taikai });
  for (let i = 0; i < 6; i++) pre.players.push({ id: "fp" + i, name: "予選選手" + i, school: "ABCD"[i % 4] + "高", level: 3 });
  Core.autoAssign(pre, 1);
  // Aリーグ(index 0)だけ終わらせる
  const aIds = pre.leagues[0].ids;
  aIds.forEach((a, i) => aIds.slice(i + 1).forEach((b) => [0, 1].forEach((g) => { Core.setScore(pre, a, b, g, 0, 15); Core.setScore(pre, a, b, g, 1, 5); })));
  App.events().PRE = pre;
  const fin = Core.blankEvent({ id: "FIN", mode: "tournament", type: "singles", name: "決勝", cat: "決勝", games: 3, points: 15, taikai });
  Core.buildFrame(fin, [2, 2], 1, 1);
  Core.fillFrame(fin, pre);
  App.events().FIN = fin; App.setCurrent("FIN"); App.ui.view = "event"; App.ui.taikaiId = t; App.ui.sel = []; App.ui.confirm = null;
  App.Store.save(pre); App.Store.save(fin);
  const firstId = fin.bracket.slots.find(Boolean), firstAt = fin.bracket.slots.indexOf(firstId);
  act("del-player", firstId, false);
  ok(asks.length === 1 && fin.bracket && fin.bracket.slots[firstAt] === firstId, "決勝の枠(結果なし・2枠埋まり/2枠待ち): 先に聞く。「いいえ」ならそのまま");
  act("del-player", firstId);
  ok(!!fin.bracket && fin.bracket.slots[firstAt] === null && fin.bracket.slots.filter(Boolean).length === 1, "決勝の枠: 1人消しても、待ち枠が残っているので表は消えない(枠だけ空き)");
  ok(Core.frameLeft(fin).left === 2, "決勝の枠: 消した枠は「Aリーグ◯位」に戻らず、残りの待ち枠はそのまま");
  Core.fillFrame(fin, pre);
  ok(fin.bracket.slots[firstAt] === null, "決勝の枠: fillFrameし直しても、消した枠が復活しない");
}
{ // ---- 練習試合は今までどおり ----
  const e = Core.blankEvent({ id: "PR", mode: "practice", type: "singles", name: "練習" }); for (let i = 0; i < 4; i++) e.players.push({ id: "q" + i, name: "選手" + i, school: "A高", level: 3 });
  App.events().PR = e; App.setCurrent("PR"); act("del-player", "q0");
  ok(!asks.length && e.players.length === 3, "練習試合: 試合に入っていない人は、そのまま消える");
}
finish();
