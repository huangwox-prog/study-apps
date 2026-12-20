// 全部のボタンを押して回るテスト。
//  ・押したら画面のエラー(pageerror)が出ないか
//  ・押しても何も起きないボタン(画面・保存・トースト・確認ダイアログ・印刷のどれも変わらない)がないか
// 使い方: node crawl.cjs [幅=1280] [しぼる見本: demo,practice64,league,tournament,home]
// 1つ押すたびに、押す前の状態に戻してから次を押す(同じ画面の同じ種類のボタンは1つだけ押す)
// BROWSER=webkit で Safari(iPhone・iPad)と同じエンジン。TOUCH=1 で指で触る端末として動かす
const WK = process.env.BROWSER === "webkit";
const PW = require(WK ? process.env.WK_PLAYWRIGHT || "/tmp/wk/node_modules/playwright" : process.env.PLAYWRIGHT || "playwright");
const chromium = WK ? PW.webkit : PW.chromium;
const W = Number(process.argv[2] || 1280);
const ONLY = (process.argv[3] || "").split(",").filter(Boolean);
// CLOUD=1 のときは、ログインした状態(偽のサーバー)で押して回る
const CLOUD = !!process.env.CLOUD;
const http = require("http"), fs = require("fs"), path = require("path");
const srv = CLOUD ? http.createServer((q, r) => { const f = path.join(__dirname, "site", q.url.split("?")[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": f.endsWith(".js") ? "text/javascript" : "text/html" }); r.end(d); }); }).listen(8795) : null;
const U = CLOUD ? "http://localhost:8795/clear/cloud.html" : "file://" + __dirname + "/site/clear/plain.html";
// 押しても見た目が変わらなくてよい(または押せない)もの
const SKIP = new Set([
  "noop", "swap-no-bg", "pplayer-close-bg", "ppair-close-bg", "share-close-bg", // 背景(中身を押したときは何もしないのが正しい)
]);
const problems = [];
let clicks = 0;
(async () => {
  const br = WK ? await chromium.launch() : await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const ctx = await br.newContext({ viewport: { width: W, height: 900 }, hasTouch: W < 900 || !!process.env.TOUCH, ...(WK ? { userAgent: "Mozilla/5.0 (iPad; CPU OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1" } : {}), acceptDownloads: true });
  const P = await ctx.newPage();
  let errs = [], dialogs = 0, downloads = 0;
  P.on("pageerror", (e) => errs.push(e.message));
  P.on("dialog", (d) => { dialogs++; d.dismiss().catch(() => {}); });
  P.on("download", () => downloads++);
  await P.addInitScript(() => { window.print = () => { window.__printed = (window.__printed || 0) + 1; }; });

  const snap = () => P.evaluate((CL) => ({ ls: JSON.stringify(Object.entries(localStorage).filter(([k]) => CL || !k.startsWith("__"))), ui: JSON.stringify(App.ui), cur: App.ev() ? App.ev().id : null }), CLOUD);
  const restore = async (s) => {
    await P.evaluate((s) => { localStorage.clear(); JSON.parse(s.ls).forEach(([k, v]) => localStorage.setItem(k, v)); }, s);
    await P.goto(U); await P.waitForTimeout(250);
    await P.evaluate((s) => {
      const u0 = JSON.parse(s.ui);
      if (u0.view === "roster") { App.ui.view = "roster"; }
      if (s.cur) App.A["open-event"]({ dataset: { id: s.cur } });
      const u = JSON.parse(s.ui); ["view", "tab", "pView", "detailMode", "addMode", "taikaiId", "tkSecOf", "tkPlanOpen", "tkRecOpen", "tkBulkOpen"].forEach((k) => { if (u[k] !== undefined) App.ui[k] = u[k]; });
      App.render();
    }, s);
    await P.waitForTimeout(150);
  };
  const look = () => P.evaluate(() => {
    const t = document.getElementById("toast");
    return { html: document.body.innerHTML.length + ":" + document.body.innerHTML.replace(/\d+分前|いま/g, ""), ls: JSON.stringify(Object.entries(localStorage)), toast: t ? t.textContent + t.className : "", printed: window.__printed || 0, scroll: scrollY, focus: document.activeElement && (document.activeElement.id || document.activeElement.tagName) };
  });


  // 見えているボタンの一覧(同じ種類は1つ)
  const listButtons = () => P.evaluate(() => {
    const seen = new Set(), out = [];
    // 窓(モーダル)が開いているときは、いちばん上の窓の中だけ(後ろは押せないのが正しい)
    const bgs = [...document.querySelectorAll(".modal-bg")].filter((x) => x.getBoundingClientRect().width);
    const root = bgs.length ? bgs[bgs.length - 1] : document;
    root.querySelectorAll("[data-action]").forEach((b) => {
      const a = b.dataset.action, r = b.getBoundingClientRect();
      if (!r.width || !r.height || b.disabled || getComputedStyle(b).visibility === "hidden") return;
      // 閉じている折りたたみ(details)の中は見えないので押さない
      if (b.closest("details:not([open])") && !b.closest("summary")) return;
      const k = a + "|" + (b.dataset.k || b.dataset.v || b.dataset.view || b.dataset.mode || b.dataset.type || "") + "|" + (b.dataset.d || "");
      if (seen.has(k)) return; seen.add(k);
      // 同じ種類のボタンが行ごとにたくさんある(試合開始・コピーなど)ときは、最初の2つだけ押す
      const na = (seen[a] = (seen[a] || 0) + 1); if (na > 2) return;
      // いま選ばれているもの(押しても変わらないのが正しい)
      const sel = /(^|\s)(on|is-active|cur|active|is-on|selected)(\s|$)/.test(b.className) || b.getAttribute("aria-pressed") === "true" || b.getAttribute("aria-selected") === "true" || b.getAttribute("aria-current") || !!b.closest(".sorted") || (a === "home" && !document.querySelector(".nav.is-event") && App.ui.view !== "roster");
      out.push({ a, sel, sig: k, key: (b.dataset.k || "") + "|" + (b.dataset.d || ""), label: (b.innerText || b.getAttribute("aria-label") || b.title || "").trim().slice(0, 30) });
    });
    return out;
  });
  const clickIt = async (it) => {
    const found = await P.evaluate((it) => {
      document.querySelectorAll("[data-crawl-now]").forEach((x) => x.removeAttribute("data-crawl-now"));
      const c = [...document.querySelectorAll(`[data-action="${it.a}"]`)].reverse().find((b) => { const r = b.getBoundingClientRect(); return !b.disabled && r.width && r.height && it.key === (b.dataset.k || "") + "|" + (b.dataset.d || "") && (b.innerText || b.getAttribute("aria-label") || b.title || "").trim().slice(0, 30) === it.label; });
      if (!c) return false; c.setAttribute("data-crawl-now", "1"); c.scrollIntoView({ block: "center" }); return true;
    }, it);
    if (!found) return "notfound";
    const el = await P.$('[data-crawl-now="1"]');
    if (W < 900) await el.tap({ timeout: 8000 }); else await el.click({ timeout: 8000 });
    await P.waitForTimeout(350);
    return "ok";
  };
  async function crawlLevel(base, where, prefix, depth, only) {
    const replay = async () => {
      for (let tr = 0; tr < 2; tr++) {
        await restore(base);
        let good = true;
        for (const s of prefix) {
          let r;
          try { r = await clickIt(s); } catch (x) { r = "err"; }
          if (r !== "ok") { good = false; break; }
        }
        if (good) return true;
      }
      return false;
    };
    if (!(await replay())) return;
    const list = await listButtons();
    const have = new Set(list.map((x) => x.sig));
    for (const it of list) {
      if (SKIP.has(it.a) || it.a === "tab" || it.a === "go-home") continue;
      if (prefix.some((x) => x.sig === it.sig)) continue;
      if (only && !only.has(it.sig)) continue;
      if (!(await replay())) return;
      errs = []; dialogs = 0; downloads = 0;
      const before = await look();
      let r;
      try { r = await clickIt(it); } catch (x) {
        if (/not attached/.test(x.message)) { try { await P.waitForTimeout(500); r = await clickIt(it); } catch (y) { x = y; } }
        if (r) { /* 2回目は押せた */ } else problems.push({ where, a: it.a, label: it.label, kind: "押せない", msg: x.message.split("\n")[0] });
        if (!r) continue;
      }
      if (r === "notfound") continue;
      clicks++;
      if (!P.url().startsWith(U)) { await P.goto(U); continue; } // ほかのページへ(リンク)は動いたとみなす
      const after = await look();
      if (errs.length) problems.push({ where, a: it.a, label: it.label, kind: "エラー", msg: errs.join(" / ").slice(0, 200) });
      const strip = (h) => h.replace(/ data-crawl-now="1"/g, "");
      const any = strip(before.html) !== strip(after.html) || before.ls !== after.ls || before.toast !== after.toast || before.printed !== after.printed || dialogs || downloads || before.focus !== after.focus;
      if (!any && it.sel) continue;
      if (!any) { problems.push({ where, a: it.a, label: it.label, kind: "反応なし" }); continue; }
      // 押して新しいボタンが出てきた(窓・メニューが開いた)ら、その中も1段だけ押して回る
      if (depth < 1) {
        const now = await listButtons();
        const fresh = now.filter((x) => !have.has(x.sig));
        if (fresh.length) await crawlLevel(base, `${where} > ${it.label || it.a}`, [...prefix, it], depth + 1, new Set(fresh.map((x) => x.sig)));
      }
    }
  }
  // 見本を開く
  const scenarios = {
    home: async () => {},
    roster: async () => P.evaluate(() => { App.ui.view = "roster"; App.render(); }),
    demo: async () => P.evaluate(() => App.A.sample({ dataset: { type: "demo" } })),
    practice64: async () => P.evaluate(() => App.A.sample({ dataset: { type: "practice64" } })),
    league: async () => P.evaluate(() => App.A.sample({ dataset: { type: "league" } })),
    tournament: async () => P.evaluate(() => {
      const s = App.makeSample("league"); s.mode = "tournament"; s.name = "見本:トーナメント"; s.groups = []; s.matches = [];
      App.A.sample({ dataset: { type: "league" } }); const e = App.ev(); Object.assign(e, { mode: "tournament", name: "見本:トーナメント", matches: [], groups: [] }); App.commit(); App.ui.tab = "players"; App.render();
    }),
  };
  // 大会運営(見本の大会)と、その実施種目
  const tk = (cat, sec) => async () => P.evaluate(([cat, sec]) => {
    App.A["sample-taikai"]();
    if (sec) { const t = Object.values(App.events()).find((x) => x.tkShell); App.ui.tkSecOf = { [t.taikai.id]: sec }; ["tkPlanOpen", "tkRecOpen", "tkBulkOpen"].forEach((k) => (App.ui[k] = true)); App.render(); }
    if (cat) { const e = Object.values(App.events()).find((x) => x.cat === cat && !x.tkShell); App.A["open-event"]({ dataset: { id: e.id } }); }
  }, [cat, sec]);
  Object.assign(scenarios, { taikai: tk(null), tkS: tk("男子シングルス"), tkD: tk("女子ダブルス"), tkT: tk("男子団体") });
  // 左のメニューの欄ごと(広い画面では、選んだ欄しか出ないため)
  if (W >= 800) ["run", "reception", "plan", "bulk", "entry", "share", "print", "settings"].forEach((k) => (scenarios["tk_" + k] = tk(null, k)));
  for (const [name, open] of Object.entries(scenarios)) {
    if (ONLY.length && !ONLY.includes(name)) continue;
    await P.goto(U); await P.evaluate(() => localStorage.clear()); await P.goto(U); await P.waitForTimeout(300);
    if (CLOUD) {
      await P.waitForSelector("#auth-form");
      await P.fill("input[name=email]", "t@example.com"); await P.fill("input[name=password]", "password1"); await P.click("button[type=submit]");
      await P.waitForSelector(".make-grid"); await P.waitForTimeout(500);
    }
    await P.evaluate(() => { try { localStorage.setItem("nico-welcome-off", "1"); } catch (x) {} });
    await open(); await P.waitForTimeout(300);
    const tabs = name === "home" || name === "roster" || name === "taikai" || name.startsWith("tk_") ? [null] : await P.evaluate(() => [...document.querySelectorAll('[data-action="tab"]')].map((b) => b.dataset.tab));
    for (const tab of tabs) {
      if (process.env.TAB && tab && tab !== process.env.TAB) continue;
      if (tab) { await P.evaluate((t) => { App.ui.tab = t; App.render(); }, tab); await P.waitForTimeout(200); }
      const views = name !== "home" && tab === "pstats" ? ["singles", "doubles", "sheet"] : [null];
      for (const view of views) {
        if (view) { await P.evaluate((v) => { App.ui.pView = v; App.render(); }, view); await P.waitForTimeout(150); }
        const base = await snap();
        const where = `${name}${tab ? "/" + tab : ""}${view ? "/" + view : ""}`;
        await crawlLevel(base, where, [], 0);
      }
    }
  }
  await br.close();
  if (srv) srv.close();
  console.log(`幅 ${W}: ${clicks}個のボタンを押して、見つかったもの ${problems.length}件`);
  problems.forEach((p) => console.log(`NG  [${p.kind}] ${p.where}  ${p.a}「${p.label}」${p.msg ? "  " + p.msg : ""}`));
  process.exit(problems.length ? 1 : 0);
})();
