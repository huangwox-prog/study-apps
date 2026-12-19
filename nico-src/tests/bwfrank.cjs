// リーグの順位を BWF 一般競技規程 16.2 どおりに(12/19)
//  ・並んだら得失ゲーム「差」→得失点「差」で比べる(前は「率」)
//  ・途中で棄権した人の成績は、大会ごとに「残す」/「全部消す(16.2.5)」を選べる
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  for (const W of [1280, 390]) {
    const p = await (await br.newContext({ viewport: { width: W, height: 900 } })).newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
    await p.addInitScript(() => { window.print = () => {}; try { sessionStorage.setItem("nico-splash", "1"); localStorage.setItem("nico-welcome-off", "1"); } catch (e) {} });
    await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(300);
    await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
    const r = await p.evaluate(() => {
      App.newEvent("league", "順位テスト", "singles");
      const e = App.ev();
      const ids = ["A", "B", "C", "D"].map((n) => { App.addPlayerQuick ? 0 : 0; const pl = Core.blankPlayer ? Core.blankPlayer() : {}; return n; });
      // 選手を4人入れて1つのリーグにする
      e.players = ["A", "B", "C", "D"].map((n, i) => ({ id: "p" + n, name: n + "さん", school: "東高", level: 3, ...(e.players[i] || {}) }));
      e.leagues = [{ ids: e.players.map((x) => x.id) }];
      e.results = {};
      const S = (w, l, x, y) => { Core.setScore(e, "p" + w, "p" + l, 0, 0, x); Core.setScore(e, "p" + w, "p" + l, 0, 1, y); Core.setScore(e, "p" + w, "p" + l, 1, 0, x); Core.setScore(e, "p" + w, "p" + l, 1, 1, y); };
      S("A", "D", 21, 0); S("B", "D", 21, 0); S("C", "D", 21, 0);
      S("A", "B", 21, 0); S("B", "C", 21, 10); S("C", "A", 21, 19);
      const order = () => Core.standings(e, e.leagues[0]).sorted.map((x) => x.p.name[0] + (typeof x.rank === "number" ? x.rank : x.rank)).join(" ");
      const out = { diff: order() };
      // Dが途中棄権(Aとの試合で棄権)した場合
      e.results = {};
      S("B", "D", 21, 0); S("C", "D", 21, 0); S("A", "B", 21, 0); S("B", "C", 21, 10); S("C", "A", 21, 19);
      Core.setScore(e, "pA", "pD", 0, 0, 21); Core.setScore(e, "pA", "pD", 0, 1, 3); Core.setWo(e, "pA", "pD", "pD");
      e.woRule = undefined; out.keepDefault = order();
      const sk = Core.standings(e, e.leagues[0]); out.keepWins = sk.sorted.map((x) => x.w).join(",");
      e.woRule = "delete"; out.del = order();
      const sd = Core.standings(e, e.leagues[0]); out.delWins = sd.sorted.map((x) => x.w).join(","); out.delFinished = sd.finished + "/" + sd.total;
      App.commit(); App.ui.view = "event"; App.ui.tab = "matches"; App.render();
      return out;
    });
    ok(r.diff === "A1 C2 B3 D4", `${W}: 三つどもえは得失点「差」で A→C→B(率なら A→B→C) ${r.diff}`);
    ok(r.keepDefault.startsWith("A1") && r.keepDefault.endsWith("D4"), `${W}: 最初の設定は「残す」(棄権したDも順位あり) ${r.keepDefault}`);
    ok(r.keepWins === "2,2,2,0" || r.keepWins.split(",").map(Number).reduce((a, b) => a + b) === 6, `${W}: 残す: 棄権の試合も勝ちに数える ${r.keepWins}`);
    ok(/D棄権$/.test(r.del) && r.delWins.split(",").map(Number).reduce((a, b) => a + b) === 3, `${W}: 全部消す: Dの試合は誰にも数えず、Dは「棄権」 ${r.del} 勝ち数 ${r.delWins}`);
    ok(r.delFinished === "6/6", `${W}: 消しても、終わった試合の数(進み具合)はそのまま ${r.delFinished}`);
    // 設定の画面: 「リーグに分ける」に選ぶ欄がある・押すと変わる
    await p.evaluate(() => { App.ui.tab = "players"; App.render(); });
    const tabs = await p.evaluate(() => [...document.querySelectorAll('[data-action="tab"]')].map((b) => b.dataset.tab));
    let found = false;
    for (const t of tabs) { await p.evaluate((t) => { App.ui.tab = t; App.render(); }, t); if (await p.$('input[data-change="wo-rule"][value="keep"]')) { found = true; break; } }
    ok(found, `${W}: 「途中で棄権した人の成績」を選ぶ欄がある`);
    if (found) {
      await p.click('label:has(input[data-change="wo-rule"][value="keep"])'); await p.waitForTimeout(150); const a = await p.evaluate(() => App.ev().woRule);
      await p.click('label:has(input[data-change="wo-rule"][value="delete"])'); await p.waitForTimeout(150); const b = await p.evaluate(() => App.ev().woRule);
      ok(a === "keep" && b === "delete", `${W}: 押すと設定が変わる ${a} → ${b}`);
      await p.evaluate(() => { App.ui.tab = "matches"; App.render(); });
      const hasOut = await p.evaluate(() => !!document.querySelector(".hoshi tr.is-out") && [...document.querySelectorAll(".hoshi td.rank")].some((td) => td.textContent.includes("棄権")));
      ok(hasOut, `${W}: 星取表で棄権した人は薄く、順位の欄が「棄権」`);
    }
    ok(!errs.length, `${W}: エラーなし ${errs.join(" / ")}`);
  }
  await br.close();
  console.log(ng ? `NG ${ng}件` : "全部OK"); process.exit(ng ? 1 : 0);
})();
