// 選手の画面の「勝率」(12/28 スマホで見やすく): 表をやめて1人(1組)ずつの行。先生の画面のシングルス・ダブルスの表と同じ順位・名前・勝率・勝敗・日ごとの勝率か。ランクなし。名前を押せる印(share.js の bind と同じ選び方)。1日だけなら日ごとの行なし。
// jsdom で動かす: node tests/prepare.mjs のあと JSDOM=…/node_modules/jsdom node tests/stuwin.cjs tests/site/clear/plain.html
const { JSDOM } = require(process.env.JSDOM || "jsdom");
const fs = require("fs");
const html = fs.readFileSync(process.argv[2], "utf8");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
const vc = new (require(process.env.JSDOM || "jsdom").VirtualConsole)();
const dom = new JSDOM(html, { runScripts: "dangerously", pretendToBeVisual: true, url: "https://example.test/", virtualConsole: vc });
const w = dom.window; w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {}; const errs = []; w.addEventListener("error", (e) => errs.push(e.message));
const T = (s) => s.replace(/\s+/g, "");
setTimeout(() => {
  const App = w.App, Core = w.eval("Core");
  App.A.sample({ dataset: { type: "demo" } });
  setTimeout(() => {
    const e = App.ev(), days = Core.pStats(e).days;
    App.ui.wrMode = "rate"; App.ui.tab = "pstats";
    const teacher = (view) => {
      App.ui.pView = view; App.render();
      return [...w.document.querySelectorAll("#pstats-body .wr-table tbody tr.sch-row")].map((tr) => {
        const td = [...tr.children];
        const c = td[1].cloneNode(true); c.querySelectorAll(".pschool").forEach((x) => x.remove());
        return { no: T(td[0].textContent), name: T(c.textContent), rate: T(td[3].querySelector("b") ? td[3].querySelector("b").textContent : "—"), wl: T(td[3].querySelector(".wr-wl") ? td[3].querySelector(".wr-wl").textContent : ""), days: td.slice(4).map((x) => T(x.querySelector("b") ? x.querySelector("b").textContent : "—")) };
      });
    };
    const ts = teacher("singles"), tdb = teacher("doubles");
    const sd = JSON.parse(JSON.stringify(e)); sd.players.forEach((p) => delete p.level); sd.practice.rounds.forEach((r) => { delete r.rest; delete r.kind; });
    const box = w.document.createElement("div"); box.innerHTML = App.studentWinHTML(sd);
    const lists = box.querySelectorAll("ol.wl-list");
    ok(lists.length === 2 && !box.querySelector("table.wr-table"), "選手の画面: シングルス・ダブルスとも表ではなく行の一覧");
    const rowsOf = (ol) => [...ol.querySelectorAll(".wl-row")].map((li) => ({ no: T(li.querySelector(".wl-rk").textContent), name: T(li.querySelector(".wl-name").textContent), rate: T(li.querySelector(".wl-rate b").textContent), wl: T(li.querySelector(".wl-wl").textContent), days: [...li.querySelectorAll(".wl-days b")].map((b) => T(b.textContent)) }));
    const same = (a, b, label) => {
      const bad = a.length !== b.length ? -1 : a.findIndex((x, i) => JSON.stringify(x) !== JSON.stringify(b[i]));
      if (bad >= 0) console.log(label, a[bad], b[bad]);
      ok(bad === -1, `${label}: 先生の表と同じ ${a.length}行(順位・名前・勝率・勝敗・日ごと)`);
    };
    same(rowsOf(lists[0]), ts, "シングルス");
    same(rowsOf(lists[1]), tdb, "ダブルス");
    ok(rowsOf(lists[0])[0].days.length === days.length, "日が2つ以上: 日ごとの勝率が " + days.length + "つ");
    ok(!/ランク/.test(box.textContent) && !box.querySelector(".plink, .th-sort, button"), "ランクなし・押すボタンなし");
    ok(lists[0].classList.contains("wl-dense") && lists[1].classList.contains("wl-dense"), "案B(ぎゅっと: 1人2行)");
    const sel = box.querySelectorAll(".wl-name [data-pid], .wl-name > b");
    ok(sel.length > 0 && [...lists[1].querySelectorAll(".wl-name [data-pid]")].length === tdb.length * 2, "名前を押す印の場所(シングルスは名前、ペアは1人ずつ)");
    const src = fs.readFileSync(require("path").join(__dirname, "../src/share.js"), "utf8");
    ok(src.includes(".wl-name [data-pid], .wl-name > b"), "share.js: 勝率の行の名前も押すとその人の試合へ");
    // 1日だけ
    const one = JSON.parse(JSON.stringify(sd)); one.practice.rounds = one.practice.rounds.filter((r) => r.day === days[0]);
    const b1 = w.document.createElement("div"); b1.innerHTML = App.studentWinHTML(one);
    ok(b1.querySelectorAll(".wl-row").length > 0 && !b1.querySelector(".wl-days"), "1日だけ: 日ごとの行は出さない");
    // 検索・学校でしぼる(App.qMatch / ui.pSchool はそのまま効く)
    const nm = ts[0].name; App.ui.q = rowsOf(lists[0])[0].name.slice(0, 2);
    const b2 = w.document.createElement("div"); b2.innerHTML = App.studentWinHTML(sd); App.ui.q = "";
    ok(b2.querySelectorAll(".wl-row").length < box.querySelectorAll(".wl-row").length, "検索でしぼれる " + nm);
    // 試合がないとき
    const z = JSON.parse(JSON.stringify(sd)); z.practice.rounds.forEach((r) => r.matches.forEach((m) => (m.g = m.g.map(() => [null, null]))));
    const b3 = w.document.createElement("div"); b3.innerHTML = App.studentWinHTML(z);
    ok(b3.textContent.includes("終わったシングルスの試合は、まだありません") && b3.textContent.includes("終わったダブルスの試合は、まだありません"), "試合がまだのときの案内");
    // 先生の画面は表のまま
    App.ui.pView = "singles"; App.render();
    ok(!!w.document.querySelector("#pstats-body table.wr-table") && !w.document.querySelector("#pstats-body .wl-list"), "先生の画面は表のまま");
    ok(errs.length === 0, "エラーなし " + errs.join("|"));
    console.log(ng ? `NG ${ng}` : "ALL OK"); process.exit(ng ? 1 : 0);
  }, 300);
}, 500);
