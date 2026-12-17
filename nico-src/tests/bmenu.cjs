// トーナメント表の試合を押す → その試合の審判用紙(選手2人ぶん)を出す / 点数を入れる。リーグの下位トーナメントもボタン1つ
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  for (const W of [1280, 390]) {
  const p = await (await br.newContext({ viewport: { width: W, height: 1000 }, hasTouch: W < 900 })).newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(400);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
  await p.click('[data-action="sample-taikai"]'); await p.waitForTimeout(400);
  await p.click(".tk-row:nth-child(1) .tk-open"); await p.waitForTimeout(200); await p.click('[data-action="tab"][data-tab="bracket"]'); await p.waitForTimeout(200);
  await p.evaluate(() => { window.__pr = 0; window.print = () => window.__pr++; });
  // まだの試合(相手が決まっている)を表で押す
  const mid = await p.evaluate(() => { const e = App.ev(), st = Core.bracketState(e); const n = Core.bracketMatches(st).find((x) => x.mid !== "third" && x.r === st.rounds.length - 1); delete e.bracket.results[n.mid]; App.render(); return n.mid; }); // 見本は全部終わっているので、決勝の結果を消してから
  await p.evaluate((m) => document.querySelector(`.bnode[data-mid="${m}"]`).scrollIntoView({ block: "center" }), mid);
  const box = await (await p.$(`.bnode[data-mid="${mid}"]`)).boundingBox();
  await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await p.waitForTimeout(200);
  ok(await p.isVisible(".bmenu"), `${W}: 表の試合を押すと、その試合の小さな画面が出る`);
  await p.click('.bmenu [data-action="print-scoresheet"]'); await p.waitForTimeout(200);
  const r = await p.evaluate((m) => { const st = Core.bracketState(App.ev()); const n = Core.findNode(st, m); const em = Core.entryMap(App.ev()); const t = document.getElementById("print-area").textContent; return { pr: window.__pr, pages: document.querySelectorAll("#print-area .ss-page").length, both: t.includes(em[n.a].name) && t.includes(em[n.b].name), menu: !!document.querySelector(".bmenu") }; }, mid);
  ok(r.pr === 1 && r.pages === 1 && r.both, `${W}: 「この試合の審判用紙を出す」で、その2人の審判用紙が1枚`);
  ok(!r.menu, `${W}: 審判用紙を出したら小さな画面は閉じる`);
  await p.evaluate(() => { window.dispatchEvent(new Event("afterprint")); App.render(); });
  // まだ相手が決まっていない試合
  const wait = await p.evaluate(() => { const st = Core.bracketState(App.ev()); const n = Core.bracketMatches(st).find((x) => !(x.a && x.a !== "?" && x.b && x.b !== "?")); return n && n.mid; });
  if (wait) { await p.evaluate((m) => document.querySelector(`.bnode[data-mid="${m}"]`).dispatchEvent(new MouseEvent("click", { bubbles: true })), wait); await p.waitForTimeout(150);
    ok(/まだ相手が決まっていません/.test(await p.textContent(".bmenu")), `${W}: 相手が決まっていない試合は「まだ」と出る`);
    await p.click('.bmenu-x'); await p.waitForTimeout(100); }
  // 点数を入れる → カードへ
  await p.evaluate((m) => document.querySelector(`.bnode[data-mid="${m}"]`).dispatchEvent(new MouseEvent("click", { bubbles: true })), mid); await p.waitForTimeout(150);
  await p.click('.bmenu [data-action="bmenu-score"]'); await p.waitForTimeout(400);
  ok(await p.$(`#bm-${mid}.is-sel`) && !(await p.$(".bmenu")), `${W}: 「点数を入れる」でその試合のカードへ`);
  // 下位トーナメント
  await p.click('.tk-crumb [data-action="open-taikai"]'); await p.click(".tk-row:nth-child(2) .tk-open"); await p.waitForTimeout(200);
  await p.click('[data-action="tab"][data-tab="overview"]'); await p.waitForTimeout(150);
  await p.click('[data-action="make-lower"]'); await p.waitForTimeout(300);
  const lo = await p.evaluate(() => ({ cat: App.ev().cat, n: App.ev().pairs.length, b: !!App.ev().bracket }));
  ok(/下位T/.test(lo.cat) && lo.n === 8 && lo.b, `${W}: 下位トーナメント(各リーグ3位以下の8組)がボタン1つでできる (${lo.cat})`);
  ok(!errs.length, `${W}: エラーなし ` + errs.join(" / "));
  }
  await br.close(); console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
})();
