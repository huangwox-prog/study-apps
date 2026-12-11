// PDF・印刷・選手の画面に、ランクを絶対に出さない / 選手も対戦結果の表を見られる・PDFで保存できる
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const srv = http.createServer((q, r) => { const f = path.join(__dirname, "site", q.url.split("?")[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": f.endsWith(".js") ? "text/javascript" : "text/html; charset=utf-8" }); r.end(d); }); }).listen(8784);
const U = "http://localhost:8784/clear/cloud.html";
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const W = Number(process.argv[2] || 390);
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const P = await (await br.newContext({ viewport: { width: W, height: 844 } })).newPage(); const errs = []; P.on("pageerror", (e) => errs.push(e.message)); P.on("dialog", (d) => d.accept());
  await P.evaluate(() => { window.print = () => {}; }).catch(() => {});
  const T = (ms = 300) => P.waitForTimeout(ms);
  await P.goto(U); await P.evaluate(() => localStorage.clear()); await P.goto(U); await P.waitForSelector("#auth-form");
  await P.fill("input[name=email]", "t@example.com"); await P.fill("input[name=password]", "password1"); await P.click("button[type=submit]"); await P.waitForSelector(".make-grid");
  await P.evaluate(() => { window.print = () => {}; App.A.sample({ dataset: { type: "demo" } }); }); await T(1500);
  const levels = await P.evaluate(() => App.ev().players.map((p) => p.level));
  // 印刷の中身を作らせる(印刷の画面を開くときと同じ)
  const printed = async () => { await P.evaluate(() => dispatchEvent(new Event("beforeprint"))); return P.evaluate(() => ({ text: document.querySelector("#print-area").innerText, rk: document.querySelectorAll("#print-area .rk, #print-area .lvpick, #print-area .lv").length, ths: [...document.querySelectorAll("#print-area th")].map((t) => t.innerText.replace(/\s+/g, "")) })); };
  for (const v of ["sheet", "singles", "doubles"]) {
    await P.evaluate((v) => { App.ui.tab = "pstats"; App.ui.pView = v; App.render(); }, v); await T();
    const onScreen = await P.evaluate(() => document.querySelector("main").innerText.includes("ランク"));
    await P.click('[data-action="print-practice"]'); await T();
    const pr = await printed();
    ok(pr.text.length > 100, `PDF(${({ sheet: "対戦結果", singles: "シングルス", doubles: "ダブルス" })[v]}): 中身がある`);
    // 対戦結果のPDFはランクなし。シングルス・ダブルスの勝率のPDFは、先生の希望で「ランク別」(グループの見出しだけ。ランクの欄は出さない)
    if (v !== "sheet") ok(pr.text.includes("ランク別") && pr.rk === 0 && !pr.ths.includes("ランク"), `PDF(${v}): ランク別のグループ見出しだけ(ランクの欄は出ない)`);
    else ok(!pr.text.includes("ランク") && pr.rk === 0 && !pr.ths.includes("ランク"), `PDF(${({ sheet: "対戦結果", singles: "シングルス", doubles: "ダブルス" })[v]}): ランクの欄も文字も出ない(画面には${onScreen ? "出る" : "出ない"})`);
    // 学校でしぼったとき
    await P.evaluate(() => { App.ui.pSchool = App.ev().players[0].school; App.render(); }); await T();
    const pr2 = await printed(); ok((v !== "sheet" || !pr2.text.includes("ランク")) && pr2.rk === 0, `PDF(${({ sheet: "対戦結果", singles: "シングルス", doubles: "ダブルス" })[v]}・学校でしぼる): ランクは出ない`);
    await P.evaluate(() => { App.ui.pSchool = ""; App.render(); });
  }
  // どの画面から印刷しても(ブラウザの印刷ボタン): ランクの部分は印刷で消える
  await P.emulateMedia({ media: "print" });
  for (const [tab, label] of [["players", "選手"], ["rounds", "対戦"], ["pstats", "成績"]]) {
    await P.evaluate((t) => { App.ui.tab = t; App.ui.pView = "singles"; document.body.classList.remove("has-print"); App.render(); }, tab); await T();
    const vis = await P.evaluate(() => [...document.querySelectorAll("main .rk, main .lvpick, main .lv, main .st-lv, main .st-extra, main .pair-rank-cell")].filter((n) => getComputedStyle(n).display !== "none" && n.getClientRects().length).length);
    const txt = await P.evaluate(() => [...document.querySelectorAll("main th")].filter((t) => t.getClientRects().length && /ランク/.test(t.innerText)).length);
    ok(vis === 0 && txt === 0, `印刷(${label}の画面をそのまま): ランクは見えない`);
  }
  // ダークの画面からPDFにしても、名前は濃い字(白い字で印刷されて読めなかった)・学校名は色を変える・試合番号と選手番号のあいだにすき間
  await P.evaluate(() => { document.documentElement.dataset.theme = "dark"; App.ui.tab = "pstats"; App.ui.pView = "sheet"; App.render(); dispatchEvent(new Event("beforeprint")); }); await T();
  const col = await P.evaluate(() => {
    const lum = (c) => { const m = c.match(/[\d.]+/g).map(Number); return (0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2]) / 255; };
    const nm = document.querySelector("#print-area .sh-name b"), sc = document.querySelector("#print-area .sh-name .pschool");
    return { name: lum(getComputedStyle(nm).color), school: getComputedStyle(sc).color, bg: [getComputedStyle(document.documentElement).backgroundColor, getComputedStyle(document.body).backgroundColor].join(" "), gap: document.querySelectorAll("#print-area .sh-gap").length };
  });
  ok(col.name < 0.25, `PDF(ダークの画面から): 名前は濃い字(明るさ ${col.name.toFixed(2)})`);
  ok(col.school !== "rgb(17, 17, 17)" && !/rgba?\(1[5-9]\d, 1[5-9]\d, 1[5-9]\d/.test(col.school), "PDF: 学校名は薄くせず、色を変える " + col.school);
  ok(/255, 255, 255/.test(col.bg) && !/rgb\(8, 9, 13\)/.test(col.bg), "PDF(ダークの画面から): 紙は白 " + col.bg);
  ok(col.gap > 1, "PDF: 『試合番号・回転』と『選手番号』のあいだにすき間の列");
  await P.evaluate(() => { document.documentElement.dataset.theme = "light"; });
  await P.emulateMedia({ media: "screen" });

  // 選手の画面(選手用コード)
  await P.evaluate(() => { App.ui.tab = "players"; App.render(); });
  await P.click('[data-action="share-open"]'); await T(300); if (await P.$('[data-action="share-new"]')) { await P.click('[data-action="share-new"]'); await T(300); }
  const code = (await P.textContent(".share-code:not(.coach)")).replace(/\D/g, "");
  await P.evaluate(() => localStorage.removeItem("__mocksess"));
  await P.goto(U + "?code=" + code); await P.waitForSelector(".sh-page"); await P.evaluate(() => { window.print = () => {}; });
  ok(await P.isVisible('[data-sh="sview"][data-v="sheet"]'), "選手の画面: 『対戦結果の表』のボタンがある");
  await P.click('[data-sh="sview"][data-v="sheet"]'); await P.waitForSelector(".sh-sheet table.sheet");
  const st = await P.evaluate(() => ({ text: document.querySelector(".sh-sheet").innerText, rows: document.querySelectorAll(".sh-sheet tbody tr:not(.sh-round)").length, rk: document.querySelectorAll(".sh-sheet .rk").length, btn: document.querySelectorAll(".sh-sheet [data-action]").length }));
  ok(st.rows >= 100, `選手の画面: 対戦結果の表が見られる(${st.rows}試合)`);
  ok(!st.text.includes("ランク") && st.rk === 0, "選手の画面: 表にランクは出ない");
  ok(st.btn === 0, "選手の画面: 表に押せるところ(顧問・コーチ用の操作)は無い");
  ok(await P.evaluate(() => !JSON.stringify(window.Share && window.Share._data ? window.Share._data : {}).includes('"level"')), "選手の画面: ランクのデータは届いていない");
  const nm = await P.evaluate(() => document.querySelector(".sh-sheet .sh-name b").innerText.trim());
  await P.fill("#sh-q", nm); await T(400);
  const st2 = await P.evaluate(() => ({ rows: document.querySelectorAll(".sh-sheet tbody tr:not(.sh-round)").length, all: [...document.querySelectorAll(".sh-sheet tbody tr:not(.sh-round)")].every((tr) => tr.innerText.includes(document.querySelector("#sh-q").value)) }));
  ok(st2.rows > 0 && st2.rows < st.rows && st2.all, `選手の画面: 名前でしぼれる(${st2.rows}試合)`);
  ok((await P.inputValue("#sh-q")) === nm, "選手の画面: しぼっても入力欄の文字は消えない");
  await P.click('[data-sh="pdf"]'); await T(300);
  const pr = await P.evaluate(() => ({ text: document.querySelector("#print-area").innerText, has: document.body.classList.contains("has-print"), rows: document.querySelectorAll("#print-area tbody tr:not(.sh-round)").length }));
  ok(pr.has && pr.rows === st2.rows && pr.text.includes("対戦結果"), "選手の画面: PDFで保存で、表(しぼった分)が印刷の中身になる");
  ok(!pr.text.includes("ランク"), "選手の画面: PDFにもランクは出ない");
  await P.evaluate(() => dispatchEvent(new Event("beforeprint")));
  ok(await P.evaluate(() => document.querySelector("#print-area").innerText.includes("対戦結果")), "選手の画面: 印刷の直前に中身が消えない");
  await P.evaluate(() => dispatchEvent(new Event("afterprint")));
  await P.click('[data-sh="sview"][data-v="list"]'); await T();
  ok(await P.isVisible(".pmatch"), "選手の画面: 『対戦・点数を入れる』にもどれる");
  ok(errs.length === 0, "画面のエラーなし " + errs.join(" / "));
  console.log(ng ? `NG ${ng}件` : "全部OK"); await br.close(); srv.close();
})().catch((e) => { console.log("NG 例外 " + e.message); process.exit(1); });
