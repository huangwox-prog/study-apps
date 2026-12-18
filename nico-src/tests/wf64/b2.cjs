const { open, toTop, goCat } = require("./lib2.cjs");
(async () => {
  const { ctx, p } = await open();
  console.log("名前(全角空白)", await p.evaluate(() => Object.values(App.events()).find((e) => e.cat === "男子シングルス").players.slice(0, 3).map((x) => JSON.stringify(x.name) + x.level).join(" ")));
  console.log("実人数", await p.evaluate(() => new Set(Object.values(App.events()).filter((e) => e.taikai && !e.tkShell).flatMap((e) => e.players.map((x) => x.name.replace(/\s+/g, "") + "|" + x.school))).size));
  // 男子S: シード4人(北陵2人)・5〜8位
  await goCat(p, "男子シングルス", "bracket");
  await p.click("details.seedbox:not(.drawpri) summary"); await p.waitForTimeout(150);
  const rows = await p.$$eval(".seed-row", (r) => r.map((x) => x.innerText.replace(/\n/g, " ")));
  console.log("シード候補 上位", rows.slice(0, 5));
  for (let i = 0; i < 4; i++) { await p.selectOption(`details.seedbox:not(.drawpri) select >> nth=${i}`, String(i + 1)); await p.waitForTimeout(60); }
  await p.check('[data-change="t-fifth"]'); await p.waitForTimeout(100);
  await p.click('[data-action="build"]'); await p.waitForTimeout(400);
  console.log("男子S", await p.evaluate(() => {
    const e = App.ev(), st = Core.bracketState(e), em = Core.entryMap(e), N = e.bracket.slots.length;
    const ms = Core.bracketMatches(st); const r0 = Math.min(...ms.map((n) => n.r));
    const first = ms.filter((n) => n.r === r0);
    const same = first.filter((n) => em[n.a] && em[n.b] && em[n.a].school === em[n.b].school).map((n) => em[n.a].name + "-" + em[n.b].name);
    const byes = e.bracket.slots.filter((x) => !x).length;
    const seeds = Object.entries(e.seeds).map(([id, s]) => `${s}:${em[id].name}(${em[id].school})@${e.bracket.slots.indexOf(id)}`);
    // シードの相手がバイか
    const seedBye = Object.keys(e.seeds).map((id) => { const i = e.bracket.slots.indexOf(id); return !e.bracket.slots[i ^ 1]; });
    return JSON.stringify({ N, byes, 一回戦: first.length, 同校の一回戦: same, seeds, シードはバイ: seedBye, 試合数: ms.length, extra: (st.extra || []).length });
  }));
  await p.screenshot({ path: "/tmp/wf/b2-ms.png", fullPage: false });
  // 女子D: 3組リーグ
  await goCat(p, "女子ダブルス", "players"); await p.click('[data-action="tk-mode"][data-v="league"]'); await p.waitForTimeout(150);
  await goCat(p, "女子ダブルス", "leagues"); 
  console.log("女子D 大きさ", await p.$$eval('[data-action="gsize"]', (a) => a.map((x) => x.textContent).join(",")));
  await p.click('[data-action="gsize"][data-k="3"]'); await p.waitForTimeout(100); await p.click('[data-action="auto"]'); await p.waitForTimeout(300);
  console.log("女子D", await p.evaluate(() => { const e = App.ev(), em = Core.entryMap(e); return e.leagues.map((l) => l.ids.map((id) => em[id].school).join("/")).join(" | "); }));
  // 混合D トーナメント
  await goCat(p, "混合ダブルス", "bracket"); await p.click('[data-action="build"]'); await p.waitForTimeout(300);
  console.log("混合D", await p.evaluate(() => Core.bracketMatches(Core.bracketState(App.ev())).length));
  // 女子団体 リーグ(1リーグ4チーム)
  await goCat(p, "女子団体", "players"); await p.click('[data-action="tk-mode"][data-v="league"]'); await p.waitForTimeout(150);
  await goCat(p, "女子団体", "leagues");
  console.log("女子団体 大きさ", await p.$$eval('[data-action="gsize"]', (a) => a.map((x) => x.textContent).join(",")));
  await p.click('[data-action="gsize"][data-k="4"]'); await p.waitForTimeout(100); await p.click('[data-action="auto"]'); await p.waitForTimeout(300);
  console.log("女子団体 tabs", await p.$$eval('[data-action="tab"]', (a) => a.map((x) => x.dataset.tab).join(",")), await p.evaluate(() => App.ev().leagues.length));
  // 男子団体 トーナメント5チーム(中央は2人)
  await goCat(p, "男子団体", "players");
  console.log("男子団体 注意", await p.$$eval(".tm-row .busy-chip", (x) => x.map((y) => y.textContent)));
  await goCat(p, "男子団体", "bracket"); await p.click('[data-action="build"]'); await p.waitForTimeout(300);
  console.log("男子団体", await p.evaluate(() => { const e = App.ev(); return `slots${e.bracket.slots.length} 試合${Core.bracketMatches(Core.bracketState(e)).length}`; }));
  console.log("errs", p.errs); await ctx.close();
})();
