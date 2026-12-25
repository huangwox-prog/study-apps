// 練習試合 通し1: ログインなし。名簿→ペア→1回転目→点数(いろいろ)→成績の各タブ・選手ページ・ペアページ・PDF と食い違いがないか
const H = require("./practice-check-h.cjs"); const { ok, note } = H;
const W = Number(process.argv[2] || 1280);
const srv = H.serve(8901), U = "http://localhost:8901/clear/plain.html";
(async () => {
  const br = await H.browser(); const P = await H.page(br, W);
  await H.newPractice(P, U);
  const set = await P.evaluate(() => { const e = App.ev(); return { games: e.games, points: e.points, mode: e.mode, nd: e.noDeuce }; });
  console.log("設定", JSON.stringify(set));
  // 名簿 14人(3校)
  await P.evaluate(() => { const e = App.ev(); const mk = (n, s, l) => ({ id: "x" + n, name: n + "山", school: s, level: l });
    e.players = [mk("A", "西高", 5), mk("B", "西高", 4), mk("C", "西高", 3), mk("D", "西高", 2), mk("E", "西高", 1), mk("F", "東高", 5), mk("G", "東高", 4), mk("H", "東高", 3), mk("I", "東高", 2), mk("J", "南高", 5), mk("K", "南高", 4), mk("L", "南高", 3), mk("M", "南高", 2), mk("N", "南高", 1)];
    App.commit(); App.ui.tab = "rounds"; App.render(); });
  // ペア: A+B, F+G, J+K, C+H(学校ちがい)  画面のチェックで
  const pairUp = async (a, b) => { await P.click(`.chk[data-id="${a}"]`); await P.click(`.chk[data-id="${b}"]`); await P.waitForTimeout(100); await P.click('[data-action="pair-go"]'); await P.waitForTimeout(200); const g = await P.$('[data-action="pair-go"]'); if (g) { await g.click(); await P.waitForTimeout(200); } };
  await pairUp("xA", "xB"); await pairUp("xF", "xG"); await pairUp("xJ", "xK"); await pairUp("xC", "xH");
  // シングルス: D E I L M N
  for (const id of ["xD", "xE", "xI", "xL", "xM", "xN"]) { await P.check(`input[name="pm-${id}"][value="single"]`); await P.waitForTimeout(80); }
  let e = await H.ev(P);
  ok(e.pairs.length === 4, "ペア4組 " + e.pairs.length);
  ok(e.players.filter((p) => p.single).length === 6, "シングルス6人");
  const chips = await P.$$eval("#first-round .chip", (a) => a.map((x) => x.innerText));
  ok(chips.join("/").includes("ダブルス 4組") && chips.join("/").includes("シングルス 6人") && chips.join("/").includes("出場しない 0人"), "名簿の数 " + chips.join("/"));
  await P.click('[data-action="first-round"]'); await P.waitForTimeout(800);
  e = await H.ev(P);
  const r0 = e.practice.rounds[0];
  ok(r0 && r0.matches.length === 5, "1回転目 5試合(ダブルス2・シングルス3) " + (r0 && r0.matches.length));
  const placed = r0.matches.flatMap((m) => m.a.concat(m.b)).filter(Boolean);
  ok(new Set(placed).size === placed.length, "1回転目: 同じ人が2試合に入っていない");
  ok(placed.length === 14 && !r0.rest.length, "1回転目: 全員が入っている(休みなし) " + placed.length + " rest " + r0.rest.length);
  // 点数: 5試合にいろいろ
  const M = r0.matches.map((m) => m.id);
  await H.score(P, M[0], [[15, 10], [15, 12]]); // 2-0
  await H.score(P, M[1], [[10, 15], [15, 13], [15, 9]]); // 2-1
  await H.score(P, M[2], [[15, 10], [15, 10], [15, 10]]); // 決まったあとに3ゲーム目
  await H.score(P, M[3], [[11, 8]]); // 途中
  await H.score(P, M[4], [[null, null], [15, 10], [15, 8]]); // 1ゲーム目が空
  e = await H.ev(P);
  console.log("入った点数", JSON.stringify(e.practice.rounds[0].matches.map((m) => m.g)));
  const O = H.oracle(e);
  // 対戦の画面の大きい数字
  const card = await P.$$eval(".pmatch", (a) => a.map((x) => ({ id: x.id.slice(3), st: (x.querySelector(".pst") || {}).innerText || "", done: x.classList.contains("is-done"), live: x.classList.contains("is-live") })));
  card.forEach((c) => { const x = O.matches.find((y) => y.m.id === c.id); if (!x) return; const want = x.o.any ? `${x.o.ga} − ${x.o.gb}` : ""; ok(c.st.replace(/\s+/g, " ") === want, `対戦カード ${x.mi + 1}番: ${c.st} (答え ${want}) 終了=${c.done}/${!!x.o.w}`); ok(c.done === !!x.o.w, `対戦カード ${x.mi + 1}番の「終わった」印`); });
  // 成績
  await H.tab(P, "pstats");
  // 対戦結果(カード)
  const st = await P.$$eval(".st-row", (a) => a.map((x) => ({ t: (x.querySelector(".pst") || x.querySelector(".st-none") || {}).innerText || "", done: x.classList.contains("is-done") })));
  O.matches.forEach((x, i) => { const want = !x.o.any && !x.o.w ? "—" : `${x.o.ga} − ${x.o.gb}`; ok(st[i] && st[i].t.replace(/\s+/g, " ") === want, `成績の対戦結果 ${i + 1}番: ${st[i] && st[i].t} (答え ${want})`); });
  // 印刷用(紙の形)
  const paper = await P.evaluate(() => { const d = document.createElement("div"); d.innerHTML = App.sheetHTML(App.ev(), { noRank: true }); return [...d.querySelectorAll("tr.sh-m")].map((r) => (r.querySelector(".sh-tot") || {}).innerText || (r.querySelector(".sh-yet") ? "まだ" : "")); });
  O.matches.forEach((x, i) => { const want = x.o.any ? `${x.o.ga}−${x.o.gb}` : "まだ"; ok((paper[i] || "").replace(/\s+/g, "") === want, `PDF・選手の画面の対戦結果 ${i + 1}番: ${paper[i]} (答え ${want})`); });
  const pdf = await P.evaluate(() => { const d = document.createElement("div"); App.printing = true; try { d.innerHTML = App.resultSheetHTML(App.ev(), {}); } finally { App.printing = false; } return [...d.querySelectorAll("tr.rs-m")].map((r) => { const c = r.querySelectorAll("td.rs-c"); return c[0].innerText + "-" + c[1].innerText; }); });
  O.matches.forEach((x, i) => { const want = x.o.any ? `${x.o.ga}-${x.o.gb}` : "-"; ok(pdf[i] === want, `PDF(印刷の表) ${i + 1}番: ${pdf[i]} (答え ${want})`); });
  // 選手の表(シングルス)
  for (const [view, kind] of [["singles", "s"], ["doubles", "pair"], ["dindiv", "d"]]) {
    await P.click(`[data-action="pview"][data-view="${view}"]`); await P.waitForTimeout(200);
    await P.click('[data-action="wr-mode"][data-m="rate"]').catch(() => {}); await P.waitForTimeout(150);
    const T = await H.readTable(P);
    if (kind === "pair") {
      const want = Object.values(O.pairs).filter((x) => x.w + x.l);
      ok(T.filter((r) => r.cells.length > 2).length === want.length, `ダブルス(ペア)の行の数 ${T.length} 答え ${want.length}`);
      T.forEach((r) => { const ids = r.name; const games = r.cells[2]; const wl = r.cells[3]; const x = want.find((y) => y.ids.every((id) => ids.includes(O.pm[id].name))); ok(x && games === String(x.w + x.l) && wl.includes(`${x.w}勝${x.l}敗`), `ペア ${ids}: ${games}試合 ${wl}`); });
    } else {
      const want = Object.entries(O.P).filter(([, x]) => x[kind].w + x[kind].l);
      ok(T.filter((r) => r.cells.length > 2).length === want.length, `${view} の行の数 ${T.length} 答え ${want.length}`);
      T.forEach((r) => { const x = Object.values(O.P).find((y) => r.name.includes(y.name)); if (!x) return ok(false, "知らない行 " + r.name); const gi = view === "dindiv" ? 3 : 2; ok(r.cells[gi] === String(x[kind].w + x[kind].l) && r.cells[gi + 1].includes(`${x[kind].w}勝${x[kind].l}敗`), `${view} ${x.name}: ${r.cells[gi]}試合 ${r.cells[gi + 1]} (答え ${x[kind].w}勝${x[kind].l}敗)`); });
    }
  }
  // 選手のページ(名前を押す)
  for (const p of e.players) {
    await P.evaluate((id) => { App.ui.pPlayer = id; App.render(); }, p.id); await P.waitForTimeout(80);
    const chips = await P.$$eval(".modal .row .chip", (a) => a.map((x) => x.innerText));
    const kr = await P.$eval(".modal .kind-rates", (x) => x.innerText.replace(/\s+/g, " ")).catch(() => "");
    const x = O.P[p.id];
    ok(chips[1] === `${x.w}勝` && chips[2] === `${x.l}敗`, `${p.name} の選手ページ ${chips.join(" ")} (答え ${x.w}勝${x.l}敗)`);
    if (chips[0] !== `${x.fin}試合`) note(`${p.name} の選手ページ: 「${chips[0]}」は終わっていない試合も数える(勝敗がついたのは ${x.fin}試合、成績の表は ${x.fin})`);
  }
  await P.evaluate(() => { App.ui.pPlayer = null; App.render(); });
  // ペアのページ
  for (const x of Object.values(O.pairs)) {
    await P.evaluate((k) => { App.ui.pPair = k; App.render(); }, x.ids.join("+")); await P.waitForTimeout(80);
    const chips = await P.$$eval(".modal .row .chip", (a) => a.map((y) => y.innerText));
    ok(chips[1] === `${x.w}勝` && chips[2] === `${x.l}敗`, `ペアのページ ${x.ids.join("+")} ${chips.join(" ")}`);
    if (chips[0] !== `${x.w + x.l}試合`) note(`ペアのページ ${x.ids.map((i) => O.pm[i].name).join("・")}: 「${chips[0]}」、ダブルス(ペア)の表は ${x.w + x.l}試合`);
  }
  await P.evaluate(() => { App.ui.pPair = null; App.render(); });
  // 選手の画面の勝率(選手用コードの画面と同じ関数)
  const sw = await P.evaluate(() => { const d = document.createElement("div"); d.innerHTML = App.studentWinHTML(App.ev()); return [...d.querySelectorAll("tbody tr")].map((r) => r.innerText.replace(/\s+/g, " ")); });
  ok(!sw.some((t) => /ランク/.test(t)), "選手の画面の勝率にランクが出ない");
  // 再読み込み
  await P.reload(); await P.waitForTimeout(800);
  const e2 = await P.evaluate(() => { const x = (App.state || {}).events; return App.ev() ? JSON.stringify(App.ev().practice.rounds) : ""; });
  ok(e2 === JSON.stringify(e.practice.rounds), "開き直しても回転と点数が残る");
  ok(!P.errs.length, "画面のエラーなし " + P.errs.join(" / "));
  await br.close(); srv.close(); H.done(); process.exit(H.ng ? 1 : 0);
})().catch((x) => { console.error(x); process.exit(1); });
