// 成績の切り替えタブ: 対戦結果 / シングルスの勝率 / ダブルス(ペア) / ダブルス(個人)。個人はペアを組み替えても1人ずつまとめる。PDF・ランク別・学校でしぼる・選手の画面
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  for (const w of [1280, 820, 390]) {
    const p = await br.newPage({ viewport: { width: w, height: 900 } }); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
    await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(400);
    await p.evaluate(() => { localStorage.clear(); }); await p.reload(); await p.waitForTimeout(400);
    await p.evaluate(() => App.A.sample({ dataset: { type: "demo" } })); await p.waitForTimeout(500);
    await p.evaluate(() => { App.ui.tab = "pstats"; App.ui.pView = "sheet"; App.render(); }); await p.waitForTimeout(200);
    // 1. タブ: 4つ。ダブルス(ペア)はペアの表だけ、ダブルス(個人)は個人の表だけ
    const tabs = await p.evaluate(() => [...document.querySelectorAll('.view-switch [data-action="pview"]')].map((b) => b.innerText.replace(/\s+/g, "")).join("/"));
    ok(tabs === "対戦結果/シングルスの勝率/ダブルス(ペア)/ダブルス(個人)/勝率グラフ/相手のランク別", `${w}: タブ ${tabs}`);
    const tb = await p.evaluate(() => { const r = [...document.querySelectorAll('.view-switch [data-action="pview"]')].map((b) => b.getBoundingClientRect()); const s = document.querySelector(".view-switch").getBoundingClientRect(); return { top: Math.max(...r.map((x) => x.top)) - Math.min(...r.map((x) => x.top)), right: Math.max(...r.map((x) => x.right)) - Math.min(s.right, innerWidth) }; });
    ok((w <= 480 ? tb.top > 10 : tb.top < 2) && tb.right <= 1, `${w}: タブは${w <= 480 ? "3つずつ2段" : "1列"}で、はみ出さない(${JSON.stringify(tb)})`); // 6つになった 12/27 から、480px以下は2段
    await p.click('[data-action="pview"][data-view="doubles"]'); await p.waitForSelector(".wr-table");
    const pairRows = await p.evaluate(() => { const num = (t) => { const m = t.match(/(\d+)勝(\d+)敗/); return m ? [+m[1], +m[2]] : [0, 0]; }; return { di: document.querySelectorAll(".di-table").length, h: [...document.querySelectorAll("#pstats-body h2")].map((h) => h.innerText).join("/"), rows: [...document.querySelectorAll(".wr-table tbody tr.sch-row")].map((tr) => ({ ids: tr.querySelector(".pair-link").dataset.ids.split("+"), wl: num(tr.children[3].innerText) })) }; });
    ok(pairRows.di === 0 && pairRows.h === "ダブルスの勝率" && pairRows.rows.length > 0, `${w}: ダブルス(ペア)はペアの表だけ(${pairRows.rows.length}組)`);
    await p.click('[data-action="pview"][data-view="dindiv"]'); await p.waitForSelector(".di-table");
    const h2 = await p.evaluate(() => [...document.querySelectorAll("#pstats-body h2")].map((h) => h.innerText).join("/") + "|" + document.querySelectorAll("#pstats-body .wr-table:not(.di-table)").length + "|" + !!document.querySelector('#pstats-body [data-action="wr-mode"]'));
    ok(h2 === "ダブルスの個人の勝率|0|true", `${w}: ダブルス(個人)は個人の表だけ・並べ方の切り替えあり(${h2})`);
    // 2. 個人の数 = その人が入ったペアの行の合計(ペアのタブの表と比べる)
    const S = await p.evaluate((pairRowsIn) => {
      const num = (t) => { const m = t.match(/(\d+)勝(\d+)敗/); return m ? [+m[1], +m[2]] : [0, 0]; };
      const pairRows = pairRowsIn;
      const sum = {}; pairRows.forEach((r) => r.ids.forEach((id) => { const s = (sum[id] = sum[id] || [0, 0]); s[0] += r.wl[0]; s[1] += r.wl[1]; }));
      const ind = [...document.querySelectorAll(".di-table tbody tr.sch-row")].map((tr) => ({ id: tr.querySelector(".plink").dataset.id, wl: num(tr.children[4].innerText), games: +tr.children[3].innerText }));
      const bad = ind.filter((r) => !sum[r.id] || sum[r.id][0] !== r.wl[0] || sum[r.id][1] !== r.wl[1] || r.games !== r.wl[0] + r.wl[1]);
      return { n: ind.length, np: Object.keys(sum).length, bad: bad.length, rk: document.querySelectorAll(".di-table .rk-group").length, hd: [...document.querySelectorAll(".di-table thead th")].map((x) => x.innerText.replace(" ▼", "")).join(",") };
    }, pairRows.rows);
    ok(S.n > 0 && S.n === S.np && S.bad === 0, `${w}: 個人の勝敗は、その人のペアの行を足した数と全員一致(${S.n}人)`);
    ok(S.hd === "順位,選手,組んだ人,試合,全日,1日目,2日目" && !S.hd.includes("ランク"), `${w}: 列 ${S.hd}(ランクの列はなし)`);
    ok(S.rk > 0, `${w}: ランク別のときは個人の表もランクのグループで並ぶ(${S.rk}グループ)`);
    // 3. 日の見出しで並べかえ
    await p.click('.di-table [data-action="disort"][data-k="d2"]'); await p.waitForTimeout(200);
    await p.click('[data-action="wr-mode"][data-m="rate"]'); await p.waitForTimeout(200);
    const so = await p.evaluate(() => { const v = [...document.querySelectorAll(".di-table tbody tr.sch-row")].map((tr) => { const t = tr.children[6].innerText; const m = t.match(/(\d+)%/); return m ? +m[1] : -1; }); return { sorted: v.every((x, i) => i === 0 || v[i - 1] >= x), grp: document.querySelectorAll(".di-table .rk-group").length, pairSort: App.ui.pPairSort || "all" }; });
    ok(so.sorted && so.grp === 0, `${w}: 「2日目」を押すと2日目の勝率の高い順、勝率の順ではグループなし`);
    ok(so.pairSort === "all", `${w}: 個人の表の並べかえはペアの表の並び順を変えない`);
    // 4. 名前を押すとその人の試合の一覧
    await p.click(".di-table tbody .plink"); await p.waitForSelector('[data-action="pplayer-close"]');
    ok(true, `${w}: 名前を押すとその人のページが開く`); await p.click('[data-action="pplayer-close"]'); await p.waitForTimeout(150);
    // 5. 組み替えの例: 4人で3回転、毎回ちがう相手と組む
    const R = await p.evaluate(() => {
      const e = App.ev(), [A, B, C, D] = e.players.slice(0, 4).map((x) => x.id), nm = (id) => e.players.find((x) => x.id === id).name;
      const mk = (a, b, g) => ({ id: Math.random().toString(36).slice(2), a, b, g, win: null, court: 1 });
      e.practice.rounds = [
        { id: "r1", day: 1, matches: [mk([A, B], [C, D], [[15, 5], [15, 6]])] },
        { id: "r2", day: 1, matches: [mk([A, C], [B, D], [[5, 15], [6, 15]])] },
        { id: "r3", day: 1, matches: [mk([A, D], [B, C], [[15, 8], [15, 9]])] },
      ];
      App.ui.pSchool = ""; App.ui.q = ""; App.render();
      const row = (id) => { const tr = [...document.querySelectorAll(".di-table tbody tr.sch-row")].find((t) => t.querySelector(".plink").dataset.id === id); return tr ? [...tr.children].slice(2).map((x) => x.innerText.replace(/\s+/g, " ").trim()).join("|") : null; };
      App.ui.pView = "doubles"; App.render(); const pairs = document.querySelectorAll(".wr-table tbody tr.sch-row").length; App.ui.pView = "dindiv"; App.render();
      return { A: row(A), B: row(B), C: row(C), D: row(D), pairs, first: document.querySelector(".di-table tbody tr.sch-row .plink").innerText, nA: nm(A), nC: nm(C) };
    });
    ok(R.pairs === 6, `${w}: 組み替えの例: ペアの表は6組のまま(${R.pairs})`);
    ok(/^3人\|3\|67%/.test(R.A) && /^3人\|3\|67%/.test(R.B) && /^3人\|3\|67%/.test(R.D) && /^3人\|3\|0%/.test(R.C), `${w}: 組み替えの例: 3人は2勝1敗67%、1人は0勝3敗(A ${R.A} / C ${R.C})`);
    ok(/2勝1敗/.test(R.A) && /0勝3敗/.test(R.C), `${w}: 勝敗の数も出る`);
    // 6. PDF(印刷)
    const P = await p.evaluate(() => { window.dispatchEvent(new Event("beforeprint")); const a = document.querySelector("#print-area"); return { sub: a.innerText.includes("ダブルスの個人の勝率"), t: a.querySelectorAll(".di-table").length, pt: a.querySelectorAll(".wr-table:not(.di-table)").length, btn: a.querySelectorAll("button").length, rk: /ランク\d/.test(a.innerText) }; });
    ok(P.sub && P.t === 1 && P.pt === 0 && P.btn === 0, `${w}: ダブルス(個人)のPDFは個人の表だけで、押せるところはない`);
    ok(!P.rk, `${w}: 勝率の順のPDFにはランクが出ない`);
    await p.evaluate(() => { window.dispatchEvent(new Event("afterprint")); App.render(); });
    // 7. 学校でしぼる
    await p.evaluate(() => App.A.sample({ dataset: { type: "demo" } })); await p.waitForTimeout(500);
    const F = await p.evaluate(() => { App.ui.tab = "pstats"; App.ui.pView = "dindiv"; const e = App.ev(), s = e.players[0].school; App.ui.pSchool = s; App.render(); const ids = new Set(e.players.filter((x) => x.school === s).map((x) => x.id)); const r = [...document.querySelectorAll(".di-table tbody tr.sch-row .plink")].map((b) => b.dataset.id); App.ui.pSchool = ""; App.render(); return { n: r.length, all: r.every((id) => ids.has(id)), s }; });
    ok(F.n > 0 && F.all, `${w}: 学校でしぼると、その学校の選手だけ(${F.s} ${F.n}人)`);
    // 8. 選手の画面(選手用コード)の勝率は今までどおり(個人の表は足していない・ランクなし)
    const st = await p.evaluate(() => App.studentWinHTML(App.ev()));
    ok(!st.includes("di-table") && !st.includes("rk-group") && st.includes("ダブルスの勝率"), `${w}: 選手の画面の勝率は今までどおり`);
    // 9. 横にはみ出さない
    const ov = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    ok(ov <= 0, `${w}: 画面が横にはみ出さない(${ov})`);
    await p.evaluate(() => { App.ui.wrMode = "rank"; App.render(); }); await p.waitForTimeout(200);
    await p.$eval(".di-table", (t) => t.closest("section").scrollIntoView());
    await p.screenshot({ path: `dindiv-${w}.png` });
    ok(errs.length === 0, `${w}: 画面のエラーなし ` + errs.join(" / "));
    await p.close();
  }
  console.log(ng ? `NG ${ng}件` : "全部OK"); await br.close();
})().catch((e) => { console.log("NG 例外 " + e.message); process.exit(1); });
