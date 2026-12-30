// マイ選手: 練習試合・大会運営をまたいだ成績と勝率の移り変わり(12/30)。jsdom: node tests/prepare.mjs のあと JSDOM=…/node_modules/jsdom node tests/season.cjs tests/site/clear/plain.html
const { JSDOM } = require(process.env.JSDOM || "jsdom");
const fs = require("fs");
const html = fs.readFileSync(process.argv[2], "utf8");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
const dom = new JSDOM(html, { runScripts: "dangerously", pretendToBeVisual: true, url: "https://example.test/" });
const w = dom.window; w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {}; const errs = []; w.addEventListener("error", (e) => errs.push(e.message));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
setTimeout(async () => {
  try {
    const App = w.App, Core = w.eval("Core"), doc = w.document;
    // 練習試合の見本(2日)を2つ: 日付を変える
    App.A.sample({ dataset: { type: "demo" } }); await wait(300);
    const p1 = App.ev(); p1.date = "2026-11-03"; p1.name = "見本 練習試合A";
    App.A.sample({ dataset: { type: "demo" } }); await wait(300);
    const p2 = App.ev(); p2.date = "2026-12-05"; p2.name = "見本 練習試合B";
    App.A["sample-taikai"](); await wait(300);
    const kids = Object.values(App.events()).filter((e) => e.taikai && !e.tkShell);
    kids.forEach((e) => (e.date = "2026-12-20"));
    const tid = kids[0].taikai.id;
    ok(kids.length >= 2, "大会の見本の種目 " + kids.length);
    // マイ選手: 練習試合Aの1人目(rid でつなぐ) / 大会の男子シングルスの1人目(名前と学校でつなぐ)
    const R = App.Roster.get();
    const both = (e, pid) => { const k = new Set(); e.practice.rounds.forEach((r) => r.matches.forEach((m) => { const sd = m.a.includes(pid) ? "a" : m.b.includes(pid) ? "b" : null; if (sd) k.add(m[sd].filter(Boolean).length); })); return k.size === 2; };
    const a = p1.players.find((x) => both(p1, x.id)) || p1.players[0], b = p2.players.find((x) => x.name === a.name && x.school === a.school);
    R.players.push({ id: "r1", name: a.name, school: a.school, grade: 0, level: 3, photo: "", note: "", tag: "", active: true, createdAt: 1 });
    a.rid = "r1"; if (b) b.rid = "r1";
    const ms = kids.find((e) => e.mode === "tournament" && e.type === "singles");
    const t0 = ms.players[0];
    R.players.push({ id: "r2", name: t0.name, school: t0.school, grade: 0, level: 3, photo: "", note: "", tag: "", active: true, createdAt: 2 });
    // 1) rid の人: 練習試合2つ
    const st = (e, pid) => Core.pStats(e).rows.find((r) => r.p.id === pid);
    const s1 = st(p1, a.id), s2 = st(p2, b.id);
    App.A["roster-open"](); await wait(100);
    const cards = [...doc.querySelectorAll(".rs-card")];
    ok(cards.length === 2, "部員2人");
    const W = s1.w + s2.w, L = s1.l + s2.l, G = s1.games + s2.games, rate = Math.round((W / (W + L)) * 100);
    ok(cards[0].textContent.includes(`${W}勝${L}敗(${rate}%)`) || cards[1].textContent.includes(`${W}勝${L}敗(${rate}%)`), `一覧に ${W}勝${L}敗(${rate}%)`);
    App.ui.rsPlayer = "r1"; App.render();
    const st1 = [...doc.querySelectorAll(".rs-modal .rs-stats b")].map((x) => x.textContent);
    ok(st1.join("|") === `2|${G}|${W}勝${L}敗|${rate}%`, "カルテの数 " + st1.join("|") + " / " + `2|${G}|${W}勝${L}敗|${rate}%`);
    const vals = [...doc.querySelectorAll(".rs-modal .rs-trend text.tr-val")].map((t) => t.textContent);
    ok(vals.join() === [s1.rate + "%", s2.rate + "%"].join(), "グラフの点(古い順) " + vals.join());
    const labs = [...doc.querySelectorAll(".rs-modal .rs-trend text.tr-xlab")].map((t) => t.textContent);
    ok(labs.join() === "11/3,12/5", "下の目もりは日付 " + labs.join());
    const hist = [...doc.querySelectorAll(".rs-modal .rs-hrow")];
    ok(hist.length === 2 && hist[0].textContent.includes("練習試合B") && hist[0].textContent.includes(s2.rate + "%"), "出場履歴は新しい順・勝率つき");
    ok(!doc.querySelector(".rs-modal .rs-season").textContent.includes("ランク"), "ランクは出さない");
    // シングルス・ダブルスの切り替え
    const seg = doc.querySelector(".rs-modal .rs-kindseg");
    if (seg) {
      // 練習試合でのダブルスの数
      let dW = 0, dL = 0, dG = 0;
      [[p1, a.id], [p2, b.id]].forEach(([e, pid]) => e.practice.rounds.forEach((r) => r.matches.forEach((m) => { const sd = m.a.includes(pid) ? "a" : m.b.includes(pid) ? "b" : null; if (!sd || m[sd].filter(Boolean).length !== 2) return; dG++; const o = Core.pOutcome(e, m); if (o.winner && Core.pFull(m)) o.winner === sd ? dW++ : dL++; })));
      doc.querySelector('.rs-modal [data-action="rs-kind"][data-k="d"]').click(); await wait(50);
      ok(doc.querySelector(".rs-modal .rs-split").textContent.includes(`ダブルス ${dG}試合 ${dW}勝${dL}敗`), "ダブルスだけ " + doc.querySelector(".rs-modal .rs-split").textContent);
      doc.querySelector('.rs-modal [data-action="rs-kind"][data-k=""]').click(); await wait(50);
    } else ok(false, "(この人はシングルス・ダブルスのどちらかだけ)");
    // 2) 名前と学校でつながる人: 大会の全部の種目
    const key = `${t0.name.replace(/\s+/g, "")}|${t0.school.replace(/\s+/g, "")}`;
    const pmL = App.personMatches(tid, key), tw = pmL.filter((m) => m.won === true).length, tl = pmL.filter((m) => m.won === false).length;
    App.ui.rsPlayer = "r2"; App.render();
    const st2 = [...doc.querySelectorAll(".rs-modal .rs-stats b")].map((x) => x.textContent);
    ok(st2[0] === "1" && st2[1] === String(pmL.length) && st2[2] === `${tw}勝${tl}敗`, `大会: 1回・${pmL.length}試合・${tw}勝${tl}敗 = ${st2.join("|")}`);
    const h2 = doc.querySelector(".rs-modal .rs-hrow");
    ok(h2 && h2.textContent.includes("大会運営") && h2.textContent.includes(ms.cat), "大会は1行で種目つき " + (h2 && h2.textContent));
    ok(doc.querySelector(".rs-modal .rs-season").textContent.includes("2回目の練習試合・大会に出ると"), "1回だけなら案内");
    // rid の人がいる試合では名前でつながない
    const other = p1.players.find((x) => !x.rid && x.id !== a.id);
    R.players.push({ id: "r3", name: a.name, school: a.school, grade: 0, level: 3, photo: "", note: "", tag: "", active: true, createdAt: 3 });
    App.ui.rsPlayer = "r3"; App.render();
    ok(doc.querySelector(".rs-modal .rs-stats b").textContent === "0", "同じ名前でも rid の人(別のマイ選手)は数えない");
    R.players.pop();
    // 9回出ると最近の8回
    for (let i = 0; i < 7; i++) { App.A.sample({ dataset: { type: "demo" } }); await wait(80); const e = App.ev(); e.date = `2027-01-${String(10 + i)}`; const q = e.players.find((x) => x.name === a.name && x.school === a.school); if (q) q.rid = "r1"; }
    App.ui.view = "roster"; App.ui.rsPlayer = "r1"; App.render();
    ok(doc.querySelectorAll(".rs-modal .rs-trend circle.tr-dot").length === 8 && doc.querySelector(".rs-modal .rs-trend .tr-head").textContent.includes("最近の8回"), "多いときは最近の8回 " + doc.querySelectorAll(".rs-modal .rs-trend circle.tr-dot").length);
    // 成績の勝率グラフ(練習試合の日ごと)は今までどおり「◯日目」
    App.ui.view = "event"; App.ui.evId = p1.id; App.ui.tab = "pstats"; App.ui.pView = "trend"; App.ui.rsPlayer = null; App.render();
    const xl = [...doc.querySelectorAll("#pstats-body text.tr-xlab")].slice(0, 2).map((t) => t.textContent);
    ok(!xl.length || xl[0] === "1日目", "成績の勝率グラフは前のまま " + xl.join());
    ok(!errs.length, "エラーなし " + errs.join(" / "));
  } catch (x) { ng++; console.log("NG  例外 " + x.stack); }
  console.log(ng ? "NG " + ng : "ALL OK");
  process.exit(ng ? 1 : 0);
}, 1500);
