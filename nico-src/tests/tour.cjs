// はじめての人の「1分で体験」: 光っている所を順に押して、最後まで進める / ほかの場所は押せない / あとで
const BR = process.env.BROWSER === "webkit" ? "webkit" : "chromium";
const PW = require(BR === "webkit" ? "/tmp/wk/node_modules/playwright" : process.env.PLAYWRIGHT || "playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const srv = http.createServer((q, r) => { const f = path.join(__dirname, "site", q.url.split("?")[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": f.endsWith(".js") ? "text/javascript" : "text/html" }); r.end(d); }); }).listen(8788);
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = BR === "webkit" ? await PW.webkit.launch() : await PW.chromium.launch({ executablePath: process.env.CHROME, args: ["--no-sandbox"] });
  for (const [W, H] of [[820, 1180], [390, 844], [1280, 860]]) {
    const ctx = await br.newContext({ viewport: { width: W, height: H }, hasTouch: W < 900 && BR === "webkit" });
    const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
    await p.goto("http://localhost:8788/clear/plain.html?tour=1"); await p.waitForTimeout(3000);
    // 開いたらすぐ自動で始まる
    await p.waitForSelector("#tour .tour-bubble", { timeout: 4000 }).catch(() => {});
    ok(await p.isVisible("#tour.is-modal .tour-bubble"), `${W}: はじめの画面で「ようこそ」が自動で出る`);
    // ほかの場所は押せない
    await p.mouse.click(10, H - 10); await p.waitForTimeout(150);
    ok(await p.isVisible("#tour"), `${W}: まわりを押しても進まない・閉じない`);
    const tap = async (sel) => { const el = await p.$(sel); await el.scrollIntoViewIfNeeded(); await el.click(); };
    const step = () => p.evaluate(() => (document.querySelector(".tour-title") || {}).textContent || "");
    const wait = async (t) => { for (let i = 0; i < 40; i++) { if ((await step()).includes(t)) return true; await p.waitForTimeout(100); } return false; };
    await tap('[data-tour="tour-go"]');
    ok(await wait("強さ"), `${W}: 「はじめる」で見本が開いて、ランクの手順`);
    ok(await p.evaluate(() => App.ui.view === "event" && App.ev().players.length === 32), `${W}: 見本の32人`);
    // 光っていないボタン(タブ)は押せない
    await p.evaluate(() => document.querySelector('[data-action="tab"][data-tab="pstats"]').scrollIntoView());
    await p.click('[data-action="tab"][data-tab="pstats"]', { force: true }).catch(() => {}); await p.waitForTimeout(150);
    ok(await p.evaluate(() => App.ui.tab !== "pstats"), `${W}: 光っていないボタンは押せない`);
    let ring; for (let k = 0; k < 20; k++) { await p.waitForTimeout(150); ring = await p.evaluate(() => { const r = document.querySelector(".tour-ring").getBoundingClientRect(), t = document.querySelector('main [data-action="set-level"]').closest(".lvpick").getBoundingClientRect(); return Math.abs(r.left + 6 - t.left) < 3 && Math.abs(r.top + 6 - t.top) < 3 ? true : JSON.stringify([r.left, r.top, t.left, t.top]); }); if (ring === true) break; }
    ok(ring === true, `${W}: ${ring} 光る枠が、押す場所(ランクのボタン)に重なる`);
    await tap('main [data-action="set-level"][data-lv="4"]');
    ok(await wait("対戦を開きます"), `${W}: ランクを押すと、次へ`);
    await tap('[data-action="tab"][data-tab="rounds"]');
    ok(await wait("シングルス"), `${W}: 対戦を開くと、次へ`);
    await tap('[data-action="all-single"]');
    ok(await wait("対戦を作ります"), `${W}: 全員シングルスで、次へ`);
    await tap('[data-action="first-round"]');
    ok(await wait("対戦ができました"), `${W}: 回転を作ると、次へ`);
    ok(await p.evaluate(() => App.ev().practice.rounds.length === 1), `${W}: 1回転目ができている`);
    await tap('[data-tour="tour-next"]');
    ok(await wait("点数を入れてみましょう"), `${W}: 「次へ」で点数の手順`);
    await tap(`#pm-${await p.evaluate(() => App.ev().practice.rounds[0].matches[0].id)} .pm-mid`);
    ok(await wait("点数を入れます"), `${W}: 点数を開くと、次へ`);
    // 自分で入れる(1ゲーム目だけ)→ まだ進まない → 「かわりに入れる」で勝ちが決まる
    const m = await p.evaluate(() => App.ev().practice.rounds[0].matches[0].id);
    await p.fill(`#ps-${m}-0-0`, "15"); await p.fill(`#ps-${m}-0-1`, "10"); await p.waitForTimeout(300);
    ok((await step()).includes("点数を入れます"), `${W}: 1ゲームだけでは、まだ進まない`);
    await tap('[data-tour="tour-fill"]');
    ok(await wait("成績を見ます"), `${W}: 2ゲーム入ると、次へ`);
    await tap('[data-action="tab"][data-tab="pstats"]');
    ok(await wait("終わりです"), `${W}: 成績を開くと、おわりの画面`);
    await tap('[data-tour="tour-mine"]'); await p.waitForTimeout(300);
    ok(!(await p.$("#tour")) && (await p.isVisible('form[data-form="create"]')), `${W}: 「自分の練習試合を作る」で、作る画面へ`);
    ok(await p.evaluate(() => localStorage.getItem("nico-tour-done") === "1"), `${W}: 終わったことを覚える`);
    await p.evaluate(() => { App.ui.view = "home"; App.render(); }); await p.waitForTimeout(600);
    ok(!(await p.$("#tour")), `${W}: 終わったら、もう自動では出ない`);
    // 「あとで」: やめられて、次に開くとまた出る
    await p.evaluate(() => { localStorage.removeItem("nico-tour-done"); App.tourStart(); }); await p.waitForTimeout(200);
    await tap('[data-tour="tour-go"]'); await wait("強さ");
    await tap('[data-tour="tour-later"]'); await p.waitForTimeout(200);
    ok(!(await p.$("#tour")), `${W}: 「あとで」でやめられる`);
    ok(await p.evaluate(() => !localStorage.getItem("nico-tour-done")), `${W}: 「あとで」は覚えない(次に開くとまた出る)`);
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${W}: 横にはみ出さない`);
    ok(!errs.length, `${W}: エラーなし ${errs.join(" / ")}`);
    await ctx.close();
  }
  // ログインの画面(本番)でも開いてすぐ出て、「はじめる」でログインせずに中へ入って見本が開く
  for (const W of [390, 820]) {
    const ctx = await br.newContext({ viewport: { width: W, height: 900 } }); const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
    await p.goto("http://localhost:8788/clear/cloud.html?tour=1");
    await p.waitForSelector("#tour .tour-bubble", { timeout: 6000 }).catch(() => {});
    ok(await p.isVisible("#tour.is-modal") && (await p.$("#auth-form")), `ログインの画面 ${W}: 開いてすぐ「ようこそ」(ログインの画面の上)`);
    await p.click('[data-tour="tour-go"]');
    let t = ""; for (let i = 0; i < 40 && !t.includes("強さ"); i++) { await p.waitForTimeout(150); t = await p.evaluate(() => (document.querySelector(".tour-title") || {}).textContent || ""); }
    ok(t.includes("強さ") && !(await p.$("#auth-form")) && (await p.evaluate(() => App.ev() && App.ev().players.length === 32)), `ログインの画面 ${W}: 「はじめる」で、ログインせずに中に入って見本が開く`);
    ok(await p.evaluate(() => localStorage.getItem("clear-guest") === "1"), `ログインの画面 ${W}: 「ログインせずに使う」と同じ扱い`);
    ok(!errs.length, `ログインの画面 ${W}: エラーなし ${errs.join(" / ")}`);
    // 選手用コードのページなどでは出さない
    const p2 = await ctx.newPage(); await p2.evaluate(() => {}).catch(() => {});
    await p2.goto("http://localhost:8788/clear/cloud.html?ref=ABCDEFGHJKLM&e=x&k=l:a__b"); await p2.waitForTimeout(4000);
    ok(!(await p2.$("#tour")), `審判のページ ${W}: 体験は出さない`);
    await ctx.close();
  }
  await br.close(); srv.close();
  console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
})();
