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
  // ゲストも送れる(2026-12-24 しだ): 入力の欄・お返事用のメールアドレスの欄(なくてもOK)
  await P.click('[data-action="report-open"]'); await P.waitForSelector('form[data-form="report"]');
  ok(!(await P.$(".report-login")), "ゲスト: 前の『送るには、ログインしてください』は出ない");
  ok(!!(await P.$('form[data-form="report"] input[name=contact]')) && !(await P.$('form[data-form="report"] [data-action="go-login"]')), "ゲスト: メールアドレスの欄があり、ベル・ログインの案内はない");
  ok((await P.textContent(".report-form")).includes("個人で開発中"), "ゲスト: はじめの説明は出る");
  await P.fill("#report-body", "ゲストの要望"); await P.fill('input[name=contact]', "g@example.com"); await P.click('form[data-form="report"] button[type=submit]');
  await P.waitForSelector('form[data-form="report"]', { state: "detached" });
  { const r = await reports(P); ok(r.length === 1 && r[0].body === "ゲストの要望" && r[0].contact === "g@example.com", "ゲスト: 送れて連絡先も届く"); }
  await P.evaluate(() => { const db = JSON.parse(localStorage.getItem("__mockdb") || "{}"); db.reports = []; localStorage.setItem("__mockdb", JSON.stringify(db)); });
  // ログイン中
  await P.evaluate(() => localStorage.removeItem("clear-guest")); await P.goto(U + "cloud.html"); await P.waitForSelector("#auth-form");
  await P.fill("input[name=email]", "t@example.com"); await P.fill("input[name=password]", "password1"); await P.click("button[type=submit]");
  await P.waitForSelector(".home-title");
  await P.click('[data-action="report-open"]'); await P.waitForSelector('form[data-form="report"]');
  ok(!(await P.textContent(".report-form")).includes("送った画面"), "「送った画面」の表示は出さない(送るときには自動で付く)");
  ok(!(await P.$('form[data-form="report"] input[name=contact]')), "ログイン中は連絡先の欄なし(アカウントで分かる)");
  await P.click('form[data-form="report"] button[type=submit]'); await P.waitForTimeout(200);
  ok((await reports(P)).length === 0 && !!(await P.$('form[data-form="report"]')), "空では送れない");
  await P.fill("#report-body", "PDFの文字が切れる"); await P.check('input[name=kind][value=idea]');
  await P.evaluate(() => App.render());
  ok((await P.inputValue("#report-body")) === "PDFの文字が切れる" && (await P.isChecked('input[name=kind][value=idea]')), "描き直しても入力が消えない");
  await P.check('input[name=kind][value=bug]');
  await P.click('form[data-form="report"] button[type=submit]'); await P.waitForTimeout(400);
  let r = await reports(P); ok(r.length === 1 && r[0].kind === "bug" && r[0].user_id && r[0].ua && r[0].page === "はじめの画面", "ログイン中は送れて、user_id と端末が付く");
  ok(!(await P.$('form[data-form="report"]')) && (await P.textContent("#toast")).includes("送りました"), "送ったら閉じて『送りました』");
  await P.evaluate(() => App.A.sample({ dataset: { type: "practice" } })); await P.waitForSelector("#new-name");
  await P.click('[data-action="report-open"]'); await P.waitForSelector('form[data-form="report"]');
  await P.fill("#report-body", "練習試合から"); await P.click('form[data-form="report"] button[type=submit]'); await P.waitForTimeout(400);
  { const rr = await reports(P); const last = rr[rr.length - 1] || {}; ok(String(last.page || "").includes("練習試合「") && String(last.page || "").includes("/ 選手"), "練習試合の画面から送ると、その名前と画面が付く(画面には出さない) " + last.page); }
  await P.setViewportSize({ width: 360, height: 740 }); await P.click('[data-action="home"]'); await P.waitForSelector(".home-title");
  ok((await P.evaluate(() => document.querySelector(".nav").scrollWidth)) <= 360, "幅360pxでも上のバーがはみ出さない");
  await P.click('.legal-foot [data-action="report-open"]'); ok(!!(await P.$('form[data-form="report"]')), "はじめの画面の下のリンクからも開ける");
  await P.click('[data-action="report-close"]'); await P.setViewportSize({ width: 390, height: 844 });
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
