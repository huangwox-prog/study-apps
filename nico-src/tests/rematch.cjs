// 決勝・下位トーナメント: 同じ予選リーグの2人は、1回戦でまた当たらない(避けられる並びがあるとき)/ 組み直しても同じ / 名簿の一括取り込み: 同姓同名が別の学校にいてもペアがずれない(1/2)
const { ok, finish, launch, newPage, openFresh, showAllSections, makeTaikai } = require("./lib/browser.cjs");
(async () => {
  const br = await launch(), { p, errs } = await newPage(br, 1280, 900); await showAllSections(p); await openFresh(p);
  const r = await p.evaluate(() => {
    const out = {}, S = "ABCDEFGH".split("");
    for (const top of [2, 3]) for (const nL of [3, 4, 8]) for (let t = 0; t < 40; t++) {
      const e = Core.blankEvent({ id: "x" + t, mode: "tournament", type: "singles" }); Object.assign(e, { partnerOf: {}, lgOf: {}, r1School: true });
      // 学校は全員ちがうので、再戦はいつでも避けられる
      for (let l = 0; l < nL; l++) { for (let k = 0; k < top; k++) { const id = k + "_" + l; e.players.push({ id, name: id, school: "校" + id, level: 3 }); e.lgOf[id] = [l, k]; } e.seeds["0_" + l] = l + 1; e.partnerOf["0_" + l] = "1_" + l; e.partnerOf["1_" + l] = "0_" + l; }
      Core.buildBracket(e); const s = e.bracket.slots, key = `${top}位まで・${nL}リーグ`; out[key] = out[key] || 0;
      for (let i = 0; i < s.length; i += 2) if (s[i] && s[i + 1] && s[i].slice(2) === s[i + 1].slice(2)) out[key]++;
    }
    return out;
  });
  for (const [k, n] of Object.entries(r)) ok(n === 0, `${k}: 40回作って、1回戦の再戦は ${n}回`);

  // 画面から: 4リーグを作って決勝 → 組み直し
  await p.evaluate(() => {
    App.newEvent("league", "見本リーグ", "singles"); const e = App.ev(), S = ["東高", "西高", "南高", "北高"];
    for (let i = 0; i < 12; i++) e.players.push({ id: "q" + i, name: "選手" + i, school: S[i % 4], level: 3 });
    e.taikai = { id: "tt", name: "見本", venue: "" }; e.cat = "男子シングルス"; e.leagues = [0, 1, 2, 3].map((l) => ({ id: "L" + l, ids: [0, 1, 2].map((k) => "q" + (l * 3 + k)) })); App.render();
  });
  const again = () => p.evaluate(() => { const e = App.ev(), s = e.bracket.slots; let n = 0; for (let i = 0; i < s.length; i += 2) if (s[i] && s[i + 1] && e.lgOf[s[i]][0] === e.lgOf[s[i + 1]][0]) n++; return n; });
  let bad = 0;
  for (let t = 0; t < 12; t++) { await p.evaluate(() => { const l = Object.values(App.events()).find((x) => x.name === "見本リーグ"); App.setCurrent ? App.setCurrent(l.id) : App.A["open-event"]({ dataset: { id: l.id } }); App.A["open-event"]({ dataset: { id: l.id } }); App.A["fin-yes"](); return App.ev().id; }); bad += await again(); await p.evaluate(() => App.makeBracket(App.ev())); bad += await again(); }
  ok(bad === 0, `画面で12回作って12回組み直しても、1回戦の再戦は ${bad}回`);

  // ペア: 同姓同名が別の学校にいる名簿
  await openFresh(p); await makeTaikai(p, "見本大会");
  const T = [["名前", "学校", "種目", "ペアの相手"], ["佐藤 陸", "東高", "男子D", "鈴木 蓮"], ["鈴木 蓮", "東高", "男子D", "佐藤 陸"], ["佐藤 陸", "西高", "男子S・男子D", "田中 空"], ["田中 空", "西高", "男子D", "佐藤 陸"], ["鈴木 蓮", "北高", "男子S・男子D", "佐藤 陸"], ["佐藤 陸", "北高", "男子D", "鈴木 蓮"], ["高木 海", "南高", "男子D", "田中 空"], ["田中 空", "東高", "男子D", "高木 海"], ["森 歩", "南高", "男子D", "林 光"], ["林 光", "西高", "男子S", ""], ["林 光", "北高", "男子S", ""]];
  for (const [n, rows] of [["上から", T], ["下から", [T[0], ...T.slice(1).reverse()]]]) {
    await p.evaluate(() => { Object.values(App.events()).filter((e) => !e.tkShell).forEach((e) => { App.Store.remove(e.id); delete App.events()[e.id]; }); App.ui.tkBulkOpen = true; App.render(); });
    await p.fill("#tk-bulk", rows.map((r) => r.join("\t")).join("\n")); await p.waitForTimeout(100); await p.click('[data-action="tk-bulk-go"]'); await p.waitForTimeout(200);
    const got = await p.evaluate(() => { const e = Object.values(App.events()).find((x) => x.cat === "男子ダブルス"), m = Object.fromEntries(e.players.map((x) => [x.id, x.name.split(" ")[0] + "/" + x.school])); return e.pairs.map((x) => [m[x.a], m[x.b]].sort().join(" と ")).sort(); });
    const want = ["佐藤/東高 と 鈴木/東高", "佐藤/西高 と 田中/西高", "佐藤/北高 と 鈴木/北高", "田中/東高 と 高木/南高", "林/南高 と 森/南高"].map((x) => x.split(" と ").sort().join(" と ")).sort();
    ok(JSON.stringify(got) === JSON.stringify(want), `${n}貼っても、5組がそのとおり (${got.join("、")})`);
  }
  ok(!errs.length, `エラーなし ${errs.join(" / ")}`);
  finish();
})();
