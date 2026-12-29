// 使い方: JSDOM=…/node_modules/jsdom node tests/share-day3.cjs ../nico/index.html
// 12/27 の朝を再現: 開催日の欄が1週間前、1・2日目は終わり、3日目は会場2つ(1つ目は0回転、2つ目に1回転・まだ始まっていない)、
// 今日 先生がコート番号などを入れた(updatedAt=今)。選手の画面はどの日・どの会場で開くか。架空のデータ。
const jsd = require(process.env.JSDOM), fs = require("fs");
const html = fs.readFileSync(process.argv[2], "utf8");
const errs = [], vc = new jsd.VirtualConsole();
vc.on("jsdomError", (e) => { const s = String((e && e.message) || e); if (!/parse CSS|Not implemented/.test(s)) errs.push(s.slice(0, 300)); });
const dom = new jsd.JSDOM(html, { runScripts: "dangerously", pretendToBeVisual: true, url: "http://localhost/clear/plain.html", virtualConsole: vc,
  beforeParse(w) { w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }); w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {}; w.print = () => {}; w.confirm = () => true; w.CSS = { escape: (s) => String(s), supports: () => true }; } });
const w = dom.window, D = w.document;
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
const q = (s) => D.querySelector(s), qa = (s) => [...D.querySelectorAll(s)];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const heads = () => qa("#app h2").map((h) => h.textContent.trim()).filter((t) => /回転/.test(t));
const day0 = new Date(Date.now() - 8 * 86400000), iso = (d) => d.toISOString().slice(0, 10);
const P = Array.from({ length: 16 }, (_, i) => ({ id: "p" + i, name: "選手" + i, school: ["東高", "西高", "南高", "北高"][i % 4] }));
const mk = (id, a, b, g) => ({ id, a, b, g, ct: "" });
const done = [[15, 9], [15, 7]];
function data(over) {
  return Object.assign({ name: "テスト合同練習", date: iso(day0), games: 3, points: 15, players: P, updatedAt: Date.now(),
    rounds: [
      { id: "r1", day: 1, kind: "single", matches: [mk("m1", ["p0"], ["p1"], done), mk("m2", ["p2"], ["p3"], done)], rest: [] },
      { id: "r2", day: 2, kind: "single", matches: [mk("m3", ["p0"], ["p2"], done), mk("m4", ["p1"], ["p3"], done)], rest: [] },
      { id: "r3", day: 3, vn: "vB", kind: "single", matches: [mk("m5", ["p4"], ["p5"], []), mk("m6", ["p6"], ["p7"], [])], rest: [] },
    ],
    venues: [{ id: "vA", day: 3, name: "第1会場" }, { id: "vB", day: 3, name: "第2会場" }] }, over || {});
}
setTimeout(async () => {
  try {
    let d = data();
    w.Cloud = w.Cloud || {}; w.Cloud.client = { rpc: async () => ({ data: d, error: null }) };
    w.Share.open("12345678"); await sleep(400);
    const on = q(".sh-tabs .day-tab.on"), vn = q(".sh-tabs .vn-tab.on");
    console.log("開いた日:", on && on.dataset.d, " 会場:", vn && vn.textContent, " 見出し:", heads().join(" | ") || "(回転なし)");
    ok(on && on.dataset.d === "3", "今日先生が触った朝でも、3日目で開く");
    ok(vn && /第2会場/.test(vn.textContent), "回転のある会場(第2会場)で開く");
    // 先生がまだ何も触っていない朝
    d = data({ updatedAt: Date.now() - 86400000 }); w.Share.open("12345678"); await sleep(400);
    ok((q(".sh-tabs .day-tab.on") || {}).dataset?.d === "3", "先生がまだ触っていない朝は3日目");
    // 3日目の試合が始まったあと
    d = data(); d.rounds[2].matches[0].g = [[3, 2]]; w.Share.open("12345678"); await sleep(400);
    ok((q(".sh-tabs .day-tab.on") || {}).dataset?.d === "3", "3日目の点数が入ったあとは3日目");
    ok(!!q(".now-box"), "いま試合中の欄が出る");
    ok(!!q(".now-box.is-closed") && !q(".now-box li") && /1試合/.test(q(".now-box .now-n").textContent), "いま試合中は はじめ たたんである(「1試合」と数だけ。12/29 案1)");
    q(".now-box [data-sh=nowtg]").click(); await sleep(100);
    ok(!q(".now-box.is-closed") && w.document.querySelectorAll(".now-box li").length === 1 && /閉じる/.test(q(".now-tg").textContent), "押すと開いて試合が出る");
    q(".now-box [data-sh=nowtg]").click(); await sleep(100);
    ok(!!q(".now-box.is-closed"), "もう一度押すと たたむ");
    // 2日目の途中で、先生が3日目を先に作っておいたとき(日付は今日が2日目)は2日目のまま
    d = data({ date: iso(new Date(Date.now() - 86400000)) }); d.rounds[1].matches[0].g = [[3, 2]]; w.Share.open("12345678"); await sleep(400);
    ok((q(".sh-tabs .day-tab.on") || {}).dataset?.d === "2", "日付どおりなら今日=2日目のまま");
  } catch (x) { ng++; console.log("例外", x && x.stack); }
  ok(!errs.length, "画面のエラーなし " + errs.join(" / "));
  console.log(ng ? "NG " + ng : "ALL OK"); process.exit(ng ? 1 : 0);
}, 600);
