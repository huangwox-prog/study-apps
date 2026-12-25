// 練習試合のバグ6つ(12/25): 2日目の待ち時間・終わった試合の入れ替え・2対1・結果の表の番号・延長なし・空き枠のある審判用紙
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const srv = http.createServer((q, r) => { fs.readFile(path.join(__dirname, "site", q.url.split("?")[0]), (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { "content-type": /\.js/.test(q.url) ? "text/javascript" : "text/html; charset=utf-8" }); r.end(d); }); }).listen(8823);
const U = "http://localhost:8823/clear/";
let ng = 0;
const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const errs = [], asks = [];
  let yes = true;
  const page = async (ctx) => { const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message)); p.on("dialog", (d) => { asks.push(d.message()); yes ? d.accept() : d.dismiss(); }); return p; };
  const ctx = await br.newContext({ viewport: { width: 1024, height: 1366 }, hasTouch: true });
  const T = await page(ctx);
  await T.goto(U + "cloud.html"); await T.waitForTimeout(500);
  if (!(await T.$("#auth-form"))) { await T.evaluate(() => window.Cloud.goLogin()); await T.waitForSelector("#auth-form"); }
  await T.fill("input[name=email]", "t@example.com"); await T.fill("input[name=password]", "password1"); await T.click("button[type=submit]"); await T.waitForSelector(".make-grid");
  await T.evaluate(() => App.A.sample({ dataset: { type: "demo" } })); await T.waitForTimeout(300);
  await T.evaluate(() => { const e = App.ev(); e.practice.rounds = []; App.ui.tab = "rounds"; App.A["first-round"](); }); await T.waitForTimeout(200);

  // 1) ペア → シングルスの人(画面をタップ)
  const k = await T.evaluate(() => { const r = App.ev().practice.rounds[0]; return [r.matches.findIndex((m) => m.a.length === 2), r.matches.findIndex((m) => m.a.length === 1)]; });
  const lens = () => T.evaluate(() => App.ev().practice.rounds[0].matches.every((m) => m.a.length === m.b.length));
  const snap = () => T.evaluate(() => JSON.stringify(App.ev().practice.rounds[0].matches.map((m) => [m.a, m.b, m.g])));
  let s0 = await snap();
  await T.tap(`.team-grip[data-drag-id="0:${k[0]}:a"]`); await T.waitForTimeout(100);
  await T.tap(`[data-drop-id="0:${k[1]}:a"] .pschool`); await T.waitForTimeout(150);
  ok((await lens()) && (await snap()) === s0, "ペアをシングルスの人へ動かしても、2対1にならない");
  await T.evaluate((i) => App.drops.pteam(`0:${i}:a`, `0:${i + 1}:a`), k[0]);
  ok((await lens()) && (await snap()) !== s0, "ペアどうしは入れ替えられる");
  ok(asks.length === 0, "点数のない試合は確かめずに動く");

  // 2) 点数の入った試合
  const S1 = await T.evaluate((i) => { const m = App.ev().practice.rounds[0].matches[i]; m.g = [[15, 3], [15, 4]]; App.render(); return i; }, k[1]);
  for (const [name, f, t] of [["入れ替え", `0:${S1}:a:0`, `0:${S1 + 1}:a:0`], ["抜く", `0:${S1}:a:0`, "0"]]) {
    yes = false; s0 = await snap(); const n = asks.length;
    await T.evaluate(([f, t]) => App.drops.pmember(f, t), [f, t]);
    ok(asks.length === n + 1 && (await snap()) === s0, `終わった試合で「${name}」: 確かめて、やめると何も変わらない`);
  }
  { // 休みの人と入れ替え
    const r0 = await T.evaluate((i) => { const e = App.ev(), r = e.practice.rounds[0], id = r.matches[i + 1].a[0]; r.matches[i + 1].a[0] = null; r.rest.push(id); App.render(); return id; }, S1);
    s0 = await snap(); const n = asks.length;
    await T.evaluate(([i, id]) => App.drops.pbenchp(`0:${id}`, `0:${i}:a:0`), [S1, r0]);
    ok(asks.length === n + 1 && (await snap()) === s0 && (await T.evaluate((id) => App.ev().practice.rounds[0].rest.includes(id), r0)), "終わった試合に休みの人を入れる: やめると休みのまま");
    yes = true;
    await T.evaluate(([i, id]) => App.drops.pbenchp(`0:${id}`, `0:${i}:a:0`), [S1, r0]);
    ok(await T.evaluate(([i, id]) => App.ev().practice.rounds[0].matches[i].a[0] === id, [S1, r0]), "「OK」なら入れ替わる");
  }
  { // ペアの中の並べ替えは確かめない
    const n = asks.length;
    await T.evaluate((i) => { const m = App.ev().practice.rounds[0].matches[i]; m.g = [[15, 3], [15, 4]]; App.drops.pmember(`0:${i}:a:0`, `0:${i}:a:1`); }, k[0]);
    ok(asks.length === n, "同じペアの中の並べ替えは確かめない");
  }

  // 6) 1人空いているダブルスの審判用紙
  const ss = await T.evaluate((i) => { const e = App.ev(), m = e.practice.rounds[0].matches[i], stay = e.players.find((p) => p.id === m.a[1]).name; m.g = []; m.a[0] = null; const d = document.createElement("div"); d.innerHTML = App.scoreSheetHTML(e, "m:" + m.id); return [d.textContent, stay, d.querySelectorAll(".ss-page").length]; }, k[0]);
  ok(ss[2] === 1 && /ダブルス/.test(ss[0]) && !/シングルス/.test(ss[0]) && ss[0].includes(ss[1]), "1人空いているダブルスの審判用紙は「ダブルス」");

  // 選手の画面
  await T.evaluate(() => {
    const e = App.ev(); Object.assign(e, { date: Core.today(), points: 15, noDeuce: true, games: 1, matchMin: 10 }); e.practice.rounds = [];
    App.A["first-round"](); App.A["first-round"](); App.A["day-add"](); App.A["first-round"](); App.A["first-round"]();
    e.practice.rounds.forEach((r, i) => r.matches.forEach((m, j) => { if (i < 2) m.g = i === 0 && j === 3 ? [] : [[15, 14]]; else m.ct = j < 4 ? String(j + 1) : ""; }));
    App.commit(); App.render();
  });
  await T.waitForTimeout(1100); await T.click('[data-action="share-open"]'); await T.waitForSelector('[data-action="share-new"]'); await T.click('[data-action="share-new"]'); await T.waitForSelector(".share-code");
  const code = (await T.textContent(".share-code")).replace(/\D/g, "");
  const student = async () => { await T.waitForTimeout(1100); const c = await br.newContext({ viewport: { width: 390, height: 844 }, storageState: await ctx.storageState() }), p = await page(c); await p.goto(U + "cloud.html?code=" + code); await p.waitForSelector(".pmatch"); return p; };
  const day = (n, f) => T.evaluate(([n, f]) => { const e = App.ev(), t = new Date(Core.today() + "T00:00:00Z"); t.setUTCDate(t.getUTCDate() - n); e.date = t.toISOString().slice(0, 10); if (f) new Function("rs", f)(e.practice.rounds); App.commit(); }, [n, f || ""]);
  const chips = (p) => p.$$eval("#sh-rounds > section.card:not(.next-box):not(.now-box)", (n) => n.map((x) => x.querySelectorAll(".eta-chip").length));

  // 5) 延長なし
  let S = await student();
  const fin = await T.evaluate(() => { const t = Core.totals(App.ev()); return t.finished + "/" + t.total; });
  ok((await S.$$eval(".hero-stats .num", (n) => n[1].textContent)) === fin, "延長なしの 15-14 が、選手の画面でも終わった試合になる " + fin);
  let c = await chips(S);
  ok(c[0] === 1 && c[2] === 0, "1日目に試合が残っていて2日目が始まっていないとき: 1日目の残りに目安 " + c);
  // 4) 結果の表の番号
  const w = await T.evaluate(() => { const e = App.ev(), id = e.practice.rounds[2].matches[6].a[0]; return { name: e.players.find((p) => p.id === id).name, no: e.practice.rounds.map((r) => r.matches.findIndex((m) => m.a.concat(m.b).includes(id)) + 1).filter(Boolean).map(String) }; });
  await S.click('[data-v="sheet"]'); await S.fill("#sh-q", w.name); await S.waitForTimeout(250);
  const nos = await S.$$eval(".sh-m .sh-no", (n) => n.map((x) => x.firstChild.textContent));
  ok(JSON.stringify(nos) === JSON.stringify(w.no), `名前でしぼっても試合番号は変わらない ${nos} / ${w.no}`);
  await S.evaluate(() => { window.print = () => {}; }); await S.click('[data-sh="pdf"]'); await S.waitForTimeout(150);
  const pn = await S.$$eval("#print-area .rs-no", (n) => n.map((x) => x.textContent).filter((x) => /^\d+$/.test(x)));
  ok(JSON.stringify(pn) === JSON.stringify(w.no), `PDFの試合番号も同じ ${pn}`);

  // 3) 2日目の待ち時間
  await day(1); S = await student(); c = await chips(S);
  ok(c[0] === 0 && c[2] > 0, "次の日(日付は1日目のまま・1日目に残りあり): 2日目の目安が出る " + c);
  await day(0, "rs[2].matches[0].live = true"); S = await student(); c = await chips(S);
  ok(c[0] === 0 && c[2] > 0, "日付を今日に直して2日目が始まったら、2日目の目安が出る " + c);
  await day(7, "rs[2].matches[0].live = false"); S = await student(); c = await chips(S);
  ok(c.every((x) => !x), "1週間後で、まだ始まっていないときは出さない " + c);
  await day(7, "rs[2].matches[0].live = true"); S = await student(); c = await chips(S);
  ok(c[2] > 0, "1週間後でも、2日目の試合が始まったら出る " + c);
  await day(7, "rs[2].matches[0].live = false; rs[2].matches[0].g = [[15, 9]]"); S = await student(); c = await chips(S);
  ok(c[2] > 0, "1週間後の2日目: 試合中が0でも、今日 点数が入っていれば消えない " + c);
  ok(!errs.length, "エラーなし " + errs.join(" / "));
  await br.close(); srv.close(); console.log("NG " + ng); process.exit(ng ? 1 : 0);
})().catch((e) => { console.log("NG  " + e.message); process.exit(1); });
