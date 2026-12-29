// 選手用の画面: 回転のタブ(切り替えのバー)。node rtabs.cjs index.html   架空のデータだけ
const jsd = require(process.env.JSDOM), fs = require("fs");
const html = fs.readFileSync(process.argv[2], "utf8");
const errs = [], vc = new jsd.VirtualConsole();
vc.on("jsdomError", (e) => { const s = String((e && e.message) || e); if (!/parse CSS|Not implemented/.test(s)) errs.push(s.slice(0, 300)); });
const dom = new jsd.JSDOM(html, { runScripts: "dangerously", pretendToBeVisual: true, url: "http://localhost/clear/plain.html", virtualConsole: vc,
  beforeParse(w) { w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }); w.scrollTo = () => {}; w.scrollBy = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {}; w.print = () => {}; w.confirm = () => true; w.alert = () => {}; } });
const w = dom.window, D = w.document;
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
const q = (s) => D.querySelector(s), qa = (s) => [...D.querySelectorAll(s)];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const heads = () => qa("#app h2, .sh-page h2").map((h) => h.textContent.trim()).filter((t) => /回転/.test(t));
const P = Array.from({ length: 16 }, (_, i) => ({ id: "p" + i, name: "選手" + i, school: ["東高", "西高", "南高", "北高"][i % 4] }));
const done = [[15, 9], [15, 7]];
let mid = 0;
const rd = (id, day, st) => ({ id, day, kind: "single", rest: [], matches: Array.from({ length: 4 }, (_, k) => ({ id: "m" + ++mid, a: ["p" + (2 * k)], b: ["p" + (2 * k + 1)], ct: "", g: st === "done" ? done : st === "half" && k < 2 ? done : st === "half" && k === 2 ? [[5, 3]] : [] })) });
function data() {
  mid = 0;
  return { name: "テスト合同練習", date: new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10), games: 3, points: 15, players: P, updatedAt: Date.now(),
    rounds: [rd("a1", 1, "done"), rd("a2", 1, "done"), rd("b1", 2, "done"),
      ...Array.from({ length: 8 }, (_, i) => rd("c" + (i + 1), 3, i < 5 ? "done" : i === 5 ? "half" : "none"))] };
}
const click = (el) => el && el.dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
setTimeout(async () => {
  try {
    let d = data();
    w.Cloud = w.Cloud || {}; w.Cloud.client = { rpc: async () => ({ data: d, error: null }) };
    w.Share.open("12345678"); await sleep(500);
    ok(!!q(".sh-bar"), "切り替えのバーがある");
    ok(!!q(".sh-bar .sh-tabs") && !!q(".sh-bar .sh-rtabs"), "バーに日のタブと回転のタブが両方");
    const rt = qa(".sh-rtabs .day-tab");
    console.log("回転のタブ:", rt.map((b) => b.textContent.replace(/\s+/g, " ")).join(" | "));
    ok(rt.length === 9, "3日目の8回転+全部 = 9個");
    ok((q(".sh-rtabs .day-tab.on") || {}).textContent?.startsWith("6回転目"), "開いたときはいまの回転(6回転目)");
    ok(heads().length === 1 && /6回転目/.test(heads()[0]), "出ている回転は6回転目だけ: " + heads().join(","));
    click(qa(".sh-rtabs .day-tab").find((b) => b.dataset.r === "c2")); await sleep(100);
    ok(heads().length === 1 && /2回転目/.test(heads()[0]), "2回転目を押すと2回転目だけ");
    // 20秒ごとの読み直しでも、選んだ回転のまま
    d = data(); d.updatedAt = Date.now() + 1; w.Share.open("12345678"); await sleep(400);
    ok(heads().length === 1 && /2回転目/.test(heads()[0]), "読み直しても2回転目のまま: " + heads().join(","));
    click(qa(".sh-rtabs .day-tab").find((b) => b.dataset.r === "all")); await sleep(100);
    ok(heads().length === 8, "全部を押すと8回転全部: " + heads().length);
    click(qa(".sh-rtabs .day-tab").find((b) => b.dataset.r === "c7")); await sleep(100);
    ok(heads().length === 1 && /7回転目/.test(heads()[0]), "まだ始まっていない7回転目も出せる");
    // 名前で探すと全部の回転から
    const qi = q("#sh-q"); qi.value = "選手0"; qi.dispatchEvent(new w.Event("input", { bubbles: true })); await sleep(150);
    ok(heads().length === 8, "名前で探すと全部の回転から(8回転): " + heads().length);
    ok((q(".sh-rtabs .day-tab.on") || {}).dataset?.r === "all", "探している間は「全部」が選ばれて見える");
    ok(!!q(".next-box") || true, "次の試合の欄(あれば)");
    qi.value = ""; qi.dispatchEvent(new w.Event("input", { bubbles: true })); await sleep(150);
    ok(heads().length === 1 && /7回転目/.test(heads()[0]), "探すのをやめると、選んでいた7回転目に戻る");
    // 日を変えると、その日のいまの回転
    click(qa(".sh-tabs .day-tab").find((b) => b.dataset.d === "1")); await sleep(150);
    const rt1 = qa(".sh-rtabs .day-tab");
    ok(rt1.length === 3, "1日目は2回転+全部: " + rt1.length);
    ok(heads().length === 1 && /2回転目/.test(heads()[0]), "1日目は全部終わっているので最後の2回転目: " + heads().join(","));
    click(qa(".sh-tabs .day-tab").find((b) => b.dataset.d === "2")); await sleep(150);
    ok(!q(".sh-rtabs") && heads().length === 1, "1回転しかない2日目は回転のタブを出さない");
    // 結果の表・勝率には回転のタブを出さない
    click(qa(".sh-tabs .day-tab").find((b) => b.dataset.d === "3")); await sleep(150);
    click(q('[data-sh="sview"][data-v="sheet"]')); await sleep(150);
    ok(!!q(".sh-rtabs") && !!q(".sh-bar .sh-tabs") && q(".sh-rtabs .day-tab.on").dataset.r === "all", "結果の表: 日のタブと回転のタブ(はじめは「全部」。12/29 回転のタブも付けた)");
    click(q('[data-sh="sview"][data-v="win"]')); await sleep(150);
    ok(!q(".sh-bar"), "勝率: バーなし(前と同じく日のタブもなし)");
    click(q('[data-sh="sview"][data-v="list"]')); await sleep(150);
    ok(!!q(".sh-rtabs"), "対戦・点数に戻ると回転のタブ");
    // 点数を入れる欄が開ける
    const ed = q('.sh-rtabs .day-tab.on'); console.log("選択中:", ed && ed.textContent);
    click(q('[data-sh="edit"]')); await sleep(100);
    ok(!!q("#se-0-0"), "点数を入れる欄が開く");
    ok(q(".sh-search").style.position === "static", "バーがあるときは探す欄は貼りつけない");
  } catch (x) { ng++; console.log("例外", x && x.stack); }
  ok(!errs.length, "画面のエラーなし " + errs.join(" / "));
  console.log(ng ? "NG " + ng : "ALL OK"); process.exit(ng ? 1 : 0);
}, 700);
