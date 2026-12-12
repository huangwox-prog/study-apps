  // ---- src/base/30-render.js: 描画の入口・上のバー・アカウント・報告フォーム・アカウントの設定。前の app-base.js を分けたもの(build で 00〜90 を順につなげて1つにもどす) ----
  /* ============ 描画の入口 ============ */
  const root = () => $("#app");
  const draftCache = {};
  const dropDraft = (name) => Object.keys(draftCache).forEach((k) => k.startsWith(name + ":") && delete draftCache[k]);
  // 生徒用ページ(試合コードで参加)を出している間は描かない(ログイン中だと、お知らせの読み込みのあとで元の画面に戻ってしまっていた)
  const shareOn = () => !!(window.Share && window.Share.isOn && window.Share.isOn());
  function render() {
    if (shareOn()) return;
    const app = root();
    if (!ready) {
      app.innerHTML = `<div class="loading">読み込み中…</div>`;
      return;
    }
    const e = ui.view === "event" ? ev() : null;
    const keepY = scrollY;
    const ae = document.activeElement,
      focus = ae && ae.id;
    // 描き直すと入力欄のカーソルが先頭に戻ってしまう(「21」が「12」になる)ので、位置を覚えておいて戻す
    let selS = null,
      selE = null;
    try {
      if (ae && typeof ae.selectionStart === "number") {
        selS = ae.selectionStart;
        selE = ae.selectionEnd;
      }
    } catch (x) {}
    // 入力途中の「名前・学校」などは、ほかの操作(ランクを押す など)で描き直しても消さない。
    // 選手の追加・マイ選手の登録の欄を守る(登録したら名前は空にしてから描き直す)
    /* 入力の控えは、欄がいったん消えても(「名簿を貼り付け」を見てもどる など)覚えておく。試合ごとに分ける */
    const dk = (f) => f + ":" + (ui.view === "event" ? currentId : ui.view);
    document.querySelectorAll('form.add-form[data-form="add-player"],form.add-form[data-form="rs-add"],form.add-form[data-form="chat"],form[data-form="acct-set"]').forEach((f) => {
      draftCache[dk(f.dataset.form)] = [...f.elements]
        .filter((x) => x.name && /^(INPUT|TEXTAREA|SELECT)$/.test(x.tagName) && x.type !== "file")
        .map((x) => [x.name, x.value]);
    });
    // 不具合・要望の欄も、描き直しで消さない
    const rf = ui.report && document.querySelector('form[data-form="report"]');
    if (rf) {
      ui.report.body = rf.elements.body.value;
      if (rf.elements.contact) ui.report.contact = rf.elements.contact.value;
      const k = rf.querySelector("input[name=kind]:checked");
      if (k) ui.report.kind = k.value;
    }
    const drafts = Object.entries(draftCache)
      .filter(([k]) => k.endsWith(":" + (ui.view === "event" ? currentId : ui.view)))
      .map(([k, v]) => [k.split(":")[0], v]);
    app.innerHTML = pageHTML(e);
    drafts.forEach(([k, vals]) => {
      const f = document.querySelector(`form[data-form="${k}"]`);
      if (f)
        vals.forEach(([n, v]) => {
          const x = f.elements[n];
          if (v && x && !(x instanceof RadioNodeList)) x.value = v;
        });
    });
    if (focus) {
      const n = document.getElementById(focus);
      if (n && n.tagName !== "BUTTON") {
        n.focus({ preventScroll: true });
        if (selS != null) {
          try {
            n.setSelectionRange(selS, selE);
          } catch (x) {}
        }
      }
    }
    scrollTo(0, keepY);
    markMine();
    const cm = document.querySelector(".chat-msgs");
    if (cm) cm.scrollTop = cm.scrollHeight;
    syncHistory();
  }
  /* スマホの「戻る」(左から右へのスワイプ・戻るボタン)で前の画面にもどれるように、画面が変わるたびに履歴に残す。
     残さないと、QRコードやURLで開いた人が「戻る」を押すと、にこシステムから出てしまう */
  let histKey = null,
    popping = false;
  const navKey = () => (ui.view === "event" && currentId && events[currentId] ? "e:" + currentId : ui.view === "roster" ? "roster" : "home");
  function syncHistory() {
    if (!ready) return;
    const k = navKey();
    if (histKey === null) {
      histKey = k;
      try {
        history.replaceState(Object.assign({}, history.state || {}, { nico: k }), "");
      } catch (x) {}
      return;
    }
    if (k === histKey) return;
    histKey = k;
    if (popping) return;
    try {
      history.pushState({ nico: k }, "");
    } catch (x) {}
  }
  addEventListener("popstate", (evt) => {
    if (!ready) return;
    const k = (evt.state && evt.state.nico) || "home";
    Object.assign(ui, { confirm: null, confirmDel: null, copyText: null, createMode: null, acctOpen: false });
    if (k.startsWith("e:") && events[k.slice(2)]) {
      if (currentId !== k.slice(2)) {
        currentId = k.slice(2);
        ui.tab = "players";
        ui.sel = [];
      }
      ui.view = "event";
    } else if (k === "roster" && App.views.roster) ui.view = "roster";
    else ui.view = "home";
    popping = true;
    try {
      render();
    } finally {
      popping = false;
    }
    scrollTo(0, 0);
  });
  function pageHTML(e) {
    return `<nav class="nav${e ? " is-event" : ui.view === "roster" ? "" : " is-home"}">${navHTML(e)}</nav><main class="page ${e && e.mode === "practice" && ui.tab === "rounds" ? "wide" : ""}">${App.reqBannerHTML ? App.reqBannerHTML() : ""}${e ? eventHTML(e) : ui.view === "roster" && App.views.roster ? App.views.roster() : homeHTML()}</main>${acctSetHTML()}${reportHTML(e)}`;
  }
  /* 一部だけ描き直す(検索で打つたびに画面全部を作り直すと、スマホでキーボードが閉じたり、日本語入力が切れたりする)。
     [data-part] の付いた場所だけ入れかえる。入力欄そのものはさわらない */
  function renderPart() {
    if (shareOn()) return;
    const app = root();
    if (!ready) return render();
    const e = ui.view === "event" ? ev() : null;
    const tmp = document.createElement("div");
    tmp.innerHTML = pageHTML(e);
    const parts = [...app.querySelectorAll("[data-part]")];
    if (!parts.length) return render();
    parts.forEach((el) => {
      const nu = tmp.querySelector(`[data-part="${el.dataset.part}"]`);
      if (nu) el.innerHTML = nu.innerHTML;
    });
    markMine();
  }
  /* 自分のチームの選手(選手の一覧で「自分のチーム」にチェックした人)。顧問・コーチごとに別(共同開催でも、それぞれ自分の分だけ) */
  const myKey = () => (Store.db && Store.db.uid) || "local";
  App.myKey = myKey;
  /* マーキング: 学校ごとにチェック(e.ms = { 顧問・コーチの id: [学校名] })。チェックした学校の選手全員を薄く塗る */
  App.markedSchools = (e) => new Set(((e && e.ms) || {})[myKey()] || []);
  App.setMarkSchools = (e, schools, on) => {
    const k = myKey(),
      cur = new Set(((e.ms || {})[k]) || []);
    schools.forEach((s) => (on ? cur.add(s) : cur.delete(s)));
    e.ms = Object.assign({}, e.ms || {}, { [k]: [...cur] });
  };
  App.mineSet = (e) => {
    const ss = App.markedSchools(e);
    return new Set(ss.size ? ((e && e.players) || []).filter((p) => (p.school || "").trim() && ss.has(canonSchool(p.school))).map((p) => p.id) : []);
  };
  function markChk(e, s) {
    const on = App.markedSchools(e).has(canonSchool(s));
    return `<label class="mine-chk ${on ? "on" : ""}"><input type="checkbox" data-action="mark-school" data-s="${esc(canonSchool(s))}" ${on ? "checked" : ""} aria-label="${esc(s)} をマーキング"><span>マーキング</span></label>`;
  }
  App.markChk = markChk;
  /* 対戦・成績の画面で、自分のチームの選手の名前を薄く塗る */
  function markMine() {
    const e = ui.view === "event" ? ev() : null;
    const set = e && e.mode === "practice" ? App.mineSet(e) : new Set();
    const app = root();
    app.querySelectorAll(".plink[data-id], [data-pid]").forEach((n) => {
      const id = n.dataset.pid || n.dataset.id;
      n.classList.toggle("is-mine", set.has(id));
    });
    app.querySelectorAll(".member").forEach((m) => m.classList.toggle("is-mine", !!m.querySelector(".plink.is-mine")));
  }
  App.markMine = markMine;
  App.render = render;
  App.renderPart = renderPart;
  let ready = false;
  function navHTML(e) {
    const sel =
      Object.keys(events).length > 1 && e
        ? `<select class="select" id="ev-switch" data-change="switch-event" aria-label="作ったものを切り替える">${sortedEvents()
            .map((x) => `<option value="${x.id}" ${x.id === currentId ? "selected" : ""}>${esc(x.name)}</option>`)
            .join("")}</select>`
        : "";
    return `<button class="lockup" data-action="home" aria-label="はじめの画面へ">${LOGO(46)}</button>${App.trialBadge()}${sel}
    <div class="nav-right">${App.bellHTML ? App.bellHTML() : ""}${acctHTML()}${window.Cloud && (window.Cloud.guest || !window.Cloud.user) && saveState === "local" ? "" : saveHTML()}${window.Cloud && window.Cloud.configured ? `<button class="report-btn" data-action="report-open" aria-label="不具合・要望・アイデアを送る" title="不具合・要望・アイデアを送る">✉<span class="tt"> 不具合・要望・アイデア</span><span class="ts">要望</span></button>` : ""}<button class="theme-btn" data-action="theme" aria-label="ライト/ダークの切り替え">${isDark() ? `☀<span class="tt"> ライトにする</span><span class="ts">ライト</span>` : `☾<span class="tt"> ダークにする</span><span class="ts">ダーク</span>`}</button></div>`;
  }
  /* ログインしているか、上にいつも大きく出す。押すと メール・ログアウト(ログイン中)/ログイン画面(未ログイン) */
  /* 選手が試合コード(QRで開く番号)で入る入口。ログインしていてもいなくても、はじめの画面に出す */
  const joinCard = () =>
    window.Share
      ? `<button class="card rs-home rs-home-btn" data-action="join-code"><span class="rs-home-ico" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3M21 14v.01M14 21h3M21 17v4M17 21h.01"/></svg></span><span><b>試合コードで参加(選手の方)</b><span class="faint">8桁のコードかQRコードで、対戦表を見る・点数を入れる</span></span><span class="rs-home-go">›</span></button>`
      : "";
  function acctHTML() {
    const C = window.Cloud;
    if (!C) return "";
    if (C.guest || !C.user)
      return `<button class="acct acct-off" data-action="go-login" title="ログインすると、PCとスマホで同じデータを使えます"><span class="acct-ic" aria-hidden="true">!</span><span><b>ログインしていません</b><small>この端末だけに保存</small></span></button>`;
    const em = C.user.email || "",
      nn = C.nickname ? C.nickname() : "",
      tm = C.team ? C.team() : "";
    return `<span class="acct-wrap"><button class="acct acct-on" data-action="acct-menu" aria-expanded="${!!ui.acctOpen}"><span class="acct-ic" aria-hidden="true">✓</span><span><b>ログイン中${nn ? `<span class="acct-nick">${esc(nn)}</span>` : ""}</b><small>${esc(em)}</small></span></button>${
      ui.acctOpen
        ? `<span class="acct-pop"><span class="faint">ログイン中のアカウント</span><b>${esc(nn || "ニックネームなし")}${tm ? `<small class="acct-team">${esc(tm)}</small>` : ""}</b><span class="faint">${esc(em)}</span><button class="btn btn-ghost btn-sm" data-action="acct-settings">アカウントの設定(ニックネーム・チーム名)</button><span class="faint">データはアカウントに保存され、PCとスマホで同じものが見られます。</span>${billingHTML(C)}<button class="btn btn-secondary btn-sm" data-action="logout">ログアウト</button></span>`
        : ""
    }</span>`;
  }
  /* 有料会員(Stripe)。申し込み・解約はStripeの画面でする。会員の状態はStripeの知らせ(Webhook)だけが書き換える */
  function billingHTML(C) {
    if (!C.billingOn || !C.billingOn()) return "";
    const p = C.profile || {},
      st = String(p.subscription_status || ""),
      end = p.current_period_end ? new Date(p.current_period_end).toLocaleDateString("ja-JP") : "";
    if (p.is_subscribed)
      return `<span class="acct-bill"><b>有料会員です</b><span class="faint">${st.includes(":canceling") ? `解約済み(${esc(end)}まで使えます)` : end ? `次の更新日: ${esc(end)}` : ""}</span><button class="btn btn-ghost btn-sm" data-action="bill-portal" ${ui.billBusy ? "disabled" : ""}>お支払い・解約の管理</button></span>`;
    return `<span class="acct-bill"><span class="faint">${st && st !== "canceled" ? "お支払いが確認できていません" : "無料で使っています"}</span><button class="btn btn-primary btn-sm" data-action="bill-start" ${ui.billBusy ? "disabled" : ""}>有料会員になる(月500円)</button>${p.stripe_customer_id ? `<button class="btn btn-ghost btn-sm" data-action="bill-portal" ${ui.billBusy ? "disabled" : ""}>お支払いの履歴・カードの変更</button>` : ""}</span>`;
  }
  /* 不具合・要望を送る(supabase/report.sql)。どの画面から送ったかは自動で付ける */
  function reportWhere(e) {
    if (!e) return ui.view === "roster" ? "部員名簿" : "はじめの画面";
    const m = { practice: "練習試合", league: "リーグ戦", tournament: "トーナメント" }[e.mode] || e.mode || "";
    const t = tabsFor(e).find((x) => x[0] === ui.tab);
    return `${m}「${String(e.name || "").slice(0, 40)}」${t ? ` / ${t[1]}` : ""}`;
  }
  function reportHTML(e) {
    const C = window.Cloud;
    if (!ui.report || !C || !C.configured) return "";
    const r = ui.report;
    const intro = `<div class="report-intro"><p>にこシステムは、いま個人で開発中のアプリです！</p><p>「ここが動かない」「こうなったら使いやすい」「こんな機能がほしい」など、気づいたことがあれば、どんな小さなことでもどんどん送ってください。いただいた声は、なるべく反映します。</p><p>よりよいアプリにするために、ぜひ開発にご協力ください！</p></div>`;
    if (!C.user)
      // 送るのはログインしてから(だれからの声か分かり、お知らせでお礼や返事ができるように)
      return `<div class="modal-bg" data-action="report-bg"><div class="modal stack report-form"><div class="card-head" style="margin:0"><div><h2>不具合・要望・アイデアを送る</h2></div><button type="button" class="btn btn-ghost btn-sm" data-action="report-close">閉じる</button></div>
    ${intro}<div class="card stack report-login"><b>送るには、ログインしてください</b><span class="faint">ログインすると、送った声へのお返事や、直したときのお知らせが届きます。はじめての方は「新規登録」から(無料)。</span><div class="row"><button class="btn btn-primary" data-action="go-login">ログイン・新規登録</button></div></div></div></div>`;
    const kinds = [
      ["bug", "不具合(動かない・おかしい)"],
      ["idea", "要望(こうしてほしい)"],
      ["other", "その他"],
    ];
    return `<div class="modal-bg" data-action="report-bg"><form class="modal stack report-form" data-form="report"><div class="card-head" style="margin:0"><div><h2>不具合・要望・アイデアを送る</h2></div><button type="button" class="btn btn-ghost btn-sm" data-action="report-close">閉じる</button></div>
    ${intro}
    <div class="row report-kinds" role="radiogroup" aria-label="種類">${kinds
      .map(([v, t]) => `<label class="report-kind"><input type="radio" name="kind" value="${v}" ${r.kind === v ? "checked" : ""}> ${t}</label>`)
      .join("")}</div>
    <label class="field"><span>内容(2000文字まで)</span><textarea class="input" name="body" id="report-body" rows="6" maxlength="2000" required placeholder="例: 2回転目を作ると、同じ人が2回入ってしまう。&#10;どの操作をしたら、どうなったかを書いてもらえると助かります。">${esc(r.body || "")}</textarea></label>
    <p class="faint" style="margin:0;font-size:.85rem">送った画面: ${esc(r.where || reportWhere(e))}(自動で付きます)。名前などの個人情報は、なるべく書かないでください。</p>
    <div class="row"><button class="btn btn-primary" type="submit" ${r.sending ? "disabled" : ""}>${r.sending ? "送っています…" : "送る"}</button></div></form></div>`;
  }
  async function billGo(fn) {
    const C = window.Cloud;
    if (!C || ui.billBusy) return;
    ui.billBusy = true;
    render();
    try {
      await C[fn]();
    } catch (e) {
      ui.billBusy = false;
      render();
      const m = String((e && e.message) || "");
      toast(m === "already" ? "もう有料会員です" : m === "not configured" ? "お支払いの準備中です" : "お支払いの画面を開けませんでした");
    }
  }
  /* アカウントの設定: ニックネーム(必須)・チーム・学校名(なくてもOK)。いっしょに練習試合を開くほかの顧問・コーチに見える */
  function acctSetHTML() {
    const C = window.Cloud;
    if (!ui.acctSet || !C || !C.user) return "";
    return `<div class="modal-bg" data-action="acct-set-bg"><form class="modal stack acct-set" data-form="acct-set"><div class="card-head" style="margin:0"><div><h2>アカウントの設定</h2></div><button type="button" class="btn btn-ghost btn-sm" data-action="acct-set-close">閉じる</button></div>
    <label class="field"><span>ニックネーム(必須・20文字まで)</span><input class="input" name="nick" id="set-nick" maxlength="20" required autocomplete="nickname" placeholder="例: 山田" value="${esc(C.nickname())}"></label>
    <label class="field"><span>チーム・学校名(なくてもOK・30文字まで)</span><input class="input" name="team" id="set-team" maxlength="30" autocomplete="organization" placeholder="例: 西高校 バドミントン部" value="${esc(C.team())}"></label>
    <p class="faint" style="margin:0;font-size:.85rem">いっしょに練習試合を開く(共同開催)ほかの顧問・コーチに、「参加している顧問・コーチ」と「顧問・コーチどうしの連絡」で見えます。選手には見えません。</p>
    <p class="faint" style="margin:0;font-size:.85rem">メールアドレス: ${esc(C.user.email || "")}</p>
    <button class="btn btn-primary" type="submit">保存する</button>
    <details class="acct-danger"${ui.delOpen ? " open" : ""}><summary data-action="acct-del-toggle">アカウントを削除する</summary>
    <div class="stack" style="gap:.5rem;margin-top:.5rem"><p style="margin:0">アカウントと、アカウントに保存したデータ(作った試合・マイ選手・選手用コード・顧問・コーチどうしのつながり)が、すべて消えます。<b>元には戻せません。</b></p>
    ${C.profile && C.profile.stripe_customer_id ? `<p style="margin:0">有料会員の場合は、その場で解約されます(このあとの請求は止まります。残りの日数分の返金はありません)。</p>` : ""}
    <p class="faint" style="margin:0;font-size:.85rem">残しておきたい結果は、先に各試合の「Excelにコピー」で取っておいてください。</p>
    <label class="field"><span>消してよければ「削除」と入れてください</span><input class="input" id="del-word" autocomplete="off" placeholder="削除"></label>
    <button type="button" class="btn btn-danger" data-action="acct-delete" ${ui.delBusy ? "disabled" : ""}>${ui.delBusy ? "削除しています…" : "アカウントを削除する"}</button></div></details></form></div>`;
  }
  function isDark() {
    const t = document.documentElement.dataset.theme;
    return t ? t === "dark" : matchMedia("(prefers-color-scheme:dark)").matches;
  }
  function setTheme(t) {
    document.documentElement.dataset.theme = t;
    try {
      localStorage.setItem(THEME_KEY, t);
    } catch (e) {}
  }

