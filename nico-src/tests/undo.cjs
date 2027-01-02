// 前の状態に戻す(1/2): 消す・作り直す・名簿を入れる の直前に、ひとりでに控えが残る → 種目1つだけ戻る(ほかの種目の点数は動かない) / 戻したあとも戻せる / 読み込み直しても残る / 大会を消すと控えも消える / 保存した形がそのまま戻る
const { ok, finish, launch, serve, openAsTeacher, makeTaikai } = require("./lib/browser.cjs");
(async () => {
  // file:// では控えの箱(IndexedDB)が使えないことがあるので、http で開く
  const PORT = 8791, H = `http://localhost:${PORT}/clear/`, U = H + "plain.html"; serve(PORT);
  const br = await launch();
  for (const W of [1280, 390]) {
    const ctx = await br.newContext({ viewport: { width: W, height: 900 } }), p = await ctx.newPage(), errs = []; p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(U); await p.waitForTimeout(700); await makeTaikai(p, "見本大会");
    const sec = async (s) => { await p.evaluate((s) => { const t = Object.values(App.events()).find((e) => e.tkShell); App.ui.taikaiId = t.taikai.id; App.ui.view = "taikai"; App.A["tk-sec"]({ dataset: { sec: s } }); }, s); await p.waitForTimeout(250); };
    await sec("bulk");
    const N = Array.from({ length: 16 }, (_, i) => `選手${i}\t学校${i % 5}\t${i < 8 ? "男子S" : "女子S"}`).join("\n");
    await p.fill("#tk-bulk", "名前\t学校\t種目\n" + N); await p.click('[data-action="tk-bulk-go"]'); await p.waitForTimeout(200);
    const kid = (c) => p.evaluate((c) => { const e = Object.values(App.events()).find((x) => x.cat === c); return e && { id: e.id, n: e.players.length, done: Core.totals(e).finished, slots: e.bracket ? e.bracket.slots.join() : "", res: JSON.stringify((e.bracket || {}).results || {}) }; }, c);
    const openKid = async (c) => { const k = await kid(c); await p.evaluate((id) => { App.A["open-event"]({ dataset: { id } }); App.ui.tab = "bracket"; App.render(); }, k.id); await p.waitForTimeout(80); };
    const win = (k) => p.evaluate((k) => { const e = App.ev(), st = Core.bracketState(e); Core.bracketMatches(st).filter((n) => n.a && n.b && n.a !== "?" && n.b !== "?" && !(n.o && n.o.winner)).slice(0, k).forEach((n) => { e.bracket.results[n.mid] = { a: n.a, b: n.b, g: [[15, 8], [15, 9]] }; App.commit(); App.render(); }); }, k);
    for (const c of ["男子シングルス", "女子シングルス"]) { await openKid(c); await p.click('[data-action="build"]'); await p.waitForTimeout(100); await win(3); }
    const A = await kid("男子シングルス"), rows = async () => { await sec("settings"); await p.waitForTimeout(200); return p.$$eval(".undo-list li", (l) => l.map((x) => x.innerText.replace(/\s+/g, " "))); };
    const restore = async (t) => { await p.click(`.undo-list li:has-text("${t}") [data-action="undo-ask"]`); await p.waitForTimeout(80); const q = await p.textContent(".undo-list .confirm"); await p.click('[data-action="undo-yes"]'); await p.waitForTimeout(250); return q; };

    // 1. 組み合わせを消した
    await openKid("男子シングルス"); await p.click('[data-action="tk-clear"]'); ok(/前の状態に戻す/.test(await p.textContent(".tk-clear")), `${W}: 消す前の一言に、戻せる場所が出る`); await p.click('[data-action="tk-clear-yes"]'); await p.waitForTimeout(150);
    ok((await kid("男子シングルス")).slots === "", `${W}: 組み合わせを消した`);
    await openKid("女子シングルス"); await win(1); const B = await kid("女子シングルス"); // そのあと、ほかの種目は進む
    let l = await rows(); ok(l.length === 1 && /組み合わせを消す前 8人・試合 3\/7/.test(l[0]), `${W}: 控えが1つ (${l.join(" | ")})`);
    if (process.env.SHOTS) await p.locator(".undo").screenshot({ path: `${process.env.SHOTS}/undo-1-${W}.png` });
    const q = await restore("組み合わせを消す前"); ok(/試合 0\/0 → 戻すと: 8人・試合 3\/7/.test(q), `${W}: 戻す前に、今と戻したあとを見せる (${q.slice(0, 90)})`);
    ok(JSON.stringify(await kid("男子シングルス")) === JSON.stringify(A), `${W}: 男子は、表も点数もそのまま戻る`);
    ok(JSON.stringify(await kid("女子シングルス")) === JSON.stringify(B) && B.done === 4, `${W}: 女子に後から入れた点数は動かない`);
    l = await rows(); ok(/戻す前/.test(l[0]), `${W}: 戻す直前の形も残る (${l[0]})`);

    // 2. 種目を消した → 読み込み直し → 戻す
    await sec("kids"); await p.click('.tk-row:has-text("男子シングルス") [data-action="del-home"]'); await p.click('[data-action="del-home-yes"]'); await p.waitForTimeout(200); ok(!(await kid("男子シングルス")), `${W}: 種目を消した`);
    await p.reload(); await p.waitForTimeout(800);
    await rows(); await restore("種目を消す前"); ok(JSON.stringify(await kid("男子シングルス")) === JSON.stringify(A), `${W}: 読み込み直したあとでも、消した種目が表と点数ごと戻る`);
    await p.reload(); await p.waitForTimeout(800); ok(JSON.stringify(await kid("男子シングルス")) === JSON.stringify(A), `${W}: 戻したものは保存されている`);

    // 3. 作り直し
    await openKid("男子シングルス"); await p.click('[data-action="build"]'); await p.click('[data-action="build-yes"]'); await p.waitForTimeout(150);
    l = await rows(); ok(/組み合わせを変える前.*試合 3\/7/.test(l[0]), `${W}: 表を作り直す前も残る (${l[0]})`); await restore("組み合わせを変える前"); ok(JSON.stringify(await kid("男子シングルス")) === JSON.stringify(A), `${W}: 作り直す前に戻る`);
    // 3.5 続けて直したとき(1分以内): 消す直前は必ず残る。入れ替えが続いたときは、はじめの1つといちばん新しい1つ
    const edit = (fn) => p.evaluate((fn) => { const e = Object.values(App.events()).find((x) => x.cat === "男子シングルス"); new Function("e", fn)(e); App.Store.save(e); return e.bracket.slots.join(); }, fn);
    const swap = (i, j) => edit(`Core.swapSlots(e, ${i}, ${j})`), del = (i) => edit(`const id = e.bracket.slots[${i}]; e.players = e.players.filter((x) => x.id !== id); Core.dropFromDraw(e, [id]);`);
    const recs = () => p.evaluate(async () => { const t = App.ui.taikaiId, d = (await indexedDB.databases()).find((x) => /^nico-undo/.test(x.name)); return new Promise((ok) => { const r = indexedDB.open(d.name); r.onsuccess = () => { const q = r.result.transaction("s").objectStore("s").getAll(); q.onsuccess = () => { r.result.close(); ok(q.result.filter((x) => x.cat === "男子シングルス").map((x) => [x.no, x.why, JSON.parse(x.json).bracket ? JSON.parse(x.json).bracket.slots.join() : ""])); }; }; }); });
    await sec("kids"); await edit("e.bracket.results = {}"); await p.waitForTimeout(60);
    const no0 = Math.max(...(await recs()).map((x) => x[0])), s1 = await swap(0, 2), s2 = await del(4), s3 = await del(6); await p.waitForTimeout(150);
    let rs = (await recs()).filter((x) => x[0] > no0); const red = rs.filter((x) => x[1] === "選手を減らす前").map((x) => x[2]);
    ok(red.length === 2 && red[0] === s1 && red[1] === s2, `${W}: 入れ替えのすぐあとに2人続けて消しても、それぞれの直前が残る (${rs.map((x) => x[1]).join("・")})`);
    const no1 = Math.max(...rs.map((x) => x[0])), w = []; for (const [i, j] of [[0, 2], [1, 3], [0, 1], [2, 3]]) w.push(await swap(i, j)); await p.waitForTimeout(150);
    rs = (await recs()).filter((x) => x[0] > no1); ok(rs.length === 1 && rs[0][2] === w[2] && rs[0][1] === "組み合わせを変える前", `${W}: 入れ替えが続いても控えは増えず、最後の入れ替えの直前がある (${rs.length})`);
    l = await rows(); const top = l.findIndex((x) => /選手を減らす前/.test(x)); await p.click(`.undo-list li:nth-child(${top + 1}) [data-action="undo-ask"]`); await p.click('[data-action="undo-yes"]'); await p.waitForTimeout(250);
    ok((await kid("男子シングルス")).slots === s2, `${W}: 消す直前に戻る`);
    // 4. 10分ごと
    await openKid("女子シングルス"); await p.evaluate(() => { const d = Date.now; Date.now = () => d() + 11 * 60000; }); await win(1); l = await rows(); ok(l.some((x) => /女子シングルス 10分ごとの控え.*試合 4\/7/.test(x)), `${W}: 点数を入れているあいだは10分ごと (${l[0]})`);
    ok((await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, `${W}: 横にはみ出さない`);
    if (process.env.SHOTS) await p.locator(".undo").screenshot({ path: `${process.env.SHOTS}/undo-2-${W}.png` });
    // 5. 大会を消すと、控えも消える
    const cnt = () => p.evaluate(async () => { let n = 0; for (const d of await indexedDB.databases()) { if (!/^nico-undo/.test(d.name)) continue; n += await new Promise((ok) => { const r = indexedDB.open(d.name); r.onsuccess = () => { const c = r.result.transaction("s").objectStore("s").count(); c.onsuccess = () => { r.result.close(); ok(c.result); }; }; }); } return n; });
    const c0 = await cnt(); await p.click('[data-action="tk-del"]'); await p.click('[data-action="tk-del-yes"]'); await p.waitForTimeout(400); const c1 = await cnt(); ok(c0 > 0 && c1 === 0, `${W}: 大会を消すと、控え(選手の名前)も消える (${c0} → ${c1})`);
    ok(!errs.length, `${W}: エラーなし ${errs.join(" / ")}`);
    await ctx.close();
  }
  // ログイン中: 消した種目を戻すと、サーバーにも戻る。ログアウトすると控えは消える
  {
    const ctx = await br.newContext({ viewport: { width: 1280, height: 900 } }), p = await ctx.newPage(), errs = []; p.on("pageerror", (e) => errs.push(e.message));
    await openAsTeacher(p, H + "cloud.html"); await p.waitForSelector('.make-card[data-mode="taikai"]'); await makeTaikai(p, "見本大会");
    const srvKid = () => p.evaluate(() => { const r = JSON.parse(localStorage.getItem("__mockdb")).events.find((x) => x.data && x.data.cat === "男子シングルス"); return r ? `${r.data.players.length}人・${r.data.bracket ? Object.keys(r.data.bracket.results).length : 0}試合` : "なし"; });
    await p.evaluate(() => { const t = App.tkInfo(App.ui.taikaiId); App.tkAddKid(t, { sex: "男子", type: "singles", how: "tournament", cat: "男子シングルス" }); const e = App.tkInfo(t.id).kids[0]; for (let i = 0; i < 8; i++) e.players.push({ id: "q" + i, name: "選手" + i, school: "学校" + i, level: 3 }); App.makeBracket(e); App.Store.save(e); const n = Core.bracketState(e).rounds[0][0]; e.bracket.results[n.mid] = { a: n.a, b: n.b, g: [[15, 3], [15, 4]] }; App.Store.save(e); App.render(); });
    await p.waitForTimeout(1500); ok((await srvKid()) === "8人・1試合", `ログイン中: サーバーに保存 (${await srvKid()})`);
    const ev = (a) => p.evaluate((a) => { const t = Object.values(App.events()).find((e) => e.tkShell); App.ui.taikaiId = t.taikai.id; App.ui.view = "taikai"; App.A["tk-sec"]({ dataset: { sec: a } }); }, a);
    await ev("kids"); await p.click('.tk-row [data-action="del-home"]'); await p.click('[data-action="del-home-yes"]'); await p.waitForTimeout(1200); ok((await srvKid()) === "なし", `ログイン中: 消すとサーバーからも消える (${await srvKid()})`);
    await ev("settings"); await p.waitForTimeout(300); await p.click('.undo-list li:has-text("種目を消す前") [data-action="undo-ask"]'); await p.click('[data-action="undo-yes"]'); await p.waitForTimeout(1800);
    ok((await srvKid()) === "8人・1試合", `ログイン中: 戻すとサーバーにも戻る (${await srvKid()})`); ok(/保存済み/.test(await p.evaluate(() => (document.getElementById("save-state") || {}).textContent || "保存済み")), "ログイン中: 保存済みになる");
    await p.evaluate(() => { const e = Object.values(App.events()).find((x) => x.cat === "男子シングルス"), n = Core.bracketState(e).rounds[0][1]; e.bracket.results[n.mid] = { a: n.a, b: n.b, g: [[15, 3], [15, 4]] }; App.Store.save(e); }); await p.waitForTimeout(1500); ok((await srvKid()) === "8人・2試合", `ログイン中: 戻したあとの点数も保存される (${await srvKid()})`);
    const dbs = () => p.evaluate(async () => (await indexedDB.databases()).map((d) => d.name).filter((n) => /^nico-undo.*u-1/.test(n)).length);
    const d0 = await dbs(); await p.evaluate(() => { window.confirm = () => true; window.Cloud.logout ? window.Cloud.logout() : window.Cloud.signOut(); }); await p.waitForTimeout(1800); ok(d0 === 1 && (await dbs()) === 0, `ログアウトすると、控えの箱も消える (${d0} → ${await dbs()})`);
    ok(!errs.length, `ログイン中: エラーなし ${errs.join(" / ")}`); await ctx.close();
  }
  await finish();
})();
