// 印刷・PDF: 全部の紙に「にこシステムで作成」。Safari(@page の余白に文字が入らない)では自分で紙ごとに区切って入れる
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const { execSync } = require("child_process");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const p = await (await br.newContext({ viewport: { width: 1280, height: 1000 } })).newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(400);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
  await p.evaluate(() => App.A.sample({ dataset: { type: "demo" } })); await p.waitForTimeout(500);
  const pdfCheck = async (name, force) => {
    await p.evaluate((f) => { App.forcePaged = f; document.querySelectorAll("style.no-mb").forEach((s) => s.remove()); if (f) { const s = document.createElement("style"); s.className = "no-mb"; s.textContent = '@page{@bottom-right{content:none}}'; document.head.appendChild(s); } window.dispatchEvent(new Event("beforeprint")); }, force);
    await p.emulateMedia({ media: "print" });
    const f = `/tmp/pp-${name}.pdf`; await p.pdf({ path: f, format: "A4" }); await p.emulateMedia({ media: "screen" });
    const n = +execSync(`pdfinfo ${f}`).toString().match(/Pages:\s+(\d+)/)[1];
    const per = []; for (let i = 1; i <= n; i++) per.push((execSync(`pdftotext -f ${i} -l ${i} ${f} -`).toString().match(/にこシステムで作成/g) || []).length);
    return { n, per };
  };
  for (const [view, label] of [["sheet", "対戦結果"], ["singles", "シングルスの勝率"], ["doubles", "ダブルスの勝率(ペア)"], ["dindiv", "ダブルスの個人の勝率"]]) {
    await p.evaluate((v) => { App.ui.tab = "pstats"; App.ui.pView = v; App.render(); }, view);
    const a = await pdfCheck(view + "-chrome", false);
    ok(a.n >= 2 && a.per.every((x) => x === 1), `${label}(Chrome): ${a.n}枚の全部に1回ずつ ${a.per}`);
    const b = await pdfCheck(view + "-safari", true);
    ok(b.n >= 2 && b.per.every((x) => x === 1), `${label}(Safariのやり方): ${b.n}枚の全部に1回ずつ ${b.per}`);
    ok(Math.abs(b.n - a.n) <= 1, `${label}: 枚数がほぼ同じ(${a.n} / ${b.n})`);
    const heads = await p.evaluate(() => [...document.querySelectorAll("#print-area .pp-page")].map((pg) => !!pg.querySelector("thead")));
    ok(heads.length >= 2 && heads.every(Boolean), `${label}: 区切った紙ごとに表の見出しがある`);
  }
  ok(!errs.length, "エラーなし " + errs.join(" / "));
  await br.close(); console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
})();
