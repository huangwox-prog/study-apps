/* ============================================================
   にこシステム Web申込のページ (entry) — 公開ページだけで使う。ログインなし
   ?entry=<申込コード> で開く。学校名・責任者・連絡先と、種目ごとの選手を入れて送る
   ============================================================ */
(() => {
  "use strict";
  const esc = Core.esc;
  /* 見た目はほかのにこシステム(選手の画面 sh-)とそろえる: ロゴ・カード・青いボタン・チップ。色は style.css の変数だけ使う(ダークでも同じ) */
  const CSS = `
.en-wrap{max-width:640px;margin:0 auto;padding:max(16px,env(safe-area-inset-top)) max(14px,env(safe-area-inset-right)) 64px max(14px,env(safe-area-inset-left));display:flex;flex-direction:column;gap:14px}
.en-top{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.en-top .nico-logo{flex:none}
.en-tag{margin-left:auto;font-size:.82rem;padding:5px 12px}
.en-steps{display:flex;gap:6px;margin:0;padding:0;list-style:none}
.en-steps li{flex:1;display:flex;align-items:center;gap:6px;font-size:.8rem;font-weight:650;color:var(--text-tertiary);padding:6px 8px;border-radius:12px;background:var(--surface-soft);min-width:0}
.en-steps li i{font-style:normal;display:inline-grid;place-items:center;width:20px;height:20px;border-radius:50%;background:var(--hairline);font-size:.72rem;flex:none}
.en-steps li.on{color:var(--accent);background:var(--accent-soft)}
.en-steps li.on i{background:var(--accent);color:var(--accent-text)}
.en-steps li.ok i{background:var(--success);color:#fff}
.en-hero{overflow:hidden;padding-top:22px}
.en-hero::before{content:"";position:absolute;left:0;right:0;top:0;height:4px;background:var(--aurora)}
.en-eye{font-size:.78rem;font-weight:700;letter-spacing:.08em;color:var(--accent);margin:0 0 4px}
.en-hero h1{font-size:1.35rem;line-height:1.35;margin:0;letter-spacing:-.01em}
.en-meta{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.en-meta .chip{white-space:normal}
.en-card h2{font-size:1.08rem;margin:0}
.en-card .card-head{margin-bottom:6px;align-items:center}
.en-sub{font-size:.85rem;color:var(--text-tertiary);margin:4px 0 0;line-height:1.55}
.en-f{display:flex;flex-direction:column;gap:5px;margin-top:12px}
.en-f span{font-weight:650;font-size:.9rem}
.en-f em{font-style:normal;font-size:.72rem;font-weight:700;color:var(--error);margin-left:6px}
.en-f input,.en-f textarea{width:100%;font-size:16px;min-height:46px}
.en-f textarea{resize:vertical}
.en-rows{display:flex;flex-direction:column;gap:10px;margin-top:12px}
.en-row{display:grid;grid-template-columns:28px 1fr 36px;gap:8px;align-items:start;padding:10px;border:1px solid var(--border-soft);border-radius:14px;background:var(--surface-soft)}
.en-no{display:inline-grid;place-items:center;width:26px;height:26px;margin-top:10px;border-radius:50%;background:var(--accent-soft);color:var(--accent);font-weight:800;font-size:.8rem}
.en-ps{display:flex;flex-direction:column;gap:8px;min-width:0}
.en-p{display:grid;grid-template-columns:1fr 1fr;gap:6px;align-items:center}
.en-p>input{grid-column:1/-1}
@media (min-width:560px){.en-p{grid-template-columns:minmax(0,1fr) 5.6em 6.6em}.en-p>input{grid-column:auto}}
.en-p+.en-p{padding-top:8px;border-top:1px dashed var(--hairline)}
.en-p input{width:100%;font-size:16px;min-height:44px}
.en-p select{width:100%;font-size:15px;min-height:40px;padding-left:10px;padding-right:6px;color:var(--text)}
.en-del{width:36px;height:36px;margin-top:4px;border-radius:50%;display:grid;place-items:center;color:var(--text-tertiary);font-size:1.1rem}
.en-del:hover{background:var(--error-soft);color:var(--error)}
.en-add{align-self:flex-start;margin-top:10px;border:1px dashed var(--accent);color:var(--accent);background:transparent}
.en-add:hover{background:var(--accent-soft)}
.en-need{display:block;margin-top:8px;font-size:.85rem;font-weight:650;color:var(--warn);background:var(--warn-soft);padding:8px 12px;border-radius:12px}
.en-f .en-err-in{display:block;padding:6px 12px;margin-top:4px;font-size:.88rem}
.en-err{color:var(--error);background:var(--error-soft);font-weight:650;margin:0;padding:10px 14px;border-radius:12px}
.en-who{margin:8px 0 0;padding:10px 12px;border-radius:12px;background:var(--surface-soft);font-size:.92rem;line-height:1.6}
.en-sum{list-style:none;margin:12px 0 0;padding:0;display:flex;flex-direction:column;gap:8px}
.en-sum li{padding:10px 12px;border:1px solid var(--border-soft);border-radius:12px;line-height:1.65}
.en-sum li b{display:flex;justify-content:space-between;gap:8px}
.en-sum li b .chip{font-weight:700}
.en-btn{width:100%;height:3.3rem;font-size:1.05rem}
.en-act{display:flex;flex-direction:column;gap:10px}
.en-note{font-size:.8rem;color:var(--text-tertiary);text-align:center;margin:0}
.en-done{text-align:center}
.en-done .en-ok{width:64px;height:64px;margin:6px auto 10px;border-radius:50%;display:grid;place-items:center;background:var(--success-soft);color:var(--success)}
.en-done h2{font-size:1.25rem}
.en-foot{text-align:center;font-size:.75rem;color:var(--text-tertiary);margin:6px 0 0}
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
  /* 入れ忘れの案内が、どの欄のことか(その欄のすぐ下に案内を出す。下のほうにだけ出ると、欄へ動いたときに見えない。12/31) */
  const errField = (m) => (/^学校名/.test(m) ? "school" : /^申込の責任者/.test(m) ? "person" : /^連絡先/.test(m) ? "email" : "");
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
  const KIND_TXT = { one: "シングルス", dbl: "ダブルス", team: "団体戦" };
  const CHECK = `<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`;
  /* 種目の見出しの右: 種類と、名前が入った人数(入力のたびに、ここだけ書きかえる) */
  const filledOf = (k) => (S.rows[k.id] || []).filter((r) => (kindOf(k) === "dbl" ? String(r[0] || "").trim() && String(r[1] || "").trim() : String(r[0] || "").trim())).length;
  const kidChip = (k) => {
    const n = filledOf(k);
    return `<span class="chip ${n ? "chip-live" : ""}" id="en-c-${esc(k.id)}">${KIND_TXT[kindOf(k)]}${n ? ` ・ ${n}${unit(k)}` : ""}</span>`;
  };
  function drawNow() {
    const d = S.data;
    const logo = window.App && App.LOGO ? App.LOGO(52) : `<b>にこシステム</b>`;
    const head = `<div class="en-top">${logo}<span class="chip chip-live en-tag">Web申込</span></div>`;
    const steps = () => {
      const at = { form: 0, confirm: 1, done: 2 }[S.step] || 0;
      return `<ol class="en-steps" aria-label="申込の流れ">${["入力", "確認", "完了"].map((t, i) => `<li class="${i === at ? "on" : i < at ? "ok" : ""}" ${i === at ? 'aria-current="step"' : ""}><i>${i < at ? "✓" : i + 1}</i>${t}</li>`).join("")}</ol>`;
    };
    const foot = `<p class="en-foot">にこシステム ・ バドミントンの大会・練習試合の運営</p>`;
    let body_ = "";
    if (S.busy && !d) body_ = `<section class="card"><p class="en-sub" style="margin:0">読み込んでいます…</p></section>`;
    else if (!d) body_ = `<section class="card"><p class="en-err">${esc(S.err)}</p></section>`;
    else {
      const meta = [d.date ? `<span class="chip">日程 ${esc(d.date)}</span>` : "", d.venue ? `<span class="chip">会場 ${esc(d.venue)}</span>` : "", d.deadline ? `<span class="chip chip-warn">締め切り ${esc(fmtAt(d.deadline))}</span>` : ""].join("");
      const hero = `<section class="card en-hero"><p class="en-eye">大会の参加申込</p><h1>${esc(d.name || "大会")}</h1>${meta ? `<div class="en-meta">${meta}</div>` : ""}</section>`;
      if (!d.open) body_ = `${hero}<section class="card"><p class="en-err">申込の受け付けは終わっています。主催者に連絡してください。</p></section>`;
      else if (S.step === "done")
        body_ = `${steps()}${hero}<section class="card en-done"><div class="en-ok">${CHECK}</div><h2>申込を受け付けました</h2><p class="en-sub">${esc(S.f.school)} ・ ${esc(S.f.person)} さん<br>直したいときは、直した内容でもう一度送ってください(主催者は新しい方を使います)。</p><div class="en-act" style="margin-top:16px"><button class="btn btn-secondary en-btn" data-e="again">直して送る</button></div></section>`;
      else if (S.step === "confirm") {
        const b = body();
        const list = b
          .map((x) => {
            const k = d.kids.find((y) => y.id === x.kid);
            const one = (n, p) => esc(n) + (p && (p[0] || p[1]) ? `<span class="faint">(${[p[0], p[1] ? "ランク" + p[1] : ""].filter(Boolean).map(esc).join("・")})</span>` : "");
            return `<li><b><span>${esc(k.cat)}</span><span class="chip">${x.rows.length}${unit(k)}</span></b>${x.rows.map((r, i) => r.map((n, j) => one(n, x.info && x.info[i] && x.info[i][j])).join("・")).join("、")}</li>`;
          })
          .join("");
        body_ = `${steps()}${hero}<section class="card en-card"><h2>この内容で送ります</h2><p class="en-sub">まちがいがないか確かめてから「送る」を押してください。</p><div class="en-who"><b>${esc(S.f.school)}</b><br>${esc(S.f.person)} ・ ${esc(S.f.email)}${S.f.note ? `<br><span class="faint">連絡: ${esc(S.f.note)}</span>` : ""}</div><ul class="en-sum">${list}</ul></section>${S.err ? `<p class="en-err">${esc(S.err)}</p>` : ""}<div class="en-act"><button class="btn btn-primary en-btn" data-e="send" ${S.busy ? "disabled" : ""}>${S.busy ? "送っています…" : "送る"}</button><button class="btn btn-secondary en-btn" data-e="back">直す</button></div>`;
      } else {
        const fld = (k, label, type, ph, req) => `<label class="en-f"><span>${label}${req ? "<em>必須</em>" : ""}</span><input class="input" id="en-${esc(k)}" data-f="${esc(k)}" type="${esc(type)}" value="${esc(S.f[k])}" placeholder="${esc(ph)}" autocomplete="off"${type === "email" ? ' inputmode="email"' : ""}>${errField(S.err) === k ? `<b class="en-err en-err-in">${esc(S.err)}</b>` : ""}</label>`;
        const kids = (d.kids || [])
          .map((k) => {
            const person = (i, j, val, ph, inf) => {
              const ids = `data-k="${esc(k.id)}" data-i="${esc(i)}" data-j="${esc(j)}"`;
              return `<div class="en-p"><input class="input" id="en-${esc(k.id)}-${esc(i)}-${esc(j)}" ${ids} value="${esc(val)}" placeholder="${esc(ph)}" aria-label="${esc(ph)}" autocomplete="off"><select class="select" id="en-${esc(k.id)}-${esc(i)}-${esc(j)}-g" ${ids} data-x="0" aria-label="学年"><option value="">学年</option>${GRADES.map((g) => `<option ${inf[0] === g ? "selected" : ""}>${g}</option>`).join("")}</select><select class="select" id="en-${esc(k.id)}-${esc(i)}-${esc(j)}-l" ${ids} data-x="1" aria-label="ランク(5がいちばん強い)"><option value="">ランク</option>${[5, 4, 3, 2, 1].map((n) => `<option value="${esc(n)}" ${inf[1] === String(n) ? "selected" : ""}>ランク${n}</option>`).join("")}</select></div>`;
            };
            const rows = (S.rows[k.id] || [])
              .map((r, i) => {
                const inf = infoOf(k, i);
                return `<div class="en-row"><span class="en-no">${i + 1}</span><div class="en-ps">${person(i, 0, r[0], "選手の名前", inf[0])}${kindOf(k) === "dbl" ? person(i, 1, r[1], "ペアの名前", inf[1]) : ""}</div><button class="btn btn-ghost en-del" data-e="del" data-k="${esc(k.id)}" data-i="${esc(i)}" aria-label="この行を消す">消す</button></div>`;
              })
              .join("");
            const need = kindOf(k) === "team" ? `<span class="en-need">${esc(TEAM_LABEL[k.teamFmt] || "団体戦")}なので、${teamMin(k)}人以上入れてください。</span>` : "";
            return `<section class="card en-card en-kid"><div class="card-head"><h2>${esc(k.cat)}</h2>${kidChip(k)}</div><p class="en-sub">${kindOf(k) === "dbl" ? "1行に1組(2人)。" : kindOf(k) === "team" ? "団体戦のメンバーを1行に1人。" : "1行に1人。"}学年とランク(5がいちばん強い)は、わかれば選んでください。出ない種目は空のままでかまいません。</p>${need}<div class="en-rows">${rows}</div><button class="btn btn-sm en-add" data-e="add" data-k="${esc(k.id)}">＋ ${kindOf(k) === "dbl" ? "組" : "人"}を足す</button></section>`;
          })
          .join("");
        const msg = S.err;
        body_ = `${steps()}${hero}<section class="card en-card"><h2>申し込む学校</h2>${fld("school", "学校名・チーム名", "text", "例: 青葉台中学校", 1)}${fld("person", "申込の責任者(顧問・監督)", "text", "例: 山田 太郎", 1)}${fld("email", "連絡先のメールアドレス", "email", "例: yamada@example.jp", 1)}<label class="en-f"><span>主催者への連絡(なくてもかまいません)</span><textarea class="input" id="en-note" data-f="note" rows="2" maxlength="500">${esc(S.f.note)}</textarea></label></section>
          ${kids}${msg && !errField(msg) ? `<p class="en-err">${esc(msg)}</p>` : ""}<div class="en-act"><button class="btn btn-primary en-btn" data-e="next">内容を確かめる</button><p class="en-note">入れた内容はこの端末に残るので、途中でページを閉じてもまた続けられます。</p></div>`;
      }
    }
    app().innerHTML = `<main class="en-wrap">${head}${body_}${foot}</main>`;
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
      else if (t.dataset.k != null && t.dataset.j != null) {
        S.rows[t.dataset.k][+t.dataset.i][+t.dataset.j] = t.value;
        const kid = S.data.kids.find((x) => x.id === t.dataset.k),
          c = kid && document.getElementById("en-c-" + kid.id);
        if (c) c.outerHTML = kidChip(kid);
      } else return;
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
        else {
          // 入れ忘れがあるとき: 前は画面のいちばん上へ戻ってしまい、下に出た案内が見えず「押しても何も起きない」ように見えた(12/24)。
          // 足りない欄(なければ案内の文)のところへ動かして、欄にカーソルを置く
          draw();
          const id = errField(S.err) && "en-" + errField(S.err);
          const el = (id && document.getElementById(id)) || document.querySelector(".en-err");
          if (el) {
            if (el.scrollIntoView) el.scrollIntoView({ block: "center" });
            if (id && el.focus) el.focus({ preventScroll: true });
          }
          return;
        }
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
