// トーナメント: 5〜8位決定戦(えらんだときだけ)。準々決勝の敗者4人 → 2試合 → 5位決定戦・7位決定戦。順位に5〜8位
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const { execSync } = require("child_process");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const p = await (await br.newContext({ viewport: { width: 1280, height: 1000 } })).newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(400);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
  await p.click('.make-card[data-mode="taikai"]'); await p.fill('form[data-form="taikai-create"] input[name=name]', "新人戦"); await p.click('form[data-form="taikai-create"] button[type=submit]'); await p.waitForTimeout(200); await p.click('[data-action="tk-add"]');
   await p.click('form[data-form="taikai-add"] button[type=submit]'); await p.waitForTimeout(200); await p.click(".tk-open"); await p.waitForTimeout(150);
  await p.evaluate(() => { const e = App.ev(); for (let i = 0; i < 16; i++) e.players.push({ id: "s" + i, name: "選手" + i, school: "学校" + (i % 8), level: 3 }); App.makeBracket(e); App.ui.tab = "bracket"; App.render(); });
  ok(!(await p.evaluate(() => Core.bracketState(App.ev()).extra.length)), "最初は5〜8位決定戦なし");
  await p.check('[data-change="t-third"]'); await p.waitForTimeout(150);
  await p.check('[data-change="t-fifth"]'); await p.waitForTimeout(150);
  const r = await p.evaluate(() => {
    const e = App.ev();
    // 全部の試合を左が勝つように入れる(番号順に)
    for (let k = 0; k < 40; k++) { const st = Core.bracketState(e); const n = Core.bracketMatches(st).find((m) => !(m.o && m.o.winner) && m.a && m.a !== "?" && m.b && m.b !== "?"); if (!n) break; Core.setBWin(e, n, n.a); }
    const st = Core.bracketState(e);
    return { labels: Core.bracketMatches(st).map((n) => n.num + ":" + n.label), place: st.place, n: Core.bracketMatches(st).length };
  });
  ok(r.n === 15 + 1 + 4, `試合数: 15 + 3位決定戦 + 5〜8位の4試合 = ${r.n}`);
  ok(r.labels.filter((x) => /5〜8位決定戦|5位決定戦|7位決定戦/.test(x)).length === 4, "5〜8位決定戦・5位決定戦・7位決定戦が試合の一覧に入る " + r.labels.slice(-7).join(" "));
  ok([5, 6, 7, 8].every((k) => r.place[k]), "5〜8位が決まる");
  await p.evaluate(() => App.render());
  const txt = await p.textContent("main");
  ok(/5位/.test(txt) && /8位/.test(txt) && /7位決定戦/.test(txt), "画面: 順位に5〜8位、表に7位決定戦");
  const pr = await p.evaluate(() => { window.dispatchEvent(new Event("beforeprint")); return document.getElementById("print-area").innerHTML; });
  ok(/5位決定戦/.test(pr) && /7位決定戦/.test(pr), "印刷にも5〜8位決定戦");
  await p.screenshot({ path: "/tmp/fifth.png", fullPage: true });
  await p.emulateMedia({ media: "print" }); await p.pdf({ path: "/tmp/fifth.pdf", format: "A4" });
  ok(+execSync("pdfinfo /tmp/fifth.pdf").toString().match(/Pages:\s+(\d+)/)[1] === 1, "印刷は1枚に収まる");
  ok(!errs.length, "エラーなし " + errs.join(" / "));
  await br.close(); console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
})();
