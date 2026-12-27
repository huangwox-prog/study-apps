// 選手の画面の電波なしの点数(12/27): 送れなかった点数を端末にため、つながったら送る・ほかの人と重なったら選ぶ。架空のデータ。
// 使い方: node build.mjs のあと JSDOM=…/node_modules/jsdom node tests/share-offline.cjs nico-new/index.html
const jsd = require(process.env.JSDOM || "jsdom"), fs = require("fs");
const html = fs.readFileSync(process.argv[2], "utf8");
const errs = [], vc = new jsd.VirtualConsole();
vc.on("jsdomError", (e) => { const s = String((e && e.message) || e); if (!/parse CSS|Not implemented/.test(s)) errs.push(s.slice(0, 300)); });
const dom = new jsd.JSDOM(html, { runScripts: "dangerously", pretendToBeVisual: true, url: "http://localhost/clear/plain.html", virtualConsole: vc,
  beforeParse(w) { w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }); w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {}; w.print = () => {}; w.confirm = () => true; w.CSS = { escape: (s) => String(s), supports: () => true }; } });
const w = dom.window, D = w.document;
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
const q = (s) => D.querySelector(s), qa = (s) => [...D.querySelectorAll(s)];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const click = (el) => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
const P = Array.from({ length: 12 }, (_, i) => ({ id: "p" + i, name: "選手" + i, school: ["東高", "西高"][i % 2] }));
const mk = (id, a, b) => ({ id, a, b, g: [], ct: "" });
const d = { name: "テスト練習", date: new Date().toISOString().slice(0, 10), games: 1, points: 21, players: P, updatedAt: Date.now(),
  rounds: [{ id: "r1", day: 1, kind: "single", rest: [], matches: [mk("m1", ["p0"], ["p1"]), mk("m2", ["p2"], ["p3"]), mk("m3", ["p4"], ["p5"]), mk("m4", ["p6"], ["p7"])] }] };
