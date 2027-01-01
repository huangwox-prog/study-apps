// 学校を書かない名簿でも「同じ学校でペアを自動作成」でペアができる(1/1)。押したときだけ。1人でも学校があれば、学校が空の人は今までどおり組まない
const { ok, finish, sleep, openDom } = require("./lib/dom.cjs");
const F = ["相川", "石田", "上野", "江口", "大森", "加藤", "木下", "小西"], G = ["美緒", "楓", "沙羅", "凛", "結衣", "奈々", "花", "真央"], J = (a) => a.join("\n");
(async () => {
  const { w, q, click, errs } = openDom();
  await sleep(1500);
  const start = async (text) => {
    w.App.ui.screen = "home"; w.App.render();
    if (!q('[data-action="pick-mode"][data-mode="practice"]')) click(q('[data-action="home"]'));
    await sleep(30);
    click(q('[data-action="pick-mode"][data-mode="practice"]')); await sleep(50);
    click(q('[data-action="add-mode"][data-k="paste"]'));
    const box = q("#paste-box"); box.value = text; box.dispatchEvent(new w.Event("input", { bubbles: true })); click(q('[data-action="imp-go"]'));
    click(q('[data-action="tab"][data-tab="rounds"]') || [...w.document.querySelectorAll("nav button")].find((b) => /^対戦/.test(b.textContent.trim()))); await sleep(50);
    return w.App.ev();
  };
  const make = async () => { click(q('[data-action="auto-pairs"]')); await sleep(80); return w.App.ev(); };
  // 名前だけの8人
  let e = await start(J(F.map((f, i) => f + " " + G[i])));
  ok(e.players.length === 8 && e.players.every((p) => !p.school) && e.players[0].name === "相川 美緒", "名前だけの8人が、学校なしで入る " + e.players[0].name);
  ok(e.pairs.length === 0, "押すまでペアは作られない");
  ok(q('[data-action="first-round"]').disabled, "ペアもシングルスも決めていないと「1回転目を作成」は今までどおり押せない");
  e = await make();
  ok(e.pairs.length === 4, "「同じ学校でペアを自動作成」で4組 " + e.pairs.length);
  click(q('[data-action="first-round"]')); await sleep(150);
  e = w.App.ev(); ok(e.practice.rounds.length === 1 && e.practice.rounds[0].matches.length === 2, "1回転目まで進む(2試合)");
  ok([...w.document.querySelectorAll(".mt-sch")].length === 2 && [...w.document.querySelectorAll(".mt-sch")].every((x) => x.innerHTML === ""), "両方とも学校なしなら、対戦表に「vs」だけ残らない");
  // 学校つき
  e = await start(J(F.map((f, i) => f + " " + G[i] + "　" + (i < 4 ? "青空高校" : "若葉高校"))));
  e = await make();
  const S = (id) => e.players.find((p) => p.id === id).school;
  ok(e.pairs.length === 4 && e.pairs.every((p) => S(p.a) === S(p.b)), "学校つきは、今までどおり同じ学校どうし " + e.pairs.length);
  // 学校がある人とない人が混ざる
  e.pairs.length = 0; e.players.slice(0, 4).forEach((p) => (p.school = "")); w.App.render();
  e = await make();
  ok(e.pairs.length === 2 && e.pairs.every((p) => S(p.a) && S(p.b)), "混ざっているとき、学校が空の人は組まない " + e.pairs.length);
  // ペア書き
  e = await start("相川・石田　青空高校\n上野・江口　若葉高校");
  ok(e.players.length === 4 && e.pairs.length === 2, "ペア書きの名簿は今までどおり2組");
  e = await make(); ok(e.pairs.length === 2, "もう組んだ人は組み直さない");
  ok(!errs.length, "エラーなし " + errs.join(" / "));
  await finish();
})();
