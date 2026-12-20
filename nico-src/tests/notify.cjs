// 大会: 届いた点数の知らせ・タイムテーブルの遅れと組み直し
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  for (const W of [1280, 390]) {
    const p = await (await br.newContext({ viewport: { width: W, height: 900 } })).newPage(); await require("./_allsec.js")(p); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
    await p.addInitScript(() => { window.print = () => {}; try { sessionStorage.setItem("nico-splash", "1"); } catch (e) {} });
    await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(300);
    await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
    await p.click('[data-action="sample-taikai"]'); await p.waitForTimeout(300);
    // 男子Sの決勝を消してから、サーバーから決勝の点数が届いたことにする(Store.apply)
    const r = await p.evaluate(() => {
      const e = Object.values(App.events()).find((x) => x.cat === "男子シングルス");
      const st = Core.bracketState(e); const n = Core.bracketMatches(st).find((x) => x.r === st.rounds.length && !x.isThird);
      delete e.bracket.results[n.mid]; App.Store.save(e); App.render();
      const d = JSON.parse(JSON.stringify(e)); d.bracket.results[n.mid] = { a: n.a, b: n.b, g: [[15, 9], [15, 11]] }; d.updatedAt = Date.now() + 1000;
      App.Store.apply(e.id, d, 99); App.render();
      return { mid: n.mid };
    });
    await p.waitForTimeout(200);
    const t = await p.evaluate(() => document.querySelector(".toast") && document.querySelector(".toast").textContent);
    ok(/点数が届きました: 男子シングルス 第32試合/.test(t || ""), `${W}: 届いたら知らせる ${t}`);
    ok((await p.textContent('[data-action="inlog-open"]')).includes("1"), `${W}: 「届いた点数」に1件の印`);
    await p.click('[data-action="inlog-open"]'); await p.waitForTimeout(150);
    const li = await p.textContent(".inlog li");
    ok(/決勝/.test(li) && /の勝ち/.test(li) && /15-9、15-11/.test(li), `${W}: 一覧 ${li.replace(/\s+/g, " ")}`);
    await p.screenshot({ path: `/tmp/inlog-${W}.png` });
    await p.click('[data-action="inlog-close"]'); await p.waitForTimeout(100);
    ok(!(await p.textContent('[data-action="inlog-open"]')).match(/\d/), `${W}: 見たら印が消える`);
    // 同じ形がもう一度届いても(自分の保存の返事など)知らせない
    await p.evaluate(() => { const e = Object.values(App.events()).find((x) => x.cat === "男子シングルス"); const d = JSON.parse(JSON.stringify(e)); d.updatedAt = Date.now() + 2000; App.Store.apply(e.id, d, 100); });
    ok((await p.evaluate(() => JSON.parse(localStorage.getItem("nico-inlog:" + App.ui.taikaiId)).length)) === 1, `${W}: 同じ点数では増えない`);
    // 表で見る
    await p.click('[data-action="inlog-open"]'); await p.click('.inlog [data-action="run-open"]'); await p.waitForTimeout(250);
    ok(await p.evaluate(() => App.ui.view === "event" || !!document.querySelector(".bracket, .bk")), `${W}: 「表で見る」で種目の画面へ`);
    await p.evaluate(() => { App.ui.view = "taikai"; App.render(); });
    // タイムテーブルの遅れ: 男子Sの準決勝からあとを消して残りを作り、終わった試合の時刻を予定より30分あとにする
    await p.evaluate(() => {
      const e = Object.values(App.events()).find((x) => x.cat === "男子シングルス"); const st = Core.bracketState(e);
      Core.bracketMatches(st).filter((n) => n.r >= st.rounds.length - 1 || n.isThird).forEach((n) => delete e.bracket.results[n.mid]); App.Store.save(e);
      App.ui.tkPlanOpen = true;
      const tid = App.ui.taikaiId, sh = Object.values(App.events()).find((x) => x.tkShell && x.taikai.id === tid);
      const now = new Date(); sh.plan = { start: `${String(now.getHours() - 2).padStart(2, "0")}:00`, courts: 8, matchMin: 20, teamMin: 60 }; App.Store.save(sh);
      App.render();
    });
    const base = await p.evaluate(() => { const tid = App.ui.taikaiId; return App.tkMatchesOf(tid).filter((m) => m.done).length; });
    // 予定の終わりは、まだ組み直していない表から読む
    await p.evaluate(() => {
      const rows = [...document.querySelectorAll(".plan-t tbody tr")];
      const tid = App.ui.taikaiId, ms = App.tkMatchesOf(tid);
      // 表の順に、終わっている試合に「予定の開始+20分+30分」を終わった時刻として入れる
      const t0 = new Date(); t0.setHours(t0.getHours() - 2, 0, 0, 0);
      ms.filter((m) => m.done).forEach((m) => { m.e.fin = m.e.fin || {}; });
      const plan = App.__plan || null;
    });
    const dl = await p.evaluate(() => {
      const tid = App.ui.taikaiId;
      // planOf は外に出ていないので、表の行(開始・種目・試合)から予定の終わりを作る
      const rows = [...document.querySelectorAll(".plan-t tbody tr")].map((tr) => [...tr.children].map((td) => td.textContent));
      const day = new Date(); const at = (s) => { const [h, m] = s.split(":").map(Number); const d = new Date(day); d.setHours(h, m, 0, 0); return d.getTime(); };
      const ms = App.tkMatchesOf(tid);
      ms.filter((m) => m.done).forEach((m) => {
        const no = typeof m.num === "number" ? `第${m.num}試合` : String(m.num);
        const row = rows.find((r) => r[2] === (m.e.cat || "") && r[3].startsWith(no + " "));
        if (row) { m.e.fin = m.e.fin || {}; m.e.fin[m.k] = at(row[0]) + (m.e.type === "team" ? 60 : 20) * 60000 + 30 * 60000; }
      });
      Object.values(App.events()).forEach((e) => e.taikai && !e.tkShell && App.Store.save(e));
      App.render();
      return App.tkDelay(tid);
    });
    await p.waitForTimeout(150);
    ok(dl === 30 && /予定より約30分遅れ/.test(await p.textContent(".plan-dl")), `${W}: 遅れの目安 ${dl}分`);
    const total = await p.evaluate(() => App.tkMatchesOf(App.ui.taikaiId).length);
    const left = await p.evaluate(() => App.tkMatchesOf(App.ui.taikaiId).filter((m) => !m.done && !m.live).length);
    await p.check('[data-change="plan-now"]'); await p.waitForTimeout(200);
    const re = await p.evaluate(() => { const rows = [...document.querySelectorAll(".plan-t tbody tr")].map((tr) => tr.children[0].textContent); const n = new Date(); const nowM = n.getHours() * 60 + n.getMinutes(); return { n: rows.length, minOk: rows.every((s) => { const [h, m] = s.split(":").map(Number); return h * 60 + m >= nowM - 1; }) }; });
    ok(re.n === left && re.n < total && re.minOk, `${W}: 今から組み直す 残り${re.n}試合(全${total})・全部今より後`);
    await p.click('[data-action="plan-print"]'); await p.waitForTimeout(150);
    ok(/組み直し/.test(await p.textContent("#print-area .tk-psub")) && (await p.$$("#print-area .tk-pt tbody tr")).length === left, `${W}: 組み直した表を印刷`);
    await p.evaluate(() => window.dispatchEvent(new Event("afterprint")));
    ok(!errs.length, `${W}: エラーなし ` + errs.join(" / "));
  }
  await br.close(); console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
})();
