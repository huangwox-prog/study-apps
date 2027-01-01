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
  /* 入口の順: 選手用コード → 顧問・コーチ用コード → マイ選手(しだ 12/30) */
  function homeHTML() {
    const list = sortedEvents();
    if (ui.createMode) return createHTML(ui.createMode);
    const makeGrid = `<div class="make-grid">${["practice", "taikai"]
      .map((k) => [k, MODES[k]])
      .map(([k, [n]]) => `<button class="make-card mk-${esc(k)}" data-action="pick-mode" data-mode="${esc(k)}"><span class="mk-art" aria-hidden="true">${MAKE_ART[k] || ""}</span><b>${n}</b><span class="mk-desc">${MAKE_DESC[k] || ""}</span></button>`)
      .join("")}</div>`;
    if (isGuest()) {
      const left = guestMakeLeft(),
        mine = list.filter((x) => x.guestMade || x.guestSample),
        old = list.filter((x) => !x.guestMade && !x.guestSample);
      return `${App.coachInviteTop ? App.coachInviteTop() : ""}<div class="home-head"><h2 class="home-title">何を作りますか？</h2></div>
    ${moveNoticeHTML()}
    <section class="guest-bar"><div><b>ログインせずに使っています</b><span>${
      !GUEST_LIMITS
        ? "データはこの端末だけに保存されます。ログインすると、PCとスマホで同じデータを使えて、マイ選手・選手用コードも使えます。"
        : left
          ? `ログインしなくても、あと${left}試合作れます(この端末だけに保存)。`
          : `ログインせずに作れる${GUEST_MAKE}試合を使い切りました。続けて作るには、ログイン(新規登録)してください。`
    }</span></div><button class="btn btn-primary" data-action="go-login">ログイン・新規登録</button></section>
    ${left ? makeGrid : ""}
    ${left ? welcomeHTML() : ""}
    <div class="samples faint"><span class="samples-h">見てみたいとき</span><div class="samples-row"><b>練習試合の見本</b><button class="link-btn" data-action="sample" data-type="practice64">64人・名簿だけ</button><button class="link-btn" data-action="sample" data-type="demo">90人・3日間・結果入り(成績の見え方を見る)</button></div><div class="samples-row"><b>大会運営の見本</b><button class="link-btn" data-action="sample-taikai">男子シングルス32人・女子ダブルス16組・男子団体8校(結果入り)</button><button class="link-btn" data-action="sample-taikai" data-blank="1">同じ大会・結果なし(点数を自分で入れて試す)</button></div>${GUEST_LIMITS ? `<span>(見本は人の追加${GUEST_ADDS}人まで)</span>` : ""}</div>
    ${joinCard()}${App.coachHomeHTML ? App.coachHomeHTML() : ""}${App.rosterHomeCard ? App.rosterHomeCard() : ""}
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
    return `${moveNoticeHTML()}<div class="home-head"><h2 class="home-title">何を作りますか？</h2></div>
    ${makeGrid}
    ${welcomeHTML()}
    <div class="samples faint"><span class="samples-h">見てみたいとき</span><div class="samples-row"><b>練習試合の見本</b><button class="link-btn" data-action="sample" data-type="practice64">64人・名簿だけ</button><button class="link-btn" data-action="sample" data-type="demo">90人・3日間・結果入り(成績の見え方を見る)</button></div><div class="samples-row"><b>大会運営の見本</b><button class="link-btn" data-action="sample-taikai">男子シングルス32人・女子ダブルス16組・男子団体8校(結果入り)</button><button class="link-btn" data-action="sample-taikai" data-blank="1">同じ大会・結果なし(点数を自分で入れて試す)</button></div></div>
    ${joinCard()}${seenHTML()}${App.coachHomeHTML ? App.coachHomeHTML() : ""}${App.rosterHomeCard ? App.rosterHomeCard() : ""}
    ${cur.length ? `<section class="stack"><h3>続きから</h3><div class="event-grid">${cardsHTML(cur)}</div></section>` : ""}
    ${old.length ? legacyHTML(old) : ""}
    ${accountHTML()}${legalFooter()}`;
  }
  /* ===== 選手コードで見た試合(12/26 しだ「ログインしてる選手は、選手コードで入ったことある試合を続きからみたいに確認できる？」) =====
     ログイン中の人が選手コードで入った試合を、サーバーが覚えている(share_get の中で。主催・共同の顧問・コーチは覚えない)。
     ここではその一覧(seen_list)を出すだけ。押すと、コードがまだ使えればいつもの選手の画面、使えなければ見るだけ(Share.openSeen)。
     読むのは、はじめの画面に来たときだけ(描き直しのたびには読まない)。SQL を流す前・電波がないときは何も出さない */
  const SEEN = { list: null, loading: false, confirm: null };
  const seenOn = () => !!(window.Cloud && !window.Cloud.guest && window.Cloud.user && window.Cloud.client && window.Share && window.Share.openSeen);
  async function seenLoad() {
    if (!seenOn()) return (SEEN.loading = false);
    let r = null;
    try {
      r = await window.Cloud.client.rpc("seen_list");
    } catch (x) {}
    SEEN.loading = false;
    const d = r && !r.error && Array.isArray(r.data) ? r.data : [];
    SEEN.list = d.filter((x) => x && typeof x.owner === "string" && typeof x.event === "string" && x.owner && x.event);
    if (ui.view === "home") render();
  }
  const seenKey = (x) => x.owner + "|" + x.event;
  /* 念のため: 自分の試合・共同開催で入っている試合(同じ主催)は出さない(「続きから」と二重にならないように。サーバーでも外している) */
  const seenItems = () =>
    (SEEN.list || []).filter((x) => {
      const me = window.Cloud && window.Cloud.user && window.Cloud.user.id;
      if (me && x.owner === me) return false;
      if (!events[x.event]) return true;
      return Store.foreign(x.event) && Store.owner.get(x.event) !== x.owner;
    });
  const seenFind = (b) => seenItems().find((x) => x.owner === b.dataset.owner && x.event === b.dataset.ev);
  /* 「一覧から外す」の確かめを閉じる(ほかの画面へ動いたとき・削除や抜けるの確かめを開いたとき) */
  App.seenReset = () => {
    SEEN.confirm = null;
  };
  function seenCardHTML(x) {
    const tk = x.kind === "taikai",
      nm = String(x.name || "").trim() || (tk ? "大会" : "練習試合"),
      at = `data-owner="${esc(x.owner)}" data-ev="${esc(x.event)}"`,
      n = Number(tk ? x.cats : x.players),
      sub = [x.date ? esc(String(x.date)) : "", n >= 0 && isFinite(n) ? `${n}${tk ? "種目" : "人"}` : ""].filter(Boolean).join(" · ");
    if (SEEN.confirm === seenKey(x))
      return `<div class="card event-card is-confirm"><b>「${esc(nm)}」を一覧から外しますか？</b><span class="faint">試合は消えません。もう一度入るには選手コードが要ります。</span><div class="row"><button class="btn btn-del btn-sm" data-action="seen-del-yes" ${at}>外す</button><button class="btn btn-ghost btn-sm" data-action="seen-del-no">やめる</button></div></div>`;
    return `<div class="card event-card is-seen"><button class="event-open" data-action="seen-open" ${at}><span class="chip chip-live">${tk ? "大会運営" : "練習試合"}</span><b class="event-name">${esc(nm)}</b>${sub ? `<span class="faint">${sub}</span>` : ""}</button><button class="event-del" data-action="seen-del" ${at}>一覧から外す</button></div>`;
  }
  function seenHTML() {
    if (!seenOn()) return "";
    // はじめの画面に来たとき(前に描いたのが別の画面のとき)だけ読み直す。histKey は描いたあとで "home" になる
    if (histKey !== "home") SEEN.confirm = null; // ほかの画面から来たときは、外す確かめを閉じておく
    if (!SEEN.loading && (SEEN.list === null || histKey !== "home")) {
      SEEN.loading = true; // 続けて描いても1回だけ読む
      setTimeout(seenLoad, 0);
    }
    const l = seenItems();
    if (!l.length) return "";
    return `<section class="stack seen-list"><h3>選手コードで見た試合</h3><div class="event-grid">${l.map(seenCardHTML).join("")}</div></section>`;
  }
  App.A["seen-open"] = (b) => {
    const x = seenFind(b);
    if (!x || !seenOn()) return;
    SEEN.confirm = null;
    // コードが使えればいつもどおり。押すまでに切れていたら、見るだけで開く({ owner, event } を渡す)
    if (typeof x.code === "string" && /^[0-9]{8}$/.test(x.code)) window.Share.open(x.code, null, { owner: x.owner, event: x.event });
    else window.Share.openSeen(x.owner, x.event);
  };
  App.A["seen-del"] = (b) => {
    const x = seenFind(b);
    SEEN.confirm = x ? seenKey(x) : null;
    if (x) Object.assign(ui, { confirmDel: null, tkDelHome: null }); // 削除・抜けるの確かめと同時に開かない
    render();
  };
  App.A["seen-del-no"] = () => {
    SEEN.confirm = null;
    render();
  };
  App.A["seen-del-yes"] = async (b) => {
    const x = seenFind(b);
    SEEN.confirm = null;
    if (!x || !seenOn()) return render();
    let r = null;
    try {
      r = await window.Cloud.client.rpc("seen_forget", { p_owner: x.owner, p_event: x.event });
    } catch (e) {}
    if (!r || r.error) {
      toast("外せませんでした。電波を確かめて、もう一度ためしてください");
      return render();
    }
    SEEN.list = (SEEN.list || []).filter((y) => y !== x);
    toast("一覧から外しました");
    render();
  };
  /* はじめての人だけ: 最初の対戦表までの3ステップ。見本以外を1つでも作ったら、または「閉じる」で出なくなる。
     12/24: いちばん下だと iPad でも画面の外だったので、「練習試合・大会運営」のすぐ下に出す */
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
    <div class="wl-acts"><button class="btn wl-main" data-action="sample" data-type="practice">見本で試してみる(1分)</button></div><button class="wl-close" data-action="welcome-off">この案内を閉じる</button></div>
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
  /* ===== アドレスの引っ越し(独自ドメイン nico-system.com へ。2026-12-20) =====
     ブラウザの保存(ログインせずに作った試合・ログイン中のしるし)は、アドレスごとに別。
     前のアドレスで開いた人は、
       ・運ぶものがない人 → 画面を出す前に新しいアドレスへ自動で転送(head の gateway。build.mjs で前のアドレス用にだけ入れる)
       ・運ぶものがある人 → はじめの画面の上の「新しいアドレスへ移る」を1回押すと、試合とログインを持って移る
     前のアドレスもそのまま使える(押さなければ今までどおり) */
  const MOVE = { to: "https://nico-system.com/" };
  const OLD_ORIGIN = "https://huangwox-prog.github.io";
  App.MOVE = MOVE;
  const isOld = () => !!MOVE.to && (App.forceOldSite || location.origin === OLD_ORIGIN);
  /* 運ぶもの: ログインせずに作った試合とその控え、マイ選手(名簿)、ログインせずに使う設定、見た目の設定、ログイン中のしるし、
     ログイン中の人のこの端末の控えと、まだサーバーに送っていない変更(arca-league-v1:<人の id>・…:dirty・…#roster) */
  const MOVE_KEYS = (k) =>
    /^arca-league-v1(-backup)?(:[0-9a-f-]+)?(#roster|:dirty|:base|:co)?$/.test(k) || k === THEME_KEY || /^(clear-guest|clear-guest-made|nico-grade-order|nico-hide-rank)$/.test(k) || /^sb-[a-z0-9]+-auth-token$/.test(k);
  /* 受けとったものを、新しいアドレスにもともとあるものと合わせる(もともとあるものは消さない) */
  const moveMerge = (k, inc, curRaw) => {
    const P = (t, d) => {
      try {
        return JSON.parse(t || "null") || d;
      } catch (x) {
        return d;
      }
    };
    if (/#roster$/.test(k)) {
      const a = P(inc, null),
        cur = P(curRaw, null);
      if (!a || !Array.isArray(a.players)) return curRaw;
      if (!cur || !Array.isArray(cur.players)) return inc;
      const have = new Set(cur.players.map((x) => x && x.id));
      a.players.forEach((x) => x && !have.has(x.id) && cur.players.push(x));
      cur.updatedAt = Math.max(cur.updatedAt || 0, a.updatedAt || 0);
      return JSON.stringify(cur);
    }
    if (/:dirty$/.test(k)) return JSON.stringify([...new Set([].concat(P(curRaw, []), P(inc, [])))]);
    /* 送っていない変更の「変え始めたときの形」・ほかの顧問・コーチの試合の控え: 新しいアドレスにまだ無い試合の分だけ足す(12/25) */
    if (/:(base|co)$/.test(k)) {
      const a = P(inc, {}),
        cur = P(curRaw, {});
      Object.keys(a).forEach((id) => !cur[id] && (cur[id] = a[id]));
      return JSON.stringify(cur);
    }
    if (/^sb-|^arca-league-theme$|^clear-|^nico-/.test(k)) return curRaw == null ? inc : curRaw;
    /* 試合のまとまり: ない試合を足す。両方にある試合は、あとで変えた方を使う(同じ端末なので時計は同じ)。
       前はログインせずに作った試合だけ「新しいアドレスにある方」のままで、一度移ったあと前のアドレスで続けた分が移らなかった(12/25) */
    const a = P(inc, {}),
      cur = P(curRaw, {});
    Object.keys(a).forEach((id) => {
      if (!cur[id] || (a[id] && (a[id].updatedAt || 0) > (cur[id].updatedAt || 0))) cur[id] = a[id];
    });
    return JSON.stringify(cur);
  };
  function moveNoticeHTML() {
    if (!isOld()) return "";
    if (window.NICO_STAY)
      return `<section class="card stack move-note"><b>🏫 学校のネットワーク用の入口で開いています</b><span>この端末では新しいアドレスへ移りません。ログインすれば、いつもの試合や名簿をそのまま使えます。</span></section>`;
    const host = new URL(MOVE.to).host;
    return `<section class="card stack move-note"><b>📣 にこシステムは <span style="white-space:nowrap">${esc(host)}</span> に引っ越しました</b><span>下のボタンを押すと、この端末の試合とログインをそのまま持って、新しいアドレスへ移ります。ブックマークやホーム画面のアイコンは、移ったあとで新しいアドレスから付け直してください。</span>
      <div class="row"><button class="btn btn-primary btn-sm" data-action="move-out">新しいアドレスへ移る</button></div></section>`;
  }
  /* 前のアドレス → 新しいアドレスへ、この端末のデータを運ぶ(新しいアドレスの画面を開いて、そこへ渡す) */
  App.A["move-out"] = () => {
    if (!MOVE.to) return;
    const to = new URL(MOVE.to),
      w = window.open(to.href.replace(/#.*$/, "") + "#move-in", "_blank");
    if (!w) return toast("新しい画面を開けませんでした。ポップアップを許可してください");
    let done = false;
    const onMsg = (ev) => {
      if (ev.origin !== to.origin || !ev.data) return;
      if (ev.data.type === "nico-move-ready") {
        const data = {};
        try {
          for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (MOVE_KEYS(k)) data[k] = localStorage.getItem(k);
          }
        } catch (x) {}
        w.postMessage({ type: "nico-move", v: 2, data }, to.origin);
      } else if (ev.data.type === "nico-move-done") {
        done = true;
        removeEventListener("message", onMsg);
        try {
          localStorage.setItem("nico-moved", "1");
        } catch (x) {}
        try {
          w.close();
        } catch (x) {}
        location.replace(to.href.replace(/#.*$/, "") + "#moved=" + (ev.data.got | 0));
      }
    };
    addEventListener("message", onMsg);
    setTimeout(() => {
      if (!done) toast("うまく移れませんでした。ログインして「アカウントに取り込む」を使うか、Safari・Chromeで開き直してください", 8000);
    }, 15000);
  };
  /* 新しいアドレス側: 前のアドレスから受けとる(前のアドレスから開かれたときだけ。元のデータは上書きしない) */
  if (location.hash === "#move-in" && window.opener && location.origin !== OLD_ORIGIN) {
    addEventListener("message", (ev) => {
      if (ev.origin !== OLD_ORIGIN || !ev.data || ev.data.type !== "nico-move") return;
      let got = 0;
      try {
        const inc = ev.data.v === 2 ? ev.data.data || {} : { [LS_KEY]: ev.data.data || "" };
        Object.keys(inc).forEach((k) => {
          if (!MOVE_KEYS(k) || typeof inc[k] !== "string") return;
          const curRaw = localStorage.getItem(k);
          if (k === LS_KEY) {
            const a = JSON.parse(inc[k] || "{}") || {},
              cur = JSON.parse(curRaw || "{}") || {};
            Object.keys(a).forEach((id) => a[id] && !a[id].guestSample && (!cur[id] || (a[id].updatedAt || 0) > (cur[id].updatedAt || 0)) && got++);
          }
          const v = moveMerge(k, inc[k], curRaw);
          if (v != null && v !== curRaw) localStorage.setItem(k, v);
        });
      } catch (x) {}
      history.replaceState(null, "", location.pathname);
      try {
        ev.source.postMessage({ type: "nico-move-done", got }, OLD_ORIGIN);
      } catch (x) {}
      setTimeout(() => location.reload(), 1500); // 前の画面が閉じてくれなかったとき
    });
    try {
      window.opener.postMessage({ type: "nico-move-ready" }, OLD_ORIGIN);
    } catch (x) {}
  }
  /* 移ったあと: 何件移ったかを知らせる */
  {
    const m = /^#moved=(\d+)$/.exec(location.hash);
    if (m) {
      history.replaceState(null, "", location.pathname + location.search);
      setTimeout(() => toast(+m[1] ? `前のアドレスから ${m[1]} 件の試合を移しました` : "新しいアドレスに移りました"), 600);
    }
  }
  /* 規約などへのリンク(はじめの画面のいちばん下) */
  function legalFooter() {
    const u = (location.hostname === "huangwox-prog.github.io" ? "https://huangwox-prog.github.io/study-apps/loveall/" : "https://nico-system.com/about/") /* 紹介ページ・規約: 前のアドレスで開いた人(学校のフィルター)は前の場所、ほかは nico-system.com/about/(12/26) */;
    /* 検索(Google など)向けに、このアプリが何かを短く書く。小さく目立たない字で */
    const about = `<section class="home-about"><h1>にこシステム(バドミントン対戦表メーカー)</h1><p>バドミントン部の顧問・コーチのための、対戦表づくりのWebアプリです。練習試合・合同練習の組み合わせを、ランクと学校を見て回転ごとに自動で作ります。大会のリーグ戦・トーナメント、審判用紙、成績の集計もできます。iPad・スマホ・パソコンで使えます。</p></section>`;
    return `${about}<p class="legal-foot"><a href="${esc(u)}" target="_blank" rel="noopener">にこシステムの紹介</a><a href="${esc(u)}terms.html" target="_blank" rel="noopener">利用規約</a><a href="${esc(u)}privacy.html" target="_blank" rel="noopener">プライバシーポリシー</a><a href="${esc(u)}tokushoho.html" target="_blank" rel="noopener">特定商取引法に基づく表記</a>${window.Cloud && window.Cloud.configured ? `<button class="link-btn" data-action="report-open">不具合・要望・アイデアを送る</button>` : ""}</p>`;
  }
  /* 紹介(拡散)ボタン: スマホ・iPad は「共有」の画面、パソコンはアドレスをコピー */
  const APP_URL = "https://nico-system.com/";
  const copyText = async (t) => {
    try {
      await navigator.clipboard.writeText(t);
      return true;
    } catch (e) {
      // 古いブラウザ・アーティファクトの中など: 選んでコピー
      try {
        const ta = document.createElement("textarea");
        ta.value = t;
        ta.setAttribute("readonly", "");
        ta.style.cssText = "position:fixed;top:0;left:0;opacity:0";
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        ta.remove();
        return ok;
      } catch (x) {
        return false;
      }
    }
  };
  App.A["app-share"] = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: "にこシステム", url: APP_URL });
        return;
      } catch (e) {
        if (e && e.name === "AbortError") return; // 途中でやめた
      }
    }
    const ok = await copyText(APP_URL);
    toast(ok ? "アドレスをコピーしました" : `コピーできませんでした。${APP_URL} を送ってください`);
  };
  /* ログインしているときだけ:アカウントとログアウト、ログイン前のデータの取り込み */
  function accountHTML() {
    if (window.Cloud && window.Cloud.guest) return ""; // 案内は、はじめの画面の上(guest-bar)に出している
    if (!Store.cloud || !window.Cloud || !window.Cloud.user) return "";
    const loc = window.Cloud.importWanted && window.Cloud.importWanted() ? Store.localOnly() : [];
    const imp = loc.length
      ? `<div class="card stack"><b>この端末に、ログイン前のデータが ${loc.length} 件あります</b><span class="faint">${loc
          .slice(0, 5)
          .map((x) => esc(x.name || "(名前なし)"))
          .join(
            "、"
          )}${loc.length > 5 ? " ほか" : ""}</span><div class="row"><button class="btn btn-primary btn-sm" data-action="import-local">アカウントに取り込む</button><button class="btn btn-ghost btn-sm" data-action="import-skip">自分のデータではない</button></div><span class="faint">取り込むと、ほかの端末(スマホなど)からも見られます。この端末の元のデータは消えません。</span></div>`
      : "";
    return `<section class="stack">${imp}<div class="account-box faint"><span>ログイン中:${esc(window.Cloud.user.email || "")}</span><button class="link-btn" data-action="logout">ログアウト</button></div></section>`;
  }
  /* ほかの顧問・コーチが主催の練習試合(顧問・コーチとして入っている)の印 */
  const hostTag = (x) => {
    if (!Store.foreign(x.id)) {
      const n = App.cohostCount ? App.cohostCount(x.id) : 0;
      return n ? `<span class="chip chip-cohost">共同開催・顧問・コーチ ${n}人が参加</span>` : "";
    }
    // 大会の種目は、大会(入れ物)の主催の名前を使う(種目そのものは招待の一覧にない)
    const sh = !x.tkShell && x.taikai ? Object.values(App.events()).find((y) => y.tkShell && y.taikai && y.taikai.id === x.taikai.id) : null;
    const n = App.ownerName ? App.ownerName(x.id) || (sh ? App.ownerName(sh.id) : "") : "";
    return `<span class="chip chip-cohost">共同開催・主催 ${esc(n || "ほかの顧問・コーチ")}</span>`;
  };
  function eventCardHTML(x) {
    const fo = Store.foreign(x.id);
    if (ui.confirmDel === x.id)
      return fo
        ? `<div class="card event-card is-confirm"><b>「${esc(x.name)}」から抜けますか？</b><span class="faint">主催の顧問・コーチの試合は消えません。もう一度入るには、顧問・コーチ用コードが要ります。</span><div class="row"><button class="btn btn-del btn-sm" data-action="del-home-yes" data-id="${esc(x.id)}">抜ける</button><button class="btn btn-ghost btn-sm" data-action="del-home-no">やめる</button></div></div>`
        : `<div class="card event-card is-confirm"><b>「${esc(x.name)}」を消しますか？</b><span class="faint">元に戻せません。</span><div class="row"><button class="btn btn-del btn-sm" data-action="del-home-yes" data-id="${esc(x.id)}">消す</button><button class="btn btn-ghost btn-sm" data-action="del-home-no">やめる</button></div></div>`;
    const t = Core.totals(x);
    return `<div class="card event-card${fo ? " is-cohost" : ""}"><button class="event-open" data-action="open-event" data-id="${esc(x.id)}"><span class="chip chip-live">${modeName(x)}${x.type === "doubles" ? "・ダブルス" : ""}</span>${hostTag(x)}<b class="event-name">${esc(x.name)}</b><span class="faint">${esc(x.date || "")} · ${x.players.length}人 · 試合 ${t.finished}/${t.total}</span></button><button class="event-del" data-action="del-home" data-id="${esc(x.id)}">${fo ? "抜ける" : `${TRASH} 消す`}</button></div>`;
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
  /* 練習試合の名前を入れずに作ったときの名前: 「1月1日の練習試合」。同じ名前がもうあれば「(2)」「(3)」…を付ける(しだ 1/1) */
  function practiceAutoName() {
    const [, m, d] = Core.today().split("-").map(Number),
      base = `${m}月${d}日の練習試合`,
      used = new Set(Object.values(App.events()).map((x) => x.name));
    let name = base;
    for (let i = 2; used.has(name); i++) name = `${base}(${i})`;
    return name;
  }
  function createHTML(mode) {
    if (mode === "taikai" && App.taikaiCreateHTML) return App.taikaiCreateHTML();
    const dbl = mode !== "practice";
    return `<button class="back-btn" data-action="cancel-create"><span>‹</span>戻る</button>
    <form class="card stack" data-form="create"><h2>${MODES[mode][0]}を作る</h2>
      <label class="field"><span>名前</span><input class="input" name="name" maxlength="60" placeholder="例:春の部内戦"${dbl ? " required" : ""}></label>
      ${dbl ? "" : `<p class="faint" style="margin:0">名前を入れなくても作れます。そのときは「${esc(practiceAutoName())}」になります。</p>`}
      ${
        dbl
          ? `<div class="field"><span>種目</span><div class="choice-grid two">
        <label class="choice"><input type="radio" name="type" value="singles" checked><b>シングルス</b><span class="faint">1人ずつ</span></label>
        <label class="choice"><input type="radio" name="type" value="doubles"><b>ダブルス</b><span class="faint">2人を選んでペアにする</span></label></div></div>`
          : `<p class="faint" style="margin:0">練習試合は、回転ごとにシングルスかダブルスを選べます。</p>`
      }
      <div class="row"><button class="btn btn-aurora" type="submit">作る</button></div></form>`;
  }

