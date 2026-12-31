// 印刷・PDF: 全部の紙に「にこシステムで作成」。Safari(@page の余白に文字が入らない)では自分で紙ごとに区切って入れる
const { ok, finish, launch, newPage, openFresh, makePDF } = require("./lib/browser.cjs");
(async () => {
  const br = await launch();
  const { p, errs } = await newPage(br, 1280, 1000);
  await openFresh(p);
  await p.evaluate(() => App.A.sample({ dataset: { type: "demo" } })); await p.waitForTimeout(500);
  const pdfCheck = async (force) => {
    await p.evaluate((f) => { App.forcePaged = f; document.querySelectorAll("style.no-mb").forEach((s) => s.remove()); if (f) { const s = document.createElement("style"); s.className = "no-mb"; s.textContent = '@page{@bottom-right{content:none}}'; document.head.appendChild(s); } window.dispatchEvent(new Event("beforeprint")); }, force);
    const { pages: n, text } = await makePDF(p);
    const per = []; for (let i = 1; i <= n; i++) per.push((text(i).match(/にこシステムで作成/g) || []).length);
    return { n, per };
  };
  for (const [view, label] of [["sheet", "対戦結果"], ["singles", "シングルスの勝率"], ["doubles", "ダブルスの勝率(ペア)"], ["dindiv", "ダブルスの個人の勝率"]]) {
    await p.evaluate((v) => { App.ui.tab = "pstats"; App.ui.pView = v; App.render(); }, view);
    const a = await pdfCheck(false);
    ok(a.n >= 2 && a.per.every((x) => x === 1), `${label}(Chrome): ${a.n}枚の全部に1回ずつ ${a.per}`);
    const b = await pdfCheck(true);
    ok(b.n >= 2 && b.per.every((x) => x === 1), `${label}(Safariのやり方): ${b.n}枚の全部に1回ずつ ${b.per}`);
    ok(Math.abs(b.n - a.n) <= 1, `${label}: 枚数がほぼ同じ(${a.n} / ${b.n})`);
    const heads = await p.evaluate(() => [...document.querySelectorAll("#print-area .pp-page")].map((pg) => !!pg.querySelector("thead")));
    ok(heads.length >= 2 && heads.every(Boolean), `${label}: 区切った紙ごとに表の見出しがある`);
  }
  ok(!errs.length, "エラーなし " + errs.join(" / "));
  await finish();
})();
