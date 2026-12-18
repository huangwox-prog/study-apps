// C1: iPhone(Safari)で、作る→名簿(一括)→受付で欠席→表を作る→進行
const { open, toTop, goCat } = require("./lib2.cjs");
(async () => {
  const pw = require("/tmp/wk/node_modules/playwright");
  const { ctx, p } = await open(390, 844, true, { webkit: true, ctx: Object.assign({}, pw.devices["iPhone 13"]) });
  const tap = async (s) => { const el = await p.waitForSelector(s, { state: "attached", timeout: 8000 }); await el.evaluate((x) => x.scrollIntoView({ block: "center" })); await p.waitForTimeout(80); try { await el.tap({ timeout: 3000 }); } catch (_) { p.errs.push("TAPできない: " + s); await el.evaluate((x) => x.click()); } };
  await tap('[data-action="pick-mode"][data-mode="taikai"]'); await p.waitForTimeout(300);
  await p.fill('form[data-form="taikai-create"] input[name=name]', "テストC 市民大会");
  for (const i of [0, 1, 4, 5]) await p.tap(`form[data-form="taikai-create"] .tk-preset:has(input[value="${i}"])`);
  await p.selectOption('form[data-form="taikai-create"] select[name="fmt-5"]', "2d3s");
  await tap('form[data-form="taikai-create"] button[type=submit]'); await p.waitForTimeout(400);
  console.log("種目", await p.$$eval(".tk-row", (r) => r.map((x) => x.innerText.split("\n")[0]).join(" / ")));
  // 64人: 男子32(男子S全員・男子団体は6校×5人+α)、女子32(女子S)、混合D 16組
  const S = ["一中", "二中", "三中", "四中", "五中", "六中", "七中", "八中"];
  const rows = [["名前", "学校", "種目", "ペアの相手"]];
  for (let s = 0; s < 8; s++) for (let i = 0; i < 4; i++) {
    const b = `男${s}${i} 太郎`, g = `女${s}${i} 花子`;
    rows.push([b, S[s], s < 6 || i < 2 ? "男子S・男子団体・混合D" : "男子S・混合D", g]);
    rows.push([g, S[s], "女子S・混合D", b]);
  }
  // 団体は5人いる学校が要る → 一中〜六中に1人ずつ足す(男子団体だけ)
  for (let s = 0; s < 6; s++) rows.push([`補${s} 次郎`, S[s], "男子団体", ""]);
  await tap("details[data-bulk] summary"); await p.waitForTimeout(200);
  await p.fill("#tk-bulk", rows.map((r) => r.join("\t")).join("\n")); await p.waitForTimeout(300);
  await p.screenshot({ path: '/tmp/wf/c1-bulk.png', fullPage: true }); console.log('go', await p.$eval('[data-action="tk-bulk-go"]', (b) => JSON.stringify(b.getBoundingClientRect()) + ' dis=' + b.disabled + ' vis=' + getComputedStyle(b).visibility)); await tap('[data-action="tk-bulk-go"]'); await p.waitForTimeout(500);
  console.log("入った", await p.evaluate(() => Object.values(App.events()).filter((e) => e.taikai && !e.tkShell).map((e) => `${e.cat}:${e.players.length}/${(e.pairs || []).length}`).join(" ")));
  // 抽選の前に、受付で2人欠席
  await toTop(p);
  await tap("details[data-rec] summary"); await p.waitForTimeout(200);
  await tap('[data-action="rec-abs"] >> nth=0'); await p.waitForTimeout(200);
  await tap('[data-action="rec-abs"] >> nth=5'); await p.waitForTimeout(200);
  const abs = await p.evaluate(() => Object.values(App.events()).find((e) => e.tkShell).absent);
  console.log("欠席", abs);
  // 男子Sの表を作る(欠席の人は?)
  await goCat(p, "男子シングルス", "bracket");
  await tap('[data-action="build"]'); await p.waitForTimeout(400);
  const ms = await p.evaluate(() => { const e = App.ev(), st = Core.bracketState(e); const em = Core.entryMap(e); const sh = Object.values(App.events()).find((x) => x.tkShell); const absSet = new Set(sh.absent); const key = (x) => x.name.replace(/\s+/g, "") + "|" + x.school; return { inBracket: e.bracket.slots.filter((id) => id && absSet.has(key(em[id]))).length, wo: Core.bracketMatches(st).filter((n) => n.o && n.o.wo).length }; });
  console.log("欠席の人が表にいる", ms.inBracket, "不戦勝になった試合", ms.wo);
  await p.screenshot({ path: "/tmp/wf/c1-ms.png" });
  // スマホの横はみ出し
  const ov = await p.evaluate(() => [...document.querySelectorAll("main *")].filter((x) => x.getBoundingClientRect().right > innerWidth + 2 && !x.closest(".bracket-wrap, .tk-tabs, .tabs, .table-wrap")).slice(0, 5).map((x) => x.tagName + "." + x.className));
  console.log("はみ出し", ov);
  console.log("errs", p.errs); await ctx.close();
})();
