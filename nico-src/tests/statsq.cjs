// 成績: タブは「シングルス」「ダブルス」「対戦結果」。シングルスは1人ずつ、ダブルスはペアごと。全体の勝率・ランクは出さない。検索(日本語入力)
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => { const br = await chromium.launch({ executablePath: process.env.CHROME || undefined }); const p = await br.newPage({ viewport: { width: 1280, height: 1000 } }); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto("file:///home/claude/study-apps/nico-src/tests/site/clear/plain.html"); await p.waitForTimeout(400);
  await p.evaluate(() => App.A.sample({ dataset: { type: "demo" } })); await p.waitForTimeout(500);
  await p.evaluate(() => { App.ui.tab = "pstats"; App.render(); }); await p.waitForSelector("#pstats-body");
  ok(await p.evaluate(() => App.ui.pView === "sheet"), "成績を開くと、まず「対戦結果」");
  await p.click('[data-action="pview"][data-view="singles"]'); await p.waitForSelector(".wr-table");
  const info = await p.evaluate(() => { const e = App.ev(); return { r: e.practice.rounds.length, fin: e.practice.rounds.every((r) => r.matches.every((m) => Core.pOutcome(e, m).winner)), days: [...new Set(e.practice.rounds.map((r) => r.day))].join(",") }; });
  ok(info.r === 10 && info.fin && info.days === "1,2", "見本(結果入り): 2日・5回転ずつ・全部結果あり " + JSON.stringify(info));
  const tabs = await p.$$eval('[data-action="pview"]', (a) => a.map((b) => b.dataset.view + ":" + b.innerText.trim()));
  ok(tabs.join("|") === "sheet:対戦結果|singles:シングルスの勝率|doubles:ダブルス(ペア)|dindiv:ダブルス(個人)", "成績: タブは「対戦結果」「シングルス」「ダブルス(ペア)」「ダブルス(個人)」の順 " + tabs.join("|"));
  // シングルス
  const S = await p.evaluate(() => { const e = App.ev(); const sing = new Set(); e.practice.rounds.forEach((r) => r.matches.forEach((m) => { const a = m.a.filter(Boolean), b = m.b.filter(Boolean); if (a.length === 1 && b.length === 1) (sing.add(a[0]), sing.add(b[0])); }));
    const ths = [...document.querySelectorAll(".wr-table thead th")].map((t) => t.innerText.replace(/[\s▼]+/g, ""));
    return { want: sing.size, rows: document.querySelectorAll(".wr-table tbody tr:not(.rk-group)").length, ths, tables: document.querySelectorAll(".wr-table").length }; });
  ok(S.tables === 1 && S.rows === S.want && S.want > 0, `シングルス: シングルスに出た人だけ1人ずつ(${S.rows}人)`);
  ok(S.ths.join(",") === "順位,選手,試合,全日,1日目,2日目", "シングルス: 列は 順位・選手・試合・全日・日ごと(全体・ダブルス・ランクの列なし) " + S.ths.join(","));
  // ランク別: グループ(ランク)ごとに勝率の高い順
  const grp = (col) => p.evaluate((col) => { const out = []; let cur = []; document.querySelectorAll(".wr-table tbody tr").forEach((tr) => { if (tr.classList.contains("rk-group")) { cur = []; out.push(cur); } else cur.push(parseInt(tr.children[col].innerText) || 0); }); return out; }, col);
  const sorted = (G) => G.length > 0 && G.every((g) => g.every((v, i) => !i || g[i - 1] >= v));
  ok(sorted(await grp(3)), "シングルス: ランクごとに勝率の高い順");
  await p.click('[data-action="ssort"][data-k="d2"]'); await p.waitForTimeout(200);
  ok(sorted(await grp(5)) && (await p.$('th.sorted [data-k="d2"]')), "シングルス: 2日目の見出しを押すと2日目の勝率の順");
  // ダブルス
  await p.click('[data-action="pview"][data-view="doubles"]'); await p.waitForTimeout(200);
  const D = await p.evaluate(() => ({ names: [...document.querySelectorAll(".wr-table:not(.di-table) tbody .c-name b")].slice(0, 3).map((b) => b.innerText.trim()), ths: [...document.querySelectorAll(".wr-table:not(.di-table) thead th")].map((t) => t.innerText.replace(/[\s▼]+/g, "")), h: document.querySelector("#pstats-body h2").innerText }));
  ok(D.names.length && D.names.every((n) => /^[^・]+・[^・]+$/.test(n) && !/ペア/.test(n)), "ダブルス: 「井上 遥人・鈴木 千尋」のように2人の名前だけ(「ペア」は付けない) " + D.names[0]);
  ok(D.ths.join(",") === "順位,ペア,試合,全日,1日目,2日目" && D.h.includes("ダブルスの勝率"), "ダブルス: ペアごとの勝率(全日・日ごと)");
  ok(await p.evaluate(() => { const t = document.querySelector("#pstats-body .wr-table"); return ![...t.querySelectorAll("thead th")].some((th) => /ランク/.test(th.innerText)) && t.querySelectorAll("tr.rk-group").length > 0; }), "ダブルス: ランク別のグループ見出しはあるが、ランクの列はない");
  // 検索: 日本語入力
  await p.click('[data-action="pview"][data-view="singles"]'); await p.waitForTimeout(200);
  const all = await p.evaluate(() => document.querySelectorAll(".wr-table tbody tr").length);
  await p.click("#q"); const cdp = await p.context().newCDPSession(p);
  await cdp.send("Input.imeSetComposition", { text: "た", selectionStart: 1, selectionEnd: 1 }); await p.waitForTimeout(150);
  const mid = await p.evaluate(() => ({ f: document.activeElement.id, n: document.querySelectorAll(".wr-table tbody tr").length }));
  await cdp.send("Input.insertText", { text: "たなか" }); await p.waitForTimeout(300);
  const fin = await p.evaluate(() => ({ f: document.activeElement.id, v: document.querySelector("#q").value, n: document.querySelectorAll(".wr-table tbody tr").length }));
  ok(mid.f === "q" && mid.n === all && fin.f === "q" && fin.v === "たなか" && fin.n < all, "成績の検索: 日本語入力の変換中は切れず、確定で絞り込む(入力欄から外れない) " + JSON.stringify({ mid, fin }));
  ok(errs.length === 0, "画面のエラーなし " + errs.join(" | "));
  console.log(ng ? `NG ${ng}件` : "全部OK"); await br.close(); })();
