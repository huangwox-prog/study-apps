// 大会運営のトーナメント: 同じ大会のダブルスのペアは、シングルスで反対の山。シード番号が表と印刷に出る。A・Bブロックの文字は出さない
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const p = await (await br.newContext({ viewport: { width: 1280, height: 1000 } })).newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(400);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
  await p.click('.make-card[data-mode="taikai"]'); await p.fill('form[data-form="taikai-create"] input[name=name]', "新人戦"); await p.click('form[data-form="taikai-create"] button[type=submit]'); await p.waitForTimeout(200); await p.click('[data-action="tk-add"]');
   await p.click('form[data-form="taikai-add"] button[type=submit]'); await p.waitForTimeout(200); await p.click(".tk-open"); await p.waitForTimeout(150);
  const r = await p.evaluate(() => {
    const sgl = App.ev(), tid = sgl.taikai.id;
    const sch = ["東高", "西高", "南高", "北高"];
    for (let i = 0; i < 12; i++) sgl.players.push({ id: "s" + i, name: "選手" + i, kana: "", school: sch[i % 4], level: 3, grade: 0 });
    // 同じ大会のダブルス: (選手0,選手4)(選手1,選手5)(選手2,選手6) が同じ学校のペア
    const dbl = Core.blankEvent({ id: "dbl1", mode: "tournament", type: "doubles", taikai: sgl.taikai, cat: "男子ダブルス", name: "新人戦 男子ダブルス" });
    for (let i = 0; i < 12; i++) dbl.players.push({ id: "d" + i, name: "選手" + i, school: sch[i % 4], level: 3 });
    dbl.pairs = [[0, 4], [1, 5], [2, 6]].map(([a, b], k) => ({ id: "pr" + k, a: "d" + a, b: "d" + b, level: 3 }));
    App.events()[dbl.id] = dbl;
    sgl.seeds = { s0: 1, s1: 2, s2: 3, s3: 4 };
    const res = [];
    for (let t = 0; t < 10; t++) { App.makeBracket(sgl); const sl = sgl.bracket.slots, h = (id) => (sl.indexOf(id) < sl.length / 2 ? 0 : 1); res.push(h("s0") !== h("s4") && h("s1") !== h("s5") && h("s2") !== h("s6") && sl[0] === "s0" && sl[sl.length - 1] === "s1"); }
    App.ui.tab = "bracket"; App.render();
    return { res, partnerLeft: "partnerOf" in sgl };
  });
  ok(r.res.every(Boolean), "シングルスの表: ダブルスのペアはいつも反対の山、第1シードが一番上・第2シードが一番下 " + r.res);
  ok(!r.partnerLeft, "ペアの情報は試合のデータに残さない");
  const tabs = await p.$$eval('[data-action="tab"]', (a) => a.map((x) => x.dataset.tab));
  await p.evaluate((t) => { App.ui.tab = t.find((x) => /bracket|tourn|board|tree/.test(x)) || t[1]; App.render(); }, tabs);
  const svg = await p.evaluate(() => (document.querySelector("svg.bracket, .bracket svg, svg") || {}).outerHTML || "");
  ok(!/Aブロック|Bブロック/.test(await p.content()), "A・Bブロックの文字は出さない(1つのトーナメント)");
  ok(/\[1\]/.test(await p.content()) && /\[4\]/.test(await p.content()), "表にシード番号([1]〜[4])が出る");
  await p.screenshot({ path: "/tmp/tkb.png", fullPage: true });
  const pr = await p.evaluate(() => { window.dispatchEvent(new Event("beforeprint")); return document.getElementById("print-area").innerHTML; });
  ok(/\[1\]/.test(pr) && /\[2\]/.test(pr), "印刷にもシード番号が出る");
  ok(!errs.length, "エラーなし " + errs.join(" / "));
  await br.close(); console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
})();
