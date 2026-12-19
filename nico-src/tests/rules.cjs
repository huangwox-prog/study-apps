// バドミントンのきまりに合わせた直し: 3位決定戦は最初オフ・15点延長なし・団体戦の形・第19条・コールタイマー・前年1回戦
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  for (const W of [1280, 390]) {
    const p = await (await br.newContext({ viewport: { width: W, height: 900 } })).newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
    await p.addInitScript(() => { window.print = () => {}; try { sessionStorage.setItem("nico-splash", "1"); } catch (e) {} });
    await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(300);
    await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
    // 1) 3位決定戦は最初オフ
    ok(await p.evaluate(() => { App.newEvent("tournament", "テスト", "singles"); return App.ev().tThird === false; }), `${W}: 新しいトーナメントは3位決定戦なし`);
    // 2) 15点延長なし
    const nd = await p.evaluate(() => {
      const e = { points: 15, noDeuce: true, games: 3 };
      return [Core.gameWarn(e, 15, 14), Core.gameWarn(e, 16, 14), Core.scoreCap(e), Core.outcomeOf(e, [[15, 14], [15, 13]], "a", "b").winner, Core.gameWarn({ points: 15, games: 3 }, 15, 14)];
    });
    ok(JSON.stringify(nd) === '[false,true,15,"a",true]', `${W}: 延長なし 15-14はOK・16-14はダメ・上限15 ${JSON.stringify(nd)}`);
    await p.evaluate(() => { App.ui.view = "event"; App.ui.showSettings = true; App.render(); });
    const sel = await p.$('select[data-change="ev-points"]');
    if (sel) { await sel.selectOption("15n"); await p.waitForTimeout(100); ok(await p.evaluate(() => App.ev().points === 15 && App.ev().noDeuce === true), `${W}: 「15点(延長なし)」を選べる`); await (await p.$('select[data-change="ev-points"]')).selectOption("21"); ok(await p.evaluate(() => App.ev().points === 21 && !App.ev().noDeuce), `${W}: 21点に戻すと延長あり`); }
    else ok(false, `${W}: 点数の選択が見つからない`);
    // 3) 団体戦の形
    const tf = await p.evaluate(() => {
      const t = (fmt) => { const e = Core.blankEvent({ mode: "league", type: "team", teamFmt: fmt, points: 15, games: 3, name: "x" }); return { lab: Core.tieOf(e, "a", "b").map((x) => x.label).join(","), need: Core.needOf(e) }; };
      return { b: t("1d2sb"), c: t("3s2d"), m: t("5mix") };
    });
    ok(tf.b.lab === "シングルス1,ダブルス,シングルス2".replace("シングルス1", "第1シングルス").replace("シングルス2", "第2シングルス") && tf.b.need === 2, `${W}: 1複2単(単から) ${tf.b.lab}`);
    ok(tf.c.lab === "第1シングルス,第1ダブルス,第2シングルス,第2ダブルス,第3シングルス" && tf.c.need === 3, `${W}: 3単2複 ${tf.c.lab}`);
    ok(tf.m.lab === "男子ダブルス,女子ダブルス,男子シングルス,女子シングルス,混合ダブルス" && tf.m.need === 3, `${W}: 5種目 ${tf.m.lab}`);
    // 4) 第19条: 見本の女子ダブルス(リーグ)で、ある組の残り試合を消し、1試合を棄権にする
    await p.evaluate(() => { localStorage.clear(); }); await p.reload(); await p.waitForTimeout(300);
    await p.click('[data-action="sample-taikai"]'); await p.waitForTimeout(300);
    const pr = await p.evaluate(() => {
      const e = Object.values(App.events()).find((x) => x.cat === "女子ダブルス");
      const l = e.leagues[0], id = l.ids[0];
      const others = l.ids.filter((x) => x !== id);
      others.forEach((o) => delete e.results[Core.keyOf(id, o)]);
      Core.setWo(e, id, others[0], id); // この組が1試合目を棄権
      App.Store.save(e); App.render();
      const em = Core.entryMap(e), pm = Core.playerMap(e);
      return { names: em[id].ids.map((i) => pm[i].name), id, eid: e.id, left: others.length - 1 };
    });
    await p.waitForTimeout(200);
    const box = await p.evaluate(() => document.querySelector(".out19") && document.querySelector(".out19").innerText);
    ok(box && /第19条/.test(box) && /ダブルスの棄権です/.test(box) && /残りを棄権にする/.test(box), `${W}: 棄権した組が第19条の欄に出る`);
    ok(await p.evaluate(() => /別の種目で棄権/.test(document.querySelector(".run").innerText)), `${W}: 進行の試合に「別の種目で棄権」の印`);
    await p.click('.out19 [data-action="out19-yes"]'); await p.waitForTimeout(250);
    const after = await p.evaluate(({ eid, id }) => { const e = App.events()[eid]; const l = e.leagues[0]; return l.ids.filter((x) => x !== id).filter((o) => Core.outcome(e, id, o).wo === id).length; }, pr);
    ok(after === pr.left + 1, `${W}: 「残りを棄権にする」で、残り${pr.left}試合も棄権に (${after})`);
    const sh = await p.evaluate(() => Object.values(App.events()).find((x) => x.tkShell).out19);
    ok(sh && sh.length === 1, `${W}: 棄権にした人が記録される`);
    const rows0 = (await p.$$('.out19 li')).length;
    await p.click('.out19 [data-action="out19-undo"]'); await p.waitForTimeout(250);
    const undo = await p.evaluate(({ eid, id }) => { const e = App.events()[eid]; const l = e.leagues[0]; return l.ids.filter((x) => x !== id).filter((o) => Core.outcome(e, id, o).wo === id).length; }, pr);
    ok(undo === 1, `${W}: 「戻す」で最初の棄権だけに戻る (${undo})`);
    const rows1 = (await p.$$(".out19 li")).length; ok(rows1 === 1 && rows0 === 0, `${W}: ${rows0}→${rows1} 戻した人は「出場を認める」扱いで、もう聞かない(パートナーだけ残る)`);
    // 5) コールタイマー
    await p.evaluate(() => { const x = App.tkMatchesOf(App.ui.taikaiId).find((m) => m.ready && !m.done); App.ui.tkCall = App.tkCallText(x); App.render(); });
    await p.waitForTimeout(2200);
    ok(/呼び出しから 0:0[1-3]/.test(await p.textContent(".call-tm")), `${W}: 呼び出してからの時間 ${await p.textContent(".call-tm")}`);
    await p.evaluate(() => { App.ui.tkCallAt = Date.now() - 301000; }); await p.waitForTimeout(1100);
    ok((await p.getAttribute(".call-tm", "class")).includes("is-over") && /5分たちました/.test(await p.textContent(".call-tm")), `${W}: 5分で赤く`);
    await p.click('[data-action="call-again"]'); await p.waitForTimeout(1100);
    ok(/呼び出しから 0:0/.test(await p.textContent(".call-tm")), `${W}: もう一度呼ぶと0から`);
    await p.screenshot({ path: `/tmp/rules-${W}.png` });
    // 6) 前の年の1回戦: 男子Sを複製すると1回戦の組が写り、作り直しても同じ組は1回戦で当たらない
    const pv = await p.evaluate(() => {
      const tid = App.ui.taikaiId;
      App.A["tk-copy"]();
      const kid = Object.values(App.events()).find((x) => x.taikai && x.taikai.id === App.ui.taikaiId && x.cat === "男子シングルス");
      const old = Object.values(App.events()).find((x) => x.taikai && x.taikai.id === tid && x.cat === "男子シングルス");
      if (!kid || !kid.prevR1) return { n: 0 };
      // 同じ選手を入れて(シードなし)、何度も作る
      kid.players = JSON.parse(JSON.stringify(old.players)); kid.seeds = {}; kid.spreadSchools = true;
      let hit = 0;
      const key = (e, id) => { const em = Core.entryMap(e), pm = Core.playerMap(e); return em[id].ids.map((i) => `${pm[i].name.replace(/\s+/g, "")}|${(pm[i].school || "").replace(/\s+/g, "")}`).sort().join("+"); };
      const prev = new Set(kid.prevR1.map((x) => x.slice().sort().join("~")));
      for (let s = 1; s <= 20; s++) {
        Core.buildBracket(kid, s * 7919);
        const st = Core.bracketState(kid);
        st.rounds[0].filter((n) => n.real).forEach((n) => prev.has([key(kid, n.a), key(kid, n.b)].sort().join("~")) && hit++);
      }
      return { n: kid.prevR1.length, hit };
    });
    ok(pv.n >= 4 && pv.hit === 0, `${W}: 前の年の1回戦の組(${pv.n}組)を、20回作り直しても1回戦で当てない (当たり${pv.hit})`);
    ok(!errs.length, `${W}: エラーなし ` + errs.join(" / "));
  }
  await br.close(); console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
})();
