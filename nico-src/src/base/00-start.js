/* ============================================================
   にこシステム 画面の土台 — 保存・はじめの画面・選手とペア・取り込み・Excel
   src/base/ の 00〜90 を名前の順につなげて、1つの (() => { ... })() になる(変数は全部のファイルで共通)
   ============================================================ */
(() => {
  "use strict";
  const { RANK_MAX, clamp, clone, uid, to5, playerMap, isDbl } = Core;
  const LS_KEY = "arca-league-v1"; // 旧名のまま(変えると今までのデータが読めなくなる)
  const THEME_KEY = "arca-league-theme";
  const HIDE_RK_KEY = "nico-hide-rank"; // 「ランクを隠す」(この端末だけ。選手に画面を見せるとき用)
  const BACKUP_KEY = "arca-league-v1-backup";
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]
    );
  const lvTxt = (v) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
  /* ロゴ「nico SYSTEM」(o がシャトル。コルクが笑顔)。文字も図形にしてあるので、どの端末でも同じ形 */
  const LOGO = (h = 30) => `<svg class="nico-logo" height="${h}" style="height:${h}px;width:auto;display:block;color:var(--accent)" viewBox="-2 16 394 140" fill="none" role="img" aria-label="にこシステム"><defs><mask id="nico-face" maskUnits="userSpaceOnUse" x="0" y="0" width="40" height="52"><rect width="40" height="52" fill="#fff"/><circle cx="15.6" cy="35.5" r="2" fill="#000"/><circle cx="24.4" cy="35.5" r="2" fill="#000"/><path d="M14 40.5c2.6 3.6 9.4 3.6 12 0" stroke="#000" stroke-width="2.5" stroke-linecap="round" fill="none"/></mask></defs><path d="M23.7 122.6C23.7 116.6 26.3 113.7 30.9 113.7C35.4 113.7 38.0 116.6 38.0 121.8V150.0H57.6V117.4C57.6 105.0 51.7 97.2 40.2 97.2C32.1 97.2 26.9 101.1 23.4 107.0V98.4H4.1V150.0H23.7Z M64.5 150.0H84.0V98.4H64.5ZM74.2 95.0C80.3 95.0 84.6 91.1 84.6 85.5C84.6 80.1 80.3 76.2 74.2 76.2C68.1 76.2 63.8 80.1 63.8 85.5C63.8 91.1 68.1 95.0 74.2 95.0Z M116.5 151.1C132.0 151.1 142.8 141.7 142.8 128.4H124.2C123.9 133.1 121.0 136.0 116.9 136.0C111.7 136.0 108.7 131.5 108.7 124.2C108.7 116.7 111.7 112.4 116.9 112.4C121.0 112.4 123.9 115.2 124.2 119.8H142.8C142.4 106.4 131.6 97.2 116.5 97.2C100.0 97.2 88.9 108.1 88.9 124.2C88.9 140.3 99.9 151.1 116.5 151.1Z" fill="currentColor"/><g transform="rotate(-12 178.0 120.1) translate(126.4 22.1) scale(2.5)"><path d="M3 2h34l-9 26H12z" fill="currentColor" opacity=".35"/><path d="M11 2l3 26M20 2v26M29 2l-3 26M6 12h28" stroke="currentColor" stroke-width="2.2" opacity=".6"/><path d="M11 27h18" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/><circle cx="20" cy="38" r="12" fill="currentColor" mask="url(#nico-face)"/></g><path d="M234.8 150.3C240.2 150.3 243.3 147.7 243.3 143.7C243.3 140.1 240.4 138.2 236.8 137.4L234.8 136.9C232.9 136.4 231.3 135.7 231.3 134.1C231.3 132.7 232.6 131.6 234.9 131.6C237.1 131.6 238.5 132.6 238.7 134.3H243.0C242.9 130.5 239.7 127.8 234.9 127.8C230.2 127.8 226.7 130.5 226.7 134.4C226.7 137.6 228.9 139.4 232.6 140.3L235.0 140.9C237.4 141.5 238.8 142.2 238.8 143.7C238.8 145.4 237.2 146.5 234.8 146.5C232.4 146.5 230.6 145.4 230.5 143.2H226.1C226.2 147.8 229.6 150.3 234.8 150.3Z M260.8 150.0H265.3V141.7L273.2 128.1H268.0L264.4 134.9C263.9 135.9 263.5 136.8 263.1 138.0C262.6 136.8 262.2 135.9 261.7 134.9L258.0 128.1H252.7L260.8 141.7Z M291.4 150.3C296.7 150.3 299.8 147.7 299.8 143.7C299.8 140.1 297.0 138.2 293.3 137.4L291.3 136.9C289.5 136.4 287.9 135.7 287.9 134.1C287.9 132.7 289.1 131.6 291.4 131.6C293.7 131.6 295.1 132.6 295.2 134.3H299.5C299.5 130.5 296.3 127.8 291.5 127.8C286.7 127.8 283.3 130.5 283.3 134.4C283.3 137.6 285.5 139.4 289.2 140.3L291.6 140.9C294.0 141.5 295.3 142.2 295.3 143.7C295.3 145.4 293.8 146.5 291.4 146.5C289.0 146.5 287.2 145.4 287.0 143.2H282.7C282.8 147.8 286.2 150.3 291.4 150.3Z M309.7 131.8H316.4V150.0H320.8V131.8H327.5V128.1H309.7Z M338.1 150.0H352.7V146.2H342.6V140.8H351.9V137.1H342.6V131.8H352.7V128.1H338.1Z M363.8 150.0H368.3V139.7C368.3 138.0 368.1 134.8 368.1 132.2C368.9 135.1 369.7 138.1 370.3 139.7L373.9 150.0H377.7L381.3 139.7C381.8 138.1 382.8 134.9 383.5 132.0C383.4 134.7 383.3 138.0 383.3 139.7V150.0H387.8V128.1H380.9L377.5 138.1C377.0 139.5 376.3 142.5 375.8 144.8C375.3 142.4 374.7 139.5 374.2 138.1L370.7 128.1H363.8Z" fill="currentColor"/></svg>`;
  const ARC = (s = 22) =>
    `<svg class="arc-mark" width="${s}" height="${s}" viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M4.5 17c2.6 8.6 14 9.6 19 2.4" stroke="currentColor" stroke-width="3.3" stroke-linecap="round"/><circle cx="10.5" cy="11" r="2.4" fill="currentColor"/><circle cx="19.5" cy="11" r="2.4" fill="currentColor"/><path d="M21.6 21.4l3-8 4.4 3.2z" fill="currentColor" opacity=".55"/><circle cx="27.4" cy="13.4" r="2.5" fill="currentColor"/></svg>`;
  const TRASH = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

  /* 他のファイルと共有する入れ物 */
  /* claude.ai の中では confirm() が使えない(いつも false)ので、その場合は確認なしで進める */
  const askOk = (m) => (window.claude && typeof window.claude.use === "function" ? true : confirm(m));
  const App = (window.App = {
    LOGO,
    /* 試用期間中の印(ロゴの横に大きく)。正式に始めたら TRIAL を false にする */
    TRIAL: true,
    /* 有料化の日(例 "2027-04-01")。入れると、それより前の試合を「有料化前のデータ」に折りたたむ。空のあいだは何もしない */
    LAUNCH: "",
    trialBadge: () => (App.TRIAL ? `<span class="trial-badge" title="いまは試用期間中です。無料で使えます">試用期間中</span>` : ""),
    askOk,
    A: {},
    Ch: {},
    F: {},
    ui: null,
    ev: null,
    render: null,
    commit: null,
    toast: null,
    esc,
    lvTxt,
    $,
    views: {},
  });
  let events = {},
    currentId = null,
    toastTimer;
  const ui = (App.ui = {
    view: "home",
    tab: "players",
    createMode: null,
    createType: "singles",
    confirm: null,
    confirmDel: null,
    sel: [],
    newLevel: 3,
    plSort: "school",
    addMode: "one",
    imp: null,
    copyText: null,
    exportOpen: false,
    showSettings: false,
    q: "",
  });
  const ev = (App.ev = () => events[currentId]);
  App.hasEvent = (id) => !!events[id];
  App.events = () => events;
  App.setCurrent = (id) => {
    currentId = id;
  };

  function toast(msg, ms = 2800) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), ms);
  }
  App.toast = toast;

