// 当日の進み具合の表(2027-01-02): 全部の試合が1回ずつ・色分け・遅れ・今の線・押すと点数(部品なしで動く)
const { ok, finish } = require("./lib/check.cjs");
const w = require("./lib/html.cjs")(), { App, Core } = w;
App.Store.save = () => {};
const SCH = ["桜高", "青葉高", "若葉高", "緑高", "<星>高"], today = Core.today();
const base = (x) => Core.blankEvent(Object.assign({ date: today, taikai: { id: "T", name: "見本", venue: "" }, games: 1, points: 21 }, x));
const hhmm = (min) => { const d = new Date(Date.now() + min * 60000); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
const mk = (plan, date) => {
  Object.keys(App.events()).forEach((k) => delete App.events()[k]);
  App.events().SH = base({ id: "SH", mode: "league", type: "singles", tkShell: true, restMin: 15, plan: Object.assign({ start: "09:00", courts: 4, matchMin: 20, teamMin: 60, lunch: "", lunchMin: 45 }, plan) });
  const a = base({ id: "A", mode: "tournament", type: "singles", name: "男", cat: "男子", catOrder: 1 }), b = base({ id: "B", mode: "league", type: "singles", name: "女", cat: "女子", catOrder: 2 });
  for (let i = 0; i < 8; i++) a.players.push({ id: "a" + i, name: "選手 " + i, school: SCH[i % 5], level: 3 });
  for (let i = 0; i < 6; i++) b.players.push({ id: "b" + i, name: "女 " + i, school: SCH[i % 5], level: 3 });
  Core.buildBracket(a, 3); b.leagues = [{ id: "g", ids: ["b0", "b1", "b2"] }, { id: "h", ids: ["b3", "b4", "b5"] }];
  App.events().A = a; App.events().B = b; if (date) Object.values(App.events()).forEach((e) => (e.date = date));
  Object.assign(App.ui, { view: "taikai", taikaiId: "T", tkPlanOpen: true, tkPlanTab: "now", tkPlanEdit: "", tkPlanNow: false });
  return { a, b };
};
const n = (h, s) => (h.match(new RegExp(`class="pg-c is-${s}"`, "g")) || []).length, sum = (h, s) => +(new RegExp(`pg-k is-${s}"><i></i>[^<]*<b>(\\d+)`).exec(h) || [])[1];
{
  const { a, b } = mk({}), total = App.tkMatchesOf("T").length; let h = App.tkPlanHTML("T");
  ok((h.match(/class="pg-c /g) || []).length === total && total === 13, `全部の試合が1回ずつ出る(${total}試合)`);
  ok(n(h, "next") === 10 && n(h, "wait") === 3 && sum(h, "next") === 10 && sum(h, "done") === 0, "始まる前: 相手が決まっている10試合が「次にできる」、3試合が「相手待ち」。数も同じ");
  ok(!h.includes("<星>") && /data-action="run-open" data-id="A"/.test(h) && !/<button class="pg-c is-wait/.test(h), "相手が決まった試合だけ押せる");
  const ms = Core.bracketMatches(Core.bracketState(a)), m1 = ms[0], m2 = ms[1];
  Core.setBWin(a, m1, m1.a); a.fin = { ["b:" + m1.mid]: Date.now() }; a.lv = { ["b:" + m2.mid]: true }; a.ct = { ["b:" + m2.mid]: "3" };
  App.tkMatchesOf("T"); h = App.tkPlanHTML("T");
  ok(n(h, "done") === 1 && n(h, "live") === 1 && /class="w">選手/.test(h), "終わった試合は灰色で勝った人が太字、試合中は別の色");
  ok(h.includes("<i>3コート</i>"), "予定とちがうコートで始めた試合には、そのコートを書く");
  const m5 = Core.bracketMatches(Core.bracketState(a)).find((x) => x.num === 5);
  Core.setBWin(a, m2, m2.a); a.fin["b:" + m2.mid] = Date.now(); h = App.tkPlanHTML("T");
  ok(n(h, "rest") === 1 && m5.num === 5, "勝ったばかりの2人の次の試合は「休み・かけもち」");
  a.restMin = 0; h = App.tkPlanHTML("T"); ok(n(h, "rest") === 0, "休みが終わると「次にできる」");
}
{
  const m = new Date(), min = m.getHours() * 60 + m.getMinutes();
  if (min > 70 && min < 1400) {
    mk({ start: hhmm(-35) }); let h = App.tkPlanHTML("T");
    ok((h.match(/分遅れ<\/small>/g) || []).length === 4 && /3[56]分遅れ/.test(h) && h.includes('class="pg-now"'), "35分前に始まるはずで、まだ1試合もしていないと、どのコートも35分遅れ・今の線が出る");
    mk({ start: hhmm(20) }); h = App.tkPlanHTML("T"); ok(!/遅れ/.test(h), "まだ始まる時刻の前なら、遅れは出さない");
  }
  mk({ start: hhmm(-35) }, "2027-02-20"); const h = App.tkPlanHTML("T");
  ok(!/遅れ/.test(h) && !h.includes('class="pg-now"'), "大会の日でなければ、遅れも今の線も出さない");
}
{
  const { a } = mk({}); App.events().SH.plan.fix = App.tkPlanMove("T", "A|b:" + Core.bracketMatches(Core.bracketState(a))[0].mid, "13:00", "3").fix;
  ok(/title="13:00 3コート 男子 第1試合/.test(App.tkPlanHTML("T")), "手で直したタイムテーブルの場所に出る");
  App.ui.tkPlanTab = "plan"; ok(App.tkPlanHTML("T").includes('class="tk-pt plan-t"') && !App.tkPlanHTML("T").includes("pg-wrap"), "「試合の予定」は今までどおり");
  Object.keys(App.events()).forEach((k) => k !== "SH" && delete App.events()[k]); App.ui.tkPlanTab = "now"; ok(App.tkPlanHTML("T").includes("組み合わせを作ると"), "組み合わせがないときは一言だけ");
}
finish();
