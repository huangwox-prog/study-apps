const { chromium } = require(process.env.PLAYWRIGHT);
exports.open = async (W = 1280, H = 900, fresh = false) => {
  const ctx = await chromium.launchPersistentContext("/tmp/wf/profile-" + W, { executablePath: process.env.CHROME, args: ["--no-sandbox"], viewport: { width: W, height: H }, acceptDownloads: true });
  const p = ctx.pages()[0] || (await ctx.newPage());
  p.errs = []; p.on("pageerror", (e) => p.errs.push(e.message)); p.on("dialog", (d) => { p.errs.push("DIALOG " + d.message()); d.accept(); });
  await p.addInitScript(() => { window.print = () => { window.__pr = (window.__pr || 0) + 1; }; });
  await p.goto("file:///home/claude/study-apps/nico-src/tests/site/clear/plain.html"); await p.waitForTimeout(500);
  if (fresh) { await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500); }
  return { ctx, p };
};
exports.shot = async (p, name, sel) => { if (sel) { const el = await p.$(sel); if (el) return el.screenshot({ path: `/tmp/wf/${name}.png` }); } return p.screenshot({ path: `/tmp/wf/${name}.png`, fullPage: false }); };
