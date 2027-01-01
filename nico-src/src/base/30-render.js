  // ---- src/base/30-render.js: 描画の入口・上のバー・アカウント・報告フォーム・アカウントの設定。前の app-base.js を分けたもの(build で 00〜90 を順につなげて1つにもどす) ----
  /* ============ 描画の入口 ============ */
  const root = () => $("#app");
  /* 練習試合の名前(textarea.hero-name)は CSS の field-sizing で文字に合わせて高さを変えている。
     field-sizing がない Safari では1行の高さのままで、長い名前の2行目が隠れていたので、そのときだけ JS で高さを合わせる(2026-12-25) */
  const noFieldSizing = typeof CSS !== "undefined" && CSS.supports ? !CSS.supports("field-sizing", "content") : false;
  const fitName = (x) => {
    x.style.height = "auto";
    x.style.height = x.scrollHeight + (x.offsetHeight - x.clientHeight) + "px"; // 下の点線の分も足す
  };
  const fitNames = () => noFieldSizing && document.querySelectorAll("textarea.hero-name").forEach(fitName);
  if (noFieldSizing && typeof document !== "undefined") {
    document.addEventListener("input", (ev) => ev.target && ev.target.matches && ev.target.matches("textarea.hero-name") && fitName(ev.target));
    addEventListener("resize", fitNames);
  }
  const draftCache = {};
  const dropDraft = (name) => Object.keys(draftCache).forEach((k) => k.startsWith(name + ":") && delete draftCache[k]);
  /* 作る欄(大会・練習試合・種目を作る、名簿の項目・直す、申込)は、描き直しても入力中の中身とカーソルを残す。
     ほかの端末の変更が届いて描き直したときに、打っている途中の文字が消えていた。送ったときは残さない */
  const KEEP_FORMS = ["create", "taikai-create", "taikai-add", "rs-item-add", "rs-edit", "entry-make"];
  let sentForm = "";
  if (typeof document !== "undefined") document.addEventListener("submit", (ev) => (sentForm = (ev.target && ev.target.dataset && ev.target.dataset.form) || ""), true);
  const keepSnap = () => {
    const ae = document.activeElement,
      out = [];
    KEEP_FORMS.forEach((name) => {
      if (name === sentForm) return;
      const f = document.querySelector(`form[data-form="${name}"]`);
      if (!f) return;
      const els = [...f.elements].filter((x) => /^(INPUT|TEXTAREA|SELECT)$/.test(x.tagName) && x.type !== "file" && x.type !== "submit");
      out.push({ name, vals: els.map((x) => [x.name, x.type, x.value, x.checked]), fi: els.indexOf(ae) });
    });
    sentForm = "";
    return out;
  };
  const keepRestore = (snap, selS, selE) => {
    snap.forEach(({ name, vals, fi }) => {
      const f = document.querySelector(`form[data-form="${name}"]`);
      if (!f) return;
      const els = [...f.elements].filter((x) => /^(INPUT|TEXTAREA|SELECT)$/.test(x.tagName) && x.type !== "file" && x.type !== "submit");
      if (els.length !== vals.length || els.some((x, i) => x.name !== vals[i][0] || x.type !== vals[i][1])) return; // 欄の形が変わったら触らない
      els.forEach((x, i) => {
        if (x.type === "checkbox" || x.type === "radio") x.checked = vals[i][3];
        else if (x.value !== vals[i][2]) x.value = vals[i][2];
      });
      if (fi >= 0 && els[fi] && document.activeElement !== els[fi]) {
        els[fi].focus({ preventScroll: true });
        try {
          if (selS != null) els[fi].setSelectionRange(selS, selE);
        } catch (x) {}
      }
    });
  };
  /* 打っている途中の欄(名前・学校・大会名・県や地区・タイムテーブルなど、離れたときに保存する欄)は、
     ほかの端末の点数が届いて描き直しても消さない。どの欄かは data-change と、その欄の選手・試合・学校の印で見分ける(並びが変わっても別の人の欄に入らない) */
  const TYPING_KEYS = ["data-change", "data-id", "data-k", "data-school", "data-m", "data-p", "data-t", "data-i", "data-j", "data-col"];
  /* その欄の保存(change)から描き直すときは、保存した中身(整えたあとの字)を出すので、打った字はもどさない */
  let lastChange = null;
  if (typeof document !== "undefined")
    document.addEventListener("change", (ev) => (lastChange = { el: ev.target, v: ev.target && ev.target.value }), true);
  const typingSnap = (ae) => {
    try {
      if ((lastChange && lastChange.el === ae && lastChange.v === ae.value) || !ae || !/^(INPUT|TEXTAREA)$/.test(ae.tagName) || !ae.dataset || ae.dataset.input) return null;
      if (/^(checkbox|radio|file|button|submit)$/.test(ae.type || "")) return null;
      if (ae.value === ae.defaultValue) return null; // まだ何も打っていない(または保存ずみ)
      // 追加の欄(フォーム)の中の欄: フォームの名前と欄の名前で見分ける(id のある欄は今までどおり id で)
      const f = ae.closest && ae.closest("form[data-form]");
      if (!ae.dataset.change && f && ae.name)
        return { sel: `form[data-form="${CSS.escape(f.dataset.form)}"] [name="${CSS.escape(ae.name)}"]`, v: ae.value, s: ae.selectionStart, en: ae.selectionEnd };
      if (!ae.dataset.change) return null;
      const sel = TYPING_KEYS.filter((k) => ae.hasAttribute(k)).map((k) => `[${k}="${CSS.escape(ae.getAttribute(k))}"]`).join("");
      return { sel: ae.tagName.toLowerCase() + sel, v: ae.value, s: ae.selectionStart, en: ae.selectionEnd };
    } catch (x) {
      return null;
    }
  };
  const typingRestore = (t) => {
    if (!t) return;
    try {
      const l = document.querySelectorAll(t.sel);
      if (l.length !== 1) return; // 同じ印の欄が1つに決まらないときは触らない
      const n = l[0];
      if (n.value !== t.v) n.value = t.v;
      if (document.activeElement !== n) n.focus({ preventScroll: true });
      if (t.s != null) n.setSelectionRange(t.s, t.en);
    } catch (x) {}
  };
  // 生徒用ページ(試合コードで参加)を出している間は描かない(ログイン中だと、お知らせの読み込みのあとで元の画面に戻ってしまっていた)
  const shareOn = () => !!(window.Share && window.Share.isOn && window.Share.isOn());
  /* 上の帯(ナビ)の高さを --nav-h に。練習試合の日・会場のバー(.p-dbar)を、その真下に貼りつけるため(しだ 12/28) */
  function navH() {
    const n = document.querySelector("#app .nav");
    const h = n && getComputedStyle(n).position === "sticky" ? n.offsetHeight : 0;
    document.documentElement.style.setProperty("--nav-h", h + "px");
  }
  addEventListener("resize", () => {
    if (!shareOn()) navH();
  });
  /* スマホで字を打っている間は、上の帯の「選手・対戦・成績」の段をしまう(キーボードが出ると画面がせまいので)。
     しまった分は帯の下に余白を足して(style.css の .p-typing)、画面の中身は動かさない */
  const typingEl = (n) => !!n && (n.tagName === "TEXTAREA" || (n.tagName === "INPUT" && !/^(checkbox|radio|file|button|submit|range|color)$/.test(n.type || "")));
  const typingBar = () => {
    const on = typingEl(document.activeElement) && !!document.querySelector("#app .nav.has-pb") && matchMedia("(pointer: coarse) and (max-width: 600px), (pointer: coarse) and (max-height: 500px)").matches,
      h = document.documentElement.classList;
    if (h.contains("p-typing") === on) return;
    h.toggle("p-typing", on);
    navH();
  };
  document.addEventListener("focusin", typingBar);
  document.addEventListener("focusout", () => setTimeout(typingBar, 150)); // すぐ戻すと、次に押したボタンの上に帯がかぶることがある
  function render() {
    if (shareOn()) return;
    const app = root();
    if (!ready) {
      app.innerHTML = `<div class="loading">読み込み中…</div>`;
      return;
    }
    if (App.beforeRender) App.beforeRender(); // 終わったリーグの人を、決勝の枠に入れる(app-league)
    App.freshDrop();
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
    const kept = keepSnap();
    const typing = typingSnap(ae);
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
    keepRestore(kept, selS, selE);
    typingRestore(typing);
    scrollTo(0, keepY);
    markMine();
    fitNames();
    if (App.trimBrackets) App.trimBrackets(app);
    typingBar();
    navH();
    const cm = document.querySelector(".chat-msgs");
    if (cm) cm.scrollTop = cm.scrollHeight;
    syncHistory();
  }
  /* スマホの「戻る」(左から右へのスワイプ・戻るボタン)で前の画面にもどれるように、画面が変わるたびに履歴に残す。
     残さないと、QRコードやURLで開いた人が「戻る」を押すと、にこシステムから出てしまう */
  let histKey = null,
    popping = false;
  const navKey = () => (ui.view === "event" && currentId && events[currentId] ? "e:" + currentId : ui.view === "roster" ? "roster" : ui.view === "taikai" && ui.taikaiId ? "t:" + ui.taikaiId : "home");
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
    App.seenReset && App.seenReset();
    if (k.startsWith("e:") && events[k.slice(2)]) {
      if (currentId !== k.slice(2)) {
        currentId = k.slice(2);
        ui.tab = "players";
        ui.sel = [];
      }
      ui.view = "event";
    } else if (k === "roster" && App.views.roster) ui.view = "roster";
    else if (k.startsWith("t:") && App.views.taikai) {
      ui.view = "taikai";
      ui.taikaiId = k.slice(2);
    }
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
    // 大会運営の「大会そのもの」(種目のない入れ物)を開いたら、大会の画面(種目の一覧)を出す
    if (e && e.tkShell && App.views.taikai) {
      ui.view = "taikai";
      ui.taikaiId = e.taikai.id;
      e = null;
    }
    // 中身を先に作る(無いタブを開いていたときは eventHTML が直すので、上の帯の「選手・対戦・成績」の色がずれない)
    const evBody = e ? eventHTML(e) : "",
      pbn = App.pBnavHTML ? App.pBnavHTML(e) : "";
    return `<nav class="nav${e ? " is-event" : ui.view === "roster" ? "" : " is-home"}${pbn ? " has-pb" : ""}">${navHTML(e)}${pbn}</nav><main class="page ${e && e.mode === "practice" && ui.tab === "rounds" ? "wide" : ""}">${App.reqBannerHTML ? App.reqBannerHTML() : ""}${e ? evBody : ui.view === "roster" && App.views.roster ? App.views.roster() : ui.view === "taikai" && App.views.taikai ? App.views.taikai() : homeHTML()}</main>${acctSetHTML()}${billInvHTML()}${billDocsHTML()}${reportHTML(e)}`;
  }
  /* 一部だけ描き直す(検索で打つたびに画面全部を作り直すと、スマホでキーボードが閉じたり、日本語入力が切れたりする)。
     [data-part] の付いた場所だけ入れかえる。入力欄そのものはさわらない */
  function renderPart() {
    if (shareOn()) return;
    const app = root();
    if (!ready) return render();
    if (App.beforeRender) App.beforeRender();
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
    fitNames();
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
    // 大会運営: 学校で塗る(トーナメント表・試合のカード)
    const ms = e && e.taikai ? App.markedSchools(e) : new Set();
    app.querySelectorAll("[data-sch]").forEach((n) => n.classList.toggle("is-mine", ms.has(canonSchool(n.dataset.sch))));
  }
  App.markMine = markMine;
  App.render = render;
  App.renderPart = renderPart;
  let ready = false;
  /* 切り替えの一覧: 同じ名前が2つ以上あるとき(見本を何回も開いたときなど)は、作った日時を付けて見分けられるように */
  function swOptions() {
    const list = sortedEvents(),
      cnt = {};
    list.forEach((x) => (cnt[x.name] = (cnt[x.name] || 0) + 1));
    const when = (x) => {
      const d = new Date(x.createdAt || 0);
      return x.createdAt ? `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}作成` : "";
    };
    const nth = {},
      used = new Set();
    return list
      .map((x) => {
        nth[x.name] = (nth[x.name] || 0) + 1;
        let tag = cnt[x.name] > 1 ? when(x) || `${nth[x.name]}つ目` : "";
        if (tag && used.has(x.name + tag)) tag += `・${nth[x.name]}つ目`;
        used.add(x.name + tag);
        return `<option value="${esc(x.id)}" ${x.id === currentId ? "selected" : ""}>${esc(x.name)}${tag ? ` (${esc(tag)})` : ""}</option>`;
      })
      .join("");
  }
  function navHTML(e) {
    const sel =
      Object.keys(events).length > 1 && e
        ? `<select class="select" id="ev-switch" data-change="switch-event" aria-label="作ったものを切り替える">${swOptions()}</select>`
        : "";
    return `<button class="lockup" data-action="home" aria-label="はじめの画面へ">${LOGO(46)}</button>${App.trialBadge()}${sel}
    <div class="nav-right">${App.bellHTML ? App.bellHTML() : ""}${acctHTML()}${window.Cloud && (window.Cloud.guest || !window.Cloud.user) && saveState === "local" ? "" : saveHTML()}${window.Cloud && window.Cloud.configured ? `<button class="report-btn" data-action="report-open" aria-label="不具合・要望・アイデアを送る" title="不具合・要望・アイデアを送る">✉<span class="tt"> 不具合・要望・アイデア</span><span class="ts">要望</span></button>` : ""}<button class="theme-btn share-btn" data-action="app-share" aria-label="にこシステムを紹介する(共有)" title="にこシステムを紹介する"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="M8.3 10.8l7.4-4.4M8.3 13.2l7.4 4.4"/></svg></button><button class="theme-btn" data-action="theme" aria-label="ライト/ダークの切り替え">${isDark() ? `☀<span class="tt"> ライトにする</span><span class="ts">ライト</span>` : `☾<span class="tt"> ダークにする</span><span class="ts">ダーク</span>`}</button></div>`;
  }
  /* ログインしているか、上にいつも大きく出す。押すと メール・ログアウト(ログイン中)/ログイン画面(未ログイン) */
  /* 選手が試合コード(QRで開く番号)で入る入口。ログインしていてもいなくても、はじめの画面に出す */
  const joinCard = () =>
    window.Share
      ? `<button class="card rs-home rs-home-btn join-big join-player" data-action="join-code"><span class="rs-home-ico" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3M21 14v.01M14 21h3M21 17v4M17 21h.01"/></svg></span><span><b>選手用コードで参加(選手の方)</b><span class="faint">8桁のコードかQRコードで、対戦表を見る・点数を入れる(点数入力は練習試合のみ)</span></span><span class="rs-home-go">›</span></button>`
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
    const docs = p.stripe_customer_id ? `<button class="btn btn-ghost btn-sm" data-action="bill-docs">領収書・請求書</button>` : "";
    if (p.is_subscribed)
      return `<span class="acct-bill"><b>有料会員です</b><span class="faint">${st.includes(":canceling") ? `解約済み(${esc(end)}まで使えます)` : end ? `次の更新日: ${esc(end)}` : ""}</span>${docs}<button class="btn btn-ghost btn-sm" data-action="bill-portal" ${ui.billBusy ? "disabled" : ""}>お支払い・解約の管理</button></span>`;
    return `<span class="acct-bill"><span class="faint">${st && st !== "canceled" ? "お支払いが確認できていません" : "無料で使っています"}</span><button class="btn btn-primary btn-sm" data-action="bill-start" ${ui.billBusy ? "disabled" : ""}>有料会員になる(${PRICE_TEXT})</button><button class="btn btn-ghost btn-sm" data-action="bill-inv">学校の経費で払う(請求書・銀行振込)</button>${docs}${p.stripe_customer_id ? `<button class="btn btn-ghost btn-sm" data-action="bill-portal" ${ui.billBusy ? "disabled" : ""}>お支払いの履歴・カードの変更</button>` : ""}</span>`;
  }
  /* 料金の表示(申し込みのボタンと、請求書払いの最終確認)。値段を変えたら、ここと特商法の表記と Stripe の Price をそろえる */
  const PRICE_TEXT = "月500円";
  /* Stripe の請求書の状態(支払い済み・お支払い待ち以外)を日本語にする */
  const BILL_ST = { draft: "準備中", void: "取り消し", uncollectible: "支払われませんでした" };
  /* Stripe の書類のリンクだけ通す(画面にそのまま出すため) */
  const stripeUrl = (u) => (/^https:\/\/([a-z0-9-]+\.)*stripe\.com\//.test(String(u || "")) ? String(u) : "");
  const ymd = (t) => (t ? new Date(t).toLocaleDateString("ja-JP", { year: "numeric", month: "long", day: "numeric" }) : "");
  const yen = (n) => "¥" + Number(n || 0).toLocaleString("ja-JP");
  /* 利用期間(Stripe の終わりの日は次の更新日なので、1日前までと書く) */
  const periodText = (it) => (it.period_start && it.period_end ? `${ymd(it.period_start)}〜${ymd(it.period_end - 864e5)}分` : "");
  /* 請求書払い(学校の経費・部費)の申し込み。ここが最終確認の画面(金額・更新・解約の方法を出す) */
  function billInvHTML() {
    const C = window.Cloud,
      b = ui.billInv;
    if (!b || !C || !C.user) return "";
    const head = `<div class="card-head" style="margin:0"><div><h2>請求書で払う(学校の経費・部費)</h2></div><button type="button" class="btn btn-ghost btn-sm" data-action="bill-inv-close">× 閉じる</button></div>`;
    if (b.done) {
      const pdf = stripeUrl(b.done.pdf),
        page = stripeUrl(b.done.page);
      return `<div class="modal-bg" data-action="bill-inv-bg"><div class="modal stack bill-modal">${head}
      <p style="margin:0"><b>請求書を作りました。</b>有料会員として、このまま使えます。</p>
      <p class="faint" style="margin:0">請求書に書かれた振込先(お客さま専用の口座)に、お支払い期限(${esc(String(b.done.days || 30))}日後)までにお振り込みください。振込先は請求書のページにも出ます。来月からも、毎月新しい請求書を作ります(アカウントのメニューの「領収書・請求書」で見られます)。</p>
      <div class="row">${pdf ? `<a class="btn btn-primary btn-sm" href="${esc(pdf)}" target="_blank" rel="noopener">請求書(PDF)を開く</a>` : ""}${page ? `<a class="btn btn-ghost btn-sm" href="${esc(page)}" target="_blank" rel="noopener">振込先・お支払いのページ</a>` : ""}</div>
      ${!pdf && !page ? `<p class="faint" style="margin:0">請求書の準備に少し時間がかかっています。しばらくしてから「領収書・請求書」で開いてください。</p>` : ""}</div></div>`;
    }
    return `<div class="modal-bg" data-action="bill-inv-bg"><form class="modal stack bill-modal" data-form="bill-inv">${head}
    <p style="margin:0">クレジットカードを使わず、学校の経費や部費から払うための申し込みです。請求書を作るので、請求書に書かれた振込先(お客さま専用の口座)にお振り込みください。</p>
    <label class="field"><span>請求書の宛名(学校名・部名など。必須・80文字まで)</span><input class="input" name="name" id="inv-name" maxlength="80" required autocomplete="organization" placeholder="例: 西高等学校 バドミントン部" value="${esc(b.name || "")}"></label>
    <label class="field"><span>請求書を送るメールアドレス</span><input class="input" name="email" type="email" maxlength="254" required autocomplete="email" value="${esc(b.email || "")}"></label>
    <div class="card stack bill-terms"><b>お申し込みの内容</b>
    <span>料金: ${PRICE_TEXT}(税込)。毎月、新しい請求書を作ります(1か月ごとの自動更新)。</span>
    <span>お支払い: 請求書の振込先への銀行振込(振込手数料はお客さまのご負担です)。請求書のページからカードでも払えます。お支払い期限は請求書を作ってから30日後です。</span>
    <span>使い始め: 申し込んだときから有料会員として使えます。期限を過ぎてもお支払いが確認できないときは、使えなくなることがあります。</span>
    <span>解約: アカウントのメニューの「お支払い・解約の管理」から、いつでもできます。</span>
    <span class="faint">当方(${esc("にこシステム運営")})は適格請求書発行事業者ではないため、請求書に登録番号は載りません。</span></div>
    <button class="btn btn-primary" type="submit" ${b.sending ? "disabled" : ""}>${b.sending ? "作っています…" : "この内容で申し込んで、請求書を作る"}</button></form></div>`;
  }
  /* 領収書・請求書の一覧。領収書は支払い済みのものだけ、宛名を入れて印刷(PDFで保存)できる */
  function billDocsHTML() {
    const C = window.Cloud,
      d = ui.billDocs;
    if (!d || !C || !C.user) return "";
    const head = `<div class="card-head" style="margin:0"><div><h2>領収書・請求書</h2></div><button type="button" class="btn btn-ghost btn-sm" data-action="bill-docs-close">× 閉じる</button></div>`;
    let body;
    if (d.loading) body = `<p class="faint" style="margin:0">読み込んでいます…</p>`;
    else if (d.err) body = `<p style="margin:0">読み込めませんでした。電波の状態を確かめて、もう一度開いてください。</p>`;
    else if (!d.items || !d.items.length) body = `<p class="faint" style="margin:0">まだ請求書・領収書はありません。</p>`;
    else
      body = `<ul class="bill-list">${d.items
        .map((it) => {
          const pdf = stripeUrl(it.pdf),
            page = stripeUrl(it.page),
            paid = it.status === "paid";
          const st = paid ? `<span class="bill-st ok">支払い済み${it.paid_at ? `(${esc(ymd(it.paid_at))})` : ""}</span>` : it.status === "open" ? `<span class="bill-st due">お支払い待ち${it.due ? `(期限 ${esc(ymd(it.due))})` : ""}</span>` : `<span class="bill-st">${esc(BILL_ST[it.status] || "そのほか")}</span>`;
          return `<li class="bill-item"><div class="bill-line"><b>${esc(yen(it.amount))}</b><span>${esc(periodText(it) || ymd(it.created))}</span>${st}</div><div class="faint bill-sub">${it.how === "invoice" ? "請求書払い" : "クレジットカード"}${it.number ? ` · 番号 ${esc(it.number)}` : ""}</div><div class="row bill-btns">${paid ? `<button type="button" class="btn btn-primary btn-sm" data-action="bill-rcpt" data-id="${esc(it.id)}">領収書を印刷・PDFで保存</button>` : ""}${pdf ? `<a class="btn btn-ghost btn-sm" href="${esc(pdf)}" target="_blank" rel="noopener">請求書(PDF)</a>` : ""}${!paid && page ? `<a class="btn btn-ghost btn-sm" href="${esc(page)}" target="_blank" rel="noopener">振込先・お支払いのページ</a>` : ""}</div></li>`;
        })
        .join("")}</ul>`;
    return `<div class="modal-bg" data-action="bill-docs-bg"><div class="modal stack bill-modal">${head}
    <form class="row bill-name" data-form="bill-name"><label class="field" style="flex:1;min-width:12rem"><span>宛名(学校名・部名など)</span><input class="input" name="name" id="docs-name" maxlength="80" autocomplete="organization" placeholder="例: 西高等学校 バドミントン部" value="${esc(d.name || "")}"></label><button class="btn btn-ghost btn-sm" type="submit" ${d.saving ? "disabled" : ""}>宛名を保存</button></form>
    <p class="faint" style="margin:0;font-size:.85rem">宛名は、ここで印刷する領収書と、このあと作る請求書に入ります(作ったあとの請求書は変わりません)。</p>
    ${body}
    <p class="faint" style="margin:0;font-size:.85rem">発行者: ${esc(d.seller || "にこシステム運営")}。適格請求書発行事業者ではないため、登録番号はありません。</p></div></div>`;
  }
  /* 日本式の領収書を印刷する(ブラウザの印刷から「PDFに保存」もできる) */
  function printReceipt(it, name, seller) {
    const how = it.how === "invoice" ? "銀行振込" : "クレジットカード";
    const html = `<div class="rcpt"><div class="rcpt-top"><h1>領収書</h1><div class="rcpt-meta"><span>No. ${esc(it.number || it.id)}</span><span>発行日 ${esc(ymd(Date.now()))}</span></div></div>
    <p class="rcpt-to"><span>${esc(name || "")}</span> 様</p>
    <p class="rcpt-amt">${esc(yen(it.amount))}-</p>
    <p>但し にこシステム利用料${periodText(it) ? `(${esc(periodText(it))})` : ""}として</p>
    <p>上記正に領収いたしました。</p>
    <table class="rcpt-tbl"><tr><th>お支払い日</th><td>${esc(ymd(it.paid_at || it.created))}</td></tr><tr><th>お支払い方法</th><td>${how}</td></tr></table>
    <div class="rcpt-from"><b>${esc(seller || "にこシステム運営")}</b><span>にこシステム(バドミントン対戦表アプリ)</span><span class="rcpt-note">当方は適格請求書発行事業者ではありません(登録番号はありません)。</span></div></div>`;
    window.ppPrint(html);
  }
  async function billDocsLoad() {
    const C = window.Cloud;
    if (!C || !ui.billDocs) return;
    ui.billDocs.loading = true;
    ui.billDocs.err = false;
    render();
    try {
      const r = await C.billInvoice("list");
      if (!ui.billDocs) return;
      Object.assign(ui.billDocs, { items: r.items || [], name: r.name || ui.billDocs.name || "", seller: r.seller || "", loading: false });
    } catch (e) {
      if (!ui.billDocs) return;
      Object.assign(ui.billDocs, { loading: false, err: true });
    }
    render();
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
    const intro = `<div class="report-intro"><p>にこシステムは、いま高校生が個人で開発中のアプリです！</p><p>「ここが動かない」「こうなったら使いやすい」「こんな機能がほしい」など、気づいたことがあれば、どんな小さなことでもどんどん送ってください。いただいた声は、なるべく反映します。</p><p>よりよいアプリにするために、ぜひ開発にご協力ください！</p></div>`;
    const kinds = [
      ["bug", "不具合(動かない・おかしい)"],
      ["idea", "要望(こうしてほしい)"],
      ["other", "その他"],
    ];
    return `<div class="modal-bg" data-action="report-bg"><form class="modal stack report-form" data-form="report"><div class="card-head" style="margin:0"><div><h2>不具合・要望・アイデアを送る</h2></div><button type="button" class="btn btn-ghost btn-sm" data-action="report-close">× 閉じる</button></div>
    ${intro}
    <div class="row report-kinds" role="radiogroup" aria-label="種類">${kinds
      .map(([v, t]) => `<label class="report-kind"><input type="radio" name="kind" value="${esc(v)}" ${r.kind === v ? "checked" : ""}> ${t}</label>`)
      .join("")}</div>
    <label class="field"><span>内容(2000文字まで)</span><textarea class="input" name="body" id="report-body" rows="6" maxlength="2000" required placeholder="例: 2回転目を作ると、同じ人が2回入ってしまう。&#10;どの操作をしたら、どうなったかを書いてもらえると助かります。">${esc(r.body || "")}</textarea></label>
    <p class="faint" style="margin:0;font-size:.85rem">名前などの個人情報は、なるべく書かないでください。</p>
    <label class="field"><span>お返事用のメールアドレス(なくてもOK)</span><input class="input" name="contact" maxlength="100" inputmode="email" autocomplete="email" value="${esc(r.contact || "")}"></label>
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
    return `<div class="modal-bg" data-action="acct-set-bg"><form class="modal stack acct-set" data-form="acct-set"><div class="card-head" style="margin:0"><div><h2>アカウントの設定</h2></div><button type="button" class="btn btn-ghost btn-sm" data-action="acct-set-close">× 閉じる</button></div>
    <label class="field"><span>ニックネーム(必須・20文字まで)</span><input class="input" name="nick" id="set-nick" maxlength="20" required autocomplete="nickname" placeholder="例: 山田" value="${esc(C.nickname())}"></label>
    <label class="field"><span>チーム・学校名(なくてもOK・30文字まで)</span><input class="input" name="team" id="set-team" maxlength="30" autocomplete="organization" placeholder="例: 西高校 バドミントン部" value="${esc(C.team())}"></label>
    <p class="faint" style="margin:0;font-size:.85rem">一緒に練習試合や大会を開くほかの顧問・コーチに見えます。選手には見えません。</p>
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
  /* 「ランクを隠す」: 先生の画面を選手に見せる・テレビに映すとき用。この端末だけ覚える。
     隠している間は、ランクの数字・ランクの選び方・ランク順の並びを全部出さない(印刷と同じ消し方) */
  function setHideRk(on) {
    App.hideRk = !!on;
    if (on) document.documentElement.dataset.hiderk = "1";
    else delete document.documentElement.dataset.hiderk;
    try {
      if (on) localStorage.setItem(HIDE_RK_KEY, "1");
      else localStorage.removeItem(HIDE_RK_KEY);
    } catch (e) {}
  }
  App.setHideRk = setHideRk;
  const hideRkBtn = () =>
    `<button class="btn btn-ghost btn-sm hide-rk-btn ${App.hideRk ? "on" : ""}" data-action="hide-rk" aria-pressed="${!!App.hideRk}">${App.hideRk ? "ランクを出す" : "ランクを隠す"}</button>`;
  App.hideRkBtn = hideRkBtn;
  function setTheme(t) {
    document.documentElement.dataset.theme = t;
    try {
      localStorage.setItem(THEME_KEY, t);
    } catch (e) {}
  }

