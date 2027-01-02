// 交流戦(1/2): トーナメントの初戦で負けた人だけの、もう1つのトーナメントをボタン1つで作る / シードの人の2回戦も初戦 / 棄権の人は入れない / あとから負けた人を足す / ダブルス・団体戦 / タイムテーブルは初戦のあと
const { ok, finish, launch, newPage, openFresh, makeTaikai, showAllSections } = require("./lib/browser.cjs");
(async () => {
  const br = await launch();
  for (const W of [1280, 390]) {
    const { p, errs } = await newPage(br, W, 900); await showAllSections(p); await openFresh(p); await makeTaikai(p, "見本大会");
    // 12人(4人は1回戦なし)。b(n) 番目の試合を a の勝ちにする
    const mk = (type, n, extra = {}) => p.evaluate(([type, n, extra]) => {
      const t = App.tkInfo(App.ui.taikaiId); App.tkAddKid(t, { sex: "男子", type, fmt: "1d2s", how: "tournament", cat: type === "team" ? "男子団体" : type === "doubles" ? "男子ダブルス" : "男子シングルス 1部" });
      const e = Object.values(App.events()).sort((a, b) => b.createdAt - a.createdAt).find((x) => x.type === type && !x.tkShell); const S = ["東高", "西高", "南高", "北高", "緑高", "港高"];
      const m = type === "team" ? n * 5 : type === "doubles" ? n * 2 : n;
      for (let i = 0; i < m; i++) e.players.push({ id: type[0] + i, name: "選手" + i, school: type === "team" ? "チーム" + Math.floor(i / 5) : S[i % 6], level: 3 });
      if (type === "doubles") for (let i = 0; i < n; i++) e.pairs.push({ id: "pr" + i, a: "d" + 2 * i, b: "d" + (2 * i + 1), level: 3 });
      Object.assign(e, extra); App.makeBracket(e); App.Store.save(e); App.A["open-event"]({ dataset: { id: e.id } }); App.ui.tab = "bracket"; App.render(); return e.id;
    }, [type, n, extra]);
    const play = (id, r, k = 99, wo = -1) => p.evaluate(([id, r, k, wo]) => { const e = App.events()[id], st = Core.bracketState(e); st.rounds[r - 1].filter((n) => n.real && !(n.o && n.o.winner)).slice(0, k).forEach((n, i) => { e.bracket.results[n.mid] = i === wo ? { a: n.a, b: n.b, g: [], wo: n.b } : { a: n.a, b: n.b, g: [], win: n.a }; }); App.Store.save(e); App.render(); }, [id, r, k, wo]);
    const open = (id) => p.evaluate((id) => { App.A["open-event"]({ dataset: { id } }); App.ui.tab = "bracket"; App.render(); }, id);
    const info = () => p.evaluate(() => { const e = App.ev(); return { cat: e.cat, n: Core.entries(e).length, slots: e.bracket ? e.bracket.slots.filter(Boolean).length : 0, pts: e.points, from: !!e.fromFirst }; });

    const s = await mk("singles", 12);
    ok(!(await p.$(".consol")), `${W}: 始まる前は出ない`);
    await play(s, 1, 99, 0); // 1回戦4試合、うち1つは棄権
    ok(/3人/.test(await p.textContent(".consol")), `${W}: 1回戦の4試合で負けた人のうち、棄権の1人をのぞいて3人 (${(await p.textContent(".consol")).trim()})`);
    if (process.env.SHOTS) await p.locator(".consol").screenshot({ path: `${process.env.SHOTS}/consol-1-${W}.png` });
    await p.click('[data-action="consol"]'); ok(/初戦が、まだ4試合/.test(await p.textContent(".consol")), `${W}: 2回戦からの人の初戦が残っていると知らせる`);
    await p.click('[data-action="consol-yes"]'); await p.waitForTimeout(150);
    let i = await info(); ok(i.cat === "男子シングルス 1部 交流戦" && i.n === 3 && i.slots === 3 && i.from, `${W}: 作れる ${JSON.stringify(i)}`);
    ok(!(await p.$(".consol")), `${W}: 交流戦の中には出ない`);
    await open(s); await play(s, 2); ok(/あとから負けた/.test(await p.textContent(".consol")), `${W}: 2回戦で負けた(初戦だった)人を足せる (${(await p.textContent(".consol")).trim()})`);
    if (process.env.SHOTS) await p.locator(".consol").screenshot({ path: `${process.env.SHOTS}/consol-2-${W}.png` });
    const want = await p.evaluate((id) => { const e = App.events()[id], st = Core.bracketState(e), c = {}; st.rounds.flat().forEach((n) => { if (n.real && n.o && n.o.winner && !n.o.wo) { [n.a, n.b].forEach((x) => (c[x] = (c[x] || 0) + 1)); } }); const lost = new Set(st.rounds.flat().filter((n) => n.real && n.o && n.o.winner && !n.o.wo).map((n) => (n.o.winner === n.a ? n.b : n.a))); return Object.keys(c).filter((x) => c[x] === 1 && lost.has(x)).sort().join(); }, s);
    await p.click('[data-action="consol-more"]'); await p.waitForTimeout(150);
    const got = await p.evaluate(() => Core.entries(App.ev()).map((x) => x.id).sort().join()); i = await info();
    ok(got === want && i.slots === i.n, `${W}: 1試合しかできなかった人の全員が入って、表も組み直る (${i.n}人)`);
    const cid = await p.evaluate(() => App.ev().id);
    await open(s); await play(s, 3); ok(!/あとから負けた/.test(await p.textContent(".consol")), `${W}: 2試合目で負けた人は入れない`);
    // タイムテーブル: 交流戦の試合は、その人の初戦のあと
    const plan = await p.evaluate(([s, c]) => { const t = App.events()[s].taikai.id, r = App.tkPlanOf(t, { start: "09:00", courts: 2, matchMin: 20, teamMin: 60, lunch: "", lunchMin: 45 }), first = {}; r.filter((x) => x.e.id === s).forEach((x) => x.people.forEach((q) => (first[q] = Math.min(first[q] || Infinity, +x.end)))); const C = r.filter((x) => x.e.id === c); return [C.length, C.filter((x) => x.people.some((q) => +x.start < first[q])).length]; }, [s, cid]);
    ok(plan[0] === 5 && plan[1] === 0, `${W}: タイムテーブルで、交流戦はその人の初戦のあと (${plan})`);
    // 名前を変えるとついてくる・複製には入らない
    await p.evaluate(() => { App.ui.view = "taikai"; App.render(); });
    ok((await p.$$('.tk-row:has-text("交流戦") [data-action="tk-tag"]')).length === 0, `${W}: 交流戦に鉛筆は出さない`);
    await p.click('.tk-row:has(.tk-open b:text-is("男子シングルス 1部")) [data-action="tk-tag"]'); await p.fill("#tk-tag-in", "2部"); await p.press("#tk-tag-in", "Enter"); await p.waitForTimeout(100);
    ok(await p.evaluate((c) => App.events()[c].cat === "男子シングルス 2部 交流戦", cid), `${W}: 元の種目の名前を変えると、交流戦もついてくる`);

    const d = await mk("doubles", 8); await play(d, 1); await p.click('[data-action="consol"]'); await p.waitForTimeout(150); i = await info();
    ok(i.cat === "男子ダブルス 交流戦" && i.n === 4 && i.slots === 4, `${W}: ダブルス。初戦が全部終わっていれば聞かない ${JSON.stringify(i)}`);
    const g = await mk("team", 4);
    await p.evaluate((id) => { const e = App.events()[id], st = Core.bracketState(e); st.rounds[0].forEach((n) => (e.bracket.results[n.mid] = { a: n.a, b: n.b, g: [], win: n.a })); App.Store.save(e); App.render(); }, g);
    if (await p.$('[data-action="consol"]')) { await p.click('[data-action="consol"]'); await p.waitForTimeout(150); i = await info(); ok(i.cat === "男子団体 交流戦" && i.n === 2, `${W}: 団体戦 ${JSON.stringify(i)}`); } else ok(false, `${W}: 団体戦で出ない`);
    await p.evaluate(() => { App.ui.view = "taikai"; App.render(); }); const before = await p.evaluate(() => Object.keys(App.events()).length);
    await p.evaluate(() => App.A["tk-copy"]()); await p.waitForTimeout(150);
    ok(await p.evaluate(() => !App.tkInfo(App.ui.taikaiId).kids.some((k) => /交流戦/.test(k.cat))) && before, `${W}: 来年用の複製には入らない`);
    ok((await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, `${W}: 横にはみ出さない`);
    ok(!errs.length, `${W}: エラーなし ${errs.join(" / ")}`);
  }
  finish();
})();
