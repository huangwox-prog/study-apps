/* ============================================================
   にこシステム 画面 (app-roster) — 部員名簿(自分の学校の選手の台帳)
   - 1人ずつ:名前・学校・学年・ランク・顔写真・メモ
   - 出場履歴と成績:作った練習試合などから、名簿の人(rid でつながる)を集める
   - スポーツテスト:項目は顧問・コーチが決める(名前・単位・大きいほど良いか)。測定日ごとに記録
   - 練習試合の「選手」の画面から、名簿の人をまとめて入れられる
   保存は events とは別の入れ物(roster コレクション、1件 = main)
   ============================================================ */
(() => {
  "use strict";
  const { clamp, uid, today } = Core;
  const { esc, $ } = App;
  const ui = App.ui,
    A = App.A,
    Ch = App.Ch,
    F = App.F;
  const toast = (m) => App.toast(m),
    render = () => App.render();
  const gradeTxt = (g) => Core.gradeLabel(g);
  const isGuest = () => !!(App.isGuest && App.isGuest());

  /* ============ 保存 ============ */
  const blank = () => ({ id: "main", v: 1, school: "", players: [], testItems: [], tests: [], updatedAt: 0 });
  function norm(r) {
    const x = Object.assign(blank(), r || {});
    x.players = (Array.isArray(x.players) ? x.players : [])
      .filter((p) => p && p.id)
      .map((p) => ({
        id: String(p.id),
        name: String(p.name || ""),
        school: String(p.school || ""),
        ...(p.kana ? { kana: String(p.kana).slice(0, 40) } : {}),
        grade: Core.gradeFix(p.grade),
        ...(p.gender === "m" || p.gender === "f" ? { gender: p.gender } : {}),
        level: clamp(parseInt(p.level, 10) || 3, 1, 5),
        photo: typeof p.photo === "string" && p.photo.startsWith("data:image/") ? p.photo : "",
        note: String(p.note || ""),
        tag: String(p.tag || "").slice(0, 40), // ひとことメモ(部員の一覧に出る。メールの件名のようなもの)
        active: p.active !== false,
        createdAt: p.createdAt || Date.now(),
      }));
    x.testItems = (Array.isArray(x.testItems) ? x.testItems : [])
      .filter((t) => t && t.id)
      .map((t) => ({
        id: String(t.id),
        name: String(t.name || ""),
        unit: String(t.unit || ""),
        better: t.better === "low" ? "low" : "high",
      }));
    x.tests = (Array.isArray(x.tests) ? x.tests : [])
      .filter((t) => t && t.id)
      .map((t) => ({
        id: String(t.id),
        date: String(t.date || ""),
        values: t.values && typeof t.values === "object" ? t.values : {},
      }))
      .sort((a, b) => a.date.localeCompare(b.date));
    return x;
  }
  let roster = blank(),
    loaded = false,
    saveTimer = null;
  const Roster = (App.Roster = {
    get: () => roster,
    lsKey() {
      return (App.Store.lsKey || "arca-league-v1") + "#roster";
    },
    async load() {
      const S = App.Store;
      try {
        roster = norm(JSON.parse(localStorage.getItem(this.lsKey()) || "null"));
      } catch (e) {
        roster = blank();
      }
      if (S.db) {
        try {
          const d = await S.db.collection("roster").doc("main").get();
          if (d.exists) {
            const r = norm(d.data());
            if ((r.updatedAt || 0) >= (roster.updatedAt || 0)) roster = r;
          }
        } catch (e) {
          /* 表がまだ無いときなど:この端末の控えで続ける */
        }
      }
      loaded = true;
    },
    save() {
      roster.updatedAt = Date.now();
      try {
        localStorage.setItem(this.lsKey(), JSON.stringify(roster));
      } catch (e) {
        toast("この端末の保存がいっぱいです。写真を減らしてください");
      }
      const S = App.Store;
      if (!S.db) return;
      clearTimeout(saveTimer);
      saveTimer = setTimeout(async () => {
        try {
          await S.db
            .collection("roster")
            .doc("main")
            .set(JSON.parse(JSON.stringify(roster)));
        } catch (e) {
          toast("マイ選手をオンラインに保存できませんでした。この端末には残っています");
        }
      }, 700);
    },
  });
  const rp = (id) => roster.players.find((p) => p.id === id);
  const activePlayers = () =>
    roster.players
      .filter((p) => p.active)
      .sort((a, b) => Core.gradeOrd(b.grade) - Core.gradeOrd(a.grade) || b.level - a.level || a.name.localeCompare(b.name, "ja"));

  /* ============ 出場履歴・成績(作ったものから集める) ============
     12/30 しだの頼み: 練習試合だけでなく、リーグ戦・トーナメント・大会運営の種目の試合もまとめて数える。
     - その試合の中の「この人」: マイ選手から入れた人(rid)。rid の人がいない試合では、rid のない人で名前と学校が同じ人
     - 1試合ずつ { dbl, won }。won は勝敗がついた試合だけ true/false(練習試合は今の成績の表と同じ数え方 pOutcome && pFull)。
       リーグ戦・トーナメントは試合をせずに決まった棄権の勝ち負けは勝率に入れない(途中棄権は入れる)
     - 団体戦は1人ずつの勝ち負けがないので、出場だけ数える
     - 大会運営の種目は、1つの大会で1行にまとめる */
  const MODE = { practice: "練習試合", league: "リーグ戦", tournament: "トーナメント" };
  const nk = (s) => String(s || "").replace(/\s+/g, "");
  function idsIn(e, rp) {
    const ps = e.players || [],
      by = ps.filter((x) => x.rid === rp.id);
    if (by.length) return new Set(by.map((x) => x.id));
    const n = nk(rp.name),
      sc = nk(rp.school);
    return new Set(ps.filter((x) => !x.rid && n && nk(x.name) === n && nk(x.school) === sc).map((x) => x.id));
  }
  function gamesIn(e, pids) {
    const out = [];
    if (e.mode === "practice") {
      ((e.practice && e.practice.rounds) || []).forEach((r) =>
        r.matches.forEach((m) => {
          const side = m.a.some((id) => pids.has(id)) ? "a" : m.b.some((id) => pids.has(id)) ? "b" : null;
          if (!side) return;
          const o = Core.pOutcome(e, m);
          out.push({ dbl: m[side].filter(Boolean).length === 2, won: o.winner && Core.pFull(m) ? o.winner === side : null });
        })
      );
      return out;
    }
    if (e.type === "team" || (e.mode !== "league" && e.mode !== "tournament")) return out;
    const em = Core.entryMap(e),
      mine = new Set(Object.values(em).filter((x) => (x.ids || []).some((i) => pids.has(i))).map((x) => x.id));
    if (!mine.size) return out;
    const push = (a, b, o) => {
      const me = mine.has(a) ? a : b,
        played = o && o.winner && !(o.wo && !o.ret);
      out.push({ dbl: (em[me] || {}).kind === "pair", won: played ? o.winner === me : null });
    };
    if (e.mode === "tournament" && e.bracket)
      Core.bracketMatches(Core.bracketState(e)).forEach((n) => {
        if (mine.has(n.a) || mine.has(n.b)) push(n.a, n.b, n.o);
      });
    else if (e.mode === "league")
      (e.leagues || []).forEach((l) =>
        Core.roundRobin(l.ids).forEach((r) =>
          r.pairs.forEach(([a, b]) => {
            if (mine.has(a) || mine.has(b)) push(a, b, Core.outcome(e, a, b));
          })
        )
      );
    return out;
  }
  const rateOf = (w, l) => (w + l ? Math.round((w / (w + l)) * 100) : null);
  /* 試合の並び(1試合ずつ)を、全部・シングルス・ダブルスの数に */
  function sumOf(gs, kind) {
    const g = kind === "s" ? gs.filter((x) => !x.dbl) : kind === "d" ? gs.filter((x) => x.dbl) : gs,
      w = g.filter((x) => x.won === true).length,
      l = g.filter((x) => x.won === false).length;
    return { games: g.length, w, l, rate: rateOf(w, l) };
  }
  function historyOf(rid) {
    const rp0 = rp(rid);
    if (!rp0) return [];
    const rows = [],
      tk = {};
    Object.values(App.events()).forEach((e) => {
      if (!e || e.tkShell) return;
      const pids = idsIn(e, rp0);
      if (!pids.size) return;
      const gs = gamesIn(e, pids);
      if (e.taikai && e.taikai.id) {
        const t = tk[e.taikai.id];
        if (t) {
          t.gs.push(...gs);
          t.cats.push(e.cat || e.name);
          return;
        }
        rows.push((tk[e.taikai.id] = { e, name: e.taikai.name || e.name, date: e.date || "", kind: "大会運営", cats: [e.cat || e.name], gs }));
        return;
      }
      rows.push({ e, name: e.name, date: e.date || "", kind: (e.type === "team" ? "団体戦 · " : "") + (MODE[e.mode] || ""), cats: [], gs });
    });
    return rows
      .map((x) => Object.assign(x, sumOf(x.gs)))
      .sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.e.updatedAt || 0) - (a.e.updatedAt || 0));
  }
  function totalOf(rid) {
    const h = historyOf(rid),
      all = h.flatMap((x) => x.gs);
    return Object.assign({ h, events: h.length, all }, sumOf(all));
  }
  /* 大会ごとの勝率の移り変わり(古い順)。試合のない回は入れない。多いときは最近の8回 */
  const TREND_MAX = 8;
  function trendPts(h, kind) {
    return h
      .slice()
      .reverse()
      .map((x) => ({ x, s: sumOf(x.gs, kind) }))
      .filter((q) => q.s.games)
      .map(({ x, s }) => ({ d: 0, lab: /^\d{4}-\d\d-\d\d/.test(x.date) ? `${+x.date.slice(5, 7)}/${+x.date.slice(8, 10)}` : "—", tip: `${x.date ? x.date + " " : ""}${x.name}`, w: s.w, l: s.l, rate: s.rate }));
  }
  function trendBoxHTML(p, t) {
    if (!App.trendSVG) return "";
    const hasS = t.all.some((x) => !x.dbl),
      hasD = t.all.some((x) => x.dbl),
      kind = hasS && hasD ? ui.rsKind || "" : "";
    const all = trendPts(t.h, kind),
      pts = all.slice(-TREND_MAX),
      s = sumOf(t.all, kind);
    const seg =
      hasS && hasD
        ? `<div class="tabs seg rs-kindseg" role="tablist" aria-label="試合の種類">${[
            ["", "全部"],
            ["s", "シングルス"],
            ["d", "ダブルス"],
          ]
            .map(([k, l]) => `<button class="${kind === k ? "on" : ""}" data-action="rs-kind" data-k="${esc(k)}">${l}</button>`)
            .join("")}</div>`
        : "";
    const split =
      hasS && hasD && !kind
        ? `<p class="rs-split faint">シングルス ${sumOf(t.all, "s").games}試合 ${sumOf(t.all, "s").w}勝${sumOf(t.all, "s").l}敗 · ダブルス ${sumOf(t.all, "d").games}試合 ${sumOf(t.all, "d").w}勝${sumOf(t.all, "d").l}敗</p>`
        : "";
    const body = !pts.some((q) => q.rate != null)
      ? `<p class="faint" style="margin:0">勝敗のついた試合が入ると、練習試合・大会ごとの勝率がグラフで出ます。</p>`
      : pts.length < 2
        ? `<p class="faint" style="margin:0">2回目の練習試合・大会に出ると、勝率の移り変わりがグラフで出ます。</p>`
        : `<div class="tr-item rs-trend"><div class="tr-head"><b>1回ごとの勝率</b>${all.length > pts.length ? `<span class="faint rs-recent">最近の${pts.length}回</span>` : ""}${App.trendDelta(pts)}</div>${pts.length > 5 ? `<div class="rs-trend-scroll">${App.trendSVG(pts, true, 52 * pts.length)}</div>` : App.trendSVG(pts, true, 300)}</div>`;
    return `<div class="rs-season stack"><div class="rs-season-h"><h3 style="margin:0">勝率の移り変わり</h3>${seg}</div>
      ${kind ? `<p class="rs-split faint">${kind === "s" ? "シングルス" : "ダブルス"} ${s.games}試合 ${s.w}勝${s.l}敗${s.rate != null ? `(${s.rate}%)` : ""}</p>` : split}${body}</div>`;
  }

  /* ============ 写真(小さくしてから保存する) ============ */
  function shrinkPhoto(file) {
    return new Promise((resolve, reject) => {
      const img = new Image(),
        url = URL.createObjectURL(file);
      img.onload = () => {
        const S = 200,
          c = document.createElement("canvas");
        c.width = c.height = S;
        const s = Math.min(img.width, img.height),
          sx = (img.width - s) / 2,
          sy = (img.height - s) / 2;
        c.getContext("2d").drawImage(img, sx, sy, s, s, 0, 0, S, S);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL("image/jpeg", 0.78));
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("img"));
      };
      img.src = url;
    });
  }
  const avatar = (p, size = 56) =>
    p.photo
      ? `<img class="rs-ava" src="${esc(p.photo)}" width="${esc(size)}" height="${esc(size)}" alt="" style="width:${esc(size)}px;height:${esc(size)}px">`
      : `<span class="rs-ava rs-ava-none" style="width:${esc(size)}px;height:${esc(size)}px;font-size:${esc(Math.round(size * 0.42))}px" aria-hidden="true">${esc((p.name || "?").trim().charAt(0))}</span>`;

  /* ============ はじめの画面の入口 ============ */
  App.rosterHomeCard = () => {
    if (isGuest())
      return `<section class="card rs-home"><h3 style="margin:0">マイ選手</h3><p class="faint" style="margin:4px 0 0">ログインすると使えます。</p></section>`;
    const n = activePlayers().length;
    return `<button class="card rs-home rs-home-btn" data-action="roster-open"><span class="rs-home-ico" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><circle cx="17" cy="9" r="2.6"/><path d="M17.5 14.6c2.3.3 3.7 2 4 4.4"/></svg></span><span><b>マイ選手</b>${n ? `<span class="faint">${n}人</span>` : ""}</span><span class="rs-home-go">›</span></button>`;
  };

  /* ============ 名簿の画面 ============ */
  function rosterHTML() {
    if (isGuest())
      return `<section class="card stack"><h2>マイ選手</h2><p class="muted">マイ選手は、ログインすると使えます。</p><div class="row"><button class="btn btn-primary" data-action="go-login">ログイン・新規登録</button></div></section>`;
    if (!loaded) return `<div class="loading">マイ選手を読み込み中…</div>`;
    const tab = ui.rsTab || "players";
    return `<div class="rs-top"><button class="back-btn" data-action="home"><span>‹</span>はじめの画面</button><h2 class="rs-title">マイ選手</h2></div>
    <div class="tabs seg" role="tablist" style="align-self:flex-start;margin-bottom:14px"><button class="${tab === "players" ? "on" : ""}" data-action="rs-tab" data-k="players">部員</button><button class="${tab === "tests" ? "on" : ""}" data-action="rs-tab" data-k="tests">スポーツテスト</button></div>
    ${tab === "tests" ? testsHTML() : playersListHTML()}${ui.rsPlayer && rp(ui.rsPlayer) ? playerCardHTML(rp(ui.rsPlayer)) : ""}`;
  }
  /* ===== Excelなどから貼り付けて、まとめて登録 ===== */
  const ROLE_TXT = { name: "名前", kana: "ふりがな", school: "学校・チーム", grade: "学年", gender: "男女", level: "ランク", rank: "部内順位" };
  function pasteRows() {
    const t = ui.rsPaste || "",
      T = App.impTools;
    if (!t.trim() || !T) return { rows: [], cols: [] };
    const a = T.analyze(t);
    if (!a) return { rows: [], cols: [] };
    if (a.free)
      return {
        cols: ["name"],
        rows: t
          .split(/\r?\n/)
          .map((x) => x.trim())
          .filter(Boolean)
          .map((name) => ({ name, kana: "", school: roster.school || "", grade: 0, gender: "", level: 3 })),
      };
    const body = a.header ? a.rows.slice(1) : a.rows,
      ci = (k) => a.roles.indexOf(k),
      cell = (r, k) => (ci(k) >= 0 ? String(r[ci(k)] || "").trim() : "");
    const n = body.length;
    return {
      cols: a.roles.filter((x) => x && x !== "skip" && x !== "name2" && x !== "mei"),
      rows: body
        .map((r) => {
          const school = cell(r, "school") || roster.school || "";
          let level = 3;
          const lv = parseInt(T.toHalf(cell(r, "level")), 10),
            rk = parseInt(T.toHalf(cell(r, "rank")), 10);
          if (lv >= 1 && lv <= 5) level = lv;
          else if (rk) level = Math.max(1, Math.min(5, 5 - Math.floor(((rk - 1) * 5) / Math.max(n, 1))));
          return { name: [cell(r, "name"), cell(r, "mei")].filter(Boolean).join(" "), kana: cell(r, "kana").slice(0, 40), school, grade: Core.gradeParse(cell(r, "grade"), school), gender: Core.genderParse(cell(r, "gender")), level };
        })
        .filter((x) => x.name),
    };
  }
  function pasteHTML() {
    if (!ui.rsPasteOpen) return `<button class="btn btn-secondary" data-action="rs-paste-open" style="align-self:flex-start">Excelから貼り付けて、まとめて登録</button>`;
    return `<div class="rs-paste stack"><p class="faint" style="margin:0">Excelの名簿を、見出しの行ごとコピーして貼り付けてください。名前・ふりがな・学校・学年・男女・ランクの列を見分けます。名前だけを1行に1人でも入ります。学校の列がなければ「${esc(roster.school || "学校・チーム")}」になります。</p>
      <textarea class="input" id="rs-paste" data-input="rs-paste" rows="6" placeholder="名前	ふりがな	学年	男女
山田 太郎	やまだ たろう	高2	男
鈴木 花子	すずき はなこ	高1	女">${esc(ui.rsPaste || "")}</textarea>
      <div id="rs-paste-prev" class="stack">${pastePrevHTML()}</div></div>`;
  }
  function pastePrevHTML() {
    const P = pasteRows(),
      have = new Set(roster.players.map((p) => p.name.replace(/\s/g, "") + "|" + p.school)),
      fresh = P.rows.filter((x) => !have.has(x.name.replace(/\s/g, "") + "|" + x.school)),
      dup = P.rows.length - fresh.length;
    return `${P.rows.length ? `<p style="margin:0"><b>${P.rows.length}人</b>を読み取りました(${P.cols.map((k) => ROLE_TXT[k] || k).join("・")})${dup ? `。そのうち${dup}人はもう登録されているので、とばします` : ""}。</p>
      <div class="table-wrap"><table class="imp-table"><thead><tr><th>名前</th><th>ふりがな</th><th>学校・チーム</th><th>学年</th><th>男女</th><th>ランク</th></tr></thead><tbody>${fresh
        .slice(0, 8)
        .map((x) => `<tr><td>${esc(x.name)}</td><td>${esc(x.kana)}</td><td>${esc(x.school) || '<span class="imp-warn">なし</span>'}</td><td>${Core.gradeLabel(x.grade)}</td><td>${Core.genderLabel(x.gender)}</td><td>${x.level}</td></tr>`)
        .join("")}</tbody></table></div>${fresh.length > 8 ? `<p class="faint" style="margin:0">ほか ${fresh.length - 8}人</p>` : ""}` : ""}
      <div class="row"><button class="btn btn-primary" data-action="rs-paste-go" ${fresh.length ? "" : "disabled"}>${fresh.length ? `${fresh.length}人をまとめて登録` : "まとめて登録"}</button><button class="btn btn-ghost" data-action="rs-paste-close">やめる</button></div>`;
  }
  function playersListHTML() {
    const list = activePlayers(),
      old = roster.players.filter((p) => !p.active);
    const q = (ui.rsQ || "").trim();
    // 空白はなくてもよい。ふりがなでも探せる(12/31)
    const nz = (s) => String(s || "").replace(/\s/g, "");
    const shown = q ? list.filter((p) => [p.name, p.kana, p.school, p.tag].some((s) => nz(s).includes(nz(q)))) : list;
    // スマホ: 部員がいるときは、登録の欄を閉じておく(一覧が下に押しやられないように。12/31)。広い画面は今までどおり開いたまま
    const shut = list.length > 0 && !ui.rsAddOpen;
    return `<section class="card stack rs-add ${shut ? "is-shut" : ""}"><div class="card-head" style="margin:0"><div><h2>部員を登録する</h2></div></div>
    ${shut ? `<button class="btn btn-primary rs-add-open" data-action="rs-add-open">＋ 部員を登録する</button>` : ""}<form class="add-form" data-form="rs-add"><label class="field"><span>名前 <em class="req">必須</em></span><input class="input" name="name" id="rs-name" maxlength="30" autocomplete="off" required></label><label class="field"><span>ふりがな</span><input class="input" name="kana" maxlength="40" autocomplete="off" placeholder="例:やまだ"></label>
      <label class="field"><span>学校・チーム <em class="req">必須</em></span><input class="input" name="school" maxlength="30" autocomplete="off" required value="${esc(roster.school)}"></label>
      <label class="field"><span>学年 ${App.gradeOrderBtn()}</span><select class="select" name="grade">${App.gradeOpts(ui.rsGrade || 0)}</select></label>
      <label class="field"><span>男女</span><select class="select" name="gender"><option value="">—</option><option value="m" ${(ui.rsGender || "") === "m" ? "selected" : ""}>男子</option><option value="f" ${(ui.rsGender || "") === "f" ? "selected" : ""}>女子</option></select></label>
      <div class="field rk"><span>ランク <em class="req">必須</em></span>${App.levelPicker(`data-action="rs-new-level"`, ui.rsLevel || 3)}</div><button class="btn btn-primary" type="submit">登録</button></form>
      ${pasteHTML()}</section>
    <section class="card stack"><div class="card-head" style="margin:0"><div><h2>部員 ${list.length}人</h2></div></div>
      ${list.length > 6 ? `<div class="qbox"><input class="input" type="search" data-change="rs-q" value="${esc(q)}" placeholder="名前・ふりがな・学校で探す"></div>` : ""}
      ${
        shown.length
          ? `<div class="rs-grid">${shown
              .map((p) => {
                const t = totalOf(p.id);
                return `<button class="rs-card" data-action="rs-player" data-id="${esc(p.id)}">${avatar(p, 64)}<span class="rs-card-body"><b>${App.rbp(p)}</b><span class="faint">${esc([gradeTxt(p.grade), Core.genderLabel(p.gender), p.school].filter(Boolean).join(" · "))}</span>${p.tag ? `<span class="rs-tag">${esc(p.tag)}</span>` : ""}<span class="rs-card-stats">${App.levelBar(p.level)}<span>${t.events}回出場</span><span>${t.games ? `${t.w}勝${t.l}敗${t.rate != null ? `(${t.rate}%)` : ""}` : "試合なし"}</span></span></span></button>`;
              })
              .join("")}</div>`
          : `<p class="faint" style="margin:0">${q ? "見つかりませんでした" : "まだ誰もいません。上から登録してください。"}</p>`
      }
      ${old.length ? `<details class="more"><summary>引退・休部の人(${old.length}人)</summary><div class="rs-grid" style="margin-top:10px">${old.map((p) => `<button class="rs-card is-old" data-action="rs-player" data-id="${esc(p.id)}">${avatar(p, 48)}<span class="rs-card-body"><b>${App.rbp(p)}</b><span class="faint">${esc([gradeTxt(p.grade), Core.genderLabel(p.gender), p.school].filter(Boolean).join(" · "))}</span></span></button>`).join("")}</div></details>` : ""}</section>`;
  }

  /* ---------- 1人のカルテ ---------- */
  function playerCardHTML(p) {
    const t = totalOf(p.id),
      last = t.h[0];
    const tests = roster.tests.filter(
      (x) => x.values[p.id] && Object.values(x.values[p.id]).some((v) => v !== "" && v != null)
    );
    return `<div class="modal-bg" data-action="rs-close-bg"><div class="modal stack rs-modal">
    <div class="rs-head">${avatar(p, 96)}<div class="rs-head-body"><h2 style="margin:0">${App.rbp(p)}</h2><p class="faint" style="margin:2px 0 8px">${esc([gradeTxt(p.grade), Core.genderLabel(p.gender), p.school].filter(Boolean).join(" · ")) || "学年・学校は未設定"}</p>
      <div class="row rs-photo-row"><label class="btn btn-secondary btn-sm rs-photo-btn">${p.photo ? "写真を変える" : "顔写真を入れる"}<input type="file" accept="image/*" data-change="rs-photo" data-id="${esc(p.id)}" hidden></label>${p.photo ? `<button class="btn btn-ghost btn-sm" data-action="rs-photo-del" data-id="${esc(p.id)}">写真を消す</button>` : ""}</div></div>
      <button class="btn btn-ghost btn-sm rs-x" data-action="rs-close" style="align-self:flex-start">× 閉じる</button></div>
    <div class="rs-stats"><div><b>${t.events}</b><span>出場</span></div><div><b>${t.games}</b><span>試合</span></div><div><b>${t.w}<small>勝</small>${t.l}<small>敗</small></b><span>勝敗</span></div><div><b>${t.rate == null ? "—" : t.rate + "%"}</b><span>勝率</span></div></div>
    ${last ? `<div class="rs-last"><span class="chip chip-live">前回</span> <b>${esc(last.name)}</b> <span class="faint">${esc(last.date || "")} · ${esc(last.kind)}</span> ${last.games ? `<span class="rs-last-res">${last.games}試合 ${last.w}勝${last.l}敗${last.rate != null ? `(${last.rate}%)` : ""}</span>` : ""}</div>` : ""}
    ${trendBoxHTML(p, t)}
    <details class="more" open><summary>名前・学年・ランク・メモを直す</summary><form class="stack" data-form="rs-edit" data-id="${esc(p.id)}" style="margin-top:10px">
      <div class="add-form"><label class="field"><span>名前</span><input class="input" name="name" maxlength="30" value="${esc(p.name)}" required></label><label class="field"><span>ふりがな</span><input class="input" name="kana" maxlength="40" value="${esc(p.kana || "")}" placeholder="例:やまだ"></label><label class="field"><span>学校・チーム</span><input class="input" name="school" maxlength="30" value="${esc(p.school)}"></label>
      <label class="field"><span>学年 ${App.gradeOrderBtn()}</span><select class="select" name="grade">${App.gradeOpts(p.grade)}</select></label><label class="field"><span>男女</span><select class="select" name="gender"><option value="">—</option><option value="m" ${p.gender === "m" ? "selected" : ""}>男子</option><option value="f" ${p.gender === "f" ? "selected" : ""}>女子</option></select></label></div>
      <div class="field rk"><span>ランク</span>${App.levelPicker(`data-action="rs-level" data-id="${esc(p.id)}"`, p.level)}</div>
      <label class="field"><span>ひとことメモ(部員の一覧に出ます。例: ペア たなか / 左きき)</span><input class="input" name="tag" maxlength="40" value="${esc(p.tag || "")}" placeholder="例: ペア たなか"></label>
      <label class="field"><span>くわしいメモ(名前を押したときだけ出ます。得意なショット・課題・けがなど)</span><textarea class="input" name="note" rows="3" maxlength="1000">${esc(p.note)}</textarea></label>
      <div class="row"><button class="btn btn-primary btn-sm" type="submit">保存</button><button type="button" class="btn btn-ghost btn-sm" data-action="rs-active" data-id="${esc(p.id)}">${p.active ? "引退・休部にする" : "部員に戻す"}</button><button type="button" class="btn btn-del btn-sm" data-action="rs-del" data-id="${esc(p.id)}">マイ選手から消す</button></div></form></details>
    <h3 style="margin:6px 0 0">出場履歴</h3>
    ${t.h.length ? `<div class="rs-hist">${t.h.map((x) => `<button class="rs-hrow" data-action="rs-open-event" data-id="${esc(x.e.id)}"><span class="rs-hdate">${esc(x.e.date || "")}</span><span class="rs-hname"><b>${esc(x.name)}</b><span class="faint">${esc([x.kind, x.cats.join("・")].filter(Boolean).join(" · "))}</span></span><span class="rs-hres">${x.games ? `${x.games}試合 <b>${x.w}勝${x.l}敗</b>${x.rate != null ? `<span class="rs-hrate">${x.rate}%</span>` : ""}` : `<span class="faint">出場</span>`}</span></button>`).join("")}</div>` : `<p class="faint" style="margin:0">まだ出場がありません。練習試合や大会の「選手」の画面で「マイ選手から入れる」を使うと、ここに出ます。</p>`}
    <h3 style="margin:6px 0 0">スポーツテスト</h3>
    ${
      roster.testItems.length && tests.length
        ? `<div class="table-wrap"><table class="rs-ttable"><thead><tr><th>測定日</th>${roster.testItems.map((it) => `<th>${esc(it.name)}${it.unit ? `<small>(${esc(it.unit)})</small>` : ""}</th>`).join("")}</tr></thead><tbody>${tests
            .map(
              (x) =>
                `<tr><td>${esc(x.date)}</td>${roster.testItems
                  .map((it) => {
                    const v = (x.values[p.id] || {})[it.id];
                    return `<td class="num">${v === "" || v == null ? "—" : esc(v)}</td>`;
                  })
                  .join("")}</tr>`
            )
            .join("")}</tbody></table></div>`
        : `<p class="faint" style="margin:0">まだ記録がありません。「スポーツテスト」のタブで、項目と測定日を作って入れてください。</p>`
    }
  </div></div>`;
  }

  /* ---------- スポーツテスト ---------- */
  function testsHTML() {
    const items = roster.testItems,
      tests = roster.tests,
      list = activePlayers();
    const cur = tests.find((x) => x.id === ui.rsTest) || tests[tests.length - 1];
    const itemsCard = `<section class="card stack"><div class="card-head" style="margin:0"><div><h2>測る項目</h2></div></div>
    ${items.length ? `<div class="rs-items">${items.map((it, i) => `<div class="rs-item"><b>${esc(it.name)}</b><span class="faint">${it.unit ? esc(it.unit) + " · " : ""}${it.better === "low" ? "小さいほど良い" : "大きいほど良い"}</span><span class="rs-item-ops"><button class="icon-btn" data-action="rs-item-mv" data-i="${esc(i)}" data-d="-1" aria-label="上へ" ${i ? "" : "disabled"}>▲</button><button class="icon-btn" data-action="rs-item-mv" data-i="${esc(i)}" data-d="1" aria-label="下へ" ${i < items.length - 1 ? "" : "disabled"}>▼</button><button class="btn btn-ghost btn-sm" data-action="rs-item-del" data-id="${esc(it.id)}" aria-label="${esc(it.name)}を消す">消す</button></span></div>`).join("")}</div>` : `<p class="faint" style="margin:0">まだ項目がありません。</p>`}
    <form class="add-form" data-form="rs-item-add"><label class="field"><span>項目名</span><input class="input" name="name" maxlength="30" placeholder="例:50m走" required></label><label class="field"><span>単位</span><input class="input" name="unit" maxlength="10" placeholder="例:秒"></label>
      <label class="field"><span>良いのは</span><select class="select" name="better"><option value="high">大きいほど良い</option><option value="low">小さいほど良い</option></select></label><button class="btn btn-secondary" type="submit">項目を足す</button></form></section>`;
    if (!items.length) return itemsCard;
    const dates = `<div class="day-tabs" role="tablist" aria-label="測定日">${tests.map((x) => `<span class="day-wrap"><button class="day-tab ${cur && cur.id === x.id ? "on" : ""}" data-action="rs-test-sel" data-id="${esc(x.id)}">${esc(x.date.slice(5).replace("-", "/") || "日付なし")}<small>${esc(x.date.slice(0, 4))}</small></button></span>`).join("")}<button class="day-add" data-action="rs-test-add" aria-label="測定日を足す" title="測定日を足す">＋</button></div>`;
    const best = {};
    if (cur)
      items.forEach((it) => {
        const vs = list.map((p) => parseFloat((cur.values[p.id] || {})[it.id])).filter((v) => !isNaN(v));
        if (vs.length) best[it.id] = it.better === "low" ? Math.min(...vs) : Math.max(...vs);
      });
    const grid = cur
      ? `<section class="card stack"><div class="card-head" style="margin:0"><div><h2>記録</h2><p class="faint">測定日 <input class="input rs-date" type="date" data-change="rs-test-date" data-id="${esc(cur.id)}" value="${esc(cur.date)}"> · 数字を入れると自動で保存します。いちばん良い記録は色がつきます。</p></div><button class="btn btn-ghost btn-sm" data-action="rs-test-del" data-id="${esc(cur.id)}">この測定日を消す</button></div>
    ${
      list.length
        ? `<div class="table-wrap"><table class="rs-ttable rs-tinput"><thead><tr><th>部員</th>${items.map((it) => `<th>${esc(it.name)}${it.unit ? `<small>(${esc(it.unit)})</small>` : ""}</th>`).join("")}</tr></thead><tbody>${list
            .map(
              (p) =>
                `<tr><td class="rs-tname">${avatar(p, 28)}<button class="plink" data-action="rs-player" data-id="${esc(p.id)}">${App.rbp(p)}</button></td>${items
                  .map((it) => {
                    const v = (cur.values[p.id] || {})[it.id];
                    const isBest = v !== "" && v != null && parseFloat(v) === best[it.id];
                    return `<td><input class="input rs-num ${isBest ? "is-best" : ""}" inputmode="decimal" data-change="rs-val" data-t="${esc(cur.id)}" data-p="${esc(p.id)}" data-i="${esc(it.id)}" value="${v == null ? "" : esc(v)}" aria-label="${esc(p.name)} ${esc(it.name)}"></td>`;
                  })
                  .join("")}</tr>`
            )
            .join("")}</tbody></table></div>`
        : `<p class="faint" style="margin:0">「部員」のタブで部員を登録すると、ここに並びます。</p>`
    }</section>`
      : `<section class="card"><p class="faint" style="margin:0">上の「＋」で測定日を足すと、記録を入れられます。</p></section>`;
    return `${itemsCard}<div class="stack"><h3 style="margin:4px 0 0">測定日</h3>${dates}</div>${grid}`;
  }

  /* ============ 練習試合などに名簿から入れる ============ */
  /* 名簿にいて、まだこの試合に入っていない人 */
  const notIn = (e) => {
    const inIds = new Set(((e && e.players) || []).map((p) => p.rid).filter(Boolean));
    return activePlayers().filter((p) => !inIds.has(p.id));
  };
  App.rosterPickBtn = (e) => {
    if (isGuest() || !loaded) return "";
    const left = notIn(e).length;
    return `<button type="button" class="btn btn-secondary btn-sm" data-action="rs-pick-open">マイ選手から入れる${left ? `(まだ${left}人)` : ""}</button>`;
  };
  /* 名簿の人を試合に入れる(もう入っている人はとばす)。入れた人数 */
  function addFromRoster(e, ids) {
    let n = 0;
    const mine = [];
    ids.forEach((id) => {
      const p = rp(id);
      if (!p || e.players.some((x) => x.rid === p.id)) return;
      const nid = uid();
      mine.push(nid);
      e.players.push({
        id: nid,
        rid: p.id,
        name: p.name,
        ...(p.kana ? { kana: p.kana } : {}),
        ...(p.gender ? { gender: p.gender } : {}),
        school: p.school,
        level: p.level,
        grade: p.grade,
        pref: "",
        block: "",
        single: false,
      });
      n++;
    });
    // マイ選手から入れた人の学校は、はじめからマーキング
    if (mine.length && App.setMarkSchools) {
      const sc = [...new Set(e.players.filter((p) => mine.includes(p.id) && (p.school || "").trim()).map((p) => (App.canonSchool ? App.canonSchool(p.school) : p.school.trim())))];
      if (sc.length) App.setMarkSchools(e, sc, true);
    }
    return n;
  }
  function pickHTML(e) {
    const list = activePlayers(),
      inIds = new Set(e.players.map((p) => p.rid).filter(Boolean));
    const sel = ui.rsPick || [];
    return `<div class="modal-bg"><div class="modal stack"><div class="card-head" style="margin:0"><div><h2>マイ選手から入れる</h2></div><button class="btn btn-ghost btn-sm" data-action="rs-pick-close">やめる</button></div>
    ${
      list.length
        ? `<div class="row"><button class="btn btn-ghost btn-sm" data-action="rs-pick-all">まだ入っていない人を全部選ぶ</button>${sel.length ? `<button class="btn btn-ghost btn-sm" data-action="rs-pick-none">選ぶのをやめる</button>` : ""}</div>
    <div class="rs-picks">${list
      .map((p) => {
        const done = inIds.has(p.id),
          on = sel.includes(p.id);
        return `<label class="rs-pick ${done ? "is-in" : ""} ${on ? "on" : ""}"><input type="checkbox" data-change="rs-pick" data-id="${esc(p.id)}" ${on ? "checked" : ""} ${done ? "disabled" : ""}>${avatar(p, 36)}<span><b>${App.rbp(p)}</b><span class="faint">${esc([gradeTxt(p.grade), Core.genderLabel(p.gender), p.school].filter(Boolean).join(" · "))}<span class="rk"> · ランク${p.level}</span>${p.tag ? " · " + esc(p.tag) : ""}${done ? " · 入っています" : ""}</span></span></label>`;
      })
      .join("")}</div>
    <div class="row"><button class="btn btn-primary" data-action="rs-pick-go" ${sel.length ? "" : "disabled"}>${sel.length}人を入れる</button></div>`
        : `<p class="muted" style="margin:0">マイ選手にまだ誰もいません。</p><div class="row"><button class="btn btn-primary" data-action="roster-open">マイ選手を開く</button></div>`
    }</div></div>`;
  }
  App.rosterPickHTML = (e) => (ui.rsPick ? pickHTML(e) : "");

  /* ============ 操作 ============ */
  Object.assign(A, {
    "roster-open": () => {
      ui.view = "roster";
      ui.rsTab = "players";
      ui.rsPick = null;
      ui.rsAddOpen = false;
      ui.rsPlayer = null;
      render();
      scrollTo(0, 0);
    },
    "rs-tab": (b) => {
      ui.rsTab = b.dataset.k;
      render();
    },
    "rs-add-open": () => {
      ui.rsAddOpen = true;
      render();
      const i = document.getElementById("rs-name");
      if (i) i.focus();
    },
    "rs-new-level": (b) => {
      ui.rsLevel = Number(b.dataset.lv);
      App.keepInPlace(b, render);
    },
    "rs-player": (b) => {
      ui.rsPlayer = b.dataset.id;
      ui.rsEdit = false;
      if (ui.view !== "roster") ui.view = "roster";
      render();
    },
    "rs-kind": (b) => {
      ui.rsKind = b.dataset.k || "";
      render();
    },
    "rs-close": () => {
      ui.rsPlayer = null;
      render();
    },
    "rs-close-bg": (b, evt) => {
      if (evt.target === b) {
        ui.rsPlayer = null;
        render();
      }
    },
    "rs-level": (b) => {
      const p = rp(b.dataset.id);
      if (!p) return;
      p.level = Number(b.dataset.lv);
      ui.rsEdit = true;
      Roster.save();
      render();
    },
    "rs-photo-del": (b) => {
      const p = rp(b.dataset.id);
      if (!p) return;
      p.photo = "";
      Roster.save();
      render();
    },
    "rs-active": (b) => {
      const p = rp(b.dataset.id);
      if (!p) return;
      p.active = !p.active;
      Roster.save();
      render();
      toast(p.active ? "部員に戻しました" : "引退・休部にしました(履歴は残ります)");
    },
    "rs-del": (b) => {
      const p = rp(b.dataset.id);
      if (!p || !App.askOk(`${p.name} をマイ選手から消しますか？(作った練習試合の中の名前は残ります)`)) return;
      roster.players = roster.players.filter((x) => x.id !== p.id);
      roster.tests.forEach((t) => delete t.values[p.id]);
      ui.rsPlayer = null;
      Roster.save();
      render();
      toast("マイ選手から消しました");
    },
    "rs-open-event": (b) => {
      ui.rsPlayer = null;
      A["open-event"](b);
    },
    "rs-item-mv": (b) => {
      const i = Number(b.dataset.i),
        j = i + Number(b.dataset.d),
        it = roster.testItems;
      if (j < 0 || j >= it.length) return;
      [it[i], it[j]] = [it[j], it[i]];
      Roster.save();
      render();
    },
    "rs-item-del": (b) => {
      const it = roster.testItems.find((x) => x.id === b.dataset.id);
      if (!it || !App.askOk(`項目「${it.name}」を消しますか？入れた記録も消えます。`)) return;
      roster.testItems = roster.testItems.filter((x) => x.id !== it.id);
      roster.tests.forEach((t) => Object.values(t.values).forEach((v) => delete v[it.id]));
      Roster.save();
      render();
    },
    "rs-test-add": () => {
      const t = { id: uid(), date: today(), values: {} };
      roster.tests.push(t);
      roster.tests.sort((a, b) => a.date.localeCompare(b.date));
      ui.rsTest = t.id;
      Roster.save();
      render();
    },
    "rs-test-sel": (b) => {
      ui.rsTest = b.dataset.id;
      render();
    },
    "rs-test-del": (b) => {
      const t = roster.tests.find((x) => x.id === b.dataset.id);
      if (!t || !App.askOk(`${t.date} の記録を全部消しますか？`)) return;
      roster.tests = roster.tests.filter((x) => x.id !== t.id);
      ui.rsTest = null;
      Roster.save();
      render();
    },
    "rs-pick-open": () => {
      ui.rsPick = [];
      render();
    },
    "rs-pick-close": () => {
      ui.rsPick = null;
      render();
    },
    "rs-pick-all": () => {
      const e = App.ev(),
        inIds = new Set(e.players.map((p) => p.rid).filter(Boolean));
      ui.rsPick = activePlayers()
        .filter((p) => !inIds.has(p.id))
        .map((p) => p.id);
      render();
    },
    "rs-pick-none": () => {
      ui.rsPick = [];
      render();
    },
    "rs-pick-go": () => {
      const e = App.ev();
      if (!e || !ui.rsPick || !ui.rsPick.length) return;
      const ids = ui.rsPick.slice(),
        left = isGuest() ? 0 : Infinity;
      if (ids.length > left) return;
      const n = addFromRoster(e, ids);
      ui.rsPick = null;
      App.commit();
      render();
      toast(`${n}人を入れました`);
    },
  });
  Object.assign(Ch, {
    "rs-q": (t) => {
      ui.rsQ = t.value;
      render();
    },
    "rs-photo": async (t) => {
      const p = rp(t.dataset.id),
        f = t.files && t.files[0];
      if (!p || !f) return;
      try {
        p.photo = await shrinkPhoto(f);
        Roster.save();
        render();
        toast("写真を入れました");
      } catch (e) {
        toast("この写真は読み込めませんでした");
      }
    },
    /* 記録の入力:表を描き直すと、Tab で次の欄へ移った先が消えるので、色だけその場で付け直す */
    "rs-val": (t) => {
      const x = roster.tests.find((z) => z.id === t.dataset.t);
      if (!x) return;
      const v = t.value.normalize("NFKC").trim();
      t.value = v;
      (x.values[t.dataset.p] || (x.values[t.dataset.p] = {}))[t.dataset.i] = v;
      Roster.save();
      const it = roster.testItems.find((z) => z.id === t.dataset.i),
        cells = [...document.querySelectorAll(`input.rs-num[data-t="${x.id}"][data-i="${t.dataset.i}"]`)];
      const nums = cells.map((c) => parseFloat(c.value)).filter((n) => !isNaN(n)),
        best = nums.length ? (it && it.better === "low" ? Math.min(...nums) : Math.max(...nums)) : null;
      cells.forEach((c) => c.classList.toggle("is-best", best != null && parseFloat(c.value) === best));
    },
    "rs-test-date": (t) => {
      const x = roster.tests.find((z) => z.id === t.dataset.id);
      if (!x || !t.value) return;
      x.date = t.value;
      roster.tests.sort((a, b) => a.date.localeCompare(b.date));
      Roster.save();
      render();
    },
    "rs-pick": (t) => {
      const id = t.dataset.id,
        s = new Set(ui.rsPick || []);
      if (t.checked) s.add(id);
      else s.delete(id);
      ui.rsPick = [...s];
      render();
    },
  });
  // 貼り付け欄に入れるたびに、下の読み取り結果だけ描き直す(入力欄はそのまま)
  const prevInput = App.input;
  App.input = (t) => {
    if (t.dataset.input === "rs-paste") {
      ui.rsPaste = t.value;
      const box = $("#rs-paste-prev");
      if (box) box.innerHTML = pastePrevHTML();
      return true;
    }
    return prevInput ? prevInput(t) : false;
  };
  Object.assign(A, {
    "rs-paste-open": () => {
      ui.rsPasteOpen = true;
      render();
      const t = $("#rs-paste");
      if (t) t.focus();
    },
    "rs-paste-close": () => {
      ui.rsPasteOpen = false;
      ui.rsPaste = "";
      render();
    },
    "rs-paste-go": () => {
      const P = pasteRows(),
        have = new Set(roster.players.map((p) => p.name.replace(/\s/g, "") + "|" + p.school));
      let n = 0,
        noSch = 0;
      P.rows.forEach((x) => {
        const k = x.name.replace(/\s/g, "") + "|" + x.school;
        if (have.has(k)) return;
        have.add(k);
        if (!x.school) noSch++;
        roster.players.push({ id: uid(), name: x.name.slice(0, 30), school: x.school.slice(0, 30), grade: x.grade, ...(x.kana ? { kana: x.kana } : {}), ...(x.gender ? { gender: x.gender } : {}), level: x.level, photo: "", note: "", active: true, createdAt: Date.now() });
        n++;
      });
      ui.rsPasteOpen = false;
      ui.rsPaste = "";
      Roster.save();
      render();
      toast(`${n}人をまとめて登録しました${noSch ? `(${noSch}人は学校・チームが空です。あとで入れてください)` : ""}`);
    },
  });
  Object.assign(F, {
    "rs-add": (f) => {
      const d = new FormData(f),
        name = String(d.get("name") || "").trim(),
        school = String(d.get("school") || "").trim(),
        grade = Core.gradeFix(d.get("grade")),
        kana = String(d.get("kana") || "").trim().slice(0, 40);
      if (!name) return;
      if (!school) {
        toast("学校・チームを入れてください(必須)");
        return;
      }
      if (roster.players.some((p) => p.name === name && p.school === school)) {
        toast("同じ名前・同じ学校の人がもういます");
        return;
      }
      roster.players.push({
        id: uid(),
        name,
        school,
        grade,
        ...(kana ? { kana } : {}),
        ...(Core.genderParse(d.get("gender")) ? { gender: Core.genderParse(d.get("gender")) } : {}),
        level: ui.rsLevel || 3,
        photo: "",
        note: "",
        active: true,
        createdAt: Date.now(),
      });
      ui.rsAddOpen = true; // 続けて登録できるように、開いたままにする
      if (school) roster.school = school;
      ui.rsGrade = grade;
      ui.rsGender = String(d.get("gender") || "");
      f.elements.kana.value = "";
      f.elements.name.value = ""; // 名前だけ空にする(学校は続けて入れやすいよう残す)
      Roster.save();
      render();
      const n = $("#rs-name");
      if (n) n.focus();
      toast(`${name} を登録しました`);
    },
    "rs-edit": (f) => {
      const p = rp(f.dataset.id);
      if (!p) return;
      const d = new FormData(f);
      p.name = String(d.get("name") || "").trim() || p.name;
      p.school = String(d.get("school") || "").trim();
      p.grade = Core.gradeFix(d.get("grade"));
      const gx = Core.genderParse(d.get("gender"));
      if (gx) p.gender = gx;
      else delete p.gender;
      const kana = String(d.get("kana") || "").trim().slice(0, 40);
      if (kana) p.kana = kana;
      else delete p.kana;
      p.note = String(d.get("note") || "");
      p.tag = String(d.get("tag") || "").trim().slice(0, 40);
      Roster.save();
      render();
      toast("保存しました");
    },
    "rs-item-add": (f) => {
      const d = new FormData(f),
        name = String(d.get("name") || "").trim();
      if (!name) return;
      roster.testItems.push({
        id: uid(),
        name,
        unit: String(d.get("unit") || "").trim(),
        better: d.get("better") === "low" ? "low" : "high",
      });
      Roster.save();
      render();
    },
  });
  App.views.roster = rosterHTML;
})();
