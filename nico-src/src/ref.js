/* ============================================================
   にこシステム 審判用ページ (ref) — 公開ページだけで使う
   - 大会の審判用紙(スコアシート)のQRを読むと開く: ?ref=<審判コード>&e=<種目>&k=<試合>
   - ログインはいらない。サーバーの関数(ref_get / ref_score)だけを通るので、その大会の点数しか入れられない
   - 団体戦は、対戦の中の試合(単1・複1…)ごとに1枚。鍵のうしろに "#番号" がつく。選手(オーダー)は本部で入れる
   ============================================================ */
(() => {
  "use strict";
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const CSS = `
.rf-wrap{max-width:560px;margin:0 auto;padding:20px 14px 60px;display:flex;flex-direction:column;gap:14px}
.rf-top{font-weight:800;letter-spacing:.06em;display:flex;justify-content:space-between;gap:8px;align-items:center}
.rf-home{font-size:.8rem;font-weight:700;letter-spacing:0;padding:8px 12px;border:1px solid currentColor;border-radius:4px;color:inherit;text-decoration:none;text-align:center;line-height:1.3;opacity:.85}
.rf-br{display:none}@media (max-width:420px){.rf-br{display:inline}}
.rf-h{font-size:.9rem;color:var(--muted)}
.rf-vs{display:grid;grid-template-columns:1fr auto 1fr;gap:8px;align-items:center;text-align:center}
.rf-vs b{display:block;font-size:1.3rem;line-height:1.35;overflow-wrap:anywhere}
.rf-vs small{display:block;color:var(--muted);font-size:.8rem}
.rf-g{display:grid;grid-template-columns:5em 1fr auto 1fr;gap:8px;align-items:center;margin-top:10px}
.rf-g input{width:100%;height:3.2rem;font-size:1.6rem;text-align:center;border-radius:18px;font-variant-numeric:tabular-nums}
.rf-g span{font-weight:700;color:var(--muted)}
.rf-err{color:var(--error);font-weight:650;margin:8px 0 0}
.rf-sum{padding:12px;border-radius:18px;background:var(--surface-soft);font-size:1.15rem;font-variant-numeric:tabular-nums;text-align:center}
.rf-wait{margin:12px 0 6px;padding:10px 12px;border-radius:18px;background:var(--warn-soft);color:inherit;line-height:1.6}
.rf-btn{width:100%;height:3.4rem;font-size:1.1rem;margin-top:12px}
`;
  const S = { code: "", ev: "", key: "", data: null, err: "", busy: false, g: [], step: "input", msg: "" };
  const app = () => document.getElementById("app");

  /* サーバーの点数の決まり(score_check)と同じ。途中の点数でも送れる */
  function check(pts, games, g, nd) {
    return Core.scoreProblem({ points: pts, games, noDeuce: nd }, g);
  }
  function jaErr(err) {
    const m = String((err && err.message) || err || "");
    if (/too many tries/.test(m)) return "まちがいが続いたので、少しのあいだ使えません。10分ほど待ってからやり直してください。";
    if (/Failed to fetch|NetworkError|network/i.test(m)) return "つながりませんでした。電波の状態を確かめてください。";
    if (/conflict/.test(m)) return "ほかの人が先にこの試合の点数を入れました。いまの点数を出し直します。";
    if (/match not found/.test(m)) return "この試合は本部で組み直されました。本部に知らせてください。";
    if (/team not supported/.test(m)) return "団体戦の点数は本部で入れます。";
    if (/decided/.test(m)) return "この対戦は、もう勝ち負けが決まりました。この試合はしません。";
    if (/bad score/.test(m)) return "点数の形が正しくありません。";
    return "うまくいきませんでした。もう一度ためしてください。";
  }
  const isNet = (err) => /Failed to fetch|NetworkError|network|timeout|load failed/i.test(String((err && err.message) || err || ""));
  /* 電波がなくて送れなかった点数は、この端末に残して(控え)、つながったら自動で送る。
     控え: { "コード|種目|試合": { code, ev, key, g, a, b, base, t } }。画面を閉じても、次に審判用のQRを開いたときに送る */
  const QK = "nico-ref-q",
    DK = "nico-ref-d";
  const qid = (x) => x.code + "|" + x.ev + "|" + x.key;
  const lsGet = (k) => {
    try {
      return JSON.parse(localStorage.getItem(k) || "{}") || {};
    } catch (e) {
      return {};
    }
  };
  const lsSet = (k, v) => {
    try {
      if (Object.keys(v).length) localStorage.setItem(k, JSON.stringify(v));
      else localStorage.removeItem(k);
    } catch (e) {}
  };
  const queue = () => lsGet(QK);
  function queuePut(item) {
    const q = queue();
    q[qid(item)] = item;
    lsSet(QK, q);
  }
  function queueDrop(id) {
    const q = queue();
    delete q[id];
    lsSet(QK, q);
  }
  /* 前に読めた種目の中身(電波がないまま開き直しても出せるように)。新しい8つだけ残す */
  function dataPut(data) {
    const d = lsGet(DK);
    d[S.code + "|" + S.ev] = { t: Date.now(), data };
    const ks = Object.keys(d).sort((x, y) => d[y].t - d[x].t);
    ks.slice(8).forEach((k) => delete d[k]);
    try {
      localStorage.setItem(DK, JSON.stringify(d));
    } catch (e) {
      try {
        localStorage.removeItem(DK);
      } catch (x) {}
    }
  }
  const dataGet = () => {
    const x = lsGet(DK)[S.code + "|" + S.ev];
    return x && x.data;
  };
  let flushing = false;
  async function flushQueue() {
    if (flushing) return;
    const q = queue(),
      ids = Object.keys(q);
    if (!ids.length) return;
    flushing = true;
    try {
      for (const id of ids) {
        const it = q[id];
        const { data, error } = await call("ref_score", { p_code: it.code, p_event: it.ev, p_key: it.key, p_g: it.g, p_a: it.a, p_b: it.b, p_base: it.base });
        if (error && isNet(error)) return; // まだつながらない。あとでもう一度
        const now = queue()[id];
        if (now && JSON.stringify(now) !== JSON.stringify(it)) {
          // 送っているあいだに直された。次の回に新しい方を送る(届いた分を、くらべる元の点数にする)
          if (!error && data) {
            now.base = it.g;
            queuePut(now);
          }
          continue;
        }
        queueDrop(id);
        if (id !== qid(S)) continue;
        if (S.step !== "queued") {
          if (!error && data) {
            S.data = data;
            dataPut(data);
          }
          continue;
        }
        if (error) {
          S.step = "input";
          if (/conflict/.test(error.message || "")) {
            await load();
            S.err = "電波がないあいだに、ほかの人がこの試合の点数を入れていました。いまの点数を確かめてください。";
          } else S.err = jaErr(error);
        } else if (data) {
          S.data = data;
          dataPut(data);
          S.step = "done";
          S.sentLater = true;
        } else {
          S.step = "input";
          S.err = "このQRは使えなくなりました。本部に知らせてください。";
        }
        draw();
      }
    } finally {
      flushing = false;
    }
  }
  let retryOn = false;
  function startRetry() {
    if (retryOn) return;
    retryOn = true;
    addEventListener("online", () => flushQueue());
    setInterval(() => {
      if (Object.keys(queue()).length) flushQueue();
    }, 15000);
  }
  async function call(fn, args) {
    try {
      return (await window.Cloud.client.rpc(fn, args)) || { error: { message: "Failed to fetch" } };
    } catch (e) {
      return { error: { message: "Failed to fetch" } };
    }
  }

  /* 届いた種目から、この試合の2人(左・右)といまの点数を出す */
  function matchOf(d) {
    if (typeof Core === "undefined" || !d) return null;
    const e = Core.migrate(Object.assign({ v: Core.SCHEMA }, JSON.parse(JSON.stringify(d))));
    const em = Core.entryMap(e);
    const team = e.type === "team",
      tm = team ? /^(.*)#([0-9])$/.exec(S.key) : null;
    if (team && (!tm || d.teamOrd !== 2)) return null;
    const k = tm ? tm[1] : S.key;
    let a, b, o, label, num, base;
    if (k.startsWith("b:") && e.bracket) {
      const n = Core.bracketMatches(Core.bracketState(e)).find((x) => x.mid === k.slice(2));
      if (!n) return null;
      a = n.a;
      b = n.b;
      o = n.o || {};
      label = n.label;
      num = n.num;
      const r = e.bracket.results[n.mid];
      base = r && r.a === a && r.b === b ? r.g || [] : [];
    } else if (k.startsWith("l:")) {
      [a, b] = k.slice(2).split("__");
      if (!em[a] || !em[b]) return null;
      o = Core.outcome(e, a, b);
      const li = e.leagues.findIndex((l) => l.ids.includes(a) && l.ids.includes(b));
      label = li >= 0 ? `${Core.letter(li)}リーグ` : "リーグ";
      let c = 0;
      if (li >= 0) Core.roundRobin(e.leagues[li].ids).forEach((r) => r.pairs.forEach(([x, y]) => (++c, Core.keyOf(x, y) === Core.keyOf(a, b) && (num = `${Core.letter(li)}${c}`))));
      const r = e.results[Core.keyOf(a, b)];
      base = (r && r.g) || [];
    } else return null;
    const ok = a && b && a !== "?" && b !== "?";
    if (team) {
      if (!ok) return { e, A: null, B: null, a, b, o: {}, label, num, base: [], court: (e.ct || {})[k] || "", games: e.subGames === 1 ? 1 : 3 };
      const subs = Core.tieOf(e, a, b),
        si = +tm[2],
        s = subs[si];
      if (!s) return null;
      const need = Core.needOf(e),
        decided = subs.filter((x) => x.o.winner === "a").length >= need || subs.filter((x) => x.o.winner === "b").length >= need;
      const side = (t, names) => ({ name: (names || []).filter(Boolean).join("・") || t.name, school: t.name });
      return {
        e,
        A: side(em[a], s.pa),
        B: side(em[b], s.pb),
        a,
        b,
        o: { winner: s.o.winner === "a" ? a : s.o.winner === "b" ? b : null, wo: s.wo },
        label: `${label} ${s.label}`,
        num,
        base: s.g || [],
        court: (e.ct || {})[k] || "",
        wo: s.wo,
        cut: decided && !s.o.started && e.tieCut !== false,
        games: e.subGames === 1 ? 1 : 3,
      };
    }
    return { e, A: ok ? em[a] : null, B: ok ? em[b] : null, a, b, o: o || {}, label, num, base, court: (e.ct || {})[k] || "", wo: o && o.wo, games: e.games === 3 ? 3 : 1 };
  }

  async function load() {
    S.busy = true;
    draw();
    let { data, error } = await call("ref_get", { p_code: S.code, p_event: S.ev });
    S.busy = false;
    S.stale = false;
    if (error && isNet(error) && dataGet()) {
      // 電波がない: 前に読めたときの中身で出す(点数は入れられる。送るのはつながってから)
      data = dataGet();
      error = null;
      S.stale = true;
    } else if (data) dataPut(data);
    if (error) S.err = jaErr(error);
    else if (!data) S.err = "このQRは使えません。本部で審判用紙を出し直してもらってください。";
    else {
      S.err = "";
      S.data = data;
      const m = matchOf(data);
      const n = m ? m.games : data.games === 3 ? 3 : 1;
      S.g = Array.from({ length: n }, (_, i) => (m && m.base[i] ? [m.base[i][0], m.base[i][1]] : [null, null]));
      const it = queue()[qid(S)];
      if (it && S.step !== "done") {
        // まだ送れていない点数がある: それを出す
        S.g = S.g.map((x, i) => (it.g[i] ? [it.g[i][0], it.g[i][1]] : x));
        S.step = "queued";
      }
    }
    draw();
  }

  function drawNow() {
    const d = S.data,
      m = d && matchOf(d);
    // 審判用の画面から出る道(QRで開いたあと、ほかに行く所がなかった)。はじめの画面へは ?ref= を外したアドレスで
    const home = esc(location.pathname || "/");
    const head = `<div class="rf-top"><span>審判用 · 点数を入れる</span><a class="rf-home" href="${home}">にこシステムの<br class="rf-br">はじめの画面へ</a></div>`;
    let body = "";
    const stale = S.stale && d ? `<p class="rf-wait" role="status">電波がないので、前に読んだときの試合を出しています。</p>` : "";
    if (S.busy && !d) body = `<section class="card"><p>読み込んでいます…</p></section>`;
    else if (!d) body = `<section class="card"><p class="rf-err">${esc(S.err)}</p></section>`;
    else if (!m) body = `<section class="card"><p class="rf-err">この試合が見つかりません。本部で組み直された可能性があります。本部に知らせてください。</p></section>`;
    else {
      const pts = Number(d.points) || 21,
        games = m.games;
      const side = (x) => (x ? `<div><b>${esc(x.name)}</b>${x.school && x.school !== x.name ? `<small>${esc(x.school)}</small>` : ""}</div>` : `<div><i class="faint">(まだ決まっていない)</i></div>`);
      const info = `<div class="rf-h">${esc(d.taikai || "")} ・ ${esc(d.cat || d.name || "")}</div><div style="font-weight:750;margin:4px 0 12px">${typeof m.num === "number" ? `第${m.num}試合` : esc(m.num || "")} ・ ${esc(m.label || "")}${m.court ? ` ・ ${esc(m.court)}コート` : ""}</div>`;
      const vs = `<div class="rf-vs">${side(m.A)}<span class="faint">対</span>${side(m.B)}</div>`;
      const gs = (g) => g.filter((x) => x && (x[0] != null || x[1] != null)).map((x) => `${x[0] ?? ""}-${x[1] ?? ""}`).join("、");
      if (!m.A || !m.B) body = `<section class="card">${info}${vs}<p>まだ相手が決まっていません。前の試合が終わってから開き直してください。</p></section>`;
      else if (m.cut) body = `<section class="card">${info}${vs}<p>この対戦は、もう勝ち負けが決まりました。この試合はしません。審判用紙は本部に出してください。</p></section>`;
      else if (m.wo || m.o.win) body = `<section class="card">${info}${vs}<p>この試合は本部で結果が入っています(${m.wo ? "棄権" : "勝ちだけ"})。直すときは本部へ。</p></section>`;
      else if (S.step === "queued")
        body = `<section class="card">${info}${vs}<div class="rf-sum" style="margin-top:12px">${esc(m.A.name)} から見て ${esc(gs(S.g))}</div><p class="rf-wait" role="status"><b>電波がないので、まだ送れていません。</b>この端末に残しました。つながったら自動で送ります。</p><p class="faint" style="margin:0">できれば、この画面を開いたままにしてください。閉じても、次に審判用のQRを開いたときに送ります。</p><button class="btn btn-secondary rf-btn" data-r="back">点数を直す</button></section>`;
      else if (S.step === "done")
        body = `<section class="card">${info}${vs}<div class="rf-sum" style="margin-top:12px">${esc(gs(m.base)) || "点数なし"}</div><p style="font-weight:700">${m.o.winner ? `${S.sentLater ? "つながったので" : ""}送りました。${esc((m.o.winner === m.a ? m.A : m.B).name)} の勝ちです。審判用紙は本部に出してください。` : "送りました(途中の点数)。終わったらもう一度入れてください。"}</p><button class="btn btn-secondary rf-btn" data-r="again">点数を直す</button><p class="faint" style="margin:14px 0 0">これで終わりです。この画面は閉じてかまいません。ほかの試合は、その審判用紙のQRを読んでください。</p><a class="btn btn-ghost rf-btn" href="${esc(location.pathname || "/")}" style="margin-top:8px">にこシステムのはじめの画面へ</a></section>`;
      else if (S.step === "confirm") {
        const wins = [0, 0];
        S.g.forEach(([x, y]) => {
          if (Core.gameOver({ points: pts, noDeuce: d.noDeuce }, x, y)) wins[x > y ? 0 : 1]++;
        });
        const need = games === 3 ? 2 : 1,
          w = wins[0] >= need ? m.A : wins[1] >= need ? m.B : null;
        body = `<section class="card">${info}${vs}<div class="rf-sum" style="margin-top:12px">${esc(m.A.name)} から見て ${esc(gs(S.g))}</div><p style="font-weight:700">${w ? `${esc(w.name)} の勝ちで送ります。` : "まだ勝負がついていません。途中の点数として送ります。"}</p>${S.err ? `<p class="rf-err">${esc(S.err)}</p>` : ""}<button class="btn btn-primary rf-btn" data-r="send" ${S.busy ? "disabled" : ""}>${S.busy ? "送っています…" : "この点数で送る"}</button><button class="btn btn-secondary rf-btn" data-r="back">直す</button></section>`;
      } else {
        const rows = S.g
          .map(
            (g, i) =>
              `<div class="rf-g"><b>第${i + 1}ゲーム</b><input class="input" id="rf-${i}-0" inputmode="numeric" pattern="[0-9]*" maxlength="2" autocomplete="off" data-g="${i}" data-s="0" value="${g[0] ?? ""}" aria-label="第${i + 1}ゲーム ${esc(m.A.name)}の点数"><span>-</span><input class="input" id="rf-${i}-1" inputmode="numeric" pattern="[0-9]*" maxlength="2" autocomplete="off" data-g="${i}" data-s="1" value="${g[1] ?? ""}" aria-label="第${i + 1}ゲーム ${esc(m.B.name)}の点数"></div>`
          )
          .join("");
        const msg = check(pts, games, S.g, d.noDeuce);
        body = `<section class="card">${info}${vs}<p class="faint" style="margin:12px 0 0">${pts}点${d.noDeuce ? "(延長なし)" : ""}・${games === 3 ? "2ゲーム先取" : "1ゲーム"}。左が ${esc(m.A.name)}、右が ${esc(m.B.name)} の点数です。</p>${rows}${msg || S.err ? `<p class="rf-err">${esc(msg || S.err)}</p>` : ""}<button class="btn btn-primary rf-btn" data-r="next" ${msg || !S.g.some((x) => x[0] != null && x[1] != null) ? "disabled" : ""}>確かめる</button></section>`;
      }
    }
    app().innerHTML = `<main class="rf-wrap">${head}${stale}${body}</main>`;
  }
  function draw() {
    const ae = document.activeElement,
      fid = ae && ae.id;
    drawNow();
    const n = fid && document.getElementById(fid);
    if (n) {
      n.focus({ preventScroll: true });
      try {
        n.setSelectionRange(n.value.length, n.value.length);
      } catch (x) {}
    }
  }
  async function send() {
    const m = matchOf(S.data);
    if (!m) return;
    S.busy = true;
    S.err = "";
    draw();
    const g = S.g.filter((x, i) => x[0] != null || x[1] != null || S.g.slice(i + 1).some((y) => y[0] != null || y[1] != null));
    const item = { code: S.code, ev: S.ev, key: S.key, g, a: m.a, b: m.b, base: m.base, t: Date.now() };
    const { data, error } = await call("ref_score", { p_code: S.code, p_event: S.ev, p_key: S.key, p_g: g, p_a: m.a, p_b: m.b, p_base: m.base });
    S.busy = false;
    S.sentLater = false;
    if (error && isNet(error)) {
      queuePut(item);
      S.step = "queued";
      startRetry();
    } else if (error) {
      S.err = jaErr(error);
      if (/conflict/.test(error.message || "")) {
        S.step = "input";
        await load();
        S.err = jaErr(error);
      }
    } else if (data) {
      queueDrop(qid(S));
      S.data = data;
      dataPut(data);
      S.step = "done";
    } else S.err = "このQRは使えなくなりました。本部に知らせてください。";
    draw();
  }

  function bind() {
    const root = app();
    root.addEventListener("input", (ev) => {
      const t = ev.target;
      if (!t.dataset || t.dataset.g == null) return;
      t.value = t.value.replace(/\D/g, "").slice(0, 2);
      S.g[+t.dataset.g][+t.dataset.s] = t.value === "" ? null : Number(t.value);
      S.err = "";
      // 2けた入れたら(または 0)次の欄へ
      const done = t.value.length === 2 || t.value === "0";
      draw();
      if (done) {
        const nx = document.getElementById(t.dataset.s === "0" ? `rf-${t.dataset.g}-1` : `rf-${+t.dataset.g + 1}-0`);
        if (nx) nx.focus();
      }
    });
    root.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-r]");
      if (!b || b.disabled) return;
      const k = b.dataset.r;
      if (k === "next") S.step = "confirm";
      else if (k === "back") S.step = "input";
      else if (k === "again") {
        const m = matchOf(S.data);
        S.g = S.g.map((_, i) => (m && m.base[i] ? [m.base[i][0], m.base[i][1]] : [null, null]));
        S.step = "input";
      } else if (k === "send") return send();
      S.err = "";
      draw();
    });
  }

  window.Ref = {
    /* URL が ?ref=… のとき、審判用ページで開く */
    wanted() {
      const p = new URLSearchParams(location.search);
      return p.has("ref") ? { code: p.get("ref") || "", ev: p.get("e") || "", key: p.get("k") || "" } : null;
    },
    open(w) {
      Object.assign(S, w);
      const st = document.createElement("style");
      st.textContent = CSS;
      document.head.appendChild(st);
      document.title = "審判用 | にこシステム";
      bind();
      startRetry();
      load().then(() => flushQueue());
    },
    /* テスト用: サーバーなしで描く */
    _test(w, data) {
      Object.assign(S, w, { data, step: "input", err: "" });
      const m = matchOf(data),
        n = m ? m.games : data.games === 3 ? 3 : 1;
      S.g = Array.from({ length: n }, (_, i) => (m && m.base[i] ? [m.base[i][0], m.base[i][1]] : [null, null]));
      if (!document.getElementById("rf-css")) {
        const st = document.createElement("style");
        st.id = "rf-css";
        st.textContent = CSS;
        document.head.appendChild(st);
        bind();
      }
      drawNow();
    },
  };
})();
