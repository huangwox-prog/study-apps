/* ============================================================
   にこシステム 画面 (app-tour) — はじめての人の「1分で体験」(ゲームのチュートリアルのような案内)
   - 見本の32人で、光っているところを順に押していく: ランク → 対戦を開く → シングルス → 回転を作る → 点数 → 成績
   - 押す場所だけを明るくして、まわりを暗くする。ほかの場所は押せない(「あとで」でいつでもやめられる)
   - 終わるまでは、開くたびに(ログイン後に)出る。終わったら出ない
   - アプリを開いたらすぐ出す(ログインの画面より前)。体験を終えた端末には出さない
   - 「はじめる」で、ログインの画面が出ていれば「ログインせずに使う」で中に入ってから見本を開く
   ============================================================ */
(() => {
  "use strict";
  const App = window.App,
    { ui, A, esc } = App;
  const KEY = "nico-tour-done";
  const ev = () => (App.ev ? App.ev() : null);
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
  const firstMatch = () => {
    const e = ev();
    return e && e.practice && e.practice.rounds[0] && e.practice.rounds[0].matches[0];
  };

  /* ---------- 手順 ----------
     sel: 明るくする場所 / text: 吹き出し / done: できたら次へ(画面が変わるたびに確かめる) / next: 「次へ」ボタンで進む */
  const STEPS = [
    {
      id: "hello",
      title: "にこシステムへようこそ",
      text: "1分で、対戦表ができるまでを体験してみましょう。見本の32人の選手で練習します。",
      modal: true,
      buttons: [["はじめる", "tour-go", "primary"]],
    },
    {
      id: "rank",
      sel: () => {
        const b = document.querySelector('main [data-action="set-level"]');
        return b && b.closest(".lvpick");
      },
      title: "選手の強さを付けます",
      text: "1〜5で押します(5がいちばん強い)。どれか押してみてください。選手には見えません。",
      clickOn: '[data-action="set-level"]',
    },
    {
      id: "tab",
      sel: '[data-action="tab"][data-tab="rounds"]',
      title: "対戦を開きます",
      text: "「2 対戦(回転ごと)」を押してください。",
      done: () => ui.tab === "rounds",
    },
    {
      id: "single",
      sel: '[data-action="all-single"]',
      title: "今日はシングルスで練習します",
      text: "このボタンで、全員をシングルスにします。ダブルスのペアを作ることもできます。",
      clickOn: '[data-action="all-single"]',
    },
    {
      id: "make",
      sel: '[data-action="first-round"]',
      title: "対戦を作ります",
      text: "「1回転目を作成」を押すと、強さと学校を見て、対戦が自動でできます。",
      done: () => {
        const e = ev();
        return !!(e && e.practice && e.practice.rounds.length);
      },
    },
    {
      id: "look",
      sel: () => {
        const m = firstMatch();
        return m && document.getElementById("pm-" + m.id);
      },
      title: "対戦ができました",
      text: "同じ学校どうしや、強さが離れすぎた対戦は、なるべく避けて組んでいます。",
      next: true,
    },
    {
      id: "open",
      sel: () => {
        const m = firstMatch();
        return m && document.querySelector(`#pm-${m.id} .pm-mid`);
      },
      title: "点数を入れてみましょう",
      text: "ここを押します。",
      done: () => {
        const m = firstMatch();
        return !!(m && ui.pOpen === m.id);
      },
    },
    {
      id: "score",
      sel: () => {
        const m = firstMatch();
        return m && document.querySelector(`#pm-${m.id} .pm-extra`);
      },
      title: "点数を入れます",
      text: "1ゲーム目に「15」と「10」のように入れます。2ゲーム取ると勝ちが決まります。",
      buttons: [["かわりに入れる", "tour-fill", "ghost"]],
      done: () => {
        const e = ev(),
          m = firstMatch();
        return !!(e && m && Core.pOutcome(e, m).winner);
      },
    },
    {
      id: "stats",
      sel: '[data-action="tab"][data-tab="pstats"]',
      title: "成績を見ます",
      text: "「3 成績」を押すと、勝ち数や順位が自動で出ます。",
      done: () => ui.tab === "pstats",
    },
    {
      id: "end",
      title: "体験はこれで終わりです",
      text: "あとは、自分の名簿で同じようにするだけです。選手の名前は、Excelからまとめて貼り付けることもできます。",
      modal: true,
      buttons: [
        ["自分の練習試合を作る", "tour-mine", "primary"],
        ["見本をもう少し触る", "tour-close", "secondary"],
      ],
    },
  ];
  const RUN = STEPS.filter((s) => !s.modal).length; // 数えるのは押す手順だけ

  let S = null; // { i, clicked, el, raf, scrolled }

  /* ---------- 見た目 ---------- */
  function root() {
    let el = document.getElementById("tour");
    if (!el) {
      el = document.createElement("div");
      el.id = "tour";
      el.innerHTML = `<div class="tour-veil"></div><div class="tour-ring"></div><div class="tour-bubble" role="dialog" aria-live="polite"></div>`;
      document.body.appendChild(el);
    }
    return el;
  }
  function bubbleHTML(s) {
    const n = STEPS.filter((x) => !x.modal).indexOf(s) + 1;
    const btns = (s.buttons || []).map(([t, a, k]) => `<button class="btn btn-${k} btn-sm" data-tour="${a}">${esc(t)}</button>`).join("");
    return `${s.modal ? "" : `<div class="tour-step">${Array.from({ length: RUN }, (_, i) => `<i class="${i < n ? "on" : ""}"></i>`).join("")}<span>${n} / ${RUN}</span></div>`}
    <b class="tour-title">${esc(s.title)}</b><p class="tour-text">${esc(s.text)}</p>
    <div class="tour-btns">${btns}${s.next ? `<button class="btn btn-primary btn-sm" data-tour="tour-next">次へ</button>` : ""}${s.id === "end" ? "" : `<button class="tour-later" data-tour="tour-later">あとで</button>`}</div>`;
  }
  function show() {
    const s = STEPS[S.i],
      r = root();
    r.className = s.modal ? "is-modal" : "";
    r.querySelector(".tour-bubble").innerHTML = bubbleHTML(s);
    S.scrolled = false;
    S.clicked = false;
    document.body.classList.add("touring");
    place();
  }
  const pick = (s) => (typeof s.sel === "function" ? s.sel() : s.sel ? document.querySelector(s.sel) : null);
  // 光らせる枠と吹き出しを、押す場所に合わせる(画面が描き直されても追いかける)
  function place() {
    if (!S) return;
    const s = STEPS[S.i],
      r = root(),
      ring = r.querySelector(".tour-ring"),
      bub = r.querySelector(".tour-bubble");
    const el = s.modal ? null : pick(s);
    S.el = el;
    // 広い画面では画面全体を少し大きく(zoom)している。ブラウザによって位置の数え方が違うので、
    // 画面いっぱいの #tour の「見た目の幅 ÷ CSSの幅」で合わせる(Chrome は 1.1、Safari は 1)
    const z = r.getBoundingClientRect().width / (r.offsetWidth || 1) || 1,
      vw = r.offsetWidth || innerWidth,
      vh = r.offsetHeight || innerHeight;
    if (!el) {
      ring.style.opacity = "0";
      bub.classList.add("is-center");
      bub.style.left = bub.style.top = "";
    } else {
      if (!S.scrolled) {
        S.scrolled = true;
        const rc0 = el.getBoundingClientRect();
        if (rc0.top < 90 || rc0.bottom > innerHeight - 200) el.scrollIntoView({ block: "center", behavior: "smooth" });
      }
      const r0 = el.getBoundingClientRect(),
        rc = { left: r0.left / z, top: r0.top / z, width: r0.width / z, height: r0.height / z, bottom: r0.bottom / z },
        pad = 6;
      Object.assign(ring.style, { opacity: "1", left: rc.left - pad + (S.dx || 0) + "px", top: rc.top - pad + (S.dy || 0) + "px", width: rc.width + pad * 2 + "px", height: rc.height + pad * 2 + "px" });
      // ブラウザの zoom の数え方の違いで、ずれが残ることがある(Safari で縦にスクロールしたとき など)。
      // 光る枠の実際の位置を測って、ずれた分を次の描き直しで足す(動きが止まっていれば、すぐ合う)
      if (!ring.getAnimations || !ring.getAnimations().some((a) => a.transitionProperty)) {
        const q = ring.getBoundingClientRect();
        if (q.width) {
          const ex = (r0.left - pad * z - q.left) / z,
            ey = (r0.top - pad * z - q.top) / z;
          if (Math.abs(ex) > 0.5) S.dx = (S.dx || 0) + ex;
          if (Math.abs(ey) > 0.5) S.dy = (S.dy || 0) + ey;
        }
      }
      bub.classList.remove("is-center");
      const bw = Math.min(360, vw - 24),
        bh = bub.offsetHeight || 150;
      let top = rc.bottom + 14;
      if (top + bh > vh - 12) top = Math.max(12, rc.top - bh - 14);
      const left = Math.max(12, Math.min(vw - bw - 12, rc.left + rc.width / 2 - bw / 2));
      Object.assign(bub.style, { left: left + "px", top: top + "px", width: bw + "px" });
    }
    // できたら次へ
    if ((s.done && s.done()) || (s.clickOn && S.clicked)) return setTimeout(() => go(S && S.i + 1), 250);
    S.raf = requestAnimationFrame(place);
  }
  function go(i) {
    if (!S) return;
    cancelAnimationFrame(S.raf);
    if (i >= STEPS.length) return end(true);
    S.i = i;
    show();
  }
  function end(done) {
    if (S) cancelAnimationFrame(S.raf);
    S = null;
    if (done) lsSet(KEY, "1");
    const r = document.getElementById("tour");
    if (r) r.remove();
    document.body.classList.remove("touring");
  }

  /* ---------- 押したとき ---------- */
  // 光っている場所と吹き出しのほかは押せない(案内のとおりに進むように)
  const guard = (evt) => {
    if (!S || S.pass) return;
    const s = STEPS[S.i],
      t = evt.target;
    if (t.closest && t.closest(".tour-bubble")) return;
    if (!s.modal && S.el && S.el.contains(t)) {
      if (evt.type === "click" && s.clickOn && t.closest(s.clickOn)) S.clicked = true;
      return;
    }
    evt.preventDefault();
    evt.stopPropagation();
  };
  ["click", "pointerdown", "touchstart"].forEach((k) => document.addEventListener(k, guard, { capture: true, passive: false }));
  document.addEventListener("click", (evt) => {
    const b = evt.target.closest && evt.target.closest("[data-tour]");
    if (!b || !S) return;
    const a = b.dataset.tour;
    if (a === "tour-go") {
      // ログインの画面が出ていれば、まず「ログインせずに使う」で中に入る
      const gb = document.querySelector("[data-auth-guest]");
      if (gb && gb.offsetParent) {
        S.pass = true;
        gb.click();
        S.pass = false;
      }
      // 中に入れたら、見本の32人を作って開く(いつもの道しるべは、体験のあいだ隠す)
      let n = 0;
      const open = () => {
        if (!S) return;
        if (document.querySelector("#auth-form") || !App.isReady || !App.isReady()) {
          if (++n < 100) return setTimeout(open, 100);
          return end(false);
        }
        ui.view = "home";
        A.sample({ dataset: { type: "practice" } });
        go(S.i + 1);
      };
      return open();
    }
    if (a === "tour-next") return go(S.i + 1);
    if (a === "tour-later") return end(false);
    if (a === "tour-close") return end(true);
    if (a === "tour-fill") {
      const e = ev(),
        m = firstMatch();
      if (!e || !m) return;
      m.g = [
        [15, 10],
        [15, 8],
      ];
      App.Store.save(e);
      App.render();
      return;
    }
    if (a === "tour-mine") {
      end(true);
      ui.view = "home";
      App.render();
      if (A["pick-mode"]) A["pick-mode"]({ dataset: { mode: "practice" } });
    }
  });
  addEventListener("resize", () => S && place());

  /* ---------- 始める ---------- */
  App.tourStart = () => {
    end(false);
    S = { i: 0 };
    show();
  };
  // 開いたらすぐ(はじめの動き[スプラッシュ]が終わったら)出す。体験を終えた端末には出さない。
  // 選手用コード・審判・監督・申込のページ(URLに ?join= ?ref= ?order= ?entry= など)では出さない
  App.TOUR_ON = true;
  const skipPage = () => /[?&](join|code|ref|order|entry)=/.test(location.search) || location.hash === "#join";
  App.tourMaybe = () => {
    if (!App.TOUR_ON || S || lsGet(KEY) || skipPage()) return;
    if (document.getElementById("nico-splash")) return; // はじめの動きが終わってから
    if (App.isReady && App.isReady() && ui.view !== "home") return; // 中に入っていて、ほかの画面を見ているときは出さない
    App.tourStart();
  };
  let tries = 0;
  const boot = () => {
    if (S || lsGet(KEY)) return;
    if (document.getElementById("nico-splash") || !document.body) {
      if (++tries < 80) setTimeout(boot, 150);
      return;
    }
    App.tourMaybe();
  };
  setTimeout(boot, 300);
  A["tour-again"] = () => App.tourStart();
})();
