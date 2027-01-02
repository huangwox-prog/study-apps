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
  /* 種目の名前(1/2): 「男子シングルス 1部」のように、決まった種目のうしろに付ける。e.cat の中だけに持つので、付けない種目は今までと同じ。
     リーグから作った決勝・下位は、元のリーグの名前についてくる */
  const TAG_MAX = 16; // 「男子シングルス」+名前+「決勝T」で、種目名の30字(core.js)に収まる長さ
  const CAT_RE = /^((?:男子|女子|混合)?(?:シングルス|ダブルス|団体))(?:\s+(.+))?$/;
  const derived = (x) => !!x.fromLeague || !!x.fromFirst || / (決勝|下位)T$/.test(x.cat || "");
  const catParts = (x) => {
    const m = CAT_RE.exec(x.cat || "");
    return m && !derived(x) ? { base: m[1], tag: m[2] || "" } : null;
  };
  App.tkCatParts = catParts;
  const cleanTag = (v) => String(v || "").replace(/\s+/g, " ").trim().slice(0, TAG_MAX).trim();
  const withTag = (base, tag) => `${base} ${tag}`.trim();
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
  App.tkInfo = (tid) => info(tid);
  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

  /* 種目を選ぶ欄(大会を作るときと、種目を足すときで同じ) */
  const catFields = (pre = {}) => `<div class="tk-cat">
    <div class="field"><span>男女</span><div class="seg tk-seg">${SEXES.map(([v, l]) => `<label><input type="radio" name="sex" value="${esc(v)}" ${(pre.sex ?? "男子") === v ? "checked" : ""}><b>${l}</b></label>`).join("")}</div></div>
    <div class="field"><span>種目</span><div class="seg tk-seg"><label><input type="radio" name="type" value="singles" ${!pre.type || pre.type === "singles" ? "checked" : ""}><b>シングルス</b></label><label><input type="radio" name="type" value="doubles" ${pre.type === "doubles" ? "checked" : ""}><b>ダブルス</b></label><label><input type="radio" name="type" value="team" ${pre.type === "team" ? "checked" : ""}><b>団体戦</b></label></div></div>
    <div class="field tk-fmt"><span>団体戦の形(団体戦のときだけ)</span><select class="select" name="fmt">${Object.entries(Core.TEAM_FMT).map(([k, v], i) => `<option value="${esc(k)}" ${i === 0 ? "selected" : ""}>${esc(v.label)}(${esc(v.flow)})</option>`).join("")}</select></div>
    <label class="field"><span>名前(なくてもかまいません)</span><input class="input" name="tag" maxlength="${TAG_MAX}" placeholder="例: 1部、40歳以上"></label>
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
    return { sex, type, fmt, how: "tournament", cat: withTag(catName(sex, type), cleanTag(d.get("tag"))) };
  };
  const evName = (tname, cat) => `${tname} ${cat}`.trim();

  App.taikaiCreateHTML = () => `<button class="back-btn" data-action="cancel-create"><span>‹</span>戻る</button>
    <form class="card stack" data-form="taikai-create"><h2>新規大会の設定</h2>
      <label class="field"><span>大会名称 <em class="req">必須</em></span><input class="input" name="name" maxlength="60" placeholder="例:新人戦 地区予選" required></label>
      <div class="row"><label class="field" style="flex:1"><span>開催日</span><input class="input" type="date" name="date" value="${esc(Core.today())}"></label><label class="field" style="flex:2"><span>会場</span><input class="input" name="venue" maxlength="60" placeholder="例:市民体育館"></label></div>
      <div class="field"><span>実施種目(あとから足したり消したりできます。選ぶと、トーナメントかリーグ戦かも選べます)</span><div class="tk-presets">${PRESETS.map(([sx, ty], i) => `<span class="tk-preset-w"><label class="check tk-preset"><input type="checkbox" name="ev" value="${esc(i)}"><b>${catName(sx, ty)}</b></label><select class="select tk-preset-how" name="how-${esc(i)}" aria-label="${esc(catName(sx, ty))}の対戦方式"><option value="tournament">トーナメント</option><option value="league">リーグ戦</option></select>${ty === "team" ? `<select class="select tk-preset-fmt" name="fmt-${esc(i)}" aria-label="${esc(catName(sx, ty))}の形">${Object.entries(Core.TEAM_FMT).map(([k, v]) => `<option value="${esc(k)}">${v.label}(${v.flow})</option>`).join("")}</select>` : ""}</span>`).join("")}</div></div>
      <div class="row"><button class="btn btn-aurora" type="submit">作る</button></div></form>`;

  function makeKid(t, c, order) {
    const extra = { taikai: { id: t.id, name: t.name, venue: t.venue || "" }, cat: c.cat, catOrder: order, createdAt: Date.now() };
    // 大会の試合は 15点・2ゲーム先取(3ゲームマッチ)から。種目の設定で変えられる
    Object.assign(extra, { games: 3, points: 15 });
    // 大会のリーグ戦は、予選リーグ→決勝が多いので「どのリーグも同じ強さ」から(12/30 コーチ目線の点検)
    extra.splitMethod = "balanced";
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
      const fmt = Core.TEAM_FMT[d.get("fmt-" + v)] ? String(d.get("fmt-" + v)) : "1d2s";
      const how = d.get("how-" + v) === "league" ? "league" : "tournament";
      if (ps) makeKid(t, { sex: ps[0], type: ps[1], fmt, how, cat: catName(ps[0], ps[1]) }, k + 1);
    });
    Object.assign(ui, { view: "taikai", taikaiId: t.id, tkAdd: false, confirmDel: null });
    render();
    scrollTo(0, 0);
  };
  /* 画面を移らずに実施種目を足す(まとめて取り込むとき) */
  App.tkAddKid = (t, c) => {
    const view = ui.view;
    makeKid(t, c, Math.max(0, ...t.kids.map((x) => x.catOrder || 0)) + 1);
    Object.assign(ui, { view, taikaiId: t.id });
  };
  F["taikai-add"] = (f) => {
    const t = info(ui.taikaiId);
    if (!t) return;
    const c = readCat(new FormData(f));
    if (t.shell && !t.shell.date && t.date) t.shell.date = t.date;
    if (t.kids.some((x) => x.cat === c.cat && x.mode === c.how && x.type === c.type)) toast(`「${c.cat}」が2つになりました。鉛筆を押すと、「1部」などの名前を付けて見分けられます`, 7000);
    ui.tkAdd = false;
    makeKid(t, c, Math.max(0, ...t.kids.map((x) => x.catOrder || 0)) + 1);
  };

  /* 種目に名前を付ける・変える・外す(空にすると外れる)。選手・組み合わせ・結果はそのまま */
  function setTag(t, x, tag) {
    const cp = catParts(x);
    if (!cp) return false;
    const old = x.cat,
      nw = withTag(cp.base, cleanTag(tag));
    if (nw === old) return true;
    if (t.kids.some((k) => k !== x && k.cat === nw)) {
      toast(`「${nw}」はもうあります。ちがう名前にしてください`);
      return false;
    }
    const put = (k, o, n) => {
      if (k.name === evName(t.name, o) || k.name.startsWith(evName(t.name, o) + " ")) k.name = evName(t.name, n) + k.name.slice(evName(t.name, o).length);
      k.cat = n + String(k.cat).slice(o.length);
      App.Store.save(k);
    };
    // この種目から作った決勝・下位トーナメント・交流戦も、いっしょに変える
    t.kids.filter((k) => k !== x && derived(k) && (k.fromFirst || k.fromLeague || x.id) === x.id && [`${old} 決勝T`, `${old} 下位T`, `${old} 交流戦`].includes(k.cat)).forEach((k) => put(k, old, nw));
    put(x, old, nw);
    toast(`「${nw}」にしました`);
    return true;
  }
  /* 種目の画面で、上の名前を直接「新人戦 男子シングルス 1部」と書きかえたときも、種目の名前に入れる */
  App.tkKidName = (e, v) => {
    const t = e.taikai && info(e.taikai.id),
      cp = t && catParts(e),
      head = cp && evName(t.name, cp.base);
    if (!cp || e.name !== evName(t.name, e.cat) || !(v === head || v.startsWith(head + " ") || v.startsWith(head + "\u3000"))) return false;
    setTag(t, e, v.slice(head.length));
    return true;
  };
  A["tk-tag"] = (b) => {
    Object.assign(ui, { tkTag: b.dataset.id, confirmDel: null });
    render();
    const i = document.getElementById("tk-tag-in");
    if (i) i.focus();
  };
  A["tk-tag-no"] = () => {
    ui.tkTag = null;
    render();
  };
  F["tk-tag"] = (f) => {
    const t = info(ui.taikaiId),
      x = t && t.kids.find((k) => k.id === f.dataset.id);
    if (x && !setTag(t, x, new FormData(f).get("tag"))) return;
    ui.tkTag = null;
    render();
  };
  /* ホームの大会カード */
  const TRASH_TK = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  /* 大会を、種目と殻ごと消す */
  function delTaikai(tid) {
    const t = info(tid);
    if (!t) return;
    const evs = App.events();
    [...t.kids, ...(t.shell ? [t.shell] : [])].forEach((x) => {
      delete evs[x.id];
      App.Store.remove(x.id);
    });
    if (App.undoDrop) App.undoDrop(tid);
  }
  /* 種目や組み合わせを消すときの一言。控え(app-undo)が使えるときは、戻せる場所を書く */
  const undoNote = () => (App.undoOn && App.undoOn() ? "まちがえたときは、大会の「前の状態に戻す」から戻せます。" : "元に戻せません。");
  /* 一覧のカードの「共同開催」の印(練習試合と同じ)。招待された側は主催の名前、主催の側は参加している人数 */
  const cohostChip = (t, fo) => {
    if (!t.shell) return "";
    if (fo) return `<span class="chip chip-cohost">共同開催・主催 ${esc((App.ownerName && App.ownerName(t.shell.id)) || "ほかの顧問・コーチ")}</span>`;
    const n = App.cohostCount ? App.cohostCount(t.shell.id) : 0;
    return n ? `<span class="chip chip-cohost">共同開催・顧問・コーチ ${n}人が参加</span>` : "";
  };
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
    const fo = !!(t.shell && App.Store.foreign && App.Store.foreign(t.shell.id));
    if (ui.tkDelHome === tid)
      return `<div class="card event-card tk-card is-confirm"><b>大会「${esc(t.name)}」を${t.kids.length ? `、種目(${t.kids.length}つ)ごと` : ""}消しますか？</b><span class="faint">元に戻せません。</span><div class="row"><button class="btn btn-del btn-sm" data-action="tk-del-home-yes" data-id="${esc(tid)}">消す</button><button class="btn btn-ghost btn-sm" data-action="tk-del-home-no">やめる</button></div></div>`;
    return `<div class="card event-card tk-card"><button class="event-open" data-action="open-taikai" data-id="${esc(tid)}"><span class="chip chip-live">大会運営</span>${cohostChip(t, fo)}<b class="event-name">${esc(t.name)}</b><span class="faint">${esc(t.date)}${t.venue ? ` · ${esc(t.venue)}` : ""} · ${t.kids.length}種目 · 試合 ${tot[0]}/${tot[1]}</span><span class="tk-chips">${t.kids.map((x) => `<span class="tk-chip">${esc(x.cat || "")}<small>${x.mode === "league" ? "リーグ" : "トーナメント"}</small></span>`).join("")}</span></button>${fo ? "" : `<button class="event-del" data-action="tk-del-home" data-id="${esc(tid)}">${TRASH_TK} 消す</button>`}</div>`;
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
          fr = Core.frameLeft(x),
          n = Math.max((x.type === "team" ? Core.entries(x).length : x.type === "doubles" ? (x.pairs || []).length : (x.players || []).length) || 0, fr.all);
        const st = !n ? "選手を入れる" : fr.left ? "リーグ待ち" : x.mode === "league" ? (x.leagues && x.leagues.length ? (q.finished >= q.total && q.total ? "終わり" : "試合中") : "組み合わせ前") : x.bracket ? (q.finished >= q.total && q.total ? "終わり" : "試合中") : "組み合わせ前";
        const cp = catParts(x),
          mine = !(App.Store.foreign && App.Store.foreign(x.id));
        if (ui.tkTag === x.id && cp && mine)
          return `<form class="tk-row is-confirm tk-tagf" data-form="tk-tag" data-id="${esc(x.id)}"><label class="tk-tag-l"><b>${esc(cp.base)}</b><input class="input" name="tag" id="tk-tag-in" value="${esc(cp.tag)}" maxlength="${TAG_MAX}" placeholder="例: 1部、40歳以上" autocomplete="off" aria-label="${esc(cp.base)}に付ける名前"></label><div class="row"><button class="btn btn-primary btn-sm" type="submit">決める</button><button type="button" class="btn btn-ghost btn-sm" data-action="tk-tag-no">やめる</button></div></form>`;
        return `<div class="tk-row${ui.confirmDel === x.id ? " is-confirm" : ""}">${
          ui.confirmDel === x.id
            ? `<b>「${esc(x.cat)}」を消しますか？</b><span class="faint">${undoNote()}</span><div class="row"><button class="btn btn-del btn-sm" data-action="del-home-yes" data-id="${esc(x.id)}">消す</button><button class="btn btn-ghost btn-sm" data-action="del-home-no">やめる</button></div>`
            : `<button class="tk-open" data-action="open-event" data-id="${esc(x.id)}"><b>${esc(x.cat || x.name)}</b><span class="tk-how">${x.mode === "league" ? "リーグ戦" : "トーナメント"}</span><span class="faint">${App.countText(x, n)} · 試合 ${q.finished}/${q.total}</span><span class="tk-st">${st}</span><span class="tk-go" aria-hidden="true">›</span></button>${cp && mine ? `<button class="tk-pen" data-action="tk-tag" data-id="${esc(x.id)}" aria-label="${esc(x.cat)}の名前を変える" title="1部・40歳以上などの名前を付ける">${App.PEN || "名前"}</button>` : ""}${!mine ? "" : `<button class="event-del" data-action="del-home" data-id="${esc(x.id)}" aria-label="削除">消す</button>`}`
        }</div>`;
      })
      .join("");
    const fo = !!(t.shell && App.Store.foreign && App.Store.foreign(t.shell.id)),
      canShare = !!(window.Cloud && t.shell && !fo && A["coach-open"]);
    // 広い画面(iPad・パソコン)では左のメニューで欄を切り替える。スマホは今までどおり縦に全部
    const live = t.kids.some((x) => x.bracket || (x.leagues && x.leagues.length));
    const parts = [
      ["kids", `<section class="card stack"><div class="card-head" style="margin:0"><h2 style="margin:0">実施種目</h2>${ui.tkAdd || fo ? "" : `<button class="btn btn-primary btn-sm" data-action="tk-add">＋ 実施種目を追加</button>`}</div>
      ${ui.tkAdd ? `<form class="tk-add stack" data-form="taikai-add">${catFields()}<div class="row"><button class="btn btn-aurora" type="submit">追加</button><button type="button" class="btn btn-ghost" data-action="tk-add-no">やめる</button></div></form>` : ""}
      ${t.shell && App.membersHTML ? App.membersHTML(t.shell) : ""}<div class="tk-list">${rows || `<p class="tk-empty">まだ実施種目がありません。「＋ 実施種目を追加」で、男子シングルス・女子ダブルス・団体戦などを追加してください。</p>`}</div>
      ${rows ? `<p class="faint" style="margin:0">種目を押すと、選手を入れる・組み合わせ・結果の入力ができます。${fo ? "" : "鉛筆で、「1部」「40歳以上」などの名前を付けられます。"}</p>` : ""}</section>`],
      ["run", `${App.tkRunHTML ? App.tkRunHTML(t) : ""}`],
      ["reception", `${App.tkReceptionHTML ? App.tkReceptionHTML(t) : ""}`],
      ["venues", `${App.tkVenueHTML ? App.tkVenueHTML(t) : ""}`],
      ["plan", `${App.tkPlanHTML && t.kids.length ? App.tkPlanHTML(t.id) : ""}`],
      ["bulk", `${!fo && App.tkBulkHTML ? App.tkBulkHTML(t) : ""}${!fo && App.tkSchoolsHTML ? App.tkSchoolsHTML(t) : ""}`],
      ["entry", `${!fo && App.tkEntryHTML ? App.tkEntryHTML(t) : ""}`],
      ["share", `${canShare ? `<section class="card tk-share"><div><h2 style="margin:0">コード(選手・ほかの顧問・コーチ)</h2><p class="faint" style="margin:4px 0 0">選手用: 組み合わせと結果を見るだけ。顧問・コーチ用: いっしょに運営できます(あなたが許可してから)。</p></div><div class="row"><button class="btn btn-player" data-action="tk-share">選手用コード(QR・見るだけ)</button><button class="btn btn-coach" data-action="tk-coach">顧問・コーチ用コード</button></div></section>` : ""}`],
      ["results", `${t.kids.length ? resScreenHTML(t) : ""}`],
      ["print", `${t.kids.length ? `<section class="card tk-outs"><div><h2 style="margin:0">印刷・PDF</h2><p class="faint" style="margin:4px 0 0">大会全体の書類です。1つの種目だけのトーナメント表と、審判用紙は、それぞれの実施種目の画面から出せます。</p></div><div class="row"><button class="btn btn-secondary" data-action="tk-print-results">結果の表(トーナメント表・星取表・PDF)</button><button class="btn btn-secondary" data-action="tk-print-detail">結果の詳細(全試合・PDF)</button>${t.kids.some(hasLeague) ? `<button class="btn btn-secondary" data-action="tk-print-hoshi-blank">リーグの白い表(始まる前に貼る・PDF)</button>` : ""}<button class="btn btn-secondary" data-action="tk-print-schools">学校ごとの参加者一覧(PDF)</button><button class="btn btn-secondary" data-action="tk-plan-go">タイムテーブル・公式練習(PDF)</button><button class="btn btn-secondary" data-action="tk-xl-all">全部の結果をExcelに(コピー)</button><button class="btn btn-ghost btn-sm" data-action="tk-csv-all">CSVで保存</button></div>${App.tkRefHTML ? App.tkRefHTML(t.id) : ""}</section>` : ""}`],
      ["settings", `${App.undoHTML && !fo ? App.undoHTML(t) : ""}<section class="card stack tk-settings"><h2 style="margin:0">大会を複製する・消す</h2><p class="faint" style="margin:0">「複製」は、来年の同じ大会を作るときに使います。実施種目と設定だけを写します(選手・組み合わせ・結果は入りません)。</p><div class="tk-del">${
      fo
        ? ""
        : ui.tkDel
        ? `<div class="confirm"><b>大会「${esc(t.name)}」を、種目(${t.kids.length}つ)ごと消しますか？</b><span class="faint">元に戻せません。</span><div class="row"><button class="btn btn-del btn-sm" data-action="tk-del-yes">消す</button><button class="btn btn-ghost btn-sm" data-action="tk-del-no">やめる</button></div></div>`
        : `<button class="btn btn-ghost btn-sm" data-action="tk-copy">この大会を複製(来年用)</button><button class="btn btn-ghost btn-sm" data-action="tk-del">この大会を消す</button>`
    }</div></section>`],
    ]
      .filter(([k]) => secKeys(t).includes(k))
      .map(([k, h]) => [k, h && h.trim() ? h : `<section class="card stack"><h2 style="margin:0">${SEC[k][0]}</h2><p class="faint" style="margin:0">実施種目に選手を入れると、ここに出ます。</p></section>`]);
    const cur = curSec(t, secKeys(t));
    return `${tkNavHTML(t.id, null)}${shellHTML(
      t,
      cur,
      null,
      `<section class="hero tk-hero${live ? " tk-live" : ""}">${fo ? `<span class="chip chip-cohost">共同開催・主催 ${esc((App.ownerName && App.ownerName(t.shell.id)) || "ほかの顧問・コーチ")}</span>` : ""}<span class="kicker">大会運営</span>
      <input class="hero-name tk-name" data-change="tk-name" value="${esc(t.name)}" aria-label="大会名" maxlength="60">
      <div class="hero-sub"><label>日付 <input class="input" type="date" value="${esc(t.date)}" data-change="tk-date"></label><label>会場 <input class="input" value="${esc(t.venue)}" data-change="tk-venue" maxlength="60" placeholder="会場"></label></div>
      <div class="hero-stats"><div><span class="stat-value num">${t.kids.length}</span><span class="stat-label">実施種目</span></div><div><span class="stat-value num">${t.kids.reduce((s, x) => s + ((x.type === "doubles" ? (x.pairs || []).length : (x.players || []).length) || 0), 0)}</span><span class="stat-label">人・組(のべ)</span></div></div>${t.kids.some((x) => x.bracket || (x.leagues && x.leagues.length)) ? `<button class="btn btn-secondary btn-sm tk-jump" data-action="tk-jump-run">試合の進行へ ↓</button>` : ""}${t.shell && !fo && App.tkInviteHTML ? App.tkInviteHTML(t.shell) : ""}
    </section>${parts.map(([k, h]) => `<div class="tk-sec${k === cur ? " is-cur" : ""}" data-sec="${esc(k)}">${h}</div>`).join("")}${t.shell && App.shareHTML ? App.shareHTML(t.shell) : ""}${t.shell && App.chatModalHTML ? App.chatModalHTML(t.shell) : ""}${App.tkPlayerHTML(null)}`,
    )}`;
  };
  /* ===== 左のメニュー(iPad・パソコン)。スマホでは出さず、今までどおり縦に並べる ===== */
  const SEC = {
    kids: ["大会と実施種目", '<path d="M4 5h16M4 12h16M4 19h10"/>'],
    run: ["試合の進行", '<circle cx="12" cy="12" r="8"/><path d="M10 9l5 3-5 3z"/>'],
    reception: ["出欠確認", '<path d="M5 12l4 4 10-10"/>'],
    venues: ["会場", '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'],
    plan: ["タイムテーブル", '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>'],
    bulk: ["名簿・県と地区", '<path d="M4 6h16M4 12h16M4 18h16M9 4v16"/>'],
    entry: ["Web申込", '<path d="M4 6h16v12H4z"/><path d="M4 7l8 6 8-6"/>'],
    share: ["コード・QR", '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2z"/>'],
    results: ["結果一覧", '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5v2a3 3 0 0 0 3 3M16 6h3v2a3 3 0 0 1-3 3M12 13v4M8 20h8"/>'],
    print: ["印刷・PDF", '<path d="M7 9V4h10v5M7 17H5v-6h14v6h-2M8 14h8v6H8z"/>'],
    settings: ["戻す・複製・消す", '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>'],
  };
  function secKeys(t) {
    const fo = !!(t.shell && App.Store.foreign && App.Store.foreign(t.shell.id)),
      canShare = !!(window.Cloud && t.shell && !fo && A["coach-open"]);
    return Object.keys(SEC).filter((k) => !((k === "entry" || k === "bulk" || k === "settings") && fo) && !(k === "entry" && !App.tkEntryHTML) && !(k === "venues" && (fo || !App.tkVenueHTML)) && !(k === "share" && !canShare) && !((k === "print" || k === "plan" || k === "results") && !t.kids.length));
  }
  function curSec(t, keys) {
    // はじめは「大会と実施種目」。試合中の数は「試合の進行」の横に赤い数字で出る
    const want = (ui.tkSecOf || {})[t.id] || "kids";
    return keys.includes(want) ? want : "kids";
  }
  function shellHTML(t, cur, kidId, inner) {
    const keys = secKeys(t),
      ic = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
    const live = (App.tkMatchesOf ? App.tkMatchesOf(t.id) : []).filter((m) => m.live).length;
    const side = `<nav class="tk-side" aria-label="大会のメニュー"><div class="tk-side-g">${keys
      .map((k) => `<button class="tk-side-b${!kidId && k === cur ? " on" : ""}" data-action="tk-sec" data-sec="${esc(k)}" ${!kidId && k === cur ? 'aria-current="page"' : ""}>${ic(SEC[k][1])}<span>${SEC[k][0]}</span>${k === "run" && live ? `<i class="tk-side-n">${live}</i>` : ""}</button>`)
      .join("")}</div>${
      t.kids.length
        ? `<div class="tk-side-h">実施種目</div><div class="tk-side-g">${t.kids
            .map((x) => `<button class="tk-side-b tk-side-k${kidId === x.id ? " on" : ""}" data-action="open-event" data-id="${esc(x.id)}" ${kidId === x.id ? 'aria-current="page"' : ""}><span>${esc(x.cat || x.name)}</span><small>${x.mode === "league" ? "リーグ" : "トーナメント"}</small></button>`)
            .join("")}</div>`
        : ""
    }</nav>`;
    return `<div class="tk-shell${kidId ? " is-kid" : ""}" data-cur="${esc(kidId ? "kid" : cur)}">${side}<div class="tk-main">${kidId ? "" : tocHTML(keys, live)}${inner}</div></div>`;
  }
  /* スマホの大会の画面: 縦に長いので、上に貼りつく「目次」から欄へ移る(広い画面は左のメニューがあるので出さない)。12/31 */
  function tocHTML(keys, live) {
    return `<nav class="tk-toc" aria-label="目次"><button class="tk-toc-b" data-action="tk-toc" aria-expanded="${!!ui.tkToc}"><span aria-hidden="true">☰</span> 目次${live ? `<i class="tk-side-n">試合中 ${live}</i>` : ""}<span class="tk-toc-go" aria-hidden="true">${ui.tkToc ? "▲" : "▼"}</span></button>${
      ui.tkToc ? `<div class="tk-toc-l">${keys.map((k) => `<button data-action="tk-toc-go" data-sec="${esc(k)}">${SEC[k][0]}</button>`).join("")}</div>` : ""
    }</nav>`;
  }
  A["tk-toc"] = () => {
    ui.tkToc = !ui.tkToc;
    render();
  };
  A["tk-toc-go"] = (b) => {
    ui.tkToc = false;
    if (b.dataset.sec === "plan") ui.tkPlanOpen = true;
    if (b.dataset.sec === "reception") ui.tkRecOpen = true;
    if (b.dataset.sec === "bulk") ui.tkBulkOpen = true;
    render();
    const x = document.querySelector(`.tk-sec[data-sec="${b.dataset.sec}"] > *`),
      toc = document.querySelector(".tk-toc");
    if (x) scrollTo(0, x.getBoundingClientRect().top + scrollY - (toc ? toc.offsetHeight + (parseFloat(getComputedStyle(toc).top) || 0) : 0) - 10);
  };
  A["tk-sec"] = (b) => {
    const cev = App.ev && App.ev(),
      tid = (ui.view === "taikai" && ui.taikaiId) || (cev && cev.taikai && cev.taikai.id) || ui.taikaiId;
    ui.tkSecOf = Object.assign({}, ui.tkSecOf, { [tid]: b.dataset.sec });
    // 左のメニューで選んだ欄は、折りたたまずに開いて出す
    if (b.dataset.sec === "plan") ui.tkPlanOpen = true;
    if (b.dataset.sec === "reception") ui.tkRecOpen = true;
    if (b.dataset.sec === "bulk") ui.tkBulkOpen = true;
    if (ui.view !== "taikai") return A["open-taikai"]({ dataset: { id: tid } });
    render();
    window.scrollTo(0, 0);
  };
  App.tkWrapKid = (e, inner) => {
    const t = info(e.taikai.id);
    return t ? `${tkNavHTML(t.id, e.id)}${shellHTML(t, null, e.id, inner)}` : inner;
  };
  /* 大会の画面・種目の画面のいちばん上: パンくず(はじめの画面 › 大会 › 種目)と、種目を切り替えるタブ */
  function tkNavHTML(tid, curId) {
    const t = info(tid);
    if (!t) return "";
    const cur = curId && t.kids.find((x) => x.id === curId);
    const crumb = `<nav class="tk-crumb" aria-label="いまの場所"><button class="link-btn" data-action="home">はじめの画面</button><span aria-hidden="true">›</span>${
      cur ? `<button class="link-btn" data-action="open-taikai" data-id="${esc(tid)}">${esc(t.name)}</button><span aria-hidden="true">›</span><b>${esc(cur.cat || cur.name)}</b>` : `<b>${esc(t.name)}</b>`
    }</nav>`;
    const tabs = `<div class="tabs tk-tabs" role="tablist"><button class="tab ${cur ? "" : "is-active"}" role="tab" data-action="open-taikai" data-id="${esc(tid)}">大会<span class="tk-tab-w">(実施種目の一覧)</span></button>${t.kids
      .map((x) => `<button class="tab ${cur && cur.id === x.id ? "is-active" : ""}" role="tab" data-action="open-event" data-id="${esc(x.id)}">${esc(x.cat || x.name)}<small>${x.mode === "league" ? "リーグ" : "トーナメント"}</small></button>`)
      .join("")}</div>`;
    return crumb + tabs;
  }
  /* 対戦方式設定(アサミと同じく、種目を作ったあとで決める)。組み合わせを作る前ならいつでも変えられる */
  const started = (e) => (e.mode === "tournament" ? !!e.bracket : (e.leagues || []).length > 0);
  function modeBarHTML(e) {
    const lock = started(e);
    const seg = (name, cur, items) => `<div class="seg" role="group">${items.map(([v, l]) => `<button class="${cur === v ? "on" : ""}" data-action="${esc(name)}" data-v="${esc(v)}" ${lock && cur !== v ? "disabled" : ""}>${l}</button>`).join("")}</div>`;
    return `<div class="tk-modebar"><span class="tk-mb-l">対戦方式</span>${seg("tk-mode", e.mode, [["tournament", "トーナメント"], ["league", "リーグ戦"]])}${
      e.type === "team" ? `<span class="tk-mb-l">団体戦の形</span><select class="select tk-fmt-sel" data-change="tk-fmt-sel" aria-label="団体戦の形" ${started(e) ? "disabled" : ""}>${Object.entries(Core.TEAM_FMT).map(([k, v]) => `<option value="${esc(k)}" ${e.teamFmt === k ? "selected" : ""}>${esc(v.label)}</option>`).join("")}</select><span class="faint tk-mb-n">試合の順: ${esc((Core.TEAM_FMT[e.teamFmt] || {}).flow || "")}</span><label class="check tk-cut"><input type="checkbox" data-change="tk-cut" ${e.tieCut !== false ? "checked" : ""}>勝ちが決まったら残りは打ち切り</label>${e.mode === "league" && e.tieCut !== false ? `<span class="faint tk-mb-n">リーグ戦の順位はマッチの差でも決まるので、打ち切ると順位が変わることがあります。要項で確かめてください。</span>` : ""}` : ""
    }${App.tkKidRestHTML ? App.tkKidRestHTML(e) : ""}${lock ? `<span class="faint tk-mb-n">組み合わせを作ったので変えられません。</span>${App.Store.foreign && App.Store.foreign(e.id) ? "" : ui.confirm === "tk-clear" ? `<div class="confirm tk-clear"><b>組み合わせを消しますか？</b><span>選手は残ります。入れた点数も消えます。${undoNote()}</span><button class="btn btn-del btn-sm" data-action="tk-clear-yes">消す</button><button class="btn btn-ghost btn-sm" data-action="cancel">やめる</button></div>` : `<button class="btn btn-secondary btn-sm" data-action="tk-clear">組み合わせを消して選び直す</button>`}` : ""}</div>`;
  }
  App.taikaiBackHTML = (e) => modeBarHTML(e);

  const setAll = (fn) => {
    const t = info(ui.taikaiId);
    if (!t) return;
    [...t.kids, ...(t.shell ? [t.shell] : [])].forEach((x) => {
      fn(x);
      App.Store.save(x);
    });
  };
  /* 見本の大会運営(結果入り): 男子シングルス(トーナメント・シード)、女子ダブルス(予選リーグ)、男子団体(1複2単)
     blank のときは、同じ名簿と組み合わせで結果だけ入れない(点数入力から決勝トーナメント・結果一覧までを自分で試す用。団体戦のオーダーも空) */
  function makeTaikaiSample(blank) {
    const tid = uid(),
      tname = blank ? "見本 新人戦 地区予選(試し入力用)" : "見本 新人戦 地区予選",
      venue = "中央総合体育館",
      date = Core.today(),
      evs = App.events(),
      out = [];
    const base = (extra) => Object.assign({ id: uid(), date, taikai: { id: tid, name: tname, venue }, createdAt: Date.now(), guestSample: App.isGuest ? App.isGuest() : false }, extra);
    out.push(Core.blankEvent(base({ mode: "league", type: "singles", name: tname, tkShell: true, cat: "" })));
    const SCH = ["桜ヶ丘", "青葉台", "若葉", "緑ヶ丘", "白樺", "朝日ヶ丘"];
    const FAM = ["佐藤", "鈴木", "高橋", "伊藤", "渡辺", "山本", "中村", "小林", "加藤", "吉田", "山田", "佐々木", "斎藤", "松本", "井上", "木村"];
    const GIV = ["大翔", "蓮", "悠真", "陽太", "湊", "樹", "颯", "蒼", "陸", "海斗", "律", "奏太", "健", "翼", "拓海", "優斗"];
    const GIVF = ["結衣", "陽菜", "葵", "凛", "芽依", "美咲", "紗希", "心春", "杏", "彩花", "莉子", "真央", "優奈", "七海", "千尋", "柚希"];
    let seedR = 7;
    const rnd = () => ((seedR = (seedR * 16807) % 2147483647) / 2147483647);
    // 15点・2ゲーム先取(3ゲームマッチ)。ときどき14-14からのデュース(16-14・17-15)
    const score = (strong) => {
      const deuce = rnd() < 0.12,
        win = deuce ? 16 + Math.floor(rnd() * 2) : 15,
        lose = deuce ? win - 2 : 4 + Math.floor(rnd() * 10);
      return strong ? [win, lose] : [lose, win];
    };
    // 1試合ぶんのゲーム(w=0 なら左が勝ち)。3割はファイナルゲームまで
    const match = (w) => (rnd() < 0.3 ? [score(w === 0), score(w !== 0), score(w === 0)] : [score(w === 0), score(w === 0)]);
    const result = (lvA, lvB) => (lvA + rnd() * 1.6 > lvB + rnd() * 1.6 ? 0 : 1);
    // 男子シングルス: 16人、シード4、3位決定戦。全部の結果入り
    const ms = Core.blankEvent(base({ mode: "tournament", type: "singles", name: `${tname} 男子シングルス`, cat: "男子シングルス", catOrder: 1, games: 3, points: 15, tThird: true }));
    for (let i = 0; i < 32; i++) ms.players.push({ id: "ms" + i, name: `${FAM[i % 16]} ${GIV[(i * 7 + Math.floor(i / 16) * 5) % 16]}`, kana: "", school: SCH[i % 6], level: 5 - Math.floor(i / 8), grade: 4 + (i % 2) });
    ["ms0", "ms1", "ms2", "ms3", "ms4", "ms5", "ms6", "ms7"].forEach((id, k) => (ms.seeds[id] = k + 1));
    App.makeBracket(ms);
    const pm = (e) => {
      const m = {};
      e.players.forEach((p) => (m[p.id] = p));
      return m;
    };
    const lv = pm(ms);
    for (let k = 0; k < (blank ? 0 : 200); k++) {
      const st = Core.bracketState(ms);
      const n = Core.bracketMatches(st).find((x) => !(x.o && x.o.winner) && x.a && x.a !== "?" && x.b && x.b !== "?");
      if (!n) break;
      match(result(lv[n.a].level, lv[n.b].level)).forEach((g, gi) => {
        Core.setBScore(ms, n, gi, 0, g[0]);
        Core.setBScore(ms, n, gi, 1, g[1]);
      });
    }
    out.push(ms);
    // 女子ダブルス: 8組を2つの予選リーグ。全部の結果入り(「順位一覧」から決勝トーナメントを作れる)
    const wd = Core.blankEvent(base({ mode: "league", type: "doubles", name: `${tname} 女子ダブルス`, cat: "女子ダブルス", catOrder: 2, games: 3, points: 15 }));
    for (let i = 0; i < 32; i++) wd.players.push({ id: "wd" + i, name: `${FAM[(i + 5) % 16]} ${GIVF[(i * 5 + Math.floor(i / 16) * 3) % 16]}`, kana: "", school: SCH[Math.floor(i / 2) % 6], level: 5 - Math.floor(i / 8), grade: 4 });
    for (let i = 0; i < 16; i++) wd.pairs.push({ id: "wp" + i, a: "wd" + 2 * i, b: "wd" + (2 * i + 1), level: 5 - Math.floor(i / 4) });
    wd.leagues = [0, 1, 2, 3].map((g) => ({ ids: [0, 1, 2, 3].map((k) => "wp" + (k % 2 ? 4 * k + 3 - g : 4 * k + g)) }));
    const lvp = {};
    wd.pairs.forEach((p) => (lvp[p.id] = p.level));
    if (!blank) wd.leagues.forEach((l) => {
      for (let i = 0; i < l.ids.length; i++)
        for (let j = i + 1; j < l.ids.length; j++) {
          const [a, b] = [l.ids[i], l.ids[j]],
            w = result(lvp[a], lvp[b]);
          match(w).forEach((g, gi) => {
            Core.setScore(wd, a, b, gi, 0, g[0]);
            Core.setScore(wd, a, b, gi, 1, g[1]);
          });
        }
    });
    out.push(wd);
    // 男子団体(1複2単): 4校×5人(いつもの名簿と同じく1人ずつ。同じ学校の選手が1チーム)。全部の結果入り
    const mt = Core.blankEvent(base({ mode: "tournament", type: "team", name: `${tname} 男子団体`, cat: "男子団体", catOrder: 3, games: 3, points: 15, teamFmt: "1d2s", subGames: 3, teamOrd: 2 })); // teamOrd: 試合は新しい並び(複→単1→単2)で入れる
    SCH.concat(["若松", "千歳"]).forEach((sc, i) => [0, 1, 2, 3, 4].forEach((k) => mt.players.push({ id: `mt${i}_${k}`, name: `${FAM[(i * 4 + k) % 16]} ${GIV[(i * 3 + k + 5) % 16]}`, kana: "", school: sc, level: Math.max(1, 5 - Math.floor(i / 2) - (k > 2 ? 1 : 0)), grade: 4 + (k % 2) })));
    Core.buildBracket(mt);
    const lvT = (t) => t.members.reduce((a, id) => a + (mt.players.find((p) => p.id === id) || { level: 3 }).level, 0);
    for (let k = 0; k < (blank ? 0 : 50); k++) {
      const n = Core.bracketMatches(Core.bracketState(mt)).find((x) => !(x.o && x.o.winner) && x.a && x.a !== "?" && x.b && x.b !== "?");
      if (!n) break;
      const emt = Core.entryMap(mt),
        ta = emt[n.a],
        tb = emt[n.b],
        w = result(lvT(ta) / 5, lvT(tb) / 5),
        close = rnd() < 0.5; // 2-1 の対戦(2番目の試合だけ負けたほうが取る)
      // 1複2単: 複 → 単1 → 単2 の順
      [
        [[ta.members[1], ta.members[2]], [tb.members[1], tb.members[2]]],
        [[ta.members[0]], [tb.members[0]]],
        [[ta.members[3]], [tb.members[3]]],
      ].forEach(([pa, pb], i) => {
        Core.tieSetPlayers(mt, n.a, n.b, i, 0, pa);
        Core.tieSetPlayers(mt, n.a, n.b, i, 1, pb);
        if (i === 2 && !close) return;
        const subW = close && i === 1 ? 1 - w : w;
        const gs = match(subW);
        gs.forEach((g, gi) => {
          Core.tieSetScore(mt, n.a, n.b, i, gi, 0, g[0]);
          Core.tieSetScore(mt, n.a, n.b, i, gi, 1, g[1]);
        });
      });
      Core.tieGames(mt, n.a, n.b).forEach(([x, y], i) => {
        Core.setBScore(mt, n, i, 0, x);
        Core.setBScore(mt, n, i, 1, y);
      });
    }
    out.push(mt);
    out.forEach((e) => {
      const ne = Core.migrate(e);
      evs[ne.id] = ne;
      App.Store.save(ne);
    });
    Object.assign(ui, { view: "taikai", taikaiId: tid, tkAdd: false, confirmDel: null, createMode: null });
    render();
    scrollTo(0, 0);
  }
  /* ---------- 選手ごとの試合一覧(大会の全部の実施種目から。名前と学校で同じ人を探す) ---------- */
  const pkey = (p) => `${(p.name || "").replace(/\s+/g, "")}|${(p.school || "").replace(/\s+/g, "")}`;
  function personMatches(tid, key) {
    return matchesOf(kids(tid), (e, em, pm) => new Set(Object.values(em).filter((x) => (x.ids || []).some((i) => pm[i] && pkey(pm[i]) === key)).map((x) => x.id)));
  }
  /* ペア・チーム(その実施種目だけ) */
  const entryMatches = (e, id) => matchesOf([e], () => new Set([id]));
  function matchesOf(evs, mineOf) {
    const out = [];
    evs.forEach((e) => {
      const em = Core.entryMap(e),
        pm = Core.playerMap(e);
      const mine = mineOf(e, em, pm);
      if (!mine.size) return;
      // g: 1ゲームずつの点数(a から見た向き)。自分から見た向き(自分の点が先)にして持つ
      const push = (a, b, o, label, num, k, g) => {
        const me = mine.has(a) ? a : b,
          op = me === a ? b : a,
          mg = (g || []).map((x) => (x && me !== a ? [x[1], x[0]] : x)),
          mo = o && me !== a ? Object.assign({}, o, { ga: o.gb, gb: o.ga, pa: o.pb, pb: o.pa }) : o;
        out.push({ cat: e.cat || e.name, eid: e.id, e, label, num, me: em[me], op: op && op !== "?" ? em[op] : null, o, sc: App.gameTexts ? App.gameTexts(e, mo, mg).join(" ") : "", court: (e.ct || {})[k] || "", won: o && o.winner ? o.winner === me : null });
      };
      if (e.mode === "tournament" && e.bracket) {
        const st = Core.bracketState(e);
        Core.bracketMatches(st).forEach((n) => {
          if (mine.has(n.a) || mine.has(n.b)) push(n.a, n.b, n.o, n.label, n.num, "b:" + n.mid, n.g);
        });
      } else if (e.mode === "league")
        e.leagues.forEach((l, li) =>
          Core.roundRobin(l.ids).forEach((r) =>
            r.pairs.forEach(([a, b]) => {
              if (mine.has(a) || mine.has(b)) push(a, b, Core.outcome(e, a, b), `${Core.letter(li)}リーグ`, null, "l:" + Core.keyOf(a, b), Core.gamesOf(e, a, b));
            })
          )
        );
    });
    return out;
  }
  App.tkPlayerHTML = (e0) => {
    if (!ui.tkP || (e0 && ui.tkPE && ui.tkPE !== e0.id)) return ""; // 開いたまま別の種目へ移ったときは出さない
    const e = (ui.tkPE && (App.events() || {})[ui.tkPE]) || e0;
    if (!e || e.mode === "practice") return "";
    const p = Core.playerMap(e)[ui.tkP] || Core.entryMap(e)[ui.tkP];
    if (!p) return "";
    const one = !Core.playerMap(e)[ui.tkP]; // ペア・チームは、その実施種目の試合だけ
    // 大会に入っていないリーグ戦・トーナメントは、その中の試合だけ
    const list = one || !e.taikai ? entryMatches(e, ui.tkP) : personMatches(e.taikai.id, pkey(p));
    const nw = list.filter((m) => m.won === true).length,
      nl = list.filter((m) => m.won === false).length;
    const row = (m) => `<div class="tkp-row ${m.won === true ? "win" : m.won === false ? "lose" : ""}"><span class="tkp-cat">${esc(m.cat)}</span><span class="tkp-lab">${m.num ? `第${m.num}試合 ` : ""}${esc(m.label)}${m.court ? ` · ${esc(Core.courtLabel(m.court))}` : ""}</span><span class="tkp-op">対 ${m.op ? esc(m.op.name) + `<small> ${esc(m.op.school || "")}</small>` : "(まだ決まっていません)"}</span><span class="tkp-res">${m.o && m.o.winner ? `${m.won ? "○ 勝ち" : "● 負け"} ${esc(m.sc)}` : "まだ"}</span></div>`;
    return `<div class="bmenu-bg" data-action="tk-player-close"></div><div class="bmenu tkp" role="dialog" aria-label="${esc(p.name)} の試合"><div class="bmenu-h"><b>${esc(p.name)}</b><span class="faint">${esc(p.school || "")}</span><button class="bmenu-x" data-action="tk-player-close" aria-label="閉じる">× 閉じる</button></div><p class="faint" style="margin:0">${one || !e.taikai ? `${esc(e.cat || e.name)}の試合` : "この大会の全部の実施種目の試合"}(${list.length})${nw + nl ? ` · <b class="tkp-wl">${nw}勝${nl}敗</b>` : ""}</p><div class="tkp-list">${list.map(row).join("") || `<p class="faint">まだ試合がありません(組み合わせを作ると出ます)。</p>`}</div></div>`;
  };
  App.personMatches = personMatches;

  /* ---------- 印刷・PDF(大会運営) ---------- */
  function printHTML(html) {
    if (window.claude && typeof window.claude.use === "function") return toast("claude.ai の中では印刷・PDF保存ができません。公開ページで開いて印刷してください");
    window.ppPrint(html);
  }
  App.printHTML = printHTML;
  const head = (t, sub) => `<div class="pp-head"><b>${esc(t.name)}</b><span>${esc(sub)}</span><span>${esc(t.date || "")}${t.venue ? ` ${esc(t.venue)}` : ""}</span></div>`;
  const nm = (x) => (x ? `${esc(x.name)}<small>${esc(x.school && x.school !== x.name ? x.school : "")}</small>` : ""); // 団体戦はチーム名=学校名なので学校を重ねない
  /* 実施種目ごとの上位(トーナメント: 優勝・準優勝・3位、リーグ: 各リーグの1〜3位) */
  function placesOf(e) {
    const em = Core.entryMap(e),
      out = [];
    if (e.mode === "tournament" && e.bracket) {
      const st = Core.bracketState(e),
        f = st.final,
        ch = st.champion && st.champion !== "?" ? st.champion : null,
        ru = f.real && f.o && f.o.winner ? (f.o.winner === f.a ? f.b : f.a) : null;
      out.push(["優勝", em[ch]], ["準優勝", em[ru]]);
      if (st.third) {
        const t = st.third;
        if (t.o && t.o.winner) out.push(["3位", em[t.o.winner]]);
        else out.push(["3位", null]);
      } else
        (st.rounds[st.K - 2] || []).filter((n) => n.real).forEach((n) => {
          // 不戦勝(相手がいない準決勝)には負けた人がいないので、3位の欄を作らない(「3位 まだ」が残っていた 12/24)
          const l = n.o && n.o.winner ? (n.o.winner === n.a ? n.b : n.a) : null;
          out.push(["3位", em[l]]);
        });
      const pl = st.place || {};
      [5, 6, 7, 8].forEach((k) => pl[k] && out.push([`${k}位`, em[pl[k]]]));
    } else if (e.mode === "league")
      e.leagues.forEach((l, li) => {
        const s = Core.standings(e, l);
        s.sorted.slice(0, 3).forEach((r) => out.push([`${Core.letter(li)}リーグ ${s.finished >= s.total && s.total ? (r.out ? "棄権" : r.rank + "位") : "(途中)"}`, r.p]));
      });
    return out;
  }
  /* 大会の結果一覧(詳細版): 種目ごとに全部の試合を1行ずつ。1ゲームずつの点数、団体戦は中の試合(ダブルス・シングルス)まで
     並びは練習試合の「対戦結果」のPDFと同じ(選手名 | 取ったゲーム数 | 点数 | 取ったゲーム数 | 選手名)。太字が勝ち */
  function detailRowsOf(e) {
    const em = Core.entryMap(e),
      rows = [];
    const add = (num, label, a, b, o, g) => rows.push({ num, label, A: a && a !== "?" ? em[a] : null, B: b && b !== "?" ? em[b] : null, aId: a, bId: b, o: o || {}, g: g || [] });
    if (e.mode === "tournament" && e.bracket) Core.bracketMatches(Core.bracketState(e)).forEach((n) => add(n.num, n.label, n.a, n.b, n.o, n.g));
    else if (e.mode === "league")
      e.leagues.forEach((l, li) => {
        let c = 0;
        Core.roundRobin(l.ids).forEach((r) => r.pairs.forEach(([a, b]) => add(`${Core.letter(li)}${++c}`, `${Core.letter(li)}リーグ`, a, b, Core.outcome(e, a, b), Core.gamesOf(e, a, b))));
      });
    return rows;
  }
  function detailHTML(t) {
    const team = (e) => e.type === "team";
    const nmCell = (x, win) =>
      `<td class="rs-nm${win ? " rs-w" : ""}">${x ? `<div>${esc(x.name)}</div>${x.school && x.school !== x.name ? `<small>${esc(x.school)}</small>` : ""}` : `<div class="rs-none">(まだ決まっていません)</div>`}</td>`;
    const gamesCell = (e, o, g) => {
      const gs = (g || []).slice(0, e.games).filter((x) => x && (x[0] != null || x[1] != null));
      if (o.wo && !gs.length) return `<span class="rs-g">${o.ret ? "途中棄権" : "不戦"}</span>`;
      /* 1ゲームずつ縦に「第1ゲーム 11 - 15」(練習試合の対戦結果と同じ形。しだ 12/26: 横に並ぶと見にくい) */
      if (gs.length)
        return `<span class="rs-gls">${gs.map(([x, y], i) => `<span class="rs-gl${e.games > 1 ? "" : " one"}">${e.games > 1 ? `<small>第${i + 1}ゲーム</small>` : ""}<b>${x ?? ""}</b><i>-</i><b>${y ?? ""}</b></span>`).join("")}${o.wo ? `<span class="rs-gx">途中棄権</span>` : o.cut ? `<span class="rs-gx">打ち切り</span>` : ""}</span>`;
      return o.winner ? `<span class="rs-g">勝敗のみ</span>` : `<span class="rs-yet">まだ</span>`;
    };
    const cnt = (o, side) => (o.winner ? (side ? o.gb : o.ga) ?? "" : "");
    const body = t.kids
      .map((e) => {
        const rows = detailRowsOf(e);
        if (!rows.length) return `<h3 class="tk-ph">${esc(e.cat || e.name)}</h3><p class="rs-note">まだ組み合わせがありません。</p>`;
        const places = placesOf(e).filter(([, x]) => x);
        const plHTML = places.length ? `<p class="tkd-pl">${places.map(([k, x]) => `<span><b>${esc(k)}</b> ${esc(x.name)}${x.school && x.school !== x.name ? `(${esc(x.school)})` : ""}</span>`).join("")}</p>` : "";
        if (team(e)) return `<h3 class="tk-ph">${esc(e.cat || e.name)} <small>${e.mode === "league" ? "リーグ戦" : "トーナメント"}</small></h3>${plHTML}<div class="tkd-boxes">${rows.map((r) => tieBoxHTML(e, r)).join("")}</div>`;
        let tb = "";
        rows.forEach((r) => {
          const w = r.o.winner;
          tb += `<tr class="rs-m"><td class="rs-no">${esc(r.num ?? "")}</td><td class="rs-kind">${esc(r.label || "")}</td>${nmCell(r.A, w && w === r.aId)}<td class="rs-c${w && w === r.aId ? " rs-w" : ""}">${cnt(r.o, 0)}</td><td class="rs-gs">${gamesCell(e, r.o, r.g)}</td><td class="rs-c${w && w === r.bId ? " rs-w" : ""}">${cnt(r.o, 1)}</td>${nmCell(r.B, w && w === r.bId)}</tr>`;
        });
        return `<h3 class="tk-ph">${esc(e.cat || e.name)} <small>${e.mode === "league" ? "リーグ戦" : "トーナメント"}</small></h3>${plHTML}<table class="rs-table tkd"><colgroup><col class="c-no"><col class="c-kind"><col class="c-nm"><col class="c-c"><col class="c-gs"><col class="c-c"><col class="c-nm"></colgroup><thead><tr><th>試合</th><th>回戦</th><th>選手名(学校)</th><th colspan="3">結果</th><th>選手名(学校)</th></tr></thead><tbody>${tb}</tbody></table>`;
      })
      .join("");
    return `<div class="pp tk-print tkd-print">${head(t, "大会の結果一覧(詳細)")}${body}<p class="rs-note">数字は取ったゲーム数(団体戦は勝った試合の数)、まん中は1ゲームずつの点数(左から見た点、上から第1ゲーム)。太字が勝ち。</p></div>`;
  }
  App.tkDetailRows = detailRowsOf;
  /* 団体戦の1対戦の枠: 上に「第○試合 準決勝」、学校名と 3-0、下に中の試合(選手・取ったゲーム数・1ゲームずつの点数) */
  function tieBoxHTML(e, r) {
    const w = r.o.winner,
      wa = w && w === r.aId,
      wb = w && w === r.bId;
    const subs = r.A && r.B ? Core.tieOf(e, r.aId, r.bId) : [];
    const pl = (ps) => (ps || []).filter(Boolean).map((n) => `<div>${esc(n)}</div>`).join("") || `<div class="rs-none">—</div>`;
    const gs = (x) => {
      const g = (x.g || []).slice(0, e.subGames === 1 ? 1 : 3).filter((y) => y && (y[0] != null || y[1] != null));
      if (x.o.wo) return g.map(([a, b]) => `<div>${a ?? ""}-${b ?? ""}</div>`).join("") + `<div>${x.o.ret ? "途中棄権" : "不戦"}</div>`;
      const sc = g.map(([a, b]) => `<div>${a ?? ""}-${b ?? ""}</div>`).join("");
      // 打ち切り: 本部が途中で止めた試合と、勝ちが決まって行わなかった残りの試合。空欄だと「まだ」に見えるので書く
      if (x.cut || (!g.length && !x.o.winner && w && e.tieCut !== false)) return sc + "<div>打ち切り</div>";
      return sc || (x.o.winner ? "<div>勝敗のみ</div>" : "");
    };
    const rows = subs
      .map((x) => {
        const sw = x.o.winner;
        return `<tr><th>${esc(x.label)}</th><td class="tkd-nm${sw === "a" ? " rs-w" : ""}">${pl(x.pa)}</td><td class="tkd-c${sw === "a" ? " rs-w" : ""}">${sw ? x.o.ga : ""}</td><td class="tkd-g">${gs(x)}</td><td class="tkd-c${sw === "b" ? " rs-w" : ""}">${sw ? x.o.gb : ""}</td><td class="tkd-nm${sw === "b" ? " rs-w" : ""}">${pl(x.pb)}</td></tr>`;
      })
      .join("");
    const nm = (x, win) => `<b class="${win ? "rs-w" : ""}">${x ? esc(x.name) : "(まだ決まっていません)"}</b>`;
    return `<div class="tkd-box"><div class="tkd-bh"><span>${esc(e.cat || e.name)} ${typeof r.num === "number" ? `第${r.num}試合` : esc(r.num || "")}</span><span>${esc(r.label || "")}</span></div><div class="tkd-vs">${nm(r.A, wa)}<span class="tkd-tot">${w ? `${r.o.ga}<i>−</i>${r.o.gb}` : "対"}</span>${nm(r.B, wb)}</div>${rows ? `<table class="tkd-sub"><tbody>${rows}</tbody></table>` : ""}</div>`;
  }
  /* リーグ戦の星取表(1リーグ1つ)。縦と横に同じ並びの名前、マスに ○× と点数(左の人から見た点)、右に勝敗・得失・順位。自分どうしのマスは斜線(しだ 1/2)
     6人(組)からは上の名前を名字だけに、11からはマスを○×とゲーム数だけにして1枚に収める(1ゲームずつの点数は詳細版に出る)
     blank: 始まる前に貼る白い表。結果を入れてあっても書かず、マスに試合の番号、下に試合の順番を出す(しだ 1/2) */
  function hoshiHTML(e, l, li, blank) {
    const s = Core.standings(e, l),
      em = Core.entryMap(e),
      ids = l.ids.filter((id) => em[id]),
      n = ids.length,
      team = e.type === "team",
      rowOf = {};
    s.rows.forEach((r) => (rowOf[r.id] = r));
    const sch = (p) => (p.school && p.school !== p.name ? `<small>${esc(p.school)}</small>` : ""),
      names = (p) => (p.names && p.names.length ? p.names : [p.name]).map((x) => `<span>${esc(x)}</span>`).join(""),
      short = (p) => (p.names && p.names.length && !team ? p.names : [p.name]).map((x) => `<span>${esc(team ? x : String(x).trim().split(/\s+/)[0])}</span>`).join("");
    // 試合の番号(A1、A2…)と順番。試合の進行・詳細版と同じ
    const noOf = {};
    let c = 0,
      order = "";
    if (blank) {
      const days = Core.splitDays(Core.roundRobin(l.ids), e.maxPerDay),
        nmO = (id) => (em[id].names && em[id].names.length && !team ? em[id].names : [em[id].name]).map((x) => (team ? x : String(x).trim().split(/\s+/)[0])).join("・"),
        len = Math.max(...ids.map((id) => nmO(id).length)),
        cols = n > 10 ? 6 : len > 6 ? 2 : len < 4 ? 4 : 3, // 名前の長さで、順番を何列に並べるか
        side = (id) => `<b class="hs-no">${ids.indexOf(id) + 1}</b>${n > 10 ? "" : `<span>${esc(nmO(id))}</span>`}`;
      order = days
        .map(
          (d, di) =>
            `<p class="hs-oh">試合の順番${days.length > 1 ? ` ${di + 1}日目` : ""}</p><div class="hs-or hs-o${cols}">${d
              .flatMap((r) => r.pairs)
              .map(([a, b]) => ((noOf[Core.keyOf(a, b)] = `${Core.letter(li)}${++c}`), em[a] && em[b] ? `<div><i>${esc(noOf[Core.keyOf(a, b)])}</i>${side(a)}<em>対</em>${side(b)}</div>` : ""))
              .join("")}</div>`
        )
        .join("");
    }
    const cell = (a, b) => {
      if (a === b) return `<td class="hs-self"><svg viewBox="0 0 10 10" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0L10 10"/></svg></td>`;
      if (blank) return `<td class="hs-w"><small>${esc(noOf[Core.keyOf(a, b)])}</small></td>`;
      const o = Core.outcome(e, a, b);
      if (!o.winner) return "<td></td>";
      const ts = App.gameTexts(e, o, Core.gamesOf(e, a, b)),
        cnt = e.games > 1 && !team && !o.wo && !o.cut && !o.quick;
      if (n > 10 && cnt) ts.length = 0;
      return `<td><b class="hs-mk">${o.winner === a ? "○" : "×"}${cnt ? `<i>${esc(o.ga)}-${esc(o.gb)}</i>` : ""}</b><div class="hs-g${team ? " hs-t" : ""}">${ts.map((t) => `<span>${esc(t)}</span>`).join("")}</div></td>`;
    };
    const pairsOf = (r) => (team ? [[r.gw, r.gl], [r.pf, r.pa], [r.tf, r.ta]] : [[r.gw, r.gl], [r.pf, r.pa]]),
      body = ids
        .map((a, i) => {
          const r = rowOf[a];
          return `<tr><th class="hs-n"><div><b class="hs-no">${i + 1}</b><div class="hs-nm">${names(em[a])}${sch(em[a])}</div></div></th>${ids.map((b) => cell(a, b)).join("")}<td class="hs-wl">${r.played && !blank ? `${r.w}勝${r.l}敗` : ""}</td>${pairsOf(r).map(([x, y]) => `<td class="hs-df">${r.played && !blank ? `${x > y ? "+" : ""}${x - y}<small>${x}-${y}</small>` : ""}</td>`).join("")}<td class="hs-rk">${blank ? "" : r.out ? "<small>棄権</small>" : s.total && s.finished >= s.total ? r.rank : ""}</td></tr>`;
        })
        .join("");
    return `<div class="hs-box${n > 5 ? " hs-many" : ""}${n > 10 ? " hs-xl" : ""}${blank ? " hs-bl" : ""}"><h3 class="tk-ph">${esc(e.cat || "")} ${Core.letter(li)}リーグ <small>${blank ? `全${s.total}試合` : `${s.finished}/${s.total}試合`}</small></h3><table class="tk-pt hs"><thead><tr><th class="hs-n"></th>${ids.map((id, i) => `<th class="hs-h"><b class="hs-no">${i + 1}</b>${n > 5 ? short(em[id]) : names(em[id]) + sch(em[id])}</th>`).join("")}<th class="hs-wl">勝敗</th>${Core.diffHeads(e).map((h) => `<th class="hs-df">${esc(h).replace("得失", "得失<br>")}</th>`).join("")}<th class="hs-rk">順位</th></tr></thead><tbody>${body}</tbody></table>${!blank && s.lots && s.finished >= s.total ? `<p class="rs-note">同じ順位は抽選で決めます。</p>` : ""}${n > 8 ? `</div>${order}` : `${order}</div>`}`; // 人数の多いリーグは、順番だけ次の紙に送れるように
  }
  /* 団体戦の、対戦ごとの箱だけの紙。詳細版と同じ箱。中の試合(ダブルス・シングルス)の点数が1つも入っていない対戦は、表に勝ち数が出ているので箱は作らない */
  function tiesHTML(e, t) {
    const rows = detailRowsOf(e).filter((r) => r.A && r.B && Core.tieOf(e, r.aId, r.bId).some((x) => x.o.started || x.o.winner));
    if (!rows.length) return "";
    let body = "";
    for (let i = 0; i < rows.length; i += 2) body += `<div class="tkd-boxes">${rows.slice(i, i + 2).map((r) => tieBoxHTML(e, r)).join("")}</div>`;
    return `<div class="tkb-page"><div class="pp tk-print tkd-print">${head(t, `${e.cat || e.name} 対戦ごとの結果`)}${body}<p class="rs-note">大きい数字は勝った試合の数、まん中は1ゲームずつの点数(左から見た点、上から第1ゲーム)。太字が勝ち。</p></div></div>`;
  }
  const hasLeague = (e) => e.mode === "league" && e.leagues && e.leagues.some((l) => l.ids.length);
  /* リーグ戦の種目1つ分の紙(星取表)。blank: 始まる前に貼る白い表 */
  function leaguePageHTML(e, t, blank) {
    if (!hasLeague(e)) return "";
    const who = e.type === "doubles" ? "組" : e.type === "team" ? "チーム" : "人";
    return `<div class="tkb-page"><div class="pp tk-print">${head(t, `${e.cat || e.name} リーグ戦${blank ? "" : "の結果"}`)}<p class="hs-nt">${blank ? `マスには、左の${who}から見た結果(○ 勝ち、× 負け)と点数を書きます。右下の小さい字は試合の番号です。` : `マスは、左の${who}から見た結果です(○ 勝ち、× 負け)。`}</p>${e.leagues.map((l, li) => (l.ids.length ? hoshiHTML(e, l, li, blank) : "")).join("")}</div></div>`;
  }
  /* 大会の結果の表(しだ 1/2): 種目の形に合わせて、トーナメントは点数と勝ち上がりの線が入った表、リーグ戦は星取表、団体戦はそのあとに対戦ごとの箱。
     前は1枚目が上位の一覧で、トーナメント表が2枚目からだった。上位は詳細版のPDFと画面の結果一覧に出る */
  function bracketsHTML(t) {
    return t.kids
      .map((e) => {
        let h = "";
        if (e.mode === "tournament" && e.bracket) h = App.bracketPageHTML(e, t); // 画面のトーナメント表と同じ形(しだ 12/22)
        else h = leaguePageHTML(e, t);
        return h && e.type === "team" ? h + tiesHTML(e, t) : h;
      })
      .join("");
  }
  /* 画面の結果一覧: 実施種目ごとの上位と、全部の試合。名前を押すと、その人(ペア・チーム)の試合と勝ち負け */
  function resScreenHTML(t) {
    const btn = (e, id, name) => `<button class="tkx-n" data-action="tk-player" data-id="${esc(id)}" data-eid="${esc(e.id)}">${esc(name)}</button>`;
    const who = (e, x) => {
      if (!x) return `<i class="faint">まだ</i>`;
      const sch = x.school && x.school !== x.name ? `<small>${esc(x.school)}</small>` : "";
      if (x.kind === "pair" && x.names) return `<span class="tkx-pair">${(x.ids || []).map((pid, i) => btn(e, pid, x.names[i] || "")).join("<i>・</i>")}</span>${sch}`;
      return btn(e, x.id, x.name) + sch;
    };
    const evHTML = (e) => {
      const rows = detailRowsOf(e),
        places = placesOf(e),
        done = rows.filter((r) => r.o.winner).length;
      const row = (r) => {
        const w = r.o.winner,
          ts = App.gameTexts ? App.gameTexts(e, r.o, r.g) : [];
        // 団体戦の中の試合の選手: 学校(チーム)と名前から選手をさがして押せるようにする
        const mem = (x, ns) => (ns || []).filter(Boolean).map((n) => { const i = (x.members || []).indexOf(n); return i < 0 ? esc(n) : btn(e, x.ids[i], n); }).join("・");
        const subs =
          e.type === "team" && r.A && r.B
            ? Core.tieOf(e, r.aId, r.bId)
                .filter((x) => x.o.started)
                .map((x) => `<div class="tkx-sub"><span>${esc(x.label)}</span><span class="${x.o.winner === "a" ? "w" : ""}">${mem(r.A, x.pa)}</span><b>${esc((x.g || []).filter((y) => y && (y[0] != null || y[1] != null)).map(([a, b]) => `${a ?? ""}-${b ?? ""}`).join(" ")) || (x.o.wo ? "不戦" : "")}</b><span class="${x.o.winner === "b" ? "w" : ""}">${mem(r.B, x.pb)}</span></div>`)
                .join("")
            : "";
        return `<div class="tkx-m${w ? " is-done" : ""}"><span class="tkx-no">${typeof r.num === "number" ? `第${r.num}試合 ` : ""}${esc(r.label || "")}</span><div class="tkx-vs"><span class="tkx-a${w && w === r.aId ? " w" : ""}">${w && w === r.aId ? "<em>○</em>" : ""}${who(e, r.A)}</span><span class="tkx-sc">${ts.length ? ts.map((x) => `<b>${esc(x)}</b>`).join("") : `<i class="faint">${w ? "勝ち" : "まだ"}</i>`}</span><span class="tkx-b${w && w === r.bId ? " w" : ""}">${w && w === r.bId ? "<em>○</em>" : ""}${who(e, r.B)}</span></div>${subs}</div>`;
      };
      const open = !!(ui.tkxOpen || {})[e.id];
      return `<div class="tkx-ev"><div class="tkx-h"><b>${esc(e.cat || e.name)}</b><span class="tk-how">${e.mode === "league" ? "リーグ戦" : "トーナメント"}</span><span class="faint">試合 ${done}/${rows.length}</span></div>${
        places.length ? `<div class="tkx-pl">${places.map(([k, x]) => `<div class="tkx-p"><b>${esc(k)}</b><span>${who(e, x)}</span></div>`).join("")}</div>` : `<p class="faint" style="margin:0">まだ組み合わせがありません。</p>`
      }${rows.length ? `<details class="tkx-all" data-tkx="${esc(e.id)}" ${open ? "open" : ""}><summary>全部の試合を見る(${rows.length})</summary><div class="tkx-ms">${rows.map(row).join("")}</div></details>` : ""}</div>`;
    };
    return `<section class="card stack tkx"><div class="card-head" style="margin:0"><div><h2 style="margin:0">結果一覧</h2><p class="faint" style="margin:4px 0 0">選手の名前を押すと、その選手が誰と対戦して、勝ったか負けたかが出ます。</p></div><div class="row"><button class="btn btn-secondary btn-sm" data-action="tk-print-results">結果の表(PDF)</button><button class="btn btn-secondary btn-sm" data-action="tk-print-detail">結果の詳細(PDF)</button></div></div>${t.kids.map(evHTML).join("")}</section>`;
  }
  App.tkResultsHTML = resScreenHTML;
  App.tkDetailHTML = detailHTML;
  App.tkBracketsHTML = bracketsHTML;
  document.addEventListener(
    "toggle",
    (ev) => {
      const d = ev.target;
      if (d && d.dataset && d.dataset.tkx) (ui.tkxOpen = ui.tkxOpen || {})[d.dataset.tkx] = d.open;
    },
    true
  );
  /* 学校ごとの参加者一覧(実施種目ごとの出場数と、のべ人数・実人数) */
  function schoolsHTML(t) {
    const sch = {};
    t.kids.forEach((e, ki) => {
      Core.entries(e).forEach((x) => {
        const pm = Core.playerMap(e);
        const schools = [...new Set((x.ids || []).map((i) => (pm[i] ? (pm[i].school || "").trim() : "")).filter(Boolean))];
        (schools.length ? schools : ["(学校なし)"]).forEach((sc) => {
          const r = (sch[sc] = sch[sc] || { per: {}, people: new Set() });
          r.per[ki] = (r.per[ki] || 0) + 1;
        });
        (x.ids || []).forEach((i) => {
          const p = pm[i];
          if (p) {
            const sc = (p.school || "").trim() || "(学校なし)";
            const r = (sch[sc] = sch[sc] || { per: {}, people: new Set() });
            const k = pkey(p);
            r.people.add(k);
            // 名前の一覧: 選手ごとに、どの種目に出るか(ダブルスはペアの相手の名前)
            const who = ((r.who = r.who || {})[k] = r.who[k] || { name: p.name || "", kana: p.kana || "", grade: p.grade || 0, ev: {} });
            if (!who.grade && p.grade) who.grade = p.grade;
            const mate = x.kind === "pair" ? pm[(x.ids || []).find((j) => j !== i)] : null;
            who.ev[ki] = mate ? { name: mate.name || "", school: (mate.school || "").trim() !== (p.school || "").trim() ? (mate.school || "").trim() : "" } : true;
          }
        });
      });
    });
    const names = Object.keys(sch).sort((a, b) => a.localeCompare(b, "ja"));
    const unit = (e) => (e.type === "team" ? "チーム" : e.type === "doubles" ? "組" : "人");
    const tot = t.kids.map((e, ki) => names.reduce((s, n) => s + (sch[n].per[ki] || 0), 0));
    return `<div class="pp tk-print">${head(t, "学校ごとの参加者一覧")}<table class="tk-pt tks"><thead><tr><th>学校・チーム</th>${t.kids.map((e) => `<th>${esc(e.cat || e.name)}<small>(${unit(e)})</small></th>`).join("")}<th>選手の数</th></tr></thead><tbody>${names
      .map((n) => `<tr><th>${esc(n)}</th>${t.kids.map((e, ki) => `<td>${sch[n].per[ki] || ""}</td>`).join("")}<td><b>${sch[n].people.size}</b></td></tr>`)
      .join("")}</tbody><tfoot><tr><th>合計</th>${tot.map((v) => `<td><b>${v}</b></td>`).join("")}<td><b>${names.reduce((s, n) => s + sch[n].people.size, 0)}</b></td></tr></tfoot></table><p class="rs-note">数は、その学校の出場数(シングルス=人、ダブルス=組、団体=チーム)。ダブルスで2校の組は両方の学校に数えます。「選手の数」は、その学校の選手の実人数(かけもちは1人)。</p>${names.map((n) => whoHTML(t, n, sch[n])).join("")}</div>`;
  }
  /* 学校ごとの選手の名前(出る種目に ○、ダブルスはペアの相手の名前) */
  function whoHTML(t, n, r) {
    const ps = Object.values(r.who || {}).sort((a, b) => (b.grade || 0) - (a.grade || 0) || (a.kana || a.name).localeCompare(b.kana || b.name, "ja")); // 学年の上から、名前順
    if (!ps.length) return "";
    const g = ps.some((p) => p.grade);
    const cell = (v) => (!v ? "" : v === true ? "○" : `${esc(v.name)}${v.school ? `<small>${esc(v.school)}</small>` : ""}`);
    return `<div class="tk-who"><h3 class="tk-ph">${esc(n)} <small>${ps.length}人</small></h3><table class="tk-pt tk-pw"><thead><tr><th>名前</th>${g ? "<th>学年</th>" : ""}${t.kids.map((e) => `<th>${esc(e.cat || e.name)}${e.type === "doubles" ? "<small>(ペア)</small>" : ""}</th>`).join("")}</tr></thead><tbody>${ps
      .map((p) => `<tr><th>${esc(p.name)}</th>${g ? `<td>${esc(Core.gradeLabel(p.grade))}</td>` : ""}${t.kids.map((e, ki) => `<td>${cell(p.ev[ki])}</td>`).join("")}</tr>`)
      .join("")}</tbody></table></div>`;
  }
  /* リーグ戦の順位表(この実施種目) */
  function leagueHTML(e, t) {
    return `<div class="pp tk-print">${head(t || { name: e.name, date: e.date }, `${e.cat || ""} 順位表`)}${e.leagues
      .map((l, li) => {
        const s = Core.standings(e, l);
        return `<h3 class="tk-ph">${Core.letter(li)}リーグ <small>${s.finished}/${s.total}試合</small></h3><table class="tk-pt"><thead><tr><th>順位</th><th>名前</th><th>学校・チーム</th><th>勝敗</th>${Core.diffHeads(e).map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${s.sorted
          .map((r) => `<tr><td>${s.finished ? r.rank : "—"}</td><td><b>${esc(r.p.name)}</b></td><td>${esc(r.p.school || "")}</td><td>${r.w}勝${r.l}敗</td>${Core.diffVals(e, r).map((v) => `<td>${v >= 0 ? "+" : ""}${v}</td>`).join("")}</tr>`)
          .join("")}</tbody></table>`;
      })
      .join("")}</div>`;
  }
  App.tkLeaguePrintBtn = (e) => (e.taikai && e.mode === "league" && e.leagues.length ? `<button class="btn btn-secondary btn-sm" data-action="tk-print-league">順位表をPDFにする</button>` : "");
  App.pkey = pkey;
  Object.assign(A, {
    "tk-print-results": () => {
      const t = info(ui.taikaiId);
      if (!t) return;
      const h = bracketsHTML(t);
      if (h) printHTML(h);
      else toast("まだ組み合わせがありません。実施種目の画面で、トーナメント表かリーグを作ってください");
    },
    // 始まる前に貼る、リーグの白い表(リーグ戦の種目を全部)
    "tk-print-hoshi-blank": () => {
      const t = info(ui.taikaiId);
      if (t) printHTML(t.kids.map((e) => leaguePageHTML(e, t, true)).join(""));
    },
    "tk-print-detail": () => {
      const t = info(ui.taikaiId);
      if (t) printHTML(detailHTML(t));
    },
    // 印刷・PDFの欄から: タイムテーブル(と公式練習)の欄を開いて、そこへ動く(公式練習の割り当てを確かめてから印刷できるように)
    "tk-plan-go": () => {
      A["tk-sec"]({ dataset: { sec: "plan" } });
      // スマホ幅では欄が縦に全部並ぶので、タイムテーブルの欄まで動かす
      setTimeout(() => {
        const d = document.querySelector("details[data-plan]");
        if (d && d.scrollIntoView && d.getBoundingClientRect().top > innerHeight * 0.6) d.scrollIntoView({ block: "start" });
      }, 40);
    },
    "tk-print-schools": () => {
      const t = info(ui.taikaiId);
      if (t) printHTML(schoolsHTML(t));
    },
    "tk-print-league": () => {
      const e = App.ev();
      if (e) printHTML(leagueHTML(e, e.taikai ? info(e.taikai.id) : null));
    },
    "tk-player": (b) => {
      ui.tkP = b.dataset.id;
      ui.tkPE = b.dataset.eid || null;
      ui.bmenu = null; // 試合のメニューから名前を押したときは、メニューを閉じて選手の一覧だけにする
      render();
    },
    "tk-player-close": () => {
      ui.tkP = null;
      ui.tkPE = null;
      render();
    },
    "sample-taikai": (b) => makeTaikaiSample(!!(b && b.dataset.blank)),
    // 当日いちばん使う「試合の進行」は下の方にあるので、上から1回で行けるように
    "tk-jump-run": () => {
      const el = document.querySelector(".run");
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    },
    "tk-share": () => {
      const t = info(ui.taikaiId);
      if (!t || !t.shell) return;
      App.setCurrent(t.shell.id);
      A["share-open"]();
    },
    "tk-coach": () => {
      const t = info(ui.taikaiId);
      if (!t || !t.shell) return;
      App.setCurrent(t.shell.id);
      A["coach-open"]();
    },
    "open-taikai": (b) => {
      const sh = shellOf(b.dataset.id);
      if (sh) App.setCurrent(sh.id);
      Object.assign(ui, { view: "taikai", taikaiId: b.dataset.id, confirmDel: null, tkAdd: false, tkDel: false, createMode: null });
      App.seenReset && App.seenReset();
      render();
      scrollTo(0, 0);
    },
    /* 組み合わせだけを消す(選手・設定は残す)。対戦方式を選び直せるようにする。12/31 */
    "tk-clear": () => {
      ui.confirm = "tk-clear";
      render();
    },
    "tk-clear-yes": () => {
      const e = App.ev();
      ui.confirm = null;
      if (!e || !started(e) || (App.Store.foreign && App.Store.foreign(e.id))) return render();
      Object.assign(e, { bracket: null, leagues: [], results: {}, tie: {}, ct: {}, lv: {} });
      ui.league = null;
      ui.bmatch = null;
      App.Store.save(e);
      App.ui.tab = "players";
      render();
      toast("組み合わせを消しました。選手はそのままです");
    },
    "tk-mode": (b) => {
      const e = App.ev();
      if (!e || started(e) || e.mode === b.dataset.v) return;
      e.mode = b.dataset.v === "league" ? "league" : "tournament";
      e.leagues = [];
      e.bracket = null;
      if (e.mode === "league") e.seeds = {};
      // 団体戦: リーグ戦は順位に「マッチの差」を使う(BWF 一般競技規程 16.3)ので、初めは最後まで行う。トーナメントは打ち切り(12/25)
      const cutNote = e.type === "team" ? ((e.tieCut = e.mode !== "league"), e.tieCut ? "。勝ちが決まったら残りは打ち切りにします" : "。順位にマッチの差を使うので、勝ちが決まっても残りの試合を最後まで行います") : "";
      App.Store.save(e);
      App.ui.tab = "players";
      render();
      toast(`対戦方式を「${e.mode === "league" ? "リーグ戦" : "トーナメント"}」にしました${cutNote}`);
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
      ui.tkDel = false;
      delTaikai(ui.taikaiId);
      Object.assign(ui, { view: "home", taikaiId: null });
      render();
      toast("大会を消しました");
    },
    /* はじめの画面(続きから)の大会のカードから削除 */
    "tk-del-home": (b) => {
      ui.tkDelHome = b.dataset.id;
      App.seenReset && App.seenReset(); // 「一覧から外す」の確かめと同時に開かない
      render();
    },
    "tk-del-home-no": () => {
      ui.tkDelHome = null;
      render();
    },
    "tk-del-home-yes": (b) => {
      ui.tkDelHome = null;
      delTaikai(b.dataset.id);
      render();
      toast("大会を消しました");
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
    "tk-fmt-sel": (el) => A["tk-fmt"]({ dataset: { v: el.value } }),
    "tk-cut": (el) => {
      const e = App.ev();
      if (!e || e.type !== "team") return;
      e.tieCut = !!el.checked;
      App.Store.save(e);
      render();
      toast(e.tieCut ? "勝ちが決まったら、残りの試合は打ち切りにします" : "勝ちが決まっても、残りの試合を最後まで行います");
    },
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
