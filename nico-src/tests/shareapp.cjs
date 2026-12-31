// ヘッダーの紹介(拡散)ボタン: スマホは「共有」の画面、ない環境ではアドレスをコピー
const { ok, finish, serve, launch, newPage, shot } = require("./lib/browser.cjs");
serve(8848);
(async () => {
  const br = await launch();
  for (const W of [390, 1280]) {
    const { p, errs, ctx } = await newPage(br, W, 900); await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: "http://localhost:8848" });
    await p.goto("http://localhost:8848/clear/plain.html"); await p.waitForTimeout(3000);
    ok(await p.isVisible('.nav-right [data-action="app-share"]'), `${W}: ヘッダーに紹介(共有)ボタン`);
    if (W === 390) await shot(p.locator(".topbar, header").first(), "hdr");
    await p.click('[data-action="app-share"]'); await p.waitForTimeout(200);
    ok((await p.evaluate(() => navigator.clipboard.readText())) === "https://nico-system.com/", `${W}: 共有の画面がないときは、アドレスをコピー`);
    // 共有の画面があるとき(スマホ)
    const shared = await p.evaluate(async () => { let got = null; navigator.share = async (d) => { got = d; }; await App.A["app-share"](); return got; });
    ok(shared && shared.url === "https://nico-system.com/" && !shared.text, `${W}: スマホは共有の画面に、アドレスだけを渡す`);
    ok(!(await p.$(".share-app")), `${W}: はじめの画面の大きな紹介の欄はない`);
    ok(!errs.length, `${W}: エラーなし`);
  }
  await finish();
})();
