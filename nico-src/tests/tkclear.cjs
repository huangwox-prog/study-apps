// 大会の種目: 「組み合わせを消して選び直す」(12/31)。確かめてから消す・選手は残る・対戦方式を変えられる
const { ok, finish, sleep, openDom } = require("./lib/dom.cjs");
const { w, errs, q } = openDom();
(async () => {
  await sleep(300);
  const App = w.App;
  App.A["sample-taikai"]();
  await sleep(300);
  const kids = Object.values(App.events()).filter((x) => !x.tkShell);
  ok(kids.length > 0, "見本の大会に種目がある " + kids.length);
  for (const mode of ["tournament", "league"]) {
    const k = kids.find((x) => x.mode === mode && x.type !== "team");
    if (!k) { ok(false, mode + " の種目がない"); continue; }
    App.A["open-event"]({ dataset: { id: k.id } });
    await sleep(50);
    const n = App.ev().players.length, had = !!App.ev().bracket || (App.ev().leagues || []).length > 0;
    ok(had && q('[data-action="tk-clear"]'), mode + ": 組み合わせがあるとボタンが出る");
    q('[data-action="tk-clear"]').click();
    await sleep(30);
    ok(!!App.ev().bracket || App.ev().leagues.length > 0, mode + ": 1回押しただけでは消えない");
    ok(q('[data-action="tk-clear-yes"]'), mode + ": 確かめる");
    q('[data-action="tk-clear-yes"]').click();
    await sleep(50);
    const e = App.ev();
    ok(!e.bracket && !(e.leagues || []).length && !Object.keys(e.results || {}).length, mode + ": 消えた");
    ok(e.players.length === n, mode + ": 選手は残る " + n);
    ok(!q('[data-action="tk-clear"]'), mode + ": 消したあとはボタンが出ない");
  }
  ok(!errs.length, "エラーなし " + errs.join(" / "));
  finish();
})();
