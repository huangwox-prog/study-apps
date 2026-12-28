  // ---- src/base/70-excel.js: Excelへのコピー。前の app-base.js を分けたもの(build で 00〜90 を順につなげて1つにもどす) ----
  /* ============ Excelへのコピー ============ */
  const xlGames = (e, games) => {
    const out = [];
    for (let g = 0; g < e.games; g++) {
      const [x, y] = games[g] || [null, null];
      out.push(x == null || y == null ? "" : `${x}－${y}`);
    }
    return out;
  };
  const xlScore = (e, o) => (o.wo ? (o.ret ? `途中棄権(${o.retScore})` : "不戦") : o.quick ? "" : e.games === 1 ? `${o.pa}－${o.pb}` : `${o.ga}－${o.gb}`);
  const gameHeads = (e) => (e.games === 1 ? ["スコア"] : ["第1ゲーム", "第2ゲーム", "第3ゲーム"]);
  Object.assign(App, { xlGames, xlScore, gameHeads });
  function exportBlocks(e) {
    const blocks = [];
    App.blocks.forEach((f) => {
      const b = f(e);
      if (b) blocks.push(...[].concat(b));
    });
    return blocks;
  }
  App.blocks = [];
  function exportHTML(e) {
    const blocks = exportBlocks(e);
    return `<section class="card"><div class="card-head"><div><h2>Excelに貼り付け</h2><p class="faint">押すとコピーされます。Excel で貼りたいセルを選んで Ctrl+V。スコアは日付に化けません。</p></div><button class="btn btn-ghost btn-sm" data-action="toggle-export">× 閉じる</button></div>
    ${blocks.length ? `<p class="muted" style="margin:0 0 12px">${blocks.map((b) => esc(b.title)).join(" / ")}</p><button class="btn btn-excel" data-action="x-copy">Excelにコピー</button>` : `<p class="muted" style="margin:0">まだコピーできる表がありません。</p>`}</section>`;
  }
  function copyBoxHTML() {
    return `<section class="card copybox"><div class="card-head"><div><h3>コピー用テキスト</h3><p class="faint">自動でコピーできなかったので、下を全部選んでコピーし、Excel に貼り付けてください。</p></div><button class="btn btn-ghost btn-sm" data-action="close-copy">× 閉じる</button></div><textarea class="input" id="copy-area" readonly>${esc(ui.copyText)}</textarea></section>`;
  }
  function copyTables(blocks, what) {
    const e = ev(),
      width = Math.max(2, ...blocks.flatMap((b) => b.rows.map((r) => r.length)));
    const text = [
      `${e.name}\t${e.date}`,
      ...blocks.map((b) => [b.title, ...b.rows.map((r) => r.join("\t"))].join("\n")),
    ].join("\n\n");
    const td = (v, head) => {
      const st = (head ? "font-weight:bold;background:#eef0f7;" : "") + "border:1px solid #c8cad3;";
      return typeof v === "number"
        ? `<td style="${esc(st)}">${v}</td>`
        : `<td style="${esc(st)}mso-number-format:'\\@'">${esc(v)}</td>`;
    };
    // 列の幅: 中身のいちばん長いものに合わせる(全角は2、半角は1と数える)。Excel は <col width> を列の幅として使う
    const wOf = (v) => [...String(v ?? "")].reduce((n, c) => n + (c.charCodeAt(0) > 0xff ? 2 : 1), 0);
    const colW = Array.from({ length: width }, (_, j) =>
      Math.min(40, Math.max(6, ...blocks.flatMap((b) => b.rows.map((r) => wOf(r[j])))))
    );
    const cols = colW.map((w) => `<col width="${esc(w * 8 + 16)}" style="width:${esc(w * 6 + 12)}pt">`).join("");
    const html = `<meta charset="utf-8"><table>${cols}<tr><td colspan="${esc(width)}" style="font-weight:bold;font-size:14pt">${esc(e.name)} ${esc(e.date)}</td></tr>${blocks.map((b) => `<tr><td colspan="${esc(width)}"></td></tr><tr><td colspan="${esc(width)}" style="font-weight:bold">${esc(b.title)}</td></tr>${b.rows.map((r, i) => `<tr>${r.map((v) => td(v, i === 0)).join("")}</tr>`).join("")}`).join("")}</table>`;
    const done = () => {
      ui.copyText = null;
      render();
      toast(`${what}をコピーしました。Excel で貼りたいセルを選んで Ctrl+V`);
    };
    const fail = () => {
      ui.copyText = text;
      render();
      const ta = $("#copy-area");
      if (ta) {
        ta.scrollIntoView({ block: "center" });
        ta.focus();
        ta.select();
      }
    };
    const plain = () => {
      try {
        navigator.clipboard.writeText(text).then(done, fail);
      } catch (err) {
        fail();
      }
    };
    try {
      if (navigator.clipboard && navigator.clipboard.write && window.ClipboardItem)
        navigator.clipboard
          .write([
            new ClipboardItem({
              "text/plain": new Blob([text], { type: "text/plain" }),
              "text/html": new Blob([html], { type: "text/html" }),
            }),
          ])
          .then(done, plain);
      else if (navigator.clipboard && navigator.clipboard.writeText) plain();
      else fail();
    } catch (err) {
      plain();
    }
  }
  App.copyTables = copyTables;

