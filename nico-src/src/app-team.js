/* ============================================================
   にこシステム 画面 (app-team) — 団体戦(大会運営の種目)
   - 選手はいつもの名簿の入れ方で1人ずつ。同じ「学校・チーム」の選手が1チーム(Core.entries で id = "T_学校名")
   - 1対戦の中の試合(1複2単・2複3単・2複1単)を Core.tie* で入れる。決まった試合は対戦の「ゲーム」に
     (取ったゲーム数)として入り、リーグ戦の順位・トーナメントの勝ち上がりはふつうと同じしくみで決まる
   ============================================================ */
(() => {
  "use strict";
  const App = window.App,
    { Ch, esc } = App;
  const ev = App.ev,
    render = () => App.render(),
    commit = () => App.Store.save(ev());
  const isTeam = (e) => !!e && e.type === "team";

  /* ---------- 選手の画面: いつもの名簿の入れ方(1人ずつ・Excel貼り付け・マイ選手)。同じ学校・チームの選手が1チーム ---------- */
  function teamSummaryHTML(e) {
    const ts = Core.entries(e),
      fmt = Core.TEAM_FMT[e.teamFmt] || {};
    const used = (id) => !!e.bracket || (e.leagues || []).some((l) => l.ids.includes(id));
    const rows = ts
      .map(
        (t) => `<div class="tm-row"><div class="tm-top"><b class="tm-name">${esc(t.name)}</b><span class="faint">${t.ids.length}人</span>${t.ids.length < App.teamMinMembers(e.teamFmt) ? `<span class="busy-chip">${esc(fmt.label || "")}には${App.teamMinMembers(e.teamFmt)}人以上いります</span>` : ""}${App.hideRk ? "" : schoolRankHTML(e, t, used(t.id))}</div><div class="tm-mems">${t.members.map((m) => `<span>${esc(m)}</span>`).join("")}</div></div>`
      )
      .join("");
    return `<section class="card stack" id="tm-teams"><div class="card-head" style="margin:0"><div><h2>チーム(${ts.length})</h2><p class="faint" style="margin:4px 0 0">団体戦(${esc(fmt.label || "")}: ${Core.teamOrder(e).map((k) => Core.subName(k, Core.teamOrder(e), e.teamFmt)).join("→")})。<b>同じ学校・チームの選手が1チーム</b>になり、オーダーはこのメンバーから選びます。${App.hideRk ? "" : "団体戦は選手のランクでなく<b>学校ランク</b>を使います。1〜5で5がいちばん強く、組み合わせとシードに使います。"}</p></div></div>
      <div class="tm-list">${rows || `<p class="faint">まだチームがありません。選手を入れると、学校・チームごとにここに出ます。</p>`}</div></section>`;
  }
  /* 学校ランク(1〜5)。未設定なら3(前に選手のランクを入れていた大会は、その上位の平均) */
  function schoolRankHTML(e, t, locked) {
    const set = e.teamLv && e.teamLv[t.id],
      auto = Core.entries({ ...e, teamLv: {} }).find((x) => x.id === t.id).level;
    return `<label class="tm-lv">学校ランク <select class="select" data-change="tm-lv" data-id="${esc(t.id)}" ${locked ? "disabled" : ""} aria-label="${esc(t.name)} の学校ランク"><option value="">未設定${auto !== 3 ? `(${auto})` : ""}</option>${[5, 4, 3, 2, 1].map((v) => `<option value="${esc(v)}" ${set === v ? "selected" : ""}>${v}</option>`).join("")}</select></label>${locked ? `<span class="faint tm-lv-note">組み合わせを作ったあとは変えられません</span>` : ""}`;
  }
  const origPlayers = App.views.players;
  App.views.players = (e) => (isTeam(e) ? origPlayers(e) + teamSummaryHTML(e) : origPlayers(e));
  Object.assign(Ch, {
    "tm-lv": (t) => {
      const e = ev();
      e.teamLv = e.teamLv || {};
      if (t.value) e.teamLv[t.dataset.id] = Number(t.value);
      else delete e.teamLv[t.dataset.id];
      commit();
      render();
    },
  });

  /* ---------- 1対戦(チーム対チーム)の入力 ---------- */
  /* オーダーの確認(止めはしない。要項は大会ごとなので、注意だけ出す)
     どの形でも: 同じ選手がシングルス2つ・ダブルス2つに出る、ダブルスの2人が同じ人
     2複3単(高校の学校対抗): 第1シングルスの選手はダブルスと兼ねられない
     2複1単(中学の団体戦): 単と複1・複2、複1と複2は兼ねられない */
  function lineupWarnings(e, subs, em, a, b) {
    const out = [];
    [0, 1].forEach((sd) => {
      const team = em[sd === 0 ? a : b];
      if (!team) return;
      const tn = team.name;
      const who = subs.map((s) => (sd === 0 ? s.pa : s.pb).filter(Boolean));
      const inS = {},
        inD = {};
      subs.forEach((s, i) => {
        const ns = who[i];
        if (s.k[0] === "D" && ns.length === 2 && ns[0] === ns[1]) out.push(`${tn}: ${s.label}の2人が同じ選手です`);
        ns.forEach((n) => ((s.k[0] === "S" ? inS : inD)[n] = (s.k[0] === "S" ? inS : inD)[n] || []).push(s.label));
      });
      Object.entries(inS).forEach(([n, l]) => l.length > 1 && out.push(`${tn}: ${n}がシングルスに2回(${l.join("・")})`));
      Object.entries(inD).forEach(([n, l]) => new Set(l).size > 1 && out.push(`${tn}: ${n}がダブルスに2回(${[...new Set(l)].join("・")})`));
      const s1 = subs.findIndex((s) => s.k === "S1");
      if (e.teamFmt === "2d3s" && s1 >= 0) who[s1].forEach((n) => inD[n] && out.push(`${tn}: ${n}は第1シングルスなのでダブルスと兼ねられません(高校の学校対抗の要項)`));
      if (e.teamFmt === "2d1s") Object.keys(inS).forEach((n) => inD[n] && out.push(`${tn}: ${n}がシングルスとダブルスを兼ねています(中学の団体戦は兼ねられません)`));
    });
    return out;
  }
  App.teamLineupWarnings = lineupWarnings;
  /* その形の団体戦に要る最低の人数(兼ねてよい範囲で) */
  App.teamMinMembers = (fmt) => ({ "1d2s": 3, "1d2sb": 3, "2d3s": 5, "2d1s": 5, "3s2d": 5, "5mix": 4 })[fmt] || 3;
  function tieHTML(e, a, b, oIn, tk) {
    const em = Core.entryMap(e);
    const subs = Core.tieOf(e, a, b),
      o = oIn || Core.outcome(e, a, b),
      ng = e.subGames === 1 ? 1 : 3;
    const cur = `data-a="${esc(a)}" data-b="${esc(b)}"`;
    const pick = (side, i, j, val, team) => {
      const mem = (team && team.members) || [];
      const opts = [...new Set([...mem, val].filter(Boolean))];
      return `<select class="select tm-pick" data-change="tm-pick" ${cur} data-i="${esc(i)}" data-side="${esc(side)}" data-j="${esc(j)}" aria-label="選手"><option value="">(選手)</option>${opts.map((m) => `<option ${m === val ? "selected" : ""}>${esc(m)}</option>`).join("")}</select>`;
    };
    // 打ち切り: 対戦の勝ちが決まったら、まだ始めていない残りの試合はしない(大会ごとに「最後までやる」も選べる)
    const decided = subs.filter((s) => s.o.winner === "a").length >= Core.needOf(e) || subs.filter((s) => s.o.winner === "b").length >= Core.needOf(e);
    const untouched = (s) => !s.o.winner && !s.wo && !s.cut && !(s.g || []).some((g) => g && (g[0] != null || g[1] != null));
    const rows = subs
      .map((s, i) => {
        if (e.tieCut !== false && decided && untouched(s)) return `<div class="tm-sub is-cut"><div class="tm-lab">${esc(s.label)}<span class="chip">打ち切り</span></div><span class="faint">勝ちが決まったので行いません</span></div>`;
        const dbl = s.k[0] === "D",
          w = s.o.winner;
        const side = (sd) => {
          const names = sd === 0 ? s.pa : s.pb,
            team = em[sd === 0 ? a : b];
          return `<div class="tm-ps ${w === (sd === 0 ? "a" : "b") ? "win" : ""}">${pick(sd, i, 0, names[0], team)}${dbl ? pick(sd, i, 1, names[1], team) : ""}</div>`;
        };
        const games = Array.from({ length: ng }, (_, g) => {
          const [x, y] = s.g[g] || [null, null];
          return `<div class="game">${ng > 1 ? `<span class="game-label">第${g + 1}</span>` : ""}<input class="score" id="ts-${esc(Core.keyOf(a, b))}-${esc(i)}-${esc(g)}-0" inputmode="numeric" maxlength="2" autocomplete="off" data-input="tscore" ${cur} data-i="${esc(i)}" data-g="${esc(g)}" data-s="0" value="${esc(x ?? "")}" ${s.wo ? "disabled" : ""} aria-label="${esc(s.label)} 第${esc(g + 1)}ゲーム"><span>-</span><input class="score" id="ts-${esc(Core.keyOf(a, b))}-${esc(i)}-${esc(g)}-1" inputmode="numeric" maxlength="2" autocomplete="off" data-input="tscore" ${cur} data-i="${esc(i)}" data-g="${esc(g)}" data-s="1" value="${esc(y ?? "")}" ${s.wo ? "disabled" : ""}></div>`;
        }).join("");
        // 打ち切り(団体戦だけ): 試合の途中で止める。そこまでの点数は残し、勝ちはどちらにも付けない
        const wo = `<select class="select wo-select ${s.wo || s.cut ? "is-on" : ""}" data-change="tm-wo" ${cur} data-i="${esc(i)}" aria-label="棄権・打ち切り"><option value="">棄権なし</option><option value="cut" ${s.cut ? "selected" : ""}>打ち切り(勝ちなし)</option><option value="a" ${s.wo === "a" ? "selected" : ""}>${esc(em[a].name)} が棄権</option><option value="b" ${s.wo === "b" ? "selected" : ""}>${esc(em[b].name)} が棄権</option></select>`;
        return `<div class="tm-sub ${w ? "is-done" : ""} ${s.cut ? "is-cutoff" : ""}"><div class="tm-lab">${esc(s.label)}${w ? `<span class="chip chip-ok">${w === "a" ? esc(em[a].name) : esc(em[b].name)}</span>` : ""}${s.cut ? `<span class="chip">打ち切り</span>` : ""}</div>${side(0)}<div class="tm-sc"><div class="tm-games">${games}</div>${wo}</div>${side(1)}</div>`;
      })
      .join("");
    const won = (x) => subs.filter((s) => s.o.winner === x).length;
    const warns = lineupWarnings(e, subs, em, a, b);
    return `<div class="tm-tie ${o.winner ? "is-done" : ""}">${warns.length ? `<div class="tm-warn" role="note">${warns.map((w) => `<span class="busy-chip">${esc(w)}</span>`).join("")}</div>` : ""}<div class="tm-head"><b class="${o.winner === a ? "win" : ""}" data-sch="${esc(em[a].school)}">${App.tapNm(e, a, esc(em[a].name))}</b><span class="tm-score">${won("a")} − ${won("b")}</span><b class="${o.winner === b ? "win" : ""}" data-sch="${esc(em[b].school)}">${App.tapNm(e, b, esc(em[b].name))}</b><button class="btn btn-secondary btn-sm m-ss" data-action="print-scoresheet" data-k="${esc(e.mode === "tournament" ? "" : "l:" + Core.keyOf(a, b))}" data-team-a="${esc(a)}" data-team-b="${esc(b)}">審判用紙を印刷</button><button class="btn btn-secondary btn-sm m-ss" data-action="print-tiesheet" data-k="${esc(e.mode === "tournament" ? "" : "l:" + Core.keyOf(a, b))}" data-team-a="${esc(a)}" data-team-b="${esc(b)}">記録用紙を印刷</button>${o.winner ? "" : App.ssTag(e, tk || "l:" + Core.keyOf(a, b), em[a], em[b])}${o.winner ? `<span class="chip chip-ok">${esc(em[o.winner].name)} の勝ち</span>` : ""}</div>${rows}</div>`;
  }
  App.tieHTML = (e, a, b, o, k) => (isTeam(e) ? tieHTML(e, a, b, o, k) : "");

  /* 入れたら: リーグ戦は results、トーナメントは bracket の結果にそろえる */
  function sync(e, a, b) {
    Core.tieSyncAny(e, a, b);
  }
  Object.assign(Ch, {
    "tm-pick": (t) => {
      const e = ev(),
        { a, b } = t.dataset,
        i = +t.dataset.i,
        side = +t.dataset.side,
        j = +t.dataset.j;
      const cur = Core.tieOf(e, a, b)[i],
        names = (side === 0 ? cur.pa : cur.pb).slice();
      names[j] = t.value;
      Core.tieSetPlayers(e, a, b, i, side, names);
      commit();
      render(); // オーダーの注意(兼ねられない など)を、選んだその場で出す・消す(12/24)
    },
    "tm-wo": (t) => {
      const e = ev(),
        { a, b } = t.dataset;
      Core.tieSetWo(e, a, b, +t.dataset.i, t.value || null);
      sync(e, a, b);
      commit();
      render();
    },
  });
  const prevIn = App.input;
  App.input = (t) => {
    if (prevIn(t)) return true;
    if (t.dataset.input !== "tscore") return false;
    const e = ev(),
      { a, b } = t.dataset,
      i = +t.dataset.i,
      g = +t.dataset.g,
      s = +t.dataset.s;
    App.scoreCommit(
      e,
      t,
      (n) => {
        Core.tieSetScore(e, a, b, i, g, s, n);
        sync(e, a, b);
      },
      () => Core.tieOf(e, a, b)[i].g,
      `ts-${Core.keyOf(a, b)}-${i}`
    );
    return true;
  };
})();
