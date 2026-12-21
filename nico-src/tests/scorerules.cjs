// 点数の決まりは core.js の1か所(scoreCap・gameWarn・gameOver・gameDone・scoreProblem)。ほかのファイルで同じ決まりを書き直していないか、
// 決まりどうしが食いちがっていないかを確かめる
const fs = require("fs"), path = require("path");
const src = (n) => fs.readFileSync(path.join(__dirname, "../src", n), "utf8");
const Core = new Function(src("core.js") + ";return Core;")();
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
// 1) 上限点の式(21点なら30、15点なら21)を core.js のほかで書いていない
const files = fs.readdirSync(path.join(__dirname, "../src")).filter((n) => n.endsWith(".js") && n !== "core.js").concat(fs.readdirSync(path.join(__dirname, "../src/base")).map((n) => "base/" + n));
const dup = files.filter((n) => /===\s*21\s*\?\s*30/.test(src(n)));
ok(!dup.length, "上限点の式は core.js だけ " + dup.join(","));
// 2) どの設定でも: 終わったゲーム(gameDone)は、終わっている(gameOver)。入れてはいけない点数(scoreProblem)でもない
for (const points of [11, 15, 21]) for (const noDeuce of [false, true]) {
  const e = { points, noDeuce, games: 1 }, cap = Core.scoreCap(e);
  let bad = 0, done = 0;
  for (let x = 0; x <= cap; x++) for (let y = 0; y <= cap; y++) {
    const d = Core.gameDone(e, x, y), o = Core.gameOver(e, x, y), p = Core.scoreProblem(e, [[x, y]]);
    if (d) done++;
    if (d && (!o || p)) bad++;
    if (!p && o && !d && !Core.gameWarn(e, x, y)) bad++; // 入れてよくて終わっているのに、終わったと数えない
  }
  ok(!bad && done > 0, `${points}点${noDeuce ? "(延長なし)" : ""}: 決まりどうしが合う (終わったゲーム ${done} 通り)`);
}
// 3) 審判QR・選手の画面の点数チェックは Core.scoreProblem を使う
ok(/Core\.scoreProblem\(/.test(src("ref.js")) && /Core\.scoreProblem\(/.test(src("share.js")), "ref.js・share.js は Core.scoreProblem を使う");
ok(Core.scoreProblem({ points: 21, games: 3 }, [[31, 2]]).includes("30点より多くはなりません") && Core.scoreProblem({ points: 21, games: 3 }, [[null, null], [21, 3]]).includes("前のゲーム"), "言葉: 上限より多い・前のゲームが空き");
console.log(ng ? "NG " + ng : "全部OK"); process.exitCode = ng ? 1 : 0;
