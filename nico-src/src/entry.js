/* ============================================================
   にこシステム Web申込のページ (entry) — 公開ページだけで使う。ログインなし
   ?entry=<申込コード> で開く。学校名・責任者・連絡先と、種目ごとの選手を入れて送る
   ============================================================ */
(() => {
  "use strict";
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const CSS = `
.en-wrap{max-width:640px;margin:0 auto;padding:20px 14px 60px;display:flex;flex-direction:column;gap:14px}
.en-top{font-weight:800;letter-spacing:.06em;display:flex;justify-content:space-between;gap:8px;align-items:center}
.en-h{font-size:.9rem;color:var(--muted)}
.en-f{display:flex;flex-direction:column;gap:4px;margin-top:10px}
.en-f span{font-weight:650;font-size:.9rem}
.en-f input,.en-f textarea{width:100%;font-size:1rem}
.en-kid{border-top:1px solid var(--line);padding-top:12px;margin-top:12px;display:flex;flex-direction:column;gap:8px}
.en-row{display:grid;grid-template-columns:2em 1fr auto;gap:6px;align-items:start}
.en-ps{display:flex;flex-direction:column;gap:6px;min-width:0}
.en-p{display:grid;grid-template-columns:1fr 1fr;gap:6px;align-items:center}
.en-p>input{grid-column:1/-1}
@media (min-width:560px){.en-p{grid-template-columns:minmax(0,1fr) 5.4em 6.2em}.en-p>input{grid-column:auto}}
.en-ps+.en-ps,.en-p+.en-p{padding-top:6px;border-top:1px dashed var(--line)}
.en-row input{width:100%;font-size:1rem}
.en-p select{width:100%;font-size:.95rem;padding-left:6px;padding-right:4px}
.en-row>.faint{padding-top:.6em}
.en-need{font-size:.85rem;font-weight:650}
.en-err{color:var(--error);font-weight:650;margin:8px 0 0}
.en-sum li{margin:2px 0}
.en-btn{width:100%;height:3.2rem;font-size:1.05rem;margin-top:12px}
`;
  const S = { code: "", data: null, err: "", busy: false, step: "form", f: { school: "", person: "", email: "", note: "" }, rows: {}, info: {}, msg: "" };
  const app = () => document.getElementById("app");
  const LS = () => "nico-entry:" + S.code;
  const keep = () => {
    try {
      localStorage.setItem(LS(), JSON.stringify({ f: S.f, rows: S.rows, info: S.info }));
    } catch (x) {}
  };
  const jaErr = (err) => {
    const m = String((err && err.message) || err || "");
    if (/too many tries/.test(m)) return "まちがいが続いたので、少しのあいだ使えません。10分ほど待ってからやり直してください。";
    if (/too many/.test(m)) return "続けて送られたので、少し待ってからやり直してください。";
    if (/closed/.test(m)) return "申込の受け付けは終わっています。主催者に連絡してください。";
    if (/Failed to fetch|NetworkError|network/i.test(m)) return "つながりませんでした。電波の状態を確かめてください。";
    if (/bad input/.test(m)) return "入力の形が正しくありません。名前は30文字まで、メールアドレスも確かめてください。";
    return "うまくいきませんでした。もう一度ためしてください。";
  };
  async function call(fn, args) {
    try {
      return (await window.Cloud.client.rpc(fn, args)) || { error: { message: "Failed to fetch" } };
    } catch (e) {
      return { error: { message: "Failed to fetch" } };
    }
  }
  const kindOf = (k) => (k.type === "doubles" ? "dbl" : k.type === "team" ? "team" : "one");
  const unit = (k) => (k.type === "doubles" ? "組" : "人");
  const blank = (k) => (kindOf(k) === "dbl" ? ["", ""] : [""]);
  /* 学年とランク(なくてもよい)。1人ずつ [学年, ランク] */
  const GRADES = ["中1", "中2", "中3", "高1", "高2", "高3", "小1", "小2", "小3", "小4", "小5", "小6"];
  const infoOf = (k, i) => {
    const a = (S.info[k.id] = S.info[k.id] || []);
    while (a.length <= i) a.push([]);
    const n = kindOf(k) === "dbl" ? 2 : 1;
    while (a[i].length < n) a[i].push(["", ""]);
    return a[i];
  };
  /* 団体戦の形ごとの、いる人数(兼ねてよい範囲で。にこシステムの団体戦と同じ) */
  const TEAM_MIN = { "1d2s": 3, "1d2sb": 3, "2d3s": 5, "2d1s": 5, "3s2d": 5, "5mix": 4 };
  const TEAM_LABEL = { "1d2s": "1複2単", "1d2sb": "1複2単", "2d3s": "2複3単", "2d1s": "2複1単", "3s2d": "3単2複", "5mix": "5種目" };
  const teamMin = (k) => TEAM_MIN[k.teamFmt] || 3;
  const fmtAt = (s) => {
    const d = new Date(s);
    return isNaN(d) ? "" : `${d.getMonth() + 1}月${d.getDate()}日 ${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
  };
  async function load() {
    S.busy = true;
    draw();
    const { data, error } = await call("entry_get", { p_code: S.code });
    S.busy = false;
    if (error) S.err = jaErr(error);
    else if (!data) S.err = "このURLは使えません。主催者に確かめてください。";
    else {
      S.err = "";
      S.data = data;
      try {
        const sv = JSON.parse(localStorage.getItem(LS()) || "null");
        if (sv) Object.assign(S, { f: Object.assign(S.f, sv.f || {}), rows: sv.rows || {}, info: sv.info || {} });
      } catch (x) {}
      (data.kids || []).forEach((k) => (S.rows[k.id] = S.rows[k.id] && S.rows[k.id].length ? S.rows[k.id] : [blank(k)]));
    }
    draw();
  }
  /* 送るものを作る(空の行は除く)。ダブルスは2人そろった組だけ */
  function body() {
    return (S.data.kids || [])
      .map((k) => {
        const dbl = kindOf(k) === "dbl",
          rows = [],
          info = [];
        (S.rows[k.id] || []).forEach((r0, i) => {
          const r = r0.map((n) => String(n || "").replace(/\u3000/g, " ").replace(/\s+/g, " ").trim());
          if (dbl ? !(r[0] && r[1]) : !r[0]) return;
          rows.push(dbl ? [r[0], r[1]] : [r[0]]);
          info.push(infoOf(k, i).slice(0, dbl ? 2 : 1).map((x) => [String(x[0] || ""), String(x[1] || "")]));
        });
        // 学年・ランク(info)は rows と同じ並び。1つも入っていなければ送らない
        const x = { kid: k.id, rows };
        if (info.some((p) => p.some((q) => q[0] || q[1]))) x.info = info;
        return x;
      })
      .filter((x) => x.rows.length);
  }
  function check() {
    const f = S.f;
    if (!f.school.trim()) return "学校名・チーム名を入れてください。";
    if (!f.person.trim()) return "申込の責任者の名前を入れてください。";
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.trim())) return "連絡先のメールアドレスを確かめてください。";
    const half = (S.data.kids || []).some((k) => kindOf(k) === "dbl" && (S.rows[k.id] || []).some((r) => (r[0] || "").trim() !== "" !== ((r[1] || "").trim() !== "")));
    if (half) return "ダブルスは2人とも入れてください(1人だけの組があります)。";
    if (!body().length) return "選手を1人以上入れてください。";
    // 団体戦は、その形で試合ができる人数がいる(2複1単なら5人)
    const few = body()
      .map((x) => ({ k: S.data.kids.find((y) => y.id === x.kid), n: x.rows.length }))
      .find((x) => x.k && kindOf(x.k) === "team" && x.n < teamMin(x.k));
    if (few) return `${few.k.cat}(${TEAM_LABEL[few.k.teamFmt] || "団体戦"})は、${teamMin(few.k)}人以上入れてください(いまは${few.n}人)。出ないときは、全部空にしてください。`;
    const long = body().some((x) => x.rows.some((r) => r.some((n) => n.length > 30)));
    if (long) return "名前は30文字までにしてください。";
    return "";
  }
  function drawNow() {
    const d = S.data;
    const head = `<div class="en-top"><span>Web申込</span><span class="en-h">にこシステム</span></div>`;
    let body_ = "";
    if (S.busy && !d) body_ = `<section class="card"><p>読み込んでいます…</p></section>`;
    else if (!d) body_ = `<section class="card"><p class="en-err">${esc(S.err)}</p></section>`;
    else {
      const info = `<h1 style="font-size:1.3rem;margin:0">${esc(d.name || "大会")}</h1><p class="en-h" style="margin:4px 0 0">${esc([d.date, d.venue].filter(Boolean).join(" ・ "))}${d.deadline ? ` ・ 締め切り ${fmtAt(d.deadline)}` : ""}</p>`;
      if (!d.open) body_ = `<section class="card">${info}<p class="en-err">申込の受け付けは終わっています。主催者に連絡してください。</p></section>`;
      else if (S.step === "done")
        body_ = `<section class="card">${info}<p style="font-weight:700;font-size:1.1rem">申込を受け付けました。</p><p class="faint">${esc(S.f.school)} ・ ${esc(S.f.person)} さん。直したいときは、直した内容でもう一度送ってください(主催者は新しい方を使います)。</p><button class="btn btn-secondary en-btn" data-e="again">直して送る</button></section>`;
      else if (S.step === "confirm") {
        const b = body();
        const list = b
          .map((x) => {
            const k = d.kids.find((y) => y.id === x.kid);
            const one = (n, p) => esc(n) + (p && (p[0] || p[1]) ? `<span class="faint">(${[p[0], p[1] ? "ランク" + p[1] : ""].filter(Boolean).map(esc).join("・")})</span>` : "");
            return `<li><b>${esc(k.cat)}</b>(${x.rows.length}${unit(k)}): ${x.rows.map((r, i) => r.map((n, j) => one(n, x.info && x.info[i] && x.info[i][j])).join("・")).join("、")}</li>`;
          })
          .join("");
        body_ = `<section class="card">${info}<p style="font-weight:700;margin:12px 0 4px">この内容で送ります</p><p class="faint" style="margin:0">${esc(S.f.school)} ・ ${esc(S.f.person)} ・ ${esc(S.f.email)}</p>${S.f.note ? `<p class="faint" style="margin:4px 0 0">連絡: ${esc(S.f.note)}</p>` : ""}<ul class="en-sum">${list}</ul>${S.err ? `<p class="en-err">${esc(S.err)}</p>` : ""}<button class="btn btn-primary en-btn" data-e="send" ${S.busy ? "disabled" : ""}>${S.busy ? "送っています…" : "送る"}</button><button class="btn btn-secondary en-btn" data-e="back">直す</button></section>`;
      } else {
        const fld = (k, label, type, ph) => `<label class="en-f"><span>${label}</span><input class="input" id="en-${k}" data-f="${k}" type="${type}" value="${esc(S.f[k])}" placeholder="${esc(ph)}" autocomplete="off"></label>`;
        const kids = (d.kids || [])
          .map((k) => {
            const person = (i, j, val, ph, inf) => {
              const ids = `data-k="${esc(k.id)}" data-i="${i}" data-j="${j}"`;
              return `<div class="en-p"><input class="input" id="en-${k.id}-${i}-${j}" ${ids} value="${esc(val)}" placeholder="${ph}" aria-label="${ph}"><select class="select" id="en-${k.id}-${i}-${j}-g" ${ids} data-x="0" aria-label="学年"><option value="">学年</option>${GRADES.map((g) => `<option ${inf[0] === g ? "selected" : ""}>${g}</option>`).join("")}</select><select class="select" id="en-${k.id}-${i}-${j}-l" ${ids} data-x="1" aria-label="ランク(5がいちばん強い)"><option value="">ランク</option>${[5, 4, 3, 2, 1].map((n) => `<option value="${n}" ${inf[1] === String(n) ? "selected" : ""}>ランク${n}</option>`).join("")}</select></div>`;
            };
            const rows = (S.rows[k.id] || [])
              .map((r, i) => {
                const inf = infoOf(k, i);
                return `<div class="en-row"><span class="faint">${i + 1}</span><div class="en-ps">${person(i, 0, r[0], "選手の名前", inf[0])}${kindOf(k) === "dbl" ? person(i, 1, r[1], "ペアの名前", inf[1]) : ""}</div><button class="btn btn-ghost btn-sm" data-e="del" data-k="${esc(k.id)}" data-i="${i}" aria-label="この行を消す">×</button></div>`;
              })
              .join("");
            const need = kindOf(k) === "team" ? `<span class="en-need">${esc(TEAM_LABEL[k.teamFmt] || "団体戦")}なので、${teamMin(k)}人以上入れてください。</span>` : "";
            return `<div class="en-kid"><b>${esc(k.cat)}</b><span class="faint" style="font-size:.85rem">${kindOf(k) === "dbl" ? "1行に1組(2人)。" : kindOf(k) === "team" ? "団体戦のメンバーを1行に1人。" : "1行に1人。"}学年とランク(5がいちばん強い)は、わかれば選んでください。出ない種目は空のままでかまいません。</span>${need}${rows}<button class="btn btn-ghost btn-sm" data-e="add" data-k="${esc(k.id)}" style="align-self:flex-start">＋ ${kindOf(k) === "dbl" ? "組" : "人"}を足す</button></div>`;
          })
          .join("");
        const msg = S.err;
        body_ = `<section class="card">${info}${fld("school", "学校名・チーム名", "text", "例: 青葉台中学校")}${fld("person", "申込の責任者(顧問・監督)", "text", "例: 山田 太郎")}${fld("email", "連絡先のメールアドレス", "email", "例: yamada@example.jp")}<label class="en-f"><span>主催者への連絡(なくてもかまいません)</span><textarea class="input" id="en-note" data-f="note" rows="2" maxlength="500">${esc(S.f.note)}</textarea></label>
          ${kids}${msg ? `<p class="en-err">${esc(msg)}</p>` : ""}<button class="btn btn-primary en-btn" data-e="next">確かめる</button><p class="faint" style="font-size:.8rem">入れた内容はこの端末に残るので、途中でページを閉じてもまた続けられます。</p></section>`;
      }
    }
    app().innerHTML = `<main class="en-wrap">${head}${body_}</main>`;
  }
  function draw() {
    const ae = document.activeElement,
      fid = ae && ae.id;
    drawNow();
    const n = fid && document.getElementById(fid);
    if (n) n.focus({ preventScroll: true });
  }
  async function send() {
    S.busy = true;
    S.err = "";
    draw();
    const { data, error } = await call("entry_submit", { p_code: S.code, p_school: S.f.school.trim(), p_person: S.f.person.trim(), p_email: S.f.email.trim(), p_note: S.f.note.trim(), p_body: body() });
    S.busy = false;
    if (error || !data) S.err = jaErr(error);
    else S.step = "done";
    draw();
  }
  function bind() {
    const root = app();
    root.addEventListener("change", (ev) => {
      const t = ev.target;
      if (t.dataset.x == null || t.dataset.k == null) return;
      const kid = S.data.kids.find((x) => x.id === t.dataset.k);
      if (!kid) return;
      infoOf(kid, +t.dataset.i)[+t.dataset.j][+t.dataset.x] = t.value;
      S.err = "";
      keep();
    });
    root.addEventListener("input", (ev) => {
      const t = ev.target;
      if (t.dataset.x != null) return;
      if (t.dataset.f) S.f[t.dataset.f] = t.value;
      else if (t.dataset.k != null && t.dataset.j != null) S.rows[t.dataset.k][+t.dataset.i][+t.dataset.j] = t.value;
      else return;
      S.err = "";
      keep();
    });
    root.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-e]");
      if (!b || b.disabled) return;
      const k = b.dataset.e;
      if (k === "add") {
        const kid = S.data.kids.find((x) => x.id === b.dataset.k);
        S.rows[kid.id].push(blank(kid));
        infoOf(kid, S.rows[kid.id].length - 1);
        keep();
        draw();
        const n = document.getElementById(`en-${kid.id}-${S.rows[kid.id].length - 1}-0`);
        if (n) n.focus();
        return;
      }
      if (k === "del") {
        const kid = S.data.kids.find((x) => x.id === b.dataset.k);
        S.rows[kid.id].splice(+b.dataset.i, 1);
        (S.info[kid.id] || []).splice(+b.dataset.i, 1);
        if (!S.rows[kid.id].length) S.rows[kid.id].push(blank(kid));
        keep();
      } else if (k === "next") {
        S.err = check();
        if (!S.err) S.step = "confirm";
      } else if (k === "back") S.step = "form";
      else if (k === "again") S.step = "form";
      else if (k === "send") return send();
      draw();
      window.scrollTo(0, 0);
    });
  }
  window.Entry = {
    wanted() {
      const p = new URLSearchParams(location.search);
      return p.has("entry") ? { code: p.get("entry") || "" } : null;
    },
    open(w) {
      Object.assign(S, w);
      const st = document.createElement("style");
      st.textContent = CSS;
      document.head.appendChild(st);
      document.title = "Web申込 | にこシステム";
      bind();
      load();
    },
  };
})();
