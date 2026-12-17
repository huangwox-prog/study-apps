  // ---- src/base/40-home.js: はじめの画面・有料化前のデータ・規約のリンク。前の app-base.js を分けたもの(build で 00〜90 を順につなげて1つにもどす) ----
  /* ============ はじめの画面 ============ */
  /* 作るものの選択カード: 1行の説明と、形が分かる小さな図(色は currentColor = カードごとの色) */
  const MAKE_DESC = {
    practice: "来た人だけで、回転ごとに組み合わせを自動で作る",
    league: "総当たりの対戦表と、規程どおりの順位",
    tournament: "シードつきの組み合わせ表と、3位決定戦",
    taikai: "種目ごとにリーグ戦かトーナメント。組み合わせ表・審判用紙・結果まで",
  };
  const MAKE_ART = {
    taikai: `<svg viewBox="0 0 120 64" fill="none"><g stroke="currentColor" stroke-width="1.5" opacity=".45"><path d="M4 6h44v40H4zM4 19h44M4 32h44M18 6v40M33 6v40"/></g><g fill="currentColor"><rect x="4" y="6" width="14" height="13" opacity=".9"/><rect x="18" y="19" width="15" height="13" opacity=".9"/><rect x="33" y="32" width="15" height="14" opacity=".9"/></g><path d="M64 8h16v12H64M64 30h16v12H64M80 14h14v22H80M94 25h10" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity=".55"/><circle cx="110" cy="25" r="6" fill="currentColor"/><path d="M4 56h112" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity=".3"/></svg>`,
    practice: `<svg viewBox="0 0 120 64" fill="none"><g fill="currentColor"><rect x="4" y="6" width="40" height="12" rx="6" opacity=".9"/><rect x="76" y="6" width="40" height="12" rx="6" opacity=".45"/><rect x="4" y="26" width="40" height="12" rx="6" opacity=".45"/><rect x="76" y="26" width="40" height="12" rx="6" opacity=".9"/><rect x="4" y="46" width="40" height="12" rx="6" opacity=".9"/><rect x="76" y="46" width="40" height="12" rx="6" opacity=".45"/></g><path d="M52 12h16M52 32h16M52 52h16" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity=".5"/></svg>`,
    league: `<svg viewBox="0 0 120 64" fill="none"><g stroke="currentColor" stroke-width="1.5" opacity=".45"><path d="M28 4h80v56H28zM28 18h80M28 32h80M28 46h80M48 4v56M68 4v56M88 4v56"/></g><g fill="currentColor"><rect x="28" y="4" width="20" height="14" opacity=".9"/><rect x="48" y="18" width="20" height="14" opacity=".9"/><rect x="68" y="32" width="20" height="14" opacity=".9"/><rect x="88" y="46" width="20" height="14" opacity=".9"/><circle cx="14" cy="11" r="4"/><circle cx="14" cy="25" r="4" opacity=".7"/><circle cx="14" cy="39" r="4" opacity=".5"/><circle cx="14" cy="53" r="4" opacity=".3"/></g></svg>`,
    tournament: `<svg viewBox="0 0 120 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h24v12H4M4 26h24v12H4M28 12h20v20H28M48 22h20" opacity=".5"/><path d="M116 6H92v12h24M116 26H92v12h24M92 12H72v20h20M72 22H68" opacity=".5"/><path d="M4 46h24v12H4M28 52h20M116 46H92v12h24M92 52H72" opacity=".5"/><circle cx="60" cy="22" r="7" fill="currentColor" stroke="none"/></svg>`,
  };
  function homeHTML() {
    const list = sortedEvents();
    if (ui.createMode) return createHTML(ui.createMode);
    const makeGrid = `<div class="make-grid">${["practice", "taikai"]
      .map((k) => [k, MODES[k]])
      .map(([k, [n]]) => `<button class="make-card mk-${k}" data-action="pick-mode" data-mode="${k}"><span class="mk-art" aria-hidden="true">${MAKE_ART[k] || ""}</span><b>${n}</b><span class="mk-desc">${MAKE_DESC[k] || ""}</span></button>`)
      .join("")}</div>`;
    if (isGuest()) {
      const left = guestMakeLeft(),
        mine = list.filter((x) => x.guestMade || x.guestSample),
        old = list.filter((x) => !x.guestMade && !x.guestSample);
      return `<div class="home-head"><h2 class="home-title">何を作りますか？</h2></div>
    ${moveNoticeHTML(list.filter((x) => !x.guestSample))}
    <section class="guest-bar"><div><b>ログインせずに使っています</b><span>${
      !GUEST_LIMITS
        ? "データはこの端末だけに保存されます。ログインすると、PCとスマホで同じデータを使えて、マイ選手・選手用コードも使えます。"
        : left
          ? `ログインしなくても、あと${left}試合作れます(この端末だけに保存)。`
          : `ログインせずに作れる${GUEST_MAKE}試合を使い切りました。続けて作るには、ログイン(新規登録)してください。`
    }</span></div><button class="btn btn-primary" data-action="go-login">ログイン・新規登録</button></section>
    ${left ? welcomeHTML() : ""}
    ${left ? makeGrid : ""}
    <div class="samples faint"><span class="samples-h">見てみたいとき</span><div class="samples-row"><b>練習試合の見本</b><button class="link-btn" data-action="sample" data-type="practice64">64人・名簿だけ</button><button class="link-btn" data-action="sample" data-type="demo">64人・結果入り(成績の見え方を見る)</button></div><div class="samples-row"><b>大会運営の見本</b><button class="link-btn" data-action="sample-taikai">男子シングルス32人・女子ダブルス16組・男子団体8校(結果入り)</button></div>${GUEST_LIMITS ? `<span>(見本は人の追加${GUEST_ADDS}人まで)</span>` : ""}</div>
    ${App.rosterHomeCard ? App.rosterHomeCard() : ""}${joinCard()}${App.coachHomeHTML ? App.coachHomeHTML() : ""}
    ${mine.length ? `<section class="stack"><h3>続きから</h3><div class="event-grid">${cardsHTML(mine)}</div></section>` : ""}
    ${
      old.length
        ? `<section class="card stack"><h3 style="margin:0">前に使ったことがある人</h3><p class="faint" style="margin:0">この端末に前のデータがあります。このまま開けます${GUEST_LIMITS ? `(人の追加は${GUEST_ADDS}人まで)` : ""}。</p><div class="event-grid">${cardsHTML(old)}</div>
      <p class="faint" style="margin:0"><b>引き継ぎ方:</b>前に使った端末で ①「ログイン・新規登録」でアカウントを作る ②ログインする ③ホームの下の「アカウントに取り込む」を押す。これで、ほかの端末からも見られて、制限なく使えます。元のデータは消えません。</p></section>`
        : ""
    }
    ${accountHTML()}${legalFooter()}`;
    }
    const old = list.filter(isLegacy),
      cur = old.length ? list.filter((x) => !isLegacy(x)) : list;
    return `${welcomeHTML()}<div class="home-head"><h2 class="home-title">何を作りますか？</h2></div>
    ${makeGrid}
    <div class="samples faint"><span class="samples-h">見てみたいとき</span><div class="samples-row"><b>練習試合の見本</b><button class="link-btn" data-action="sample" data-type="practice64">64人・名簿だけ</button><button class="link-btn" data-action="sample" data-type="demo">64人・結果入り(成績の見え方を見る)</button></div><div class="samples-row"><b>大会運営の見本</b><button class="link-btn" data-action="sample-taikai">男子シングルス32人・女子ダブルス16組・男子団体8校(結果入り)</button></div></div>
    ${App.rosterHomeCard ? App.rosterHomeCard() : ""}${joinCard()}${App.coachHomeHTML ? App.coachHomeHTML() : ""}
    ${cur.length ? `<section class="stack"><h3>続きから</h3><div class="event-grid">${cardsHTML(cur)}</div></section>` : ""}
    ${old.length ? legacyHTML(old) : ""}
    ${accountHTML()}${legalFooter()}`;
  }
  /* はじめての人だけ: 最初の対戦表までの3ステップ。見本以外を1つでも作ったら、または「閉じる」で出なくなる */
  const lsGet = (k) => {
    try {
      return localStorage.getItem(k);
    } catch (e) {
      return null;
    }
  };
  const lsSet = (k, v) => {
    try {
      localStorage.setItem(k, v);
    } catch (e) {}
  };
  App.lsGet = lsGet;
  App.lsSet = lsSet;
  const isSampleEv = (x) => !!(x && (x.guestSample || /^見本/.test(x.name || "")));
  App.isSampleEv = isSampleEv;
  function welcomeHTML() {
    if (lsGet("nico-welcome-off")) return "";
    if (Object.values(events).some((x) => x && !Store.foreign(x.id) && !isSampleEv(x))) return "";
    const n = (k) => `<span class="wl-n">${k}</span>`;
    return `<section class="welcome" aria-label="はじめての方へ"><div class="wl-text"><p class="wl-kicker">はじめての方へ</p><h2 class="wl-title">最初の対戦表まで、3ステップ。</h2><p class="wl-lead">まずは見本の32人で、ボタンを押すと対戦表ができるところを見てみてください。1分で終わります。</p>
    <div class="wl-acts"><button class="btn wl-main" data-action="sample" data-type="practice">見本で試してみる(1分)</button><button class="btn wl-sub" data-action="pick-mode" data-mode="practice">自分の名簿で始める</button></div><button class="wl-close" data-action="welcome-off">この案内を閉じる</button></div>
    <ol class="wl-steps"><li>${n(1)}<b>選手を登録する</b><span>名前と学校を入れます。Excelからまとめて貼ることもできます。</span></li><li>${n(2)}<b>ランクを付ける</b><span>1〜5のボタンを押すだけ。選手には見えません。</span></li><li>${n(3)}<b>回転を作る</b><span>ボタンを押すと、その回転の対戦表ができます。</span></li></ol></section>`;
  }
  App.A["welcome-off"] = () => {
    lsSet("nico-welcome-off", "1");
    render();
  };
  /* 有料化前のデータ: App.LAUNCH より前に作って、それから使っていない自分の試合。折りたたんでおき、開けば見られる。「取り込む」で上の一覧に戻す */
  function launchTs() {
    const t = App.LAUNCH ? Date.parse(App.LAUNCH + "T00:00:00+09:00") : NaN;
    return isNaN(t) ? 0 : t;
  }
  function isLegacy(x) {
    const t = launchTs();
    if (!t || !x || x.legacyIn || x.guestSample || Store.foreign(x.id)) return false;
    return (x.date || "") < App.LAUNCH && (x.updatedAt || 0) < t;
  }
  function legacyHTML(old) {
    return `<details class="card legacy"${ui.legacyOpen ? " open" : ""}><summary data-action="legacy-toggle"><b>有料化前のデータ</b><span class="faint">(${old.length}件)</span></summary>
    <div class="stack" style="margin-top:.75rem"><p class="faint" style="margin:0">有料化の前に作った試合を、ここにまとめています。消えてはいません。押せば今までどおり開けます。続けて使うものは「上の一覧に戻す」を押してください。</p>
    <div class="row"><button class="btn btn-ghost btn-sm" data-action="legacy-in-all">全部を上の一覧に戻す</button></div>
    <div class="event-grid">${old.map((x) => `<div class="legacy-item">${eventCardHTML(x)}<button class="btn btn-ghost btn-sm" data-action="legacy-in" data-id="${esc(x.id)}">上の一覧に戻す</button></div>`).join("")}</div></div></details>`;
  }
  /* ===== アドレスの引っ越し(独自ドメインへ) =====
     ログインせずに作った試合は、この端末のこのアドレスだけに保存されている。
     引っ越すと新しいアドレスでは見えないので、前もって知らせ、「アカウントに取り込む」か「新しいアドレスへ移す」で運べるようにする。
     MOVE.to(新しいアドレス)・MOVE.date(切りかえ日)は、決まったら入れる */
  const MOVE = { to: "", date: "" };
  const OLD_ORIGIN = "https://huangwox-prog.github.io";
  App.MOVE = MOVE;
  function moveNoticeHTML(mine) {
    if (!mine.length || !(App.forceOldSite || location.origin === OLD_ORIGIN)) return "";
    try {
      // ゲストの試合がある端末の数をはかる(中身は送らない。1日1回)
      const d = new Date().toISOString().slice(0, 10);
      if (window.goatcounter && window.goatcounter.count && localStorage.getItem("nico-guest-ping") !== d) {
        window.goatcounter.count({ path: "guest-local-events", title: `ゲストの試合 ${mine.length}件`, event: true });
        localStorage.setItem("nico-guest-ping", d);
      }
    } catch (x) {}
    return `<section class="card stack move-note"><b>📣 ${MOVE.date ? esc(MOVE.date) + "に" : "近日中に"}、にこシステムのアドレスが変わります</b><span>ログインせずに作った試合(この端末に${mine.length}件)は、新しいアドレスでは見えなくなります。続けて使うには、どちらかをしてください。</span>
      <ol style="margin:0;padding-left:1.3em"><li>「ログイン・新規登録」してから、はじめの画面の下の「アカウントに取り込む」を押す(おすすめ。スマホとPCで同じデータを使えます)</li>${MOVE.to ? `<li>ログインしないなら、下の「新しいアドレスへ移す」を押す</li>` : ""}</ol>
      <div class="row"><button class="btn btn-primary btn-sm" data-action="go-login">ログイン・新規登録</button>${MOVE.to ? `<button class="btn btn-secondary btn-sm" data-action="move-out">新しいアドレスへ移す</button>` : ""}</div></section>`;
  }
  /* 前のアドレス → 新しいアドレスへ、この端末の試合を運ぶ(新しいアドレスの画面を開いて、そこへ渡す) */
  App.A["move-out"] = () => {
    if (!MOVE.to) return;
    const to = new URL(MOVE.to),
      w = window.open(to.href.replace(/#.*$/, "") + "#move-in", "_blank");
    if (!w) return toast("新しい画面を開けませんでした。ポップアップを許可してください");
    const onMsg = (ev) => {
      if (ev.origin !== to.origin || !ev.data || ev.data.type !== "nico-move-ready") return;
      let data = "";
      try {
        data = localStorage.getItem(LS_KEY) || "";
      } catch (x) {}
      w.postMessage({ type: "nico-move", data }, to.origin);
      removeEventListener("message", onMsg);
    };
    addEventListener("message", onMsg);
  };
  /* 新しいアドレス側: 前のアドレスから試合を受けとる(前のアドレスから開かれたときだけ) */
  if (location.hash === "#move-in" && window.opener && location.origin !== OLD_ORIGIN) {
    addEventListener("message", (ev) => {
      if (ev.origin !== OLD_ORIGIN || !ev.data || ev.data.type !== "nico-move") return;
      let got = 0;
      try {
        const inc = JSON.parse(ev.data.data || "{}") || {},
          cur = JSON.parse(localStorage.getItem(LS_KEY) || "{}") || {};
        Object.keys(inc).forEach((k) => {
          if (!cur[k]) {
            cur[k] = inc[k];
            got++;
          }
        });
        localStorage.setItem(LS_KEY, JSON.stringify(cur));
      } catch (x) {}
      history.replaceState(null, "", location.pathname);
      alert(got ? `前のアドレスから ${got} 件の試合を移しました` : "移す試合はありませんでした(もう移してあります)");
      location.reload();
    });
    try {
      window.opener.postMessage({ type: "nico-move-ready" }, OLD_ORIGIN);
    } catch (x) {}
  }
  /* 規約などへのリンク(はじめの画面のいちばん下) */
  function legalFooter() {
    const u = "https://huangwox-prog.github.io/study-apps/loveall/";
    return `<p class="legal-foot"><a href="${u}terms.html" target="_blank" rel="noopener">利用規約</a><a href="${u}privacy.html" target="_blank" rel="noopener">プライバシーポリシー</a><a href="${u}tokushoho.html" target="_blank" rel="noopener">特定商取引法に基づく表記</a>${window.Cloud && window.Cloud.configured ? `<button class="link-btn" data-action="report-open">不具合・要望・アイデアを送る</button>` : ""}</p>`;
  }
  /* ログインしているときだけ:アカウントとログアウト、ログイン前のデータの取り込み */
  function accountHTML() {
    if (window.Cloud && window.Cloud.guest) return ""; // 案内は、はじめの画面の上(guest-bar)に出している
    if (!Store.cloud || !window.Cloud || !window.Cloud.user) return "";
    const loc = Store.localOnly();
    const imp = loc.length
      ? `<div class="card stack"><b>この端末に、ログイン前のデータが ${loc.length} 件あります</b><span class="faint">${loc
          .slice(0, 5)
          .map((x) => esc(x.name || "(名前なし)"))
          .join(
            "、"
          )}${loc.length > 5 ? " ほか" : ""}</span><div class="row"><button class="btn btn-primary btn-sm" data-action="import-local">アカウントに取り込む</button></div><span class="faint">取り込むと、ほかの端末(スマホなど)からも見られます。この端末の元のデータは消えません。</span></div>`
      : "";
    return `<section class="stack">${imp}<div class="account-box faint"><span>ログイン中:${esc(window.Cloud.user.email || "")}</span><button class="link-btn" data-action="logout">ログアウト</button></div></section>`;
  }
  /* ほかの顧問・コーチが主催の練習試合(顧問・コーチとして入っている)の印 */
  const hostTag = (x) => {
    if (!Store.foreign(x.id)) {
      const n = App.cohostCount ? App.cohostCount(x.id) : 0;
      return n ? `<span class="chip chip-cohost">共同開催・顧問・コーチ ${n}人が参加</span>` : "";
    }
    const n = App.ownerName ? App.ownerName(x.id) : "";
    return `<span class="chip chip-cohost">共同開催・主催 ${esc(n || "ほかの顧問・コーチ")}</span>`;
  };
  function eventCardHTML(x) {
    const fo = Store.foreign(x.id);
    if (ui.confirmDel === x.id)
      return fo
        ? `<div class="card event-card is-confirm"><b>「${esc(x.name)}」から抜けますか？</b><span class="faint">主催の顧問・コーチの試合は消えません。もう一度入るには、顧問・コーチ用コードが要ります。</span><div class="row"><button class="btn btn-del btn-sm" data-action="del-home-yes" data-id="${x.id}">抜ける</button><button class="btn btn-ghost btn-sm" data-action="del-home-no">やめる</button></div></div>`
        : `<div class="card event-card is-confirm"><b>「${esc(x.name)}」を削除しますか？</b><span class="faint">元に戻せません。</span><div class="row"><button class="btn btn-del btn-sm" data-action="del-home-yes" data-id="${x.id}">削除する</button><button class="btn btn-ghost btn-sm" data-action="del-home-no">やめる</button></div></div>`;
    const t = Core.totals(x);
    return `<div class="card event-card${fo ? " is-cohost" : ""}"><button class="event-open" data-action="open-event" data-id="${x.id}"><span class="chip chip-live">${modeName(x)}${x.type === "doubles" ? "・ダブルス" : ""}</span>${hostTag(x)}<b class="event-name">${esc(x.name)}</b><span class="faint">${esc(x.date || "")} · ${x.players.length}人 · 試合 ${t.finished}/${t.total}</span></button><button class="event-del" data-action="del-home" data-id="${x.id}">${fo ? "抜ける" : `${TRASH} 削除`}</button></div>`;
  }
  /* ホームの一覧: 大会運営の種目は、大会ごとに1枚のカードにまとめる */
  function cardsHTML(arr) {
    const seen = new Set();
    return arr
      .map((x) => {
        const tid = x.taikai && x.taikai.id;
        if (!tid || !App.taikaiCardHTML) return eventCardHTML(x);
        if (seen.has(tid)) return "";
        seen.add(tid);
        return App.taikaiCardHTML(tid);
      })
      .join("");
  }
  App.eventCardHTML = eventCardHTML;
  function createHTML(mode) {
    if (mode === "taikai" && App.taikaiCreateHTML) return App.taikaiCreateHTML();
    const dbl = mode !== "practice";
    return `<button class="back-btn" data-action="cancel-create"><span>‹</span>戻る</button>
    <form class="card stack" data-form="create"><h2>${MODES[mode][0]}を作る</h2>
      <label class="field"><span>名前</span><input class="input" name="name" maxlength="60" placeholder="例:春の部内戦" required></label>
      ${
        dbl
          ? `<div class="field"><span>種目</span><div class="choice-grid two">
        <label class="choice"><input type="radio" name="type" value="singles" checked><b>シングルス</b><span class="faint">1人ずつ</span></label>
        <label class="choice"><input type="radio" name="type" value="doubles"><b>ダブルス</b><span class="faint">2人を選んでペアにする</span></label></div></div>`
          : `<p class="faint" style="margin:0">練習試合は、回転ごとにシングルスかダブルスを選べます。</p>`
      }
      <div class="row"><button class="btn btn-aurora" type="submit">作る</button></div></form>`;
  }

