const pw = require(process.env.PLAYWRIGHT); const pwk = require("/tmp/wk/node_modules/playwright");
exports.open = async (W = 1280, H = 900, fresh = false, opt = {}) => {
  const ctx = await (opt.webkit ? pwk.webkit : pw.chromium).launchPersistentContext("/tmp/wf/prof2-" + (opt.webkit ? "wk" : W), Object.assign({ viewport: { width: W, height: H } }, opt.webkit ? {} : { executablePath: process.env.CHROME, args: ["--no-sandbox"] }, opt.ctx || {}));
  const p = ctx.pages()[0] || (await ctx.newPage());
  p.errs = []; p.on("pageerror", (e) => p.errs.push(e.message)); p.on("dialog", (d) => { p.errs.push("DIALOG " + d.message()); d.accept(); });
  await p.addInitScript(() => { window.print = () => { window.__pr = (window.__pr || 0) + 1; }; try { sessionStorage.setItem("nico-splash", "1"); } catch (e) {} });
  await p.goto("file:///home/claude/study-apps/nico-src/tests/site/clear/plain.html"); await p.waitForFunction(() => window.App && App.events && Object.keys(App.events()).length > 0, null, { timeout: 5000 }).catch(() => {}); await p.waitForTimeout(400);
  if (fresh) { await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(600); }
  return { ctx, p };
};
exports.toTop = async (p) => { await p.evaluate(() => { const t = Object.values(App.events()).find((e) => e.tkShell); Object.assign(App.ui, { view: "taikai", taikaiId: t.taikai.id }); App.render(); }); await p.waitForTimeout(200); };
exports.goCat = async (p, cat, tab) => { await p.evaluate(([c, t]) => { const e = Object.values(App.events()).find((x) => x.cat === c); App.setCurrent(e.id); Object.assign(App.ui, { view: "event", tab: t || "players" }); App.render(); }, [cat, tab]); await p.waitForTimeout(250); };
