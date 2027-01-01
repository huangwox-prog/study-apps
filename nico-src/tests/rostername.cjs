// 名簿の貼り付け: 「相川 美緒」の下の名前を学校にしない・名字と名前が別の列のExcel(1/1)
const { ok, finish, sleep, openDom } = require("./lib/dom.cjs");
const K = ["相川 美緒", "石田 楓", "上野 沙羅", "江口 凛", "大森 結衣", "加藤 奈々", "木下 花", "小西 真央"], N = K.map((x, i) => x.split(" ")[0] + " " + ["みお", "かえで", "さら", "りん", "ゆい", "なな", "はな", "まお"][i]);
const S = (i) => (i < 4 ? "青空高校" : "若葉高校"), T = (i) => (i < 4 ? "青空" : "若葉"), fam = (n) => n.split(" ")[0], J = (a) => a.join("\n");
// [説明, 貼る字, 1人目, 人数, ペア, 学校の数, 選ぶ欄で今選ばれている物, 押すもの]
const cases = [
  ["名字 名前", J(K), "相川 美緒/", 8, 0, 1, "下の名前"],
  ["全角の空白", J(K.map((n) => n.replace(" ", "　"))), "相川 美緒/", 8, 0, 1, "下の名前"],
  ["同じ下の名前がいても名前", J([...K.slice(0, 6), "佐藤 楓", "鈴木 凛"]), "相川 美緒/", 8, 0, 1, "下の名前"],
  ["選び直すと学校", J(K), "相川/美緒", 8, 0, 8, "下の名前", "school"],
  ["名字 学校(高校つき)", J(K.map((n, i) => fam(n) + " " + S(i))), "相川/青空高校", 8, 0, 2, ""],
  ["名字 学校(高校なし)", J(K.map((n, i) => fam(n) + " " + T(i))), "相川/青空", 8, 0, 2, "学校・チーム"],
  ["姓名 学校", J(K.map((n, i) => n + "　" + T(i))), "相川 美緒/青空", 8, 0, 2, ""],
  ["ペア・学校", "相川・石田　青空高校\n上野・江口　青空高校", "相川/青空高校", 4, 2, 1, ""],
  ["Excel 名字|名前(かな)|学校", J(N.map((n, i) => [...n.split(" "), S(i)].join("\t"))), "相川 みお/青空高校", 8, 0, 2, "下の名前"],
  ["Excel 姓|名|学校(見出し)", "姓\t名\t学校\n" + J(K.map((n, i) => [...n.split(" "), S(i)].join("\t"))), "相川 美緒/青空高校", 8, 0, 2, ""],
  ["Excel 漢字どうしは今までどおりペア", J(K.map((n, i) => [...n.split(" "), S(i)].join("\t"))), "相川/青空高校", 16, 8, 2, "2人目"],
  ["Excel 漢字どうしも、選び直せば名前", J(K.map((n, i) => [...n.split(" "), S(i)].join("\t"))), "相川 美緒/青空高校", 8, 0, 2, "2人目", "mei"],
  ["Excel 1人目|2人目", "1人目\t2人目\t学校\n相川 美緒\t石田 楓\t青空高校", "相川 美緒/青空高校", 2, 1, 1, ""],
];
(async () => {
  const { w, q, qa, click, errs } = openDom();
  await sleep(1500);
  click(q('[data-action="pick-mode"][data-mode="practice"]')); click(q('form[data-form="create"] button[type=submit]')); await sleep(50);
  click(q('[data-action="add-mode"][data-k="paste"]'));
  for (const [label, text, first, n, np, ns, on, pick] of cases) {
    const e = w.App.ev(); e.players.length = 0; e.pairs.length = 0; w.App.ui.imp = null;
    const box = q("#paste-box"); box.value = text; box.dispatchEvent(new w.Event("input", { bubbles: true }));
    const cur = q(".imp-two .on") ? q(".imp-two .on").textContent : "";
    if (pick) click(q(`[data-action="imp-two"][data-k="${pick}"]`));
    click(q('[data-action="imp-go"]'));
    const p = e.players, got = [`${p[0].name}/${p[0].school}`, p.length, e.pairs.length, new Set(p.map((x) => x.school)).size, cur];
    ok(JSON.stringify(got) === JSON.stringify([first, n, np, ns, on]), label + " → " + got.join(" "));
  }
  // もう入っている学校と同じ言葉なら、1人だけでも学校
  const e = w.App.ev(); e.players.length = 0; e.pairs.length = 0; e.players.push({ id: "x", name: "山本 空", school: "青空", level: 3 });
  const box = q("#paste-box"); box.value = "相川 青空"; box.dispatchEvent(new w.Event("input", { bubbles: true })); click(q('[data-action="imp-go"]'));
  ok(e.players[1].name === "相川" && e.players[1].school === "青空", "もう入っている学校なら、1人だけ貼っても学校");
  ok(!errs.length, "エラーなし " + errs.join(" / "));
  await finish();
})();
