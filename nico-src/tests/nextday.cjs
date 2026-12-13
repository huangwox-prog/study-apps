// リーグ戦の「2日目を作る」(報告 #7②): 1日目の成績が近いどうしで新しいリーグ。1日目と同じ相手・同じ県はなるべく別
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const p = await br.newPage({ viewport: { width: 1200, height: 1000 } }); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(400);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
  // 20校の学校対抗戦: 学校を1チームとして登録・県を入れる・5校ずつ4リーグ・全部結果あり
  const info = await p.evaluate(() => {
    App.newEvent("league", "強化大会 1日目", "singles");
    const e = App.ev(), prefs = ["群馬県", "栃木県", "茨城県", "埼玉県"];
    for (let i = 0; i < 20; i++) e.players.push({ id: "t" + i, name: "学校" + (i + 1), school: "学校" + (i + 1), level: 3, pref: prefs[i % 4] });
    e.groupSize = 5; Core.autoAssign(e, 7);
    e.leagues.forEach((l) => { for (let i = 0; i < l.ids.length; i++) for (let j = i + 1; j < l.ids.length; j++) { const a = l.ids[i], b = l.ids[j]; Core.setScore(e, a, b, 0, a < b ? 0 : 1, 21); Core.setScore(e, a, b, 0, a < b ? 1 : 0, 10 + ((i * 7 + j) % 9)); } });
    App.commit(); App.ui.tab = "overview"; App.render();
    return { L: e.leagues.length, id: e.id, prev: Object.fromEntries(e.leagues.flatMap((l, li) => l.ids.map((x) => [x, li]))) };
  });
  ok(info.L === 4, "1日目: 4リーグ");
  ok(await p.isVisible('[data-action="next-day"]'), "順位の画面に「2日目を作る」がある");
  await p.click('[data-action="next-day"]'); await p.waitForTimeout(300);
  const d2 = await p.evaluate(() => { const e = App.ev(); const pm = Object.fromEntries(e.players.map((x) => [x.id, x])); return { id: e.id, name: e.name, L: e.leagues.map((l) => l.ids), res: Object.keys(e.results).length, n: e.players.length, prefs: e.leagues.map((l) => l.ids.map((x) => pm[x].pref)) }; });
  ok(d2.id !== info.id && d2.name === "強化大会 2日目" && d2.res === 0 && d2.n === 20, "2日目が新しい試合としてでき、結果は空 " + d2.name);
  const all = d2.L.flat();
  ok(all.length === 20 && new Set(all).size === 20 && d2.L.length === 4, "全20校が1回ずつ4リーグに入る");
  const rep = d2.L.reduce((t, g) => t + g.filter((x, i) => g.some((y, j) => j > i && info.prev[x] === info.prev[y])).length, 0);
  ok(rep <= 4, `1日目と同じ相手は、どうしても避けられない分だけ(4リーグ×5校なので各リーグ1組まで: ${rep})`);
  const samePref = d2.prefs.reduce((t, g) => t + g.filter((x, i) => g.some((y, j) => j > i && x === y)).length, 0);
  ok(samePref <= 4, `同じ県どうしはなるべく別(${samePref}組)`);
  // 2日目の結果を入れて、3日目 → 4日目 → 5日目。5日目では出ない
  const fill = () => p.evaluate(() => { const e = App.ev(); e.leagues.forEach((l) => { for (let i = 0; i < l.ids.length; i++) for (let j = i + 1; j < l.ids.length; j++) { const a = l.ids[i], b = l.ids[j]; Core.setScore(e, a, b, 0, 0, 21); Core.setScore(e, a, b, 0, 1, 12 + ((i + j) % 7)); } }); App.commit(); App.ui.tab = "overview"; App.render(); });
  const seen = new Set(); const addSeen = (L) => L.forEach((g) => g.forEach((x, i) => g.slice(i + 1).forEach((y) => seen.add([x, y].sort().join("|")))));
  Object.values(info.prev).length; addSeen(await p.evaluate(() => [])); 
  const day1 = await p.evaluate((id) => App.events()[id].leagues.map((l) => l.ids), info.id); addSeen(day1); addSeen(d2.L);
  for (const dn of [3, 4, 5]) {
    await fill();
    const lbl = await p.textContent('[data-action="next-day"]');
    ok(lbl.includes(`${dn}日目を作る`), `${dn - 1}日目の順位に「${dn}日目を作る」`);
    await p.click('[data-action="next-day"]'); await p.waitForTimeout(300);
    const d = await p.evaluate(() => { const e = App.ev(); return { name: e.name, L: e.leagues.map((l) => l.ids), past: (e.pastPairs || []).length }; });
    const rep = d.L.reduce((t, g) => t + g.filter((x, i) => g.slice(i + 1).some((y) => seen.has([x, y].sort().join("|")))).length, 0);
    ok(d.name === `強化大会 ${dn}日目` && d.past > 0, `${dn}日目ができる(それまでの対戦を${d.past}組おぼえている) ` + d.name);
    console.log(`    ${dn}日目: それまでと同じ相手 ${rep}組`);
    addSeen(d.L);
  }
  await fill();
  ok(!(await p.$('[data-action="next-day"]')), "5日目では「6日目を作る」は出ない(5日目まで)");
  ok(!errs.length, "エラーなし " + errs.join(" / "));
  await br.close(); console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
})();
