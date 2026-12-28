/* 印刷・PDFの全部の紙に「にこシステムで作成」を入れる
   - Chrome・Edge: CSS の @page の右下(余白)に入る(style.css)。ここでは何もしない
   - Safari(iPhone・iPad・Mac): @page の余白に文字を入れられないので、印刷の前に
     紙1枚に入る分ずつ自分で区切って、区切りごとに「にこシステムで作成」を入れる。
     表は区切るたびに見出しの行をもう一度付ける */
(() => {
  const marginBoxOK = (() => {
    try {
      const st = document.createElement("style");
      st.textContent = '@page{@bottom-right{content:"x"}}';
      document.head.appendChild(st);
      const r = st.sheet && st.sheet.cssRules[0];
      const ok = !!(r && r.cssRules && r.cssRules.length);
      st.remove();
      return ok;
    } catch (x) {
      return false;
    }
  })();
  const need = () => !marginBoxOK || (window.App && App.forcePaged);

  // @media print の中身を集める(画面で紙と同じ形に並べて、高さを測るため)
  let printCSS = null;
  const getPrintCSS = () => {
    if (printCSS != null) return printCSS;
    let out = "";
    for (const sh of document.styleSheets) {
      let rules;
      try {
        rules = sh.cssRules;
      } catch (x) {
        continue;
      }
      for (const r of rules) {
        if (r.media && /print/.test(r.media.mediaText) && !/screen/.test(r.media.mediaText))
          for (const x of r.cssRules) if (!(window.CSSPageRule && x instanceof CSSPageRule)) out += x.cssText + "\n";
      }
    }
    return (printCSS = out);
  };
  const outerH = (el) => {
    const cs = getComputedStyle(el);
    return el.getBoundingClientRect().height + (parseFloat(cs.marginTop) || 0) + (parseFloat(cs.marginBottom) || 0);
  };

  function paginate() {
    const area = document.getElementById("print-area");
    if (!area || !need()) return;
    const pps = [...area.querySelectorAll(".pp")].filter((p) => !p.closest(".pp-page"));
    if (!pps.length) return;
    const sy = scrollY,
      hadPrint = document.body.classList.contains("has-print");
    const st = document.createElement("style");
    st.textContent = getPrintCSS() + "\n#print-area{display:block!important;width:194mm!important;position:absolute!important;left:0;top:0}";
    document.head.appendChild(st);
    document.body.classList.add("has-print");
    try {
      const mm = document.createElement("div");
      mm.style.cssText = "position:absolute;height:281mm;width:1px;visibility:hidden";
      area.appendChild(mm);
      const pageH = mm.getBoundingClientRect().height * 0.94 - 22; // A4(余白8mm)から、文字の分と少しのゆとりを引く
      mm.remove();
      pps.forEach((pp) => {
        // 1枚ずつに分ける部品: 表は行(tbody が何個もあるときは tbody)ごと、ほかは要素ごと
        const units = [];
        // 表を包んでいるだけの div(div > div > table など)は、中の表を区切る。包みは区切りごとに付け直す
        const walk = (el, wraps) => {
          if (el.tagName !== "TABLE" && el.children.length === 1 && !el.textContent.replace(el.children[0].textContent, "").trim()) return walk(el.children[0], [...wraps, el]);
          const tbodies = el.tagName === "TABLE" ? [...el.tBodies] : [];
          if (el.tagName === "TABLE" && (tbodies.length > 1 || (tbodies[0] && tbodies[0].rows.length > 1))) {
            const headH = el.tHead ? el.tHead.getBoundingClientRect().height : 0;
            const parts = tbodies.length > 1 ? tbodies : [...tbodies[0].rows];
            parts.forEach((part) => units.push({ table: el, wraps, part, h: part.getBoundingClientRect().height, headH, multi: tbodies.length > 1 }));
          } else units.push({ el: wraps[0] || el, h: outerH(wraps[0] || el) });
        };
        [...pp.children].forEach((el) => walk(el, []));
        const pages = [[]];
        let used = 0,
          curTable = null;
        units.forEach((u) => {
          const extra = u.table && curTable !== u.table ? u.headH + 4 : 0;
          if (used + u.h + extra > pageH && pages[pages.length - 1].length) {
            pages.push([]);
            used = 0;
            curTable = null;
          }
          const add = u.table && curTable !== u.table ? u.headH + 4 : 0;
          pages[pages.length - 1].push(u);
          used += u.h + add;
          if (u.table) curTable = u.table;
        });
        // 組み立て直す
        const frag = document.createDocumentFragment();
        pages.forEach((list, i) => {
          const pg = document.createElement("div");
          pg.className = "pp pp-page" + (i < pages.length - 1 ? " pp-break" : "") + (i === 0 && pp.classList.contains("pp-break-before") ? " pp-break-before" : "");
          let tb = null,
            src = null;
          list.forEach((u) => {
            if (!u.table) {
              pg.appendChild(u.el.cloneNode(true));
              tb = src = null;
              return;
            }
            if (src !== u.table) {
              const t = u.table.cloneNode(false);
              [...u.table.children].forEach((c) => {
                if (c.tagName === "CAPTION" || c.tagName === "COLGROUP" || c.tagName === "THEAD") t.appendChild(c.cloneNode(true));
              });
              let host = pg;
              u.wraps.forEach((w) => (host = host.appendChild(w.cloneNode(false))));
              host.appendChild(t);
              src = u.table;
              tb = u.multi ? t : t.appendChild(u.table.tBodies[0].cloneNode(false));
            }
            tb.appendChild(u.part.cloneNode(true));
          });
          const f = document.createElement("div");
          f.className = "pp-foot";
          f.textContent = "にこシステムで作成";
          pg.appendChild(f);
          frag.appendChild(pg);
        });
        pp.replaceWith(frag);
      });
    } finally {
      st.remove();
      if (!hadPrint) document.body.classList.remove("has-print");
      scrollTo(0, sy);
    }
  }
  window.ppPaginate = paginate;
  // 印刷の画面を開く前(ボタンから)と、ブラウザのメニューから印刷したとき(beforeprint)の両方
  /* LINE などのアプリの中のブラウザ(Android の WebView・iPhone のアプリ内ブラウザ)は、印刷・PDF の画面を開けない
     (ボタンを押しても何も起きない)。そのときは、Chrome・Safari で開き直す案内を出す。招待URLを LINE で送ると、ここで開かれる */
  const inApp = () => {
    const u = navigator.userAgent || "";
    if (/\bLine\//i.test(u)) return "line";
    if (/FBAN|FBAV|FB_IAB|Instagram|; wv\)/i.test(u)) return "app";
    return "";
  };
  if (window.App) window.App.inAppBrowser = inApp;
  // LINE から外のブラウザに移ったときに付く印は、アドレスから消しておく(コピーしたときに残らないように)
  try {
    if (/[?&]openExternalBrowser=1/.test(location.search)) history.replaceState(history.state, "", location.pathname + location.search.replace(/[?&]openExternalBrowser=1/, "").replace(/^&/, "?") + location.hash);
  } catch (x) {}
  const outUrl = (kind) => {
    const href = location.href.replace(/#.*$/, ""),
      hash = location.hash;
    if (kind === "line") return href + (href.includes("?") ? "&" : "?") + "openExternalBrowser=1" + hash;
    if (/Android/i.test(navigator.userAgent || "")) return "intent://" + location.host + location.pathname + location.search + hash + "#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=" + encodeURIComponent(location.href) + ";end";
    return "";
  };
  function inAppNotice(kind) {
    const old = document.getElementById("inapp-print");
    if (old) old.remove();
    const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent || "") || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const br = ios ? "Safari" : "Chrome",
      where = kind === "line" ? "LINEの中" : "アプリの中",
      go = outUrl(kind),
      /* 選手用ページ(試合コードで開いた画面)は、作った試合を持たない。アドレスにコードが付くので、ブラウザを替えても同じ試合が出る */
      player = !!document.querySelector(".sh-page");
    const bg = document.createElement("div");
    bg.className = "modal-bg";
    bg.id = "inapp-print";
    bg.innerHTML = `<div class="modal stack" role="dialog" aria-label="印刷・PDFができません"><h3 style="margin:0">${where}のブラウザでは、印刷・PDFが使えません</h3><p style="margin:0">${go ? `「${br}で開く」を押して開き直してから、もう一度PDFのボタンを押してください。` : `右上(または右下)のメニューの「ブラウザで開く」「${br}で開く」で開き直してから、もう一度PDFのボタンを押してください。`}</p>${player ? "" : `<p class="faint" style="margin:0;font-size:.85rem">ログインせずに使っている場合、ブラウザを替えると、この端末で作った試合は見えません(ログインしていれば同じものが出ます)。</p>`}<div class="row">${go ? `<a class="btn btn-primary" href="${go.replace(/"/g, "&quot;")}" ${kind === "line" ? "" : 'target="_blank" rel="noopener"'}>${br}で開く</a>` : ""}<button type="button" class="btn btn-secondary" data-ia="copy">アドレスをコピー</button><button type="button" class="btn btn-ghost" data-ia="close">× 閉じる</button></div></div>`;
    bg.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-ia]");
      if (ev.target === bg || (b && b.dataset.ia === "close")) return bg.remove();
      if (b && b.dataset.ia === "copy") {
        const url = location.href.replace(/[?&]openExternalBrowser=1/, "");
        const done = () => (b.textContent = "コピーしました");
        try {
          navigator.clipboard.writeText(url).then(done, () => prompt("このアドレスをコピーしてください", url));
        } catch (x) {
          prompt("このアドレスをコピーしてください", url);
        }
      }
    });
    document.body.appendChild(bg);
  }
  /* 印刷のあとの片づけ(印刷用の中身を消す)は、afterprint ではなく、次に画面を触ったときにする。
     iPhone・iPad の Safari は、印刷の画面を出すまえに afterprint が来ることがあり、そこで消すと
     PDF が白紙や、ふだんの画面のままになる(「PDFが見られないときがある」12/21)。印刷の画面は前に出るので、
     次に画面を触るのは、印刷の画面を閉じたあと */
  const later = [];
  let armT = 0;
  const runLater = () => {
    removeEventListener("pointerdown", runLater, true);
    removeEventListener("keydown", runLater, true);
    later.splice(0).forEach((f) => {
      try {
        f();
      } catch (x) {}
    });
  };
  window.ppCleanup = (fn) => {
    if (typeof fn === "function" && !later.includes(fn)) later.push(fn);
    clearTimeout(armT);
    removeEventListener("pointerdown", runLater, true);
    removeEventListener("keydown", runLater, true);
    armT = setTimeout(() => {
      addEventListener("pointerdown", runLater, true);
      addEventListener("keydown", runLater, true);
    }, 600);
  };
  /* 紙に出す(大会運営・審判用紙・領収書・選手用コードの画面の印刷は全部これ): html を #print-area に入れて印刷する。
     cls は has-print のほかに付ける印(審判用紙は "print-ss")。
     片づけは次に画面を触ったとき(ppCleanup)。iPhone・iPad の Safari は、紙を作るまえに afterprint が来ることがあり、
     そこで消すと PDF が白紙や、ふだんの画面になるため */
  window.ppPrint = (html, cls) => {
    const marks = cls ? ["has-print", cls] : ["has-print"];
    if (window.App) App.printOverride = html;
    const area = document.getElementById("print-area");
    if (area) area.innerHTML = html;
    document.body.classList.add(...marks);
    const done = () => {
      if (window.App) App.printOverride = null;
      document.body.classList.remove(...marks);
      removeEventListener("afterprint", done);
    };
    window.ppCleanup(done);
    try {
      window.print();
    } catch (x) {}
  };
  const orig = window.print && window.print.bind(window);
  window.print = () => {
    const k = inApp();
    if (k || !orig) return inAppNotice(k || "app");
    try {
      paginate();
    } catch (x) {}
    orig();
  };
  addEventListener("beforeprint", () => {
    try {
      paginate();
    } catch (x) {}
  });
})();
