// 大会の左のメニュー: iPad・パソコンは左のメニューで欄を切り替える / スマホは今までどおり縦に全部
const BR = process.env.BROWSER === "webkit" ? "webkit" : "chromium";
const PW = require(BR === "webkit" ? "/tmp/wk/node_modules/playwright" : process.env.PLAYWRIGHT || "playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const srv = http.createServer((q, r) => { const f = path.join(__dirname, "site", q.url.split("?")[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": f.endsWith(".js") ? "text/javascript" : "text/html" }); r.end(d); }); }).listen(8794);
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = BR === "webkit" ? await PW.webkit.launch() : await PW.chromium.launch({ executablePath: process.env.CHROME, args: ["--no-sandbox"] });
  for (const [W, H] of [[1280, 860], [820, 1180], [390, 844]]) {
    const p = await (await br.newContext({ viewport: { width: W, height: H } })).newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
    await p.goto("http://localhost:8794/clear/plain.html"); await p.waitForTimeout(3000);
    await p.evaluate(() => { App.A["sample-taikai"](); const e = Object.values(App.events()).find((x) => x.cat === "男子シングルス"); e.bracket.results = {}; e.fin = {}; App.Store.save(e); App.render(); });
    await p.waitForTimeout(400);
    const shown = () => p.evaluate(() => [...document.querySelectorAll(".tk-sec")].filter((x) => x.getBoundingClientRect().height > 0).map((x) => x.dataset.sec));
    if (W >= 800) {
      ok(await p.isVisible(".tk-side") && !(await p.isVisible(".tk-tabs")), `${W}: 左のメニューが出て、上の種目タブは出ない`);
      ok(JSON.stringify(await shown()) === '["kids"]' && (await p.isVisible(".tk-hero")), `${W}: はじめは「大会と実施種目」だけ(大会名も)`);
      const keys = await p.$$eval(".tk-side-b[data-sec]", (b) => b.map((x) => x.dataset.sec));
      ok(keys.join(",") === "kids,run,reception,plan,bulk,entry,share,print,settings" || keys.length >= 7, `${W}: メニューの項目 ${keys.join(",")}`);
      for (const k of keys) {
        await p.click(`.tk-side-b[data-sec="${k}"]`); await p.waitForTimeout(150);
        const s = await shown();
        const one = s.length === 1 && s[0] === k;
        const on = await p.$eval(`.tk-side-b[data-sec="${k}"]`, (b) => b.classList.contains("on") && b.getAttribute("aria-current") === "page");
        ok(one && on, `${W}: 「${k}」を押すと、その欄だけ出て、メニューに印 (${s.join(",")})`);
      }
      await p.click('.tk-side-b[data-sec="plan"]'); await p.waitForTimeout(150);
      ok(await p.$eval("details[data-plan]", (d) => d.open), `${W}: タイムテーブルは開いた形で出る`);
      ok(!(await p.isVisible(".tk-hero")), `${W}: ほかの欄では大会名の大きな枠は出さない(内容がすぐ見える)`);
      // 試合の進行: 赤い数字(試合中)
      await p.click('.tk-side-b[data-sec="run"]'); await p.waitForTimeout(150);
      await p.evaluate(() => { const b = document.querySelector('.run [data-action="tk-start"], .run [data-action="run-start"]'); const i = document.querySelector(".run input.court-in, .run input[type=text], .run input[inputmode]"); if (i) { i.value = "1"; i.dispatchEvent(new Event("input", { bubbles: true })); i.dispatchEvent(new Event("change", { bubbles: true })); } if (b) b.click(); });
      await p.waitForTimeout(300);
      // 種目へ移って、また戻る
      await p.click('.tk-side-k:has-text("女子ダブルス")'); await p.waitForTimeout(300);
      ok(await p.evaluate(() => App.ui.view === "event" && App.ev().cat === "女子ダブルス"), `${W}: メニューの種目を押すと、その種目へ`);
      ok(await p.isVisible(".tk-side") && (await p.$eval('.tk-side-k:has-text("女子ダブルス")', (b) => b.classList.contains("on"))), `${W}: 種目の画面でも左のメニュー(いまの種目に印)`);
      ok(await p.isVisible('.tabs [data-action="tab"]'), `${W}: 種目の中のタブ(選手・組み合わせ…)はそのまま`);
      await p.click('.tk-side-b[data-sec="run"]'); await p.waitForTimeout(300);
      ok(await p.evaluate(() => App.ui.view === "taikai") && JSON.stringify(await shown()) === '["run"]', `${W}: 種目の画面から「試合の進行」を押すと、大会の試合の進行へ`);
      ok(await p.evaluate(() => scrollY) < 5, `${W}: 欄を変えると上から`);
      // はみ出しなし
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${W}: 横にはみ出さない`);
    } else {
      ok(!(await p.isVisible(".tk-side")) && (await p.isVisible(".tk-tabs")), `${W}: スマホは左のメニューを出さず、上の種目タブ`);
      const s = await p.evaluate(() => [...document.querySelectorAll(".tk-sec")].filter((x) => x.firstElementChild && x.firstElementChild.getBoundingClientRect().height > 0).map((x) => x.dataset.sec));
      ok(s.length >= 7, `${W}: 欄は全部、縦に出る (${s.length})`);
      const top = await p.evaluate(() => { const y = (sel) => { const e = document.querySelector(sel); return e ? e.getBoundingClientRect().top : -1; }; return { hero: y(".tk-hero"), run: y('.tk-sec[data-sec="run"] > *'), kids: y('.tk-sec[data-sec="kids"] > *') }; });
      ok(top.hero < top.run && top.run < top.kids, `${W}: 試合が始まったら、試合の進行が大会名のすぐ下 ${JSON.stringify(top)}`);
    }
    ok(!errs.length, `${W}: エラーなし ${errs.join(" / ")}`);
  }
  await br.close(); srv.close();
  console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
})();
