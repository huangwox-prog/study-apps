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
          pg.className = "pp pp-page" + (i < pages.length - 1 ? " pp-break" : "");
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
  const orig = window.print && window.print.bind(window);
  if (orig)
    window.print = () => {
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
