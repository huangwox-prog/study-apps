// 予選リーグ → 決勝トーナメント(大会運営): 各リーグの上位で新しいトーナメントの種目。1位はシード、同じリーグの1位と2位は反対の山
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const p = await (await br.newContext({ viewport: { width: 1280, height: 1000 } })).newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(400);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
  await p.click('.make-card[data-mode="taikai"]'); await p.fill('form[data-form="taikai-create"] input[name=name]', "新人戦"); await p.click('form[data-form="taikai-create"] button[type=submit]'); await p.waitForTimeout(200); await p.click('[data-action="tk-add"]');
   await p.click('form[data-form="taikai-add"] button[type=submit]'); await p.waitForTimeout(200); await p.click(".tk-open"); await p.waitForTimeout(150); await p.click('[data-action="tk-mode"][data-v="league"]'); await p.waitForTimeout(100);
  const lg = await p.evaluate(() => {
    const e = App.ev();
    for (let i = 0; i < 16; i++) e.players.push({ id: "s" + i, name: "選手" + i, school: "学校" + (i % 8), level: 3 });
    Core.autoAssign(e, 3);
    // 全試合: 番号の小さい人が勝つ
    e.leagues.forEach((l) => { for (let i = 0; i < l.ids.length; i++) for (let j = i + 1; j < l.ids.length; j++) { const [a, b] = [l.ids[i], l.ids[j]]; const w = +a.slice(1) < +b.slice(1) ? a : b; Core.setWin ? Core.setWin(e, a, b, w) : null; } });
    App.ui.tab = "overview"; App.render();
    return { L: e.leagues.length, setWin: !!Core.setWin, top: e.leagues.map((l) => Core.standings(e, l).sorted.slice(0, 2).map((r) => r.id)) };
  });
  ok(lg.L >= 2 && lg.setWin, `リーグが${lg.L}つ`);
  ok(await p.$('[data-action="make-finals"]'), "順位一覧に「決勝トーナメントを作る」");
  await p.selectOption('[data-change="fin-top"]', "2"); await p.waitForTimeout(100);
  await p.click('[data-action="make-finals"]'); await p.waitForTimeout(300);
  const r = await p.evaluate((top) => {
    const e = App.ev(), sl = e.bracket.slots, h = (id) => (sl.indexOf(id) < sl.length / 2 ? 0 : 1);
    return { mode: e.mode, cat: e.cat, tk: !!e.taikai, n: e.players.length, seed1: sl[0], sep: top.every((t) => !t[1] || h(t[0]) !== h(t[1])), seeds: e.bracket.seeds };
  }, lg.top);
  ok(r.mode === "tournament" && r.tk && /決勝T/.test(r.cat), `同じ大会に決勝トーナメントの種目ができる(${r.cat})`);
  ok(r.n === lg.L * 2, `各リーグ上位2人 = ${r.n}人`);
  ok(r.seed1 === lg.top[0][0], "Aリーグ1位が第1シード(一番上)");
  ok(r.sep, "同じリーグの1位と2位は反対の山");
  await p.click('[data-action="open-taikai"]'); await p.waitForTimeout(150);
  ok((await p.$$(".tk-row")).length === 2, "種目の一覧に決勝トーナメントが増える");
  ok(!errs.length, "エラーなし " + errs.join(" / "));
  await br.close(); console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
})();
