// 練習試合 通し3: ログインあり(偽のサーバー)。15点(延長なし)・3ゲーム。先生の画面と選手用コードの画面で、点数・勝敗・勝率・結果の表が同じか
const H = require("./practice-check-h.cjs"); const { ok, note } = H;
const W = Number(process.argv[2] || 390);
const srv = H.serve(8903), U = "http://localhost:8903/clear/cloud.html";
(async () => {
  const br = await H.browser();
  const ctx = await br.newContext({ viewport: { width: W, height: 844 }, hasTouch: W < 900 });
  await ctx.addInitScript(() => { try { if (localStorage.getItem("clear-guest") !== "1") sessionStorage.setItem("nico-want-login", "1"); } catch (e) {} });
  const errs = []; const T = await ctx.newPage(); T.on("pageerror", (e) => errs.push("先生 " + e.message)); T.on("dialog", (d) => d.accept());
  await T.goto(U); await T.waitForSelector("#auth-form");
  await T.fill("input[name=email]", "t@example.com"); await T.fill("input[name=password]", "password1"); await T.click("button[type=submit]");
  await T.waitForSelector(".make-grid");
  await T.click('[data-action="pick-mode"][data-mode="practice"]'); await T.fill("input[name=name]", "延長なしの練習"); await T.click('form[data-form="create"] button[type=submit]'); await T.waitForTimeout(400);
  await T.evaluate(() => { const e = App.ev(); const S = ["西高", "東高"]; e.players = []; for (let i = 0; i < 8; i++) e.players.push({ id: "s" + i, name: "生徒" + (i + 1), school: S[i % 2], level: 3, single: true }); App.commit(); App.ui.tab = "rounds"; App.render(); });
  await T.selectOption('#first-round [data-change="ev-points"]', "15n"); await T.waitForTimeout(200);
  let e = await H.ev(T); ok(e.points === 15 && e.noDeuce === true && e.games === 3, "先生: 15点(延長なし)・3ゲームにできる");
  await T.click('[data-action="first-round"]'); await T.waitForTimeout(700);
  e = await H.ev(T); const ms = e.practice.rounds[0].matches; ok(ms.length === 4, "先生: 1回転目 4試合");
  // 先生が点数: 1番 15-14,15-10 (延長なしなので勝ち) / 2番 16-14 (延長なしではありえない)
  await H.score(T, ms[0].id, [[15, 14], [15, 10]]);
  await H.score(T, ms[1].id, [[16, 14]]);
  e = await H.ev(T);
  const o0 = await T.evaluate(() => { const e = App.ev(); return e.practice.rounds[0].matches.map((m) => Core.pOutcome(e, m)); });
  ok(o0[0].winner === "a" && o0[0].ga === 2, "先生: 延長なしで 15-14 は終わったゲーム(2-0で勝ち)");
  ok(!o0[1].winner, "先生: 延長なしで 16-14 は勝ちにならない");
  const bad = await T.$eval(`#ps-${ms[1].id}-0-0`, (x) => x.classList.contains("bad")).catch(() => null);
  if (bad !== null) ok(bad, "先生: 延長なしの 16-14 は欄が赤くなる");
  // 選手用コード
  await T.click('[data-action="share-open"]'); await T.waitForSelector('[data-action="share-new"]'); await T.click('[data-action="share-new"]'); await T.waitForSelector(".share-code");
  const code = (await T.textContent(".share-code")).replace(/\D/g, "");
  await T.keyboard.press("Escape").catch(() => {}); await T.evaluate(() => { App.ui.share = null; App.render(); }).catch(() => {});
  const S = await ctx.newPage(); S.on("pageerror", (x) => errs.push("選手 " + x.message)); S.on("dialog", (d) => d.accept());
  await S.goto(U + "?code=" + code); await S.waitForSelector(".pmatch");
  const sub = await S.textContent(".hero-sub");
  ok(sub.includes("15点(延長なし)"), "選手: 上に「15点(延長なし)」と出る " + sub.trim());
  // 選手の画面の勝ち負け・取ったゲーム数が先生と同じ
  const sCards = await S.$$eval(".pmatch", (a) => a.map((x) => ({ st: (x.querySelector(".pst") || {}).innerText || "", done: x.classList.contains("is-done") })));
  const tCards = await T.$$eval(".pmatch", (a) => a.map((x) => ({ st: (x.querySelector(".pst") || {}).innerText || "", done: x.classList.contains("is-done") })));
  ok(JSON.stringify(sCards) === JSON.stringify(tCards), "選手と先生で試合カードの数字・終わった印が同じ " + JSON.stringify(sCards) + " / " + JSON.stringify(tCards));
  // 選手が 3番に 16-14 を入れようとする → 止まる
  await S.click(`.pm-mid[data-m="${ms[2].id}"]`); await S.waitForSelector(".pm-extra .score");
  { const ii = await S.$$(".pm-extra .score"); await ii[0].fill("16"); await ii[1].fill("14"); await S.click('[data-sh="save"]'); await S.waitForTimeout(200);
    const em = await S.$(".pm-extra .note.err"); ok(!!em && !(await S.$(".sh-confirm")), "選手: 延長なしで 16-14 は止める " + (em ? await em.textContent() : "(止まらない)")); }
  { const ii = await S.$$(".pm-extra .score"); await ii[0].fill("15"); await ii[1].fill("14"); await ii[2].fill("15"); await ii[3].fill("9"); await S.click('[data-sh="save"]'); await S.waitForSelector(".sh-confirm"); await S.click('[data-sh="yes"]'); await S.waitForFunction(() => !document.querySelector(".modal-bg")); }
  await S.waitForTimeout(400);
  // 先生の画面に届く
  const evId = e.id; await T.reload(); await T.waitForTimeout(1500); await T.evaluate((id) => App.A["open-event"]({ dataset: { id } }), evId); await T.waitForTimeout(800);
  e = await H.ev(T);
  ok(JSON.stringify(e.practice.rounds[0].matches[2].g) === "[[15,14],[15,9]]", "先生: 選手の点数が届く " + JSON.stringify(e.practice.rounds[0].matches[2].g));
  // 選手の「結果の表」「勝率」と先生の成績
  await S.click('[data-sh="sview"][data-v="sheet"]'); await S.waitForTimeout(300);
  const sSheet = await S.$$eval("tr.sh-m", (a) => a.map((r) => (r.querySelector(".sh-tot") || {}).innerText || (r.querySelector(".sh-yet") ? "まだ" : "")).map((t) => t.replace(/\s+/g, "")));
  const O = H.oracle(e);
  ok(JSON.stringify(sSheet) === JSON.stringify(O.matches.map((x) => (x.o.any ? `${x.o.ga}−${x.o.gb}` : "まだ"))), "選手: 結果の表の取ったゲーム数 " + sSheet.join(","));
  await S.click('[data-sh="sview"][data-v="win"]'); await S.waitForTimeout(300);
  const sWin = await S.$$eval("table tbody tr", (a) => a.map((r) => r.innerText.replace(/\s+/g, " ").trim()));
  ok(!sWin.some((t) => /ランク/.test(t)), "選手: 勝率の表にランクが出ない");
  const want = Object.values(O.P).filter((x) => x.s.w + x.s.l);
  ok(want.every((x) => sWin.some((t) => t.includes(x.name) && t.includes(`${x.s.w}勝${x.s.l}敗`))), "選手: シングルスの勝率が先生の計算と同じ " + sWin.join(" | "));
  await T.click('[data-action="tab"][data-tab="pstats"]'); await T.waitForTimeout(300); await T.click('[data-action="pview"][data-view="singles"]'); await T.waitForTimeout(200);
  const tWin = await T.$$eval("#pstats-body tbody tr", (a) => a.map((r) => r.innerText.replace(/\s+/g, " ").trim()).filter((t) => !/^ランク\d/.test(t)));
  ok(want.every((x) => tWin.some((t) => t.includes(x.name) && t.includes(`${x.s.w}勝${x.s.l}敗`))), "先生: シングルスの勝率 " + tWin.join(" | "));
  ok(!errs.length, "画面のエラーなし " + errs.join(" / "));
  await br.close(); srv.close(); H.done(); process.exit(H.ng ? 1 : 0);
})().catch((x) => { console.error(x); process.exit(1); });
