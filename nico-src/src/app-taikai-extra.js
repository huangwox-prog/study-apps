/* ============================================================
   にこシステム 画面 (app-taikai-extra) — 大会運営の便利な機能
   - 会場用の大きな表示: 試合中のコートと、次に呼ぶ試合を体育館のテレビ・プロジェクターに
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
  const hm = Core.hm;
  const sch = (q) => (q && q.school && q.school !== q.name ? q.school : "");

  /* ---------- 選手の名前の言い方(審判の案に使う) ---------- */
  function sideText(e, ent) {
    if (!ent) return "";
    if (e.type === "team") return ent.name;
    const names = (ent.names || [ent.name]).map((n) => `${n}さん`).join("、");
    return `${sch(ent) ? sch(ent) + "、" : ""}${names}`;
  }

  /* ---------- 審判(負け審): 前の試合で負けた人が、次の試合の審判をする(地区大会でよくあるやり方) ----------
     shell.refRule: "" = 入れない / "court" = 同じコートの前の試合で負けた人(コートが未定なら、いちばん最近負けた人)
     e.refBy[k] = 審判の名前(試合開始のときに決めて残す。試合中の行に出す) */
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
    // 対戦している学校の人は、なるべく審判にしない(要項では「当事校以外の第三者」が多い。12/25)。ほかの学校の人がいなければ同じ学校でも出す
    const schoolOf = (k) => k.slice(k.indexOf("|") + 1);
    const mySchools = new Set([...mine].map(schoolOf).filter(Boolean));
    const ok = (m, other) => {
      const lose = m.o.winner === m.a ? m.B : m.A,
        ks = keysOf(lose, m.e);
      if (!lose || !ks.length || ks.some((k) => mine.has(k) || busy.has(k))) return null;
      if (other && ks.some((k) => mySchools.has(schoolOf(k)))) return null;
      const t = sideText(m.e, lose);
      return used.has(t) ? null : t;
    };
    const same = x.court ? done.filter((m) => m.court === x.court && vOf(m) === vOf(x)) : [];
    for (const other of [true, false])
      for (const m of [...same.slice(0, 1), ...done]) {
        const t = ok(m, other);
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
    return `<label class="run-rest">審判の案 <select class="input" data-change="ref-rule"><option value="" ${v ? "" : "selected"}>出さない</option><option value="court" ${v === "court" ? "selected" : ""}>前の試合で負けた人(同じコート)</option></select><span class="faint">試合ごとに、審判をする人の案を出します。</span></label>`;
  };
  Ch["ref-rule"] = (b) => {
    const sh = shellOf(ui.taikaiId);
    if (!sh) return;
    sh.refRule = b.value === "court" ? "court" : "";
    App.Store.save(sh);
    render();
  };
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
    return `<div class="bd-in"><header class="bd-head"><b>${esc(t.name)}</b><span class="bd-clock">${hm(Date.now())}</span><button class="bd-x" data-action="board-close" aria-label="閉じる">× 閉じる</button></header>
      <div class="bd-courts">${
        live
          .map(
            (x) => `<div class="bd-court"><div class="bd-no${esc(Core.ctCls(x.court))}">${esc(x.court || "−")}<small>コート</small></div><div class="bd-m"><span class="bd-cat">${esc(x.e.cat || "")} · ${esc(no(x))} · ${esc(x.label)}</span><div class="bd-vs">${who(x, 0)}<i>対</i>${who(x, 1)}</div></div>${scoreOf(x)}</div>`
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
        nodes.forEach((n) => byMid.set(n, { e, key: "b:" + n.mid, num: n.num, label: n.label, dur, rest, n, people: [...ppl(n.a), ...ppl(n.b)], order: n.r * 1000 + n.num, A: em[n.a], B: em[n.b], wo: !!(n.o && n.o.wo && !n.o.ret) }));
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
              const o = Core.outcome(e, a, b);
              items.push({ e, key: "l:" + Core.keyOf(a, b), num: `${Core.letter(li)}${c}`, label: `${Core.letter(li)}リーグ`, dur, rest, deps: [], people: [...ppl(a), ...ppl(b)], order: (ri + 1) * 1000 + c, A: em[a], B: em[b], wo: !!(o && o.wo && !o.ret) });
            })
          );
        });
    });
    // リーグから作った決勝・下位トーナメントは、元のリーグの試合が全部終わってから(1回戦は元のリーグの全試合のあと)
    kids.forEach((e) => {
      // 交流戦は、その人たちの初戦のあと(1/2)
      if (e.fromFirst) {
        const from = items.filter((it) => it.e.id === e.fromFirst);
        items.filter((it) => it.e === e && !it.deps.length).forEach((it) => (it.deps = from.filter((s) => s.people.some((p) => it.people.includes(p)))));
        return;
      }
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
    /* 手で直した時刻とコート(opt.fix。1つも直していなければ、ここから下は前と同じ計算) */
    const fixed = opt.fix ? fixedOf(items, opt.fix, t0, multi ? fv : courts) : 0;
    if (fixed && opt.now) left = left.map((it, i) => [it, it.fx ? it.fx.at : Infinity, i]).sort((a, b) => (a[1] === b[1] ? a[2] - b[2] : a[1] - b[1])).map((x) => x[0]); // 組み直すときも、直した順番で呼ぶ
    let guard = 0;
    /* 棄権・不戦勝で試合をしない(始まる前に棄権した)試合は、コートも時間も取らない(12/24)。
       前の回が決まったら、その時刻で終わったことにして、次の回へつなぐ */
    const skipWo = () => {
      let moved = true;
      while (moved) {
        moved = false;
        left = left.filter((it) => {
          if (!it.wo || it.deps.some((d) => !d.end)) return true;
          it.start = it.end = Math.max(t0, ...it.deps.map((d) => d.end));
          it.rest = 0;
          it.state = "wo";
          moved = true;
          return false;
        });
      }
    };
    /* 直したタイムテーブルのとおりに置く。あとから増えた試合は、空いている所のいちばん早い時刻に入れる */
    function placeFixed() {
      const put = (it, at, ci) => {
        it.start = at;
        it.end = at + it.dur;
        it.court = multi ? fv[ci].n : ci + 1;
        if (multi) it.cl = `${fv[ci].name} ${fv[ci].n}`;
        slots[ci].push(it);
        it.people.forEach((p) => (who.get(p) || who.set(p, []).get(p)).push(it));
        out.push(it);
      };
      const slots = free.map(() => []),
        who = new Map();
      left = left.filter((it) => (it.fx && !it.wo ? (put(it, it.fx.at, it.fx.ci), false) : true));
      for (;;) {
        skipWo();
        const i = left.findIndex((it) => !it.wo && it.deps.every((d) => d.end));
        if (i < 0) break;
        const it = left.splice(i, 1)[0],
          mine = it.people.flatMap((p) => who.get(p) || []),
          from = Math.max(t0, ...it.deps.map((d) => d.end + d.rest)),
          cs = slots.map((_, ci) => ci).filter((ci) => !multi || fv[ci].v === it.v);
        // 入れられる時刻は「前の回のあと」「昼休みのあと」「ほかの試合の終わり」「同じ選手の休みのあと」のどれか
        const ts = [from, L1 || 0, ...mine.map((x) => x.end + x.rest), ...cs.flatMap((ci) => slots[ci].map((x) => x.end))].filter((t) => t >= from).sort((a, b) => a - b);
        const clear = (x, t) => t >= x.end || t + it.dur <= x.start;
        for (const t of ts) {
          if ((L0 != null && t >= L0 && t < L1) || !mine.every((x) => t >= x.end + x.rest || t + it.dur + it.rest <= x.start)) continue;
          const ci = cs.find((c) => slots[c].every((x) => clear(x, t)));
          if (ci == null) continue;
          put(it, t, ci);
          break;
        }
      }
      left = [];
      // 直したあとに選手や組み合わせが変わると、合わなくなることがある。その試合には一言を添える
      const endOf = (d) => d.end || 0;
      out.forEach((it) => {
        const same = it.people.flatMap((p) => who.get(p)).filter((x) => x !== it && x.start <= it.start && (x.start < it.start || out.indexOf(x) < out.indexOf(it)));
        it.warn = it.deps.some((d) => endOf(d) > it.start)
          ? "前の試合が終わっていません"
          : same.some((x) => x.end > it.start)
          ? "同じ選手の試合と重なっています"
          : same.some((x) => x.end + x.rest > it.start)
          ? "同じ選手の休みが短いです"
          : slots[multi ? fv.findIndex((f) => it.cl === `${f.name} ${f.n}`) : it.court - 1].some((x) => x !== it && x.start < it.start && x.end > it.start)
          ? "同じコートの試合と重なっています"
          : "";
      });
    }
    skipWo();
    if (fixed && !opt.now) {
      placeFixed();
      out.fixed = fixed;
    }
    while (left.length && guard++ < 5000) {
      skipWo();
      if (!left.length) break;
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
    out.t0 = t0;
    return out;
  }
  /* ---------- タイムテーブルを手で直す ----------
     sh.plan.fix = { 種目id: { n: 表の大きさ, m: { 試合の鍵: [開始からの分, コート, 1=直した試合] } } }
     はじめて直したときに、その時の表をそのまま写しておく。だから直した試合のほかは動かない。
     コートは会場が2つ以上なら「会場id:番号」。表の大きさが変わった種目(作り直し)は写しを使わず、自動で入れる */
  const fixSize = (e) => (e.mode === "tournament" ? (e.bracket && (e.bracket.slots || e.bracket.order || []).length) || 0 : (e.leagues || []).length);
  function fixedOf(items, fix, t0, fv) {
    let n = 0;
    items.forEach((it) => {
      const f = fix[it.e.id],
        x = f && f.n === fixSize(it.e) && f.m ? f.m[it.key] : null;
      if (!x) return;
      const c = String(x[1]),
        ci = Array.isArray(fv) ? fv.findIndex((q) => `${q.v}:${q.n}` === c) : /^\d+$/.test(c) && +c >= 1 && +c <= fv ? +c - 1 : -1;
      if (ci < 0 || !Number.isFinite(x[0])) return;
      it.fx = { at: t0 + x[0] * 60000, ci, by: !!x[2] };
      n++;
    });
    return n;
  }
  const PLAN0 = { start: "09:00", courts: 8, matchMin: 20, teamMin: 60, lunch: "", lunchMin: 45 };
  const planOpt = (sh) => Object.assign({}, PLAN0, (sh && sh.plan) || {});
  // 選べるコート(会場が2つ以上なら、その試合の会場のコート)
  const planCourts = (tid, o, it) => {
    const vs = App.tkVenues ? App.tkVenues(tid) : [];
    if (vs.length < 2) return Array.from({ length: Math.max(1, Math.min(40, o.courts || 4)) }, (_, i) => ({ c: String(i + 1), l: String(i + 1) }));
    return vs.filter((v) => v.id === it.v).flatMap((v) => Array.from({ length: Math.max(1, Math.min(40, v.courts || 1)) }, (_, i) => ({ c: `${v.id}:${i + 1}`, l: `${v.name} ${i + 1}` })));
  };
  const courtKey = (it) => (it.cl ? `${it.v}:${it.court}` : String(it.court));
  /* 1試合を、決めた時刻とコートへ動かす。返すもの: { fix, it, at, note } か { err }
     - そこに同じ時刻の試合があれば入れ替える
     - それで重なる試合だけを、重ならなくなるまで後ろへ送る(コートは変えない) */
  App.tkPlanMove = (tid, id, hhmm, court) => {
    const sh = shellOf(tid),
      o = planOpt(sh),
      pl = planOf(tid, o),
      X = pl.find((it) => `${it.e.id}|${it.key}` === id);
    const hmv = /^(\d{1,2}):(\d{2})/.exec(hhmm || "");
    if (!X || !hmv) return { err: "時刻を入れてください" };
    const c1 = planCourts(tid, o, X).some((q) => q.c === court) ? court : courtKey(X),
      d = new Date(pl.t0);
    d.setHours(+hmv[1], +hmv[2], 0, 0);
    const want = d.getTime(),
      c0 = courtKey(X),
      at0 = X.start;
    if (want === at0 && c1 === c0) return { same: true };
    // 棄権などで試合をしない試合は、その前の試合の終わりで見る
    const real = (it) => it.deps.flatMap((q) => (q.state === "wo" ? real(q) : [q]));
    const early = real(X).filter((q) => q.end > want).sort((a, b) => b.end - a.end)[0];
    if (early) return { err: `${no(early)}が${hm(early.end)}に終わる予定なので、それより後にしてください` };
    const to = new Map(pl.map((it) => [it, { at: it.start, c: courtKey(it), by: !!(it.fx && it.fx.by) }]));
    const Y = pl.find((it) => it !== X && it.start === want && courtKey(it) === c1);
    if (Y && !real(Y).some((q) => (q === X ? true : q.end > at0)) && !real(X).includes(Y)) to.set(Y, { at: at0, c: c0, by: true });
    to.set(X, { at: want, c: c1, by: true });
    const L = pl.lunch,
      free = new Map(),
      busy = new Map(),
      done = new Map();
    let rest = pl.slice().sort((a, b) => to.get(a).at - to.get(b).at || (a === X ? -1 : b === X ? 1 : 0));
    while (rest.length) {
      const i = rest.findIndex((it) => real(it).every((q) => done.has(q)));
      if (i < 0) return { err: "この時刻には動かせません" };
      const it = rest.splice(i, 1)[0],
        t = to.get(it),
        gap = (x) => (t.by ? 0 : x); // 手で直した試合は休みの長さをしばらない(短いときは一言を出す)
      let at = Math.max(t.at, free.get(t.c) || 0, ...real(it).map((q) => done.get(q) + gap(it.deps.includes(q) ? q.rest : 0)), ...it.people.map((p) => (busy.has(p) ? busy.get(p)[0] + gap(busy.get(p)[1]) : 0)));
      if (L && at > t.at && at >= L[0] && at < L[1]) at = L[1];
      t.at = at;
      const end = at + it.dur;
      done.set(it, end);
      free.set(t.c, end);
      it.people.forEach((p) => busy.set(p, [end, it.rest]));
    }
    const fix = {};
    pl.forEach((it) => {
      const t = to.get(it),
        f = fix[it.e.id] || (fix[it.e.id] = { n: fixSize(it.e), m: {} });
      f.m[it.key] = t.by ? [Math.round((t.at - pl.t0) / 60000), t.c, 1] : [Math.round((t.at - pl.t0) / 60000), t.c];
    });
    const swapped = Y && to.get(Y).c === c0 && to.get(Y).at === at0;
    const moved = pl.filter((it) => it !== X && !(it === Y && swapped) && to.get(it).at !== it.start).length;
    return { fix, it: X, Y: swapped ? Y : null, at: to.get(X).at, late: to.get(X).at !== want, moved };
  };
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
  /* ---------- 公式練習 ----------
     試合の前に、学校ごとにコートと時間を割り当てる表(にこ先生 12/21)。sh.plan.op に保存。
     実際の大会(12/24 しらべ): 本部が時間帯とコートを割り当てる(全中の要項)。1グループ25分で入れ替え・受付は開始15分前
     (全日本総合の練習のご案内)。1枠60分、男子1〜8コート・女子9〜16コート、表は「時間 × コート」(北海道の高校の大会)。
     選び方はチェックではなく、トーナメント/リーグ戦と同じ切り替え(.seg)にした(しださん 12/24) */
  const OP0 = { on: false, start: "08:30", slotMin: 10, per: 2, gap: 0, order: "entry", sex: "all", recv: 0, view: "grid", auto: false, seed: 1, manual: [] };
  const opOf = (sh) => Object.assign({}, OP0, { courts: (sh && sh.plan && sh.plan.courts) || 8 }, (sh && sh.plan && sh.plan.op) || {});
  const toMin = (s, d) => {
    const [h, m] = String(s || d).split(":").map((x) => parseInt(x, 10) || 0);
    return h * 60 + m;
  };
  // 参加している学校・チーム(種目の並び順に、最初に出てきた順)
  function schoolsOf(tid) {
    return opUnits(tid, "all").map((u) => u.school);
  }
  // 男女がある大会か(男子の種目と女子の種目の両方がある)
  // 種目の男女は種目名(「男子シングルス」「女子団体」など)の頭から
  const sexOfKid = (e) => (/^女子/.test(e.cat || "") ? "女子" : /^男子/.test(e.cat || "") ? "男子" : "");
  const sexesOf = (tid) => {
    const s = new Set(kidsOf(tid).map(sexOfKid).filter(Boolean));
    return s.size >= 2;
  };
  // 割り当ての単位。sex === "split" のときは「学校(男子)」「学校(女子)」に分ける
  function opUnits(tid, sex) {
    const seen = new Set(),
      out = [];
    const split = sex === "split" && sexesOf(tid);
    const add = (x, e) => {
      const school = String(x || "").trim();
      if (!school) return;
      const sx = split ? sexOfKid(e) : "";
      const key = sx ? `${school}|${sx}` : school;
      if (seen.has(key)) return;
      seen.add(key);
      out.push({ key, school, sex: sx, label: sx ? `${school}(${sx})` : school });
    };
    kidsOf(tid).forEach((e) => {
      (e.players || []).forEach((p) => add(p.school, e));
      if (e.type === "team") Core.entries(e).forEach((t) => add(t.school || t.name, e));
    });
    return out;
  }
  // 抽選は seed で決まる並べ替え(開き直しても同じ。「引き直す」で seed を変える)
  const shuffled = (arr, seed) => {
    let s = (seed >>> 0) || 1;
    const rnd = () => ((s = (s * 1103515245 + 12345) >>> 0), s / 4294967296);
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  function opOrdered(tid, op) {
    let list = opUnits(tid, op.sex);
    if (op.order === "kana") list = list.slice().sort((a, b) => a.school.localeCompare(b.school, "ja") || a.sex.localeCompare(b.sex, "ja"));
    else if (op.order === "lot") list = shuffled(list, op.seed);
    else if (op.order === "manual") {
      const pos = new Map((op.manual || []).map((k, i) => [k, i]));
      list = list.map((u, i) => [u, pos.has(u.key) ? pos.get(u.key) : 1e6 + i]).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
    }
    // 男女に分けるときは、同じ時間に男子と女子を別のコートへ(男子が前のコート、女子が後ろのコート)
    return list;
  }
  const courtsOf = (tid, op) => {
    const vs = App.tkVenues ? App.tkVenues(tid) : [];
    return vs.length >= 2 ? vs.flatMap((v) => Array.from({ length: Math.max(1, Math.min(40, v.courts || 1)) }, (_, i) => `${v.name} ${i + 1}`)) : Array.from({ length: Math.max(1, Math.min(40, op.courts || 1)) }, (_, i) => String(i + 1));
  };
  // 「試合の開始に合わせる」: 試合の開始までに全部の学校が1回ずつ入れる長さ(1分単位、切り捨て)
  function autoSlot(tid, op, sh) {
    const n = opOrdered(tid, op).length,
      cap = courtsOf(tid, op).length * Math.max(1, op.per || 1);
    if (!n) return { min: op.slotMin, ok: true };
    const rounds = Math.ceil(n / cap),
      avail = toMin((sh.plan || {}).start, "09:00") - toMin(op.start, "08:30"),
      gap = Math.max(0, op.gap || 0),
      m = Math.floor((avail - gap * (rounds - 1)) / rounds);
    return { min: Math.max(1, Math.min(120, m)), ok: m >= 1, rounds };
  }
  function opPlan(tid, op, sh) {
    const courts = courtsOf(tid, op),
      t0 = new Date();
    t0.setHours(0, toMin(op.start, "08:30"), 0, 0);
    const per = Math.max(1, Math.min(8, op.per || 1)),
      slotMin = op.auto && sh ? autoSlot(tid, op, sh).min : Math.max(1, op.slotMin || 1),
      slot = slotMin * 60000,
      gap = Math.max(0, op.gap || 0) * 60000,
      list = opOrdered(tid, op),
      rows = [];
    // 男女に分けるとき: コートを前半(男子)と後半(女子)に分けて、同じ時間に入れていく
    const split = op.sex === "split" && list.some((u) => u.sex),
      groups = split ? [list.filter((u) => u.sex !== "女子"), list.filter((u) => u.sex === "女子")] : [list];
    const half = split ? Math.max(1, Math.ceil(courts.length / 2)) : courts.length,
      courtSets = split && courts.length >= 2 ? [courts.slice(0, half), courts.slice(half)] : groups.map(() => courts);
    const idx = groups.map(() => 0);
    let k = 0;
    // コートが1面しかなくて男女に分けるときは、男子のあとに女子
    if (split && courts.length < 2) {
      groups.splice(0, 2, groups[0].concat(groups[1]));
      courtSets.splice(0, 2, courts);
    }
    while (groups.some((g, gi) => idx[gi] < g.length) && k < 300) {
      const st = t0.getTime() + k * (slot + gap);
      groups.forEach((g, gi) =>
        courtSets[gi].forEach((c) => {
          if (idx[gi] >= g.length) return;
          rows.push({ k, start: st, end: st + slot, court: c, units: g.slice(idx[gi], idx[gi] + per) });
          idx[gi] += per;
        })
      );
      k++;
    }
    return { rows, courts, slots: k, slotMin, schools: list.length, list, end: rows.length ? Math.max(...rows.map((r) => r.end)) : t0.getTime(), recv: Math.max(0, op.recv || 0) };
  }
  const recvAt = (pl, t) => hm(t - pl.recv * 60000);
  // 時間 × コートの表。印刷では8面ごとに表を分ける
  function opGrid(pl, print) {
    const used = pl.courts.filter((c) => pl.rows.some((r) => r.court === c)),
      per = print ? 8 : used.length || 1,
      parts = [];
    for (let i = 0; i < used.length; i += per) parts.push(used.slice(i, i + per));
    const slots = [...new Set(pl.rows.map((r) => r.k))];
    return parts
      .map(
        (cs) =>
          `<table class="tk-pt plan-t op-grid"><thead><tr><th>時間</th>${pl.recv ? "<th>受付</th>" : ""}${cs.map((c) => `<th>${/^\d+$/.test(c) ? `${esc(c)}コート` : esc(c)}</th>`).join("")}</tr></thead><tbody>${slots
            .map((k) => {
              const rs = pl.rows.filter((r) => r.k === k);
              if (!rs.length) return "";
              return `<tr><td>${hm(rs[0].start)}〜${hm(rs[0].end)}</td>${pl.recv ? `<td>${recvAt(pl, rs[0].start)}</td>` : ""}${cs
                .map((c) => {
                  const r = rs.find((x) => x.court === c);
                  return `<td>${r ? r.units.map((u) => esc(u.label)).join("<br>") : `<span class="faint">ー</span>`}</td>`;
                })
                .join("")}</tr>`;
            })
            .join("")}</tbody></table>`
      )
      .join("");
  }
  // 学校ごとの一覧(本部が「◯◯高校は何時にどこ」と答えるとき・各校に配るとき)
  function opBySchool(pl, manual) {
    const at = new Map();
    pl.rows.forEach((r) => r.units.forEach((u) => at.set(u.key, r)));
    const list = pl.list.filter((u) => at.has(u.key));
    return `<table class="tk-pt plan-t op-list"><thead><tr><th>学校・チーム</th><th>時間</th>${pl.recv ? "<th>受付</th>" : ""}<th>コート</th>${manual ? "<th>順番</th>" : ""}</tr></thead><tbody>${list
      .map((u, i) => {
        const r = at.get(u.key);
        return `<tr><td>${esc(u.label)}</td><td>${hm(r.start)}〜${hm(r.end)}</td>${pl.recv ? `<td>${recvAt(pl, r.start)}</td>` : ""}<td>${/^\d+$/.test(r.court) ? `${esc(r.court)}コート` : esc(r.court)}</td>${
          manual
            ? `<td class="op-mv"><button class="btn btn-ghost btn-sm" data-action="op-move" data-key="${esc(u.key)}" data-d="-1" ${i ? "" : "disabled"} aria-label="${esc(u.label)}を前へ">↑</button><button class="btn btn-ghost btn-sm" data-action="op-move" data-key="${esc(u.key)}" data-d="1" ${i < list.length - 1 ? "" : "disabled"} aria-label="${esc(u.label)}を後ろへ">↓</button></td>`
            : ""
        }</tr>`;
      })
      .join("")}</tbody></table>`;
  }
  // 切り替えボタン(トーナメント/リーグ戦と同じ形)。今の値が選択肢にないとき(前に入れた 12分 など)はその値も出す
  const opSeg = (k, cur, items, label) => {
    const list = items.some(([v]) => v === cur) ? items : items.concat([[cur, typeof cur === "number" ? `${cur}${k === "per" ? "校" : "分"}` : String(cur)]]);
    return `<div class="op-row"><span class="op-l">${label}</span><div class="seg op-seg" role="group" aria-label="${esc(label)}">${list.map(([v, l]) => `<button class="${cur === v ? "on" : ""}" data-action="op-set" data-k="${esc(k)}" data-v="${esc(v)}" aria-pressed="${cur === v}">${l}</button>`).join("")}</div></div>`;
  };
  function opHTML(tid, sh) {
    const op = opOf(sh),
      multi = (App.tkVenues ? App.tkVenues(tid) : []).length >= 2;
    const pl = opPlan(tid, op, sh),
      au = autoSlot(tid, op, sh),
      over = pl.rows.length && pl.end > (() => {
        const d = new Date();
        d.setHours(0, toMin((sh.plan || {}).start, "09:00"), 0, 0);
        return d.getTime();
      })();
    const mStart = (sh.plan && sh.plan.start) || "09:00";
    const slotSeg = opSeg("slot", op.auto ? "auto" : op.slotMin, [[5, "5分"], [10, "10分"], [15, "15分"], [20, "20分"], [30, "30分"], ["auto", "試合開始に合わせる"]], "1枠の時間");
    const nums = `<div class="row plan-in op-nums"><label class="field"><span>練習の開始</span><input class="input" type="time" value="${esc(op.start)}" data-change="plan-op" data-k="start"></label>${
      multi ? `<span class="field"><span>使うコート</span><span class="faint" style="padding-top:8px">${pl.courts.length}面(「会場」の欄で会場ごとに)</span></span>` : `<label class="field"><span>使うコート(面)</span><input class="input" type="number" min="1" max="40" value="${esc(op.courts)}" data-change="plan-op" data-k="courts"></label>`
    }</div>`;
    const orderSeg = `${opSeg("order", op.order, [["entry", "申込順"], ["kana", "学校名の順"], ["lot", "抽選"], ["manual", "手で並べる"]], "学校の順番")}${op.order === "lot" ? `<div class="op-row"><span class="op-l"></span><button class="btn btn-secondary btn-sm" data-action="op-relot">抽選をやり直す</button></div>` : ""}`;
    const sexSeg = sexesOf(tid) ? opSeg("sex", op.sex, [["all", "男女いっしょ"], ["split", "男女でコートを分ける"]], "男女") : "";
    const sum = pl.rows.length
      ? `<p class="op-sum"><b>${pl.schools}${op.sex === "split" && sexesOf(tid) ? "組" : "校"}</b> · ${hm(pl.rows[0].start)}〜${hm(pl.end)} · 1枠 ${pl.slotMin}分 × ${pl.slots}回${op.gap ? `(入れ替え ${op.gap}分)` : ""}${op.auto ? ` · 試合開始 ${esc(mStart)} に合わせた長さ` : ""}</p>`
      : "";
    const warn = !pl.rows.length
      ? `<p class="faint" style="margin:0">種目に選手を入れると、ここに割り当てが出ます。</p>`
      : op.auto && !au.ok
      ? `<p class="plan-dl is-late" style="margin:0"><b>試合の開始(${esc(mStart)})までに時間が足りません。</b>練習の開始を早めるか、1コートの学校数かコートを増やしてください。</p>`
      : over
      ? `<p class="plan-dl is-late" style="margin:0"><b>試合の開始(${esc(mStart)})に重なっています。</b>練習の開始を早めるか、1枠の時間を短くしてください(「試合開始に合わせる」を選ぶと自動で合わせます)。</p>`
      : "";
    const viewSeg = pl.rows.length && op.order !== "manual" ? opSeg("view", op.view, [["grid", "時間 × コートの表"], ["school", "学校ごとの一覧"]], "見かた") : "";
    const table = !pl.rows.length ? "" : op.view === "school" || op.order === "manual" ? `<div class="table-wrap">${opBySchool(pl, op.order === "manual")}</div>` : `<div class="table-wrap">${opGrid(pl)}</div>`;
    const manualNote = op.order === "manual" && pl.rows.length ? `<p class="faint" style="margin:0">↑↓で順番を入れ替えると、時間とコートが前から詰め直されます。</p>` : "";
    return `<div class="op-box stack"><p class="faint" style="margin:0">試合の前に、学校ごとに練習するコートと時間を決めて、表にして配れます。</p>${nums}${slotSeg}${opSeg("per", op.per, [[1, "1校で1面"], [2, "2校で半面ずつ"], [3, "3校で分ける"], [4, "4校で分ける"]], "1コートを何校で使うか")}${opSeg("gap", op.gap, [[0, "なし"], [2, "2分"], [5, "5分"]], "入れ替えの間")}${opSeg("recv", op.recv, [[0, "出さない"], [10, "10分前"], [15, "15分前"]], "受付の時刻")}${orderSeg}${sexSeg}
      ${sum}${warn}${viewSeg}${manualNote}${table}</div>`;
  }
  /* ---------- 当日の進み具合(時刻 × コートの表1枚。しだ 1/2) ----------
     タイムテーブル(手で直したものも)の場所に、今の試合の様子を色で重ねる。たては時刻どおりの長さ。
     赤い線が今の時刻。線より上に色の付いた(終わっていない)試合があれば、そのコートは遅れている */
  const PG = [["done", "終わり"], ["live", "試合中"], ["next", "次にできる"], ["rest", "休み・かけもち"], ["wait", "相手待ち"]];
  function gridHTML(tid, pl) {
    if (!pl.length) return `<p class="faint">組み合わせを作ると、ここに表が出ます。</p>`;
    const stOf = App.tkStates(tid),
      t = App.tkInfo(tid) || {},
      now = Date.now(),
      cells = pl.map((it) => Object.assign({ it }, stOf.get(`${it.e.id}|${it.key}`) || { s: "wait", x: null })),
      ck = (it) => it.cl || String(it.court),
      cols = [...new Set(pl.map(ck))].sort((a, b) => a.localeCompare(b, "ja", { numeric: true })),
      first = Math.min(...pl.map((x) => x.start)),
      end = Math.max(...pl.map((x) => x.end)),
      t0 = Math.floor(first / 1800000) * 1800000,
      // いちばん短い試合でも2行の字が入る高さに
      px = Math.max(1.2, Math.min(4.4, 46 / (Math.min(...pl.map((x) => x.dur)) / 60000))) / 60000,
      y = (v) => Math.round((v - t0) * px),
      today = t.date === Core.today() || cells.some((c) => c.s === "live"),
      H = y(end) + 10;
    const sur = (n) => String(n || "").split("・").map((q) => q.trim().split(/\s+/)[0]).join("・");
    const nm = (c, side, full) => {
      const p = side ? c.it.B : c.it.A;
      if (p) return full || c.it.e.type === "team" ? p.name : sur(p.name);
      const d = side ? c.it.dr : c.it.dl;
      return d ? `${d.num}の勝者` : waitOfIt(c.it, side) || "未定";
    };
    const cell = (c) => {
      const { it, s, x } = c,
        w = s === "done" && x.o ? x.o.winner : "",
        ct = x && x.court && (s === "done" || s === "live") && Core.courtNo(x.court) !== it.court && !it.cl ? Core.courtLabel(x.court) : "", // 予定とちがうコートでした試合
        word = PG.find((q) => q[0] === s)[1],
        full = `${hm(it.start)} ${ck(it)}コート ${it.e.cat || ""} ${no(it)} ${nm(c, 0, 1)} 対 ${nm(c, 1, 1)} ${word}`,
        inner = `<span class="pg-h"><b>${esc(it.num)}</b><span>${esc(it.e.cat || "")}</span>${ct ? `<i>${esc(ct)}</i>` : ""}</span><span class="pg-n"><span class="${w && w === x.a ? "w" : ""}">${esc(nm(c, 0))}</span> 対 <span class="${w && w === x.b ? "w" : ""}">${esc(nm(c, 1))}</span></span>`,
        at = `class="pg-c is-${s}" style="top:${esc(y(it.start))}px;height:${esc(Math.max(24, y(it.end) - y(it.start) - 2))}px" title="${esc(full)}"`;
      return x && x.ready ? `<button ${at} data-action="run-open" data-id="${esc(it.e.id)}" data-k="${esc(it.key)}" aria-label="${esc(full)}">${inner}</button>` : `<div ${at}>${inner}</div>`;
    };
    // コートごとの遅れ: 次に終わる(始まる)はずの試合が、予定より何分すぎているか
    const lateOf = (k) => {
      const c = cells.filter((q) => ck(q.it) === k && q.s !== "done").sort((a, b) => a.it.start - b.it.start)[0];
      return c && today ? Math.round((now - (c.s === "live" ? c.it.end : c.it.start)) / 60000) : 0;
    };
    const ticks = [];
    for (let v = t0; v <= end; v += 1800000) ticks.push(v);
    const cnt = (s) => cells.filter((c) => c.s === s).length,
      L = pl.lunch && pl.lunch[0] < end && pl.lunch[1] > t0 ? pl.lunch : null,
      line = today && now >= t0 && now <= end + 3600000;
    return `<div class="pg-sum">${PG.map(([s, l]) => `<span class="pg-k is-${s}"><i></i>${l} <b>${cnt(s)}</b></span>`).join("")}</div>
      <div class="pg-wrap" data-now="${line ? esc(y(Math.min(now, end))) : ""}"><div class="pg" style="--pg-n:${cols.length}"><div class="pg-top"><span class="pg-t0"></span>${cols
        .map((k) => {
          const l = lateOf(k);
          return `<span class="pg-ct"><b>${esc(/^\d+$/.test(k) ? k + "コート" : k)}</b>${l >= 10 ? `<small>${durText(l)}遅れ</small>` : ""}</span>`;
        })
        .join("")}</div><div class="pg-body" style="height:${esc(H)}px"><div class="pg-axis">${ticks.map((v) => `<span style="top:${esc(y(v))}px">${hm(v)}</span>`).join("")}</div>${cols.map((k) => `<div class="pg-col">${cells.filter((c) => ck(c.it) === k).map(cell).join("")}</div>`).join("")}${ticks.map((v) => `<i class="pg-tick" style="top:${esc(y(v))}px"></i>`).join("")}${L ? `<span class="pg-lunch" style="top:${esc(y(L[0]))}px;height:${esc(y(L[1]) - y(L[0]))}px">昼休み</span>` : ""}${line ? `<i class="pg-now" style="top:${esc(y(Math.min(now, end + 300000)))}px"><b>${hm(now)}</b></i>` : ""}</div></div></div>
      <p class="faint" style="margin:0">${line ? "赤い線が今の時刻です。" : ""}試合を押すと、点数を入れる所が開きます。</p>`;
  }
  // 表の中の位置を覚えておき、描き直しても戻す。はじめて開いたときは今の時刻の所へ
  const gridPlace = () => {
    const w = document.querySelector(".pg-wrap");
    if (!w) return;
    if (ui.pgAt) [w.scrollLeft, w.scrollTop] = ui.pgAt;
    else if (w.dataset.now) w.scrollTop = Math.max(0, +w.dataset.now - w.clientHeight / 2);
  };
  document.addEventListener("scroll", (ev) => ev.target && ev.target.classList && ev.target.classList.contains("pg-wrap") && (ui.pgAt = [ev.target.scrollLeft, ev.target.scrollTop]), true);
  // 1分ごとに、赤い線と遅れを進める
  setInterval(() => {
    const b = !document.hidden && document.querySelector("[data-pgrid]");
    if (!b || ui.view !== "taikai") return;
    b.innerHTML = gridHTML(ui.taikaiId, planOf(ui.taikaiId, planOpt(shellOf(ui.taikaiId))));
    gridPlace();
  }, 60000);
  A["grid-open"] = () => {
    ui.tkPlanTab = "now";
    ui.pgAt = null;
    A["tk-plan-go"]();
  };
  // 決勝の枠: 名前が決まる前は「Aリーグ1位」
  const waitOfIt = (it, side) => (it.n && ((side ? it.n.R : it.n.L) || {}).wait) || "";
  function planHTML(tid) {
    const sh = shellOf(tid);
    if (!sh) return "";
    const o = planOpt(sh);
    const open = !!ui.tkPlanOpen,
      tab = ["op", "now"].includes(ui.tkPlanTab) ? ui.tkPlanTab : "plan";
    let body = "";
    if (open && tab === "now") {
      body = gridHTML(tid, planOf(tid, o));
      setTimeout(gridPlace, 0);
    } else if (open) {
      const dl = delayOf(tid, o);
      const re = !!ui.tkPlanNow && dl != null;
      const pl = planOf(tid, re ? Object.assign({}, o, { now: Date.now() }) : o);
      const nm = (it, side) => {
        const p = side ? it.B : it.A;
        if (p) return `${esc(p.name)}${sch(p) ? `<small>${esc(sch(p))}</small>` : ""}`;
        const d = side ? it.dr : it.dl;
        return d ? `<i class="faint">${esc(no(d))}の勝者</i>` : waitOfIt(it, side) ? esc(waitOfIt(it, side)) : `<i class="faint">未定</i>`;
      };
      const last = pl.length ? Math.max(...pl.map((x) => x.end)) : 0;
      const lunchAt = pl.lunch || null;
      // 手で直す: 行の鉛筆を押すと、その行のすぐ下に時刻とコートの欄が出る(「今の時刻から組み直す」の表では出さない)
      const edit = !re && !(App.Store.foreign && App.Store.foreign(sh.id));
      const pen = (it) => {
        const id = `${it.e.id}|${it.key}`;
        return `<td class="pl-e"><button class="pl-pen${it.fx && it.fx.by ? " on" : ""}" data-action="plan-edit" data-k="${esc(id)}" aria-expanded="${ui.tkPlanEdit === id}" aria-label="${esc(no(it))}の時刻とコートを直す" title="時刻とコートを直す">${App.PEN}</button></td>`;
      };
      const form = (it) =>
        `<tr class="pl-form"><td colspan="6"><div class="row" data-plform="${esc(`${it.e.id}|${it.key}`)}"><label class="field"><span>開始</span><input class="input" type="time" id="pl-t" value="${esc(hm(it.start).padStart(5, "0"))}"></label><label class="field"><span>コート</span><select class="input" id="pl-c">${planCourts(tid, o, it).map((q) => `<option value="${esc(q.c)}" ${q.c === courtKey(it) ? "selected" : ""}>${esc(q.l)}</option>`).join("")}</select></label><button class="btn btn-primary btn-sm" data-action="plan-move">動かす</button></div><p class="faint">そこに試合があれば入れ替わります。重なる試合は後ろへずれます。</p></td></tr>`;
      const fixRow = pl.fixed && edit ? `<div class="plan-fix"><b>手で直したタイムテーブルです</b>${ui.tkPlanBack && ui.tkPlanBack.id === sh.id ? `<button class="btn btn-secondary btn-sm" data-action="plan-back">1つ前に戻す</button>` : ""}<button class="btn btn-secondary btn-sm" data-action="plan-auto">自動に戻す</button></div>` : "";
      const dlRow =
        dl == null
          ? ""
          : `<div class="plan-dl ${dl >= 5 ? "is-late" : ""}"><b>${delayText(dl)}</b><span class="faint">(最後に終わった試合から)</span><label class="check"><input type="checkbox" data-change="plan-now" ${re ? "checked" : ""}> 残りの試合を今の時刻から組み直す</label></div>`;
      body = pl.length
        ? `${dlRow}${fixRow}<p class="faint" style="margin:0">${re ? "残りの試合" : "試合"} ${pl.length} · 終わりの目安 ${hm(last)}</p><div class="table-wrap"><table class="tk-pt plan-t"><thead><tr><th>開始</th><th>コート</th><th>種目</th><th>試合</th><th>対戦</th>${edit ? "<th>直す</th>" : ""}</tr></thead><tbody>${pl
            .sort((a, b) => a.start - b.start || a.court - b.court)
            .map((it, i, arr) => `${lunchAt && it.start >= lunchAt[1] && (i === 0 || arr[i - 1].start < lunchAt[1]) ? `<tr class="plan-lunch"><td>${hm(lunchAt[0])}</td><td colspan="${edit ? 5 : 4}">昼休み(${hm(lunchAt[0])}〜${hm(lunchAt[1])})</td></tr>` : ""}<tr><td>${hm(it.start)}</td><td>${esc(it.cl || String(it.court))}</td><td>${esc(it.e.cat || "")}</td><td>${esc(no(it))} ${esc(it.label || "")}</td><td>${nm(it, 0)} 対 ${nm(it, 1)}${it.warn ? `<small class="pl-warn">${it.warn}</small>` : ""}</td>${edit ? pen(it) : ""}</tr>${edit && ui.tkPlanEdit === `${it.e.id}|${it.key}` ? form(it) : ""}`)
            .join("")}</tbody></table></div>`
        : re
        ? `${dlRow}<p class="faint">残りの試合はありません。</p>`
        : `<p class="faint">組み合わせを作ると、ここに予定が出ます。</p>`;
    }
    return `<details class="card plan" ${open ? "open" : ""} data-plan><summary><h2 style="margin:0;display:inline">タイムテーブル(目安)・公式練習</h2> <span class="faint">試合ごとの予定と、公式練習のコートの割り当て。印刷・PDFもここから</span></summary>${open ? `<div class="seg op-tabs" role="tablist" aria-label="タイムテーブルと公式練習"><button class="${tab === "plan" ? "on" : ""}" role="tab" aria-selected="${tab === "plan"}" data-action="plan-tab" data-v="plan">試合の予定</button><button class="${tab === "now" ? "on" : ""}" role="tab" aria-selected="${tab === "now"}" data-action="plan-tab" data-v="now">当日の進み具合</button><button class="${tab === "op" ? "on" : ""}" role="tab" aria-selected="${tab === "op"}" data-action="plan-tab" data-v="op">公式練習</button></div>` : ""}${
      tab === "op" && open
        ? `${printRow(sh, "op")}${opHTML(tid, sh)}`
        : tab === "now" && open
        ? `<div data-pgrid class="stack">${body}</div>`
        : `      <div class="row plan-in"><label class="field"><span>開始</span><input class="input" type="time" value="${esc(o.start)}" data-change="plan" data-k="start"></label>${(App.tkVenues ? App.tkVenues(tid) : []).length >= 2 ? `<span class="field"><span>コート数</span><span class="faint" style="padding-top:8px">会場ごと(「会場」の欄)</span></span>` : `<label class="field"><span>コート数</span><input class="input" type="number" min="1" max="40" value="${esc(o.courts)}" data-change="plan" data-k="courts"></label>`}<label class="field"><span>1試合(分)</span><input class="input" type="number" min="5" max="120" value="${esc(o.matchMin)}" data-change="plan" data-k="matchMin"></label><label class="field"><span>団体1対戦(分)</span><input class="input" type="number" min="10" max="240" value="${esc(o.teamMin)}" data-change="plan" data-k="teamMin"></label><label class="field"><span>昼休み(始まり)</span><input class="input" type="time" value="${esc(o.lunch || "")}" data-change="plan" data-k="lunch"></label><label class="field"><span>昼休み(分)</span><input class="input" type="number" min="0" max="180" value="${esc(o.lunchMin)}" data-change="plan" data-k="lunchMin"></label></div>
            <p class="faint" style="margin:0">目安です。同じ選手の試合のあいだは休みを空けます。昼休みのあいだは新しい試合を始めません。</p>${open ? printRow(sh, "plan") : ""}${body}`
    }</details>`;
  }
  // 印刷ボタン。試合の予定のタブではタイムテーブル、公式練習のタブでは公式練習(と、いっしょに)
  const printRow = (sh, tab) =>
    tab === "op"
      ? `<div class="row plan-print"><button class="btn btn-primary btn-sm" data-action="plan-print" data-only="op">公式練習を印刷・PDF</button><button class="btn btn-secondary btn-sm" data-action="plan-print" data-only="both">タイムテーブルといっしょに印刷・PDF</button></div>`
      : `<div class="row plan-print"><button class="btn btn-primary btn-sm" data-action="plan-print" data-only="plan">タイムテーブルを印刷・PDF</button></div>`;
  App.tkPlanHTML = planHTML;
  App.tkSchoolsOf = schoolsOf;
  App.tkPlanOf = planOf;
  document.addEventListener("toggle", (ev) => ev.target && ev.target.hasAttribute && ev.target.hasAttribute("data-plan") && ui.tkPlanOpen !== ev.target.open && ((ui.tkPlanOpen = ev.target.open), render()), true);
  Ch.plan = (el) => {
    const sh = shellOf(ui.taikaiId);
    if (!sh) return;
    const k = el.dataset.k;
    // 開始だけは、手で直した表ごとずらせる。ほかは自動で作り直しになるので、先に聞く
    const drop = k !== "start" && !!(sh.plan && sh.plan.fix);
    if (drop && !App.askOk("手で直した時刻とコートは消えて、自動で作り直します。よろしいですか？")) return render();
    sh.plan = Object.assign({}, sh.plan || {});
    if (drop) delete sh.plan.fix;
    ui.tkPlanBack = null;
    sh.plan[k] = k === "start" ? el.value || "09:00" : k === "lunch" ? el.value || "" : k === "lunchMin" ? Math.max(0, parseInt(el.value, 10) || 0) : Math.max(1, parseInt(el.value, 10) || 1);
    App.Store.save(sh);
    ui.tkPlanOpen = true;
    render();
  };
  A["plan-edit"] = (btn) => {
    ui.tkPlanEdit = ui.tkPlanEdit === btn.dataset.k ? "" : btn.dataset.k;
    App.keepInPlace ? App.keepInPlace(btn, render) : render();
  };
  const planFix = (fix, back) => {
    const sh = shellOf(ui.taikaiId);
    if (!sh) return;
    sh.plan = Object.assign({}, sh.plan || {});
    ui.tkPlanBack = back ? { id: sh.id, fix: sh.plan.fix || null } : null;
    if (fix) sh.plan.fix = fix;
    else delete sh.plan.fix;
    App.Store.save(sh);
    Object.assign(ui, { tkPlanOpen: true, tkPlanEdit: "" });
  };
  A["plan-move"] = (btn) => {
    const box = btn.closest("[data-plform]");
    if (!box) return;
    const r = App.tkPlanMove(ui.taikaiId, box.dataset.plform, box.querySelector("#pl-t").value, box.querySelector("#pl-c").value);
    if (r.err) return toast(r.err, 5000);
    if (r.same) return A["plan-edit"]({ dataset: { k: ui.tkPlanEdit } });
    planFix(r.fix, true);
    render();
    toast(`${no(r.it)}を${hm(r.at)}に動かしました${r.late ? "(その前の試合が終わってから)" : ""}${r.Y ? `。${no(r.Y)}と入れ替えました` : ""}${r.moved ? `。ほかの${r.moved}試合が後ろへずれました` : ""}`, 5000);
  };
  A["plan-back"] = () => {
    if (ui.tkPlanBack) planFix(ui.tkPlanBack.fix);
    render();
  };
  A["plan-auto"] = () => {
    if (!App.askOk("手で直した時刻とコートは消えて、自動で作り直します。よろしいですか？")) return;
    planFix(null);
    render();
  };
  const opSave = (fn, btn) => {
    const sh = shellOf(ui.taikaiId);
    if (!sh) return;
    sh.plan = Object.assign({}, sh.plan || {});
    const op = Object.assign({}, OP0, sh.plan.op || {});
    if (fn(op, sh) === false) return;
    sh.plan.op = op;
    App.Store.save(sh);
    ui.tkPlanOpen = true;
    btn && App.keepInPlace ? App.keepInPlace(btn, render) : render();
  };
  Ch["plan-op"] = (el) =>
    opSave((op) => {
      const k = el.dataset.k;
      if (k === "start") op.start = el.value || "08:30";
      else if (k === "courts") op.courts = Math.max(1, Math.min(40, parseInt(el.value, 10) || 1));
      else return false;
    });
  // 切り替えボタン
  A["op-set"] = (btn) =>
    opSave((op) => {
      const k = btn.dataset.k,
        v = btn.dataset.v;
      if (k === "on") op.on = v === "1";
      else if (k === "slot") v === "auto" ? (op.auto = true) : ((op.auto = false), (op.slotMin = Math.max(1, Math.min(120, parseInt(v, 10) || 10))));
      else if (k === "per") op.per = Math.max(1, Math.min(8, parseInt(v, 10) || 1));
      else if (k === "gap") op.gap = Math.max(0, Math.min(30, parseInt(v, 10) || 0));
      else if (k === "recv") op.recv = Math.max(0, Math.min(60, parseInt(v, 10) || 0));
      else if (k === "order" && ["entry", "kana", "lot", "manual"].includes(v)) {
        // 手で並べるに切り替えたときは、今見えている順から始める
        if (v === "manual" && op.order !== "manual") op.manual = opOrdered(ui.taikaiId, op).map((u) => u.key);
        if (v === "lot" && op.order !== "lot") op.seed = (Date.now() % 2147483647) || 1;
        op.order = v;
      } else if (k === "sex" && ["all", "split"].includes(v)) op.sex = v;
      else if (k === "view" && ["grid", "school"].includes(v)) op.view = v;
      else return false;
    }, btn);
  // 試合の予定 / 公式練習 のタブ。公式練習を開いたら、印刷・PDFの欄からもいっしょに出るようにする(op.on)
  A["plan-tab"] = (btn) => {
    const v = ["op", "now"].includes(btn.dataset.v) ? btn.dataset.v : "plan";
    ui.tkPlanTab = v;
    ui.pgAt = null;
    ui.tkPlanOpen = true;
    const sh = shellOf(ui.taikaiId);
    if (v === "op" && sh && !(sh.plan && sh.plan.op && sh.plan.op.on)) return opSave((op) => { op.on = true; });
    render();
  };
  A["op-relot"] = () =>
    opSave((op) => {
      op.seed = ((op.seed || 1) * 48271 + Date.now()) % 2147483647 || 1;
      toast("抽選をやり直しました");
    });
  A["op-move"] = (btn) =>
    opSave((op) => {
      const keys = opOrdered(ui.taikaiId, op).map((u) => u.key),
        i = keys.indexOf(btn.dataset.key),
        j = i + (parseInt(btn.dataset.d, 10) || 0);
      if (i < 0 || j < 0 || j >= keys.length) return false;
      [keys[i], keys[j]] = [keys[j], keys[i]];
      op.manual = keys;
    }, btn);
  Ch["plan-now"] = (el) => {
    ui.tkPlanNow = el.checked;
    ui.tkPlanOpen = true;
    render();
  };
  A["plan-print"] = (btn) => {
    const t = App.tkInfo(ui.taikaiId),
      sh = shellOf(ui.taikaiId),
      only = (btn && btn.dataset && btn.dataset.only) || "";
    const o = planOpt(sh);
    const op = opOf(sh),
      opl = sh && (only === "op" || only === "both" || (op.on && only !== "plan")) ? opPlan(ui.taikaiId, op, sh) : null;
    const re = !!ui.tkPlanNow && delayOf(ui.taikaiId, o) != null;
    const pl = only === "op" ? [] : planOf(ui.taikaiId, re ? Object.assign({}, o, { now: Date.now() }) : o).sort((a, b) => a.start - b.start || a.court - b.court);
    if (!pl.length && !(opl && opl.rows.length)) return toast(only === "op" ? "公式練習の割り当てがまだありません" : "まだ試合の予定がありません");
    const nm = (it, side) => {
      const p = side ? it.B : it.A;
      if (p) return `${esc(p.name)}${sch(p) ? `(${esc(sch(p))})` : ""}`;
      const d = side ? it.dr : it.dl;
      return d ? `${esc(no(d))}の勝者` : esc(waitOfIt(it, side)) || "未定";
    };
    const opPart = opl && opl.rows.length ? `<div class="pp tk-print"><h1 class="tk-ph1">${esc(t.name)} 公式練習</h1><p class="tk-psub">${esc(t.date || "")} ${esc(t.venue || "")} · ${hm(opl.rows[0].start)}〜${hm(opl.end)} · 1枠 ${opl.slotMin}分 · 1コート ${op.per}校${op.gap ? ` · 入れ替え ${op.gap}分` : ""}</p>${opGrid(opl, true)}<h2 class="op-ph2">学校ごとの時間とコート</h2>${opBySchool(opl, false)}</div>` : "";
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
    App.newEvent("league", name, "singles", { taikai: { id: nid, name, venue: t.venue || "" }, tkShell: true, cat: "", createdAt: Date.now(), restMin: sh.restMin, plan: sh.plan ? Object.assign({}, sh.plan, { fix: undefined }) : undefined });
    const keep = ["games", "points", "noDeuce", "teamFmt", "subGames", "tThird", "tFifth", "restMin", "tieCut", "drawPri", "drawOff", "spreadSchools", "groupSize", "splitMethod", "tTop", "woRule"];
    t.kids
      .filter((k) => !k.fromLeague && !k.fromFirst && !/ (決勝|下位)T$/.test(k.cat || ""))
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
        const res = o.wo ? (o.ret ? "途中棄権" : "不戦勝") : o.cut ? `打ち切り ${o.ga}-${o.gb}` : o.winner ? `${o.ga}-${o.gb}` : "";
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
  const hasScore = (r) => r && (r.wo || r.win || r.cut || r.winner || (Array.isArray(r.g) && r.g.some((x) => x && (x[0] != null || x[1] != null))) || (r.subs && Object.keys(r.subs).length));
  const { mineRead, remember, logRead, logWrite } = App.scoreInbox(""); // 届いた点数の一覧は大会(taikai.id)ごと、控えは種目(e.id)ごと
  App.tkScoreSnap = snapOf;
  /* このブラウザ(ほかのタブも)で保存した点数を覚えておく。サーバーから戻ってきても「届いた」に数えない */
  App.tkScoreMine = (e) => {
    if (!e || !e.id || !e.taikai || e.tkShell) return;
    remember(e.id, snapOf(e));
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
      : `<li class="faint">まだありません。ほかの端末や、一緒に開いている顧問・コーチが入れた点数がここに出ます。</li>`;
    return `<div class="inlog"><div class="row" style="justify-content:space-between"><b>届いた点数</b><span class="row">${L.length ? `<button class="btn btn-ghost btn-sm" data-action="inlog-clear">全部消す</button>` : ""}<button class="btn btn-ghost btn-sm" data-action="inlog-close">× 閉じる</button></span></div><p class="faint" style="margin:0">審判(用紙のQR)や、ほかの顧問・コーチ・ほかの端末から入った点数です。この端末にだけ残ります。</p><ul>${rows}</ul></div>`;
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
      toast("審判用QRを作り直しました。前に印刷した審判用紙のQRは使えません。印刷し直してください", 6000);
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
