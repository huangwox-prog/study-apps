// 64人の大会を1日分、画面の操作で最初から最後まで(6種目・8コート)。1周ごとに、つじつまが合っているかを確かめる
const { ok, finish, launch, newPage, openFresh, showAllSections } = require("./lib/browser.cjs");
const found = [], bug = (m) => { if (!found.includes(m)) found.push(m); };
/** 大会のいちばん上の画面へ */
const toTop = async (p) => { await p.evaluate(() => { const t = Object.values(App.events()).find((e) => e.tkShell); Object.assign(App.ui, { view: "taikai", taikaiId: t.taikai.id }); App.render(); }); await p.waitForTimeout(100); };
/** 種目の画面へ */
const goCat = async (p, cat, tab = "players") => { await p.evaluate(([c, t]) => { const e = Object.values(App.events()).find((x) => x.cat === c); App.setCurrent(e.id); Object.assign(App.ui, { view: "event", tab: t }); App.render(); }, [cat, tab]); await p.waitForTimeout(100); };
(async () => {
  const br = await launch();
  const { p, errs } = await newPage(br, 1280, 900); await showAllSections(p);
  await p.addInitScript(() => { window.print = () => {}; });
  await openFresh(p);
  await p.evaluate(() => { window.__off = 0; const n = Date.now.bind(Date); Date.now = () => n() + window.__off; }); // 時計を進められるようにする
  // ---- 作る ----
  await p.click('[data-action="pick-mode"][data-mode="taikai"]'); await p.waitForTimeout(200);
  await p.fill('form[data-form="taikai-create"] input[name=name]', "テストD 総合大会");
  for (const i of [0, 1, 2, 3, 5, 6]) await p.check(`form[data-form="taikai-create"] input[name=ev][value="${i}"]`);
  await p.selectOption('form[data-form="taikai-create"] select[name="fmt-5"]', "2d3s");
  await p.selectOption('form[data-form="taikai-create"] select[name="fmt-6"]', "2d1s");
  await p.click('form[data-form="taikai-create"] button[type=submit]'); await p.waitForTimeout(300);
  const S = ["桜", "楓", "椿", "柊", "杉", "松", "竹", "梅"];
  const rows = [["名前", "学校", "種目", "ペアの相手", "ランク"]];
  S.forEach((sc, s) => {
    for (let i = 0; i < 4; i++) rows.push([`${sc}男${i} 一`, sc + "高", "男子S・男子D・男子団体", `${sc}男${i ^ 1} 一`, String(1 + ((s + i * 2) % 5))]);
    rows.push([`${sc}補 二`, sc + "高", "男子団体", "", "2"]);
    for (let i = 0; i < 4; i++) rows.push([`${sc}女${i} 花`, sc + "高", s < 4 ? "女子S・女子D・女子団体" : "女子S・女子D", `${sc}女${i ^ 1} 花`, String(1 + ((s * 2 + i) % 5))]);
    if (s < 4) rows.push([`${sc}補 美`, sc + "高", "女子団体", "", "2"]);
  });
  await p.click("details[data-bulk] summary"); await p.fill("#tk-bulk", rows.map((r) => r.join("\t")).join("\n")); await p.waitForTimeout(300);
  await p.click('[data-action="tk-bulk-go"]'); await p.waitForTimeout(500);
  const people = await p.evaluate(() => new Set(Object.values(App.events()).filter((e) => e.taikai && !e.tkShell).flatMap((e) => e.players.map((x) => x.name + x.school))).size);
  // ---- 組み合わせ ----
  const build = async (cat) => { await goCat(p, cat, "bracket"); await p.click('[data-action="build"]'); await p.waitForTimeout(300); };
  const league = async (cat, k) => { await goCat(p, cat, "players"); await p.click('[data-action="tk-mode"][data-v="league"]'); await p.waitForTimeout(150); await goCat(p, cat, "leagues"); await p.click(`[data-action="gsize"][data-k="${k}"]`); await p.waitForTimeout(100); await p.click('[data-action="auto"]'); await p.waitForTimeout(300); };
  await goCat(p, "男子シングルス", "bracket"); await p.evaluate(() => { App.ui.seedOpen = true; App.render(); }); await p.waitForTimeout(150);
  for (let i = 0; i < 8; i++) await p.selectOption(`details.seedbox:not(.drawpri) select >> nth=${i}`, String(i + 1));
  await build("男子シングルス"); await league("女子シングルス", 4); await build("男子ダブルス"); await league("女子ダブルス", 4); await build("男子団体"); await league("女子団体", 4);
  // ---- 1日の進行 ----
  const COURTS = 8; let cycle = 0, played = 0, typedUI = 0, teamCore = 0;
  const check = async (tag) => {
    const r = await p.evaluate(() => {
      const out = [];
      const t = Object.values(App.events()).find((e) => e.tkShell);
      const kids = Object.values(App.events()).filter((e) => e.taikai && e.taikai.id === t.taikai.id && !e.tkShell);
      const live = new Map();
      kids.forEach((e) => {
        const em = Core.entryMap(e), pm = Core.playerMap(e);
        const keysOf = (id) => ((em[id] && em[id].ids) || []).map((i) => pm[i]).filter(Boolean).map((x) => x.name.replace(/\s+/g, "") + "|" + x.school);
        const each = (a, b, o, k) => { const lv = !(o && o.winner) && ((e.lv && e.lv[k] === true) || (!(e.lv && e.lv[k] === false) && o && o.started)); if (lv && a && b && a !== "?" && b !== "?") [...keysOf(a), ...keysOf(b)].forEach((pk) => { if (live.has(pk)) out.push(`同じ人が2試合同時: ${pk} (${live.get(pk)} と ${e.cat} ${k})`); live.set(pk, e.cat + " " + k); }); };
        if (e.mode === "tournament" && e.bracket) {
          const st = Core.bracketState(e);
          Core.bracketMatches(st).forEach((n) => {
            each(n.a, n.b, n.o, "b:" + n.mid);
            if (n.o && n.o.winner && n.o.winner !== n.a && n.o.winner !== n.b) out.push(`勝者が対戦者でない: ${e.cat} 第${n.num}試合`);
            const g = (e.bracket.results[n.mid] || {}).g || [];
            if (e.type !== "team") g.forEach((x) => { if (x && x[0] != null && x[1] != null) { const w = Math.max(x[0], x[1]), l = Math.min(x[0], x[1]); if (!(w === e.points && l <= e.points - 2) && !(w > e.points && w - l === 2) && !(w === e.points + 6 && l === e.points + 5)) out.push(`ありえない点数 ${e.cat} 第${n.num}試合 ${x}`); } });
          });
        } else if (e.mode === "league") e.leagues.forEach((l) => Core.roundRobin(l.ids).forEach((r) => r.pairs.forEach(([a, b]) => each(a, b, Core.outcome(e, a, b), "l:" + Core.keyOf(a, b)))));
      });
      // 進行の数
      const live2 = document.querySelectorAll(".run .run-row.is-live").length;
      const heads = [...document.querySelectorAll(".run .run-h small")].map((x) => +x.textContent);
      return { out, liveData: new Set([...live.values()]).size, live2, heads };
    });
    r.out.forEach((m) => bug(`[${tag}] ${m}`));
    if (r.live2 && r.liveData !== r.live2) bug(`[${tag}] 試合中の数が合わない data=${r.liveData} 画面=${r.live2}`);
    return r;
  };
  const enterScore = async (id, k, ga, gb) => {
    // 画面: 試合の進行の「点数を入れる」→ 種目の画面で打つ
    await p.click(`.run .run-row.is-live [data-action="run-open"][data-id="${id}"][data-k="${k}"]`); await p.waitForTimeout(150);
    const pre = k.startsWith("b:") ? `bs-${k.slice(2)}` : `sc-${k.slice(2)}`;
    for (let g = 0; g < ga.length; g++) {
      const a = `[id="${pre}-${g}-0"]`, b = `[id="${pre}-${g}-1"]`;
      if (!(await p.$(a))) { bug(`点数の欄がない ${k} 第${g + 1}ゲーム`); return; }
      await p.click(a); await p.keyboard.type(String(ga[g])); await p.click(b); await p.keyboard.type(String(gb[g]));
    }
    await p.keyboard.press("Tab"); await p.waitForTimeout(120); typedUI++;
  };
  const rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  const game = (aw) => { const d = rnd() < 0.1; const w = d ? 16 + Math.floor(rnd() * 3) : 15, l = d ? w - 2 : 4 + Math.floor(rnd() * 10); return aw ? [w, l] : [l, w]; };
  const finalsMade = new Set();
  while (cycle < 80) {
    cycle++;
    await toTop(p);
    const st0 = await check("呼ぶ前");
    // 空いたコートに呼ぶ
    const used = new Set(await p.$$eval(".run .run-row.is-live .run-ct", (x) => x.map((y) => y.firstChild.textContent.trim())));
    let started = 0;
    for (let c = 1; c <= COURTS; c++) {
      if (used.has(String(c))) continue;
      const row = await p.$(".run .run-list >> nth=1 >> .run-row:not(.is-busy)");
      if (!row) break;
      await (await row.$("input.court-in")).fill(String(c));
      await (await row.$('[data-action="run-start"]')).click(); await p.waitForTimeout(80);
      started++;
    }
    const st1 = await check("呼んだあと");
    const lives = await p.$$eval(".run .run-row.is-live [data-action=run-open]", (b) => b.map((x) => ({ id: x.dataset.id, k: x.dataset.k })));
    if (!lives.length) {
      // 呼べない: 休み待ちなら時間を進める / リーグが終わったら決勝Tを作る / 全部終わり
      const waits = await p.$$eval(".run h3", (h) => h.map((x) => x.textContent));
      const leagueDone = await p.evaluate(() => Object.values(App.events()).filter((e) => e.taikai && e.mode === "league" && !e.tkShell).filter((e) => e.leagues.every((l) => { const s = Core.standings(e, l); return s.finished >= s.total; })).map((e) => e.cat));
      const todo = leagueDone.filter((c) => !finalsMade.has(c) && !/団体/.test(c));
      if (todo.length) { for (const c of todo) { finalsMade.add(c); await goCat(p, c, "overview"); await p.click('[data-action="make-finals"]'); await p.waitForTimeout(400); } continue; }
      if (waits.some((x) => /休みが終わるのを待って/.test(x))) { await p.evaluate(() => { window.__off += 16 * 60000; }); continue; }
      break;
    }
    // 試合中を全部終わらせる
    for (const { id, k } of lives) {
      const kind = await p.evaluate(([id]) => App.events()[id].type, [id]);
      if (kind === "team") {
        await p.evaluate(([id, k, wins]) => {
          const e = App.events()[id]; const em = Core.entryMap(e);
          let a, b, n; if (k.startsWith("b:")) { n = Core.bracketMatches(Core.bracketState(e)).find((x) => x.mid === k.slice(2)); a = n.a; b = n.b; } else [a, b] = k.slice(2).split("__");
          const ta = em[a], tb = em[b]; const ord = Core.teamOrder(e); let ds = 0, ss = 0;
          ord.forEach((sk, i) => { const D = sk[0] === "D"; const pick = (t) => D ? t.members.slice((ds) * 2, ds * 2 + 2) : [t.members[(4 - ss) % t.members.length]]; Core.tieSetPlayers(e, a, b, i, 0, pick(ta)); Core.tieSetPlayers(e, a, b, i, 1, pick(tb)); if (D) ds++; else ss++; });
          const need = Core.needOf(e); let wa = 0, wb = 0;
          ord.forEach((sk, i) => { if (wa >= need || wb >= need) return; const aw = wins[i]; [[15, 9], [15, 11]].forEach((g, gi) => { Core.tieSetScore(e, a, b, i, gi, 0, aw ? g[0] : g[1]); Core.tieSetScore(e, a, b, i, gi, 1, aw ? g[1] : g[0]); }); aw ? wa++ : wb++; });
          if (n) Core.tieGames(e, a, b).forEach(([x, y], i) => { Core.setBScore(e, n, i, 0, x); Core.setBScore(e, n, i, 1, y); }); else Core.tieSync(e, a, b);
          App.Store.save(e); App.render();
        }, [id, k, Array.from({ length: 5 }, () => rnd() < 0.55)]); teamCore++;
      } else {
        const aw = rnd() < 0.5; const three = rnd() < 0.3; const gs = three ? [game(aw), game(!aw), game(aw)] : [game(aw), game(aw)];
        await enterScore(id, k, gs.map((x) => x[0]), gs.map((x) => x[1]));
        const ok = await p.evaluate(([id, k]) => { const e = App.events()[id]; if (k.startsWith("b:")) { const n = Core.bracketMatches(Core.bracketState(e)).find((x) => x.mid === k.slice(2)); return !!(n && n.o && n.o.winner); } const [a, b] = k.slice(2).split("__"); return !!Core.outcome(e, a, b).winner; }, [id, k]);
        if (!ok) bug(`点数を打っても勝ちが決まらない ${id} ${k}`);
        await toTop(p);
      }
      played++;
    }
    await p.evaluate(() => { window.__off += 15 * 60000; });
  }
  // ---- 終わり ----
  await toTop(p);
  ok(people === 64 + 8 + 4, `実人数 ${people}人`);
  ok(found.length === 0, `1日のあいだ、つじつまが合っている(${cycle}周・${played}試合、うち画面で打った${typedUI}・団体${teamCore}) ${found.slice(0, 5).join(" / ")}`);
  const left = await p.evaluate(() => Object.values(App.events()).filter((e) => e.taikai && !e.tkShell).map((e) => { let n = 0, d = 0; if (e.mode === "tournament" && e.bracket) Core.bracketMatches(Core.bracketState(e)).forEach((x) => { n++; if (x.o && x.o.winner) d++; }); else if (e.mode === "league") e.leagues.forEach((l) => Core.roundRobin(l.ids).forEach((r) => r.pairs.forEach(([a, b]) => { n++; if (Core.outcome(e, a, b).winner) d++; }))); return { cat: e.cat, d, n }; }));
  ok(left.length >= 6 && left.every((x) => x.n > 0 && x.d === x.n), "全部の試合が終わった " + left.map((x) => `${x.cat} ${x.d}/${x.n}`).join("、"));
  const champ = await p.evaluate(() => Object.values(App.events()).filter((e) => e.taikai && e.mode === "tournament" && e.bracket).map((e) => { const st = Core.bracketState(e); return [e.cat, st.champion && Core.entryMap(e)[st.champion] ? Core.entryMap(e)[st.champion].name : ""]; }));
  await p.click('[data-action="tk-print-results"]'); await p.waitForTimeout(200);
  const paper = (await p.textContent("#print-area")).replace(/\s+/g, "");
  ok(champ.length >= 3 && champ.every(([, n]) => n && n.split("・").every((x) => paper.includes(x.replace(/\s+/g, "")))), "優勝した人・組が、結果一覧に出ている " + champ.map((x) => x.join(": ")).join("、"));
  ok(errs.length === 0, "画面のエラーなし " + errs.join(" / "));
  await finish();
})();
