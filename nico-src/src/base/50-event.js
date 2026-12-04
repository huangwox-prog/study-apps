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
  function eventHTML(e) {
    const tabs = tabsFor(e);
    if (!tabs.some((t) => t[0] === ui.tab)) ui.tab = tabs[0][0];
    const body = (App.views[ui.tab] || (() => ""))(e);
    return `${heroHTML(e)}<div class="tabs" role="tablist">${tabs.map(([k, n], i) => `<button class="tab ${ui.tab === k ? "is-active" : ""}" role="tab" data-action="tab" data-tab="${k}">${i + 1} ${n}</button>`).join("")}</div>
    ${ui.exportOpen ? exportHTML(e) : ""}${ui.copyText ? copyBoxHTML() : ""}${body}${App.rosterPickHTML ? App.rosterPickHTML(e) : ""}${App.shareHTML ? App.shareHTML(e) : ""}${App.chatModalHTML ? App.chatModalHTML(e) : ""}`;
  }
  function heroHTML(e) {
    const t = Core.totals(e);
    const n = isDbl(e) ? e.pairs.length : e.players.length;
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
    return `<section class="hero"><span class="kicker">${modeName(e)}${isDbl(e) ? "・ダブルス" : e.mode === "practice" ? "" : "・シングルス"}</span>
    <textarea class="hero-name" id="ev-name" rows="1" data-change="ev-name" aria-label="名前">${esc(e.name)}</textarea>
    <div class="hero-sub"><label>日付 <input class="input" type="date" value="${esc(e.date)}" data-change="ev-date"></label><span>${fmt}</span><button class="btn btn-ghost btn-sm" data-action="toggle-settings">設定を変える</button></div>
    <div class="hero-stats">${stats.map(([v, l]) => `<div><span class="stat-value num">${v}</span><span class="stat-label">${l}</span></div>`).join("")}</div>
    ${hostTag(e)}${App.membersHTML ? App.membersHTML(e) : ""}
    <div class="hero-actions"><button class="btn btn-excel btn-sm" data-action="toggle-export">Excelに貼り付け</button>${App.shareBtn ? App.shareBtn(e) : ""}</div>
    ${ui.showSettings ? settingsHTML(e) : ""}</section>`;
  }
  function settingsHTML(e) {
    return `<div class="hero-settings">
    <label>ゲーム <select class="select" data-change="ev-games"><option value="1" ${e.games === 1 ? "selected" : ""}>1ゲーム</option><option value="3" ${e.games === 3 ? "selected" : ""}>3ゲーム(2ゲーム先取)</option></select></label>
    <label>点数 <select class="select" data-change="ev-points">${[21, 15, 11].map((p) => `<option ${e.points === p ? "selected" : ""}>${p}</option>`).join("")}</select></label>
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

