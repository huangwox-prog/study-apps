// 大きいトーナメント表を分けて印刷(app-bracket-print.js)と、審判用紙の大会用の形(app-scoresheet.js)
const { ok, finish, TAB, launch, newPage, openFresh, makePDF } = require("./lib/browser.cjs");
(async () => {
  const br = await launch();
  const { p, errs } = await newPage(br, 1280, 1000);
  await p.addInitScript(() => { window.print = () => {}; });
  await openFresh(p);
  await p.click('.make-card[data-mode="taikai"]'); await p.fill('form[data-form="taikai-create"] input[name=name]', "分けて印刷の大会"); await p.click('form[data-form="taikai-create"] button[type=submit]'); await p.waitForTimeout(200);
  await p.click('[data-action="tk-add"]'); await p.click('form[data-form="taikai-add"] label:has(input[value="doubles"])'); await p.click('form[data-form="taikai-add"] button[type=submit]'); await p.waitForTimeout(200); await p.click(".tk-open"); await p.waitForTimeout(150);
  const make = (n) => p.evaluate((n) => {
    const e = App.ev(); e.games = 3; e.tThird = true; delete e.bkOne; e.players = []; e.pairs = [];
    for (let i = 0; i < 2 * n; i++) e.players.push({ id: "s" + i, name: "選手" + i, school: "学校" + (i % 16), level: 3 });
    for (let i = 0; i < n; i++) e.pairs.push({ id: "pr" + i, a: "s" + 2 * i, b: "s" + (2 * i + 1), level: 3 });
    App.makeBracket(e); App.ui.tab = "bracket"; App.render();
  }, n);
  const print = async (sel) => { await p.evaluate(() => { document.body.classList.remove("has-print", "print-ss"); App.render(); }); await p.click(sel); await p.waitForTimeout(200); return p.evaluate(() => { const a = document.getElementById("print-area"); return { pages: a.querySelectorAll(".tkb-page").length, bks: a.querySelectorAll(".bks").length, html: a.innerHTML, txt: a.textContent }; }); };
  // はみ出しと字の大きさ(画面の点 → ポイント)
  const measure = async (nm) => {
    await p.emulateMedia({ media: "print" }); await p.setViewportSize({ width: 733, height: 1000 });
  const fit = await p.evaluate(() => [...document.querySelectorAll("#print-area .bks .pp")].map((x) => { const s = x.querySelector(".bracket-svg"), b = s.getBoundingClientRect(), vb = s.viewBox.baseVal, k = Math.min(b.width / vb.width, b.height / vb.height); const t = s.querySelector(".bt"); return { h: x.getBoundingClientRect().height, pt: t ? parseFloat(getComputedStyle(t).fontSize) * k * 0.75 : 99, out: [...s.querySelectorAll("text")].filter((q) => { const r = q.getBoundingClientRect(); return r.left < b.left - 2 || r.right > b.right + 2; }).length }; }));
  ok(fit.every((x) => x.h < 258 * 96 / 25.4), nm + ": 1枚の高さが、Safari で分ける高さより低い " + fit.map((x) => Math.round(x.h * 25.4 / 96)).join(","));
  ok(fit.every((x) => x.pt >= 7.9), nm + ": 名前の字は8ポイント以上 " + fit.map((x) => x.pt.toFixed(1)).join(",")); ok(fit.every((x) => !x.out), nm + ": 字が紙の横にはみ出さない");
  await p.emulateMedia({ media: null }); await p.setViewportSize({ width: 1280, height: 1000 });
  };
  await make(32);
  let r = await print('[data-action="print-bracket"]');
  ok(r.pages === 1 && r.bks === 0, "32組は今までどおり1枚"); ok(!(await p.$('[data-action="bk-paper"]')), "32組では紙の枚数を選ぶ欄を出さない");
  await make(33);
  r = await print('[data-action="print-bracket"]'); ok(r.bks === 1 && !/枚目/.test(r.txt), "33組は、詰めた形の1枚 " + r.bks); ok(!(await p.$('[data-action="bk-paper"]')), "64組までは1枚なので、紙の枚数を選ぶ欄を出さない");
  await make(64); r = await print('[data-action="print-bracket"]'); ok(r.bks === 1, "64組も1枚 " + r.bks); await measure("64組");
  await make(100);
  r = await print('[data-action="print-bracket-blank"]'); ok(r.bks === 3, "100組は3枚 " + r.bks);
  const nos = await p.evaluate(() => [...document.querySelectorAll("#print-area .bks-n")].map((x) => +x.textContent));
  ok(nos.length === 100 && nos.every((x, i) => x === i + 1), "1〜100番が1回ずつ、上から順に出る");
  const nums = await p.evaluate(() => [...document.querySelectorAll("#print-area .bracket-svg .bnode text")].map((x) => +x.textContent).sort((a, b) => a - b));
  ok(nums.length === 100 && nums.every((x, i) => x === i + 1), "どの試合番号も、どれかの紙に1回だけ出る(99試合+3位決定戦) " + nums.length);
  ok(/Aの山/.test(r.txt) && /3枚目の「A」に進みます/.test(r.txt) && /全部で3枚/.test(r.txt), "どの紙へ進むかが書いてある");
  const pdf = await makePDF(p, { preferCSSPageSize: true }); ok(pdf.pages === 3, `PDFも3枚 (${pdf.pages})`);
  await measure("100組");
  await p.evaluate(() => { document.body.classList.remove("has-print"); App.render(); });
  await p.click('[data-action="bk-paper"][data-v="1"]'); r = await print('[data-action="print-bracket"]'); ok(r.pages === 1 && r.bks === 0, "「A4 1枚」を選ぶと、今までの1枚");
  // 審判用紙: 大会用の形
  await make(4);
  const sheet = () => p.evaluate(() => { const a = document.querySelector("#print-area .ss-page"); return { full: a.classList.contains("ss-full"), rows: a.querySelectorAll(".ss-game:first-of-type table:first-child tr").length || a.querySelector(".ss-grid").rows.length, txt: a.textContent, over: a.scrollHeight - a.clientHeight }; });
  await print('[data-action="print-scoresheets"]'); let s = await sheet(); ok(!s.full && s.rows === 2 && !/シャトル数/.test(s.txt), "はじめは、いつもの形(ペアで1行)");
  await p.evaluate(() => { document.body.classList.remove("has-print", "print-ss"); App.render(); });
  await p.click('[data-action="ss-form"][data-v="full"]'); await print('[data-action="print-scoresheets"]'); s = await sheet();
  ok(s.full && s.rows === 4 && ["かかった時間", "使ったシャトル", "サービスジャッジ", "レフェリー", "予定", "勝った側のサイン"].every((x) => s.txt.includes(x)), "大会用: 1人1行と、足りなかった欄");
  const pdf2 = await makePDF(p, { preferCSSPageSize: true }); ok(pdf2.pages === 2 && /勝った側のサイン/.test(pdf2.text(1).replace(/\s/g, "")), `大会用も1試合1枚 (${pdf2.pages})`);
  ok(await p.evaluate(() => Object.values(App.events()).some((x) => x.tkShell && x.ssForm === "full")), "形は大会に覚える(ほかの種目も同じ形)");
  ok(!errs.length, "エラーなし " + errs.join(" / "));
  await finish();
})();
