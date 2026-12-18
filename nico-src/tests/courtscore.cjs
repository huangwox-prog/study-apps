// リーグ戦・トーナメント: 点数の入れ方を練習試合と同じに(試合のカードに直接・コート番号・試合開始・勝ち・棄権)
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  for (const W of [1280, 390]) {
  const p = await (await br.newContext({ viewport: { width: W, height: 1000 } })).newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.addInitScript(() => { window.print = () => {}; });
  await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(400);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
  await p.click('.make-card[data-mode="taikai"]'); await p.fill('form[data-form="taikai-create"] input[name=name]', "新人戦"); await p.click('form[data-form="taikai-create"] button[type=submit]'); await p.waitForTimeout(200); await p.click('[data-action="tk-add"]');
   await p.click('form[data-form="taikai-add"] button[type=submit]'); await p.waitForTimeout(200); await p.click(".tk-open"); await p.waitForTimeout(150);
  await p.evaluate(() => { const e = App.ev(); e.games = 3; for (let i = 0; i < 8; i++) e.players.push({ id: "s" + i, name: "選手" + i, school: "学校" + i, level: 3 }); App.makeBracket(e); App.ui.tab = "bracket"; App.render(); });
  const first = await p.$(".bcard");
  ok(!!first, `${W}: トーナメントの試合が、点数の欄つきのカードで並ぶ(押さなくても入れられる)`);
  const mid = await first.evaluate((x) => x.id.slice(3));
  await p.fill(`#bm-${mid} input.court-in`, "３"); await p.press(`#bm-${mid} input.court-in`, "Tab"); await p.waitForTimeout(100);
  ok(await p.evaluate((m) => App.ev().ct["b:" + m] === "3", mid), `${W}: コート番号を入れられる(全角でも)`);
  await p.click(`#bm-${mid} [data-action="llive"]`); await p.waitForTimeout(100);
  ok(await p.$(`#bm-${mid}.is-live`), `${W}: 「試合開始」で試合中になる`);
  for (const [g, s, v] of [[0, 0, "21"], [0, 1, "15"], [1, 0, "21"], [1, 1, "10"]]) { await p.fill(`#bs-${mid}-${g}-${s}`, v); await p.press(`#bs-${mid}-${g}-${s}`, "Tab"); await p.waitForTimeout(80); }
  const done = await p.evaluate((m) => { const st = Core.bracketState(App.ev()); const n = Core.findNode(st, m); return n.o && n.o.winner === n.a; }, mid);
  ok(done, `${W}: 点数を入れると勝ちが決まって、次の試合に上がる`);
  ok(!(await p.$(`#bm-${mid} [data-action="llive"]`)), `${W}: 終わった試合は「試合開始」が消える`);
  // 表の番号を押すと、その試合の審判用紙がすぐ出る
  const m2 = await p.evaluate(() => Core.bracketMatches(Core.bracketState(App.ev()))[2].mid);
  await p.evaluate((m) => document.querySelector(`[data-action="bpick"][data-mid="${m}"]`).dispatchEvent(new MouseEvent("click", { bubbles: true })), m2); await p.waitForTimeout(400);
  ok((await p.$$("#print-area .ss-page")).length === 1 && !(await p.$(".bmenu")), `${W}: 表の試合番号を押すと、その試合の審判用紙が出る`);
  await p.evaluate(() => { window.dispatchEvent(new Event("afterprint")); document.body.classList.remove("has-print", "print-ss"); App.printOverride = null; App.render(); });
  await p.click('[data-action="bfilter"][data-f="done"]'); await p.waitForTimeout(100);
  ok((await p.$$(".bcard")).length === 1, `${W}: 「終わった」で終わった試合だけ`);
  await p.click('[data-action="bfilter"][data-f="all"]');
  await p.screenshot({ path: `/tmp/cs-t-${W}.png`, fullPage: true });
  // リーグ戦
  await p.click('[data-action="open-taikai"]'); await p.click('[data-action="tk-add"]'); await p.click('form[data-form="taikai-add"] button[type=submit]'); await p.waitForTimeout(200); await p.click(".tk-row:nth-child(2) .tk-open"); await p.waitForTimeout(150); await p.click('[data-action="tk-mode"][data-v="league"]'); await p.waitForTimeout(100);
  await p.evaluate(() => { const e = App.ev(); for (let i = 0; i < 8; i++) e.players.push({ id: "L" + i, name: "選手" + i, school: "学校" + (i % 4), level: 3 }); Core.autoAssign(e, 1); App.ui.tab = "matches"; App.render(); });
  const lm = await p.$(".lmatch");
  ok(!!lm && !!(await lm.$("input.court-in")) && !!(await lm.$("input.score")), `${W}: リーグ戦の試合にもコート番号と点数の欄`);
  const ci = await lm.$("input.court-in"); await ci.fill("A1"); await ci.press("Tab"); await p.waitForTimeout(100);
  ok(await p.evaluate(() => Object.values(App.ev().ct).includes("A1")), `${W}: リーグ戦でもコート番号が残る`);
  await p.screenshot({ path: `/tmp/cs-l-${W}.png` });
  ok(!errs.length, `${W}: エラーなし ` + errs.join(" / "));
  }
  await br.close(); console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
})();
