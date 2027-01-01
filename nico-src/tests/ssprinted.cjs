// 審判用紙の「刷った」印: まとめて印刷は、まだの用紙だけ。相手や名前が変わった・刷れなかったときは、まだに戻る。試合の進行では大会の全部の種目をまとめて
const { ok, finish, launch, newPage, openFresh } = require("./lib/browser.cjs");
(async () => {
  const br = await launch();
  const { p, errs } = await newPage(br, 1280, 1000);
  await openFresh(p);
  await p.evaluate(() => { window.print = () => { window.__n = document.querySelectorAll("#print-area .ss-page").length; }; });
  const F = 'form[data-form="taikai-create"] ';
  await p.click('.make-card[data-mode="taikai"]'); await p.fill(F + "input[name=name]", "見本の大会");
  await p.click(F + 'label:has-text("男子シングルス")'); await p.click(F + 'label:has-text("女子ダブルス")'); await p.click(F + 'label:has-text("男子団体")'); await p.click(F + "button[type=submit]"); await p.waitForTimeout(300);
  await p.evaluate(() => {
    const ks = Object.values(App.events()).filter((e) => e.taikai && !e.tkShell);
    ks.forEach((e) => {
      const d = e.type === "doubles", t = e.type === "team", n = d ? 16 : t ? 4 : 8;
      if (t) { for (let i = 0; i < 4; i++) { const sch = "見本" + i; for (let j = 0; j < 4; j++) e.players.push({ id: `t${i}${j}`, name: `選手${i}${j}`, school: sch, level: 3 }); } App.__t = e.id; return; }
      for (let i = 0; i < n; i++) e.players.push({ id: e.type + i, name: "選手" + i, school: "学校" + (i % 4), level: 3 });
      if (d) for (let i = 0; i < 8; i++) e.pairs.push({ id: "pr" + i, a: e.type + 2 * i, b: e.type + (2 * i + 1), level: 3 });
      App.makeBracket(e); App.Store.save(e);
    });
    App.render();
  });
  const open = async (t) => { await p.evaluate((t) => { const e = Object.values(App.events()).find((x) => x.taikai && !x.tkShell && x.type === t); App.setCurrent(e.id); App.ui.view = "event"; App.ui.tab = "bracket"; App.render(); }, t); await p.waitForTimeout(150); };
  const st = () => p.evaluate(() => ({ b: document.querySelector('[data-action="print-scoresheets"]').innerText, tags: document.querySelectorAll(".bcard .ss-done").length, n: window.__n, sp: Object.keys(App.ev().ssp || {}).length }));
  const press = async () => { await p.locator('[data-action="print-scoresheets"]').first().click(); await p.waitForTimeout(200); await p.evaluate(() => document.body.classList.remove("has-print", "print-ss")); };
  await open("singles");
  let s = await st(); ok(s.tags === 0 && /審判用紙\(スコアシート\)を印刷/.test(s.b), "はじめは印なし " + JSON.stringify(s));
  await press(); s = await st(); ok(s.n === 4 && s.tags === 4 && /もう一度/.test(s.b), "1回目: 4枚出て、4つに印 " + JSON.stringify(s));
  await p.click('[data-action="ss-undo"]'); s = await st(); ok(s.tags === 0 && s.sp === 0, "刷れなかった: 印が外れる " + JSON.stringify(s));
  await press();
  await p.evaluate(() => { const e = App.ev(); Core.bracketMatches(Core.bracketState(e)).filter((m) => m.a && m.b && m.a !== "?" && m.b !== "?").slice(0, 2).forEach((m) => (e.bracket.results[m.mid] = { a: m.a, b: m.b, g: [[15, 8], [15, 9]] })); App.Store.save(e); App.render(); });
  s = await st(); ok(/まだの審判用紙を印刷\(1枚\)/.test(s.b) && s.tags === 2, "2試合終わると、次の1試合だけ「まだ」 " + JSON.stringify(s));
  await press(); s = await st(); ok(s.n === 1, "まとめて印刷は、まだの1枚だけ " + s.n);
  await press(); s = await st(); ok(s.n === 3, "全部刷ってあるときは、もう一度全部 " + s.n);
  await p.evaluate(() => { const e = App.ev(), m = Core.bracketMatches(Core.bracketState(e)).find((m) => m.a && m.b && m.a !== "?" && m.b !== "?" && !(m.o && m.o.winner)); e.players.find((x) => x.id === m.a).name = "直した名前"; App.Store.save(e); App.render(); });
  s = await st(); ok(/\(1枚\)|\(2枚\)/.test(s.b), "名前を直すと、その用紙は「まだ」に戻る " + JSON.stringify(s));
  const b = p.locator('.bcard .m-scores [data-action="print-scoresheet"]').nth(3); await b.click(); await p.waitForTimeout(100); await p.evaluate(() => document.body.classList.remove("has-print", "print-ss")); ok((await st()).n === 1, "1試合ずつは、刷ってあってもいつでも出せる");
  // 保存して開き直しても残る・形の壊れた印は捨てる
  ok(await p.evaluate(() => { const e = Core.normalize2 ? Core.normalize2(JSON.parse(JSON.stringify(Object.assign({}, App.ev(), { ssp: { "b:x": "abc1", "b:y": "<b>", "b:z": 3 } })))) : null; return !!e && JSON.stringify(e.ssp) === '{"b:x":"abc1"}'; }), "壊れた印は捨てる");
  // 試合の進行: 種目をまたいで、まだの用紙だけ
  await p.evaluate(() => { const e = App.ev(); App.ui.taikaiId = e.taikai.id; App.ui.view = "taikai"; App.ui.tkSec = "run"; App.render(); }); await p.waitForTimeout(200);
  const run = p.locator('[data-action="print-run-all"]');
  await p.evaluate(() => App.A["tk-sec"]({ dataset: { sec: "run" } })); await p.waitForTimeout(200); await p.evaluate(() => document.body.classList.remove("has-print", "print-ss"));
  const lab = await run.innerText(); await run.click(); await p.waitForTimeout(200);
  const n = await p.evaluate(() => window.__n); ok(lab.includes(`(${n}枚)`) && n >= 4, "進行: 全部の種目のまだの用紙をまとめて " + lab + " → " + n);
  ok(!(await run.count()), "刷り終わると、まとめてのボタンは消える");
  // 2人で同時に: ほかの人が付けた印も残る
  ok(await p.evaluate(() => { const mk = (x) => Object.assign({ mode: "tournament", type: "singles" }, { ssp: x }); const l = mk({ a: "1", b: "2" }); Core.mergeShared(l, mk({ a: "1", c: "3" }), mk({ a: "1" })); return l.ssp.b === "2" && l.ssp.c === "3"; }), "2人が別々に刷っても、両方の印が残る");
  ok(!errs.length, "エラーなし " + errs.join(" / "));
  await finish();
})();
