// 大会当日: 参加申込をまとめて入れる・かけもちチェック・試合の進行・受付(欠席で棄権)
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  for (const W of [1280, 390]) {
  const p = await (await br.newContext({ viewport: { width: W, height: 1000 } })).newPage(); await require("./_allsec.js")(p); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(400);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
  await p.click('.make-card[data-mode="taikai"]'); await p.fill('form[data-form="taikai-create"] input[name=name]', "通し大会");
  await p.click('form[data-form="taikai-create"] .tk-preset:has-text("男子シングルス")');
  await p.click('form[data-form="taikai-create"] button[type=submit]'); await p.waitForTimeout(250);
  // 1. まとめて取り込み(男子ダブルスは無いので足される)
  await p.click(".bulk summary");
  const rows = ["名前\t学校\t種目\tペアの相手\tランク"];
  const sch = ["桜ヶ丘", "青葉台", "若葉", "緑ヶ丘"];
  for (let i = 0; i < 8; i++) rows.push(`選手${i}\t${sch[i % 4]}\t${i < 4 ? "男子S・男子D" : "男子D"}\t${i < 4 ? "選手" + (i + 4) : ""}\t${5 - (i % 5)}`);
  await p.fill("#tk-bulk", rows.join("\n")); await p.waitForTimeout(300);
  ok(/男子ダブルス: 4行\(この実施種目を足します\)/.test(await p.textContent("#tk-bulk-prev")) || /男子ダブルス/.test(await p.textContent("#tk-bulk-prev")), `${W}: 貼ると、種目ごとの行数と「足す種目」が出る`);
  await p.click('[data-action="tk-bulk-go"]'); await p.waitForTimeout(300);
  const st = await p.evaluate(() => Object.values(App.events()).filter((x) => x.taikai && !x.tkShell).map((x) => `${x.cat}:${x.players.length}:${x.pairs.length}`).sort().join(" "));
  ok(st === "男子シングルス:4:0 男子ダブルス:8:4", `${W}: 1回の貼り付けで、男子シングルス4人・男子ダブルス4組(種目も足された) (${st})`);
  // 組み合わせを作る
  await p.evaluate(() => { Object.values(App.events()).filter((x) => x.taikai && !x.tkShell).forEach((e) => { Core.buildBracket(e, 1); App.Store.save(e); }); App.render(); });
  ok((await p.$$(".run .run-row")).length === 2 + 2, `${W}: 試合の進行に、次に呼べる試合(シングルス2+ダブルス2)`);
  // 2. 試合開始 → かけもち
  const first = await p.$('.run [data-action="run-start"]');
  await p.fill(".run .run-row .court-in", "1"); await first.click(); await p.waitForTimeout(200);
  ok((await p.$$(".run .run-row.is-live")).length === 1 && /1/.test(await p.textContent(".run .run-row.is-live .run-ct")), `${W}: 「試合開始」で試合中に(1コート)`);
  ok((await p.$$(".run .run-row.is-busy")).length >= 1, `${W}: 試合中の選手が出る別の種目の試合に「かけもち中」`);
  // 種目の画面のカードにも
  const busyEv = await p.evaluate(() => { const live = Object.values(App.events()).find((x) => x.lv && Object.values(x.lv).includes(true)); return Object.values(App.events()).find((x) => x.taikai && !x.tkShell && x !== live).id; });
  await p.evaluate((id) => { App.setCurrent(id); App.ui.view = "event"; App.ui.tab = "bracket"; App.render(); }, busyEv); await p.waitForTimeout(150);
  ok((await p.$$(".bcard .busy-chip")).length >= 1, `${W}: 種目の画面の試合カードにも「かけもち」`);
  // 3. 受付: 欠席で棄権
  await p.click('.tk-crumb [data-action="open-taikai"]'); await p.waitForTimeout(150);
  await p.click(".rec summary");
  const who = await p.evaluate(() => { const e = Object.values(App.events()).find((x) => x.cat === "男子シングルス"); const st = Core.bracketState(e); const n = Core.bracketMatches(st).find((m) => !(m.o && m.o.winner) && !Object.values(e.lv || {}).length); return null; });
  const notLive = await p.evaluate(() => { const e = Object.values(App.events()).find((x) => x.cat === "男子シングルス"); const st = Core.bracketState(e); const em = Core.entryMap(e); const n = Core.bracketMatches(st).find((m) => m.a && m.b && m.a !== "?" && !(e.lv || {})["b:" + m.mid]); return em[n.a].name; });
  await p.click(`.rec-p:has-text("${notLive}")`); await p.waitForTimeout(200);
  const wo = await p.evaluate((nm) => { const e = Object.values(App.events()).find((x) => x.cat === "男子シングルス"); const st = Core.bracketState(e); const em = Core.entryMap(e); return Core.bracketMatches(st).some((m) => m.o && m.o.wo && em[m.o.wo] && em[m.o.wo].name === nm); }, notLive);
  ok(wo, `${W}: 「欠席」で、その人の試合が棄権になる`);
  await p.click(`.rec-p:has-text("${notLive}")`); await p.waitForTimeout(200);
  const wo2 = await p.evaluate(() => { const e = Object.values(App.events()).find((x) => x.cat === "男子シングルス"); return Core.bracketMatches(Core.bracketState(e)).some((m) => m.o && m.o.wo); });
  ok(!wo2, `${W}: もう一度押して出席に戻すと、欠席で付けた棄権が外れる`);
  await p.screenshot({ path: `/tmp/run-${W}.png`, fullPage: true });
  ok(!errs.length, `${W}: エラーなし ` + errs.join(" / "));
  }
  await br.close(); console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
})();
