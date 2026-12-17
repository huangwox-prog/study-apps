/* ============================================================
   にこシステム 画面 (app-team) — 団体戦(大会運営の種目)
   - チーム = 選手の欄の1行(name = チーム名、school = チーム名、members = メンバーの名前)
   - 1対戦の中の試合(1複2単・2複3単・2複1単)を Core.tie* で入れる。決まった試合は対戦の「ゲーム」に
     (取ったゲーム数)として入り、リーグ戦の順位・トーナメントの勝ち上がりはふつうと同じしくみで決まる
   ============================================================ */
(() => {
  "use strict";
  const App = window.App,
    { A, Ch, F, ui, esc } = App;
  const ev = App.ev,
    render = () => App.render(),
    toast = (m) => App.toast(m),
    commit = () => App.Store.save(ev());
  const isTeam = (e) => !!e && e.type === "team";
  const uid = () => Math.random().toString(36).slice(2, 10);
  const lines = (t) =>
    String(t || "")
      .split(/[\n,、，]/)
      .map((x) => x.replace(/\s+/g, " ").trim())
      .filter(Boolean)
      .slice(0, 30);

  /* ---------- 選手の画面: チームとメンバー ---------- */
  function teamPlayersHTML(e) {
    const fmt = Core.TEAM_FMT[e.teamFmt] || {};
    const rows = e.players
      .map(
        (p) => `<div class="tm-row"><div class="tm-top"><input class="input tm-name" data-change="tm-name" data-id="${p.id}" value="${esc(p.name)}" maxlength="30" aria-label="チーム名"><label class="tm-lv">ランク <select class="select" data-change="tm-lv" data-id="${p.id}">${[1, 2, 3, 4, 5].map((v) => `<option ${Math.round(p.level || 3) === v ? "selected" : ""}>${v}</option>`).join("")}</select></label><button class="btn btn-ghost btn-sm" data-action="tm-del" data-id="${p.id}">削除</button></div>
        <label class="field"><span>メンバー(1行に1人。オーダーを入れるときに選べます)</span><textarea class="input tm-mem" rows="3" data-change="tm-mem" data-id="${p.id}" placeholder="例:\n山田 太郎\n佐藤 次郎">${esc((p.members || []).join("\n"))}</textarea></label></div>`
      )
      .join("");
    return `<section class="card stack"><div class="card-head" style="margin:0"><div><h2>チームを入れる</h2><p class="faint" style="margin:4px 0 0">団体戦(${esc(fmt.label || "")}: ${Core.teamOrder(e).map(Core.subName).join("→")})。1チーム1行で入れて、メンバーも入れておくとオーダーを選べます。ランクはシード・組み合わせに使います(5がいちばん強い)。</p></div></div>
      <form class="tm-add" data-form="tm-add"><label class="field" style="flex:2"><span>チーム名(学校名) <em class="req">必須</em></span><input class="input" name="name" maxlength="30" required placeholder="例: 新庄東高校"></label><label class="field" style="flex:3"><span>メンバー(1行に1人。あとからでも入れられます)</span><textarea class="input" name="members" rows="2" placeholder="例:\n山田 太郎\n佐藤 次郎"></textarea></label><button class="btn btn-primary" type="submit">チームを追加</button></form>
      <p class="faint" style="margin:0">いま ${e.players.length}チーム</p>
      <div class="tm-list">${rows || `<p class="faint">まだチームがありません。</p>`}</div></section>`;
  }
  const origPlayers = App.views.players;
  App.views.players = (e) => (isTeam(e) ? teamPlayersHTML(e) : origPlayers(e));
  F["tm-add"] = (f) => {
    const e = ev(),
      d = new FormData(f),
      name = String(d.get("name") || "").trim();
    if (!name) return toast("チーム名を入れてください");
    if (e.players.some((p) => p.name === name)) return toast("同じ名前のチームがもうあります");
    e.players.push({ id: uid(), name, kana: "", school: name, level: 3, grade: 0, members: lines(d.get("members")) });
    commit();
    render();
    const n = document.querySelector('form[data-form="tm-add"] input[name=name]');
    if (n) n.focus();
  };
  const pOf = (id) => ev().players.find((p) => p.id === id);
  Object.assign(Ch, {
    "tm-name": (t) => {
      const p = pOf(t.dataset.id),
        v = t.value.trim();
      if (!p || !v) return;
      p.name = p.school = v;
      commit();
      render();
    },
    "tm-lv": (t) => {
      const p = pOf(t.dataset.id);
      if (!p) return;
      p.level = Number(t.value) || 3;
      commit();
    },
    "tm-mem": (t) => {
      const p = pOf(t.dataset.id);
      if (!p) return;
      p.members = lines(t.value);
      commit();
      render();
    },
  });
  A["tm-del"] = (b) => {
    const e = ev();
    if (e.bracket || (e.leagues || []).some((l) => l.ids.includes(b.dataset.id))) return toast("組み合わせを作ったあとは消せません(組み合わせを作り直してから)");
    e.players = e.players.filter((p) => p.id !== b.dataset.id);
    commit();
    render();
  };

  /* ---------- 1対戦(チーム対チーム)の入力 ---------- */
  function tieHTML(e, a, b) {
    const em = Core.entryMap(e),
      pm = {};
    e.players.forEach((p) => (pm[p.id] = p));
    const subs = Core.tieOf(e, a, b),
      o = Core.outcome(e, a, b),
      ng = e.subGames === 1 ? 1 : 3;
    const cur = `data-a="${a}" data-b="${b}"`;
    const pick = (side, i, j, val, team) => {
      const mem = (team && team.members) || [];
      const opts = [...new Set([...mem, val].filter(Boolean))];
      return `<select class="select tm-pick" data-change="tm-pick" ${cur} data-i="${i}" data-side="${side}" data-j="${j}" aria-label="選手"><option value="">(選手)</option>${opts.map((m) => `<option ${m === val ? "selected" : ""}>${esc(m)}</option>`).join("")}</select>`;
    };
    const rows = subs
      .map((s, i) => {
        const dbl = s.k[0] === "D",
          w = s.o.winner;
        const side = (sd) => {
          const names = sd === 0 ? s.pa : s.pb,
            team = pm[sd === 0 ? a : b];
          return `<div class="tm-ps ${w === (sd === 0 ? "a" : "b") ? "win" : ""}">${pick(sd, i, 0, names[0], team)}${dbl ? pick(sd, i, 1, names[1], team) : ""}</div>`;
        };
        const games = Array.from({ length: ng }, (_, g) => {
          const [x, y] = s.g[g] || [null, null];
          return `<div class="game">${ng > 1 ? `<span class="game-label">第${g + 1}</span>` : ""}<input class="score" id="ts-${Core.keyOf(a, b)}-${i}-${g}-0" inputmode="numeric" maxlength="2" autocomplete="off" data-input="tscore" ${cur} data-i="${i}" data-g="${g}" data-s="0" value="${x ?? ""}" ${s.wo ? "disabled" : ""} aria-label="${esc(s.label)} 第${g + 1}ゲーム"><span>-</span><input class="score" id="ts-${Core.keyOf(a, b)}-${i}-${g}-1" inputmode="numeric" maxlength="2" autocomplete="off" data-input="tscore" ${cur} data-i="${i}" data-g="${g}" data-s="1" value="${y ?? ""}" ${s.wo ? "disabled" : ""}></div>`;
        }).join("");
        const wo = `<select class="select wo-select ${s.wo ? "is-on" : ""}" data-change="tm-wo" ${cur} data-i="${i}" aria-label="棄権"><option value="">棄権なし</option><option value="a" ${s.wo === "a" ? "selected" : ""}>${esc(em[a].name)} が棄権</option><option value="b" ${s.wo === "b" ? "selected" : ""}>${esc(em[b].name)} が棄権</option></select>`;
        return `<div class="tm-sub ${w ? "is-done" : ""}"><div class="tm-lab">${esc(s.label)}${w ? `<span class="chip chip-ok">${w === "a" ? esc(em[a].name) : esc(em[b].name)}</span>` : ""}</div>${side(0)}<div class="tm-sc"><div class="tm-games">${games}</div>${wo}</div>${side(1)}</div>`;
      })
      .join("");
    const won = (x) => subs.filter((s) => s.o.winner === x).length;
    return `<div class="tm-tie ${o.winner ? "is-done" : ""}"><div class="tm-head"><b class="${o.winner === a ? "win" : ""}">${esc(em[a].name)}</b><span class="tm-score">${won("a")} − ${won("b")}</span><b class="${o.winner === b ? "win" : ""}">${esc(em[b].name)}</b>${o.winner ? `<span class="chip chip-ok">${esc(em[o.winner].name)} の勝ち</span>` : ""}</div>${rows}</div>`;
  }
  App.tieHTML = (e, a, b) => (isTeam(e) ? tieHTML(e, a, b) : "");

  /* 入れたら: リーグ戦は results、トーナメントは bracket の結果にそろえる */
  function sync(e, a, b) {
    if (e.mode === "tournament" && e.bracket) {
      const st = Core.bracketState(e);
      const n = Core.bracketMatches(st).find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));
      if (!n) return;
      const g = Core.tieGames(e, n.a, n.b);
      g.forEach(([x, y], i) => {
        Core.setBScore(e, n, i, 0, x);
        Core.setBScore(e, n, i, 1, y);
      });
    } else Core.tieSync(e, a, b);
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
