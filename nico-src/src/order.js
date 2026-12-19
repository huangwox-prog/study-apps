/* ============================================================
   にこシステム 監督用ページ (order) — 団体戦のオーダーを封筒方式で出す。公開ページだけで使う。ログインなし
   ?order=<監督用コード> で開く。自分のチームの対戦ごとに、試合(複1・単1…)の選手を選んで出す。
   相手のオーダーは、両方のチームが出すまで見えない(サーバーが両方そろったときだけ返す)
   ============================================================ */
(() => {
  "use strict";
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const CSS = `
.od-wrap{max-width:620px;margin:0 auto;padding:20px 14px 60px;display:flex;flex-direction:column;gap:14px}
.od-top{font-weight:800;letter-spacing:.06em;display:flex;justify-content:space-between;gap:8px;align-items:center}
.od-h{font-size:.9rem;color:var(--muted)}
.od-sub{display:grid;grid-template-columns:7.5em 1fr;gap:6px 8px;align-items:center;margin-top:8px}
.od-sub .od-ps{display:flex;gap:6px;flex-wrap:wrap}
.od-sub select{flex:1 1 9em;min-width:0;font-size:1rem}
.od-err{color:var(--error);font-weight:650;margin:8px 0 0}
.od-warn{color:var(--error);font-size:.9rem;margin:6px 0 0}
.od-tbl{width:100%;border-collapse:collapse;margin-top:8px}
.od-tbl td,.od-tbl th{border-top:1px solid var(--line);padding:6px 4px;text-align:left;font-size:.95rem}
.od-btn{width:100%;height:3.2rem;font-size:1.05rem;margin-top:12px}
`;
  const S = { code: "", data: null, err: "", busy: false, pick: {}, open: "", msg: {} };
  const app = () => document.getElementById("app");
  const jaErr = (err) => {
    const m = String((err && err.message) || err || "");
    if (/too many tries/.test(m)) return "まちがいが続いたので、少しのあいだ使えません。10分ほど待ってからやり直してください。";
    if (/locked/.test(m)) return "この対戦は、もう両方のオーダーがそろったか、試合が始まっています。直すときは本部へ。";
    if (/bad lineup/.test(m)) return "オーダーの形が正しくありません。全部の試合に選手を選んでください。";
    if (/match not found/.test(m)) return "この対戦は本部で組み直されました。本部に知らせてください。";
    if (/Failed to fetch|NetworkError|network/i.test(m)) return "つながりませんでした。電波の状態を確かめてください。";
    return "うまくいきませんでした。もう一度ためしてください。";
  };
  async function call(fn, args) {
    try {
      return (await window.Cloud.client.rpc(fn, args)) || { error: { message: "Failed to fetch" } };
    } catch (e) {
      return { error: { message: "Failed to fetch" } };
    }
  }
  const evOf = (d) => Core.migrate(Object.assign({ v: Core.SCHEMA }, JSON.parse(JSON.stringify(d)), { teamOrd: 2 }));
  /* 自分のチームの対戦(リーグ: 同じリーグの相手全部 / トーナメント: 相手が決まっている試合) */
  function tiesOf(d) {
    const e = evOf(d),
      me = d.team,
      em = Core.entryMap(e);
    const out = [];
    if (e.mode === "league") {
      (e.leagues || []).forEach((l, li) => {
        if (!l.ids.includes(me)) return;
        l.ids.filter((x) => x !== me).forEach((op) => out.push({ op, label: `${Core.letter(li)}リーグ`, o: Core.outcome(e, me, op) }));
      });
    } else if (e.bracket) {
      Core.bracketMatches(Core.bracketState(e)).forEach((n) => {
        if (n.a !== me && n.b !== me) return;
        const op = n.a === me ? n.b : n.a;
        if (!op || op === "?") return;
        out.push({ op, label: n.label, num: n.num, o: n.o || {} });
      });
    }
    return { e, em, me, list: out.map((x) => Object.assign(x, { key: Core.keyOf(me, x.op), team: em[me], opp: em[x.op] })).filter((x) => x.opp) };
  }
  async function load() {
    S.busy = true;
    draw();
    const { data, error } = await call("order_get", { p_code: S.code });
    S.busy = false;
    if (error) S.err = jaErr(error);
    else if (!data) S.err = "このコードは使えません。本部に確かめてください。";
    else {
      S.err = "";
      S.data = data;
    }
    draw();
  }
  const subsOf = (e) => Core.teamOrder(e).map((k) => ({ k, label: Core.subName(k, Core.teamOrder(e), e.teamFmt), n: k[0] === "D" ? 2 : 1 }));
  function pickOf(key, subs) {
    if (!S.pick[key]) {
      const mine = (S.data.mine || {})[key];
      S.pick[key] = subs.map((s, i) => (mine && mine[i] ? mine[i].slice() : Array(s.n).fill("")));
    }
    return S.pick[key];
  }
  function warns(t, e, subs, pk) {
    const out = [];
    if (window.App && App.teamLineupWarnings) {
      const ss = subs.map((s, i) => ({ k: s.k, label: s.label, pa: pk[i].filter(Boolean), pb: [] }));
      App.teamLineupWarnings(e, ss, t.em || Core.entryMap(e), t.me, t.op).forEach((w) => out.push(w.replace(/^[^:]+: /, "")));
    }
    return out;
  }
  function drawNow() {
    const d = S.data;
    const head = `<div class="od-top"><span>監督用 · オーダーを出す</span><span class="od-h">にこシステム</span></div>`;
    let body = "";
    if (S.busy && !d) body = `<section class="card"><p>読み込んでいます…</p></section>`;
    else if (!d) body = `<section class="card"><p class="od-err">${esc(S.err)}</p></section>`;
    else {
      const T = tiesOf(d),
        e = T.e,
        subs = subsOf(e);
      const team = T.em[T.me];
      const info = `<div class="od-h">${esc(d.taikai || "")} ・ ${esc(d.cat || d.name || "")}</div><h1 style="font-size:1.3rem;margin:4px 0 0">${esc(team ? team.name : d.team.slice(2))}</h1><p class="faint" style="margin:4px 0 0">${esc((Core.TEAM_FMT[e.teamFmt] || {}).label || "")}(${esc((Core.TEAM_FMT[e.teamFmt] || {}).flow || "")})。出したオーダーは、相手が出すまで直せます。相手のオーダーは、両方そろうまで見えません。</p>`;
      const started = new Set(d.started || []);
      const rows = T.list
        .map((t) => {
          const mine = (d.mine || {})[t.key],
            theirs = (d.theirs || {})[t.key];
          const title = `<div class="row" style="justify-content:space-between"><b>対 ${esc(t.opp.name)}</b><span class="faint">${esc([t.label, typeof t.num === "number" ? `第${t.num}試合` : ""].filter(Boolean).join(" ・ "))}</span></div>`;
          if (t.o && t.o.winner) return `<section class="card">${title}<p class="faint" style="margin:6px 0 0">終わりました(${t.o.winner === T.me ? "勝ち" : "負け"})。</p></section>`;
          if (mine && theirs) {
            const tb = subs.map((s, i) => `<tr><th>${esc(s.label)}</th><td>${esc((mine[i] || []).join("・"))}</td><td>${esc((theirs[i] || []).join("・"))}</td></tr>`).join("");
            return `<section class="card">${title}<p style="font-weight:700;margin:6px 0 0">両方のオーダーがそろいました</p><table class="od-tbl"><thead><tr><th></th><th>${esc(team.name)}</th><th>${esc(t.opp.name)}</th></tr></thead><tbody>${tb}</tbody></table></section>`;
          }
          if (started.has(t.key)) return `<section class="card">${title}<p class="faint" style="margin:6px 0 0">試合が始まっています。オーダーは本部へ。</p></section>`;
          if (S.open !== t.key)
            return `<section class="card">${title}<p style="margin:6px 0 0">${mine ? `<b>出しました</b><span class="faint">(相手はまだ)</span>` : `<span class="faint">まだ出していません</span>`}</p><button class="btn ${mine ? "btn-secondary" : "btn-primary"} od-btn" data-o="open" data-key="${esc(t.key)}">${mine ? "オーダーを直す" : "オーダーを出す"}</button></section>`;
          const pk = pickOf(t.key, subs);
          const mem = (team && team.members) || [];
          const sel = (i, j) => `<select class="select" data-o="pick" data-key="${esc(t.key)}" data-i="${i}" data-j="${j}" aria-label="${esc(subs[i].label)}の選手"><option value="">(選手)</option>${mem.map((m) => `<option ${pk[i][j] === m ? "selected" : ""}>${esc(m)}</option>`).join("")}</select>`;
          const form = subs.map((s, i) => `<div class="od-sub"><b>${esc(s.label)}</b><div class="od-ps">${Array.from({ length: s.n }, (_, j) => sel(i, j)).join("")}</div></div>`).join("");
          const w = warns(t, e, subs, pk),
            full = pk.every((x) => x.every(Boolean));
          return `<section class="card">${title}${form}${w.length ? `<p class="od-warn">${w.map(esc).join("<br>")}</p>` : ""}${S.msg[t.key] ? `<p class="od-err">${esc(S.msg[t.key])}</p>` : ""}<button class="btn btn-primary od-btn" data-o="send" data-key="${esc(t.key)}" ${full && !S.busy ? "" : "disabled"}>${S.busy ? "出しています…" : full ? "このオーダーで出す" : "全部の試合に選手を選んでください"}</button><button class="btn btn-ghost od-btn" data-o="close">やめる</button></section>`;
        })
        .join("");
      body = `<section class="card">${info}<button class="btn btn-ghost btn-sm" data-o="reload" style="margin-top:8px">新しくする(相手が出したか見る)</button></section>${rows || `<section class="card"><p class="faint">まだ対戦が決まっていません。組み合わせができてから開き直してください。</p></section>`}`;
    }
    app().innerHTML = `<main class="od-wrap">${head}${body}</main>`;
  }
  const draw = () => drawNow();
  async function send(key) {
    const T = tiesOf(S.data),
      subs = subsOf(T.e),
      pk = pickOf(key, subs);
    S.busy = true;
    S.msg[key] = "";
    draw();
    const { data, error } = await call("order_submit", { p_code: S.code, p_key: key, p_lineup: pk });
    S.busy = false;
    if (error || !data) {
      S.msg[key] = jaErr(error);
      if (/locked/.test((error && error.message) || "")) {
        S.open = "";
        await load();
      }
    } else {
      S.data = data;
      S.open = "";
      delete S.pick[key];
    }
    draw();
  }
  function bind() {
    const root = app();
    root.addEventListener("change", (ev) => {
      const t = ev.target;
      if (t.dataset.o !== "pick") return;
      const T = tiesOf(S.data),
        pk = pickOf(t.dataset.key, subsOf(T.e));
      pk[+t.dataset.i][+t.dataset.j] = t.value;
      S.msg[t.dataset.key] = "";
      draw();
    });
    root.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-o]");
      if (!b || b.disabled || b.tagName === "SELECT") return;
      const k = b.dataset.o;
      if (k === "open") S.open = b.dataset.key;
      else if (k === "close") S.open = "";
      else if (k === "send") return send(b.dataset.key);
      else if (k === "reload") return load();
      draw();
    });
    // 開いたままの画面でも、相手が出したら分かるように(1分ごと。入力中は読み直さない)
    setInterval(() => {
      if (!S.open && !S.busy && S.data && document.visibilityState === "visible") load();
    }, 60000);
  }
  window.Order = {
    wanted() {
      const p = new URLSearchParams(location.search);
      return p.has("order") ? { code: p.get("order") || "" } : null;
    },
    open(w) {
      Object.assign(S, w);
      const st = document.createElement("style");
      st.textContent = CSS;
      document.head.appendChild(st);
      document.title = "監督用 | にこシステム";
      bind();
      load();
    },
  };
})();
