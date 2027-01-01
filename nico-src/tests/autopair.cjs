// 練習試合の通しチェックで見つけたこと: ペアのランクの初め・自動ペアでシングルスの人を残せる・勝ちボタンの上下・成績の試合数
const { ok, finish, TAB, serve, launch, newPage } = require("./lib/browser.cjs");
serve(8797);
const U = "http://localhost:8797/clear/plain.html";
(async () => {
  const br = await launch();
  const { p: P, errs } = await newPage(br, 390, 844);
  let dlg = "dismiss"; P.on("dialog", (d) => (dlg === "dismiss" ? d.dismiss() : d.accept()));
  await P.goto(U); await P.evaluate(() => localStorage.clear()); await P.goto(U); await P.waitForSelector(".make-grid");
  await P.click('[data-action="pick-mode"][data-mode="practice"]'); await P.waitForSelector("#ev-name"); await P.fill("#ev-name", "通し"); await P.dispatchEvent("#ev-name", "change"); await P.waitForTimeout(300);
  await P.evaluate(() => { const e = App.ev(); const mk = (n, s, l) => ({ id: "x" + n, name: n, school: s, level: l });
    e.players = [mk("A", "西", 5), mk("B", "西", 4), mk("C", "西", 2), mk("D", "西", 1), mk("E", "東", 5), mk("F", "東", 4), mk("G", "東", 2), mk("H", "東", 1)]; App.commit(); App.ui.tab = "rounds"; App.render(); });
  // C・D・G・H はシングルス
  await P.evaluate(() => { const e = App.ev(); Core.setSingle(e, ["xC", "xD", "xG", "xH"], true); App.commit(); App.render(); });
  const opts = await P.$$eval('[data-change="p-tol"] option', (a) => a.map((x) => x.value + ":" + x.textContent));
  ok(opts.join(",") === "0:前後0まで(同じランクだけ),1:前後1まで,2:前後2まで", "ランク差の上限に「前後0まで」がある " + opts.join(","));
  await P.selectOption('[data-change="p-tol"]', "0"); await P.waitForTimeout(200);
  ok(await P.evaluate(() => App.ev().practice.tol === 0), "「前後0まで」を選ぶと保存される");
  await P.selectOption('[data-change="p-tol"]', "1"); await P.waitForTimeout(200);
  // 名簿: 真ん中の2人(西のC・D)をペアにすると、西のいちばん上に来る。その下はランクの高い順
  await P.evaluate(() => { const e = App.ev(); Core.setSingle(e, ["xC", "xD", "xG", "xH"], false); App.commit(); App.render(); });
  await P.click('.chk[data-id="xC"]'); await P.click('.chk[data-id="xD"]'); await P.waitForTimeout(200);
  const pb = await P.$('[data-action="pair-go"]'); if (pb) await pb.click(); await P.waitForTimeout(300);
  const order = await P.$$eval("#first-round .c-name b", (a) => a.map((x) => x.textContent).join(""));
  ok(order === "CDABEFGH", "名簿: 作ったペアはその学校のいちばん上・残りはランクの高い順 " + order);
  await P.evaluate(() => { const e = App.ev(); e.pairs = []; App.commit(); Core.setSingle(e, ["xC", "xD", "xG", "xH"], true); App.commit(); App.render(); });
  // 自動ペア(1/1 から): 出る人(シングルス)を決めたあとは、その人たちだけで組む。「出場しない」の人は組まない
  const auto = async (answer) => { dlg = answer; await P.click('#first-round [data-action="auto-pairs"]'); await P.waitForTimeout(300); return P.evaluate(() => ({ pairs: App.ev().pairs.map((p) => [p.a, p.b].sort().join("+") + "=" + p.level).sort().join(","), sg: App.ev().players.filter((p) => p.single).length })); };
  let st = await auto("dismiss");
  ok(st.pairs === "" && st.sg === 4, "自動ペア: 「キャンセル」なら何も変わらない " + st.pairs);
  st = await auto("accept");
  ok(/^xC\+xD=\d+,xG\+xH=\d+$/.test(st.pairs) && st.sg === 0, "自動ペア: 「OK」なら出る人だけをペアにする(「出場しない」の人は組まない) " + st.pairs);
  // まだだれも決めていないときは、全員を組む
  await P.evaluate(() => { const e = App.ev(); e.pairs = []; App.commit(); App.render(); });
  st = await auto("accept");
  ok(st.pairs.split(",").length === 4 && st.pairs.includes("xA+xB=5") && st.pairs.includes("xE+xF=5"), "自動ペア: まだ決めていないときは全員を組む・ペアのランクは2人の平均 " + st.pairs);
  await P.click('[data-action="first-round"]'); await P.waitForTimeout(500);
  const mid = await P.evaluate(() => App.ev().practice.rounds[0].matches[0].id);
  await P.evaluate((id) => document.getElementById("pm-" + id).scrollIntoView({ block: "center" }), mid); await P.click(`#pm-${mid} .pm-mid`); await P.waitForTimeout(300);
  ok(!(await P.$(`#pm-${mid} .qwin`)), "試合カードに「左が勝ち・右が勝ち」は出さない(押すと点数が消えるので)");
  ok(await P.$('.mtable input.court-in[placeholder="コート"]'), "対戦表のコートの欄に「コート」と出る");
  await P.click(TAB("pstats")); await P.waitForTimeout(300);
  await P.click(`[data-action="pview"][data-view="doubles"]`); await P.waitForTimeout(200);
  ok(/終わったダブルスの試合は、まだありません/.test(await P.innerText("main")), "成績: まだ終わっていない試合は数えず、そう書く");
  ok(!errs.length, "画面のエラーなし " + errs.join(" / "));
  await finish();
})();
