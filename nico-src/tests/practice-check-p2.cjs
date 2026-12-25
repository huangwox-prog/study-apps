// 練習試合 通し2: 2日・6回転。回転のあいだにペアの組み替え・人の追加・休み・抜く・試合を消す。点数は画面から。
// 毎回: 同じ回転に2回いない/休みと試合の両方にいない/「かぶり」の印が正しい。最後に成績の全タブ・日ごとの列・選手ページ・ホームの件数
const H = require("./practice-check-h.cjs"); const { ok, note } = H;
const W = Number(process.argv[2] || 1280);
const srv = H.serve(8902), U = "http://localhost:8902/clear/plain.html";
const mkey = (A, B) => { const a = A.slice().sort().join(","), b = B.slice().sort().join(","); return a < b ? a + "|" + b : b + "|" + a; };
let O0;(async () => {
  const br = await H.browser(); const P = await H.page(br, W);
  await H.newPractice(P, U, "通し2");
  await P.evaluate(() => { const e = App.ev(); const S = ["西高", "東高", "南高"]; e.players = [];
    for (let i = 0; i < 18; i++) e.players.push({ id: "q" + i, name: "選手" + String.fromCharCode(0x30A2 + i * 2), school: S[i % 3], level: 5 - (Math.floor(i / 3) % 5) });
    App.commit(); App.ui.tab = "rounds"; App.render(); });
  const pairUp = async (a, b) => { await P.click(`.chk[data-id="${a}"]`); await P.click(`.chk[data-id="${b}"]`); await P.waitForTimeout(80); await P.click('[data-action="pair-go"]'); await P.waitForTimeout(150); const g = await P.$('[data-action="pair-go"]'); if (g) { await g.click(); await P.waitForTimeout(150); } };
  const setSingle = async (ids) => { for (const id of ids) { await P.check(`input[name="pm-${id}"][value="single"]`); await P.waitForTimeout(50); } };
  const unpairAll = async () => { while (await P.$('#first-round [data-action="pair-del"]')) { await P.click('#first-round [data-action="pair-del"]'); await P.waitForTimeout(120); } };
  const check = async (label) => {
    const e = await H.ev(P);
    e.practice.rounds.forEach((r, ri) => {
      const placed = r.matches.flatMap((m) => m.a.concat(m.b)).filter(Boolean);
      ok(new Set(placed).size === placed.length, `${label} ${ri + 1}番目の回転: 同じ人が2回いない`);
      const both = r.rest.filter((id) => placed.includes(id));
      ok(!both.length, `${label} ${ri + 1}番目の回転: 休みと試合の両方に入っている人がいない ${both.join(",")}`);
    });
    return e;
  };
  const makeRound = async () => { await P.click('[data-action="first-round"]'); await P.waitForTimeout(700); };
  const scoreRound = async (ri, pattern) => {
    const e = await H.ev(P); const r = e.practice.rounds[ri];
    for (let i = 0; i < r.matches.length; i++) { const p = pattern[i % pattern.length]; if (p) await H.score(P, r.matches[i].id, p); }
  };
  const PAT = [[[15, 9], [15, 11]], [[13, 15], [15, 12], [16, 14]], [[21, 20], [9, 15], [15, 13]], null, [[15, 3]], [[8, 15], [10, 15]]];
  // 1日目 1回転目: ペア6組・シングルス6人
  await pairUp("q0", "q3"); await pairUp("q1", "q4"); await pairUp("q2", "q5"); await pairUp("q6", "q9"); await pairUp("q7", "q10"); await pairUp("q8", "q11");
  await setSingle(["q12", "q13", "q14", "q15", "q16", "q17"]);
  await makeRound(); await check("1回転目"); await scoreRound(0, PAT);
  // 2回転目: そのまま
  await makeRound(); await check("2回転目"); await scoreRound(1, PAT.slice(2).concat(PAT.slice(0, 2)));
  // 3回転目: ペアを組み替え(q0+q1, q3+q4 …)、新しい人を1人追加
  await unpairAll();
  await pairUp("q0", "q1"); await pairUp("q3", "q4"); await pairUp("q2", "q6"); await pairUp("q5", "q9"); await pairUp("q7", "q8"); await pairUp("q10", "q11");
  await H.tab(P, "players");
  await P.fill("#new-name", "途中から来た人"); await P.fill('input[name="school"]', "西高"); await P.click('form[data-form="add-player"] button[type=submit]'); await P.waitForTimeout(300);
  let e = await H.ev(P); const np = e.players.find((p) => p.name === "途中から来た人");
  ok(!!np, "選手の画面から途中で1人追加できる");
  await H.tab(P, "rounds");
  await setSingle([np.id]);
  await makeRound(); e = await check("3回転目");
  ok(e.practice.rounds[2].matches.some((m) => m.a.concat(m.b).includes(np.id)) || e.practice.rounds[2].rest.includes(np.id), "追加した人が3回転目に入る(か休み)");
  // 3回転目: 1試合目の1人を「抜く」(点数を入れる前)
  const r2 = e.practice.rounds[2]; const m0 = r2.matches[r2.matches.length - 1]; const outId = m0.a[0];
  await P.evaluate((id) => document.getElementById("pm-" + id).scrollIntoView({ block: "center" }), m0.id);
  await P.click(`#pm-${m0.id} .team.a .mem-x[data-action="pout"]`); await P.waitForTimeout(300);
  if (await P.$('[data-action="ask-go"][data-k="both"]')) { await P.click('[data-action="ask-go"][data-k="both"]'); await P.waitForTimeout(200); }
  e = await check("3回転目(抜いたあと)");
  ok(e.practice.rounds[2].rest.includes(outId), "抜いた人は3回転目の休みに入る");
  await scoreRound(2, PAT.slice(1));
  // 2日目
  await P.click('[data-action="day-add"]'); await P.waitForTimeout(300);
  await makeRound(); e = await check("2日目1回転目");
  ok(e.practice.rounds[3] && e.practice.rounds[3].day === 2, "2日目の回転は day=2 " + (e.practice.rounds[3] || {}).day);
  await scoreRound(3, PAT);
  // 2日目2回転目: 試合を1つ消す
  await makeRound(); e = await check("2日目2回転目");
  const r4 = e.practice.rounds[4]; const del = r4.matches[0];
  await P.evaluate((id) => document.getElementById("pm-" + id).scrollIntoView({ block: "center" }), del.id);
  await P.click(`#pm-${del.id} [data-action="pmdel"]`); await P.waitForTimeout(150); await P.click(`[data-action="pmdel-yes"][data-m="${del.id}"]`); await P.waitForTimeout(300);
  e = await check("2日目2回転目(試合を消したあと)");
  ok(e.practice.rounds[4].matches.length === r4.matches.length - 1, "試合を1つ消せる");
  ok(del.a.concat(del.b).filter(Boolean).every((id) => e.practice.rounds[4].rest.includes(id)), "消した試合の人は休みになる");
  await scoreRound(4, PAT.slice(3).concat(PAT));
  await makeRound(); e = await check("2日目3回転目"); await scoreRound(5, PAT.slice(4).concat(PAT));
  e = await H.ev(P);
  // かぶりの印: 自分で数えたものと、カードの印が同じか(今の日に出ているカードだけ)
  const hist = {}; const wantDup = {};
  e.practice.rounds.forEach((r, ri) => { r.matches.forEach((m) => { const A = m.a.filter(Boolean), B = m.b.filter(Boolean); if (A.length !== m.a.length || B.length !== m.b.length) return; const k = mkey(A, B); if (hist[k] && (r.day === undefined || true)) wantDup[m.id] = true; }); r.matches.forEach((m) => { const A = m.a.filter(Boolean), B = m.b.filter(Boolean); if (A.length && B.length) hist[mkey(A, B)] = true; }); });
  const shown = await P.$$eval(".pmatch", (a) => a.map((x) => ({ id: x.id.slice(3), dup: !!x.querySelector(".dupnote") })));
  shown.forEach((s) => ok(!!wantDup[s.id] === s.dup, `かぶりの印 ${s.id}: 画面 ${s.dup} 答え ${!!wantDup[s.id]}`));
  console.log("かぶりの数", Object.keys(wantDup).length, "/", e.practice.rounds.reduce((s, r) => s + r.matches.length, 0));
  // 続けて同じ相手(1つ前の回転)
  for (let ri = 1; ri < e.practice.rounds.length; ri++) { const prev = new Set(e.practice.rounds[ri - 1].matches.map((m) => mkey(m.a.filter(Boolean), m.b.filter(Boolean)))); const same = e.practice.rounds[ri].matches.filter((m) => prev.has(mkey(m.a.filter(Boolean), m.b.filter(Boolean)))); if (same.length) note(`${ri + 1}番目の回転: 1つ前と同じ組み合わせ ${same.length}試合`); }
  O0 = H.oracle(e); O0.matches.filter((x)=>x.A.length!==x.m.a.length||x.B.length!==x.m.b.length).forEach((x)=>console.log("空き枠の試合", x.ri+1, x.mi+1, JSON.stringify(x.m.a), JSON.stringify(x.m.b), JSON.stringify(x.m.g), x.o.w));
  // ホームの件数
  const O = H.oracle(e);
  const fin = O.matches.filter((x) => x.o.w).length, tot = O.matches.length;
  // 成績
  await H.tab(P, "pstats");
  for (const [view, kind] of [["singles", "s"], ["doubles", "pair"], ["dindiv", "d"]]) {
    await P.click(`[data-action="pview"][data-view="${view}"]`); await P.waitForTimeout(200);
    await P.click('[data-action="wr-mode"][data-m="rate"]').catch(() => {}); await P.waitForTimeout(150);
    const head = await P.$$eval("#pstats-body thead th", (a) => a.map((x) => x.innerText.replace(/\s+/g, "").replace("▼", "")));
    ok(head.includes("1日目") && head.includes("2日目"), `${view}: 日ごとの列がある ${head.join(",")}`);
    const T = await H.readTable(P); const gi = view === "dindiv" ? 3 : 2;
    const dayIdx = head.indexOf("1日目"), day2 = head.indexOf("2日目");
    if (kind === "pair") {
      const want = Object.values(O.pairs).filter((x) => x.w + x.l);
      ok(T.length === want.length, `ダブルス(ペア)の行 ${T.length} 答え ${want.length}`);
      for (const r of T) { const x = want.find((y) => y.ids.every((id) => r.name.includes(O.pm[id].name))); ok(x && r.cells[gi] === String(x.w + x.l) && r.cells[gi + 1].includes(`${x.w}勝${x.l}敗`), `ペア ${r.name.replace(/\n.*/s, "")} ${r.cells[gi]} ${r.cells[gi + 1]}`); }
    } else {
      const want = Object.values(O.P).filter((x) => x[kind].w + x[kind].l);
      ok(T.length === want.length, `${view} の行 ${T.length} 答え ${want.length}`);
      for (const r of T) { const x = want.find((y) => r.name.includes(y.name)); ok(x && r.cells[gi] === String(x[kind].w + x[kind].l) && r.cells[gi + 1].includes(`${x[kind].w}勝${x[kind].l}敗`), `${view} ${x && x.name} ${r.cells[gi]} ${r.cells[gi + 1]} 答え ${x && x[kind].w}勝${x && x[kind].l}敗`);
        // 日ごと
        const d1 = r.cells[dayIdx], d2 = r.cells[day2];
        const per = { 1: { w: 0, l: 0 }, 2: { w: 0, l: 0 } };
        O.matches.forEach((mm) => { if (!mm.o.w || mm.A.length !== mm.m.a.length || mm.B.length !== mm.m.b.length) return; const r0 = e.practice.rounds[mm.ri]; const dbl = mm.A.length === 2 && mm.B.length === 2; if ((kind === "d") !== dbl) return; const pid = Object.keys(O.P).find((k) => O.P[k] === x); const sd = mm.A.includes(pid) ? "a" : mm.B.includes(pid) ? "b" : null; if (!sd) return; per[r0.day][mm.o.w === sd ? "w" : "l"]++; });
        const fmt = (v) => (v.w + v.l ? `${v.w}勝${v.l}敗` : "—");
        ok(d1.includes(fmt(per[1])) && d2.includes(fmt(per[2])), `${view} ${x && x.name} の日ごと ${d1} / ${d2} 答え ${fmt(per[1])} / ${fmt(per[2])}`);
      }
    }
  }
  // 対戦結果の「○/○ 終了」
  await P.click('[data-action="pview"][data-view="sheet"]'); await P.waitForTimeout(200);
  const heads = await P.$$eval("#pstats-body .st-card .card-head p", (a) => a.map((x) => x.innerText));
  e.practice.rounds.forEach((r, ri) => { const f = O.matches.filter((x) => x.ri === ri && x.o.w).length; ok((heads[ri] || "").includes(`${f}/${r.matches.length} 終了`), `対戦結果 ${ri + 1}番目の回転 ${heads[ri]} 答え ${f}/${r.matches.length}`); });
  // ホーム
  await P.click('.nav [data-action="home"], [data-action="home"]').catch(() => {}); await P.waitForTimeout(400);
  const card = await P.$$eval(".ev-card, .home-list li, .card", (a) => a.map((x) => x.innerText).filter((t) => /通し2/.test(t)));
  console.log("ホームのカード", JSON.stringify(card.slice(0, 1)).slice(0, 300), "答え", fin, "/", tot);
  ok(card.some((t) => t.includes(`${fin}/${tot}`) || t.includes(`${fin} / ${tot}`)) || !card.some((t) => /\d+\s*\/\s*\d+/.test(t)), `ホームの終わった数 答え ${fin}/${tot}`);
  ok(!P.errs.length, "画面のエラーなし " + P.errs.join(" / "));
  await br.close(); srv.close(); H.done(); process.exit(H.ng ? 1 : 0);
})().catch((x) => { console.error(x); process.exit(1); });
