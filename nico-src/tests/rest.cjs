// 試合のあとの休み: 試合が終わった時刻を覚えて、「何時から出られるか」を出す。団体戦の正式な順番と前のデータの移しかえ
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  for (const W of [1280, 390]) {
    const p = await (await br.newContext({ viewport: { width: W, height: 900 } })).newPage(); await require("./_allsec.js")(p); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
    await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(400);
    await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
    await p.click('[data-action="sample-taikai"]'); await p.waitForTimeout(300);
    ok((await p.$eval('[data-change="run-rest"]', (s) => s.value)) === "15", `${W}: 休みは最初15分`);
    // 女子ダブルスのAリーグの結果を消して、1試合だけ終わらせる
    const r = await p.evaluate(() => {
      const e = Object.values(App.events()).find((x) => x.cat === "女子ダブルス");
      const l = e.leagues[0];
      const pairs = Core.roundRobin(l.ids).flatMap((x) => x.pairs);
      pairs.forEach(([a, b]) => { delete e.results[Core.keyOf(a, b)]; });
      App.Store.save(e); App.render();
      const [a, b] = pairs[0];
      Core.setScore ? 0 : 0;
      e.results[Core.keyOf(a, b)] = { g: [[15, 10], [15, 8]] };
      App.Store.save(e); App.render();
      return { fin: !!(e.fin && e.fin["l:" + Core.keyOf(a, b)]), name: Core.entryMap(e)[a].name };
    });
    ok(r.fin, `${W}: 試合が終わった時刻を覚えた`);
    const chips = await p.$$eval(".run .rest-chip", (c) => c.map((x) => x.textContent));
    ok(chips.length >= 1 && /から\(あと1[45]分\)/.test(chips[0]), `${W}: 次に呼べる試合に「休み中: ○時○分から(あと15分)」 ${chips[0]}`);
    await p.selectOption('[data-change="run-rest"]', "0"); await p.waitForTimeout(200);
    ok((await p.$$(".run .rest-chip")).length === 0, `${W}: 「なし」にすると出ない`);
    await p.selectOption('[data-change="run-rest"]', "20"); await p.waitForTimeout(200);
    ok(/あと(19|20)分/.test(await p.$eval(".run .rest-chip", (x) => x.textContent)), `${W}: 20分にすると あと20分`);
    // 種目ごとに変える: 女子ダブルスだけ30分
    await p.click('.tk-row .tk-open >> nth=1'); await p.waitForTimeout(300);
    ok(/大会と同じ\(20分\)/.test(await p.$eval('[data-change="kid-rest"] option:checked', (o) => o.textContent)), `${W}: 種目の画面は「大会と同じ(20分)」`);
    await p.selectOption('[data-change="kid-rest"]', "30"); await p.waitForTimeout(200);
    await p.evaluate(() => { App.ui.view = "taikai"; App.render(); }); await p.waitForTimeout(200);
    ok(/あと(29|30)分/.test(await p.$eval(".run .rest-chip", (x) => x.textContent)), `${W}: 女子ダブルスだけ30分になる`);
    await p.evaluate(() => { const e = Object.values(App.events()).find((x) => x.cat === "女子ダブルス"); delete e.restMin; App.render(); });
    // 団体戦の順番
    const ord = await p.evaluate(() => Object.fromEntries(Object.entries(Core.TEAM_FMT).map(([k, v]) => [k, v.order.join(",")])));
    ok(ord["1d2s"] === "D1,S1,S2" && ord["2d3s"] === "D1,D2,S1,S2,S3" && ord["2d1s"] === "D1,S1,D2", `${W}: 団体戦の順番 ${JSON.stringify(ord)}`);
    // 前の版(単1,複1,単2)でしまった試合が、新しい並び(複,単1,単2)に移る
    const mv = await p.evaluate(() => {
      const e = Core.migrate({ v: Core.SCHEMA, id: "x", name: "t", mode: "tournament", type: "team", teamFmt: "1d2s", players: [], tie: { "a|b": { subs: [{ g: [[15, 1]], tag: "S1" }, { g: [[15, 2]], tag: "D1" }, { g: [[15, 3]], tag: "S2" }] } } });
      const again = Core.migrate(JSON.parse(JSON.stringify(e)));
      return [e.tie["a|b"].subs.map((s) => s.tag).join(","), again.tie["a|b"].subs.map((s) => s.tag).join(",")];
    });
    ok(mv[0] === "D1,S1,S2" && mv[1] === "D1,S1,S2", `${W}: 前のデータを正しい順に移す(2回目はそのまま) ${mv}`);
    ok(!errs.length, `${W}: エラーなし ` + errs.join(" / "));
  }
  await br.close(); console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
})();
