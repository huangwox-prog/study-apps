/* ============================================================
   にこシステム 画面 (app-practice-extra) — 大会運営の便利な機能を、練習試合でも
   - 会場用の大きな表示: 試合中のコートと、次の試合を体育館のテレビ・プロジェクターに(大会と同じ見た目)
   - 届いた点数: 選手のスマホ(選手用コード)や、ほかの顧問・コーチの端末から入った点数を知らせて、一覧に残す(この端末に60件まで)
   - 審判用紙は app-scoresheet.js(練習試合の回転・1試合)
   ============================================================ */
(() => {
  "use strict";
  const App = window.App,
    { A, ui, esc } = App;
  const toast = (m, ms) => App.toast(m, ms);
  const ev = () => App.ev();
  const hm = (t) => {
    const d = new Date(t);
    return `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
  };
  const pmOf = (e) => Core.playerMap(e);
  const names = (e, ids) => {
    const pm = pmOf(e);
    return (ids || [])
      .filter((x) => x && pm[x])
      .map((x) => pm[x].name)
      .join("・");
  };
  const schools = (e, ids) => {
    const pm = pmOf(e);
    return [...new Set((ids || []).filter((x) => x && pm[x]).map((x) => (pm[x].school || "").trim()).filter(Boolean))].join("・");
  };
  const hasPts = (m) => (m.g || []).some((x) => x && (x[0] != null || x[1] != null));
  // app-practice の「試合中」と同じ決まり:「試合開始」を押したか、点数が入っていて、勝敗がまだ
  const isLive = (o, m) => !o.winner && (m.live === true || (m.live !== false && hasPts(m)));
  const ptsText = (e, m) =>
    (m.g || [])
      .slice(0, e.games)
      .filter((x) => x && (x[0] != null || x[1] != null))
      .map((x) => `${x[0] ?? 0}-${x[1] ?? 0}`)
      .join("、");
  /* 練習試合の全部の試合を、回転の順に */
  function allMatches(e) {
    const out = [];
    e.practice.rounds.forEach((r, ri) =>
      r.matches.forEach((m, mi) => {
        const a = (m.a || []).filter(Boolean),
          b = (m.b || []).filter(Boolean);
        if (!a.length || !b.length) return;
        const o = Core.pOutcome(e, m);
        out.push({ r, ri, m, mi, a, b, o, live: isLive(o, m), done: !!o.winner, title: `${Core.roundTitle(e, ri)} · ${mi + 1}番` });
      })
    );
    return out;
  }

  /* ---------- 会場用の大きな表示 ---------- */
  let boardTimer = null;
  function boardHTML() {
    const e = ev();
    if (!e || e.mode !== "practice") return "";
    const list = allMatches(e);
    const live = list.filter((x) => x.live).sort((x, y) => (x.m.ct || "").localeCompare(y.m.ct || "", "ja", { numeric: true }) || x.ri - y.ri || x.mi - y.mi);
    // 次の試合: いま試合中の回転(なければ、終わった試合がある最後の回転)から先の、まだ始まっていない試合。前の回転で点数を入れ忘れた試合は出さない
    const cur = Math.max(0, ...list.filter((x) => x.live).map((x) => x.ri), ...(live.length ? [] : list.filter((x) => x.done).map((x) => x.ri)));
    const next = list.filter((x) => !x.live && !x.done && x.ri >= cur).slice(0, 8);
    const who = (ids) => `<span class="bd-p"><b>${esc(names(e, ids))}</b><small>${esc(schools(e, ids))}</small></span>`;
    return `<div class="bd-in"><header class="bd-head"><b>${esc(e.name)}</b><span class="bd-clock">${hm(Date.now())}</span><button class="bd-x" data-action="pboard-close" aria-label="閉じる">閉じる ✕</button></header>
      <div class="bd-courts">${
        live
          .map((x) => {
            const pt = ptsText(e, x.m);
            return `<div class="bd-court"><div class="bd-no">${esc(x.m.ct || "−")}<small>コート</small></div><div class="bd-m"><span class="bd-cat">${esc(x.title)}${pt ? ` · ${esc(pt)}` : ""}</span><div class="bd-vs">${who(x.a)}<i>対</i>${who(x.b)}</div></div></div>`;
          })
          .join("") || `<p class="bd-empty">いま試合中のコートはありません</p>`
      }</div>
      ${next.length ? `<h3 class="bd-h">次の試合</h3><ol class="bd-next">${next.map((x) => `<li><span class="bd-cat">${esc(x.title)}${x.m.ct ? ` · ${esc(x.m.ct)}コート` : ""}</span> ${who(x.a)}<i>対</i>${who(x.b)}</li>`).join("")}</ol>` : ""}</div>`;
  }
  function boardDraw() {
    const el = document.getElementById("p-board");
    if (el) el.innerHTML = boardHTML();
  }
  A["pboard-open"] = () => {
    let el = document.getElementById("p-board");
    if (!el) {
      el = document.createElement("div");
      el.id = "p-board";
      el.className = "tk-board";
      document.body.appendChild(el);
    }
    boardDraw();
    try {
      el.requestFullscreen && el.requestFullscreen().catch(() => {});
    } catch (_) {}
    clearInterval(boardTimer);
    boardTimer = setInterval(boardDraw, 3000); // 3秒ごとに新しくする(選手やほかの先生が入れた点数も)
    document.body.classList.add("board-on");
  };
  A["pboard-close"] = () => {
    clearInterval(boardTimer);
    const el = document.getElementById("p-board");
    if (el) el.remove();
    document.body.classList.remove("board-on");
    try {
      document.fullscreenElement && document.exitFullscreen();
    } catch (_) {}
  };
  document.addEventListener("keydown", (x) => x.key === "Escape" && document.getElementById("p-board") && A["pboard-close"]());

  /* ---------- 届いた点数(選手・ほかの端末から) ---------- */
  const LK = (id) => "nico-inlog-p:" + id;
  const logRead = (id) => {
    try {
      return JSON.parse(localStorage.getItem(LK(id)) || "[]");
    } catch (x) {
      return [];
    }
  };
  const logWrite = (id, L) => {
    try {
      localStorage.setItem(LK(id), JSON.stringify(L.slice(0, 60)));
    } catch (x) {}
  };
  App.pScoreSnap = (e) => {
    const s = {};
    if (!e || e.mode !== "practice" || !e.practice) return s;
    e.practice.rounds.forEach((r) => r.matches.forEach((m) => (s[m.id] = JSON.stringify([m.g || [], m.win || null]))));
    return s;
  };
  App.pScoreArrived = (id, before) => {
    const e = (App.events() || {})[id];
    if (!e || e.mode !== "practice" || !before) return;
    const now = App.pScoreSnap(e),
      L = logRead(id),
      got = [];
    allMatches(e).forEach((x) => {
      const k = x.m.id;
      if (!(k in before) || now[k] === before[k]) return; // 新しく足した試合(組み直しなど)は数えない
      if (!hasPts(x.m) && !x.m.win) return;
      const win = x.o.winner ? names(e, x.o.winner === "a" ? x.a : x.b) : "";
      L.unshift({ at: Date.now(), m: k, t: x.title, a: names(e, x.a), b: names(e, x.b), sc: ptsText(e, x.m), win, seen: false });
      got.push(`${x.title}`);
    });
    if (!got.length) return;
    logWrite(id, L);
    toast(`点数が届きました: ${got.slice(0, 2).join("、")}${got.length > 2 ? ` ほか${got.length - 2}試合` : ""}`, 5000);
  };
  const cloudOn = () => !!(window.Cloud && window.Cloud.user);
  /* 対戦の画面のいちばん上に出すボタンと、「届いた点数」の一覧 */
  App.pToolsHTML = (e) => {
    if (!e || e.mode !== "practice" || !e.practice.rounds.length) return "";
    const n = cloudOn() ? logRead(e.id).filter((x) => !x.seen).length : 0;
    const btns = `<div class="row p-tools"><button class="btn btn-secondary btn-sm" data-action="pboard-open">会場用の大きな表示</button>${cloudOn() ? `<button class="btn btn-secondary btn-sm" data-action="pinlog-open" aria-expanded="${!!ui.pInlog}">届いた点数${n ? ` <span class="inlog-n">${n}</span>` : ""}</button>` : ""}</div>`;
    if (!ui.pInlog || !cloudOn()) return btns;
    const L = logRead(e.id);
    const rows = L.length
      ? L.map(
          (x) =>
            `<li class="${x.seen ? "" : "is-new"}"><span class="inlog-t">${hm(x.at)}</span><span class="inlog-m"><span class="faint">${esc(x.t)}</span><span>${esc(x.a)} 対 ${esc(x.b)}</span><b>${x.win ? `${esc(x.win)} の勝ち ` : "途中 "}${esc(x.sc)}</b></span><button class="btn btn-ghost btn-sm" data-action="pjump" data-m="${esc(x.m)}">表で見る</button></li>`
        ).join("")
      : `<li class="faint">まだありません。選手がスマホで入れた点数や、ほかの先生・ほかの端末で入れた点数がここに出ます。</li>`;
    return `${btns}<div class="inlog"><div class="row" style="justify-content:space-between"><b>届いた点数</b><span class="row">${L.length ? `<button class="btn btn-ghost btn-sm" data-action="pinlog-clear">全部消す</button>` : ""}<button class="btn btn-ghost btn-sm" data-action="pinlog-open">閉じる</button></span></div><p class="faint" style="margin:0">選手のスマホや、ほかの先生・ほかの端末から入った点数です。この端末にだけ残ります。</p><ul>${rows}</ul></div>`;
  };
  A["pinlog-open"] = () => {
    const e = ev();
    ui.pInlog = !ui.pInlog;
    App.render();
    // 開いたときは新しい印を付けたまま見せて、次に開くときには既読
    if (ui.pInlog && e) logWrite(e.id, logRead(e.id).map((x) => Object.assign(x, { seen: true })));
  };
  A["pinlog-clear"] = () => {
    const e = ev();
    if (e) logWrite(e.id, []);
    App.render();
  };
})();
