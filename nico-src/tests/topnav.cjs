// 練習試合の「選手・対戦・成績」(スマホ・iPad縦)が、上の帯(ナビ)の中にある(しだ 1/1)。画面なし(jsdom)
const { ok, finish, sleep, openDom } = require("./lib/dom.cjs");
(async () => {
  let phone = true;
  const { w, D, errs, q, qa, click } = openDom({ before: (w) => { w.matchMedia = (m) => ({ matches: phone && /max-width: 600px/.test(m), addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }); } });
  await sleep(400);
  ok(!q(".p-bnav") && !q(".nav.has-pb"), "はじめの画面には出ない");
  w.App.A.sample({ dataset: { type: "practice64" } });
  for (let i = 0; i < 80 && !q(".pr-shell"); i++) await sleep(50);
  const e = w.App.ev(), txt = () => qa(".p-bnav-b").map((b) => b.textContent.replace(/\s/g, "")).join("|");
  ok(qa(".p-bnav").length === 1 && !!q("#app > .nav.has-pb > .p-bnav"), "3つのボタンは上の帯の中に1組だけ");
  ok(txt() === `選手${e.players.length}人|対戦${e.practice.rounds.length}回転|成績0/0試合`, "人数・回転・試合の数: " + txt());
  for (const k of ["rounds", "pstats", "players"]) {
    click(q(`.p-bnav-b[data-tab="${k}"]`));
    ok(w.App.ui.tab === k && qa(".p-bnav-b.on").length === 1 && q(".p-bnav-b.on").dataset.tab === k && q(".pr-shell").dataset.cur === k, `押すと「${k}」に切り替わり、色が付く`);
  }
  const typing = () => D.documentElement.classList.contains("p-typing"), name = q('form[data-form="add-player"] input[name="name"]') || q(".page input:not([type])");
  name.focus(); ok(typing(), "スマホ: 字を打つ欄に入ると、しまう印が付く");
  name.blur(); await sleep(250); ok(!typing(), "欄から出ると、もどる");
  const chk = q('.page input[type="checkbox"]');
  if (chk) { chk.focus(); ok(!typing(), "チェックの□では、しまわない"); chk.blur(); }
  phone = false; await sleep(200); name.focus(); ok(!typing(), "パソコン・iPad: 字を打っていても、しまわない"); name.blur();
  click(q('[data-action="home"]')); await sleep(50);
  ok(!q(".p-bnav"), "はじめの画面に戻ると出ない");
  w.App.A["sample-taikai"]({ dataset: {} }); await sleep(2500);
  ok(!q(".p-bnav"), "大会運営には出ない");
  ok(!errs.length, "画面のエラーなし " + errs.join(" / "));
  finish();
})();
