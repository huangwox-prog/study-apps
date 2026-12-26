/* 訪問者数を数える(2026-12-24 作り直し)。公開ページ(nico-system.com・前のアドレス)のときだけ。
   送るのは「画面の種類・入口・端末の種類・画面の幅」だけ。URL の ?code= ?ref= ?coach= ?entry= ?order= などのコードは、どこにも送らない。
   (前は GoatCounter の count.js を使っていたが、count.js は URL の ? 以降を丸ごと送り、GoatCounter は ?ref= を「参照元」として保存するので、
    審判用ページ(?ref=審判コード)の審判コードが GoatCounter に残っていた。そのため count.js をやめ、送る中身をここで決める)
   送り先:
   1. GoatCounter(nico-system.goatcounter.com): グラフで見る用。1×1 の画像として送る(Cookie なし)
   2. Supabase の count_visit(): 日ごと・画面ごと・入口ごと・端末ごとの件数だけ。関数がまだないとき・失敗したときは何もしない
   イベント(例: 「1分で体験」の開始・完了)は window.nicoCount("体験-開始") のように呼ぶ。名前は下の EVENTS にあるものだけ */
(function () {
  try {
    var H = location.hostname;
    if (H !== "nico-system.com" && H !== "huangwox-prog.github.io") return;
    if (navigator.webdriver) return; // 自動操作のブラウザ(テスト・ボット)は数えない
    var SB_URL = "https://wcpksigsukcpljazeomp.supabase.co",
      SB_KEY = "sb_publishable_L9oVlsQcfcsvBp7u6igWlw_-dNfnobY",
      GC = "https://nico-system.goatcounter.com/count";
    var EVENTS = ["体験-開始", "体験-完了"];
    var q = new URLSearchParams(location.search),
      ua = navigator.userAgent || "",
      path = location.pathname.replace(/index\.html$/, "");
    var intro = /\/(loveall|about)\//.test(path); /* 紹介ページ: 前のアドレス /study-apps/loveall/ と nico-system.com/about/(12/26 から) */
    /* 画面の種類 */
    var scr = intro
      ? "紹介ページ"
      : q.has("code") || location.hash === "#join"
        ? "選手"
        : q.has("ref")
          ? "審判"
          : q.has("entry")
            ? "Web申込"
            : q.has("order")
              ? "監督オーダー"
              : q.has("coach")
                ? "顧問・コーチ招待"
                : "先生";
    /* 端末とブラウザ */
    var dev = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? "iPad" : /iPhone|iPod/.test(ua) ? "iPhone" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Macintosh/.test(ua) ? "Mac" : "ほか";
    var line = /\bLine\//i.test(ua);
    var home = false;
    try {
      home = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
    } catch (x) {}
    var br = line ? "LINE" : home ? "ホーム画面" : /Edg(e|A|iOS)?\//.test(ua) ? "Edge" : /CriOS|Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "ほか";
    /* 入口。QRコードのアドレスには &from=qr を付けてある */
    var rh = "";
    try {
      rh = document.referrer ? new URL(document.referrer).hostname : "";
    } catch (x) {}
    var src =
      q.get("from") === "qr"
        ? "QR"
        : line
          ? "LINE"
          : rh === ""
            ? "直接"
            : rh === H
              ? "サイト内"
              : /(^|\.)(google|yahoo|bing|duckduckgo)\./.test(rh)
                ? "検索"
                : /(^|\.)huangwox-prog\.github\.io$|(^|\.)nico-system\.com$/.test(rh)
                  ? "前のアドレス"
                  : /(^|\.)line\.me$/.test(rh)
                    ? "LINE"
                    : "ほかのサイト";
    /* 前のアドレスから新しいアドレスへすぐ移るとき(前のアドレスの入口が NICO_LEAVING を立てる)は、移った先で数える */
    if (window.NICO_LEAVING) return;
    var send = function (page, isEvent) {
      /* GoatCounter: p=ページ、q=?ref=入口(自分で決めた言葉だけ)、r=ほかのサイトから来たときはそのサイトの名前(https://〜/ まで)だけ */
      var p = isEvent ? page : path + (scr === "先生" || scr === "紹介ページ" ? "" : scr);
      var gq = { p: p, t: isEvent ? page : scr, e: isEvent ? "true" : "false", s: String(screen.width || 0), b: "0", rnd: Math.random().toString(36).slice(2, 8) };
      if (!isEvent) {
        if (src === "QR" || src === "LINE") gq.q = "?ref=" + src;
        else if (src !== "直接" && src !== "サイト内") gq.r = "https://" + rh + "/";
      }
      var img = new Image();
      img.referrerPolicy = "no-referrer";
      img.src = GC + "?" + new URLSearchParams(gq).toString();
      /* Supabase: 日ごとの件数(表がまだないときは 404 になるだけ) */
      if (window.fetch)
        fetch(SB_URL + "/rest/v1/rpc/count_visit", {
          method: "POST",
          referrerPolicy: "no-referrer",
          headers: { apikey: SB_KEY, "Content-Type": "application/json" },
          body: JSON.stringify({ p_page: isEvent ? page : scr, p_src: isEvent ? "" : src, p_dev: dev, p_br: br }),
        }).catch(function () {});
    };
    window.nicoCount = function (name) {
      try {
        if (EVENTS.indexOf(name) > -1) send(name, true);
      } catch (x) {}
    };
    send(null, false);
  } catch (x) {}
})();
