// 点数が入った試合から抜く・入れ替えるときの確かめ / ランクを隠したときの名簿の説明 / 1ゲーム目が空いたときの知らせ
const H = require("./practice-check-h.cjs"); const { ok } = H;
const srv = H.serve(8904), U = "http://localhost:8904/clear/plain.html";
(async () => {
  const br = await H.browser(); const P = await H.page(br, 1280);
  await H.newPractice(P, U, "抜く");
  await P.evaluate(() => { const e = App.ev(); e.players = []; for (let i = 0; i < 8; i++) e.players.push({ id: "z" + i, name: "人" + i, school: i % 2 ? "A校" : "B校", level: 3, single: true }); App.commit(); App.ui.tab = "rounds"; App.render(); });
  await P.click('[data-action="first-round"]'); await P.waitForTimeout(600);
  let e = await H.ev(P); const [m0, m1, m2] = e.practice.rounds[0].matches;
  await H.score(P, m0.id, [[15, 10], [15, 11]]);
  P.dialogs.length = 0; P.dlg = "dismiss";
  await P.click(`#pm-${m0.id} .team.a .mem-x[data-action="pout"]`); await P.waitForTimeout(250);
  e = await H.ev(P);
  ok(P.dialogs.some((d) => /この試合には点数が入っています。抜くと/.test(d)), "点数の入った試合で「抜く」と確かめが出る");
  ok(e.practice.rounds[0].matches[0].a[0] === m0.a[0], "「キャンセル」なら抜かない");
  P.dlg = "accept"; await P.click(`#pm-${m0.id} .team.a .mem-x[data-action="pout"]`); await P.waitForTimeout(250);
  e = await H.ev(P);
  ok(!e.practice.rounds[0].matches[0].a[0] && e.practice.rounds[0].rest.includes(m0.a[0]), "「OK」なら抜ける");
  const st = await P.evaluate((id) => Core.pStats(App.ev()).rows.find((r) => r.p.id === id), m0.b[0]);
  ok(st.w + st.l === 0, "空き枠の試合は相手の勝ち負けにも数えない");
  // 点数のない試合は今までどおりすぐ抜ける
  P.dialogs.length = 0; await P.click(`#pm-${m1.id} .team.a .mem-x[data-action="pout"]`); await P.waitForTimeout(250);
  ok(!P.dialogs.some((d) => /点数が入っている/.test(d)), "点数のない試合は確かめなしで抜ける");
  // 1ゲーム目が空いたまま2ゲーム目
  await H.score(P, m2.id, [[null, null], [15, 9]]);
  ok(/前のゲームの点数が入っていないか、終わっていません/.test(await P.textContent(`#pm-${m2.id}`)), "1ゲーム目が空いていると、試合カードに理由が出る");
  // ランクを隠す
  await P.click('[data-action="hide-rk"]'); await P.waitForTimeout(250);
  const vis = await P.evaluate(() => { const t = document.querySelector("#first-round .card-head p"); const r = document.createRange(); r.selectNodeContents(t); return t.innerText; });
  ok(!/ランク/.test(vis), "ランクを隠すと名簿の説明にもランクが出ない: " + vis);
  await P.click('[data-action="hide-rk"]'); await P.waitForTimeout(250);
  ok(/ランク1〜5/.test(await P.evaluate(() => document.querySelector("#first-round .card-head p").innerText)), "ランクを出すと説明に戻る");
  ok(!P.errs.length, "画面のエラーなし " + P.errs.join(" / "));
  await br.close(); srv.close(); H.done(); process.exit(H.ng ? 1 : 0);
})().catch((x) => { console.error(x); process.exit(1); });
