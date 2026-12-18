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
  // 表の試合番号を押すと、すぐその試合の審判用紙(終わった試合でも)
  const mid = await p.evaluate(() => { const st = Core.bracketState(App.ev()); return Core.bracketMatches(st).find((x) => x.r === 1).mid; });
  await p.evaluate((m) => document.querySelector(`.bnode[data-mid="${m}"]`).scrollIntoView({ block: "center" }), mid);
  const box = await (await p.$(`.bnode[data-mid="${mid}"]`)).boundingBox();
  if (W < 900) await p.tap(".bracket-wrap", { position: { x: 1, y: 1 } }).catch(() => {});
  await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await p.waitForTimeout(300);
  const r = await p.evaluate((m) => { const st = Core.bracketState(App.ev()); const n = Core.findNode(st, m); const em = Core.entryMap(App.ev()); const t = document.getElementById("print-area").textContent; return { pr: window.__pr, pages: document.querySelectorAll("#print-area .ss-page").length, both: t.includes(em[n.a].name) && t.includes(em[n.b].name), menu: !!document.querySelector(".bmenu") }; }, mid);
  ok(r.pr === 1 && r.pages === 1 && r.both && !r.menu, `${W}: 表の番号を押すと、その2人の審判用紙が1枚すぐ出る`);
  await p.evaluate(() => { window.dispatchEvent(new Event("afterprint")); App.render(); });
  // 線が番号の上に重ならない: 番号の箱は線より後(上)に描く
  ok(await p.evaluate(() => { const svg = document.querySelector(".bracket-svg"); const kids = [...svg.children]; const lastPath = kids.map((x) => x.tagName).lastIndexOf("path"); const firstNode = kids.findIndex((x) => x.classList.contains("bnode")); return firstNode > lastPath; }), `${W}: 線は番号の下(重ならない)`);
  // 相手が決まっていない試合は「まだ」と出る(見本は全部終わっているので、決勝の結果を消して準決勝の先を空ける)
  await p.evaluate(() => { const e = App.ev(), st = Core.bracketState(e); Core.bracketMatches(st).filter((x) => x.r >= st.rounds.length - 2).forEach((n) => delete e.bracket.results[n.mid]); App.render(); });
  const wait = await p.evaluate(() => { const st = Core.bracketState(App.ev()); const n = Core.bracketMatches(st).find((x) => !(x.a && x.a !== "?" && x.b && x.b !== "?")); return n && n.mid; });
  if (wait) { await p.evaluate((m) => document.querySelector(`.bnode[data-mid="${m}"]`).dispatchEvent(new MouseEvent("click", { bubbles: true })), wait); await p.waitForTimeout(150);
    ok(/まだ相手が決まっていません/.test(await p.textContent(".bmenu")), `${W}: 相手が決まっていない試合は「まだ」と出る`);
    await p.click('.bmenu-x'); await p.waitForTimeout(100); }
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
