// 大会の画面: 右端のつまみ(長い画面で、指でつかんで上下に動かす)
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");


let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch();
  for (const [W, H, name] of [[1180, 820, "ipad"], [390, 844, "phone"]]) {
    const ctx = await br.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, hasTouch: true });
    const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
    await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(400);
    await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);

    await p.click('.make-card[data-mode="taikai"]'); await p.fill('form[data-form="taikai-create"] input[name=name]', "新人戦 地区予選"); await p.click('form[data-form="taikai-create"] button[type=submit]'); await p.waitForTimeout(200);
    await p.click('[data-action="tk-add"]'); await p.click('form[data-form="taikai-add"] button[type=submit]'); await p.waitForTimeout(200); await p.click(".tk-open"); await p.waitForTimeout(150);
    await p.evaluate(() => { const e = App.ev(); e.cat = "男子シングルス"; e.games = 3; const sc = ["桜ヶ丘", "青葉台", "南中", "北中", "東中", "西中", "若葉", "緑ヶ丘"]; const nm = ["佐藤 大翔", "鈴木 進", "高橋 海", "伊藤 蓮", "渡辺 翔", "山本 湊", "中村 陽翔", "小林 大和", "加藤 悠真", "吉田 樹", "山田 蒼", "佐々木 律", "山口 湊斗", "松本 颯", "井上 陸", "木村 朝陽"]; for (let i = 0; i < 16; i++) e.players.push({ id: "s" + i, name: nm[i], school: sc[i % 8], level: 3 }); App.makeBracket(e); App.ui.tab = "bracket"; App.render(); });
    await p.waitForTimeout(400);
    const vis = await p.evaluate(() => { const b = document.querySelector(".tk-sbar"); return !!b && !b.hidden; });
    ok(vis, `${name}: 長い大会の画面に、右端のつまみが出る`);
    await p.evaluate(() => window.scrollTo(0, 900)); await p.waitForTimeout(200);
    
    // つまみを下までドラッグ
    const th = await p.$(".tk-sbar-th"); const bb = await th.boundingBox();
    await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await p.mouse.move(bb.x + bb.width / 2, H - 10, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(200);
    const atBottom = await p.evaluate(() => scrollY + innerHeight >= document.documentElement.scrollHeight - 4);
    ok(atBottom, `${name}: つまみを下まで動かすと、いちばん下まで行く`);
    await p.mouse.move(bb.x + bb.width / 2, H - 40); await p.mouse.down(); await p.mouse.move(bb.x + bb.width / 2, 60, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(200);
    ok(await p.evaluate(() => scrollY < 5), `${name}: 上まで動かすと、いちばん上に戻る`);
    await p.evaluate(() => { App.ui.view = "home"; App.render(); }); await p.waitForTimeout(200);
    ok(await p.evaluate(() => { const b = document.querySelector(".tk-sbar"); return !b || b.hidden; }), `${name}: はじめの画面では出さない`);
    ok(!errs.length, `${name}: エラーなし ${errs.join("|")}`);
  }
  await br.close(); console.log(ng ? "NG " + ng : "ALL OK"); process.exit(ng ? 1 : 0);
})();
