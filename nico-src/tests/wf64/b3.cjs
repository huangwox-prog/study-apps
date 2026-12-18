// B3: 結果を入れてから前の試合の結果を変える・途中棄権・団体リーグ・決勝/下位T・名前の変更・種目の削除
const { open, toTop, goCat } = require("./lib2.cjs");
(async () => {
  const { ctx, p } = await open();
  // 1) 男子S: 1回戦の1試合と、その勝者の2回戦を入れる → 1回戦の勝者を入れ替える
  await goCat(p, "男子シングルス", "bracket");
  const r = await p.evaluate(() => {
    const e = App.ev(); let st = Core.bracketState(e);
    const r0 = Math.min(...Core.bracketMatches(st).map((n) => n.r));
    const m1 = Core.bracketMatches(st).find((n) => n.r === r0 && n.a && n.b && n.a !== "?" && n.b !== "?");
    const win = (n, side) => { [[15, 8], [15, 9]].forEach((g, i) => { Core.setBScore(e, n, i, 0, side === 0 ? g[0] : g[1]); Core.setBScore(e, n, i, 1, side === 0 ? g[1] : g[0]); }); };
    win(m1, 0); App.Store.save(e);
    st = Core.bracketState(e);
    const m2 = Core.bracketMatches(st).find((n) => n.a === m1.a || n.b === m1.a ? n.mid !== m1.mid : false);
    win(m2, m2.a === m1.a ? 0 : 1); App.Store.save(e);
    const before = { m2: m2.mid, m2win: Core.bracketMatches(Core.bracketState(e)).find((n) => n.mid === m2.mid).o.winner };
    // 1回戦をひっくり返す
    const m1n = Core.bracketMatches(Core.bracketState(e)).find((n) => n.mid === m1.mid); win(m1n, 1); App.Store.save(e);
    const m2n = Core.bracketMatches(Core.bracketState(e)).find((n) => n.mid === m2.mid);
    return { m1winNow: m1n.b, m2a: m2n.a, m2b: m2n.b, m2winner: m2n.o.winner, m2games: JSON.stringify(e.bracket.results[m2.mid]) , before };
  });
  console.log("1回戦を変えたあとの2回戦", JSON.stringify(r));
  await p.screenshot({ path: "/tmp/wf/b3-flip.png" });
  // 2) 途中棄権: 1ゲーム目 10-6 の途中で棄権(UIで)
  const card = await p.$$(".bm-cards .bcard");
  let done = false;
  for (const c of card) {
    const sel = await c.$('select[data-change="bwo"]'); const ins = await c.$$("input.score");
    if (!sel || ins.length < 2 || (await ins[0].inputValue())) continue;
    const ids = await Promise.all(ins.map((x) => x.getAttribute("id")));
    await p.click(`[id="${ids[0]}"]`); await p.keyboard.type("10"); await p.click(`[id="${ids[1]}"]`); await p.keyboard.type("6"); await p.keyboard.press("Tab"); await p.waitForTimeout(200);
    const c2 = await p.$(`[id="${ids[0]}"]`); const card2 = await c2.evaluateHandle((x) => x.closest(".bcard"));
    const s2 = await card2.$('select[data-change="bwo"]'); const opts = await s2.$$eval("option", (o) => o.map((x) => x.value + ":" + x.textContent));
    await s2.selectOption(opts[2].split(":")[0]); await p.waitForTimeout(300);
    console.log("途中棄権", opts[2], "→", (await (await p.$(`[id="${ids[0]}"]`)).evaluate((x) => x.closest(".bcard").innerText.replace(/\n+/g, " "))).slice(0, 160));
    done = true; break;
  }
  if (!done) console.log("途中棄権: 空いている試合が見つからない");
  // 3) 女子団体(2複1単・リーグ): 1対戦をUIで(複1→単で2勝したら複2は?)
  await goCat(p, "女子団体", "matches");
  const tie = await p.$(".tm-tie");
  const sels = await tie.$$('select[data-change="tm-pick"]');
  console.log("団体リーグの選手欄", sels.length, "試合の名前", await tie.$$eval(".tm-lab", (x) => x.map((y) => y.textContent).join(" → ")));
  await p.screenshot({ path: "/tmp/wf/b3-tleague.png", fullPage: false });
  // 4) 名前の変更・種目の削除
  await toTop(p);
  await p.fill(".tk-name", "テストB 秋季大会(改)"); await p.press(".tk-name", "Tab"); await p.waitForTimeout(200);
  console.log("名前", await p.evaluate(() => Object.values(App.events()).filter((e) => e.taikai).map((e) => e.taikai.name === "テストB 秋季大会(改)").every(Boolean)));
  console.log("errs", p.errs); await ctx.close();
})();
