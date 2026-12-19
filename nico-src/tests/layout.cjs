// 全部の画面を 1280・820(iPad)・390(iPhone) × ライト・ダーク で開いて、はみ出し・重なり・文字の切れを探す
// BROWSER=webkit で Safari と同じエンジン
const WK = process.env.BROWSER === "webkit";
const PW = require(WK ? "/tmp/wk/node_modules/playwright" : process.env.PLAYWRIGHT || "playwright");
const W_LIST = (process.argv[2] || "1280,820,390").split(",").map(Number);
const SHOT = process.env.SHOT;
const U = "file://" + __dirname + "/site/clear/plain.html";
(async () => {
  const br = WK ? await PW.webkit.launch() : await PW.chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const found = new Map();
  let screens = 0;
  for (const W of W_LIST) {
    const ctx = await br.newContext({ viewport: { width: W, height: 900 }, hasTouch: W < 900, ...(WK && W < 1000 ? { userAgent: "Mozilla/5.0 (iPad; CPU OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1" } : {}) });
    const P = await ctx.newPage();
    const errs = [];
    P.on("pageerror", (e) => errs.push(e.message));
    await P.addInitScript(() => { window.print = () => {}; try { sessionStorage.setItem("nico-splash", "1"); localStorage.setItem("nico-welcome-off", "1"); } catch (e) {} });
    await P.goto(U); await P.evaluate(() => localStorage.clear()); await P.goto(U); await P.waitForTimeout(300);
    // 見本を全部つくる
    const ids = await P.evaluate(() => {
      const out = {};
      App.A.sample({ dataset: { type: "demo" } }); out.demo = App.ev().id;
      App.A.sample({ dataset: { type: "practice64" } }); out.p64 = App.ev().id;
      App.A.sample({ dataset: { type: "league" } }); out.league = App.ev().id;
      App.A["sample-taikai"](); out.tk = App.ui.taikaiId;
      Object.values(App.events()).forEach((e) => { if (e.taikai && !e.tkShell) out["tk_" + e.cat] = e.id; });
      return out;
    });
    const screensList = [["home", () => { App.ui.view = "home"; App.render(); }], ["roster", () => { App.ui.view = "roster"; App.render(); }], ["taikai", (ids) => { App.ui.view = "taikai"; App.ui.taikaiId = ids.tk; App.ui.tkPlanOpen = true; App.render(); }]];
    for (const [k, id] of Object.entries(ids)) {
      if (k === "tk") continue;
      const tabs = await P.evaluate((id) => { App.A["open-event"]({ dataset: { id } }); return [...document.querySelectorAll('[data-action="tab"]')].map((b) => b.dataset.tab); }, id);
      tabs.forEach((t) => screensList.push([`${k}/${t}`, (ids, a) => { App.A["open-event"]({ dataset: { id: a.id } }); App.ui.tab = a.t; App.render(); }, { id, t }]));
    }
    for (const theme of ["light", "dark"]) {
      for (const [name, fn, arg] of screensList) {
        await P.evaluate(([th, src, ids, arg]) => { document.documentElement.dataset.theme = th; (0, eval)("(" + src + ")")(ids, arg); scrollTo(0, 0); }, [theme, fn.toString(), ids, arg || null]);
        await P.waitForTimeout(120);
        screens++;
        const r = await P.evaluate(() => {
          const vw = document.documentElement.clientWidth, out = [];
          const desc = (el) => { const c = (el.className && typeof el.className === "string" ? "." + el.className.trim().split(/\s+/).slice(0, 2).join(".") : ""); const a = el.dataset && el.dataset.action ? `[${el.dataset.action}]` : ""; return el.tagName.toLowerCase() + c + a + " 「" + (el.innerText || el.value || "").trim().replace(/\s+/g, " ").slice(0, 18) + "」"; };
          const scrollerAbove = (el) => { for (let p = el.parentElement; p; p = p.parentElement) { const s = getComputedStyle(p); if (/(auto|scroll|hidden|clip)/.test(s.overflowX) && p !== document.body && p !== document.documentElement) return true; } return false; };
          if (document.documentElement.scrollWidth > vw + 1) out.push(["ページが横にはみ出す", `scrollWidth ${document.documentElement.scrollWidth} > ${vw}`]);
          const all = [...document.querySelectorAll("#app *")].filter((el) => { const r = el.getBoundingClientRect(); return r.width && r.height && getComputedStyle(el).visibility !== "hidden" && !el.closest("#print-area") && !(el.closest("details:not([open])") && !el.closest("summary")); });
          all.forEach((el) => { const r = el.getBoundingClientRect(); if (r.right > vw + 2 && !scrollerAbove(el) && getComputedStyle(el).position !== "fixed") out.push(["画面の外にはみ出す", desc(el) + ` right=${Math.round(r.right)}`]); });
          // 押せるもの同士の重なり
          const hits = all.filter((el) => el.matches("button, a, select, input, textarea, [data-action]") && !el.closest(".modal-bg") === !document.querySelector(".modal-bg"));
          for (let i = 0; i < hits.length; i++) for (let j = i + 1; j < hits.length; j++) {
            const a = hits[i], b = hits[j];
            if (a.contains(b) || b.contains(a)) continue;
            const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
            const ox = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left), oy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
            if (ox > 3 && oy > 3 && getComputedStyle(a).position !== "fixed" && getComputedStyle(b).position !== "fixed") out.push(["ボタンが重なる", desc(a) + " × " + desc(b)]);
          }
          // 文字が切れている(はみ出しを隠している)
          all.forEach((el) => { const s = getComputedStyle(el); if (el.children.length === 0 && (el.innerText || "").trim() && el.scrollWidth > el.clientWidth + 2 && /(hidden|clip)/.test(s.overflowX) && s.textOverflow !== "ellipsis") out.push(["文字が切れる", desc(el)]); });
          // 文字の重なり(葉の文字同士)
          const leaves = all.filter((el) => el.children.length === 0 && (el.innerText || "").trim() && getComputedStyle(el).position !== "fixed" && getComputedStyle(el).position !== "absolute").slice(0, 900);
          for (let i = 0; i < leaves.length; i++) for (let j = i + 1; j < Math.min(leaves.length, i + 40); j++) {
            const a = leaves[i], b = leaves[j];
            if (a.contains(b) || b.contains(a) || a.closest("svg") || b.closest("svg")) continue;
            const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
            const ox = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left), oy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
            if (ox > 4 && oy > 4) out.push(["文字が重なる", desc(a) + " × " + desc(b)]);
          }
          return out;
        });
        r.forEach(([kind, msg]) => { const k = kind + "|" + name.replace(/\/.*/, "") + "|" + msg.replace(/right=\d+|\d+ > \d+/, ""); if (!found.has(k)) found.set(k, { kind, where: `${name} ${W} ${theme}`, msg, n: 0 }); found.get(k).n++; });
        if (SHOT && W === 390 && theme === "light") await P.screenshot({ path: `/tmp/lay-${name.replace(/[\/ ]/g, "_")}.png`, fullPage: true });
      }
    }
    if (errs.length) found.set("err" + W, { kind: "エラー", where: String(W), msg: [...new Set(errs)].join(" / ").slice(0, 300), n: errs.length });
    await ctx.close();
  }
  await br.close();
  console.log(`${screens}画面を見て、${found.size}件`);
  [...found.values()].sort((a, b) => a.kind.localeCompare(b.kind)).forEach((f) => console.log(`NG  [${f.kind}] ${f.where}  ${f.msg}  (${f.n}回)`));
})();
