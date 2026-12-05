// タップで入れ替え(タブレットでドラッグしにくいとき): ⇄ → 相手をタップ / 待機の人を試合へ / ペアごと / 試合から待機へ / やめる
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  for (const [w, touch] of [[1024, true], [390, true], [1280, false]]) {
    const ctx = await br.newContext({ viewport: { width: w, height: 900 }, hasTouch: touch, isMobile: touch && w < 600 });
    const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
    p.on("dialog", (d) => d.accept());
    const tap = (sel) => (touch ? p.tap(sel) : p.click(sel));
    await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(400);
    await p.evaluate(() => { localStorage.clear(); }); await p.reload(); await p.waitForTimeout(400);
    await p.evaluate(() => App.A.sample({ dataset: { type: "demo" } })); await p.waitForTimeout(500);
    await p.evaluate(() => { App.ui.tab = "rounds"; App.render(); }); await p.waitForSelector(".pmatch");
    const R = () => p.evaluate(() => { const e = App.ev(), r = e.practice.rounds[e.practice.rounds.length - 1]; return { ri: e.practice.rounds.length - 1, m: r.matches.map((m) => [m.a.slice(), m.b.slice()]), rest: r.rest.slice() }; });
    let r0 = await R();
    const k1 = `${r0.ri}:0:a:0`, k2 = `${r0.ri}:1:b:0`;
    const A1 = r0.m[0][0][0], B1 = r0.m[1][1][0];
    ok((await p.$$(".pmatch .swap-btn")).length > 0, `${w}: 選手の横に ⇄ ボタンがある`);
    // 1) ⇄ → 相手の名前をタップ → 入れ替わる
    await tap(`.swap-btn[data-id="${k1}"]`); await p.waitForTimeout(150);
    ok(await p.isVisible("#pick-bar") && (await p.textContent("#pick-bar")).includes("を選びました"), `${w}: ⇄ を押すと『○○を選びました』の案内が出る`);
    await tap(`[data-drop-id="${k2}"] .plink`); await p.waitForTimeout(250);
    let r1 = await R();
    ok(r1.m[0][0][0] === B1 && r1.m[1][1][0] === A1, `${w}: 相手の名前をタップすると入れ替わる`);
    ok(!(await p.$("#pick-bar")), `${w}: 入れ替えたら案内は消える`);
    ok(!(await p.$('[data-action="pplayer-close"]')), `${w}: 選んでいる最中に名前をタップしても、選手のページは開かない`);
    // 2) 選んだあと「やめる」
    await tap(`.swap-btn[data-id="${k1}"]`); await p.waitForTimeout(120); await tap("#pick-bar [data-pick-cancel]"); await p.waitForTimeout(150);
    ok(!(await p.$("#pick-bar")) && JSON.stringify((await R()).m) === JSON.stringify(r1.m), `${w}: 『やめる』で何も変わらない`);
    // 3) 同じ ⇄ をもう一度でやめる
    await tap(`.swap-btn[data-id="${k1}"]`); await p.waitForTimeout(120); await tap(`.swap-btn[data-id="${k1}"]`); await p.waitForTimeout(150);
    ok(!(await p.$("#pick-bar")), `${w}: 同じ ⇄ をもう一度押すとやめる`);
    // 4) 試合 → 待機(試合に入っていない人の場所)
    const out = r1.m[2][0][0];
    await tap(`.swap-btn[data-id="${r1.ri}:2:a:0"]`); await p.waitForTimeout(120);
    await tap(`:is(.bench,.rest-out)[data-drop-id="${r1.ri}"]`); await p.waitForTimeout(300);
    let r2 = await R();
    ok(r2.rest.includes(out) || !r2.m.flat(2).includes(out) || (await p.isVisible(".ask, [data-action=ask-cancel]")), `${w}: 待機の場所をタップすると、その人を試合から外す(登録ペアなら確認が出る)`);
    if (await p.$('[data-action="ask-cancel"]')) { await tap('[data-action="ask-cancel"]'); await p.waitForTimeout(150); }
    // 6) ペアごと: ⠿ をタップ → 別のペアの枠をタップ
    const gids = (await p.$$eval(".team-grip", (g) => g.map((x) => x.dataset.dragId))).filter((k) => k.startsWith(r1.ri + ":"));
    ok(gids.length >= 2, `${w}: ペアの ⠿ がある`);
    if (gids.length >= 2) {
      const ka = gids[0], kb = gids[gids.length - 1];
      const [ri, mi, sd] = ka.split(":"), [rj, mj, sj] = kb.split(":");
      const before = await R(); const pa = before.m[mi][sd === "a" ? 0 : 1].join(), pb = before.m[mj][sj === "a" ? 0 : 1].join();
      await tap(`.team-grip[data-drag-id="${ka}"]`); await p.waitForTimeout(120);
      ok((await p.textContent("#pick-bar")).includes("ペア"), `${w}: ⠿ をタップするとペアを選ぶ`);
      await tap(`.team[data-drop-id="${kb}"] .pschool`); await p.waitForTimeout(300);
      const after = await R();
      ok(after.m[mi][sd === "a" ? 0 : 1].join() === pb && after.m[mj][sj === "a" ? 0 : 1].join() === pa, `${w}: 別のペアをタップすると、ペアごと入れ替わる`);
    }
    // 7) 選んでいる最中にタブを押したら、選ぶのをやめて、そのタブに行く
    await tap(`.swap-btn[data-id="${k1}"]`); await p.waitForTimeout(120);
    await p.evaluate(() => scrollTo(0, 0)); await tap('[data-action="tab"][data-tab="players"]'); await p.waitForTimeout(250);
    ok(!(await p.$("#pick-bar")) && (await p.evaluate(() => App.ui.tab)) === "players", `${w}: 選んでいる最中にほかのタブを押すと、やめてそのタブへ`);
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${w}: 横にはみ出さない`);
    ok(!errs.length, `${w}: 画面のエラーなし ${errs.join(" / ")}`);
    await ctx.close();
  }
  console.log(ng ? `NG ${ng}件` : "全部OK");
  await br.close(); process.exit(ng ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
