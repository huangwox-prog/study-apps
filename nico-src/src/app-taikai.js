/* ============================================================
   にこシステム 画面 (app-taikai) — 大会運営
   - ホームの「リーグ戦」「トーナメント」を1つにまとめたもの。大会(名前・日付・会場)の中に種目を足していく
   - 種目は1つずつ、ふつうのリーグ戦・トーナメントの試合(event)。e.taikai = {id, name, venue} と e.cat(種目名)で大会につなぐ
   - 大会そのものは保存しない(種目の event に大会の名前などを持たせる)。種目が0になったら大会も消える
   ============================================================ */
(() => {
  "use strict";
  const App = window.App,
    { A, F, ui, esc } = App;
  const render = () => App.render(),
    toast = (m) => App.toast(m);
  const SEXES = [
    ["男子", "男子"],
    ["女子", "女子"],
    ["混合", "混合"],
    ["", "男女なし"],
  ];
  const catName = (sex, type) => (type === "team" ? `${sex || ""}団体` : `${sex === "混合" ? "混合" : sex}${type === "doubles" ? "ダブルス" : "シングルス"}`);
  const all = () => Object.values(App.events() || {});
  /* 大会そのもの(種目が0でも残る入れ物): tkShell の付いた空の event。名前・会場・日付はここが元 */
  const shellOf = (tid) => all().find((x) => x.tkShell && x.taikai && x.taikai.id === tid) || null;
  const kids = (tid) =>
    all()
      .filter((x) => x.taikai && x.taikai.id === tid && !x.tkShell)
      .sort((a, b) => (a.catOrder || 0) - (b.catOrder || 0) || (a.createdAt || 0) - (b.createdAt || 0) || String(a.cat).localeCompare(String(b.cat), "ja"));
  const info = (tid) => {
    const k = kids(tid),
      sh = shellOf(tid);
    if (!k.length && !sh) return null;
    const f = sh || k[0];
    return { id: tid, name: f.taikai.name || "大会", venue: f.taikai.venue || "", date: f.date || "", kids: k, shell: sh };
  };
  App.taikaiShell = (e) => !!(e && e.tkShell);
  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

  /* 種目を選ぶ欄(大会を作るときと、種目を足すときで同じ) */
  const catFields = (pre = {}) => `<div class="tk-cat">
    <div class="field"><span>男女</span><div class="seg tk-seg">${SEXES.map(([v, l]) => `<label><input type="radio" name="sex" value="${v}" ${(pre.sex ?? "男子") === v ? "checked" : ""}><b>${l}</b></label>`).join("")}</div></div>
    <div class="field"><span>種目</span><div class="seg tk-seg"><label><input type="radio" name="type" value="singles" ${!pre.type || pre.type === "singles" ? "checked" : ""}><b>シングルス</b></label><label><input type="radio" name="type" value="doubles" ${pre.type === "doubles" ? "checked" : ""}><b>ダブルス</b></label><label><input type="radio" name="type" value="team" ${pre.type === "team" ? "checked" : ""}><b>団体戦</b></label></div></div>
    <div class="field tk-fmt"><span>団体戦の形(団体戦のときだけ)</span><div class="seg tk-seg">${Object.entries(Core.TEAM_FMT).map(([k, v], i) => `<label><input type="radio" name="fmt" value="${k}" ${i === 0 ? "checked" : ""}><b>${v.label}</b></label>`).join("")}</div></div>
    <p class="faint" style="margin:0">トーナメントかリーグ戦か(対戦方式)は、種目を開いた画面の「対戦方式」で、組み合わせを作る前ならいつでも変えられます。</p>
  </div>`;
  /* アサミの「新規大会の設定」と同じく、大会を作るときに実施種目をまとめて選べる */
  const PRESETS = [
    ["男子", "singles"],
    ["女子", "singles"],
    ["男子", "doubles"],
    ["女子", "doubles"],
    ["混合", "doubles"],
    ["男子", "team"],
    ["女子", "team"],
  ];
  const readCat = (d) => {
    let sex = String(d.get("sex") ?? "男子"),
      type = d.get("type") === "doubles" ? "doubles" : d.get("type") === "team" ? "team" : "singles";
    if (sex === "混合" && type === "singles") type = "doubles";
    const fmt = Core.TEAM_FMT[d.get("fmt")] ? String(d.get("fmt")) : "1d2s";
    return { sex, type, fmt, how: "tournament", cat: catName(sex, type) };
  };
  const evName = (tname, cat) => `${tname} ${cat}`.trim();

  App.taikaiCreateHTML = () => `<button class="back-btn" data-action="cancel-create"><span>‹</span>戻る</button>
    <form class="card stack" data-form="taikai-create"><h2>新規大会の設定</h2>
      <label class="field"><span>大会名称 <em class="req">必須</em></span><input class="input" name="name" maxlength="60" placeholder="例:新人戦 地区予選" required></label>
      <div class="row"><label class="field" style="flex:1"><span>開催日</span><input class="input" type="date" name="date" value="${esc(new Date().toISOString().slice(0, 10))}"></label><label class="field" style="flex:2"><span>会場</span><input class="input" name="venue" maxlength="60" placeholder="例:市民体育館"></label></div>
      <div class="field"><span>実施種目(あとから追加・削除もできます)</span><div class="tk-presets">${PRESETS.map(([sx, ty], i) => `<label class="check tk-preset"><input type="checkbox" name="ev" value="${i}"><b>${catName(sx, ty)}</b></label>`).join("")}</div></div>
      <div class="row"><button class="btn btn-aurora" type="submit">作る</button></div></form>`;

  function makeKid(t, c, order) {
    const extra = { taikai: { id: t.id, name: t.name, venue: t.venue || "" }, cat: c.cat, catOrder: order, createdAt: Date.now() };
    if (c.type === "team") Object.assign(extra, { teamFmt: c.fmt, subGames: 3, games: 3 });
    if (t.date) extra.date = t.date;
    App.newEvent(c.how, evName(t.name, c.cat), c.type, extra);
    // 作ったあとは、種目の一覧(大会の画面)を出す
    if (App.ev() && App.ev().taikai && App.ev().taikai.id === t.id) {
      Object.assign(ui, { view: "taikai", taikaiId: t.id, tkAdd: false, confirmDel: null });
      render();
      scrollTo(0, 0);
    }
  }
  F["taikai-create"] = (f) => {
    const d = new FormData(f),
      name = String(d.get("name") || "").trim();
    if (!name) return toast("大会名を入れてください");
    const t = { id: uid(), name, venue: String(d.get("venue") || "").trim(), date: String(d.get("date") || "") };
    const extra = { taikai: { id: t.id, name: t.name, venue: t.venue }, tkShell: true, cat: "", createdAt: Date.now() };
    if (t.date) extra.date = t.date;
    App.newEvent("league", t.name, "singles", extra);
    d.getAll("ev").forEach((v, k) => {
      const ps = PRESETS[+v];
      if (ps) makeKid(t, { sex: ps[0], type: ps[1], fmt: "1d2s", how: "tournament", cat: catName(ps[0], ps[1]) }, k + 1);
    });
    Object.assign(ui, { view: "taikai", taikaiId: t.id, tkAdd: false, confirmDel: null });
    render();
    scrollTo(0, 0);
  };
  F["taikai-add"] = (f) => {
    const t = info(ui.taikaiId);
    if (!t) return;
    const c = readCat(new FormData(f));
    if (t.shell && !t.shell.date && t.date) t.shell.date = t.date;
    if (t.kids.some((x) => x.cat === c.cat && x.mode === c.how && x.type === c.type)) toast(`「${c.cat}」はもうあります(同じ種目をもう1つ作りました)`);
    ui.tkAdd = false;
    makeKid(t, c, Math.max(0, ...t.kids.map((x) => x.catOrder || 0)) + 1);
  };

  /* ホームの大会カード */
  App.taikaiCardHTML = (tid) => {
    const t = info(tid);
    if (!t) return "";
    const tot = t.kids.reduce(
      (s, x) => {
        const q = Core.totals(x);
        return [s[0] + q.finished, s[1] + q.total];
      },
      [0, 0]
    );
    return `<div class="card event-card tk-card"><button class="event-open" data-action="open-taikai" data-id="${esc(tid)}"><span class="chip chip-live">大会運営</span><b class="event-name">${esc(t.name)}</b><span class="faint">${esc(t.date)}${t.venue ? ` · ${esc(t.venue)}` : ""} · ${t.kids.length}種目 · 試合 ${tot[0]}/${tot[1]}</span><span class="tk-chips">${t.kids.map((x) => `<span class="tk-chip">${esc(x.cat || "")}<small>${x.mode === "league" ? "リーグ" : "トーナメント"}</small></span>`).join("")}</span></button></div>`;
  };

  /* 大会の画面: 種目の一覧と、種目を足す */
  App.views.taikai = () => {
    const t = info(ui.taikaiId);
    if (!t) {
      ui.view = "home";
      setTimeout(render, 0);
      return "";
    }
    const rows = t.kids
      .map((x) => {
        const q = Core.totals(x),
          n = (x.type === "doubles" ? (x.pairs || []).length : (x.players || []).length) || 0;
        const st = !n ? "選手を入れる" : x.mode === "league" ? (x.leagues && x.leagues.length ? (q.finished >= q.total && q.total ? "終わり" : "試合中") : "組み合わせ前") : x.bracket ? (q.finished >= q.total && q.total ? "終わり" : "試合中") : "組み合わせ前";
        return `<div class="tk-row${ui.confirmDel === x.id ? " is-confirm" : ""}">${
          ui.confirmDel === x.id
            ? `<b>「${esc(x.cat)}」を削除しますか？</b><span class="faint">元に戻せません。</span><div class="row"><button class="btn btn-del btn-sm" data-action="del-home-yes" data-id="${x.id}">削除する</button><button class="btn btn-ghost btn-sm" data-action="del-home-no">やめる</button></div>`
            : `<button class="tk-open" data-action="open-event" data-id="${x.id}"><b>${esc(x.cat || x.name)}</b><span class="tk-how">${x.mode === "league" ? "リーグ戦" : "トーナメント"}</span><span class="faint">${App.countText(x, n)} · 試合 ${q.finished}/${q.total}</span><span class="tk-st">${st}</span><span class="tk-go" aria-hidden="true">›</span></button><button class="event-del" data-action="del-home" data-id="${x.id}" aria-label="削除">削除</button>`
        }</div>`;
      })
      .join("");
    return `${tkNavHTML(t.id, null)}
    <section class="hero tk-hero"><span class="kicker">大会運営</span>
      <input class="hero-name tk-name" data-change="tk-name" value="${esc(t.name)}" aria-label="大会名" maxlength="60">
      <div class="hero-sub"><label>日付 <input class="input" type="date" value="${esc(t.date)}" data-change="tk-date"></label><label>会場 <input class="input" value="${esc(t.venue)}" data-change="tk-venue" maxlength="60" placeholder="会場"></label></div>
      <div class="hero-stats"><div><span class="stat-value num">${t.kids.length}</span><span class="stat-label">実施種目</span></div><div><span class="stat-value num">${t.kids.reduce((s, x) => s + ((x.type === "doubles" ? (x.pairs || []).length : (x.players || []).length) || 0), 0)}</span><span class="stat-label">人・組(のべ)</span></div></div>
    </section>
    <section class="card stack"><div class="card-head" style="margin:0"><h2 style="margin:0">実施種目</h2>${ui.tkAdd ? "" : `<button class="btn btn-primary btn-sm" data-action="tk-add">＋ 実施種目を追加</button>`}</div>
      ${ui.tkAdd ? `<form class="tk-add stack" data-form="taikai-add">${catFields()}<div class="row"><button class="btn btn-aurora" type="submit">追加</button><button type="button" class="btn btn-ghost" data-action="tk-add-no">やめる</button></div></form>` : ""}
      <div class="tk-list">${rows || `<p class="tk-empty">まだ実施種目がありません。「＋ 実施種目を追加」で、男子シングルス・女子ダブルス・団体戦などを追加してください。</p>`}</div>
      ${rows ? `<p class="faint" style="margin:0">種目を押すと、選手を入れる・組み合わせ・結果の入力ができます。</p>` : ""}</section>
    <div class="tk-del">${
      ui.tkDel
        ? `<div class="confirm"><b>大会「${esc(t.name)}」を、種目(${t.kids.length}つ)ごと削除しますか？</b><span class="faint">元に戻せません。</span><div class="row"><button class="btn btn-del btn-sm" data-action="tk-del-yes">削除する</button><button class="btn btn-ghost btn-sm" data-action="tk-del-no">やめる</button></div></div>`
        : `<button class="btn btn-ghost btn-sm" data-action="tk-del">この大会を削除</button>`
    }</div>`;
  };
  /* 大会の画面・種目の画面のいちばん上: パンくず(はじめの画面 › 大会 › 種目)と、種目を切り替えるタブ */
  function tkNavHTML(tid, curId) {
    const t = info(tid);
    if (!t) return "";
    const cur = curId && t.kids.find((x) => x.id === curId);
    const crumb = `<nav class="tk-crumb" aria-label="いまの場所"><button class="link-btn" data-action="home">はじめの画面</button><span aria-hidden="true">›</span>${
      cur ? `<button class="link-btn" data-action="open-taikai" data-id="${esc(tid)}">${esc(t.name)}</button><span aria-hidden="true">›</span><b>${esc(cur.cat || cur.name)}</b>` : `<b>${esc(t.name)}</b>`
    }</nav>`;
    const tabs = `<div class="tabs tk-tabs" role="tablist"><button class="tab ${cur ? "" : "is-active"}" role="tab" data-action="open-taikai" data-id="${esc(tid)}">大会(実施種目の一覧)</button>${t.kids
      .map((x) => `<button class="tab ${cur && cur.id === x.id ? "is-active" : ""}" role="tab" data-action="open-event" data-id="${x.id}">${esc(x.cat || x.name)}<small>${x.mode === "league" ? "リーグ" : "トーナメント"}</small></button>`)
      .join("")}</div>`;
    return crumb + tabs;
  }
  /* 対戦方式設定(アサミと同じく、種目を作ったあとで決める)。組み合わせを作る前ならいつでも変えられる */
  const started = (e) => (e.mode === "tournament" ? !!e.bracket : (e.leagues || []).length > 0);
  function modeBarHTML(e) {
    const lock = started(e);
    const seg = (name, cur, items) => `<div class="seg" role="group">${items.map(([v, l]) => `<button class="${cur === v ? "on" : ""}" data-action="${name}" data-v="${v}" ${lock && cur !== v ? "disabled" : ""}>${l}</button>`).join("")}</div>`;
    return `<div class="tk-modebar"><span class="tk-mb-l">対戦方式</span>${seg("tk-mode", e.mode, [["tournament", "トーナメント"], ["league", "リーグ戦"]])}${
      e.type === "team" ? `<span class="tk-mb-l">団体戦の形</span>${seg("tk-fmt", e.teamFmt, Object.entries(Core.TEAM_FMT).map(([k, v]) => [k, v.label]))}` : ""
    }${lock ? `<span class="faint tk-mb-n">組み合わせを作ったので変えられません(作り直すときは組み合わせを消してから)</span>` : ""}</div>`;
  }
  App.taikaiBackHTML = (e) => tkNavHTML(e.taikai.id, e.id) + modeBarHTML(e);

  const setAll = (fn) => {
    const t = info(ui.taikaiId);
    if (!t) return;
    [...t.kids, ...(t.shell ? [t.shell] : [])].forEach((x) => {
      fn(x);
      App.Store.save(x);
    });
  };
  Object.assign(A, {
    "open-taikai": (b) => {
      Object.assign(ui, { view: "taikai", taikaiId: b.dataset.id, confirmDel: null, tkAdd: false, tkDel: false, createMode: null });
      render();
      scrollTo(0, 0);
    },
    "tk-mode": (b) => {
      const e = App.ev();
      if (!e || started(e) || e.mode === b.dataset.v) return;
      e.mode = b.dataset.v === "league" ? "league" : "tournament";
      e.leagues = [];
      e.bracket = null;
      if (e.mode === "league") e.seeds = {};
      App.Store.save(e);
      App.ui.tab = "players";
      render();
      toast(`対戦方式を「${e.mode === "league" ? "リーグ戦" : "トーナメント"}」にしました`);
    },
    "tk-fmt": (b) => {
      const e = App.ev();
      if (!e || started(e) || !Core.TEAM_FMT[b.dataset.v]) return;
      e.teamFmt = b.dataset.v;
      e.tie = {};
      App.Store.save(e);
      render();
    },
    "tk-del": () => {
      ui.tkDel = true;
      render();
    },
    "tk-del-no": () => {
      ui.tkDel = false;
      render();
    },
    "tk-del-yes": () => {
      const t = info(ui.taikaiId);
      ui.tkDel = false;
      if (t) {
        const evs = App.events();
        [...t.kids, ...(t.shell ? [t.shell] : [])].forEach((x) => {
          delete evs[x.id];
          App.Store.remove(x.id);
        });
      }
      Object.assign(ui, { view: "home", taikaiId: null });
      render();
      toast("大会を削除しました");
    },
    "tk-add": () => {
      ui.tkAdd = true;
      render();
    },
    "tk-add-no": () => {
      ui.tkAdd = false;
      render();
    },
  });
  const Ch = App.Ch || (App.Ch = {});
  Object.assign(Ch, {
    "tk-name": (el) => {
      const v = el.value.trim();
      if (!v) return;
      setAll((x) => {
        const old = x.taikai.name;
        x.taikai.name = v;
        if (x.tkShell) x.name = v;
        else if (x.name === evName(old, x.cat)) x.name = evName(v, x.cat);
      });
      render();
    },
    "tk-date": (el) => {
      setAll((x) => (x.date = el.value));
      render();
    },
    "tk-venue": (el) => {
      setAll((x) => (x.taikai.venue = el.value.trim()));
      render();
    },
  });
})();
