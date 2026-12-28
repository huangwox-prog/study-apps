  // ---- src/base/50-event.js: 作ったものの画面(見出し・タブ)。前の app-base.js を分けたもの(build で 00〜90 を順につなげて1つにもどす) ----
  /* ============ 作ったものの画面 ============ */
  function tabsFor(e) {
    if (e.mode === "practice")
      return [
        ["players", "選手"],
        ["rounds", "対戦(回転ごと)"],
        ["pstats", "成績"],
      ];
    if (e.mode === "tournament")
      return [
        ["players", isDbl(e) ? "ペア" : "選手"],
        ["bracket", "トーナメント"],
      ];
    return [
      ["players", isDbl(e) ? "ペア" : "選手"],
      ["leagues", "リーグ分け"],
      ["matches", "試合と結果"],
      ["overview", "順位一覧"],
    ];
  }
  /* はじめての人だけ: 練習試合の中で「名簿 → ランク → 回転」の今いる場所と、次にやることを1つだけ出す。
     ほかに回転を作ったことがある人には出さない。回転を作り終えるか、× で、もう出ない */
  const guideShown = new Set();
  function guideHTML(e) {
    if (e.mode !== "practice" || Store.foreign(e.id) || App.lsGet("nico-guide-off")) return "";
    if (e.practice.rounds.length) {
      if (guideShown.has(e.id)) App.lsSet("nico-guide-off", "1");
      return "";
    }
    const veteran = Object.values(events).some(
      (x) => x && x.id !== e.id && !Store.foreign(x.id) && !App.isSampleEv(x) && ((x.practice && x.practice.rounds.length) || Core.totals(x).total > 0)
    );
    if (veteran) return "";
    guideShown.add(e.id);
    const step = e.players.length < 2 ? 1 : App.lsGet("nico-guide-rank:" + e.id) ? 3 : 2;
    const dot = (k, name) =>
      k < step
        ? `<li class="gd-done"><span class="gd-dot"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7"/></svg></span>${name}</li>`
        : k === step
          ? `<li class="gd-now" aria-current="step"><span class="gd-dot">${k}</span>${name}</li>`
          : `<li><span class="gd-dot">${k}</span>${name}</li>`;
    const msg =
      step === 1
        ? ["まずは、選手を登録します", "下の「選手」で、名前と学校を入れてください。Excelからまとめて貼ることもできます(1行に1人)。", ""]
        : step === 2
          ? [
              "次は、ランクを付けます",
              "強さの目安を1〜5で押してください(5がいちばん強い)。迷ったら、そのままで大丈夫です。選手には見えません。",
              `<button class="btn btn-primary" data-action="guide-rank">ランクを付け終わった</button>`,
            ]
          : ui.tab === "rounds"
            ? ["最後に、1回転目を作ります", "下の「同じ学校でペアを自動作成」を押すと、出る人が決まります。そのあと、いちばん下の「1回転目を作成」を押してください。", `<button class="btn btn-primary" data-action="guide-rounds">作るところへ</button>`]
            : ["最後に、1回転目を作ります", "「対戦(回転ごと)」を開いて、「1回転目を作る」を押してください。", `<button class="btn btn-primary" data-action="guide-rounds">対戦を開く</button>`];
    return `<section class="guide" aria-label="はじめての方への道しるべ"><ol class="gd-steps">${dot(1, "選手登録")}<li class="gd-line${step > 1 ? " is-done" : ""}" aria-hidden="true"></li>${dot(2, "ランク")}<li class="gd-line${step > 2 ? " is-done" : ""}" aria-hidden="true"></li>${dot(3, "回転")}</ol>
    <div class="gd-msg"><b>${msg[0]}</b><span>${msg[1]}</span></div>${msg[2]}<button class="gd-x" data-action="guide-off" aria-label="道しるべを閉じる"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></section>`;
  }
  App.A["guide-rank"] = () => {
    const e = ev();
    if (!e) return;
    App.lsSet("nico-guide-rank:" + e.id, "1");
    ui.tab = "rounds";
    render();
    scrollTo(0, 0);
  };
  App.A["guide-rounds"] = () => {
    // もう対戦の画面にいるときは、「1回転目を作る」のところへ動いて、光らせる
    const here = ui.tab === "rounds";
    ui.tab = "rounds";
    if (!here) {
      render();
      scrollTo(0, 0);
      return;
    }
    const c = document.getElementById("first-round");
    if (!c) return;
    c.scrollIntoView({ behavior: "smooth", block: "start" });
    c.classList.remove("gd-flash");
    void c.offsetWidth;
    c.classList.add("gd-flash");
  };
  /* 下の「選手・対戦・成績」: タブを切り替えて、そのタブの始まり(上のタブの列)を画面の上に出す */
  App.A["p-bnav"] = (b) => {
    const same = ui.tab === b.dataset.tab;
    ui.tab = b.dataset.tab;
    ui.orders = {};
    ui.sel = [];
    ui.confirm = null;
    render();
    const row = document.querySelector(".page .tabs[role=tablist]:not(.tk-tabs)");
    if (!row) return;
    const nav = document.querySelector("nav.nav"),
      top = row.getBoundingClientRect().top + window.scrollY - (nav ? nav.offsetHeight : 0) - 8;
    if (same || window.scrollY > top) window.scrollTo({ top: Math.max(0, top), behavior: "instant" });
  };
  App.A["guide-off"] = () => {
    App.lsSet("nico-guide-off", "1");
    render();
  };
  function eventHTML(e) {
    const tabs = tabsFor(e);
    if (!tabs.some((t) => t[0] === ui.tab)) ui.tab = tabs[0][0];
    const body = (App.views[ui.tab] || (() => ""))(e);
    const html = `${e.taikai && App.taikaiBackHTML ? App.taikaiBackHTML(e) : ""}${heroHTML(e)}${guideHTML(e)}<div class="tabs" role="tablist">${tabs.map(([k, n], i) => `<button class="tab ${ui.tab === k ? "is-active" : ""}" role="tab" data-action="tab" data-tab="${esc(k)}">${i + 1} ${n}</button>`).join("")}</div>
    ${ui.exportOpen ? exportHTML(e) : ""}${ui.copyText ? copyBoxHTML() : ""}${body}${App.rosterPickHTML ? App.rosterPickHTML(e) : ""}${App.shareHTML ? App.shareHTML(e) : ""}${App.chatModalHTML ? App.chatModalHTML(e) : ""}${App.tkPlayerHTML ? App.tkPlayerHTML(e) : ""}`;
    if (e.taikai && App.tkWrapKid) return App.tkWrapKid(e, html);
    return e.mode === "practice" ? practiceShell(e, tabs, html) : html;
  }
  /* 練習試合の左のメニュー(広い画面)。大会運営と同じ見た目(しだ 12/25)。
     今の画面と操作は変えない: メニューは、今ある画面・ボタンへ飛ぶだけ。スマホ・iPad縦には出さない */
  const P_ICON = {
    players: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3.3 2.8-5 5.5-5s4.9 1.7 5.5 5M15.5 5.2a3 3 0 0 1 0 5.6M17.5 14.3c1.7.6 2.7 2.2 3 4.7"/>',
    rounds: '<circle cx="12" cy="12" r="8"/><path d="M10 9l5 3-5 3z"/>',
    pstats: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5v2a3 3 0 0 0 3 3M16 6h3v2a3 3 0 0 1-3 3M12 13v4M8 20h8"/>',
    venues: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    share: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2z"/>',
    coach: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3.3 2.8-5 5.5-5s4.9 1.7 5.5 5M17 8v6M14 11h6"/>',
    excel: '<path d="M5 4h14v16H5zM5 9h14M5 14h14M10 4v16"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
  };
  function practiceShell(e, tabs, inner) {
    const nv = ((e.practice && e.practice.venues) || []).length,
      ic = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${P_ICON[k]}</svg>`,
      b = (k, label, attrs, on, extra) =>
        `<button class="tk-side-b${on ? " on" : ""}" ${attrs} ${on ? 'aria-current="page"' : ""}>${ic(k)}<span>${label}</span>${extra || ""}</button>`;
    const share = !!(window.Cloud && App.shareBtn && App.shareBtn(e)),
      coach = share && /coach-open/.test(App.shareBtn(e));
    const items = [
      ...tabs.map(([k, n]) => b(k, n, `data-action="tab" data-tab="${esc(k)}"`, ui.tab === k)),
      e.players.length ? b("venues", "会場を分ける", 'data-action="side-venues"', false, nv ? `<small class="pr-side-n">${nv}会場</small>` : "") : "",
    ].join("");
    const tools = [
      share ? b("share", "選手用コード(QR)", 'data-action="share-open"') : "",
      coach ? b("coach", "顧問・コーチ用コード", 'data-action="coach-open"') : "",
      b("excel", "Excelに貼り付け", 'data-action="toggle-export"', !!ui.exportOpen),
      b("settings", "設定を変える", 'data-action="side-settings"', !!ui.showSettings),
    ].join("");
    const side = `<nav class="tk-side pr-side" aria-label="練習試合のメニュー"><div class="tk-side-g">${items}</div><div class="tk-side-h">ほかの操作</div><div class="tk-side-g">${tools}</div></nav>`;
    /* スマホ・iPad縦(左のメニューが出ない幅): 下に「選手・対戦・成績」を固定。上のタブはそのまま残す(しだ 12/28「他は本番へ」) */
    const t = Core.totals(e),
      cnt = { players: `${e.players.length}人`, rounds: `${e.practice.rounds.length}回転`, pstats: `${t.finished}/${t.total}試合` };
    const bnav = `<nav class="p-bnav" aria-label="練習試合の切り替え">${tabs
      .map(([k, n]) => `<button type="button" class="p-bnav-b${ui.tab === k ? " on" : ""}" data-action="p-bnav" data-tab="${esc(k)}" ${ui.tab === k ? 'aria-current="page"' : ""}>${k === "rounds" ? "対戦" : esc(n)}<small>${esc(cnt[k] || "")}</small></button>`)
      .join("")}</nav>`;
    return `<div class="tk-shell pr-shell" data-cur="${esc(ui.tab)}">${side}<div class="tk-main">${inner}</div></div>${bnav}`;
  }
  /* メニューの「会場を分ける」: 選手のタブの「会場を分ける」の欄を開いて、そこまで動く */
  App.A["side-venues"] = () => {
    const e = App.ev();
    if (!e) return;
    ui.tab = "players";
    const d = App.pSheet ? App.pSheet(e).day : 1;
    ui.vnOpen = `${e.id}:${d}`;
    if (ui.vnFold) delete ui.vnFold[e.id]; // たたんでいても開く
    render();
    const c = document.querySelector(".vn-card");
    if (c) {
      if (c.tagName === "DETAILS") c.open = true;
      c.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };
  /* メニューの「設定を変える」: 上の黒い欄の設定を開いて、そこまで動く */
  App.A["side-settings"] = () => {
    ui.showSettings = !ui.showSettings;
    ui.confirm = null;
    render();
    const h = document.querySelector(".hero-settings");
    if (h) h.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  function heroHTML(e) {
    const t = Core.totals(e);
    const n = isDbl(e) ? e.pairs.length : e.type === "team" ? Core.entries(e).length : e.players.length;
    const stats =
      e.mode === "practice"
        ? [
            [e.players.length, "選手"],
            [new Set(e.players.map((p) => (p.school || "").trim()).filter(Boolean)).size, "学校・チーム"],
            [e.practice.rounds.length, (() => { const n = new Set(e.practice.rounds.map((r) => r.day)).size; return n > 1 ? `回転(${n}日の合計)` : "回転"; })()],
            [`${t.finished}/${t.total}`, "試合 終了/全体"],
          ]
        : [
            [n, unitWord(e)],
            [new Set(e.players.map((p) => (p.school || "").trim()).filter(Boolean)).size, "学校・チーム"],
            [
              e.mode === "league" ? e.leagues.length : e.bracket ? Core.bracketMatches(Core.bracketState(e)).length : 0,
              e.mode === "league" ? "リーグ" : "試合",
            ],
            [`${t.finished}/${t.total}`, "試合 終了/全体"],
          ];
    const fmt = `${e.points}点・${e.games === 3 ? "3ゲーム(2ゲーム先取)" : "1ゲーム"}`;
    return `<section class="hero"><span class="kicker">${modeName(e)}${e.type === "team" ? `・団体戦(${(Core.TEAM_FMT[e.teamFmt] || {}).label || ""})` : isDbl(e) ? "・ダブルス" : e.mode === "practice" ? "" : "・シングルス"}</span>
    <textarea class="hero-name" id="ev-name" rows="1" data-change="ev-name" aria-label="名前">${esc(e.name)}</textarea>
    <div class="hero-sub"><label>日付 <input class="input" type="date" value="${esc(e.date)}" data-change="ev-date"></label><span>${fmt}</span><button class="btn btn-ghost btn-sm" data-action="toggle-settings">設定を変える</button></div>
    <div class="hero-stats">${stats.map(([v, l]) => `<div><span class="stat-value num">${v}</span><span class="stat-label">${l}</span></div>`).join("")}</div>
    ${hostTag(e)}${App.membersHTML ? App.membersHTML(e) : ""}
    <div class="hero-actions"><button class="btn btn-excel btn-sm" data-action="toggle-export">Excelに貼り付け</button>${App.shareBtn ? App.shareBtn(e) : ""}${App.hideRkBtn()}</div>${App.hideRk ? `<p class="hide-rk-note">ランクを隠しています。選手に画面を見せても、ランクはわかりません。</p>` : ""}
    ${ui.showSettings ? settingsHTML(e) : ""}</section>`;
  }
  function settingsHTML(e) {
    return `<div class="hero-settings">
    <label>ゲーム <select class="select" data-change="ev-games"><option value="1" ${e.games === 1 ? "selected" : ""}>1ゲーム</option><option value="3" ${e.games === 3 ? "selected" : ""}>3ゲーム(2ゲーム先取)</option></select></label>
    <label>点数 <select class="select" data-change="ev-points">${[["21", "21点"], ["15", "15点"], ["15n", "15点(延長なし)"], ["11", "11点"]].map(([v, l]) => `<option value="${esc(v)}" ${(e.noDeuce ? e.points + "n" : String(e.points)) === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>
    ${e.mode === "practice" ? `<label title="選手の画面の「何分後に呼ばれるか」の目安に使います">1試合の目安 <select class="select" data-change="ev-matchmin"><option value="" ${e.matchMin ? "" : "selected"}>おまかせ(${Core.matchMinOf(Object.assign({}, e, { matchMin: 0 }))}分)</option>${[5, 8, 10, 12, 15, 18, 20, 25, 30, 40].map((v) => `<option value="${esc(v)}" ${e.matchMin === v ? "selected" : ""}>${v}分</option>`).join("")}</select></label>` : ""}
    ${
      Store.foreign(e.id)
        ? ui.confirm === "del-event"
          ? `<span class="confirm" style="background:var(--error-soft);color:var(--ink-text)"><b>この練習試合から抜けます(主催の顧問・コーチの試合は消えません)。</b><button class="btn btn-del btn-sm" data-action="del-event">抜ける</button><button class="btn btn-ghost btn-sm" data-action="cancel">やめる</button></span>`
          : `<button class="btn btn-ghost btn-sm btn-danger" data-action="ask-del-event">この練習試合から抜ける</button>`
        : ui.confirm === "del-event"
          ? `<span class="confirm" style="background:var(--error-soft);color:var(--ink-text)"><b>削除します。元に戻せません。</b><button class="btn btn-del btn-sm" data-action="del-event">削除する</button><button class="btn btn-ghost btn-sm" data-action="cancel">やめる</button></span>`
          : `<button class="btn btn-ghost btn-sm btn-danger" data-action="ask-del-event">${TRASH} このデータを削除</button>`
    }</div>`;
  }

