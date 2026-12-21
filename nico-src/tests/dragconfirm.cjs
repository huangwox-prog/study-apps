// ドラッグで入れ替えるときは確認を出す / 指でのスクロールは入れ替えにならない(長押ししてからだけドラッグ)
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const ctx = await br.newContext({ viewport: { width: 1280, height: 2400 } });
  const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("dialog", (d) => d.accept());
  await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(400);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
  await p.evaluate(() => App.A.sample({ dataset: { type: "demo" } })); await p.waitForTimeout(500);
  await p.evaluate(() => { App.ui.tab = "rounds"; App.render(); }); await p.waitForSelector(".pmatch");
  const R = () => p.evaluate(() => { const e = App.ev(), r = e.practice.rounds[e.practice.rounds.length - 1]; return { ri: e.practice.rounds.length - 1, m: r.matches.map((m) => [m.a.slice(), m.b.slice()]) }; });
  const r0 = await R();
  const k1 = `${r0.ri}:0:a:0`, k2 = `${r0.ri}:1:b:0`, A1 = r0.m[0][0][0], B1 = r0.m[1][1][0];
  const pdrag = (src, dst, type, hold, dy) => p.evaluate(async ([src, dst, type, hold, dy]) => {
    const el = document.querySelector(src); el.scrollIntoView({ block: "center" }); const b = el.getBoundingClientRect(), x = b.left + 3, y = b.top + 3;
    let tx = x, ty = y + dy;
    if (dst) { const t = document.querySelector(dst).getBoundingClientRect(); tx = t.left + t.width / 2; ty = t.top + t.height / 2; } // まん中に落とす(角は丸いので、すみの1点は外になる)
    const o = (x, y) => ({ bubbles: true, cancelable: true, pointerId: 7, pointerType: type, isPrimary: true, clientX: x, clientY: y, button: 0 });
    el.dispatchEvent(new PointerEvent("pointerdown", o(x, y)));
    await new Promise((r) => setTimeout(r, hold));
    for (let i = 1; i <= 8; i++) document.dispatchEvent(new PointerEvent("pointermove", o(x + ((tx - x) * i) / 8, y + ((ty - y) * i) / 8)));
    const armed = !!document.querySelector(".drag-armed");
    document.dispatchEvent(new PointerEvent("pointerup", o(tx, ty)));
    await new Promise((r) => setTimeout(r, 200));
    return armed;
  }, [src, dst, type, hold, dy || 0]);
  const mdrag = () => pdrag(`.member[data-drag-id="${k1}"]`, `.member[data-drop-id="${k2}"]`, "mouse", 0);
  await mdrag();
  ok(await p.isVisible(".swap-ask"), "ドラッグして離すと確認が出る");
  ok(/入れ替えますか/.test(await p.textContent(".swap-ask h3")), "『〜と〜を入れ替えますか？』と出る: " + (await p.textContent(".swap-ask h3")));
  ok(JSON.stringify((await R()).m) === JSON.stringify(r0.m), "確認の前はまだ入れ替わらない");
  await p.waitForTimeout(400); await p.click('.swap-ask [data-action="swap-no"]'); await p.waitForTimeout(200);
  ok(!(await p.$(".swap-ask")) && JSON.stringify((await R()).m) === JSON.stringify(r0.m), "『やめる』で何も変わらない");
  await p.waitForTimeout(400); await mdrag(); ok(await p.isVisible(".swap-ask"), "2回目のドラッグでも確認が出る"); await p.waitForTimeout(400); await p.click(".swap-ask h3"); await p.waitForTimeout(150);
  ok(await p.isVisible(".swap-ask"), "確認の中の文字を押しても閉じない");
  await p.click('[data-action="swap-yes"]'); await p.waitForTimeout(250);
  const r1 = await R();
  ok(r1.m[0][0][0] === B1 && r1.m[1][1][0] === A1 && !(await p.$(".swap-ask")), "『入れ替える』で入れ替わる");
  const k3 = `${r1.ri}:2:a:0`;
  const before = JSON.stringify((await R()).m);
  await pdrag(`.member[data-drag-id="${k3}"]`, null, "touch", 50, -120);
  ok(!(await p.$(".swap-ask")) && JSON.stringify((await R()).m) === before, "指ですぐ動かす(スクロール)と、入れ替えにならない");
  const armed = await pdrag(`.member[data-drag-id="${k3}"]`, null, "touch", 450, -120);
  ok(armed, "長押ししてから動かすとドラッグになる");
  ok(JSON.stringify((await R()).m) === before, "長押しドラッグでも、確認の前は入れ替わらない");
  if (await p.$(".swap-ask")) { await p.waitForTimeout(400); await p.click('[data-action="swap-no"]'); }
  ok(!errs.length, "画面のエラーなし " + errs.join(" / "));
  await br.close(); console.log(ng ? `NG ${ng}` : "ALL OK"); process.exit(ng ? 1 : 0);
})();
