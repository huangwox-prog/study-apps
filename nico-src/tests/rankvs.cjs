// 成績 → 相手のランク別の勝率(12/27): タブ6つ・格上/同格/格下の数 = 自前の計算・全部/シングルス/ダブルス・ランク別のまとまり・学校でしぼると合計の行・並べ替え・
// 「ランクを隠す」でタブが消える・顧問・コーチと選手の画面には出ない・PDF。jsdom で動かす: node tests/prepare.mjs のあと node tests/rankvs.cjs tests/site/clear/plain.html
const { JSDOM } = require(process.env.JSDOM || "jsdom");
const fs = require("fs");
const html = fs.readFileSync(process.argv[2], "utf8");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
const dom = new JSDOM(html, { runScripts: "dangerously", pretendToBeVisual: true, url: "https://example.test/" });
const w = dom.window; w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {}; const errs = []; w.addEventListener("error", (e) => errs.push(e.message));
const type = process.argv[3] || "demo";
setTimeout(() => {
  const App = w.App, Core = w.eval("Core"), d = w.document;
  App.A.sample({ dataset: { type } });
  setTimeout(() => {
    const e = App.ev();
    // 3つ目の引数: 本物の練習試合と同じ形のデータ(名前・学校を伏せたもの)で試すとき。リポジトリには置かない
    if (process.argv[4]) {
      const R = JSON.parse(fs.readFileSync(process.argv[4], "utf8")), t0 = e.players[0];
      e.players = R.players.map((p) => ({ ...t0, id: p.id, name: p.name, school: p.school, level: p.level, single: !!p.single }));
      e.pairs = R.pairs || []; e.pairMemo = R.pairMemo || {}; e.points = R.points; e.games = R.games; e.noDeuce = R.noDeuce;
      e.practice.rounds = R.rounds.map((r, i) => ({ id: "r" + i, day: r.day || 1, rest: [], matches: (r.matches || []).map((m, j) => ({ id: "m" + i + "_" + j, court: "", ...m })) }));
      console.log("    本物と同じ形のデータ: 選手" + e.players.length + "人・" + e.practice.rounds.length + "回転");
    }
    App.ui.tab = "pstats"; App.ui.pView = "sheet"; App.ui.wrMode = "rate"; App.render();
    const tabs = [...d.querySelectorAll('.view-switch [data-action="pview"]')].map((b) => b.textContent);
    ok(tabs.join("/") === "対戦結果/シングルスの勝率/ダブルス(ペア)/ダブルス(個人)/勝率グラフ/相手のランク別", "タブ " + tabs.join("/"));
    d.querySelector('[data-action="pview"][data-view="rankvs"]').click();
    const body = () => d.querySelector("#pstats-body");
    ok(body().querySelector("h2").textContent === "相手のランク別の勝率", "見出し");
    // 自前の計算(コードとは別に書く): 側のランク = 1人なら選手のランク、2人ならペアのランク(登録・控え)、なければ2人の平均
    const pm = {}; e.players.forEach((p) => (pm[p.id] = p));
    const lvOf = (ids) => {
      if (ids.length === 2) {
        const pr = e.pairs.find((p) => (p.a === ids[0] && p.b === ids[1]) || (p.a === ids[1] && p.b === ids[0]));
        if (pr) return pr.level != null ? pr.level : 3;
        const key = ids.slice().sort().join("|"), memo = e.pairMemo && (e.pairMemo[key] ?? e.pairMemo[ids.slice().sort().join("+")]);
        const v = Core.pairRank(e, ids[0], ids[1]); // 控えのキーの形はコードに合わせる
        if (v != null) return v;
        return (pm[ids[0]].level + pm[ids[1]].level) / 2;
      }
      return pm[ids[0]].level;
    };
    const expect = (kind) => {
      const out = {};
      e.practice.rounds.forEach((r) => r.matches.forEach((m) => {
        const o = Core.pOutcome(e, m); const a = m.a.filter(Boolean), b = m.b.filter(Boolean);
        if (!o.winner || !a.length || !b.length || a.length !== m.a.length || b.length !== m.b.length) return;
        const isD = a.length === 2 || b.length === 2;
        if ((kind === "s" && isD) || (kind === "d" && !isD)) return;
        const la = lvOf(a), lb = lvOf(b);
        [[a, lb - la, o.winner === "a"], [b, la - lb, o.winner === "b"]].forEach(([ids, df, won]) => ids.forEach((id) => {
          const g = df >= 0.5 ? 0 : df <= -0.5 ? 2 : 1;
          const x = (out[id] = out[id] || [[0, 0], [0, 0], [0, 0]]);
          x[g][won ? 0 : 1]++;
        }));
      }));
      return out;
    };
    const fmt = (x) => (x[0] + x[1] ? Math.round((x[0] / (x[0] + x[1])) * 100) + "%" + x[0] + "勝" + x[1] + "敗" : "—");
    const read = () => {
      const got = {};
      body().querySelectorAll(".rv-table tbody tr.sch-row").forEach((tr) => {
        const id = tr.querySelector(".plink").dataset.id, tds = tr.querySelectorAll("td");
        got[id] = { games: +tds[2].textContent, cells: [3, 4, 5].map((i) => tds[i].textContent.replace(/\s/g, "")) };
      });
      return got;
    };
    let lvMix = 0;
    for (const [kind, label] of [["all", "全部"], ["s", "シングルス"], ["d", "ダブルス"]]) {
      d.querySelector(`[data-action="rv-kind"][data-k="${kind}"]`).click();
      ok(d.querySelector(`[data-action="rv-kind"][data-k="${kind}"]`).classList.contains("on"), label + " を押すと選ばれる");
      const exp = expect(kind), got = read();
      let bad = 0, n = 0, upW = 0, upL = 0, dnW = 0, dnL = 0, cnt = [0, 0, 0];
      Object.entries(exp).forEach(([id, x]) => {
        n++; const g = got[id];
        const want = x.map(fmt);
        if (!g || g.cells.join() !== want.join() || g.games !== x.flat().reduce((s, v) => s + v, 0)) { bad++; if (bad < 3) console.log(pm[id].name, g, want); }
        upW += x[0][0]; upL += x[0][1]; dnW += x[2][0]; dnL += x[2][1]; x.forEach((y, i) => (cnt[i] += y[0] + y[1]));
      });
      ok(bad === 0 && Object.keys(got).length === n && n > 0, `${label}: ${n}人の格上・同格・格下 = 自前の計算`);
      ok(upW === dnL && upL === dnW, `${label}: 格上の勝ち ${upW} = 格下の負け ${dnL}(どちらから見ても同じ)`);
      console.log(`    ${label}: 格上 ${cnt[0]} / 同格 ${cnt[1]} / 格下 ${cnt[2]}(1人ずつ数えた試合)`);
    }
    d.querySelector('[data-action="rv-kind"][data-k="all"]').click();
    // 並べ替え: 同格の勝率の高い順
    d.querySelector('[data-action="rvsort"][data-k="eq"]').click();
    const eqs = [...body().querySelectorAll(".rv-table tbody tr.sch-row")].map((tr) => { const t = tr.querySelectorAll("td")[4].textContent; return t.includes("%") ? parseInt(t) : -1; });
    ok(eqs.every((v, i) => i === 0 || eqs[i - 1] >= v), "同格の見出しで並べ替え");
    // ランク別: グループの見出しは5→1、ランク5の人は格上の試合がない
    App.ui.wrMode = "rank"; App.ui.rvKind = "s"; App.render(); // シングルスでは、ランク5の人に格上はいない(ダブルスはペアのランクなので、ランク5の人でも弱いペアなら格上がある)
    const grp = [...body().querySelectorAll(".rv-table tr.rk-group")].map((t) => t.textContent);
    ok(grp.length > 1 && grp[0].startsWith("ランク5"), "ランク別のまとまり " + grp.map((g) => g.split(" ")[0]).join(","));
    let top = true, in5 = false;
    body().querySelectorAll(".rv-table tbody tr").forEach((tr) => {
      if (tr.classList.contains("rk-group")) { in5 = tr.textContent.startsWith("ランク5"); return; }
      if (in5 && tr.querySelectorAll("td")[3].textContent.trim() !== "—") top = false;
    });
    ok(top, "シングルスでは、ランク5の人は格上が「—」");
    App.ui.rvKind = "all"; App.render();
    ok(!body().querySelector(".rv-table td.rk, .rv-table th.rk"), "ランクの列は出さない(まとまりの見出しだけ)");
    // 学校でしぼる → 合計の行
    const sc = App.schoolColors(e).list[0];
    App.ui.pSchool = sc; App.render();
    const trs = [...body().querySelectorAll(".rv-table tbody tr.sch-row")];
    ok(trs.length && trs.every((tr) => tr.querySelector(".pschool").textContent.trim() === sc), "学校でしぼる " + sc + " " + trs.length + "人");
    const foot = body().querySelector(".rv-table tfoot tr");
    const expAll = expect("all"), ids = Object.keys(expAll).filter((id) => (pm[id].school || "").trim() === sc);
    const tot = [0, 1, 2].map((i) => ids.reduce((s, id) => [s[0] + expAll[id][i][0], s[1] + expAll[id][i][1]], [0, 0]));
    ok(foot && foot.textContent.includes(sc + "の合計") && [3, 4, 5].every((i, j) => foot.querySelectorAll("td")[i].textContent.replace(/\s/g, "") === fmt(tot[j])), "合計の行 " + tot.map(fmt).join(" / "));
    App.ui.pSchool = ""; App.render();
    ok(!body().querySelector(".rv-table tfoot"), "しぼらないときは合計の行なし");
    // 検索
    const nm = e.players[0].name; App.ui.q = nm; App.render();
    ok([...body().querySelectorAll(".rv-table .plink")].every((b) => b.textContent.includes(nm)), "検索");
    App.ui.q = ""; App.render();
    // 名前を押すと選手のページ
    body().querySelector(".rv-table .plink").click();
    ok(!!d.querySelector(".modal"), "名前を押すと選手のページ");
    App.ui.pPlayer = null; App.render();
    // PDF
    App.ui.wrMode = "rate"; App.ui.rvKind = "d"; App.render();
    w.print = () => {}; try { App.doPrint(); } catch (x) { console.log("print err", x.message); }
    const pa = d.querySelector("#print-area");
    ok(pa.innerHTML.includes("相手のランク別の勝率・ダブルス(勝率の順)") && pa.querySelectorAll(".rv-table tbody tr.sch-row").length === Object.keys(expect("d")).length && !pa.querySelector("button, .seg, .rk"), "PDF " + pa.querySelectorAll(".rv-table tbody tr").length + "行");
    App.ui.rvKind = "all";
    // ランクを隠す → タブなし。rankvs を見ていたら対戦結果へ
    App.hideRk = true; App.render();
    ok(![...d.querySelectorAll('[data-action="pview"]')].some((b) => b.dataset.view === "rankvs") && App.ui.pView === "sheet", "ランクを隠すとタブが消えて対戦結果へ");
    App.hideRk = false; App.render();
    // 顧問・コーチの画面・選手の画面には出ない
    ok(!App.coachStatsHTML(e).includes("格上") && !App.studentWinHTML(e).includes("格上"), "顧問・コーチと選手の画面には出ない");
    ok(errs.length === 0, "エラーなし " + errs.join(" | "));
    console.log(ng ? `NG ${ng}` : "ALL OK");
    process.exit(ng ? 1 : 0);
  }, 300);
}, 300);
