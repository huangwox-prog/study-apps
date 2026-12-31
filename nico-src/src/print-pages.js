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
          } else if (el.classList.contains("tr-list") && !wraps.length && el.children.length > 1) {
            // 勝率グラフの札は、横1列ずつに分ける(1校ぶんがまとまって次の紙へ送られ、紙の下が大きくあくのを防ぐ)
            const lines = [];
            [...el.children].forEach((x) => {
              const r = x.getBoundingClientRect(),
                l = lines[lines.length - 1];
              if (l && Math.abs(l.top - r.top) < 4) l.items.push(x), (l.bottom = Math.max(l.bottom, r.bottom));
              else lines.push({ top: r.top, bottom: r.bottom, items: [x] });
            });
            lines.forEach((l, k) => {
              const row = el.cloneNode(false);
              l.items.forEach((x) => row.appendChild(x.cloneNode(true)));
              row.style.marginBottom = `${lines[k + 1] ? Math.max(0, lines[k + 1].top - l.bottom) : 8}px`; // 列と列のあいだは元のまま
              units.push({ el: row, h: (lines[k + 1] ? lines[k + 1].top : l.bottom + 8) - l.top });
            });
          } else units.push({ el: wraps[0] || el, h: outerH(wraps[0] || el) });
        };
        [...pp.children].forEach((el) => walk(el, []));
        // 見出し(回転の名前・ランクの組・学校名)だけが紙のいちばん下に残らないように、次の中身と一緒に送る
        const isHead = (u) => (u.table ? !u.multi && u.part.cells && u.part.cells.length === 1 && u.part.cells[0].colSpan > 1 : /^H[2-5]$/.test(u.el.tagName));
        const pages = [[]];
        let used = 0,
          curTable = null;
        units.forEach((u, k) => {
          const extra = u.table && curTable !== u.table ? u.headH + 4 : 0;
          let tail = 0;
          for (let j = k; isHead(units[j]) && units[j + 1]; j++) tail += units[j + 1].h;
          if (used + u.h + tail + extra > pageH && pages[pages.length - 1].length) {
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
  /* ============ 練習試合の対戦結果を「PDFのファイル」にして、LINEなどで送る(しだ 12/30) ============
     印刷の画面を通さずに、対戦結果の表(sheetPrintHTML と同じ中身。ランクなし)を A4 の紙に描いて、PDFのファイルを作る。
     スマホでは共有の画面(LINE・メールなど)を開き、パソコンなど共有できないときはファイルを保存する。
     文字は端末のフォントで画像に描く(外の部品は使わない)。全部その場で作るので、押してすぐ共有の画面を開ける(iPhone の決まり) */
  const PT = 595.28,
    PH = 841.89,
    SC = 2, // 1pt あたりの点の数(細かさ。上げると字はきれいになるが、ファイルが重くなる)
    M = 30, // 紙の余白(pt)
    FONT = '"Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP","Noto Sans CJK JP","Yu Gothic","Meiryo",sans-serif';
  const txt = (n) => (n ? n.textContent.replace(/\s+/g, " ").trim() : "");
  // 紙の形の表(HTML)から、行ごとの中身を取り出す
  function readSheet(html) {
    const box = document.createElement("div");
    box.innerHTML = html;
    const head = box.querySelector(".pp-head");
    const hs = head ? [...head.children].map(txt) : [];
    const rows = [];
    box.querySelectorAll("tr.rs-round, tr.rs-m").forEach((tr) => {
      if (tr.classList.contains("rs-round")) return rows.push({ sec: txt(tr) });
      const td = tr.children;
      const side = (c) => ({ names: [...c.querySelectorAll("div")].map(txt).filter(Boolean), sch: txt(c.querySelector("small")), win: c.classList.contains("rs-w") });
      const gs = td[4];
      const lines = [...gs.querySelectorAll(".rs-gl")].map((g) => {
        const b = g.querySelectorAll("b");
        return { lab: txt(g.querySelector("small")), a: txt(b[0]), b: txt(b[1]) };
      });
      rows.push({ no: txt(td[0]), kind: txt(td[1]), A: side(td[2]), ca: txt(td[3]), g: lines, gw: lines.length ? "" : txt(gs), cb: txt(td[5]), B: side(td[6]) });
    });
    return { title: hs[0] || "", sub: hs[1] || "", date: hs[2] || "", rows, note: txt(box.querySelector(".rs-note")) };
  }
  // 列: 試合 | 種目 | 選手名(学校) | ゲーム数 | 点数 | ゲーム数 | 選手名(学校)
  const COLS = [30, 26, 160, 28, 0, 28, 160];
  COLS[4] = PT - M * 2 - COLS.reduce((s, x) => s + x, 0);
  const LH = 12; // 1行の高さ(pt)
  function rowH(r) {
    if (r.sec != null) return 20;
    const nm = (s) => Math.max(1, s.names.length) * LH + (s.sch ? 10 : 0);
    return Math.max(nm(r.A), nm(r.B), Math.max(1, r.g.length) * LH) + 8;
  }
  function drawPages(d) {
    const pages = [];
    let cv, cx, y;
    const W = PT - M * 2;
    const fit = (s, w, size, bold) => {
      // 入りきらない名前は字を小さくする(切らない)
      let f = size;
      cx.font = `${bold ? "700 " : ""}${f}px ${FONT}`;
      while (f > 6 && cx.measureText(s).width > w) {
        f -= 0.5;
        cx.font = `${bold ? "700 " : ""}${f}px ${FONT}`;
      }
    };
    const put = (s, x, yy, w, size, opt = {}) => {
      fit(s, w, size, opt.bold);
      cx.fillStyle = opt.color || "#111";
      cx.textAlign = opt.align || "left";
      cx.fillText(s, opt.align === "center" ? x + w / 2 : opt.align === "right" ? x + w : x, yy);
    };
    const line = (x1, y1, x2, y2, c = "#999") => {
      cx.strokeStyle = c;
      cx.lineWidth = 0.6;
      cx.beginPath();
      cx.moveTo(x1, y1);
      cx.lineTo(x2, y2);
      cx.stroke();
    };
    const tHead = () => {
      cx.fillStyle = "#eee";
      cx.fillRect(M, y, W, 18);
      let x = M;
      ["試合", "種目", "選手名(学校)", "", "結果", "", "選手名(学校)"].forEach((h, i) => {
        if (h) put(h, i === 4 ? M + COLS.slice(0, 3).reduce((s, v) => s + v, 0) : x, y + 13, i === 4 ? COLS[3] + COLS[4] + COLS[5] : COLS[i], 9, { align: "center", bold: true });
        x += COLS[i];
      });
      line(M, y + 18, M + W, y + 18, "#666");
      y += 18;
    };
    const page = () => {
      cv = document.createElement("canvas");
      cv.width = Math.round(PT * SC);
      cv.height = Math.round(PH * SC);
      cx = cv.getContext("2d");
      cx.scale(SC, SC);
      cx.fillStyle = "#fff";
      cx.fillRect(0, 0, PT, PH);
      cx.textBaseline = "alphabetic";
      y = M;
      if (!pages.length) {
        put(d.title, M, y + 14, W * 0.6, 15, { bold: true });
        put([d.sub, d.date].filter(Boolean).join("  "), M + W * 0.6, y + 14, W * 0.4, 9, { align: "right", color: "#444" });
        y += 22;
        line(M, y, M + W, y, "#111");
        y += 6;
      }
      pages.push(cv);
      tHead();
    };
    page();
    const foot = () => {
      put(`${pages.length}`, M, PH - M / 2, W, 8, { align: "center", color: "#666" });
      put("にこシステムで作成", M, PH - M / 2, W, 7, { align: "right", color: "#888" });
    };
    d.rows.forEach((r) => {
      const h = rowH(r);
      if (y + h > PH - M - 10) {
        foot();
        page();
      }
      if (r.sec != null) {
        cx.fillStyle = "#f4f4f4";
        cx.fillRect(M, y, W, h);
        put(r.sec, M + 6, y + 14, W - 12, 10, { bold: true });
      } else {
        let x = M;
        const mid = y + h / 2 + 3.5;
        put(r.no, x, mid, COLS[0], 9, { align: "center" });
        x += COLS[0];
        put(r.kind, x, mid, COLS[1], 9, { align: "center" });
        x += COLS[1];
        const side = (s, x0) => {
          const n = Math.max(1, s.names.length),
            top = y + (h - (n * LH + (s.sch ? 10 : 0))) / 2;
          (s.names.length ? s.names : ["(空き)"]).forEach((nm, i) => put(nm, x0 + 4, top + LH * (i + 1) - 2.5, COLS[2] - 8, 10, { bold: s.win, color: s.names.length ? "#111" : "#999" }));
          if (s.sch) put(s.sch, x0 + 4, top + n * LH + 8, COLS[2] - 8, 7.5, { color: "#555" });
        };
        side(r.A, x);
        x += COLS[2];
        put(r.ca, x, mid, COLS[3], 11, { align: "center", bold: r.A.win });
        x += COLS[3];
        if (r.g.length) {
          const top = y + (h - r.g.length * LH) / 2;
          r.g.forEach((g, i) => {
            const yy = top + LH * (i + 1) - 2.5,
              cw = COLS[4];
            if (g.lab) put(g.lab, x + 2, yy, cw * 0.38, 7, { color: "#555" });
            const x0 = x + (g.lab ? cw * 0.4 : cw * 0.15),
              w0 = cw - (x0 - x) - 4;
            put(`${g.a} - ${g.b}`, x0, yy, w0, 10, { align: "center" });
          });
        } else put(r.gw, x, mid, COLS[4], 9, { align: "center", color: "#555" });
        x += COLS[4];
        put(r.cb, x, mid, COLS[5], 11, { align: "center", bold: r.B.win });
        x += COLS[5];
        side(r.B, x);
      }
      y += h;
      line(M, y, M + W, y, "#bbb");
    });
    if (d.note) {
      if (y + 24 > PH - M - 10) {
        foot();
        page();
      }
      put(d.note, M, y + 16, W, 7.5, { color: "#444" });
    }
    foot();
    return pages;
  }
  // 画像(JPEG)を1枚ずつ貼った PDF を作る
  function buildPdf(pages) {
    const enc = new TextEncoder(),
      parts = [],
      offs = [];
    let len = 0;
    const add = (x) => {
      const b = typeof x === "string" ? enc.encode(x) : x;
      parts.push(b);
      len += b.length;
    };
    const obj = (n, body) => {
      offs[n] = len;
      add(`${n} 0 obj\n`);
      body();
      add("\nendobj\n");
    };
    add("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
    const n = pages.length,
      kids = pages.map((_, i) => `${3 + i * 3} 0 R`).join(" ");
    obj(1, () => add("<< /Type /Catalog /Pages 2 0 R >>"));
    obj(2, () => add(`<< /Type /Pages /Kids [${kids}] /Count ${n} >>`));
    pages.forEach((cv, i) => {
      const p = 3 + i * 3,
        b64 = cv.toDataURL("image/jpeg", 0.8).split(",")[1],
        bin = atob(b64),
        img = new Uint8Array(bin.length);
      for (let k = 0; k < bin.length; k++) img[k] = bin.charCodeAt(k);
      const cs = `q ${PT} 0 0 ${PH} 0 0 cm /Im0 Do Q`;
      obj(p, () => add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PT} ${PH}] /Resources << /XObject << /Im0 ${p + 2} 0 R >> >> /Contents ${p + 1} 0 R >>`));
      obj(p + 1, () => add(`<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`));
      obj(p + 2, () => {
        add(`<< /Type /XObject /Subtype /Image /Width ${cv.width} /Height ${cv.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.length} >>\nstream\n`);
        add(img);
        add("\nendstream");
      });
    });
    const xref = len,
      total = 3 + n * 3;
    let x = `xref\n0 ${total}\n0000000000 65535 f \n`;
    for (let i = 1; i < total; i++) x += String(offs[i]).padStart(10, "0") + " 00000 n \n";
    add(x + `trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(parts, { type: "application/pdf" });
  }
  /* 対戦結果の紙(HTML)から PDF を作って、共有の画面を開く(できなければ保存する) */
  function sendSheetPdf(html, name) {
    const d = readSheet(html);
    if (!d.rows.length) return App.toast("まだ送る結果がありません");
    let blob;
    try {
      blob = buildPdf(drawPages(d));
    } catch (x) {
      return App.toast("PDFを作れませんでした");
    }
    const fn = (String(name || "対戦結果").replace(/[\\/:*?"<>|\s]+/g, "_").slice(0, 60) || "対戦結果") + ".pdf";
    let file = null;
    try {
      file = new File([blob], fn, { type: "application/pdf" });
    } catch (x) {}
    if (file && navigator.canShare && navigator.share && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: d.title }).catch((er) => {
        // iPhone などは、押してから時間がたつと共有の画面を開かせてくれない(紙が多いときに作るのに時間がかかる)。
        // そのときは、できたPDFを持ったまま「送る」ボタンを出して、もう一度押してもらう
        if (er && er.name === "NotAllowedError") readyBox(file, blob, fn, d.title);
        else if (er && er.name !== "AbortError") App.toast("共有の画面を開けませんでした。もう一度押してください");
      });
      return;
    }
    if (inApp()) return inAppNotice(inApp());
    save(blob, fn);
  }
  function readyBox(file, blob, fn, title) {
    const old = document.getElementById("pdf-ready");
    if (old) old.remove();
    const bg = document.createElement("div");
    bg.className = "modal-bg";
    bg.id = "pdf-ready";
    bg.innerHTML = `<div class="modal stack" role="dialog" aria-label="PDFができました"><h3 style="margin:0">PDFができました</h3><p style="margin:0">「送る」を押すと、LINEなどを選ぶ画面が開きます。</p><div class="row"><button class="btn btn-line" data-pr="share">送る</button><button class="btn btn-secondary" data-pr="save">保存する</button><button class="btn btn-ghost" data-pr="close">× 閉じる</button></div></div>`;
    bg.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-pr]");
      if (ev.target === bg || (b && b.dataset.pr === "close")) return bg.remove();
      if (!b) return;
      bg.remove();
      if (b.dataset.pr === "save") return save(blob, fn);
      navigator.share({ files: [file], title }).catch((er) => {
        if (er && er.name !== "AbortError") App.toast("共有の画面を開けませんでした。「保存する」で保存して、LINEで送ってください");
      });
    });
    document.body.appendChild(bg);
  }
  function save(blob, fn) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = fn;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    App.toast("PDFを保存しました。LINEのトークで、このファイルを送れます");
  }
  if (window.App) Object.assign(window.App, { sendSheetPdf, sheetPdfParts: { readSheet, drawPages, buildPdf } });
})();
