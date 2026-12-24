// 点数で勝ちが決まった試合の「勝ち」ボタン: 押しまちがいで点数が消えない(2026-12-24)
// - トーナメント: 光っている「○ 勝ち」を押しても点数は残る。反対側の「勝ち」は確認を出し、やめたら点数は残る
// - リーグ戦: 反対側の「勝ち」は確認を出す
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
let ng = 0;
const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const P = await (await br.newContext({ viewport: { width: 1024, height: 900 } })).newPage();
  const errs = [];
  P.on("pageerror", (e) => errs.push(e.message));
  let answer = false, asked = 0;
  P.on("dialog", (d) => { asked++; (answer ? d.accept() : d.dismiss()).catch(() => {}); });
  await P.goto("file://" + __dirname + "/site/clear/plain.html"); await P.waitForTimeout(300);
  await P.evaluate(() => { localStorage.clear(); localStorage.setItem("nico-welcome-off", "1"); }); await P.reload(); await P.waitForTimeout(300);
  // トーナメント(8人)
  await P.evaluate(() => {
    App.newEvent("tournament", "勝ちボタンの確認", "singles"); const e = App.ev(); e.games = 3; e.points = 21;
    for (let i = 0; i < 8; i++) e.players.push({ id: "p" + i, name: "選手" + i, school: "学校" + (i % 4), level: 3 });
    App.commit(); App.ui.tab = "bracket"; App.render();
  });
  await P.click('[data-action="build"]'); await P.waitForTimeout(300);
  const mid = "r1-0";
  const pts = await P.evaluate(() => App.ev().points);
  for (const [g, s, v] of [[0, 0, pts], [0, 1, pts - 5], [1, 0, pts], [1, 1, pts - 3]]) { await P.click(`#bs-${mid}-${g}-${s}`); await P.keyboard.type(String(v)); await P.waitForTimeout(80); }
  const res = () => P.evaluate((mid) => JSON.stringify(App.ev().bracket.results[mid] || null), mid);
  const before = await res();
  ok(/"g":\[\[/.test(before), "トーナメント: 点数が入る " + before);
  await P.click(`[data-action="bqwin"][data-mid="${mid}"][aria-pressed="true"]`); await P.waitForTimeout(200);
  ok((await res()) === before, "トーナメント: 光っている「勝ち」を押しても点数は消えない");
  await P.click(`[data-action="bqwin"][data-mid="${mid}"]:not([aria-pressed="true"])`); await P.waitForTimeout(200);
  ok(asked === 1 && (await res()) === before, "トーナメント: 反対側の「勝ち」は確認が出て、やめると点数は残る");
  answer = true;
  await P.click(`[data-action="bqwin"][data-mid="${mid}"]:not([aria-pressed="true"])`); await P.waitForTimeout(200);
  const after = JSON.parse(await res());
  ok(asked === 2 && after && after.win && !(after.g || []).length, "トーナメント: 確認で OK すると、反対側の勝ちになる");
  // 点数なしの勝ちは今までどおり(押すと付く・もう一度押すと消える)。確認は出ない
  const n2 = "r1-1";
  await P.click(`[data-action="bqwin"][data-mid="${n2}"]`); await P.waitForTimeout(150);
  ok(!!JSON.parse((await P.evaluate((m) => JSON.stringify(App.ev().bracket.results[m] || null), n2)) || "null"), "点数なしの「勝ち」: 押すと勝ちが付く");
  await P.click(`[data-action="bqwin"][data-mid="${n2}"][aria-pressed="true"]`); await P.waitForTimeout(150);
  ok(!(await P.evaluate((m) => App.ev().bracket.results[m], n2)), "点数なしの「勝ち」: もう一度押すと消える");
  ok(asked === 2, "点数なしの「勝ち」: 確認は出ない");
  ok(!errs.length, "画面のエラーなし " + errs.join(" / "));
  await br.close();
  console.log(ng ? "NG " + ng : "全部OK");
  process.exit(ng ? 1 : 0);
})();
