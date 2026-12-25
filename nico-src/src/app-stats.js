/* ============================================================
   にこシステム 画面 (app-stats) — 練習試合の成績と印刷
   - 画面用:「対戦」の画面と同じ見た目のカード(sheetViewHTML / listViewHTML)と全員の順位(rankTableHTML)
   - PDF用:紙の形の表(sheetHTML / listHTML / rankTableHTML)。学校でしぼると、その学校の分だけ
   - 選手ごとのページ(名前を押すと開く)
   ============================================================ */
(() => {
  "use strict";
  const { playerMap } = Core;
  const App = window.App,
    { A, ui, esc, $ } = App;
  const ev = App.ev,
    render = App.render,
    toast = App.toast,
    pn = App.pn,
    pnr = App.pnr,
    rbp = App.rbp;
  const { CIRC, daysOf, isLive, kindLabel, rankCell, sideTxt, sideSch, playerNo, idStack } = App.P;

  /* ---------- 選手ごとのページ ---------- */
  function pStatsOf(e, id) {
    return Core.pStats(e).rows.find((x) => x.p.id === id);
  }
  /* シングルス・ダブルス別の勝ち負け(勝敗が決まった試合だけ数える) */
  function kindStats(e) {
    const out = {},
      get = (id) => out[id] || (out[id] = { s: { w: 0, l: 0 }, d: { w: 0, l: 0 } });
    e.practice.rounds.forEach((r) =>
      r.matches.forEach((m) => {
        const o = Core.pOutcome(e, m);
        if (!o.winner || !Core.pFull(m)) return;
        const k = m.a.length === 2 || m.b.length === 2 ? "d" : "s";
        ["a", "b"].forEach((sd) => m[sd].filter(Boolean).forEach((id) => get(id)[k][o.winner === sd ? "w" : "l"]++));
      })
    );
    return out;
  }
  const rateOf = (x) => (x.w + x.l ? Math.round((x.w / (x.w + x.l)) * 100) : null);
  const pct = (x) => (rateOf(x) == null ? "—" : rateOf(x) + "%");
  const wl = (x) => `${x.w}勝${x.l}敗`;
  const KS0 = { s: { w: 0, l: 0 }, d: { w: 0, l: 0 } };
  const kindTxt = (k) =>
    [k.s.w + k.s.l ? `シングルス ${wl(k.s)} ${pct(k.s)}` : "", k.d.w + k.d.l ? `ダブルス ${wl(k.d)} ${pct(k.d)}` : ""].filter(Boolean).join(" · ");
  /* 学校で絞る(自校の結果だけ見る・PDFにする)。選んだ学校が入っている試合だけ。その学校を左に出す */
  const schOf = (e) => {
    const list = App.schoolColors(e).list;
    return ui.pSchool && list.includes(ui.pSchool) ? ui.pSchool : "";
  };
  const hasSch = (e, ids, sk) => {
    const pm = playerMap(e);
    return ids.some((id) => id && pm[id] && (pm[id].school || "").trim() === sk);
  };
  const flipFor = (e, m, sk) => !!sk && !hasSch(e, m.a, sk) && hasSch(e, m.b, sk);
  /* 全員の順位(学校に関係なく): 勝率 → 勝ち数 → 試合数。同じなら同じ順位 */
  function rankRows(e) {
    const ks = kindStats(e);
    const rows = Core.pStats(e)
      .rows.map((r) => ({ ...r, k: ks[r.p.id] || KS0 }))
      .sort(
        (a, b) =>
          (b.rate ?? -1) - (a.rate ?? -1) || b.w - a.w || b.games - a.games || a.p.name.localeCompare(b.p.name, "ja")
      );
    let no = 0;
    rows.forEach((r, i) => {
      const prev = rows[i - 1];
      if (!prev || prev.rate !== r.rate || prev.w !== r.w || prev.games !== r.games) no = i + 1;
      r.no = r.rate == null ? null : no;
    });
    return rows;
  }
  /* いちばん勝った人・ペア(学校でしぼっていればその学校の中で)。同じ勝ち数なら勝率、負けが少ない順。並んだら全員 */
  function bestHTML(e) {
    const sk = schOf(e),
      okP = (p) => !sk || (p.school || "").trim() === sk,
      pm = playerMap(e);
    const sing = rankRows(e)
      .filter((r) => okP(r.p) && r.k.s.w > 0)
      .sort((a, b) => b.k.s.w - a.k.s.w || (rateOf(b.k.s) || 0) - (rateOf(a.k.s) || 0) || a.k.s.l - b.k.s.l);
    const pairs = Core.pairStats(e)
      .filter((x) => x.w > 0 && x.ids.every((id) => pm[id]) && (!sk || hasSch(e, x.ids, sk)))
      .sort((a, b) => b.w - a.w || (b.rate || 0) - (a.rate || 0) || a.l - b.l);
    const top = (list, key) => list.filter((x) => key(x) === key(list[0])).slice(0, 3);
    const sTop = sing.length ? top(sing, (r) => `${r.k.s.w}/${r.k.s.l}`) : [],
      dTop = pairs.length ? top(pairs, (x) => `${x.w}/${x.l}`) : [];
    const box = (title, inner) => `<div class="best-box"><span class="best-t">${title}</span>${inner}</div>`;
    return `<div class="best-grid">${box(
      "🏸 シングルスで一番勝った人",
      sTop.length
        ? sTop.map((r) => `<div class="best-n"><button class="plink" data-action="pplayer" data-id="${r.p.id}">${esc(r.p.name)}</button><span class="pschool">${esc(r.p.school)}</span><span class="best-s">${wl(r.k.s)} · ${pct(r.k.s)}</span></div>`).join("")
        : `<span class="faint">まだシングルスで勝った人はいません</span>`
    )}${box(
      "👥 ダブルスで一番勝ったペア",
      dTop.length
        ? dTop.map((x) => `<div class="best-n"><button class="plink pair-link" data-action="ppair" data-ids="${x.ids.join("+")}">${x.ids.map((id) => `<span data-pid="${id}">${rbp(pm[id])}</span>`).join("・")}</button><span class="pschool">${esc([...new Set(x.ids.map((id) => pm[id].school))].join("・"))}</span><span class="best-s">${x.w}勝${x.l}敗 · ${x.rate == null ? "—" : x.rate + "%"}</span></div>`).join("")
        : `<span class="faint">まだダブルスで勝ったペアはいません</span>`
    )}</div>`;
  }
  /* ============ 勝率の一覧表(選手・ペア) ============
     列: 全体・シングルス・ダブルス・日ごと。どの列でも並べかえられる(見出しを押す/並び順のボタン)。同じなら同じ順位 */
  const sortKeys = (e) => [["all", "全体"], ["s", "シングルス"], ["d", "ダブルス"], ...(daysOf(e).length > 1 ? daysOf(e).map((d) => ["d" + d, d + "日目"]) : [])];
  const curSort = (e, withLevel) => {
    const k = ui.pSort;
    return sortKeys(e).some(([x]) => x === k) || (withLevel && k === "level") ? k : "all";
  };
  const metric = (r, k) => {
    if (k === "all") return { w: r.w, l: r.l };
    if (k === "s") return r.k.s;
    if (k === "d") return r.k.d;
    const x = r.day && r.day[Number(k.slice(1))];
    return x ? { w: x.w, l: x.l } : { w: 0, l: 0 };
  };
  const cell = (x, on) => `<td class="num ${on ? "sorted" : ""}">${x.w + x.l ? `<b>${pct(x)}</b><small class="wr-wl">${wl(x)}</small><span class="st-bar wr-bar"><i style="width:${Math.round((x.w / (x.w + x.l)) * 100)}%"></i></span>` : `<span class="faint">—</span>`}</td>`;
  function sortRows(rows, k, getM) {
    const val = (r) => (k === "level" ? r.p.level : rateOf(getM(r, k)));
    rows.sort(
      (a, b) =>
        (val(b) ?? -1) - (val(a) ?? -1) ||
        (k === "level" ? 0 : getM(b, k).w - getM(a, k).w) ||
        (rateOf(b.k ? metric(b, "all") : b) ?? -1) - (rateOf(a.k ? metric(a, "all") : a) ?? -1) ||
        String(a.name || (a.p && a.p.name) || "").localeCompare(String(b.name || (b.p && b.p.name) || ""), "ja")
    );
    let no = 0;
    rows.forEach((r, i) => {
      const prev = rows[i - 1],
        key = (x) => (k === "level" ? x.p.level : `${rateOf(getM(x, k))}/${getM(x, k).w}`);
      if (!prev || key(prev) !== key(r)) no = i + 1;
      r.no = k !== "level" && rateOf(getM(r, k)) == null ? null : no;
    });
    return rows;
  }
  /* ランク別: ランクの高いグループから(5→1)。グループの中は勝率の高い順のまま、順位もグループの中で付け直す。
     自分(作った人)の画面とPDFだけ。顧問・コーチ・選手の画面には出さない */
  function byRankRows(rows, lvOf, k, getM) {
    const g = new Map();
    rows.forEach((x) => {
      const lv = lvOf(x);
      if (!g.has(lv)) g.set(lv, []);
      g.get(lv).push(x);
    });
    return [...g.keys()]
      .sort((a, b) => (b ?? -1) - (a ?? -1))
      .map((lv) => ({ lv, rows: sortRows(g.get(lv), k, getM) }));
  }
  const groupRow = (lv, cols, n) =>
    `<tr class="rk-group"><td colspan="${cols}">${lv == null ? "ランクなし" : `ランク${lv}`}<span class="faint"> · ${n}人</span></td></tr>`;
  /* 選手の勝率の一覧。opt.level: ランクの列を出す(顧問・コーチの画面ではランクは届かないので出さない)。opt.print: 紙用(押せるところなし) */
  function playersTableHTML(e, opt = {}) {
    const sk = schOf(e),
      SC = App.schoolColors(e),
      ks = kindStats(e),
      days = daysOf(e).length > 1 ? daysOf(e) : [],
      k = curSort(e, opt.level);
    const rows = sortRows(
      Core.pStats(e)
        .rows.map((r) => ({ ...r, k: ks[r.p.id] || KS0 }))
        .filter((r) => App.qMatch(r.p) && (!sk || (r.p.school || "").trim() === sk)),
      k,
      metric
    );
    const th = (key, label) =>
      opt.print ? `<th class="${k === key ? "sorted" : ""}">${label}</th>` : `<th class="${k === key ? "sorted" : ""}"><button class="th-sort" data-action="psort" data-k="${key}">${label}${k === key ? " ▼" : ""}</button></th>`;
    return `<div class="table-wrap"><table class="stat-table rank-table wr-table"><thead><tr><th>順位</th><th>選手</th>${opt.level ? th("level", "ランク").replace("<th class=\"", "<th class=\"rk ") : ""}<th>試合</th>${th("all", "全体")}${th("s", "シングルス")}${th("d", "ダブルス")}${days.map((d) => th("d" + d, d + "日目")).join("")}</tr></thead><tbody>${
      rows
        .map(
          (r) =>
            `<tr class="sch-row ${SC.cls(r.p.school)}"><td class="num rk-no">${r.no == null ? "—" : r.no}</td><td class="c-name">${opt.print ? `<b>${esc(r.p.name)}</b>` : `<button class="plink" data-action="pplayer" data-id="${r.p.id}">${esc(r.p.name)}</button>`}<span class="pschool">${esc(r.p.school)}</span></td>${opt.level ? `<td class="num rk ${k === "level" ? "sorted" : ""}">${r.p.level}</td>` : ""}<td class="num">${r.w + r.l}</td>${cell(metric(r, "all"), k === "all")}${cell(r.k.s, k === "s")}${cell(r.k.d, k === "d")}${days.map((d) => cell(metric(r, "d" + d), k === "d" + d)).join("")}</tr>`
        )
        .join("") || `<tr><td colspan="${6 + days.length + (opt.level ? 1 : 0)}" class="faint">見つかりませんでした</td></tr>`
    }</tbody></table></div>`;
  }
  /* シングルスの勝率(1人ずつ)。シングルスの試合に出た人だけ。列: 全日・日ごと。勝率の高い順(同じなら勝ち数) */
  function singlesTableHTML(e, opt = {}) {
    const sk = schOf(e),
      pm = playerMap(e),
      SC = App.schoolColors(e),
      days = daysOf(e).length > 1 ? daysOf(e) : [];
    const map = new Map();
    e.practice.rounds.forEach((r) =>
      r.matches.forEach((m) => {
        const a = m.a.filter(Boolean),
          b = m.b.filter(Boolean);
        if (a.length !== 1 || b.length !== 1) return;
        const o = Core.pOutcome(e, m);
        if (!o.winner) return; // 終わった試合だけ数える(ダブルスの表と同じ。まだの試合を「試合」に数えない)
        [["a", a[0]], ["b", b[0]]].forEach(([sd, id]) => {
          if (!pm[id]) return;
          const x = map.get(id) || { p: pm[id], games: 0, w: 0, l: 0, day: {} };
          x.games++;
          if (o.winner) {
            const d = (x.day[r.day] = x.day[r.day] || { w: 0, l: 0 });
            if (o.winner === sd) (x.w++, d.w++);
            else (x.l++, d.l++);
          }
          map.set(id, x);
        });
      })
    );
    const rows = [...map.values()].filter((x) => App.qMatch(x.p) && (!sk || (x.p.school || "").trim() === sk));
    const k = ui.sSort && days.some((d) => "d" + d === ui.sSort) ? ui.sSort : "all";
    const getM = (x, kk) => (kk === "all" ? x : x.day[Number(kk.slice(1))] || { w: 0, l: 0 });
    sortRows(rows, k, getM);
    const groups = opt.byRank ? byRankRows(rows, (x) => x.p.level || null, k, getM) : [{ lv: undefined, rows }];
    const th = (key, label) =>
      opt.print ? `<th class="${k === key ? "sorted" : ""}">${label}</th>` : `<th class="${k === key ? "sorted" : ""}"><button class="th-sort" data-action="ssort" data-k="${key}">${label}${k === key ? " ▼" : ""}</button></th>`;
    return `<div class="table-wrap"><table class="stat-table rank-table wr-table"><thead><tr><th>順位</th><th>選手</th><th>試合</th>${th("all", days.length ? "全日" : "勝率")}${days.map((d) => th("d" + d, d + "日目")).join("")}</tr></thead><tbody>${
      groups
        .map((G) => (opt.byRank ? groupRow(G.lv, 4 + days.length, G.rows.length) : "") + G.rows
        .map(
          (x) =>
            `<tr class="sch-row ${SC.cls(x.p.school)}"><td class="num rk-no">${x.no == null ? "—" : x.no}</td><td class="c-name">${opt.print ? `<b>${rbp(x.p)}</b>` : `<button class="plink" data-action="pplayer" data-id="${x.p.id}">${rbp(x.p)}</button>`}<span class="pschool">${esc(x.p.school)}</span></td><td class="num">${x.games}</td>${cell(x, k === "all")}${days.map((d) => cell(getM(x, "d" + d), k === "d" + d)).join("")}</tr>`
        )
        .join(""))
        .join("") || `<tr><td colspan="${4 + days.length}" class="faint">${map.size ? "見つかりませんでした" : "終わったシングルスの試合は、まだありません(点数を入れると出ます)"}</td></tr>`
    }</tbody></table></div>`;
  }
  /* ダブルスのペアの勝率の一覧(全体・日ごと)。勝率の高い順 */
  function pairsTableHTML(e, opt = {}) {
    const sk = schOf(e),
      pm = playerMap(e),
      SC = App.schoolColors(e),
      days = daysOf(e).length > 1 ? daysOf(e) : [];
    const map = new Map();
    e.practice.rounds.forEach((r) =>
      r.matches.forEach((m) => {
        const o = Core.pOutcome(e, m);
        if (!o.winner || !Core.pFull(m)) return;
        ["a", "b"].forEach((sd) => {
          const ids = m[sd].filter(Boolean);
          if (ids.length !== 2 || !ids.every((id) => pm[id])) return;
          const key = ids.slice().sort().join("+");
          const x = map.get(key) || { ids, w: 0, l: 0, day: {} };
          const d = (x.day[r.day] = x.day[r.day] || { w: 0, l: 0 });
          if (o.winner === sd) (x.w++, d.w++);
          else (x.l++, d.l++);
          map.set(key, x);
        });
      })
    );
    const rows = [...map.values()].filter((x) => (!sk || hasSch(e, x.ids, sk)) && (!ui.q || x.ids.some((id) => App.qMatch(pm[id]))));
    const k = ui.pPairSort && (ui.pPairSort === "all" || days.some((d) => "d" + d === ui.pPairSort)) ? ui.pPairSort : "all";
    const getM = (x, kk) => (kk === "all" ? x : x.day[Number(kk.slice(1))] || { w: 0, l: 0 });
    sortRows(rows, k, getM);
    // ペアのランク: 登録ペア(前に組んだ2人)の値。なければ2人の平均
    const pairLv = (x) => {
      const v = Core.pairRank(e, x.ids[0], x.ids[1]);
      return v != null ? Math.round(v) : Math.min(5, Math.max(1, Math.round(((pm[x.ids[0]].level || 3) + (pm[x.ids[1]].level || 3)) / 2)));
    };
    const groups = opt.byRank ? byRankRows(rows, pairLv, k, getM) : [{ lv: undefined, rows }];
    const th = (key, label) =>
      opt.print ? `<th class="${k === key ? "sorted" : ""}">${label}</th>` : `<th class="${k === key ? "sorted" : ""}"><button class="th-sort" data-action="ppsort" data-k="${key}">${label}${k === key ? " ▼" : ""}</button></th>`;
    return `<div class="table-wrap"><table class="stat-table rank-table wr-table"><thead><tr><th>順位</th><th>ペア</th><th>試合</th>${th("all", days.length ? "全日" : "勝率")}${days.map((d) => th("d" + d, d + "日目")).join("")}</tr></thead><tbody>${
      groups
        .map((G) => (opt.byRank ? groupRow(G.lv, 4 + days.length, G.rows.length).replace("人</span>", "組</span>") : "") + G.rows
        .map(
          (x) =>
            `<tr class="sch-row ${SC.cls(pm[x.ids[0]].school)}"><td class="num rk-no">${x.no == null ? "—" : x.no}</td><td class="c-name"><b>${opt.print ? x.ids.map((id) => `<span data-pid="${id}">${rbp(pm[id])}</span>`).join("・") : `<button class="plink pair-link" data-action="ppair" data-ids="${x.ids.join("+")}">${x.ids.map((id) => `<span data-pid="${id}">${rbp(pm[id])}</span>`).join("・")}</button>`}</b><span class="pschool">${esc([...new Set(x.ids.map((id) => pm[id].school))].join("・"))}</span></td><td class="num">${x.w + x.l}</td>${cell(x, k === "all")}${days.map((d) => cell(getM(x, "d" + d), k === "d" + d)).join("")}</tr>`
        )
        .join(""))
        .join("") || `<tr><td colspan="${4 + days.length}" class="faint">${map.size ? "見つかりませんでした" : "終わったダブルスの試合は、まだありません(点数を入れると出ます)"}</td></tr>`
    }</tbody></table></div>`;
  }
  /* ダブルスの個人の勝率(1人ずつ): ペアを組み替えても、その人が出たダブルスの勝ち負けを全部まとめる(ペアの表の行を人ごとに足したもの)。
     数えるのはペアの表と同じ試合(勝敗がついた・2人どうしの側)。列: 組んだ人数・試合・全日・日ごと。ランクは opt.byRank のときだけグループに使う(列には出さない) */
  function doublesIndivTableHTML(e, opt = {}) {
    const sk = schOf(e),
      pm = playerMap(e),
      SC = App.schoolColors(e),
      days = daysOf(e).length > 1 ? daysOf(e) : [];
    const map = new Map();
    e.practice.rounds.forEach((r) =>
      r.matches.forEach((m) => {
        const o = Core.pOutcome(e, m);
        if (!o.winner || !Core.pFull(m)) return;
        ["a", "b"].forEach((sd) => {
          const ids = m[sd].filter(Boolean);
          if (ids.length !== 2 || !ids.every((id) => pm[id])) return;
          ids.forEach((id, i) => {
            const x = map.get(id) || { p: pm[id], w: 0, l: 0, day: {}, mates: new Set() };
            const d = (x.day[r.day] = x.day[r.day] || { w: 0, l: 0 });
            if (o.winner === sd) (x.w++, d.w++);
            else (x.l++, d.l++);
            x.mates.add(ids[1 - i]);
            map.set(id, x);
          });
        });
      })
    );
    const rows = [...map.values()].filter((x) => App.qMatch(x.p) && (!sk || (x.p.school || "").trim() === sk));
    const k = ui.diSort && days.some((d) => "d" + d === ui.diSort) ? ui.diSort : "all";
    const getM = (x, kk) => (kk === "all" ? x : x.day[Number(kk.slice(1))] || { w: 0, l: 0 });
    sortRows(rows, k, getM);
    const groups = opt.byRank ? byRankRows(rows, (x) => x.p.level || null, k, getM) : [{ lv: undefined, rows }];
    const th = (key, label) =>
      opt.print ? `<th class="${k === key ? "sorted" : ""}">${label}</th>` : `<th class="${k === key ? "sorted" : ""}"><button class="th-sort" data-action="disort" data-k="${key}">${label}${k === key ? " ▼" : ""}</button></th>`;
    const cols = 5 + days.length;
    return `<div class="table-wrap"><table class="stat-table rank-table wr-table di-table"><thead><tr><th>順位</th><th>選手</th><th>組んだ人</th><th>試合</th>${th("all", days.length ? "全日" : "勝率")}${days.map((d) => th("d" + d, d + "日目")).join("")}</tr></thead><tbody>${
      groups
        .map((G) => (opt.byRank ? groupRow(G.lv, cols, G.rows.length) : "") + G.rows
        .map(
          (x) =>
            `<tr class="sch-row ${SC.cls(x.p.school)}"><td class="num rk-no">${x.no == null ? "—" : x.no}</td><td class="c-name">${opt.print ? `<b><span data-pid="${x.p.id}">${rbp(x.p)}</span></b>` : `<button class="plink" data-action="pplayer" data-id="${x.p.id}"><span data-pid="${x.p.id}">${rbp(x.p)}</span></button>`}<span class="pschool">${esc(x.p.school)}</span></td><td class="num">${x.mates.size}人</td><td class="num">${x.w + x.l}</td>${cell(x, k === "all")}${days.map((d) => cell(getM(x, "d" + d), k === "d" + d)).join("")}</tr>`
        )
        .join(""))
        .join("") || `<tr><td colspan="${cols}" class="faint">${map.size ? "見つかりませんでした" : "終わったダブルスの試合は、まだありません(点数を入れると出ます)"}</td></tr>`
    }</tbody></table></div>`;
  }
  const sortBar = (e, withLevel) => {
    const k = curSort(e, withLevel);
    return `<div class="row sort-bar"><span class="faint">並び順(勝率の高い順)</span><div class="seg">${[...sortKeys(e), ...(withLevel ? [["level", "ランク"]] : [])]
      .map(([x, l]) => `<button class="${k === x ? "on" : ""}" data-action="psort" data-k="${x}">${l}</button>`)
      .join("")}</div></div>`;
  };
  /* 顧問・コーチ(ほかの学校)の画面で出す成績: 選手とペアの勝率の一覧 */
  App.sheetHTML = sheetHTML;
  /* 選手の画面の「勝率」: シングルス・ダブルスの勝率の表(ランクは絶対に出さない・ランク別にもしない) */
  App.studentWinHTML = (e) => {
    const strip = (h) => h.replace(/<button class="th-sort"[^>]*>([\s\S]*?)<\/button>/g, "$1").replace(/<button class="plink[^"]*"[^>]*>([\s\S]*?)<\/button>/g, "$1");
    return `<section class="card stack"><h2 style="margin:0">シングルスの勝率</h2>${strip(singlesTableHTML(e, { print: true }))}</section><section class="card stack"><h2 style="margin:0">ダブルスの勝率</h2>${strip(pairsTableHTML(e, { print: true }))}</section>`;
  };
  App.coachStatsHTML = (e) =>
    `${sortBar(e, false)}${playersTableHTML(e)}<h3 style="margin:8px 0 0">ダブルスのペア</h3>${pairsTableHTML(e)}`;
  function rankTableHTML(e) {
    const sk = schOf(e),
      SC = App.schoolColors(e),
      days = daysOf(e),
      dayCols = days.length > 1 ? days : [];
    const rows = rankRows(e).filter((r) => App.qMatch(r.p) && (!sk || (r.p.school || "").trim() === sk));
    const dayCell = (r, d) => {
      const x = r.day && r.day[d];
      return `<td class="num">${x && x.w + x.l ? `${x.w}勝${x.l}敗<br><small>${x.rate}%</small>` : "—"}</td>`;
    };
    return `<div class="table-wrap"><table class="stat-table rank-table"><thead><tr><th>順位</th><th>選手</th><th>試合</th><th>勝敗</th><th>勝率(全体)</th><th>シングルス</th><th>ダブルス</th>${dayCols.map((d) => `<th>${d}日目</th>`).join("")}</tr></thead><tbody>${
      rows
        .map(
          (r) =>
            `<tr class="sch-row ${SC.cls(r.p.school)}"><td class="num rk-no">${r.no == null ? "—" : r.no}</td><td class="c-name"><button class="plink" data-action="pplayer" data-id="${r.p.id}">${esc(r.p.name)}</button><span class="pschool">${esc(r.p.school)}</span></td><td class="num">${r.games}</td><td class="num">${r.w}勝${r.l}敗</td><td class="num"><b>${r.rate == null ? "—" : r.rate + "%"}</b></td><td class="num">${wl(r.k.s)}<br><small>${pct(r.k.s)}</small></td><td class="num">${wl(r.k.d)}<br><small>${pct(r.k.d)}</small></td>${dayCols.map((d) => dayCell(r, d)).join("")}</tr>`
        )
        .join("") || `<tr><td colspan="${7 + dayCols.length}" class="faint">見つかりませんでした</td></tr>`
    }</tbody></table></div>`;
  }
  function playerPageHTML(e, id) {
    const p = playerMap(e)[id];
    if (!p) return "";
    const st = pStatsOf(e, id);
    const rows = e.practice.rounds
      .map((r, ri) => {
        const m = r.matches.find((x) => x.a.includes(id) || x.b.includes(id));
        if (!m)
          return `<tr><td>${Core.roundTitle(e, ri)}</td><td colspan="3" class="faint">${r.rest.includes(id) ? "休み" : "待機"}</td></tr>`;
        const s = m.a.includes(id) ? "a" : "b",
          o = Core.pOutcome(e, m),
          mate = m[s].filter((x) => x && x !== id),
          opp = m[s === "a" ? "b" : "a"].filter(Boolean);
        return `<tr><td style="white-space:nowrap">${Core.roundTitle(e, ri)}</td><td>${mate.length ? `ペア ${esc(mate.map((x) => pn(e, x)).join(""))}<br>` : ""}vs ${esc(opp.map((x) => pn(e, x)).join("・"))}<br><span class="pschool">${esc(sideSch(e, opp))}</span></td><td class="num" style="white-space:nowrap">${m.g
          .filter((x) => x[0] != null || x[1] != null)
          .map(([x, y]) => (s === "a" ? `${x ?? ""}-${y ?? ""}` : `${y ?? ""}-${x ?? ""}`))
          .join("<br>")}</td><td>${o.winner ? (o.winner === s ? `<span class="chip chip-ok">勝ち</span>` : `<span class="chip">負け</span>`) : ""}</td></tr>`;
      })
      .join("");
    return `<div class="modal-bg" data-action="pplayer-close-bg"><div class="modal stack"><div class="card-head" style="margin:0"><div><h2>${rbp(p)}</h2><p class="faint">${esc(p.school)}<span class="rk"> · ランク ${p.level}</span></p></div><button class="btn btn-ghost btn-sm" data-action="pplayer-close">閉じる</button></div>
    <div class="row"><span class="chip">${st.games}試合${st.w + st.l !== st.games ? `(終わった ${st.w + st.l})` : ""}</span><span class="chip chip-ok">${st.w}勝</span><span class="chip">${st.l}敗</span><span class="chip chip-live">勝率 ${st.rate == null ? "—" : st.rate + "%"}</span></div>
    ${(() => {
      const k = kindStats(e)[id] || KS0;
      return `<div class="kind-rates"><span><b>シングルス</b>${wl(k.s)} · ${pct(k.s)}</span><span><b>ダブルス</b>${wl(k.d)} · ${pct(k.d)}</span></div>`;
    })()}
    ${
      Core.pStats(e).days.length > 1
        ? `<div class="faint">${Core.pStats(e)
            .days.map(
              (d) =>
                `${d}日目 ${st.day[d].rate == null ? "—" : st.day[d].rate + "%"}${st.day[d].delta != null ? ` (${st.day[d].delta > 0 ? "+" : ""}${st.day[d].delta})` : ""}`
            )
            .join(" / ")}</div>`
        : ""
    }
    <div class="table-wrap"><table><tbody>${rows || `<tr><td class="faint">まだ回転がありません</td></tr>`}</tbody></table></div></div></div>`;
  }

  /* ペアごとのページ(ダブルスの勝率でペアの名前を押すと開く): その2人で組んだ試合の相手・点数・勝ち負け */
  function pairPageHTML(e, key) {
    const pm = playerMap(e),
      ids = String(key || "").split("+").filter((id) => pm[id]);
    if (ids.length !== 2) return "";
    const same = (side) => {
      const x = side.filter(Boolean);
      return x.length === 2 && ids.every((id) => x.includes(id));
    };
    let w = 0,
      l = 0,
      games = 0;
    const rows = [];
    e.practice.rounds.forEach((r, ri) =>
      r.matches.forEach((m) => {
        const s = same(m.a) ? "a" : same(m.b) ? "b" : "";
        if (!s) return;
        games++;
        const o = Core.pOutcome(e, m),
          opp = m[s === "a" ? "b" : "a"].filter(Boolean);
        if (o.winner && Core.pFull(m)) o.winner === s ? w++ : l++;
        const score = (m.g || [])
          .filter((x) => x[0] != null || x[1] != null)
          .map(([x, y]) => (s === "a" ? `${x ?? ""}-${y ?? ""}` : `${y ?? ""}-${x ?? ""}`))
          .join("<br>"); // 1ゲームずつ行を分ける(スマホで点数の途中で折り返さない)
        rows.push(
          `<tr><td style="white-space:nowrap">${Core.roundTitle(e, ri)}</td><td>vs ${opp.map((x) => `<button class="plink" data-action="pplayer" data-id="${x}">${pnr(e, x)}</button>`).join("・") || `<span class="faint">(空き)</span>`}<br><span class="pschool">${esc(sideSch(e, opp))}</span></td><td class="num" style="white-space:nowrap">${score}</td><td>${o.winner ? (o.winner === s ? `<span class="chip chip-ok">勝ち</span>` : `<span class="chip">負け</span>`) : ""}</td></tr>`
        );
      })
    );
    const rate = w + l ? Math.round((w / (w + l)) * 100) + "%" : "—";
    return `<div class="modal-bg" data-action="ppair-close-bg"><div class="modal stack"><div class="card-head" style="margin:0"><div><h2>${ids.map((id) => rbp(pm[id])).join("・")}</h2><p class="faint">${esc([...new Set(ids.map((id) => pm[id].school).filter(Boolean))].join("・"))}</p></div><button class="btn btn-ghost btn-sm" data-action="ppair-close">閉じる</button></div>
    <div class="row"><span class="chip">${games}試合${w + l !== games ? `(終わった ${w + l})` : ""}</span><span class="chip chip-ok">${w}勝</span><span class="chip">${l}敗</span><span class="chip chip-live">勝率 ${rate}</span></div>
    <div class="table-wrap"><table><tbody>${rows.join("") || `<tr><td class="faint">このペアの試合はまだありません</td></tr>`}</tbody></table></div></div></div>`;
  }

  /* ---------- 成績 ---------- */
  /* 対戦結果表(紙の形): 試合番号・回転・選手番号・ランク・選手名/学校・得点・相手側の同じ列。勝った側の名前の欄と得点は赤く「勝ち」 */
  function sheetRows(e) {
    const out = [],
      hist = {};
    e.practice.rounds.forEach((r, ri) => {
      const H = hist[ri] || (hist[ri] = Core.pHistory(e, ri));
      r.matches.forEach((m, mi) => {
        const o = Core.pOutcome(e, m);
        const dup = m.a.every(Boolean) && m.b.every(Boolean) && !!H.met[Core.matchKey(m.a, m.b)];
        out.push({ r, ri, m, mi, o, dup });
      });
    });
    return out;
  }
  function nameCellHTML(e, ids, win, SC, side = "") {
    const pm = playerMap(e),
      list = ids.filter(Boolean);
    return `<td class="sh-name ${side} ${win ? "sh-winname" : ""}">${win ? `<span class="sh-winmark">勝ち</span>` : ""}${list.map((id) => `<b><button class="plink ${SC.cls(pm[id].school)}" data-action="pplayer" data-id="${id}">${rbp(pm[id])}</button></b>`).join("")}<span class="pschool">${esc(sideSch(e, list))}</span></td>`;
  }
  /* opt.noRank: ランクの列を出さない(PDF・選手の画面。保護者や選手に渡すので、絶対に出さない)
     opt.only: 出す試合(Set)。試合番号は、回転の中の番号のまま
     opt.q / opt.sk: 絞り込み(選手の画面は顧問・コーチの画面とは別の検索を使う) */
  function sheetHTML(e, opt = {}) {
    const sk = opt.sk !== undefined ? opt.sk : schOf(e),
      qq = opt.q !== undefined ? opt.q : ui.q,
      qm = (p) => {
        if (!qq) return true;
        const n = (x) => String(x || "").normalize("NFKC").toLowerCase().replace(/\s+/g, "");
        return n(p.name).includes(n(qq)) || n(p.school).includes(n(qq));
      },
      noRank = !!opt.noRank,
      rows = sheetRows(e).filter((x) => (!opt.roundId || x.r.id === opt.roundId) && (!opt.only || opt.only.has(x.m))),
      SC = App.schoolColors(e),
      pm = playerMap(e),
      no = playerNo(e);
    let last = -1;
    const body = rows
      .filter((x) => !qq || x.m.a.concat(x.m.b).some((id) => id && (opt.q !== undefined ? qm(pm[id]) : App.qMatch(pm[id]))))
      .filter((x) => !sk || hasSch(e, x.m.a.concat(x.m.b), sk))
      .map(({ r, ri, m: m0, mi, o: o0, dup }) => {
        const fl = flipFor(e, m0, sk),
          m = fl ? { ...m0, a: m0.b, b: m0.a, g: m0.g.map((x) => [x[1], x[0]]) } : m0,
          o = fl ? { ...o0, winner: o0.winner === "a" ? "b" : o0.winner === "b" ? "a" : o0.winner, ga: o0.gb, gb: o0.ga } : o0;
        const head =
          ri !== last
            ? ((last = ri),
              `<tr class="sh-round"><td colspan="${noRank ? 6 : 8}">${r.day}日目 ${Core.roundNo(e, ri)}回転目 · ${kindLabel(r)}</td></tr>`)
            : "";
        const gs = m.g.slice(0, e.games).filter((x) => x[0] != null || x[1] != null);
        // 取ったゲーム数(2−1 など)をいちばん上に大きく。数え方は「対戦」「成績」の画面と同じ(Core.pOutcome):
        // 終わったゲームを1ゲーム目から順に。勝負がついたあとのゲームや、前のゲームが空いているゲームは数えない
        const ga = o.ga || 0,
          gb = o.gb || 0,
          tot = gs.length ? `<div class="sh-tot"><b class="${ga > gb ? "w" : ""}">${ga}</b><i>−</i><b class="${gb > ga ? "w" : ""}">${gb}</b></div>` : "";
        const sc = gs.length
          ? tot + gs
              .map(
                ([x, y]) =>
                  `<div class="sh-g"><span class="${x > y ? "w" : ""}">${x ?? ""}</span><i>−</i><span class="${y > x ? "w" : ""}">${y ?? ""}</span></div>`
              )
              .join("")
          : o.winner
            ? `<div class="sh-g"><span class="${o.winner === "a" ? "w" : ""}">${o.winner === "a" ? "勝" : "負"}</span><i>−</i><span class="${o.winner === "b" ? "w" : ""}">${o.winner === "b" ? "勝" : "負"}</span></div>`
            : `<span class="sh-yet">まだ</span>`;
        const lv = (ids) => rankCell(e, ids);
        return `${head}<tr class="sh-m"><td class="num sh-no">${mi + 1}${dup ? `<small class="sh-dup">かぶり</small>` : ""}</td><td class="num sh-rd">${Core.roundNo(e, ri)}</td><td class="sh-gap" aria-hidden="true"></td>${noRank ? "" : `<td class="num rk">${lv(m.a)}</td>`}${nameCellHTML(e, m.a, o.winner === "a", SC, "sh-a")}<td class="sh-sc num">${sc}</td>${nameCellHTML(e, m.b, o.winner === "b", SC, "sh-b")}${noRank ? "" : `<td class="num rk">${lv(m.b)}</td>`}</tr>`;
      })
      .join("");
    return `    
    <div class="table-wrap"><table class="sheet"><thead><tr><th>試合<br>番号</th><th>回転</th><th class="sh-gap" aria-hidden="true"></th>${noRank ? "" : `<th class="rk">ランク</th>`}<th>選手名<br>学校名</th><th>得点</th><th>選手名<br>学校名</th>${noRank ? "" : `<th class="rk">ランク</th>`}</tr></thead><tbody>${body || `<tr><td colspan="${noRank ? 6 : 8}" class="faint">${qq || sk ? "見つかりませんでした" : "まだ試合がありません"}</td></tr>`}</tbody></table></div>`;
  }
  function listHTML(e) {
    const st = Core.pStats(e),
      SC = App.schoolColors(e),
      rs = e.practice.rounds,
      maxG = Math.max(0, ...st.rows.map((r) => r.games));
    const sk0 = schOf(e),
      ks = kindStats(e);
    let rows = st.rows.filter((r) => App.qMatch(r.p) && (!sk0 || (r.p.school || "").trim() === sk0));
    const bySch = (a, b) => (a.p.school || "").trim().localeCompare((b.p.school || "").trim(), "ja");
    rows.sort((a, b) => bySch(a, b) || sortIn(a, b));
    function sortIn(a, b) {
      return (
        ui.pSort === "rate"
          ? (a, b) => (b.rate ?? -1) - (a.rate ?? -1) || b.games - a.games
          : ui.pSort === "few"
            ? (a, b) => a.games - b.games || b.p.level - a.p.level
            : (a, b) => b.p.level - a.p.level || a.p.name.localeCompare(b.p.name, "ja")
      )(a, b);
    }
    const few = st.rows.filter((r) => maxG - r.games >= 2).length;
    const pairs = Core.pairStats(e).filter((p) => !sk0 || hasSch(e, p.ids, sk0)).sort(
      (a, b) =>
        sideSch(e, a.ids).localeCompare(sideSch(e, b.ids), "ja") || (b.rate ?? -1) - (a.rate ?? -1) || b.games - a.games
    );
    return `<div class="row"><div class="seg">${[
      ["level", "ランク順"],
      ["rate", "勝率順"],
      ["few", "試合数の少ない順"],
    ]
      .map(([k, l]) => `<button class="${ui.pSort === k ? "on" : ""}" data-action="psort" data-k="${k}">${l}</button>`)
      .join("")}</div></div>
    ${few ? `<div class="confirm"><b>試合数が少ない人が ${few}人います</b>(最多より2試合以上少ない)。</div>` : ""}
    <div class="table-wrap"><table class="stat-table"><thead><tr><th>選手</th><th class="rk">ランク</th><th>試合</th><th>勝</th><th>敗</th><th>勝率</th><th>シングルス</th><th>ダブルス</th>${st.days.map((d) => `<th>${d}日目</th>`).join("")}${rs.map((r, i) => `<th>${st.days.length > 1 ? `<small>${r.day}日目</small><br>` : ""}${Core.roundNo(e, i)}</th>`).join("")}</tr></thead><tbody>${rows
      .map((r, i) => {
        const sk = (r.p.school || "").trim(),
          head =
            i === 0 || sk !== (rows[i - 1].p.school || "").trim()
              ? `<tr class="school-head ${SC.cls(r.p.school)}"><td colspan="${8 + st.days.length + rs.length}"><b>${esc(sk || "学校なし")}</b> <span class="faint">${rows.filter((x) => (x.p.school || "").trim() === sk).length}人</span></td></tr>`
              : "";
        return `${head}<tr class="sch-row ${SC.cls(r.p.school)}"><td class="c-name"><button class="plink" data-action="pplayer" data-id="${r.p.id}">${esc(r.p.name)}</button><span class="pschool">${esc(r.p.school)}</span></td><td class="num rk">${r.p.level}</td><td class="num">${r.games}</td><td class="num">${r.w}</td><td class="num">${r.l}</td><td class="num">${r.rate == null ? "—" : r.rate + "%"}</td><td class="num">${wl((ks[r.p.id] || KS0).s)}<br>${pct((ks[r.p.id] || KS0).s)}</td><td class="num">${wl((ks[r.p.id] || KS0).d)}<br>${pct((ks[r.p.id] || KS0).d)}</td>${st.days.map((d) => `<td class="num">${r.day[d].rate == null ? "—" : r.day[d].rate + "%"}${r.day[d].delta != null ? `<span class="pdelta ${r.day[d].delta > 0 ? "up" : r.day[d].delta < 0 ? "down" : ""}">${r.day[d].delta > 0 ? "+" : ""}${r.day[d].delta}</span>` : ""}</td>`).join("")}${r.byR.map((b) => `<td style="text-align:center">${b === "play" ? "●" : b === "rest" ? "休" : "未"}</td>`).join("")}</tr>`;
      })
      .join("")}</tbody></table></div>
    ${
      pairs.length
        ? `<h3 style="margin-top:8px">ペアごとの成績</h3><div class="table-wrap"><table class="stat-table"><thead><tr><th>ペア</th><th>試合</th><th>勝</th><th>敗</th><th>勝率</th></tr></thead><tbody>${pairs
            .map((p, i) => {
              const sk = sideSch(e, p.ids),
                one = playerMap(e)[p.ids[0]],
                head =
                  i === 0 || sk !== sideSch(e, pairs[i - 1].ids)
                    ? `<tr class="school-head ${sk.includes("・") ? "" : SC.cls(one && one.school)}"><td colspan="5"><b>${esc(sk || "学校なし")}</b> <span class="faint">${pairs.filter((x) => sideSch(e, x.ids) === sk).length}組</span></td></tr>`
                    : "";
              return `${head}<tr class="sch-row ${sk.includes("・") ? "" : SC.cls(one && one.school)}"><td class="c-name">${p.ids.map((id) => pnr(e, id)).join("・")}<span class="pschool">${esc(sideSch(e, p.ids))}</span></td><td class="num">${p.games}</td><td class="num">${p.w}</td><td class="num">${p.l}</td><td class="num">${p.rate == null ? "—" : p.rate + "%"}</td></tr>`;
            })
            .join("")}</tbody></table></div>`
        : ""
    }`;
  }
  /* ---------- 成績(画面用) ----------
   「対戦」の画面と同じ見た目:回転ごと・学校ごとのカード、①の番号、種目の印、名前と点数の並び。
   紙の形(sheetHTML / listHTML / rankTableHTML)は、PDFで保存のときに使う */
  const gameLines = (e, m, flip) =>
    m.g
      .slice(0, e.games)
      .filter((x) => x[0] != null || x[1] != null)
      .map(([x, y]) => (flip ? [y, x] : [x, y]));
  function stSideHTML(e, ids, SC, no, cls, meta) {
    const pm = playerMap(e),
      list = ids.filter((id) => id && pm[id]);
    const one = list.length && !sideSch(e, list).includes("・") ? pm[list[0]] : null;
    return `<div class="st-side ${cls} ${one ? SC.cls(one.school) : ""}"><div class="st-names">${list.map((id) => `<button class="plink" data-action="pplayer" data-id="${id}">${rbp(pm[id])}</button>`).join(`<i>・</i>`) || `<span class="faint">(空き)</span>`}</div><span class="st-meta">${esc(sideSch(e, list))}${list.length ? `<span class="st-extra"> · No.${list.map((id) => no[id]).join("・")} · ランク${rankCell(e, list)}</span>` : ""}${meta || ""}</span></div>`;
  }
  // 「対戦」の画面の点数と同じ形: 上に1ゲームずつ(第1ゲーム 8 - 15)、線の下に取ったゲーム数を大きく(勝った方が赤)
  function stScoreHTML(e, ga, gb, lines, state) {
    const many = e.games > 1;
    const small = lines
      .map(([x, y], g) => `<span class="gl ${many ? "" : "one"}">${many ? `<small>第${g + 1}<span class="st-gw">ゲーム</span></small>` : ""}<b>${x ?? ""}</b><i>-</i><b>${y ?? ""}</b></span>`)
      .join("");
    // 1ゲーム制は点数の行だけで分かるので、下の大きい数字は出さない(点数なしで勝ち負けだけのときは「勝 − 負」)
    const done = state === "a" || state === "b",
      big =
        state === "none"
          ? `<b class="st-none">—</b>`
          : !many && small
            ? ""
            : !many && done
              ? `<span class="pst"><span class="${state === "a" ? "w" : ""}">${state === "a" ? "勝" : "負"}</span> − <span class="${state === "b" ? "w" : ""}">${state === "b" ? "勝" : "負"}</span></span>`
              : `<span class="pst"><span class="${state === "a" ? "w" : ""}">${ga}</span> − <span class="${state === "b" ? "w" : ""}">${gb}</span></span>`;
    return `<div class="st-score ${state === "live" ? "is-live" : ""}">${small ? `<span class="glines num">${small}</span>` : ""}${big ? (small ? `<span class="gtotal">${big}</span>` : big) : ""}${state === "live" ? `<em>試合中</em>` : ""}</div>`;
  }
  function stDayTabs(e) {
    const days = daysOf(e);
    if (days.length < 2) return "";
    const sd = days.includes(ui.sDay) ? ui.sDay : "all";
    return `<div class="day-tabs" role="tablist" aria-label="日の切り替え">${[["all", "全日程", e.practice.rounds.length], ...days.map((d) => [d, `${d}日目`, e.practice.rounds.filter((r) => r.day === d).length])].map(([d, l, n]) => `<button role="tab" aria-selected="${sd === d}" class="day-tab ${sd === d ? "on" : ""}" data-action="sday" data-d="${d}">${l}<small>${n}回転</small></button>`).join("")}</div>`;
  }
  function sheetViewHTML(e) {
    const SC = App.schoolColors(e),
      pm = playerMap(e),
      no = playerNo(e),
      days = daysOf(e),
      sk = schOf(e),
      sd = days.includes(ui.sDay) ? ui.sDay : "all";
    const cards = e.practice.rounds
      .map((r, ri) => {
        if (sd !== "all" && r.day !== sd) return "";
        const H = Core.pHistory(e, ri);
        const rows = r.matches
          .map((m, mi) => {
            if (ui.q && !m.a.concat(m.b).some((id) => id && pm[id] && App.qMatch(pm[id]))) return "";
            if (sk && !hasSch(e, m.a.concat(m.b), sk)) return "";
            const fl = flipFor(e, m, sk),
              o0 = Core.pOutcome(e, m),
              o = fl ? { ...o0, winner: o0.winner === "a" ? "b" : o0.winner === "b" ? "a" : o0.winner, ga: o0.gb, gb: o0.ga } : o0,
              live = isLive(o0, m),
              A_ = fl ? m.b : m.a,
              B_ = fl ? m.a : m.b,
              dbl = m.a.length === 2 || m.b.length === 2;
            const dup = m.a.every(Boolean) && m.b.every(Boolean) && !!H.met[Core.matchKey(m.a, m.b)];
            const quick = o.winner && !m.g.some((x) => x[0] != null || x[1] != null),
              need = e.games === 1 ? 1 : 2;
            const ga = quick ? (o.winner === "a" ? need : 0) : o.ga || 0,
              gb = quick ? (o.winner === "b" ? need : 0) : o.gb || 0;
            const state = o.winner || (live ? "live" : "none");
            return `<div class="st-row ${o.winner ? "is-done" : live ? "is-live" : ""}"><span class="st-no">${CIRC[mi] || mi + 1}</span><span class="st-kind"><span class="kind ${dbl ? "k-dbl" : "k-sgl"}">${dbl ? "ダブルス" : "シングルス"}</span>${dup ? `<span class="chip" style="background:var(--arc-2-soft);color:var(--arc-2)">かぶり</span>` : ""}</span>${stSideHTML(e, A_, SC, no, `a ${o.winner === "a" ? "win" : ""}`, o.winner === "a" ? `<span class="st-win">勝ち</span>` : "")}${stScoreHTML(e, ga, gb, gameLines(e, m, fl), state)}${stSideHTML(e, B_, SC, no, `b ${o.winner === "b" ? "win" : ""}`, o.winner === "b" ? `<span class="st-win">勝ち</span>` : "")}</div>`;
          })
          .join("");
        if (!rows) return "";
        const done = r.matches.filter((m) => Core.pOutcome(e, m).winner).length;
        return `<section class="card st-card"><div class="card-head"><div><h2>${Core.roundNo(e, ri)}回転目</h2><p class="faint">${days.length > 1 ? `${r.day}日目 · ` : ""}${kindLabel(r)} · ${r.matches.length}試合 · ${done}/${r.matches.length} 終了</p></div>${done === r.matches.length && r.matches.length ? `<span class="chip chip-ok">全試合終了</span>` : ""}</div><div class="st-list">${rows}</div></section>`;
      })
      .join("");
    return `${stDayTabs(e)}${cards || `<section class="card"><p class="faint" style="margin:0">${ui.q ? "見つかりませんでした" : "まだ試合がありません"}</p></section>`}`;
  }
  function rateBar(rate) {
    return `<span class="st-rate"><b>${rate == null ? "—" : rate + "%"}</b><span class="st-bar"><i style="width:${rate || 0}%"></i></span></span>`;
  }
  function listViewHTML(e) {
    const st = Core.pStats(e),
      SC = App.schoolColors(e),
      rs = e.practice.rounds,
      maxG = Math.max(0, ...st.rows.map((r) => r.games));
    const sortIn =
      ui.pSort === "rate"
        ? (a, b) => (b.rate ?? -1) - (a.rate ?? -1) || b.games - a.games
        : ui.pSort === "few"
          ? (a, b) => a.games - b.games || b.p.level - a.p.level
          : (a, b) => b.p.level - a.p.level || a.p.name.localeCompare(b.p.name, "ja");
    const sk0 = schOf(e),
      ks = kindStats(e);
    const rows = st.rows.filter((r) => App.qMatch(r.p) && (!sk0 || (r.p.school || "").trim() === sk0));
    const schools = [...new Set(rows.map((r) => (r.p.school || "").trim()))].sort((a, b) => a.localeCompare(b, "ja"));
    const few = st.rows.filter((r) => maxG - r.games >= 2).length;
    const dots = (r) =>
      `<span class="st-dots">${r.byR.map((b, i) => `<i class="${b}" title="${Core.roundTitle(e, i)}:${b === "play" ? "出場" : b === "rest" ? "休み" : "未"}">${b === "play" ? "" : b === "rest" ? "休" : ""}</i>`).join("")}</span>`;
    const dayTxt = (r) =>
      st.days.length > 1
        ? `<span class="st-days">${st.days.map((d) => `${d}日目 ${r.day[d].rate == null ? "—" : r.day[d].rate + "%"}${r.day[d].delta != null && r.day[d].delta !== 0 ? `<em class="${r.day[d].delta > 0 ? "up" : "down"}">${r.day[d].delta > 0 ? "+" : ""}${r.day[d].delta}</em>` : ""}`).join("　")}</span>`
        : "";
    const cards = schools
      .map((sk) => {
        const list = rows.filter((r) => (r.p.school || "").trim() === sk).sort(sortIn);
        const g = list.reduce((t, r) => t + r.w + r.l, 0),
          w = list.reduce((t, r) => t + r.w, 0),
          tk = list.reduce(
            (t, r) => {
              const k = ks[r.p.id] || KS0;
              return { s: { w: t.s.w + k.s.w, l: t.s.l + k.s.l }, d: { w: t.d.w + k.d.w, l: t.d.l + k.d.l } };
            },
            { s: { w: 0, l: 0 }, d: { w: 0, l: 0 } }
          );
        return `<section class="card st-card st-school ${SC.cls(sk)}"><div class="card-head"><div><h2>${esc(sk || "学校なし")}</h2><p class="faint">${list.length}人 · ${w}勝${g - w}敗${g ? ` · 勝率 ${Math.round((w / g) * 100)}%` : ""}${kindTxt(tk) ? `<br>${kindTxt(tk)}` : ""}</p></div></div>
      <div class="st-plist" style="--nr:${rs.length}"><div class="st-phead"><span>選手</span><span class="rk">ランク</span><span>試合</span><span>勝敗</span><span>勝率</span><span>出場</span></div>
      ${list.map((r) => `<div class="st-prow ${maxG - r.games >= 2 ? "is-few" : ""}"><span class="st-pname"><button class="plink" data-action="pplayer" data-id="${r.p.id}">${esc(r.p.name)}</button>${kindTxt(ks[r.p.id] || KS0) ? `<span class="st-days">${kindTxt(ks[r.p.id] || KS0)}</span>` : ""}${dayTxt(r)}</span><span class="st-lv">${App.levelBar(r.p.level)}</span><span class="st-games"><b>${r.games}</b>試合</span><span class="st-wl">${r.w}勝${r.l}敗</span>${rateBar(r.rate)}${dots(r)}</div>`).join("")}</div></section>`;
      })
      .join("");
    const pairs = Core.pairStats(e)
      .filter((p) => !ui.q || p.ids.some((id) => playerMap(e)[id] && App.qMatch(playerMap(e)[id])))
      .filter((p) => !sk0 || hasSch(e, p.ids, sk0))
      .sort(
        (a, b) =>
          sideSch(e, a.ids).localeCompare(sideSch(e, b.ids), "ja") ||
          (b.rate ?? -1) - (a.rate ?? -1) ||
          b.games - a.games
      );
    const pairCard = pairs.length
      ? `<section class="card st-card"><div class="card-head"><div><h2>ペアごとの成績</h2><p class="faint">${pairs.length}組</p></div></div><div class="st-plist st-pairs"><div class="st-phead"><span>ペア</span><span>試合</span><span>勝敗</span><span>勝率</span></div>${pairs
          .map((p) => {
            const one = playerMap(e)[p.ids[0]],
              sk = sideSch(e, p.ids);
            return `<div class="st-prow ${sk.includes("・") ? "" : SC.cls(one && one.school)}"><span class="st-pname">${p.ids.map((id) => `<button class="plink" data-action="pplayer" data-id="${id}">${pnr(e, id)}</button>`).join("・")}<span class="pschool">${esc(sk)}</span></span><span class="st-games"><b>${p.games}</b>試合</span><span class="st-wl">${p.w}勝${p.l}敗</span>${rateBar(p.rate)}</div>`;
          })
          .join("")}</div></section>`
      : "";
    return `${few ? `<div class="confirm"><b>試合数が少ない人が ${few}人います</b>(最多より2試合以上少ない人は、行がオレンジです)。</div>` : ""}${cards || `<section class="card"><p class="faint" style="margin:0">見つかりませんでした</p></section>`}${pairCard}`;
  }
  /* 勝率の並べ方(作った先生の画面だけ): ランク別 / 勝率の順。PDFも選んだほうで出る。
     「ランクを隠す」のときは、いつも勝率の順(ランク別のまとまりで、だれがどのランクかわかってしまうため) */
  const wrM = () => (App.hideRk ? "rate" : ui.wrMode);
  const wrModeSeg = () =>
    App.hideRk
      ? `<div class="wr-mode"><button class="btn btn-primary btn-sm" data-action="print-practice">PDFにする</button></div>`
      : `<div class="wr-mode"><span class="faint">並べ方</span><div class="seg">${[["rank", "ランク別"], ["rate", "勝率の順"]].map(([k, l]) => `<button class="${(wrM() === "rate" ? "rate" : "rank") === k ? "on" : ""}" data-action="wr-mode" data-m="${k}">${l}</button>`).join("")}</div><button class="btn btn-primary btn-sm" data-action="print-practice">この並べ方でPDFにする</button></div>`;
  /* PDFにする日(成績の「対戦結果」)。回転がある日だけ。選んだ日がなくなっていたら全日程 */
  const pdfDays = (e) => [...new Set(e.practice.rounds.map((r) => r.day || 1))].sort((a, b) => a - b);
  const pdfDayOf = (e) => (ui.sheetDay && pdfDays(e).includes(ui.sheetDay) ? ui.sheetDay : null);
  function pstatsHTML(e) {
    if (!e.practice.rounds.length)
      return `<section class="card empty"><h2>まだ回転がありません</h2><p class="muted">「対戦」のタブで回転を作ると、ここに成績が出ます。</p><button class="btn btn-primary" data-action="tab" data-tab="rounds">対戦へ</button></section>`;
    const SC = App.schoolColors(e),
      views = [
        ["sheet", "対戦結果"],
        ["singles", "シングルス<wbr>の勝率"],
        ["doubles", "ダブルス<wbr>(ペア)"],
        ["dindiv", "ダブルス<wbr>(個人)"],
      ];
    if (ui.pView === "players") ui.pView = "sheet";
    if (!views.some(([k]) => k === ui.pView)) ui.pView = "sheet";
    const sk = schOf(e);
    const body =
      ui.pView === "sheet"
        ? sheetViewHTML(e)
        : ui.pView === "dindiv"
          ? `<section class="card st-card"><div class="card-head"><div><h2>ダブルスの個人の勝率</h2><p class="faint">ペアを組み替えても、1人ずつの勝ち負けをまとめます。組んだ人は、組んだ相手の人数です。名前を押すと試合の一覧、見出しを押すと並べ替えです。${wrM() === "rate" ? "いまは勝率の高い順です。" : "いまはランクの高いグループ順です。"}${App.hideRk ? "" : "ランク別の並びは、選手やほかの先生には見えません。"}</p></div></div>${wrModeSeg()}${doublesIndivTableHTML(e, { byRank: wrM() !== "rate" })}</section>`
          : ui.pView === "doubles"
          ? `<section class="card st-card"><div class="card-head"><div><h2>ダブルスの勝率</h2><p class="faint">勝敗がついた試合だけで、ペアごとの勝ち負けを出します。名前を押すと試合の一覧、見出しを押すと並べ替えです。勝率と勝ち数が同じペアは同じ順位です。${wrM() === "rate" ? "いまは勝率の高い順です。" : "いまはランクの高いグループ順です。"}${App.hideRk ? "" : "ランク別の並びは、選手やほかの先生には見えません。"}</p></div></div>${wrModeSeg()}${pairsTableHTML(e, { byRank: wrM() !== "rate" })}</section>`
          : `<section class="card st-card"><div class="card-head"><div><h2>シングルスの勝率</h2><p class="faint">シングルスに出た人だけです。名前を押すと試合の一覧、見出しを押すと並べ替えです。勝率と勝ち数が同じ人は同じ順位です。${wrM() === "rate" ? "いまは勝率の高い順です。" : "いまはランクの高いグループ順です。"}${App.hideRk ? "" : "ランク別の並びは、選手やほかの先生には見えません。"}</p></div></div>${wrModeSeg()}${singlesTableHTML(e, { byRank: wrM() !== "rate" })}</section>`;
    return `<section class="card stack"><div class="card-head" style="margin:0"><div><h2>成績</h2></div><button class="btn btn-secondary btn-sm" data-action="print-practice">PDFで保存</button></div>
    <div class="view-switch seg" style="align-self:flex-start">${views.map(([k, l]) => `<button class="${ui.pView === k ? "on" : ""}" data-action="pview" data-view="${k}">${l}</button>`).join("")}</div>
    ${ui.pView === "sheet" ? (() => {
      // PDFにする日: 全日程 / 1日目 / 2日目 …(回転ごとの印刷は「対戦」の各回転の「印刷・PDF」ボタンから。にこ先生 12/21)
      const ds = pdfDays(e),
        cur = pdfDayOf(e);
      return `<div class="sheet-round-pick"><label class="field"><span>PDFにする日</span><select class="select" data-change="sheet-day"><option value="all">全日程(${e.practice.rounds.length}回転)</option>${ds.map((d) => `<option value="${d}" ${cur === d ? "selected" : ""}>${d}日目(${e.practice.rounds.filter((r) => (r.day || 1) === d).length}回転)</option>`).join("")}</select></label><button class="btn btn-primary" data-action="print-practice">この内容でPDFにする</button></div><p class="faint" style="margin:0;font-size:.85rem">1回転だけのときは、「対戦」の画面で各回転の「印刷・PDF」を押してください。</p>`;
    })() : ""}
    ${SC.list.length > 1 ? `<label class="field sch-pick"><span>学校・チームでしぼる(自分の学校・チームの結果だけ見る・PDFにする)</span><select class="select" data-change="pschool"><option value="">全部の学校・チーム</option>${SC.list.map((x) => `<option value="${esc(x)}" ${sk === x ? "selected" : ""}>${esc(x)}</option>`).join("")}</select></label>` : ""}
    <div class="qbox"><input class="input" id="q" type="search" data-input="q" value="${esc(ui.q)}" placeholder="名前・学校・チームで探す" autocomplete="off"><button class="btn btn-ghost btn-sm" data-action="qclear" ${ui.q ? "" : "hidden"}>消す</button></div>
    ${SC.list.length ? `<div class="school-legend">${SC.list.map((s) => `<span class="mark-sch"><span class="chip ${SC.cls(s)}">${esc(s)} ${e.players.filter((p) => (p.school || "").trim() === s).length}人</span>${App.markChk ? App.markChk(e, s) : ""}</span>`).join("")}</div><p class="faint" style="margin:0;font-size:.85rem">「マーキング」にチェックすると、その学校・チームの選手の名前が薄く塗られます(自分の画面だけ)。</p>` : ""}</section>
    <div id="pstats-body" class="stack" data-part="pbody">${body}</div>${ui.pPlayer ? playerPageHTML(e, ui.pPlayer) : ""}${ui.pPair ? pairPageHTML(e, ui.pPair) : ""}`;
  }
  App.playerPageHTML = playerPageHTML;
  App.views.pstats = pstatsHTML;
  App.Ch["sheet-day"] = (t) => {
    ui.sheetDay = t.value && t.value !== "all" ? Number(t.value) : null;
  };

  /* ---------- 操作 ---------- */
  Object.assign(A, {
    "wr-mode": (b) => {
      ui.wrMode = b.dataset.m === "rate" ? "rate" : "rank";
      render();
    },
    pview: (b) => {
      ui.pView = b.dataset.view;
      render();
    },
    sday: (b) => {
      const d = b.dataset.d;
      ui.sDay = d === "all" ? "all" : Number(d);
      render();
    },
    psort: (b) => {
      ui.pSort = b.dataset.k;
      render();
    },
    ssort: (b) => {
      ui.sSort = b.dataset.k;
      render();
    },
    ppsort: (b) => {
      ui.pPairSort = b.dataset.k;
      render();
    },
    disort: (b) => {
      ui.diSort = b.dataset.k;
      render();
    },
    "print-practice": () => App.doPrint(),
  });

  /* ============ 印刷(トーナメントの組み合わせ表 / 練習試合の成績) ============ */
  function fillPrint() {
    const area = $("#print-area"),
      e = ev();
    if (App.printOverride != null) {
      // 選手の画面の「PDFで保存」(share.js)。こちらでは作らない
      area.innerHTML = App.printOverride;
      document.body.classList.toggle("has-print", !!App.printOverride);
      return;
    }
    let html = "";
    if (e && ui.view !== "home") {
      if (e.mode === "practice" && ui.tab === "rounds" && App.printRoundId) {
        // 対戦の画面の「印刷・PDF」: 成績の「対戦結果」とまったく同じ形で、その回転だけ
        html = sheetPrintHTML(e, App.printRoundId);
      } else if (e.mode === "tournament" && ui.tab === "bracket") {
        // 「結果なしで印刷」: 組み合わせだけの白い表(会場に貼る・手で書き込む用)。結果・コート・試合中は消した写しで描く
        let src = e;
        if (App.printBlank) {
          src = JSON.parse(JSON.stringify(e));
          if (src.bracket) src.bracket.results = {};
          src.tie = {};
          src.ct = {};
          src.lv = {};
        }
        const tk = (e.taikai && App.tkInfo && App.tkInfo(e.taikai.id)) || e;
        html = App.bracketPageHTML(src, tk, App.printBlank);
      } else if (e.mode === "practice" && ui.tab === "pstats" && e.practice.rounds.length) {
        const box = document.createElement("div");
        // PDF・印刷には、ランクを絶対に出さない(保護者や選手に渡すため)。学年は、PDF・印刷のときだけ名前のあとに出す
        App.printing = true;
        try {
          box.innerHTML = `<div id="x">${ui.pView === "sheet" ? sheetHTML(e, { noRank: true }) : ui.pView === "doubles" ? pairsTableHTML(e, { print: true, byRank: wrM() !== "rate" }) : ui.pView === "dindiv" ? doublesIndivTableHTML(e, { print: true, byRank: wrM() !== "rate" }) : singlesTableHTML(e, { print: true, byRank: wrM() !== "rate" })}</div>`;
        } finally {
          App.printing = false;
        }
        box.querySelectorAll(".rk").forEach((n) => n.remove());
        box.querySelectorAll("button:not(.plink), select, .seg, .row").forEach((n) => n.remove());
        if (ui.pView === "sheet") {
          // 成績の「対戦結果」: 全部、または選んだ1回転だけ
          html = sheetPrintHTML(e, null, pdfDayOf(e));
          area.innerHTML = html;
          document.body.classList.toggle("has-print", !!html);
          return;
        }
        const sk = schOf(e),
          ttl = (ui.pView === "sheet" ? "対戦結果" : ui.pView === "doubles" ? "ダブルスの勝率(ペア)" : ui.pView === "dindiv" ? "ダブルスの個人の勝率" : "シングルスの勝率") + (ui.pView !== "sheet" ? (wrM() === "rate" ? "(勝率の順)" : "(ランク別)") : "");
        html = `<div class="pp"><div class="pp-head"><b>${esc(e.name)}</b><span>${ttl}${sk ? ` · ${esc(sk)}` : ""}</span><span>${esc(e.date || "")}</span></div>${box.firstElementChild.innerHTML}</div>`; // 包み(#x)は外す: ダブルスは表が2つ(ペア・個人)あり、Safari で紙ごとに区切るときに中の表を行ごとに分けられるように
      }
    }
    area.innerHTML = html;
    document.body.classList.toggle("has-print", !!html);
  }
  /* 印刷・PDF用の対戦結果表(大会の結果表と同じ並び):
     試合 | 種目 | 選手名(学校) | 取ったゲーム数 | 各ゲームの点数 | 取ったゲーム数 | 選手名(学校)
     白黒。勝った側は名前とゲーム数を太字。ランクは出さない。学年は名前のあと(印刷のときだけ) */
  function resultSheetHTML(e, opt = {}) {
    const pm = playerMap(e),
      sk = opt.sk || "",
      only = opt.ids ? new Set(opt.ids) : null;
    const side = (ids, win) =>
      `<td class="rs-nm${win ? " rs-w" : ""}">${ids
        .filter(Boolean)
        .map((id) => `<div>${rbp(pm[id])}</div>`)
        .join("") || `<div class="rs-none">(空き)</div>`}<small>${esc(sideSch(e, ids.filter(Boolean)))}</small></td>`;
    let body = "";
    e.practice.rounds.forEach((r, ri) => {
      if (opt.roundId && r.id !== opt.roundId) return;
      if (opt.day && (r.day || 1) !== opt.day) return;
      const ms = r.matches
        .map((m0, mi) => ({ m0, mi }))
        .filter(({ m0 }) => (!sk || hasSch(e, m0.a.concat(m0.b), sk)) && (!only || only.has(m0)));
      if (!ms.length) return;
      body += `<tr class="rs-round"><td colspan="7">${r.day || 1}日目 ${Core.roundNo(e, ri)}回転目</td></tr>`;
      ms.forEach(({ m0, mi }) => {
        const fl = flipFor(e, m0, sk),
          m = fl ? { ...m0, a: m0.b, b: m0.a, g: (m0.g || []).map((x) => [x[1], x[0]]) } : m0,
          o0 = Core.pOutcome(e, m0),
          w = fl ? (o0.winner === "a" ? "b" : o0.winner === "b" ? "a" : o0.winner) : o0.winner,
          gs = (m.g || []).slice(0, e.games).filter((x) => x[0] != null || x[1] != null),
          ga = (fl ? o0.gb : o0.ga) || 0, // 取ったゲーム数は「対戦」「成績」の画面と同じ数え方(Core.pOutcome)
          gb = (fl ? o0.ga : o0.gb) || 0,
          n = m.a.filter(Boolean).length + m.b.filter(Boolean).length,
          done = !!w;
        const games = gs.length
          ? gs.map(([x, y]) => `<span class="rs-g">${x ?? ""}-${y ?? ""}</span>`).join("")
          : done
            ? `<span class="rs-g">${o0.wo ? "棄権" : "勝敗のみ"}</span>`
            : `<span class="rs-yet">未</span>`;
        body += `<tr class="rs-m"><td class="rs-no">${mi + 1}</td><td class="rs-kind">${n >= 3 ? "複" : "単"}</td>${side(m.a, w === "a")}<td class="rs-c${w === "a" ? " rs-w" : ""}">${gs.length ? ga : done ? (w === "a" ? "○" : "×") : ""}</td><td class="rs-gs">${games}</td><td class="rs-c${w === "b" ? " rs-w" : ""}">${gs.length ? gb : done ? (w === "b" ? "○" : "×") : ""}</td>${side(m.b, w === "b")}</tr>`;
      });
    });
    return `<table class="rs-table"><colgroup><col class="c-no"><col class="c-kind"><col class="c-nm"><col class="c-c"><col class="c-gs"><col class="c-c"><col class="c-nm"></colgroup><thead><tr><th>試合</th><th>種目</th><th>選手名(学校)</th><th colspan="3">結果</th><th>選手名(学校)</th></tr></thead><tbody>${body || `<tr><td colspan="7">試合がありません</td></tr>`}</tbody></table>`;
  }
  App.resultSheetHTML = resultSheetHTML;
  /* 対戦結果のPDF。roundId を渡すと、その回転だけ。day を渡すと、その日だけ */
  function sheetPrintHTML(e, roundId, day) {
    const sk = schOf(e);
    let t;
    App.printing = true;
    try {
      t = resultSheetHTML(e, { roundId, day, sk });
    } finally {
      App.printing = false;
    }
    return `<div class="pp"><div class="pp-head"><b>${esc(e.name)}</b><span>対戦結果${day ? ` · ${day}日目` : ""}${sk ? ` · ${esc(sk)}` : ""}</span><span>${esc(e.date || "")}</span></div>${t}<p class="rs-note">単=シングルス 複=ダブルス。数字は取ったゲーム数、まん中は1ゲームずつの点数(左の選手から見た点)。太字が勝ち。</p></div>`;
  }
  App.doPrint = () => {
    if (window.claude && typeof window.claude.use === "function") {
      toast("claude.ai の中では印刷・PDF保存ができません。公開ページで開いて保存してください");
      return;
    }
    fillPrint();
    // 片づけは次に画面を触ったとき(print-pages.js)。iPhone・iPad の Safari は、紙を作るまえに afterprint が来ることがある
    if (window.ppCleanup) window.ppCleanup(clearPrint);
    try {
      window.print();
    } catch (x) {
      toast("印刷の画面を開けませんでした");
    }
  };
  function clearPrint() {
    document.body.classList.remove("has-print");
    App.printRoundId = null;
    App.printBlank = false;
  }
  addEventListener("beforeprint", fillPrint);
  // ブラウザのメニューから印刷したときの片づけ(ボタンから印刷したときは、次に画面を触ったとき)
  addEventListener("afterprint", () => {
    if (!window.ppCleanup) clearPrint();
    else window.ppCleanup(clearPrint);
  });
})();
