// CSS を変えたときの見比べ用。
// 見本(ホーム・名簿・練習試合・リーグ・トーナメント)の各タブを開き、見えているボタンを1つずつ押して、
// そのたびに全部の要素の見た目(計算済みスタイルと位置・大きさ)を記録する。前と後で1つでも違えば知らせる。
// 使い方:
//   OUT=before.json URL=file:///.../plain.html [THEME=dark] node cssdiff.cjs [幅=1280] [見本をしぼる: demo,league]
//   node cssdiff.cjs compare before.json after.json
// ※ Chrome の DOMSnapshot を使う(要素が多くても1画面1秒ほど)。:hover や :focus の見た目は対象外
const fs = require("fs");
if (process.argv[2] === "compare") {
  const A = JSON.parse(fs.readFileSync(process.argv[3])), B = JSON.parse(fs.readFileSync(process.argv[4]));
  const mb = new Map(B.states.map((x) => [x.key, x]));
  const da = A.dict, db = B.dict;
  let same = 0, diff = 0, miss = 0;
  for (const a of A.states) {
    const b = mb.get(a.key);
    if (!b) { miss++; console.log("ない画面:", a.key); continue; }
    if (a.sty.length !== b.sty.length) { diff++; console.log("要素の数が違う:", a.key, a.sty.length, "→", b.sty.length); continue; }
    const bad = [];
    for (let i = 0; i < a.sty.length; i++) if (da[a.sty[i]] !== db[b.sty[i]] || da[a.box[i]] !== db[b.box[i]]) bad.push(i);
    if (bad.length) {
      diff++;
      console.log("見た目が違う:", a.key, bad.length + "個", bad.slice(0, 4).map((i) => da[a.tag[i]]).join("  "));
      if (process.env.DETAIL) bad.slice(0, 3).forEach((i) => {
        const pa = da[a.sty[i]].split("\u0001"), pb = db[b.sty[i]].split("\u0001");
        const ch = pa.map((v, k) => (v !== pb[k] ? `${A.props[k]}: ${v} → ${pb[k]}` : "")).filter(Boolean);
        if (da[a.box[i]] !== db[b.box[i]]) ch.push(`位置: ${da[a.box[i]]} → ${db[b.box[i]]}`);
        console.log("     ", da[a.tag[i]], "|", ch.join(" | ").slice(0, 500));
      });
    } else same++;
  }
  console.log(`同じ ${same} / 違う ${diff} / ない ${miss} (全 ${A.states.length} 画面)`);
  process.exit(diff || miss ? 1 : 0);
}
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const W = Number(process.argv[2] || 1280);
const ONLY = (process.argv[3] || "").split(",").filter(Boolean);
const U = process.env.URL;
const THEME = process.env.THEME || "";
const STATES = []; const DICT = new Map(), DLIST = []; const id = (v) => { let k = DICT.get(v); if (k === undefined) { k = DLIST.length; DICT.set(v, k); DLIST.push(v); } return k; };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const ctx = await br.newContext({ viewport: { width: W, height: 900 }, hasTouch: W < 900, reducedMotion: "reduce" });
  const P = await ctx.newPage();
  P.on("dialog", (d) => d.dismiss().catch(() => {}));
  await P.addInitScript((t) => {
    window.print = () => {};
    try { sessionStorage.setItem("nico-splash", "1"); localStorage.setItem("nico-welcome-off", "1"); if (t) localStorage.setItem("arca-league-theme", t); } catch (x) {}
    // 時刻で変わる表示をそろえる
    const fixed = new Date("2026-12-18T10:00:00+09:00").getTime(), D = Date;
    window.Date = class extends D { constructor(...a) { super(...(a.length ? a : [fixed])); } static now() { return fixed; } };
    let seed = 1; Math.random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  }, THEME);
  const cdp = await ctx.newCDPSession(P);
  let PROPS = null;
  const capture = async (key) => {
    await P.evaluate(() => document.getAnimations().forEach((a) => { try { a.finish(); } catch (x) { a.cancel(); } }));
    if (!PROPS) PROPS = (await P.evaluate(() => [...getComputedStyle(document.body)])).filter((x) => !x.startsWith("--"));
    const s = await cdp.send("DOMSnapshot.captureSnapshot", { computedStyles: PROPS, includeDOMRects: true });
    const d = s.documents[0], S = s.strings, N = d.nodes, L = d.layout;
    const pseudo = new Map();
    if (N.pseudoType) N.pseudoType.index.forEach((ni, k) => pseudo.set(ni, S[N.pseudoType.value[k]]));
    const sty = [], box = [], tag = [];
    for (let i = 0; i < L.nodeIndex.length; i++) {
      const ni = L.nodeIndex[i], nm = S[N.nodeName[ni]];
      if (nm === "#text" || nm === "#document") continue;
      sty.push(id(L.styles[i].map((x) => S[x]).join("\u0001")));
      box.push(id((L.bounds[i] || []).map((n) => Math.round(n)).join(",")));
      const a = N.attributes[ni] || [];
      let eid = "", cl = "";
      for (let k = 0; k < a.length; k += 2) { if (S[a[k]] === "id") eid = S[a[k + 1]]; if (S[a[k]] === "class") cl = S[a[k + 1]]; }
      tag.push(id((pseudo.get(ni) ? "::" + pseudo.get(ni) + " of " : "") + nm.toLowerCase() + (eid ? "#" + eid : "") + (cl ? "." + cl.trim().split(/\s+/).join(".") : "")));
    }
    STATES.push({ key, sty, box, tag });
  };
  const listButtons = () => P.evaluate(() => {
    const seen = new Set(), out = [];
    const bgs = [...document.querySelectorAll(".modal-bg")].filter((x) => x.getBoundingClientRect().width);
    const root = bgs.length ? bgs[bgs.length - 1] : document;
    root.querySelectorAll("[data-action]").forEach((b) => {
      const a = b.dataset.action, r = b.getBoundingClientRect();
      if (!r.width || !r.height || b.disabled || getComputedStyle(b).visibility === "hidden") return;
      if (b.tagName === "A" && b.getAttribute("href") && !b.getAttribute("href").startsWith("#")) return;
      const k = a + "|" + (b.dataset.k || b.dataset.v || b.dataset.view || b.dataset.mode || b.dataset.type || "") + "|" + (b.dataset.d || "");
      if (seen.has(k)) return;
      seen.add(k);
      out.push({ a, sig: k, key: (b.dataset.k || "") + "|" + (b.dataset.d || "") });
    });
    return out;
  });
  const SKIP = new Set(["tab", "go-home", "logout", "delete-account", "noop", "theme", "go-login"]); // テーマ切り替え・ログイン画面へは、元に戻しきれず後ろの画面がずれるので押さない
  const scenarios = {
    home: async () => {},
    roster: async () => P.evaluate(() => { App.ui.view = "roster"; App.render(); }),
    demo: async () => P.evaluate(() => App.A.sample({ dataset: { type: "demo" } })),
    practice64: async () => P.evaluate(() => App.A.sample({ dataset: { type: "practice64" } })),
    league: async () => P.evaluate(() => App.A.sample({ dataset: { type: "league" } })),
    tournament: async () => P.evaluate(() => {
      App.A.sample({ dataset: { type: "league" } });
      const e = App.ev(); Object.assign(e, { mode: "tournament", name: "見本:トーナメント", matches: [], groups: [] }); App.commit(); App.ui.tab = "players"; App.render();
    }),
  };
  for (const [name, open] of Object.entries(scenarios)) {
    if (ONLY.length && !ONLY.includes(name)) continue;
    await P.goto(U);
    await P.evaluate((t) => { localStorage.clear(); localStorage.setItem("nico-welcome-off", "1"); if (t) localStorage.setItem("arca-league-theme", t); }, THEME);
    await P.goto(U);
    await P.waitForTimeout(300);
    await open();
    await P.waitForTimeout(300);
    const tabs = name === "home" || name === "roster" ? [null] : await P.evaluate(() => [...document.querySelectorAll('[data-action="tab"]')].map((b) => b.dataset.tab));
    for (const tab of tabs) {
      if (tab) { await P.evaluate((t) => { App.ui.tab = t; App.render(); }, tab); await P.waitForTimeout(150); }
      const views = tab === "pstats" ? ["singles", "doubles", "sheet"] : [null];
      for (const view of views) {
        if (view) { await P.evaluate((v) => { App.ui.pView = v; App.render(); }, view); await P.waitForTimeout(120); }
        const where = `${name}${tab ? "/" + tab : ""}${view ? "/" + view : ""}`;
        // 押す前の状態(データと画面の設定)を覚えて、押したあと戻す(読み込み直しはしない)
        const saved = await P.evaluate(() => ({ ls: JSON.stringify(Object.entries(localStorage)), ui: JSON.stringify(App.ui), y: scrollY }));
        const back = () => P.evaluate((s) => {
          localStorage.clear(); JSON.parse(s.ls).forEach(([k, v]) => localStorage.setItem(k, v));
          if (App.Store && App.Store.loadAll) { try { App.Store.loadAll(); } catch (x) {} }
          const u = JSON.parse(s.ui); Object.keys(App.ui).forEach((k) => delete App.ui[k]); Object.assign(App.ui, u);
          document.querySelectorAll(".modal-bg,.bmenu-bg,.bmenu").forEach((x) => { if (!x.closest("#app")) x.remove(); });
          App.render(); scrollTo(0, s.y);
        }, saved);
        await P.evaluate(() => scrollTo(0, 0));
        await capture(where + " (base)");
        const list = await listButtons();
        for (const it of list) {
          if (SKIP.has(it.a)) continue;
          const ok = await P.evaluate((it) => {
            document.querySelectorAll("[data-css-now]").forEach((x) => x.removeAttribute("data-css-now"));
            const c = [...document.querySelectorAll(`[data-action="${it.a}"]`)].reverse().find((b) => { const r = b.getBoundingClientRect(); return !b.disabled && r.width && r.height && it.key === (b.dataset.k || "") + "|" + (b.dataset.d || ""); });
            if (!c) return false; c.setAttribute("data-css-now", "1"); c.scrollIntoView({ block: "center" }); return true;
          }, it);
          if (!ok) continue;
          try { await P.click('[data-css-now="1"]', { timeout: 3000 }); } catch (x) { await back(); continue; }
          await P.waitForTimeout(250);
          if (!P.url().startsWith(U.split("?")[0])) { await P.goto(U); await open(); continue; }
          await P.evaluate(() => document.querySelectorAll("[data-css-now]").forEach((x) => x.removeAttribute("data-css-now")));
          await capture(`${where} > ${it.sig}`);
          await back();
          await P.waitForTimeout(80);
        }
      }
    }
  }
  await br.close();
  fs.writeFileSync(process.env.OUT || "cssdiff.json", JSON.stringify({ W, props: PROPS, dict: DLIST, states: STATES }));
  console.log(`幅 ${W}${THEME ? " " + THEME : ""}: ${STATES.length} 画面を記録`);
})();
