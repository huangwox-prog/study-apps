// 大会を作るときに団体戦の形を選べる・シードの一覧にランク・3位決定戦は最初はしない・リーグの順位は率で・結果一覧は決勝Tだけ
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const p = await (await br.newContext({ viewport: { width: 1280, height: 900 } })).newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.addInitScript(() => { window.print = () => {}; });
  await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(400);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
  await p.click('[data-action="pick-mode"][data-mode="taikai"]'); await p.waitForTimeout(200);
  await p.fill('form[data-form="taikai-create"] input[name=name]', "形のテスト");
  await p.check('form[data-form="taikai-create"] input[name=ev][value="0"]');
  await p.check('form[data-form="taikai-create"] input[name=ev][value="5"]');
  await p.selectOption('form[data-form="taikai-create"] select[name="fmt-5"]', "2d3s");
  await p.click('form[data-form="taikai-create"] button[type=submit]'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => Object.values(App.events()).find((e) => e.cat === "男子団体").teamFmt === "2d3s"), "作るときに2複3単を選べる");
  // 男子シングルス: 選手を入れてシードの一覧・3位決定戦
  await p.evaluate(() => { const e = Object.values(App.events()).find((x) => x.cat === "男子シングルス"); for (let i = 0; i < 8; i++) e.players.push({ id: "p" + i, name: "選手" + i, school: "学校" + (i % 3), level: 1 + (i % 5) }); App.Store.save(e); App.setCurrent(e.id); Object.assign(App.ui, { view: "event", tab: "bracket" }); App.render(); });
  await p.waitForTimeout(200);
  ok(await p.$eval('[data-change="t-third"]', (c) => !c.checked), "3位決定戦は最初はしない(全国大会の要項・協会の大会と同じ)");
  await p.click("details.seedbox:not(.drawpri) summary"); await p.waitForTimeout(150);
  const rk = await p.$$eval(".seed-row .seed-rk", (x) => x.map((y) => y.textContent));
  ok(rk.length === 8 && rk[0] === "ランク5", "シードの一覧にランク " + rk.slice(0, 3));
  // リーグの順位は率: 3人リーグで A は2勝0敗、B と C は… 棄権で試合数がちがっても率で比べる
  const order = await p.evaluate(() => {
    const e = Core.migrate({ v: Core.SCHEMA, id: "lg", name: "l", mode: "league", type: "singles", games: 3, points: 15, players: ["a", "b", "c", "d"].map((x) => ({ id: x, name: x, school: "s", level: 3 })) });
    e.leagues = [{ id: "L", ids: ["a", "b", "c", "d"] }];
    const sc = (x, y, g) => g.forEach(([p, q], i) => { Core.setScore(e, x, y, i, 0, p); Core.setScore(e, x, y, i, 1, q); });
    // a: 3勝 / b,c,d: 1勝2敗 → ゲーム率で b(3/7) > d(3/8) > c(2/7)
    sc("a", "b", [[15, 5], [15, 5]]); sc("a", "c", [[15, 5], [15, 5]]); sc("a", "d", [[15, 5], [15, 5]]);
    sc("b", "c", [[15, 5], [15, 5]]); sc("c", "d", [[15, 5], [5, 15], [15, 5]]); sc("d", "b", [[15, 5], [5, 15], [15, 5]]);
    const st = Core.standings(e, e.leagues[0]);
    return st.sorted.map((r) => r.id + r.rank).join(",");
  });
  ok(order === "a1,b2,d3,c4", "リーグの順位(マッチ率→ゲーム率) " + order);
  // 結果一覧: 決勝Tを作ったリーグは出さない
  const res = await p.evaluate(() => {
    const t = Object.values(App.events()).find((e) => e.tkShell);
    const lg = Object.values(App.events()).find((x) => x.cat === "男子シングルス"); lg.mode = "league"; lg.leagues = [{ id: "L1", ids: ["p0", "p1", "p2", "p3"] }];
    App.newEvent("tournament", "決勝", "singles", { taikai: Object.assign({}, lg.taikai), cat: "男子シングルス 決勝T", catOrder: 1.5, fromLeague: lg.id, stage: "final" });
    Object.assign(App.ui, { view: "taikai", taikaiId: t.taikai.id }); App.render();
    document.querySelector('[data-action="tk-print-results"]').click();
    return [...document.querySelectorAll("#print-area .tkr tbody th")].map((x) => x.firstChild.textContent).join(",");
  });
  ok(!/^男子シングルス,|,男子シングルス,/.test(res + ",") && res.includes("男子シングルス 決勝T"), "結果一覧はリーグの代わりに決勝Tだけ: " + res);
  const labels = await p.evaluate(() => Object.keys(Core.TEAM_FMT).map((f) => { const e = Core.migrate({ v: Core.SCHEMA, id: "t" + f, name: "t", mode: "tournament", type: "team", teamFmt: f, players: [] }); return f + ":" + Core.tieOf(e, "A", "B").map((x) => x.label).join("→"); }).join(" / "));
  ok(labels === "1d2s:ダブルス→第1シングルス→第2シングルス / 2d3s:第1ダブルス→第2ダブルス→第1シングルス→第2シングルス→第3シングルス / 2d1s:第1ダブルス→シングルス→第2ダブルス / 1d2sb:第1シングルス→ダブルス→第2シングルス / 3s2d:第1シングルス→第1ダブルス→第2シングルス→第2ダブルス→第3シングルス / 5mix:男子ダブルス→女子ダブルス→男子シングルス→女子シングルス→混合ダブルス", "団体戦の試合の順と名前 " + labels);
  ok(!errs.length, "エラーなし " + errs.join(" / "));
  await br.close(); console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
})();
