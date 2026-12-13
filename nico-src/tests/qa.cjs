// 総点検: 1 通しで使う / 2 ぎりぎり・変な値 / 3 操作の順番 / 5 見た目の崩れ(スマホとPC)
// (4 の「前に直したバグが戻っていないか」は、ほかのテストを全部流して確かめる)
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const srv = http.createServer((q, r) => { const f = path.join(__dirname, "site", q.url.split("?")[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": f.endsWith(".js") ? "text/javascript" : "text/html; charset=utf-8" }); r.end(d); }); }).listen(8774);
const U = "http://localhost:8774/clear/cloud.html";
let ng = 0;
const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
const SHOT = process.env.QA_SHOTS || "";

/* 画面がはみ出していないか・文字が切れていないか(表の中は横にスクロールするので除く) */
async function layout(p, label) {
  const r = await p.evaluate(() => {
    const W = window.innerWidth;
    const over = document.documentElement.scrollWidth > W + 1;
    const vis = (el) => { const s = getComputedStyle(el); const b = el.getBoundingClientRect(); return s.visibility !== "hidden" && s.display !== "none" && b.width > 0 && b.height > 0; };
    const cut = [...document.querySelectorAll("button, a.btn, .chip, label > span, h1, h2, h3, .stat-label")]
      .filter((el) => vis(el) && !el.closest(".table-wrap, .seg, .lvpick, .sh-search .qbox") && el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflow !== "visible")
      .map((el) => el.textContent.trim().slice(0, 16));
    const outside = [...document.querySelectorAll("button, input, select")]
      .filter((el) => vis(el) && !el.closest(".table-wrap, .modal, .share-full") && el.getBoundingClientRect().right > W + 1)
      .map((el) => (el.textContent || el.placeholder || el.name || el.className).trim().slice(0, 16));
    // ボタンの文字が縦に1文字ずつ並んでいないか(細すぎるボタン)
    const squash = [...document.querySelectorAll("button, .rd, .chip, .pairlabel")]
      .filter((el) => vis(el) && el.textContent.trim().length >= 3 && el.getBoundingClientRect().height > 60 && el.getBoundingClientRect().width < 60)
      .map((el) => el.textContent.trim().slice(0, 10));
    // 名簿の表は、スマホでも横スクロールなしで全部見える
    const wide = [...document.querySelectorAll(".ptable.plist, .ptable.roster, .mtable")].filter((t) => vis(t) && t.parentNode.scrollWidth > t.parentNode.clientWidth + 1).map((t) => t.className);
    cut.push(...squash.map((x) => "縦につぶれ:" + x)); outside.push(...wide.map((x) => "表が横にはみ出す:" + x));
    return { over, cut: cut.slice(0, 5), outside: outside.slice(0, 5) };
  });
  ok(!r.over && !r.cut.length && !r.outside.length, `見た目(${label}): 横にはみ出さない・文字が切れない ${r.over ? "[画面が横にはみ出す]" : ""}${r.cut.length ? " 切れ:" + r.cut.join("|") : ""}${r.outside.length ? " はみ出し:" + r.outside.join("|") : ""}`);
  if (SHOT) await p.screenshot({ path: `${SHOT}/${label.replace(/[\\/ :]/g, "_")}.png`, fullPage: false });
}

(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  for (const W of [390, 1280]) {
    console.log(`---- 幅 ${W}`);
    const ctx = await br.newContext({ viewport: { width: W, height: 860 } });
    const p = await ctx.newPage(); const errs = []; let dialogs = 0;
    p.on("pageerror", (e) => errs.push(e.message)); p.on("dialog", (d) => { if (d.type() === "alert") dialogs++; d.accept(); });
    await p.goto(U); await p.evaluate(() => localStorage.clear()); await p.goto(U); await p.waitForSelector("#auth-form");
    await layout(p, `${W} ログイン画面`);
    await p.click("[data-auth-guest]"); await p.waitForSelector(".guest-bar"); await layout(p, `${W} はじめ(ログインなし)`);
    await p.evaluate(() => localStorage.clear()); await p.goto(U); await p.waitForSelector("#auth-form");
    await p.fill("input[name=email]", "t@example.com"); await p.fill("input[name=password]", "password1"); await p.click("button[type=submit]");
    await p.waitForSelector(".make-grid"); await layout(p, `${W} はじめ(ログイン中)`);

    // ===== 1 通しで使う =====
    await p.click('[data-action="pick-mode"][data-mode="practice"]'); await p.fill('form[data-form="create"] input[name=name]', "QA練習"); await p.click('form[data-form="create"] button[type=submit]');
    await p.waitForSelector("#new-name");
    // 0人: 回転は作れない
    await p.evaluate(() => { App.ui.tab = "rounds"; App.render(); });
    ok((await p.textContent("main")).includes("選手が足りません") && !(await p.$('[data-action="first-round"]:not([disabled])')), "0人のときは回転を作れず「選手が足りません」と出る");
    await p.evaluate(() => { App.ui.tab = "players"; App.render(); });
    for (const [n, s, lv] of [["あおき ひろ", "東高", 5], ["いとう みき", "東高", 4], ["うえだ そら", "西高", 2]]) {
      await p.fill("#new-name", n); await p.fill('.add-form input[name="school"]', s); await p.click(`.add-form [data-action="new-level"][data-lv="${lv}"]`); await p.press("#new-name", "Enter"); await p.waitForTimeout(150);
    }
    await p.click('[data-action="add-mode"][data-k="paste"]');
    const paste = ["えのき\t西高\t3", "おの\t西高\t3", "かわい\t南高\t1", "きた\t南高\t2", "くぼ\t南高\t5", "けやき\t東高\t3", "こが\t西高\t4", "さか\t南高\t3", "しま\t東高\t2"].join("\n");
    await p.fill("#paste-box", paste); await p.waitForTimeout(250); await p.click('[data-action="imp-go"]'); await p.waitForTimeout(250);
    const pl = await p.evaluate(() => App.ev().players.map((x) => x.name + x.level));
    ok(pl.length === 12 && pl.includes("あおき ひろ5") && pl.includes("くぼ5") && pl.includes("かわい1"), "1人ずつ3人+貼り付け9人=12人、ランクも正しい " + pl.length);
    await layout(p, `${W} 選手`);
    await p.evaluate(() => { App.ui.tab = "rounds"; App.render(); });
    await p.click('[data-action="auto-pairs"]'); await p.waitForTimeout(150); await p.click('[data-action="all-single"]'); await p.waitForTimeout(150);
    await layout(p, `${W} 回転を作る`);
    await p.click('[data-action="first-round"]'); await p.waitForTimeout(400);
    const r1 = await p.evaluate(() => App.ev().practice.rounds.length && App.ev().practice.rounds[0].matches.length);
    ok(r1 > 0, "1回転目を作れる " + r1 + "試合");
    await layout(p, `${W} 対戦`);
    const m0 = await p.evaluate(() => App.ev().practice.rounds[0].matches[0].id);
    await p.evaluate((id) => document.getElementById("pm-" + id).scrollIntoView({ block: "center" }), m0);
    await p.click(`#pm-${m0} .pm-mid`); await p.waitForSelector(`#ps-${m0}-0-0`);
    for (const [id, v] of [[`#ps-${m0}-0-0`, "15"], [`#ps-${m0}-0-1`, "10"], [`#ps-${m0}-1-0`, "15"], [`#ps-${m0}-1-1`, "12"]]) { await p.click(id); await p.keyboard.type(v); await p.waitForTimeout(80); }
    await p.waitForTimeout(300);
    const w0 = await p.evaluate((id) => { const e = App.ev(); const m = e.practice.rounds[0].matches.find((x) => x.id === id); return [JSON.stringify(m.g), Core.pOutcome(e, m).winner]; }, m0);
    ok(w0[0] === "[[15,10],[15,12]]" && w0[1] === "a", "点数を入れると勝ちが決まる " + w0.join(" "));
    await p.fill(`#ct-${m0}`, "１"); await p.press(`#ct-${m0}`, "Enter"); await p.waitForTimeout(200);
    ok((await p.evaluate((id) => App.ev().practice.rounds[0].matches.find((x) => x.id === id).ct, m0)) === "1", "コート番号(全角でも)を入れられる");
    const m1 = await p.evaluate(() => App.ev().practice.rounds[0].matches[1] && App.ev().practice.rounds[0].matches[1].id);
    if (m1) { await p.click(`#pm-${m1} .live-btn`); await p.waitForTimeout(150); ok(await p.evaluate((id) => document.getElementById("pm-" + id).classList.contains("is-live"), m1), "「試合開始」で試合中になる"); }
    await p.click('[data-action="first-round"]').catch(() => {}); await p.waitForTimeout(400);
    ok((await p.evaluate(() => App.ev().practice.rounds.length)) === 2, "2回転目も作れる");
    await p.evaluate(() => { App.ui.tab = "pstats"; App.ui.pView = "singles"; App.render(); scrollTo(0, 0); });
    await p.waitForSelector(".wr-table");
    const want = await p.evaluate(() => { const s = new Set(); App.ev().practice.rounds.forEach((r) => r.matches.forEach((m) => { const a = m.a.filter(Boolean), b = m.b.filter(Boolean); if (a.length === 1 && b.length === 1) (s.add(a[0]), s.add(b[0])); })); return s.size; });
    ok((await p.$$eval(".wr-table", (t) => t[0].querySelectorAll("tbody tr:not(:has(td[colspan]))").length)) === want, `成績(シングルス): シングルスに出た${want}人が並ぶ`);
    await layout(p, `${W} 成績`);
    await p.click('[data-action="pview"][data-view="doubles"]'); await p.waitForTimeout(100); await layout(p, `${W} 成績(ダブルス)`);
    await p.evaluate(() => { window.print = () => {}; }); await p.click('[data-action="print-practice"]'); await p.waitForTimeout(150);
    ok((await p.evaluate(() => document.querySelector("#print-area").innerHTML.length)) > 300, "成績をPDF用にできる");
    await p.click('[data-action="pview"][data-view="sheet"]'); await p.waitForTimeout(100); await layout(p, `${W} 対戦結果`);
    await p.click('[data-action="share-open"]'); await p.waitForSelector('[data-action="share-new"]'); await p.click('[data-action="share-new"]'); await p.waitForSelector(".share-code");
    await layout(p, `${W} 選手用コード`);
    const code = (await p.textContent(".share-code")).replace(/\D/g, ""); await p.click('[data-action="share-close"]');
    await p.click('[data-action="coach-open"]'); await p.waitForSelector('[data-action="coach-new"]'); await p.click('[data-action="coach-new"]'); await p.waitForSelector(".share-code.coach");
    await layout(p, `${W} 顧問・コーチ用コード`); await p.click('[data-action="share-close"]');
    // 選手の画面
    const S = await ctx.newPage(); S.on("pageerror", (e) => errs.push(e.message));
    await S.goto(U + "#join"); await S.waitForSelector("#sh-form"); await layout(S, `${W} 選手: コードを入れる`);
    await S.goto(U + "?code=" + code); await S.waitForSelector(".pmatch"); await layout(S, `${W} 選手: 対戦`);
    await S.close();

    // ===== 2 ぎりぎり・変な値 =====
    await p.evaluate(() => { App.ui.tab = "players"; App.render(); });
    await p.click('[data-action="add-mode"][data-k="one"]').catch(() => {});
    const n0 = await p.evaluate(() => App.ev().players.length);
    await p.fill("#new-name", ""); await p.click('.add-form button[type=submit]'); await p.waitForTimeout(150);
    ok((await p.evaluate(() => App.ev().players.length)) === n0, "名前が空なら入らない");
    await p.fill("#new-name", "あ".repeat(40)); const long = await p.inputValue("#new-name");
    ok(long.length <= 30, "名前は30文字まで " + long.length);
    const evil = `<img src=x onerror=alert(1)>😀🏸"'&`;
    await p.fill("#new-name", evil); await p.press("#new-name", "Enter"); await p.waitForTimeout(200);
    ok((await p.evaluate((v) => App.ev().players.some((x) => x.name === v.slice(0, 30)), evil)) && !(await p.$('img[src="x"]')) && dialogs === 0, "記号・絵文字・タグ入りの名前も文字のまま(動かない)");
    await p.evaluate(() => { App.ui.tab = "rounds"; App.render(); });
    const pbad = await p.evaluate(() => App.ev().practice.rounds[1] && App.ev().practice.rounds[1].matches[0] && App.ev().practice.rounds[1].matches[0].id);
    if (pbad) {
      await p.evaluate((id) => document.getElementById("pm-" + id).scrollIntoView({ block: "center" }), pbad);
      await p.click(`#pm-${pbad} .pm-mid`); await p.waitForSelector(`#ps-${pbad}-0-0`);
      await p.click(`#ps-${pbad}-0-0`); await p.keyboard.type("99"); await p.waitForTimeout(250);
      const v99 = await p.inputValue(`#ps-${pbad}-0-0`).catch(() => "");
      const g99 = await p.evaluate((id) => JSON.stringify(App.ev().practice.rounds[1].matches.find((x) => x.id === id).g), pbad);
      ok(!/99/.test(g99), "ありえない点数(99)は記録されない " + v99 + " " + g99);
      await p.fill(`#ps-${pbad}-0-0`, ""); await p.click(`#ps-${pbad}-0-0`); await p.keyboard.type("-5"); await p.waitForTimeout(200);
      const gm = await p.evaluate((id) => JSON.stringify(App.ev().practice.rounds[1].matches.find((x) => x.id === id).g), pbad);
      ok(!/-/.test(gm), "マイナスの点数は入らない " + gm);
    }
    // 1人・2人のシングルス
    await p.evaluate(() => App.A.home && App.A.home()); await p.waitForSelector(".make-grid");
    await p.click('[data-action="pick-mode"][data-mode="practice"]'); await p.fill('form[data-form="create"] input[name=name]', "QA少人数"); await p.click('form[data-form="create"] button[type=submit]'); await p.waitForSelector("#new-name");
    await p.fill("#new-name", "ひとり"); await p.fill('form[data-form="add-player"] input[name="school"]', "北高"); await p.press("#new-name", "Enter"); await p.waitForTimeout(150);
    await p.evaluate(() => { App.ui.tab = "rounds"; App.render(); }); await p.waitForTimeout(150);
    ok((await p.evaluate(() => App.ev().practice.rounds.length)) === 0 && (await p.textContent("main")).includes("選手が足りません"), "1人だけでは回転を作れず、わけが出る");
    await p.evaluate(() => { App.ui.tab = "players"; App.render(); });
    await p.fill("#new-name", "ふたり"); await p.fill('form[data-form="add-player"] input[name="school"]', "北高"); await p.press("#new-name", "Enter"); await p.waitForTimeout(150);
    await p.evaluate(() => { App.ui.tab = "rounds"; App.render(); }); await p.click('[data-action="all-single"]'); await p.waitForTimeout(150);
    await p.click('[data-action="first-round"]'); await p.waitForTimeout(300);
    ok((await p.evaluate(() => App.ev().practice.rounds[0] && App.ev().practice.rounds[0].matches.length)) === 1, "2人なら1試合");
    // 100人を貼り付け → 回転がすぐ作れる
    await p.evaluate(() => App.A.home && App.A.home()); await p.waitForSelector(".make-grid");
    await p.click('[data-action="pick-mode"][data-mode="practice"]'); await p.fill('form[data-form="create"] input[name=name]', "QA100人"); await p.click('form[data-form="create"] button[type=submit]'); await p.waitForSelector("#new-name");
    await p.click('[data-action="add-mode"][data-k="paste"]');
    await p.fill("#paste-box", Array.from({ length: 100 }, (_, i) => `せんしゅ${i + 1}\t${["東", "西", "南", "北", "中"][i % 5]}高\t${1 + (i % 5)}`).join("\n")); await p.waitForTimeout(300);
    await p.click('[data-action="imp-go"]'); await p.waitForTimeout(300);
    ok((await p.evaluate(() => App.ev().players.length)) === 100, "100人を貼り付けられる");
    await p.evaluate(() => { App.ui.tab = "rounds"; App.render(); }); await p.click('[data-action="auto-pairs"]'); await p.waitForTimeout(150);
    const t0 = Date.now(); await p.click('[data-action="first-round"]'); await p.waitForTimeout(100);
    const took = Date.now() - t0, n100 = await p.evaluate(() => App.ev().practice.rounds[0] && App.ev().practice.rounds[0].matches.length);
    ok(n100 > 20 && took < 4000, `100人でも回転がすぐできる(${n100}試合・${took}ms)`);
    await layout(p, `${W} 対戦(100人)`);

    // ===== 3 操作の順番 =====
    await p.evaluate(() => { App.ui.tab = "players"; App.render(); }); await p.click('[data-action="add-mode"][data-k="one"]');
    await p.fill("#new-name", "とちゅう たろう"); await p.fill('.add-form input[name="school"]', "東高");
    await p.click('[data-action="tab"][data-tab="rounds"]'); await p.waitForTimeout(150); await p.click('[data-action="tab"][data-tab="pstats"]'); await p.waitForTimeout(150); await p.click('[data-action="tab"][data-tab="players"]'); await p.waitForTimeout(150);
    ok((await p.inputValue("#new-name")) === "とちゅう たろう", "名前を打ったまま「対戦」「成績」を見てもどっても、名前は残る");
    await p.click('[data-action="home"]'); await p.waitForSelector(".make-grid"); await p.click('.event-card:has-text("QA100人")').catch(() => p.click('.event-open:has-text("QA100人")')); await p.waitForSelector("#new-name");
    ok((await p.inputValue("#new-name")) === "とちゅう たろう", "はじめの画面に行ってもどっても、名前は残る");
    const QA = await p.evaluate(() => Object.keys(localStorage).length);
    // 点数を打ったままタブを切り替えても、点数は残る
    await p.evaluate(() => { App.ui.tab = "rounds"; App.render(); });
    const mq = await p.evaluate(() => App.ev().practice.rounds[0].matches[2].id);
    await p.evaluate((id) => document.getElementById("pm-" + id).scrollIntoView({ block: "center" }), mq);
    await p.click(`#pm-${mq} .pm-mid`); await p.click(`#ps-${mq}-0-0`); await p.keyboard.type("13"); await p.waitForTimeout(150);
    await p.click('[data-action="tab"][data-tab="pstats"]'); await p.waitForTimeout(150); await p.click('[data-action="tab"][data-tab="rounds"]'); await p.waitForTimeout(150);
    ok((await p.evaluate((id) => JSON.stringify(App.ev().practice.rounds[0].matches.find((x) => x.id === id).g[0]), mq)) === "[13,null]", "点数を打ってタブを切り替えても、点数は残る");
    // 検索を打ってから「消す」
    await p.fill("#q", "せんしゅ1"); await p.waitForTimeout(150); await p.click('[data-action="qclear"]').catch(() => {}); await p.waitForTimeout(150);
    ok((await p.inputValue("#q")) === "", "検索の「消す」で空になる");
    // マイ選手
    await p.click('[data-action="home"]'); await p.click('[data-action="roster-open"]'); await p.waitForSelector("#rs-name");
    await layout(p, `${W} マイ選手`);
    await p.fill("#rs-name", "まい いち"); await p.fill('form[data-form="rs-add"] input[name="school"]', "北高"); await p.selectOption('form[data-form="rs-add"] select[name="grade"]', "2"); await p.click('[data-action="rs-new-level"][data-lv="4"]'); await p.waitForTimeout(100);
    ok((await p.inputValue("#rs-name")) === "まい いち", "マイ選手: 学年とランクを選んでも名前は消えない");
    await p.click('form[data-form="rs-add"] button[type=submit]'); await p.waitForTimeout(200);
    await p.click(".rs-card"); await p.waitForSelector(".rs-modal"); await layout(p, `${W} マイ選手のカード`);

    ok(errs.length === 0, `画面のエラーなし ${errs.join(" | ")}`);
    await ctx.close();
  }
  console.log(ng ? `NG ${ng}件` : "全部OK");
  await br.close(); srv.close();
})();
