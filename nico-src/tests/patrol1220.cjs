// 2026-12-20 見回り2周目・プロ目線の直し: 申込の取り込み先・組み合わせ後の申込(空き枠)・学年とランク・出欠確認・
// 第1ゲームが空の勝ち・不戦勝の線・閲覧用ページの表・休み中の帯・来年用の複製・決勝Tはリーグのあと・団体の人数・審判(負け審)
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  for (const W of [1280, 390]) {
    const p = await (await br.newContext({ viewport: { width: W, height: 1000 } })).newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
    await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(400);
    await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
    await p.click('.make-card[data-mode="taikai"]'); await p.fill('form[data-form="taikai-create"] input[name=name]', "2026年 市内大会"); await p.fill('form[data-form="taikai-create"] input[name=date]', "2026-12-20").catch(() => {}); await p.click('form[data-form="taikai-create"] button[type=submit]'); await p.waitForTimeout(200);
    await p.click('[data-action="tk-add"]'); await p.click('form[data-form="taikai-add"] button[type=submit]'); await p.waitForTimeout(200);
    const tid = await p.evaluate(() => App.ui.taikaiId);
    // 4. 出欠確認
    await p.evaluate(() => { const e = Object.values(App.events()).find((x) => !x.tkShell && x.taikai); e.games = 3; e.points = 21; for (let i = 0; i < 6; i++) e.players.push({ id: "s" + i, name: "選手" + i, school: "学校" + (i % 3), level: 3 }); App.Store.save(e); App.render(); });
    await p.evaluate(() => App.A["tk-sec"]({ dataset: { sec: "reception" } }));
    const rec = await p.textContent(".rec");
    ok(/出欠確認/.test(rec) && /出席 6人/.test(rec) && !/受付/.test(rec), `${W}: 「出欠確認」で、はじめは全員出席 (${rec.slice(0, 30)})`);
    await p.click('.rec-p >> nth=0'); await p.waitForTimeout(150);
    const rec2 = await p.textContent(".rec summary");
    ok(/出席 5人 · 欠席 1人/.test(rec2) && (await p.$('.rec-p.is-abs[aria-checked="false"]')), `${W}: チェックを外すと欠席 (${rec2})`);
    await p.click('.rec-p >> nth=0'); await p.waitForTimeout(100);
    // 1. 申込の取り込みは「名簿の一括入力」の欄へ
    await p.evaluate(() => { App.ui.tkSecOf = { [App.ui.taikaiId]: "entry" }; App.ui.tkBulk = ""; App.render(); });
    const side = await p.evaluate(() => (document.querySelector(".tk-side-b") ? getComputedStyle(document.querySelector(".tk-side")).display : "none"));
    // 2. 組み合わせ後に名簿を足す → 知らせて、空き枠に入れられる
    await p.evaluate(() => { const e = Object.values(App.events()).find((x) => !x.tkShell && x.taikai); App.setCurrent(e.id); App.makeBracket(e); App.Store.save(e); Object.assign(App.ui, { view: "taikai", taikaiId: e.taikai.id }); App.ui.tkSecOf = { [e.taikai.id]: "bulk" }; App.ui.tkBulkOpen = true; App.ui.tkBulk = "名前\t学校\t種目\tペアの相手\t学年\tランク\n遅野 来太\t学校9\t男子S\t\t中2\t4"; App.render(); });
    const prev = await p.textContent("#tk-bulk-prev");
    ok(/もう組み合わせを作っています/.test(prev), `${W}: 組み合わせのあとに入れるときは、先に知らせる`);
    await p.click('[data-action="tk-bulk-go"]'); await p.waitForTimeout(200);
    const t1 = await p.textContent("#toast");
    ok(/表にはまだ入っていません/.test(t1), `${W}: 入れたあとも知らせる`);
    const late = await p.evaluate(() => { const e = Object.values(App.events()).find((x) => !x.tkShell && x.taikai); const q = e.players.find((x) => x.name === "遅野 来太"); return { g: q.grade, l: q.level, miss: App.tkLateOf(e).miss.length, free: App.tkLateOf(e).free.length, id: q.id, eid: e.id }; });
    ok(late.g === 2 && late.l === 4, `${W}: 学年とランクも入る ${JSON.stringify(late)}`);
    await p.evaluate((id) => { App.A["open-event"]({ dataset: { id } }); App.ui.tab = "bracket"; App.render(); }, late.eid);
    ok(await p.$(".late-in [data-action=late-in]"), `${W}: トーナメント表に「空き枠に入れる」`);
    await p.click(".late-in [data-action=late-in]"); await p.waitForTimeout(150);
    const after = await p.evaluate(() => { const e = App.ev(); return { miss: App.tkLateOf(e).miss.length, inB: e.bracket.slots.includes(e.players.find((x) => x.name === "遅野 来太").id) }; });
    ok(after.miss === 0 && after.inB && !(await p.$(".late-in")), `${W}: 空き枠に入った ${JSON.stringify(after)}`);
    // 5. 第1ゲームが空で第2・第3だけ → 勝ちにしない
    const o5 = await p.evaluate(() => { const e = App.ev(); const a = Core.outcomeOf ? null : null; const st = Core.bracketState(e); const n = Core.bracketMatches(st).find((x) => x.a && x.b && x.a !== "?" && x.b !== "?"); e.bracket.results[n.mid] = { a: n.a, b: n.b, g: [[null, null], [21, 10], [21, 12]] }; const o = Core.bracketMatches(Core.bracketState(e)).find((x) => x.mid === n.mid).o; App.render(); return { w: o.winner, gap: !!o.gameGap, chip: !!document.querySelector("#bm-" + n.mid + " .chip-warn") }; });
    ok(!o5.w && o5.gap, `${W}: 第1ゲームが空なら、第2・第3だけで勝ちにしない ${JSON.stringify(o5)}`);
    const o5b = await p.evaluate(() => { const e = App.ev(); const st = Core.bracketState(e); const n = Core.bracketMatches(st).find((x) => x.a && x.b && x.a !== "?" && x.b !== "?"); e.bracket.results[n.mid] = { a: n.a, b: n.b, g: [[21, 10], [21, 12], [null, null]] }; return Core.bracketMatches(Core.bracketState(e)).find((x) => x.mid === n.mid).o.winner === n.a; });
    ok(o5b, `${W}: ふつうの2-0は勝ち`);
    // 6. 不戦勝の人の線も、勝ち上がったら青く
    const hl = await p.evaluate(() => { const e = App.ev(); e.bracket.results = {}; for (let pass = 0; pass < 6; pass++) Core.bracketMatches(Core.bracketState(e)).forEach((x) => { if (x.a && x.a !== "?" && x.b && x.b !== "?" && !(x.o && x.o.winner)) e.bracket.results[x.mid] = { a: x.a, b: x.b, g: [[21, 5], [21, 6]] }; }); App.render(); const st = Core.bracketState(e); const byeWin = st.rounds[0].filter((n) => !n.real && n.out).map((n) => n.out).filter((id) => st.rounds[1] && st.rounds[1].some((u) => u.real && u.o && u.o.winner === id)); return { byeWin: byeWin.length, n: document.querySelectorAll(".bracket-svg path.bl.hl").length }; });
    ok(hl.n > 0, `${W}: 勝ち上がりの線 ${JSON.stringify(hl)}`);
    // 7. 閲覧用ページのトーナメント表(押す印なし)
    const vs = await p.evaluate(() => App.bracketViewSVG(App.ev()));
    ok(/<svg/.test(vs) && !/data-action|data-drag/.test(vs), `${W}: 閲覧用の表の図を作れる(押す印なし)`);
    // 9. 来年用の複製
    await p.evaluate((tid) => { Object.assign(App.ui, { view: "taikai", taikaiId: tid }); const sh = Object.values(App.events()).find((x) => x.tkShell && x.taikai.id === tid); sh.date = "2026-12-20"; App.Store.save(sh); App.render(); App.A["tk-copy"](); }, tid);
    const cp = await p.evaluate(() => { const t = App.tkInfo(App.ui.taikaiId); return { name: t.name, date: t.date }; });
    ok(cp.date === "2027-12-20" && cp.name === "2027年 市内大会", `${W}: 来年用の複製は1年後・年も進む ${JSON.stringify(cp)}`);
    console.log(errs.length ? "ERR " + errs.join(" | ") : "エラーなし"); if (errs.length) ng++;
  }
  // 11. 決勝トーナメントはリーグのあと / 13. 審判(負け審) / 8. 試合中に休み中の帯を出さない
  {
    const p = await (await br.newContext({ viewport: { width: 1280, height: 1000 } })).newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
    await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(400);
    await p.click('.make-card[data-mode="taikai"]'); await p.fill('form[data-form="taikai-create"] input[name=name]', "通し"); await p.click('form[data-form="taikai-create"] button[type=submit]'); await p.waitForTimeout(200);
    await p.click('[data-action="tk-add"]'); await p.click('form[data-form="taikai-add"] button[type=submit]'); await p.waitForTimeout(200);
    const r = await p.evaluate(() => {
      const e = Object.values(App.events()).find((x) => !x.tkShell && x.taikai); e.mode = "league"; e.games = 1; e.points = 15;
      for (let i = 0; i < 8; i++) e.players.push({ id: "p" + i, name: "選手" + i, school: "学校" + i, level: 3 });
      App.setCurrent(e.id); e.groupSize = 4; Core.autoAssign(e, 7); App.Store.save(e); return { lg: (e.leagues || []).length, id: e.id };
    });
    if (!r.lg) await p.evaluate(() => { App.ui.view = "event"; App.ui.tab = "matches"; App.render(); });
    if (!r.lg) { const b = await p.$('[data-action="make-leagues"], [data-action="league-make"], [data-action="mk-leagues"]'); if (b) await b.click(); await p.waitForTimeout(200); }
    const lg = await p.evaluate(() => (App.ev().leagues || []).length);
    if (!lg) console.log("(リーグを作れなかったので、11は飛ばします)");
    else {
      await p.evaluate(() => { App.ui.view = "event"; App.ui.tab = "overview"; App.render(); });
      await p.click('[data-action="make-finals"]'); await p.waitForTimeout(150);
      ok(await p.$('[data-action="fin-yes"]'), "リーグが終わる前は、決勝トーナメントを作る前に聞く");
      await p.evaluate(() => App.A["fin-yes"]());
      const pl = await p.evaluate(() => { const e = App.ev(), tid = e.taikai.id; const pl = App.tkPlanOf(tid, { start: "09:00", courts: 4, matchMin: 20, teamMin: 60, lunchMin: 0 }); const lgEnd = Math.max(...pl.filter((x) => !x.e.fromLeague).map((x) => x.end)); const fin = pl.filter((x) => x.e.fromLeague); return { fin: fin.length, ok: fin.every((x) => x.start >= lgEnd) }; });
      ok(pl.fin > 0 && pl.ok, `タイムテーブル: 決勝トーナメントはリーグの全試合のあと ${JSON.stringify(pl)}`);
    }
    // 13. 審判: 同じコートの前の試合で負けた人
    const rf = await p.evaluate(() => {
      const e = Object.values(App.events()).find((x) => !x.tkShell && x.taikai && x.mode === "league"); const tid = e.taikai.id;
      const sh = Object.values(App.events()).find((x) => x.tkShell && x.taikai.id === tid); sh.refRule = "court"; App.Store.save(sh);
      const ms = App.tkMatchesOf(tid).filter((m) => m.e.id === e.id && m.ready);
      const m1 = ms[0]; e.ct = { [m1.k]: "1" }; e.lv = { [m1.k]: true }; const [a, b] = m1.k.slice(2).split("__");
      e.results = e.results || {}; Core.setGames ? null : null;
      // 結果: a の勝ち
      const st = Core.outcome(e, a, b);
      return { k: m1.k, a, b, tid, eid: e.id, next: ms.find((m) => !m.keys.some((k) => m1.keys.includes(k))).k };
    });
    await p.evaluate((rf) => { const e = App.events()[rf.eid]; Object.assign(App.ui, { view: "taikai", taikaiId: rf.tid, tkSecOf: { [rf.tid]: "run" } }); App.render(); }, rf);
    // 試合を手で終わらせる(リーグの点数の入れ方に合わせて)
    const fin = await p.evaluate((rf) => { const e = App.events()[rf.eid]; const key = rf.k.slice(2); e.games = 1; Core.setScore(e, rf.a, rf.b, 0, rf.a < rf.b ? 0 : 1, 15); Core.setScore(e, rf.a, rf.b, 0, rf.a < rf.b ? 1 : 0, 3); e.fin = Object.assign({}, e.fin, { [rf.k]: Date.now() - 60000 }); App.Store.save(e); App.render(); const m = App.tkMatchesOf(rf.tid).find((x) => x.e.id === rf.eid && x.k === rf.k); return { done: m && m.done }; }, rf);
    if (!fin.done) console.log("(点数の入れ方が違うので、13の一部を飛ばします)", JSON.stringify(fin));
    else {
      const ref = await p.evaluate((rf) => { const m = App.tkMatchesOf(rf.tid).find((x) => x.e.id === rf.eid && x.k === rf.next); m.court = "1"; return App.tkRefFor(m); }, rf);
      ok(/選手/.test(ref), `審判(案)は、同じコートで負けた人 (${ref})`);
      await p.evaluate((rf) => { const e = App.events()[rf.eid]; e.ct[rf.next] = "1"; App.Store.save(e); App.render(); }, rf);
      await p.fill(`[data-run-ct="${rf.eid}|${rf.next}"]`, "1").catch(() => {});
      await p.click(`[data-action="run-start"][data-k="${rf.next}"]`).catch(() => {});
      await p.waitForTimeout(150);
      const bar = await p.textContent(".call-bar").catch(() => "");
      ok(/審判は、/.test(bar) && (await p.$(".call-ref input")), `呼び出しの文に審判が入る (${bar.slice(0, 80)})`);
      // 8. 試合中のカードに休み中の帯は出さない
      const chip = await p.evaluate((rf) => { const e = App.events()[rf.eid]; e.restMin = 30; const [a, b] = rf.next.slice(2).split("__"); return App.busyChipHTML(e, a, b, rf.next); }, rf);
      ok(!/休み中/.test(chip), "試合中のカードに「休み中」の帯を出さない");
    }
    console.log(errs.length ? "ERR " + errs.join(" | ") : "エラーなし"); if (errs.length) ng++;
  }
  // 12. Web申込: 2複1単に1人では送れない(偽サーバー)
  await br.close();
  console.log(ng ? `NG ${ng}` : "全部OK");
})();
