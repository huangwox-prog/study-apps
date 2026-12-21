// 「ランクを隠す」ボタン: 先生の画面を選手に見せる・テレビに映すときに、ランクが1つも見えないこと
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  for (const w of [1024, 390]) {
    const p = await (await br.newContext({ viewport: { width: w, height: 1200 } })).newPage();
    const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("dialog", (d) => d.accept());
    await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(400);
    await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
    await p.evaluate(() => { window.print = () => {}; App.A.sample({ dataset: { type: "demo" } }); }); await p.waitForTimeout(600);
    // 見えている文字にランクが出ているか(display:none は innerText に入らない)
    const seen = () => p.evaluate(() => {
      const t = document.querySelector("main").innerText;
      const vis = [...document.querySelectorAll("main .lvpick, main .lv, main .rk, main .rk-group, main .pair-rank-cell")].filter((n) => n.offsetParent !== null).length;
      return { rk: /ランク\s*[0-9]|ランク別|ランク順|ペアのランク/.test(t) ? (t.match(/.{0,12}(ランク\s*[0-9]|ランク別|ランク順|ペアのランク).{0,8}/) || [""])[0] : "", vis };
    });
    const views = [["players", null], ["rounds", null], ["pstats", "singles"], ["pstats", "doubles"]];
    const go = (tab, v) => p.evaluate(([tab, v]) => { App.ui.tab = tab; if (v) App.ui.pView = v; App.ui.wrMode = "rank"; App.render(); }, [tab, v]);
    // 隠す前は、ランクが見える(テストが空振りしていない確かめ)
    let before = 0;
    for (const [tab, v] of views) { await go(tab, v); await p.waitForTimeout(150); const s = await seen(); if (s.rk || s.vis) before++; }
    ok(before === views.length, `${w}: 隠す前は、どの画面にもランクが出る (${before}/${views.length})`);
    ok(await p.isVisible('[data-action="hide-rk"]'), `${w}: 「ランクを隠す」ボタンがある`);
    await p.click('[data-action="hide-rk"]'); await p.waitForTimeout(200);
    ok(await p.evaluate(() => document.documentElement.dataset.hiderk === "1" && App.hideRk), `${w}: 押すと隠す状態になる`);
    ok(/ランクを隠しています/.test(await p.textContent("main")), `${w}: 隠していることが画面に出る`);
    for (const [tab, v] of views) {
      await go(tab, v); await p.waitForTimeout(150);
      const s = await seen();
      ok(!s.rk && s.vis === 0, `${w}: 隠したとき「${tab}${v ? "・" + v : ""}」にランクが見えない ${s.rk ? "(" + s.rk + ")" : ""}${s.vis ? " 部品" + s.vis : ""}`);
    }
    // 勝率: ランク別のまとまりにしない(勝率の順になる)・並べ方の切り替えも出ない
    await go("pstats", "singles");
    ok(!(await p.$('[data-action="wr-mode"]')) && !(await p.$("tr.rk-group")), `${w}: 勝率は勝率の順だけ(ランク別の切り替え・まとまりがない)`);
    // PDF も勝率の順
    await p.click('[data-action="print-practice"]'); await p.waitForTimeout(200);
    await p.evaluate(() => dispatchEvent(new Event("beforeprint")));
    const pt = await p.evaluate(() => document.querySelector("#print-area").innerText);
    ok(pt.length > 50 && !/ランク/.test(pt), `${w}: 隠しているときのPDFにもランクが出ない`);
    // 対戦の画面の「別の人と組む」の候補(・ランクの数字)
    // 開き直しても隠したまま
    await p.reload(); await p.waitForTimeout(500);
    await p.evaluate(() => { window.print = () => {}; if (!App.events().length) App.A.sample({ dataset: { type: "demo" } }); else { App.setCurrent(App.events()[0].id); App.ui.view = "event"; App.render(); } }); await p.waitForTimeout(200);
    ok(await p.evaluate(() => document.documentElement.dataset.hiderk === "1" && App.hideRk), `${w}: 開き直しても隠したまま`);
    await go("players"); await p.waitForTimeout(150);
    ok(!(await seen()).rk, `${w}: 開き直したあとも選手の画面にランクが出ない`);
    // マイ選手の画面(ログインなしでは中身がないので、隠すCSSが効くかだけ)
    // 出す
    await p.click('[data-action="hide-rk"]'); await p.waitForTimeout(200);
    const s2 = await seen();
    ok(!App_hidden(await p.evaluate(() => !!App.hideRk)) && (s2.rk || s2.vis), `${w}: もう一度押すとランクが戻る`);
    ok(await p.evaluate(() => localStorage.getItem("nico-hide-rank") === null), `${w}: 戻すと覚えた印も消える`);
    ok(!errs.length, `${w}: エラーなし ${errs.join(" / ")}`);
  }
  await br.close();
  console.log(ng ? `NG ${ng}` : "ALL OK");
  process.exit(ng ? 1 : 0);
})();
function App_hidden(v) { return v; }
