// 不具合・要望を送る(ゲスト・ログイン中・SQLを流す前・描き直しで消えない・スマホ幅)
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const srv = http.createServer((q, r) => { const f = path.join(__dirname, "site", q.url.split("?")[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": f.endsWith(".js") ? "text/javascript" : "text/html; charset=utf-8" }); r.end(d); }); }).listen(8781);
const U = "http://localhost:8781/clear/";
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
const reports = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("__mockdb") || "{}").reports || []);
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const P = await (await br.newContext({ viewport: { width: 390, height: 844 } })).newPage(); const errs = [];
  P.on("pageerror", (e) => errs.push(e.message)); P.on("dialog", (d) => d.accept());
  await P.goto(U + "cloud.html"); await P.evaluate(() => localStorage.clear());
  // ログインせずに使う人
  await P.goto(U + "cloud.html"); await P.waitForSelector("#auth-form"); await P.click("[data-auth-guest]"); await P.waitForSelector(".home-title");
  const navW = await P.evaluate(() => [document.querySelector(".nav").scrollWidth, innerWidth]);
  const navW0 = await P.evaluate(() => { const b = document.querySelector(".report-btn"); b.style.display = "none"; const w = document.querySelector(".nav").scrollWidth; b.style.display = ""; return w; });
  console.log("参考: ボタンなしの幅", navW0);
  ok(navW[0] <= navW[1], `スマホ幅で上のバーがはみ出さない ${navW}`);
  await P.click('[data-action="report-open"]'); await P.waitForSelector('form[data-form="report"]');
  ok((await P.textContent(".report-form")).includes("はじめの画面"), "送った画面が自動で付く(はじめの画面)");
  ok(!!(await P.$('form[data-form="report"] input[name=contact]')), "ゲストには連絡先の欄が出る");
  await P.click('form[data-form="report"] button[type=submit]'); await P.waitForTimeout(200);
  ok((await reports(P)).length === 0 && !!(await P.$('form[data-form="report"]')), "空では送れない");
  await P.fill("#report-body", "2回転目で同じ人が2回入る"); await P.check('input[name=kind][value=idea]'); await P.fill('input[name=contact]', "t@example.com");
  await P.evaluate(() => App.render()); // 描き直しても消えない
  ok((await P.inputValue("#report-body")) === "2回転目で同じ人が2回入る" && (await P.isChecked('input[name=kind][value=idea]')), "描き直しても入力が消えない");
  await P.screenshot({ path: "report-guest.png" });
  await P.click('form[data-form="report"] button[type=submit]'); await P.waitForTimeout(400);
  let r = await reports(P);
  ok(r.length === 1 && r[0].kind === "idea" && r[0].contact === "t@example.com" && r[0].user_id === null && r[0].page === "はじめの画面", "ゲストで送れる " + JSON.stringify(r[0] || {}));
  ok(!(await P.$('form[data-form="report"]')) && (await P.textContent("#toast")).includes("送りました"), "送ったら閉じて『送りました』");
  // 練習試合の画面から(どの画面かが付く)
  await P.evaluate(() => App.A.sample({ dataset: { type: "practice" } })); await P.waitForSelector("#new-name");
  await P.click('[data-action="report-open"]'); await P.waitForSelector('form[data-form="report"]');
  ok((await P.textContent(".report-form")).includes("練習試合「") && (await P.textContent(".report-form")).includes("/ 選手"), "練習試合の画面から開くと、その名前と画面が付く");
  await P.click('[data-action="report-close"]'); ok(!(await P.$('form[data-form="report"]')), "閉じるで閉じる");
  // 幅360pxのスマホ: 上のボタンは隠して、はじめの画面の下から開ける
  await P.setViewportSize({ width: 360, height: 740 }); await P.click('[data-action="home"]'); await P.waitForSelector(".home-title");
  ok((await P.evaluate(() => document.querySelector(".nav").scrollWidth)) <= 360, "幅360pxでも上のバーがはみ出さない");
  await P.click('.legal-foot [data-action="report-open"]'); ok(!!(await P.$('form[data-form="report"]')), "はじめの画面の下のリンクからも開ける");
  await P.click('[data-action="report-close"]'); await P.setViewportSize({ width: 390, height: 844 });
  // ログイン中
  await P.evaluate(() => localStorage.removeItem("clear-guest")); await P.goto(U + "cloud.html"); await P.waitForSelector("#auth-form");
  await P.fill("input[name=email]", "t@example.com"); await P.fill("input[name=password]", "password1"); await P.click("button[type=submit]");
  await P.waitForSelector(".home-title");
  await P.click('[data-action="report-open"]'); await P.waitForSelector('form[data-form="report"]');
  ok(!(await P.$('form[data-form="report"] input[name=contact]')), "ログイン中は連絡先の欄なし(アカウントで分かる)");
  await P.fill("#report-body", "PDFの文字が切れる"); await P.click('form[data-form="report"] button[type=submit]'); await P.waitForTimeout(400);
  r = await reports(P); ok(r.length === 2 && r[1].kind === "bug" && r[1].user_id && r[1].ua, "ログイン中は user_id と端末が付く");
  // SQL を流す前
  await P.evaluate(() => localStorage.setItem("__noreport", "1"));
  await P.click('[data-action="report-open"]'); await P.waitForSelector('form[data-form="report"]');
  await P.fill("#report-body", "テスト"); await P.click('form[data-form="report"] button[type=submit]'); await P.waitForTimeout(400);
  ok((await P.textContent("#toast")).includes("準備中") && !!(await P.$('form[data-form="report"]')) && (await P.inputValue("#report-body")) === "テスト", "SQL前: 『準備中』で、書いた内容は残る");
  // ログインなし版(Supabase なし)にはボタンを出さない
  await P.goto(U + "plain.html"); await P.waitForSelector(".home-title");
  ok(!(await P.$('[data-action="report-open"]')), "Supabase なしの版にはボタンを出さない");
  ok(errs.length === 0, "画面のエラーなし " + errs.join(" / "));
  console.log(ng ? `NG ${ng}件` : "全部OK"); await br.close(); srv.close();
})().catch((e) => { console.log("NG 例外 " + e.message); process.exit(1); });
