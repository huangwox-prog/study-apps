// 種目の名前(1/2): 「男子シングルス 1部」のように名前を付ける・変える・外す / 付けない種目は今までと同じ / 名簿の一括取り込みの入り先 / 決勝トーナメントもついてくる / 審判用紙・表・結果一覧・Excel に出る
const { ok, finish, launch, newPage, openFresh, showAllSections, printHTML, shot, makeTaikai } = require("./lib/browser.cjs");
const N = ["青井 一郎", "池田 二郎", "上原 三郎", "江口 四郎", "大野 五郎", "加藤 六郎", "木村 七郎", "久保 八郎"], S = ["東高", "西高", "南高", "北高"];
const rows = (cat, from = 0, n = 4) => N.slice(from, from + n).map((x, i) => [x, S[i % 4], typeof cat === "function" ? cat(i) : cat].join("\t")).join("\n");
const H = "名前\t学校\t種目\n";
(async () => {
  const br = await launch();
  for (const W of [1280, 390]) {
    const { p, errs } = await newPage(br, W, 900); await showAllSections(p);
    await openFresh(p); await makeTaikai(p, "見本大会");
    const add = async (sex, type, tag) => {
      await p.click('[data-action="tk-add"]');
      const F = 'form[data-form="taikai-add"] ';
      await p.click(F + `label:has(input[value="${sex}"])`); await p.click(F + `label:has(input[value="${type}"])`);
      if (tag) await p.fill(F + "input[name=tag]", tag);
      await p.click(F + "button[type=submit]"); await p.waitForTimeout(150);
    };
    const cats = () => p.$$eval(".tk-row .tk-open b", (b) => b.map((x) => x.textContent));
    const rename = async (cat, v) => {
      await p.click(`.tk-row:has(.tk-open b:text-is("${cat}")) [data-action="tk-tag"]`);
      await p.fill("#tk-tag-in", v); await p.press("#tk-tag-in", "Enter"); await p.waitForTimeout(150);
    };
    const count = () => p.evaluate(() => Object.fromEntries(Object.values(App.events()).filter((e) => !e.tkShell).map((e) => [e.cat, e.type === "doubles" ? e.pairs.length : e.players.length])));
    const paste = async (t) => { await p.evaluate(() => { App.ui.tkBulkOpen = true; App.render(); }); await p.fill("#tk-bulk", t); await p.waitForTimeout(100); };
    const go = async () => { await p.click('[data-action="tk-bulk-go"]'); await p.waitForTimeout(200); };
    const chips = () => p.$$eval("#tk-bulk-prev > div > .row:first-child .chip", (c) => c.map((x) => x.textContent));
    const is = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${W}: ${m} (${JSON.stringify(a)})`);

    await add("男子", "singles");
    is(await cats(), ["男子シングルス"], "名前を付けなければ今までと同じ");
    await paste(H + rows("一般男子S")); is(await chips(), ["男子シングルス 4人"], "種目が1つなら、表の「一般」は今までどおり読みとばす");
    await paste(H + rows("男子S")); await go(); is(await count(), { 男子シングルス: 4 }, "名前なしの取り込みは今までどおり");
    await add("男子", "singles");
    ok(/2つになりました/.test(await p.evaluate(() => document.querySelector(".toast")?.textContent || "")), `${W}: 同じ種目を足すと、名前を付けられると知らせる`);
    await p.evaluate(() => { const k = Object.values(App.events()).filter((e) => e.cat === "男子シングルス").sort((a, b) => b.createdAt - a.createdAt)[0]; App.Store.remove(k.id); delete App.events()[k.id]; App.render(); });
    await add("男子", "singles", "2部");
    await rename("男子シングルス", " 1部　");
    is(await cats(), ["男子シングルス 1部", "男子シングルス 2部"], "鉛筆で付けた名前と、足すときに付けた名前");
    is(await p.evaluate(() => Object.values(App.events()).filter((e) => !e.tkShell).map((e) => e.name).sort()), ["見本大会 男子シングルス 1部", "見本大会 男子シングルス 2部"], "種目の画面の名前もそろう");
    await rename("男子シングルス 2部", "1部");
    ok(!!(await p.$("#tk-tag-in")) && (await count())["男子シングルス 2部"] === 0, `${W}: 同じ名前は付けられない`);
    await p.click('[data-action="tk-tag-no"]');
    await shot(p, `tkname-list-${W}`);

    // 取り込み: 表に名前があればその種目、なければ聞く
    for (const [w, c] of [["男子S 2部", ""], ["男子S2部", ""], ["2部男子S", ""], ["男子シングルス(２部)", ""], ["MS2部", ""]]) { await paste(H + rows(w)); is(await chips(), ["男子シングルス 2部 4人"], `「${w}」の入り先`); }
    await paste(H + rows("男子S", 4)); ok((await p.$$('[data-action="tk-bulk-pick"]')).length === 2 && (await p.isDisabled('[data-action="tk-bulk-go"]')), `${W}: 表に部がないときは、どちらに入れるか聞く(選ぶまで入れない)`);
    await shot(p, `tkname-ask-${W}`);
    await p.click('[data-action="tk-bulk-pick"]:has-text("2部")'); await p.waitForTimeout(100); await go();
    is(await count(), { "男子シングルス 1部": 4, "男子シングルス 2部": 4 }, "選んだ方に入る");
    await paste(H + rows((i) => (i % 2 ? "女子S 40歳以上" : "女子S 一般"))); is(await chips(), ["女子シングルス 一般 2人(新しく作ります)", "女子シングルス 40歳以上 2人(新しく作ります)"], "まだない種目は、名前ごとに分けて作る"); await go();
    is((await cats()).slice(2), ["女子シングルス 一般", "女子シングルス 40歳以上"], "分けて作った");
    await paste(H + rows("男子D A級")); is(await chips(), ["男子ダブルス A級 4人(新しく作ります)"], "「男子D A級」も読める"); await p.click('[data-action="tk-bulk-clear"]');

    // 表・審判用紙・結果一覧・Excel
    await p.click('.tk-row:has-text("男子シングルス 1部") .tk-open'); await p.waitForTimeout(150);
    await p.evaluate(() => { const e = App.ev(); Core.buildBracket(e); App.Store.save(e); App.render(); });
    await p.evaluate(() => { window.print = () => {}; });
    for (const [a, m] of [["print-scoresheets", "審判用紙"], ["print-bracket", "トーナメント表"]]) {
      const b = await p.evaluate((a) => !!App.A[a], a);
      if (!b) continue;
      await p.evaluate((a) => App.A[a]({ dataset: {} }), a); await p.waitForTimeout(150);
      ok(/男子シングルス 1部/.test(await printHTML(p)), `${W}: ${m}に「男子シングルス 1部」`);
    }
    // 種目の画面で名前を直接書きかえる
    const hero = p.locator("#ev-name");
    if (await hero.count()) {
      await hero.fill("見本大会 男子シングルス 一般の部"); await hero.press("Tab"); await p.waitForTimeout(150);
      ok(await p.evaluate(() => App.ev().cat === "男子シングルス 一般の部" && App.ev().name === "見本大会 男子シングルス 一般の部" && !!App.ev().bracket), `${W}: 種目の画面で名前を書きかえても、種目の名前になる(表はそのまま)`);
    }
    // リーグから作った決勝も、いっしょに変わる
    await p.evaluate(() => { const t = Object.values(App.events()).find((e) => e.tkShell), x = Object.values(App.events()).find((e) => e.cat === "男子シングルス 2部"); x.mode = "league"; const ne = JSON.parse(JSON.stringify(x)); Object.assign(ne, { id: "fin1", mode: "tournament", fromLeague: x.id, stage: "final", cat: x.cat + " 決勝T", name: `${t.name} ${x.cat} 決勝トーナメント` }); App.events().fin1 = ne; App.ui.view = "taikai"; App.ui.taikaiId = t.taikai.id; App.render(); });
    ok(!(await p.$('.tk-row:has-text("決勝T") [data-action="tk-tag"]')), `${W}: 決勝には鉛筆を出さない`);
    await rename("男子シングルス 2部", "初心者");
    is(await p.evaluate(() => [App.events().fin1.cat, App.events().fin1.name]), ["男子シングルス 初心者 決勝T", "見本大会 男子シングルス 初心者 決勝トーナメント"], "決勝の名前もついてくる");
    await rename("男子シングルス 初心者", ""); ok((await cats()).includes("男子シングルス") && (await cats()).includes("男子シングルス 決勝T"), `${W}: 空にすると名前が外れる`);
    await p.fill(".tk-name", "新しい大会"); await p.press(".tk-name", "Tab"); await p.waitForTimeout(150);
    ok(await p.evaluate(() => Object.values(App.events()).some((e) => e.name === "新しい大会 男子シングルス 一般の部")), `${W}: 大会名を変えても、名前が付いたまま`);
    const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(over <= 0, `${W}: 横にはみ出さない (${over})`);
    ok(!errs.length, `${W}: エラーなし ${errs.join(" / ")}`);
  }
  finish();
})();
