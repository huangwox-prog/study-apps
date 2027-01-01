/* ============================================================
   にこシステム 画面 (app-bracket-print) — 大きいトーナメント表を、読める字で印刷する
   - 1枚に64枠まで(左右に32ずつ。列を詰めて、紙の幅と高さを使い切る)。33〜64人(組)は1枚、128までは3枚、256までは5枚
   - 32以下は今までどおり(App.bracketPrint)
   - 分けるとき: 1〜n枚目が山ごと。最後の1枚が、山で勝ち上がった人の表(準決勝・決勝・3位決定戦・5〜8位決定戦)
   - 名前の横の番号は、表の上からの通し番号(全日本の組合せ表と同じ)
   ============================================================ */
(() => {
  "use strict";
  const App = window.App,
    { A, ui, esc } = App;
  const SIZE = 64;
  const AZ = (i) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ"[i] || String(i + 1);
  const isDbl = (e) => e.type === "doubles";
  const unit = (e) => (isDbl(e) ? "組" : e.type === "team" ? "チーム" : "人");
  const nameOf = (x) => (x ? x.name || "(名前なし)" : "");
  const schoolOf = (x) => (x && x.school && x.school !== x.name ? x.school : "");
  const wide = (s, px) => [...(s || "")].reduce((n, c) => n + (c.charCodeAt(0) < 256 ? 0.62 : 1) * px, 0);

  /* 山の紙の枚数。0 = 32以下(今までの1枚)、1 = 詰めた形の1枚、2以上 = 分ける(最後の1枚は数に入れない) */
  App.bkParts = (e) => {
    const n = e && e.bracket ? e.bracket.slots.length : 0;
    return n > SIZE / 2 ? n / SIZE : 0;
  };

  function splitPages(e, t, blank) {
    const st = Core.bracketState(e),
      P = App.bkParts(e);
    if (!st || !P) return "";
    const { em, slots } = Core.faces(e, st),
      { rounds, K } = st,
      k = Math.log2(SIZE),
      all = P > 1 ? P + 1 : 1,
      seeds = e.bracket.seeds || {},
      hl = App.bkWon(st),
      no = {};
    let c = 0;
    slots.forEach((id, s) => id && (no[s] = ++c));
    const range = (p) => {
      const l = [];
      for (let s = p * SIZE; s < (p + 1) * SIZE; s++) if (no[s]) l.push(no[s]);
      return l.length ? `${l[0]}〜${l[l.length - 1]}番` : "";
    };
    const box = (n, x, y) => `<g class="bnode ${n.o && n.o.winner ? "done" : ""}"><rect class="bbg" x="${esc(x - 13)}" y="${esc(y - 9)}" width="26" height="18" rx="6"/><rect x="${esc(x - 13)}" y="${esc(y - 9)}" width="26" height="18" rx="6"/><text x="${esc(x)}" y="${esc(y + 4)}">${esc(n.num)}</text></g>`;
    /* 1試合の点数の行。「途中棄権」「打ち切り」は短く書き、3ゲームあるときは点数と同じ行に入れて、いちばん多くても3行にする
       (4行になると行の間が広がり、表ぜんぶの字が小さくなるため)。up: まん中の列は上が広いので、そのまま積む */
    const short = { 途中棄権: "棄権", 打ち切り: "打切" };
    const texts = (n, up) => {
      if (!n || !n.real) return [];
      const ts = App.gameTexts(e, n.o, n.g),
        pts = ts.filter((v) => !short[v]),
        m = ts.filter((v) => short[v]).map((v) => short[v])[0];
      if (!m) return ts;
      if (up || pts.length < 3) return [m, ...pts];
      return n.i % 2 ? [`${m} ${pts[0]}`, ...pts.slice(1)] : [...pts.slice(0, -1), `${pts[pts.length - 1]} ${m}`]; // 自分の線にいちばん近い行に
    };
    const textW = (ts, px) => Math.max(0, ...ts.map((v) => App.gameTextW(v, px)));
    // 点数は1ゲームずつ縦に積む。上の山から来た線は線の上、下の山から来た線は線の下に書く(次の試合の番号の枠に重ならないように)
    let sf = 9; // 点数の字の大きさ。あきがあれば大きくする
    const score = (n, x, y, one, right, up) => {
      const ts = one ? App.gameTexts(e, n.o, n.g) : texts(n, up);
      if (!ts.length) return "";
      const fs = `font-size:${esc(sf)}px`;
      if (one) return `<text class="bsc" x="${esc(x)}" y="${esc(y)}" style="${fs}">${esc(ts.join(" "))}</text>`;
      const y0 = up ? y - 12 - (ts.length - 1) * sf : n.i % 2 ? y + 1 + sf : y - 4 - (ts.length - 1) * sf;
      return `<text class="bsc" x="${esc(x + (right ? -15 : 15))}" y="${esc(y0)}" style="${fs};text-anchor:${right ? "end" : "start"}">${ts.map((s, i) => `<tspan x="${esc(x + (right ? -15 : 15))}"${i ? ` dy="${esc(sf)}"` : ""}>${esc(s)}</tspan>`).join("")}</text>`;
    };
    const line = (d, on) => `<path class="bl${on ? " hl" : ""}" d="${esc(d)}"/>`;
    const txt = (cls, x, y, s, anchor) => `<text class="${esc(cls)}" x="${esc(x)}" y="${esc(y)}"${anchor ? ` text-anchor="${esc(anchor)}"` : ""}>${s}</text>`;

    /* どの紙かが分かる小さい地図。左に山の紙、右に最後の1枚。今の紙を黒くする */
    const map = (cur) => {
      const bh = Math.min(15, 52 / P),
        H = Math.max(P * bh, 24),
        cell = (x, y, w, hh, on, s) => `<g class="${on ? "on" : ""}"><rect x="${esc(x)}" y="${esc(y)}" width="${esc(w)}" height="${esc(hh)}"/><text x="${esc(x + w / 2)}" y="${esc(y + hh / 2 + 3)}">${esc(s)}</text></g>`;
      let o = `<path d="M50 ${esc(H / 2)}h12" stroke="#000"/>`;
      for (let p = 0; p < P; p++) o += cell(0, (H - P * bh) / 2 + p * bh, 50, bh, cur === p, `${p + 1}枚目 ${AZ(p)}`);
      return `<svg class="bks-map" viewBox="-1 -1 114 ${esc(H + 2)}" aria-hidden="true">${o}${cell(62, H / 2 - 11, 50, 22, cur === P, `${all}枚目`)}</svg>`;
    };
    const head = (cur, big, note) =>
      `<div class="pp-head"><b>${esc(t.name)}</b><span>${esc(`${e.cat || (e.name !== t.name ? e.name : "")} トーナメント表`.trim())}</span><span>${esc(t.date || "")}${t.venue ? ` ${esc(t.venue)}` : ""}</span></div>${P < 2 ? "" : `<div class="bks-bar"><div class="bks-no"><b>${esc(cur + 1)}</b>枚目<small>全部で${esc(all)}枚</small></div><div class="bks-what"><b>${big}</b><span>${note}</span></div>${map(cur)}</div>`}`;
    let rowH = 30;
    const kana = slots.some((id) => id && em[id] && (em[id].kana || (em[id].kanas || []).some(Boolean)));
    const page = (cur, big, note, w, h, body) =>
      `<div class="tkb-page tkb-p bks${P < 2 ? " bks-one" : ""}"><div class="pp tk-print">${head(cur, big, note)}<svg class="bracket-svg" viewBox="0 0 ${esc(Math.round(w))} ${esc(Math.round(h))}" role="img" aria-label="トーナメント表 ${esc(cur + 1)}枚目">${body}</svg></div></div>`;
    /* 決まった幅に入らない名前は、字を詰めて入れる */
    const fitTxt = (cls, x, y, html, w, lim, anchor, size) => `<text class="${esc(cls)}" x="${esc(x)}" y="${esc(y)}" text-anchor="${esc(anchor)}"${size ? ` style="font-size:${esc(size)}px"` : ""}${w > lim ? ` textLength="${esc(Math.round(lim))}" lengthAdjust="spacingAndGlyphs"` : ""}>${html}</text>`;
    const nmW = (id, fs) => (id && em[id] ? (seeds[id] ? fs * 1.7 : 0) + wide(nameOf(em[id]), fs) + (schoolOf(em[id]) ? 5 + wide(schoolOf(em[id]), fs * 0.77) : 0) : 0);
    const nmT = (id) => `${seeds[id] ? `<tspan class="bseed">[${esc(seeds[id])}]</tspan> ` : ""}${esc(nameOf(em[id]))}${schoolOf(em[id]) ? `<tspan class="bs"> ${esc(schoolOf(em[id]))}</tspan>` : ""}`;
    /* 3位決定戦・5〜8位決定戦: 横に3つ(せまい紙は2つ)まで並べる */
    const extras = [st.third, ...(st.extra || [])].filter(Boolean);
    const extraRows = (w) => Math.ceil(extras.length / (w > 700 ? 3 : 2));
    const extraSVG = (w, y0) => {
      let o = "",
        fg = "";
      const max = w > 700 ? 3 : 2,
        per = Math.min(max, extras.length),
        cw = w / per;
      extras.forEach((x, i) => {
        const cx = cw * (i % max) + cw / 2,
          y = y0 + Math.floor(i / max) * 72 + 36,
          lim = Math.min(cw / 2 - 34, 190);
        o += txt("blabel", cx, y - 18, esc(x.label));
        [0, 1].forEach((h) => {
          const id = h ? x.b : x.a,
            q = h ? x.R : x.L,
            dir = h ? 1 : -1,
            known = id && id !== "?" && em[id];
          o += line(`M${cx + dir * 28} ${y}H${cx}`, hl(x, id));
          if (known) o += fitTxt("bt", cx + dir * 32, y + 5, esc(nameOf(em[id])), wide(nameOf(em[id]), 13), lim, h ? "start" : "end", 13);
          else if (blank || !q || !q.num) o += `<path class="bks-w" d="M${esc(cx + dir * 32)} ${esc(y)}h${esc(dir * Math.min(lim, 150))}"/>`;
          else o += txt("bks-wait", cx + dir * 32, y + 4, `(第${esc(q.num)}試合の${x.src === "winner" ? "勝者" : "敗者"})`, h ? "start" : "end");
        });
        fg += box(x, cx, y) + score(x, cx, y + 23, true);
      });
      return o + fg;
    };

    /* 山の紙(左右に32枠ずつ、まん中へ)。幅と高さは全部の山でそろえる */
    const top = 26,
      half = SIZE / 2,
      cols = k - 1,
      noW = 26;
    /* 点数が、番号の枠・線・となりの試合の点数に重ならないように、行の高さ・まん中のあき・点数の字の大きさを決める */
    const unitY = {}, // 行の高さを1としたときの、試合の位置
      facing = []; // 下の山の点数(線の下)と、次の試合の点数(線の上)が向かい合う所 [2つの行数の合計, あいだ]
    let uneven = false;
    for (let h = 0; h < 2 * P; h++) {
      let r = 0;
      for (let s = h * half; s < (h + 1) * half; s++) if (slots[s]) unitY["s" + s] = r++;
    }
    for (let ri = 0; ri < cols; ri++)
      rounds[ri].forEach((n) => {
        const ys = (ri ? [rounds[ri - 1][2 * n.i].mid, rounds[ri - 1][2 * n.i + 1].mid] : ["s" + 2 * n.i, "s" + (2 * n.i + 1)]).map((q) => unitY[q]).filter((v) => v != null);
        if (!ys.length) return;
        unitY[n.mid] = ys.reduce((a, b) => a + b, 0) / ys.length;
        const prev = n.i % (half >> (ri + 1)) ? rounds[ri][n.i - 1] : null;
        if (ri === cols - 1) {
          if (n.i % 2 && unitY[n.mid] !== unitY[rounds[ri][n.i - 1].mid]) uneven = true;
        } else if (n.i % 2 === 0 && prev && texts(prev).length && texts(n).length) facing.push([texts(prev).length + texts(n).length, unitY[n.mid] - unitY[prev.mid]]);
      });
    const rowNeed = (px) => Math.max(30, ...facing.map(([c, d]) => (5 + px * c) / d)),
      colNeed = (px) => Math.max(0, ...rounds.slice(0, cols - 1).flat().map((n) => textW(texts(n).filter((v) => !/ /.test(v)), px))),
      // まん中(決勝・次の紙への印)のあき
      gapNeed = (px) => Math.max(100, 2 * (Math.ceil(textW(rounds[cols - 1].flatMap((n) => texts(n, true)), px)) + (uneven ? 32 : 18)), ...rounds[cols].map((n) => Math.ceil(App.gameTextW(n.real ? App.gameTexts(e, n.o, n.g).join(" ") : "", px)) + 8)),
      rowMin = rowNeed(sf),
      minCol = 34,
      gap = gapNeed(sf);
    rowH = rowMin;
    let rows = 0;
    for (let h = 0; h < 2 * P; h++) rows = Math.max(rows, slots.slice(h * half, (h + 1) * half).filter(Boolean).length);
    const bot = P < 2 && extras.length ? extraRows(900) * 72 + 14 : 0,
      H0 = top + rows * rowH + 8 + bot,
      hMax = P < 2 ? 245 : 226; // 紙に入る高さ(mm)。CSS の max-height と同じ
    const need = (f) => Math.min(slots.reduce((m, id) => Math.max(m, nmW(id, f)), 0) + 12, 20 * f);
    const wide0 = (f) => Math.max((H0 * 194) / hMax, gap + 2 * (noW + need(f) + cols * minCol));
    // 紙の上でいちばん大きくなる字を選ぶ(大きすぎると横が入らず、全体が縮む)
    const fs = (kana ? [13, 12] : [16, 15, 14, 13, 12]).reduce((a, f) => (f * Math.min(194 / wide0(f), hMax / H0) > a.v + 0.01 ? { f, v: f * Math.min(194 / wide0(f), hMax / H0) } : a), { f: 13, v: 0 }).f,
      W = wide0(fs),
      nameW = need(fs),
      colW = Math.min(64, (W - gap - 2 * noW - 2 * nameW) / (2 * cols)),
      mid = W - 2 * (noW + nameW + cols * colW); // 名前が短いときは、あまった幅をまん中に回す
    // 横で大きさが決まったときは、あまった高さを行の間に回す(手で書きこみやすい)
    rowH = Math.max(rowMin, Math.min(44, ((W * hMax) / 194 - top - 8 - bot) / rows));
    const H = top + rows * rowH + 8 + bot;
    // 行の間や列にあまりがある表(ダブルスなど)は、点数の字を大きくする
    sf = [11, 10.5, 10, 9.5].find((px) => rowNeed(px) <= rowH && colNeed(px) <= colW && gapNeed(px) <= mid) || sf;
    const partPage = (p) => {
      const cx = W / 2,
        x0 = noW + nameW,
        y = {};
      let o = "",
        fg = "";
      [0, 1].forEach((h) => {
        const X = (x) => Math.round((h ? W - x : x) * 10) / 10,
          s0 = p * SIZE + h * half;
        let r = 0;
        for (let s = s0; s < s0 + half; s++) {
          const id = slots[s];
          if (!id) continue;
          const yy = (y["s" + s] = top + r++ * rowH + rowH / 2),
            m = em[id],
            kn = m.names ? (m.kanas || []).filter(Boolean).join("・") : m.kana;
          o += txt("bks-n", X(noW - 5), yy + 4, esc(no[s]), h ? "start" : "end");
          o += fitTxt("bt", X(noW), yy + 5, nmT(id), nmW(id, fs), nameW - 6, h ? "end" : "start", fs);
          if (kn) o += txt("bkana", X(noW), yy - 8, esc(kn), h ? "end" : "start");
        }
        for (let ri = 0; ri < cols; ri++) {
          const per = half >> (ri + 1);
          o += txt("bks-r", X(x0 + (ri + 1) * colW), 14, esc(rounds[ri][0].label.replace("準々決勝", "準々").replace("準決勝", "準決")));
          for (let j = 0; j < per; j++) {
            const n = rounds[ri][(2 * p + h) * per + j],
              cy = ri === 0 ? [y["s" + 2 * n.i], y["s" + (2 * n.i + 1)]] : [y[rounds[ri - 1][2 * n.i].mid], y[rounds[ri - 1][2 * n.i + 1].mid]],
              has = cy.filter((v) => v != null);
            if (!has.length) continue;
            const yy = (y[n.mid] = has.length === 2 ? (has[0] + has[1]) / 2 : has[0]);
            [0, 1].forEach((c2) => {
              if (cy[c2] == null) return;
              const co = ri === 0 ? slots[2 * n.i + c2] : rounds[ri - 1][2 * n.i + c2].out;
              o += line(`M${X(x0 + ri * colW)} ${cy[c2]}H${X(x0 + (ri + 1) * colW)}V${yy}`, hl(n, co));
            });
            if (n.real) fg += box(n, X(x0 + (ri + 1) * colW), yy) + score(n, X(x0 + (ri + 1) * colW), yy, false, h, ri === cols - 1);
          }
        }
      });
      // まん中: この紙の最後の試合
      const w = rounds[k - 1][p],
        ch = [rounds[k - 2][2 * p], rounds[k - 2][2 * p + 1]],
        ys = ch.map((q) => y[q.mid]).filter((v) => v != null),
        wy = ys.reduce((a, b) => a + b, 0) / ys.length,
        low = Math.max(...ys), // 左右の線の高さがちがうときは、点数は低いほうの線より下、次の紙への印は高いほうの線より上
        high = Math.min(...ys),
        out = high - Math.max(46, 23 + (Math.max(...ch.map((q) => texts(q, true).length)) - 1) * sf); // 次の紙への印の下の端(点数が4行でも重ならない高さ)
      ch.forEach((q, h) => {
        if (y[q.mid] != null) o += line(`M${h ? W - x0 - cols * colW : x0 + cols * colW} ${y[q.mid]}H${cx}V${wy}`, hl(w, q.out));
      });
      if (w.real) fg += box(w, cx, wy) + score(w, cx, low + 24, true);
      if (P < 2) {
        // 1枚で終わる表: 優勝。名前は、線の少ない上のほうに
        const ty = Math.max(70, Math.min(...[0, 1, 2, 3].map((i) => y[rounds[k - 3][4 * p + i].mid]).filter((v) => v != null)) - 52),
          ok = st.champion && st.champion !== "?";
        o += line(`M${cx} ${wy}V${ty + 12}`, !!ok) + txt("blabel", cx, ty - 20, "優勝");
        if (ok) o += fitTxt("bchamp", cx, ty, esc(nameOf(em[st.champion])), wide(nameOf(em[st.champion]), 15), mid + 1.4 * colW, "middle");
        o += txt("blabel", cx, low + (App.gameTexts(e, w.o, w.g).length ? 42 : 28), "決勝");
        if (extras.length) o += extraSVG(W, top + rows * rowH + 8);
      } else {
        const up = rounds[k][w.i >> 1];
        o += line(`M${cx} ${wy}V${out}`, !!up && hl(up, w.out));
        fg += `<g class="bks-out"><rect x="${esc(cx - 33)}" y="${esc(out - 52)}" width="66" height="52" rx="6"/>${txt("bks-big", cx, out - 28, AZ(p))}${txt("bks-to", cx, out - 9, `${esc(all)}枚目へ`)}</g>`;
      }
      return page(p, `${AZ(p)}の山 <small>${esc(range(p))}</small>`, `勝ち上がった${unit(e)}は、${all}枚目の「${AZ(p)}」に進みます`, W, H, o + fg);
    };

    /* 最後の1枚: 勝ち上がった人の表。左右から決勝へ */
    const topPage = () => {
      const half = P / 2,
        cols = Math.log2(P) - 1,
        nw = 200,
        cw = 74,
        gap = 190,
        rh = Math.max(64, Math.min(150, 480 / half)),
        w = 2 * (nw + cols * cw) + gap,
        cx = w / 2,
        tp = 64,
        X = (h, v) => (h ? w - v : v),
        y = {};
      let o = "",
        fg = "";
      sf = 11; // この紙は広いので大きく
      const nm = (id, lim) => (id && id !== "?" && em[id] ? `${esc(nameOf(em[id]))}${!lim && schoolOf(em[id]) ? `<tspan class="bs"> ${esc(schoolOf(em[id]))}</tspan>` : ""}` : "");
      for (let p = 0; p < P; p++) {
        const h = p < half ? 0 : 1,
          yy = tp + (p % half) * rh + rh / 2,
          n = rounds[k - 1][p],
          up = rounds[k][p >> 1],
          known = nm(n.out);
        y[n.mid] = yy;
        o += txt("bks-from", X(h, 0), yy - 8, `<tspan class="bks-az">${AZ(p)}</tspan> ${known ? `(${p + 1}枚目)` : `${p + 1}枚目の勝者`}`, h ? "end" : "start");
        // 名前は線の下。決まる前は、手で書けるように空けておく
        if (known) {
          const over = Math.max(1, (wide(nameOf(em[n.out]), 15) + (schoolOf(em[n.out]) ? 5 + wide(schoolOf(em[n.out]), 11.5) : 0)) / nw);
          o += `<text class="bt" x="${esc(X(h, 0))}" y="${esc(yy + 17)}" text-anchor="${h ? "end" : "start"}"${over > 1 ? ` textLength="${esc(nw)}" lengthAdjust="spacingAndGlyphs"` : ""}>${known}</text>`;
        }
        o += line(`M${X(h, 0)} ${yy}H${X(h, nw)}`, hl(up, n.out));
      }
      for (let ri = k; ri < K - 1; ri++) {
        const c2 = ri - k;
        rounds[ri].forEach((n) => {
          const h = n.i < rounds[ri].length / 2 ? 0 : 1,
            a = rounds[ri - 1][2 * n.i],
            b = rounds[ri - 1][2 * n.i + 1],
            yy = (y[n.mid] = (y[a.mid] + y[b.mid]) / 2),
            xa = X(h, nw + c2 * cw),
            xb = X(h, nw + (c2 + 1) * cw);
          [a, b].forEach((q) => (o += line(`M${xa} ${y[q.mid]}H${xb}V${yy}`, hl(n, q.out))));
          if (n.real) fg += box(n, xb, yy) + score(n, xb, yy, false, h);
        });
        [0, 1].forEach((h) => (o += txt("bks-r", X(h, nw + (c2 + 1) * cw), 46, esc(rounds[ri][0].label))));
      }
      const f = st.final,
        fc = [rounds[K - 2][0], rounds[K - 2][1]],
        fy = (y[fc[0].mid] + y[fc[1].mid]) / 2;
      fc.forEach((q, h) => (o += line(`M${X(h, nw + cols * cw)} ${y[q.mid]}H${cx}V${fy}`, hl(f, q.out))));
      o += txt("blabel", cx, fy - 66, "決勝") + line(`M${cx} ${fy}V${fy - 26}`, !!st.champion && st.champion !== "?");
      if (st.champion && st.champion !== "?") o += txt("bchamp", cx, fy - 40, `優勝 ${esc(nameOf(em[st.champion]))}`);
      else o += txt("bks-from", cx, fy - 40, "優勝", "middle");
      // 「途中棄権」などで決勝の点数が長いときは、右の準決勝の点数(線の下)より下に書く
      const rs = P > 2 ? texts(fc[1]) : [],
        longF = rs.length && App.gameTextW(App.gameTexts(e, f.o, f.g).join(" "), sf) / 2 > gap / 2 - 18 - textW(rs, sf);
      fg += box(f, cx, fy) + score(f, cx, fy + (longF ? 12 + sf * (rs.length + 1) : 26), true);
      const by = tp + half * rh + 24;
      if (extras.length) o += extraSVG(w, by);
      return page(P, P === 2 ? "決勝" : `${rounds[k][0].label}から決勝まで`, `A〜${AZ(P - 1)}は、1〜${P}枚目の山で勝ち上がった${unit(e)}です`, w, by + extraRows(w) * 72 + 20, o + fg);
    };
    return Array.from({ length: P }, (_, p) => partPage(p)).join("") + (P > 1 ? topPage() : "");
  }

  /* 1枚にまとめる印(e.bkOne)がなければ、大きい表は分ける。大会の結果一覧のPDFも同じ */
  const one = App.bracketPageHTML;
  App.bracketPageHTML = (e, t, blank) => (App.bkParts(e) && !e.bkOne ? splitPages(e, t, blank) : one(e, t, blank));
  /* 印刷ボタンの横: 何枚で刷るか(大きい表だけ) */
  App.bkPaperHTML = (e) => {
    const P = App.bkParts(e);
    if (P < 2) return ""; // 64まではどちらも1枚
    return `<div class="bk-paper"><span class="faint">印刷する紙</span><div class="seg" role="group" aria-label="印刷する紙の枚数">${[["", `${P + 1}枚に分ける(字が大きい)`], ["1", "A4 1枚(字が小さい)"]].map(([v, l]) => `<button class="${!!e.bkOne === !!v ? "on" : ""}" data-action="bk-paper" data-v="${v}" aria-pressed="${!!e.bkOne === !!v}">${l}</button>`).join("")}</div></div>`;
  };
  A["bk-paper"] = (b) => {
    const e = App.ev();
    if (!e) return;
    if (b.dataset.v) e.bkOne = true;
    else delete e.bkOne;
    App.commit();
    App.render();
  };
})();
