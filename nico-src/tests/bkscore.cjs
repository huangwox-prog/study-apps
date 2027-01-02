// トーナメント表の点数の字が、番号の枠・線・名前・ほかの点数に重ならない(画面と紙。3ゲーム・延長・途中棄権・打ち切り・長い名前・人数がきりのよい数でない表)
const { ok, finish, launch, newPage, openFresh } = require("./lib/browser.cjs");
// ページの中で動く: 表の中の字・枠・線の場所を測って、点数に重なるものを返す
const measure = () => {
window.overlaps = (svg) => {
  const out = [], lines = [], ob = [];
  const ln = (t) => { const r = [], k = t.getNumberOfChars(), fs = parseFloat(getComputedStyle(t).fontSize); let c = null; const s = t.textContent;
    for (let i = 0; i < k; i++) { let b; try { b = t.getExtentOfChar(i); } catch (x) { continue; } const p = t.getStartPositionOfChar(i), cjk = s.charCodeAt(i) > 255; const box = { x0: b.x, x1: b.x + b.width, y0: p.y - fs * (cjk ? 0.84 : 0.72), y1: p.y + fs * (cjk ? 0.08 : 0.01) };
      if (!c || Math.abs(p.y - c.by) > 1) { c = Object.assign({ by: p.y, s: "" }, box); r.push(c); } else { c.x0 = Math.min(c.x0, box.x0); c.x1 = Math.max(c.x1, box.x1); c.y0 = Math.min(c.y0, box.y0); c.y1 = Math.max(c.y1, box.y1); } c.s += s[i]; }
    return r; };
  svg.querySelectorAll("text").forEach((t) => { const sc = t.classList.contains("bsc"); if (t.closest(".bnode")) return; ln(t).forEach((l) => { if (!l.s.trim()) return; (sc ? lines : ob).push(Object.assign(l, { k: sc ? "点数" : "字", t })); }); });
  svg.querySelectorAll(".bnode").forEach((g) => { const r = g.querySelector("rect.bbg"), x = +r.getAttribute("x"), y = +r.getAttribute("y"); ob.push({ x0: x - 0.8, y0: y - 0.8, x1: x + +r.getAttribute("width") + 0.8, y1: y + +r.getAttribute("height") + 0.8, k: "番号", s: g.textContent }); });
  svg.querySelectorAll(".bks-out rect").forEach((r) => { const x = +r.getAttribute("x"), y = +r.getAttribute("y"); ob.push({ x0: x - 0.8, y0: y - 0.8, x1: x + +r.getAttribute("width") + 0.8, y1: y + +r.getAttribute("height") + 0.8, k: "次の紙への印", s: "" }); });
  svg.querySelectorAll("path.bl").forEach((p) => { const w = p.classList.contains("hl") ? 1.5 : 0.6, a = p.getAttribute("d").match(/[MHVhv]|-?[\d.]+/g); let x = 0, y = 0, i = 0; while (i < a.length) { const c = a[i++]; let nx = x, ny = y; if (c === "M") { x = +a[i++]; y = +a[i++]; continue; } if (c === "H") nx = +a[i++]; if (c === "V") ny = +a[i++]; ob.push({ x0: Math.min(x, nx) - w, x1: Math.max(x, nx) + w, y0: Math.min(y, ny) - w, y1: Math.max(y, ny) + w, k: "線", s: "" }); x = nx; y = ny; } });
  const hit = (a, b) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0.2 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 0.2;
  lines.forEach((l, i) => { ob.forEach((b) => hit(l, b) && out.push(l.s + " と " + b.k + b.s)); lines.forEach((b, j) => j > i && b.t !== l.t && hit(l, b) && out.push(l.s + " と 点数" + b.s)); });
  return { n: lines.length, out };
};
  window.makeEv = (n, v, s) => {
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647), dbl = v === "組", nm = (i) => (v === "長い" || dbl ? "長谷川原 虎之助" : "選手 太郎") + i, sc = (i) => (v === "長い" ? "架空学園高等学校附属中学校" : "学校") + (i % 6);
    const e = Core.blankEvent({ id: "x" + n + v + s, mode: "tournament", type: dbl ? "doubles" : "singles", name: "架空の大会", cat: "種目", games: 3, points: s % 2 ? 15 : 21, tThird: true, tFifth: n > 8 });
    for (let i = 0; i < (dbl ? 2 * n : n); i++) e.players.push({ id: "p" + i, name: nm(i), kana: "", school: sc(dbl ? i >> 1 : i), level: 3 });
    if (dbl) for (let i = 0; i < n; i++) e.pairs.push({ id: "q" + i, a: "p" + 2 * i, b: "p" + (2 * i + 1), level: 3 });
    App.makeBracket(e);
    const g = (w) => { const P = e.points, hi = rnd() < 0.5 ? P : P + 3, lo = hi > P ? hi - 2 : 10; return w ? [lo, hi] : [hi, lo]; };
    for (let k = 0; k < 400; k++) {
      const m = Core.bracketMatches(Core.bracketState(e)).find((x) => !(x.o && x.o.winner) && x.a && x.a !== "?" && x.b && x.b !== "?"); if (!m) break;
      const w = rnd() < 0.5, q = rnd(), odd = v === "棄権" && q < 0.4;
      [g(w), g(!w), odd ? [5, 7] : g(w)].forEach((x, i) => { Core.setBScore(e, m, i, 0, x[0]); Core.setBScore(e, m, i, 1, x[1]); });
      if (odd) (q < 0.25 ? Core.setBWo : Core.setBCut)(e, m, w ? m.a : m.b);
    }
    return Core.migrate(e);
  };
};
(async () => {
  const br = await launch(), { p, errs } = await newPage(br, 1400, 1000);
  await openFresh(p); await p.evaluate(measure);
  for (const where of ["画面", "紙"]) for (const v of ["3ゲーム", "棄権", "長い", "組"]) {
    const r = await p.evaluate(({ where, v }) => {
      let n = 0; const out = [], box = document.getElementById("print-area"); box.style.display = "block"; document.body.classList.toggle("has-print", where === "紙");
      for (const N of [3, 5, 6, 8, 11, 16, 21, 32, 33, 45, 64, 100, 200]) for (const s of [3, 8]) {
        const e = makeEv(N, v, s); box.innerHTML = where === "紙" ? App.bracketPageHTML(e, { name: "架空の大会", date: "", venue: "" }) : App.bracketViewSVG(e);
        box.querySelectorAll(".bracket-svg").forEach((g) => { const q = overlaps(g); n += q.n; q.out.forEach((x) => out.push(N + "人 " + x)); });
      }
      box.innerHTML = ""; document.body.classList.remove("has-print"); return { n, out };
    }, { where, v });
    ok(r.n > 2000 && !r.out.length, `${where}・${v}: 点数${r.n}行のうち重なり${r.out.length} ` + r.out.slice(0, 3).join(" | "));
  }
  ok(!errs.length, "エラーなし " + errs.join(" / "));
  await finish();
})();
