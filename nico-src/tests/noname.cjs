// 「練習試合」を押したらすぐ作る(1/1): 日付の名前・鉛筆・空のまま離れたら残らない・何か変えたら残る・前からある空の試合は消さない・リーグ戦は今までどおり
const { ok, finish, sleep, openDom } = require("./lib/dom.cjs");
(async () => {
  const { w, errs, q, qa, click, change } = openDom();
  await sleep(300);
  const A = w.App, evs = () => Object.values(A.events()), saved = () => Object.values(JSON.parse(w.localStorage.getItem("arca-league-v1") || "{}")),
    home = () => { A.A.home(); },
    press = async () => { home(); click(q('.make-grid [data-action="pick-mode"][data-mode="practice"]')); await sleep(20); return A.ev(); };
  const D = new Date(), md = (d) => `${d.getMonth() + 1}月${d.getDate()}日の練習試合`, base = md(D);
  /* 前からある空の試合(本物の先生の分のつもり) */
  A.newEvent("practice", "前からある空の試合", "singles");
  const old = A.ev().id, n0 = evs().length;
  let e = await press();
  ok(!q('form[data-form="create"]') && A.ui.view === "event" && A.ui.tab === "players" && !!q("#new-name"), "1回押すと、名前の画面を出さずに選手の画面");
  ok(e.name === base && e.mode === "practice" && e.games === 3 && e.points === 15 && e.date === w.eval("Core.today()"), "日付の名前・15点3ゲーム " + e.name);
  ok(!saved().some((x) => x.id === e.id), "何も変えないうちは保存しない");
  for (const t of ["rounds", "pstats", "players"]) { click(q(`[data-action="tab"][data-tab="${t}"]`)); await sleep(20); }
  ok(A.ui.fresh === e.id, "タブを見て回っただけでは保存しない");
  home(); await sleep(20);
  ok(evs().length === n0 && !q(".hero") && !q(".page").textContent.includes(base), "ホームに戻ると残らない");
  for (let i = 0; i < 3; i++) await press();
  home();
  ok(evs().length === n0 && !!A.events()[old] && saved().some((x) => x.id === old), "3回押しても増えない・前からある空の試合はそのまま");
  /* 名前を変えたら残る */
  e = await press();
  const pen = q(".hn-pen");
  ok(!!pen && pen.getAttribute("aria-label") === "名前を変える", "名前の横に鉛筆");
  click(pen);
  const nm = q("#ev-name");
  ok(w.document.activeElement === nm && nm.selectionStart === 0 && nm.selectionEnd === nm.value.length, "鉛筆で名前の欄が選ばれる");
  change(nm, "春の部内戦");
  ok(A.ev().name === "春の部内戦" && saved().some((x) => x.name === "春の部内戦"), "名前を変えると保存される");
  ok(q("#ev-switch option:checked").textContent.includes("春の部内戦"), "上の切り替えの欄の名前も変わる");
  home();
  ok(evs().length === n0 + 1, "名前を変えた試合はホームに残る");
  /* 選手を入れたら残る。同じ日の2つ目は(2) */
  e = await press();
  q('form[data-form="add-player"] [name=name]').value = "あおき"; q('form[data-form="add-player"] [name=school]').value = "東高校";
  q('form[data-form="add-player"]').dispatchEvent(new w.Event("submit", { bubbles: true, cancelable: true })); await sleep(20);
  ok(A.ev().players.length === 1 && saved().some((x) => x.id === e.id), "選手を1人入れると保存される");
  e = await press();
  ok(e.name === base + "(2)", "同じ日の2つ目 " + e.name);
  /* 打ちかけの字があれば残す */
  q('form[data-form="add-player"] [name=name]').value = "いし";
  home();
  ok(saved().some((x) => x.id === e.id), "名前を打ちかけで離れたときは残す");
  /* 日付を変えると、日付の名前も合う。自分で付けた名前は変えない */
  e = await press();
  change(q('[data-change="ev-date"]'), "2027-02-06");
  ok(A.ev().name === "2月6日の練習試合" && A.ev().date === "2027-02-06", "日付を変えると名前の日付も合う " + A.ev().name);
  change(q("#ev-name"), "西高校と"); change(q('[data-change="ev-date"]'), "2027-02-07");
  ok(A.ev().name === "西高校と", "自分で付けた名前は日付を変えてもそのまま");
  /* 上の切り替えの欄でほかの試合へ移る */
  e = await press(); change(q("#ev-switch"), old); ok(A.ev().id === old && !A.events()[e.id], "切り替えの欄で前の試合へ移っても、空の試合は残らない");
  /* 設定から消す */
  e = await press(); const n1 = evs().length;
  A.A["ask-del-event"](); A.A["del-event"](); ok(evs().length === n1 - 1 && !A.ui.fresh, "作ってすぐ「このデータを消す」でも消える");
  /* ブラウザの「戻る」 */
  e = await press(); w.history.back(); await sleep(80);
  ok(A.ui.view === "home" && !A.events()[e.id], "ブラウザの「戻る」でも残らない");
  /* ダブルクリック */
  home(); const card = q('.make-grid [data-action="pick-mode"][data-mode="practice"]'); click(card);
  q('[data-action="toggle-export"]').dispatchEvent(new w.MouseEvent("click", { bubbles: true, detail: 2 }));
  ok(!A.ui.exportOpen, "ダブルクリックの2回目で、開いた画面のボタンを押さない");
  /* リーグ戦は今までどおり */
  home(); const n = evs().length; A.ui.createMode = "league"; A.render();
  ok(q('form[data-form="create"] [name=name]').required, "リーグ戦の名前は必須のまま");
  q('form[data-form="create"] [name=name]').value = "部内リーグ"; click(q('form[data-form="create"] button[type=submit]')); await sleep(20);
  ok(evs().length === n + 1 && !q(".hn-pen"), "リーグ戦は今までどおり作れて、鉛筆は出ない");
  ok(!errs.length, "画面のエラーなし " + errs.join(" / "));
  await finish();
})();
