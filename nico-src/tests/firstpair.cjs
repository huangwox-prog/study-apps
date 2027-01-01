// 「1回転目を作成」でペアも一緒に作る・名前だけの名簿でもペアを自動で作れる(2027-01-01)
const { ok, finish, sleep, openDom } = require("./lib/dom.cjs");
(async () => {
  const { w, errs, q, click } = openDom();
  await sleep(300);
  const A = w.App.A, btn = () => q('#first-round [data-action="first-round"]'), toast = () => q("#toast").textContent;
  /** schools: 1人ずつの学校。edit(e) で、画面を出す前に手を加える */
  const open = (schools, edit = () => {}) => {
    w.App.newEvent("practice", "試し", "singles"); const e = w.App.ev();
    e.players = schools.map((s, i) => ({ id: "x" + i, name: "架空" + i, school: s, level: 3 })); edit(e);
    w.App.commit(); w.App.ui.tab = "rounds"; w.App.render(); return e;
  };
  const go = async () => { A["first-round"](btn()); await sleep(80); return w.App.ev(); };
  const S = (o) => Object.entries(o).flatMap(([k, n]) => Array(n).fill(k));
  const ids = (e) => e.pairs.map((p) => [p.a, p.b].sort().join("+")).sort().join(",");
  const plays = (e, r = 0) => e.practice.rounds[r].matches.flatMap((m) => [...m.a, ...m.b]).filter(Boolean);
  const sch = (e, id) => e.players.find((p) => p.id === id).school;

  let e = open(S({ あさひ: 4, みどり: 4 }));
  ok(!btn().disabled && /ペアを4組作って/.test(q("#first-round").textContent), "だれも決めていないとき: 押せる・ペアも作ると書いてある");
  ok(!!q('#first-round [data-action="auto-pairs"]'), "「同じ学校でペアを自動作成」は残っている");
  e = await go();
  ok(e.pairs.length === 4 && e.pairs.every((p) => sch(e, p.a) === sch(e, p.b)), "同じ学校のペアが4組 " + ids(e));
  ok(e.practice.rounds.length === 1 && e.practice.rounds[0].matches.length === 2 && new Set(plays(e)).size === 8, "2試合・8人全員が1回ずつ");
  ok(e.practice.rounds[0].matches.every((m) => sch(e, m.a[0]) !== sch(e, m.b[0])), "別の学校と当たる");
  ok(/ペア4組・2試合/.test(toast()), "知らせ " + toast());
  const p1 = ids(e); e = await go();
  ok(ids(e) === p1 && e.practice.rounds.length === 2, "2回転目は今までどおり(ペアは変わらない)");

  // ボタンで先にペアを作ったときと、できるペアが同じ
  e = open(S({ あさひ: 5, みどり: 4, 北: 3 })); A["auto-pairs"](q('#first-round [data-action="auto-pairs"]')); const man = ids(w.App.ev());
  e = open(S({ あさひ: 5, みどり: 4, 北: 3 }));
  ok(/あまる2人は「出場しない」のまま/.test(q("#first-round").textContent), "奇数の学校: あまる人数を先に出す");
  e = await go(); ok(ids(e) === man && e.pairs.length === 5, "ボタンで作ったペアと同じ " + man);

  // 先生が決めたものには手を出さない
  e = open(S({ あさひ: 4, みどり: 4 }), (e) => w.eval("Core").makePair(e, "x0", "x1"));
  ok(!/ペアを\d+組作って/.test(q("#first-round").textContent), "手で1組だけ: 一緒に作るとは書かない");
  await go(); e = w.App.ev(); ok(ids(e) === "x0+x1", "手で作ったペアだけのまま、足さない " + ids(e));
  e = open(S({ あさひ: 4, みどり: 4 }), (e) => { e.players.forEach((p) => (p.single = true)); });
  e = await go(); ok(!e.pairs.length && e.practice.rounds[0].matches.length === 4, "全員シングルスならペアを作らない");
  e = open(S({ あさひ: 4, みどり: 4 }), (e) => { e.players[0].single = e.players[4].single = true; });
  e = await go(); ok(!e.pairs.length && plays(e).length === 2, "出る人を2人だけ決めたとき: その2人だけ");

  // 2回転目から後ろで全員「出場しない」に戻したときは、今までどおり押せない
  e = open(S({ あさひ: 4, みどり: 4 })); await go(); A["all-out"](); await sleep(20);
  ok(btn().disabled && !w.App.ev().pairs.length, "2回転目で全員を「出場しない」に戻したら、押せない");

  // 名前だけの名簿
  e = open(S({ "": 8 }));
  ok(!btn().disabled, "名前だけの名簿でも押せる");
  e = await go(); ok(e.pairs.length === 4 && e.practice.rounds[0].matches.length === 2 && new Set(plays(e)).size === 8, "名前だけ: ペア4組・2試合・全員");
  for (let i = 0; i < 2; i++) e = await go();
  ok(e.practice.rounds.length === 3 && new Set(e.practice.rounds.map((r) => r.matches.map((m) => [m.a, m.b].map((x) => x.slice().sort().join("")).sort().join("v")).sort().join("/"))).size === 3, "名前だけ: 3回転とも相手がちがう");
  e = open(S({ "": 8 })); A["auto-pairs"](q('#first-round [data-action="auto-pairs"]')); ok(w.App.ev().pairs.length === 4, "名前だけ: 自動作成のボタンでも4組");
  e = open(["あさひ", "あさひ", "あさひ", "あさひ", "", "", "", ""]); A["auto-pairs"](q('#first-round [data-action="auto-pairs"]')); e = w.App.ev();
  ok(ids(e).length && e.pairs.length === 2 && e.pairs.every((p) => sch(e, p.a) === "あさひ"), "学校がある人とまざるときは、空の人は今までどおり組まない " + ids(e));

  // 組めないとき
  open(["あ", "い", "う", "え"]); ok(btn().disabled, "どの学校も1人ずつなら、今までどおり先に決めてもらう");
  open(["あ", "あ", "い"]); ok(btn().disabled, "1組しかできないときも同じ");

  // 会場を分けた日: いま見ている会場の人だけで組む
  e = open(S({ あさひ: 4, みどり: 4 }), (e) => { e.players.push(...["あさひ", "あさひ", "みどり", "みどり"].map((s, i) => ({ id: "y" + i, name: "別" + i, school: s, level: 3 }))); });
  A["first-round"](btn()); await sleep(80); // 分けない日の基準(12人)
  ok(w.App.ev().pairs.length === 6, "会場を分けない日は全員 " + w.App.ev().pairs.length);
  const C = w.eval("Core"), real = C.venueMembers;
  e = open(S({ あさひ: 4, みどり: 4 }), (e) => { e.players.push(...["あさひ", "あさひ", "みどり", "みどり"].map((s, i) => ({ id: "y" + i, name: "別" + i, school: s, level: 3 }))); });
  C.venueMembers = () => new Set(["x0", "x1", "x2", "x3", "x4", "x5", "x6", "x7"]); w.App.render();
  e = await go(); C.venueMembers = real;
  ok(e.pairs.length === 4 && !/y/.test(ids(e)), "会場を分けた日は、その会場の人だけ " + ids(e));
  ok(!errs.length, "画面のエラーなし " + errs.join(" / "));
  await finish();
})();
