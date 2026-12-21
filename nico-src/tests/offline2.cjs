// 体育館の電波: 審判QR・選手用コードで、電波がなくても点数を入れられる(端末に残して、つながったら自動で送る)
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const srv = http.createServer((q, r) => { const f = path.join(__dirname, "site", q.url.split("?")[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": f.endsWith(".js") ? "text/javascript" : "text/html; charset=utf-8" }); r.end(d); }); }).listen(8783);
const U = "http://localhost:8783/clear/cloud.html";
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
// 電波のまね: そのタブの sessionStorage に __off があるあいだ navigator.onLine を false にする(偽の Supabase もそれを見て失敗する)
const offInit = () => { Object.defineProperty(Navigator.prototype, "onLine", { configurable: true, get() { try { return !sessionStorage.getItem("__off"); } catch (e) { return true; } } }); try { sessionStorage.setItem("nico-splash", "1"); } catch (e) {} window.print = () => {}; };
const off = (P) => P.evaluate(() => { sessionStorage.setItem("__off", "1"); dispatchEvent(new Event("offline")); });
const on = (P) => P.evaluate(() => { sessionStorage.removeItem("__off"); dispatchEvent(new Event("online")); });
// SHOT=フォルダ で、見せる用の画像(2倍・日本語フォント)をそこに撮る。NJ= に @fontsource/noto-sans-jp の files フォルダ
const SHOT = process.env.SHOT, NJ = process.env.NJ || "/tmp/nj/package/files";
const ctxOpt = (w, h) => ({ viewport: { width: w, height: h }, deviceScaleFactor: SHOT ? 2 : 1 });
const fonts = async (ctx) => { if (!SHOT) return; await ctx.route(/\/__nj\//, (rt) => rt.fulfill({ body: fs.readFileSync(path.join(NJ, rt.request().url().split("/__nj/")[1])), contentType: "font/woff2" })); };
const shot = async (P, name) => {
  if (!SHOT) return;
  await P.addStyleTag({ content: [400, 700, 900].map((w) => `@font-face{font-family:NJ;font-weight:${w};src:url(/__nj/noto-sans-jp-japanese-${w}-normal.woff2)}`).join("") + "*{font-family:NJ!important}" });
  await P.evaluate(() => document.fonts.ready); await P.waitForTimeout(300);
  await P.screenshot({ path: path.join(SHOT, name) });
};
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const errs = [];
  const ctx = await br.newContext(ctxOpt(390, 844)); await fonts(ctx);
  await ctx.addInitScript(offInit);
  const T = await ctx.newPage(); T.on("pageerror", (e) => errs.push(e.message)); T.on("dialog", (d) => d.accept());
  await T.goto(U); await T.waitForSelector("#auth-form");
  await T.fill("input[name=email]", "t@example.com"); await T.fill("input[name=password]", "password1"); await T.click("button[type=submit]");
  await T.waitForSelector(".make-grid");

  /* ===== 審判QR ===== */
  await T.click('[data-action="sample-taikai"]'); await T.waitForSelector('[data-action="tk-share"]');
  const ids = await T.evaluate(() => {
    const E = Object.values(App.events());
    const s = E.find((x) => x.cat === "男子シングルス"), st = Core.bracketState(s);
    Core.bracketMatches(st).filter((n) => n.r === st.rounds.length || n.isThird).forEach((n) => delete s.bracket.results[n.mid]);
    App.Store.save(s);
    const semi = Core.bracketMatches(Core.bracketState(s)).find((n) => n.r === st.rounds.length && !n.isThird);
    App.A["open-event"]({ dataset: { id: s.id } });
    return { s: s.id, mid: semi.mid, pts: s.points || 21 };
  });
  await T.waitForTimeout(300);
  await T.evaluate((k) => App.A["print-scoresheet"]({ dataset: { k } }), "b:" + ids.mid); await T.waitForTimeout(600);
  await T.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  const url = (await T.evaluate(([id, k]) => App.tkRefUrl(App.events()[id], k), [ids.s, "b:" + ids.mid])).replace(/^https?:\/\/[^/]+/, "http://localhost:8783");
  await T.waitForTimeout(1500);
  const rctx = await br.newContext(ctxOpt(390, 844)); await fonts(rctx);
  await rctx.addInitScript(offInit);
  await rctx.addInitScript((db) => { if (!localStorage.getItem("__x")) { localStorage.setItem("__mockdb", db); localStorage.removeItem("__mocksess"); localStorage.setItem("__x", "1"); } }, await T.evaluate(() => localStorage.getItem("__mockdb")));
  const R = await rctx.newPage(); R.on("pageerror", (e) => errs.push(e.message));
  const srvRes = (P) => P.evaluate(([id, mid]) => { const d = JSON.parse(localStorage.getItem("__mockdb")).events.find((r) => r.id === id).data; return (d.bracket.results[mid] || {}).g || null; }, [ids.s, ids.mid]);
  await R.goto(url); await R.waitForSelector(".rf-vs");
  const P = ids.pts, W = String(P), L1 = String(P - 6), L2 = String(P - 4);
  await off(R);
  await R.fill("#rf-0-0", W); await R.fill("#rf-0-1", L1); await R.fill("#rf-1-0", W); await R.fill("#rf-1-1", L2); await R.waitForTimeout(80);
  await R.click('[data-r="next"]'); await R.click('[data-r="send"]'); await R.waitForTimeout(400);
  let t = await R.textContent(".rf-wrap");
  ok(/まだ送れていません/.test(t) && /つながったら自動で送ります/.test(t), "審判: 電波がないと『まだ送れていません・つながったら自動で送ります』");
  ok(!(await srvRes(R)), "審判: 電波がないあいだはサーバーに届いていない");
  ok(Object.keys(JSON.parse((await R.evaluate(() => localStorage.getItem("nico-ref-q"))) || "{}")).length === 1, "審判: 点数は端末に残っている");
  await shot(R, "ref-wait.png");
  // 電波がないまま開き直す
  await R.reload(); await R.waitForSelector(".rf-wrap .rf-sum", { timeout: 8000 }).catch(() => {});
  t = await R.textContent(".rf-wrap");
  ok(/まだ送れていません/.test(t) && t.includes(`${W}-${L1}`), "審判: 電波がないまま開き直しても、残した点数が出る");
  ok(/前に読んだときの試合/.test(t), "審判: 前に読んだ試合を出していると分かる");
  await on(R); await R.waitForTimeout(800);
  t = await R.textContent(".rf-wrap");
  ok(/つながったので送りました/.test(t), "審判: つながったら自動で送る " + t.replace(/\s+/g, " ").slice(-80));
  await shot(R, "ref-sent.png");
  ok(JSON.stringify(await srvRes(R)) === JSON.stringify([[P, P - 6], [P, P - 4]]), "サーバー: 点数が届いた " + JSON.stringify(await srvRes(R)));
  ok(!(await R.evaluate(() => localStorage.getItem("nico-ref-q"))), "審判: 送れたら端末の控えは消える");
  // 電波がないあいだに本部が同じ試合を直した → 上書きしない
  await R.click('[data-r="again"]'); await off(R);
  await R.fill("#rf-1-1", String(P - 2)); await R.waitForTimeout(80);
  await R.click('[data-r="next"]'); await R.click('[data-r="send"]'); await R.waitForTimeout(300);
  await R.evaluate(([id, mid, P]) => { const r = window.__mockdb.events.find((x) => x.id === id); r.data.bracket.results[mid].g = [[P, 1], [P, 2]]; r.rev = (r.rev || 0) + 1; localStorage.setItem("__mockdb", JSON.stringify(window.__mockdb)); }, [ids.s, ids.mid, P]);
  await on(R); await R.waitForTimeout(900);
  t = await R.textContent(".rf-wrap");
  ok(/ほかの人がこの試合の点数を入れていました/.test(t), "審判: 本部が先に入れていたら上書きせず知らせる " + t.replace(/\s+/g, " ").slice(-90));
  ok(JSON.stringify(await srvRes(R)) === JSON.stringify([[P, 1], [P, 2]]), "サーバー: 本部の点数のまま");
  ok((await R.inputValue("#rf-0-1")) === "1", "審判: いまの点数を出し直す");

  /* ===== 選手用コード ===== */
  await T.click('[data-action="home"]').catch(() => {});
  await T.evaluate(() => App.A.sample({ dataset: { type: "practice" } })); await T.waitForSelector("#new-name");
  await T.evaluate(() => { App.ui.tab = "rounds"; App.render(); }); await T.waitForTimeout(200);
  for (const a of ["auto-pairs", "all-single", "first-round", "pround", "ask-create", "ask-go"]) { const b = await T.$(`[data-action="${a}"]:not([disabled])`); if (b) { await b.click({ timeout: 3000 }).catch(() => {}); await T.waitForTimeout(800); } }
  await T.click('[data-action="share-open"]'); await T.waitForSelector('[data-action="share-new"]');
  await T.click('[data-action="share-new"]'); await T.waitForSelector(".share-code");
  const code = (await T.textContent(".share-code")).replace(/\D/g, "");
  const ms = await T.evaluate(() => { const r = App.ev().practice.rounds[0]; return { r: r.id, a: r.matches[0].id, b: r.matches[1].id, pts: App.ev().points || 21 }; });
  await T.waitForTimeout(1200);
  const S = await ctx.newPage(); S.on("pageerror", (e) => errs.push(e.message));
  const srvG = (m) => S.evaluate(([r, m]) => JSON.parse(localStorage.getItem("__mockdb")).events.flatMap((e) => (e.data.practice ? e.data.practice.rounds : [])).find((x) => x.id === r).matches.find((x) => x.id === m).g || null, [ms.r, m]);
  await S.goto(U + "?code=" + code); await S.waitForSelector(".pmatch");
  await off(S);
  const enter = async (m, x, y) => {
    await S.click(`.pm-mid[data-m="${m}"]`); await S.waitForSelector(".pm-extra .score");
    const ii = await S.$$(".pm-extra .score"); await ii[0].fill(String(x)); await ii[1].fill(String(y));
    await S.click('[data-sh="save"]'); await S.waitForSelector(".sh-confirm"); await S.click('[data-sh="yes"]'); await S.waitForTimeout(400);
  };
  const Q = ms.pts;
  await enter(ms.a, Q, Q - 6);
  let st = await S.innerText("body");
  ok(/まだ送れていない点数が 1 試合/.test(st), "選手: 電波がないと『まだ送れていない点数が1試合』");
  ok(!(await S.$(".sh-confirm")), "選手: 確認の画面は閉じる(次の試合も入れられる)");
  ok(!((await srvG(ms.a)) || []).some((g) => g && g[0] === Q), "選手: 電波がないあいだはサーバーに届いていない");
  await enter(ms.b, Q - 3, Q);
  ok(/まだ送れていない点数が 2 試合/.test(await S.innerText("body")), "選手: 2試合目も残せる");
  ok((await S.$$(".sh-unsent")).length === 2, "選手: 送れていない試合に『未送信』の印");
  await S.evaluate(() => scrollTo(0, 0)); await shot(S, "share-wait.png");
  await S.evaluate((m) => document.querySelector(`.pm-mid[data-m="${m}"]`).closest(".pmatch").scrollIntoView({ block: "center" }), ms.a); await shot(S, "share-wait-mark.png");
  await S.reload(); await S.waitForSelector(".pmatch", { timeout: 8000 }).catch(() => {});
  st = await S.innerText("body");
  ok(/まだ送れていない点数が 2 試合/.test(st), "選手: 電波がないまま開き直しても、残した点数がある");
  ok(await S.evaluate((m) => (document.querySelector(`.pm-mid[data-m="${m}"]`) || {}).closest && document.querySelector(`.pm-mid[data-m="${m}"]`).closest(".pmatch").innerText, ms.a).then((x) => String(x).includes(String(Q))), "選手: 残した点数が画面に出ている");
  await on(S); await S.waitForTimeout(1200);
  st = await S.innerText("body");
  ok(!/まだ送れていない/.test(st), "選手: つながったら送れて、知らせが消える");
  ok(JSON.stringify(((await srvG(ms.a)) || [])[0]) === JSON.stringify([Q, Q - 6]) && JSON.stringify(((await srvG(ms.b)) || [])[0]) === JSON.stringify([Q - 3, Q]), "サーバー: 2試合とも届いた");
  ok(!(await S.evaluate(() => localStorage.getItem("nico-share-q"))), "選手: 送れたら端末の控えは消える");
  // 電波がないあいだに先生が同じ試合を直していた → 上書きしない
  await off(S);
  await enter(ms.a, Q, Q - 1);
  await S.evaluate(([r, m, Q]) => { const mm = window.__mockdb.events.flatMap((e) => (e.data.practice ? e.data.practice.rounds : [])).find((x) => x.id === r).matches.find((x) => x.id === m); mm.g = [[Q, 3]]; localStorage.setItem("__mockdb", JSON.stringify(window.__mockdb)); }, [ms.r, ms.a, Q]);
  await on(S); await S.waitForTimeout(1200);
  ok(/ほかの人が先に記録した試合/.test(await S.textContent("#toast").catch(() => "")), "選手: 先生が先に記録していたら上書きせず知らせる");
  ok(JSON.stringify(((await srvG(ms.a)) || [])[0]) === JSON.stringify([Q, 3]), "サーバー: 先生の点数のまま");
  // ふつうの記録はそのまま
  await enter(ms.b, Q, Q - 8);
  ok(JSON.stringify(((await srvG(ms.b)) || [])[0]) === JSON.stringify([Q, Q - 8]) && !/まだ送れていない/.test(await S.innerText("body")), "選手: 電波があるときはふつうに記録");
  ok(!errs.length, "画面のエラーなし " + errs.join(" / "));
  await br.close(); srv.close();
  console.log(ng ? `NG ${ng}` : "すべてOK");
  process.exit(ng ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
