/* ============================================================
   にこシステム 画面 (app-league) — リーグ戦・トーナメント・順位一覧・印刷・見本
   ============================================================ */
(() => {
  "use strict";
  const { clamp, uid, entryMap, entries, isDbl, letter, keyOf } = Core;
  const App = window.App,
    { A, Ch, ui, esc } = App;
  const ev = App.ev,
    commit = App.commit,
    render = App.render,
    toast = App.toast;
  const lgClass = (i) => `lg-${i % 8}`;
  const nameStack = (m) =>
    m
      ? m.names
        ? `${App.rb(m.names[0], (m.kanas || [])[0])}<br>${App.rb(m.names[1], (m.kanas || [])[1])}`
        : App.rb(m.name || "(名前なし)", m.kana)
      : "";
  const nameFlat = (m) => (m ? m.name || "(名前なし)" : "");
  // ふりがな付き(名前の上)。ペアは「A・B」それぞれに
  const nameRb = (m) =>
    m ? (m.names ? m.names.map((n, i) => App.rb(n, (m.kanas || [])[i])).join("・") : App.rb(m.name || "(名前なし)", m.kana)) : "";

  /* ---------- リーグ分け ---------- */
  function leaguesHTML(e) {
    const n = entries(e).length;
    const em = entryMap(e),
      un = Core.unassigned(e);
    const dayInfo = (l) => {
      const d = Core.dayCount(e, l.ids.length);
      return d > 1 ? `<span class="chip chip-warn">${d}日に分ける</span>` : "";
    };
    const sizeBtn = (k) => {
      const s = Core.groupSizesFor({ ...e, groupSize: k }, n);
      const over = s.some((x) => Core.dayCount(e, x) > 1);
      return `<button class="size-b ${e.groupSize === k ? "cur" : ""} ${over ? "over" : ""}" data-action="gsize" data-k="${k}">${k}${isDbl(e) ? "組" : e.type === "team" ? "チーム" : "人"}<small>${s.length ? s.length + "リーグ" : "—"}</small></button>`;
    };
    const cards = e.leagues
      .map((l, li) => {
        const sorted = l.ids.map((id) => em[id]).filter(Boolean);
        const schools = new Set(sorted.map((p) => p.school).filter(Boolean));
        const dups = {};
        sorted.forEach((p) => {
          if (p.school) dups[p.school] = (dups[p.school] || 0) + 1;
        });
        return `<article class="card league-card ${lgClass(li)}" data-drop="member" data-drop-id="${li}"><div class="league-title"><span class="league-letter">${letter(li)}</span><div><h3>${letter(li)}リーグ</h3><span class="faint">${sorted.length}${isDbl(e) ? "組" : "人"} · ${Core.matchCount(sorted.length)}試合</span></div></div>
      <div class="league-meta">${dayInfo(l)}${[...schools].length ? `<span class="chip">${schools.size}校</span>` : ""}</div>
      <ul class="plist">${sorted
        .map(
          (
            p
          ) => `<li data-drag="member" data-drag-id="${p.id}" data-drag-label="${esc(nameFlat(p))}"><div class="pname">⠿ ${nameStack(p)}<span class="pschool ${dups[p.school] > 1 ? "dup" : ""}">${esc(p.school)}</span></div>${App.levelBar(p.level)}
        <select class="select move-select" data-change="move" data-id="${p.id}" aria-label="移す先">${e.leagues.map((_, i) => `<option value="${i}" ${i === li ? "selected" : ""}>${letter(i)}</option>`).join("")}<option value="-1">外す</option></select></li>`
        )
        .join("")}</ul></article>`;
      })
      .join("");
    const unp = isDbl(e) ? Core.unpairedPlayers(e) : [];
    return `<section class="card stack"><div class="card-head"><div><h2>リーグに分ける</h2><p class="faint">${n}${isDbl(e) ? "組" : "人"}を、1リーグの人数に近くなるように分けます。</p></div></div>
    <div class="field"><span>1リーグの人数</span><div class="size-pick">${[3, 4, 5, 6, 7, 8].map(sizeBtn).join("")}</div></div>
    <div class="field"><span>分け方</span><div class="choice-grid two">
      <label class="choice"><input type="radio" name="split" value="level" data-change="split" ${e.splitMethod === "level" ? "checked" : ""}><b>ランク別</b><span class="faint">強い順に A・B・C…</span></label>
      <label class="choice"><input type="radio" name="split" value="balanced" data-change="split" ${e.splitMethod === "balanced" ? "checked" : ""}><b>どのリーグも同じ強さ</b><span class="faint">強い人が各リーグに1人ずつ</span></label></div></div>
    <div class="field"><span>途中で棄権した人の成績</span><div class="choice-grid two">
      <label class="choice"><input type="radio" name="wo-rule" value="keep" data-change="wo-rule" ${e.woRule !== "delete" ? "checked" : ""}><b>相手の勝ちとして残す</b><span class="faint">ほかの試合もそのまま</span></label>
      <label class="choice"><input type="radio" name="wo-rule" value="delete" data-change="wo-rule" ${e.woRule === "delete" ? "checked" : ""}><b>全部消す(BWFの規程)</b><span class="faint">その人の試合は誰の成績にも入れない</span></label></div></div>
    <label class="check"><input type="checkbox" data-change="spread" ${e.spreadSchools ? "checked" : ""}>同じ学校は、なるべく別のリーグへ</label>
    ${unp.length ? `<div class="confirm"><b>ペアになっていない人が ${unp.length}人います。</b>選手の画面で、2人を選んでペアにしてください。</div>` : ""}
    ${ui.confirm === "reassign" ? `<div class="confirm"><b>いまのリーグ分けを消して、分け直します。</b>入れた結果は残りますが、組み合わせが変わると使われないものも出ます。<button class="btn btn-primary btn-sm" data-action="auto-yes">分け直す</button><button class="btn btn-ghost btn-sm" data-action="cancel">やめる</button></div>` : ""}
    <div class="row"><button class="btn btn-aurora" data-action="auto" ${n < 3 ? "disabled" : ""}>${e.leagues.length ? "分け直す" : "リーグに分ける"}</button>${n < 3 ? `<span class="faint">3${isDbl(e) ? "組" : "人"}以上で分けられます</span>` : ""}</div></section>
    ${un.length ? `<section class="card" data-drop="member" data-drop-id="-1"><h3>どこにも入っていない</h3><div class="row" style="margin-top:8px">${un.map((p) => `<span class="chip" data-drag="member" data-drag-id="${p.id}" data-drag-label="${esc(nameFlat(p))}">⠿ ${esc(nameFlat(p))}</span>`).join("")}</div></section>` : ""}
    ${e.leagues.length ? `<div class="league-grid">${cards}</div>` : ""}`;
  }
  /* ---------- 試合と結果 ---------- */
  function leaguePillsHTML(e) {
    return `<div class="league-switch"><span class="switch-label">リーグ</span><div class="league-pills">${e.leagues
      .map((l, i) => {
        const s = Core.standings(e, l);
        return `<button class="league-pill ${lgClass(i)} ${ui.league === i ? "is-active" : ""}" data-action="pick-league" data-i="${i}"><span class="lp-letter">${letter(i)}</span><small>${s.finished}/${s.total}</small></button>`;
      })
      .join("")}</div></div>`;
  }
  function hoshiHTML(e, li) {
    const l = e.leagues[li],
      s = Core.standings(e, l),
      em = entryMap(e),
      ids = l.ids.filter((id) => em[id]),
      anyDone = s.finished > 0;
    const head = ids.map((id) => `<th>${nameStack(em[id])}</th>`).join("");
    const body = s.rows
      .map((r) => {
        const cells = ids
          .map((cid) => {
            if (cid === r.id) return `<td class="self"></td>`;
            const o = Core.outcome(e, r.id, cid);
            if (!o.winner) return `<td></td>`;
            const win = o.winner === r.id;
            return `<td class="${win ? "win" : "lose"}"><span class="mark">${win ? "○" : "●"}</span><span class="sc num">${esc(App.xlScore(e, o).replace("－", "-"))}</span></td>`;
          })
          .join("");
        return `<tr class="${r.rank === 1 && anyDone ? "top" : ""}${r.out ? " is-out" : ""}"><td class="name-cell">${nameStack(r.p)}<span class="pschool">${esc(r.p.school)}</span></td>${cells}<td class="num">${r.w}</td><td class="num">${r.l}</td><td class="num">${r.gw - r.gl}</td><td class="num">${r.pf - r.pa}</td><td class="rank ${r.rank === 1 ? "rank-1" : ""}">${anyDone ? r.rank : "—"}</td></tr>`;
      })
      .join("");
    return `<div class="table-wrap"><table class="hoshi"><thead><tr><th class="name-cell">${isDbl(e) ? "ペア" : "選手"}</th>${head}<th>勝</th><th>敗</th><th>得失<br>ゲーム</th><th>得失<br>点</th><th>順位</th></tr></thead><tbody>${body}</tbody></table></div>${s.lots ? `<p class="tie-note">同じ順位の人は、決め方の順(勝ったマッチの率 → 2人なら直接対戦 → 取ったゲームの率 → 取った点の率)でも決まらなかったので、抽選で決めます。</p>` : ""}`;
  }
  function scoreInputs(e, a, b, pa, pb, cur, wo, ids) {
    const games = Core.gamesOf(e, a, b);
    return Array.from({ length: e.games }, (_, g) => {
      const [x, y] = games[g] || [null, null],
        bad = Core.gameWarn(e, x, y);
      return `<div class="game">${e.games > 1 ? `<span class="game-label">第${g + 1}</span>` : ""}<input class="score ${bad ? "bad" : ""}" id="sc-${ids}-${g}-0" inputmode="numeric" autocomplete="off" maxlength="2" data-input="score" ${cur} data-g="${g}" data-s="0" value="${x ?? ""}" ${wo ? "disabled" : ""} aria-label="${esc(pa)} 第${g + 1}ゲームの点数"><span>-</span><input class="score ${bad ? "bad" : ""}" id="sc-${ids}-${g}-1" inputmode="numeric" autocomplete="off" maxlength="2" data-input="score" ${cur} data-g="${g}" data-s="1" value="${y ?? ""}" ${wo ? "disabled" : ""} aria-label="${esc(pb)} 第${g + 1}ゲームの点数"></div>`;
    }).join("");
  }
  const qwinBtn = (o, me, attrs) =>
    `<button type="button" class="qwin ${o && o.winner === me ? "on" : ""}" ${attrs} data-w="${me}" aria-pressed="${!!(o && o.winner === me)}">${o && o.winner === me ? "○ 勝ち" : "勝ち"}</button>`;
  function woSelect(a, b, cur, na, nb, attrs) {
    return `<select class="select wo-select ${cur ? "is-on" : ""}" ${attrs} aria-label="棄権"><option value="">棄権なし</option><option value="${a}" ${cur === a ? "selected" : ""}>${esc(na)} が棄権</option><option value="${b}" ${cur === b ? "selected" : ""}>${esc(nb)} が棄権</option></select>`;
  }
  /* 終わり方がおかしい点数(15-14 など)には、どこがおかしいかを言葉で出す */
  function scoreWarnHTML(e, games) {
    const t = e.points,
      cap = Core.scoreCap(e);
    const bad = (games || []).map((g, i) => (g && Core.gameWarn(e, g[0], g[1]) ? i : -1)).filter((i) => i >= 0 && i < e.games);
    if (!bad.length) return "";
    const rule = e.noDeuce ? `${t}点を先に取ったら終わりです` : `${t}点で終わりです。${t - 1}オールのあとは2点差がつくまで(${cap}点まで)続けます`;
    return `<p class="score-warn" role="note">${bad.map((i) => `第${i + 1}ゲーム ${games[i][0]}-${games[i][1]}`).join("、")} は終わり方がおかしい点数です。${rule}。</p>`;
  }
  /* ゲーム数(2−0 など)を点数の上に大きく出す */
  /* 終わったゲームだけ数える(11-8 のような打ちかけは数えない) */
  function doneGames(e, games) {
    let ga = 0,
      gb = 0;
    (games || []).slice(0, e.games).forEach((g) => {
      if (!g || !Core.gameDone(e, g[0], g[1])) return;
      if (g[0] > g[1]) ga++;
      else gb++;
    });
    return [ga, gb];
  }
  App.doneGames = doneGames;
  /* 結果の点数を1ゲームずつの文字に(15-11 のように。g は a から見た向き)。
     団体戦は勝った試合の数(2-1)、1ゲームの試合はその点数、不戦勝は「不戦」。点数なしの「勝ち」だけのときは何も出さない */
  function gameTexts(e, o, g) {
    if (!o || !o.winner) return [];
    const pts = (g || [])
      .slice(0, e.games)
      .filter((x) => x && x[0] != null && x[1] != null)
      .map((x) => `${x[0]}-${x[1]}`);
    if (o.wo) return o.ret ? ["途中棄権", ...(Core.isTeam(e) ? [] : pts)] : ["不戦"];
    if (o.quick) return [];
    if (Core.isTeam(e)) return [`${o.ga}-${o.gb}`];
    if (e.games === 1) return [`${o.pa}-${o.pb}`];
    return pts.length ? pts : [`${o.ga}-${o.gb}`];
  }
  App.gameTexts = gameTexts;
  function tallyHTML(e, o, games) {
    if (e.games < 2 || !o || o.wo || o.quick || !o.started) return "";
    const [ga, gb] = doneGames(e, games);
    return `<div class="m-tally" aria-label="ゲーム数 ${ga}対${gb}"><b class="${ga > gb ? "lead" : ""}">${ga}</b><span>−</span><b class="${gb > ga ? "lead" : ""}">${gb}</b></div>`;
  }
  function statusChip(e, o, games) {
    if (o.wo) return `<span class="chip chip-warn">${o.ret ? "途中棄権" : "不戦勝"}</span>`;
    if (o.winner)
      return Core.extraGame(e, games)
        ? `<span class="chip chip-warn">いらないゲームあり</span>`
        : `<span class="chip chip-ok">終了</span>`;
    if (o.gameGap) return `<span class="chip chip-warn">前のゲームが空いています</span>`;
    return o.started ? `<span class="chip chip-live">途中</span>` : "";
  }
  /* コート番号と「試合開始」(練習試合と同じ)。e.ct = {鍵: コート}、e.lv = {鍵: true(試合中)/false(取り消し)} */
  const ctOf = (e, k) => (e.ct && e.ct[k]) || "";
  const liveOf = (e, k, o, started) => !(o && o.winner) && ((e.lv && e.lv[k] === true) || (!(e.lv && e.lv[k] === false) && !!started));
  function courtLiveHTML(e, k, o, started, num) {
    const lv = liveOf(e, k, o, started),
      id = "ct-" + k.replace(/[^\w-]/g, "_");
    return `<span class="pm-num lm-num">${num != null ? `<span class="lm-no">${num}</span>` : ""}<input class="court-in${Core.ctCls(ctOf(e, k))}" id="${id}" data-input="lcourt" data-change="lcourt" data-k="${esc(k)}" value="${esc(ctOf(e, k))}" maxlength="${Core.COURT_MAX}" autocomplete="off" autocapitalize="characters" aria-label="コート番号"><label class="court-lb" for="${id}">コート</label>${o && o.winner ? "" : `<button class="live-btn ${lv ? "on" : ""}" data-action="llive" data-k="${esc(k)}" data-on="${lv ? 1 : 0}" aria-pressed="${lv}">${lv ? "試合中" : "試合開始"}</button>`}</span>`;
  }
  function matchRowHTML(e, a, b) {
    const em = entryMap(e),
      A_ = em[a],
      B_ = em[b],
      o = Core.outcome(e, a, b),
      games = Core.gamesOf(e, a, b),
      cur = `data-a="${a}" data-b="${b}"`;
    const k = "l:" + keyOf(a, b),
      lv = liveOf(e, k, o, o.started);
    if (e.type === "team" && App.tieHTML) return `<div class="lmatch ${o.winner ? "is-done" : lv ? "is-live" : ""}">${courtLiveHTML(e, k, o, o.started)}${App.tieHTML(e, a, b)}</div>`;
    return `<div class="lmatch ${o.winner ? "is-done" : lv ? "is-live" : ""}">${courtLiveHTML(e, k, o, o.started)}${o.winner || !App.busyChipHTML ? "" : `<div class="lm-busy">${App.busyChipHTML(e, a, b, k)}</div>`}<div class="match ${o.winner ? "is-done" : ""}" id="m-${keyOf(a, b)}"><div class="m-side a ${o.winner === a ? "win" : ""}" data-sch="${esc(A_.school || "")}"><span class="pname">${nameStack(A_)}</span><span class="pschool">${esc(A_.school)}</span>${qwinBtn(o, a, `data-action="qwin" ${cur}`)}</div>
    <div class="m-scores"><button class="btn btn-secondary btn-sm m-ss" data-action="print-scoresheet" data-k="${esc("l:" + keyOf(a, b))}">スコアシートを印刷</button>${tallyHTML(e, o, games)}${scoreInputs(e, a, b, nameFlat(A_), nameFlat(B_), cur, o.wo, keyOf(a, b))}${scoreWarnHTML(e, games)}${woSelect(a, b, Core.woOf(e, a, b), nameFlat(A_), nameFlat(B_), `data-change="wo" ${cur}`)}</div>
    <div class="m-side b ${o.winner === b ? "win" : ""}" data-sch="${esc(B_.school || "")}"><span class="pname">${nameStack(B_)}</span><span class="pschool">${esc(B_.school)}</span>${qwinBtn(o, b, `data-action="qwin" ${cur}`)}</div><div class="m-status">${statusChip(e, o, games)}</div></div></div>`;
  }
  function matchesHTML(e) {
    if (!e.leagues.length)
      return `<section class="card empty"><h2>まだリーグがありません</h2><p class="muted">「リーグ分け」のタブで、リーグを作ってください。</p><button class="btn btn-primary" data-action="tab" data-tab="leagues">リーグ分けへ</button></section>`;
    if (ui.league == null || !e.leagues[ui.league]) ui.league = 0;
    const li = ui.league,
      l = e.leagues[li],
      rr = Core.roundRobin(l.ids),
      days = Core.splitDays(rr, e.maxPerDay),
      em = entryMap(e);
    let rno = 0;
    const per = {};
    rr.forEach((r) => r.pairs.flat().forEach((id) => (per[id] = (per[id] || 0) + 1)));
    const mx = Math.max(0, ...Object.values(per));
    const dayBlocks = days
      .map(
        (d, di) =>
          `${days.length > 1 ? `<div class="day-head"><h3>${di + 1}日目</h3><span class="faint">${d.reduce((s, r) => s + r.pairs.length, 0)}試合</span></div>` : ""}${d
            .map((r) => {
              rno++;
              return `<div class="round"><div class="row"><h3 style="font-size:.95rem">ラウンド ${rno}</h3>${r.bye ? `<span class="faint">休み: ${nameRb(em[r.bye])}</span>` : ""}</div>${r.pairs.map(([a, b]) => matchRowHTML(e, a, b)).join("")}</div>`;
            })
            .join("")}`
      )
      .join("");
    return `${leaguePillsHTML(e)}<section class="card ${lgClass(li)}"><div class="card-head"><div class="league-title"><span class="league-letter">${letter(li)}</span><div><h2 style="color:var(--lg)">${letter(li)}リーグ 星取表</h2><p class="faint">○ 勝ち ● 負け。順位は BWF 一般競技規程 16.2 のとおり。</p></div></div></div>${hoshiHTML(e, li)}</section>
    <section class="card"><div class="card-head"><div><h2>試合</h2><p class="faint">コート番号・点数を入れるか「勝ち」を押します。1人 ${mx}試合。</p></div><button class="btn btn-secondary btn-sm" data-action="print-scoresheets">このリーグの審判用紙を印刷</button></div>
      <div class="stack">${dayBlocks}</div></section>`;
  }
  /* シードの欄: 1人選ぶたびに閉じないよう、開いているかを覚えておく */
  document.addEventListener(
    "toggle",
    (evt) => {
      const t = evt.target;
      if (t && t.classList && t.classList.contains("seedbox")) {
        if (t.classList.contains("drawpri")) ui.priOpen = t.open;
        else ui.seedOpen = t.open;
      }
    },
    true
  );
  /* 予選リーグ → 決勝トーナメント(大会運営の種目だけ): 各リーグの上位を、同じ大会の新しいトーナメントの種目にする。
     リーグ1位はシード(Aリーグ1位が第1シード…)、同じリーグの1位と2位は反対の山 */
  function finalsHTML(e) {
    if (!e.taikai || e.mode !== "league" || !e.leagues.length) return "";
    const n = ui.finTop || 2;
    const done = e.leagues.every((l) => {
      const st = Core.standings(e, l);
      return st.total && st.finished >= st.total;
    });
    return `<section class="card next-day"><div class="card-head" style="margin:0"><div><h2>決勝トーナメント・下位トーナメントを作る</h2><p class="faint" style="margin:4px 0 0">各リーグの上位で「決勝トーナメント」、残りの人で「下位トーナメント」を、同じ大会の実施種目として作ります(ボタン1つで)。リーグ1位はシード(Aリーグ1位が第1シード…)、同じリーグの1位と2位は反対の山に入ります。${done ? "" : "<b>まだ終わっていない試合があります。</b>ふつうはリーグが全部終わってから作ります。"}</p>${
      !done && ui.finAsk != null
        ? `<div class="confirm"><b>リーグの試合が ${e.leagues.reduce((t, l) => { const st = Core.standings(e, l); return t + Math.max(0, (st.total || 0) - (st.finished || 0)); }, 0)}試合 残っています。いまの順位で${ui.finAsk ? "下位" : "決勝"}トーナメントを作りますか？</b><span class="faint">あとで順位が変わったら、作り直しが要ります。タイムテーブルでは、リーグが終わってからの試合になります。</span><div class="row"><button class="btn btn-primary btn-sm" data-action="fin-yes">いまの順位で作る</button><button class="btn btn-ghost btn-sm" data-action="fin-no">やめる</button></div></div>`
        : ""
    }
      <div class="row" style="margin-top:8px"><label>各リーグの <select class="select" data-change="fin-top">${[1, 2, 3].map((k) => `<option value="${k}" ${k === n ? "selected" : ""}>上位${k}${isDbl(e) ? "組" : "人"}</option>`).join("")}</select></label><span class="faint">→ ${e.leagues.reduce((t, l) => t + Math.min(n, l.ids.length), 0)}${isDbl(e) ? "組" : "人"}</span></div></div><div class="stack" style="gap:6px"><button class="btn btn-primary" data-action="make-finals">決勝トーナメントを作る</button><button class="btn btn-secondary btn-sm" data-action="make-lower" title="上位に入らなかった人で作る">下位トーナメントも作る</button></div></div></section>`;
  }
  function makeFromLeague(lower) {
    const e = ev();
    if (!e || !e.taikai) return;
    const n = ui.finTop || 2,
      dbl = isDbl(e),
      team = e.type === "team";
    const ranks = e.leagues.map((l) => {
      const ids = Core.standings(e, l).sorted.map((r) => r.id);
      return lower ? ids.slice(n) : ids.slice(0, n);
    });
    const ids = ranks.flat();
    if (ids.length < 2) return toast("2人(2組)以上いないと作れません");
    const ne = Core.blankEvent({
      id: uid(),
      mode: "tournament",
      type: team ? "team" : dbl ? "doubles" : "singles",
      teamFmt: e.teamFmt,
      subGames: e.subGames,
      name: `${e.taikai.name} ${e.cat || ""} ${lower ? "下位トーナメント" : "決勝トーナメント"}`.replace(/\s+/g, " ").trim(),
      date: e.date,
      games: e.games,
      points: e.points,
      noDeuce: e.noDeuce,
      taikai: Object.assign({}, e.taikai),
      cat: `${e.cat || ""} ${lower ? "下位T" : "決勝T"}`.trim(),
      catOrder: (e.catOrder || 0) + (lower ? 0.6 : 0.5),
      createdAt: Date.now(),
      fromLeague: e.id,
      stage: lower ? "lower" : "final",
      tThird: e.tThird,
    });
    const pm = Core.playerMap(e);
    const copyP = (id) => {
      if (pm[id] && !ne.players.some((p) => p.id === id)) ne.players.push(JSON.parse(JSON.stringify(pm[id])));
    };
    if (team) {
      const em = Core.entryMap(e);
      ids.forEach((tid) => (em[tid] ? em[tid].ids : []).forEach(copyP));
      ne.teamLv = Object.assign({}, e.teamLv || {});
    } else if (dbl) {
      ids.forEach((pid) => {
        const pr = e.pairs.find((x) => x.id === pid);
        if (!pr) return;
        copyP(pr.a);
        copyP(pr.b);
        ne.pairs.push(JSON.parse(JSON.stringify(pr)));
      });
    } else ids.forEach(copyP);
    // 各リーグのいちばん上(決勝は1位、下位は「上位の次」の順位)をシードに(Aリーグが第1シード)
    ranks.forEach((r, li) => {
      if (r[0] && li < 16) ne.seeds[r[0]] = li + 1;
    });
    // 同じリーグの1位と2位は反対の山
    const partnerOf = {};
    ranks.forEach((r) => {
      if (r[0] && r[1]) {
        partnerOf[r[0]] = r[1];
        partnerOf[r[1]] = r[0];
      }
    });
    ne.partnerOf = partnerOf;
    try {
      Core.buildBracket(ne);
    } finally {
      delete ne.partnerOf;
    }
    if (App.addEventObj(ne, "bracket")) toast(`${lower ? "下位" : "決勝"}トーナメント(${App.countText(ne, ids.length)})を作りました`);
  }
  // リーグがまだ終わっていないときは、いちど聞いてから作る
  const leagueDone = (e) => e.leagues.every((l) => { const st = Core.standings(e, l); return st.total && st.finished >= st.total; });
  const askFin = (lower) => {
    const e = ev();
    if (e && e.leagues && !leagueDone(e)) {
      ui.finAsk = lower;
      return render();
    }
    makeFromLeague(lower);
  };
  A["make-finals"] = () => askFin(false);
  A["make-lower"] = () => askFin(true);
  A["fin-yes"] = () => {
    const lower = !!ui.finAsk;
    ui.finAsk = null;
    makeFromLeague(lower);
    render();
  };
  A["fin-no"] = () => {
    ui.finAsk = null;
    render();
  };
  Ch["fin-top"] = (t) => {
    ui.finTop = clamp(parseInt(t.value, 10) || 2, 1, 3);
    render();
  };
  /* 次の日を作る(5日目まで): 今日の成績が近いどうしで新しいリーグ。それまでの日と同じ相手・同じ県はなるべく別のリーグ */
  const MAX_DAY = 5;
  const dayNoOf = (e) => e.dayNo || (+((e.name || "").match(/([1-5])日目/) || [])[1] || 1);
  function nextDayHTML(e) {
    if (e.mode !== "league" || e.leagues.length < 2) return ""; // 大会運営では、2日目は新しい実施種目(「○○ 2日目」)として作る
    const d = dayNoOf(e);
    if (d >= MAX_DAY) return "";
    const done = e.leagues.reduce((t, l) => t + Core.standings(e, l).finished, 0);
    if (!done) return "";
    return `<section class="card next-day"><div class="card-head" style="margin:0"><div><h2>${d + 1}日目を作る</h2><p class="faint" style="margin:4px 0 0">今日の順位をもとに、成績が近いどうしで新しいリーグ分けをした「${d + 1}日目」を作ります。${d > 1 ? `1日目〜${d}日目` : "今日"}と同じ相手・同じ県どうしは、なるべく当たらないようにします(県は選手の「県」の欄)。作ったあとでも、リーグ分けは手で直せます。${MAX_DAY}日目まで作れます。</p></div><button class="btn btn-primary" data-action="next-day">${d + 1}日目を作る</button></div></section>`;
  }
  A["next-day"] = () => {
    const e = ev();
    if (!e) return;
    const d = dayNoOf(e);
    if (d >= MAX_DAY) return;
    const R = Core.nextDayGroups(e),
      ne = JSON.parse(JSON.stringify(e));
    ne.id = uid();
    ne.dayNo = d + 1;
    ne.name = /[1-5]日目/.test(e.name) ? e.name.replace(/[1-5]日目/, `${d + 1}日目`) : `${e.name} ${d + 1}日目`;
    ne.leagues = R.groups.map((ids) => ({ id: uid(), ids }));
    ne.results = {};
    // 大会運営: 同じ大会の新しい実施種目「○○ 2日目」。団体戦のオーダー・会場・コート・終わった時刻は持ち越さない
    if (e.taikai) {
      const c = e.cat || "";
      ne.cat = /[1-5]日目/.test(c) ? c.replace(/[1-5]日目/, `${d + 1}日目`) : `${c} ${d + 1}日目`.trim();
      ne.catOrder = (Number(e.catOrder) || 0) + 0.1;
      ["tie", "ct", "fin", "lgVenue", "venue", "bracket", "fromLeague", "calls", "refCode"].forEach((k) => delete ne[k]);
    }
    ne.pastPairs = R.played;
    delete ne.updatedAt;
    ne.createdAt = Date.now();
    if (!App.addEventObj(ne, "leagues")) return;
    toast(R.repeat ? `${d + 1}日目を作りました。どうしても${R.repeat}組は前の日と同じ相手になります(リーグ分けで直せます)` : `${d + 1}日目を作りました(前の日と同じ相手はいません)`);
  };
  function overviewHTML(e) {
    if (!e.leagues.length) return `<section class="card empty"><h2>まだリーグがありません</h2></section>`;
    return `${nextDayHTML(e)}${finalsHTML(e)}${App.tkLeaguePrintBtn && App.tkLeaguePrintBtn(e) ? `<div class="row" style="margin:0 0 12px">${App.tkLeaguePrintBtn(e)}</div>` : ""}<div class="overview">${e.leagues
      .map((l, li) => {
        const s = Core.standings(e, l);
        return `<section class="card ${lgClass(li)}"><div class="league-title"><span class="league-letter">${letter(li)}</span><div><h3>${letter(li)}リーグ ${App.tkVenueChip ? App.tkVenueChip(e, l) : ""}</h3><span class="faint">${s.finished}/${s.total}試合</span></div></div>
    <table class="mini"><tbody>${s.sorted.map((r) => `<tr><td class="rank">${s.finished ? r.rank : "—"}</td><td>${nameRb(r.p)}<span class="pschool">${esc(r.p.school)}</span></td><td class="stat">${r.w}勝${r.l}敗</td></tr>`).join("")}</tbody></table>${s.lots ? `<p class="tie-note">同じ順位は抽選で決めます。</p>` : ""}</section>`;
      })
      .join("")}</div>`;
  }
  /* ---------- トーナメント ---------- */
  function bracketSVG(e, st, colW = 58) {
    const em = entryMap(e),
      { N, K, rounds, slots } = st,
      rowH = 30,
      gap = 150,
      top = 62,
      nameW = isDbl(e) ? 260 : 210,
      half = N / 2,
      leafY = {};
    let maxRows = 0;
    [0, 1].forEach((h) => {
      let y = top;
      for (let s = h * half; s < (h + 1) * half; s++)
        if (slots[s]) {
          leafY[s] = y;
          y += rowH;
        }
      maxRows = Math.max(maxRows, (y - top) / rowH);
    });
    const W = 2 * (nameW + (K - 1) * colW) + gap,
      cx = W / 2,
      X = (h, r) => (h === 0 ? nameW + r * colW : W - (nameW + r * colW)),
      yOf = {};
    rounds.forEach((nodes, ri) =>
      nodes.forEach((n) => {
        const ys =
          ri === 0
            ? [leafY[2 * n.i], leafY[2 * n.i + 1]]
            : [yOf[rounds[ri - 1][2 * n.i].mid], yOf[rounds[ri - 1][2 * n.i + 1].mid]];
        const ok = ys.filter((v) => v != null);
        n.childY = ys;
        yOf[n.mid] = ok.length === 2 ? (ok[0] + ok[1]) / 2 : ok.length ? ok[0] : null;
      })
    );
    const bottom = top + maxRows * rowH,
      thirdY = bottom + 46,
      ex = st.extra || [],
      exY = (st.third ? thirdY + 40 : bottom + 14) + 34,
      H = ex.length ? exY + ex.length * 58 : st.third ? thirdY + 40 : bottom + 14;
    let out = "",
      fg = ""; // 試合の番号と点数は線より上に描く(線が文字に重ならないように)
    const box = (n, x, y) =>
      `<g class="bnode ${n.o && n.o.winner ? "done" : ""} ${ui.bmatch === n.mid ? "sel" : ""}" data-action="bpick" data-mid="${n.mid}" role="button" aria-label="第${n.num}試合"><rect class="bhit" x="${x - 24}" y="${y - 20}" width="48" height="40" fill="transparent" stroke="none"/><rect class="bbg" x="${x - 14}" y="${y - 10}" width="28" height="20" rx="7"/><rect x="${x - 14}" y="${y - 10}" width="28" height="20" rx="7"/><text x="${x}" y="${y + 4}">${n.num}</text></g>`;
    // 点数: 1ゲームずつ(15-11 / 7-15 / 15-11)を線の上に縦に積む。上の人の点が先。one のときは1行に並べる(決勝・3位決定戦など)
    const scoreLabel = (n, x, y, one) => {
      const ts = gameTexts(e, n.o, n.g);
      if (!ts.length) return "";
      if (one || ts.length === 1) return `<text class="bsc" x="${x}" y="${one ? y : y - 6}">${esc(ts.join(" "))}</text>`;
      const lh = 11;
      return `<text class="bsc bsc-g" x="${x}" y="${y - 6 - (ts.length - 1) * lh}">${ts.map((t, i) => `<tspan x="${x}"${i ? ` dy="${lh}"` : ""}>${esc(t)}</tspan>`).join("")}</text>`;
    };
    // 線を青くする: その試合に勝った側。不戦勝(相手のいない枠)の線は、勝ち上がった先の試合に勝っていれば青くする(線が途中で切れないように)
    const hl = (n, c) => {
      if (!c || c === "?") return false;
      if (n.real) return !!(n.o && n.o.winner && n.o.winner === c);
      for (let r = n.r; r < K; r++) {
        const up = rounds[r] && rounds[r][n.i >> (r - n.r + 1)];
        if (!up) return false;
        if (up.real) return !!(up.o && up.o.winner && up.o.winner === c);
      }
      return false;
    };
    slots.forEach((id, s) => {
      if (!id) return;
      const h = s < half ? 0 : 1,
        x = h === 0 ? nameW - 8 : W - nameW + 8,
        sd = e.bracket.seeds && e.bracket.seeds[id],
        mark = sd ? `<tspan class="bseed">[${sd}]</tspan> ` : "",
        hx = h === 0 ? 0 : W - nameW + 4;
      // 大会運営: 名前を押すと、その人(ペア・チーム)の試合と勝ち負け
      const tap = e.taikai ? ` data-action="tk-player" data-id="${esc(id)}" data-eid="${esc(e.id)}"` : "";
      out += `<g class="bslot" data-drag="slot" data-drag-id="${s}" data-drop="slot" data-drop-id="${s}" data-drag-label="${esc(nameFlat(em[id]))}" data-nm="${esc(em[id].name)}"${tap}><rect class="bhit" x="${hx}" y="${leafY[s] - rowH / 2 + 1}" width="${nameW - 4}" height="${rowH - 2}" rx="8"/><text class="bt${st.champion === id ? " champ" : ""}" data-sch="${esc(em[id].school || "")}" x="${x}" y="${leafY[s] + 4}" text-anchor="${h === 0 ? "end" : "start"}">${mark}${esc(nameFlat(em[id]))}<tspan class="bs">${em[id].school && em[id].school !== em[id].name ? " " + esc(em[id].school) : ""}</tspan></text></g>`;
      const kn = em[id].names ? (em[id].kanas || []).filter(Boolean).join("・") : em[id].kana;
      if (kn) out += `<text class="bkana" x="${x}" y="${leafY[s] - 9}" text-anchor="${h === 0 ? "end" : "start"}">${esc(kn)}</text>`;
    });
    for (let ri = 0; ri < K - 1; ri++) {
      const per = rounds[ri].length;
      rounds[ri].forEach((n) => {
        const y = yOf[n.mid];
        if (y == null) return;
        const h = n.i < per / 2 ? 0 : 1;
        [0, 1].forEach((c) => {
          const cy = n.childY[c];
          if (cy == null) return;
          const co = ri === 0 ? slots[2 * n.i + c] : rounds[ri - 1][2 * n.i + c].out;
          out += `<path class="bl${hl(n, co) ? " hl" : ""}" d="M${X(h, ri)} ${cy}H${X(h, ri + 1)}V${y}"/>`;
        });
        if (n.real) {
          fg += box(n, X(h, ri + 1), y);
          fg += scoreLabel(n, X(h, ri + 1) + (h === 0 ? colW / 2 + 3 : -colW / 2 - 3), y);
        }
      });
    }
    const f = st.final,
      fy = yOf[f.mid];
    [0, 1].forEach((c) => {
      const cy = f.childY[c];
      if (cy == null) return;
      const co = K === 1 ? slots[c] : rounds[K - 2][c].out;
      out += `<path class="bl${hl(f, co) ? " hl" : ""}" d="M${X(c, K - 1)} ${cy}H${cx}V${fy}"/>`;
    });
    if (f.real) {
      fg += box(f, cx, fy);
      out += `<text class="blabel" x="${cx}" y="22">決勝</text>`;
      if (st.champion && st.champion !== "?")
        out += `<text class="bchamp" x="${cx}" y="40">優勝 ${esc(nameFlat(em[st.champion]))}</text>`;
      fg += scoreLabel(f, cx, fy + 24, true);
    }
    const t = st.third;
    if (t) {
      const nm = (id) => (id && id !== "?" ? esc(nameFlat(em[id])) : "(準決勝の敗者)");
      out += `<text class="blabel" x="${cx}" y="${thirdY - 20}">3位決定戦</text><text class="bt" x="${cx - 70}" y="${thirdY + 4}" text-anchor="end">${nm(t.a)}</text><text class="bt" x="${cx + 70}" y="${thirdY + 4}" text-anchor="start">${nm(t.b)}</text><path class="bl${hl(t, t.a) ? " hl" : ""}" d="M${cx - 64} ${thirdY}H${cx}"/><path class="bl${hl(t, t.b) ? " hl" : ""}" d="M${cx + 64} ${thirdY}H${cx}"/>${box(t, cx, thirdY)}`;
      fg += scoreLabel(t, cx, thirdY + 26, true);
    }
    // 5〜8位決定戦
    ex.forEach((x, k) => {
      const y = exY + k * 58,
        who = (c) => (c && c.num ? `(第${c.num}試合の${x.src === "winner" ? "勝者" : "敗者"})` : "(未定)"),
        nm = (id, c) => (id && id !== "?" && em[id] ? esc(nameFlat(em[id])) : who(c));
      out += `<text class="blabel" x="${cx}" y="${y - 18}">${x.label}</text><text class="bt" x="${cx - 70}" y="${y + 4}" text-anchor="end">${nm(x.a, x.L)}</text><text class="bt" x="${cx + 70}" y="${y + 4}" text-anchor="start">${nm(x.b, x.R)}</text><path class="bl${hl(x, x.a) ? " hl" : ""}" d="M${cx - 64} ${y}H${cx}"/><path class="bl${hl(x, x.b) ? " hl" : ""}" d="M${cx + 64} ${y}H${cx}"/>${box(x, cx, y)}`;
      fg += scoreLabel(x, cx, y + 26, true);
    });
    // 画面の幅いっぱいに広げる(小さい画面では元の大きさで横にスクロール。広げすぎないよう1.7倍まで)
    return `<svg class="bracket-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="width:max(100%, ${W}px);max-width:${Math.round(W * 1.7)}px;height:auto" role="img" aria-label="トーナメント表">${out}${fg}</svg>`;
  }
  /* 組み方の優先順位(上ほど優先)。↑↓で並べかえる。変えたら「表を作り直す」で反映 */
  function drawPriHTML(e) {
    const pri = Core.drawPriOf(e).filter((k) => k !== "pair" || (e.taikai && !isDbl(e) && e.type !== "team"));
    return `<details class="seedbox drawpri" ${ui.priOpen ? "open" : ""}><summary>組み方の優先順位(上ほど優先)</summary><p class="faint" style="margin:.4rem 0">両方は守れないときに、上のものを先に守ります。シードの位置は協会の規程どおりで、ここでは動きません。変えたら「表を作り直す」を押してください。</p><ol class="pri-list">${pri
      .map((k, i) => `<li><span class="pri-n">${i + 1}</span><span class="pri-t">${Core.DRAW_LABEL[k]}</span><button class="btn btn-ghost btn-sm" data-action="pri-mv" data-k="${k}" data-d="-1" ${i === 0 ? "disabled" : ""} aria-label="上へ">↑</button><button class="btn btn-ghost btn-sm" data-action="pri-mv" data-k="${k}" data-d="1" ${i === pri.length - 1 ? "disabled" : ""} aria-label="下へ">↓</button></li>`)
      .join("")}</ol></details>`;
  }
  A["pri-mv"] = (b) => {
    const e = ev(),
      all = Core.drawPriOf(e),
      showPair = e.taikai && !isDbl(e) && e.type !== "team",
      a = all.filter((k) => k !== "pair" || showPair),
      i = a.indexOf(b.dataset.k),
      j = i + Number(b.dataset.d);
    if (i < 0 || j < 0 || j >= a.length) return;
    [a[i], a[j]] = [a[j], a[i]];
    e.drawPri = [...a, ...all.filter((k) => !a.includes(k))];
    ui.priOpen = true;
    commit();
    render();
  };
  document.addEventListener(
    "toggle",
    (evt) => {
      if (evt.target && evt.target.classList && evt.target.classList.contains("drawpri")) ui.priOpen = evt.target.open;
    },
    true
  );
  /* トーナメントを作る。大会運営のシングルスなら、同じ大会のダブルスでペアを組む2人を反対の山に分ける */
  function partnersFor(e) {
    if (!e.taikai || isDbl(e)) return {};
    const key = (p) => `${(p.name || "").replace(/\s+/g, "")}|${(p.school || "").replace(/\s+/g, "")}`;
    const mine = {};
    e.players.forEach((p) => (mine[key(p)] = p.id));
    const out = {};
    Object.values(App.events())
      .filter((x) => x !== e && x.taikai && x.taikai.id === e.taikai.id && x.type === "doubles")
      .forEach((x) => {
        const pm = {};
        x.players.forEach((p) => (pm[p.id] = p));
        (x.pairs || []).forEach((pr) => {
          const a = pm[pr.a] && mine[key(pm[pr.a])],
            b = pm[pr.b] && mine[key(pm[pr.b])];
          if (a && b) {
            out[a] = b;
            out[b] = a;
          }
        });
      });
    return out;
  }
  function makeBracket(e) {
    e.partnerOf = partnersFor(e);
    try {
      Core.buildBracket(e);
    } finally {
      delete e.partnerOf;
    }
  }
  App.makeBracket = makeBracket;
  function printSheetSVG(e, st) {
    const em = entryMap(e),
      { N, K, rounds, slots } = st,
      dbl = isDbl(e),
      W = 720,
      H = 1018,
      cx = W / 2,
      half = N / 2,
      top = 92,
      bottom = H - (st.third ? 110 : 30) - ((st.extra || []).length ? 88 : 0);
    const rowsOf = (h) => slots.slice(h * half, (h + 1) * half).filter(Boolean).length,
      maxRows = Math.max(rowsOf(0), rowsOf(1), 1),
      rowH = Math.min(100, (bottom - top) / maxRows),
      lines = dbl ? 3 : 2,
      fs = Math.min(15, rowH / (lines * 1.25));
    const boxW = dbl ? 150 : 136,
      nameX = 22,
      lx = nameX + boxW + 26,
      colW = K >= 2 ? (cx - 18 - lx) / (K - 1) : 0,
      X = (h, r) => (h === 0 ? lx + r * colW : W - (lx + r * colW));
    const spread = (s, x, y, size, weight) => {
      const len = [...s].length,
        fit =
          len > 1 ? ` textLength="${boxW}" lengthAdjust="${len * size <= boxW ? "spacing" : "spacingAndGlyphs"}"` : "",
        ax = len > 1 ? x : x + boxW / 2;
      return `<text x="${ax}" y="${y}" font-size="${size}" font-weight="${weight}"${len > 1 ? "" : ` text-anchor="middle"`}${fit}>${esc(s)}</text>`;
    };
    const leafY = {};
    let out = "",
      no = 1;
    [0, 1].forEach((h) => {
      let k = 0;
      for (let s = h * half; s < (h + 1) * half; s++) {
        const p = slots[s] && em[slots[s]];
        if (!p) continue;
        const y = top + rowH * (k++ + 0.5);
        leafY[s] = y;
        // 名前(ふりがなは名前の上に小さく)。学校のあとに学年(印刷・PDFのときだけ出す決まり)
        const nm = dbl ? [p.names[0], p.names[1]] : [p.name || ""],
          kn = dbl ? p.kanas || [] : [p.kana || ""],
          gr = (dbl ? p.grades || [] : [p.grade]).map((g) => Core.gradeLabel(g)).filter(Boolean),
          grTxt = [...new Set(gr)].join("・"),
          tail = p.school || grTxt ? `(${[p.school, grTxt].filter(Boolean).join("・")})` : "";
        const texts = nm.map((t, i) => ({ t, k: kn[i] || "" }));
        if (tail) texts.push({ t: tail, sch: true });
        const tx = h === 0 ? nameX : W - nameX - boxW;
        texts.forEach((o, i) => {
          const ty = y + (i - (texts.length - 1) / 2) * fs * 1.2 + fs * 0.36;
          out += spread(o.t, tx, ty, o.sch ? fs * 0.92 : fs, o.sch ? 400 : 700);
          if (o.k) out += `<text x="${tx + boxW / 2}" y="${ty - fs * 0.82}" font-size="${fs * 0.55}" fill="#444" text-anchor="middle">${esc(o.k)}</text>`;
        });
        out += `<text x="${h === 0 ? lx - 6 : W - lx + 6}" y="${y + fs * 0.32}" font-size="${fs * 0.85}" text-anchor="${h === 0 ? "end" : "start"}">${no++}</text>`;
        // シード(第何シードか)を名前の外側に
        const sd = e.bracket && e.bracket.seeds && e.bracket.seeds[slots[s]];
        if (sd) out += `<text x="${h === 0 ? nameX - 4 : W - nameX + 4}" y="${y + fs * 0.32}" font-size="${fs * 0.7}" font-weight="700" text-anchor="${h === 0 ? "end" : "start"}">[${sd}]</text>`;
      }
    });
    const yOf = {};
    rounds.forEach((nodes, ri) =>
      nodes.forEach((n) => {
        const ys =
          ri === 0
            ? [leafY[2 * n.i], leafY[2 * n.i + 1]]
            : [yOf[rounds[ri - 1][2 * n.i].mid], yOf[rounds[ri - 1][2 * n.i + 1].mid]];
        const ok = ys.filter((v) => v != null);
        n.childY = ys;
        yOf[n.mid] = ok.length === 2 ? (ok[0] + ok[1]) / 2 : ok.length ? ok[0] : null;
      })
    );
    const numFs = Math.max(8, Math.min(11, fs * 0.75));
    // 結果が入っている試合は、勝ち上がった線を赤く太く、点数も書く(空のトーナメント表のままにしない)
    const WIN = ` stroke="#d11" stroke-width="3"`;
    const won = (n, child) => !!(n.o && n.o.winner && child && child.out === n.o.winner);
    // 点数: 1ゲームずつ(15-11 / 15-9)。上(左の表なら上の人)の点が先。団体戦は勝った試合の数(3-0)
    const scoresOf = (n) => gameTexts(e, n.o, n.g);
    const scoreOf = (n) => scoresOf(n).join(" ");
    // 線の内側(試合の番号の下)に、1ゲームずつ縦に積んで書く
    const stack = (n, x, y, anchor) => {
      const ts = scoresOf(n);
      if (!ts.length) return "";
      const fsz = numFs * 0.8,
        lh = fsz * 1.08;
      return `<text x="${x}" y="${y}" font-size="${fsz}" fill="#d11" text-anchor="${anchor}">${ts.map((t, i) => `<tspan x="${x}"${i ? ` dy="${lh}"` : ""}>${esc(t)}</tspan>`).join("")}</text>`;
    };
    for (let ri = 0; ri < K - 1; ri++) {
      const per = rounds[ri].length;
      rounds[ri].forEach((n) => {
        const y = yOf[n.mid];
        if (y == null) return;
        const h = n.i < per / 2 ? 0 : 1;
        n.childY.forEach((cy, ci) => {
          if (cy != null) out += `<path d="M${X(h, ri)} ${cy}H${X(h, ri + 1)}V${y}"${won(n, ci ? n.R : n.L) ? WIN : ""}/>`;
        });
        if (n.real) {
          // 結果が入ったら: 点数を線の内側(2本の線のあいだ)に縦に積み、試合の番号は外側(勝ち上がる線の上)へ
          const ts = scoresOf(n);
          if (ts.length) {
            const lh = numFs * 0.8 * 1.08;
            out += `<text x="${X(h, ri + 1) + (h === 0 ? 3 : -3)}" y="${y - 3}" font-size="${numFs * 0.85}" text-anchor="${h === 0 ? "start" : "end"}">${n.num}</text>`;
            out += stack(n, X(h, ri + 1) + (h === 0 ? -3 : 3), y - ((ts.length - 1) * lh) / 2 + numFs * 0.28, h === 0 ? "end" : "start");
          } else out += `<text x="${X(h, ri + 1) + (h === 0 ? -3 : 3)}" y="${y + numFs * 0.35}" font-size="${numFs}" text-anchor="${h === 0 ? "end" : "start"}">${n.num}</text>`;
        }
      });
    }
    const f = st.final,
      [yl, yr] = f.childY,
      fy = yl != null && yr != null ? (yl + yr) / 2 : yl != null ? yl : yr;
    if (yl != null) out += `<path d="M${X(0, K - 1)} ${yl}${yl === fy ? "" : `H${cx - 12}V${fy}`}H${cx}"${won(f, f.L) ? WIN : ""}/>`;
    if (yr != null) out += `<path d="M${X(1, K - 1)} ${yr}${yr === fy ? "" : `H${cx + 12}V${fy}`}H${cx}"${won(f, f.R) ? WIN : ""}/>`;
    if (f.real) {
      out += `<path d="M${cx} ${fy}V${fy - 12}"${f.o && f.o.winner ? WIN : ""}/><text x="${cx}" y="${fy + numFs + 3}" font-size="${numFs}" text-anchor="middle">${f.num}</text>`;
      const sc = scoreOf(f);
      if (sc) out += `<text x="${cx}" y="${fy + numFs * 2.3 + 3}" font-size="${numFs * 0.8}" fill="#d11" text-anchor="middle">${esc(sc)}</text>`;
      // 優勝
      const ch = f.o && f.o.winner && em[f.o.winner];
      if (ch) out += `<text x="${cx}" y="${fy - 20}" font-size="${numFs + 3}" font-weight="700" text-anchor="middle">優勝 ${esc(nameFlat(ch))}</text>`;
    }
    const t = st.third;
    if (t) {
      const ty = Math.min(H - 62 - ((st.extra || []).length ? 88 : 0), top + maxRows * rowH + 70);
      out += `<text x="${cx}" y="${ty - 22}" font-size="${numFs + 1}" text-anchor="middle">3位決定戦</text><path d="M${cx - 28} ${ty + 26}V${ty}H${cx + 28}V${ty + 26}M${cx} ${ty}V${ty - 10}"/><text x="${cx}" y="${ty + numFs + 3}" font-size="${numFs}" text-anchor="middle">${t.num}</text>`;
      // 3位決定戦: 2人の名前と結果も書く
      const ta = t.a && em[t.a], tb = t.b && em[t.b];
      if (ta) out += `<text x="${cx - 34}" y="${ty + 40}" font-size="${numFs}" text-anchor="end"${t.o && t.o.winner === t.a ? ' font-weight="700" fill="#d11"' : ""}>${esc(nameFlat(ta))}</text>`;
      if (tb) out += `<text x="${cx + 34}" y="${ty + 40}" font-size="${numFs}" text-anchor="start"${t.o && t.o.winner === t.b ? ' font-weight="700" fill="#d11"' : ""}>${esc(nameFlat(tb))}</text>`;
      const sc = scoreOf(t);
      if (sc) out += `<text x="${cx}" y="${ty + 54}" font-size="${numFs * 0.8}" fill="#d11" text-anchor="middle">${esc(sc)}</text>`;
    }
    // 5〜8位決定戦: いちばん下に1行ずつ
    (st.extra || []).forEach((x, k) => {
      const y = H - 84 + k * 18,
        nm = (id) => (id && id !== "?" && em[id] ? nameFlat(em[id]) : "(未定)"),
        sc = scoreOf(x),
        wa = x.o && x.o.winner === x.a,
        wb = x.o && x.o.winner === x.b;
      out += `<text x="40" y="${y}" font-size="${numFs}">第${x.num}試合 ${x.label}</text><text x="${cx - 20}" y="${y}" font-size="${numFs}" text-anchor="end"${wa ? ' font-weight="700" fill="#d11"' : ""}>${esc(nm(x.a))}</text><text x="${cx}" y="${y}" font-size="${numFs * 0.85}" text-anchor="middle" fill="#d11">${esc(sc || "−")}</text><text x="${cx + 20}" y="${y}" font-size="${numFs}"${wb ? ' font-weight="700" fill="#d11"' : ""}>${esc(nm(x.b))}</text>`;
    });
    const sub = `トーナメント・${e.type === "team" ? "団体戦" : dbl ? "ダブルス" : "シングルス"}(${App.countText(e, Object.keys(leafY).length)})　${e.date || ""}`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="'Hiragino Kaku Gothic ProN','Yu Gothic','Meiryo',sans-serif" fill="#000"><text x="${cx}" y="38" font-size="22" font-weight="700" text-anchor="middle">${esc(e.name)}</text><text x="${cx}" y="62" font-size="12" text-anchor="middle">${esc(sub)}</text><g fill="none" stroke="#000" stroke-width="1.3">${out.match(/<path[^>]*>/g)?.join("") || ""}</g>${out.replace(/<path[^>]*>/g, "")}</svg>`;
  }
  App.printSheetSVG = printSheetSVG;
  function sideName(e, n, side) {
    const em = entryMap(e),
      id = side === 0 ? n.a : n.b;
    if (id && id !== "?" && em[id]) return { text: nameFlat(em[id]), id };
    const c = side === 0 ? n.L : n.R;
    if (n.isThird || (n.isExtra && n.src === "loser")) return { text: c && c.num ? `第${c.num}試合の敗者` : "未定" };
    if (n.isExtra) return { text: c && c.num ? `第${c.num}試合の勝者` : "未定" };
    let cc = c;
    while (cc && !cc.real && cc.L) cc = cc.L.cnt ? cc.L : cc.R;
    return { text: cc && cc.num ? `第${cc.num}試合の勝者` : "未定" };
  }
  /* 表を作ったあとに足した人(Web申込・名簿の一括入力など)。表に入っていない人と、入れられる空き(不戦勝)の枠 */
  function lateOf(e) {
    const B = e.bracket;
    if (!B) return { miss: [], free: [] };
    const inB = new Set(B.slots.filter(Boolean));
    const miss = entries(e).filter((x) => !inB.has(x.id));
    const N = B.slots.length,
      K = Math.log2(N),
      em = entryMap(e);
    // 1回戦が不戦勝の枠で、勝ち上がった人がまだ次の試合をしていない(結果も試合中もない)ところだけ
    const free = [];
    B.slots.forEach((id, i) => {
      if (id && em[id]) return;
      const mate = B.slots[i ^ 1];
      if (!mate || !em[mate]) return;
      for (let r = 2; r <= K; r++) {
        const mid = `r${r}-${i >> r}`,
          res = B.results[mid];
        if (res && (res.g || res.wo || res.win)) return;
        if (e.lv && e.lv["b:" + mid] === true) return;
      }
      free.push({ i, mate, seeded: !!(B.seeds && B.seeds[mate]) });
    });
    return { miss, free };
  }
  App.tkLateOf = lateOf;
  function lateHTML(e) {
    const { miss, free } = lateOf(e);
    if (!miss.length) return "";
    const names = miss.slice(0, 6).map((x) => esc(nameFlat(x))).join("、") + (miss.length > 6 ? ` ほか${miss.length - 6}` : "");
    return `<div class="confirm late-in"><b>トーナメント表に入っていない${isDbl(e) ? "組" : e.type === "team" ? "チーム" : "人"}が ${miss.length}${isDbl(e) ? "組" : e.type === "team" ? "チーム" : "人"}います: ${names}</b><span class="faint">表を作ったあとに足したためです。${free.length ? `空いている枠(不戦勝の相手)に入れられます(あと${free.length}つ)。` : "空いている枠がないので、入れるには表を作り直してください(入れた結果は消えます)。"}</span>${
      free.length ? `<div class="row">${miss.slice(0, Math.min(miss.length, free.length, 8)).map((x) => `<button class="btn btn-secondary btn-sm" data-action="late-in" data-id="${esc(x.id)}">${esc(nameFlat(x))} を空き枠に入れる</button>`).join("")}</div>` : ""
    }</div>`;
  }
  /* 見るだけのトーナメント表(閲覧用ページ)。押す・動かすための印は外す */
  App.bracketViewSVG = (e, colW) => {
    const st = e && e.bracket && Core.bracketState(e);
    if (!st) return "";
    const keep = ui.bmatch;
    ui.bmatch = null;
    const svg = bracketSVG(e, st, colW);
    ui.bmatch = keep;
    return svg.replace(/ (data-action|data-mid|data-drag|data-drag-id|data-drop|data-drop-id|data-drag-label|role)="[^"]*"/g, "").replace(/<rect class="bhit"[^>]*\/>/g, "");
  };
  /* 印刷用: 画面と同じトーナメント表を紙1枚に。紙の向きは、大きく入るほう(横・縦)。
     列は画面より少し広げて、点数が次の試合の番号に重ならないようにする。名前の外側の空きは、いちばん長い名前に合わせて詰める(足りなければ広げる) */
  App.bracketPrint = (e) => {
    const svg = App.bracketViewSVG(e, 70);
    if (!svg) return null;
    const [, w, h] = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/).map(Number);
    const wide = (s, px) => [...(s || "")].reduce((n, c) => n + (c.charCodeAt(0) < 256 ? 0.62 : 1) * px, 0);
    const em = entryMap(e),
      seeds = e.bracket.seeds || {},
      nameW = isDbl(e) ? 260 : 210;
    const need = Math.max(
      0,
      ...e.bracket.slots.filter((id) => id && em[id]).map((id) => (seeds[id] ? 26 : 0) + wide(nameFlat(em[id]), 13) + (em[id].school && em[id].school !== em[id].name ? 5 + wide(em[id].school, 11) : 0))
    );
    const cut = Math.max(-200, Math.min(nameW * 0.4, nameW - 8 - need - 8)),
      W = w - 2 * cut;
    const land = Math.min(281 / W, 172 / h) >= Math.min(194 / W, 236 / h);
    return {
      land,
      svg: svg.replace(/<svg [^>]*>/, `<svg class="bracket-svg" viewBox="${cut} 0 ${W} ${h}" style="max-width:${Math.round(W * 0.42)}mm" role="img" aria-label="トーナメント表">`),
    };
  };
  function bracketHTML(e) {
    const st = Core.bracketState(e),
      n = entries(e).length,
      unp = isDbl(e) ? Core.unpairedPlayers(e) : [];
    const head = `<section class="card"><div class="card-head"><div><h2>トーナメント表</h2></div></div>
    ${unp.length ? `<div class="confirm"><b>ペアになっていない人が ${unp.length}人います。</b>選手の画面でペアにしてください。</div>` : ""}
    ${st ? lateHTML(e) : ""}
    ${ui.confirm === "rebuild" ? `<div class="confirm"><b>いまの表を作り直します。</b>入れた結果は消えます。<button class="btn btn-primary btn-sm" data-action="build-yes">作り直す</button><button class="btn btn-ghost btn-sm" data-action="cancel">やめる</button></div>` : ""}
    ${
      n >= 2
        ? (() => {
            const K = Math.ceil(Math.log2(n));
            return `<p class="day-load">勝ち進むと1人 最大 ${K}試合。</p>`;
          })()
        : ""
    }
    <div class="row"><button class="btn btn-aurora" data-action="build" ${n < 2 ? "disabled" : ""}>${st ? "表を作り直す" : "表を作る"}</button><label class="check"><input type="checkbox" data-change="t-third" ${e.tThird ? "checked" : ""}>3位決定戦をする</label><label class="check"><input type="checkbox" data-change="t-fifth" ${e.tFifth ? "checked" : ""}>5〜8位決定戦をする</label><label class="check"><input type="checkbox" data-change="spread" ${e.spreadSchools ? "checked" : ""}>同じ学校・地区・県をばらけさせる</label>${st ? `<button class="btn btn-secondary btn-sm" data-action="print-bracket">A4で印刷(結果入り)</button><button class="btn btn-secondary btn-sm" data-action="print-bracket-blank">A4で印刷(結果なし)</button>` : ""}</div>${e.spreadSchools ? drawPriHTML(e) : ""}
    ${seedBoxHTML(e)}</section>`;
    if (!st) return head;
    const matches = Core.bracketMatches(st),
      sel = ui.bmatch ? Core.findNode(st, ui.bmatch) : null;
    const flt = ui.bFilter || "all",
      isReady = (n) => n.a && n.a !== "?" && n.b && n.b !== "?",
      shown = matches.filter((n) => (flt === "todo" ? !(n.o && n.o.winner) : flt === "done" ? n.o && n.o.winner : true)),
      cnt = (f) => matches.filter((n) => (f === "todo" ? !(n.o && n.o.winner) : f === "done" ? n.o && n.o.winner : true)).length;
    return `${head}${bmenuHTML(e, st)}<section class="card"><p class="faint bracket-hint">表は横に動かすと全部見られます。試合の番号を押すと、その試合の審判用紙を出したり、点数を入れたりできます。</p><div class="bracket-wrap">${bracketSVG(e, st)}</div></section>
    <section class="card"><div class="card-head"><div><h2>試合と点数</h2><p class="faint">練習試合と同じように、コート番号・点数を入れるか「勝ち」を押します。棄権は右の欄で。</p></div><button class="btn btn-secondary btn-sm" data-action="print-scoresheets">審判用紙(スコアシート)を印刷</button></div>
      <div class="seg bm-filter">${[["all", "全部"], ["todo", "まだ"], ["done", "終わった"]].map(([k, l]) => `<button class="${flt === k ? "on" : ""}" data-action="bfilter" data-f="${k}">${l} ${cnt(k)}</button>`).join("")}</div>
      <div class="stack bm-cards">${shown.map((n) => (isReady(n) ? bcardHTML(e, st, n) : bwaitHTML(e, n))).join("") || `<p class="faint">ありません。</p>`}</div></section>${ranksHTML(e, st)}`;
  }
  function seedBoxHTML(e) {
    const list = entries(e)
        .slice()
        .sort((a, b) => b.level - a.level || a.name.localeCompare(b.name, "ja")),
      n = list.length,
      max = Math.min(n, 16),
      cnt = Object.keys(e.seeds).length;
    if (n < 2) return "";
    return `<details class="seedbox" ${ui.seedOpen ? "open" : ""}><summary>シードを決める<span class="seed-max">第1〜第${max}シードまで選べます</span>${cnt ? ` <span class="chip chip-live">${cnt}人指定</span>` : ""}</summary>
    <p class="seed-lead"><b>シードは最大16人(第1〜第16シード)まで決められます。</b>${n < 16 ? `いまは${n}人なので、第${n}シードまでです。` : "名前の右の欄で、第何シードかを選んでください。"}</p>
    <p class="faint" style="margin:.4rem 0">シードの位置は日本バドミントン協会の規程どおりです。第1シードが一番上、第2シードが一番下、第3・第4シードはまん中の2か所(どちらに入るかは抽選)、5〜8・9〜16シードも規程の位置に抽選で入ります。</p>
    <div class="seed-list">${list.map((p) => `<div class="seed-row"><span class="pname">${esc(p.name)}<span class="pschool">${esc(p.school)}<span class="seed-rk">ランク${esc(String(p.level ?? "−"))}</span></span></span><select class="select" data-change="seed" data-id="${p.id}"><option value="">—</option>${Array.from({ length: Math.min(n, 16) }, (_, i) => `<option value="${i + 1}" ${e.seeds[p.id] === i + 1 ? "selected" : ""}>シード${i + 1}</option>`).join("")}</select></div>`).join("")}</div>${cnt ? `<button class="btn btn-ghost btn-sm" data-action="seed-clear">指定を解除</button>` : ""}</details>`;
  }
  function bpanelHTML(e, st, n) {
    const A_ = sideName(e, n, 0),
      B_ = sideName(e, n, 1),
      ready = n.a && n.a !== "?" && n.b && n.b !== "?";
    const res = e.bracket.results[n.mid],
      games = res && res.a === n.a && res.b === n.b ? res.g : [],
      o = n.o || {},
      cur = `data-mid="${n.mid}"`;
    const inputs = ready
      ? Array.from({ length: e.games }, (_, g) => {
          const [x, y] = games[g] || [null, null],
            bad = Core.gameWarn(e, x, y);
          return `<div class="game">${e.games > 1 ? `<span class="game-label">第${g + 1}</span>` : ""}<input class="score ${bad ? "bad" : ""}" id="bs-${n.mid}-${g}-0" inputmode="numeric" maxlength="2" autocomplete="off" data-input="bscore" ${cur} data-g="${g}" data-s="0" value="${x ?? ""}" ${o.wo ? "disabled" : ""} aria-label="${esc(A_.text)} 第${g + 1}ゲーム"><span>-</span><input class="score ${bad ? "bad" : ""}" id="bs-${n.mid}-${g}-1" inputmode="numeric" maxlength="2" autocomplete="off" data-input="bscore" ${cur} data-g="${g}" data-s="1" value="${y ?? ""}" ${o.wo ? "disabled" : ""} aria-label="${esc(B_.text)} 第${g + 1}ゲーム"></div>`;
        }).join("")
      : `<p class="faint">対戦相手が決まると入力できます。</p>`;
    return `<section class="card"><div class="card-head"><div><h2>第${n.num}試合 <span class="chip">${n.label}</span></h2></div><button class="btn btn-ghost btn-sm" data-action="bclose">閉じる</button></div>
    <div class="match" style="grid-template-columns:minmax(0,1fr) auto minmax(0,1fr)"><div class="m-side a ${o.winner && o.winner === n.a ? "win" : ""}"><span class="pname">${esc(A_.text)}</span>${ready ? qwinBtn(o, n.a, `data-action="bqwin" ${cur}`) : ""}</div><div class="m-scores">${inputs}${ready ? woSelect(n.a, n.b, o.wo, A_.text, B_.text, `data-change="bwo" ${cur}`) : ""}</div><div class="m-side b ${o.winner && o.winner === n.b ? "win" : ""}"><span class="pname">${esc(B_.text)}</span>${ready ? qwinBtn(o, n.b, `data-action="bqwin" ${cur}`) : ""}</div></div></section>`;
  }
  /* トーナメントの1試合(相手が決まっている): 練習試合と同じ形(番号・コート・試合開始・点数・勝ち・棄権) */
  function bcardHTML(e, st, n) {
    const A_ = sideName(e, n, 0),
      B_ = sideName(e, n, 1),
      em = entryMap(e);
    const res = e.bracket.results[n.mid],
      games = res && res.a === n.a && res.b === n.b ? res.g : [],
      o = n.o || {},
      cur = `data-mid="${n.mid}"`,
      k = "b:" + n.mid,
      started = (games || []).some((x) => x && (x[0] != null || x[1] != null)),
      lv = liveOf(e, k, o, started);
    const inputs = Array.from({ length: e.games }, (_, g) => {
      const [x, y] = games[g] || [null, null],
        bad = Core.gameWarn(e, x, y);
      return `<div class="game">${e.games > 1 ? `<span class="game-label">第${g + 1}</span>` : ""}<input class="score ${bad ? "bad" : ""}" id="bs-${n.mid}-${g}-0" inputmode="numeric" maxlength="2" autocomplete="off" data-input="bscore" ${cur} data-g="${g}" data-s="0" value="${x ?? ""}" ${o.wo ? "disabled" : ""} aria-label="${esc(A_.text)} 第${g + 1}ゲーム"><span>-</span><input class="score ${bad ? "bad" : ""}" id="bs-${n.mid}-${g}-1" inputmode="numeric" maxlength="2" autocomplete="off" data-input="bscore" ${cur} data-g="${g}" data-s="1" value="${y ?? ""}" ${o.wo ? "disabled" : ""} aria-label="${esc(B_.text)} 第${g + 1}ゲーム"></div>`;
    }).join("");
    const side = (id, t, cls) => `<div class="m-side ${cls} ${o.winner === id ? "win" : ""}" data-sch="${em[id] ? esc(em[id].school || "") : ""}"><span class="pname">${em[id] ? nameStack(em[id]) : esc(t.text)}</span><span class="pschool">${em[id] ? esc(em[id].school) : ""}</span>${qwinBtn(o, id, `data-action="bqwin" ${cur}`)}</div>`;
    if (e.type === "team" && App.tieHTML)
      return `<div class="lmatch bcard ${o.winner ? "is-done" : lv ? "is-live" : ""} ${ui.bmatch === n.mid ? "is-sel" : ""}" id="bm-${n.mid}">${courtLiveHTML(e, k, o, started, n.num)}<div class="bc-body"><div class="bc-round">${n.label}</div>${App.tieHTML(e, n.a, n.b, n.o || {})}</div></div>`;
    return `<div class="lmatch bcard ${o.winner ? "is-done" : lv ? "is-live" : ""} ${ui.bmatch === n.mid ? "is-sel" : ""}" id="bm-${n.mid}">${courtLiveHTML(e, k, o, started, n.num)}<div class="bc-body"><div class="bc-round">${n.label}</div>${o.winner || !App.busyChipHTML ? "" : App.busyChipHTML(e, n.a, n.b, k)}<div class="match ${o.winner ? "is-done" : ""}">${side(n.a, A_, "a")}<div class="m-scores"><button class="btn btn-secondary btn-sm m-ss" data-action="print-scoresheet" data-k="${esc(k)}">スコアシートを印刷</button>${tallyHTML(e, o, games)}${inputs}${scoreWarnHTML(e, games)}${woSelect(n.a, n.b, o.wo, A_.text, B_.text, `data-change="bwo" ${cur}`)}</div>${side(n.b, B_, "b")}<div class="m-status">${statusChip(e, o, games || [])}</div></div></div></div>`;
  }
  /* トーナメント表の試合を押したとき: その試合の審判用紙 / 点数を入れる */
  function bmenuHTML(e, st) {
    if (!ui.bmenu) return "";
    const n = Core.findNode(st, ui.bmenu);
    if (!n) return "";
    const ready = n.a && n.a !== "?" && n.b && n.b !== "?",
      done = n.o && n.o.winner;
    const A_ = sideName(e, n, 0).text,
      B_ = sideName(e, n, 1).text;
    return `<div class="bmenu-bg" data-action="bmenu-close"></div><div class="bmenu" role="dialog" aria-label="第${n.num}試合"><div class="bmenu-h"><b>第${n.num}試合</b><span class="faint">${n.label}</span><button class="bmenu-x" data-action="bmenu-close" aria-label="閉じる">×</button></div><div class="bmenu-vs"><b>${esc(A_)}</b><span>対</span><b>${esc(B_)}</b></div>${
      ready
        ? `<div class="bmenu-acts"><button class="btn ${done ? "btn-secondary" : "btn-primary"}" data-action="print-scoresheet" data-k="b:${n.mid}">この試合の審判用紙を出す</button><button class="btn btn-secondary" data-action="bmenu-score" data-mid="${n.mid}">${done ? "点数を見る・直す" : "点数を入れる"}</button></div>${done ? `<p class="faint" style="margin:0">この試合は終わっています。</p>` : ""}`
        : `<p class="faint" style="margin:0">まだ相手が決まっていません。前の試合が終わると、審判用紙を出せます。</p>`
    }</div>`;
  }
  /* 相手がまだ決まっていない試合 */
  function bwaitHTML(e, n) {
    return `<div class="bm-row bwait" id="bm-${n.mid}"><span class="bm-num">${n.num}</span><span class="bm-round">${n.label}</span><span class="bm-vs">${esc(sideName(e, n, 0).text)} 対 ${esc(sideName(e, n, 1).text)}</span><span class="faint">相手が決まると入れられます</span></div>`;
  }
  function ranksHTML(e, st) {
    const em = entryMap(e),
      f = st.final,
      champ = st.champion && st.champion !== "?" ? st.champion : null;
    const runner = f.real && f.o && f.o.winner ? (f.o.winner === f.a ? f.b : f.a) : null;
    const thirds = st.third
      ? st.third.o && st.third.o.winner
        ? [st.third.o.winner]
        : []
      : st.K >= 2
        ? st.rounds[st.K - 2].filter((s) => s.real && s.o && s.o.winner).map((s) => (s.o.winner === s.a ? s.b : s.a))
        : [];
    const card = (l, id) =>
      `<div class="rank-card"><span class="faint">${l}</span><b>${id && em[id] ? nameRb(em[id]) : "—"}</b><span class="pschool">${id && em[id] ? esc(em[id].school) : ""}</span></div>`;
    const pl = st.place || {},
      more = (st.extra || []).length ? [5, 6, 7, 8].map((k) => card(`${k}位`, pl[k] || null)).join("") : "";
    return `<section class="card"><h2 style="margin-bottom:12px">順位</h2><div class="ranks">${card("優勝", champ)}${card("準優勝", runner)}${(thirds.length ? thirds : [null]).map((id) => card("3位", id)).join("")}${more}</div></section>`;
  }
  App.views.leagues = leaguesHTML;
  App.views.matches = matchesHTML;
  App.views.overview = overviewHTML;
  App.views.bracket = bracketHTML;

  /* ---------- 操作 ---------- */
  function scoreCommit(e, t, set, getGames, key) {
    const cap = Core.scoreCap(e);
    let v = t.value.replace(/[０-９]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0xfee0)).replace(/\D/g, "");
    let n = v === "" ? null : parseInt(v, 10);
    if (n != null && n > cap) {
      n = null;
      toast(`${e.points}点のゲームは ${cap} 点までです`);
    }
    set(n);
    commit();
    render();
    if (n == null) return;
    const done = String(n).length >= 2 || n === 0 || n * 10 > cap,
      g = Number(t.dataset.g),
      s = Number(t.dataset.s);
    if (!done) return;
    const games = getGames();
    const x = games[g] || [null, null];
    const win = key.startsWith("ps-")
      ? Core.pOutcome(e, { g: games, win: null }).winner
      : key.startsWith("ts-")
        ? Core.outcomeOf({ games: e.subGames === 1 ? 1 : 3, points: e.points, noDeuce: e.noDeuce }, games, "a", "b", null, null).winner
        : Core.outcomeOf(e, games, "a", "b", null, null).winner;
    let next = s === 0 ? `${key}-${g}-1` : win ? null : g + 1 < e.games ? `${key}-${g + 1}-0` : null;
    if (s === 1 && x[0] == null) next = `${key}-${g}-0`;
    if (next) {
      const el = document.getElementById(next);
      if (el && !el.disabled) {
        el.focus({ preventScroll: true });
        el.select();
      }
    }
  }
  App.scoreCommit = scoreCommit;
  Object.assign(A, {
    gsize: (b) => {
      const e = ev();
      e.groupSize = clamp(Number(b.dataset.k), 3, 8);
      commit();
      render();
    },
    auto: () => {
      const e = ev();
      if (e.leagues.length) {
        ui.confirm = "reassign";
        render();
      } else {
        Core.autoAssign(e);
        commit();
        render();
        toast(`${e.leagues.length}つのリーグに分けました`);
      }
    },
    "auto-yes": () => {
      const e = ev();
      ui.confirm = null;
      Core.autoAssign(e);
      commit();
      render();
      toast(`${e.leagues.length}つのリーグに分け直しました`);
    },
    "pick-league": (b) => {
      ui.league = Number(b.dataset.i);
      render();
    },
    qwin: (b) => {
      const e = ev(),
        a = b.dataset.a,
        c = b.dataset.b,
        w = b.dataset.w,
        cur = Core.winOf(e, a, c),
        o = Core.outcome(e, a, c);
      Core.setWin(e, a, c, cur === w || (o.winner === w && !o.quick) ? null : w);
      commit();
      render();
    },
    // 表の試合番号を押すと、その試合の審判用紙(PDF)をすぐ出す。相手が決まっていないときだけ小さな画面で知らせる
    bpick: (b) => {
      const e = App.ev(),
        n = e && Core.findNode(Core.bracketState(e), b.dataset.mid),
        ready = n && n.a && n.a !== "?" && n.b && n.b !== "?";
      ui.bmatch = b.dataset.mid;
      if (ready && App.A["print-scoresheet"]) {
        ui.bmenu = null;
        App.A["print-scoresheet"]({ dataset: { k: "b:" + b.dataset.mid } });
        return;
      }
      ui.bmenu = b.dataset.mid;
      render();
    },
    "bmenu-close": () => {
      ui.bmenu = null;
      render();
    },
    "bmenu-score": (b) => {
      ui.bmenu = null;
      ui.bmatch = b.dataset.mid;
      ui.bFilter = "all";
      render();
      const c = document.getElementById("bm-" + b.dataset.mid);
      if (c) {
        c.scrollIntoView({ block: "center", behavior: "smooth" });
        const f = c.querySelector("input.score:not([disabled])");
        if (f && !matchMedia("(pointer: coarse)").matches) f.focus({ preventScroll: true });
      }
    },
    bfilter: (b) => {
      ui.bFilter = b.dataset.f;
      render();
    },
    llive: (b) => {
      const e = ev(),
        k = b.dataset.k;
      e.lv = e.lv || {};
      // かけもち・休み中の帯は、始める前のカードから読む(始めたあとは「休み中」の帯を出さないため)
      const el0 = document.querySelector(`[data-k="${CSS.escape(k)}"]`),
        card0 = el0 && el0.closest(".lmatch"),
        chipTx = [...((card0 && card0.querySelectorAll(".busy-chip")) || [])].map((x) => x.textContent).join(" / ");
      e.lv[k] = b.dataset.on === "1" ? false : true;
      commit();
      render();
      // かけもち: 別の実施種目で試合中の人がいたら知らせる
      if (e.lv[k]) {
        const chip = chipTx ? { textContent: chipTx } : null;
        const clash = App.tkCourtClash ? App.tkCourtClash(e, k) : "";
        if (clash) toast(`${Core.courtLabel((e.ct || {})[k])}は、${clash}がまだ試合中です。コート番号を確かめてください`, 7000);
        else if (chip) toast(chip.textContent + "。この試合は待たせたほうがいいかもしれません", 6000);
      }
    },
    bclose: () => {
      ui.bmatch = null;
      render();
    },
    bqwin: (b) => {
      const e = ev(),
        st = Core.bracketState(e),
        n = Core.findNode(st, b.dataset.mid);
      if (!n) return;
      const w = b.dataset.w,
        r = e.bracket.results[n.mid];
      Core.setBWin(e, n, r && r.win === w ? null : w);
      commit();
      render();
    },
    build: () => {
      const e = ev();
      if (e.bracket) {
        ui.confirm = "rebuild";
        render();
      } else {
        makeBracket(e);
        ui.bmatch = null;
        commit();
        render();
      }
    },
    "late-in": (b) => {
      const e = ev();
      if (!e || !e.bracket) return;
      const { miss, free } = lateOf(e),
        x = miss.find((m) => m.id === b.dataset.id);
      if (!x || !free.length) return toast("入れられる空き枠がありません");
      // シードでない人の空き枠を先に。同じ学校とは当てない方を選ぶ
      const em = entryMap(e),
        sc = (id) => (em[id] && em[id].school) || "";
      const pick = free.slice().sort((p, q) => (p.seeded - q.seeded) || ((sc(p.mate) === x.school && x.school ? 1 : 0) - (sc(q.mate) === x.school && x.school ? 1 : 0)) || q.i - p.i)[0];
      e.bracket.slots[pick.i] = x.id;
      commit();
      render();
      toast(`${nameFlat(x)} を表に入れました(1回戦の相手: ${nameFlat(em[pick.mate])})。試合の番号が変わることがあるので、印刷した表は刷り直してください`, 6000);
    },
    "build-yes": () => {
      const e = ev();
      ui.confirm = null;
      makeBracket(e);
      ui.bmatch = null;
      commit();
      render();
      toast("表を作り直しました");
    },
    "seed-clear": () => {
      const e = ev();
      e.seeds = {};
      commit();
      render();
      toast("シードの指定を解除しました");
    },
    "print-bracket": () => {
      App.printBlank = false;
      App.doPrint();
    },
    "print-bracket-blank": () => {
      App.printBlank = true;
      App.doPrint();
    },
  });
  Object.assign(Ch, {
    "wo-rule": (t) => {
      const e = ev();
      e.woRule = t.value === "delete" ? "delete" : "keep";
      commit();
      render();
    },
    split: (t) => {
      const e = ev();
      e.splitMethod = t.value === "balanced" ? "balanced" : "level";
      commit();
      render();
    },
    spread: (t) => {
      const e = ev();
      e.spreadSchools = t.checked;
      commit();
      render();
    },
    "t-fifth": (t) => {
      const e = ev();
      e.tFifth = t.checked;
      commit();
      render();
    },
    "t-third": (t) => {
      const e = ev();
      e.tThird = t.checked;
      commit();
      render();
    },
    move: (t) => {
      const e = ev();
      Core.moveToLeague(e, t.dataset.id, Number(t.value));
      commit();
      render();
    },
    wo: (t) => {
      const e = ev();
      Core.setWo(e, t.dataset.a, t.dataset.b, t.value || null);
      commit();
      render();
    },
    bwo: (t) => {
      const e = ev(),
        n = Core.findNode(Core.bracketState(e), t.dataset.mid);
      if (n) {
        Core.setBWo(e, n, t.value || null);
        commit();
        render();
      }
    },
    seed: (t) => {
      const e = ev(),
        id = t.dataset.id,
        v = parseInt(t.value, 10);
      Object.keys(e.seeds).forEach((k) => {
        if (k === id || e.seeds[k] === v) delete e.seeds[k];
      });
      if (v) e.seeds[id] = v;
      commit();
      render();
    },
  });
  const setLCourt = (t) => {
    const e = ev(),
      k = t.dataset.k,
      v = Core.courtName(t.value);
    e.ct = e.ct || {};
    if (v) e.ct[k] = v;
    else delete e.ct[k];
    commit();
  };
  Ch.lcourt = (t) => setLCourt(t);
  const prevIn = App.input;
  App.input = (t) => {
    if (prevIn(t)) return true;
    const e = ev();
    if (t.dataset.input === "lcourt") {
      setLCourt(t);
      return true;
    }
    if (t.dataset.input === "score") {
      const a = t.dataset.a,
        b = t.dataset.b,
        g = Number(t.dataset.g),
        s = Number(t.dataset.s);
      scoreCommit(
        e,
        t,
        (n) => Core.setScore(e, a, b, g, s, n),
        () => Core.gamesOf(e, a, b),
        `sc-${keyOf(a, b)}`
      );
      return true;
    }
    if (t.dataset.input === "bscore") {
      const n0 = Core.findNode(Core.bracketState(e), t.dataset.mid),
        g = Number(t.dataset.g),
        s = Number(t.dataset.s);
      if (!n0) return true;
      scoreCommit(
        e,
        t,
        (n) => Core.setBScore(e, n0, g, s, n),
        () => {
          const r = e.bracket.results[n0.mid];
          return r ? r.g : [];
        },
        `bs-${n0.mid}`
      );
      return true;
    }
    return false;
  };
  /* ドラッグの行き先(ドラッグの仕組みは C にある) */
  App.drops = App.drops || {};
  App.drops.slot = (from, to) => {
    const e = ev(),
      em = entryMap(e),
      s = e.bracket.slots;
    const i = Number(from),
      j = Number(to);
    if (!Core.swapSlots(e, i, j)) return;
    commit();
    render();
    toast(`${nameFlat(em[s[j]])} と ${nameFlat(em[s[i]])} を入れ替えました`);
  };
  App.drops.member = (from, to) => {
    const e = ev(),
      toI = Number(to);
    if (Core.leagueIndexOf(e, from) === toI) return;
    const em = entryMap(e);
    Core.moveToLeague(e, from, toI);
    commit();
    render();
    toast(`${nameFlat(em[from])} を${toI >= 0 ? letter(toI) + "リーグへ動かしました" : "リーグから外しました"}`);
  };

  /* ---------- Excel に出す表 ---------- */
  App.blocks.push((e) => {
    const em = entryMap(e),
      u = App.unitWord(e),
      blocks = [];
    if (e.mode === "league" && e.leagues.length) {
      e.leagues.forEach((l, li) => {
        const s = Core.standings(e, l),
          ids = l.ids.filter((id) => em[id]),
          any = s.finished > 0;
        const rows = [[u, "学校", ...ids.map((id) => nameFlat(em[id])), "勝", "敗", "得失ゲーム", "得失点", "順位"]];
        s.rows.forEach((r) =>
          rows.push([
            nameFlat(r.p),
            r.p.school,
            ...ids.map((c) => {
              if (c === r.id) return "＼";
              const o = Core.outcome(e, r.id, c);
              return o.winner ? (o.winner === r.id ? "○" : "●") + App.xlScore(e, o) : "";
            }),
            r.w,
            r.l,
            r.gw - r.gl,
            r.pf - r.pa,
            any ? r.rank : "",
          ])
        );
        blocks.push({ title: `${letter(li)}リーグ 星取表`, rows });
      });
      const rk = [["リーグ", "順位", u, "学校", "試合", "勝", "敗", "得失ゲーム", "得失点"]];
      e.leagues.forEach((l, li) => {
        const s = Core.standings(e, l);
        s.sorted.forEach((r) =>
          rk.push([
            `${letter(li)}リーグ`,
            s.finished ? r.rank : "",
            nameFlat(r.p),
            r.p.school,
            r.played,
            r.w,
            r.l,
            r.gw - r.gl,
            r.pf - r.pa,
          ])
        );
      });
      blocks.push({ title: "順位表", rows: rk });
      const ms = [["リーグ", "ラウンド", `${u}1`, "学校", `${u}2`, "学校", ...App.gameHeads(e), "勝者"]];
      e.leagues.forEach((l, li) =>
        Core.roundRobin(l.ids.filter((id) => em[id])).forEach((r, ri) =>
          r.pairs.forEach(([a, b]) => {
            const o = Core.outcome(e, a, b),
              g = o.wo
                ? [`${nameFlat(em[o.wo])} 棄権`, ...new Array(e.games - 1).fill("")]
                : App.xlGames(e, Core.gamesOf(e, a, b));
            ms.push([
              `${letter(li)}リーグ`,
              ri + 1,
              nameFlat(em[a]),
              em[a].school,
              nameFlat(em[b]),
              em[b].school,
              ...g,
              o.winner ? nameFlat(em[o.winner]) : "",
            ]);
          })
        )
      );
      blocks.push({ title: "試合結果の一覧", rows: ms });
    }
    if (e.mode === "tournament" && e.bracket) {
      const st = Core.bracketState(e),
        rows = [["試合番号", "回戦", `${u}1`, "学校", `${u}2`, "学校", ...App.gameHeads(e), "勝者"]];
      Core.bracketMatches(st).forEach((n) => {
        const A_ = sideName(e, n, 0),
          B_ = sideName(e, n, 1),
          res = e.bracket.results[n.mid],
          games = res && res.a === n.a && res.b === n.b ? res.g : [],
          w = n.o && n.o.winner,
          g =
            n.o && n.o.wo
              ? [`${nameFlat(em[n.o.wo])} 棄権`, ...new Array(e.games - 1).fill("")]
              : App.xlGames(e, games);
        rows.push([
          n.num,
          n.label,
          A_.text,
          em[n.a] ? em[n.a].school : "",
          B_.text,
          em[n.b] ? em[n.b].school : "",
          ...g,
          w ? nameFlat(em[w]) : "",
        ]);
      });
      blocks.push({ title: "トーナメント 試合結果", rows });
    }
    return blocks;
  });

  /* ============ 見本(架空の名前・架空の学校) ============ */
  const NAMES = [
    "桐生 蓮",
    "鳴海 陽菜",
    "日向 紬",
    "佐倉 千尋",
    "柏木 湊",
    "神崎 遥",
    "早瀬 葵",
    "小鳥遊 楓",
    "水城 悠真",
    "鷹野 晴",
    "橘 翔太",
    "若葉 颯",
    "朝倉 大翔",
    "榊 美月",
    "結城 心春",
    "白石 結衣",
    "瀬戸 律",
    "篠原 颯太",
    "高峰 蒼",
    "九条 樹",
    "雪村 詩",
    "七瀬 柚",
    "真柴 芽依",
    "望月 隼",
    "藤代 澪",
    "一ノ瀬 美咲",
    "宮坂 凛",
    "相馬 陸",
    "東雲 朔",
    "天野 灯",
    "春日 陽向",
    "久遠 奏",
    "楠木 岳",
    "志賀 凪",
    "黒川 瑞希",
    "三枝 悠",
    "梶原 朔太郎",
    "小野寺 栞",
    "有馬 隼人",
    "冬木 彩音",
    "宇佐美 湊斗",
    "月島 玲奈",
    "堂本 拓真",
    "霧島 沙耶",
    "綾瀬 蒼汰",
    "園田 咲良",
    "錦織 唯",
    "石動 悠斗",
    "氷室 茜",
    "鹿島 光",
    "八神 美羽",
    "水無瀬 駿",
    "国枝 莉子",
    "槙野 大和",
    "霜月 ひかり",
    "諏訪 倫太郎",
    "長谷部 紗英",
    "伊吹 晴人",
    "宗像 結菜",
    "御園 陽",
    "碧海 琥珀",
    "城戸 遼",
    "朝比奈 渚",
    "榎本 光希",
  ];
  const SCH = ["東高", "西高", "南高"],
    SCH4 = [...SCH, "北高"];
  /* 見本: 結果入り・64人(ひらがなの名前、2日・10回転、勝ち負けはランクの強い人が勝ちやすいように乱数で)。成績の画面の見え方を確かめる用 */
  const KANA_FAM = ["あおき", "いしだ", "うえの", "えんどう", "おおた", "かとう", "きむら", "くどう", "こばやし", "さとう", "しみず", "すずき", "せがわ", "たなか", "ちば", "つじ", "なかむら", "にしだ", "のぐち", "はやし", "ひらの", "ふじた", "ほんだ", "まつだ", "みうら", "むらた", "もりた", "やまだ", "よしだ", "わたなべ", "いのうえ", "おかだ"];
  const KANA_GIV = ["あおい", "いつき", "うた", "えま", "かいと", "きよし", "けんた", "こはる", "さくら", "しおり", "すばる", "そうた", "たける", "ちひろ", "つばさ", "なつき", "にこ", "のぞみ", "はると", "ひなた", "ふうか", "ほのか", "まこと", "みずき", "めい", "ゆうと", "ようた", "らん", "りく", "るな", "れん", "わかな"];
  function demoEvent() {
    const rand = Core.rng(20261202);
    const players = Array.from({ length: 64 }, (_, i) => ({
      id: uid(),
      name: `${KANA_FAM[i % 32]} ${KANA_GIV[(i * 7 + Math.floor(i / 32) * 3) % 32]}`,
      school: SCH4[i % 4],
      level: 1 + Math.floor(rand() * 5),
    }));
    const e = Core.normalize2(
      Core.blankEvent({ id: uid(), name: "見本:結果入り・64人(2日)", mode: "practice", games: 3, points: 15, players })
    );
    e.players.forEach((p, i) => (p.single = i % 8 < 3)); // 3/8 くらいをシングルス、ほかはペア
    /* ペアは同じ学校の2人ずつ。ペアのランクは2人の平均(みんな3にならないように) */
    SCH4.forEach((sc) => {
      const ds = e.players.filter((p) => !p.single && p.school === sc);
      for (let i = 0; i + 1 < ds.length; i += 2)
        e.pairs.push({ id: uid(), a: ds[i].id, b: ds[i + 1].id, level: Math.round((ds[i].level + ds[i + 1].level) / 2) });
    });
    const lvOf = (ids) => ids.reduce((t, id) => t + (e.players.find((p) => p.id === id) || { level: 3 }).level, 0) / Math.max(1, ids.length);
    const game = (win) => {
      const lo = Math.floor(rand() * 13);
      return win === "a" ? [15, lo] : [lo, 15];
    };
    for (const day of [1, 2])
      for (let k = 0; k < 5; k++) {
        const g = Core.genMixed(e, e.practice.rounds.length, [], undefined, [], day);
        if (!g.matches.length) continue;
        g.matches.forEach((m) => {
          const pa = 0.5 + (lvOf(m.a) - lvOf(m.b)) * 0.12; // ランクが上だと勝ちやすい
          const w = () => (rand() < pa ? "a" : "b");
          const g1 = w(),
            g2 = w(),
            gs = [game(g1), game(g2)];
          if (g1 !== g2) gs.push(game(w()));
          m.g = gs;
        });
        e.practice.rounds.push({ id: uid(), day, kind: "mixed", fixed: false, rest: g.rest, autoRest: g.autoRest, restInfo: g.restInfo, toSingles: g.toSingles, out: g.out, matches: g.matches });
      }
    return e;
  }
  App.makeSample = (type) => {
    const rand = Core.rng(20260501);
    const mk = (n, schools) =>
      NAMES.slice(0, n).map((nm, i) => ({
        id: uid(),
        name: nm,
        school: schools[i % schools.length],
        level: 1 + Math.floor(rand() * 5),
      }));
    if (type === "practice") {
      const e = Core.blankEvent({
        id: uid(),
        name: "見本:合同練習試合・32人(名簿だけ)",
        mode: "practice",
        games: 3,
        points: 15,
        players: mk(32, SCH),
      });
      return e;
    }
    if (type === "demo") return demoEvent();
    if (type === "practice64")
      return Core.blankEvent({
        id: uid(),
        name: "見本:合同練習試合・64人(名簿だけ)",
        mode: "practice",
        games: 3,
        points: 15,
        players: mk(64, SCH4),
      });
    const e = Core.blankEvent({
      id: uid(),
      name: "見本:部内リーグ戦",
      mode: "league",
      players: mk(12, SCH.slice(0, 2)),
      groupSize: 4,
    });
    Core.autoAssign(e, 7);
    return e;
  };
})();
