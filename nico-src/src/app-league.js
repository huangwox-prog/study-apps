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
  /* 名前を押すと、その人(ペア・チーム)の試合と勝ち負けの一覧(tk-player)。大会・リーグ戦・トーナメントのどの画面でも同じ */
  const tapAttr = (e, id) => `data-action="tk-player" data-id="${esc(id)}" data-eid="${esc(e.id)}"`;
  const tapNm = (e, id, html) => (id && id !== "?" ? `<button type="button" class="plink nmt" ${tapAttr(e, id)}>${html}</button>` : html);
  App.tapNm = tapNm;

  /* ---------- リーグ分け ---------- */
  function leaguesHTML(e) {
    // 大会の種目で、まだ分けていなくて、分け方を自分で選んでいないときは「どのリーグも同じ強さ」から(12/30)
    if (e.taikai && !e.leagues.length && !e.splitPicked && e.splitMethod !== "balanced") e.splitMethod = "balanced";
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
      return `<button class="size-b ${e.groupSize === k ? "cur" : ""} ${over ? "over" : ""}" data-action="gsize" data-k="${esc(k)}">${k}${isDbl(e) ? "組" : e.type === "team" ? "チーム" : "人"}<small>${s.length ? s.length + "リーグ" : "—"}</small></button>`;
    };
    const cards = e.leagues
      .map((l, li) => {
        const sorted = l.ids.map((id) => em[id]).filter(Boolean);
        const schools = new Set(sorted.map((p) => p.school).filter(Boolean));
        const dups = {};
        sorted.forEach((p) => {
          if (p.school) dups[p.school] = (dups[p.school] || 0) + 1;
        });
        return `<article class="card league-card ${esc(lgClass(li))}" data-drop="member" data-drop-id="${esc(li)}"><div class="league-title"><span class="league-letter">${letter(li)}</span><div><h3>${letter(li)}リーグ</h3><span class="faint">${sorted.length}${isDbl(e) ? "組" : "人"} · ${Core.matchCount(sorted.length)}試合</span></div></div>
      <div class="league-meta">${dayInfo(l)}${[...schools].length ? `<span class="chip">${schools.size}校</span>` : ""}</div>
      <ul class="plist">${sorted
        .map(
          (
            p
          ) => `<li data-drag="member" data-drag-id="${esc(p.id)}" data-drag-label="${esc(nameFlat(p))}"><div class="pname">⠿ ${tapNm(e, p.id, nameStack(p))}<span class="pschool ${dups[p.school] > 1 ? "dup" : ""}">${esc(p.school)}</span></div>${App.levelBar(p.level)}
        <select class="select move-select" data-change="move" data-id="${esc(p.id)}" aria-label="移す先">${e.leagues.map((_, i) => `<option value="${esc(i)}" ${i === li ? "selected" : ""}>${letter(i)}</option>`).join("")}<option value="-1">外す</option></select></li>`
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
    ${un.length ? `<section class="card" data-drop="member" data-drop-id="-1"><h3>どこにも入っていない</h3><div class="row" style="margin-top:8px">${un.map((p) => `<span class="chip" data-drag="member" data-drag-id="${esc(p.id)}" data-drag-label="${esc(nameFlat(p))}">⠿ ${esc(nameFlat(p))}</span>`).join("")}</div></section>` : ""}
    ${e.leagues.length ? `<div class="league-grid">${cards}</div>` : ""}`;
  }
  /* ---------- 試合と結果 ---------- */
  function leaguePillsHTML(e) {
    return `<div class="league-switch"><span class="switch-label">リーグ</span><div class="league-pills">${e.leagues
      .map((l, i) => {
        const s = Core.standings(e, l);
        return `<button class="league-pill ${esc(lgClass(i))} ${ui.league === i ? "is-active" : ""}" data-action="pick-league" data-i="${esc(i)}"><span class="lp-letter">${letter(i)}</span><small>${s.finished}/${s.total}</small></button>`;
      })
      .join("")}</div></div>`;
  }
  function hoshiHTML(e, li) {
    const l = e.leagues[li],
      s = Core.standings(e, l),
      em = entryMap(e),
      ids = l.ids.filter((id) => em[id]),
      anyDone = s.finished > 0;
    const head = ids.map((id) => `<th>${tapNm(e, id, nameStack(em[id]))}</th>`).join("");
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
        return `<tr class="${r.rank === 1 && anyDone ? "top" : ""}${r.out ? " is-out" : ""}"><td class="name-cell">${tapNm(e, r.id, nameStack(r.p))}<span class="pschool">${esc(r.p.school)}</span></td>${cells}<td class="num">${r.w}</td><td class="num">${r.l}</td>${Core.diffVals(e, r).map((v) => `<td class="num">${v}</td>`).join("")}<td class="rank ${r.rank === 1 ? "rank-1" : ""}">${anyDone ? r.rank : "—"}</td></tr>`;
      })
      .join("");
    return `<div class="table-wrap"><table class="hoshi"><thead><tr><th class="name-cell">${e.type === "team" ? "チーム" : isDbl(e) ? "ペア" : "選手"}</th>${head}<th>勝</th><th>敗</th>${Core.diffHeads(e).map((h) => `<th>${h.replace("得失", "得失<br>")}</th>`).join("")}<th>順位</th></tr></thead><tbody>${body}</tbody></table></div>${quickNote(e, l)}${s.lots ? `<p class="tie-note">同じ順位の${e.type === "team" ? "チーム" : "人"}は、決め方の順(${Core.tieRuleText(e)})でも決まらなかったので、抽選で決めます。</p>` : ""}${lotHTML(e, l, s)}`;
  }
  /* 抽選の結果を入れる所(1/2)。リーグが全部終わって、順位が並んだときだけ出る。上の順位になった人から押す */
  function lotHTML(e, l, s) {
    if (!s.draws.length || s.finished < s.total) return "";
    const em = entryMap(e),
      u = e.type === "team" ? "チーム" : isDbl(e) ? "組" : "人",
      nm = (id) => `${esc(nameFlat(em[id]))}${e.type !== "team" && em[id].school ? `<small>${esc(em[id].school)}</small>` : ""}`;
    return s.draws
      .map((d) => {
        const again = d.picks.length ? `<button class="btn btn-ghost btn-sm" data-action="lot-clear" data-l="${esc(l.id)}" data-k="${esc(d.key)}">入れ直す</button>` : "",
          got = d.picks.length ? `<span class="lot-got">${d.picks.map((id, i) => `<span><b>${d.rank + i}位</b> ${nm(id)}</span>`).join("")}</span>` : "";
        if (d.done) return `<div class="lot-box"><span class="faint">抽選の結果</span>${got}${again}</div>`;
        return `<div class="lot-box"><b>抽選で${d.rank + d.picks.length}位になった${u}を押してください</b>${got}<div class="row">${d.ids
          .filter((id) => !d.picks.includes(id))
          .map((id) => `<button class="btn btn-secondary btn-sm" data-action="lot-pick" data-l="${esc(l.id)}" data-k="${esc(d.key)}" data-id="${esc(id)}">${nm(id)}</button>`)
          .join("")}${again}</div></div>`;
      })
      .join("");
  }
  const lotSet = (b, id) => {
    const e = ev(),
      l = e && (e.leagues || []).find((x) => x.id === b.dataset.l);
    if (!l) return;
    Core.setLot(l, b.dataset.k, id);
    commit();
    render();
    const d = Core.standings(e, l).draws.find((x) => x.key === b.dataset.k);
    if (d && d.done && Object.values(App.events()).some((x) => x.fromLeague === e.id)) toast("順位を決めました。決勝トーナメントはもう作ってあるので、変わりません。使うときは、決勝を消して作り直してください", 8000);
  };
  A["lot-pick"] = (b) => lotSet(b, b.dataset.id);
  A["lot-clear"] = (b) => lotSet(b, null);
  function scoreInputs(e, a, b, pa, pb, cur, wo, ids) {
    const games = Core.gamesOf(e, a, b);
    return Array.from({ length: e.games }, (_, g) => {
      const [x, y] = games[g] || [null, null],
        bad = Core.gameWarn(e, x, y);
      return `<div class="game">${e.games > 1 ? `<span class="game-label">第${g + 1}</span>` : ""}<input class="score ${bad ? "bad" : ""}" id="sc-${esc(ids)}-${esc(g)}-0" inputmode="numeric" autocomplete="off" maxlength="2" data-input="score" ${cur} data-g="${esc(g)}" data-s="0" value="${esc(x ?? "")}" ${wo ? "disabled" : ""} aria-label="${esc(pa)} 第${esc(g + 1)}ゲームの点数"><span>-</span><input class="score ${bad ? "bad" : ""}" id="sc-${esc(ids)}-${esc(g)}-1" inputmode="numeric" autocomplete="off" maxlength="2" data-input="score" ${cur} data-g="${esc(g)}" data-s="1" value="${esc(y ?? "")}" ${wo ? "disabled" : ""} aria-label="${esc(pb)} 第${esc(g + 1)}ゲームの点数"></div>`;
    }).join("");
  }
  const qwinBtn = (o, me, attrs) =>
    `<button type="button" class="qwin ${o && o.winner === me ? "on" : ""}" ${attrs} data-w="${esc(me)}" aria-pressed="${!!(o && o.winner === me)}">${o && o.winner === me ? "○ 勝ち" : "勝ち"}</button>`;
  /* 棄権・打ち切りの欄。打ち切り(個人戦)は、そこまでの点数を残して本部が勝ちを決める(値は "cut:" + 勝った側の id)。団体戦の「打ち切り(勝ちなし)」と同じく「棄権なし」のすぐ下 */
  function woSelect(a, b, cur, na, nb, attrs, cut) {
    const on = cur || cut;
    return `<select class="select wo-select ${on ? "is-on" : ""}" ${attrs} aria-label="棄権・打ち切り"><option value="">棄権なし</option><option value="cut:${esc(a)}" ${cut === a ? "selected" : ""}>打ち切り(${esc(na)} の勝ち)</option><option value="cut:${esc(b)}" ${cut === b ? "selected" : ""}>打ち切り(${esc(nb)} の勝ち)</option><option value="${esc(a)}" ${cur === a ? "selected" : ""}>${esc(na)} が棄権</option><option value="${esc(b)}" ${cur === b ? "selected" : ""}>${esc(nb)} が棄権</option></select>`;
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
    if (o.cut) return [...pts, "打ち切り"];
    if (o.quick) return [];
    if (Core.isTeam(e)) return [`${o.ga}-${o.gb}`];
    if (e.games === 1) return [`${o.pa}-${o.pb}`];
    return pts.length ? pts : [`${o.ga}-${o.gb}`];
  }
  App.gameTexts = gameTexts;
  /* 点数の字の幅(字の大きさ px のとき)。太い数字は端末で幅がちがうので、いちばん広いもの(Windows・iPhone の太字)で見積もる */
  App.gameTextW = (s, px) => [...s].reduce((n, c) => n + (c === "-" ? 0.48 : c.charCodeAt(0) < 256 ? 0.68 : 1) * px, 0);
  function tallyHTML(e, o, games) {
    if (e.games < 2 || !o || o.wo || o.quick) return "";
    // まだ始まっていない試合も、同じ高さの場所をとっておく(見えない)。1つ目の点数を入れたときにカードの高さが変わって、
    // 相手の欄をタップした指がずれ、次の数字が入らなかった(12/24 本物のChromeで確認)
    if (!o.started) return `<div class="m-tally is-empty" aria-hidden="true"><b>0</b><span>−</span><b>0</b></div>`;
    const [ga, gb] = doneGames(e, games);
    return `<div class="m-tally" aria-label="ゲーム数 ${esc(ga)}対${esc(gb)}"><b class="${ga > gb ? "lead" : ""}">${ga}</b><span>−</span><b class="${gb > ga ? "lead" : ""}">${gb}</b></div>`;
  }
  function statusChip(e, o, games) {
    if (o.wo) return `<span class="chip chip-warn">${o.ret ? "途中棄権" : "不戦勝"}</span>`;
    if (o.cut) return `<span class="chip chip-warn">打ち切り</span>`;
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
    return `<span class="pm-num lm-num">${num != null ? `<span class="lm-no">${num}</span>` : ""}<input class="court-in${esc(Core.ctCls(ctOf(e, k)))}" id="${esc(id)}" data-input="lcourt" data-change="lcourt" data-k="${esc(k)}" value="${esc(ctOf(e, k))}" maxlength="${Core.COURT_MAX}" autocomplete="off" autocapitalize="characters" aria-label="コート番号"><label class="court-lb" for="${esc(id)}">コート</label>${o && o.winner ? "" : `<button class="live-btn ${lv ? "on" : ""}" data-action="llive" data-k="${esc(k)}" data-on="${lv ? 1 : 0}" aria-pressed="${esc(lv)}">${lv ? "試合中" : "試合開始"}</button>`}</span>`;
  }
  function matchRowHTML(e, a, b) {
    const em = entryMap(e),
      A_ = em[a],
      B_ = em[b],
      o = Core.outcome(e, a, b),
      games = Core.gamesOf(e, a, b),
      cur = `data-a="${esc(a)}" data-b="${esc(b)}"`;
    const k = "l:" + keyOf(a, b),
      lv = liveOf(e, k, o, o.started);
    if (e.type === "team" && App.tieHTML) return `<div class="lmatch ${o.winner ? "is-done" : lv ? "is-live" : ""}">${courtLiveHTML(e, k, o, o.started)}${App.tieHTML(e, a, b)}</div>`;
    return `<div class="lmatch ${o.winner ? "is-done" : lv ? "is-live" : ""}">${courtLiveHTML(e, k, o, o.started)}${o.winner || !App.busyChipHTML ? "" : `<div class="lm-busy">${App.busyChipHTML(e, a, b, k)}</div>`}<div class="match ${o.winner ? "is-done" : ""}" id="m-${esc(keyOf(a, b))}"><div class="m-side a ${o.winner === a ? "win" : ""}" data-sch="${esc(A_.school || "")}"><span class="pname">${tapNm(e, a, nameStack(A_))}</span><span class="pschool">${esc(A_.school)}</span>${qwinBtn(o, a, `data-action="qwin" ${cur}`)}</div>
    <div class="m-scores"><button class="btn btn-secondary btn-sm m-ss" data-action="print-scoresheet" data-k="${esc("l:" + keyOf(a, b))}">審判用紙を印刷</button>${o.winner ? "" : App.ssTag(e, k, A_, B_)}${tallyHTML(e, o, games)}${scoreInputs(e, a, b, nameFlat(A_), nameFlat(B_), cur, o.wo, keyOf(a, b))}${scoreWarnHTML(e, games)}${woSelect(a, b, Core.woOf(e, a, b), nameFlat(A_), nameFlat(B_), `data-change="wo" ${cur}`, Core.cutOf(e, a, b))}</div>
    <div class="m-side b ${o.winner === b ? "win" : ""}" data-sch="${esc(B_.school || "")}"><span class="pname">${tapNm(e, b, nameStack(B_))}</span><span class="pschool">${esc(B_.school)}</span>${qwinBtn(o, b, `data-action="qwin" ${cur}`)}</div><div class="m-status">${statusChip(e, o, games)}</div></div></div>`;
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
              return `<div class="round"><div class="row"><h3 style="font-size:.95rem">ラウンド ${rno}</h3>${r.bye ? `<span class="faint">休み: ${tapNm(e, r.bye, nameRb(em[r.bye]))}</span>` : ""}</div>${r.pairs.map(([a, b]) => matchRowHTML(e, a, b)).join("")}</div>`;
            })
            .join("")}`
      )
      .join("");
    return `${leaguePillsHTML(e)}<section class="card ${esc(lgClass(li))}"><div class="card-head"><div class="league-title"><span class="league-letter">${letter(li)}</span><div><h2 style="color:var(--lg)">${letter(li)}リーグ 星取表</h2><p class="faint">○ 勝ち ● 負け。順位は BWF 一般競技規程 16.2 のとおり。</p></div></div></div>${hoshiHTML(e, li)}</section>
    <section class="card"><div class="card-head"><div><h2>試合</h2><p class="faint">コート番号・点数を入れるか「勝ち」を押します。1人 ${mx}試合。</p></div>${App.ssMainBtn(e, "このリーグの審判用紙を印刷")}</div>${App.ssStateHTML(e)}${App.ssFormHTML(e)}
      <div class="stack">${dayBlocks}</div></section>`;
  }
  /* シードの欄: 1人選ぶたびに閉じないよう、開いているかを覚えておく */
  document.addEventListener(
    "toggle",
    (evt) => {
      const t = evt.target;
      if (t && t.classList && t.classList.contains("seedbox")) {
        if (!t.classList.contains("drawpri")) ui.seedOpen = t.open; // 優先順位の欄は priKey のところで
        if (t.open && t.dataset.lazy) render(); // 大人数のとき: 開いたら、シードの選択肢を描く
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
    return `<section class="card next-day"><div class="card-head" style="margin:0"><div><h2>決勝トーナメント・下位トーナメントを作る</h2><p class="faint" style="margin:4px 0 0">上位で「決勝トーナメント」、残りの人で「下位トーナメント」を作ります。リーグ1位がシードで、同じリーグの1位と2位は、なるべく反対の山に入ります。${done ? "" : "リーグが終わる前は「Aリーグ1位」のような枠で作れます。"}</p>${
      ui.finAsk != null && done && lotLeagues(e, n).length
        ? `<div class="confirm"><b>${lotLeagues(e, n).map((x) => x + "リーグ").join("・")}に、同じ順位(抽選で決める)の${isDbl(e) ? "組" : "人"}がいます。いまの並びのまま${ui.finAsk ? "下位" : "決勝"}トーナメントを作りますか？</b><span class="faint">このまま作ると、抽選をしないで表の並び順で決まります。</span><div class="row"><button class="btn btn-primary btn-sm" data-action="fin-lot">抽選の結果を先に入れる</button><button class="btn btn-ghost btn-sm" data-action="fin-yes">いまの並びで作る</button></div></div>`
        : !done && ui.finAsk != null
        ? `<div class="confirm"><b>リーグの試合が ${e.leagues.reduce((t, l) => { const st = Core.standings(e, l); return t + Math.max(0, (st.total || 0) - (st.finished || 0)); }, 0)}試合 残っています。「Aリーグ1位」のような枠で作りますか？</b><span class="faint">終わったリーグから、枠に名前が入ります。</span><div class="row"><button class="btn btn-primary btn-sm" data-action="fin-frame">枠で作る</button><button class="btn btn-secondary btn-sm" data-action="fin-yes">いまの順位で作る</button><button class="btn btn-ghost btn-sm" data-action="fin-no">やめる</button></div></div>`
        : ""
    }
      <div class="row" style="margin-top:8px"><label>各リーグの <select class="select" data-change="fin-top">${[1, 2, 3].map((k) => `<option value="${esc(k)}" ${k === n ? "selected" : ""}>上位${k}${isDbl(e) ? "組" : "人"}</option>`).join("")}</select></label><span class="faint">→ ${e.leagues.reduce((t, l) => t + Math.min(n, l.ids.length), 0)}${isDbl(e) ? "組" : "人"}</span></div></div><div class="stack" style="gap:6px">${[0, 1].map((lo) => ((f) => (f ? `<button class="btn btn-secondary${lo ? " btn-sm" : ""}" data-action="open-event" data-id="${esc(f.id)}">${lo ? "下位" : "決勝"}トーナメントを見る</button>` : lo ? `<button class="btn btn-secondary btn-sm" data-action="make-lower" title="上位に入らなかった人で作る">下位トーナメントも作る</button>` : `<button class="btn btn-primary" data-action="make-finals">決勝トーナメントを作る</button>`))(frameOf(e, !!lo))).join("")}</div></div></section>`;
  }
  /* ---------- 決勝の枠(リーグが終わる前に作る。しだ 1/2) ---------- */
  // このリーグ戦から作った枠(決勝 / 下位)
  const frameOf = (e, lower) => Object.values(App.events() || {}).find((x) => x.fromLeague === e.id && (x.stage === "lower") === lower && Core.frameOf(x.bracket)) || null;
  function makeFrame(lower) {
    const e = ev();
    if (!e || !e.taikai) return;
    const n = ui.finTop || 2,
      counts = e.leagues.map((l) => (lower ? Math.max(0, l.ids.length - n) : Math.min(n, l.ids.length))),
      all = counts.reduce((a, b) => a + b, 0);
    if (all < 2) return toast("2人(2組)以上いないと作れません");
    const ne = fromLeagueEvent(e, lower);
    Core.buildFrame(ne, counts, lower ? n + 1 : 1);
    Core.fillFrame(ne, e); // もう終わっているリーグは、すぐ名前を入れる
    if (App.addEventObj(ne, "bracket")) toast(`${lower ? "下位" : "決勝"}トーナメントの枠(${App.countText(ne, all)})を作りました`);
  }
  // 枠に名前を入れる。点数が入るたびの描き直しの前に呼ぶ(リーグが前と同じなら何もしない)
  const frameSig = new Map();
  function syncFrames() {
    const evs = App.events() || {};
    Object.values(evs).forEach((f) => {
      const src = Core.frameOf(f.bracket) && evs[f.fromLeague];
      if (!src || (App.Store.foreign && App.Store.foreign(f.id))) return;
      const sig = JSON.stringify([src.results, src.leagues, src.tie, src.woRule, f.bracket, src.players.length]);
      if (frameSig.get(f.id) === sig) return;
      if (Core.fillFrame(f, src).changed) App.Store.save(f);
      frameSig.set(f.id, JSON.stringify([src.results, src.leagues, src.tie, src.woRule, f.bracket, src.players.length]));
    });
  }
  App.beforeRender = syncFrames;
  // 枠の表の上に出す一言。まだの枠・抽選・直せない順位
  App.frameNoteHTML = (e) => {
    const src = Core.frameOf(e.bracket) && (App.events() || {})[e.fromLeague];
    if (!src) return "";
    const { left } = Core.frameLeft(e),
      r = Core.fillFrame(e, src, true),
      lg = (a) => a.map((li) => `${letter(li)}リーグ`).join("・");
    return `${left ? `<p class="frame-note">「Aリーグ1位」のような枠には、リーグが終わると名前が入ります(あと${left})。</p>` : ""}${
      r.lots.length ? `<div class="confirm"><b>${lg(r.lots)}に、同じ順位(抽選で決める)の${isDbl(e) ? "組" : e.type === "team" ? "チーム" : "人"}がいるので、まだ入れていません。</b><div class="row"><button class="btn btn-secondary btn-sm" data-action="frame-lot">順位表の並びのまま入れる</button></div></div>` : ""
    }${r.held.length ? `<div class="confirm"><b>${lg(r.held)}の順位が変わりましたが、もう試合が始まっているので、表の名前はそのままです。</b></div>` : ""}`;
  };
  A["frame-lot"] = () => {
    const e = ev(),
      src = e && Core.frameOf(e.bracket) && App.events()[e.fromLeague];
    if (!src) return;
    Core.frameOf(e.bracket).lot.push(...Core.fillFrame(e, src, true).lots);
    Core.fillFrame(e, src);
    commit();
    render();
  };
  A["fin-frame"] = () => {
    const lower = !!ui.finAsk;
    ui.finAsk = null;
    makeFrame(lower);
    render();
  };
  /* リーグ戦の設定を写した、からっぽのトーナメントの種目 */
  function fromLeagueEvent(e, lower) {
    return Core.blankEvent({
      id: uid(),
      mode: "tournament",
      type: e.type === "team" ? "team" : isDbl(e) ? "doubles" : "singles",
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
  }
  function makeFromLeague(lower) {
    const e = ev();
    if (!e || !e.taikai) return;
    const n = ui.finTop || 2,
      dbl = isDbl(e),
      team = e.type === "team";
    const ranks = e.leagues.map((l) => {
      const ids = Core.standings(e, l)
        .sorted.filter((r) => !r.out) // 途中で棄権した人(組)は、決勝にも下位にも入れない(12/24)
        .map((r) => r.id);
      return lower ? ids.slice(n) : ids.slice(0, n);
    });
    const ids = ranks.flat();
    if (ids.length < 2) return toast("2人(2組)以上いないと作れません");
    const ne = fromLeagueEvent(e, lower);
    copyEntries(ne, e, ids);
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
    // 同じリーグの人どうしは、1回戦でまた当てない(どの順位どうしでも)。表を作り直すときのために残しておく(1/2)
    ne.lgOf = {};
    ranks.forEach((r, li) => r.forEach((id, k) => (ne.lgOf[id] = [li, k])));
    // 同じ学校どうしを1回戦で当てないことを、同じリーグの1位と2位を反対の山に入れることより先に(しだ 12/24)
    ne.r1School = true;
    try {
      Core.buildBracket(ne);
    } finally {
      delete ne.partnerOf;
    }
    if (App.addEventObj(ne, "bracket")) toast(`${lower ? "下位" : "決勝"}トーナメント(${App.countText(ne, ids.length)})を作りました`);
  }
  /* 選手・ペア・チームを、ほかの種目(決勝・下位・交流戦)へ写す */
  function copyEntries(ne, e, ids) {
    const pm = Core.playerMap(e);
    const copyP = (id) => {
      if (pm[id] && !ne.players.some((p) => p.id === id)) ne.players.push(JSON.parse(JSON.stringify(pm[id])));
    };
    if (e.type === "team") {
      const em = Core.entryMap(e);
      ids.forEach((tid) => (em[tid] ? em[tid].ids : []).forEach(copyP));
      ne.teamLv = Object.assign({}, ne.teamLv, e.teamLv);
    } else if (isDbl(e)) {
      ids.forEach((pid) => {
        const pr = e.pairs.find((x) => x.id === pid);
        if (!pr || ne.pairs.some((x) => x.id === pid)) return;
        copyP(pr.a);
        copyP(pr.b);
        ne.pairs.push(JSON.parse(JSON.stringify(pr)));
      });
    } else ids.forEach(copyP);
  }
  /* ===== 交流戦(1/2): トーナメントの初戦で負けた人だけの、もう1つのトーナメント。みんなが2試合はできる =====
     初戦 = その人がはじめて試合をした回(シードの人は2回戦のこともある)。欠席・棄権で負けた人は入れない */
  function firstLosers(e, st) {
    const won = new Set(),
      ids = [];
    let left = 0;
    st.rounds.flat().forEach((n) => {
      if (!n.real) return;
      const on = (id) => id && id !== "?",
        w = n.o && n.o.winner;
      if (!w) {
        if ([n.a, n.b].some((id) => on(id) && !won.has(id))) left++;
        return;
      }
      const l = w === n.a ? n.b : n.a;
      if (n.o.wo) return; // 棄権・不戦勝は、試合をした数に入れない
      if (!won.has(l)) ids.push(l);
      won.add(w);
    });
    return { ids, left };
  }
  const consolOf = (e) => Object.values(App.events()).find((x) => x.fromFirst === e.id);
  function consolHTML(e, st) {
    if (!e.taikai || e.fromLeague || e.fromFirst || (App.Store.foreign && App.Store.foreign(e.id))) return "";
    const { ids, left } = firstLosers(e, st),
      u = e.type === "team" ? "チーム" : isDbl(e) ? "組" : "人",
      x = consolOf(e);
    if (x) {
      const em = entryMap(x),
        more = ids.filter((id) => !em[id]).length;
      return `<section class="card consol"><span>初戦で負けた${u}の<b>交流戦</b>を作ってあります。</span><div class="row">${more ? `<button class="btn btn-primary btn-sm" data-action="consol-more">あとから負けた${more}${u}を足す</button>` : ""}<button class="btn btn-secondary btn-sm" data-action="open-event" data-id="${esc(x.id)}">交流戦を開く</button></div></section>`;
    }
    if (ids.length < 2) return "";
    return `<section class="card consol"><span>初戦で負けた${u}が <b>${ids.length}${u}</b> います。</span>${
      ui.consAsk === e.id && left
        ? `<div class="confirm"><b>初戦が、まだ${left}試合 残っています。いまの${ids.length}${u}で作りますか？</b><span class="faint">あとから負けた${u}は、ボタンで足せます。</span><div class="row"><button class="btn btn-primary btn-sm" data-action="consol-yes">いま作る</button><button class="btn btn-ghost btn-sm" data-action="consol-no">やめる</button></div></div>`
        : `<div class="row"><button class="btn btn-secondary btn-sm" data-action="consol">この${u === "人" ? "人たち" : u}で交流戦を作る</button></div>`
    }</section>`;
  }
  function makeConsol(e) {
    const { ids } = firstLosers(e, Core.bracketState(e));
    if (ids.length < 2) return;
    const ne = Core.blankEvent({
      id: uid(),
      mode: "tournament",
      type: e.type,
      name: `${e.taikai.name} ${e.cat || ""} 交流戦`.replace(/\s+/g, " ").trim(),
      date: e.date,
      taikai: Object.assign({}, e.taikai),
      cat: `${e.cat || ""} 交流戦`.trim(),
      catOrder: (e.catOrder || 0) + 0.7,
      createdAt: Date.now(),
      fromFirst: e.id,
      r1School: true, // 1回戦で同じ学校どうしを当てない
    });
    ["teamFmt", "subGames", "games", "points", "noDeuce", "tieCut", "restMin"].forEach((k) => e[k] !== undefined && (ne[k] = e[k]));
    copyEntries(ne, e, ids);
    makeBracket(ne);
    if (App.addEventObj(ne, "bracket")) toast(`交流戦(${App.countText(ne, ids.length)})を作りました`);
  }
  A["consol"] = () => {
    const e = ev();
    if (!e || !e.bracket) return;
    if (!firstLosers(e, Core.bracketState(e)).left) return makeConsol(e);
    ui.consAsk = e.id;
    render();
  };
  A["consol-yes"] = () => {
    ui.consAsk = null;
    if (ev() && ev().bracket) makeConsol(ev());
  };
  A["consol-no"] = () => {
    ui.consAsk = null;
    render();
  };
  A["consol-more"] = () => {
    const e = ev(),
      x = e && consolOf(e);
    if (!x || !e.bracket) return;
    const em = entryMap(x),
      ids = firstLosers(e, Core.bracketState(e)).ids.filter((id) => !em[id]);
    copyEntries(x, e, ids);
    // まだ1試合も始まっていなければ組み直す。始まっていれば表はそのままで、空き枠に入れてもらう
    const st = x.bracket && Core.bracketState(x),
      begun = st && (Object.keys(x.bracket.results || {}).length || Object.keys(x.lv || {}).length || Object.keys(x.tie || {}).length);
    if (x.mode === "tournament" && x.bracket && !begun) makeBracket(x);
    App.Store.save(x);
    A["open-event"]({ dataset: { id: x.id } });
    toast(begun ? "足しました。もう試合が始まっているので、表の上の「空き枠に入れる」で入れてください" : "足して、表を組み直しました", 7000);
  };
  // リーグがまだ終わっていないときは、いちど聞いてから作る
  const leagueDone = (e) => e.leagues.every((l) => { const st = Core.standings(e, l); return st.total && st.finished >= st.total; });
  /* 同じ順位(抽選)が、上位に入るかどうかの境目か、シード(各リーグのいちばん上)にかかっているリーグの名前(12/24)。
     そのまま作ると、抽選をしないで並びの順で決まってしまうので、作る前に知らせる */
  const lotLeagues = (e, n) =>
    e.leagues
      .map((l, li) => {
        const rows = Core.standings(e, l).sorted.filter((r) => !r.out);
        const same = (i) => rows[i] && rows[i + 1] && rows[i].rank === rows[i + 1].rank && rows[i].lots;
        return same(0) || same(n - 1) || same(n) ? letter(li) : null;
      })
      .filter(Boolean);
  const askFin = (lower) => {
    const e = ev();
    // まだ1試合も終わっていないときは、聞かずに枠で作る
    if (e && e.taikai && e.leagues && e.leagues.length && !e.leagues.some((l) => Core.standings(e, l).finished)) return makeFrame(lower);
    if (e && e.leagues && (!leagueDone(e) || lotLeagues(e, ui.finTop || 2).length)) {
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
  A["fin-lot"] = () => {
    ui.finAsk = null;
    render();
    const b = [...document.querySelectorAll(".lot-box")].find((x) => x.querySelector('[data-action="lot-pick"]'));
    if (b) b.scrollIntoView({ block: "center", behavior: "smooth" });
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
  /* 点数なしの勝ち(「勝ち」だけ押した試合)は 2-0・0点 で数えるので、順位が並んだときに分かるように知らせる(12/30) */
  function quickNote(e, l) {
    if (e.type === "team") return "";
    let n = 0;
    for (let i = 0; i < l.ids.length; i++) for (let j = i + 1; j < l.ids.length; j++) if (Core.outcome(e, l.ids[i], l.ids[j]).quick) n++;
    return n ? `<p class="tie-note">点数なしの勝ちが ${n}試合あります(${Core.needOf ? Core.needOf(e) : 2}-0・0点として数えています)。点数を入れると、勝ち数が同じときの順位が正しくなります。</p>` : "";
  }
  function overviewHTML(e) {
    if (!e.leagues.length) return `<section class="card empty"><h2>まだリーグがありません</h2></section>`;
    return `${nextDayHTML(e)}${finalsHTML(e)}${App.tkLeaguePrintBtn && App.tkLeaguePrintBtn(e) ? `<div class="row" style="margin:0 0 12px">${App.tkLeaguePrintBtn(e)}</div>` : ""}<div class="overview">${e.leagues
      .map((l, li) => {
        const s = Core.standings(e, l);
        return `<section class="card ${esc(lgClass(li))}"><div class="league-title"><span class="league-letter">${letter(li)}</span><div><h3>${letter(li)}リーグ ${App.tkVenueChip ? App.tkVenueChip(e, l) : ""}</h3><span class="faint">${s.finished}/${s.total}試合</span></div></div>
    <table class="mini"><tbody>${s.sorted.map((r) => `<tr><td class="rank">${s.finished ? r.rank : "—"}</td><td>${tapNm(e, r.p.id, nameRb(r.p))}<span class="pschool">${esc(r.p.school)}</span></td><td class="stat">${r.w}勝${r.l}敗${s.finished && r.played && r.why && !r.lots ? `<small class="why">${esc(r.why)}</small>` : ""}</td></tr>`).join("")}</tbody></table>${s.sorted.some((r) => r.played && r.why && r.why !== "抽選") ? `<p class="tie-note">勝ち数が同じときは、${esc(Core.tieRuleText(e).replace(/^勝った(マッチ|対戦)の数 → /, ""))} の順で決めます。</p>` : ""}${quickNote(e, l)}${s.lots ? `<p class="tie-note">同じ順位は抽選で決めます。</p>` : ""}${lotHTML(e, l, s)}</section>`;
      })
      .join("")}</div>`;
  }
  /* ---------- トーナメント ---------- */
  /* その線を青くするか(bracketSVG と、分けて印刷する表で同じもの) */
  const bkWon = ({ rounds, K }) => (n, c) => {
    if (!c || c === "?") return false;
    if (n.real) return !!(n.o && n.o.winner && n.o.winner === c);
    for (let r = n.r; r < K; r++) {
      const up = rounds[r] && rounds[r][n.i >> (r - n.r + 1)];
      if (!up) return false;
      if (up.real) return !!(up.o && up.o.winner && up.o.winner === c);
    }
    return false;
  };
  App.bkWon = bkWon;
  function bracketSVG(e, st, colW = 58) {
    const { N, K, rounds } = st,
      { em, slots } = Core.faces(e, st),
      rowH = 30,
      gap = 150,
      textsOf = (n) => (n.real ? gameTexts(e, n.o, n.g) : []),
      textW = (n) => Math.max(0, ...textsOf(n).map((t) => App.gameTextW(t, 10)));
    let top = 62;
    // 線の上の点数が、となりの列の番号の枠に重ならない列の幅(準決勝のとなりは、まん中のあきに入る)。「途中棄権」「打ち切り」があるときは、その分だけ広げる
    colW = Math.max(colW, Math.ceil(33 + Math.max(e.type === "team" ? 0 : 32, ...rounds.slice(0, Math.max(0, K - 2)).flat().map(textW))));
    const nameW = isDbl(e) ? 260 : 210,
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
    // 優勝の名前(表のまん中の上)に、いちばん上の試合の点数がかかるときは、表を下げる
    if (st.champion && st.champion !== "?" && st.final.real) {
      const cw = (34 + [...nameFlat(em[st.champion])].length * 13) / 2 + 4;
      const over = Math.max(0, ...rounds.slice(0, K - 1).flat().filter((n) => textsOf(n).length && gap / 2 + (K - 1 - n.r) * colW - 16 - textW(n) < cw).map((n) => 46 - (yOf[n.mid] - 6 - (textsOf(n).length - 1) * 11 - 9)));
      if (over) {
        top += over;
        Object.keys(leafY).forEach((k) => (leafY[k] += over));
        Object.keys(yOf).forEach((k) => yOf[k] != null && (yOf[k] += over));
        rounds.flat().forEach((n) => (n.childY = n.childY.map((v) => (v == null ? v : v + over))));
      }
    }
    const bottom = top + maxRows * rowH,
      thirdY = bottom + 46,
      ex = st.extra || [],
      exY = (st.third ? thirdY + 40 : bottom + 14) + 34,
      H = ex.length ? exY + ex.length * 58 : st.third ? thirdY + 40 : bottom + 14;
    let out = "",
      fg = ""; // 試合の番号と点数は線より上に描く(線が文字に重ならないように)
    const box = (n, x, y) =>
      `<g class="bnode ${n.o && n.o.winner ? "done" : ""} ${ui.bmatch === n.mid ? "sel" : ""}" data-action="bpick" data-mid="${esc(n.mid)}" role="button" aria-label="第${esc(n.num)}試合"><rect class="bhit" x="${x - 24}" y="${y - 20}" width="48" height="40" fill="transparent" stroke="none"/><rect class="bbg" x="${x - 14}" y="${y - 10}" width="28" height="20" rx="7"/><rect x="${x - 14}" y="${y - 10}" width="28" height="20" rx="7"/><text x="${esc(x)}" y="${esc(y + 4)}">${n.num}</text></g>`;
    // 点数: 1ゲームずつ(15-11 / 7-15 / 15-11)を線の上に縦に積む。上の人の点が先。one のときは1行に並べる(決勝・3位決定戦など)
    const scoreLabel = (n, x, y, one) => {
      const ts = gameTexts(e, n.o, n.g);
      if (!ts.length) return "";
      if (one || ts.length === 1) return `<text class="bsc" x="${esc(x)}" y="${esc(one ? y : y - 6)}">${esc(ts.join(" "))}</text>`;
      const lh = ts.length > 3 ? 9.5 : 11; // 途中棄権+3ゲームの4行は、上の線に当たらないように少し詰める
      return `<text class="bsc bsc-g" x="${esc(x)}" y="${y - 6 - (ts.length - 1) * lh}">${ts.map((t, i) => `<tspan x="${esc(x)}"${i ? ` dy="${esc(lh)}"` : ""}>${esc(t)}</tspan>`).join("")}</text>`;
    };
    // 線を青くする: その試合に勝った側。不戦勝(相手のいない枠)の線は、勝ち上がった先の試合に勝っていれば青くする(線が途中で切れないように)
    const hl = bkWon(st);
    slots.forEach((id, s) => {
      if (!id) return;
      const h = s < half ? 0 : 1,
        x = h === 0 ? nameW - 8 : W - nameW + 8,
        sd = e.bracket.seeds && e.bracket.seeds[id],
        mark = sd ? `<tspan class="bseed">[${sd}]</tspan> ` : "",
        hx = h === 0 ? 0 : W - nameW + 4;
      // 名前を押すと、その人(ペア・チーム)の試合と勝ち負け
      const tap = em[id].wait ? "" : " " + tapAttr(e, id);
      out += `<g class="bslot${em[id].wait ? " is-wait" : ""}" data-drag="slot" data-drag-id="${esc(s)}" data-drop="slot" data-drop-id="${esc(s)}" data-drag-label="${esc(nameFlat(em[id]))}" data-nm="${esc(em[id].name)}"${tap}><rect class="bhit" x="${esc(hx)}" y="${esc(leafY[s] - rowH / 2 + 1)}" width="${nameW - 4}" height="${rowH - 2}" rx="8"/><text class="bt${st.champion === id ? " champ" : ""}" data-sch="${esc(em[id].school || "")}" x="${esc(x)}" y="${esc(leafY[s] + 4)}" text-anchor="${h === 0 ? "end" : "start"}">${mark}${esc(nameFlat(em[id]))}<tspan class="bs">${em[id].school && em[id].school !== em[id].name ? " " + esc(em[id].school) : ""}</tspan></text></g>`;
      const kn = em[id].names ? (em[id].kanas || []).filter(Boolean).join("・") : em[id].kana;
      if (kn) out += `<text class="bkana" x="${esc(x)}" y="${leafY[s] - 9}" text-anchor="${h === 0 ? "end" : "start"}">${esc(kn)}</text>`;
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
          out += `<path class="bl${hl(n, co) ? " hl" : ""}" d="M${esc(X(h, ri))} ${esc(cy)}H${esc(X(h, ri + 1))}V${esc(y)}"/>`;
        });
        if (n.real) {
          fg += box(n, X(h, ri + 1), y);
          // 番号の枠と枠のまん中(準決勝は、まん中のあきが広いので、長い字の分だけ外へ)
          const dx = ri === K - 2 ? Math.max(colW / 2 + 1, 17 + textW(n) / 2) : colW / 2 + 1;
          fg += scoreLabel(n, X(h, ri + 1) + (h === 0 ? dx : -dx), y);
        }
      });
    }
    // 1回戦のほか(優勝・3位決定戦・5〜8位決定戦)の名前も押せるようにする(押せる広さを透明な四角で取る)
    const tapG = (id, x, y, w, txt) =>
      id && id !== "?" && em[id] ? `<g class="btap" data-nm="${esc(em[id].name)}" ${tapAttr(e, id)}><rect class="bhit" x="${esc(x)}" y="${esc(y)}" width="${esc(w)}" height="26" rx="8"/>${txt}</g>` : txt;
    const vsTxt = (id, y, h, nm) => tapG(id, h === 0 ? cx - 230 : cx + 66, y - 13, 164, `<text class="bt" x="${esc(h === 0 ? cx - 70 : cx + 70)}" y="${esc(y + 4)}" text-anchor="${h === 0 ? "end" : "start"}">${nm}</text>`);
    const f = st.final,
      fy = yOf[f.mid];
    [0, 1].forEach((c) => {
      const cy = f.childY[c];
      if (cy == null) return;
      const co = K === 1 ? slots[c] : rounds[K - 2][c].out;
      out += `<path class="bl${hl(f, co) ? " hl" : ""}" d="M${esc(X(c, K - 1))} ${esc(cy)}H${esc(cx)}V${esc(fy)}"/>`;
    });
    if (f.real) {
      fg += box(f, cx, fy);
      out += `<text class="blabel" x="${esc(cx)}" y="22">決勝</text>`;
      if (st.champion && st.champion !== "?")
        out += tapG(st.champion, cx - 100, 27, 200, `<text class="bchamp" x="${esc(cx)}" y="40">優勝 ${esc(nameFlat(em[st.champion]))}</text>`);
      // 左右の線の高さがちがうとき(人数がきりのよい数でない表)は、低いほうの線より下に書く
      fg += scoreLabel(f, cx, Math.max(fy, ...f.childY.filter((v) => v != null)) + 24, true);
    }
    const t = st.third;
    if (t) {
      const nm = (id) => (id && id !== "?" ? esc(nameFlat(em[id])) : "(準決勝の敗者)");
      out += `<text class="blabel" x="${esc(cx)}" y="${thirdY - 20}">3位決定戦</text>${vsTxt(t.a, thirdY, 0, nm(t.a))}${vsTxt(t.b, thirdY, 1, nm(t.b))}<path class="bl${hl(t, t.a) ? " hl" : ""}" d="M${cx - 64} ${esc(thirdY)}H${esc(cx)}"/><path class="bl${hl(t, t.b) ? " hl" : ""}" d="M${esc(cx + 64)} ${esc(thirdY)}H${esc(cx)}"/>${box(t, cx, thirdY)}`;
      fg += scoreLabel(t, cx, thirdY + 26, true);
    }
    // 5〜8位決定戦
    ex.forEach((x, k) => {
      const y = exY + k * 58,
        who = (c) => (c && c.num ? `(第${c.num}試合の${x.src === "winner" ? "勝者" : "敗者"})` : "(未定)"),
        nm = (id, c) => (id && id !== "?" && em[id] ? esc(nameFlat(em[id])) : who(c));
      out += `<text class="blabel" x="${esc(cx)}" y="${y - 18}">${x.label}</text>${vsTxt(x.a, y, 0, nm(x.a, x.L))}${vsTxt(x.b, y, 1, nm(x.b, x.R))}<path class="bl${hl(x, x.a) ? " hl" : ""}" d="M${cx - 64} ${esc(y)}H${esc(cx)}"/><path class="bl${hl(x, x.b) ? " hl" : ""}" d="M${esc(cx + 64)} ${esc(y)}H${esc(cx)}"/>${box(x, cx, y)}`;
      fg += scoreLabel(x, cx, y + 26, true);
    });
    // 画面の幅いっぱいに広げる(小さい画面では元の大きさで横にスクロール。広げすぎないよう1.7倍まで)
    return `<svg class="bracket-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="width:max(100%, ${W}px);max-width:${esc(Math.round(W * 1.7))}px;height:auto" role="img" aria-label="トーナメント表">${out}${fg}</svg>`;
  }
  /* 組み方の優先順位(上ほど優先)。練習試合と同じ形: カードをつかむか ▲▼ で並べかえ、チェックで使う/使わない。変えたら「表を作り直す」で反映 */
  const DPRI_INFO = {
    rank: ["ランクの高い人をシードにする", "ランクの高い人(組)を山の端に置いて、強い人どうしが早く当たらないようにします。シードを決めたときは、そちらが先です"],
    school: ["同じ学校を早く当てない", "同じ学校どうしが1回戦や早い回戦で当たらないように、山を分けます"],
    block: ["同じ地区を早く当てない", "地区が入っている人だけ、同じ地区どうしを早く当てません"],
    pref: ["同じ県を早く当てない", "県が入っている人だけ、同じ県どうしを早く当てません"],
    pair: ["ダブルスのペアを反対の山に", "同じ大会のダブルスで組む2人を、シングルスでは反対の山に入れます"],
  };
  const dpriShowPair = (e) => e.taikai && !isDbl(e) && e.type !== "team";
  const dpriOn = (e, k) => !Core.drawOffOf(e).includes(k);
  /* 画面の並び: 使う項目を上に、使わない項目を下に */
  const dpriShown = (e) => {
    const l = Core.drawPriOf(e).filter((k) => k !== "pair" || dpriShowPair(e));
    return l.filter((k) => dpriOn(e, k)).concat(l.filter((k) => !dpriOn(e, k)));
  };
  const dpriSave = (e, shown) => {
    const all = Core.drawPriOf(e);
    e.drawPri = [...shown, ...all.filter((k) => !shown.includes(k))];
  };
  const priKey = (e) => `${e.id}:${e.bracket ? 1 : 0}`;
  function drawPriHTML(e, st) {
    const list = dpriShown(e),
      firstOff = list.findIndex((k) => !dpriOn(e, k)),
      unit = isDbl(e) ? "組" : e.type === "team" ? "チーム" : "人";
    let no = 0;
    const cards = list
      .map((k, i) => {
        const on = dpriOn(e, k),
          [t, d] = DPRI_INFO[k];
        return `${i === firstOff ? `<li class="prio-sep">使わない項目(チェックを入れると、使う項目のいちばん下に入ります)</li>` : ""}<li class="prio-card ${esc(on ? `step-${Math.min(no + 1, 4)}` : "is-off")}" data-drag="dpri" data-drag-id="${esc(k)}" data-drag-label="${esc(t)}" data-drop="dpri" data-drop-id="${esc(k)}">
      <span class="grip" aria-hidden="true">⠿</span><span class="prio-no">${on ? `<b>${++no}</b><small>${no === 1 ? "最優先" : "番目"}</small>` : "<small>使わない</small>"}</span>
      <label class="check prio-main"><input type="checkbox" data-change="dpri-on" data-key="${esc(k)}" ${on ? "checked" : ""}><span><b>${t}</b><br><span class="faint">${d}</span></span></label>
      <span class="prio-mv">${on ? `<button class="icon-btn" data-action="dpri-mv" data-k="${esc(k)}" data-d="-1" ${i === 0 ? "disabled" : ""} aria-label="${esc(t)} を上へ">▲</button><button class="icon-btn" data-action="dpri-mv" data-k="${esc(k)}" data-d="1" ${i === (firstOff < 0 ? list.length : firstOff) - 1 ? "disabled" : ""} aria-label="${esc(t)} を下へ">▼</button>` : ""}</span></li>`;
      })
      .join("");
    const seeds = Core.rankSeeds(e),
      sch = dpriOn(e, "school"),
      note =
        dpriOn(e, "rank") && sch
          ? seeds
            ? `いまは、ランクの高い${unit}の位置を先に決めます。強い${unit}どうしはまず早く当たりませんが、同じ学校どうしが1回戦で当たることが、たまにあります。`
            : `いまは、同じ学校を分けるのを先にします。同じ学校どうしの1回戦はまずありませんが、強い${unit}どうしが早く当たることがあります。`
          : "";
    /* 作る前は開いて、作ったらたたむ(表がすぐ下に見えるように)。手で開け閉めした分は、種目と「作る前/あと」ごとに覚える。
       開いた形で描くだけでも toggle が来るので、1つの印だけで覚えると、作ったあとも開いたままになっていた(12/31) */
    const open = ui.priOpen && ui.priOpen.k === priKey(e) ? ui.priOpen.on : !st;
    return `<details class="seedbox drawpri" ${open ? "open" : ""}><summary>組み方の優先順位(上ほど優先)</summary><div class="field prio" style="margin-top:.5rem"><div class="prio-title"><strong>組むときの優先順位</strong><small>上ほど優先。<span class="prio-grab">つかむか </span>▲▼ で並べかえます。変えたら「表を作り直す」を押してください</small></div><div class="prio-wrap"><div class="prio-axis" aria-hidden="true"><b>優先<br>高</b><i></i><b>低</b></div><ol class="prio-list">${cards}</ol></div></div>${note ? `<p class="faint" style="margin:.5rem 0 0">${note}</p>` : ""}</details>`;
  }
  const dpriMove = (from, to) => {
    const e = ev(),
      l = dpriShown(e),
      i = l.indexOf(from),
      j = l.indexOf(to);
    if (i < 0 || j < 0 || i === j) return;
    l.splice(i, 1);
    l.splice(j, 0, from);
    dpriSave(e, l);
    ui.priOpen = { k: priKey(e), on: true };
    commit();
    render();
  };
  A["dpri-mv"] = (b) => {
    const l = dpriShown(ev()),
      i = l.indexOf(b.dataset.k),
      j = i + Number(b.dataset.d);
    if (i < 0 || j < 0 || j >= l.length) return;
    dpriMove(b.dataset.k, l[j]);
  };
  document.addEventListener(
    "toggle",
    (evt) => {
      if (evt.target && evt.target.classList && evt.target.classList.contains("drawpri") && ev()) ui.priOpen = { k: priKey(ev()), on: evt.target.open };
    },
    true
  );
  /* 作った表が見える所へ動く(練習試合で回転を作ったときと同じ) */
  const showBracket = () =>
    setTimeout(() => {
      const w = document.querySelector(".bracket-wrap"),
        c = w && w.closest(".card");
      if (c) c.scrollIntoView({ block: "start", behavior: "smooth" });
    }, 50);
  /* トーナメントを作る。大会運営のシングルスなら、同じ大会のダブルスでペアを組む2人を反対の山に分ける */
  function partnersFor(e) {
    // リーグから作った決勝・下位を組み直すとき: 各リーグの上の2人を反対の山に
    if (e.lgOf) {
      const by = {},
        out = {};
      Object.entries(e.lgOf).forEach(([id, [l, k]]) => ((by[l] = by[l] || [])[k] = id));
      Object.values(by).forEach(([a, b]) => a && b && ((out[a] = b), (out[b] = a)));
      return out;
    }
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
  function sideName(e, n, side) {
    const em = entryMap(e),
      id = side === 0 ? n.a : n.b;
    if (id && id !== "?" && em[id]) return { text: nameFlat(em[id]), id };
    const c = side === 0 ? n.L : n.R;
    if (n.isThird || (n.isExtra && n.src === "loser")) return { text: c && c.num ? `第${c.num}試合の敗者` : "未定" };
    if (n.isExtra) return { text: c && c.num ? `第${c.num}試合の勝者` : "未定" };
    let cc = c;
    while (cc && !cc.real && cc.L) cc = cc.L.cnt ? cc.L : cc.R;
    if (cc && cc.wait) return { text: cc.wait, wait: true };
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
      if ((id && em[id]) || (Core.frameOf(B) && Core.frameOf(B).at[i] && !Core.frameOf(B).got[i])) return;
      const mate = B.slots[i ^ 1];
      if (!mate || !em[mate]) return;
      for (let r = 2; r <= K; r++) {
        const mid = `r${r}-${i >> r}`,
          res = B.results[mid];
        if (res && (res.g || res.wo || res.win || res.cut)) return;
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
  /* 画面のトーナメント表: 名前の左右の空き(いちばん長い名前の分より外)を詰めて、スマホで右の続きが見えやすいように。
     コーチ用・選手用どちらも描いたあとに呼ぶ(初心者の点検 12/29)。印刷用(ppPrint)の表は自分で詰めているので触らない */
  App.trimBrackets = (root) => {
    (root || document).querySelectorAll(".bracket-wrap svg.bracket-svg:not([data-trim])").forEach((svg) => {
      try {
        svg.setAttribute("data-trim", "1");
        // 押すための透明な四角(bhit)は表の幅いっぱいにあるので、字と線と番号の枠だけで幅を測る
        let x0 = Infinity,
          x1 = -Infinity;
        svg.querySelectorAll("text, path, line, rect:not(.bhit)").forEach((n) => {
          const b = n.getBBox();
          if (!(b.width > 0)) return;
          x0 = Math.min(x0, b.x);
          x1 = Math.max(x1, b.x + b.width);
        });
        const bb = { x: x0, width: x1 - x0 };
        if (!(bb.width > 0) || !isFinite(bb.x)) return;
        const pad = 10,
          vb = svg.viewBox.baseVal,
          x = Math.max(vb.x, bb.x - pad),
          w = Math.min(vb.x + vb.width - x, bb.x + bb.width + pad - x);
        if (w >= vb.width - 4) return;
        svg.setAttribute("viewBox", `${x} ${vb.y} ${w} ${vb.height}`);
        svg.setAttribute("width", String(Math.round(w)));
        svg.style.width = `max(100%, ${Math.round(w)}px)`;
        svg.style.maxWidth = `${Math.round(w * 1.7)}px`;
      } catch (x) {}
    });
  };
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
    const { em, slots } = Core.faces(e, Core.bracketState(e)),
      seeds = e.bracket.seeds || {},
      nameW = isDbl(e) ? 260 : 210;
    const need = Math.max(
      0,
      ...slots.filter((id) => id && em[id]).map((id) => (seeds[id] ? 26 : 0) + wide(nameFlat(em[id]), 13) + (em[id].school && em[id].school !== em[id].name ? 5 + wide(em[id].school, 11) : 0))
    );
    const cut = Math.max(-200, Math.min(nameW * 0.4, nameW - 8 - need - 8)),
      W = w - 2 * cut;
    const land = Math.min(281 / W, 172 / h) >= Math.min(194 / W, 236 / h);
    return {
      land,
      svg: svg.replace(/<svg [^>]*>/, `<svg class="bracket-svg" viewBox="${esc(cut)} 0 ${W} ${esc(h)}" style="max-width:${esc(Math.round(W * 0.42))}mm" role="img" aria-label="トーナメント表">`),
    };
  };
  /* トーナメント表の印刷1枚分(大会の結果一覧のPDFと、種目のトーナメント表の印刷で同じもの)。t: 見出しの大会名・日付・会場 */
  App.bracketPageHTML = (e, t, blank) => {
    const b = App.bracketPrint(e);
    if (!b) return "";
    const sub = `${e.cat || (e.name !== t.name ? e.name : "")} トーナメント表`.trim();
    // 結果なし(手で書き込む用)は、3位決定戦の名前の所をあけておく
    const svg = blank ? b.svg.replace(/\(準決勝の敗者\)/g, "") : b.svg;
    return `<div class="tkb-page ${b.land ? "tkb-l" : "tkb-p"}"><div class="pp tk-print"><div class="pp-head"><b>${esc(t.name)}</b><span>${esc(sub)}</span><span>${esc(t.date || "")}${t.venue ? ` ${esc(t.venue)}` : ""}</span></div>${svg}</div></div>`;
  };
  function bracketHTML(e) {
    const st = Core.bracketState(e),
      fr = Core.frameLeft(e),
      n = Math.max(entries(e).length, fr.all),
      unp = isDbl(e) ? Core.unpairedPlayers(e) : [];
    const head = `<section class="card"><div class="card-head"><div><h2>トーナメント表</h2></div></div>
    ${unp.length ? `<div class="confirm"><b>ペアになっていない人が ${unp.length}人います。</b>選手の画面でペアにしてください。</div>` : ""}
    ${st ? lateHTML(e) : ""}${App.frameNoteHTML(e)}
    ${st && e.bracket.autoSeeds && !Object.keys(e.seeds || {}).length ? `<p class="faint" style="margin:0 0 8px">シードを決めていないので、ランクの高い${esc(e.bracket.autoSeeds)}${isDbl(e) ? "組" : e.type === "team" ? "チーム" : "人"}をシードの位置に入れました(強い${isDbl(e) ? "組" : "人"}どうしが早く当たらないように)。シードを決めて「表を作り直す」と、そちらが先になります。</p>` : ""}
    ${ui.confirm === "rebuild" ? `<div class="confirm"><b>いまの表を作り直します。</b>入れた結果は消えます。<button class="btn btn-primary btn-sm" data-action="build-yes">作り直す</button><button class="btn btn-ghost btn-sm" data-action="cancel">やめる</button></div>` : ""}
    ${
      n >= 2
        ? (() => {
            const K = Math.ceil(Math.log2(n));
            return `<p class="day-load">勝ち進むと1人 最大 ${K}試合。</p>`;
          })()
        : ""
    }
    <div class="row">${fr.left ? "" : `<button class="btn btn-aurora" data-action="build" ${n < 2 ? "disabled" : ""}>${st ? "表を作り直す" : "表を作る"}</button>`}<label class="check"><input type="checkbox" data-change="t-third" ${e.tThird ? "checked" : ""}>3位決定戦をする</label><label class="check"><input type="checkbox" data-change="t-fifth" ${e.tFifth ? "checked" : ""}>5〜8位決定戦をする</label>${st ? `<button class="btn btn-secondary btn-sm" data-action="print-bracket">A4で印刷(結果入り)</button><button class="btn btn-secondary btn-sm" data-action="print-bracket-blank">A4で印刷(結果なし)</button>` : ""}</div>${st && App.bkPaperHTML ? App.bkPaperHTML(e) : ""}${fr.left ? "" : `${drawPriHTML(e, st)}
    ${seedBoxHTML(e)}`}</section>`;
    if (!st) return head;
    const matches = Core.bracketMatches(st);
    const flt = ui.bFilter || "all",
      isReady = (n) => n.a && n.a !== "?" && n.b && n.b !== "?",
      shown = matches.filter((n) => (flt === "todo" ? !(n.o && n.o.winner) : flt === "done" ? n.o && n.o.winner : true)),
      cnt = (f) => matches.filter((n) => (f === "todo" ? !(n.o && n.o.winner) : f === "done" ? n.o && n.o.winner : true)).length;
    return `${head}${consolHTML(e, st)}${bmenuHTML(e, st)}<section class="card"><p class="faint bracket-hint">点数は下の「試合と点数」で入れます。試合の番号を押すと審判用紙を印刷できます。［1］はシード、太い線は勝ち上がりです。</p><div class="bracket-wrap">${bracketSVG(e, st)}</div></section>
    <section class="card"><div class="card-head"><div><h2>試合と点数</h2><p class="faint">コート番号と点数を入れるか、「勝ち」を押します。棄権は点数の下の欄で選びます。</p></div>${App.ssMainBtn(e, "審判用紙(スコアシート)を印刷")}</div>${App.ssStateHTML(e)}${App.ssFormHTML(e)}
      <div class="seg bm-filter">${[["all", "全部"], ["todo", "まだ"], ["done", "終わった"]].map(([k, l]) => `<button class="${flt === k ? "on" : ""}" data-action="bfilter" data-f="${esc(k)}">${l} ${cnt(k)}</button>`).join("")}</div>
      <div class="stack bm-cards">${shown.map((n) => (isReady(n) ? bcardHTML(e, st, n) : bwaitHTML(e, n))).join("") || `<p class="faint">ありません。</p>`}</div></section>${ranksHTML(e, st)}`;
  }
  function seedBoxHTML(e) {
    const list = entries(e)
        .slice()
        .sort((a, b) => b.level - a.level || a.name.localeCompare(b.name, "ja")),
      n = list.length,
      max = Math.min(n, 16),
      cnt = Object.keys(e.seeds).length,
      // 65人からは、閉じているあいだはシードの選択肢を作らない(512人で8千個になり、点数を入れるたびに重かった)。開いたときに描く
      lazy = n > 64 && !ui.seedOpen;
    if (n < 2) return "";
    return `<details class="seedbox" ${lazy ? 'data-lazy="1"' : ""} ${ui.seedOpen ? "open" : ""}><summary>シードを決める<span class="seed-max">第1〜第${max}シードまで選べます</span>${cnt ? ` <span class="chip chip-live">${cnt}人指定</span>` : ""}</summary>
    <p class="seed-lead"><b>シードは最大16人(第1〜第16シード)まで決められます。</b>${cnt ? "" : `1人も決めないときは、ランクがほかより高い${isDbl(e) ? "組" : e.type === "team" ? "チーム" : "人"}を、表の大きさの4分の1まで、シードの位置に入れます。`}${n < 16 ? `いまは${n}人なので、第${n}シードまでです。` : "名前の右の欄で、第何シードかを選んでください。"}</p>
    <p class="faint" style="margin:.4rem 0">シードは日本バドミントン協会の規程の位置に入ります(第1が一番上、第2が一番下。第3からは決まった位置の中で抽選)。</p>
    <div class="seed-list">${(lazy ? [] : list).map((p) => `<div class="seed-row"><span class="pname">${esc(p.name)}<span class="pschool">${esc(p.school)}<span class="seed-rk">ランク${esc(String(p.level ?? "−"))}</span></span></span><select class="select" data-change="seed" data-id="${esc(p.id)}"><option value="">—</option>${Array.from({ length: Math.min(n, 16) }, (_, i) => `<option value="${esc(i + 1)}" ${e.seeds[p.id] === i + 1 ? "selected" : ""}>シード${i + 1}</option>`).join("")}</select></div>`).join("")}</div>${cnt ? `<button class="btn btn-ghost btn-sm" data-action="seed-clear">指定を解除</button>` : ""}</details>`;
  }
  /* トーナメントの1試合(相手が決まっている): 練習試合と同じ形(番号・コート・試合開始・点数・勝ち・棄権) */
  function bcardHTML(e, st, n) {
    const A_ = sideName(e, n, 0),
      B_ = sideName(e, n, 1),
      em = entryMap(e);
    const res = e.bracket.results[n.mid],
      games = res && res.a === n.a && res.b === n.b ? res.g : [],
      o = n.o || {},
      cur = `data-mid="${esc(n.mid)}"`,
      k = "b:" + n.mid,
      started = (games || []).some((x) => x && (x[0] != null || x[1] != null)),
      lv = liveOf(e, k, o, started);
    const inputs = Array.from({ length: e.games }, (_, g) => {
      const [x, y] = games[g] || [null, null],
        bad = Core.gameWarn(e, x, y);
      return `<div class="game">${e.games > 1 ? `<span class="game-label">第${g + 1}</span>` : ""}<input class="score ${bad ? "bad" : ""}" id="bs-${esc(n.mid)}-${esc(g)}-0" inputmode="numeric" maxlength="2" autocomplete="off" data-input="bscore" ${cur} data-g="${esc(g)}" data-s="0" value="${esc(x ?? "")}" ${o.wo ? "disabled" : ""} aria-label="${esc(A_.text)} 第${esc(g + 1)}ゲーム"><span>-</span><input class="score ${bad ? "bad" : ""}" id="bs-${esc(n.mid)}-${esc(g)}-1" inputmode="numeric" maxlength="2" autocomplete="off" data-input="bscore" ${cur} data-g="${esc(g)}" data-s="1" value="${esc(y ?? "")}" ${o.wo ? "disabled" : ""} aria-label="${esc(B_.text)} 第${esc(g + 1)}ゲーム"></div>`;
    }).join("");
    const side = (id, t, cls) => `<div class="m-side ${esc(cls)} ${o.winner === id ? "win" : ""}" data-sch="${em[id] ? esc(em[id].school || "") : ""}"><span class="pname">${em[id] ? tapNm(e, id, nameStack(em[id])) : esc(t.text)}</span><span class="pschool">${em[id] ? esc(em[id].school) : ""}</span>${qwinBtn(o, id, `data-action="bqwin" ${cur}`)}</div>`;
    if (e.type === "team" && App.tieHTML)
      return `<div class="lmatch bcard ${o.winner ? "is-done" : lv ? "is-live" : ""} ${ui.bmatch === n.mid ? "is-sel" : ""}" id="bm-${esc(n.mid)}">${courtLiveHTML(e, k, o, started, n.num)}<div class="bc-body"><div class="bc-round">${n.label}</div>${App.tieHTML(e, n.a, n.b, n.o || {}, k)}</div></div>`;
    return `<div class="lmatch bcard ${o.winner ? "is-done" : lv ? "is-live" : ""} ${ui.bmatch === n.mid ? "is-sel" : ""}" id="bm-${esc(n.mid)}">${courtLiveHTML(e, k, o, started, n.num)}<div class="bc-body"><div class="bc-round">${n.label}</div>${o.winner || !App.busyChipHTML ? "" : App.busyChipHTML(e, n.a, n.b, k)}<div class="match ${o.winner ? "is-done" : ""}">${side(n.a, A_, "a")}<div class="m-scores"><button class="btn btn-secondary btn-sm m-ss" data-action="print-scoresheet" data-k="${esc(k)}">審判用紙を印刷</button>${o.winner ? "" : App.ssTag(e, k, em[n.a], em[n.b])}${tallyHTML(e, o, games)}${inputs}${scoreWarnHTML(e, games)}${woSelect(n.a, n.b, o.wo, A_.text, B_.text, `data-change="bwo" ${cur}`, res && res.a === n.a && res.b === n.b ? res.cut || null : null)}</div>${side(n.b, B_, "b")}<div class="m-status">${statusChip(e, o, games || [])}</div></div></div></div>`;
  }
  /* トーナメント表の試合を押したとき: その試合の審判用紙 / 点数を入れる */
  function bmenuHTML(e, st) {
    if (!ui.bmenu) return "";
    const n = Core.findNode(st, ui.bmenu);
    if (!n) return "";
    const ready = n.a && n.a !== "?" && n.b && n.b !== "?",
      done = n.o && n.o.winner;
    const nm = (s) => ((x) => (x.id ? tapNm(e, x.id, esc(x.text)) : esc(x.text)))(sideName(e, n, s));
    return `<div class="bmenu-bg" data-action="bmenu-close"></div><div class="bmenu" role="dialog" aria-label="第${esc(n.num)}試合"><div class="bmenu-h"><b>第${n.num}試合</b><span class="faint">${n.label}</span><button class="bmenu-x" data-action="bmenu-close" aria-label="閉じる">× 閉じる</button></div><div class="bmenu-vs"><b>${nm(0)}</b><span>対</span><b>${nm(1)}</b></div>${
      ready
        ? `<div class="bmenu-acts"><button class="btn ${done ? "btn-secondary" : "btn-primary"}" data-action="print-scoresheet" data-k="b:${esc(n.mid)}">この試合の審判用紙を出す</button><button class="btn btn-secondary" data-action="bmenu-score" data-mid="${esc(n.mid)}">${done ? "点数を見る・直す" : "点数を入れる"}</button></div>${done ? `<p class="faint" style="margin:0">この試合は終わっています。</p>` : ""}`
        : `<p class="faint" style="margin:0">まだ相手が決まっていません。前の試合が終わると、審判用紙を出せます。</p>`
    }</div>`;
  }
  /* 相手がまだ決まっていない試合 */
  function bwaitHTML(e, n) {
    return `<div class="bm-row bwait" id="bm-${esc(n.mid)}"><span class="bm-num">${n.num}</span><span class="bm-round">${n.label}</span><span class="bm-vs">${[0, 1].map((s) => ((x) => (x.id ? tapNm(e, x.id, esc(x.text)) : esc(x.text)))(sideName(e, n, s))).join(" 対 ")}</span><span class="faint">相手が決まると入れられます</span></div>`;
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
      `<div class="rank-card"><span class="faint">${l}</span><b>${id && em[id] ? tapNm(e, id, nameRb(em[id])) : "—"}</b><span class="pschool">${id && em[id] ? esc(em[id].school) : ""}</span></div>`;
    const pl = st.place || {},
      more = (st.extra || []).length ? [5, 6, 7, 8].map((k) => card(`${k}位`, pl[k] || null)).join("") : "";
    return `<section class="card"><h2 style="margin-bottom:12px">順位</h2><div class="ranks">${card("優勝", champ)}${card("準優勝", runner)}${(thirds.length ? thirds : [null]).map((id) => card("3位", id)).join("")}${more}</div></section>`;
  }
  App.views.leagues = leaguesHTML;
  App.views.matches = (e) => Core.oneDraw(() => matchesHTML(e));
  App.views.overview = overviewHTML;
  App.views.bracket = (e) => Core.oneDraw(() => bracketHTML(e));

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
      /* 点数で勝ちが決まっている試合: 反対側の「勝ち」は、点数を消してよいか聞いてから(押しまちがいで点数が消えないように) */
      if (o.winner && !o.quick && o.winner !== w && !App.askOk(`点数が入っています。点数を消して、${(entryMap(e)[w] || {}).name || "この人"} の勝ちにしますか？`)) return;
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
    bqwin: (b) => {
      const e = ev(),
        st = Core.bracketState(e),
        n = Core.findNode(st, b.dataset.mid);
      if (!n) return;
      const w = b.dataset.w,
        r = e.bracket.results[n.mid],
        o = n.o || {},
        scored = !!(o.winner && !(r && r.win) && !(r && r.wo));
      /* 点数で勝ちが決まっている試合: 光っている「勝ち」を押しても点数は消さない。反対側は、点数を消してよいか聞いてから */
      if (scored && o.winner === w) return toast(o.cut ? "打ち切りで勝ちにしています。外すときは「棄権・打ち切り」の欄から" : "点数で勝ちが決まっています。直すときは点数の欄を直してください");
      if (scored && !App.askOk(`点数が入っています。点数を消して、${(entryMap(e)[w] || {}).name || "この人"} の勝ちにしますか？`)) return;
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
        toast("表を作りました");
        showBracket();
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
      showBracket();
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
      e.splitPicked = true;
      commit();
      render();
    },
    spread: (t) => {
      const e = ev();
      e.spreadSchools = t.checked;
      commit();
      render();
    },
    /* トーナメントの組み方: 項目を使う/使わない(使うと、使う項目のいちばん下に入る) */
    "dpri-on": (t) => {
      const e = ev(),
        k = t.dataset.key;
      const off = new Set(Core.drawOffOf(e));
      if (t.checked) {
        const l = dpriShown(e).filter((x) => x !== k),
          on = l.filter((x) => !off.has(x)),
          rest = l.filter((x) => off.has(x));
        off.delete(k);
        dpriSave(e, [...on, k, ...rest]);
      } else off.add(k);
      e.drawOff = [...off];
      ui.priOpen = { k: priKey(e), on: true };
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
      if (!okMove(e, t.dataset.id)) return render();
      Core.moveToLeague(e, t.dataset.id, Number(t.value));
      commit();
      render();
    },
    wo: (t) => {
      const e = ev(),
        v = t.value || "",
        a = t.dataset.a,
        b = t.dataset.b;
      if (v.startsWith("cut:")) Core.setCut(e, a, b, v.slice(4));
      else {
        Core.setCut(e, a, b, null);
        Core.setWo(e, a, b, v || null);
      }
      commit();
      render();
    },
    bwo: (t) => {
      const e = ev(),
        n = Core.findNode(Core.bracketState(e), t.dataset.mid),
        v = t.value || "";
      if (n) {
        if (v.startsWith("cut:")) Core.setBCut(e, n, v.slice(4));
        else {
          Core.setBCut(e, n, null);
          Core.setBWo(e, n, v || null);
        }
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
  App.drops.dpri = dpriMove;
  App.drops.slot = (from, to) => {
    const e = ev(),
      { em, slots: s } = Core.faces(e, Core.bracketState(e));
    const i = Number(from),
      j = Number(to);
    // 結果のある人(組)を動かすと、その試合の結果が表から外れる(戻せばまた出る)ので、先に聞く(1/2)
    if (i !== j && s[i] && s[j] && Core.drawUse(e, [s[i], s[j]]).own && !App.askOk(`${nameFlat(em[s[i]])} と ${nameFlat(em[s[j]])} を入れ替えると、もう入っている試合の結果が表から外れます(元の場所に戻すと、また出ます)。入れ替えますか？`)) return;
    if (!Core.swapSlots(e, i, j)) return;
    commit();
    render();
    toast(`${nameFlat(em[s[i]])} と ${nameFlat(em[s[j]])} を入れ替えました`);
  };
  /* リーグを移す・外す: 結果のある人(組)は、先に聞く */
  const okMove = (e, id) => !Core.drawUse(e, [id]).own || App.askOk(`${nameFlat(entryMap(e)[id])} は、もう試合の結果が入っています。動かすと、いまのリーグでの結果が表から外れます(元のリーグに戻すと、また出ます)。動かしますか？`);
  App.drops.member = (from, to) => {
    const e = ev(),
      toI = Number(to);
    if (Core.leagueIndexOf(e, from) === toI) return;
    if (!okMove(e, from)) return;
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
        const rows = [[u, "学校", ...ids.map((id) => nameFlat(em[id])), "勝", "敗", ...Core.diffHeads(e), "順位"]];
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
            ...Core.diffVals(e, r),
            any ? r.rank : "",
          ])
        );
        blocks.push({ title: `${letter(li)}リーグ 星取表`, rows });
      });
      const rk = [["リーグ", "順位", u, "学校", "試合", "勝", "敗", ...Core.diffHeads(e)]];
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
            ...Core.diffVals(e, r),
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
              o.winner ? nameFlat(em[o.winner]) + (o.cut ? "(打ち切り)" : "") : "",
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
          w ? nameFlat(em[w]) + (n.o.cut ? "(打ち切り)" : "") : "",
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
  /* 見本: 結果入り・90人(ひらがなの名前、6校×15人、3日・各日4回転。1日目は2つの会場に分ける。勝ち負けはランクの強い人が勝ちやすいように乱数で)。
     成績の画面(勝率グラフ・会場ごとの対戦結果)の見え方を確かめる用。しだ 12/26「90人・3日間・1日目は会場を分けて・全部4回転」 */
  const KANA_FAM = ["あおき", "いしだ", "うえの", "えんどう", "おおた", "かとう", "きむら", "くどう", "こばやし", "さとう", "しみず", "すずき", "せがわ", "たなか", "ちば", "つじ", "なかむら", "にしだ", "のぐち", "はやし", "ひらの", "ふじた", "ほんだ", "まつだ", "みうら", "むらた", "もりた", "やまだ", "よしだ", "わたなべ", "いのうえ", "おかだ"];
  const KANA_GIV = ["あおい", "いつき", "うた", "えま", "かいと", "きよし", "けんた", "こはる", "さくら", "しおり", "すばる", "そうた", "たける", "ちひろ", "つばさ", "なつき", "にこ", "のぞみ", "はると", "ひなた", "ふうか", "ほのか", "まこと", "みずき", "めい", "ゆうと", "ようた", "らん", "りく", "るな", "れん", "わかな"];
  const SCH6 = [...SCH4, "中央高", "港高"];
  function demoEvent() {
    const rand = Core.rng(20261226);
    const players = Array.from({ length: 90 }, (_, i) => ({
      id: uid(),
      name: `${KANA_FAM[i % 32]} ${KANA_GIV[(i * 7 + Math.floor(i / 32) * 5) % 32]}`,
      school: SCH6[i % 6],
      level: 1 + Math.floor(rand() * 5),
    }));
    const e = Core.normalize2(
      Core.blankEvent({ id: uid(), name: "見本:結果入り・90人(3日)", mode: "practice", games: 3, points: 15, players })
    );
    e.players.forEach((p, i) => (p.single = i % 8 < 3)); // 3/8 くらいをシングルス、ほかはペア
    /* ペアは同じ学校の2人ずつ。ペアのランクは2人の平均(みんな3にならないように) */
    SCH6.forEach((sc) => {
      const ds = e.players.filter((p) => !p.single && p.school === sc);
      for (let i = 0; i + 1 < ds.length; i += 2)
        e.pairs.push({ id: uid(), a: ds[i].id, b: ds[i + 1].id, level: Math.round((ds[i].level + ds[i + 1].level) / 2) });
      if (ds.length % 2) ds[ds.length - 1].single = true; // 15人の学校でペアが組めず余った1人はシングルスに(出られない人を作らない)
    });
    /* 1日目は2つの体育館に分ける(学校ごとに3校ずつ。ペアは同じ学校なので会場をまたがない) */
    const inSch = (list) => e.players.filter((p) => list.includes(p.school)).map((p) => p.id);
    e.practice.venues = [
      { id: uid(), day: 1, name: "第1体育館", ids: inSch(SCH6.slice(0, 3)) },
      { id: uid(), day: 1, name: "第2体育館", ids: inSch(SCH6.slice(3)) },
    ];
    const lvOf = (ids) => ids.reduce((t, id) => t + (e.players.find((p) => p.id === id) || { level: 3 }).level, 0) / Math.max(1, ids.length);
    const game = (win) => {
      const lo = Math.floor(rand() * 13);
      return win === "a" ? [15, lo] : [lo, 15];
    };
    const addRound = (day, vn) => {
      const g = Core.genMixed(e, e.practice.rounds.length, [], undefined, [], day, vn);
      if (!g.matches.length) return;
      g.matches.forEach((m) => {
        const pa = 0.5 + (lvOf(m.a) - lvOf(m.b)) * 0.12; // ランクが上だと勝ちやすい
        const w = () => (rand() < pa ? "a" : "b");
        const g1 = w(),
          g2 = w(),
          gs = [game(g1), game(g2)];
        if (g1 !== g2) gs.push(game(w()));
        m.g = gs;
      });
      const r = { id: uid(), day, kind: "mixed", fixed: false, rest: g.rest, autoRest: g.autoRest, restInfo: g.restInfo, toSingles: g.toSingles, out: g.out, matches: g.matches };
      if (vn) r.vn = vn;
      e.practice.rounds.push(r);
    };
    for (const day of [1, 2, 3]) {
      const vs = e.practice.venues.filter((v) => v.day === day);
      for (let k = 0; k < 4; k++) (vs.length ? vs.map((v) => v.id) : [undefined]).forEach((vn) => addRound(day, vn));
    }
    return Core.normalize2(e);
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
