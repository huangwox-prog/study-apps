// 大会の便利な機能: 呼び出しの文・会場用の表示・タイムテーブル・複製・全部の結果
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  for (const W of [1280, 390]) {
    const p = await (await br.newContext({ viewport: { width: W, height: 900 } })).newPage(); await require("./_allsec.js")(p); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
    await p.addInitScript(() => { window.print = () => {}; try { sessionStorage.setItem("nico-splash", "1"); } catch (e) {} });
    await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(400);
    await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
    await p.click('[data-action="sample-taikai"]'); await p.waitForTimeout(300);
    // 男子Sの準決勝・決勝・3位決定戦の結果を消して、呼べる試合を作る
    await p.evaluate(() => { const e = Object.values(App.events()).find((x) => x.cat === "男子シングルス"); const st = Core.bracketState(e); Core.bracketMatches(st).filter((n) => n.r >= st.rounds.length - 1 || n.isThird).forEach((n) => delete e.bracket.results[n.mid]); App.Store.save(e); App.render(); });
    await p.waitForTimeout(200);
    // 1) 呼び出しの文
    const row = await p.$(".run .run-list >> nth=1 >> .run-row");
    await (await row.$("input.court-in")).fill("3"); await (await row.$('[data-action="run-start"]')).click(); await p.waitForTimeout(250);
    const call = await p.$eval(".call-bar .call-tx", (x) => x.textContent).catch(() => "");
    ok(/第3コート、男子シングルス、第\d+試合、準決勝。.+さん。対、.+さん。第3コートに入ってください。/.test(call), `${W}: 試合開始で呼び出しの文 ${call}`);
    ok(await p.$('.call-bar [data-action="call-say"]'), `${W}: 読み上げボタン`);
    await p.click('[data-action="call-close"]'); await p.waitForTimeout(100);
    await p.click('.run .run-row.is-live [data-action="call-show"]'); await p.waitForTimeout(100);
    ok(/第3コート/.test(await p.$eval(".call-bar .call-tx", (x) => x.textContent)), `${W}: 試合中の「呼び出し」でもう一度出せる`);
    // 2) 会場用の大きな表示
    await p.click('[data-action="board-open"]'); await p.waitForTimeout(200);
    const bd = await p.evaluate(() => ({ courts: document.querySelectorAll("#tk-board .bd-court").length, no: document.querySelector("#tk-board .bd-no")?.firstChild.textContent, next: document.querySelectorAll("#tk-board .bd-next li").length }));
    ok(bd.courts === 1 && bd.no === "3" && bd.next >= 1, `${W}: 会場用の表示に試合中のコートと次の試合 ${JSON.stringify(bd)}`);
    await p.screenshot({ path: `/tmp/board-${W}.png` });
    await p.click('#tk-board [data-action="board-close"]'); await p.waitForTimeout(100);
    ok(!(await p.$("#tk-board")), `${W}: 閉じられる`);
    // 3) タイムテーブル
    await p.evaluate(() => { App.ui.tkPlanOpen = true; App.render(); }); await p.waitForTimeout(200);
    const plan = await p.evaluate(() => {
      const rows = [...document.querySelectorAll(".plan-t tbody tr")].map((tr) => [...tr.children].map((td) => td.textContent));
      const total = App.tkMatchesOf(App.ui.taikaiId).length;
      const mins = rows.map((r) => { const [h, m] = r[0].split(":").map(Number); return h * 60 + m; });
      const sorted = mins.every((m, i) => !i || m >= mins[i - 1]);
      // 同じ時刻・同じコートが2つないか
      const slot = new Set(); let dup = 0; rows.forEach((r) => { const k = r[0] + "|" + r[1]; if (slot.has(k)) dup++; slot.add(k); });
      return { n: rows.length, total, sorted, dup, first: rows[0], maxCourt: Math.max(...rows.map((r) => +r[1])) };
    });
    ok(plan.n === plan.total && plan.sorted && plan.dup === 0 && plan.maxCourt <= 8 && plan.first[0] === "9:00", `${W}: タイムテーブル ${plan.n}/${plan.total}試合・時刻順・コート8面 ${plan.first}`);
    await p.fill('[data-change="plan"][data-k="courts"]', "4"); await p.press('[data-change="plan"][data-k="courts"]', "Tab"); await p.waitForTimeout(200);
    ok(await p.evaluate(() => Math.max(...[...document.querySelectorAll(".plan-t tbody tr td:nth-child(2)")].map((x) => +x.textContent)) === 4), `${W}: コート数を4にすると4面で組む`);
    await p.click('[data-action="plan-print"]'); await p.waitForTimeout(200);
    ok((await p.$$("#print-area .tk-pt tbody tr")).length === plan.total, `${W}: タイムテーブルを印刷`);
    await p.evaluate(() => window.dispatchEvent(new Event("afterprint")));
    // 4) 全部の結果
    const rows = await p.evaluate(() => App.tkAllRows(App.ui.taikaiId));
    ok(rows.length > 40 && rows[0][0] === "種目" && rows.some((r) => /^\d+-\d+$/.test(r[8])), `${W}: 全部の結果の表 ${rows.length - 1}行 例:${rows[1].join("/")}`);
    // 5) 複製
    await p.click('[data-action="tk-copy"]'); await p.waitForTimeout(300);
    const cp = await p.evaluate(() => { const t = App.tkInfo(App.ui.taikaiId); return { name: t.name, cats: t.kids.map((k) => k.cat).join("/"), players: t.kids.reduce((s, k) => s + k.players.length, 0), fmt: (t.kids.find((k) => k.type === "team") || {}).teamFmt }; });
    ok(/\(コピー\)$/.test(cp.name) && cp.cats === "男子シングルス/女子ダブルス/男子団体" && cp.players === 0 && cp.fmt === "1d2s", `${W}: 複製 ${JSON.stringify(cp)}`);
    ok(!errs.length, `${W}: エラーなし ` + errs.join(" / "));
  }
  await br.close(); console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
})();
