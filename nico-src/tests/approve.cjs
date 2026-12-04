// 顧問・コーチ用コードの参加は、主催が許可してから(supabase/approve.sql)
// 申請 → 主催に大きな知らせ → 許可/断る / 申請した人が取り消す / 許可されるまで練習試合は見られない
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const srv = http.createServer((q, r) => { const f = path.join(__dirname, "site", q.url.split("?")[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": f.endsWith(".js") ? "text/javascript" : "text/html; charset=utf-8" }); r.end(d); }); }).listen(8781);
const U = "http://localhost:8781/clear/cloud.html";
let ng = 0;
const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const W = Number(process.argv[2] || 1280);
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const P = await (await br.newContext({ viewport: { width: W, height: 900 } })).newPage(); const errs = []; P.on("pageerror", (e) => errs.push(e.message));
  P.on("dialog", (d) => d.accept());
  const T = (ms = 300) => P.waitForTimeout(ms);
  const login = async (email, pw) => {
    await P.evaluate(() => localStorage.removeItem("__mocksess")); await P.goto(U); await P.waitForSelector("#auth-form");
    await P.fill("input[name=email]", email); await P.fill("input[name=password]", pw); await P.click("button[type=submit]");
    await P.waitForSelector(".make-grid"); await T(900);
  };
  const db = () => P.evaluate(() => JSON.parse(localStorage.getItem("__mockdb")));
  const flush = () => P.evaluate(async () => { const S = App.Store, id = App.ev().id; clearTimeout(S.timers.get(id)); await S.flush(id); });
  const toast = () => P.textContent("#toast");
  const join = async (code) => { await P.click('[data-action="coach-join-open"]'); await P.fill('form[data-form="coach-join"] input[name=code]', code); await P.click('form[data-form="coach-join"] button[type=submit]'); await T(700); };
  const shot = (n) => (process.env.SHOTS ? P.screenshot({ path: `${process.env.SHOTS}/${W}_${n}.png` }) : null);

  await P.goto(U); await P.evaluate(() => localStorage.clear());
  // 主催: 練習試合と顧問・コーチ用コード
  await login("t@example.com", "password1");
  await P.evaluate(() => App.A.sample({ dataset: { type: "practice" } })); await P.waitForSelector("#new-name"); await T(800); await flush();
  const evId = await P.evaluate(() => App.ev().id);
  await P.click('[data-action="coach-open"]'); await P.waitForSelector('[data-action="coach-new"]');
  await P.click('[data-action="coach-new"]'); await P.waitForSelector(".share-code.coach");
  const code = (await P.textContent(".share-code.coach")).replace(/\D/g, "");
  await P.click('[data-action="share-close"]');
  ok(!(await P.$(".req-banner")), "主催: 申請が無いときは知らせを出さない");

  // コーチ: コードを入れると申請になり、まだ練習試合は開けない
  await login("c@example.com", "password2");
  await join(code);
  ok((await toast()).includes("参加を申請しました"), "コーチ: 『参加を申請しました』と出る");
  ok(!(await P.evaluate((id) => App.hasEvent(id), evId)), "コーチ: 許可されるまで、練習試合は一覧に入らない");
  ok(!(await P.$('form[data-form="coach-join"]')), "コーチ: 入力の画面は閉じる");
  await P.waitForSelector(".req-wait"); ok((await P.textContent(".req-wait")).includes("許可を待っています"), "コーチ: はじめの画面に『許可を待っています』が出る");
  let d = await db();
  ok(d.coach_requests.length === 1 && !d.event_coaches.length, "サーバー: 申請だけで、まだ参加していない");
  ok(await P.evaluate(async (id) => { const r = await window.Cloud.client.from("events").select("*").eq("id", id); return !(r.data || []).length; }, evId), "コーチ: 許可前は練習試合をサーバーから読めない");
  await join(code);
  ok((await db()).coach_requests.length === 1, "コーチ: 2回入れても申請は1つ");

  // 主催: 大きな知らせが出て、許可できる
  await login("t@example.com", "password1");
  await P.waitForSelector(".req-banner", { timeout: 5000 }).catch(() => {});
  ok(!!(await P.$(".req-banner")), "主催: はじめの画面の上に『参加の申請が来ています』が大きく出る");
  const bt = (await P.textContent(".req-banner")) || "";
  ok(bt.includes("参加の申請が来ています(1件)") && bt.includes("すずき"), "主催: 申請した人の名前が出る");
  await shot("申請の知らせ");
  await P.evaluate((id) => App.A["open-event"]({ dataset: { id } }), evId); await T(400);
  ok(!!(await P.$(".req-banner")), "主催: 練習試合を開いていても知らせが出る");
  await P.click('.req-banner [data-action="req-ok"]'); await T(600);
  ok(!(await P.$(".req-banner")), "主催: 許可すると知らせが消える");
  ok((await toast()).includes("許可しました"), "主催: 『許可しました』と出る");
  d = await db();
  ok(!d.coach_requests.length && d.event_coaches.some((x) => x.coach === "u-2" && x.event_id === evId), "サーバー: 許可すると参加になる");
  ok(d.notices.some((n) => n.user_id === "u-2" && n.kind === "approved"), "サーバー: コーチに『許可しました』のお知らせ");

  // コーチ: 練習試合が開ける
  await login("c@example.com", "password2"); await T(1500);
  ok(await P.evaluate((id) => App.hasEvent(id), evId), "コーチ: 許可されたあとは練習試合が一覧に入る");
  ok(!(await P.$(".req-wait")), "コーチ: 『許可を待っています』は消える");

  // 断る・取り消す(ニックネームのない別の先生)
  await login("n@example.com", "password3");
  await join(code);
  await login("t@example.com", "password1");
  await P.waitForSelector(".req-banner", { timeout: 5000 }).catch(() => {});
  await P.click('.req-banner [data-action="req-no"]'); await T(600);
  d = await db();
  ok(!d.coach_requests.length && !d.event_coaches.some((x) => x.coach === "u-3"), "主催: 断ると、申請が消えて参加にもならない");
  ok(d.notices.some((n) => n.user_id === "u-3" && n.kind === "rejected"), "サーバー: 断った人に『断られました』のお知らせ");
  await login("n@example.com", "password3");
  ok(!(await P.evaluate((id) => App.hasEvent(id), evId)), "断られた人: 練習試合は見られない");
  await join(code); await P.waitForSelector(".req-wait");
  await P.click('.req-wait [data-action="req-cancel"]'); await T(500);
  ok(!(await db()).coach_requests.length && !(await P.$(".req-wait")), "申請した人: 取り消せる");

  // approve.sql を流す前: 今までどおり、すぐ参加
  await P.evaluate(() => localStorage.setItem("__noapprove", "1"));
  await login("n@example.com", "password3");
  await join(code); await T(600);
  ok(await P.evaluate((id) => App.hasEvent(id), evId), "SQL前: コードを入れるとすぐ参加できる(今までどおり)");
  ok(!(await P.$(".req-banner")) && !(await P.$(".req-wait")), "SQL前: 申請の知らせは出ない");
  ok(await P.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "横にはみ出さない");

  ok(!errs.length, "画面のエラーなし " + errs.join(" / "));
  console.log(ng ? `NG ${ng}件` : "全部OK");
  await br.close(); srv.close(); process.exit(ng ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
