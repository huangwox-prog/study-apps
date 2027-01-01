// 練習試合は名前を入れなくても作れる(1/1): 日付の名前・同じ日の2つ目・名前を入れたときは今までどおり・リーグ戦は必須のまま
const { ok, finish, sleep, openDom } = require("./lib/dom.cjs");
(async () => {
  const { w, errs, q, click } = openDom();
  await sleep(300);
  const names = () => Object.values(w.App.events()).map((x) => x.name),
    form = (mode) => { w.App.ui.view = "home"; w.App.ui.createMode = mode; w.App.render(); return q('form[data-form="create"]'); },
    make = async (mode, name) => { const f = form(mode); f.querySelector("[name=name]").value = name; click(f.querySelector("button[type=submit]")); await sleep(30); return w.App.ev(); };
  const D = new Date(), base = `${D.getMonth() + 1}月${D.getDate()}日の練習試合`;
  ok(!form("practice").querySelector("[name=name]").required, "練習試合の名前は必須ではない");
  ok(form("practice").textContent.includes(`「${base}」になります`), "空のままのときの名前を、作る前に見せる");
  let e = await make("practice", "");
  ok(e.name === base && e.mode === "practice" && e.games === 3 && e.points === 15 && e.date === w.eval("Core.today()"), "空のまま作ると日付の名前 " + e.name);
  ok(w.App.ui.tab === "players" && !!q("#new-name"), "作ったあとは今までどおり選手の画面");
  ok(form("practice").textContent.includes(`「${base}(2)」になります`), "2つ目は(2)と見せる");
  e = await make("practice", "");
  ok(e.name === base + "(2)", "同じ日の2つ目 " + e.name);
  e = await make("practice", "  　");
  ok(e.name === base + "(3)", "空白だけも空とみなす " + e.name);
  e = await make("practice", " 春の部内戦 ");
  ok(e.name === "春の部内戦", "名前を入れたときはその名前");
  const n = names().length;
  ok(form("league").querySelector("[name=name]").required, "リーグ戦の名前は必須のまま");
  await make("league", "");
  ok(names().length === n, "リーグ戦は空だと作れない");
  ok(!errs.length, "画面のエラーなし " + errs.join(" / "));
  await finish();
})();
