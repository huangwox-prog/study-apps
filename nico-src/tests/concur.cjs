// 同時に入れる試験: 同じ大会(団体戦・個人戦)に、本部の2台(PC・iPad)とサーバーの関数(審判・監督)がほぼ同時に書いても、だれの分も消えない
// mock-server.cjs(版番号 rev つき。本物の Supabase と同じく、読んでから書くまでにだれかが書いたら書けない)を使う
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const { spawn } = require("child_process"), path = require("path");
const PORT = 8796, BASE = `http://localhost:${PORT}/clear/remote.html`;
const ok = (c, m) => { console.log((c ? "OK  " : "NG  ") + m); if (!c) process.exitCode = 1; };
const api = (p, body) => fetch(`http://localhost:${PORT}${p}`, body ? { method: "POST", body: JSON.stringify(body) } : undefined).then((r) => r.json());
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const srv = spawn(process.execPath, [path.join(__dirname, "mock-server.cjs"), String(PORT)], { stdio: "ignore" });
  await sleep(600);
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const errs = [];
  const login = async (ip, w) => {
    const c = await br.newContext({ viewport: { width: w, height: 900 }, extraHTTPHeaders: { "x-test-ip": ip } });
    const p = await c.newPage(); p.on("pageerror", (e) => errs.push(ip + ": " + e.message));
    await p.goto(BASE); await p.waitForSelector("#auth-form");
    await p.fill("input[name=email]", "t@example.com"); await p.fill("input[name=password]", "password1"); await p.click("button[type=submit]");
    await p.waitForSelector(".make-grid"); return p;
  };
  const dbEv = async (id) => (await api("/api/db")).events.find((r) => r.id === id);
  try {
    const PC = await login("pc", 1280);
    // 団体戦(リーグ・1複2単)と個人戦(トーナメント)を作る
    const ids = await PC.evaluate(() => {
      const mk = (o) => { const e = Core.migrate(Object.assign(Core.blankEvent(o.base), o.extra)); e.id = o.id; e.name = o.id; App.events()[e.id] = e; App.Store.save(e); return e; };
      const T = mk({ id: "cc_team", base: { mode: "league", type: "team", points: 21 }, extra: { teamFmt: "1d2s" } });
      ["一高", "二高"].forEach((sc, j) => { for (let i = 0; i < 4; i++) T.players.push({ id: `t${j}${i}`, name: `${sc}${i}`, school: sc, level: 3 }); });
      T.leagues = [{ id: "L1", name: "A", ids: ["T_一高", "T_二高"] }];
      Core.tieSetPlayers(T, "T_一高", "T_二高", 0, 0, ["一高0", "一高1"]); Core.tieSetPlayers(T, "T_一高", "T_二高", 0, 1, ["二高0", "二高1"]);
      App.Store.save(T);
      const S = mk({ id: "cc_single", base: { mode: "tournament", type: "singles", games: 3, points: 21 } });
      for (let i = 0; i < 8; i++) S.players.push({ id: "p" + i, name: "選手" + i, school: "学校" + i, level: 3 });
      S.bracket = { slots: ["p0", "p1", "p2", "p3", "p4", "p5", "p6", "p7"], results: {}, seeds: {} };
      App.Store.save(S);
      return { tk: Core.keyOf("T_一高", "T_二高") };
    });
    await sleep(2500);
    ok(!!(await dbEv("cc_team")) && !!(await dbEv("cc_single")), "準備: 2つの大会がサーバーに入った");
    const IP = await login("ipad", 820);
    await IP.waitForFunction(() => App.events().cc_team && App.events().cc_single, null, { timeout: 8000 }).catch(() => {});
    ok(await IP.evaluate(() => !!App.events().cc_team), "準備: iPad にも届いた");

    // 1) 審判(サーバーの関数)がダブルスを送った直後に、PC が(まだ届く前の古いデータのまま)第1シングルスを入れる
    await PC.evaluate(() => (window.__noPull = true));
    const tk = ids.tk;
    await api("/api/tiepatch", { id: "cc_team", tk, i: 0, set: { g: [[21, 10], [21, 12]] }, results: { [tk]: { g: [[2, 0], [null, null], [null, null]] } } });
    await PC.evaluate(() => {
      const e = App.events().cc_team, a = "T_一高", b = "T_二高";
      [[21, 5], [21, 6]].forEach((g, gi) => { Core.tieSetScore(e, a, b, 1, gi, 0, g[0]); Core.tieSetScore(e, a, b, 1, gi, 1, g[1]); });
      (Core.tieSyncAny ? Core.tieSyncAny(e, a, b) : Core.tieSync(e, a, b)); App.Store.save(e);
    });
    await sleep(2500);
    let d = (await dbEv("cc_team")).data;
    const subOk = (d, i) => d.tie[tk].subs[i] && JSON.stringify(d.tie[tk].subs[i].g || []).length > 2;
    ok(subOk(d, 0) && subOk(d, 1), "団体戦: 審判のダブルスと、PCの第1シングルスが、サーバーに両方残る " + JSON.stringify(d.tie[tk].subs.map((s) => s.g)));
    ok(JSON.stringify(d.results[tk].g.slice(0, 2)) === "[[2,0],[2,0]]", "団体戦: 対戦の結果も 2−0 " + JSON.stringify(d.results[tk].g));
    ok(await PC.evaluate(() => { const s = Core.tieOf(App.events().cc_team, "T_一高", "T_二高"); return s[0].o.winner === "a" && s[1].o.winner === "a"; }), "団体戦: PC の画面にも両方");

    // 2) 監督(サーバーの関数)が第2シングルスの選手を出したのと同時に、iPad が第2シングルスの点数を入れる(どちらも古いまま)
    await api("/api/tiepatch", { id: "cc_team", tk, i: 2, set: { pa: ["一高3"], pb: ["二高3"] } });
    await IP.evaluate(() => {
      const e = App.events().cc_team, a = "T_一高", b = "T_二高";
      [[15, 21], [21, 19], [21, 17]].forEach((g, gi) => { Core.tieSetScore(e, a, b, 2, gi, 0, g[0]); Core.tieSetScore(e, a, b, 2, gi, 1, g[1]); });
      (Core.tieSyncAny ? Core.tieSyncAny(e, a, b) : Core.tieSync(e, a, b)); App.Store.save(e);
    });
    await sleep(2500);
    d = (await dbEv("cc_team")).data;
    const s2 = d.tie[tk].subs[2] || {};
    ok((s2.pa || [])[0] === "一高3" && (s2.g || []).length === 3, "団体戦: 監督の選手とiPadの点数が両方残る " + JSON.stringify(s2));
    ok(subOk(d, 0) && subOk(d, 1), "団体戦: さっきの2試合も消えない");

    // 3) PC と iPad が同時に、個人戦の別々の試合を入れる
    await Promise.all([PC, IP].map((P, k) => P.evaluate((k) => {
      const e = App.events().cc_single, n = Core.bracketMatches(Core.bracketState(e))[k];
      [[21, 9], [21, 8]].forEach((g, gi) => { Core.setBScore(e, n, gi, 0, g[0]); Core.setBScore(e, n, gi, 1, g[1]); });
      App.Store.save(e);
    }, k)));
    await sleep(3000);
    d = (await dbEv("cc_single")).data;
    ok(Object.keys(d.bracket.results || {}).filter((m) => (d.bracket.results[m].g || []).length).length === 2, "個人戦: PC と iPad の別々の試合が両方残る " + Object.keys(d.bracket.results || {}).join(","));

    // 4) 少したつと、両方の画面が同じになる
    await sleep(2500);
    const sameOf = (P) => P.evaluate(() => JSON.stringify([App.events().cc_team.tie, App.events().cc_team.results, App.events().cc_single.bracket.results]));
    const [a1, a2] = [await sameOf(PC), await sameOf(IP)];
    const sv = JSON.stringify([d = (await dbEv("cc_team")).data, 0]) && JSON.stringify([(await dbEv("cc_team")).data.tie, (await dbEv("cc_team")).data.results, (await dbEv("cc_single")).data.bracket.results]);
    ok(a1 === a2 && a1 === sv, "PC・iPad・サーバーが同じになる");
    ok(!errs.length, "画面のエラーなし " + errs.slice(0, 3).join(" / "));
  } catch (e) { ok(false, "例外: " + e.message); }
  await br.close(); srv.kill();
  console.log(process.exitCode ? "NG" : "全部OK");
})();
