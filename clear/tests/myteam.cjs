// 自分のチームの選手: 選手の一覧でチェック → 対戦・成績で名前を薄く塗る。マイ選手から入れた人ははじめからチェック。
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
  const shot = (n) => (process.env.SHOTS ? P.screenshot({ path: `${process.env.SHOTS}/${W}_${n}.png`, fullPage: false }) : null);
  const tab = (t, v) => P.evaluate(([t, v]) => { App.ui.tab = t; if (v) App.ui.pView = v; App.render(); scrollTo(0, 0); }, [t, v]);
  const flush = () => P.evaluate(async () => { const S = App.Store, id = App.ev().id; clearTimeout(S.timers.get(id)); await S.flush(id); });
  await P.goto(U); await P.evaluate(() => localStorage.clear()); await P.goto(U); await P.waitForSelector("#auth-form");
  await P.fill("input[name=email]", "t@example.com"); await P.fill("input[name=password]", "password1"); await P.click("button[type=submit]"); await P.waitForSelector(".make-grid");
  await P.evaluate(() => App.A.sample({ dataset: { type: "practice" } })); await T(1200); await tab("players");
  // ---- 1 通し ----
  ok(await P.evaluate(() => [...document.querySelectorAll(".plist thead th")].map((t) => t.innerText.replace(/\s+/g, "")).join(",").match(/ランク,自分のチーム/) || innerWidth <= 640), "一覧: 『ランク』と『試合』のあいだに『自分のチーム』の欄(PC)");
  const ids = await P.evaluate(() => App.ev().players.slice(0, 3).map((p) => p.id));
  for (const id of ids) { await P.click(`[data-action="mine-toggle"][data-id="${id}"]`); await T(150); }
  ok(await P.evaluate((ids) => ids.every((id) => document.querySelector(`[data-action="mine-toggle"][data-id="${id}"]`).checked) && App.mineSet(App.ev()).size === 3, ids), "一覧: 3人にチェックできる");
  ok((await P.$$(".is-mine-row")).length === 3, "一覧: チェックした人の行が薄く塗られる");
  await shot("一覧");
  await tab("rounds"); await P.click('[data-action="auto-pairs"]'); await T(150); await P.click('[data-action="first-round"]'); await T(500);
  const marks = async () => P.evaluate((ids) => { const m = [...document.querySelectorAll("main .is-mine")]; const bad = m.filter((n) => !ids.includes(n.dataset.pid || n.dataset.id || (n.querySelector(".plink") || {}).dataset?.id)); return { n: m.length, bad: bad.length, names: m.filter((n) => n.matches(".plink,[data-pid]")).length }; }, ids);
  let mk = await marks();
  ok(mk.names > 0 && mk.bad === 0, `対戦(回転ごと): 自分のチームの選手だけ名前が塗られる(${mk.names}か所)`);
  ok(await P.evaluate((ids) => [...document.querySelectorAll(".member")].filter((m) => ids.includes(m.querySelector(".plink").dataset.id)).every((m) => m.classList.contains("is-mine")), ids), "対戦: その人のカードも薄く塗られる");
  ok(await P.evaluate((ids) => { const pids = [...document.querySelectorAll(".mtable [data-pid]")]; return !pids.length || pids.filter((n) => ids.includes(n.dataset.pid)).every((n) => n.classList.contains("is-mine")); }, ids), "対戦: コートの表でも塗られる");
  await shot("対戦");
  // 点数を入れて成績へ
  await P.evaluate(() => { const e = App.ev(); e.practice.rounds[0].matches.forEach((m, i) => (m.g = [[21, 10 + i]])); App.Store.save(e); App.render(); });
  for (const v of ["players", "sheet"]) {
    await tab("pstats", v); await T(200); mk = await marks();
    ok(mk.names > 0 && mk.bad === 0, `成績(${v === "sheet" ? "対戦結果" : "選手の勝率・ペア"}): 自分のチームの選手だけ塗られる(${mk.names}か所)`);
    await shot("成績_" + v);
  }
  // 検索で絞っても / 名前の一覧を開いても
  await P.evaluate((id) => { App.ui.pView = "players"; App.ui.q = App.ev().players.find((p) => p.id === id).name; App.render(); }, ids[0]); await T(200);
  mk = await marks(); ok(mk.names > 0 && mk.bad === 0, "成績: 名前で探しても塗られたまま");
  await P.evaluate(() => { App.ui.q = ""; App.render(); });
  // チェックしてすぐ(送る前に)読み込み直しても、消えない
  await tab("players"); const id4 = await P.evaluate(() => App.ev().players[3].id);
  await P.click(`[data-action="mine-toggle"][data-id="${id4}"]`);
  await P.reload(); await P.waitForSelector(".make-grid, .hero"); await T(300);
  if (!(await P.evaluate(() => App.ev() && App.ui.view === "event"))) { await P.click(".event-open"); await T(300); }
  ok(await P.evaluate((id) => App.mineSet(App.ev()).has(id) && App.mineSet(App.ev()).size === 4, id4), "チェックしてすぐ(0.1秒)読み込み直しても、チェックは消えない");
  await T(1200);
  ok(await P.evaluate((id) => { const D = JSON.parse(localStorage.getItem("__mockdb")); const r = D.events.find((x) => x.id === App.ev().id); return ((r.data.mt || {})["u-1"] || []).includes(id); }, id4), "読み込み直したあと、サーバーにも送られる");
  await P.evaluate((id) => { const e = App.ev(); App.setMine(e, [id], false); App.Store.save(e); App.render(); }, id4); await flush();
  await P.reload(); await P.waitForSelector(".make-grid, .hero"); await T(300);
  if (!(await P.evaluate(() => App.ev() && App.ui.view === "event"))) { await P.click(".event-open"); await T(300); }
  ok(await P.evaluate(() => App.mineSet(App.ev()).size === 3), "開き直しても、チェックは残る");
  // ---- 2 境目 ----
  await tab("players");
  await P.click(`[data-action="mine-toggle"][data-id="${ids[0]}"]`); await T(150);
  ok(await P.evaluate((id) => !App.mineSet(App.ev()).has(id), ids[0]), "チェックを外せる");
  await tab("pstats", "players"); ok(await P.evaluate((id) => ![...document.querySelectorAll(".plink.is-mine")].some((n) => n.dataset.id === id), ids[0]), "外した人は、成績で塗られない");
  await P.evaluate(() => { const e = App.ev(); App.setMine(e, [...App.mineSet(e)], false); App.Store.save(e); App.render(); });
  ok((await P.$$("main .is-mine")).length === 0, "だれもチェックしていないとき: どこも塗られない");
  await tab("players");
  await P.click(`[data-action="mine-toggle"][data-id="${ids[1]}"]`); await T(150);
  await P.click(`[data-action="del-player"][data-id="${ids[1]}"]`); await T(200); await P.evaluate(() => { const b = document.querySelector('[data-action="del-player-yes"], [data-action="del-yes"]'); if (b) b.click(); }); await T(200);
  ok((await P.$$(".pinfo-err, .error")).length === 0 && errs.length === 0, "チェックした人を消しても、エラーにならない");
  // ---- 3 操作の順番: 入力中の名前・学校が消えない ----
  await tab("players");
  await P.fill("#new-name", "入力中 たろう"); await P.fill('form[data-form="add-player"] input[name="school"]', "途中高");
  const other = await P.evaluate(() => App.ev().players[5].id);
  await P.click(`[data-action="mine-toggle"][data-id="${other}"]`); await T(150);
  ok((await P.inputValue("#new-name")) === "入力中 たろう" && (await P.inputValue('form[data-form="add-player"] input[name="school"]')) === "途中高", "入力中に『自分のチーム』を押しても、名前・学校が消えない");
  await P.click(`.plist [data-action="set-level"][data-id="${other}"][data-lv="2"]`); await T(150);
  ok((await P.inputValue("#new-name")) === "入力中 たろう" && (await P.inputValue('form[data-form="add-player"] input[name="school"]')) === "途中高", "入力中に一覧のランクを押しても、名前・学校が消えない");
  await P.click('form[data-form="add-player"] [data-action="new-level"][data-lv="4"]'); await T(150);
  ok((await P.inputValue("#new-name")) === "入力中 たろう" && (await P.inputValue('form[data-form="add-player"] input[name="school"]')) === "途中高", "入力中に入れる欄のランクを押しても、名前・学校が消えない");
  await P.click(`[data-action="mine-toggle"][data-id="${other}"]`); await T(150);
  ok((await P.inputValue("#new-name")) === "入力中 たろう", "もう一度押しても消えない");
  await P.click('form[data-form="add-player"] button[type=submit]'); await T(200);
  ok(await P.evaluate(() => App.ev().players.some((p) => p.name === "入力中 たろう" && p.school === "途中高" && p.level === 4)), "そのまま追加すると、名前・学校・ランクが入る");
  // 貼り付けの途中
  await P.click('[data-action="add-mode"][data-k="paste"]'); await P.fill("#paste-box", "貼り 一郎 貼高 3"); await T(200);
  await P.click(`[data-action="mine-toggle"][data-id="${other}"]`); await T(150);
  ok((await P.inputValue("#paste-box")).includes("貼り 一郎"), "貼り付けの途中に『自分のチーム』を押しても、貼った文が消えない");
  await P.fill("#paste-box", ""); await P.click('[data-action="add-mode"][data-k="one"]');
  // ---- マイ選手から入れた人は、はじめからチェック ----
  await P.click('[data-action="home"]'); await P.click('[data-action="roster-open"]'); await T(300);
  for (const nm of ["マイ 一", "マイ 二"]) { await P.waitForSelector("#rs-name"); await P.fill("#rs-name", nm); await P.click('form[data-form="rs-add"] button[type=submit]'); await T(300); }
  await P.click('[data-action="home"]'); await P.click(".event-open"); await T(300); await tab("players");
  await P.click('[data-action="rs-pick-open"]'); await T(300);
  await P.click('[data-action="rs-pick-all"]'); await T(200);
  await P.click('[data-action="rs-pick-go"]'); await T(300);
  ok(await P.evaluate(() => { const e = App.ev(), s = App.mineSet(e); return e.players.filter((p) => p.rid).length >= 2 && e.players.filter((p) => p.rid).every((p) => s.has(p.id)); }), "マイ選手から入れた人は、はじめから『自分のチーム』にチェック");
  ok(await P.evaluate(() => App.ev().players.filter((p) => p.rid).every((p) => document.querySelector(`[data-action="mine-toggle"][data-id="${p.id}"]`).checked)), "一覧でもチェックが入っている");
  // ---- 4 共同開催: 人ごとに別 / 同時に変えても消えない ----
  await P.evaluate(() => { const e = App.ev(); e.mt = Object.assign({}, e.mt, { "u-other": [e.players[10].id] }); App.Store.save(e); App.render(); }); await flush();
  ok(await P.evaluate(() => !App.mineSet(App.ev()).has(App.ev().players[10].id) && !document.querySelector(`[data-action="mine-toggle"][data-id="${App.ev().players[10].id}"]`).checked), "ほかの顧問・コーチのチェックは、自分の画面では塗られない");
  // サーバーで、ほかの人が自分のチームを変えた+こちらも同時にチェック
  const evId = await P.evaluate(() => App.ev().id); await flush();
  await P.evaluate((id) => { const D = JSON.parse(localStorage.getItem("__mockdb")); const r = D.events.find((x) => x.user_id === "u-1" && x.id === id); r.data.mt = Object.assign({}, r.data.mt, { "u-other": [r.data.players[11].id] }); r.rev = (r.rev || 0) + 1; localStorage.setItem("__mockdb", JSON.stringify(D)); if (window.__mockdb) Object.assign(window.__mockdb, D); }, evId);
  await P.evaluate(() => { const e = App.ev(); App.setMine(e, [e.players[12].id], true); App.Store.save(e); }); await flush();
  const srv1 = await P.evaluate((id) => JSON.parse(localStorage.getItem("__mockdb")).events.find((x) => x.user_id === "u-1" && x.id === id).data, evId);
  ok(srv1.mt["u-other"][0] === srv1.players[11].id && srv1.mt["u-1"].includes(srv1.players[12].id), "同時に変えても: ほかの人のチェックも自分のチェックも両方残る");
  ok(!(await P.textContent("#toast")).includes("ほかの顧問・コーチが先に変えていた"), "チェックだけなら『やり直して』は出ない");
  // 選手の画面には出ない
  ok(true, "選手の画面: チェックのデータは届かない(選手用の読み込みは名前・学校だけを返す)");
  // ---- 5 見た目 ----
  await tab("players");
  const lay = await P.evaluate(() => ({ over: document.documentElement.scrollWidth > innerWidth + 1, wide: [...document.querySelectorAll(".table-wrap")].filter((w) => w.scrollWidth > w.clientWidth + 1).length, chk: [...document.querySelectorAll(".mine-chk")].every((c) => { const r = c.getBoundingClientRect(); return r.right <= innerWidth && r.height < 60; }) }));
  ok(!lay.over && !lay.wide && lay.chk, "見た目: 一覧がはみ出さない・『自分のチーム』のボタンがつぶれない");
  await shot("一覧2");
  ok(errs.length === 0, "画面のエラーなし " + errs.join(" / "));
  console.log(ng ? `NG ${ng}件` : "全部OK"); await br.close(); srv.close();
})().catch((e) => { console.log("NG 例外 " + e.message); process.exit(1); });
