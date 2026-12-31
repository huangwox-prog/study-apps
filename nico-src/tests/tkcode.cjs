// 大会: 選手用コード(見るだけ)をサーバー(偽)経由で開く + 顧問・コーチの連絡が大会全体で1つ
const { ok, finish, serve, launch, newPage, openLogin, signIn } = require("./lib/browser.cjs");
serve(8831);
const U = "http://localhost:8831/clear/cloud.html";
(async () => {
  const br = await launch();
  const { p: T, errs, ctx } = await newPage(br, 390, 844);
  await openLogin(T, U);
  await signIn(T);
  await T.waitForSelector(".make-grid");
  await T.click('[data-action="sample-taikai"]'); await T.waitForSelector('[data-action="tk-share"]');
  await T.waitForTimeout(1500); // 保存を待つ
  await T.click('[data-action="tk-share"]'); await T.waitForSelector('[data-action="share-new"]');
  ok((await T.textContent(".modal")).includes("点数は入れられません"), "先生: 見るだけの説明");
  await T.click('[data-action="share-new"]'); await T.waitForSelector(".share-code");
  const code = (await T.textContent(".share-code")).replace(/\D/g, "");
  ok(/^\d{8}$/.test(code), "先生: 大会の選手用コード " + code);
  await T.click('[data-action="share-close"]');
  const S = await ctx.newPage(); S.on("pageerror", (e) => errs.push(e.message));
  await S.goto(U + "?code=" + code); await S.waitForSelector(".tks", { timeout: 8000 }).catch(() => {});
  ok(!!(await S.$(".tks")), "選手: コードで大会のページが開く");
  ok((await S.$$(".tks-m")).length >= 16, "選手: 試合が並ぶ");
  ok(!(await S.$(".sh-court, [data-sh='edit'], .score")), "選手: 点数を入れる所はない");
  // 連絡: もう1人の先生を大会の顧問・コーチにする(偽サーバーに直接)
  await T.evaluate(() => { const sh = Object.values(App.events()).find((e) => e.tkShell); window.__mockdb.users["c@example.com"] = window.__mockdb.users["c@example.com"] || { id: "u-coach2", pw: "password1" }; window.__mockdb.event_coaches.push({ owner: window.Cloud.user.id, event_id: sh.id, coach: "u-coach2" }); });
  await T.evaluate(() => localStorage.setItem("__mockdb", JSON.stringify(window.__mockdb))); await T.reload(); await T.waitForSelector(".make-grid");
  await T.click('[data-action="open-taikai"]'); await T.waitForTimeout(1500);
  await T.evaluate(() => App.render()); await T.waitForTimeout(800);
  ok(!!(await T.$('[data-action="chat-open"]')), "先生: 大会の画面に連絡ボタン");
  await T.click('[data-action="chat-open"]'); await T.waitForSelector(".chat-panel");
  const quick = await T.$$eval('[data-action="chat-quick"]', (b) => b.map((x) => x.textContent));
  ok(quick.includes("コートが空きました"), "先生: 大会向けの定型文 " + quick.join("/"));
  if (await T.$("#chat-nick")) { await T.fill("#chat-nick", "山田"); await T.click('form[data-form="chat-nick"] button'); await T.waitForTimeout(400); }
  await T.click('[data-action="chat-quick"] >> nth=0'); await T.waitForTimeout(800);
  ok((await T.textContent(".chat-msgs")).includes("コートが空きました"), "先生: 連絡を送れた");
  await T.click('[data-action="chat-close"]');
  // 種目の画面からも同じ連絡
  await T.click(".tk-row .tk-open >> nth=0"); await T.waitForTimeout(800);
  await T.click('[data-action="chat-open"]'); await T.waitForSelector(".chat-panel"); await T.waitForTimeout(500);
  ok((await T.textContent(".chat-msgs")).includes("コートが空きました"), "先生: 種目の画面でも同じ連絡が見える");
  ok(!errs.length, "エラーなし " + errs.join(" / "));
  await finish();
})();
