// 電波がないとき: 入力はこの端末に残して、つながったら自動で送る / 電波がないまま開いても控えで動く
const { ok, finish, serve, launch, newPage, openLogin, signIn } = require("./lib/browser.cjs");
serve(8843);
const U = "http://localhost:8843/clear/cloud.html";
(async () => {
  const br = await launch();
  const { p: P, errs, ctx } = await newPage(br, 1024, 800);
  // 電波のまね: localStorage の __off があるあいだ navigator.onLine を false にする(偽の Supabase もそれを見て失敗する)
  await ctx.addInitScript(() => { Object.defineProperty(Navigator.prototype, "onLine", { configurable: true, get() { try { return !localStorage.getItem("__off"); } catch (e) { return true; } } }); });
  P.on("dialog", (d) => d.accept());
  const T = (ms = 300) => P.waitForTimeout(ms);
  const db = () => P.evaluate(() => JSON.parse(localStorage.getItem("__mockdb")));
  const srvName = async (id) => { const d = await db(); const r = d.events.find((x) => x.id === id); return r && r.data && r.data.name; };
  const off = () => P.evaluate(() => { localStorage.setItem("__off", "1"); dispatchEvent(new Event("offline")); });
  const on = () => P.evaluate(() => { localStorage.removeItem("__off"); dispatchEvent(new Event("online")); });
  const state = () => P.textContent("#save-state").catch(() => "");
  const rename = (n) => P.evaluate((n) => { App.ev().name = n; App.commit(); App.render(); }, n);

  await P.goto(U); await P.evaluate(() => localStorage.clear()); await openLogin(P, U);
  await signIn(P);
  await P.waitForSelector(".make-grid"); await T(600);
  await P.evaluate(() => App.A.sample({ dataset: { type: "practice" } })); await P.waitForSelector("#new-name"); await T(1200);
  const id = await P.evaluate(() => App.ev().id);
  ok(!!(await srvName(id)), "はじめ: サーバーに保存されている");

  // 1) 使っている途中で電波がなくなる
  await off();
  await rename("電波なしで入れた名前"); await T(1500);
  ok((await state()).includes("電波なし"), "途中で電波がなくなると『電波なし(あとで送ります)』と出る");
  ok((await P.textContent("#toast")).includes("つながったら自動で送ります"), "『つながったら自動で送ります』と知らせる");
  ok((await srvName(id)) !== "電波なしで入れた名前", "電波がないあいだはサーバーに届いていない");
  await rename("電波なしで入れた名前2"); await T(1200);
  await on(); await T(2500);
  ok((await srvName(id)) === "電波なしで入れた名前2", "つながったら、最後に入れた分が自動で届く");
  ok((await state()).includes("保存済み"), "つながって送れたら『保存済み』に戻る");

  // 2) 電波がないまま開く(前回のログインと、この端末の控えで動く)
  await off();
  await P.reload(); await T(1800);
  ok(!(await P.$("#auth-form")), "電波がなくても、ログインの画面にならない");
  ok(await P.evaluate((id) => App.hasEvent(id), id), "電波がなくても、控えから練習試合が出る");
  ok((await state()).includes("電波なし"), "電波がないまま開くと『電波なし』と出る");
  await P.evaluate((id) => App.A["open-event"]({ dataset: { id } }), id); await T(300);
  await rename("開き直してから入れた名前"); await T(1200);
  ok((await srvName(id)) === "電波なしで入れた名前2", "電波がないあいだは送らない");
  await P.reload(); await T(1500);
  await P.evaluate((id) => App.A["open-event"]({ dataset: { id } }), id); await T(300);
  ok((await P.evaluate(() => App.ev().name)) === "開き直してから入れた名前", "電波がないまま読み込み直しても、入れた分は消えない");
  await on(); await T(3000);
  ok((await srvName(id)) === "開き直してから入れた名前", "つながったら、電波がないあいだに入れた分が届く");
  ok((await P.textContent("#toast")).includes("つながりました") || (await state()).includes("保存済み"), "つながったと分かる");
  ok((await state()).includes("保存済み"), "そのあと『保存済み』");

  // 3) 電波がないあいだにほかの端末で変えた分と、こちらの分(こちらが新しい)
  await off(); await rename("こちらで最後に変えた名前"); await T(800);
  await on(); await T(2500);
  ok((await srvName(id)) === "こちらで最後に変えた名前", "またつながっても送れる");

  // 4) ふつうにつながっているときは何も変わらない
  await rename("ふつうの保存"); await T(1500);
  ok((await srvName(id)) === "ふつうの保存" && (await state()).includes("保存済み"), "ふつうの保存はそのまま");

  ok(!errs.length, "画面のエラーなし " + errs.join(" / "));
  await finish();
})();
