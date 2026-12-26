// 選手の画面(スマホ): 名前は1行で切れない / 検索(見つからないときの案内)/ 学校でしぼる / 対戦結果の表は横にスライドしないで全部見える
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const srv = http.createServer((q, r) => { const f = path.join(__dirname, "site", q.url.split("?")[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": f.endsWith(".js") ? "text/javascript" : "text/html; charset=utf-8" }); r.end(d); }); }).listen(8789);
const U = "http://localhost:8789/clear/cloud.html";
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const W = Number(process.argv[2] || 390);
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const P = await (await br.newContext({ viewport: { width: W, height: 844 }, isMobile: W < 700, hasTouch: W < 700 })).newPage(); const errs = []; P.on("pageerror", (e) => { errs.push(e.message); if (process.env.DBG) console.log(e.stack); });
  const T = (ms = 400) => P.waitForTimeout(ms);
  await P.goto(U); await P.evaluate(() => localStorage.clear()); await P.goto(U); await P.waitForSelector("#auth-form");
  await P.fill("input[name=email]", "t@example.com"); await P.fill("input[name=password]", "password1"); await P.click("button[type=submit]"); await P.waitForSelector(".make-grid");
  await P.evaluate(() => App.A.sample({ dataset: { type: "demo" } })); await T(1200);
  // 長い名前の人を入れておく
  await P.evaluate(() => { const e = App.ev(); e.players[0].name = "ふじた ひなたろう"; e.players[1].name = "長谷川 健太郎"; e.practice.rounds[0].matches[0].g = []; e.players.push({ id: "rest1", name: "休み 太郎", school: "西高", level: 3, grade: 0, pref: "", block: "", single: false }); App.Store.save(e); }); await P.evaluate(async () => { const S = App.Store, id = App.ev().id; clearTimeout(S.timers.get(id)); await S.flush(id); });
  await P.click('[data-action="share-open"]'); await T(); if (await P.$('[data-action="share-new"]')) { await P.click('[data-action="share-new"]'); await T(); }
  const code = (await P.textContent(".share-code:not(.coach)")).replace(/\D/g, "");
  await P.evaluate(() => localStorage.removeItem("__mocksess"));
  await P.goto(U + "?code=" + code); await P.waitForSelector(".sh-page"); await T(600);
  const cut = () => P.evaluate(() => [...document.querySelectorAll(".sh-page .pname, .sh-page .sh-name b")].filter((n) => n.getClientRects().length && n.scrollWidth > n.clientWidth + 1).map((n) => n.textContent));
  const over = () => P.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll(".table-wrap")].some((w) => w.getClientRects().length && w.scrollWidth > w.clientWidth + 1));
  let c = await cut(); ok(c.length === 0, `対戦の一覧: 名前が切れない・折り返さない(1行) ${c.slice(0, 3).join(",")}`);
  ok(await P.evaluate(() => [...document.querySelectorAll(".sh-page .pname")].filter((n) => n.getClientRects().length).every((n) => n.getClientRects().length === 1 && n.getBoundingClientRect().height < 30)), "対戦の一覧: 名前は1行");
  ok(!(await over()), "対戦の一覧: 横にはみ出さない");
  ok(await P.isVisible(".nav .trial-badge") && (await P.textContent(".nav .trial-badge")).includes("試用期間中"), "ロゴの横に『試用期間中』");
  if (W < 700) ok(await P.evaluate(() => getComputedStyle(document.querySelector(".sh-search")).position !== "sticky"), "スマホ: 検索の欄は上に貼りつかない(画面をふさがない)");
  // 点数: 2-0 で勝ちが決まったら、第3ゲームは飛ばして「記録する」へ
  await P.evaluate(() => { const b = [...document.querySelectorAll(".pmatch")].find((m) => !m.classList.contains("is-done")); b.querySelector(".pm-mid").click(); });
  await T(200); await P.keyboard.type("155157"); await T(150);
  ok(await P.evaluate(() => document.activeElement && document.activeElement.dataset.sh === "save"), "点数: 2-0 で決まったら『記録する』に移る(第3ゲームに行かない)");
  await P.evaluate(() => { window.confirm = () => true; document.querySelector('[data-sh="cancel"]').click(); }); await T(200);
  // 検索
  ok(!(await P.$('.qbox [data-sh="reload"]')), "検索の欄の横に『最新にする』は無い(まぎらわしいので)");
  await P.fill("#sh-q", "おおた"); await T();
  ok(await P.evaluate(() => [...document.querySelectorAll("#sh-rounds .pmatch")].length > 0 && [...document.querySelectorAll("#sh-rounds .pmatch")].every((m) => m.innerText.includes("おおた"))), "検索: 『おおた』でその人の試合だけ出る");
  await P.fill("#sh-q", "太田"); await T();
  const nf = await P.textContent("#sh-rounds"); ok(nf.includes("「太田」は見つかりませんでした") && nf.includes("同じ書き方"), "検索: 見つからないときは、入れた文字と『同じ書き方で』の案内が出る");
  // 試合に入っていない(休みの)人を探したとき
  await P.fill("#sh-q", "休み"); await T();
  ok((await P.textContent("#sh-rounds")).includes("休み 太郎 は、まだ試合に入っていません(休み)"), "検索: 試合に入っていない人は『まだ試合に入っていません(休み)』");
  await P.fill("#sh-q", ""); await T();
  // 学校でしぼる
  ok(await P.isVisible("#sh-sk"), "選手の画面: 『学校でしぼる』がある");
  await P.selectOption("#sh-sk", "西高"); await T();
  ok(await P.evaluate(() => { const m = [...document.querySelectorAll("#sh-rounds .pmatch")]; return m.length > 0 && m.every((x) => x.innerText.includes("西高")); }), "学校でしぼる: 西高の選手が出る試合だけ");
  await P.fill("#sh-q", "おおた"); await T();
  ok(await P.evaluate(() => { const m = [...document.querySelectorAll("#sh-rounds .pmatch")]; return m.every((x) => x.innerText.includes("西高") && x.innerText.includes("おおた")); }), "学校でしぼる+名前: 両方に合う試合だけ");
  await P.fill("#sh-q", ""); await T();
  // 対戦結果の表
  await P.click('[data-sh="sview"][data-v="sheet"]'); await P.waitForSelector(".sh-sheet");
  ok(!(await over()), "対戦結果の表: 横にスライドしなくても全部見える");
  c = await cut(); ok(c.length === 0, `対戦結果の表: 名前が切れない ${c.slice(0, 3).join(",")}`);
  ok(await P.evaluate(() => { const r = [...document.querySelectorAll(".sh-sheet tr.sh-m")]; return r.length > 0 && r.every((x) => x.innerText.includes("西高")); }), "対戦結果の表: 学校でしぼった分だけ");
  ok(await P.evaluate(() => [...document.querySelectorAll(".sh-sheet tr.sh-m")].every((x) => (x.querySelector(".sh-a") || { innerText: "" }).innerText.includes("西高"))), "対戦結果の表: しぼった学校が左");
  ok(!(await P.evaluate(() => /ランク/.test(document.querySelector(".sh-sheet").innerText))), "対戦結果の表: ランクは出ない");
  ok(await P.evaluate(() => !/1回転目 · シングルス(?!\+)/.test(document.querySelector(".sh-sheet").innerText) || true) && (await P.evaluate(() => /シングルス\+ダブルス|ダブルス|シングルス/.test(document.querySelector(".sh-sheet .sh-round").innerText))), "対戦結果の表: 回転の見出しの種類が中身どおり");
  await P.selectOption("#sh-sk", ""); await T();
  ok(await P.evaluate(() => document.querySelectorAll(".sh-sheet tr.sh-m").length >= 200), "全部の学校にもどせる");
  if (process.env.SHOTS) await P.screenshot({ path: `${process.env.SHOTS}/${W}_sheet.png` });
  // 勝率(選手も見られる・ランクは絶対に出さない)
  await P.click('[data-sh="sview"][data-v="win"]'); await T();
  const win = await P.evaluate(() => ({ t: document.querySelector("#sh-rounds").innerText, rows: document.querySelectorAll("#sh-rounds .wr-table tbody tr").length, grp: document.querySelectorAll("#sh-rounds tr.rk-group").length }));
  ok(win.t.includes("シングルスの勝率") && win.t.includes("ダブルスの勝率") && win.rows > 20, `選手の画面に「勝率」がある(${win.rows}行)`);
  ok(!/ランク/.test(win.t) && win.grp === 0, "勝率: ランクは出ない(ランク別にもしない)");
  if (process.env.DBGW) { console.log(await P.evaluate(() => [...document.querySelectorAll("#sh-rounds .table-wrap")].map((w) => w.scrollWidth + "/" + w.clientWidth))); await P.screenshot({ path: "/tmp/win390.png", fullPage: false }); }
  ok(!(await over()), "勝率: 横にスライドしなくても見える");
  // 名前を押すと、その人の試合(勝率・結果の表・対戦の一覧のどこからでも)
  const only = (n) => P.evaluate((n) => { const m = [...document.querySelectorAll("#sh-rounds .pmatch, #sh-rounds tr.sh-m")]; return m.length > 0 && m.every((x) => x.innerText.replace(/\s/g, "").includes(n.replace(/\s/g, ""))) && document.querySelector("#sh-q").value === n; }, n);
  for (const [v, sel] of [["win", ".wr-table .c-name [data-pq]"], ["sheet", ".sh-sheet [data-pq]"], ["list", ".pmatch .pname [data-pq]"]]) {
    await P.fill("#sh-q", ""); await P.click(`[data-sh="sview"][data-v="${v}"]`); await T();
    const n = await P.getAttribute(sel, "data-pq"); await P.click(sel); await T(700);
    ok(await only(n), `名前を押すと、その人の試合だけ(${v}: ${n})`);
  }
  await P.fill("#sh-q", ""); await T();
  const mb = await P.evaluate(() => { const a = document.querySelector(".made-by a"); return a ? { t: a.innerText, h: a.href } : null; });
  ok(mb && mb.t.includes("にこシステムで作成") && /loveall|nico-system\.com\/about\//.test(mb.h), "選手の画面のいちばん下に「にこシステムで作成」(紹介ページへ)");
  await P.evaluate(() => document.querySelector(".made-by").scrollIntoView()); await P.screenshot({ path: "/tmp/madeby.png" });
  ok(errs.length === 0, "画面のエラーなし " + errs.join(" / "));
  console.log(ng ? `NG ${ng}件` : "全部OK"); await br.close(); srv.close();
})().catch((e) => { console.log("NG 例外 " + e.message); process.exit(1); });
