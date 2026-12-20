// 大会の会場(会場が2つ以上)と、大会のリーグ戦の「2日目を作る」
const BR = process.env.BROWSER === "webkit" ? "webkit" : "chromium";
const PW = require(BR === "webkit" ? "/tmp/wk/node_modules/playwright" : process.env.PLAYWRIGHT || "playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const srv = http.createServer((q, r) => { const f = path.join(__dirname, "site", q.url.split("?")[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": f.endsWith(".js") ? "text/javascript" : "text/html" }); r.end(d); }); }).listen(8790);
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = BR === "webkit" ? await PW.webkit.launch() : await PW.chromium.launch({ executablePath: process.env.CHROME, args: ["--no-sandbox"] });
  for (const W of [1280, 390]) {
    const p = await (await br.newContext({ viewport: { width: W, height: 900 } })).newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
    await p.goto("http://localhost:8790/clear/plain.html"); await p.waitForTimeout(3000);
    // 見本の大会に、男子団体・女子団体(どちらもリーグ戦、同じ12校)を足す
    const tid = await p.evaluate(() => {
      App.A["sample-taikai"]();
      const sh = Object.values(App.events()).find((x) => x.tkShell), t = sh.taikai;
      const SC = ["一中", "二中", "三中", "四中", "五中", "六中", "七中", "八中", "九中", "十中", "東中", "西中"];
      ["男子団体", "女子団体"].forEach((cat, ci) => {
        const e = Core.blankEvent({ id: "vt" + ci, name: `${t.name} ${cat}`, mode: "league", type: "team", teamFmt: "1d2s", taikai: { id: t.id, name: t.name, venue: "" }, cat, catOrder: 10 + ci, teamOrd: 2, groupSize: 3 });
        SC.forEach((sc, i) => { for (let k = 0; k < 3; k++) e.players.push({ id: `p${ci}_${i}_${k}`, name: `${sc}${cat}${k}`, school: sc, level: 3 }); });
        const teams = SC.map((sc) => "T_" + sc);
        // わざと男子と女子で違う学校の組み合わせにする(そのままだと会場が分かれる)
        const ord = ci ? [0, 4, 8, 1, 5, 9, 2, 6, 10, 3, 7, 11] : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
        e.leagues = [0, 1, 2, 3].map((g) => ({ id: `L${ci}${g}`, ids: ord.slice(g * 3, g * 3 + 3).map((i) => teams[i]) }));
        App.events()[e.id] = Core.migrate(e); App.Store.save(App.events()[e.id]);
      });
      App.ui.view = "taikai"; App.ui.taikaiId = t.id; App.ui.tkSecOf = { [t.id]: "venues" }; App.render();
      return t.id;
    });
    if (W < 800) await p.evaluate(() => document.querySelector(".venues").scrollIntoView());
    ok(await p.isVisible(".venues"), `${W}: 会場の欄が出る`);
    await p.click('[data-action="venue-add"]'); await p.waitForTimeout(150);
    ok((await p.$$(".venue-row")).length === 2, `${W}: 「会場を入れる」で会場が2つ`);
    await p.fill('.venue-row:nth-of-type(1) input[data-change="venue-name"]', "北体育館"); await p.press('.venue-row:nth-of-type(1) input[data-change="venue-name"]', "Tab"); await p.waitForTimeout(100);
    await p.fill('.venue-row >> nth=1 >> input[data-change="venue-courts"]', "6"); await p.press('.venue-row >> nth=1 >> input[data-change="venue-courts"]', "Tab"); await p.waitForTimeout(100);
    const vs = await p.evaluate((tid) => App.tkVenues(tid).map((v) => v.name + ":" + v.courts), tid);
    ok(vs.join(",") === "北体育館:4,会場B:6", `${W}: 会場の名前とコートの数を直せる ${vs}`);
    ok(await p.isVisible('[data-action="venue-auto"]'), `${W}: 自動で割り振るボタン`);
    // 自動で割り振る
    await p.click('[data-action="venue-auto"]'); await p.waitForTimeout(200);
    const r = await p.evaluate((tid) => { const r = App.tkVenueReport(tid); return { split: r.split, none: r.none, loads: r.loads.map((x) => x.load) }; }, tid);
    ok(r.none === 0, `${W}: 全部に会場が決まる`);
    // 同じ学校が男女で別のリーグに散らばっているので、全部を同じ会場にはできない。それでも分かれる学校はできるだけ少なく
    const sameVenue = await p.evaluate(() => { const m = App.events().vt0, f = App.events().vt1; const vOf = (e, sc) => { const l = e.leagues.find((l) => l.ids.includes("T_" + sc)); return e.lgVenue[l.id]; }; return ["一中", "二中", "三中", "四中", "五中", "六中", "七中", "八中", "九中", "十中", "東中", "西中"].filter((sc) => vOf(m, sc) === vOf(f, sc)).length; });
    ok(sameVenue + r.split.length >= 12 && r.loads.every((x) => x > 0), `${W}: 割り振りの結果 同じ会場${sameVenue}校・分かれる${r.split.length}校・試合数 ${r.loads.join("/")}`);
    // 男女が同じ組み合わせなら、全部の学校が同じ会場になる
    await p.evaluate(() => { const m = App.events().vt0, f = App.events().vt1; f.leagues = m.leagues.map((l, i) => ({ id: `L1${i}`, ids: l.ids.slice() })); f.lgVenue = {}; m.lgVenue = {}; App.Store.save(f); App.Store.save(m); App.render(); });
    await p.click('[data-action="venue-auto"]'); await p.waitForTimeout(200);
    const r2 = await p.evaluate((tid) => App.tkVenueReport(tid), tid);
    ok(r2.split.length === 0, `${W}: 男女の組み合わせが同じなら、どの学校も全部の試合が同じ会場 (分かれる ${r2.split.length}校)`);
    ok(await p.isVisible(".venue-ok"), `${W}: 「どの学校も同じ会場です」と出る`);
    // 手で直す
    await p.selectOption('select[data-change="venue-set"] >> nth=0', { index: 0 });
    await p.waitForTimeout(150);
    ok(await p.isVisible(".venue-warn"), `${W}: 手で未定にすると、注意が出る`);
    await p.click('[data-action="venue-auto"]'); await p.waitForTimeout(150);
    // タイムテーブル: 会場ごとのコートで組む
    await p.evaluate((tid) => { App.ui.tkSecOf = { [tid]: "plan" }; App.ui.tkPlanOpen = true; App.render(); }, tid);
    const pl = await p.evaluate(() => [...document.querySelectorAll(".plan-t tbody tr:not(.plan-lunch)")].map((r) => r.cells[1].textContent));
    const vn = new Set(pl.map((x) => x.replace(/\s*\d+$/, "")));
    ok(vn.has("北体育館") && vn.has("会場B") && pl.every((x) => /^(北体育館 [1-4]|会場B [1-6])$/.test(x)), `${W}: タイムテーブルは会場ごとのコート(北体育館1〜4・会場B1〜6) ${[...vn].join(",")}`);
    // 試合の進行: 会場でしぼる
    await p.evaluate((tid) => { App.ui.tkSecOf = { [tid]: "run" }; App.render(); }, tid);
    if (W < 800) await p.evaluate(() => document.querySelector(".venue-f").scrollIntoView());
    ok(await p.isVisible(".venue-f"), `${W}: 試合の進行に会場のボタン`);
    const n0 = (await p.$$(".run-row")).length;
    await p.click('.venue-f button:has-text("北体育館")'); await p.waitForTimeout(150);
    const rows = await p.$$eval(".run-row .run-cat", (x) => x.map((y) => y.textContent));
    ok(rows.length > 0 && rows.length < n0 && rows.every((x) => x.includes("北体育館")), `${W}: 北体育館の試合だけ (${rows.length}/${n0})`);
    await p.click('.venue-f button:has-text("全部の会場")'); await p.waitForTimeout(150);
    ok((await p.$$(".run-row")).length === n0, `${W}: 全部の会場に戻せる`);
    // リーグの見出しに会場
    await p.evaluate(() => { App.A["open-event"]({ dataset: { id: "vt0" } }); App.ui.tab = "overview"; App.render(); });
    ok((await p.$$eval(".venue-chip", (x) => x.map((y) => y.textContent))).some((x) => /北体育館|会場B/.test(x)), `${W}: リーグの順位一覧に会場の印`);
    // 2日目を作る(大会のリーグ戦): 全部の結果を入れてから
    await p.evaluate(() => { const e = App.events().vt0; e.leagues.forEach((l) => { for (let i = 0; i < l.ids.length; i++) for (let j = i + 1; j < l.ids.length; j++) { const a = l.ids[i], b = l.ids[j]; [0, 1].forEach((si) => { Core.tieSetScore(e, a, b, si, 0, 0, 21); Core.tieSetScore(e, a, b, si, 0, 1, 10); Core.tieSetScore(e, a, b, si, 1, 0, 21); Core.tieSetScore(e, a, b, si, 1, 1, 12); }); Core.tieSyncAny(e, a, b); } }); App.Store.save(e); App.render(); });
    ok(await p.isVisible('[data-action="next-day"]'), `${W}: 大会のリーグ戦にも「2日目を作る」`);
    await p.click('[data-action="next-day"]'); await p.waitForTimeout(300);
    const nd = await p.evaluate(() => { const e = App.ev(), old = App.events().vt0; const met = new Set(); old.leagues.forEach((l) => { for (let i = 0; i < l.ids.length; i++) for (let j = i + 1; j < l.ids.length; j++) met.add([l.ids[i], l.ids[j]].sort().join("|")); }); let rep = 0; e.leagues.forEach((l) => { for (let i = 0; i < l.ids.length; i++) for (let j = i + 1; j < l.ids.length; j++) if (met.has([l.ids[i], l.ids[j]].sort().join("|"))) rep++; }); return { cat: e.cat, tk: e.taikai && e.taikai.id === old.taikai.id, n: e.leagues.length, rep, tie: Object.keys(e.tie || {}).length, res: Object.keys(e.results || {}).length, venue: Object.keys(e.lgVenue || {}).length }; });
    ok(nd.cat === "男子団体 2日目" && nd.tk, `${W}: 同じ大会に「男子団体 2日目」ができる (${nd.cat})`);
    ok(nd.n === 4 && nd.rep === 0, `${W}: 1日目と同じ相手はいない (同じ相手 ${nd.rep}組)`);
    ok(!nd.tie && !nd.res && !nd.venue, `${W}: オーダー・結果・会場は持ち越さない`);
    ok(await p.evaluate(() => App.tkInfo(App.ev().taikai.id).kids.some((k) => k.cat === "男子団体 2日目")), `${W}: 大会の実施種目の一覧にも出る`);
    ok(!errs.length, `${W}: エラーなし ${errs.join(" / ")}`);
  }
  await br.close(); srv.close();
  console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
})();
