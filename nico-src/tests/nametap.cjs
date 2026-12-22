// 名前を押すと試合の一覧が出る: 結果の名前が出る画面の全部で(しだ 12/22)。大会・大会に入れていないリーグ戦とトーナメント・練習試合の表
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  for (const touch of [false, true]) {
    const p = await (await br.newContext({ viewport: touch ? { width: 390, height: 800 } : { width: 1180, height: 820 }, hasTouch: touch, isMobile: touch })).newPage();
    const errs = []; p.on("pageerror", (e) => errs.push(e.message));
    await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(400);
    await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
    const w = touch ? "スマホ(指)" : "パソコン";
    // 押して、その人の一覧が出るか(出た名前が、押した名前と同じか)
    const tap = async (sel, label, box = ".tkp", i = 0) => {
      const l = p.locator(sel).nth(i);
      let got = "", want = "";
      try {
        want = (await l.evaluate((n) => { const c = n.cloneNode(true); c.querySelectorAll("rt,.bseed,.bs").forEach((x) => x.remove()); return c.dataset.nm || c.textContent; })).replace(/優勝|[\s・]/g, "");
        if (touch) await l.tap({ timeout: 4000 }); else await l.click({ timeout: 4000 });
        await p.waitForTimeout(250);
        got = await p.evaluate((b) => { const d = document.querySelector(b); if (!d) return ""; const c = d.cloneNode(true); c.querySelectorAll("rt").forEach((x) => x.remove()); return c.textContent.replace(/[\s・]/g, ""); }, box);
      } catch (x) { got = ""; console.log("   " + x.message.split("\n")[0]); }
      ok(want && got.includes(want), `${w} ${label}: 「${want}」の試合の一覧が出る`);
      await p.evaluate(() => { App.ui.tkP = null; App.ui.bmenu = null; App.ui.pplayer = null; const x = document.querySelector("[data-action=pplayer-close]"); if (x) x.click(); App.render(); });
    };
    const open = (id, tab) => p.evaluate(([id, tab]) => { App.A["open-event"]({ dataset: { id } }); App.ui.tab = tab; App.ui.tkP = null; App.render(); }, [id, tab]);
    await p.evaluate(() => App.A["sample-taikai"]()); await p.waitForTimeout(600);
    const ids = await p.evaluate(() => { const o = {}; Object.values(App.events()).forEach((e) => { if (e.taikai && !e.tkShell) o[e.type] = e.id; }); return o; });

    // トーナメント
    const screens = async (S, D, pre) => {
      await open(S, "bracket");
      await tap("g.bslot", pre + "トーナメント表の1回戦");
      await tap("g.btap", pre + "トーナメント表の優勝");
      await tap("g.btap", pre + "3位決定戦", ".tkp", 1);
      await tap(".bm-cards .m-side .pname .nmt", pre + "試合と点数の欄");
      await tap(".rank-card .nmt", pre + "順位の欄");
      await p.evaluate(() => { const e = App.ev(); App.ui.bmenu = Core.bracketMatches(Core.bracketState(e))[0].mid; App.render(); });
      await tap(".bmenu-vs .nmt", pre + "試合のメニュー");
      // リーグ
      await open(D, "leagues"); await tap(".league-card .pname .nmt", pre + "リーグ分け");
      await open(D, "matches"); await tap(".hoshi thead .nmt", pre + "星取表の上"); await tap(".hoshi tbody .nmt", pre + "星取表の左"); await tap(".lmatch .pname .nmt", pre + "リーグの試合");
      await open(D, "overview"); await tap(".overview .mini .nmt", pre + "リーグの順位");
    };
    await screens(ids.singles, ids.doubles, "大会 ");
    // 団体戦
    await open(ids.team, "bracket"); await tap(".tm-head .nmt", "団体戦のチーム名");
    // 結果一覧(団体戦の中の試合の選手も)・試合の進行
    await p.evaluate(() => { const e = Object.values(App.events()).find((x) => x.tkShell); App.A["open-taikai"]({ dataset: { id: e.taikai.id } }); if (App.A["tk-sec"]) App.A["tk-sec"]({ dataset: { sec: "results" } }); document.querySelectorAll(".tkx-all").forEach((d) => (d.open = true)); });
    await p.waitForTimeout(200);
    await tap(".tkx-p .tkx-n", "結果一覧の上位"); await p.waitForTimeout(100);
    await p.evaluate(() => document.querySelectorAll(".tkx-all").forEach((d) => (d.open = true)));
    await tap(".tkx-sub .tkx-n", "結果一覧の団体戦の中の選手");
    await p.evaluate(() => { const e = Object.values(App.events()).find((x) => x.taikai && x.type === "singles" && !x.tkShell); e.bracket.results = {}; App.Store.save(e); App.A["tk-sec"]({ dataset: { sec: "run" } }); });
    await p.waitForTimeout(200);
    await tap(".run-vs .nmt", "試合の進行");

    // 大会に入れていないリーグ戦・トーナメント(はじめの画面から作ったもの)
    await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
    await p.evaluate(() => App.A["sample-taikai"]()); await p.waitForTimeout(500);
    const solo = await p.evaluate(() => { const o = {}; Object.values(App.events()).forEach((e) => { if (e.tkShell || !e.taikai || e.type === "team") return; delete e.taikai; o[e.type] = e.id; }); return o; });
    await screens(solo.singles, solo.doubles, "単独 ");

    // 開いたまま別の種目へ移っても、前の人の一覧が残らない
    await open(solo.singles, "bracket");
    await p.evaluate(() => document.querySelector(".rank-card .nmt").click()); await p.waitForTimeout(100);
    const stay = await p.evaluate((id) => { App.A["open-event"]({ dataset: { id } }); App.render(); return !!document.querySelector(".tkp"); }, solo.doubles);
    ok(!stay, `${w} ほかの種目へ移ると、前の人の一覧は出ない`);

    // 練習試合
    await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
    await p.evaluate(() => App.A.sample({ dataset: { type: "demo" } })); await p.waitForTimeout(600);
    await p.evaluate(() => { App.ui.tab = "rounds"; App.render(); document.querySelectorAll("main details").forEach((d) => (d.open = true)); });
    if (await p.locator(".mt-vs .nmt:visible").count()) await tap(".mt-vs .nmt:visible", "練習試合の対戦表", ".modal");
    else ok(await p.locator(".mt-vs .nmt").count(), `${w} 練習試合の対戦表の名前が押せる形`);
    ok(!errs.length, `${w} エラーなし ` + errs.join(" / "));
    await p.close();
  }
  await br.close(); console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
})();
