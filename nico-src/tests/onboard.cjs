// はじめての人だけ: はじめての画面の案内(3ステップ)と、練習試合の中の道しるべ。前から使っている人には出ない
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  for (const w of [1280, 390]) {
    const p = await (await br.newContext({ viewport: { width: w, height: 900 } })).newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
    p.on("dialog", (d) => d.accept());
    const U = "file://" + __dirname + "/site/clear/plain.html";
    const T = (ms = 250) => p.waitForTimeout(ms);
    const has = (s) => p.$(s).then(Boolean);
    await p.goto(U); await p.evaluate(() => localStorage.clear()); await p.reload(); await T(400);
    // 1) はじめての画面
    ok(await has(".welcome"), `${w}: はじめての人には『最初の対戦表まで、3ステップ。』が出る`);
    ok((await p.textContent(".welcome")).includes("選手を登録する"), `${w}: ステップ1は『選手を登録する』`);
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${w}: 横にはみ出さない(はじめての画面)`);
    // 2) 見本で試す → 道しるべ
    await p.click('.welcome [data-action="sample"]'); await T(400);
    ok(await p.evaluate(() => App.ev() && App.ev().mode === "practice"), `${w}: 『見本で試してみる』で見本の練習試合が開く`);
    ok(await has(".guide"), `${w}: 練習試合の中に道しるべが出る`);
    ok((await p.textContent(".guide .gd-now")).includes("ランク"), `${w}: 選手が入っているので、今はランクの段`);
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${w}: 横にはみ出さない(道しるべ)`);
    await p.click('[data-action="guide-rank"]'); await T(300);
    ok((await p.evaluate(() => App.ui.tab)) === "rounds", `${w}: 『ランクを付け終わった』で対戦のタブへ`);
    ok((await p.textContent(".guide .gd-now")).includes("回転"), `${w}: 次は回転の段`);
    await p.click('[data-action="auto-pairs"]').catch(() => {}); await T(150);
    await p.click('[data-action="first-round"]'); await T(500);
    ok(!(await has(".guide")), `${w}: 1回転目を作ったら道しるべは消える`);
    // 見本だけなら、はじめての画面の案内はまだ出る
    await p.click('[data-action="home"]'); await T(250);
    ok(await has(".welcome"), `${w}: 見本しか作っていなければ、案内はまだ出る`);
    // 3) 自分の練習試合を作ると、案内は出ない。道しるべは一度終わったので出ない
    ok(!(await has('.welcome [data-action="pick-mode"]')), `${w}: 案内に「自分の名簿で始める」は出さない(上の「何を作りますか」から作る)`);
    ok(await p.evaluate(() => { const wl = document.querySelector(".welcome"), mk = document.querySelector(".make-grid"); return !!(wl && mk && (mk.compareDocumentPosition(wl) & Node.DOCUMENT_POSITION_FOLLOWING)); }), `${w}: はじめての案内は、作るボタンより下`);
    await p.click('.make-grid [data-action="pick-mode"][data-mode="practice"]'); await p.waitForSelector('form[data-form="create"]');
    await p.fill('form[data-form="create"] input[name=name]', "自分の練習"); await p.click('form[data-form="create"] button[type=submit]'); await p.waitForSelector("#new-name");
    ok(!(await has(".guide")), `${w}: 一度回転を作り終えた人には、新しい練習試合でも道しるべは出ない`);
    await p.click('[data-action="home"]'); await T(250);
    ok(!(await has(".welcome")), `${w}: 自分の練習試合を作ったら、案内は出ない`);
    // 4) 閉じる
    await p.evaluate(() => localStorage.clear()); await p.reload(); await T(400);
    await p.click('[data-action="welcome-off"]'); await T(200);
    ok(!(await has(".welcome")), `${w}: 『この案内を閉じる』で消える`);
    await p.reload(); await T(400);
    ok(!(await has(".welcome")), `${w}: 閉じたら、開き直しても出ない`);
    await p.evaluate(() => App.A.sample({ dataset: { type: "practice" } })); await T(400);
    ok(await has(".guide"), `${w}: (案内を閉じても)道しるべは出る`);
    await p.click('[data-action="guide-off"]'); await T(200);
    ok(!(await has(".guide")), `${w}: × で道しるべが消える`);
    // 5) 前から使っている人(回転のある練習試合がある)には、どちらも出ない
    await p.evaluate(() => localStorage.clear()); await p.reload(); await T(400);
    await p.evaluate(() => { App.A.sample({ dataset: { type: "demo" } }); const e = App.ev(); e.name = "春の合同練習"; App.commit(); }); await T(200);
    const oldId = await p.evaluate(() => App.ev().id);
    await p.evaluate(() => App.A.sample({ dataset: { type: "practice" } })); await T(200);
    await p.reload(); await T(400);
    ok(!(await has(".welcome")), `${w}: 前から使っている人には、はじめての案内は出ない`);
    await p.evaluate((oid) => { const id = Object.keys(JSON.parse(localStorage.getItem(App.Store.lsKey) || "{}")).find((k) => k !== oid); App.A["open-event"]({ dataset: { id } }); }, oldId); await T(300);
    ok(!(await has(".guide")), `${w}: 前から使っている人には、道しるべも出ない`);
    ok(!errs.length, `${w}: 画面のエラーなし ` + errs.join(" / "));
  }
  console.log(ng ? `NG ${ng}件` : "全部OK");
  await br.close(); process.exit(ng ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
