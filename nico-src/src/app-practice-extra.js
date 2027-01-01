/* ============================================================
   にこシステム 画面 (app-practice-extra) — 大会運営の便利な機能を、練習試合でも
   - 届いた点数: 選手のスマホ(選手用コード)や、ほかの顧問・コーチの端末から入った点数を知らせて、一覧に残す(この端末に60件まで)
   - 審判用紙は app-scoresheet.js(練習試合の回転・1試合)
   ============================================================ */
(() => {
  "use strict";
  const App = window.App,
    { A, ui, esc } = App;
  const toast = (m, ms) => App.toast(m, ms);
  const ev = () => App.ev();
  const hm = Core.hm;
  const pmOf = (e) => Core.playerMap(e);
  const names = (e, ids) => {
    const pm = pmOf(e);
    return (ids || [])
      .filter((x) => x && pm[x])
      .map((x) => pm[x].name)
      .join("・");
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

  /* ---------- 届いた点数(選手・ほかの端末から) ---------- */
  const { mineRead, remember, logRead, logWrite } = App.scoreInbox("-p");
  App.pScoreSnap = (e) => {
    const s = {};
    if (!e || e.mode !== "practice" || !e.practice) return s;
    e.practice.rounds.forEach((r) => r.matches.forEach((m) => (s[m.id] = JSON.stringify([m.g || [], m.win || null]))));
    return s;
  };
  /* このブラウザ(ほかのタブも)で保存した点数を覚えておく。サーバーから戻ってきても「届いた」に数えない(大会と同じ) */
  App.pScoreMine = (e) => {
    if (!e || !e.id || e.mode !== "practice") return;
    remember(e.id, App.pScoreSnap(e));
  };
  App.pScoreArrived = (id, before) => {
    const e = (App.events() || {})[id];
    if (!e || e.mode !== "practice" || !before) return;
    const now = App.pScoreSnap(e),
      mine = mineRead(id),
      L = logRead(id),
      got = [];
    allMatches(e).forEach((x) => {
      const k = x.m.id;
      if (!(k in before) || now[k] === before[k]) return; // 新しく足した試合(組み直しなど)は数えない
      if ((mine[k] || []).includes(now[k])) return; // このブラウザで入れた点数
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
  /* 試合中のまま残っている試合(しだ 12/26「試合中の止まった試合の一覧が見れるように」)。
     前の回転・前の日で「試合中」(試合開始を押した・点数が途中まで入った)のまま、勝ち負けがついていない試合。
     いちばん後の日の、その会場の最後の回転(いま進んでいる回転)は数えない。見るだけで、データは変えない */
  App.pStuck = (e) => {
    const rs = e.practice.rounds,
      last = rs.reduce((n, r) => Math.max(n, r.day || 1), 1),
      endOf = new Map();
    rs.forEach((r, ri) => endOf.set(`${r.day || 1}|${Core.vnOf(e, r) || ""}`, ri));
    const out = [];
    rs.forEach((r, ri) => {
      if ((r.day || 1) === last && endOf.get(`${r.day || 1}|${Core.vnOf(e, r) || ""}`) === ri) return;
      (r.matches || []).forEach((m, mi) => {
        const o = Core.pOutcome(e, m);
        if (App.P.isLive(o, m)) out.push({ r, ri, m, mi });
      });
    });
    return out;
  };
  const stuckHTML = (e, L) =>
    `<div class="inlog stuck-list"><div class="row" style="justify-content:space-between"><b>試合中のまま残っている試合</b><button class="btn btn-ghost btn-sm" data-action="pstuck-open">× 閉じる</button></div><p class="faint" style="margin:0">「試合中」のまま勝ち負けがついていない、前の試合です。成績に入りません。点数を入れるか、「試合中」を取り消してください。</p><ul>${L.map(
      (x) =>
        `<li><span class="inlog-t">${esc(x.m.ct || "−")}</span><span class="inlog-m"><span class="faint">${esc(Core.roundTitle(e, x.ri))} ${x.mi + 1}番</span><span>${esc(names(e, x.m.a))} 対 ${esc(names(e, x.m.b))}</span><b>${ptsText(e, x.m) ? `途中 ${esc(ptsText(e, x.m))}` : "「試合開始」を押したまま"}</b></span><button class="btn btn-ghost btn-sm" data-action="pjump" data-m="${esc(x.m.id)}">表で見る</button></li>`
    ).join("")}</ul></div>`;
  App.pToolsHTML = (e) => {
    if (!e || e.mode !== "practice" || !e.practice.rounds.length) return "";
    const n = cloudOn() ? logRead(e.id).filter((x) => !x.seen).length : 0;
    const st = App.pStuck(e);
    if (!cloudOn() && !st.length) return "";
    const stBtn = st.length ? `<button class="btn btn-secondary btn-sm" data-action="pstuck-open" aria-expanded="${!!ui.pStuck}">試合中のまま <span class="inlog-n">${st.length}</span></button>` : "";
    const btns = `<div class="row p-tools">${cloudOn() ? `<button class="btn btn-secondary btn-sm" data-action="pinlog-open" aria-expanded="${!!ui.pInlog}">届いた点数${n ? ` <span class="inlog-n">${n}</span>` : ""}</button>` : ""}${stBtn}</div>${ui.pStuck && st.length ? stuckHTML(e, st) : ""}`;
    if (!ui.pInlog || !cloudOn()) return btns;
    const L = logRead(e.id);
    const rows = L.length
      ? L.map(
          (x) =>
            `<li class="${x.seen ? "" : "is-new"}"><span class="inlog-t">${hm(x.at)}</span><span class="inlog-m"><span class="faint">${esc(x.t)}</span><span>${esc(x.a)} 対 ${esc(x.b)}</span><b>${x.win ? `${esc(x.win)} の勝ち ` : "途中 "}${esc(x.sc)}</b></span><button class="btn btn-ghost btn-sm" data-action="pjump" data-m="${esc(x.m)}">表で見る</button></li>`
        ).join("")
      : `<li class="faint">まだありません。選手がスマホで入れた点数や、ほかの顧問・コーチ・ほかの端末で入れた点数がここに出ます。</li>`;
    return `${btns}<div class="inlog"><div class="row" style="justify-content:space-between"><b>届いた点数</b><span class="row">${L.length ? `<button class="btn btn-ghost btn-sm" data-action="pinlog-clear">全部消す</button>` : ""}<button class="btn btn-ghost btn-sm" data-action="pinlog-open">× 閉じる</button></span></div><p class="faint" style="margin:0">選手のスマホや、ほかの顧問・コーチ・ほかの端末から入った点数です。この端末にだけ残ります。</p><ul>${rows}</ul></div>`;
  };
  A["pinlog-open"] = () => {
    const e = ev();
    ui.pInlog = !ui.pInlog;
    App.render();
    // 開いたときは新しい印を付けたまま見せて、次に開くときには既読
    if (ui.pInlog && e) logWrite(e.id, logRead(e.id).map((x) => Object.assign(x, { seen: true })));
  };
  A["pstuck-open"] = () => {
    ui.pStuck = !ui.pStuck;
    App.render();
  };
  A["pinlog-clear"] = () => {
    const e = ev();
    if (e) logWrite(e.id, []);
    App.render();
  };
  /* ---------- 右はしのつまみ(スクロールバー) ----------
     回転が多い日は、下までスクロールするのが大変なので、右はしのつまみをつかんで動かすと、ページがその位置へ動く。
     動かしている間は、つまみの横に「何回転目」を出す。iPad の Safari はふだんスクロールバーが見えないので、自分で出す */
  App.pJumpHTML = (e, day) => {
    if (!e || e.mode !== "practice" || ui.tab !== "rounds") return "";
    const sh = day && typeof day === "object" ? day : { day };
    if (e.practice.rounds.filter((r) => Core.sameSheet(e, r, sh)).length < 3) return "";
    return `<div class="p-scroll" aria-hidden="true"><div class="p-thumb"><span class="p-tip"></span></div></div>`;
  };
  const els = () => {
    const bar = document.querySelector(".p-scroll");
    return bar ? { bar, th: bar.querySelector(".p-thumb"), tip: bar.querySelector(".p-tip") } : null;
  };
  const maxY = () => Math.max(1, document.documentElement.scrollHeight - innerHeight);
  // いまの位置にある回転の名前(画面の上から4割のところ)
  const roundAt = () => {
    let t = "";
    document.querySelectorAll('[id^="round-"]').forEach((n) => {
      if (n.getBoundingClientRect().top < innerHeight * 0.4) t = (n.querySelector("h2") || {}).textContent || "";
    });
    return t || ((document.querySelector('[id^="round-"] h2') || {}).textContent || "");
  };
  let drag = null,
    raf = 0;
  /* 上のバーの「○回転目」: いま画面のいちばん上(バーのすぐ下)にある回転を青く(.on) */
  App.pRtabsMark = () => {
    const row = document.querySelector(".p-rtabs");
    if (!row) return;
    const bar = document.querySelector(".p-dbar"),
      y = (bar ? bar.getBoundingClientRect().bottom : 0) + 40;
    let cur = "";
    document.querySelectorAll('[id^="round-"]').forEach((n) => {
      if (n.getBoundingClientRect().top < y) cur = n.id.slice(6);
    });
    if (!cur) {
      const f = document.querySelector('[id^="round-"]');
      cur = f ? f.id.slice(6) : "";
    }
    const fr = document.getElementById("first-round");
    if (fr && fr.getBoundingClientRect().top < y) cur = "";
    row.querySelectorAll("[data-action='p-rjump']").forEach((b) => {
      const on = b.dataset.r === cur;
      if (b.classList.contains("on") !== on) {
        b.classList.toggle("on", on);
        if (on) b.setAttribute("aria-current", "true");
        else b.removeAttribute("aria-current");
        if (on && row.scrollWidth > row.clientWidth) {
          const br = b.getBoundingClientRect(),
            rr = row.getBoundingClientRect();
          if (br.left < rr.left || br.right > rr.right) row.scrollLeft += br.left - rr.left - (rr.width - br.width) / 2;
        }
      }
    });
  };
  /* スマホ: 日・回転のバーが上に貼りついているあいだだけ、小さい字を隠し、ボタンを詰めて低くする。「＋ 4日目」「＋ 会場」「消す」「＋ 次の回転」は残す(しだ 12/31)(画面を広く使えるように。12/31)。
     低くなった分は下に余白を足して、ページの長さが変わらないようにする(がたつかないように) */
  function barStuck() {
    const bar = document.querySelector(".p-dbar");
    if (!bar || innerWidth > 600) return;
    const top = parseFloat(getComputedStyle(bar).top) || 0,
      on = bar.classList.contains("is-stuck"),
      prev = bar.previousElementSibling,
      y = prev ? prev.getBoundingClientRect().bottom : bar.parentElement.getBoundingClientRect().top; // 上に何もないときは親の上の端で見る(貼りついた自分の位置では、いつまでも低くならない)
    if (!on && y < top - 60) {
      const h = bar.offsetHeight;
      bar.classList.add("is-stuck");
      bar.style.marginBottom = h - bar.offsetHeight + "px";
    } else if (on && y >= top - 40) {
      bar.classList.remove("is-stuck");
      bar.style.marginBottom = "";
    }
  }
  function place() {
    raf = 0;
    barStuck();
    App.pRtabsMark();
    const x = els();
    if (!x) return;
    const H = x.bar.clientHeight,
      h = x.th.offsetHeight;
    x.th.style.transform = `translateY(${Math.round((Math.min(scrollY, maxY()) / maxY()) * (H - h))}px)`;
    if (drag) x.tip.textContent = roundAt();
  }
  const moveTo = (clientY) => {
    const x = els();
    if (!x) return;
    const r = x.bar.getBoundingClientRect(),
      h = x.th.offsetHeight;
    const f = Math.min(1, Math.max(0, (clientY - r.top - drag.off) / Math.max(1, r.height - h)));
    scrollTo(0, f * maxY());
    place();
  };
  document.addEventListener("pointerdown", (ev) => {
    const x = els();
    if (!x || !x.bar.contains(ev.target)) return;
    ev.preventDefault();
    const tr = x.th.getBoundingClientRect();
    // つまみをつかんだらその位置のまま、つまみの外(溝)を押したら、つまみの真ん中をそこへ
    drag = { off: ev.target === x.th || x.th.contains(ev.target) ? ev.clientY - tr.top : tr.height / 2 };
    x.bar.classList.add("is-drag");
    try {
      x.bar.setPointerCapture(ev.pointerId);
    } catch (_) {}
    moveTo(ev.clientY);
  });
  document.addEventListener("pointermove", (ev) => drag && moveTo(ev.clientY));
  const stop = () => {
    if (!drag) return;
    drag = null;
    const x = els();
    if (x) x.bar.classList.remove("is-drag");
  };
  document.addEventListener("pointerup", stop);
  document.addEventListener("pointercancel", stop);
  addEventListener("scroll", () => raf || (raf = requestAnimationFrame(place)), { passive: true });
  addEventListener("resize", () => raf || (raf = requestAnimationFrame(place)));
  {
    const r0 = App.render;
    App.render = (...x) => {
      const out = r0(...x);
      place();
      return out;
    };
  }
})();
