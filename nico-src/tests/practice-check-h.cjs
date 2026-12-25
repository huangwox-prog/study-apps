// 練習試合チェック用の土台
const PW = require(process.env.PLAYWRIGHT || "playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const SITE = process.env.SITE || path.join(__dirname, "site");
function serve(port) {
  return http.createServer((q, r) => { const f = path.join(SITE, q.url.split("?")[0].split("#")[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": f.endsWith(".js") ? "text/javascript" : "text/html; charset=utf-8" }); r.end(d); }); }).listen(port);
}
let ng = 0, okn = 0; const notes = [];
const ok = (c, m) => { if (!c) ng++; else okn++; console.log((c ? "OK  " : "NG  ") + m); return c; };
const note = (m) => { notes.push(m); console.log("MEMO " + m); };
async function browser() { return PW.chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] }); }
async function page(br, W = 1280, opt = {}) {
  const ctx = await br.newContext({ viewport: { width: W, height: 900 }, hasTouch: W < 900, ...opt });
  const P = await ctx.newPage(); P.errs = []; P.dialogs = [];
  P.on("pageerror", (e) => P.errs.push(e.message));
  P.dlg = "accept"; P.on("dialog", (d) => { P.dialogs.push(d.message()); (P.dlg === "accept" ? d.accept() : d.dismiss()).catch(() => {}); });
  return P;
}
/* ---- 自前の答え(アプリの Core を使わずに計算) ---- */
function capOf(e) { return e.noDeuce ? e.points : e.points === 21 ? 30 : e.points === 15 ? 21 : 15; }
function over(e, x, y) { if (x == null || y == null || x === y) return false; const hi = Math.max(x, y); return hi >= capOf(e) || (hi >= e.points && hi - Math.min(x, y) >= 2); }
function outc(e, m) {
  const need = e.games === 1 ? 1 : 2, g = (m.g || []).slice(0, e.games);
  const any = g.some((x) => x && (x[0] != null || x[1] != null));
  let ga = 0, gb = 0;
  for (const x of g) { if (!x || !over(e, x[0], x[1])) break; if (x[0] > x[1]) ga++; else gb++; if (ga >= need || gb >= need) break; }
  let w = ga >= need ? "a" : gb >= need ? "b" : null;
  if (!w && m.win) { w = m.win; if (w === "a") ga = need; else gb = need; }
  return { w, ga, gb, any };
}
function oracle(e) {
  const P = {}, pm = {}; e.players.forEach((p) => { pm[p.id] = p; P[p.id] = { name: p.name, games: 0, fin: 0, w: 0, l: 0, s: { w: 0, l: 0 }, d: { w: 0, l: 0 }, mates: new Set() }; });
  const pairs = {}; const matches = [];
  e.practice.rounds.forEach((r, ri) => r.matches.forEach((m, mi) => {
    const o = outc(e, m), A = m.a.filter(Boolean), B = m.b.filter(Boolean);
    matches.push({ ri, mi, m, o, A, B });
    const dbl = A.length === 2 && B.length === 2, full = A.length === m.a.length && B.length === m.b.length && A.length && B.length;
    [["a", A], ["b", B]].forEach(([s, ids]) => {
      ids.forEach((id) => { const x = P[id]; if (!x) return; x.games++; if (o.w && full) { x.fin++; x[o.w === s ? "w" : "l"]++; const k = dbl ? "d" : "s"; x[k][o.w === s ? "w" : "l"]++; if (dbl) x.mates.add(ids.find((y) => y !== id)); } });
      if (ids.length === 2) { const key = ids.slice().sort().join("+"); const y = pairs[key] || (pairs[key] = { ids, games: 0, w: 0, l: 0 }); y.games++; if (o.w && full) y[o.w === s ? "w" : "l"]++; }
    });
  }));
  return { P, pairs, matches, pm };
}
const rate = (w, l) => (w + l ? Math.round((w / (w + l)) * 100) : null);
/* 画面の表を読む: [{name, cells:[...]}] */
async function readTable(P, sel = "#pstats-body table") {
  return P.$$eval(sel + " tbody tr", (rows) => rows.filter((r) => !r.classList.contains("rk-group")).map((r) => ({ name: (r.querySelector(".c-name b, .c-name button, .c-name") || {}).innerText || "", cells: [...r.querySelectorAll("td")].map((t) => t.innerText.replace(/\s+/g, " ").trim()) })));
}
const ev = (P) => P.evaluate(() => JSON.parse(JSON.stringify(App.ev())));
async function newPractice(P, U, name = "テスト練習") {
  await P.goto(U); await P.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await P.goto(U);
  await P.waitForSelector(".make-grid", { timeout: 15000 });
  await P.click('[data-action="pick-mode"][data-mode="practice"]'); await P.fill("input[name=name]", name); await P.click('form[data-form="create"] button[type=submit]'); await P.waitForTimeout(300);
}
async function tab(P, t) { await P.click(`[data-action="tab"][data-tab="${t}"]`); await P.waitForTimeout(250); }
/* 点数を画面から入れる */
async function score(P, mid, games) {
  const open = await P.$(`#ps-${mid}-0-0`);
  if (!open) { await P.evaluate((id) => document.getElementById("pm-" + id).scrollIntoView({ block: "center" }), mid); await P.click(`#pm-${mid} .pm-mid`); await P.waitForTimeout(150); }
  for (let g = 0; g < games.length; g++) for (let s = 0; s < 2; s++) {
    const v = games[g][s]; if (v === undefined) continue;
    const sel = `#ps-${mid}-${g}-${s}`; await P.waitForSelector(sel, { timeout: 3000 });
    await P.fill(sel, v === null ? "" : String(v)); await P.dispatchEvent(sel, "input");
  }
  await P.click("h1, .nav, header", { force: true }).catch(() => {}); await P.waitForTimeout(200);
}
function done() { console.log(ng ? `NG ${ng} (OK ${okn})` : `ALL OK (${okn})`); if (notes.length) console.log("MEMOS:\n" + notes.join("\n")); }
module.exports = { serve, ok, note, browser, page, oracle, outc, over, rate, readTable, ev, newPractice, tab, score, done, get ng() { return ng; } };
