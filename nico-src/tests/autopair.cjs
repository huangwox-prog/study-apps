// 練習試合の通しチェックで見つけたこと: ペアのランクの初め・自動ペアでシングルスの人を残せる・勝ちボタンの上下・成績の試合数
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const srv = http.createServer((q, r) => { const f = path.join(__dirname, "site", q.url.split("?")[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": f.endsWith(".js") ? "text/javascript" : "text/html; charset=utf-8" }); r.end(d); }); }).listen(8797);
const U = "http://localhost:8797/clear/plain.html";
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const P = await (await br.newContext({ viewport: { width: 390, height: 844 } })).newPage(); const errs = []; P.on("pageerror", (e) => errs.push(e.message));
  let dlg = "dismiss"; P.on("dialog", (d) => (dlg === "dismiss" ? d.dismiss() : d.accept()));
  await P.goto(U); await P.evaluate(() => localStorage.clear()); await P.goto(U); await P.waitForSelector(".make-grid");
  await P.click('[data-action="pick-mode"][data-mode="practice"]'); await P.fill("input[name=name]", "通し"); await P.click('form[data-form="create"] button[type=submit]'); await P.waitForTimeout(300);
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
  await P.click('#first-round [data-action="auto-pairs"]'); await P.waitForTimeout(300);
  let st = await P.evaluate(() => ({ pairs: App.ev().pairs.map((p) => [p.a, p.b].sort().join("+") + "=" + p.level), sg: App.ev().players.filter((p) => p.single).length }));
  ok(st.pairs.join(",") === "xA+xB=5,xE+xF=5" && st.sg === 4, "自動ペア: 「キャンセル」ならシングルスの人は残す・ペアのランクは2人の平均 " + st.pairs.join(","));
  await P.evaluate(() => { const e = App.ev(); e.pairs = []; App.commit(); App.render(); });
  dlg = "accept"; await P.click('#first-round [data-action="auto-pairs"]'); await P.waitForTimeout(300);
  st = await P.evaluate(() => ({ n: App.ev().pairs.length, sg: App.ev().players.filter((p) => p.single).length }));
  ok(st.n === 4 && st.sg === 0, "自動ペア: 「OK」ならシングルスの人もペアにする");
  await P.click('[data-action="first-round"]'); await P.waitForTimeout(500);
  const mid = await P.evaluate(() => App.ev().practice.rounds[0].matches[0].id);
  await P.evaluate((id) => document.getElementById("pm-" + id).scrollIntoView({ block: "center" }), mid); await P.click(`#pm-${mid} .pm-mid`); await P.waitForTimeout(300); 
  ok(!(await P.$(`#pm-${mid} .qwin`)), "試合カードに「左が勝ち・右が勝ち」は出さない(押すと点数が消えるので)");
  ok(await P.$('.mtable input.court-in[placeholder="コート"]'), "対戦表のコートの欄に「コート」と出る");
  await P.click('[data-action="tab"][data-tab="pstats"]'); await P.waitForTimeout(300);
  await P.click(`[data-action="pview"][data-view="doubles"]`); await P.waitForTimeout(200);
  ok(/終わったダブルスの試合は、まだありません/.test(await P.innerText("main")), "成績: まだ終わっていない試合は数えず、そう書く");
  ok(!errs.length, "画面のエラーなし " + errs.join(" / "));
  await br.close(); srv.close(); console.log(ng ? `NG ${ng}` : "ALL OK"); process.exit(ng ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
