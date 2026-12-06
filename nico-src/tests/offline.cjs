// 電波がないとき: 入力はこの端末に残して、つながったら自動で送る / 電波がないまま開いても控えで動く
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const srv = http.createServer((q, r) => { const f = path.join(__dirname, "site", q.url.split("?")[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": f.endsWith(".js") ? "text/javascript" : "text/html; charset=utf-8" }); r.end(d); }); }).listen(8782);
const U = "http://localhost:8782/clear/cloud.html";
let ng = 0;
const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const ctx = await br.newContext({ viewport: { width: 1024, height: 800 } });
  // 電波のまね: localStorage の __off があるあいだ navigator.onLine を false にする(偽の Supabase もそれを見て失敗する)
  await ctx.addInitScript(() => { Object.defineProperty(Navigator.prototype, "onLine", { configurable: true, get() { try { return !localStorage.getItem("__off"); } catch (e) { return true; } } }); });
  const P = await ctx.newPage(); const errs = []; P.on("pageerror", (e) => errs.push(e.message));
  P.on("dialog", (d) => d.accept());
  const T = (ms = 300) => P.waitForTimeout(ms);
  const db = () => P.evaluate(() => JSON.parse(localStorage.getItem("__mockdb")));
  const srvName = async (id) => { const d = await db(); const r = d.events.find((x) => x.id === id); return r && r.data && r.data.name; };
  const off = () => P.evaluate(() => { localStorage.setItem("__off", "1"); dispatchEvent(new Event("offline")); });
  const on = () => P.evaluate(() => { localStorage.removeItem("__off"); dispatchEvent(new Event("online")); });
  const state = () => P.textContent("#save-state").catch(() => "");
  const rename = (n) => P.evaluate((n) => { App.ev().name = n; App.commit(); App.render(); }, n);

  await P.goto(U); await P.evaluate(() => localStorage.clear()); await P.goto(U);
  await P.waitForSelector("#auth-form");
  await P.fill("input[name=email]", "t@example.com"); await P.fill("input[name=password]", "password1"); await P.click("button[type=submit]");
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
  console.log(ng ? `NG ${ng}件` : "全部OK");
  await br.close(); srv.close(); process.exit(ng ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
