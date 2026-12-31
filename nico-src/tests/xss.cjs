// 大会名・名前・学校・県・ブロックに仕込んだ悪いHTMLが、どの画面でも動かないこと
const { ok, finish, TAB, serve, launch, newPage } = require("./lib/browser.cjs");
serve(8767);
(async () => {
  const br = await launch();
  const { p, errs } = await newPage(br, 1280, 900);
  await p.route(/jsdelivr/, (r) => r.abort());
  await p.goto("http://localhost:8767/clear/xss.html"); await p.waitForSelector(".home-title");
  for (const [type, mode] of [["practice", "practice"], ["league", "league"], ["tournament", "tournament"]]) {
    const tabs = await p.evaluate(([type, mode]) => {
      const P = (t) => `<img src=x onerror="window.__x=(window.__x||[]).concat('${t}')">"'><svg onload="window.__x=(window.__x||[]).concat('${t}')"></svg>`;
      let s; try { s = App.makeSample(type); } catch (e) { s = null; }
      if (!s) return null;
      s.mode = mode; s.name = P("event"); s.players.forEach((x, i) => { x.name = P("name"); x.school = P("school" + (i % 3)); x.pref = P("pref"); x.block = P("block"); });
      App.events()[s.id] = s; App.setCurrent(s.id); App.ui.view = "event"; App.render();
      return [...document.querySelectorAll('[data-action="tab"]')].map((b) => b.dataset.tab);
    }, [type, mode]);
    ok(!!tabs, type + ": 見本を作れる"); if (!tabs) continue;
    for (const t of tabs) { await p.click(TAB(t)).catch(() => {}); await p.waitForTimeout(300);
      for (const a of ["auto-pairs", "auto", "auto-yes", "build", "build-yes", "first-round", "ask-create", "pround", "ask-create", "pround", "ask-create"]) { const b = await p.$(`[data-action="${a}"]`); if (b) { await b.click().catch(() => {}); await p.waitForTimeout(300); } } }
    await p.click('[data-action="home"]').catch(() => {}); await p.waitForTimeout(300);
    console.log(type, "tabs:", tabs.join(","), "rounds/matches:", await p.evaluate(() => { const e = App.ev() || {}; return JSON.stringify([ (e.rounds||[]).length, (e.leagues||[]).length, !!e.bracket ]); })); await p.click('[data-action="home"]').catch(() => {}); await p.waitForTimeout(300);
  }
  const fired = await p.evaluate(() => [...new Set(window.__x || [])]);
  ok(!fired.length, "名前などに仕込んだHTMLは1つも動かない " + fired.join(","));
  ok(!errs.length, "画面のエラーなし " + errs.slice(0, 5).join(" / "));
  await finish();
})();
