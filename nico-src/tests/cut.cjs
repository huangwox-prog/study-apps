// 団体戦の打ち切り・名前の全角空白・重複の知らせ
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const p = await (await br.newContext({ viewport: { width: 1280, height: 900 } })).newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.addInitScript(() => { window.print = () => {}; });
  await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(400);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
  await p.click('[data-action="sample-taikai"]'); await p.waitForTimeout(300);
  await p.evaluate(() => { const e = Object.values(App.events()).find((x) => x.cat === "男子団体"); App.setCurrent(e.id); Object.assign(App.ui, { view: "event", tab: "bracket" }); App.render(); });
  await p.waitForTimeout(200);
  const cut = await p.$$eval(".tm-sub.is-cut", (x) => x.length);
  const two0 = await p.evaluate(() => { const e = App.ev(); return Core.bracketMatches(Core.bracketState(e)).filter((n) => n.o && n.o.winner && !n.o.wo && Core.tieOf(e, n.a, n.b).filter((s) => s.o.winner).length === 2).length; });
  ok(cut === two0 && cut > 0, `2-0で決まった対戦の3つめは「打ち切り」(${cut}/${two0})`);
  ok(await p.$eval('[data-change="tk-cut"]', (c) => c.checked), "打ち切りは最初からオン");
  await p.uncheck('[data-change="tk-cut"]'); await p.waitForTimeout(200);
  ok((await p.$$(".tm-sub.is-cut")).length === 0, "オフにすると、残りも入れられる");
  await p.check('[data-change="tk-cut"]'); await p.waitForTimeout(200);
  // 名前の全角空白
  await p.evaluate(() => { const e = Object.values(App.events()).find((x) => x.cat === "男子シングルス"); App.setCurrent(e.id); Object.assign(App.ui, { view: "event", tab: "players", addMode: "paste" }); App.render(); });
  await p.waitForTimeout(200);
  await p.fill("#paste-box", "新井　一郎\t新校\t3\n新井 一郎\t新校\t3\n石原　二郎\t新校\t4"); await p.waitForTimeout(250);
  ok(/まとめて1人にします/.test(await p.evaluate(() => document.body.innerText)), "貼る前に重複の知らせ");
  await p.click('[data-action="imp-go"]'); await p.waitForTimeout(300);
  const nm = await p.evaluate(() => App.ev().players.filter((x) => /新井|石原/.test(x.name)).map((x) => x.name));
  ok(nm.length === 2 && nm.every((x) => !/\u3000/.test(x)), "全角の空白は半角に・重複は1人 " + JSON.stringify(nm));
  ok(!errs.length, "エラーなし " + errs.join(" / "));
  await br.close(); console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
})();
