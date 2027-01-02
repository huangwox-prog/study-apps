/* ============================================================
   にこシステム 画面 (app-taikai-run) — 大会当日の進行
   - 参加申込をまとめて入れる: 1回の貼り付けで、全部の実施種目に選手・ペアを振り分ける
   - かけもちチェック: 別の実施種目で試合中の選手がいる試合に、しるしを出す
   - 試合の進行: 全部の実施種目の「試合中」と「次に呼べる試合」を1か所に。コートを入れて「試合開始」。試合中は「開始を取り消す」「試合終了」
   - 出欠確認: 来ていない選手のチェックを外すと、その人の試合をまとめて棄権に
   人は「名前と学校」で同じ人とみなす(実施種目ごとに選手のデータは別のため)
   ============================================================ */
(() => {
  "use strict";
  const App = window.App,
    { A, Ch, ui, esc } = App;
  const render = () => App.render(),
    toast = (m) => App.toast(m);
  /* 名前|学校(空白なし)で同じ人とみなす。画面に出すときは、空白入りのもとの名前を使う */
  const NAMES = new Map();
  const pkey = (p) => {
    const k = `${(p.name || "").replace(/\s+/g, "")}|${(p.school || "").replace(/\s+/g, "")}`;
    if (p.name && !NAMES.has(k)) NAMES.set(k, p.name.trim().replace(/\s+/g, " "));
    return k;
  };
  const all = () => Object.values(App.events() || {});
  const kidsOf = (tid) => all().filter((x) => x.taikai && x.taikai.id === tid && !x.tkShell);
  const shellOf = (tid) => all().find((x) => x.tkShell && x.taikai && x.taikai.id === tid) || null;
  const liveOf = (e, k, o) => !(o && o.winner) && ((e.lv && e.lv[k] === true) || (!(e.lv && e.lv[k] === false) && !!(o && o.started)));
  const ready = (a, b) => a && a !== "?" && b && b !== "?";
  const noOf = (x) => (typeof x.num === "number" ? `第${x.num}試合` : x.num);

  /* 大会の全部の試合 */
  function matchesOf(tid) {
    const out = [];
    kidsOf(tid).forEach((e) => {
      if (!seen[e.id]) stampFin(e);
      const em = Core.entryMap(e),
        pm = Core.playerMap(e);
      const keys = (id) => ((em[id] && em[id].ids) || []).map((i) => pm[i]).filter(Boolean).map(pkey);
      const add = (a, b, o, label, num, k, order, n) => {
        out.push({ e, a, b, o: o || {}, label, num, k, order, n, A: em[a], B: em[b], ready: ready(a, b), done: !!(o && o.winner), live: ready(a, b) && liveOf(e, k, o), court: (e.ct || {})[k] || "", keys: ready(a, b) ? [...keys(a), ...keys(b)] : [] });
      };
      if (e.mode === "tournament" && e.bracket) {
        const st = Core.bracketState(e);
        Core.bracketMatches(st).forEach((n) => add(n.a, n.b, n.o, n.label, n.num, "b:" + n.mid, n.r * 1000 + n.num, n));
      } else if (e.mode === "league")
        e.leagues.forEach((l, li) => {
          let c = 0;
          Core.roundRobin(l.ids).forEach((r, ri) =>
            r.pairs.forEach(([a, b]) => {
              c++;
              add(a, b, Core.outcome(e, a, b), `${Core.letter(li)}リーグ`, `${Core.letter(li)}${c}`, "l:" + Core.keyOf(a, b), ri * 1000 + c, null);
            })
          );
        });
    });
    return out;
  }
  /* ---------- 試合が終わった時刻(休み時間の計算用) ----------
     前に見たときは終わっていなかった試合が、終わったら e.fin[key] に時刻を入れる。結果を消したら時刻も消す */
  const seen = {}; // event id → Set(終わっている試合の key)
  function doneKeys(e) {
    const s = new Set();
    // 棄権(不戦勝)の試合は、実際には試合をしていないので休みを数えない
    const played = (o) => o && o.winner && (!o.wo || o.ret); // 途中棄権は試合をしたので数える
    if (e.mode === "tournament" && e.bracket) Core.bracketMatches(Core.bracketState(e)).forEach((n) => played(n.o) && s.add("b:" + n.mid));
    else if (e.mode === "league") e.leagues.forEach((l) => Core.roundRobin(l.ids).forEach((r) => r.pairs.forEach(([a, b]) => played(Core.outcome(e, a, b)) && s.add("l:" + Core.keyOf(a, b)))));
    return s;
  }
  function stampFin(e) {
    if (!e || !e.taikai || e.tkShell) return false;
    const now = doneKeys(e),
      prev = seen[e.id];
    seen[e.id] = now;
    if (!prev) return false;
    let ch = false;
    e.fin = e.fin || {};
    now.forEach((k) => {
      if (!prev.has(k) && !e.fin[k]) (e.fin[k] = Date.now()), (ch = true);
    });
    Object.keys(e.fin).forEach((k) => {
      if (!now.has(k)) delete e.fin[k], (ch = true);
    });
    // 前の試合の結果を変えて勝ち上がる人が変わると、次の試合に入れてあった結果は外れる(しまったまま・元に戻せば出る)。そのことを知らせる
    if (e.mode === "tournament" && e.bracket) {
      const lost = [...prev].filter((k) => !now.has(k) && k.startsWith("b:"));
      if (lost.length) {
        const ns = Core.bracketMatches(Core.bracketState(e));
        const off = lost
          .map((k) => ns.find((n) => n.mid === k.slice(2)))
          .filter((n) => {
            const r = n && e.bracket.results[n.mid];
            return r && r.a && r.b && (r.a !== n.a || r.b !== n.b);
          });
        if (off.length) setTimeout(() => toast(`勝ち上がる人が変わったので、第${off.map((n) => n.num).join("・第")}試合の結果を外しました(前の結果に戻すと、また出ます)`), 0);
      }
    }
    return ch;
  }
  {
    const save0 = App.Store.save.bind(App.Store);
    let applying = false;
    App.Store.save = (e, ...r) => {
      try {
        stampFin(e);
      } catch (_) {}
      const out = save0(e, ...r);
      // 出欠確認で欠席にした人がいるときは、あとから組み合わせを作った試合も棄権にする(抽選の前に欠席を付けた場合など)
      if (!applying && e && e.taikai && !e.tkShell && App.tkApplyAbsent) {
        const sh = shellOf(e.taikai.id);
        if (sh && (sh.absent || []).length) {
          applying = true;
          try {
            const n = App.tkApplyAbsent(e.taikai.id);
            if (n) setTimeout(() => toast(`出欠確認で欠席の人の試合(${n}試合)を棄権にしました`), 0);
          } catch (_) {}
          applying = false;
        }
      }
      return out;
    };
  }
  /* 試合のあとの休み(分)。大会ごとに決める。決めていなければ 15分(高校の大会などでよく使われる間隔) */
  const restMinOf = (tid) => {
    const sh = shellOf(tid);
    return sh && sh.restMin != null ? sh.restMin : 15;
  };
  /* 休み中の人: 名前|学校 → 出られるようになる時刻 */
  /* 種目ごとの休み(分)。決めていなければ大会全体の分数 */
  const kidRest = (e) => (e && e.restMin != null ? e.restMin : restMinOf(e && e.taikai && e.taikai.id));
  /* その人がいちばん最後に試合を終えた時刻: 名前|学校 → 時刻 */
  function lastEndMap(list) {
    const m = new Map();
    list.forEach((x) => {
      const t = x.done && x.e.fin && x.e.fin[x.k];
      if (t) x.keys.forEach((k) => m.set(k, Math.max(m.get(k) || 0, t)));
    });
    return m;
  }
  /* これから呼ぶ試合(e の種目)で、休みが終わっていない人: 名前|学校 → 出られる時刻。休みの長さは「これから呼ぶ試合の種目」の分数 */
  function restFor(e, keys, last) {
    const min = kidRest(e),
      m = new Map(),
      now = Date.now();
    if (!min) return m;
    keys.forEach((k) => {
      const t = last.get(k);
      if (t && t + min * 60000 > now) m.set(k, t + min * 60000);
    });
    return m;
  }
  const hm = Core.hm;
  const restText = (k, until) => `${nameOfKey(k)}は ${hm(until)} から(あと${Math.max(1, Math.ceil((until - Date.now()) / 60000))}分)`;
  App.tkRestMin = restMinOf;

  /* 試合中の人: 名前|学校 → その試合 */
  function busyMap(tid, list) {
    const m = new Map();
    (list || matchesOf(tid)).forEach((x) => x.live && x.keys.forEach((k) => m.set(k, x)));
    return m;
  }
  const nameOfKey = (k) => NAMES.get(k) || k.split("|")[0];
  /* 試合のカードに出す「かけもち中」のしるし */
  App.busyChipHTML = (e, a, b, k) => {
    if (!e.taikai || !ready(a, b)) return "";
    const em = Core.entryMap(e),
      pm = Core.playerMap(e);
    const mine = [a, b].flatMap((id) => ((em[id] && em[id].ids) || []).map((i) => pm[i]).filter(Boolean).map(pkey));
    // 全試合は、1回の描画で1度だけ数える(カードごとに数え直すと、512人で遅かった 1/2)
    const tid = e.taikai.id,
      all = Core.memo("tkAll", tid, () => matchesOf(tid)),
      bm = Core.memo("tkBusy", tid, () => busyMap(tid, all)),
      hits = [];
    mine.forEach((pk) => {
      const x = bm.get(pk);
      if (x && !(x.e.id === e.id && x.k === k)) hits.push(`${nameOfKey(pk)}は ${x.e.cat || ""} ${typeof x.num === "number" ? "第" + x.num + "試合" : x.num}${x.court ? `(${Core.courtLabel(x.court)})` : ""}で試合中`);
    });
    const me = Core.memo("tkByKey", tid, () => new Map(all.map((x) => [x.e.id + "|" + x.k, x]))).get(e.id + "|" + k);
    // 休みの帯は「これから呼ぶ試合」だけ。もう始まった(試合中)・終わった試合には出さない
    const rm = me && (me.live || me.done) ? new Map() : restFor(e, mine, Core.memo("tkEnd", tid, () => lastEndMap(all))),
      rest = e.fin && e.fin[k] ? [] : [...rm].map(([pk, until]) => restText(pk, until));
    return (hits.length ? `<div class="busy-chip" role="note">かけもち: ${hits.map(esc).join(" / ")}</div>` : "") + (rest.length ? `<div class="busy-chip rest-chip" role="note">休み中: ${rest.map(esc).join(" / ")}</div>` : "");
  };

  /* ---------- 第19条: 棄権した選手は、同じ種目と同じ大会のほかの全種目に出られない ----------
     (日本バドミントン協会 大会運営規程 第19条。ダブルスの場合、棄権者のパートナーは除く。正当な理由があるとレフェリーが判断した場合は、ほかの種目への出場を認めることがある)
     試合中・試合前の棄権(欠席・第19条で付けた棄権は除く)をした人で、ほかにまだ試合が残っている人を出す。
     本部が「残りを棄権にする」か「出場を認める」を選ぶまで、進行に注意を出す */
  function out19Of(tid, list) {
    const sh = shellOf(tid);
    if (!sh) return [];
    list = list || matchesOf(tid);
    const done19 = new Set(sh.out19 || []),
      ok = new Set(sh.ok19 || []),
      abs = new Set(sh.absent || []);
    const by = new Map(); // 人 → { where, dbl, partner }
    list.forEach((x) => {
      if (!x.o || !x.o.wo || (x.e.absWo && x.e.absWo[x.k])) return;
      const ent = x.o.wo === x.a ? x.A : x.o.wo === x.b ? x.B : null;
      if (!ent) return;
      const em = Core.entryMap(x.e),
        pm = Core.playerMap(x.e);
      const ks = ((em[x.o.wo] && em[x.o.wo].ids) || []).map((i) => pm[i]).filter(Boolean).map(pkey);
      ks.forEach((k) => {
        if (done19.has(k) || ok.has(k) || abs.has(k) || by.has(k)) return;
        by.set(k, { k, where: `${x.e.cat || ""} ${typeof x.num === "number" ? "第" + x.num + "試合" : x.num}`.trim(), ret: !!x.o.ret, dbl: ks.length > 1, partner: ks.filter((y) => y !== k).map(nameOfKey).join("・") });
      });
    });
    // ほかにまだ残っている試合(終わっていない・まだ相手が決まっていない試合も含む)がある人だけ
    const left = new Map();
    kidsOf(tid).forEach((e) => {
      if (e.type === "team") return;
      const em = Core.entryMap(e),
        pm = Core.playerMap(e);
      const mine = new Set(),
        ms = list.filter((x) => x.e.id === e.id);
      Core.entries(e).forEach((en) => {
        const mineM = ms.filter((x) => x.a === en.id || x.b === en.id);
        // リーグ: 終わっていない試合がある / トーナメント: 表にいて、まだ負けていない(優勝が決まった人は除く)
        const lost = mineM.some((x) => x.done && x.o.winner && x.o.winner !== en.id);
        const allDone = mineM.length > 0 && mineM.every((x) => x.done);
        const inBr = e.mode === "tournament" && e.bracket && (e.bracket.slots || []).includes(en.id);
        if (e.mode === "league" ? mineM.some((x) => !x.done) : inBr && !lost && !(allDone && mineM.some((x) => x.label === "決勝"))) mine.add(en.id);
      });
      mine.forEach((id) =>
        ((em[id] && em[id].ids) || []).map((i) => pm[i]).filter(Boolean).forEach((p) => {
          const k = pkey(p);
          if (by.has(k)) (left.get(k) || left.set(k, []).get(k)).push(e.cat || e.name);
        })
      );
    });
    return [...by.values()].filter((x) => left.has(x.k)).map((x) => Object.assign(x, { left: [...new Set(left.get(x.k))] }));
  }
  App.tkOut19 = (tid) => out19Of(tid);
  function out19HTML(t, list) {
    const sh = t.shell || shellOf(t.id),
      L = [], // にこ先生の判断(2026-12-19): 棄権のほかの種目は本部の先生が判断する。自動の案内は出さない
      outs = (sh && sh.out19) || [];
    if (!L.length && !outs.length) return "";
    const rows = L.map(
      (x) =>
        `<li><span><b>${esc(nameOfKey(x.k))}</b> <span class="faint">${esc(x.where)}で${x.ret ? "途中棄権" : "棄権"}。まだ残っている種目: ${x.left.map(esc).join("・")}</span>${x.dbl ? `<span class="faint">(ダブルスの棄権です。棄権した本人だけ選んでください。パートナー${x.partner ? `の${esc(x.partner)}` : ""}はほかの種目に出られます)</span>` : ""}</span><span class="row"><button class="btn btn-secondary btn-sm" data-action="out19-yes" data-k="${esc(x.k)}">残りを棄権にする</button><button class="btn btn-ghost btn-sm" data-action="out19-ok" data-k="${esc(x.k)}">出場を認める</button></span></li>`
    ).join("");
    const done = outs.length ? `<p class="faint" style="margin:0">ほかの種目も棄権にした人: ${outs.map((k) => `${esc(nameOfKey(k))} <button class="btn btn-ghost btn-sm" data-action="out19-undo" data-k="${esc(k)}">戻す</button>`).join(" ")}</p>` : "";
    return `<div class="out19">${L.length ? `<b>棄権した選手のほかの種目(第19条)</b><p class="faint" style="margin:0">棄権した選手は、同じ種目と、この大会のほかの全種目に出られません(ダブルスは棄権した本人だけ)。正当な理由があるとレフェリーが判断したときは、ほかの種目に出られます。</p><ul>${rows}</ul>` : ""}${done}</div>`;
  }
  A["out19-yes"] = (b) => {
    const sh = shellOf(ui.taikaiId);
    if (!sh) return;
    sh.out19 = [...new Set([...(sh.out19 || []), b.dataset.k])];
    App.Store.save(sh);
    const n = applyAbsent(ui.taikaiId);
    render();
    toast(`${nameOfKey(b.dataset.k)}の残りの試合を棄権にしました${n ? `(${n}試合)` : ""}`);
  };
  A["out19-ok"] = (b) => {
    const sh = shellOf(ui.taikaiId);
    if (!sh) return;
    sh.ok19 = [...new Set([...(sh.ok19 || []), b.dataset.k])];
    App.Store.save(sh);
    render();
    toast(`${nameOfKey(b.dataset.k)}は、ほかの種目にそのまま出られます`);
  };
  A["out19-undo"] = (b) => {
    const sh = shellOf(ui.taikaiId);
    if (!sh) return;
    sh.out19 = (sh.out19 || []).filter((k) => k !== b.dataset.k);
    sh.ok19 = [...new Set([...(sh.ok19 || []), b.dataset.k])];
    App.Store.save(sh);
    applyAbsent(ui.taikaiId);
    render();
    toast(`${nameOfKey(b.dataset.k)}の棄権を戻しました`);
  };

  /* 当日の表(app-taikai-extra)の色分け。種目id|鍵 → { s, x }
     s: done 終わり / live 試合中 / next 次にできる / rest 相手は決まったが、休み中・かけもち中の人がいる / wait 相手がまだ */
  App.tkStates = (tid) => {
    const list = matchesOf(tid),
      bm = busyMap(tid, list),
      last = lastEndMap(list),
      m = new Map();
    list.forEach((x) =>
      m.set(x.e.id + "|" + x.k, { x, s: x.done ? "done" : x.live ? "live" : !x.ready ? "wait" : x.keys.some((k) => bm.has(k)) || Math.max(0, ...restFor(x.e, x.keys, last).values()) > 0 ? "rest" : "next" })
    );
    return m;
  };
  /* ---------- 試合の進行(大会の画面) ---------- */
  function runHTML(t) {
    const list = matchesOf(t.id),
      bm = busyMap(t.id, list),
      abs = new Set((t.shell && t.shell.absent) || []),
      w19 = new Set(),
      last = lastEndMap(list),
      restMin = restMinOf(t.id),
      rmOf = new Map(),
      rmx = (x) => rmOf.get(x) || (rmOf.set(x, restFor(x.e, x.keys, last)), rmOf.get(x)),
      restOf = (x) => [...rmx(x).keys()];
    const vp = (x) => (App.tkVenuePass ? App.tkVenuePass(t.id, x) : true),
      vn = (x) => { const n = App.tkVenueName ? App.tkVenueName(x.e, x.k) : ""; return n ? `<span class="venue-chip">${esc(n)}</span> ` : ""; };
    const live = list.filter((x) => x.live && vp(x)).sort((x, y) => (x.court || "").localeCompare(y.court || "", "ja", { numeric: true }));
    // 休み中の人がいる試合は後ろへ(出られるようになる時刻が早い順)
    const waitOf = (x) => Math.max(0, ...rmx(x).values());
    const next = list.filter((x) => x.ready && !x.done && !x.live && vp(x)).sort((x, y) => (waitOf(x) > 0) - (waitOf(y) > 0) || waitOf(x) - waitOf(y) || x.order - y.order || String(x.e.catOrder).localeCompare(String(y.e.catOrder)));
    const sch = (q) => (q && q.school && q.school !== q.name ? q.school : ""); // 団体戦はチーム名=学校名なので出さない
    // 名前は「・」の所でだけ折り返す(名前の途中で切らない)。スマホでは1人(1組)ずつ1行に(12/31)
    const nmH = (q) => ((q.names || []).filter(Boolean).length > 1 ? q.names.filter(Boolean) : [q.name]).map((n, i, l) => `<span class="run-nm">${esc(n)}${i < l.length - 1 ? "・" : ""}</span>`).join("");
    const side = (x, id, q) => `<span class="run-side"><b>${q ? App.tapNm(x.e, id, nmH(q)) : ""}</b><small>${esc(sch(q))}</small></span>`;
    const vs = (x) => `${side(x, x.a, x.A)} <i class="run-x">対</i> ${side(x, x.b, x.B)}`;
    const no = (x) => (typeof x.num === "number" ? `第${x.num}試合` : x.num);
    // 試合中の行: 開始を取り消す(試合開始を取り消して「次に呼べる試合」へ戻す)・試合終了(勝った方を選ぶか、点数を入れる)・スコアシート
    const dk = (x) => `data-id="${esc(x.e.id)}" data-k="${esc(x.k)}"`;
    const endHTML = (x) => {
      if (ui.tkEnd !== x.e.id + "|" + x.k) return "";
      const nm = (p) => (p ? (p.names || [p.name]).filter(Boolean).join("・") : "");
      // ボタンの中は、名前の区切りでだけ折り返す(最後の1人の <span> は「の勝ち」まで入れて閉じる)
      const bn = (p) => (p ? (p.names || [p.name]).filter(Boolean) : [""]).map((n) => `<span class="run-nm">${esc(n)}`).join("・</span>");
      // リーグ戦は、勝ち数が同じときに得失ゲーム・得失点で順位を決めるので、点数を入れて終えるほうを先に(12/30 コーチ目線の点検)
      const lg = x.k.startsWith("l:");
      const wins = x.e.type === "team" ? "" : [[x.a, x.A], [x.b, x.B]].map(([id, p]) => `<button class="btn ${lg ? "btn-secondary" : "btn-primary"} btn-sm" data-action="run-win" ${dk(x)} data-w="${esc(id)}">${bn(p)}の勝ち</span>${lg ? `<span class="run-nm">(点数なし)</span>` : ""}</button>`).join("");
      // 打ち切り(個人戦): そこまでの点数をここで入れて、勝った方を選ぶ(しだ 12/25: 勝ちを決めて打ち切り)
      let cut = "";
      if (wins) {
        const g = x.n ? x.n.g || [] : Core.gamesOf(x.e, x.a, x.b) || [],
          sid = (x.e.id + "-" + x.k).replace(/[^\w-]/g, "_"),
          gin = Array.from({ length: x.e.games }, (_, i) => {
            const [p, q] = g[i] || [null, null];
            return `<span class="game">${x.e.games > 1 ? `<span class="game-label">第${i + 1}</span>` : ""}<input class="score" id="rc-${esc(sid)}-${esc(i)}-0" data-run-cg="${esc(i)}" data-s="0" inputmode="numeric" maxlength="2" autocomplete="off" value="${esc(p ?? "")}" aria-label="${esc(nm(x.A))} 第${esc(i + 1)}ゲーム"><span>-</span><input class="score" id="rc-${esc(sid)}-${esc(i)}-1" data-run-cg="${esc(i)}" data-s="1" inputmode="numeric" maxlength="2" autocomplete="off" value="${esc(q ?? "")}" aria-label="${esc(nm(x.B))} 第${esc(i + 1)}ゲーム"></span>`;
          }).join("");
        const cbtn = [[x.a, x.A], [x.b, x.B]].map(([id, p]) => `<button class="btn btn-secondary btn-sm" data-action="run-cut" ${dk(x)} data-w="${esc(id)}">打ち切り(${bn(p)}の勝ち)</span></button>`).join("");
        cut = `<div class="run-cut"><b>点数を入れて終わる</b><span class="faint">${esc(nm(x.A))} から見た点数です。</span><span class="run-cut-g">${gin}</span><span class="row"><button class="btn btn-primary btn-sm" data-action="run-score" ${dk(x)}>この点数で試合終了</button></span><b>打ち切りにする</b><span class="faint">点数が途中のまま、勝ちにする方を選びます。</span><span class="row">${cbtn}</span></div>`;
      }
      return `<div class="run-end"><b>どちらが勝ちましたか</b>${lg && wins ? `<span class="faint">リーグ戦は得失点でも順位が決まるので、下で点数を入れてください。点数なしの勝ちは${Core.needOf(x.e)}-0・0点で数えます。</span>` : ""}<span class="row">${wins}<button class="btn btn-secondary btn-sm" data-action="run-open" ${dk(x)}>種目の画面で点数を入れる</button><button class="btn btn-ghost btn-sm" data-action="run-end-x">やめる</button></span>${wins && !lg ? `<span class="faint">勝ちだけ決めると、点数なしの勝ちになります。あとから点数を入れ直せます。</span>` : ""}${cut}</div>`;
    };
    const liveRef = (x) => {
      const r = x.e.refBy && x.e.refBy[x.k];
      return r ? `<span class="run-ref">審判: ${esc(r)}</span>` : "";
    };
    const liveRows = live
      .map(
        (x) => `<div class="run-row is-live"><span class="run-ct${esc(Core.ctCls(x.court))}">${esc(x.court || "−")}<small>コート</small></span><span class="run-m"><span class="run-cat">${vn(x)}${esc(x.e.cat || "")} · ${no(x)} · ${esc(x.label)}${" " + App.ssTag(x.e, x.k, x.A, x.B)}</span><span class="run-vs">${vs(x)}</span>${liveRef(x)}</span><span class="row run-live-btns"><button class="btn btn-ghost btn-sm" data-action="run-stop" ${dk(x)}>開始を取り消す</button><button class="btn btn-primary btn-sm" data-action="run-end" ${dk(x)}>試合終了</button><button class="btn btn-secondary btn-sm" data-action="run-open" ${dk(x)}>点数を入れる</button><button class="btn btn-ghost btn-sm" data-action="print-run-ss" ${dk(x)}>審判用紙</button></span>${endHTML(x)}</div>`
      )
      .join("");
    // 呼べる試合と、休みが終わるのを待っている試合を分けて出す(休み待ちが後ろに隠れないように)
    const nowNext = next.filter((x) => !waitOf(x)),
      waitNext = next.filter((x) => waitOf(x));
    const refHint = (x) => {
      const r = App.tkRefFor && App.tkRefRule && App.tkRefRule(t.id) ? App.tkRefFor(x, list) : "";
      return r ? `<span class="run-ref">審判(案): ${esc(r)}</span>` : "";
    };
    const rowOf = (x) => {
        const busy = x.keys.filter((k) => bm.has(k)).map(nameOfKey),
          ab = x.keys.filter((k) => abs.has(k)).map(nameOfKey),
          rs = restOf(x);
        return `<div class="run-row ${busy.length || rs.length ? "is-busy" : ""}"><span class="run-m"><span class="run-cat">${vn(x)}${esc(x.e.cat || "")} · ${no(x)} · ${esc(x.label)}${" " + App.ssTag(x.e, x.k, x.A, x.B)}</span><span class="run-vs">${vs(x)}</span>${busy.length ? `<span class="busy-chip">かけもち中: ${busy.map(esc).join("・")}</span>` : ""}${ab.length ? `<span class="busy-chip">欠席: ${ab.map(esc).join("・")}</span>` : ""}${x.keys.some((k) => w19.has(k)) ? `<span class="busy-chip">別の種目で棄権: ${x.keys.filter((k) => w19.has(k)).map(nameOfKey).map(esc).join("・")}(第19条・上で決めてください)</span>` : ""}${rs.length ? `<span class="busy-chip rest-chip">休み中: ${rs.map((k) => esc(restText(k, rmx(x).get(k)))).join(" / ")}</span>` : ""}${refHint(x)}</span><span class="run-go"><input class="court-in${esc(Core.ctCls(x.court))}" data-run-ct="${esc(x.e.id + "|" + x.k)}" value="${esc(x.court)}" maxlength="${Core.COURT_MAX}" inputmode="text" placeholder="コート" aria-label="コート"><button class="btn ${busy.length || rs.length ? "btn-ghost" : "btn-primary"} btn-sm" data-action="run-start" data-id="${esc(x.e.id)}" data-k="${esc(x.k)}">試合開始</button><button class="btn btn-ghost btn-sm" data-action="print-run-ss" data-id="${esc(x.e.id)}" data-k="${esc(x.k)}">審判用紙</button></span></div>`;
      };
    const nextRows = nowNext.slice(0, 24).map(rowOf).join(""),
      waitRows = waitNext.slice(0, 12).map(rowOf).join("");
    return `<section class="card stack run">${App.tkInlogHTML ? App.tkInlogHTML() : ""}${out19HTML(t, list)}<div class="card-head" style="margin:0"><div><h2 style="margin:0">試合の進行 <button class="btn btn-secondary btn-sm" data-action="board-open" style="vertical-align:middle">会場用の大きな表示</button><button class="btn btn-secondary btn-sm" data-action="grid-open" style="vertical-align:middle">進み具合の表</button>${App.tkInlogBtn ? App.tkInlogBtn() : ""}</h2><p class="faint" style="margin:4px 0 0">コートの番号を入れて、試合開始を押します。まだ出られない選手がいると「かけもち中」「休み中」と出ます。</p></div></div>
      <label class="run-rest">試合のあとの休み <select class="input" data-change="run-rest">${[0, 5, 10, 15, 20, 30].map((v) => `<option value="${esc(v)}" ${v === restMin ? "selected" : ""}>${v ? v + "分" : "なし"}</option>`).join("")}</select><span class="faint">次の試合まで空ける時間です。種目ごとにも変えられます。</span></label>
      ${App.tkRefRuleHTML ? App.tkRefRuleHTML(t.id) : ""}
      ${App.tkVenueFilterHTML ? App.tkVenueFilterHTML(t.id) : ""}<h3 class="run-h">試合中 <small>${live.length}</small></h3><div class="run-list">${liveRows || `<p class="faint" style="margin:0">いまはありません。</p>`}</div>
      <h3 class="run-h">次に呼べる試合 <small>${nowNext.length}</small></h3>${App.ssRunHTML(next)}<div class="run-list">${nextRows || `<p class="faint" style="margin:0">いまはありません(組み合わせを作るか、前の試合が終わると出ます)。</p>`}</div>${nowNext.length > 24 ? `<p class="faint" style="margin:0">ほか ${nowNext.length - 24}試合</p>` : ""}
      ${waitNext.length ? `<h3 class="run-h">休みが終わるのを待っている試合 <small>${waitNext.length}</small></h3><div class="run-list">${waitRows}</div>${waitNext.length > 12 ? `<p class="faint" style="margin:0">ほか ${waitNext.length - 12}試合</p>` : ""}` : ""}</section>`;
  }
  App.tkRunHTML = (t) => (t.kids.length ? runHTML(t) : "");
  const evById = (id) => App.events()[id];
  App.tkKidRestHTML = (e) => {
    const all = restMinOf(e.taikai.id),
      cur = e.restMin == null ? "" : String(e.restMin);
    return `<span class="tk-mb-l">試合のあとの休み</span><select class="input tk-rest" data-change="kid-rest" aria-label="この種目の試合のあとの休み"><option value="" ${cur === "" ? "selected" : ""}>大会と同じ(${all ? all + "分" : "なし"})</option>${[0, 5, 10, 15, 20, 30].map((v) => `<option value="${esc(v)}" ${cur === String(v) ? "selected" : ""}>${v ? v + "分" : "なし"}</option>`).join("")}</select>`;
  };
  Ch["kid-rest"] = (b) => {
    const e = App.ev();
    if (!e || !e.taikai) return;
    if (b.value === "") delete e.restMin;
    else e.restMin = Number(b.value) || 0;
    App.Store.save(e);
    render();
    toast(e.restMin == null ? `${e.cat || "この種目"}の休みを、大会と同じにしました` : `${e.cat || "この種目"}の試合のあとの休みを${e.restMin ? e.restMin + "分" : "なし"}にしました`);
  };
  Ch["run-rest"] = (b) => {
    const sh = shellOf(ui.taikaiId);
    if (!sh) return;
    sh.restMin = Number(b.value) || 0;
    App.Store.save(sh);
    render();
    toast(sh.restMin ? `試合のあとの休みを${sh.restMin}分にしました` : "試合のあとの休みを「なし」にしました");
  };
  /* 休み中の表示を、時間がたつにつれて新しくする(大会の画面を開いているときだけ・入力中は待つ) */
  setInterval(() => {
    const a = document.activeElement;
    if (document.hidden || (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName))) return;
    if (ui.view === "taikai" || (App.ev && App.ev() && App.ev().taikai && ui.view === "event")) render();
  }, 30000);
  Object.assign(A, {
    "run-start": (b) => {
      const e = evById(b.dataset.id),
        k = b.dataset.k;
      if (!e) return;
      const inp = document.querySelector(`[data-run-ct="${CSS.escape(e.id + "|" + k)}"]`),
        v = inp ? Core.courtName(inp.value) : "";
      e.ct = e.ct || {};
      e.lv = e.lv || {};
      if (v) e.ct[k] = v;
      e.lv[k] = true;
      App.Store.save(e);
      // 審判の案があれば、試合開始のときの案で決めて残す(試合中の行に出す)
      const x = matchesOf(e.taikai.id).find((m) => m.e.id === e.id && m.k === k);
      if (x && App.tkRefFix && App.tkRefFix(x)) App.Store.save(e);
      render();
      const clash = App.tkCourtClash(e, k),
        warn = [...((b.closest(".run-row") || document.createElement("i")).querySelectorAll(".busy-chip"))].map((c) => c.textContent.trim()).filter(Boolean);
      if (!clash && warn.length) toast(`${v ? Core.courtLabel(v) + "で" : ""}試合開始にしました。ただし ${warn.join(" / ")}`, 8000);
      else if (clash) toast(`${Core.courtLabel(v)}は、${clash}がまだ試合中です。コート番号を確かめてください`, 7000);
      else toast(v ? `${Core.courtLabel(v)}で試合開始にしました` : "試合開始にしました(コート番号はあとからでも入れられます)");
    },
    /* 開始を取り消す(12/25 まで「試合中止」。協会の規程の「中止」は後日やり直す意味なので変えた): 試合開始を取り消して「次に呼べる試合」に戻す。入れた点数とコート番号は残す */
    "run-stop": (b) => {
      const e = evById(b.dataset.id),
        k = b.dataset.k;
      if (!e) return;
      const x = matchesOf(e.taikai.id).find((m) => m.e.id === e.id && m.k === k);
      if (!x || !x.live) return render();
      if (!App.askOk(`${e.cat ? e.cat + " " : ""}${noOf(x)}の試合開始を取り消して、「次に呼べる試合」に戻しますか？(入れた点数とコート番号は残ります)`)) return;
      e.lv = e.lv || {};
      e.lv[k] = false;
      if (e.refBy && e.refBy[k]) {
        e.refBy = Object.assign({}, e.refBy);
        delete e.refBy[k]; // 審判は、もう一度試合開始したときに決め直す
      }
      if (ui.tkEnd === e.id + "|" + k) ui.tkEnd = "";
      App.Store.save(e);
      render();
      toast(`${noOf(x)}の試合開始を取り消しました。「次に呼べる試合」から、もう一度試合開始できます`);
    },
    /* 試合終了: その行の下に「どちらの勝ち・点数を入れる」を出す(団体戦は点数の画面へ) */
    "run-end": (b) => {
      const e = evById(b.dataset.id),
        key = b.dataset.id + "|" + b.dataset.k;
      if (!e) return;
      if (e.type === "team") return A["run-open"](b);
      ui.tkEnd = ui.tkEnd === key ? "" : key;
      render();
    },
    "run-end-x": () => {
      ui.tkEnd = "";
      render();
    },
    "run-win": (b) => {
      const e = evById(b.dataset.id),
        k = b.dataset.k,
        w = b.dataset.w;
      if (!e) return;
      const x = matchesOf(e.taikai.id).find((m) => m.e.id === e.id && m.k === k);
      if (!x || x.done || (w !== x.a && w !== x.b)) return ((ui.tkEnd = ""), render());
      const g = k.startsWith("b:") ? ((e.bracket.results[k.slice(2)] || {}).g || []) : Core.gamesOf(e, x.a, x.b) || [];
      const has = g.some((y) => y && (y[0] != null || y[1] != null));
      const wn = ((w === x.a ? x.A : x.B) || {}).name || "";
      if (has && !App.askOk(`途中まで入れた点数は消えて、点数なしの${wn}の勝ちになります。よろしいですか？(点数を残すときは「点数を入れる」から入れてください)`)) return;
      if (k.startsWith("b:")) Core.setBWin(e, x.n, w);
      else Core.setWin(e, x.a, x.b, w);
      ui.tkEnd = "";
      App.Store.save(e);
      render();
      toast(`${noOf(x)}を試合終了にしました(${wn}の勝ち)`);
    },
    /* 打ち切り: 「試合終了」の下で入れた点数を残して、選んだ方の勝ちにする */
    /* 点数を入れて試合終了(個人戦): 「試合終了」の下で入れた点数で勝ちを決める。決まらないときは点数だけ残して知らせる(12/30) */
    "run-score": (b) => {
      const e = evById(b.dataset.id),
        k = b.dataset.k;
      if (!e || e.type === "team") return;
      const x = matchesOf(e.taikai.id).find((m) => m.e.id === e.id && m.k === k);
      if (!x || x.done) return ((ui.tkEnd = ""), render());
      const box = b.closest(".run-cut"),
        cap = Core.scoreCap(e),
        g = Array.from({ length: e.games }, () => [null, null]);
      let bad = false,
        any = false;
      (box ? box.querySelectorAll("[data-run-cg]") : []).forEach((inp) => {
        const t = String(inp.value || "").replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).trim();
        if (t === "") return;
        const v = /^\d{1,2}$/.test(t) ? +t : NaN;
        if (!(v >= 0 && v <= cap)) bad = true;
        else {
          g[+inp.dataset.runCg][+inp.dataset.s] = v;
          any = true;
        }
      });
      if (bad) return toast(`点数は 0〜${cap} の数で入れてください`);
      if (!any) return toast("点数を入れてください");
      g.forEach((y, gi) =>
        y.forEach((v, side) => {
          if (k.startsWith("b:")) Core.setBScore(e, x.n, gi, side, v);
          else Core.setScore(e, x.a, x.b, gi, side, v);
        })
      );
      App.Store.save(e);
      const w = k.startsWith("b:") ? (((Core.findNode(Core.bracketState(e), k.slice(2)) || {}).o || {}).winner || null) : Core.outcome(e, x.a, x.b).winner;
      if (!w) {
        render();
        return toast(`この点数では、まだ勝ちが決まりません(${Core.needOf(e)}ゲーム先に取った方の勝ち)。点数を確かめてください`, 7000);
      }
      const wn = ((w === x.a ? x.A : x.B) || {}).name || "";
      ui.tkEnd = "";
      render();
      toast(`${noOf(x)}を試合終了にしました(${wn}の勝ち)`);
    },
    "run-cut": (b) => {
      const e = evById(b.dataset.id),
        k = b.dataset.k,
        w = b.dataset.w;
      if (!e || e.type === "team") return;
      const x = matchesOf(e.taikai.id).find((m) => m.e.id === e.id && m.k === k);
      if (!x || x.done || (w !== x.a && w !== x.b)) return ((ui.tkEnd = ""), render());
      const box = b.closest(".run-cut"),
        cap = Core.scoreCap(e),
        g = Array.from({ length: e.games }, () => [null, null]);
      let bad = false;
      (box ? box.querySelectorAll("[data-run-cg]") : []).forEach((inp) => {
        const t = String(inp.value || "").replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).trim();
        if (t === "") return;
        const v = /^\d{1,2}$/.test(t) ? +t : NaN;
        if (!(v >= 0 && v <= cap)) bad = true;
        else g[+inp.dataset.runCg][+inp.dataset.s] = v;
      });
      if (bad) return toast(`点数は 0〜${cap} の数で入れてください`);
      g.forEach((y, gi) =>
        y.forEach((v, side) => {
          if (k.startsWith("b:")) Core.setBScore(e, x.n, gi, side, v);
          else Core.setScore(e, x.a, x.b, gi, side, v);
        })
      );
      if (k.startsWith("b:")) Core.setBCut(e, x.n, w);
      else Core.setCut(e, x.a, x.b, w);
      const wn = ((w === x.a ? x.A : x.B) || {}).name || "";
      ui.tkEnd = "";
      App.Store.save(e);
      render();
      toast(`${noOf(x)}を打ち切りにしました(${wn}の勝ち)`);
    },
    "run-open": (b) => {
      const e = evById(b.dataset.id);
      if (!e) return;
      App.setCurrent(e.id);
      Object.assign(ui, { view: "event", tab: e.mode === "tournament" ? "bracket" : "matches", bmatch: b.dataset.k.startsWith("b:") ? b.dataset.k.slice(2) : null, bFilter: "all" });
      // リーグ戦: その試合のリーグを開く(開いていたリーグのままだと、ほかのリーグの試合が見つからない)
      if (b.dataset.k.startsWith("l:")) {
        const [x, y] = b.dataset.k.slice(2).split("__");
        const li = (e.leagues || []).findIndex((l) => l.ids.includes(x) && l.ids.includes(y));
        if (li >= 0) ui.league = li;
      }
      render();
      const el = b.dataset.k.startsWith("b:") ? document.getElementById("bm-" + b.dataset.k.slice(2)) : document.getElementById("m-" + b.dataset.k.slice(2));
      if (el) el.scrollIntoView({ block: "center" });
    },
    "print-run-all": () => {
      const pass = (x) => (App.tkVenuePass ? App.tkVenuePass(ui.taikaiId, x) : true);
      App.ssPrintRows(matchesOf(ui.taikaiId).filter((x) => x.ready && !x.done && !x.live && pass(x)).sort((x, y) => String(x.e.catOrder).localeCompare(String(y.e.catOrder), "ja", { numeric: true }) || x.order - y.order));
    },
    "print-run-ss": (b) => {
      const e = evById(b.dataset.id);
      if (!e) return;
      App.setCurrent(e.id);
      A["print-scoresheet"]({ dataset: { k: b.dataset.k } });
    },
  });

  /* ---------- 出欠確認(はじめは全員出席。来ていない人のチェックを外す) ---------- */
  function people(t) {
    const m = new Map();
    t.kids.forEach((e) =>
      e.players.forEach((p) => {
        const k = pkey(p);
        if (!m.has(k)) m.set(k, { k, name: p.name, school: (p.school || "").trim(), cats: new Set() });
        m.get(k).cats.add(e.cat || e.name);
      })
    );
    return [...m.values()];
  }
  function receptionHTML(t) {
    if (!t.shell) return "";
    const ps = people(t),
      abs = new Set(t.shell.absent || []);
    if (!ps.length) return "";
    const by = {};
    ps.forEach((p) => (by[p.school || "(学校なし)"] = by[p.school || "(学校なし)"] || []).push(p));
    const open = !!ui.tkRecOpen;
    const nAbs = ps.filter((p) => abs.has(p.k)).length;
    return `<details class="card rec" ${open ? "open" : ""} data-rec><summary><h2 style="margin:0;display:inline">出欠確認</h2> <span class="faint">出席 ${ps.length - nAbs}人${nAbs ? ` · 欠席 ${nAbs}人` : ""}(全${ps.length}人)</span></summary><p class="faint">チェックを外すと欠席になり、その人の試合が全種目まとめて棄権になります(ダブルスはペアごと)。もう一度押すと戻ります。団体戦はオーダーから外してください。</p>${Object.keys(by)
      .sort((a, b) => a.localeCompare(b, "ja"))
      .map((sc) => {
        const l = by[sc],
          na = l.filter((p) => abs.has(p.k)).length;
        return `<div class="rec-sch"><b>${esc(sc)}</b> <span class="faint">${l.length - na}/${l.length}人${na ? ` · 欠席 ${na}人` : ""}</span><div class="rec-list">${l
          .map((p) => {
            const a = abs.has(p.k);
            return `<button class="rec-p ${a ? "is-abs" : ""}" data-action="rec-abs" data-k="${esc(p.k)}" role="checkbox" aria-checked="${!a}"><i class="rec-box" aria-hidden="true">${a ? "" : "✓"}</i><span>${esc(p.name)}</span><small>${[...p.cats].map(esc).join("・")}</small><em>${a ? "欠席" : "出席"}</em></button>`;
          })
          .join("")}</div></div>`;
      })
      .join("")}</details>`;
  }
  App.tkReceptionHTML = receptionHTML;
  document.addEventListener("toggle", (ev) => ev.target && ev.target.hasAttribute && ev.target.hasAttribute("data-rec") && (ui.tkRecOpen = ev.target.open), true);
  /* 欠席の人の試合を棄権にする(欠席でなくなったら、欠席で付けた棄権だけ外す) */
  function applyAbsent(tid) {
    const sh = shellOf(tid);
    if (!sh) return 0;
    // 欠席の人と、第19条(棄権した人はほかの種目に出られない)で「残りを棄権にする」とした人
    const abs = new Set([...(sh.absent || []), ...(sh.out19 || [])]);
    let n = 0;
    kidsOf(tid).forEach((e) => {
      const em = Core.entryMap(e),
        pm = Core.playerMap(e);
      const absentEntry = (id) => ((em[id] && em[id].ids) || []).some((i) => pm[i] && abs.has(pkey(pm[i])));
      e.absWo = e.absWo || {};
      let changed = false;
      if (e.type === "team") return; // 団体戦はオーダーで
      if (e.mode === "tournament" && e.bracket) {
        for (let pass = 0; pass < 8; pass++) {
          let any = false;
          const st = Core.bracketState(e);
          Core.bracketMatches(st).forEach((x) => {
            if (!ready(x.a, x.b)) return;
            const k = "b:" + x.mid,
              who = absentEntry(x.a) ? x.a : absentEntry(x.b) ? x.b : null;
            const r = e.bracket.results[x.mid];
            if (who && !(x.o && x.o.winner)) {
              Core.setBWo(e, x, who);
              e.absWo[k] = who;
              any = changed = true;
              n++;
            } else if (!who && e.absWo[k] && r && r.wo === e.absWo[k]) {
              Core.setBWo(e, x, null);
              delete e.absWo[k];
              any = changed = true;
            }
          });
          if (!any) break;
        }
      } else if (e.mode === "league")
        e.leagues.forEach((l) =>
          Core.roundRobin(l.ids).forEach((r) =>
            r.pairs.forEach(([a, b]) => {
              const k = "l:" + Core.keyOf(a, b),
                who = absentEntry(a) ? a : absentEntry(b) ? b : null,
                o = Core.outcome(e, a, b);
              if (who && !o.winner) {
                Core.setWo(e, a, b, who);
                e.absWo[k] = who;
                changed = true;
                n++;
              } else if (!who && e.absWo[k] && Core.woOf(e, a, b) === e.absWo[k]) {
                Core.setWo(e, a, b, null);
                delete e.absWo[k];
                changed = true;
              }
            })
          )
        );
      if (changed) App.Store.save(e);
    });
    return n;
  }
  App.tkApplyAbsent = applyAbsent;
  App.tkMatchesOf = matchesOf;
  /* 同じコート(同じ会場)で、もう試合中の別の試合があれば「〇〇 第3試合」を返す。なければ "" */
  App.tkCourtClash = (e, k) => {
    if (!e || !e.taikai) return "";
    const ct = (e.ct || {})[k];
    if (!ct) return "";
    const vOf = (x) => (App.tkVenueIdOf ? App.tkVenueIdOf(x.e, x.k) : "");
    const me = { e, k },
      x = matchesOf(e.taikai.id).find((m) => m.live && !m.done && m.court === ct && !(m.e.id === e.id && m.k === k) && vOf(m) === vOf(me));
    return x ? `${x.e.cat || ""} ${typeof x.num === "number" ? "第" + x.num + "試合" : x.num}`.trim() : "";
  };
  const flipAbsent = (sh, k) => {
    const s = new Set(sh.absent || []);
    if (s.has(k)) s.delete(k);
    else s.add(k);
    sh.absent = [...s];
    App.Store.save(sh);
    return { s, n: applyAbsent(sh.taikai.id) };
  };
  /* 選手の画面の「消す」から欠席にするとき(1/2)。出欠確認のない大会と、同じ名前・学校の人がほかにもいるとき(どちらの人か分からない)は null
     on: もう欠席 / cats: 一緒に棄権になるほかの種目 / set(): 欠席にする */
  App.tkAbsentOf = (e, p) => {
    const sh = e.taikai && shellOf(e.taikai.id),
      k = pkey(p);
    if (!sh || e.players.some((x) => x !== p && pkey(x) === k)) return null;
    return {
      on: (sh.absent || []).includes(k),
      cats: kidsOf(e.taikai.id).filter((x) => x !== e && x.type !== "team" && x.players.some((q) => pkey(q) === k)).map((x) => x.cat || x.name),
      set: () => {
        const { n } = flipAbsent(sh, k);
        render();
        App.toast(`${nameOfKey(k)} を欠席にしました(${n ? `${n}試合を棄権に` : "次の相手が決まったら棄権になります"})。戻すときは、大会の画面の「出欠確認」で押します`, 8000);
      },
    };
  };
  A["rec-abs"] = (b) => {
    const sh = shellOf(ui.taikaiId),
      k = b.dataset.k;
    if (!sh) return;
    const { s, n } = flipAbsent(sh, k);
    ui.tkRecOpen = true;
    render();
    toast(s.has(k) ? `${nameOfKey(k)} を欠席にしました${n ? `(${n}試合を棄権に)` : ""}` : `${nameOfKey(k)} を出席に戻しました`);
  };

  /* ---------- 参加申込をまとめて入れる ---------- */
  const z2h = (s) => String(s || "").replace(/[Ａ-Ｚａ-ｚ０-９]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0xfee0));
  /* 種目のうしろ(前)に書いた「1部」「40歳以上」など。決まった種目の字を取った残り(1/2) */
  const tagOfToken = (tok) => {
    let s = z2h(tok).replace(/[()（）【】「」［］\[\]]/g, " ");
    s = s.replace(/混合|ミックス|ミクス|男子|女子|混|男|女/, " ");
    const r = s.replace(/ダブルス|シングルス|ダブル|シングル|団体戦|団体|複|単/, " ");
    s = r !== s ? r : s.replace(/(^|[^A-Za-z])(MIX\s*D?|XD|MXD?|[BGMW]?[SD])(?![A-Za-z](?!級|クラス))/i, "$1 ");
    return s.replace(/\s+/g, " ").trim();
  };
  const tagKey = (v) => String(v || "").normalize("NFKC").replace(/[\s()]/g, "").toLowerCase();
  // 種目を分ける言葉(これ以外の書きこみは、今までどおり読みとばす)
  const TAG_WORD = /部|級|歳|才|代$|クラス|以上|以下|未満|一般|初心者|シニア|ジュニア|オープン|マスターズ|壮年|[1-6]年|[小中高][1-6]/;
  function catOfToken(tok) {
    const s = z2h(tok).replace(/\s+/g, "");
    if (!s) return null;
    // 混合は「ミックス」「XD」「MX」「Mix」とも書く(12/30 コーチ目線の点検: 前は「ダブルス」という別の種目ができていた)
    const mix = /混|ミックス|ミクス|XD|MX|MIX/i.test(s);
    const sex = mix ? "混合" : /女|GS|GD|WS|WD/i.test(s) ? "女子" : /男|BS|BD|MS|MD/i.test(s) ? "男子" : "";
    const type = /団体/.test(s) ? "team" : mix || /ダブル|複|D$|D[^a-z]|D[A-E](級|クラス)/i.test(s) ? "doubles" : /シングル|単|S$|S[^a-z]|S[A-E](級|クラス)/i.test(s) ? "singles" : null;
    if (!type) return null;
    return { sex, type, cat: type === "team" ? `${sex}団体` : `${sex}${type === "doubles" ? "ダブルス" : "シングルス"}`, tag: tagOfToken(tok) };
  }
  function parseEntries(text, kids = []) {
    const lines = String(text || "")
      .split(/\r?\n/)
      .map((l) => l.replace(/\u3000/g, " ").trimEnd())
      .filter((l) => l.trim());
    if (!lines.length) return { rows: [], bad: [] };
    const split = (l) => (l.includes("\t") ? l.split("\t") : l.split(/,|\s{2,}/)).map((x) => x.trim());
    let cols = { name: 0, school: 1, cat: 2, partner: 3, level: 4, plevel: 5, kana: -1, grade: -1 };
    const h = split(lines[0]);
    if (h.some((x) => /名前|氏名/.test(x))) {
      cols = { name: -1, school: -1, cat: -1, partner: -1, level: -1, plevel: -1, kana: -1, grade: -1 };
      h.forEach((x, i) => {
        if (/ふりがな|フリガナ|かな|カナ/.test(x)) cols.kana = i;
        else if (/ペア.*(ランク|レベル)/.test(x)) cols.plevel = i;
        else if (/名前|氏名/.test(x) && cols.name < 0) cols.name = i;
        else if (/学校|所属|チーム/.test(x)) cols.school = i;
        else if (/種目/.test(x)) cols.cat = i;
        else if (/ペア|パートナー|相手/.test(x)) cols.partner = i;
        else if (/ランク|レベル/.test(x)) cols.level = i;
        else if (/学年/.test(x)) cols.grade = i;
      });
      lines.shift();
    }
    const rows = [],
      bad = [];
    lines.forEach((l) => {
      const c = split(l),
        g = (i) => (i >= 0 ? (c[i] || "").trim() : "");
      const name = g(cols.name).replace(/\s+/g, " "),
        cell = g(cols.cat),
        // 種目の名前そのまま(Web申込など)なら、その種目
        same = kids.find((k) => (App.tkCatParts(k) || {}).tag && tagKey(k.cat) === tagKey(cell)),
        cats = same
          ? [{ type: same.type, cat: App.tkCatParts(same).base, tag: App.tkCatParts(same).tag }]
          : cell
              .split(/[、,，・\/／]+/)
              .map(catOfToken)
              .filter(Boolean);
      if (!name || !cats.length) return bad.push(l);
      const lv = parseInt(z2h(g(cols.level)), 10),
        plv = parseInt(z2h(g(cols.plevel)), 10);
      rows.push({ name, kana: g(cols.kana), school: g(cols.school), cats, partner: g(cols.partner).replace(/\s+/g, " "), level: lv >= 1 && lv <= 5 ? lv : 3, plevel: plv >= 1 && plv <= 5 ? plv : 0, grade: cols.grade >= 0 && Core.gradeParse ? Core.gradeParse(g(cols.grade), g(cols.school)) || 0 : 0 });
    });
    return { rows, bad };
  }
  const drawn = (e) => (e.mode === "league" ? (e.leagues || []).length > 0 : !!e.bracket);
  const catLabel = (c) => `${c.cat} ${c.tag || ""}`.trim();
  /* 貼った表の種目を、大会の種目に当てる。名前(1部など)が付いた種目があるときだけ、名前まで見る。
     表に名前がなくて、どちらに入れるか決められないときは ask(選んでもらう) */
  function bulkPlan(t, parsed) {
    const P = App.tkCatParts,
      sibs = (c) => t.kids.filter((x) => P(x) && P(x).base === c.cat && x.type === c.type),
      hit = (c) => sibs(c).find((x) => tagKey(P(x).tag) === tagKey(c.tag)) || null;
    parsed.rows.forEach((r) => r.cats.forEach((c) => c.tag && !hit(c) && !TAG_WORD.test(c.tag) && (c.tag = "")));
    const tags = {};
    parsed.rows.forEach((r) => r.cats.forEach((c) => (tags[c.cat] = tags[c.cat] || new Set()).add(tagKey(c.tag))));
    const by = {};
    parsed.rows.forEach((r) =>
      r.cats.forEach((c) => {
        const ss = sibs(c),
          one = ss.length === 1 && (!c.tag || (!P(ss[0]).tag && tags[c.cat].size === 1)) ? ss[0] : null;
        if (one && !hit(c)) c.tag = P(one).tag;
        const k = `${c.cat} ${tagKey(c.tag)}`;
        (by[k] = by[k] || { c, rows: [] }).rows.push(r);
      })
    );
    return Object.values(by).map((g) => {
      const kid = hit(g.c),
        ss = sibs(g.c);
      if (kid || g.c.tag || ss.length < 2) return { ...g, kid };
      const pick = ss.find((x) => x.id === (ui.tkBulkPick || {})[g.c.cat]) || null;
      return { ...g, kid: pick, ask: ss };
    });
  }
  const SAMPLE_ROWS = [
    ["名前", "学校", "種目", "ペアの相手", "ランク(5が強い)", "ペアのランク"],
    ["佐藤 大翔", "桜ヶ丘", "男子S・混合D", "山本 結衣", "4", "5"],
    ["鈴木 蓮", "桜ヶ丘", "男子S・男子D", "田中 陸", "3", "4"],
    ["田中 陸", "桜ヶ丘", "男子D", "鈴木 蓮", "3", "4"],
    ["山本 結衣", "青葉台", "女子D", "中村 美咲", "5", "5"],
    ["山本 結衣", "青葉台", "混合D", "佐藤 大翔", "5", "5"],
    ["中村 美咲", "青葉台", "女子D", "山本 結衣", "5", "5"],
  ];
  function bulkHTML(t) {
    const txt = ui.tkBulk || "";
    const parsed = parseEntries(txt, t.kids),
      plan = bulkPlan(t, parsed);
    const ex = `<div class="table-wrap"><table class="bulk-ex"><thead><tr><th></th>${["A", "B", "C", "D", "E", "F"].map((c) => `<th>${c}</th>`).join("")}</tr></thead><tbody>${SAMPLE_ROWS.map((r, i) => `<tr><th>${i + 1}</th>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    return `<details class="card bulk" ${ui.tkBulkOpen ? "open" : ""} data-bulk><summary><h2 style="margin:0;display:inline">名簿をExcelから一度に入れる</h2> <span class="faint">全部の種目の選手を、1回で入れられます(種目ごとに入れるなら使わなくて大丈夫です)</span></summary>
      <ol class="bulk-steps">
        <li><b>Excelでこの形の表を作る</b><span class="faint">1人1行。種目は「男子S」「女子D」「混合D」「男子団体」などでOK。2種目に出る人は「男子S・男子D」。ダブルスは「ペアの相手」に名前を書くと組になります。女子Dと混合Dのように相手がちがうときは、種目ごとに行を分けます。「ペアのランク」の列はなくてもかまいません(ないときは2人のランクの平均)。<b>ランクは1〜5で、5がいちばん強い</b>です。シードや組み合わせに使い、空なら3になります。${t.kids.some((x) => (App.tkCatParts(x) || {}).tag) ? "「1部」などの名前を付けた種目は、「男子S 1部」のように書きます。" : ""}</span>${ex}
          <div class="row"><button class="btn btn-secondary btn-sm" data-action="tk-bulk-tpl">この形のExcel(ひな形)をダウンロード</button><button class="btn btn-ghost btn-sm" data-action="tk-bulk-sample">見本を下に入れてみる</button></div></li>
        <li><b>表を選んでコピーし、ここに貼る</b>
          <textarea class="input" id="tk-bulk" data-input="tk-bulk" rows="5" style="width:100%" placeholder="ここに貼り付け(Ctrl+V)">${esc(txt)}</textarea></li>
        <li><b>中身を確かめて「入れる」</b><div id="tk-bulk-prev">${bulkPrevHTML(parsed, plan)}</div></li>
      </ol></details>`;
  }
  function bulkPrevHTML(parsed, plan) {
    if (!parsed.rows.length && !parsed.bad.length) return `<p class="faint" style="margin:0">貼ると、ここに「どの種目に誰が入るか」が出ます。</p>`;
    const list = parsed.rows
      .slice(0, 30)
      .map((r) => `<tr><td>${esc(r.name)}</td><td>${esc(r.school)}</td><td>${r.cats.map((c) => `<span class="chip">${esc(catLabel(c))}</span>`).join(" ")}</td><td>${r.partner ? `ペア: ${esc(r.partner)}` : ""}</td><td class="rk">ランク${esc(String(r.level))}${r.partner && r.plevel ? ` / ペア${esc(String(r.plevel))}` : ""}</td></tr>`)
      .join("");
    const asks = plan.filter((g) => g.ask);
    return `<div class="stack" style="gap:8px"><div class="row" style="gap:6px">${plan.map((g) => `<span class="chip ${g.kid || g.ask ? "" : "chip-live"}">${esc(g.kid ? g.kid.cat : catLabel(g.c))} ${g.rows.length}人${g.kid || g.ask ? "" : "(新しく作ります)"}</span>`).join("")}</div>
      ${asks.map((g) => `<div class="bulk-ask"><b>${esc(g.c.cat)}の${g.rows.length}人を、どの種目に入れますか？</b><div class="row">${g.ask.map((x) => `<button type="button" class="btn btn-sm ${g.kid === x ? "btn-primary" : "btn-secondary"}" data-action="tk-bulk-pick" data-cat="${esc(g.c.cat)}" data-id="${esc(x.id)}" aria-pressed="${g.kid === x}">${esc(x.cat)}</button>`).join("")}</div></div>`).join("")}
      <div class="table-wrap"><table class="bulk-prev"><tbody>${list}</tbody></table></div>${parsed.rows.length > 30 ? `<span class="faint">ほか ${parsed.rows.length - 30}人</span>` : ""}
      ${parsed.rows.some((r) => r.partner) && !parsed.rows.some((r) => r.plevel) ? `<span class="faint">ペアのランクは、2人のランク(シングルスのランク)の平均で入ります。ペアだけのランクにするときは「ペアのランク」の列を足すか、入れたあと種目の画面のペアの欄で直してください。</span>` : ""}
      ${(() => { const d = parsed.rows.length - new Set(parsed.rows.map((r) => pkey(r))).size; return d ? `<span class="faint">同じ名前・学校が2回ある行が${d}行あります(1人にまとめます。種目は合わせて入ります)</span>` : ""; })()}
      ${(() => { const st = plan.filter((g) => g.kid && drawn(g.kid)); return st.length ? `<span class="perr">${st.map((g) => esc(g.kid.cat)).join("・")}は、もう組み合わせを作っています。入れた人は${st.some((g) => g.kid.mode === "league") ? "リーグ・" : ""}トーナメント表に自動では入りません(入れたあと、その種目の画面で空き枠に入れるか、組み合わせを作り直してください)。</span>` : ""; })()}
      ${parsed.bad.length ? `<span class="perr">読めなかった行が ${parsed.bad.length}行あります(名前か種目がない): ${parsed.bad.slice(0, 3).map(esc).join(" / ")}</span>` : ""}
      <div class="row"><button class="btn btn-primary" data-action="tk-bulk-go" ${parsed.rows.length && !asks.some((g) => !g.kid) ? "" : "disabled"}>この${parsed.rows.length}人を入れる</button><button class="btn btn-ghost btn-sm" data-action="tk-bulk-clear">消す</button></div></div>`;
  }
  A["tk-bulk-sample"] = () => {
    ui.tkBulk = SAMPLE_ROWS.map((r) => r.join("\t")).join("\n");
    ui.tkBulkOpen = true;
    render();
  };
  A["tk-bulk-tpl"] = () => {
    const csv = "\ufeff" + SAMPLE_ROWS.map((r) => r.map((c) => (/[",]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(",")).join("\r\n") + "\r\n";
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "meibo-hinagata.csv";
    document.body.appendChild(a);
    a.click();
    setTimeout(() => (URL.revokeObjectURL(a.href), a.remove()), 1000);
  };
  App.tkBulkHTML = bulkHTML;
  document.addEventListener("toggle", (ev) => ev.target && ev.target.hasAttribute && ev.target.hasAttribute("data-bulk") && (ui.tkBulkOpen = ev.target.open), true);
  const prevIn = App.input;
  App.input = (t) => {
    if (prevIn(t)) return true;
    if (t.dataset.input !== "tk-bulk") {
      if (t.dataset.runCt != null) return true;
      return false;
    }
    ui.tkBulk = t.value;
    const tk = App.tkInfo && App.tkInfo(ui.taikaiId),
      box = document.getElementById("tk-bulk-prev");
    if (tk && box) {
      const parsed = parseEntries(t.value, tk.kids);
      box.innerHTML = bulkPrevHTML(parsed, bulkPlan(tk, parsed));
    }
    return true;
  };
  A["tk-bulk-pick"] = (b) => {
    ui.tkBulkPick = Object.assign({}, ui.tkBulkPick, { [b.dataset.cat]: b.dataset.id });
    ui.tkBulkOpen = true;
    render();
  };
  A["tk-bulk-clear"] = () => {
    ui.tkBulkPick = null;
    ui.tkBulk = "";
    render();
  };
  A["tk-bulk-go"] = () => {
    let t = App.tkInfo(ui.taikaiId);
    if (!t) return;
    const parsed = parseEntries(ui.tkBulk || "", t.kids);
    let plan = bulkPlan(t, parsed);
    if (plan.some((g) => g.ask && !g.kid)) return;
    // ない実施種目を足す
    plan.filter((g) => !g.kid).forEach((g) => App.tkAddKid(App.tkInfo(ui.taikaiId), { sex: g.c.sex, type: g.c.type, fmt: "1d2s", how: "tournament", cat: catLabel(g.c) }));
    t = App.tkInfo(ui.taikaiId);
    plan = bulkPlan(t, parsed);
    /* ペアの相手の行を探す。同じ名前の人が別の学校にもいるときは、相手の側にも自分の名前が書いてある人 → 同じ学校の人(1/2。前は、先に書いてある人にしていたので、別の学校の人と組になることがあった) */
    const nk = (v) => String(v || "").replace(/\s+/g, ""),
      byName = {};
    parsed.rows.forEach((r) => (byName[nk(r.name)] = byName[nk(r.name)] || []).push(r));
    const mateOf = (g, r) => {
      const c = (byName[nk(r.partner)] || []).filter((x) => x !== r),
        best = (a) => a.find((x) => nk(x.school) === nk(r.school)) || a[0];
      const back = c.filter((x) => nk(x.partner) === nk(r.name));
      return best(back.filter((x) => g.rows.includes(x))) || best(back) || c.find((x) => nk(x.school) === nk(r.school)) || (new Set(c.map((x) => nk(x.school))).size === 1 ? c[0] : null) || { name: r.partner, school: r.school, level: r.level };
    };
    let nP = 0,
      nPair = 0;
    const late = [];
    plan.forEach((g) => {
      const e = g.kid;
      if (!e) return;
      const have = new Map(e.players.map((p) => [pkey(p), p])),
        nP0 = nP + nPair;
      const ensure = (r) => {
        const k = pkey(r);
        if (have.has(k)) return have.get(k);
        const p = { id: Math.random().toString(36).slice(2, 10), name: r.name, kana: r.kana || "", school: r.school || "", level: r.level || 3, grade: r.grade || 0 };
        e.players.push(p);
        have.set(k, p);
        nP++;
        return p;
      };
      if (e.type === "doubles") {
        const paired = new Set(e.pairs.flatMap((x) => [x.a, x.b]));
        g.rows.forEach((r) => {
          if (!r.partner) return ensure(r);
          const mate = mateOf(g, r);
          const p1 = ensure(r),
            p2 = ensure(mate);
          if (paired.has(p1.id) || paired.has(p2.id) || p1.id === p2.id) return;
          // ペアのランク: 「ペアのランク」の列があればそれ(どちらかの行)。なければ前のとおり2人の平均(種目の画面で直せる)
          const plv = r.plevel || (mate && mate.plevel) || 0;
          e.pairs.push({ id: Math.random().toString(36).slice(2, 10), a: p1.id, b: p2.id, level: plv || Math.round(((p1.level || 3) + (p2.level || 3)) / 2) });
          paired.add(p1.id);
          paired.add(p2.id);
          nPair++;
        });
      } else g.rows.forEach(ensure);
      if (drawn(e) && nP0 !== nP + nPair) late.push(e.cat || e.name);
      App.Store.save(e);
    });
    ui.tkBulk = "";
    ui.tkBulkPick = null;
    ui.tkBulkOpen = false;
    render();
    const nPeople = new Set(parsed.rows.map((r) => pkey(r))).size,
      nDup = parsed.rows.length - nPeople;
    toast(`取り込みました(選手 ${nPeople}人${nPair ? `・ペア ${nPair}組` : ""})${nDup ? `。同じ名前・学校が2回あった${nDup}行は1人にまとめました` : ""}${late.length ? `。${late.join("・")}は組み合わせを作ったあとなので、表にはまだ入っていません。種目の画面で空き枠に入れるか、作り直してください` : ""}`, late.length ? 9000 : undefined);
  };
})();
