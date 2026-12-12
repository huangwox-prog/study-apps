// 成績: ダブルスのペアの名前を押すと、そのペアの試合(相手・点数・勝ち負け)が出る / 成績の画面のマーキング / 「学校・チーム」の表記
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  for (const w of [1280, 390]) {
    const p = await br.newPage({ viewport: { width: w, height: 900 } }); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
    await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(400);
    await p.evaluate(() => { localStorage.clear(); }); await p.reload(); await p.waitForTimeout(400);
    await p.evaluate(() => App.A.sample({ dataset: { type: "demo" } })); await p.waitForTimeout(500);
    await p.evaluate(() => { App.ui.tab = "pstats"; App.ui.pView = "doubles"; App.render(); }); await p.waitForSelector(".wr-table");
    ok((await p.textContent(".sch-pick")).includes("学校・チームでしぼる") && (await p.textContent(".sch-pick select")).includes("全部の学校・チーム"), `${w}: 『学校・チームでしぼる』『全部の学校・チーム』`);
    await p.click('[data-action="pview"][data-view="doubles"]'); await p.waitForTimeout(200);
    ok(!(await p.textContent(".wr-table tbody")).includes("ペア"), `${w}: ペアの名前の横に「ペア」は付かない`);
    const first = await p.$eval(".wr-table tbody .pair-link", (b) => ({ ids: b.dataset.ids, name: b.innerText.trim(), row: b.closest("tr").children[2].innerText.trim() }));
    await p.click(".wr-table tbody .pair-link"); await p.waitForSelector('[data-action="ppair-close"]');
    const M = await p.evaluate((ids) => {
      const e = App.ev(), [x, y] = ids.split("+"); let n = 0, w = 0, l = 0;
      e.practice.rounds.forEach((r) => r.matches.forEach((m) => ["a", "b"].forEach((sd) => { const s = m[sd].filter(Boolean); if (s.length === 2 && s.includes(x) && s.includes(y)) { n++; const o = Core.pOutcome(e, m); if (o.winner) o.winner === sd ? w++ : l++; } })));
      const mo = document.querySelector('[data-action="ppair-close-bg"]');
      return { n, w, l, rows: mo.querySelectorAll("tbody tr").length, h: mo.querySelector("h2").innerText, txt: mo.innerText, win: mo.querySelectorAll(".chip-ok").length - 1 };
    }, first.ids);
    ok(M.h === first.name, `${w}: 見出しはペアの2人の名前 ${M.h}`);
    ok(M.rows === M.n && M.n > 0, `${w}: そのペアの試合が全部出る(${M.rows}試合)`);
    ok(M.txt.includes(`${M.w}勝`) && M.txt.includes(`${M.l}敗`) && M.win === M.w, `${w}: 勝ち負けの数が合う ${M.w}勝${M.l}敗`);
    ok(/vs /.test(M.txt) && /\d+-\d+/.test(M.txt), `${w}: 相手と点数が出る`);
    await p.click('[data-action="ppair-close-bg"] tbody .plink'); await p.waitForSelector('[data-action="pplayer-close"]');
    ok(!(await p.$('[data-action="ppair-close"]')), `${w}: 相手の名前を押すと、その人のページに切り替わる`);
    await p.click('[data-action="pplayer-close"]');
    await p.click(".wr-table tbody .pair-link"); await p.waitForSelector('[data-action="ppair-close"]'); await p.keyboard.press("Escape"); await p.waitForTimeout(150);
    ok(!(await p.$('[data-action="ppair-close"]')), `${w}: Escで閉じる`);
    // 成績の画面のマーキング
    const s0 = await p.$eval('[data-action="mark-school"]', (c) => c.dataset.s);
    await p.click('.school-legend [data-action="mark-school"]'); await p.waitForTimeout(200);
    const mk = await p.evaluate((s) => { const e = App.ev(), ids = new Set(e.players.filter((x) => x.school === s).map((x) => x.id)); const n = [...document.querySelectorAll("#pstats-body [data-pid]")]; return { on: n.filter((x) => x.classList.contains("is-mine")).every((x) => ids.has(x.dataset.pid)), cnt: n.filter((x) => x.classList.contains("is-mine")).length, chk: document.querySelector('.school-legend [data-action="mark-school"]').checked }; }, s0);
    ok(mk.chk && mk.cnt > 0 && mk.on, `${w}: 成績の画面で「${s0}」にマーキングすると、その学校・チームの名前だけ塗られる(${mk.cnt}か所)`);
    await p.click('.school-legend [data-action="mark-school"]'); await p.waitForTimeout(200);
    ok((await p.$$("#pstats-body .is-mine")).length === 0, `${w}: もう一度押すと外れる`);
    if (w === 390) await p.screenshot({ path: "pairpage.png" });
    ok(errs.length === 0, `${w}: 画面のエラーなし ` + errs.join(" / "));
    await p.close();
  }
  console.log(ng ? `NG ${ng}件` : "全部OK"); await br.close();
})().catch((e) => { console.log("NG 例外 " + e.message); process.exit(1); });
