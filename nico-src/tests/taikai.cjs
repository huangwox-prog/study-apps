// 大会運営: ホームの「大会運営」から大会を作り、種目を足し、種目を開いて大会にもどる
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  for (const W of [1280, 390]) {
  const p = await (await br.newContext({ viewport: { width: W, height: 900 } })).newPage(); await require("./_allsec.js")(p); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(400);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
  const cards = await p.$$eval(".make-card", (b) => b.map((x) => x.dataset.mode));
  ok(cards.join() === "practice,taikai", `${W}: ホームの作るものは 練習試合・大会運営 (${cards})`);
  await p.click('.make-card[data-mode="taikai"]');
  await p.fill('form[data-form="taikai-create"] input[name=name]', "新人戦");
  await p.fill('form[data-form="taikai-create"] input[name=venue]', "市民体育館");
  ok(!(await p.$('form[data-form="taikai-create"] input[name=sex]')), `${W}: 大会を作るときは種目を選ばなくていい`);
  await p.click('form[data-form="taikai-create"] button[type=submit]'); await p.waitForTimeout(200);
  ok(await p.evaluate(() => App.ui.view === "taikai" && document.querySelectorAll(".tk-row").length === 0 && !!document.querySelector(".tk-empty") && !document.querySelector('form[data-form="taikai-add"]') && !!document.querySelector('[data-action="tk-add"]')), `${W}: 実施種目を選ばずに作ると、種目0の大会の画面(「＋ 実施種目を追加」が見えている)`);
  await p.click('[data-action="home"]'); await p.waitForTimeout(150);
  ok(/0種目/.test(await p.textContent(".tk-card")), `${W}: 種目0でもホームに大会のカード`);
  await p.click('.tk-card [data-action="open-taikai"]'); await p.waitForTimeout(150);
  await p.click('[data-action="tk-add"]');
  await p.click('form[data-form="taikai-add"] label:has(input[value="女子"])');
  await p.click('form[data-form="taikai-add"] button[type=submit]'); await p.waitForTimeout(200);
  ok(await p.evaluate(() => document.querySelectorAll(".tk-row").length === 1), `${W}: 種目を足すと一覧に1つ`);
  await p.click(".tk-open"); await p.waitForTimeout(150);
  let s = await p.evaluate(() => { const e = App.ev(); return { mode: e.mode, cat: e.cat, name: e.name, t: e.taikai, back: !!document.querySelector('[data-action="open-taikai"]') }; });
  ok(s.mode === "tournament" && s.cat === "女子シングルス" && s.name === "新人戦 女子シングルス" && s.t.venue === "市民体育館" && s.back, `${W}: 最初の種目(女子シングルス・トーナメント)を押すと種目の画面`);
  await p.click('[data-action="open-taikai"]'); await p.waitForTimeout(150);
  await p.click('[data-action="tk-add"]');
  await p.click('form[data-form="taikai-add"] label:has(input[value="男子"])');
  await p.click('form[data-form="taikai-add"] label:has(input[value="doubles"])');
  await p.click('form[data-form="taikai-add"] button[type=submit]'); await p.waitForTimeout(200);
  ok(await p.evaluate(() => App.ui.view === "taikai"), `${W}: 種目を足したあとも種目の一覧`);
  await p.click(".tk-row:nth-child(2) .tk-open"); await p.waitForTimeout(150);
  await p.click('[data-action="tk-mode"][data-v="league"]'); await p.waitForTimeout(100);
  s = await p.evaluate(() => { const e = App.ev(); return { mode: e.mode, type: e.type, cat: e.cat }; });
  ok(s.mode === "league" && s.type === "doubles" && s.cat === "男子ダブルス", `${W}: 種目を足せる(男子ダブルス・リーグ戦)`);
  await p.click('[data-action="open-taikai"]'); await p.waitForTimeout(150);
  ok((await p.$$(".tk-row")).length === 2, `${W}: 大会の画面に種目が2つ`);
  await p.fill(".tk-name", "新人戦 地区予選"); await p.press(".tk-name", "Tab"); await p.waitForTimeout(150);
  const names = await p.evaluate(() => Object.values(App.events()).filter((x) => !x.tkShell).map((x) => x.name).sort());
  ok(names.join("|") === "新人戦 地区予選 女子シングルス|新人戦 地区予選 男子ダブルス", `${W}: 大会名を変えると種目の名前もそろって変わる`);
  await p.click('[data-action="home"]'); await p.waitForTimeout(150);
  const hc = await p.$$eval(".event-card", (c) => c.map((x) => x.textContent));
  ok(hc.length === 1 && /大会運営/.test(hc[0]) && /2種目/.test(hc[0]), `${W}: ホームでは大会が1枚のカードにまとまる`);
  await p.evaluate(() => { const sh = Object.values(App.events()).find((x) => x.tkShell); App.ui.view = "event"; App.setCurrent ? App.setCurrent(sh.id) : null; });
  await p.click('.tk-card [data-action="open-taikai"]'); await p.waitForTimeout(150);
  await p.goBack(); await p.waitForTimeout(150);
  ok(await p.evaluate(() => App.ui.view === "home"), `${W}: スマホの「戻る」で大会からホームへ`);
  await p.goForward(); await p.waitForTimeout(150);
  ok(await p.evaluate(() => App.ui.view === "taikai"), `${W}: 「進む」で大会へ`);
  // 種目を全部消しても大会は残る。「この大会を削除」で全部消える
  for (let i = 0; i < 2; i++) { await p.click('.tk-row [data-action="del-home"]'); await p.click('[data-action="del-home-yes"]'); await p.waitForTimeout(150); }
  ok(await p.evaluate(() => App.ui.view === "taikai" && !!document.querySelector(".tk-empty")), `${W}: 種目を全部消しても大会は残る`);
  // 切り替えの選択から大会(入れ物)を選んでも、大会の画面
  await p.click('[data-action="tk-del"]'); await p.click('[data-action="tk-del-yes"]'); await p.waitForTimeout(150);
  ok(await p.evaluate(() => App.ui.view === "home" && !Object.keys(App.events()).length), `${W}: 「この大会を削除」で全部消えてホームへ`);
  // アサミと同じく、作るときに実施種目をまとめて選べる
  await p.click('.make-card[data-mode="taikai"]'); await p.fill('form[data-form="taikai-create"] input[name=name]', "県大会");
  for (const c of ["男子シングルス", "女子ダブルス", "男子団体"]) await p.click(`form[data-form="taikai-create"] .tk-preset:has-text("${c}")`);
  await p.click('form[data-form="taikai-create"] button[type=submit]'); await p.waitForTimeout(250);
  const cats = await p.$$eval(".tk-row .tk-open b", (b) => b.map((x) => x.textContent));
  ok(cats.join("|") === "男子シングルス|女子ダブルス|男子団体", `${W}: 作るときに選んだ実施種目がそろってできる (${cats})`);
  await p.click(".tk-row:nth-child(3) .tk-open"); await p.waitForTimeout(150);
  await p.selectOption('select[data-change="tk-fmt-sel"]', "2d3s"); await p.waitForTimeout(100);
  ok(await p.evaluate(() => App.ev().type === "team" && App.ev().teamFmt === "2d3s"), `${W}: 団体戦の形をあとから変えられる`);
  await p.evaluate(() => { const e = App.ev(); e.players.push({ id: "x1", name: "A高", school: "A高", level: 3 }, { id: "x2", name: "B高", school: "B高", level: 3 }); Core.buildBracket(e); App.render(); });
  ok(await p.$('[data-action="tk-mode"][data-v="league"][disabled]'), `${W}: 組み合わせを作ったあとは対戦方式を変えられない`);
  await p.click('.tk-crumb [data-action="open-taikai"]'); await p.click('[data-action="tk-del"]'); await p.click('[data-action="tk-del-yes"]'); await p.waitForTimeout(150);
  const shot = `/tmp/tk-${W}.png`; await p.click('.make-card[data-mode="taikai"]'); await p.screenshot({ path: shot, fullPage: true });
  ok(!errs.length, `${W}: エラーなし ` + errs.join(" / "));
  }
  await br.close(); console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
})();
