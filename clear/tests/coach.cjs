// コーチ用コード: 主催の先生がコードを作る → ほかの学校の先生が自分のアカウントで入る → 自分のマイ選手を選んで入れる・成績を見る
// → 主催の先生の画面にも、その選手が出る
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const srv = http.createServer((q, r) => { const f = path.join(__dirname, "site", q.url.split("?")[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": f.endsWith(".js") ? "text/javascript" : "text/html; charset=utf-8" }); r.end(d); }); }).listen(8772);
const U = "http://localhost:8772/clear/cloud.html";
const ok = (c, m) => console.log((c ? "OK  " : "NG  ") + m);
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 } });
  const P = await ctx.newPage(); const errs = []; P.on("pageerror", (e) => errs.push(e.message));
  P.on("dialog", (d) => d.accept());
  const login = async (email, pw) => {
    await P.evaluate(() => localStorage.removeItem("__mocksess")); await P.goto(U); await P.waitForSelector("#auth-form");
    await P.fill("input[name=email]", email); await P.fill("input[name=password]", pw); await P.click("button[type=submit]");
    await P.waitForSelector(".make-grid");
  };
  await P.goto(U); await P.evaluate(() => localStorage.clear());
  // 主催の先生
  await login("t@example.com", "password1");
  await P.evaluate(() => App.A.sample({ dataset: { type: "practice" } })); await P.waitForSelector("#new-name");
  await P.waitForTimeout(1200);
  const n0 = await P.evaluate(() => App.ev().players.length);
  ok(await P.isVisible('.hero [data-action="coach-open"]'), "主催: 上の黒いところに「コーチ用コード」ボタンがある");
  await P.click('[data-action="coach-open"]'); await P.waitForSelector('[data-action="coach-new"]');
  await P.click('[data-action="coach-new"]'); await P.waitForSelector(".share-code.coach");
  ok(!!(await P.$(".modal .share-qr svg")), "主催: 顧問・コーチ用コードもQRコードで出る");
  const code = (await P.textContent(".share-code.coach")).replace(/\D/g, "");
  ok(/^\d{8}$/.test(code), "主催: コーチ用コードが出る " + code);
  // 自分のコードでは入れない
  await P.click('[data-action="share-close"]');
  await P.click('[data-action="home"]'); await P.waitForSelector('[data-action="coach-join-open"]');
  await P.click('[data-action="coach-join-open"]'); await P.fill('form[data-form="coach-join"] input[name=code]', code); await P.click('form[data-form="coach-join"] button[type=submit]');
  await P.waitForTimeout(400);
  ok((await P.textContent(".modal")).includes("あなたが作った"), "主催: 自分のコーチ用コードでは入れない(わけが出る)");

  // ほかの学校の先生(コーチ)
  await login("c@example.com", "password2");
  await P.click('[data-action="roster-open"]'); await P.waitForSelector("#rs-name");
  for (const [n, s, lv] of [["北村 一", "北高", 4], ["北野 二", "北高", 2], ["北川 三", "北高", 5]]) {
    await P.fill("#rs-name", n); await P.fill('form[data-form="rs-add"] input[name="school"]', s);
    await P.click(`[data-action="rs-new-level"][data-lv="${lv}"]`); await P.click('form[data-form="rs-add"] button[type=submit]'); await P.waitForTimeout(150);
  }
  await P.click('[data-action="home"]'); await P.waitForSelector('[data-action="coach-join-open"]');
  await P.click('[data-action="coach-join-open"]'); await P.fill('form[data-form="coach-join"] input[name=code]', "11112222"); await P.click('form[data-form="coach-join"] button[type=submit]');
  await P.waitForTimeout(300);
  ok((await P.textContent(".modal")).includes("見つかりませんでした"), "コーチ: まちがった番号はわけが出る");
  await P.fill('form[data-form="coach-join"] input[name=code]', code.slice(0, 4) + " " + code.slice(4)); await P.click('form[data-form="coach-join"] button[type=submit]');
  await P.waitForSelector(".coach-bar");
  ok(true, "コーチ: コードで入ると、その練習試合が開く(空白入りでもよい)");
  await P.click('[data-sh="pick-open"]'); await P.waitForSelector("[data-pick]");
  const boxes = await P.$$("[data-pick]");
  ok(boxes.length === 3, "コーチ: 自分のマイ選手が並ぶ " + boxes.length);
  await P.locator("[data-pick]").nth(0).click(); await P.waitForTimeout(150);
  await P.locator("[data-pick]").nth(2).click(); await P.waitForTimeout(150);
  ok((await P.textContent('[data-sh="pick-go"]')).includes("2人"), "コーチ: チェックした人数が出る");
  await P.click('[data-sh="pick-go"]'); await P.waitForTimeout(700);
  const names = await P.evaluate(() => [...document.querySelectorAll(".pname")].map((x) => x.textContent).join(","));
  const inEv = await P.evaluate(() => JSON.parse(localStorage.getItem("__mockdb")).events.find((r) => r.user_id === "u-1").data.players.map((p) => p.name));
  ok(inEv.includes("北村 一") && inEv.includes("北川 三") && !inEv.includes("北野 二"), "コーチ: チェックした人だけ入る " + inEv.filter((x) => x.startsWith("北")).join(","));
  await P.click('[data-sh="pick-open"]'); await P.waitForSelector("[data-pick]");
  const dis = await P.$$eval("[data-pick]", (l) => l.filter((x) => x.disabled).length);
  ok(dis === 2, "コーチ: もう入れた人は選べない " + dis);
  await P.click('[data-sh="pick-close"]');
  // マイ選手にいない人も、名前・学校・ランクで入れられる
  await P.click('[data-sh="add-open"]'); await P.waitForSelector("#sh-add-name");
  await P.fill("#sh-add-name", "みなみ はな"); await P.fill('#sh-add input[name="school"]', "北高");
  await P.click('[data-sh="add-lv"][data-lv="5"]'); await P.waitForTimeout(100);
  ok((await P.inputValue("#sh-add-name")) === "みなみ はな", "コーチ: ランクを押しても名前は消えない");
  await P.click('#sh-add button[type=submit]'); await P.waitForTimeout(600);
  await P.fill("#sh-add-name", "みなみ そら"); await P.click('#sh-add button[type=submit]'); await P.waitForTimeout(600);
  const ev2 = await P.evaluate(() => JSON.parse(localStorage.getItem("__mockdb")).events.find((r) => r.user_id === "u-1").data.players);
  const hana = ev2.find((p) => p.name === "みなみ はな");
  ok(!!hana && hana.level === 5 && hana.school === "北高" && ev2.some((p) => p.name === "みなみ そら"), "コーチ: マイ選手にいない人を、名前・学校・ランクで続けて入れられる");
  await P.click('[data-sh="add-close"]');
  await P.click('[data-sh="view"][data-v="stats"]'); await P.waitForSelector(".rank-table");
  ok((await P.$$(".wr-table tbody tr")).length > 10, "コーチ: 成績(選手の勝率の一覧)が見られる");
  ok(!(await P.$('.rank-table [data-action]')), "コーチ: 成績から主催の画面の操作は動かない");
  await P.click('[data-sh="view"][data-v="list"]'); await P.waitForSelector("#sh-q");
  await P.click('[data-sh="leave"]'); await P.waitForSelector('[data-action="coach-join-open"]');
  ok(!!(await P.$(".coach-ev")), "コーチ: はじめの画面に「コーチとして参加している練習試合」が出る");
  await P.goto(U + "?coach=" + code); await P.waitForSelector('form[data-form="coach-join"]');
  ok((await P.inputValue('form[data-form="coach-join"] input[name=code]')) === code, "コーチ: QRコード(?coach=)で開くと、参加の画面に番号が入って出る");
  await P.click('[data-action="coach-join-close"]');

  // 主催の先生の画面に、コーチが入れた選手が出る(主催の先生がそのあと保存しても消えない)
  await login("t@example.com", "password1");
  await P.click(".event-card:not(.coach-ev)"); await P.waitForSelector("#new-name");
  await P.waitForTimeout(800);
  const after = await P.evaluate(() => App.ev().players.map((p) => p.name));
  ok(after.includes("北村 一") && after.includes("北川 三") && after.length === n0 + 4, "主催: コーチが入れた選手が出る " + after.length);
  await P.fill("#new-name", "主催 追加"); await P.click('form[data-form="add-player"] button[type=submit]'); await P.waitForTimeout(1500);
  const saved = await P.evaluate(() => JSON.parse(localStorage.getItem("__mockdb")).events.find((r) => r.user_id === "u-1").data.players.map((p) => p.name));
  ok(saved.includes("北村 一") && saved.includes("主催 追加"), "主催: 自分で足して保存しても、コーチの選手は消えない");
  console.log(errs.length ? "ERR " + errs.join(" | ") : "エラーなし");
  await br.close(); srv.close();
})();
