// Web申込(主催者・申し込む先生) と 団体戦のオーダー(封筒方式)を、偽サーバーで通す
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const srv = http.createServer((q, r) => { const f = path.join(__dirname, "site", q.url.split("?")[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": f.endsWith(".js") ? "text/javascript" : "text/html; charset=utf-8" }); r.end(d); }); }).listen(8785);
const U = "http://localhost:8785/clear/cloud.html";
const W = Number(process.argv[2]) || 390;
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const ctx = await br.newContext({ viewport: { width: W, height: 860 } });
  await ctx.addInitScript(() => { window.print = () => { window.__printed = (window.__printed || 0) + 1; }; try { sessionStorage.setItem("nico-splash", "1"); } catch (e) {} });
  const errs = [];
  const T = await ctx.newPage(); T.on("pageerror", (e) => errs.push("主催: " + e.message));
  const login = async () => { await T.goto(U); await T.waitForSelector("#auth-form, .make-grid"); if (await T.$("#auth-form")) { await T.fill("input[name=email]", "t@example.com"); await T.fill("input[name=password]", "password1"); await T.click("button[type=submit]"); } await T.waitForSelector(".make-grid"); };
  await T.goto(U); await T.evaluate(() => localStorage.clear()); await login();
  await T.click('[data-action="sample-taikai"]'); await T.waitForSelector('[data-action="tk-share"]'); await T.waitForTimeout(1500);
  // ---- Web申込 ----
  ok(await T.$(".tk-entry"), "主催: 大会の画面に「Web申込」");
  await T.click('form[data-form="entry-make"] button[type=submit]'); await T.waitForSelector(".tk-entry .en-url", { timeout: 5000 }).catch(() => {});
  const url = await T.evaluate(() => (document.querySelector(".tk-entry code") || {}).textContent || "");
  ok(/\?entry=/.test(url) && (await T.$(".tk-entry .en-qr svg")), "主催: 申込のURLとQRができた " + url.replace(/^.*\?/, "?"));
  const A = await ctx.newPage(); A.on("pageerror", (e) => errs.push("申込: " + e.message));
  await A.goto(url.replace(/^https?:\/\/[^/]+/, "http://localhost:8785")); await A.waitForSelector(".en-wrap .en-kid", { timeout: 8000 }).catch(() => {});
  const kids = await A.$$eval(".en-kid > b", (x) => x.map((y) => y.textContent));
  ok(kids.join("/") === "男子シングルス/女子ダブルス/男子団体" && !(await A.$("#auth-form")), "申込: ログインなしで種目が出る " + kids.join("/"));
  await A.click('[data-e="next"]'); await A.waitForTimeout(100);
  ok(/学校名・チーム名を入れてください/.test(await A.textContent(".en-wrap")), "申込: 空では進めない");
  await A.fill("#en-school", "白鳥台中学校"); await A.fill("#en-person", "山田 太郎"); await A.fill("#en-email", "yamada@example.jp");
  const ids = await A.evaluate(() => [...document.querySelectorAll(".en-kid")].map((k) => k.querySelector("[data-e=add]").dataset.k));
  await A.fill(`#en-${ids[0]}-0-0`, "青木 一郎"); await A.click(`[data-e="add"][data-k="${ids[0]}"]`); await A.fill(`#en-${ids[0]}-1-0`, "伊藤 二郎");
  await A.fill(`#en-${ids[1]}-0-0`, "上田 花子");
  await A.click('[data-e="next"]'); await A.waitForTimeout(100);
  ok(/2人とも入れてください/.test(await A.textContent(".en-wrap")), "申込: ダブルスの1人だけは止める");
  await A.fill(`#en-${ids[1]}-0-1`, "江口 春子");
  // 団体戦は、その形で試合ができる人数がいないと送れない(2026-12-20 プロ目線)
  await A.fill(`#en-${ids[2]}-0-0`, "団体 一人");
  await A.click('[data-e="next"]'); await A.waitForTimeout(100);
  ok(/男子団体\(.+\)は、\d人以上入れてください/.test(await A.textContent(".en-wrap")), "申込: 団体戦に1人だけでは送れない");
  await A.fill(`#en-${ids[2]}-0-0`, "");
  // 学年とランク(なくてもよい)
  await A.selectOption(`#en-${ids[0]}-0-0-g`, "中2"); await A.selectOption(`#en-${ids[0]}-0-0-l`, "4");
  await A.click('[data-e="next"]'); await A.waitForTimeout(100);
  const conf = await A.textContent(".en-wrap");
  ok(/この内容で送ります/.test(conf) && /男子シングルス\(2人\)/.test(conf) && /上田 花子・江口 春子/.test(conf), "申込: 確かめる画面");
  await A.click('[data-e="send"]'); await A.waitForTimeout(400);
  ok(/申込を受け付けました/.test(await A.textContent(".en-wrap")), "申込: 送れた");
  await A.screenshot({ path: `/tmp/entry-${W}.png` });
  await A.reload(); await A.waitForSelector(".en-kid"); ok((await A.inputValue("#en-school")) === "白鳥台中学校", "申込: 開き直しても入れた内容が残る");
  // 主催: 届いた申込を名簿に入れる
  await T.reload(); await T.waitForSelector(".make-grid, .tk-entry"); await T.evaluate(() => { const sh = Object.values(App.events()).find((x) => x.tkShell); Object.assign(App.ui, { view: "taikai", taikaiId: sh.taikai.id }); App.render(); });
  await T.waitForSelector(".en-list li", { timeout: 5000 }).catch(() => {});
  const li = await T.textContent(".en-list li").catch(() => "");
  ok(/白鳥台中学校/.test(li) && /男子シングルス 2人/.test(li) && /女子ダブルス 1組/.test(li), "主催: 届いた申込 " + li.replace(/\s+/g, " ").slice(0, 80));
  await T.click('[data-action="entry-import"]'); await T.waitForTimeout(300);
  ok((await T.evaluate(() => App.ui.tkBulk)).split("\n").length === 5, "主催: 「名簿をExcelから一度に入れる」に4行入った");
  ok(/青木 一郎\t白鳥台中学校\t男子シングルス\t\t中2\t4/.test(await T.evaluate(() => App.ui.tkBulk)), "主催: 学年とランクも入る");
  ok(W < 700 || (await T.evaluate(() => App.ui.tkSecOf[App.ui.taikaiId])) === "bulk", "主催: 広い画面は「名簿の一括入力」の欄に移る");
  await T.click('[data-action="tk-bulk-go"]'); await T.waitForTimeout(600);
  const got = await T.evaluate(() => { const E = Object.values(App.events()); const s = E.find((x) => x.cat === "男子シングルス"), d = E.find((x) => x.cat === "女子ダブルス" && !x.stage && !x.fromLeague); return { s: s.players.filter((p) => p.school === "白鳥台中学校").map((p) => p.name), d: d.pairs.filter((q) => { const pm = Core.playerMap(d); return pm[q.a] && pm[q.a].school === "白鳥台中学校"; }).length }; });
  ok(got.s.join("/") === "青木 一郎/伊藤 二郎" && got.d === 1, "主催: 名簿に入った " + JSON.stringify(got));
  await T.waitForTimeout(400);
  ok(/名簿に入れました/.test(await T.textContent(".en-list li")), "主催: 「名簿に入れました」の印");
  // ---- 団体戦のオーダー ----
  const tm = await T.evaluate(() => {
    const e = Object.values(App.events()).find((x) => x.type === "team");
    const st = Core.bracketState(e), fin = Core.bracketMatches(st).find((n) => n.label === "決勝");
    const key = Core.keyOf(fin.a, fin.b); delete e.bracket.results[fin.mid]; if (e.tie) delete e.tie[key]; App.Store.save(e);
    App.A["open-event"]({ dataset: { id: e.id } }); App.ui.tab = "players"; App.render();
    return { id: e.id, a: fin.a, b: fin.b, key };
  });
  await T.waitForTimeout(1500);
  await T.click('[data-action="order-make"]'); await T.waitForSelector(".or-list li code", { timeout: 5000 }).catch(() => {});
  const urls = await T.evaluate((t) => { const m = {}; document.querySelectorAll(".or-list li").forEach((li) => { const c = li.querySelector("code"); if (c) m[li.querySelector("b").textContent] = c.textContent; }); return m; }, tm);
  ok(Object.keys(urls).length >= 2, "主催: チームごとの監督用コード " + Object.keys(urls).length + "チーム");
  await T.click('[data-action="order-print"]'); await T.waitForTimeout(200);
  ok((await T.$$("#print-area .or-card svg")).length === Object.keys(urls).length, "主催: 監督用コードを印刷(QRつき)");
  await T.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  const nameA = tm.a.slice(2), nameB = tm.b.slice(2);
  const coach = async (name) => { const P = await ctx.newPage(); P.on("pageerror", (e) => errs.push("監督: " + e.message)); await P.goto(urls[name].replace(/^https?:\/\/[^/]+/, "http://localhost:8785")); await P.waitForSelector(".od-wrap h1", { timeout: 8000 }).catch(() => {}); return P; };
  const PA = await coach(nameA);
  ok((await PA.textContent(".od-wrap h1")) === nameA && /決勝/.test(await PA.textContent(".od-wrap")), "監督A: 自分のチームと決勝の対戦が出る");
  const pickAll = async (P) => {
    await P.click('[data-o="open"]'); await P.waitForTimeout(100);
    ok(await P.$eval('[data-o="send"]', (b) => b.disabled), "監督: 選ぶまでは出せない");
    const sels = await P.$$('select[data-o="pick"]');
    const mem = await sels[0].$$eval("option", (o) => o.map((x) => x.value).filter(Boolean));
    // 1複2単: 複(2人)→単1→単2 に、ちがう人を入れる
    for (let i = 0; i < sels.length; i++) { await (await P.$$('select[data-o="pick"]'))[i].selectOption(mem[i % mem.length]); await P.waitForTimeout(40); }
    return mem;
  };
  await pickAll(PA);
  await PA.click('[data-o="send"]'); await PA.waitForTimeout(400);
  ok(/出しました/.test(await PA.textContent(".od-wrap")) && /相手はまだ/.test(await PA.textContent(".od-wrap")), "監督A: 出した(相手はまだ)");
  const PB = await coach(nameB);
  ok(/まだ出していません/.test(await PB.textContent(".od-wrap")) && !(await PB.$(".od-tbl")), "監督B: Aのオーダーは見えない");
  await pickAll(PB);
  await PB.click('[data-o="send"]'); await PB.waitForTimeout(400);
  ok(/両方のオーダーがそろいました/.test(await PB.textContent(".od-wrap")) && (await PB.$$(".od-tbl tbody tr")).length === 3, "監督B: 出すと両方そろって見える");
  await PB.screenshot({ path: `/tmp/order-${W}.png` });
  await PA.reload(); await PA.waitForSelector(".od-wrap h1"); // 偽サーバーはページごとなので開き直す(本物は「新しくする」で読める)
  ok(/両方のオーダーがそろいました/.test(await PA.textContent(".od-wrap")), "監督A: 読み直すと両方見える");
  // 主催: 試合のオーダーに入っている
  await T.reload(); await T.waitForSelector(".make-grid, .card"); await T.waitForTimeout(400);
  const tie = await T.evaluate((t) => { const e = App.events()[t.id]; return Core.tieOf(e, t.a, t.b).map((s) => [s.pa.join("・"), s.pb.join("・")]); }, tm);
  ok(tie.length === 3 && tie.every((x) => x[0] && x[1]), "主催: 試合のオーダーに自動で入った " + JSON.stringify(tie));
  ok(!errs.length, "エラーなし " + errs.join(" / "));
  await br.close(); srv.close(); console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
})();