let online = true, scoreCalls = 0;
const M = (id) => d.rounds[0].matches.find((m) => m.id === id);
const clone = () => JSON.parse(JSON.stringify(d));
w.Cloud = w.Cloud || {};
w.Cloud.client = { rpc: async (fn, a) => {
  if (!online) throw new Error("Failed to fetch");
  if (fn === "share_get") return { data: clone(), error: null };
  if (fn === "share_score") {
    scoreCalls++;
    const m = M(a.p_mid);
    if (!m) return { data: null, error: { message: "match not found" } };
    if (JSON.stringify(m.g || []) !== JSON.stringify(a.p_base || [])) return { data: null, error: { message: "conflict" } };
    m.g = a.p_g; d.updatedAt = Date.now(); return { data: clone(), error: null };
  }
  return { data: null, error: null };
}, auth: { getSession: async () => ({ data: { session: null } }) } };
const OB = () => JSON.parse(w.localStorage.getItem("nico-outbox:12345678") || "[]");
const cardOf = (mid) => (q(`[data-sh="edit"][data-m="${mid}"]`) || {}).closest ? q(`[data-sh="edit"][data-m="${mid}"]`).closest(".pmatch") : null;
async function enter(mid, a, b, k) {
  click(q(`[data-sh="edit"][data-m="${mid}"]`)); await sleep(30);
  const ins = qa(".pm-extra .score");
  ins[0].value = String(a); ins[0].dispatchEvent(new w.Event("input", { bubbles: true }));
  ins[1].value = String(b); ins[1].dispatchEvent(new w.Event("input", { bubbles: true }));
  await sleep(20);
  click(q('[data-sh="save"]')); await sleep(30);
  click(q(`[data-sh="${k || "yes"}"]`)); await sleep(80);
}
setTimeout(async () => {
  try {
    w.Share.open("12345678"); await sleep(400);
    ok(!!q('[data-sh="edit"][data-m="m1"]'), "選手の画面が開く");
    // 1. 電波なしで記録 → ためる
    online = false;
    await enter("m1", 21, 15);
    ok(OB().length === 1 && OB()[0].m === "m1" && JSON.stringify(OB()[0].g) === "[[21,15]]", "電波なし: 点数をこの端末にためる");
    ok(!q(".sh-confirm"), "確認の窓は閉じる(固まらない)");
    ok(/送信待ち/.test((cardOf("m1") || {}).textContent || ""), "試合に「送信待ち」と入れた点数が出る");
    ok(/21/.test((cardOf("m1") || {}).textContent || ""), "ためた点数が試合に見える");
    ok(/1試合の点数をこの端末にためています/.test((q(".sh-ob") || {}).textContent || ""), "上に「ためています」の知らせ");
    ok(JSON.stringify(M("m1").g) === "[]", "サーバーにはまだ届いていない");
    await enter("m2", 21, 10);
    ok(OB().length === 2, "2試合目もためる");
    // 2. つながる → 自動で送る
    online = true;
    w.dispatchEvent(new w.Event("online")); await sleep(300);
    ok(JSON.stringify(M("m1").g) === "[[21,15]]" && JSON.stringify(M("m2").g) === "[[21,10]]", "つながったら2試合とも自動で送る");
    ok(OB().length === 0 && !q(".sh-ob"), "送ったら、ためた分と知らせは消える");
    ok(!/送信待ち/.test((cardOf("m1") || {}).textContent || ""), "「送信待ち」の印も消える");
    // 3. ためているあいだに、ほかの人(先生)が先に記録 → 上書きしない・選んでもらう(いまのまま)
    online = false;
    await enter("m3", 21, 5);
    M("m3").g = [[21, 19]]; // 先生が別の点数を入れた
    online = true; w.dispatchEvent(new w.Event("online")); await sleep(300);
    ok(JSON.stringify(M("m3").g) === "[[21,19]]", "ほかの人の点数を勝手に上書きしない");
    ok(OB().length === 1 && OB()[0].conflict === true && /確かめる/.test((cardOf("m3") || {}).textContent || ""), "試合に「確かめる」");
    click(q('[data-sh="edit"][data-m="m3"]')); await sleep(40);
    ok(/ほかの人が先に/.test((q(".sh-confirm") || {}).textContent || "") && /21-19/.test(q(".sh-confirm").textContent) && /21 - 5/.test(q(".sh-confirm").textContent), "押すと、いまの点数とためた点数を並べて選べる");
    click(q('.sh-confirm [data-sh="cancel"]')); await sleep(60);
    ok(OB().length === 0 && JSON.stringify(M("m3").g) === "[[21,19]]", "「やめる」: いまの点数のまま、ためた分は消す");
    // 4. 同じく重なって「上書きする」
    online = false;
    await enter("m4", 21, 7);
    M("m4").g = [[3, 2]];
    online = true; w.dispatchEvent(new w.Event("online")); await sleep(300);
    click(q('[data-sh="edit"][data-m="m4"]')); await sleep(40);
    click(q('.sh-confirm [data-sh="force"]')); await sleep(120);
    ok(JSON.stringify(M("m4").g) === "[[21,7]]" && OB().length === 0, "「上書きする」: ためた点数にする");
    // 5. ためたまま開き直す → つながっていれば送る
    online = false;
    d.rounds[0].matches.push(mk("m5", ["p8"], ["p9"]));
    online = true; w.Share.open("12345678"); await sleep(300); online = false;
    await enter("m5", 21, 12);
    ok(OB().length === 1, "開き直す前にためた");
    online = true; w.Share.open("12345678"); await sleep(400);
    ok(JSON.stringify(M("m5").g) === "[[21,12]]" && OB().length === 0, "開き直してつながったら送る");
    // 6. 試合が組み直されて消えた → 捨てて知らせる
    online = false;
    d.rounds[0].matches.push(mk("m6", ["p10"], ["p11"]));
    online = true; w.Share.open("12345678"); await sleep(300); online = false;
    await enter("m6", 21, 3);
    d.rounds[0].matches = d.rounds[0].matches.filter((m) => m.id !== "m6");
    online = true; w.dispatchEvent(new w.Event("online")); await sleep(300);
    ok(OB().length === 0, "組み直しで消えた試合の分は捨てる(固まらない)");
    // 7. ふつうに電波があるときは今までどおり
    const before = scoreCalls;
    d.rounds[0].matches.push(mk("m7", ["p0"], ["p3"]));
    w.Share.open("12345678"); await sleep(300);
    await enter("m7", 21, 8);
    ok(JSON.stringify(M("m7").g) === "[[21,8]]" && OB().length === 0 && scoreCalls === before + 1, "電波があるときは今までどおりすぐ記録(1回だけ送る)");
  } catch (x) { ng++; console.log("例外", x && x.stack); }
  ok(!errs.length, "画面のエラーなし " + errs.join(" / "));
  console.log(ng ? "NG " + ng : "ALL OK"); process.exit(ng ? 1 : 0);
}, 600);
