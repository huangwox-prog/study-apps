// 成績 → 日ごとの勝率(折れ線グラフ): タブ5つ・点の数字 = pStats・学校の点・ランクなし・学校でしぼる・検索・選手のページ・PDF・1日だけの案内。jsdom で動かす: node tests/prepare.mjs のあと node tests/trend.cjs tests/site/clear/plain.html
const { JSDOM } = require(process.env.JSDOM || "jsdom");
const fs = require("fs");
const html = fs.readFileSync(process.argv[2], "utf8");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
const dom = new JSDOM(html, { runScripts: "dangerously", pretendToBeVisual: true, url: "https://example.test/" });
const w = dom.window; w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {}; const errs = []; w.addEventListener("error", (e) => errs.push(e.message));
setTimeout(() => {
  const App = w.App, Core = w.eval("Core");
  App.A.sample({ dataset: { type: "demo" } });
  setTimeout(() => {
    const e = App.ev();
    const st = Core.pStats(e);
    ok(st.days.length >= 2, "見本は日が2つ以上 " + st.days.join(","));
    App.ui.tab = "pstats"; App.ui.pView = "sheet"; App.render();
    const tabs = [...w.document.querySelectorAll('.view-switch [data-action="pview"]')].map((b) => b.textContent);
    ok(tabs.join("/") === "対戦結果/シングルスの勝率/ダブルス(ペア)/ダブルス(個人)/勝率グラフ/相手のランク別", "タブ " + tabs.join("/"));
    w.document.querySelector('[data-action="pview"][data-view="trend"]').click();
    const body = w.document.querySelector("#pstats-body");
    ok(body.querySelector("h2").textContent === "日ごとの勝率", "見出し");
    const items = [...body.querySelectorAll(".tr-item")];
    const pl = items.filter((x) => x.querySelector(".plink"));
    const shown = st.rows.filter((r) => st.days.some((d) => r.day[d].w + r.day[d].l));
    ok(pl.length === shown.length, `選手のグラフ ${pl.length} = 勝敗のある人 ${shown.length}`);
    // 値の照合
    let bad = 0;
    pl.forEach((it) => {
      const id = it.querySelector(".plink").dataset.id, r = st.rows.find((x) => x.p.id === id);
      const vals = [...it.querySelectorAll("text.tr-val, text.tr-none")].map((t) => t.textContent);
      const exp = st.days.map((d) => (r.day[d].rate == null ? "—" : r.day[d].rate + "%"));
      if (vals.join() !== exp.join()) { bad++; if (bad < 3) console.log(vals, exp); }
    });
    ok(bad === 0, "グラフの点 = Core.pStats の日ごとの勝率");
    const schItems = items.filter((x) => !x.querySelector(".plink"));
    ok(schItems.length === App.schoolColors(e).list.length, "学校のグラフ " + schItems.length);
    // 学校の点
    const sc = App.schoolColors(e).list[0], it0 = schItems[0];
    const sum = st.days.map((d) => { let W = 0, L = 0; st.rows.filter((r) => (r.p.school || "").trim() === sc).forEach((r) => { W += r.day[d].w; L += r.day[d].l; }); return W + L ? Math.round(W / (W + L) * 100) + "%" : "—"; });
    ok([...it0.querySelectorAll("text.tr-val, text.tr-none")].map((t) => t.textContent).join() === sum.join(), "学校の点 " + sum.join());
    ok(!body.innerHTML.includes("ランク"), "ランクは出さない");
    // 学校でしぼる
    App.ui.pSchool = sc; App.render();
    const b2 = w.document.querySelector("#pstats-body");
    ok(b2.querySelectorAll(".tr-item .plink").length === shown.filter((r) => (r.p.school || "").trim() === sc).length && !b2.innerHTML.includes("学校・チームごと"), "学校でしぼる");
    App.ui.pSchool = ""; App.render();
    // 検索
    const nm = shown[0].p.name; App.ui.q = nm; App.render();
    ok([...w.document.querySelectorAll("#pstats-body .tr-item .plink")].every((b) => b.textContent.includes(nm)), "検索");
    App.ui.q = ""; App.render();
    // 選手のページ
    w.document.querySelector("#pstats-body .tr-item .plink").click();
    ok(!!w.document.querySelector(".modal .tr-modal svg.tr-big"), "選手のページに大きいグラフ");
    App.ui.pPlayer = null; App.render();
    // PDF
    App.ui.pView = "trend"; App.render();
    App.doPrint && (w.print = () => {}); try { App.doPrint(); } catch (x) { console.log("print err", x.message); }
    const pa = w.document.querySelector("#print-area");
    ok(pa.innerHTML.includes("日ごとの勝率") && pa.querySelectorAll(".tr-item").length === items.length && !pa.innerHTML.includes("ランク"), "PDF " + pa.querySelectorAll(".tr-item").length);
    // 1日だけの試合
    const one = JSON.parse(JSON.stringify(e)); one.practice.rounds = one.practice.rounds.filter((r) => r.day === st.days[0]);
    ok(App.views.pstats(one).includes("2日目の回転を作ると"), "1日だけなら案内");
    // 選手の画面(選手用コード)の「勝率」: 届くデータの形(休み・ランクなし)でも出る。名前は押せない
    const sd = JSON.parse(JSON.stringify(e)); sd.players.forEach((p) => delete p.level); sd.practice.rounds.forEach((r) => { delete r.rest; delete r.kind; });
    let sh = ""; try { sh = App.studentWinHTML(sd); } catch (x) { console.log("share err", x.message); }
    const box = w.document.createElement("div"); box.innerHTML = sh;
    ok(sh.includes("日ごとの勝率") && box.querySelectorAll(".tr-item").length === items.length && !box.querySelector(".plink") && !sh.includes("ランク"), "選手の画面にも日ごとの勝率 " + box.querySelectorAll(".tr-item").length);
    ok([...box.querySelectorAll("h2")].map((h) => h.textContent).join("/") === "シングルスの勝率/ダブルスの勝率/日ごとの勝率", "選手の画面: 前の2つはそのまま、下に足す");
    const one2 = JSON.parse(JSON.stringify(sd)); one2.practice.rounds = one2.practice.rounds.filter((r) => r.day === st.days[0]);
    ok(!App.studentWinHTML(one2).includes("日ごとの勝率"), "選手の画面: 1日だけなら出さない");
    // ほかのタブは前と同じ形
    ok(errs.length === 0, "エラーなし " + errs.join("|"));
    console.log(ng ? `NG ${ng}` : "ALL OK"); process.exit(ng ? 1 : 0);
  }, 300);
}, 500);
