// 貼り付けのランクの読み取りを確かめる
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const dir = path.join(__dirname, "site");
const srv = http.createServer((q, r) => { const f = path.join(dir, q.url.split("?")[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": f.endsWith(".js") ? "text/javascript" : "text/html; charset=utf-8" }); r.end(d); }); }).listen(8789);
const cases = [
  ["タブ・3,4,5 の順", "山田\t東高\t3\n佐藤\t西高\t4\n鈴木\t南高\t5", [3,4,5]],
  ["カンマ・3,4,5", "山田,東高,3\n佐藤,西高,4\n鈴木,南高,5", [3,4,5]],
  ["カンマ・1,2,3", "山田,東高,1\n佐藤,西高,2\n鈴木,南高,3", [1,2,3]],
  ["全角数字", "山田,東高,３\n佐藤,西高,４\n鈴木,南高,５", [3,4,5]],
  ["通し番号+ランク", "1\t山田\t東高\t4\n2\t佐藤\t西高\t2\n3\t鈴木\t南高\t5\n4\t田中\t北高\t1", [4,2,5,1]],
  ["見出しつき", "No\t名前\t学校\tランク\n1\t山田\t東高\t3\n2\t佐藤\t西高\t4\n3\t鈴木\t南高\t5", [3,4,5]],
  ["スペース区切り", "山田 太郎 東高 4\n佐藤 花子 西高 3\n鈴木 一郎 南高 5", [4,3,5]],
  ["全角スペース", "山田太郎　東高　４\n佐藤花子　西高　３", [4,3]],
  ["読点", "山田、東高、4\n佐藤、西高、5", [4,5]],
];
(async () => { const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const p = await (await br.newContext({ viewport: { width: 390, height: 844 } })).newPage(); p.on("dialog", d => d.accept());
  await p.goto("http://localhost:8789/clear/plain.html"); await p.waitForSelector(".home-title");
  for (const [label, text, want] of cases) {
    await p.click('[data-action="home"]').catch(()=>{}); await p.click('[data-action="pick-mode"][data-mode="practice"]'); await p.fill('form[data-form="create"] input[name=name]', label); await p.click(`form[data-form="create"] button[type=submit]`); await p.waitForSelector(`[data-action="add-mode"]`);
    await p.click('[data-action="add-mode"][data-k="paste"]'); await p.fill("#paste-box", text); await p.waitForTimeout(300);
    await p.click('[data-action="imp-go"]'); await p.waitForTimeout(300);
    const got = await p.evaluate(() => App.ev().players.map((x) => x.level));
    const names = await p.evaluate(() => App.ev().players.map((x) => x.name + "/" + x.school).join(" "));
    console.log((JSON.stringify(got) === JSON.stringify(want) ? "OK  " : "NG  ") + label + " → " + JSON.stringify(got) + " " + names);
  }
  // 名前検索:日本語の変換中は画面を作り直さない(変換が切れない)。確定したら絞り込む
  await p.click('[data-action="home"]'); await p.evaluate(() => App.A.sample({ dataset: { type: "practice" } })); await p.waitForSelector('[data-action="tab"]');
  await p.evaluate(() => { App.ui.tab = "rounds"; App.render(); });
  for (const a of ["all-single", "first-round"]) { const b = await p.$(`[data-action="${a}"]:not([disabled])`); if (b) { await b.click().catch(() => {}); await p.waitForTimeout(500); } }
  await p.click("#q"); const cdp = await p.context().newCDPSession(p);
  await p.evaluate(() => { window.__r = 0; const r = App.render; App.render = (...a) => { window.__r++; return r(...a); }; });
  await cdp.send("Input.imeSetComposition", { text: "た", selectionStart: 1, selectionEnd: 1 });
  await cdp.send("Input.imeSetComposition", { text: "たか", selectionStart: 2, selectionEnd: 2 });
  await p.waitForTimeout(200);
  const during = await p.evaluate(() => window.__r);
  await cdp.send("Input.insertText", { text: "高" }); await p.waitForTimeout(300);
  const st = await p.evaluate(() => ({ q: App.ui.q, v: document.querySelector("#q").value, f: document.activeElement && document.activeElement.id }));
  console.log((during === 0 && st.q === "高" && st.v === "高" && st.f === "q" ? "OK  " : "NG  ") + "名前検索: 変換中は作り直さず、確定で絞り込む " + JSON.stringify({ during, ...st }));
  // 64人:「全員シングルスに」→「同じ学校でペアを自動作成」→ 1回転目(前はシングルスの印が残って作れなかった)
  await p.click('[data-action="home"]'); await p.click('[data-action="sample"][data-type="practice64"]'); await p.waitForSelector('[data-action="tab"]');
  await p.evaluate(() => { App.ui.tab = "rounds"; App.render(); });
  for (const a of ["all-single", "auto-pairs", "first-round"]) { await p.click(`[data-action="${a}"]`); await p.waitForTimeout(400); }
  const rd = await p.evaluate(() => { const r = App.ev().practice.rounds[0]; return r ? r.matches.filter((m) => m.a.length === 2).length : 0; });
  console.log((rd >= 15 ? "OK  " : "NG  ") + "64人: シングルスにしたあと自動でペアを組んでも、ダブルスの試合を作れる " + rd);
  await br.close(); srv.close(); })();
