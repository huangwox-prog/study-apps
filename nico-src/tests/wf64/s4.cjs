const { open, shot } = require("./lib.cjs");
(async () => {
  const { ctx, p } = await open();
  const goKid = async (i) => { await p.evaluate(() => { const t = Object.values(App.events()).find((e) => e.tkShell); Object.assign(App.ui, { view: "taikai", taikaiId: t.taikai.id }); App.render(); }); await p.click(`.tk-row .tk-open >> nth=${i}`); await p.waitForTimeout(250); };
  // 男子S: シード8人(リストの上から=ランク順)
  await goKid(0);
  await p.click('[data-action="tab"][data-tab="bracket"]'); await p.waitForTimeout(200);
  await p.click("details.seedbox:not(.drawpri) summary"); await p.waitForTimeout(200);
  for (let i = 0; i < 8; i++) { await p.selectOption(`details.seedbox:not(.drawpri) select >> nth=${i}`, String(i + 1)); await p.waitForTimeout(80); }
  await p.click('[data-action="build"]'); await p.waitForTimeout(400);
  const an = await p.evaluate(() => {
    const e = App.ev(), st = Core.bracketState(e), em = Core.entryMap(e);
    const r1 = Core.bracketMatches(st).filter((n) => n.r === 0);
    const sameSch = r1.filter((n) => n.a && n.b && em[n.a] && em[n.b] && em[n.a].school === em[n.b].school).length;
    const slots = e.bracket.slots; const N = slots.length;
    const seedPos = Object.entries(e.seeds).map(([id, s]) => [s, slots.indexOf(id)]).sort((a, b) => a[0] - b[0]);
    // ダブルスのペアの相手が同じ半分か
    const D = Object.values(App.events()).find((x) => x.cat === "男子ダブルス");
    const pm = Core.playerMap(D); let sameHalf = 0, tot = 0;
    const half = (name) => { const id = e.players.find((x) => x.name === name)?.id; const i = slots.indexOf(id); return i < 0 ? null : i < N / 2 ? 0 : 1; };
    (D.pairs || []).forEach((q) => { const a = pm[q.a]?.name, b = pm[q.b]?.name; const ha = half(a), hb = half(b); if (ha != null && hb != null) { tot++; if (ha === hb) sameHalf++; } });
    // 同じ学校が同じ4分の1に何人
    const quarter = {}; slots.forEach((id, i) => { const p = em[id]; if (!p) return; const k = p.school + "|" + Math.floor(i / (N / 4)); quarter[k] = (quarter[k] || 0) + 1; });
    return { N, r1: r1.length, sameSch, seedPos, pairSameHalf: `${sameHalf}/${tot}`, maxSchoolInQuarter: Math.max(...Object.values(quarter)) };
  });
  console.log("男子S", JSON.stringify(an));
  await p.screenshot({ path: "/tmp/wf/s4-ms.png", fullPage: false });
  // 女子S → リーグ戦
  await goKid(1);
  await p.click('[data-action="tk-mode"][data-v="league"]'); await p.waitForTimeout(250);
  await p.click('[data-action="tab"]:last-of-type').catch(() => {}); await p.waitForTimeout(200);
  console.log("女子S tabs", await p.$$eval('[data-action="tab"]', (a) => a.map((x) => x.dataset.tab).join(",")));
  await p.click('[data-action="tab"][data-tab="leagues"]').catch(() => {}); await p.waitForTimeout(200);
  console.log("女子S league actions", await p.$$eval("main [data-action], main [data-change]", (a) => [...new Set(a.map((x) => (x.dataset.action || x.dataset.change) + ":" + (x.textContent || x.value || "").trim().slice(0, 16)))].filter((x) => !/open-event|open-taikai|home|tab:|tk-mode/.test(x)).join(" | ")));
  await p.screenshot({ path: "/tmp/wf/s4-ws.png", fullPage: true });
  console.log("errs", p.errs); await ctx.close();
})();
