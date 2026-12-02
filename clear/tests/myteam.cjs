// マーキング: 学校ごとにチェック(「西高 16人」の横)→ その学校の選手全員を対戦・成績で薄く塗る。マイ選手から入れた人の学校ははじめからチェック。
// 1 通し / 2 境目 / 3 操作の順番(入力中の名前・学校が消えない) / 4 共同開催で人ごとに別・同時に変えても消えない / 5 見た目
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const srv = http.createServer((q, r) => { const f = path.join(__dirname, "site", q.url.split("?")[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": f.endsWith(".js") ? "text/javascript" : "text/html; charset=utf-8" }); r.end(d); }); }).listen(8785);
const U = "http://localhost:8785/clear/cloud.html";
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const W = Number(process.argv[2] || 390);
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const P = await (await br.newContext({ viewport: { width: W, height: 844 } })).newPage(); const errs = []; P.on("pageerror", (e) => errs.push(e.message)); P.on("dialog", (d) => d.accept());
  const T = (ms = 300) => P.waitForTimeout(ms);
  const shot = (n) => (process.env.SHOTS ? P.screenshot({ path: `${process.env.SHOTS}/${W}_${n}.png` }) : null);
  const tab = (t, v) => P.evaluate(([t, v]) => { App.ui.tab = t; if (v) App.ui.pView = v; App.render(); scrollTo(0, 0); }, [t, v]);
  const flush = () => P.evaluate(async () => { const S = App.Store, id = App.ev().id; clearTimeout(S.timers.get(id)); await S.flush(id); });
  const mark = (s) => P.click(`.mark-box [data-action="mark-school"][data-s="${s}"]`);
  await P.goto(U); await P.evaluate(() => localStorage.clear()); await P.goto(U); await P.waitForSelector("#auth-form");
  await P.fill("input[name=email]", "t@example.com"); await P.fill("input[name=password]", "password1"); await P.click("button[type=submit]"); await P.waitForSelector(".make-grid");
  await P.evaluate(() => App.A.sample({ dataset: { type: "practice" } })); await T(1200); await tab("players");
  // ---- 1 通し ----
  ok(!(await P.$('[data-action="mine-toggle"]')) && !(await P.$("th.c-mine")), "選手1人ずつの『自分のチーム』の欄は無い");
  const schools = await P.$$eval('.mark-box [data-action="mark-school"]', (a) => a.map((x) => x.dataset.s));
  ok(schools.length >= 2 && (await P.textContent(".mark-box")).includes("マーキング"), `学校ごと(「西高 11人」の横)に『マーキング』のチェック(${schools.join("・")})`);
  const S0 = schools[0];
  await mark(S0); await T(200);
  const ids = await P.evaluate((s) => App.ev().players.filter((p) => p.school.trim() === s).map((p) => p.id), S0);
  ok(await P.evaluate((n) => App.mineSet(App.ev()).size === n && document.querySelector(`.mark-box [data-s]`).checked, ids.length), `${S0} にチェックすると、${S0} の${ids.length}人全員がマーキング`);
  ok((await P.$$(".is-mine-row")).length === ids.length, "一覧: その学校の人の行が薄く塗られる");
  await P.click('[data-action="plsort"][data-k="school"]'); await T(200);
  ok(await P.evaluate((s) => !!document.querySelector(`.school-head [data-action="mark-school"][data-s="${s}"]:checked`), S0), "学校順のときは、学校の見出しの横にもチェックがある(同じ状態)");
  await shot("一覧");
  await tab("rounds"); await P.click('[data-action="auto-pairs"]'); await T(150); await P.click('[data-action="first-round"]'); await T(500);
  const marks = () => P.evaluate((ids) => { const m = [...document.querySelectorAll("main .is-mine")]; const id = (n) => n.dataset.pid || n.dataset.id || (n.querySelector(".plink") || { dataset: {} }).dataset.id; return { names: m.filter((n) => n.matches(".plink,[data-pid]")).length, bad: m.filter((n) => !ids.includes(id(n))).length }; }, ids);
  let mk = await marks();
  ok(mk.names > 0 && mk.bad === 0, `対戦(回転ごと): その学校の選手だけ名前が塗られる(${mk.names}か所)`);
  await shot("対戦");
  await P.evaluate(() => { const e = App.ev(); e.practice.rounds[0].matches.forEach((m, i) => (m.g = [[15, 5], [15, 6 + (i % 5)]])); App.Store.save(e); App.render(); });
  for (const v of ["doubles", "sheet"]) {
    await tab("pstats", v); await T(200); mk = await marks();
    ok(mk.names > 0 && mk.bad === 0, `成績(${v === "sheet" ? "対戦結果" : "ダブルス"}): その学校の選手だけ塗られる(${mk.names}か所)`);
    await shot("成績_" + v);
  }
  // チェックしてすぐ(送る前に)読み込み直しても、消えない
  await tab("players"); await mark(schools[1]);
  await P.reload(); await P.waitForSelector(".make-grid, .hero"); await T(300);
  if (!(await P.evaluate(() => App.ev() && App.ui.view === "event"))) { await P.click(".event-open"); await T(300); }
  ok(await P.evaluate((s) => App.markedSchools(App.ev()).has(s[0]) && App.markedSchools(App.ev()).has(s[1]), schools), "チェックしてすぐ(0.1秒)読み込み直しても、チェックは消えない");
  await T(1200);
  ok(await P.evaluate((s) => { const D = JSON.parse(localStorage.getItem("__mockdb")); const r = D.events.find((x) => x.id === App.ev().id); return ((r.data.ms || {})["u-1"] || []).includes(s); }, schools[1]), "読み込み直したあと、サーバーにも送られる");
  // ---- 2 境目 ----
  await tab("players"); await mark(schools[1]); await T(150);
  ok(await P.evaluate((s) => !App.markedSchools(App.ev()).has(s), schools[1]), "チェックを外せる");
  await mark(S0); await T(150);
  ok((await P.$$("main .is-mine, main .is-mine-row")).length === 0, "だれもチェックしていないとき: どこも塗られない");
  await mark(S0); await T(150);
  await P.evaluate(() => { const e = App.ev(); e.players.push({ id: "nosch", name: "学校なし 一", school: "", level: 3, grade: 0, pref: "", block: "", single: false }); App.Store.save(e); App.render(); });
  ok(await P.evaluate(() => !App.mineSet(App.ev()).has("nosch")), "学校が空の人は、マーキングされない");
  await P.evaluate(() => { const e = App.ev(); const p = e.players.find((x) => x.id === "nosch"); p.school = App.ev().players[0].school + " "; App.Store.save(e); App.render(); });
  ok(await P.evaluate(() => App.mineSet(App.ev()).has("nosch") === App.markedSchools(App.ev()).has(App.ev().players[0].school.trim())), "学校名の前後の空白はちがう学校にしない");
  // ---- 3 操作の順番: 入力中の名前・学校が消えない ----
  await tab("players");
  await P.fill("#new-name", "入力中 たろう"); await P.fill('form[data-form="add-player"] input[name="school"]', "途中高");
  await mark(schools[1]); await T(150);
  const kept = async () => (await P.inputValue("#new-name")) === "入力中 たろう" && (await P.inputValue('form[data-form="add-player"] input[name="school"]')) === "途中高";
  ok(await kept(), "入力中に『マーキング』を押しても、名前・学校が消えない");
  const other = await P.evaluate(() => App.ev().players[5].id);
  await P.click(`.plist [data-action="set-level"][data-id="${other}"][data-lv="2"]`); await T(150);
  ok(await kept(), "入力中に一覧のランクを押しても、名前・学校が消えない");
  await P.click('form[data-form="add-player"] [data-action="new-level"][data-lv="4"]'); await T(150);
  ok(await kept(), "入力中に入れる欄のランクを押しても、名前・学校が消えない");
  await mark(schools[1]); await T(150); ok(await kept(), "もう一度押しても消えない");
  await P.click('form[data-form="add-player"] button[type=submit]'); await T(200);
  ok(await P.evaluate(() => App.ev().players.some((p) => p.name === "入力中 たろう" && p.school === "途中高" && p.level === 4)), "そのまま追加すると、名前・学校・ランクが入る");
  await P.click('[data-action="add-mode"][data-k="paste"]'); await P.fill("#paste-box", "貼り 一郎 貼高 3"); await T(200);
  await mark(schools[1]); await T(150);
  ok((await P.inputValue("#paste-box")).includes("貼り 一郎"), "貼り付けの途中に『マーキング』を押しても、貼った文が消えない");
  await P.fill("#paste-box", ""); await P.click('[data-action="add-mode"][data-k="one"]');
  // ---- マイ選手から入れた人の学校は、はじめからマーキング ----
  await P.click('[data-action="home"]'); await P.click('[data-action="roster-open"]'); await T(300);
  await P.evaluate(() => { const f = document.querySelector('form[data-form="rs-add"]'); const s = f.querySelector('input[name="school"]'); if (s) s.value = ""; });
  for (const nm of ["マイ 一", "マイ 二"]) { await P.waitForSelector("#rs-name"); await P.fill("#rs-name", nm); const sc = await P.$('form[data-form="rs-add"] input[name="school"]'); if (sc) await sc.fill("マイ高"); await P.click('form[data-form="rs-add"] button[type=submit]'); await T(300); }
  await P.click('[data-action="home"]'); await P.click(".event-open"); await T(300); await tab("players");
  await P.click('[data-action="rs-pick-open"]'); await T(300); await P.click('[data-action="rs-pick-all"]'); await T(200); await P.click('[data-action="rs-pick-go"]'); await T(300);
  ok(await P.evaluate(() => { const e = App.ev(), s = App.mineSet(e), r = e.players.filter((p) => p.rid); return r.length >= 2 && r.every((p) => s.has(p.id)); }), "マイ選手から入れた人の学校は、はじめからマーキング");
  ok(await P.evaluate(() => !!document.querySelector('.mark-box [data-s="マイ高"]:checked')), "一覧の学校のチェックにも入っている");
  // ---- 4 共同開催: 人ごとに別 / 同時に変えても消えない ----
  await P.evaluate((s) => { const e = App.ev(); e.ms = Object.assign({}, e.ms, { "u-other": [s] }); App.Store.save(e); App.render(); }, schools[2] || schools[1]); await flush();
  ok(await P.evaluate((s) => !App.markedSchools(App.ev()).has(s), schools[2] || schools[1]), "ほかの顧問・コーチのマーキングは、自分の画面では塗られない");
  const evId = await P.evaluate(() => App.ev().id); await flush();
  await P.evaluate(([id, s]) => { const D = JSON.parse(localStorage.getItem("__mockdb")); const r = D.events.find((x) => x.user_id === "u-1" && x.id === id); r.data.ms = Object.assign({}, r.data.ms, { "u-other": [s] }); r.rev = (r.rev || 0) + 1; localStorage.setItem("__mockdb", JSON.stringify(D)); Object.assign(window.__mockdb, D); }, [evId, S0]);
  const S2 = schools[2] || schools[1];
  if (await P.evaluate((s) => App.markedSchools(App.ev()).has(s), S2)) { await mark(S2); await flush(); }
  await P.evaluate(([id, s]) => { const D = JSON.parse(localStorage.getItem("__mockdb")); const r = D.events.find((x) => x.user_id === "u-1" && x.id === id); r.data.ms = Object.assign({}, r.data.ms, { "u-other": [s] }); r.rev = (r.rev || 0) + 1; localStorage.setItem("__mockdb", JSON.stringify(D)); Object.assign(window.__mockdb, D); }, [evId, S0]);
  await mark(S2); await flush();
  const srv1 = await P.evaluate((id) => JSON.parse(localStorage.getItem("__mockdb")).events.find((x) => x.user_id === "u-1" && x.id === id).data, evId);
  ok(srv1.ms["u-other"][0] === S0 && srv1.ms["u-1"].includes(S2), "同時に変えても: ほかの人のマーキングも自分のマーキングも両方残る");
  ok(!(await P.textContent("#toast")).includes("ほかの顧問・コーチが先に変えていた"), "マーキングだけなら『やり直して』は出ない");
  // ---- 5 見た目 ----
  await tab("players");
  const lay = await P.evaluate(() => ({ over: document.documentElement.scrollWidth > innerWidth + 1, wide: [...document.querySelectorAll(".table-wrap")].filter((w) => w.scrollWidth > w.clientWidth + 1).length, chk: [...document.querySelectorAll(".mine-chk")].every((c) => { const r = c.getBoundingClientRect(); return r.right <= innerWidth && r.height < 60; }) }));
  ok(!lay.over && !lay.wide && lay.chk, "見た目: はみ出さない・『マーキング』のボタンがつぶれない");
  await (await P.$(".mark-box")).scrollIntoViewIfNeeded(); await shot("マーキング");
  ok(errs.length === 0, "画面のエラーなし " + errs.join(" / "));
  console.log(ng ? `NG ${ng}件` : "全部OK"); await br.close(); srv.close();
})().catch((e) => { console.log("NG 例外 " + e.message); process.exit(1); });
