// 2026-12-20 Chrome で通しで触って見つけたところ:
// 試合カードのゲーム数(2−0)・同じコートで2試合の注意・自分(このブラウザ)で入れた点数を「届いた点数」に数えない・かけもちの知らせでカードが崩れない・広い画面
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  for (const W of [1280, 390, 2000]) {
    const p = await (await br.newContext({ viewport: { width: W, height: 1000 } })).newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
    const toasts = [];
    await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(400);
    await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
    await p.click('.make-card[data-mode="taikai"]'); await p.fill('form[data-form="taikai-create"] input[name=name]', "通し"); await p.click('form[data-form="taikai-create"] button[type=submit]'); await p.waitForTimeout(200);
    await p.click('[data-action="tk-add"]'); await p.click('form[data-form="taikai-add"] button[type=submit]'); await p.waitForTimeout(200); await p.click(".tk-open"); await p.waitForTimeout(150);
    await p.evaluate(() => { const e = App.ev(); e.games = 3; e.points = 15; for (let i = 0; i < 8; i++) e.players.push({ id: "s" + i, name: "選手" + i, school: "学校" + i, level: 3 }); App.makeBracket(e); App.ui.tab = "bracket"; App.render(); });
    const ids = await p.$$eval(".bcard", (xs) => xs.map((x) => x.id.slice(3)));
    const put = async (m, arr) => { for (const [g, s, v] of arr) { await p.fill(`#bs-${m}-${g}-${s}`, v); await p.waitForTimeout(60); } };
    ok(!(await p.$(`#bm-${ids[0]} .m-tally`)), `${W}: 点数がまだないカードには、ゲーム数を出さない`);
    await put(ids[0], [[0, 0, "15"], [0, 1, "10"], [1, 0, "15"], [1, 1, "12"]]);
    await put(ids[1], [[0, 0, "15"], [0, 1, "13"], [1, 0, "9"], [1, 1, "15"]]);
    const t0 = (await p.textContent(`#bm-${ids[0]} .m-tally`)).replace(/\s/g, ""), t1 = (await p.textContent(`#bm-${ids[1]} .m-tally`)).replace(/\s/g, "");
    ok(t0 === "2−0" && t1 === "1−1", `${W}: トーナメントの試合カードに、ゲーム数が大きく出る(${t0} / ${t1})`);
    ok(await p.$(`#bm-${ids[0]} .m-tally b.lead`), `${W}: 勝っている側の数字が目立つ`);
    // 届いた点数: このブラウザで保存した点数は数えない。ほかから来た点数は数える
    const inlog = await p.evaluate(() => {
      const e = App.ev(); const tid = e.taikai.id; localStorage.removeItem("nico-inlog:" + tid);
      App.tkScoreMine(e);
      const before = App.tkScoreSnap(e);
      const mid = Object.keys(e.bracket.results)[0];
      // 自分で入れた分が戻ってきた(前の写しと違って見えても、自分で入れたもの)
      const saved = JSON.parse(JSON.stringify(e.bracket.results[mid]));
      e.bracket.results[mid] = { g: saved.g, b: saved.b, a: saved.a };
      App.tkScoreArrived(e.id, Object.assign({}, before, { ["b:" + mid]: "x" }));
      const n1 = JSON.parse(localStorage.getItem("nico-inlog:" + tid) || "[]").length;
      // ほかの端末から、別の点数が届いた
      const b2 = App.tkScoreSnap(e);
      e.bracket.results[mid].g = [[15, 3], [15, 4], [null, null]];
      App.tkScoreArrived(e.id, b2);
      const n2 = JSON.parse(localStorage.getItem("nico-inlog:" + tid) || "[]").length;
      return [n1, n2];
    });
    ok(inlog[0] === 0, `${W}: このブラウザで入れた点数が戻ってきても「届いた点数」に数えない (${inlog[0]})`);
    ok(inlog[1] === 1, `${W}: ほかから届いた点数は1件だけ数える (${inlog[1]})`);
    // 同じコートで2試合
    await p.evaluate(() => App.render());
    await p.fill(`#bm-${ids[2]} input.court-in`, "2"); await p.press(`#bm-${ids[2]} input.court-in`, "Tab"); await p.click(`#bm-${ids[2]} [data-action="llive"]`); await p.waitForTimeout(150);
    toasts.length = 0;
    await p.fill(`#bm-${ids[3]} input.court-in`, "2"); await p.press(`#bm-${ids[3]} input.court-in`, "Tab"); await p.click(`#bm-${ids[3]} [data-action="llive"]`); await p.waitForTimeout(150); toasts.push(await p.textContent("#toast"));
    ok(toasts.some((m) => /2コートは、.*第3試合がまだ試合中/.test(m)), `${W}: 同じコートで2試合目を始めると知らせる (${toasts.join(" / ")})`);
    toasts.length = 0;
    await p.fill(`#bm-${ids[2]} input.court-in`, "4"); await p.press(`#bm-${ids[2]} input.court-in`, "Tab"); await p.waitForTimeout(100);
    // 試合の進行の画面からも
    const clash = await p.evaluate(() => App.tkCourtClash(App.ev(), Object.keys(App.ev().lv).find((k) => App.ev().ct[k] === "2")));
    ok(clash === "", `${W}: コートが違えば知らせない`);
    // リーグ戦: ゲーム数とかけもちの知らせ
    await p.evaluate(() => { const e = App.ev(); e.mode = "league"; e.bracket = null; e.lv = {}; e.ct = {}; Core.autoAssign(e, 1); App.ui.tab = "matches"; App.render(); });
    await p.waitForTimeout(150);
    const lm = await p.$$(".lmatch");
    const s = await lm[0].$$("input.score"); await s[0].fill("15"); await p.waitForTimeout(60); const s2 = await (await p.$$(".lmatch"))[0].$$("input.score"); await s2[1].fill("7"); await p.waitForTimeout(60);
    ok(((await p.textContent(".lmatch .m-tally")) || "").replace(/\s/g, "") === "1−0", `${W}: リーグ戦の試合カードにも、ゲーム数`);
    if (!(await p.$(".lmatch.is-live"))) { await (await (await p.$$(".lmatch"))[0].$('[data-action="llive"]')).click(); await p.waitForTimeout(150); }
    const busy = await p.$(".lmatch:has(.lm-busy .busy-chip)");
    if (busy && W !== 390) {
      const g = await busy.evaluate((x) => { const n = x.querySelector(".lm-num").getBoundingClientRect(), m = x.querySelector(".match").getBoundingClientRect(); return { left: n.right <= m.left + 1, wide: m.width > x.getBoundingClientRect().width * 0.6 }; });
      ok(g.left && g.wide, `${W}: かけもちの知らせがあっても、コート番号は左・試合は横に広いまま ${JSON.stringify(g)}`);
    } else ok(!!busy || W === 390, `${W}: かけもちの知らせが出る`);
    if (W === 2000) {
      const pw = await p.evaluate(() => document.querySelector(".page").getBoundingClientRect().width);
      ok(pw > 1800, `${W}: 広い画面では、大会の画面が横いっぱい (${Math.round(pw)})`);
      const cols = await p.evaluate(() => getComputedStyle(document.querySelector(".tk-main .round")).gridTemplateColumns.split(" ").length);
      ok(cols === 2, `${W}: 広い画面では、試合のカードが2列 (${cols})`);
    }
    if (W === 1280) {
      const pw = await p.evaluate(() => document.querySelector(".page").getBoundingClientRect().width);
      ok(pw <= 1320, `${W}: ふつうの幅は今までどおり (${Math.round(pw)})`);
    }
    // 呼び出しの帯: 呼んだ試合が終わったら消える
    const call = await p.evaluate(() => {
      const e = App.ev(); App.ui.taikaiId = e.taikai.id;
      const x = App.tkMatchesOf(e.taikai.id).find((m) => m.ready && !m.done);
      App.ui.tkCall = "第1コート、呼び出し"; App.ui.tkCallKey = x.e.id + "|" + x.k;
      const a = !!App.tkCallBarHTML();
      e.results[Core.keyOf(x.a, x.b)] = { g: [], win: x.a };
      const b = !!App.tkCallBarHTML();
      return [a, b];
    });
    ok(call[0] && !call[1], `${W}: 呼び出した試合が終わると、呼び出しの帯が消える ${JSON.stringify(call)}`);
    // はじめの画面の「続きから」: 大会のカードに削除ボタン(確認してから消す)
    await p.evaluate(() => { App.ui.view = "home"; App.render(); }); await p.waitForTimeout(150);
    const nTk = async () => (await p.$$(".tk-card")).length;
    const n0 = await nTk();
    ok(n0 >= 1 && !!(await p.$('.tk-card [data-action="tk-del-home"]')), `${W}: 続きからの大会のカードに「削除」がある`);
    await p.click('.tk-card [data-action="tk-del-home"]'); await p.waitForTimeout(100);
    ok(/種目\(1つ\)ごと削除しますか/.test(await p.textContent(".tk-card.is-confirm")), `${W}: 押すと、消してよいか聞く`);
    await p.click('[data-action="tk-del-home-no"]'); await p.waitForTimeout(100);
    ok((await nTk()) === n0 && (await p.evaluate(() => Object.values(App.events()).some((x) => x.taikai))), `${W}: 「やめる」なら消えない`);
    await p.click('.tk-card [data-action="tk-del-home"]'); await p.click('[data-action="tk-del-home-yes"]'); await p.waitForTimeout(150);
    ok((await nTk()) === n0 - 1 && !(await p.evaluate(() => Object.values(App.events()).some((x) => x.taikai))), `${W}: 「削除する」で、大会と種目が消える`);
    ok(!errs.length, `${W}: エラーなし ${errs.join(" | ")}`);
  }
  await br.close();
  console.log(ng ? `NG ${ng}` : "ALL OK");
  process.exit(ng ? 1 : 0);
})();
