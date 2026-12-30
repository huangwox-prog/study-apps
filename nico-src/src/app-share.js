/* ============================================================
   にこシステム 生徒用コード (app-share) — 顧問・コーチが練習試合の8桁コードを出す・止める・変える
   - ログインしているとき(公開ページ)だけ出す。claude.ai 版と「ログインせずに使う」では出さない
   - 生徒の画面は src/share.js。サーバーの決まりは supabase/share.sql
   ============================================================ */
(() => {
  "use strict";
  const { A, F, esc } = App;
  const cloud = () => (window.Cloud && window.Cloud.client && window.Cloud.user ? window.Cloud : null);
  const S = { open: false, loading: false, code: null, enabled: true, err: "", big: false, coach: null, coachErr: "" };
  const spaced = (c) => (c ? c.slice(0, 4) + " " + c.slice(4) : "");
  /* 学校用の入口(?school=1)で開いているときは、選手・コーチに渡すアドレスにも付けて、相手の端末も新しいアドレスへ移らないようにする */
  const SCH = () => (window.NICO_STAY ? "&school=1" : "");
  const joinUrl = (c) => location.origin + location.pathname + "?code=" + c + SCH();
  // 顧問・コーチ用のURLは、LINEで送られて開かれることが多い。LINEの中のブラウザでは印刷・PDFが使えず、ログインも残らないので、
  // LINEで押したときは Safari・Chrome で開くようにする(openExternalBrowser=1。LINE以外では何もしない。開いたらアドレスから消える)
  const coachUrl = (c) => location.origin + location.pathname + "?coach=" + c + SCH() + "&openExternalBrowser=1";
  // 画面に見せるときは、LINE用の印(openExternalBrowser=1)を外す(先生には意味が分からないので。コピーするURLには付ける)
  const coachShow = (c) => coachUrl(c).replace("&openExternalBrowser=1", "");
  /* 顧問・コーチ用コードのURL(?coach=)で開いたら覚えておき、ログインしたあとのはじめの画面で、参加の画面を出す */
  /* 新規登録の確認メールのリンクは、別のタブ(別のブラウザのことも)で開く。sessionStorage はタブごとなので、
     この端末の localStorage にも2日だけ控えておく(確認メールのリンク自体にも ?coach= を付ける: cloud.js の coachQ) */
  const PEND = "nico-coach-pend";
  const pendGet = () => {
    let c = "";
    try {
      c = sessionStorage.getItem("coach-code") || "";
    } catch (x) {}
    if (c) return c;
    try {
      const o = JSON.parse(localStorage.getItem(PEND) || "null");
      if (o && /^\d{8}$/.test(o.c || "") && Date.now() - (o.at || 0) < 2 * 86400e3) return o.c;
    } catch (x) {}
    return "";
  };
  const pendClear = () => {
    try {
      sessionStorage.removeItem("coach-code");
      sessionStorage.removeItem("coach-want");
      localStorage.removeItem(PEND);
    } catch (x) {}
  };
  App.coachPend = pendGet;
  try {
    const qc = new URLSearchParams(location.search).get("coach");
    if (qc) {
      const c = qc.replace(/\D/g, "").slice(0, 8);
      sessionStorage.setItem("coach-code", c);
      try {
        if (c.length === 8) localStorage.setItem(PEND, JSON.stringify({ c, at: Date.now() }));
      } catch (x) {}
      history.replaceState(null, "", location.pathname + location.hash);
    }
  } catch (x) {}
  /* 参加用URLのQRコード(SVG)。部品(vendor-qrcode.js)が読めないときは出さない */
  const qrSvg = (c, url) => {
    if (typeof window.qrcode !== "function") return "";
    try {
      const q = window.qrcode(0, "M");
      q.addData((url || joinUrl(c)) + "&from=qr"); // &from=qr: QRから来たことを数えるため(src/count.js)。開いたあとの動きは変わらない
      q.make();
      return q.createSvgTag({ cellSize: 6, margin: 4, scalable: true, alt: "参加用のQRコード" });
    } catch (x) {
      return "";
    }
  };

  /* ログインしていないとき(この端末だけに保存)も出して、押したらログインを案内する。claude.ai 版(Cloud がない)では出さない */
  /* 選手用コードは、試合の日から30日たつと使えない(サーバーの share_alive と同じ決まり。日本時間) */
  const shareOld = (e) => {
    if (!e || !/^\d{4}-\d{2}-\d{2}$/.test(e.date || "")) return false;
    const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
    return new Date(e.date + "T00:00:00Z").getTime() < new Date(today + "T00:00:00Z").getTime() - 30 * 86400e3;
  };
  App.shareOld = shareOld;
  const isForeign = (e) => !!(e && App.Store && App.Store.foreign(e.id));
  App.shareBtn = (e) =>
    window.Cloud && e.mode === "practice"
      ? `<button class="btn btn-secondary btn-sm" data-action="share-open">選手用コード(QR)</button>${isForeign(e) ? "" : `<button class="btn btn-coach btn-sm" data-action="coach-open">顧問・コーチ用コード</button>`}`
      : "";

  App.shareHTML = (e) => {
    if (!S.open || (e.mode !== "practice" && !e.tkShell)) return "";
    // 開いたあとに別の試合・大会に移ったら閉じる(前の試合のコードが出たままにしない)
    if (S.ev && S.ev !== e.id) {
      S.open = false;
      S.ev = null;
      return "";
    }
    S.ev = e.id;
    if (S.bigCoach && S.coach)
      return `<div class="share-full" data-action="coach-small"><div class="share-full-in"><b>にこシステム 顧問・コーチ用コード</b><div class="share-qr big">${qrSvg(S.coach, coachUrl(S.coach))}</div><div class="share-code num coach">${spaced(S.coach)}</div><span>ほかの学校の顧問・コーチの方: カメラで読み取ってログインすると参加できます</span><button class="btn btn-secondary" data-action="coach-small">× 閉じる</button></div></div>`;
    if (S.onlyCoach && cloud())
      return `<div class="modal-bg" data-action="share-close-bg"><div class="modal stack"><div class="card-head" style="margin:0"><div><h2>顧問・コーチ用コード</h2></div><button class="btn btn-ghost btn-sm" data-action="share-close">× 閉じる</button></div>${coachHTML(true)}</div></div>`;
    if (!cloud())
      return `<div class="modal-bg" data-action="share-close-bg"><div class="modal stack"><div class="card-head" style="margin:0"><div><h2>選手用コード</h2></div><button class="btn btn-ghost btn-sm" data-action="share-close">× 閉じる</button></div>
      <p style="margin:0">選手が自分のスマホで点数を入れる「選手用コード・QRコード」は、ログインすると使えます。点数をインターネット上で受け渡すためです。</p>
      <p class="faint" style="margin:0">いまの試合はこの端末だけに保存されています。ログインしたあと、はじめの画面の下の「アカウントに取り込む」を押すと、この試合もそのまま使えます。</p>
      <button class="btn btn-primary" data-action="go-login">ログイン・新規登録</button></div></div>`;
    const fo = isForeign(e);
    let body;
    if (S.loading) body = `<p class="faint" style="margin:0">読み込み中…</p>`;
    else if (S.code && S.coach && S.code === S.coach)
      body = `<div class="confirm perr">コードを読み込めませんでした。閉じて、もう一度開いてください。</div>`;
    else if (!S.code && fo)
      body = `<p style="margin:0">主催の顧問・コーチが選手用コードを止めています。使うときは、主催の顧問・コーチに頼んでください。</p>`;
    else if (!S.code)
      body = `<p style="margin:0">${e.tkShell ? "コードを作ると、選手が自分のスマホで、この大会の全部の実施種目の組み合わせ・自分の試合・結果を見られるようになります(点数は入れられません)。" : "コードを作ると、選手が自分のスマホで対戦を見て、点数を入れられるようになります。"}</p>
      <button class="btn btn-primary" data-action="share-new">コードを作る</button>`;
    else
      body = `${S.enabled && qrSvg(S.code) ? `<button class="share-qr" data-action="share-big" aria-label="QRコードを大きく表示">${qrSvg(S.code)}</button><p class="faint" style="margin:0;text-align:center;font-size:.82rem">スマホのカメラで読み取ると入れます。押すと大きく表示します。</p>` : ""}
      <div class="share-code num ${S.enabled ? "" : "off"}">${spaced(S.code)}</div>
      ${S.enabled ? "" : `<div class="confirm"><b>止めています。</b>このコードでは今は入れません。${e.tkShell ? "" : "点数も入れられません。"}ログインして入ったことのある選手は、見るだけで見られます。だれにも見せないときは「新しいコードにする」を押してください。</div>`}${S.enabled && shareOld(e) ? `<div class="confirm"><b>試合の日から1か月たったので、このコードはもう使えません。</b>また使うときは、日付を今日に直してください。</div>` : ""}
      ${S.enabled ? `
      <div class="share-url faint">${esc(joinUrl(S.code))}</div>
      <p class="faint" style="margin:0;font-size:.82rem">試合の日から1か月たつと、このコードは自動で使えなくなります。${e.tkShell ? "ログインして入ったことのある選手は、そのあとも見られます。" : "ログインして入ったことのある選手は、そのあとも見るだけで見られます(点数は入れられません)。"}</p>
      <div class="row"><button class="btn btn-secondary btn-sm" data-action="share-copy" data-k="code">コードをコピー</button><button class="btn btn-secondary btn-sm" data-action="share-copy" data-k="url">URLをコピー</button></div>` : ""}
      ${fo ? "" : `<div class="row"><button class="btn btn-ghost btn-sm" data-action="share-toggle">${S.enabled ? "止める" : "また使えるようにする"}</button><button class="btn btn-ghost btn-sm" data-action="share-new">新しいコードにする</button></div>`}`;
    if (S.big && S.code && S.enabled)
      return `<div class="share-full" data-action="share-small"><div class="share-full-in"><b>にこシステム 選手用コード</b><div class="share-qr big">${qrSvg(S.code)}</div><div class="share-code num">${spaced(S.code)}</div><span>カメラで読み取るか、${esc(location.host)} の「選手用コードで参加」に番号を入れてください</span><button class="btn btn-secondary" data-action="share-small">× 閉じる</button></div></div>`;
    return `<div class="modal-bg" data-action="share-close-bg"><div class="modal stack"><div class="card-head" style="margin:0"><div><h2>選手用コード</h2></div><button class="btn btn-ghost btn-sm" data-action="share-close">× 閉じる</button></div>
    ${S.err ? `<div class="confirm perr">${esc(S.err)}</div>` : ""}${body}
    <p class="faint" style="margin:0;font-size:.8rem">${e.tkShell ? "コードを知っている人は、この大会の選手の名前・学校と組み合わせ・結果を見られます。点数を入れる・組み合わせを変えることはできません。ランクやメモは見えません。" : "コードを知っている人は、選手の名前・学校と点数を見て、点数を入れられます。ランクやメモは見えません。組み合わせは変えられません。"}</p>
  </div></div>`;
  };
  /* 顧問・コーチ用コード: ほかの学校の顧問・コーチが、自分のアカウントで入って、自分のマイ選手を入れる・成績を見る・点数を入れる */
  function coachHTML(alone) {
    if (S.loading) return "";
    return `<div class="${alone ? "" : "coach-box "}stack">${alone ? "" : `<h3 style="margin:0">顧問・コーチ用コード(ほかの学校の顧問・コーチ用)</h3>`}
    <p class="faint" style="margin:0;font-size:.85rem">ほかの学校の顧問・コーチに渡すコードです。顧問・コーチが自分のアカウントでログインして「顧問・コーチ用コードで参加」に入れると、${App.ev() && App.ev().tkShell ? `<b>あなたと同じように</b>この大会の実施種目を全部使えます(あとから追加した種目も。選手を入れる・組み合わせ・点数・審判用紙印刷)。大会を消す・実施種目を追加する・コードを作り直すのは、あなただけです。参加は、あなたが「許可する」を押してからです。` : `<b>あなたと同じように</b>この練習試合を使えます(選手を入れる・回転を作る・点数・成績・PDF・顧問・コーチどうしの連絡)。試合を消す・コードを作り直すのは、あなただけです。参加は、あなたが「許可する」を押してからです。`}</p>
    ${S.coachErr ? `<div class="confirm perr">${esc(S.coachErr)}</div>` : ""}
    ${
      S.coach
        ? `${qrSvg(S.coach, coachUrl(S.coach)) ? `<button class="share-qr" data-action="coach-big" aria-label="QRコードを大きく表示">${qrSvg(S.coach, coachUrl(S.coach))}</button><p class="faint" style="margin:0;text-align:center;font-size:.82rem">カメラで読み取ると、ログインのあと参加の画面が出ます。押すと大きく表示します。</p>` : ""}<div class="share-code num coach">${spaced(S.coach)}</div><div class="share-url faint">${esc(coachShow(S.coach))}</div><div class="row"><button class="btn btn-secondary btn-sm" data-action="coach-copy">コードをコピー</button><button class="btn btn-secondary btn-sm" data-action="coach-copy" data-k="url">URLをコピー</button><button class="btn btn-ghost btn-sm" data-action="coach-new">新しいコードにする</button></div>`
        : `<button class="btn btn-secondary" data-action="coach-new">顧問・コーチ用コードを作る</button>`
    }</div>`;
  }
  async function fetchCoach() {
    const c = cloud(),
      e = App.ev();
    if (!c || !e) return;
    const { data } = await c.client.from("coach_codes").select("code").eq("event_id", e.id).maybeSingle();
    S.coach = data ? data.code : null;
    App.render();
  }

  async function fetchShare() {
    const c = cloud(),
      e = App.ev();
    if (!c || !e) return;
    S.loading = true;
    S.err = "";
    App.render();
    if (isForeign(e)) {
      C.list = null;
      await loadCoachEvents();
      const x = (C.list || []).find((y) => y.event === e.id && y.owner === App.Store.owner.get(e.id));
      S.loading = false;
      S.code = x && x.share ? x.share : null;
      S.enabled = true;
      return App.render();
    }
    const { data, error } = await c.client.from("shares").select("code,enabled").eq("event_id", e.id).maybeSingle();
    S.loading = false;
    if (error) S.err = "読み込めませんでした。電波の状態を確かめてください。";
    S.code = data ? data.code : null;
    S.enabled = data ? data.enabled : true;
    App.render();
  }

  /* ============ 大会の一番上: 招待URL(選手用・顧問・コーチ用)をすぐコピーできる ============ */
  const INV = {}; // 大会の入れ物の id → { at, code, coach, loading }
  async function loadInvite(e) {
    const c = cloud();
    if (!c) return;
    const r = (INV[e.id] = INV[e.id] || {});
    if (r.loading) return;
    r.loading = true;
    const [a, b] = await Promise.all([
      c.client.from("shares").select("code,enabled").eq("event_id", e.id).maybeSingle(),
      c.client.from("coach_codes").select("code").eq("event_id", e.id).maybeSingle(),
    ]);
    r.loading = false;
    r.at = Date.now();
    r.code = a.data && a.data.enabled ? a.data.code : null;
    r.off = !!(a.data && !a.data.enabled); // 止めている(コードはある)
    r.coach = b.data ? b.data.code : null;
    App.render();
  }
  App.tkInviteHTML = (e) => {
    if (!cloud()) return `<div class="tk-invite"><span class="faint">招待URLは、ログインすると出せます。</span></div>`;
    const r = INV[e.id];
    if (!r || (!r.loading && Date.now() - (r.at || 0) > 30000)) setTimeout(() => loadInvite(e), 0);
    // いまコードの画面で作ったばかりなら、それを使う
    const cur = App.ev && App.ev(),
      here = cur && cur.id === e.id,
      pc = here && S.code ? (S.enabled ? S.code : null) : r && r.code,
      off = here && S.code ? !S.enabled : !!(r && r.off),
      cc = (here && S.coach) || (r && r.coach);
    const line = (label, url, copyK, makeAct, show, stopped) =>
      `<div class="tk-inv-row"><span class="tk-inv-l">${label}</span>${url ? `<code class="tk-inv-url">${esc(show || url)}</code><button class="btn btn-secondary btn-sm" data-action="tk-inv-copy" data-k="${esc(copyK)}" data-url="${esc(url)}">コピー</button>` : stopped ? `<span class="faint">止めています</span><button class="btn btn-secondary btn-sm" data-action="${esc(makeAct)}">開く</button>` : `<button class="btn btn-secondary btn-sm" data-action="${esc(makeAct)}">URLを作る</button>`}</div>`;
    return `<div class="tk-invite">${line("選手用コード(見るだけ)", pc ? joinUrl(pc) : "", "p", "tk-share", "", off)}${line("顧問・コーチ用コード(共同開催)", cc ? coachUrl(cc) : "", "c", "tk-coach", cc ? coachShow(cc) : "")}</div>`;
  };
  A["tk-inv-copy"] = async (b) => {
    try {
      await navigator.clipboard.writeText(b.dataset.url);
      App.toast && App.toast(b.dataset.k === "p" ? "選手用コードのURLをコピーしました" : "顧問・コーチ用コードのURLをコピーしました");
    } catch (_) {
      App.toast && App.toast("コピーできませんでした。URLを長押しして選んでください");
    }
  };
  /* ============ はじめの画面: 顧問・コーチ用コードで参加(ほかの学校の顧問・コーチ) ============ */
  const C = { list: null, loading: false, open: false, err: "", busy: false };
  async function loadCoachEvents() {
    const c = cloud();
    if (!c || C.loading) return;
    C.loading = true;
    const { data, error } = await c.client.rpc("coach_events");
    C.loading = false;
    C.list = error ? [] : data || [];
    // 自分が主催で、顧問・コーチが入っている試合(一覧に「共同開催」と出す)
    const r = await c.client.from("event_coaches").select("event_id").eq("owner", c.user.id);
    C.hosted = {};
    (r.data || []).forEach((x) => (C.hosted[x.event_id] = (C.hosted[x.event_id] || 0) + 1));
    App.render();
  }
  /* 自分が主催の試合に入っている顧問・コーチの人数(試合を開いているときは、参加している人の一覧の方が新しい) */
  App.cohostCount = (id) => {
    const m = M[id];
    if (m && m.list && m.owner === (cloud() && cloud().user.id)) return Math.max(0, m.list.length - 1);
    return (C.hosted && C.hosted[id]) || 0;
  };
  const coachCard = (act) =>
    `<button class="card rs-home rs-home-btn join-big join-coach" data-action="${esc(act)}"><span class="rs-home-ico" aria-hidden="true">🤝</span><span><b>顧問・コーチ用コードで参加(共同開催)</b><span class="faint">主催の顧問・コーチからもらった8桁のコードで入ると、主催の顧問・コーチと同じように回転を作る・選手を入れる・点数・成績が使えます</span></span><span class="rs-home-go">›</span></button>`;
  /* 招待のリンク(?coach=)をログインしていない端末で開いたとき: はじめの画面のいちばん上に、何をすればいいかを大きく出す。
     前は「顧問・コーチ用コードで参加」の下に小さな字で出ていて、iPad では画面の外だった(12/24 初めての人の流れの確認) */
  App.coachInviteTop = () => {
    if (cloud() || !(window.Cloud && window.Cloud.configured)) return "";
    const pend = pendGet();
    if (!pend) return "";
    return `<section class="coach-invite-top" aria-label="顧問・コーチ用コードの招待"><div><b>🤝 共同開催に招待されています</b><span>コード ${pend.slice(0, 4)} ${pend.slice(4)} を読み取りました。参加するには、ログインしてください。アカウントがない方は、次の画面の「新規登録」から無料で作れます。ログインすると、招待された試合に参加する画面が開きます。</span></div><div class="cit-acts"><button class="btn btn-primary" data-action="coach-join-guest">ログインして参加する</button><button class="link-btn" data-action="coach-pend-drop">この案内を消す</button></div></section>`;
  };
  App.coachHomeHTML = () => {
    if (!cloud()) {
      // ログインしていない(この端末だけに保存)ときも出す。押すとログインへ
      if (!(window.Cloud && window.Cloud.configured)) return "";
      return coachCard("coach-join-guest"); // 招待のリンクから来たときは、画面のいちばん上(App.coachInviteTop)で案内する
    }
    try {
      const pend = pendGet();
      const want = sessionStorage.getItem("coach-want");
      if (pend || want) {
        pendClear();
        C.open = true;
        C.err = "";
        C.pend = pend;
      }
    } catch (x) {}
    if (C.list === null) setTimeout(loadCoachEvents, 0);
    return `${coachCard("coach-join-open")}
    ${
      C.open
        ? `<div class="modal-bg"><form class="modal stack" data-form="coach-join"><div class="card-head" style="margin:0"><div><h2>顧問・コーチ用コードで参加</h2></div><button type="button" class="btn btn-ghost btn-sm" data-action="coach-join-close" aria-label="閉じる">× 閉じる</button></div>
      <p class="faint" style="margin:0">主催の顧問・コーチからもらった、8桁の顧問・コーチ用コードを入れてください(選手用コードとは別の番号です)。入れると主催に申請が届き、主催が「許可する」を押すと開けるようになります。</p>
      ${C.err ? `<div class="confirm perr">${esc(C.err)}</div>` : ""}
      ${C.own ? `<button type="button" class="btn btn-primary" data-action="coach-join-close">× 閉じる</button>` : `<input class="input num" name="code" inputmode="numeric" autocomplete="off" maxlength="9" placeholder="12345678" value="${esc(C.pend || "")}" required>
      <button class="btn btn-primary" type="submit" ${C.busy ? "disabled" : ""}>参加する</button>`}</form></div>`
        : ""
    }`;
  };
  Object.assign(F, {
    "coach-join": async (f) => {
      const c = cloud();
      if (!c || C.busy) return;
      const code = String(f.elements.code.value || "").normalize("NFKC").replace(/\D/g, "");
      if (code.length !== 8) {
        C.err = "8桁の数字を入れてください";
        return App.render();
      }
      C.busy = true;
      App.render();
      const { data, error } = await c.client.rpc("coach_join", { p_code: code });
      C.busy = false;
      if (error || !data) {
        const m = (error && error.message) || "";
        C.own = /own event/.test(m);
        if (C.own) C.pend = "";
        C.err = C.own
          ? "これはあなたが作った試合(練習試合・大会)のコードなので、参加しなくても使えます。自分の試合は、はじめの画面の「続きから」で開けます"
          : /too many requests/.test(m)
            ? "許可を待っている申請が多すぎます。前の申請を取り消すか、許可されるまで待ってください"
          : /too many/.test(m)
            ? "まちがいが続いたので、しばらく入れません。10分ほど待ってください"
            : error
              ? "参加できませんでした。電波の状態を確かめてください"
              : "そのコードは見つかりませんでした。番号を確かめてください(選手用コードとは別の番号です)";
        return App.render();
      }
      C.open = false;
      C.pend = "";
      if (data.pending) {
        // approve.sql を流したあと: 主催が許可するまで待つ
        await loadRequests();
        App.toast(`参加を申請しました。主催の顧問・コーチが許可すると、「${data.name || "試合"}」が開けるようになります`);
        return App.render();
      }
      C.list = null;
      await loadCoachEvents();
      const ok = await App.Store.addForeign(data.owner, data.event);
      if (!ok) {
        C.err = "参加はできましたが、練習試合を読み込めませんでした。開き直してください";
        C.open = true;
        return App.render();
      }
      App.toast("参加しました。主催の顧問・コーチと同じように使えます");
      App.A["open-event"]({ dataset: { id: data.event } });
    },
  });
  /* 主催の顧問・コーチのニックネーム(一覧の「共同開催・主催 ○○」) */
  App.ownerName = (id) => {
    const o = App.Store && App.Store.owner.get(id);
    const x = (C.list || []).find((y) => y.event === id && y.owner === o);
    return x ? x.owner_name || "" : "";
  };

  /* ============ 参加している顧問・コーチ(主催と顧問・コーチ) ============ */
  const M = {}; // id → { list, at, loading }
  async function loadMembers(e) {
    const c = cloud();
    if (!c || !e) return;
    const k = e.id,
      St = App.Store,
      owner = St.foreign(k) ? St.owner.get(k) : c.user.id;
    M[k] = Object.assign(M[k] || {}, { loading: true });
    const { data, error } = await c.client.rpc("event_members", { p_owner: owner, p_event: k });
    M[k] = { list: error ? M[k].list || null : data || [], at: Date.now(), loading: false, owner };
    App.render();
  }
  App.membersHTML = (e) => {
    const c = cloud();
    if (!c || !e || (e.mode !== "practice" && !e.tkShell)) return ""; // 練習試合と、大会(入れ物)
    const m = M[e.id];
    if (!m || (!m.loading && Date.now() - (m.at || 0) > 60000)) setTimeout(() => loadMembers(e), 0);
    const list = (m && m.list) || [];
    if (list.length < 2) return ""; // 主催だけのときは出さない
    const me = c.user.id,
      mine = m.owner === me;
    const chip = (x) =>
      `<span class="mem ${x.role === "owner" ? "mem-owner" : ""}"><small>${x.role === "owner" ? "主催" : "顧問・コーチ"}</small>${esc(x.name || "名前なし")}${x.team ? `<small>${esc(x.team)}</small>` : ""}${x.id === me ? "<small>(あなた)</small>" : ""}${mine && x.role === "coach" ? `<button class="mem-x" data-action="member-remove" data-ev="${esc(e.id)}" data-uid="${esc(x.id)}" aria-label="${esc(x.name || "")} を外す">外す</button>` : ""}</span>`;
    return `<div class="members"><span class="faint">${e.tkShell ? "この大会" : "この試合"}の顧問・コーチ ${list.length}人(主催をふくむ)</span>${list.map(chip).join("")}</div>`;
  };

  /* ============ 顧問・コーチどうしの連絡(チャット) ============ */
  const T = {}; // id → { msgs, last, open, busy, err, timer }
  const QUICK_TK = ["コートが空きました", "次の試合を呼びます", "選手がまだ来ていません", "結果を入れ終わりました", "了解です"];
  const quickOf = (e) => (e && e.tkShell ? QUICK_TK : QUICK);
  const QUICK = ["自分のチームの選手を追加してください", "追加できました", "回転を作りました", "点数を入れ終わりました", "了解です"];
  const ownerOf = (e) => (App.Store.foreign(e.id) ? App.Store.owner.get(e.id) : cloud() && cloud().user.id);
  const readKey = (e) => "nico-chat-read:" + (cloud() ? cloud().user.id : "") + ":" + ownerOf(e) + "/" + e.id;
  const lastRead = (e) => {
    try {
      return Number(localStorage.getItem(readKey(e)) || 0);
    } catch (x) {
      return 0;
    }
  };
  /* 大会運営: どの種目の画面からでも、大会全体で1つの連絡(大会の入れ物の id で話す) */
  const shellFor = (tid) => Object.values(App.events()).find((y) => y.tkShell && y.taikai && y.taikai.id === tid) || null;
  const chatOf = (x) => (x && x.taikai && !x.tkShell ? shellFor(x.taikai.id) || x : x);
  const chatEv = () => (App.ui.view === "taikai" && App.ui.taikaiId ? shellFor(App.ui.taikaiId) : chatOf(App.ev()));
  function chatState(e) {
    const t = (T[e.id] = T[e.id] || { msgs: [], last: 0, open: false, busy: false, err: "", loaded: false });
    if (!t.timer) {
      const tick = () => {
        const cur = chatEv();
        if (!cur || cur.id !== e.id || !cloud()) {
          t.timer = null;
          return;
        }
        if (document.visibilityState !== "hidden") loadChat(cur);
        t.timer = setTimeout(tick, t.open ? 5000 : 20000);
      };
      t.timer = setTimeout(tick, 0);
    }
    return t;
  }
  async function loadChat(e) {
    const c = cloud(),
      t = T[e.id];
    if (!c || !t || t.loading) return;
    t.loading = true;
    const { data, error } = await c.client.rpc("chat_get", { p_owner: ownerOf(e), p_event: e.id, p_after: t.last });
    t.loading = false;
    if (error) return;
    t.loaded = true;
    const nu = (data || []).filter((m) => m.id > t.last);
    if (!nu.length) return;
    t.msgs = t.msgs.concat(nu).slice(-300);
    t.last = t.msgs[t.msgs.length - 1].id;
    if (t.open) markRead(e);
    redrawChat();
  }
  function markRead(e) {
    const t = T[e.id];
    if (!t) return;
    try {
      localStorage.setItem(readKey(e), String(t.last));
    } catch (x) {}
  }
  function redrawChat() {
    if (document.querySelector('[data-part="chat"]') || document.querySelector('[data-part="chatbtn"]')) App.renderPart();
    else App.render();
    const box = document.querySelector(".chat-msgs");
    if (box) box.scrollTop = box.scrollHeight;
  }
  const hhmm = (at) => {
    const d = new Date(at);
    return isNaN(d) ? "" : `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
  };
  const dayOf = (at) => {
    const d = new Date(at);
    if (isNaN(d)) return "";
    const t = new Date();
    if (d.toDateString() === t.toDateString()) return "今日";
    return `${d.getMonth() + 1}月${d.getDate()}日`;
  };
  /* 名前の頭文字の丸(だれの書きこみか、ぱっと見て分かるように人ごとに色を変える) */
  const HUES = [212, 152, 28, 280, 340, 190, 95, 0];
  const hueOf = (id) => HUES[[...String(id)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % HUES.length];
  const cohosted = (e) => {
    const m = M[e.id];
    return !!(m && m.list && m.list.length >= 2);
  };
  /* 右下に浮かぶ「連絡」ボタンと、開いたときの連絡の画面(PCは右側に出して、試合の画面も見ながら使える。スマホは全画面) */
  App.chatModalHTML = (e) => {
    e = chatOf(e);
    if (!cloud() || !e || !(e.mode === "practice" || e.tkShell)) return "";
    if (e.tkShell) {
      const m = M[e.id];
      if (!m || (!m.loading && Date.now() - (m.at || 0) > 60000)) setTimeout(() => loadMembers(e), 0);
    }
    if (!cohosted(e)) return "";
    const t = chatState(e),
      me = cloud().user.id,
      unread = t.msgs.filter((m) => m.id > lastRead(e) && m.by !== me).length;
    const fab = t.open
      ? ""
      : `<span data-part="chatbtn"><button class="chat-fab" data-action="chat-open" aria-label="顧問・コーチどうしの連絡を開く${esc(unread ? `(未読 ${unread}件)` : "")}"><span class="chat-fab-ic" aria-hidden="true">💬</span><span class="chat-fab-t">顧問・コーチの連絡</span><span class="chat-fab-s">連絡</span>${unread ? `<span class="chat-badge">${unread}</span>` : ""}</button></span>`;
    return fab + chatHTML(e);
  };
  function chatHTML(e) {
    const t = T[e.id];
    if (!t || !t.open) return "";
    const me = cloud().user.id;
    let lastDay = "",
      lastBy = null;
    const msgs = t.msgs.length
      ? t.msgs
          .map((m) => {
            const day = dayOf(m.at),
              sep = day !== lastDay ? `<div class="chat-day"><span>${esc(day)}</span></div>` : "";
            const cont = !sep && lastBy === m.by; // 同じ人が続けて書いたら、名前は1回だけ
            lastDay = day;
            lastBy = m.by;
            const mine = m.by === me,
              nm = m.name || "名前なし";
            return `${sep}<div class="chat-msg ${mine ? "mine" : ""} ${cont ? "cont" : ""}">${
              mine ? "" : `<span class="chat-av" style="--h:${esc(hueOf(m.by))}" aria-hidden="true">${esc([...nm][0])}</span>`
            }<div class="chat-col">${cont || mine ? "" : `<div class="chat-meta"><b>${esc(nm)}</b>${m.team ? `<span>${esc(m.team)}</span>` : ""}</div>`}<div class="chat-line"><div class="chat-body">${esc(m.body)}</div><time>${esc(hhmm(m.at))}</time></div></div></div>`;
          })
          .join("")
      : `<div class="chat-empty">${t.loaded ? "<b>まだ連絡はありません</b><span>下のボタンを押すと、よく使う連絡をすぐ送れます。</span>" : "読み込み中…"}</div>`;
    const n = (M[e.id] && M[e.id].list && M[e.id].list.length) || 0;
    return `<div class="chat-back" data-action="chat-close-bg"></div><aside class="chat-panel" role="dialog" aria-label="顧問・コーチどうしの連絡">
    <header class="chat-head"><div><b>顧問・コーチどうしの連絡</b><span>${n}人(主催をふくむ) · 選手には見えません</span></div><button class="chat-x" data-action="chat-close" aria-label="閉じる">× 閉じる</button></header>
    <div class="chat-msgs" data-part="chat">${msgs}</div>
    ${t.err ? `<div class="chat-err">${esc(t.err)}</div>` : ""}
    ${
      window.Cloud.nickname && !window.Cloud.nickname()
        ? `<form class="chat-nick" data-form="chat-nick"><b>連絡するには、ニックネームをつけてください</b><span>ほかの顧問・コーチに、だれが書いたか分かるように表示されます(20文字まで・あとで変えられます)。</span><div class="chat-nick-row"><input class="input" name="nick" id="chat-nick" maxlength="20" required autocomplete="nickname" placeholder="例: 山田"><button class="chat-send" type="submit">決める</button></div></form>`
        : `<div class="chat-quick">${quickOf(e).map((q, i) => `<button type="button" class="chip-btn" data-action="chat-quick" data-i="${esc(i)}">${esc(q)}</button>`).join("")}</div>
    <form class="add-form chat-form" data-form="chat"><textarea class="input" name="body" id="chat-body" rows="1" maxlength="300" placeholder="連絡を書く"></textarea><button class="chat-send" type="submit" ${t.busy ? "disabled" : ""} aria-label="送る">送る</button></form>`
    }</aside>`;
  }
  /* 入力欄: 書くと高さがのびる。Ctrl(Mac は ⌘)+Enter でも送れる */
  document.addEventListener("input", (ev) => {
    const x = ev.target;
    if (x && x.id === "chat-body") {
      x.style.height = "auto";
      x.style.height = Math.min(x.scrollHeight, 140) + "px";
    }
  });
  document.addEventListener("keydown", (ev) => {
    const x = ev.target;
    if (x && x.id === "chat-body" && ev.key === "Enter" && (ev.ctrlKey || ev.metaKey) && !ev.isComposing) {
      ev.preventDefault();
      x.form.requestSubmit();
    }
  });
  async function sendChat(e, body) {
    const c = cloud(),
      t = T[e.id];
    body = String(body || "").trim();
    if (!c || !t || t.busy || !body) return false;
    if (window.Cloud.nickname && !window.Cloud.nickname()) {
      App.render(); // ニックネームをつける欄を出す
      return false;
    }
    if (body.length > 300) {
      t.err = "300文字までにしてください";
      App.render();
      return false;
    }
    t.busy = true;
    t.err = "";
    const { error } = await c.client.rpc("chat_post", { p_owner: ownerOf(e), p_event: e.id, p_body: body });
    t.busy = false;
    if (error) {
      t.err = /too many/.test(error.message || "") ? "続けて送りすぎです。少し待ってください" : "送れませんでした。電波の状態を確かめてください";
      App.render();
      return false;
    }
    await loadChat(e);
    App.render();
    const box = document.querySelector(".chat-msgs");
    if (box) box.scrollTop = box.scrollHeight;
    return true;
  }
  Object.assign(F, {
    "chat-nick": async (f) => {
      const v = String(f.elements.nick.value || "").trim();
      if (!v || v.length > 20) return App.toast("ニックネームを入れてください(20文字まで)");
      try {
        await window.Cloud.setProfile(v, window.Cloud.team ? window.Cloud.team() : "");
      } catch (e) {
        if (!/no team/.test(e.message || "")) return App.toast("保存できませんでした。電波の状態を確かめてください");
      }
      App.toast("ニックネームをつけました。連絡を送れます");
      App.render();
      const x = document.getElementById("chat-body");
      if (x) x.focus();
    },
    chat: async (f) => {
      const e = chatEv();
      if (!e) return;
      const v = f.elements.body.value;
      f.elements.body.value = "";
      if (!(await sendChat(e, v))) {
        const x = document.getElementById("chat-body");
        if (x && !x.value) x.value = v;
      }
      const x = document.getElementById("chat-body");
      if (x) x.focus();
    },
  });


  Object.assign(A, {
    "coach-pend-drop": () => {
      pendClear();
      App.render();
    },
    "coach-join-guest": () => {
      window.Cloud.wantCoach();
      window.Cloud.goLogin();
    },
    "coach-join-open": () => {
      C.open = true;
      C.err = "";
      C.own = false;
      App.render();
      const i = document.querySelector('form[data-form="coach-join"] input[name="code"]');
      if (i) i.focus();
    },
    "coach-join-close": () => {
      C.open = false;
      C.own = false;
      C.err = "";
      App.render();
    },
    "chat-open": () => {
      const e = chatEv();
      if (!e) return;
      const t = chatState(e);
      t.open = true;
      t.err = "";
      markRead(e);
      App.render();
      loadChat(e);
      const box = document.querySelector(".chat-msgs");
      if (box) box.scrollTop = box.scrollHeight;
    },
    "chat-close": () => {
      const e = chatEv();
      if (e && T[e.id]) T[e.id].open = false;
      App.render();
    },
    "chat-close-bg": (b, evt) => {
      if (evt && evt.target !== b) return;
      const e = chatEv();
      if (e && T[e.id]) T[e.id].open = false;
      App.render();
    },
    "chat-quick": (b) => {
      const e = chatEv();
      if (e) sendChat(e, quickOf(e)[Number(b.dataset.i)]);
    },
    "member-remove": async (b) => {
      const c = cloud(),
        e = (b.dataset.ev && App.events()[b.dataset.ev]) || App.ev(); // 大会の画面では、大会の入れ物
      if (!c || !e) return;
      const x = ((M[e.id] && M[e.id].list) || []).find((y) => y.id === b.dataset.uid);
      if (!App.askOk(`${(x && x.name) || "この顧問・コーチ"} を、この${e.tkShell ? "大会(全部の実施種目)" : "練習試合"}から外しますか？(入れた選手や点数は残ります)`)) return;
      const { error } = await c.client.from("event_coaches").delete().eq("owner", c.user.id).eq("event_id", e.id).eq("coach", b.dataset.uid);
      if (error) return App.toast("外せませんでした。電波の状態を確かめてください");
      App.toast("外しました");
      loadMembers(e);
    },
    "coach-open": () => {
      S.open = true;
      S.ev = null;
      S.onlyCoach = true;
      S.coach = null;
      S.coachErr = "";
      if (cloud()) fetchCoach();
      else App.render();
    },
    "share-open": () => {
      S.open = true;
      S.ev = null;
      S.onlyCoach = false;
      S.coach = null;
      S.coachErr = "";
      if (cloud()) fetchShare().then(fetchCoach);
      else App.render();
    },
    "coach-new": async () => {
      const c = cloud(),
        e = App.ev();
      if (!c || !e) return;
      if (S.coach && !App.askOk("新しいコードにすると、今のコードでは新しく入れなくなります(もう入っている顧問・コーチはそのまま)。よろしいですか？")) return;
      const St = App.Store;
      if (St && St.pending && St.pending.has(e.id)) {
        clearTimeout(St.timers.get(e.id));
        await St.flush(e.id);
      }
      const { data, error } = await c.client.rpc("coach_create", { p_event: e.id });
      if (error) {
        S.coachErr = /event not found/.test(error.message || "")
          ? "まだ保存が終わっていません。少し待ってから、もう一度押してください。"
          : "顧問・コーチ用コードを作れませんでした。電波の状態を確かめてください。";
      } else {
        S.coach = data;
        S.coachErr = "";
      }
      App.render();
    },
    "coach-big": () => {
      S.bigCoach = true;
      App.render();
    },
    "coach-small": (b, evt) => {
      if (evt && evt.target !== b && !b.matches("button")) return;
      S.bigCoach = false;
      App.render();
    },
    "coach-copy": async (b) => {
      try {
        await navigator.clipboard.writeText(b && b.dataset.k === "url" ? coachUrl(S.coach) : S.coach);
        App.toast("コピーしました");
      } catch (x) {
        App.toast("コピーできませんでした。番号を書き写してください");
      }
    },
    "share-big": () => {
      S.big = true;
      App.render();
    },
    "share-small": (b, evt) => {
      if (evt && evt.target !== b && !b.matches("button")) return;
      S.big = false;
      App.render();
    },
    "share-close": () => {
      S.open = false;
      App.render();
    },
    "share-close-bg": (b, evt) => {
      if (evt && evt.target !== b) return;
      S.open = false;
      App.render();
    },
    "share-new": async () => {
      const c = cloud(),
        e = App.ev();
      if (!c || !e) return;
      if (S.code && !App.askOk("新しいコードにすると、今のコードは使えなくなります。今のコードで入ったことのある選手も、見るだけを含めて見られなくなります(新しいコードで入り直せば、また見られます)。よろしいですか？")) return;
      S.loading = true;
      S.err = "";
      App.render();
      const St = App.Store; // まだ保存していない変更があれば、先に保存する
      if (St && St.pending && St.pending.has(e.id)) {
        clearTimeout(St.timers.get(e.id));
        await St.flush(e.id);
      }
      const { data, error } = await c.client.rpc("share_create", { p_event: e.id });
      S.loading = false;
      if (error) {
        S.err = /event not found/.test(error.message || "")
          ? "まだ保存が終わっていません。少し待ってから、もう一度押してください。"
          : "コードを作れませんでした。電波の状態を確かめてください。";
      } else {
        S.code = data;
        S.enabled = true;
      }
      App.render();
    },
    "share-toggle": async () => {
      const c = cloud();
      if (!c || !S.code) return;
      const next = !S.enabled;
      const { error } = await c.client.from("shares").update({ enabled: next }).eq("code", S.code);
      if (error) {
        S.err = "変えられませんでした。電波の状態を確かめてください。";
      } else {
        S.enabled = next;
        S.err = "";
        App.toast(next ? "また使えるようにしました" : "止めました。前に入った選手は見るだけで見られます");
      }
      App.render();
    },
    "share-copy": async (b) => {
      const t = b.dataset.k === "url" ? joinUrl(S.code) : S.code;
      try {
        await navigator.clipboard.writeText(t);
        App.toast("コピーしました");
      } catch (x) {
        App.toast("コピーできませんでした。長押しで選んでください");
      }
    },
  });

  /* ============ 顧問・コーチの参加の申請(主催が許可してから入れる) ============
     サーバーに approve.sql がまだないときは、何も出さない(コードを入れるとすぐ参加できる、今までどおり) */
  const R = { inc: [], out: [], ok: false, busy: "", loading: false };
  const rkey = (x) => (x.owner || "") + "|" + x.event + "|" + (x.coach || "");
  async function loadRequests() {
    const c = cloud();
    if (!c || R.loading || R.dead) return;
    R.loading = true;
    let r;
    try {
      r = await c.client.rpc("coach_requests_get");
    } catch (x) {
      r = { error: x };
    }
    R.loading = false;
    if (r.error) {
      if (/coach_requests_get|function|schema cache|404/i.test((r.error && r.error.message) || "") || r.error.code === "PGRST202") R.dead = true;
      return;
    }
    const d = r.data || {};
    const inc = Array.isArray(d.incoming) ? d.incoming : [],
      out = Array.isArray(d.outgoing) ? d.outgoing : [];
    const changed = !R.ok || JSON.stringify([inc.map(rkey), out.map(rkey)]) !== JSON.stringify([R.inc.map(rkey), R.out.map(rkey)]);
    R.ok = true;
    R.inc = inc;
    R.out = out;
    if (changed) App.render();
  }
  App.reqReload = () => loadRequests();
  /* 画面のいちばん上に出す、大きめの知らせ */
  App.reqBannerHTML = () => {
    if (!cloud() || !R.ok) return "";
    let h = "";
    if (R.inc.length)
      h += `<section class="req-banner" role="alert"><div class="req-head"><span class="req-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26"><path fill="currentColor" d="M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22Zm7-6V11a7 7 0 0 0-5.5-6.84V3.5a1.5 1.5 0 0 0-3 0v.66A7 7 0 0 0 5 11v5l-2 2v1h18v-1l-2-2Z"/></svg></span><div><b>参加の申請が来ています(${R.inc.length}件)</b><span>顧問・コーチ用コードを入れた人です。知っている人なら「許可する」を押してください。許可するまで、その人は練習試合を見られません。</span></div></div>
      <div class="req-list">${R.inc
        .map(
          (x) =>
            `<div class="req-item"><div class="req-who"><b>${esc(x.who || "名前なし")}</b><span>「${esc(x.name || "練習試合")}」に参加したい</span></div><div class="req-btns"><button class="btn btn-primary" data-action="req-ok" data-e="${esc(x.event)}" data-c="${esc(x.coach)}" ${R.busy ? "disabled" : ""}>許可する</button><button class="btn btn-secondary" data-action="req-no" data-e="${esc(x.event)}" data-c="${esc(x.coach)}" ${R.busy ? "disabled" : ""}>断る</button></div></div>`
        )
        .join("")}</div></section>`;
    if (R.out.length)
      h += `<section class="req-wait"><b>参加の申請中(${R.out.length}件)</b>${R.out
        .map(
          (x) =>
            `<div class="req-item"><div class="req-who"><span>「${esc(x.name || "練習試合")}」(主催 ${esc(x.who || "")})の許可を待っています</span></div><button class="btn btn-ghost btn-sm" data-action="req-cancel" data-o="${esc(x.owner)}" data-e="${esc(x.event)}">取り消す</button></div>`
        )
        .join("")}</section>`;
    return h;
  };
  async function decide(b, okv) {
    const c = cloud();
    if (!c || R.busy) return;
    const ev = b.dataset.e,
      co = b.dataset.c,
      x = R.inc.find((y) => y.event === ev && y.coach === co);
    R.busy = "1";
    App.render();
    const { data, error } = await c.client.rpc("coach_decide", { p_event: ev, p_coach: co, p_ok: okv });
    R.busy = "";
    if (error) {
      App.toast("できませんでした。電波の状態を確かめてください");
      return App.render();
    }
    R.inc = R.inc.filter((y) => !(y.event === ev && y.coach === co));
    if (okv && data) delete M[ev]; // 参加している人の一覧(練習試合・大会)を、次に描くときに読み直す
    App.toast(!data ? "この申請は、もう取り消されていました" : okv ? `${(x && x.who) || "その人"} の参加を許可しました` : "断りました");
    App.render();
    loadRequests();
  }
  Object.assign(A, {
    "req-ok": (b) => decide(b, true),
    "req-no": (b) => decide(b, false),
    "req-cancel": async (b) => {
      const c = cloud();
      if (!c) return;
      const { error } = await c.client.rpc("coach_request_cancel", { p_owner: b.dataset.o, p_event: b.dataset.e });
      if (error) return App.toast("取り消せませんでした。電波の状態を確かめてください");
      R.out = R.out.filter((y) => !(y.owner === b.dataset.o && y.event === b.dataset.e));
      App.toast("申請を取り消しました");
      App.render();
    },
  });

  /* ============ お知らせ(ベルのマーク) ============
     顧問・コーチが参加した・抜けた・外された、顧問・コーチどうしの連絡が来た、を知らせる。
     サーバーに notify.sql がまだないときは、ベルを出さない */
  const N = { list: [], open: false, ok: false, timer: 0, loading: false };
  const unreadN = () => N.list.filter((n) => !n.read).length;
  const ago = (at) => {
    const d = new Date(at);
    if (isNaN(d)) return "";
    const m = Math.floor((Date.now() - d) / 60000);
    if (m < 1) return "いま";
    if (m < 60) return m + "分前";
    if (m < 60 * 24) return Math.floor(m / 60) + "時間前";
    return `${d.getMonth() + 1}月${d.getDate()}日`;
  };
  const BELL_IC = { admin: "📣", join: "👋", leave: "🚪", removed: "⚠️", chat: "💬", request: "🙋", approved: "✅", rejected: "✋" };
  App.bellHTML = () => {
    if (!cloud()) return ""; // サーバーの用意がまだでも、ベルは出しておく(中は「まだありません」)
    const u = unreadN();
    return `<span class="bell-wrap" data-part="bell"><button class="bell-btn" data-action="bell-open" aria-expanded="${esc(N.open)}" aria-label="お知らせ${esc(u ? `(未読 ${u}件)` : "")}"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22Zm7-6V11a7 7 0 0 0-5.5-6.84V3.5a1.5 1.5 0 0 0-3 0v.66A7 7 0 0 0 5 11v5l-2 2v1h18v-1l-2-2Z"/></svg>${u ? `<span class="bell-badge">${u > 99 ? "99+" : u}</span>` : ""}</button>${
      N.open
        ? `<span class="bell-pop" role="dialog" aria-label="お知らせ"><span class="bell-head"><b>お知らせ</b><button class="btn btn-ghost btn-sm" data-action="bell-close">× 閉じる</button></span>${
            N.list.length
              ? `<span class="bell-list">${N.list
                  .map(
                    (n) =>
                      `<button class="bell-item${!n.read || (N.fresh && N.fresh.has(n.id)) ? " is-new" : ""}" data-action="bell-go" data-id="${esc(n.id)}"><span class="bell-ic" aria-hidden="true">${BELL_IC[n.kind] || "🔔"}</span><span class="bell-txt">${n.kind === "admin" ? `<b class="bell-admin">運営からのお知らせ</b>${esc(n.body.split("\n")[0])}` : esc(n.body)}<small>${esc(ago(n.at))}</small></span></button>`
                  )
                  .join("")}</span>`
              : `<span class="bell-empty faint">お知らせはまだありません。<br>ほかの顧問・コーチが練習試合に参加したり、連絡が来たりすると、ここに出ます。</span>`
          }</span>`
        : ""
    }</span>`;
  };
  async function loadNotices() {
    const c = cloud();
    if (!c || N.loading) return;
    N.loading = true;
    let r;
    try {
      r = await c.client.rpc("notices_get");
    } catch (x) {
      r = { error: x };
    }
    N.loading = false;
    if (r.error) {
      // まだサーバーに用意がない(notify.sql を流していない)ときは、ベルを出さない
      if (/notices_get|function|schema cache|404/i.test((r.error && r.error.message) || "") || r.error.code === "PGRST202") {
        if (N.ok) {
          N.ok = false;
          App.render();
        }
        N.dead = true;
      }
      return;
    }
    const list = Array.isArray(r.data) ? r.data : [];
    loadRequests();
    list
      .filter((n) => n.kind === "approved" && !n.read && n.owner && n.event && !App.hasEvent(n.event) && !(N.added || (N.added = new Set())).has(n.id))
      .forEach((n) => {
        N.added.add(n.id);
        C.list = null;
        App.Store.addForeign(n.owner, n.event).then(() => loadCoachEvents());
      });
    const changed = !N.ok || JSON.stringify(list.map((n) => [n.id, n.read])) !== JSON.stringify(N.list.map((n) => [n.id, n.read]));
    const before = unreadN();
    N.ok = true;
    N.list = list;
    // ベルを開いたあとに届いた分も「新しい」の色を付けてから既読にする
    if (N.open && unreadN()) {
      N.fresh = N.fresh || new Set();
      list.forEach((n) => !n.read && N.fresh.add(n.id));
      readNotices();
    }
    if (changed) {
      if (document.querySelector('[data-part="bell"]')) App.renderPart();
      else App.render();
      const now = unreadN();
      if (now > before && before >= 0 && N.seen) {
        const top = list.find((n) => !n.read);
        if (top) App.toast("🔔 " + top.body);
      }
    }
    N.seen = true;
  }
  async function readNotices() {
    const c = cloud();
    if (!c || !unreadN()) return;
    N.list.forEach((n) => (n.read = true));
    try {
      await c.client.rpc("notices_read");
    } catch (x) {}
  }
  function startBell() {
    if (N.timer || !cloud()) return;
    const tick = () => {
      if (N.dead || !cloud()) {
        N.timer = 0;
        return;
      }
      if (document.visibilityState !== "hidden") loadNotices();
      N.timer = setTimeout(tick, 30000);
    };
    N.timer = setTimeout(tick, 300);
    addEventListener("focus", () => !N.dead && loadNotices());
    // スマホ・iPad: アプリに戻ってきたとき(focus が来ないことがある)にすぐ読み直し、赤い丸を出す
    document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && !N.dead && loadNotices());
    addEventListener("pageshow", () => !N.dead && loadNotices());
  }
  // ベルの外を押したら閉じる
  document.addEventListener(
    "click",
    (ev) => {
      if (N.open && !(ev.target.closest && ev.target.closest(".bell-wrap"))) {
        N.open = false;
        setTimeout(() => App.render(), 0);
      }
    },
    true
  );
  App.bellStart = startBell;
  App.bellReload = () => loadNotices();
  if (window.Cloud) {
    // ログインが終わるのを待ってから始める
    const wait = () => (cloud() ? startBell() : setTimeout(wait, 1000));
    setTimeout(wait, 500);
  }
  Object.assign(A, {
    "bell-open": () => {
      N.open = !N.open;
      if (N.open) {
        N.fresh = new Set(N.list.filter((n) => !n.read).map((n) => n.id)); // 開いているあいだは、新しかったものに色をつけたまま
        readNotices();
      }
      App.render();
      if (N.open) setTimeout(loadNotices, 50);
    },
    "bell-close": () => {
      N.open = false;
      App.render();
    },
    "bell-go": (b) => {
      const n = N.list.find((x) => String(x.id) === b.dataset.id);
      N.open = false;
      // 運営からのお知らせ: 全文を出す
      if (n && n.kind === "admin") {
        App.render();
        const bg = document.createElement("div");
        bg.className = "modal-bg admin-note";
        bg.innerHTML = `<div class="modal stack" role="dialog" aria-label="運営からのお知らせ"><div class="card-head" style="margin:0"><div><p class="faint" style="margin:0">📣 運営からのお知らせ · ${esc(ago(n.at))}</p></div><button class="btn btn-ghost btn-sm" data-close>× 閉じる</button></div><div class="admin-body">${esc(n.body)}</div></div>`;
        bg.addEventListener("click", (ev) => {
          if (ev.target === bg || (ev.target.closest && ev.target.closest("[data-close]"))) bg.remove();
        });
        document.body.appendChild(bg);
        return;
      }
      if (!n || !n.event || !App.hasEvent(n.event)) {
        App.render();
        if (n && n.kind === "removed") App.toast("この練習試合からは外れています");
        else if (n) App.toast("この練習試合は、もう一覧にありません");
        return;
      }
      A["open-event"]({ dataset: { id: n.event } });
      if (n.kind === "chat") A["chat-open"]();
    },
  });
  /* ============ 大会の結果をLINEで送る(しだ 12/30) ============
     結果一覧の「LINEで送る」から。大会名・日付と、実施種目ごとの上位(優勝・準優勝・3位、リーグは1〜3位)を1つの文にして、
     LINEの「送る」画面(https://line.me/R/share?text=)を開く。選手用コードがあれば、全部の試合を見られるリンク(見るだけ)を1つ付ける。
     ランクは入れない(placesOf は名前と学校だけ)。サーバーには何も送らない(コードを作るのは今までの「選手用コード」の画面) */
  const LN = { open: null, link: true };
  const lineLink = (t) => {
    const sh = t.shell;
    if (!sh || !cloud()) return { why: "login" };
    if (shareOld(sh)) return { why: "old" };
    if (isForeign(sh)) {
      if (!C.list && !C.loading) setTimeout(() => loadCoachEvents(), 0);
      const x = (C.list || []).find((y) => y.event === sh.id);
      return x && x.share ? { url: joinUrl(x.share) } : { why: C.list ? "none-fo" : "loading" };
    }
    const cur = App.ev && App.ev(),
      here = cur && cur.id === sh.id && S.code;
    if (here) return S.enabled ? { url: joinUrl(S.code) } : { why: "off" };
    const r = INV[sh.id];
    if (!r || (!r.loading && Date.now() - (r.at || 0) > 30000)) setTimeout(() => loadInvite(sh), 0);
    if (!r || (r.loading && !r.at)) return { why: "loading" };
    return r.code ? { url: joinUrl(r.code) } : { why: r.off ? "off" : "none" };
  };
  const lineText = (t, url) => {
    const who = (x) => `${x.name}${x.school && x.school !== x.name ? `(${x.school})` : ""}`;
    const L = [`【${t.name}】結果`],
      sub = [(t.date || "").replace(/-/g, "/"), t.venue].filter(Boolean).join(" ");
    if (sub) L.push(sub);
    t.kids
      .filter((e) => !(App.tkHasFinal && App.tkHasFinal(t, e)))
      .forEach((e) => {
        const ps = App.tkPlaces ? App.tkPlaces(e) : [];
        L.push("", `■${e.cat || e.name}`);
        if (!ps.length) return L.push("まだ組み合わせがありません");
        const seen = {},
          out = [];
        ps.forEach(([k, x]) => {
          // リーグが終わっていないときは、順位を並べずに「試合中」(途中の順位が結果に見えないように)
          if (/[（(]途中[)）]/.test(k)) {
            const lg = k.replace(/\s*[（(]途中[)）]/, "");
            if (!seen[lg]) out.push(`${lg} 試合中`);
            seen[lg] = 1;
          } else if (x) out.push(`${k} ${who(x)}`);
        });
        L.push(...(out.length ? out : ["試合中"]));
      });
    if (url) L.push("", "全部の試合と点数(見るだけ)", url);
    return L.join("\n");
  };
  App.tkLineBtn = (t) => `<button class="btn btn-line btn-sm" data-action="tk-line">LINEで送る</button>`;
  App.tkLineHTML = (t) => {
    if (LN.open !== t.id) return "";
    const lk = lineLink(t),
      url = LN.link && lk.url ? lk.url : "",
      text = lineText(t, url);
    const note = lk.url
      ? `<label class="tkl-chk"><input type="checkbox" data-action="tk-line-link" ${LN.link ? "checked" : ""}> 全部の試合を見られるリンク(選手用コード・見るだけ)を付ける</label><p class="faint" style="margin:0;font-size:.8rem">リンクを開いた人は、この大会の選手の名前・学校と組み合わせ・結果を見られます。ランクやメモは見えません。試合の日から1か月たつと開けなくなります。</p>`
      : lk.why === "loading"
      ? `<p class="faint" style="margin:0">選手用コードを確かめています…</p>`
      : lk.why === "none"
      ? `<div class="confirm">選手用コードを作ると、全部の試合を見られるリンクも付けられます。<button class="btn btn-secondary btn-sm" data-action="tk-line-code">選手用コードを作る</button></div>`
      : lk.why === "off"
      ? `<p class="faint" style="margin:0">選手用コードを止めているので、リンクは付けていません。</p>`
      : lk.why === "old"
      ? `<p class="faint" style="margin:0">試合の日から1か月たって選手用コードが使えないので、リンクは付けていません。</p>`
      : lk.why === "none-fo"
      ? `<p class="faint" style="margin:0">主催の顧問・コーチが選手用コードを作っていないので、リンクは付けていません。</p>`
      : `<p class="faint" style="margin:0">ログインして選手用コードを作ると、全部の試合を見られるリンクも付けられます。</p>`;
    return `<div class="modal-bg" data-action="tk-line-bg"><div class="modal stack tkl"><div class="card-head" style="margin:0"><div><h2>結果をLINEで送る</h2></div><button class="btn btn-ghost btn-sm" data-action="tk-line-close">× 閉じる</button></div><p class="faint" style="margin:0">この文が、そのままLINEに入ります。送る相手(グループ・友だち)はLINEの画面で選びます。</p>
    <pre class="tkl-pre">${esc(text)}</pre>${note}
    <div class="row"><a class="btn btn-line" href="https://line.me/R/share?text=${encodeURIComponent(text)}" target="_blank" rel="noopener">LINEで送る</a><button class="btn btn-secondary" data-action="tk-line-copy">文をコピー</button>${navigator.share ? `<button class="btn btn-ghost" data-action="tk-line-more">ほかのアプリで送る</button>` : ""}</div></div></div>`;
  };
  ["share-close", "share-close-bg"].forEach((k) => {
    const f = A[k];
    A[k] = (...x) => {
      f(...x);
      if (LN.back && !S.open) {
        LN.open = LN.back;
        LN.back = null;
        App.render();
      }
    };
  });
  const lineCur = () => {
    const t = App.tkInfo && App.ui && App.tkInfo(App.ui.taikaiId);
    if (!t) return "";
    const lk = lineLink(t);
    return lineText(t, LN.link && lk.url ? lk.url : "");
  };
  Object.assign(A, {
    "tk-line": () => {
      LN.open = App.ui ? App.ui.taikaiId : null;
      App.render();
    },
    "tk-line-close": () => {
      LN.open = null;
      App.render();
    },
    "tk-line-bg": (b, evt) => {
      if (evt && evt.target !== b) return;
      LN.open = null;
      App.render();
    },
    "tk-line-link": (b) => {
      LN.link = !!b.checked;
      App.render();
    },
    "tk-line-code": () => {
      LN.back = LN.open; // コードの窓を閉じたら、LINEで送る窓にもどる(リンクが付いた文になる)
      LN.open = null;
      A["tk-share"]();
    },
    "tk-line-copy": async () => {
      try {
        await navigator.clipboard.writeText(lineCur());
        App.toast("文をコピーしました。LINEに貼り付けて送れます");
      } catch (_) {
        App.toast("コピーできませんでした。文を長押しして選んでください");
      }
    },
    "tk-line-more": async () => {
      try {
        await navigator.share({ text: lineCur() });
      } catch (_) {}
    },
  });
})();
