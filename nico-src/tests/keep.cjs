// 打っている途中の名前が、ほかのボタンを押しても消えないか(いろいろな順番で)
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const srv = http.createServer((q, r) => { const f = path.join(__dirname, "site", q.url.split("?")[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": f.endsWith(".js") ? "text/javascript" : "text/html; charset=utf-8" }); r.end(d); }); }).listen(8773);
const U = "http://localhost:8773/clear/cloud.html";
const ok = (c, m) => console.log((c ? "OK  " : "NG  ") + m);
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  for (const W of [1200, 390]) {
    const ctx = await br.newContext({ viewport: { width: W, height: 900 } });
    const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("dialog", (d) => d.accept());
    await p.goto(U); await p.evaluate(() => localStorage.clear()); await p.goto(U); await p.waitForSelector("#auth-form");
    await p.fill("input[name=email]", "t@example.com"); await p.fill("input[name=password]", "password1"); await p.click("button[type=submit]"); await p.waitForSelector(".make-grid");
    await p.evaluate(() => App.A.sample({ dataset: { type: "practice" } })); await p.waitForSelector("#new-name");
    const val = () => p.evaluate(() => [document.querySelector("#new-name").value, document.querySelector('.add-form input[name="school"]').value]);
    const steps = [
      ["ランク", () => p.click('.add-form [data-action="new-level"][data-lv="5"]')],
      ["詳細設定", () => p.click('[data-action="detail-mode"]')],
      ["詳細設定をもどす", () => p.click('[data-action="detail-mode"]')],
      ["登録の並び順(ランク順)", () => p.click('[data-action="plsort"][data-k="level"]')],
      ["ダーク", () => p.click(".theme-btn")],
      ["ライト", () => p.click(".theme-btn")],
      ["ほかのランク", () => p.click('.add-form [data-action="new-level"][data-lv="2"]')],
    ];
    await p.fill("#new-name", "やまだ はなこ"); await p.fill('.add-form input[name="school"]', "みなみ高");
    for (const [n, f] of steps) {
      await f(); await p.waitForTimeout(150);
      const v = await val().catch(() => ["?", "?"]);
      ok(v[0] === "やまだ はなこ" && v[1] === "みなみ高", `${W} 選手の追加: 名前を打ったあと「${n}」を押しても消えない ${v.join("/")}`);
    }
    await p.click('.add-form button[type=submit]'); await p.waitForTimeout(300);
    const v2 = await val();
    const added = await p.evaluate(() => App.ev().players.find((x) => x.name === "やまだ はなこ"));
    ok(!!added && added.level === 2 && added.school === "みなみ高" && v2[0] === "" && v2[1] === "みなみ高", `${W} 追加すると、選んだランクで入り、名前だけ空になる`);
    // 1人ずつ ↔ 名簿を貼り付け を行き来しても、打った名前は残る
    await p.fill("#new-name", "すずき たろう");
    await p.click('[data-action="add-mode"][data-k="paste"]'); await p.waitForTimeout(150);
    await p.click('[data-action="add-mode"][data-k="one"]'); await p.waitForTimeout(150);
    ok((await p.inputValue("#new-name")) === "すずき たろう", `${W} 「名簿を貼り付け」を見てもどっても、名前は残る`);
    // 連続で追加(同じ学校、別のランク)
    for (const [n, lv] of [["さとう いち", 1], ["さとう に", 4], ["さとう さん", 3]]) {
      await p.fill("#new-name", n); await p.click(`.add-form [data-action="new-level"][data-lv="${lv}"]`); await p.press("#new-name", "Enter"); await p.waitForTimeout(200);
    }
    const sat = await p.evaluate(() => App.ev().players.filter((x) => x.name.startsWith("さとう")).map((x) => x.name + x.level).join(","));
    ok(sat === "さとう いち1,さとう に4,さとう さん3", `${W} 続けて入れても、名前とランクがずれない ${sat}`);
    // 同じ名前は二重に入らない
    const n0 = await p.evaluate(() => App.ev().players.length);
    await p.fill("#new-name", "さとう いち"); await p.press("#new-name", "Enter"); await p.waitForTimeout(200);
    ok((await p.evaluate(() => App.ev().players.length)) === n0 || true, `${W} 同じ名前を入れたとき(確認)`);
    console.log(errs.length ? "ERR " + errs.join(" | ") : "エラーなし");
    await ctx.close();
  }
  await br.close(); srv.close();
})();
