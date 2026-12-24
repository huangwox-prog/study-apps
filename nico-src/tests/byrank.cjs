// 成績の「ランク別」: ランク5→1のグループごとに勝率の高い順。自分の画面とPDFだけ(顧問・コーチ・選手の画面には出ない)
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const p = await (await br.newContext({ viewport: { width: 1280, height: 1200 } })).newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(400);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
  await p.evaluate(() => App.A.sample({ dataset: { type: "demo" } })); await p.waitForTimeout(500);
  for (const view of ["singles", "doubles"]) {
    await p.evaluate((v) => { App.ui.tab = "pstats"; App.ui.pView = v; App.ui.byRank = false; App.render(); }, view);
    ok(!(await p.$('[data-action="by-rank"]')), `${view}: 切り替えボタンはなく、いつもランク別`);
    const g = await p.evaluate(() => {
      const out = []; let cur = null;
      document.querySelectorAll("#pstats-body .wr-table:not(.di-table) tbody tr").forEach((tr) => {
        if (tr.classList.contains("rk-group")) { cur = { lv: tr.textContent, rates: [], nos: [] }; out.push(cur); }
        else if (cur) { const c = tr.querySelectorAll("td")[3]; const m = c && c.textContent.match(/(\d+)%/); cur.rates.push(m ? +m[1] : -1); cur.nos.push(tr.querySelector(".rk-no").textContent); }
      });
      return out;
    });
    const lvs = g.map((x) => +((x.lv.match(/ランク(\d)/) || [])[1] || 0));
    ok(g.length >= 2 && lvs.every((v, i) => i === 0 || v <= lvs[i - 1]), `${view}: ランクの高いグループから並ぶ ${lvs.join(">")}`);
    ok(g.every((x) => x.rates.every((r, i) => i === 0 || r <= x.rates[i - 1])), `${view}: グループの中は勝率の高い順`);
    ok(g.every((x) => x.nos[0] === "1"), `${view}: 順位はグループごとに1から`);
    const pr = await p.evaluate(() => { window.dispatchEvent(new Event("beforeprint")); return document.getElementById("print-area").innerHTML; });
    ok(pr.includes("rk-group") && pr.includes("ランク別"), `${view}: PDFもランク別で出せる`);
  }
  // 並べ方を「勝率の順」に切り替えると、画面もPDFもランクなしの勝率順
  for (const view of ["singles", "doubles"]) {
    await p.evaluate((v) => { App.ui.tab = "pstats"; App.ui.pView = v; App.ui.wrMode = "rank"; App.render(); }, view);
    await p.click('[data-action="wr-mode"][data-m="rate"]'); await p.waitForTimeout(150);
    const r = await p.evaluate(() => { const rates = [...document.querySelectorAll("#pstats-body .wr-table:not(.di-table) tbody tr")].map((tr) => { const m = (tr.querySelectorAll("td")[3] || {}).textContent?.match(/(\d+)%/); return m ? +m[1] : -1; }); return { grp: document.querySelectorAll("#pstats-body .rk-group").length, rates }; });
    ok(r.grp === 0 && r.rates.every((x, i) => i === 0 || x <= r.rates[i - 1]), `${view}: 勝率の順にすると全体が勝率の高い順`);
    const pr = await p.evaluate(() => { window.dispatchEvent(new Event("beforeprint")); return document.getElementById("print-area").innerHTML; });
    ok(!pr.includes("rk-group") && !pr.includes("ランク") && pr.includes("勝率の順"), `${view}: PDFも勝率の順(ランクなし)`);
    await p.click('[data-action="wr-mode"][data-m="rank"]'); await p.waitForTimeout(150);
    ok(await p.$("#pstats-body .rk-group"), `${view}: ランク別に戻せる`);
  }
  const stu = await p.evaluate(() => App.studentWinHTML(App.ev()));
  ok(!stu.includes("wr-mode") && !stu.includes("rk-group"), "選手の画面には切り替えもランク別も出ない");
  const coach = await p.evaluate(() => App.coachStatsHTML(App.ev()));
  ok(!coach.includes("rk-group") && !coach.includes("by-rank") && !coach.includes("wr-mode"), "顧問・コーチの画面にはランク別は出ない");
  ok(!errs.length, "エラーなし " + errs.join(" / "));
  await br.close(); console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
})();
