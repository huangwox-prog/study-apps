// 1回転ごとの印刷(報告 #6): 回転ごとに「印刷・PDF」ボタン。その回転の対戦だけ、ランクなしで出る
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const ctx = await br.newContext({ viewport: { width: 1024, height: 1300 } });
  await ctx.addInitScript(() => { window.print = () => { window.__printed = (window.__printed || 0) + 1; }; });
  const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(400);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
  await p.evaluate(() => App.A.sample({ dataset: { type: "demo" } })); await p.waitForTimeout(500);
  await p.evaluate(() => { App.ui.tab = "rounds"; App.render(); });
  const n = await p.evaluate(() => document.querySelectorAll('[data-action="print-round"]').length);
  ok(n === (await p.evaluate(() => App.ev().practice.rounds.filter((r) => r.day === (App.ev().practice.rounds.at(-1).day)).length)) && n > 0, `回転ごとに「印刷・PDF」ボタンがある(${n}個)`);
  const btn = (await p.$$('[data-action="print-round"]'))[1];
  await btn.click(); await p.waitForTimeout(300);
  const r = await p.evaluate(() => { dispatchEvent(new Event("beforeprint")); const a = document.getElementById("print-area"); return { printed: window.__printed, html: a.innerHTML, text: a.innerText, rows: a.querySelectorAll("tr.sh-m").length }; });
  const want = await p.evaluate(() => { const e = App.ev(), d = e.practice.rounds.at(-1).day, rs = e.practice.rounds.filter((r) => r.day === d); return { n: rs[1].matches.length, title: rs[1] ? "" : "" }; });
  ok(r.printed === 1, "印刷の画面が開く");
  ok(r.rows === want.n && /回転目の対戦結果/.test(r.text), `その回転の試合だけが出る(${r.rows}試合)`);
  const sc = await p.evaluate(() => { const e = App.ev(), d = e.practice.rounds.at(-1).day, r = e.practice.rounds.filter((x) => x.day === d)[1], m = r.matches.find((x) => x.g && x.g[0] && x.g[0][0] != null); return m ? [m.g[0][0], m.g[0][1]] : null; });
  ok(sc && new RegExp(sc[0] + "\\s*[−-]\\s*" + sc[1]).test(r.text) && r.html.includes("sh-winname"), `入っている点数と勝った側が印刷に出る(${sc})`);
  ok(!/ランク/.test(r.text) && !r.html.includes("lvpick"), "ランクは出ない");
  await p.evaluate(() => dispatchEvent(new Event("afterprint")));
  const r2 = await p.evaluate(() => { App.ui.tab = "pstats"; App.ui.pView = "sheet"; App.render(); dispatchEvent(new Event("beforeprint")); return document.getElementById("print-area").innerText; });
  ok(r2.includes("対戦結果") && !r2.includes("回転目の対戦結果"), "成績のPDFはこれまでどおり(全部の回転)");
  ok(!errs.length, "エラーなし " + errs.join(" / "));
  await br.close(); console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
})();
