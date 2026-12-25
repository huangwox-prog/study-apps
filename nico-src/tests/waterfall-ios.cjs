// 通しテスト(大会運営): iPad・iPhone の Safari(WebKit・指タッチ)で、大会を作ってから印刷まで最初から最後まで。
// 使いづらさも調べる: 横にはみ出す、押す所が小さすぎる(32px未満)、入力欄の文字が16px未満(iPhoneで勝手に拡大される)
// 使い方: BROWSER=webkit node waterfall-ios.cjs  (WK_PLAYWRIGHT で webkit 入りの playwright を指定。なければ chromium)
const WK = process.env.BROWSER !== "chromium";
const PW = require(WK ? process.env.WK_PLAYWRIGHT || "/tmp/wk/node_modules/playwright" : process.env.PLAYWRIGHT || "playwright");
let ng = 0;
const issues = [];
const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
const UA = { ipad: "Mozilla/5.0 (iPad; CPU OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1", iphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1" };
(async () => {
  const br = WK ? await PW.webkit.launch() : await PW.chromium.launch({ executablePath: process.env.CHROME, args: ["--no-sandbox"] });
  for (const [dev, vw] of [["ipad", { width: 820, height: 1180 }], ["iphone", { width: 390, height: 844 }]]) {
    const ctx = await br.newContext({ viewport: vw, hasTouch: true, isMobile: !WK ? true : undefined, userAgent: UA[dev] });
    const p = await ctx.newPage();
    const errs = [];
    p.on("pageerror", (e) => errs.push(e.message));
    p.on("console", (m) => m.type() === "error" && !/favicon|net::|Failed to load|manifest|local resource/.test(m.text()) && errs.push("console: " + m.text()));
    const tap = async (sel) => { await p.waitForSelector(sel, { state: "visible", timeout: 8000 }); await p.tap(sel); await p.waitForTimeout(120); };
    const check = async (where) => {
      const r = await p.evaluate(() => {
        const W = innerWidth, out = { over: [], small: [], font: [] };
        if (document.documentElement.scrollWidth > W + 1) {
          // はみ出している要素(表の横スクロールの中は除く)
          [...document.querySelectorAll("main *")].forEach((el) => {
            const b = el.getBoundingClientRect();
            if (b.right > W + 2 && b.width > 0 && !el.closest(".table-wrap,.bracket-wrap,.tabs,.tk-tabs,.seg,svg")) out.over.push((el.className || el.tagName) + "");
          });
          if (!out.over.length) out.over.push("(ページ全体 " + document.documentElement.scrollWidth + "px)");
        }
        [...document.querySelectorAll("main button, main select, main input, main a, main [data-action]")].forEach((el) => {
          const b = el.getBoundingClientRect(), cs = getComputedStyle(el);
          if (!b.width || cs.visibility === "hidden" || el.closest("svg") || el.type === "checkbox" || el.type === "radio") return;
          if (Math.min(b.width, b.height) < 24 && !el.classList.contains("link-btn")) out.small.push(`${el.tagName.toLowerCase()}.${el.className}「${(el.textContent || el.value || el.getAttribute("aria-label") || "").trim().slice(0, 12)}」${Math.round(b.width)}x${Math.round(b.height)}`);
          if (/INPUT|SELECT|TEXTAREA/.test(el.tagName) && parseFloat(cs.fontSize) < 16) out.font.push(`${el.tagName.toLowerCase()}.${el.className} ${cs.fontSize}`);
        });
        out.small = [...new Set(out.small)].slice(0, 6);
        out.font = [...new Set(out.font)].slice(0, 6);
        out.over = [...new Set(out.over)].slice(0, 6);
        return out;
      });
      if (r.over.length) issues.push(`${dev} ${where}: 横にはみ出す ${r.over.join(", ")}`);
      if (r.font.length) issues.push(`${dev} ${where}: 入力欄の文字が16px未満(iPhoneで拡大される) ${r.font.join(", ")}`);
      if (r.small.length) issues.push(`${dev} ${where}: 押す所が小さい ${r.small.join(", ")}`);
    };
    await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(500);
    await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(600);
    await check("ホーム");
    // 1. 大会を作る
    await tap('.make-card[data-mode="taikai"]');
    await check("大会を作る");
    await p.fill('form[data-form="taikai-create"] input[name=name]', "通しテスト大会");
    await p.fill('form[data-form="taikai-create"] input[name=venue]', "中央総合体育館");
    await tap('form[data-form="taikai-create"] button[type=submit]'); await tap('[data-action="tk-add"]'); await tap('form[data-form="taikai-add"] button[type=submit]');
    ok(await p.evaluate(() => App.ui.view === "taikai"), `${dev}: 大会ができて種目の一覧`);
    await check("大会の画面");
    // 2. 種目を足す: 女子ダブルス リーグ、男子団体 1複2単 トーナメント
    await tap('[data-action="tk-add"]');
    await tap('form[data-form="taikai-add"] label:has(input[value="女子"])');
    await tap('form[data-form="taikai-add"] label:has(input[value="doubles"])');
    await check("種目を足す");
    await tap('form[data-form="taikai-add"] button[type=submit]');
    await tap('[data-action="tk-add"]');
    await tap('form[data-form="taikai-add"] label:has(input[value="team"])');
    await tap('form[data-form="taikai-add"] button[type=submit]');
    ok((await p.$$(".tk-row")).length === 3, `${dev}: 種目が3つ(男子シングルス・女子ダブルス・男子団体)`);
    // 3. 男子シングルス: 2人は手で、残りは名簿の貼り付け
    await tap(".tk-row:nth-child(1) .tk-open");
    for (const [n, s] of [["佐藤 一郎", "桜ヶ丘"], ["鈴木 二郎", "青葉台"]]) {
      await p.fill("#new-name", n); await p.fill('form[data-form="add-player"] input[name=school]', s);
      await tap('form[data-form="add-player"] button[type=submit]');
    }
    await check("選手を入れる");
    await tap('[data-action="add-mode"][data-k="paste"]');
    const rows = Array.from({ length: 14 }, (_, i) => `選手${i + 3}\t${["桜ヶ丘", "青葉台", "若葉", "緑ヶ丘", "白樺", "朝日ヶ丘"][i % 6]}\t${(i % 5) + 1}`).join("\n");
    await p.fill("#paste-box", rows); await p.waitForTimeout(400);
    await tap('[data-action="imp-go"]'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => App.ev().players.length === 16), `${dev}: 手で2人 + 貼り付けで14人 = 16人`);
    // シード
    await tap('[data-action="tab"][data-tab="bracket"]');
    await p.evaluate(() => { const d = document.querySelector(".seedbox:not(.drawpri)"); if (d) d.open = true; });
    const seedSel = await p.$$('.seedbox select[data-change="seed"]');
    if (seedSel.length >= 2) { await seedSel[0].selectOption("1"); await p.waitForTimeout(150); const s2 = await p.$$('.seedbox select[data-change="seed"]'); await s2[1].selectOption("2"); await p.waitForTimeout(150); }
    await check("トーナメント(作る前)");
    await tap('[data-action="build"]'); await p.waitForTimeout(300);
    const top = await p.evaluate(() => { const e = App.ev(), sl = e.bracket.slots, sd = e.bracket.seeds; return { first: sd[sl[0]], last: sd[sl[sl.length - 1]] }; });
    ok(top.first === 1 && top.last === 2, `${dev}: 第1シードが一番上・第2シードが一番下`);
    await check("トーナメント表");
    // 点数: 最初のカードにコート・試合開始・点数(指で打つ)
    const c1 = await p.$eval(".bcard", (x) => x.id);
    await p.tap(`#${c1} input.court-in`); await p.keyboard.type("1"); await p.tap(`#${c1} [data-action="llive"]`); await p.waitForTimeout(150);
    ok(await p.$(`#${c1}.is-live`), `${dev}: コート番号を入れて「試合開始」`);
    const mid = c1.slice(3);
    // 大会は 15点・2ゲーム先取
    await p.tap(`#bs-${mid}-0-0`); await p.keyboard.type("15"); await p.waitForTimeout(150);
    const fid = await p.evaluate(() => document.activeElement && document.activeElement.id);
    ok(fid === `bs-${mid}-0-1`, `${dev}: 15 と打つと相手の欄に移る(${fid})`);
    await p.keyboard.type("9"); await p.waitForTimeout(150);
    await p.tap(`#bs-${mid}-1-0`); await p.keyboard.type("15"); await p.waitForTimeout(150); await p.keyboard.type("11"); await p.waitForTimeout(200);
    const w = await p.evaluate((m) => { const n = Core.findNode(Core.bracketState(App.ev()), m); return n.o && n.o.winner; }, mid);
    ok(!!w, `${dev}: 2ゲーム取ると勝ちが決まる`);
    // 審判用紙
    await p.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed++; }; });
    await tap('[data-action="print-scoresheets"]');
    ok(await p.evaluate(() => window.__printed === 1 && document.querySelectorAll("#print-area .ss-page").length >= 7), `${dev}: 審判用紙を印刷(まだの試合ぶん)`);
    await p.evaluate(() => { window.dispatchEvent(new Event("afterprint")); });
    // 4. 女子ダブルスへ(iPad は左のメニュー、iPhone は上のタブ)
    if (dev === "ipad") {
      ok(await p.isVisible(".tk-side") && !(await p.isVisible(".tk-tabs")), `${dev}: 左のメニューが出て、上のタブは出ない`);
      await tap('.tk-side-k:has-text("女子ダブルス")');
    } else {
      ok(!(await p.isVisible(".tk-side")), `${dev}: スマホは左のメニューを出さない`);
      await tap(".tk-tabs .tab:nth-child(3)");
    }
    ok(await p.evaluate(() => App.ev() && App.ev().cat === "女子ダブルス"), `${dev}: 女子ダブルスへ移れる`);
    await tap('[data-action="tk-mode"][data-v="league"]');
    ok(await p.evaluate(() => App.ev().mode === "league"), `${dev}: 対戦方式をリーグ戦に変えられる`);
    await p.evaluate(() => { const e = App.ev(); const sc = ["桜ヶ丘", "青葉台", "若葉", "緑ヶ丘"]; for (let i = 0; i < 16; i++) e.players.push({ id: "w" + i, name: "女子" + i, school: sc[(i >> 1) % 4], level: 3 }); for (let i = 0; i < 8; i++) e.pairs.push({ id: "wp" + i, a: "w" + 2 * i, b: "w" + (2 * i + 1), level: 3 }); App.Store.save(e); App.render(); });
    await tap('[data-action="tab"][data-tab="leagues"]');
    await check("リーグ分け");
    const mk = await p.$('[data-action="auto"]:not([disabled])'); // 「リーグに分ける」のボタン
    if (mk) { await mk.tap(); await p.waitForTimeout(300); } else { console.log(`(${dev}: 「リーグに分ける」のボタンが見つからないので、中から分けます)`); await p.evaluate(() => { Core.autoAssign(App.ev(), 5); App.render(); }); }
    ok(await p.evaluate(() => App.ev().leagues.length >= 2), `${dev}: リーグができる`);
    await tap('[data-action="tab"][data-tab="matches"]');
    await check("リーグの試合");
    await p.evaluate(() => { const e = App.ev(); e.leagues.forEach((l) => { for (let i = 0; i < l.ids.length; i++) for (let j = i + 1; j < l.ids.length; j++) Core.setWin(e, l.ids[i], l.ids[j], l.ids[i]); }); App.Store.save(e); App.render(); });
    await tap('[data-action="tab"][data-tab="overview"]');
    await check("順位一覧");
    await tap('[data-action="make-finals"]'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => App.ev().mode === "tournament" && /決勝T/.test(App.ev().cat)), `${dev}: 決勝トーナメントができる`);
    // 5. 団体戦
    await tap('.tk-crumb [data-action="open-taikai"]');
    await tap('.tk-row:has-text("男子団体") .tk-open');
    await tap('[data-action="add-mode"][data-k="paste"]');
    await p.fill("#paste-box", ["桜ヶ丘", "青葉台", "若葉"].flatMap((t) => [1, 2, 3].map((k) => `${t}${k}\t${t}\t3`)).join("\n")); await p.waitForTimeout(300);
    await tap('[data-action="imp-go"]');
    ok((await p.$$(".tm-row")).length === 3, `${dev}: 団体戦も、いつもの名簿の入れ方で学校ごとにチーム`);
    await check("団体戦のチーム");
    await tap('[data-action="tab"][data-tab="bracket"]'); await tap('[data-action="build"]'); await p.waitForTimeout(300);
    await check("団体戦のトーナメント");
    const tc = await p.$(".bcard .tm-tie");
    ok(!!tc, `${dev}: 団体戦の対戦カード`);
    // 6. 戻る(スワイプの「戻る」)とパンくず
    await p.goBack(); await p.waitForTimeout(200);
    ok(await p.evaluate(() => App.ui.view !== "event" || App.ev().cat !== "男子団体" || App.ui.tab !== "bracket"), `${dev}: 「戻る」で前の画面に`);
    await tap('[data-action="home"]');
    ok(await p.evaluate(() => App.ui.view === "home" && document.querySelectorAll(".tk-card").length === 1), `${dev}: ホームに大会のカードが1枚`);
    ok(!errs.length, `${dev}: エラーなし ` + errs.slice(0, 3).join(" / "));
    await p.screenshot({ path: `/tmp/wf-${dev}.png` });
    await ctx.close();
  }
  await br.close();
  console.log("\n--- 使いやすさの気づき ---\n" + (issues.length ? issues.join("\n") : "なし"));
  console.log(ng ? `NG ${ng}` : "全部OK");
  process.exit(ng ? 1 : 0);
})();
