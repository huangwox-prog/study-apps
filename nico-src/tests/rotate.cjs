// 回転の画面(報告9): ①「出場しない」の人をドラッグ・⇄ で試合へ ②試合を消す ③空き枠はタップして入れる人を選ぶ
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  for (const [w, touch] of [[1280, false], [1024, true], [390, true]]) {
    const ctx = await br.newContext({ viewport: { width: w, height: 1400 }, hasTouch: touch, isMobile: touch && w < 600 });
    const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("dialog", (d) => d.accept());
    const tap = (sel) => (touch ? p.tap(sel) : p.click(sel));
    await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(400);
    await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
    await p.evaluate(() => App.A.sample({ dataset: { type: "demo" } })); await p.waitForTimeout(500);
    // 最後の回転で、1番の試合の a の1人目を「出場しない」にする(空き枠ができる)
    const X = await p.evaluate(() => {
      const e = App.ev(), r = e.practice.rounds[e.practice.rounds.length - 1], m = r.matches[0], id = m.a[0];
      m.a[0] = null; r.out = (r.out || []).concat(id); m.g = []; m.win = null; App.ui.tab = "rounds"; App.render(); return id;
    });
    await p.waitForSelector(".pmatch");
    const S = () => p.evaluate(() => { const e = App.ev(), ri = e.practice.rounds.length - 1, r = e.practice.rounds[ri]; return { ri, n: r.matches.length, ids: r.matches.map((m) => m.id), m: r.matches.map((m) => [m.a.slice(), m.b.slice()]), rest: r.rest.slice(), out: (r.out || []).slice() }; });
    let s = await S();
    const slot = `button.empty-slot[data-drop-id="${s.ri}:0:a:0"]`;
    // ③ 空き枠
    ok(await p.isVisible(slot), `${w}: 空き枠が出る`);
    const st = await p.textContent(slot);
    ok(/選手を入れる/.test(st) && !/置き場/.test(st), `${w}: 空き枠の文が「＋ 選手を入れる」: ${st.trim()}`);
    // ① 試合に入っていない人に「出場しない」の名前がドラッグできる形で出る
    const chip = `.bench .bchip[data-drag="pbenchp"][data-drag-id="${s.ri}:${X}"]`;
    ok(await p.isVisible(chip), `${w}: 試合に入っていない人の欄に、出場しない人の名前が出る`);
    ok(/出場しない/.test(await p.textContent(chip)), `${w}: 名前に「出場しない」の印`);
    // ③ 空き枠をタップ → 選ぶ画面 → やめる
    await p.$eval(slot, (el) => el.scrollIntoView({ block: "center" }));
    await tap(slot); await p.waitForTimeout(200);
    ok(await p.isVisible(".slot-ask"), `${w}: 空き枠をタップすると、入れる人を選ぶ画面が出る`);
    ok(await p.isVisible(`.slot-ask [data-action="pslot-go"][data-id="${X}"]`), `${w}: 選ぶ画面に出場しない人が出る`);
    await tap('.slot-ask [data-action="pslot-no"]'); await p.waitForTimeout(150);
    ok(!(await p.$(".slot-ask")) && JSON.stringify((await S()).m) === JSON.stringify(s.m), `${w}: 『やめる』で何も変わらない`);
    // ③ 選ぶ → 入る
    await tap(slot); await p.waitForTimeout(200);
    await tap(`.slot-ask [data-action="pslot-go"][data-id="${X}"]`); await p.waitForTimeout(250);
    s = await S();
    ok(s.m[0][0][0] === X && !s.out.includes(X) && !(await p.$(".slot-ask")), `${w}: 名前を押すと空き枠に入り、「出場しない」から外れる`);
    // ① ⇄ でも入る: もう一度出場しないに戻してから
    await p.evaluate((X) => { const e = App.ev(), r = e.practice.rounds[e.practice.rounds.length - 1]; r.matches[0].a[0] = null; r.out.push(X); App.render(); }, X);
    await p.$eval(chip, (el) => el.scrollIntoView({ block: "center" }));
    await tap(`${chip} .swap-btn`); await p.waitForTimeout(150);
    ok(await p.isVisible("#pick-bar"), `${w}: 出場しない人の ⇄ を押すと選んだ状態になる`);
    await p.$eval(slot, (el) => el.scrollIntoView({ block: "center" }));
    await tap(slot); await p.waitForTimeout(250);
    s = await S();
    ok(s.m[0][0][0] === X && !s.out.includes(X) && !(await p.$(".slot-ask")), `${w}: ⇄ → 空き枠をタップで入る(選ぶ画面は出ない)`);
    // ① ドラッグでも入る(マウス)
    if (!touch) {
      // 空き枠を、いちばん下の試合に作る(名前の欄の近く。画面の中でドラッグできるように)
      const L = await p.evaluate((X) => { const e = App.ev(), r = e.practice.rounds[e.practice.rounds.length - 1], i = r.matches.length - 1; r.matches[0].a[0] = r.matches[i].a[0]; r.matches[i].a[0] = null; r.out.push(X); App.render(); return i; }, X);
      const slotL = `button.empty-slot[data-drop-id="${s.ri}:${L}:a:0"]`;
      await p.evaluate(async ([src, dst]) => {
        const el = document.querySelector(src + " .plink"); el.scrollIntoView({ block: "center" }); const b = el.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2; // 名前をつかむ
        const t = document.querySelector(dst); const tb = t.getBoundingClientRect(), tx = tb.left + 10, ty = tb.top + 10;
        const o = (x, y) => ({ bubbles: true, cancelable: true, pointerId: 7, pointerType: "mouse", isPrimary: true, clientX: x, clientY: y, button: 0 });
        el.dispatchEvent(new PointerEvent("pointerdown", o(x, y)));
        for (let i = 1; i <= 8; i++) document.dispatchEvent(new PointerEvent("pointermove", o(x + ((tx - x) * i) / 8, y + ((ty - y) * i) / 8)));
        document.dispatchEvent(new PointerEvent("pointerup", o(tx, ty)));
        await new Promise((r) => setTimeout(r, 200));
      }, [chip, slotL]);
      ok(await p.isVisible(".swap-ask"), `${w}: 出場しない人の名前をつかんでドラッグすると確認が出る`);
      await p.waitForTimeout(400); await p.click('[data-action="swap-yes"]'); await p.waitForTimeout(250);
      s = await S();
      ok(s.m[L][0][0] === X && !s.out.includes(X), `${w}: ドラッグで空き枠に入る`);
    }
    // ② 試合を消す
    const id2 = s.ids[1], inM = [...s.m[1][0], ...s.m[1][1]].filter(Boolean);
    const del = `#pm-${id2} [data-action="pmdel"]`;
    ok(await p.isVisible(del), `${w}: 試合に「消す」ボタンがある`);
    await p.$eval(del, (el) => el.scrollIntoView({ block: "center" }));
    await tap(del); await p.waitForTimeout(200);
    ok(await p.isVisible(`#pm-${id2} [data-action="pmdel-yes"]`) && (await S()).n === s.n, `${w}: 押すと確認が出て、まだ消えない`);
    await tap(`#pm-${id2} [data-action="cancel"]`); await p.waitForTimeout(150);
    ok(!(await p.$(`[data-action="pmdel-yes"]`)) && (await S()).n === s.n, `${w}: 『やめる』で消えない`);
    await tap(del); await p.waitForTimeout(150); await tap(`#pm-${id2} [data-action="pmdel-yes"]`); await p.waitForTimeout(250);
    const s2 = await S();
    ok(s2.n === s.n - 1 && !s2.ids.includes(id2), `${w}: 『消す』で試合がなくなる`);
    ok(inM.every((x) => s2.rest.includes(x)), `${w}: 入っていた人は「休み」になる`);
    ok((await p.$$eval(".bench .bchip.rest", (l) => l.length)) >= inM.length, `${w}: 休みの人は、試合に入っていない人の欄に出る`);
    ok(!(await p.$$eval(".rest-out b", (l) => l.map((x) => x.textContent).join(" "))).includes(await p.evaluate((id) => App.ev().players.find((x) => x.id === id).name, inM[0])), `${w}: 消した試合の人は、上の休みの欄には重ねて出さない`);
    // 名前を押すと(動かさなければ)選手のページが開く
    await tap(`.bench .bchip.rest .plink`); await p.waitForTimeout(250);
    ok(await p.isVisible('[data-action="pplayer-close"]'), `${w}: 名前を押すと選手のページが開く`);
    await tap('[data-action="pplayer-close"]'); await p.waitForTimeout(200);
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${w}: 横にはみ出さない`);
    if (w === 1024) await p.screenshot({ path: "/tmp/rotate-1024.png", fullPage: false });
    ok(!errs.length, `${w}: 画面のエラーなし ${errs.join(" / ")}`);
    await ctx.close();
  }
  console.log(ng ? `NG ${ng}件` : "全部OK");
  await br.close(); process.exit(ng ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
