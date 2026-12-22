// 大会運営の印刷: 大会の結果一覧・学校ごとの参加者一覧・リーグの順位表
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const { execSync } = require("child_process");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const p = await (await br.newContext({ viewport: { width: 1280, height: 1000 } })).newPage(); await require("./_allsec.js")(p); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto("file://" + __dirname + "/site/clear/plain.html"); await p.waitForTimeout(400);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
  await p.click('[data-action="sample-taikai"]'); await p.waitForTimeout(400);
  await p.evaluate(() => { window.print = () => {}; });
  const grab = async (sel, file) => { await p.click(sel); await p.waitForTimeout(150); const t = await p.evaluate(() => document.getElementById("print-area").textContent); await p.emulateMedia({ media: "print" }); await p.pdf({ path: file, format: "A4", preferCSSPageSize: true }); await p.emulateMedia({ media: "screen" }); await p.evaluate(() => { document.body.classList.remove("has-print"); App.printOverride = null; }); return t; };
  const r = await grab('[data-action="tk-print-results"]', "/tmp/tkr.pdf");
  ok(/大会の結果一覧/.test(r) && /男子シングルス/.test(r) && /女子ダブルス/.test(r) && /男子団体/.test(r) && /Aリーグ 1位/.test(r), "大会の結果一覧: 全部の実施種目(トーナメントは優勝〜、リーグは各リーグ1〜3位)");
  const bk = await p.evaluate(() => { const t = document.createElement("div"); t.innerHTML = document.getElementById("print-area").innerHTML; const v = t.querySelector(".tkb-page .bracket-svg"); return { n: t.querySelectorAll(".tkb-page .bracket-svg").length, land: !!t.querySelector(".tkb-l"), box: v ? v.querySelectorAll(".bnode").length : 0, act: t.querySelectorAll(".tkb-page [data-action]").length }; });
  ok(bk.n === 2 && bk.land && bk.box === 32 && !bk.act, "トーナメント表のPDFは画面と同じ形・横向き(男子シングルス32試合と男子団体) " + JSON.stringify(bk));
  const size = execSync("pdfinfo -f 2 -l 2 /tmp/tkr.pdf").toString().match(/size:\s+([\d.]+) x ([\d.]+)/);
  ok(+size[1] > +size[2], "2枚目のトーナメント表は横向きの紙");
  const s = await grab('[data-action="tk-print-schools"]', "/tmp/tks.pdf");
  ok(/学校ごとの参加者一覧/.test(s) && /桜ヶ丘/.test(s) && /合計/.test(s), "学校ごとの参加者一覧: 学校ごと・実施種目ごとの数と合計");
  const nm = await p.evaluate(() => { const e = Object.values(App.events()).find((x) => !x.tkShell && x.type === "doubles"); return e.players[0].name; });
  ok(s.includes(nm) && /ペア/.test(s), `学校ごとの参加者一覧: 選手の名前と、ダブルスのペアの相手も出る(${nm})`);
  const tot = await p.evaluate(() => { const ev = Object.values(App.events()).filter((x) => !x.tkShell); const keys = new Set(); ev.forEach((e) => e.players.forEach((q) => keys.add(q.name.replace(/\s+/g, "") + "|" + q.school))); return keys.size; });
  ok(new RegExp("合計.*" + tot).test(s.replace(/\s+/g, "")), `選手の数の合計 = 実人数(${tot})`);
  await p.click(".tk-row:nth-child(2) .tk-open"); await p.click('[data-action="tab"][data-tab="overview"]'); await p.waitForTimeout(150);
  const l = await grab('[data-action="tk-print-league"]', "/tmp/tkl.pdf");
  ok(/順位表/.test(l) && /Aリーグ/.test(l) && /Bリーグ/.test(l) && /得失ゲーム/.test(l), "リーグの順位表をPDFに(各リーグの順位・勝敗・得失)");
  for (const f of ["/tmp/tkr.pdf", "/tmp/tks.pdf", "/tmp/tkl.pdf"]) { const n = +execSync(`pdfinfo ${f}`).toString().match(/Pages:\s+(\d+)/)[1]; ok(n >= 1 && n <= (f === "/tmp/tks.pdf" ? 6 : f === "/tmp/tkr.pdf" ? 4 : 2), `${f} は ${n}枚`); }
  ok(!errs.length, "エラーなし " + errs.join(" / "));
  await br.close(); console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0);
})();
