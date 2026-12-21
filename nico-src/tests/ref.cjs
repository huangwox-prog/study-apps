// 大会: 審判用紙のQR → 審判が点数を入れる(偽サーバー)
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const srv = http.createServer((q, r) => { const f = path.join(__dirname, "site", q.url.split("?")[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": f.endsWith(".js") ? "text/javascript" : "text/html; charset=utf-8" }); r.end(d); }); }).listen(8781);
const U = "http://localhost:8781/clear/cloud.html";
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript(() => { window.print = () => {}; try { sessionStorage.setItem("nico-splash", "1"); } catch (e) {} });
  const errs = [];
  const T = await ctx.newPage(); T.on("pageerror", (e) => errs.push(e.message));
  await T.goto(U); await T.waitForSelector("#auth-form");
  await T.fill("input[name=email]", "t@example.com"); await T.fill("input[name=password]", "password1"); await T.click("button[type=submit]");
  await T.waitForSelector(".make-grid");
  await T.click('[data-action="sample-taikai"]'); await T.waitForSelector('[data-action="tk-share"]');
  // 男子Sの決勝・3位決定戦の結果を消す。女子Dはリーグの1試合を消す
  const ids = await T.evaluate(() => {
    const E = Object.values(App.events());
    const s = E.find((x) => x.cat === "男子シングルス"), st = Core.bracketState(s);
    const fin = Core.bracketMatches(st).filter((n) => n.r === st.rounds.length || n.isThird);
    fin.forEach((n) => delete s.bracket.results[n.mid]); App.Store.save(s);
    const semi = Core.bracketMatches(Core.bracketState(s)).find((n) => n.r === st.rounds.length && !n.isThird);
    const lg = E.find((x) => x.mode === "league" && x.type !== "team" && x.taikai && !x.tkShell);
    let lk = null;
    if (lg) { const [a, b] = Core.roundRobin(lg.leagues[0].ids)[0].pairs[0]; lk = Core.keyOf(a, b); delete lg.results[lk]; App.Store.save(lg); }
    return { s: s.id, mid: semi.mid, lg: lg && lg.id, lk, team: (E.find((x) => x.type === "team" && !x.tkShell) || {}).id };
  });
  await T.click(`[data-action="open-event"][data-id="${ids.s}"]`).catch(async () => { await T.evaluate((id) => App.A["open-event"]({ dataset: { id } }), ids.s); });
  await T.evaluate((id) => { if (App.ev().id !== id) App.A["open-event"]({ dataset: { id } }); }, ids.s);
  await T.waitForTimeout(300);
  await T.evaluate((k) => App.A["print-scoresheet"]({ dataset: { k } }), "b:" + ids.mid);
  await T.waitForTimeout(600);
  ok(!(await T.evaluate(() => !!document.querySelector("#print-area .ss-qr"))), "主催者: 審判用紙にQRは付かない(しだ 12/21)");
  // 審判用のページそのものは残っている(前に印刷したQR用)。ここではコードを直接作って確かめる
  const pr = await T.evaluate(async () => { const sh = Object.values(App.events()).find((x) => x.tkShell); if (sh && !sh.refCode) { const { data } = await window.Cloud.client.rpc("ref_create", { p_shell: sh.id }); sh.refCode = data; App.Store.save(sh); } return { code: sh && sh.refCode }; });
  ok(/^Ref/.test(pr.code || ""), "審判コードを作れる " + pr.code);
  await T.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  const url = await T.evaluate(([id, k]) => App.tkRefUrl(App.events()[id], k), [ids.s, "b:" + ids.mid]);
  ok(/\?ref=Ref.+&e=.+&k=b%3A/.test(url), "QRのURL " + url.replace(/^.*\?/, "?"));
  // 2回目は同じコード
  await T.evaluate((k) => App.A["print-scoresheet"]({ dataset: { k } }), "b:" + ids.mid); await T.waitForTimeout(300);
  ok((await T.evaluate(() => Object.values(App.events()).find((x) => x.tkShell).refCode)) === pr.code, "2回目の印刷も同じコード");
  // 団体戦: 相手が決まっている対戦の中身を消して、1試合目のQRを作る
  const tm = ids.team && (await T.evaluate((id) => {
    const e = App.events()[id];
    let a, b, k;
    if (e.mode === "tournament") { const n = Core.bracketMatches(Core.bracketState(e)).find((x) => x.a && x.b && x.a !== "?" && x.b !== "?" && x.r === 1); if (!n) return null; a = n.a; b = n.b; k = "b:" + n.mid; delete e.bracket.results[n.mid]; }
    else { const [x, y] = Core.roundRobin(e.leagues[0].ids)[0].pairs[0]; a = x; b = y; k = "l:" + Core.keyOf(a, b); delete e.results[Core.keyOf(a, b)]; }
    if (e.tie) delete e.tie[Core.keyOf(a, b)];
    const em = Core.entryMap(e), mem = (t) => e.players.filter((p) => "T_" + (p.school || "").trim() === t).map((p) => p.name);
    const P = [mem(a).slice(0, 2), mem(b).slice(0, 2)];
    Core.tieSetPlayers(e, a, b, 0, 0, P[0]); Core.tieSetPlayers(e, a, b, 0, 1, P[1]);
    App.Store.save(e);
    App.A["open-event"]({ dataset: { id } });
    return { a, b, k, P, mode: e.mode, tk: Core.keyOf(a, b), html: App.scoreSheetHTML(e, k) };
  }, ids.team));
  if (ids.team) ok(tm && !/ss-qr/.test(tm.html), "主催者: 団体戦の審判用紙にもQRは付かない");
  const tu = tm && (await T.evaluate(([id, k]) => App.tkRefUrl(App.events()[id], k), [ids.team, tm.k + "#0"]));
  await T.waitForTimeout(1500); // 保存を待つ
  // 審判(ログインなし・別のブラウザ)
  const rctx = await br.newContext({ viewport: { width: 390, height: 844 } });
  await rctx.addInitScript((db) => { if (!localStorage.getItem("__x")) { localStorage.setItem("__mockdb", db); localStorage.removeItem("__mocksess"); localStorage.setItem("__x", "1"); } }, await T.evaluate(() => localStorage.getItem("__mockdb")));
  const R = await rctx.newPage(); R.on("pageerror", (e) => errs.push(e.message));
  await R.goto(url.replace(/^https?:\/\/[^/]+/, "http://localhost:8781")); await R.waitForSelector(".rf-wrap .rf-vs", { timeout: 8000 }).catch(() => {});
  const h = await R.evaluate(() => document.querySelector(".rf-wrap") && document.querySelector(".rf-wrap").innerText);
  ok(/決勝/.test(h || "") && /対/.test(h || "") && !(await R.$("#auth-form")), "審判: ログインなしで試合のページ " + (h || "").replace(/\s+/g, " ").slice(0, 90));
  ok(await R.$eval('[data-r="next"]', (b) => b.disabled), "審判: 点数なしでは進めない");
  await R.fill("#rf-0-0", "15"); await R.fill("#rf-0-1", "25"); await R.waitForTimeout(100);
  ok(/21点より多く|にはなりません/.test(await R.textContent(".rf-wrap")) && (await R.$eval('[data-r="next"]', (b) => b.disabled)), "審判: ありえない点数は止める");
  await R.fill("#rf-0-1", "10"); await R.fill("#rf-1-0", "15"); await R.fill("#rf-1-1", "12"); await R.waitForTimeout(100);
  await R.click('[data-r="next"]'); await R.waitForTimeout(100);
  ok(/の勝ちで送ります/.test(await R.textContent(".rf-wrap")), "審判: 確かめる画面で勝ちを出す");
  await R.click('[data-r="send"]'); await R.waitForTimeout(500);
  ok(/送りました。.+の勝ちです/.test(await R.textContent(".rf-wrap")), "審判: 送れた");
  ok(/この画面は閉じてかまいません/.test(await R.textContent(".rf-wrap")) && (await R.$$(".rf-wrap a[href]")).length >= 2 && !(await R.$eval(".rf-top a", (a) => a.getAttribute("href"))).includes("ref="), "審判: 送ったあとに終わりの案内と「はじめの画面へ」(ref= を外したアドレス)");
  const sv = await R.evaluate(([id, mid]) => window.__mockdb.events.find((r) => r.id === id).data.bracket.results[mid], [ids.s, ids.mid]);
  ok(sv && JSON.stringify(sv.g) === "[[15,10],[15,12]]" && sv.a && sv.b, "サーバー: 決勝の点数が入った " + JSON.stringify(sv));
  // 同じ試合をもう一度(古い点数のまま)送ると conflict
  const R2 = await rctx.newPage(); R2.on("pageerror", (e) => errs.push(e.message));
  await R2.goto(url.replace(/^https?:\/\/[^/]+/, "http://localhost:8781")); await R2.waitForSelector(".rf-vs");
  ok((await R2.inputValue("#rf-0-0")) === "15", "審判: 開き直すと今の点数が入っている");
  // 団体戦・ほかの大会の種目は使えない
  if (tm) {
    ok(/%23/.test(tu || ""), "団体戦のQRのURL " + (tu || "").replace(/^.*\?/, "?"));
    await R2.goto(tu.replace(/^https?:\/\/[^/]+/, "http://localhost:8781")); await R2.waitForSelector(".rf-vs", { timeout: 8000 }).catch(() => {});
    const th = await R2.evaluate(() => document.querySelector(".rf-wrap").innerText);
    ok(th.includes(tm.P[0].join("・")) && th.includes(tm.P[1].join("・")) && /ダブルス/.test(th), "審判: 団体戦の試合(オーダーの選手)が出る " + th.replace(/\s+/g, " ").slice(0, 120));
    await R2.fill("#rf-0-0", "15"); await R2.fill("#rf-0-1", "10"); await R2.fill("#rf-1-0", "15"); await R2.fill("#rf-1-1", "12"); await R2.waitForTimeout(80);
    await R2.click('[data-r="next"]'); await R2.click('[data-r="send"]'); await R2.waitForTimeout(500);
    ok(/送りました。.+の勝ちです/.test(await R2.textContent(".rf-wrap")), "審判: 団体戦の試合を送れた " + (await R2.textContent(".rf-wrap")).slice(0, 300));
    const td = await R2.evaluate(([id, tk, k]) => { const d = window.__mockdb.events.find((r) => r.id === id).data; return { sub: d.tie[tk].subs[0], res: k.startsWith("b:") ? d.bracket.results[k.slice(2)] : d.results[tk] }; }, [ids.team, tm.tk, tm.k]);
    const fl = tm.k.startsWith("l:") ? false : !(tm.a < tm.b);
    ok(JSON.stringify(td.sub.g) === (fl ? "[[10,15],[12,15]]" : "[[15,10],[15,12]]") && td.sub.pa[0] === (fl ? tm.P[1][0] : tm.P[0][0]), "サーバー: 団体戦の試合の点数が入り、選手はそのまま " + JSON.stringify(td.sub));
    ok(td.res && JSON.stringify(td.res.g[0]) === "[2,0]" && JSON.stringify(td.res.g[1]) === "[null,null]", "サーバー: 対戦の結果も 1−0 にそろう " + JSON.stringify(td.res));
    // 主催者の画面でも、その対戦が 1−0 になる
    await T.evaluate(() => App.Store.pull && App.Store.pull()); await T.waitForTimeout(300);
  }
  await R2.goto(url.replace(/^https?:\/\/[^/]+/, "http://localhost:8781").replace(/ref=[^&]+/, "ref=Refxxxxxxxxx")); await R2.waitForTimeout(600);
  ok(/このQRは使えません/.test(await R2.textContent(".rf-wrap")), "審判: ちがうコードは使えない");
  // リーグ
  if (ids.lg) {
    const lu = url.replace(/^https?:\/\/[^/]+/, "http://localhost:8781").replace(/e=[^&]+/, "e=" + ids.lg).replace(/k=[^&]+/, "k=" + encodeURIComponent("l:" + ids.lk));
    await R2.goto(lu); await R2.waitForSelector(".rf-vs");
    await R2.fill("#rf-0-0", "13"); await R2.fill("#rf-0-1", "15"); await R2.waitForTimeout(80);
    await R2.click('[data-r="next"]'); await R2.click('[data-r="send"]'); await R2.waitForTimeout(500);
    const lr = await R2.evaluate(([id, k]) => window.__mockdb.events.find((r) => r.id === id).data.results[k], [ids.lg, ids.lk]);
    ok(lr && JSON.stringify(lr.g[0]) === "[13,15]", "リーグ: 点数が入った " + JSON.stringify(lr));
  }
  // 主催者: 審判用QRを作り直すと、前のQRは使えない
  await T.evaluate(() => { const sh = Object.values(App.events()).find((x) => x.tkShell); Object.assign(App.ui, { view: "taikai", taikaiId: sh.taikai.id }); App.render(); });
  await T.waitForTimeout(200);
  ok(!(await T.$('[data-action="ref-ask"]')), "主催者: 大会の画面に「審判用QRを作り直す」は出ない(用紙にQRを付けなくなったため)");
  await T.evaluate(() => App.A["ref-new"]()); await T.waitForTimeout(500);
  const nc = await T.evaluate(() => Object.values(App.events()).find((x) => x.tkShell).refCode);
  ok(nc && nc !== pr.code, "主催者: 審判用QRを作り直した " + nc);
  const O = await ctx.newPage(); O.on("pageerror", (e) => errs.push(e.message));
  await O.goto(url.replace(/^https?:\/\/[^/]+/, "http://localhost:8781")); await O.waitForTimeout(800);
  ok(/このQRは使えません/.test(await O.textContent(".rf-wrap")), "前の用紙のQRは使えない");
  await R.screenshot({ path: "/tmp/ref-done.png" });
  ok(!errs.length, "エラーなし " + errs.join(" / "));
  await br.close(); srv.close(); console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
})();
