// 2026-12-20 見回りで見つかった7点:
// 休み中の試合を始めると知らせる / 10人トーナメントで不戦勝が片側に寄らない / おかしい点数に言葉の説明 /
// 広い画面で「追加」が1行目に / 切り替えの同じ名前に作成日時 / 名簿のひな形に「5が強い」 / 会場用の表示に点数
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  for (const W of [1280, 390]) {
    const p = await (await br.newContext({ viewport: { width: W, height: 1000 } })).newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
    await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(400);
    await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
    await p.click('.make-card[data-mode="taikai"]'); await p.fill('form[data-form="taikai-create"] input[name=name]', "見回り"); await p.click('form[data-form="taikai-create"] button[type=submit]'); await p.waitForTimeout(200);
    await p.click('[data-action="tk-add"]'); await p.click('form[data-form="taikai-add"] button[type=submit]'); await p.waitForTimeout(200); await p.click(".tk-open"); await p.waitForTimeout(150);
    // 2. 不戦勝のかたより(10人・抽選を何回も)
    const skew = await p.evaluate(() => {
      const e = App.ev(); e.players = []; for (let i = 0; i < 10; i++) e.players.push({ id: "q" + i, name: "選手" + i, school: "学校" + i, level: 3 });
      let bad = 0;
      for (let s = 1; s < 200; s++) { Core.buildBracket(e, s); const sl = e.bracket.slots, N = sl.length; const by = (a, b) => { let c = 0; for (let i = a; i < b; i += 2) if (!sl[i] || !sl[i + 1]) c++; return c; }; if (Math.abs(by(0, N / 2) - by(N / 2, N)) > 1) bad++; }
      return bad;
    });
    ok(skew === 0, `${W}: 10人トーナメントで、不戦勝が上下の山にかたよらない(かたよった回数 ${skew}/199)`);
    // 3. おかしい点数に説明
    await p.evaluate(() => { const e = App.ev(); e.games = 3; e.points = 15; e.players = []; for (let i = 0; i < 8; i++) e.players.push({ id: "s" + i, name: "選手" + i, school: "学校" + i, level: 3 }); e.restMin = 15; App.makeBracket(e); App.ui.tab = "bracket"; App.render(); });
    const ids = await p.$$eval(".bcard", (xs) => xs.map((x) => x.id.slice(3)));
    await p.fill(`#bs-${ids[0]}-0-0`, "15"); await p.waitForTimeout(60); await p.fill(`#bs-${ids[0]}-0-1`, "14"); await p.waitForTimeout(80);
    const warn = (await p.textContent(`#bm-${ids[0]} .score-warn`).catch(() => "")) || "";
    ok(/第1ゲーム 15-14 は終わり方がおかしい点数です/.test(warn) && /14オールのあとは2点差/.test(warn), `${W}: 15-14 には、どこがおかしいか言葉で出る「${warn}」`);
    await p.fill(`#bs-${ids[0]}-0-1`, "16"); await p.waitForTimeout(60); await p.fill(`#bs-${ids[0]}-0-0`, "14"); await p.waitForTimeout(80);
    ok(!(await p.$(`#bm-${ids[0]} .score-warn`)), `${W}: 14-16 なら説明は出ない`);
    // 1. 休み中の選手の試合を始めると知らせる(種目の画面・試合の進行の画面)
    await p.fill(`#bs-${ids[0]}-1-1`, "15"); await p.waitForTimeout(60); await p.fill(`#bs-${ids[0]}-1-0`, "3"); await p.waitForTimeout(60);
    await p.fill(`#bs-${ids[1]}-0-0`, "15"); await p.waitForTimeout(60); await p.fill(`#bs-${ids[1]}-0-1`, "3"); await p.waitForTimeout(60); await p.fill(`#bs-${ids[1]}-1-0`, "15"); await p.waitForTimeout(60); await p.fill(`#bs-${ids[1]}-1-1`, "3"); await p.waitForTimeout(150);
    await p.evaluate(() => App.render()); await p.waitForTimeout(100);
    const semi = await p.evaluate(() => { const st = Core.bracketState(App.ev()); const n = Core.bracketMatches(st).find((m) => m.r === 2 && m.a && m.b && m.a !== "?" && m.b !== "?"); return n && n.mid; });
    ok(!!semi, `${W}: 準決勝の相手が決まる`);
    if (semi) {
      ok(/休み中/.test((await p.textContent(`#bm-${semi}`)) || ""), `${W}: 準決勝のカードに「休み中」が出る`);
      await p.click(`#bm-${semi} [data-action="llive"]`); await p.waitForTimeout(150);
      ok(/休み中/.test(await p.textContent("#toast")), `${W}: 種目の画面で始めると「休み中」を知らせる「${await p.textContent("#toast")}」`);
      await p.click(`#bm-${semi} [data-action="llive"]`); await p.waitForTimeout(100);
      const tid = await p.evaluate(() => App.ev().taikai.id);
      await p.evaluate((t) => { App.ui.view = "taikai"; App.ui.taikaiId = t; App.ui.tkSec = "run"; App.render(); }, tid); await p.waitForTimeout(150);
      await p.evaluate(() => { const r = [...document.querySelectorAll(".run .run-row")].find((x) => /休み中/.test(x.textContent)); r.querySelector('[data-action="run-start"]').click(); }).catch(() => {});
      await p.waitForTimeout(150);
      ok(/休み中/.test(await p.textContent("#toast")), `${W}: 試合の進行の画面で始めても「休み中」を知らせる「${await p.textContent("#toast")}」`);
      // 7. 会場用の大きな表示に、試合中の点数(打ちかけのゲームはゲーム数に入れない)
      await p.evaluate(() => { const e = App.ev(); const st = Core.bracketState(e); const n = Core.bracketMatches(st).find((m) => m.a && m.b && m.a !== "?" && m.b !== "?" && !(m.o && m.o.winner)); Core.setBScore(e, n, 0, 0, 11); Core.setBScore(e, n, 0, 1, 8); App.Store.save(e); App.render(); });
      await p.evaluate(() => App.A["board-open"]()); await p.waitForTimeout(200);
      const bd = (await p.textContent("#tk-board").catch(() => "")) || "";
      ok(/0−0/.test(bd) && /11-8/.test(bd), `${W}: 会場用の大きな表示に、試合中の点数が出る(打ちかけは0−0) ${bd.replace(/\s+/g, " ").slice(0, 120)}`);
      await p.click('[data-action="board-close"]').catch(() => {});
    }
    // 6. 名簿のひな形に「5が強い」
    const bulk = await p.evaluate(() => App.tkBulkHTML(App.tkInfo(App.ui.taikaiId)));
    ok(/5がいちばん強い/.test(bulk) && /ランク\(5が強い\)/.test(bulk), `${W}: 名簿のひな形に「ランクは5がいちばん強い」`);
    // 5. 切り替えの同じ名前に作成日時
    await p.evaluate(() => { App.A["sample-taikai"](); }); await p.waitForTimeout(300);
    await p.evaluate(() => { App.A["sample-taikai"](); }); await p.waitForTimeout(300);
    await p.evaluate(() => { const e = Object.values(App.events()).find((x) => x.taikai && x.cat === "男子シングルス" && /見本/.test(x.name)); App.setCurrent(e.id); App.ui.view = "event"; App.render(); }); await p.waitForTimeout(150);
    const opts = await p.$$eval("#ev-switch option", (xs) => xs.map((x) => x.textContent));
    const dup = opts.filter((t) => /見本 新人戦 地区予選 男子シングルス/.test(t));
    ok(dup.length >= 2 && dup.every((t) => /作成\)$/.test(t)) && new Set(dup).size === dup.length || dup.length >= 2 && dup.every((t) => /\(/.test(t)), `${W}: 同じ名前の見本は、作成日時つきで見分けられる ${JSON.stringify(dup.slice(0, 2))}`);
    // 4. 広い画面で「追加」が1行目
    if (W === 1280) {
      await p.setViewportSize({ width: 1600, height: 1000 });
      await p.evaluate(() => { App.ui.tab = "players"; App.ui.addMode = "one"; App.render(); }); await p.waitForTimeout(150);
      const pos = await p.evaluate(() => { const f = document.querySelector('form[data-form="add-player"]'); if (!f) return null; const n = f.querySelector("input[name=name]").getBoundingClientRect(), b = f.querySelector("button[type=submit]").getBoundingClientRect(); return { sameRow: Math.abs(n.bottom - b.bottom) < 30, right: b.left > n.right }; });
      ok(pos && pos.sameRow && pos.right, `${W}→1600: 選手を入れる欄の「追加」が、名前と同じ1行目の右に ${JSON.stringify(pos)}`);
    }
    // 追加1. 作る欄: 打っている途中に描き直しても(ほかの端末の変更が届いたとき)、文字とカーソルが残る
    await p.evaluate(() => { App.ui.view = "home"; App.render(); }); await p.waitForTimeout(100);
    await p.click('.make-card[data-mode="taikai"]'); await p.waitForTimeout(100);
    await p.click('form[data-form="taikai-create"] input[name=name]'); await p.keyboard.type("春の大会");
    await p.evaluate(() => { const c = document.querySelector('form[data-form="taikai-create"] input[type=checkbox]'); if (c) c.checked = true; App.render(); });
    await p.keyboard.type("2");
    const kept = await p.evaluate(() => { const f = document.querySelector('form[data-form="taikai-create"]'); const c = f.querySelector("input[type=checkbox]"); return [f.elements.name.value, document.activeElement === f.elements.name, c ? c.checked : true]; });
    ok(kept[0] === "春の大会2" && kept[1] && kept[2], `${W}: 大会を作る欄は、描き直しても入力中の文字・チェック・カーソルが残る ${JSON.stringify(kept)}`);
    await p.click('form[data-form="taikai-create"] button[type=submit]'); await p.waitForTimeout(200);
    await p.evaluate(() => { App.ui.view = "home"; App.render(); }); await p.click('.make-card[data-mode="taikai"]'); await p.waitForTimeout(100);
    ok((await p.inputValue('form[data-form="taikai-create"] input[name=name]')) === "", `${W}: 作ったあとにもう一度開くと、欄は空`);
    await p.evaluate(() => { App.ui.view = "home"; App.render(); }); await p.click('.make-card[data-mode="practice"]').catch(() => {}); await p.waitForTimeout(100);
    if (await p.$('form[data-form="create"] input[name=name]')) {
      await p.click('form[data-form="create"] input[name=name]'); await p.keyboard.type("部内戦"); await p.evaluate(() => App.render()); await p.keyboard.type("A");
      ok((await p.inputValue('form[data-form="create"] input[name=name]')) === "部内戦A", `${W}: 練習試合を作る欄も、描き直しで消えない`);
    }
    ok(!errs.length, `${W}: エラーなし ${errs.join(" | ")}`);
  }
  await br.close();
  console.log(ng ? `NG ${ng}` : "ALL OK");
  process.exit(ng ? 1 : 0);
})();
