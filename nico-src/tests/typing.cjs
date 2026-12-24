// 打っている途中に、ほかの端末の変更が届いて描き直しても、打った字が消えない(2026-12-24)
// 対象: 離れたときに保存する欄(選手の名前・ふりがな・学校、試合の名前、大会名・会場、学校ごとの県・地区、タイムテーブル)
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
let ng = 0;
const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const P = await (await br.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  const errs = [];
  P.on("pageerror", (e) => errs.push(e.message));
  await P.addInitScript(() => { try { sessionStorage.setItem("nico-splash", "1"); } catch (x) {} });
  await P.goto("file://" + __dirname + "/site/clear/plain.html"); await P.waitForTimeout(300);
  await P.evaluate(() => { localStorage.clear(); localStorage.setItem("nico-welcome-off", "1"); }); await P.reload(); await P.waitForTimeout(300);
  await P.evaluate(() => { App.A.sample({ dataset: { type: "demo" } }); App.ui.tab = "players"; App.render(); });
  await P.waitForTimeout(300);
  // 選手の名前を直している途中に、ほかの端末で並びが変わる(ランクが変わる)
  const pid = await P.evaluate(() => document.querySelectorAll('input[data-change="p-name"]')[3].dataset.id);
  const sel = `input[data-change="p-name"][data-id="${pid}"]`;
  await P.click(sel); await P.keyboard.press("End"); await P.keyboard.type("テスト");
  const typed = await P.inputValue(sel);
  await P.evaluate(() => { const e = App.ev(); e.players.forEach((p, i) => (p.level = ((i * 7) % 5) + 1)); App.render(); });
  await P.waitForTimeout(100);
  ok((await P.inputValue(sel)) === typed, "選手の名前: 描き直しても打った字が残る");
  ok(await P.evaluate((s) => document.activeElement === document.querySelector(s), sel), "選手の名前: カーソルも残る(iPadでキーボードが閉じない)");
  await P.keyboard.press("Tab"); await P.waitForTimeout(200);
  ok(await P.evaluate(([id, v]) => App.ev().players.find((p) => p.id === id).name === v, [pid, typed]), "選手の名前: 離れると、その人の名前として保存される(ほかの人に入らない)");
  // 選手を追加する欄の「ふりがな」: 描き直しても字もカーソルも残る
  const kn = 'form[data-form="add-player"] [name="kana"]';
  await P.click(kn); await P.keyboard.type("てすと");
  await P.evaluate(() => App.render()); await P.waitForTimeout(100);
  ok((await P.inputValue(kn)) === "てすと" && (await P.evaluate((s) => document.activeElement === document.querySelector(s), kn)), "追加の欄のふりがな: 描き直しても字とカーソルが残る");
  await P.fill(kn, "");
  // 試合の名前
  await P.click("#ev-name"); await P.keyboard.press("End"); await P.keyboard.type("追記");
  const nm = await P.inputValue("#ev-name");
  await P.evaluate(() => App.render()); await P.waitForTimeout(100);
  ok((await P.inputValue("#ev-name")) === nm, "試合の名前: 描き直しても打った字が残る");
  await P.keyboard.press("Tab"); await P.waitForTimeout(200);
  ok(await P.evaluate((v) => App.ev().name === v.trim() || App.ev().name === v, nm), "試合の名前: 離れると保存される");
  // 大会名(大会の画面)
  await P.evaluate(() => { App.A["sample-taikai"](); const t = Object.values(App.events()).find((x) => x.tkShell); App.ui.view = "taikai"; App.ui.taikaiId = t.taikai.id; App.ui.tkSecOf = { [t.taikai.id]: "kids" }; App.render(); });
  await P.waitForTimeout(300);
  const tn = 'input[data-change="tk-name"]';
  await P.click(tn); await P.keyboard.press("End"); await P.keyboard.type("改");
  const tv = await P.inputValue(tn);
  await P.evaluate(() => App.render()); await P.waitForTimeout(100);
  ok((await P.inputValue(tn)) === tv, "大会名: 描き直しても打った字が残る");
  // 保存したあとは、保存した中身が出る(打った字をもどさない)
  await P.keyboard.press("Tab"); await P.waitForTimeout(200);
  await P.evaluate(() => App.render()); await P.waitForTimeout(100);
  ok((await P.inputValue(tn)) === tv, "大会名: 離れたあとも保存した名前のまま");
  ok(!errs.length, "画面のエラーなし " + errs.join(" / "));
  await br.close();
  console.log(ng ? "NG " + ng : "全部OK");
  process.exit(ng ? 1 : 0);
})();
