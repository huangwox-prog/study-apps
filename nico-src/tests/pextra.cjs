// 練習試合に持ってきた大会の機能: 届いた点数・審判用紙(回転ごと・1試合)と、回転へ飛ぶバー
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const W = +(process.argv[2] || 1024);
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const ctx = await br.newContext({ viewport: { width: W, height: 1100 } });
  await ctx.addInitScript(() => { window.print = () => { window.__printed = (window.__printed || 0) + 1; }; });
  const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(400);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
  await p.evaluate(() => App.A.sample({ dataset: { type: "demo" } })); await p.waitForTimeout(600);
  await p.evaluate(() => { App.ui.tab = "rounds"; App.render(); });
  ok(await p.$('[data-action="pboard-open"]') == null, "練習試合には、会場用の大きな表示を出さない");
  ok(await p.$(".p-scroll .p-thumb") != null, "回転が多い日は、右はしにつまみ");
  const box = await (await p.$(".p-scroll")).boundingBox(), tb = await (await p.$(".p-thumb")).boundingBox();
  await p.mouse.move(tb.x + tb.width / 2, tb.y + 10); await p.mouse.down();
  await p.mouse.move(tb.x + tb.width / 2, box.y + box.height * 0.6, { steps: 6 });
  const md = await p.evaluate(() => ({ y: scrollY, max: document.documentElement.scrollHeight - innerHeight, tip: document.querySelector(".p-tip").textContent, vis: getComputedStyle(document.querySelector(".p-tip")).display }));
  ok(md.y > md.max * 0.4 && md.y < md.max * 0.75, `つまみを動かすとページが動く (${Math.round(md.y)}/${md.max})`);
  ok(/回転目/.test(md.tip) && md.vis === "block", "動かしている間は「何回転目」を出す: " + md.tip);
  await p.mouse.move(tb.x + tb.width / 2, box.y + box.height + 50, { steps: 4 }); await p.mouse.up();
  const end = await p.evaluate(() => ({ y: scrollY, max: document.documentElement.scrollHeight - innerHeight, th: document.querySelector(".p-thumb").getBoundingClientRect().bottom, bar: document.querySelector(".p-scroll").getBoundingClientRect().bottom }));
  ok(Math.abs(end.y - end.max) < 3 && Math.abs(end.th - end.bar) < 3, "下まで動かすと、いちばん下(つまみも下)");
  await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(100);
  ok(await p.evaluate(() => document.querySelector(".p-thumb").getBoundingClientRect().top - document.querySelector(".p-scroll").getBoundingClientRect().top < 2), "上へ戻ると、つまみも上");
  await p.mouse.click(box.x + box.width / 2, box.y + box.height * 0.5); await p.waitForTimeout(100);
  ok(await p.evaluate(() => { const m = document.documentElement.scrollHeight - innerHeight; return scrollY > m * 0.35 && scrollY < m * 0.65; }), "溝を押すと、そこへ飛ぶ");
  await p.evaluate(() => scrollTo(0, 0));
  ok(await p.$('[data-action="pinlog-open"]') == null, "ログインしていないときは「届いた点数」を出さない");
  // 審判用紙: 回転ごと
  const info = await p.evaluate(() => {
    const e = App.ev(), d = e.practice.rounds.at(-1).day, r = e.practice.rounds.filter((x) => x.day === d).at(-1);
    r.matches.forEach((m, i) => { m.g = [[null, null], [null, null], [null, null]]; m.win = null; m.live = i === 0 ? true : undefined; if (i === 0) m.ct = "3"; });
    r.matches[1].g = [[15, 3], [15, 4], [null, null]]; // 終わった試合は出さない
    App.render();
    const want = r.matches.filter((m) => m.a.filter(Boolean).length && m.b.filter(Boolean).length && !Core.pOutcome(e, m).winner).length;
    return { rid: r.id, want, dbl: r.matches.some((m) => m.a.filter(Boolean).length === 2) };
  });
  await p.click(`[data-action="print-scoresheet"][data-k="p:${info.rid}"]`); await p.waitForTimeout(200);
  const ss = await p.evaluate(() => { const a = document.getElementById("print-area"); return { n: a.querySelectorAll(".ss-page").length, txt: a.textContent.replace(/\s/g, ""), printed: window.__printed }; });
  ok(ss.printed === 1 && ss.n === info.want, `回転の「審判用紙」: まだ終わっていない試合ぶん (${ss.n}/${info.want}枚)`);
  ok(/回転/.test(ss.txt) && /コート3/.test(ss.txt) && /主審/.test(ss.txt) && /第1試合/.test(ss.txt), "回転・コート・試合番号が入る");
  await p.evaluate(() => { dispatchEvent(new Event("afterprint")); });
  // 1試合だけ: 点数の欄を開いて
  const mid = await p.evaluate((rid) => App.ev().practice.rounds.find((r) => r.id === rid).matches[0].id, info.rid);
  await p.evaluate((m) => { App.ui.pOpen = m; App.render(); }, mid);
  await p.click(`[data-action="print-scoresheet"][data-k="m:${mid}"]`); await p.waitForTimeout(200);
  ok(await p.evaluate(() => document.querySelectorAll("#print-area .ss-page").length === 1), "試合カードの「審判用紙」は1枚");
  await p.evaluate(() => { dispatchEvent(new Event("afterprint")); App.ui.pOpen = null; App.render(); });
  // 届いた点数
  const got = await p.evaluate((rid) => {
    window.Cloud = window.Cloud || {}; window.Cloud.user = window.Cloud.user || { id: "x" };
    const e = App.ev(), before = App.pScoreSnap(e), m = e.practice.rounds.find((r) => r.id === rid).matches[2];
    m.g = [[15, 10], [15, 12], [null, null]];
    App.pScoreArrived(e.id, before);
    App.render();
    return { toast: document.getElementById("toast").textContent, mid: m.id };
  }, info.rid);
  ok(/点数が届きました/.test(got.toast), "ほかから点数が入ると知らせる: " + got.toast);
  const nb = await p.$('[data-action="pinlog-open"] .inlog-n');
  ok(nb && (await nb.textContent()) === "1", "「届いた点数」に新しい数");
  await p.click('[data-action="pinlog-open"]'); await p.waitForTimeout(100);
  const li = await p.evaluate(() => [...document.querySelectorAll(".inlog li")].map((x) => x.textContent));
  ok(li.length === 1 && /勝ち/.test(li[0]) && /15-10/.test(li[0]), "一覧に試合と点数: " + li[0]);
  await p.screenshot({ path: "/tmp/pinlog.png" });
  await p.click('.inlog [data-action="pjump"]'); await p.waitForTimeout(300);
  ok(await p.evaluate((m) => App.ui.pOpen === m, got.mid), "「表で見る」でその試合へ");
  const same = await p.evaluate(() => { const e = App.ev(), s = App.pScoreSnap(e); const L0 = localStorage.getItem("nico-inlog-p:" + e.id); App.pScoreArrived(e.id, s); return L0 === localStorage.getItem("nico-inlog-p:" + e.id); });
  ok(same, "変わっていなければ何もしない");
  const mine = await p.evaluate((rid) => { const e = App.ev(), before = App.pScoreSnap(e), m = e.practice.rounds.find((r) => r.id === rid).matches[3]; m.g = [[15, 1], [15, 2], [null, null]]; App.pScoreMine(JSON.parse(JSON.stringify(e))); const L0 = localStorage.getItem("nico-inlog-p:" + e.id); App.pScoreArrived(e.id, before); return L0 === localStorage.getItem("nico-inlog-p:" + e.id); }, info.rid);
  ok(mine, "このブラウザで入れた点数は「届いた」に数えない");
  ok(!errs.length, "エラーなし " + errs.join(" / "));
  await br.close(); console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
})();
