// 大会の選手用ページ(見るだけ): 全種目の組み合わせ・名前で自分の試合・リーグの順位。点数欄はない
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  for (const W of [1280, 390]) {
    const p = await (await br.newContext({ viewport: { width: W, height: 1000 } })).newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
    await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(400);
    await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
    await p.click('[data-action="sample-taikai"]'); await p.waitForTimeout(400);
    ok(await p.$('[data-action="tk-share"]'), `${W}: 大会の画面に選手用コードのボタン`);
    const d = await p.evaluate(() => {
      const all = Object.values(App.events()), sh = all.find((e) => e.tkShell);
      const kids = all.filter((e) => !e.tkShell && e.taikai && e.taikai.id === sh.taikai.id).sort((a, b) => (a.catOrder || 0) - (b.catOrder || 0));
      return { kind: "taikai", name: sh.taikai.name, venue: sh.taikai.venue, date: sh.date, kids: JSON.parse(JSON.stringify(kids)) };
    });
    await p.evaluate((d) => window.Share._tkTest(d), d); await p.waitForTimeout(200);
    const tabs = await p.$$eval(".tk-tabs .tab", (a) => a.map((x) => x.textContent));
    ok(tabs.length === 3, `${W}: 種目のタブ ${tabs}`);
    ok((await p.$$(".tks-m")).length >= 16, `${W}: 男子シングルスの試合が並ぶ ${(await p.$$(".tks-m")).length}`);
    const g1 = await p.$$eval(".tks-m.is-done .glines", (x) => x.map((y) => [...y.querySelectorAll(".gl")].map((g) => [...g.querySelectorAll("b")].map((b) => b.textContent).join("-")).join("  ")));
    ok(g1.length > 0 && g1.every((t) => /^\d+-\d+(  \d+-\d+)*$/.test(t)), `${W}: 終わった試合に1ゲームずつの点数 ${g1[0]}`);
    ok((await p.$$(".tks input:not(#tks-q), .sh-court, [data-sh='edit']")).length === 0, `${W}: 点数・コートの入力欄はない`);
    const nm = d.kids[0].players[0].name;
    await p.fill("#tks-q", nm); await p.waitForTimeout(200);
    const hits = await p.$$eval(".tks-m", (r) => r.map((x) => x.innerText));
    ok(hits.length >= 1 && hits.every((x) => x.includes(nm)), `${W}: 名前で自分の試合 ${hits.length}件`);
    await p.fill("#tks-q", ""); await p.waitForTimeout(150);
    await p.click(".tk-tabs .tab >> nth=1"); await p.waitForTimeout(150);
    ok((await p.$$(".tks-st tr")).length === 16, `${W}: 女子ダブルスのリーグ順位`);
    const ln = await p.textContent(".tks-st .tks-nb"); await p.click(".tks-st .tks-nb"); await p.waitForTimeout(150);
    ok((await p.$$eval(".tks-m", (r) => r.map((x) => x.textContent))).every((x) => x.includes(ln)) && (await p.textContent(".tks-wl")).includes(ln), `${W}: リーグ順位の名前を押すと、その組の試合と勝ち負け(${ln})`);
    await p.fill("#tks-q", ""); await p.waitForTimeout(150); await p.click(".tk-tabs .tab >> nth=0"); await p.waitForTimeout(150);
    const cn = await p.evaluate(() => { const g = document.querySelector(".tks-bk .btap"); g.dispatchEvent(new MouseEvent("click", { bubbles: true })); return g.dataset.nm; }); await p.waitForTimeout(150);
    ok((await p.textContent(".tks-wl")).includes(cn), `${W}: トーナメント表の優勝の名前を押すと、その人の試合(${cn})`);
    await p.fill("#tks-q", ""); await p.waitForTimeout(150);
    await p.click(".tk-tabs .tab >> nth=2"); await p.waitForTimeout(150);
    ok((await p.$$(".tks-m")).length >= 1, `${W}: 団体戦の試合`);
    if (W === 390) await p.screenshot({ path: "/tmp/tkshare.png" });
    ok(!errs.length, `${W}: エラーなし ` + errs.join(" / "));
  }
  await br.close(); console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
})();
