/* ============================================================
   にこシステム 画面 (app-taikai-extra) — 大会運営の便利な機能
   - 会場用の大きな表示: 試合中のコートと、次に呼ぶ試合を体育館のテレビ・プロジェクターに
   - 呼び出しの文: 試合を始めたら、放送でそのまま読める文(読み上げ・コピー)
   - タイムテーブル(目安): 開始時刻・コート数・1試合の目安から、試合ごとの予定時刻とコート
   - 大会の複製: 種目・設定をそのまま写して、来年の大会をすぐ作る(選手と結果は写さない)
   - 大会全体の結果をExcelに: 全種目の全試合を1つの表に
   ============================================================ */
(() => {
  "use strict";
  const App = window.App,
    { A, Ch, ui, esc } = App;
  const render = () => App.render(),
    toast = (m, ms) => App.toast(m, ms);
  const all = () => Object.values(App.events() || {});
  const kidsOf = (tid) =>
    all()
      .filter((x) => x.taikai && x.taikai.id === tid && !x.tkShell)
      .sort((a, b) => (a.catOrder || 0) - (b.catOrder || 0));
  const shellOf = (tid) => all().find((x) => x.tkShell && x.taikai && x.taikai.id === tid) || null;
  const no = (x) => (typeof x.num === "number" ? `第${x.num}試合` : `${x.num}`);
  const hm = (t) => {
    const d = new Date(t);
    return `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
  };
  const sch = (q) => (q && q.school && q.school !== q.name ? q.school : "");

  /* ---------- 呼び出しの文 ---------- */
  function sideText(e, ent) {
    if (!ent) return "";
    if (e.type === "team") return ent.name;
    const names = (ent.names || [ent.name]).map((n) => `${n}さん`).join("、");
    return `${sch(ent) ? sch(ent) + "、" : ""}${names}`;
  }
  function callText(x) {
    const e = x.e,
      ref = (e.refBy && e.refBy[x.k]) || "";
    return `${x.court ? `${Core.courtCall(x.court)}、` : ""}${e.cat || ""}、${no(x)}、${x.label}。${sideText(e, x.A)}。対、${sideText(e, x.B)}。${ref ? `審判は、${ref}。` : ""}${x.court ? `${Core.courtCall(x.court)}に入ってください。` : "コートに入ってください。"}`;
  }
  App.tkCallText = callText;

  /* ---------- 審判(負け審): 前の試合で負けた人が、次の試合の審判をする(地区大会でよくあるやり方) ----------
     shell.refRule: "" = 入れない / "court" = 同じコートの前の試合で負けた人(コートが未定なら、いちばん最近負けた人)
     e.refBy[k] = 審判の名前(試合開始のときに決めて残す。呼び出しの帯で直せる) */
  const refRuleOf = (tid) => {
    const sh = shellOf(tid);
    return (sh && sh.refRule) || "";
  };
  const keysOf = (ent, e) => {
    if (!ent) return [];
    const pm = Core.playerMap(e);
    return (ent.ids || []).map((i) => pm[i]).filter(Boolean).map((p) => `${(p.name || "").replace(/\s+/g, "")}|${(p.school || "").replace(/\s+/g, "")}`);
  };
  function refFor(x, list) {
    const e = x.e;
    if (e.refBy && e.refBy[x.k]) return e.refBy[x.k];
    const tid = e.taikai && e.taikai.id;
    if (!tid || !refRuleOf(tid)) return "";
    list = list || App.tkMatchesOf(tid) || [];
    const mine = new Set(x.keys || []);
    // いま試合中の人・ほかの試合の審判をしている人は外す
    const busy = new Set(),
      used = new Set();
    list.forEach((m) => {
      if (m.live && !(m.e.id === e.id && m.k === x.k)) {
        (m.keys || []).forEach((k) => busy.add(k));
        const r = m.e.refBy && m.e.refBy[m.k];
        if (r) used.add(r);
      }
    });
    const vOf = (m) => (App.tkVenueIdOf ? App.tkVenueIdOf(m.e, m.k) : "");
    const done = list
      .filter((m) => m.done && m.o && m.o.winner && !m.o.wo && (m.e.fin || {})[m.k])
      .sort((p, q) => (q.e.fin[q.k] || 0) - (p.e.fin[p.k] || 0));
    const ok = (m) => {
      const lose = m.o.winner === m.a ? m.B : m.A,
        ks = keysOf(lose, m.e);
      if (!lose || !ks.length || ks.some((k) => mine.has(k) || busy.has(k))) return null;
      const t = sideText(m.e, lose);
      return used.has(t) ? null : t;
    };
    const same = x.court ? done.filter((m) => m.court === x.court && vOf(m) === vOf(x)) : [];
    for (const m of [...same.slice(0, 1), ...done]) {
      const t = ok(m);
      if (t) return t;
    }
    return "";
  }
  App.tkRefFor = refFor;
  App.tkRefRule = refRuleOf;
  /* 試合開始のときに審判を決めて残す(あとで「前の試合」が変わっても、呼んだ審判のまま) */
  App.tkRefFix = (x) => {
    const r = refFor(x);
    if (!r) return "";
    x.e.refBy = Object.assign({}, x.e.refBy, { [x.k]: r });
    return r;
  };
  App.tkRefRuleHTML = (tid) => {
    const v = refRuleOf(tid);
    return `<label class="run-rest">呼び出しに審判 <select class="input" data-change="ref-rule"><option value="" ${v ? "" : "selected"}>入れない</option><option value="court" ${v === "court" ? "selected" : ""}>前の試合で負けた人(同じコート)</option></select><span class="faint">試合開始のとき、同じコートの前の試合で負けた人(いなければ、いちばん最近負けた人)を審判にして、呼び出しの文に入れます。呼び出しの帯で直せます</span></label>`;
  };
  Ch["ref-rule"] = (b) => {
    const sh = shellOf(ui.taikaiId);
    if (!sh) return;
    sh.refRule = b.value === "court" ? "court" : "";
    App.Store.save(sh);
    render();
  };
  Ch["call-ref"] = (b) => {
    const [id, ...rest] = (ui.tkCallKey || "").split("|"),
      k = rest.join("|"),
      e = App.events()[id];
    if (!e) return;
    const v = String(b.value || "").replace(/\s+/g, " ").trim().slice(0, 60);
    e.refBy = Object.assign({}, e.refBy);
    if (v) e.refBy[k] = v;
    else delete e.refBy[k];
    App.Store.save(e);
    const x = (App.tkMatchesOf(ui.taikaiId) || []).find((m) => m.e.id === id && m.k === k);
    if (x) {
      ui.tkCall = callText(x);
      callSeen = ui.tkCall; // 審判を直しても、呼び出しからの時間は0にしない
    }
    render();
  };
  /* 試合の進行の上に出す、呼び出しの帯 */
  /* コールタイマー: 呼び出してからの時間。要項の「コールを受けてから5分以内にコートに入ること」の目安(5分で赤く) */
  let callSeen = "";
  const mmss = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, "0")}`;
  const tmText = () => {
    const ms = Date.now() - (ui.tkCallAt || Date.now());
    return ms >= 300000 ? `呼び出しから ${mmss(ms)}。5分たちました(要項によっては棄権)` : `呼び出しから ${mmss(ms)}`;
  };
  setInterval(() => {
    const el = document.querySelector(".call-tm");
    if (!el || !ui.tkCall) return;
    el.textContent = tmText();
    el.classList.toggle("is-over", Date.now() - (ui.tkCallAt || 0) >= 300000);
  }, 1000);
  const refBarHTML = () => {
    const [id, ...rest] = (ui.tkCallKey || "").split("|"),
      e = id && App.events()[id];
    if (!e || !e.taikai || (!refRuleOf(e.taikai.id) && !(e.refBy && e.refBy[rest.join("|")]))) return "";
    const v = (e.refBy && e.refBy[rest.join("|")]) || "";
    return `<label class="call-ref">審判 <input class="input" data-change="call-ref" value="${esc(v)}" maxlength="60" placeholder="審判の名前(空なら呼ばない)" aria-label="審判"></label>`;
  };
  App.tkCallBarHTML = () => {
    // 呼び出した試合が終わったら、呼び出しの帯は消す(「5分たちました」が残り続けないように)
    if (ui.tkCall && ui.tkCallKey && App.tkMatchesOf) {
      const x = App.tkMatchesOf(ui.taikaiId).find((m) => m.e.id + "|" + m.k === ui.tkCallKey);
      if (x && x.done) ui.tkCall = ui.tkCallKey = "";
    }
    if (ui.tkCall && ui.tkCall !== callSeen) ui.tkCallAt = Date.now();
    callSeen = ui.tkCall || "";
    return ui.tkCall
      ? `<div class="call-bar" role="status"><span class="call-tx">📣 ${esc(ui.tkCall)}<span class="call-tm ${Date.now() - (ui.tkCallAt || 0) >= 300000 ? "is-over" : ""}">${esc(tmText())}</span></span>${refBarHTML()}<span class="row"><button class="btn btn-primary btn-sm" data-action="call-say">読み上げ</button><button class="btn btn-secondary btn-sm" data-action="call-copy">コピー</button><button class="btn btn-ghost btn-sm" data-action="call-again">もう一度呼ぶ(時間を0に)</button><button class="btn btn-ghost btn-sm" data-action="call-close">閉じる</button></span></div>`
      : "";
  };
  const say = (t) => {
    try {
      const u = new SpeechSynthesisUtterance(t);
      u.lang = "ja-JP";
      u.rate = 0.95;
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
      return true;
    } catch (_) {
      return false;
    }
  };
  Object.assign(A, {
    "call-say": () => {
      if (!ui.tkCall || !say(ui.tkCall)) toast("この端末では読み上げられません。文をコピーして読んでください");
    },
    "call-copy": async () => {
      try {
        await navigator.clipboard.writeText(ui.tkCall || "");
        toast("呼び出しの文をコピーしました");
      } catch (_) {
        toast("コピーできませんでした");
      }
    },
    "call-again": () => {
      ui.tkCallAt = Date.now();
      if (ui.tkCall) say(ui.tkCall);
      render();
    },
    "call-close": () => {
      ui.tkCall = "";
      render();
    },
    "call-show": (b) => {
      const x = (App.tkMatchesOf(ui.taikaiId) || []).find((m) => m.e.id === b.dataset.id && m.k === b.dataset.k);
      if (!x) return;
      ui.tkCall = callText(x);
      ui.tkCallKey = x.e.id + "|" + x.k;
      render();
    },
  });

  /* ---------- 会場用の大きな表示 ---------- */
  let boardTimer = null;
  function boardHTML(tid) {
    const t = App.tkInfo(tid);
    if (!t) return "";
    const list = App.tkMatchesOf(tid) || [];
    const live = list.filter((x) => x.live).sort((a, b) => (a.court || "").localeCompare(b.court || "", "ja", { numeric: true }));
    const next = list
      .filter((x) => x.ready && !x.done && !x.live)
      .sort((a, b) => a.order - b.order || String(a.e.catOrder).localeCompare(String(b.e.catOrder)))
      .slice(0, 8);
    const who = (x, side) => {
      const p = side ? x.B : x.A;
      return `<span class="bd-p"><b>${esc(p ? p.name : "")}</b><small>${esc(sch(p))}</small></span>`;
    };
    // 試合中の点数(ゲーム数と、各ゲームの点)。団体戦は対戦の勝ち数だけ
    const scoreOf = (x) => {
      const o = x.o || {};
      if (x.e.type === "team") return o.ga || o.gb ? `<div class="bd-sc"><b>${o.ga || 0}−${o.gb || 0}</b></div>` : "";
      let g = [];
      if (x.k.startsWith("b:")) {
        const r = x.e.bracket && x.e.bracket.results[x.k.slice(2)];
        g = r && r.a === x.a && r.b === x.b ? r.g || [] : [];
      } else g = Core.gamesOf(x.e, x.a, x.b) || [];
      const pts = g.filter((y) => y && (y[0] != null || y[1] != null)).map((y) => `${y[0] ?? 0}-${y[1] ?? 0}`);
      const [ga, gb] = App.doneGames ? App.doneGames(x.e, g) : [o.ga || 0, o.gb || 0];
      return pts.length ? `<div class="bd-sc"><b>${ga}−${gb}</b><span>${esc(pts.join("  "))}</span></div>` : "";
    };
    return `<div class="bd-in"><header class="bd-head"><b>${esc(t.name)}</b><span class="bd-clock">${hm(Date.now())}</span><button class="bd-x" data-action="board-close" aria-label="閉じる">閉じる ✕</button></header>
      <div class="bd-courts">${
        live
          .map(
            (x) => `<div class="bd-court"><div class="bd-no${Core.ctCls(x.court)}">${esc(x.court || "−")}<small>コート</small></div><div class="bd-m"><span class="bd-cat">${esc(x.e.cat || "")} · ${esc(no(x))} · ${esc(x.label)}</span><div class="bd-vs">${who(x, 0)}<i>対</i>${who(x, 1)}</div></div>${scoreOf(x)}</div>`
          )
          .join("") || `<p class="bd-empty">いま試合中のコートはありません</p>`
      }</div>
      ${next.length ? `<h3 class="bd-h">次の試合</h3><ol class="bd-next">${next.map((x) => `<li><span class="bd-cat">${esc(x.e.cat || "")} · ${esc(no(x))}</span> ${who(x, 0)}<i>対</i>${who(x, 1)}</li>`).join("")}</ol>` : ""}</div>`;
  }
  function boardDraw() {
    const el = document.getElementById("tk-board");
    if (el) el.innerHTML = boardHTML(el.dataset.tid);
  }
  A["board-open"] = () => {
    let el = document.getElementById("tk-board");
    if (!el) {
      el = document.createElement("div");
      el.id = "tk-board";
      el.className = "tk-board";
      document.body.appendChild(el);
    }
    el.dataset.tid = ui.taikaiId;
    boardDraw();
    try {
      el.requestFullscreen && el.requestFullscreen().catch(() => {});
    } catch (_) {}
    clearInterval(boardTimer);
    boardTimer = setInterval(boardDraw, 10000); // 10秒ごとに新しくする(共同開催のほかの先生が入れた分も)
    document.body.classList.add("board-on");
  };
  A["board-close"] = () => {
    clearInterval(boardTimer);
    const el = document.getElementById("tk-board");
    if (el) el.remove();
    document.body.classList.remove("board-on");
    try {
      document.fullscreenElement && document.exitFullscreen();
    } catch (_) {}
  };
  document.addEventListener("keydown", (ev) => ev.key === "Escape" && document.getElementById("tk-board") && A["board-close"]());
  // 画面がかわったら(点数が入ったなど)すぐ描き直す
  {
    const r0 = App.render;
    App.render = (...x) => {
      const out = r0(...x);
      if (document.getElementById("tk-board")) boardDraw();
      return out;
    };
  }

  /* ---------- タイムテーブル(目安) ---------- */
  /* 組むときに使うもの(大会の画面ではこの端末の大会。選手の画面では、選手用コードで届いた大会を App.tkPlanShare から渡す) */
  const cxOf = (tid) => ({
    kids: kidsOf(tid),
    restMin: App.tkRestMin ? App.tkRestMin(tid) : 15,
    venues: App.tkVenues ? App.tkVenues(tid) : [],
    venueOf: (e, k) => (App.tkVenueIdOf && App.tkVenueIdOf(e, k)) || "",
    states: () => (App.tkMatchesOf ? App.tkMatchesOf(tid) : []),
  });
  function planOf(tid, opt, cx) {
    cx = cx || cxOf(tid);
    const kids = cx.kids;
    const t0 = (() => {
      const [h, m] = String(opt.start || "09:00").split(":").map((x) => parseInt(x, 10) || 0);
      const d = new Date();
      d.setHours(h, m, 0, 0);
      return d.getTime();
    })();
    const courts = Math.max(1, Math.min(40, opt.courts || 4));
    // 昼休み: その間は新しい試合を始めない(始まっていた試合はそのまま終わらせる)
    const L0 = opt.lunch ? (() => { const [h, m] = String(opt.lunch).split(":").map((x) => parseInt(x, 10) || 0); const d = new Date(t0); d.setHours(h, m, 0, 0); return d.getTime(); })() : null,
      L1 = L0 != null ? L0 + Math.max(0, opt.lunchMin || 0) * 60000 : null;
    const items = []; // { e, key, num, label, dur, deps:[item], people:[keys], order }
    kids.forEach((e) => {
      const em = Core.entryMap(e),
        pm = Core.playerMap(e);
      const ppl = (id) => (id && id !== "?" && em[id] ? (em[id].ids || []).map((i) => pm[i]).filter(Boolean).map((p) => p.name.replace(/\s+/g, "") + "|" + p.school) : []);
      const dur = (e.type === "team" ? opt.teamMin : opt.matchMin) * 60000;
      const rest = (e.restMin != null ? e.restMin : cx.restMin) * 60000;
      if (e.mode === "tournament" && e.bracket) {
        const st = Core.bracketState(e),
          byMid = new Map();
        const nodes = [...st.rounds.flat().filter((n) => n.real), ...(st.extra || []), ...(st.third ? [st.third] : [])];
        nodes.forEach((n) => byMid.set(n, { e, key: "b:" + n.mid, num: n.num, label: n.label, dur, rest, n, people: [...ppl(n.a), ...ppl(n.b)], order: n.r * 1000 + n.num, A: em[n.a], B: em[n.b] }));
        byMid.forEach((it) => {
          it.dl = byMid.get(it.n.L);
          it.dr = byMid.get(it.n.R);
          it.deps = [it.dl, it.dr].filter(Boolean);
          items.push(it);
        });
      } else if (e.mode === "league")
        e.leagues.forEach((l, li) => {
          let c = 0;
          Core.roundRobin(l.ids).forEach((r, ri) =>
            r.pairs.forEach(([a, b]) => {
              c++;
              items.push({ e, key: "l:" + Core.keyOf(a, b), num: `${Core.letter(li)}${c}`, label: `${Core.letter(li)}リーグ`, dur, rest, deps: [], people: [...ppl(a), ...ppl(b)], order: (ri + 1) * 1000 + c, A: em[a], B: em[b] });
            })
          );
        });
    });
    // リーグから作った決勝・下位トーナメントは、元のリーグの試合が全部終わってから(1回戦は元のリーグの全試合のあと)
    kids.forEach((e) => {
      if (!e.fromLeague) return;
      const src = items.filter((it) => it.e.id === e.fromLeague);
      if (!src.length) return;
      items.filter((it) => it.e === e && !it.deps.length).forEach((it) => (it.deps = src.slice()));
    });
    // 会場が2つ以上: 会場ごとのコートで組む(試合は、その試合の会場のコートにだけ入る。会場が未定の試合は最初の会場)
    const vs = cx.venues || [],
      multi = vs.length >= 2;
    const fv = multi ? vs.flatMap((v) => Array.from({ length: Math.max(1, Math.min(40, v.courts || 1)) }, (_, i) => ({ v: v.id, n: i + 1, name: v.name }))) : null;
    if (multi) items.forEach((it) => (it.v = cx.venueOf(it.e, it.key) || vs[0].id));
    // 早く空いたコートに、呼べる試合を順に入れていく(同じ選手は休みを空ける・同じ試合の前の回が終わってから)
    const free = Array.from({ length: multi ? fv.length : courts }, () => t0);
    const busy = new Map(); // 人 → 出られる時刻
    let left = items.slice().sort((a, b) => a.order - b.order || (a.e.catOrder || 0) - (b.e.catOrder || 0));
    const out = [];
    /* 今の時刻から組み直す: 終わった試合は外し(終わった時刻を使う)、試合中の試合はそのコートを半分の時間ふさぐ。残りを今から入れる */
    if (opt.now) {
      const st = new Map(cx.states().map((m) => [m.e.id + "|" + m.k, m]));
      free.fill(opt.now);
      left = left.filter((it) => {
        const m = st.get(it.e.id + "|" + it.key);
        if (!m || (!m.done && !m.live)) return true;
        if (m.done) {
          it.end = Math.min(opt.now, (it.e.fin || {})[it.key] || opt.now);
          it.state = "done";
        } else {
          it.end = opt.now + it.dur / 2;
          it.state = "live";
          it.court = Core.courtNo(m.court);
          // 試合中の試合は、空いているコートを1つふさぐ(コート名は「メイン」「A1」など自由なので、名前の番号には合わせない)
          if (!multi) {
            const j = free.indexOf(Math.min(...free));
            free[j] = Math.max(free[j], it.end);
          }
        }
        it.people.forEach((p) => busy.set(p, Math.max(busy.get(p) || 0, it.end + it.rest)));
        return false;
      });
    }
    let guard = 0;
    while (left.length && guard++ < 5000) {
      const ci = free.indexOf(Math.min(...free)),
        T = free[ci];
      if (L0 != null && L1 > L0 && T >= L0 && T < L1) {
        free[ci] = L1;
        continue;
      }
      const readyAt = (it) => Math.max(T, ...it.deps.map((d) => (d.end || Infinity) + d.rest), ...it.people.map((p) => busy.get(p) || 0));
      let best = -1,
        bestAt = Infinity;
      left.forEach((it, i) => {
        if (multi && it.v !== fv[ci].v) return;
        if (it.deps.some((d) => !d.end)) return;
        const at = readyAt(it);
        if (at <= T && best < 0) (best = i), (bestAt = at);
        else if (best < 0 && at < bestAt) bestAt = at;
      });
      if (best < 0) {
        if (bestAt === Infinity) {
          if (!multi) break;
          // この会場の残りが、ほかの会場の試合を待っている(リーグのあとの決勝など): ほかのコートが空くまで待つ
          const wait = left.some((it) => it.v === fv[ci].v) ? Math.min(T + 5 * 60000, ...free.filter((x, j) => j !== ci && x > T && x !== Infinity)) : Infinity;
          free[ci] = wait; // Infinity なら、この会場の試合はもうない(ほかの会場は続ける)
          if (free.every((x) => x === Infinity)) break;
          continue;
        }
        free[ci] = bestAt;
        continue;
      }
      const it = left.splice(best, 1)[0];
      it.start = T;
      it.end = T + it.dur;
      it.court = multi ? fv[ci].n : ci + 1;
      if (multi) it.cl = `${fv[ci].name} ${fv[ci].n}`;
      it.people.forEach((p) => busy.set(p, it.end + it.rest));
      free[ci] = it.end;
      out.push(it);
    }
    if (L0 != null && L1 > L0) out.lunch = [L0, L1];
    return out;
  }
  /* 遅れの目安: 最後に終わった5試合の「終わった時刻 − 予定の終わり」の平均(分)。終わった試合がなければ null */
  function delayOf(tid, o) {
    const pl = planOf(tid, o);
    const d = pl
      .map((it) => ({ fin: (it.e.fin || {})[it.key], end: it.end }))
      .filter((x) => x.fin)
      .sort((a, b) => b.fin - a.fin)
      .slice(0, 5);
    if (!d.length) return null;
    return Math.round(d.reduce((s, x) => s + (x.fin - x.end), 0) / d.length / 60000);
  }
  /* 選手の画面(選手用コード)の呼び出しの目安: 届いた大会(share_get)から、今の時刻で残りの試合を組み直す。
     先生のタイムテーブル(目安)の「残りの試合を今の時刻から組み直す」と同じ計算。
     返すもの: Map(種目id|試合の鍵 → { start, end, court }) */
  App.tkPlanShare = (d, kids, states, now) => {
    const o = Object.assign({ start: "09:00", courts: 8, matchMin: 20, teamMin: 60, lunch: "", lunchMin: 45 }, (d && d.plan) || {});
    // タイムテーブルを開いていない大会は、コートの数を「今使っているコート名の数」から(なければ4)
    if (!(d && d.plan && d.plan.courts)) {
      const names = new Set(states.filter((m) => m.court).map((m) => m.court));
      o.courts = Math.max(names.size, states.filter((m) => m.live).length) || 4;
    }
    // 開始時刻より前なら、開始時刻から
    const [h, mi] = String(o.start || "09:00").split(":").map((x) => parseInt(x, 10) || 0);
    const t0 = new Date(now);
    t0.setHours(h, mi, 0, 0);
    o.now = Math.max(now, t0.getTime());
    const vs = (d && Array.isArray(d.venues) ? d.venues : []).filter((v) => v && v.id);
    const cx = {
      kids,
      restMin: d && d.restMin != null ? d.restMin : 15,
      venues: vs,
      venueOf: (e, key) => {
        if (vs.length < 2) return "";
        let vid = "";
        if (e.mode === "league") {
          const m = /^l:(.+)__(.+)$/.exec(key || "");
          const l = m && (e.leagues || []).find((x) => x.ids.includes(m[1]) && x.ids.includes(m[2]));
          vid = l && e.lgVenue ? e.lgVenue[l.id] || "" : "";
        } else vid = e.venue || "";
        return vs.some((v) => v.id === vid) ? vid : "";
      },
      states: () => states,
    };
    const out = new Map();
    planOf("", o, cx).forEach((it) => out.set(it.e.id + "|" + it.key, { start: it.start, end: it.end, court: it.cl || it.court }));
    return out;
  };
  App.tkDelay = (tid) => {
    const sh = shellOf(tid);
    return sh ? delayOf(tid, Object.assign({ start: "09:00", courts: 8, matchMin: 20, teamMin: 60, lunch: "", lunchMin: 45 }, sh.plan || {})) : null;
  };
  // 60分を超えたら「約2時間15分」のように時間で(「約837分」と出ていた)
  const durText = (m) => (m < 60 ? `${m}分` : m % 60 ? `${Math.floor(m / 60)}時間${m % 60}分` : `${m / 60}時間`);
  const delayText = (m) => (m == null ? "" : Math.abs(m) < 5 ? "ほぼ予定どおり" : m > 0 ? `予定より約${durText(m)}遅れ` : `予定より約${durText(-m)}早い`);
  /* ---------- 公式練習(タイムテーブルと同じ作り) ----------
     試合の前に、学校ごとにコートと時間を割り当てる表。開始・1枠の分・1コートに入る学校数・コート数を入れると、
     参加している学校を上から順に、1枠目のコート1・コート2…に入れていく(にこ先生 12/21)。sh.plan.op に保存 */
  const OP0 = { on: false, start: "08:30", slotMin: 10, per: 2, gap: 0 };
  const opOf = (sh) => Object.assign({}, OP0, { courts: (sh && sh.plan && sh.plan.courts) || 8 }, (sh && sh.plan && sh.plan.op) || {});
  // 参加している学校・チーム(種目の並び順に、最初に出てきた順)
  function schoolsOf(tid) {
    const seen = new Set(),
      out = [];
    const add = (x) => {
      const k = String(x || "").trim();
      if (k && !seen.has(k)) seen.add(k), out.push(k);
    };
    kidsOf(tid).forEach((e) => {
      (e.players || []).forEach((p) => add(p.school));
      if (e.type === "team") Core.entries(e).forEach((t) => add(t.school || t.name));
    });
    return out;
  }
  function opPlan(tid, op) {
    const vs = App.tkVenues ? App.tkVenues(tid) : [],
      courts = vs.length >= 2 ? vs.flatMap((v) => Array.from({ length: Math.max(1, Math.min(40, v.courts || 1)) }, (_, i) => `${v.name} ${i + 1}`)) : Array.from({ length: Math.max(1, Math.min(40, op.courts || 1)) }, (_, i) => String(i + 1));
    const [h, m] = String(op.start || "08:30").split(":").map((x) => parseInt(x, 10) || 0),
      t0 = new Date();
    t0.setHours(h, m, 0, 0);
    const per = Math.max(1, Math.min(8, op.per || 1)),
      slot = Math.max(1, op.slotMin || 1) * 60000,
      gap = Math.max(0, op.gap || 0) * 60000,
      list = schoolsOf(tid),
      rows = [];
    let i = 0,
      k = 0;
    while (i < list.length && k < 200) {
      const st = t0.getTime() + k * (slot + gap);
      courts.forEach((c) => {
        if (i >= list.length) return;
        rows.push({ start: st, end: st + slot, court: c, schools: list.slice(i, i + per) });
        i += per;
      });
      k++;
    }
    return { rows, courts: courts.length, schools: list.length, end: rows.length ? Math.max(...rows.map((r) => r.end)) : t0.getTime() };
  }
  const opTable = (pl, print) =>
    `<table class="tk-pt plan-t op-t"><thead><tr><th>時間</th><th>コート</th><th>学校・チーム</th></tr></thead><tbody>${pl.rows
      .map((r, i, a) => `<tr${i && a[i - 1].start !== r.start ? ' class="op-new"' : ""}><td>${hm(r.start)}〜${hm(r.end)}</td><td>${esc(r.court)}</td><td>${r.schools.map(esc).join(print ? "・" : "<br>")}</td></tr>`)
      .join("")}</tbody></table>`;
  function opHTML(tid, sh) {
    const op = opOf(sh),
      multi = (App.tkVenues ? App.tkVenues(tid) : []).length >= 2;
    const head = `<label class="check"><input type="checkbox" data-change="plan-op" data-k="on" ${op.on ? "checked" : ""}> 公式練習の割り当てを作る</label>`;
    if (!op.on) return `<div class="op-box stack">${head}</div>`;
    const pl = opPlan(tid, op),
      p0 = Object.assign({ start: "09:00" }, sh.plan || {}),
      [h, m] = String(p0.start).split(":").map((x) => parseInt(x, 10) || 0),
      ms = new Date();
    ms.setHours(h, m, 0, 0);
    const over = pl.rows.length && pl.end > ms.getTime();
    return `<div class="op-box stack">${head}<div class="row plan-in"><label class="field"><span>公式練習の開始</span><input class="input" type="time" value="${esc(op.start)}" data-change="plan-op" data-k="start"></label><label class="field"><span>1枠(分)</span><input class="input" type="number" min="1" max="120" value="${op.slotMin}" data-change="plan-op" data-k="slotMin"></label><label class="field"><span>1コートの学校数</span><input class="input" type="number" min="1" max="8" value="${op.per}" data-change="plan-op" data-k="per"></label>${multi ? `<span class="field"><span>コート数</span><span class="faint" style="padding-top:8px">会場ごと(「会場」の欄)</span></span>` : `<label class="field"><span>コート数</span><input class="input" type="number" min="1" max="40" value="${op.courts}" data-change="plan-op" data-k="courts"></label>`}<label class="field"><span>入れ替え(分)</span><input class="input" type="number" min="0" max="30" value="${op.gap}" data-change="plan-op" data-k="gap"></label></div>
      ${pl.rows.length ? `<p class="faint" style="margin:0">参加 ${pl.schools}校・チーム · ${hm(pl.rows[0].start)}〜${hm(pl.end)}</p>${over ? `<p class="plan-dl is-late" style="margin:0"><b>試合の開始(${esc(p0.start)})に重なっています。</b>公式練習の開始を早めるか、1枠の時間を短くしてください。</p>` : ""}<div class="table-wrap">${opTable(pl)}</div>` : `<p class="faint" style="margin:0">選手を入れると、学校・チームの順に割り当てが出ます。</p>`}</div>`;
  }
  function planHTML(tid) {
    const sh = shellOf(tid);
    if (!sh) return "";
    const o = Object.assign({ start: "09:00", courts: 8, matchMin: 20, teamMin: 60, lunch: "", lunchMin: 45 }, sh.plan || {});
    const open = !!ui.tkPlanOpen;
    let body = "";
    if (open) {
      const dl = delayOf(tid, o);
      const re = !!ui.tkPlanNow && dl != null;
      const pl = planOf(tid, re ? Object.assign({}, o, { now: Date.now() }) : o);
      const nm = (it, side) => {
        const p = side ? it.B : it.A;
        if (p) return `${esc(p.name)}${sch(p) ? `<small>${esc(sch(p))}</small>` : ""}`;
        const d = side ? it.dr : it.dl;
        return d ? `<i class="faint">${esc(no(d))}の勝者</i>` : `<i class="faint">未定</i>`;
      };
      const last = pl.length ? Math.max(...pl.map((x) => x.end)) : 0;
      const lunchAt = pl.lunch || null;
      const dlRow =
        dl == null
          ? ""
          : `<div class="plan-dl ${dl >= 5 ? "is-late" : ""}"><b>${delayText(dl)}</b><span class="faint">(最後に終わった試合から)</span><label class="check"><input type="checkbox" data-change="plan-now" ${re ? "checked" : ""}> 残りの試合を今の時刻から組み直す</label></div>`;
      body = pl.length
        ? `${dlRow}<p class="faint" style="margin:0">${re ? "残りの試合" : "試合"} ${pl.length} · 終わりの目安 ${hm(last)}</p><div class="table-wrap"><table class="tk-pt plan-t"><thead><tr><th>開始</th><th>コート</th><th>種目</th><th>試合</th><th>対戦</th></tr></thead><tbody>${pl
            .sort((a, b) => a.start - b.start || a.court - b.court)
            .map((it, i, arr) => `${lunchAt && it.start >= lunchAt[1] && (i === 0 || arr[i - 1].start < lunchAt[1]) ? `<tr class="plan-lunch"><td>${hm(lunchAt[0])}</td><td colspan="4">昼休み(${hm(lunchAt[0])}〜${hm(lunchAt[1])})</td></tr>` : ""}<tr><td>${hm(it.start)}</td><td>${esc(it.cl || String(it.court))}</td><td>${esc(it.e.cat || "")}</td><td>${esc(no(it))} ${esc(it.label || "")}</td><td>${nm(it, 0)} 対 ${nm(it, 1)}</td></tr>`)
            .join("")}</tbody></table></div>`
        : re
        ? `${dlRow}<p class="faint">残りの試合はありません。</p>`
        : `<p class="faint">組み合わせを作ると、ここに予定が出ます。</p>`;
    }
    return `<details class="card plan" ${open ? "open" : ""} data-plan><summary><h2 style="margin:0;display:inline">タイムテーブル(目安)・公式練習</h2> <span class="faint">試合ごとの予定と、公式練習のコートの割り当て。印刷・PDFもここから</span></summary>
      <div class="row plan-in"><label class="field"><span>開始</span><input class="input" type="time" value="${esc(o.start)}" data-change="plan" data-k="start"></label>${(App.tkVenues ? App.tkVenues(tid) : []).length >= 2 ? `<span class="field"><span>コート数</span><span class="faint" style="padding-top:8px">会場ごと(「会場」の欄)</span></span>` : `<label class="field"><span>コート数</span><input class="input" type="number" min="1" max="40" value="${o.courts}" data-change="plan" data-k="courts"></label>`}<label class="field"><span>1試合(分)</span><input class="input" type="number" min="5" max="120" value="${o.matchMin}" data-change="plan" data-k="matchMin"></label><label class="field"><span>団体1対戦(分)</span><input class="input" type="number" min="10" max="240" value="${o.teamMin}" data-change="plan" data-k="teamMin"></label><label class="field"><span>昼休み(始まり)</span><input class="input" type="time" value="${esc(o.lunch || "")}" data-change="plan" data-k="lunch"></label><label class="field"><span>昼休み(分)</span><input class="input" type="number" min="0" max="180" value="${o.lunchMin}" data-change="plan" data-k="lunchMin"></label></div>
      <p class="faint" style="margin:0">目安です。同じ選手は「試合のあとの休み」を空けて、トーナメントは前の回が終わってから入れています。昼休みを入れると、その間は新しい試合を始めません(空けておくと昼休みなし)。当日の進み具合で前後します。</p>${open ? `${printRow(sh)}<h3 class="op-h">公式練習</h3>${opHTML(tid, sh)}<h3 class="op-h">試合の予定</h3>` : ""}${body}</details>`;
  }
  // 印刷ボタン(タイムテーブルの上の目立つところ)。公式練習を作っているときは、いっしょに出す
  const printRow = (sh) => {
    const op = opOf(sh);
    return `<div class="row plan-print"><button class="btn btn-primary btn-sm" data-action="plan-print">${op.on ? "タイムテーブルと公式練習を印刷・PDF" : "タイムテーブルを印刷・PDF"}</button>${op.on ? `<button class="btn btn-secondary btn-sm" data-action="plan-print" data-only="op">公式練習だけ印刷・PDF</button><button class="btn btn-ghost btn-sm" data-action="plan-print" data-only="plan">タイムテーブルだけ</button>` : ""}</div>`;
  };
  App.tkPlanHTML = planHTML;
  App.tkSchoolsOf = schoolsOf;
  App.tkPlanOf = planOf;
  document.addEventListener("toggle", (ev) => ev.target && ev.target.hasAttribute && ev.target.hasAttribute("data-plan") && ui.tkPlanOpen !== ev.target.open && ((ui.tkPlanOpen = ev.target.open), render()), true);
  Ch.plan = (el) => {
    const sh = shellOf(ui.taikaiId);
    if (!sh) return;
    sh.plan = Object.assign({}, sh.plan || {});
    const k = el.dataset.k;
    sh.plan[k] = k === "start" ? el.value || "09:00" : k === "lunch" ? el.value || "" : k === "lunchMin" ? Math.max(0, parseInt(el.value, 10) || 0) : Math.max(1, parseInt(el.value, 10) || 1);
    App.Store.save(sh);
    ui.tkPlanOpen = true;
    render();
  };
  Ch["plan-op"] = (el) => {
    const sh = shellOf(ui.taikaiId);
    if (!sh) return;
    sh.plan = Object.assign({}, sh.plan || {});
    const op = Object.assign({}, OP0, sh.plan.op || {}),
      k = el.dataset.k,
      lim = { slotMin: [1, 120], per: [1, 8], courts: [1, 40], gap: [0, 30] };
    if (k === "on") op.on = el.checked;
    else if (k === "start") op.start = el.value || "08:30";
    else if (lim[k]) op[k] = Math.max(lim[k][0], Math.min(lim[k][1], parseInt(el.value, 10) || lim[k][0]));
    sh.plan.op = op;
    App.Store.save(sh);
    ui.tkPlanOpen = true;
    render();
  };
  Ch["plan-now"] = (el) => {
    ui.tkPlanNow = el.checked;
    ui.tkPlanOpen = true;
    render();
  };
  A["plan-print"] = (btn) => {
    const t = App.tkInfo(ui.taikaiId),
      sh = shellOf(ui.taikaiId),
      only = (btn && btn.dataset && btn.dataset.only) || "";
    const o = Object.assign({ start: "09:00", courts: 8, matchMin: 20, teamMin: 60, lunch: "", lunchMin: 45 }, (sh && sh.plan) || {});
    const op = opOf(sh),
      opl = op.on && only !== "plan" ? opPlan(ui.taikaiId, op) : null;
    const re = !!ui.tkPlanNow && delayOf(ui.taikaiId, o) != null;
    const pl = only === "op" ? [] : planOf(ui.taikaiId, re ? Object.assign({}, o, { now: Date.now() }) : o).sort((a, b) => a.start - b.start || a.court - b.court);
    if (!pl.length && !(opl && opl.rows.length)) return toast(only === "op" ? "公式練習の割り当てがまだありません" : "まだ試合の予定がありません");
    const nm = (it, side) => {
      const p = side ? it.B : it.A;
      if (p) return `${esc(p.name)}${sch(p) ? `(${esc(sch(p))})` : ""}`;
      const d = side ? it.dr : it.dl;
      return d ? `${esc(no(d))}の勝者` : "未定";
    };
    const opPart = opl && opl.rows.length ? `<div class="pp tk-print"><h1 class="tk-ph1">${esc(t.name)} 公式練習</h1><p class="tk-psub">${esc(t.date || "")} ${esc(t.venue || "")} · ${hm(opl.rows[0].start)}〜${hm(opl.end)} · 1枠 ${op.slotMin}分 · 1コート ${op.per}校</p>${opTable(opl, true)}</div>` : "";
    const planPart = pl.length
      ? `<div class="pp tk-print${opPart ? " pp-break-before" : ""}"><h1 class="tk-ph1">${esc(t.name)} タイムテーブル(目安)</h1><p class="tk-psub">${esc(t.date || "")} ${esc(t.venue || "")} · ${re ? `残りの試合(${hm(Date.now())}に組み直し)` : `開始 ${esc(o.start)}`} · コート ${o.courts}面 · 1試合 ${o.matchMin}分</p><table class="tk-pt"><thead><tr><th>開始</th><th>コート</th><th>種目</th><th>試合</th><th>対戦</th></tr></thead><tbody>${pl
          .map((it, i, arr) => `${pl.lunch && it.start >= pl.lunch[1] && (i === 0 || arr[i - 1].start < pl.lunch[1]) ? `<tr class="plan-lunch"><td>${hm(pl.lunch[0])}</td><td colspan="4">昼休み(${hm(pl.lunch[0])}〜${hm(pl.lunch[1])})</td></tr>` : ""}<tr><td>${hm(it.start)}</td><td>${esc(it.cl || String(it.court))}</td><td>${esc(it.e.cat || "")}</td><td>${esc(no(it))} ${esc(it.label || "")}</td><td>${nm(it, 0)} 対 ${nm(it, 1)}</td></tr>`)
          .join("")}</tbody></table></div>`
      : "";
    App.printHTML(opPart + planPart);
  };

  /* ---------- 大会の複製(来年用) ---------- */
  function prevR1Of(e) {
    if (e.mode !== "tournament" || !e.bracket) return [];
    const em = Core.entryMap(e),
      pm = Core.playerMap(e);
    const key = (id) =>
      ((em[id] && em[id].ids) || [])
        .map((i) => pm[i])
        .filter(Boolean)
        .map((q) => `${(q.name || "").replace(/\s+/g, "")}|${(q.school || "").replace(/\s+/g, "")}`)
        .sort()
        .join("+");
    const st = Core.bracketState(e);
    return (st.rounds[0] || []).filter((n) => n.real && n.a && n.b && n.a !== "?" && n.b !== "?").map((n) => [key(n.a), key(n.b)]);
  }
  A["tk-copy"] = () => {
    const t = App.tkInfo(ui.taikaiId);
    if (!t) return;
    const nid = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
    const name = `${t.name}(コピー)`;
    const sh = t.shell || {};
    App.newEvent("league", name, "singles", { taikai: { id: nid, name, venue: t.venue || "" }, tkShell: true, cat: "", createdAt: Date.now(), restMin: sh.restMin, plan: sh.plan ? Object.assign({}, sh.plan) : undefined });
    const keep = ["games", "points", "noDeuce", "teamFmt", "subGames", "tThird", "tFifth", "restMin", "tieCut", "drawPri", "spreadSchools", "groupSize", "splitMethod", "tTop", "woRule"];
    t.kids
      .filter((k) => !k.fromLeague && !/ (決勝|下位)T$/.test(k.cat || ""))
      .forEach((k, i) => {
        const extra = { taikai: { id: nid, name, venue: t.venue || "" }, cat: k.cat, catOrder: k.catOrder || i + 1, createdAt: Date.now() };
        keep.forEach((f) => k[f] !== undefined && (extra[f] = JSON.parse(JSON.stringify(k[f]))));
        // 第30条: 前の年の1回戦で当たった組を写しておき、来年の組み合わせで1回戦に当てないようにする
        const r1 = prevR1Of(k);
        if (r1.length) extra.prevR1 = r1;
        App.newEvent(k.mode, `${name} ${k.cat || ""}`.trim(), k.type, extra);
      });
    Object.assign(ui, { view: "taikai", taikaiId: nid });
    render();
    scrollTo(0, 0);
    toast("大会を複製しました(種目と設定だけ。選手・組み合わせ・結果は入っていません)。大会名と日付を直してください", 6000);
  };

  /* ---------- 大会全体の結果をExcelに ---------- */
  function allRows(tid) {
    const rows = [["種目", "試合", "回戦・リーグ", "名前", "学校・チーム", "名前", "学校・チーム", "結果", "1ゲーム", "2ゲーム", "3ゲーム", "勝ち"]];
    (App.tkMatchesOf(tid) || [])
      .filter((x) => x.ready)
      .sort((a, b) => (a.e.catOrder || 0) - (b.e.catOrder || 0) || a.order - b.order)
      .forEach((x) => rows.push(rowOf(x)));
    return rows;
  }
  function rowOf(x) {
        const e = x.e,
          o = x.o || {};
        let g = [];
        if (e.type !== "team") {
          if (x.k.startsWith("b:")) {
            const r = e.bracket.results[x.k.slice(2)];
            if (r && r.g) g = r.a === x.a ? r.g : r.g.map((y) => (y ? [y[1], y[0]] : y));
          } else g = Core.gamesOf(e, x.a, x.b) || [];
        }
        const gs = [0, 1, 2].map((i) => (g[i] && (g[i][0] != null || g[i][1] != null) ? `${g[i][0] ?? 0}-${g[i][1] ?? 0}` : ""));
        const res = o.wo ? (o.ret ? "途中棄権" : "不戦勝") : o.winner ? `${o.ga}-${o.gb}` : "";
        const nm = (p) => (p ? p.name : "");
        return [e.cat || "", typeof x.num === "number" ? `第${x.num}試合` : String(x.num), x.label || "", nm(x.A), sch(x.A), nm(x.B), sch(x.B), res, ...gs, o.winner ? nm(o.winner === x.a ? x.A : x.B) : ""];
  }
  A["tk-xl-all"] = async () => {
    const rows = allRows(ui.taikaiId);
    const tsv = rows.map((r) => r.map((c) => String(c).replace(/[\t\n]/g, " ")).join("\t")).join("\n");
    try {
      await navigator.clipboard.writeText(tsv);
      toast(`全部の結果(${rows.length - 1}試合)をコピーしました。Excelのセルを選んで貼り付けてください`, 5000);
    } catch (_) {
      toast("コピーできませんでした");
    }
  };
  A["tk-csv-all"] = () => {
    const t = App.tkInfo(ui.taikaiId);
    const rows = allRows(ui.taikaiId);
    const csv = "\ufeff" + rows.map((r) => r.map((c) => (/[",\n]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : String(c))).join(",")).join("\r\n") + "\r\n";
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = `kekka-${(t && t.date) || "taikai"}.csv`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => (URL.revokeObjectURL(a.href), a.remove()), 1000);
  };
  App.tkAllRows = allRows;

  /* ---------- 届いた点数(審判・ほかの端末から) ----------
     サーバーから読んだ実施種目に、この端末で入れていない点数があったら、知らせて一覧に残す(この端末に60件まで) */
  /* サーバー(jsonb)は項目の順番を並べかえて返すので、順番をそろえてから比べる。
     そろえないと、この端末で入れた点数まで「届いた」と数えてしまう */
  const canon = (v) =>
    Array.isArray(v) ? `[${v.map(canon).join(",")}]` : v && typeof v === "object" ? `{${Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ":" + canon(v[k])).join(",")}}` : JSON.stringify(v ?? null);
  const snapOf = (e) => {
    const m = {};
    Object.keys(e.results || {}).forEach((k) => (m["l:" + k] = canon(e.results[k])));
    if (e.bracket && e.bracket.results) Object.keys(e.bracket.results).forEach((k) => (m["b:" + k] = canon(e.bracket.results[k])));
    return m;
  };
  const hasScore = (r) => r && (r.wo || r.win || r.winner || (Array.isArray(r.g) && r.g.some((x) => x && (x[0] != null || x[1] != null))) || (r.subs && Object.keys(r.subs).length));
  const LK = (tid) => "nico-inlog:" + tid;
  const logRead = (tid) => {
    try {
      return JSON.parse(localStorage.getItem(LK(tid)) || "[]");
    } catch (x) {
      return [];
    }
  };
  const logWrite = (tid, L) => {
    try {
      localStorage.setItem(LK(tid), JSON.stringify(L.slice(0, 60)));
    } catch (x) {}
  };
  App.tkScoreSnap = snapOf;
  /* このブラウザ(ほかのタブも)で保存した点数を覚えておく。サーバーから戻ってきても「届いた」に数えない */
  const MK = (id) => "nico-inmine:" + id;
  const mineRead = (id) => {
    try {
      return JSON.parse(localStorage.getItem(MK(id)) || "{}") || {};
    } catch (x) {
      return {};
    }
  };
  App.tkScoreMine = (e) => {
    if (!e || !e.id || !e.taikai || e.tkShell) return;
    const s = snapOf(e),
      M = mineRead(e.id);
    let ch = false;
    Object.keys(s).forEach((k) => {
      const L = M[k] || [];
      if (L.includes(s[k])) return;
      L.push(s[k]);
      M[k] = L.slice(-12);
      ch = true;
    });
    if (!ch) return;
    try {
      localStorage.setItem(MK(e.id), JSON.stringify(M));
    } catch (x) {}
  };
  App.tkScoreArrived = (id, before) => {
    const e = (App.events() || {})[id];
    if (!e || !e.taikai) return;
    const tid = e.taikai.id,
      now = snapOf(e),
      mine = mineRead(id),
      got = [];
    Object.keys(now).forEach((k) => {
      if (now[k] === before[k]) return;
      if ((mine[k] || []).includes(now[k])) return;
      let r;
      try {
        r = JSON.parse(now[k]);
      } catch (x) {}
      if (!hasScore(r)) return;
      // リーグの key は「l:a__b」、トーナメントは「b:試合」。団体戦の内訳(l:a__b の中)もこの単位で1件
      got.push(k);
    });
    if (!got.length) return;
    const ms = (App.tkMatchesOf ? App.tkMatchesOf(tid) : []).filter((x) => x.e.id === id);
    const L = logRead(tid);
    const names = [];
    got.forEach((k) => {
      const x = ms.find((m) => m.k === k);
      if (!x) return;
      const r = rowOf(x);
      const sc = r.slice(8, 11).filter(Boolean).join("、");
      L.unshift({ at: Date.now(), id, k, cat: r[0], no: r[1], label: r[2], a: r[3], b: r[5], res: r[7], sc, win: r[11], seen: false });
      names.push(`${r[0]} ${r[1]}`);
    });
    if (!names.length) return;
    logWrite(tid, L);
    toast(`点数が届きました: ${names.slice(0, 2).join("、")}${names.length > 2 ? ` ほか${names.length - 2}試合` : ""}`, 5000);
  };
  App.tkInlogBtn = () => {
    const n = logRead(ui.taikaiId).filter((x) => !x.seen).length;
    return `<button class="btn btn-secondary btn-sm" data-action="inlog-open" style="vertical-align:middle;margin-left:6px">届いた点数${n ? ` <span class="inlog-n">${n}</span>` : ""}</button>`;
  };
  App.tkInlogHTML = () => {
    if (!ui.tkInlog) return "";
    const L = logRead(ui.taikaiId);
    const rows = L.length
      ? L.map(
          (x) =>
            `<li class="${x.seen ? "" : "is-new"}"><span class="inlog-t">${hm(x.at)}</span><span class="inlog-m"><span class="faint">${esc(x.cat)} · ${esc(x.no)} · ${esc(x.label)}</span><span>${esc(x.a)} 対 ${esc(x.b)}</span><b>${x.win ? `${esc(x.win)} の勝ち ` : "途中 "}${esc(x.res && x.res !== "" && !/^\d/.test(x.res) ? x.res : "")} ${esc(x.sc)}</b></span><button class="btn btn-ghost btn-sm" data-action="run-open" data-id="${esc(x.id)}" data-k="${esc(x.k)}">表で見る</button></li>`
        ).join("")
      : `<li class="faint">まだありません。審判が用紙のQRから入れた点数や、ほかの端末で入れた点数がここに出ます。</li>`;
    return `<div class="inlog"><div class="row" style="justify-content:space-between"><b>届いた点数</b><span class="row">${L.length ? `<button class="btn btn-ghost btn-sm" data-action="inlog-clear">全部消す</button>` : ""}<button class="btn btn-ghost btn-sm" data-action="inlog-close">閉じる</button></span></div><p class="faint" style="margin:0">審判(用紙のQR)や、ほかの先生・ほかの端末から入った点数です。この端末にだけ残ります。</p><ul>${rows}</ul></div>`;
  };
  A["inlog-open"] = () => {
    ui.tkInlog = !ui.tkInlog;
    if (ui.tkInlog) {
      const L = logRead(ui.taikaiId);
      // 開いたときに新しい印を付けたまま見せて、次に開くときには既読
      render();
      logWrite(ui.taikaiId, L.map((x) => Object.assign(x, { seen: true })));
      return;
    }
    render();
  };
  A["inlog-close"] = () => {
    ui.tkInlog = false;
    render();
  };
  A["inlog-clear"] = () => {
    logWrite(ui.taikaiId, []);
    render();
  };

  /* ---------- 審判用QRのコードを作り直す ----------
     審判用紙にQRを付けなくなった(しだ 12/21)ので、大会の画面の「審判用QRを作り直す」の欄は出さない */
  App.tkRefHTML = () => "";
  A["ref-ask"] = () => {
    ui.tkRefAsk = !ui.tkRefAsk;
    render();
  };
  A["ref-new"] = async () => {
    const sh = shellOf(ui.taikaiId);
    ui.tkRefAsk = false;
    if (!sh) return;
    try {
      const { data, error } = await window.Cloud.client.rpc("ref_create", { p_shell: sh.id, p_new: true });
      if (error || !data) throw error || new Error("no code");
      sh.refCode = data;
      App.Store.save(sh);
      toast("審判用QRを作り直しました。前に印刷したスコアシートのQRは使えません。印刷し直してください", 6000);
    } catch (x) {
      toast(/too many/.test(String((x && x.message) || x)) ? "作り直しが続いたので、少し待ってからやり直してください" : "作り直せませんでした。電波を確かめてください");
    }
    render();
  };
  /* ---------- 右端のつまみ(大会の画面だけ) ----------
     iPad の Safari はふつうのスクロールバーをつかめないので、長い画面では右端に、指でつかんで上下に動かせるつまみを出す */
  (() => {
    if (typeof document === "undefined") return;
    let bar = null,
      drag = null,
      raf = 0;
    const onTk = () => ui.view === "taikai" || (ui.view === "event" && App.ev && App.ev() && App.ev().taikai);
    const make = () => {
      bar = document.createElement("div");
      bar.className = "tk-sbar";
      bar.innerHTML = `<div class="tk-sbar-th" role="scrollbar" aria-orientation="vertical" aria-label="画面を上下に動かす" tabindex="-1"></div>`;
      document.body.appendChild(bar);
      const th = bar.firstChild;
      th.addEventListener("pointerdown", (ev) => {
        ev.preventDefault();
        th.setPointerCapture(ev.pointerId);
        drag = { y: ev.clientY, top: scrollY };
        bar.classList.add("is-drag");
      });
      th.addEventListener("pointermove", (ev) => {
        if (!drag) return;
        const H = document.documentElement.scrollHeight - innerHeight,
          room = bar.clientHeight - th.offsetHeight;
        if (room > 0) scrollTo(0, Math.max(0, Math.min(H, drag.top + ((ev.clientY - drag.y) * H) / room)));
      });
      const end = () => {
        drag = null;
        bar.classList.remove("is-drag");
      };
      th.addEventListener("pointerup", end);
      th.addEventListener("pointercancel", end);
      // つまみの外(レール)を押したら、その場所へ
      bar.addEventListener("pointerdown", (ev) => {
        if (ev.target !== bar) return;
        const r = bar.getBoundingClientRect(),
          H = document.documentElement.scrollHeight - innerHeight;
        scrollTo(0, Math.max(0, Math.min(H, ((ev.clientY - r.top - th.offsetHeight / 2) / (r.height - th.offsetHeight)) * H)));
      });
    };
    const upd = () => {
      raf = 0;
      const H = document.documentElement.scrollHeight,
        show = onTk() && H > innerHeight * 2.2 && !document.body.classList.contains("has-print");
      if (!show) {
        if (bar) bar.hidden = true;
        return;
      }
      if (!bar) make();
      bar.hidden = false;
      const th = bar.firstChild,
        room = bar.clientHeight - th.offsetHeight,
        p = scrollY / Math.max(1, H - innerHeight);
      th.style.transform = `translateY(${Math.round(Math.max(0, Math.min(1, p)) * room)}px)`;
    };
    const kick = () => raf || (raf = requestAnimationFrame(upd));
    addEventListener("scroll", kick, { passive: true });
    addEventListener("resize", kick);
    new MutationObserver(kick).observe(document.body, { childList: true, subtree: true });
    App.tkSbarUpdate = upd;
  })();
})();
