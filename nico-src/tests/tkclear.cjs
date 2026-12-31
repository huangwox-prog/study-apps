// 大会の種目: 「組み合わせを消して選び直す」(12/31)。確かめてから消す・選手は残る・対戦方式を変えられる
// jsdom: node tests/prepare.mjs のあと JSDOM=…/node_modules/jsdom node tests/tkclear.cjs tests/site/clear/plain.html
const { JSDOM, VirtualConsole } = require(process.env.JSDOM || "jsdom");
const fs = require("fs");
const vc = new VirtualConsole(), errs = [];
vc.on("jsdomError", (e) => { if (!/Not implemented/.test(e.message)) errs.push(e.message); });
const dom = new JSDOM(fs.readFileSync(process.argv[2], "utf8"), { runScripts: "dangerously", pretendToBeVisual: true, url: "http://localhost/clear/plain.html", virtualConsole: vc, beforeParse(w) { w.scrollTo = () => {}; w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} }); } });
let ng = 0;
const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  await wait(300);
  const w = dom.window, d = w.document, App = w.App, q = (s) => d.querySelector(s);
  App.A["sample-taikai"]();
  await wait(300);
  const kids = Object.values(App.events()).filter((x) => !x.tkShell);
  ok(kids.length > 0, "見本の大会に種目がある " + kids.length);
  for (const mode of ["tournament", "league"]) {
    const k = kids.find((x) => x.mode === mode && x.type !== "team");
    if (!k) { ok(false, mode + " の種目がない"); continue; }
    App.A["open-event"]({ dataset: { id: k.id } });
    await wait(50);
    const n = App.ev().players.length, had = !!App.ev().bracket || (App.ev().leagues || []).length > 0;
    ok(had && q('[data-action="tk-clear"]'), mode + ": 組み合わせがあるとボタンが出る");
    q('[data-action="tk-clear"]').click();
    await wait(30);
    ok(!!App.ev().bracket || App.ev().leagues.length > 0, mode + ": 1回押しただけでは消えない");
    ok(q('[data-action="tk-clear-yes"]'), mode + ": 確かめる");
    q('[data-action="tk-clear-yes"]').click();
    await wait(50);
    const e = App.ev();
    ok(!e.bracket && !(e.leagues || []).length && !Object.keys(e.results || {}).length, mode + ": 消えた");
    ok(e.players.length === n, mode + ": 選手は残る " + n);
    ok(!q('[data-action="tk-clear"]'), mode + ": 消したあとはボタンが出ない");
  }
  ok(!errs.length, "エラーなし " + errs.join(" / "));
  console.log(ng ? "NG " + ng : "ALL OK");
  process.exit(ng ? 1 : 0);
})();
