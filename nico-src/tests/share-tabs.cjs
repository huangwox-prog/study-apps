// 選手の画面(選手用コード)の日・会場のタブ(12/26 にこ先生「選手用も1日目2日目みたいにタブを分けて」)。
// 顧問・コーチの「対戦」と同じ2段: 上が日、下が「N日目の会場」と会場。jsdom で動かす: JSDOM=…/node_modules/jsdom node tests/share-tabs.cjs ../nico/index.html
const jsd = require(process.env.JSDOM || "jsdom"), fs = require("fs");
const html = fs.readFileSync(process.argv[2], "utf8");
const errs = [], vc = new jsd.VirtualConsole();
vc.on("jsdomError", (e) => { const s = String((e && e.message) || e); if (!/parse CSS|Not implemented/.test(s)) errs.push(s.slice(0, 300)); });
let printed = "";
const dom = new jsd.JSDOM(html, { runScripts: "dangerously", pretendToBeVisual: true, url: "http://localhost/clear/plain.html", virtualConsole: vc,
  beforeParse(w) { w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }); w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {}; w.print = () => {}; w.confirm = () => true; w.CSS = { escape: (s) => String(s), supports: () => true }; } });
const w = dom.window, D = w.document;
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
const q = (s) => D.querySelector(s), qa = (s) => [...D.querySelectorAll(s)];
const click = (el) => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const heads = () => qa("#app h2").map((h) => h.textContent.trim()).filter((t) => /回転/.test(t));
setTimeout(async () => {
  try {
    const App = w.App, Core = w.eval("Core"); App.askOk = () => true;
    App.A.sample({ dataset: { type: "demo" } });
    let e = App.ev(); e.practice.rounds = []; App.commit();
    App.ui.tab = "players"; App.render(); App.A["vn-split"](); e = App.ev();
    const [vA, vB] = Core.venuesOf(e, 1); vA.name = "北体育館"; vB.name = "南体育館";
    const schs = [...new Set(e.players.map((p) => p.school.trim()))];
    e.players.filter((p) => p.school.trim() === schs[3]).forEach((p) => { vA.ids = vA.ids.filter((x) => x !== p.id); vB.ids.push(p.id); });
    App.commit(); App.ui.tab = "rounds"; App.render();
    App.A["first-round"](); App.A["day-sel"]({ dataset: { d: "1", vn: vB.id } }); App.A["first-round"](); App.A["day-sel"]({ dataset: { d: "1", vn: vA.id } }); App.A["first-round"]();
    App.A["day-add"](); App.A["first-round"](); e = App.ev();
    const toData = (ev) => ({ name: "テスト", date: "2026-12-01", games: 1, points: 21, players: ev.players.map((p) => ({ id: p.id, name: p.name, school: p.school })),
      rounds: ev.practice.rounds.map((r) => ({ id: r.id, day: r.day, vn: r.vn, kind: r.kind, matches: r.matches.map((m) => ({ id: m.id, a: m.a, b: m.b, g: m.g || [], ct: m.ct })), rest: r.rest })),
      venues: (ev.practice.venues || []).map((v) => ({ id: v.id, day: v.day, name: v.name })) });
    let data = toData(e);
    w.Cloud = w.Cloud || {}; w.Cloud.client = { rpc: async () => ({ data, error: null }) };
    w.ppPrint = (h) => { printed = h; };
    w.Share.open("12345678"); await sleep(400);
    // 上の段は日、下の段は会場
    const dts = qa(".sh-tabs .day-tabs:not(.vn-tabs) .day-tab").map((t) => t.textContent);
    ok(dts.length === 2 && /1日目/.test(dts[0]) && /2会場/.test(dts[0]) && /2日目/.test(dts[1]), "上の段は日のタブ: " + dts.join(" / "));
    ok(q(".sh-tabs .day-tab.on").dataset.d === "2", "はじめは、いちばん後の日(2日目)");
    ok(!q(".sh-tabs .vn-tabs") && heads().every((h) => /^2日目/.test(h)) && heads().length === 1, "2日目は会場を分けていないので1段・2日目の回転だけ: " + heads().join(" | "));
    click(qa(".sh-tabs .day-tab").find((t) => t.dataset.d === "1")); await sleep(50);
    ok(q(".vn-row-label") && q(".vn-row-label").textContent === "1日目の会場", "1日目を押すと「1日目の会場」の見出し");
    const vts = qa(".sh-tabs .vn-tabs .vn-tab").map((t) => t.textContent);
    ok(vts.length === 2 && /北体育館/.test(vts[0]) && /2回転/.test(vts[0]) && /南体育館/.test(vts[1]) && /1回転/.test(vts[1]), "下の段は会場: " + vts.join(" / "));
    // 12/27 から回転のタブ: 北体育館は2回転なので「1回転目・2回転目・全部」、出るのはいまの回転1つ。全部を押すと2回転とも
    ok(qa(".sh-rtabs .day-tab").length === 3 && heads().length === 1 && heads().every((h) => /北体育館/.test(h)), "北体育館の回転だけ(回転のタブでいまの1回転): " + heads().join(" | "));
    click(qa(".sh-rtabs .day-tab").find((t) => t.dataset.r === "all")); await sleep(50);
    ok(heads().length === 2 && heads().every((h) => /北体育館/.test(h)), "全部を押すと北体育館の2回転: " + heads().join(" | "));
    click(qa(".sh-tabs .vn-tab").find((t) => t.dataset.vn === vB.id)); await sleep(50);
    ok(heads().length === 1 && /南体育館\) 1回転目/.test(heads()[0]), "南体育館を押すと南の回転だけ: " + heads().join(" | "));
    // 名前で探す: いまのタブにない人は、ほかの日・会場へのボタン
    const pN = e.players.find((p) => p.school.trim() === schs[0]);
    const qi = D.getElementById("sh-q"); qi.value = pN.name; qi.dispatchEvent(new w.Event("input", { bubbles: true })); await sleep(50);
    ok(!!q(".sh-else") && /北体育館/.test(q(".sh-else").textContent), "ほかの会場にある試合へのボタン: " + (q(".sh-else") || {}).textContent);
    click(qa(".sh-else button").find((b) => /北体育館/.test(b.textContent))); await sleep(50);
    ok(q(".sh-tabs .vn-tab.on").dataset.vn === vA.id && heads().length >= 1 && heads().every((h) => /北体育館/.test(h)), "ボタンで北体育館へ");
    qi.value = ""; D.getElementById("sh-q").value = ""; D.getElementById("sh-q").dispatchEvent(new w.Event("input", { bubbles: true })); await sleep(50);
    // 学校でしぼる: 1日目を押すと、その学校の会場が先
    const sk = D.getElementById("sh-sk");
    if (sk) { sk.value = schs[3]; sk.dispatchEvent(new w.Event("change", { bubbles: true })); await sleep(50);
      click(qa(".sh-tabs .day-tab").find((t) => t.dataset.d === "2")); await sleep(30);
      click(qa(".sh-tabs .day-tab").find((t) => t.dataset.d === "1")); await sleep(30);
      ok(q(".sh-tabs .vn-tab.on").dataset.vn === vB.id, "学校でしぼって日を押すと、その学校の会場(南体育館)");
      D.getElementById("sh-sk").value = ""; D.getElementById("sh-sk").dispatchEvent(new w.Event("change", { bubbles: true })); await sleep(30); }
    // 結果の表もタブで分かれる
    click(q('[data-sh="sview"][data-v="sheet"]')); await sleep(50);
    ok(!!q(".sh-tabs"), "結果の表にもタブ");
    const st = q(".sh-sheet").textContent;
    ok(/南体育館/.test(st) && !/北体育館/.test(st), "結果の表は選んだ会場(南体育館)だけ");
    click(q('[data-sh="pdf"]')); await sleep(30);
    ok(/対戦結果 · 1日目\(南体育館\)/.test(printed) && !/北体育館/.test(printed), "PDFの見出しに会場名、ほかの会場は入らない");
    click(q('[data-sh="sview"][data-v="win"]')); await sleep(30);
    ok(!q(".sh-tabs"), "勝率にはタブを出さない(日ごとの勝率は今までどおり)");
    click(q('[data-sh="sview"][data-v="list"]')); await sleep(30);
    // 読み直し(20秒ごと)でもタブは選んだまま
    await w.Share.open ? 0 : 0;
    click(q('[data-sh="reload"]')); await sleep(300);
    ok(q(".sh-tabs .vn-tab.on") && q(".sh-tabs .vn-tab.on").dataset.vn === vB.id, "読み直しても選んだ会場のまま");
    // 入れかけの点数があるときに切り替えると確かめる(しだ 12/26「確認を出そう」)
    let asked = [], ans = false; w.confirm = (m) => { asked.push(m); return ans; };
    const scoreBox = () => q(".pm-extra .score");
    click(q('[data-sh="edit"]')); await sleep(30);
    scoreBox().value = "21"; scoreBox().dispatchEvent(new w.Event("input", { bubbles: true })); await sleep(30);
    const vnNow = () => (q(".sh-tabs .vn-tab.on") || { dataset: {} }).dataset.vn, dayNow = () => q(".sh-tabs .day-tab.on").dataset.d;
    const keep = () => !!scoreBox() && scoreBox().value === "21";
    const v0 = vnNow();
    click(qa(".sh-tabs .vn-tab").find((t) => t.dataset.vn !== v0)); await sleep(50);
    ok(asked.length === 1 && /記録していない点数があります。切り替えると/.test(asked[0]) && vnNow() === v0 && keep(), "会場のタブ: 確かめて、やめると同じ会場で点数もそのまま: " + asked[0]);
    asked = []; click(qa(".sh-tabs .day-tab").find((t) => t.dataset.d === "2")); await sleep(50);
    ok(asked.length === 1 && dayNow() === "1" && keep(), "日のタブ: やめると同じ日のまま");
    asked = []; click(q('[data-sh="sview"][data-v="sheet"]')); await sleep(50);
    ok(asked.length === 1 && /見かたを切り替えると/.test(asked[0]) && !q(".sh-sheet") && keep(), "見かた: やめると対戦・点数のまま");
    asked = []; click(q('[data-sh="reload"]')); await sleep(300);
    ok(asked.length === 1 && /読み込み直すと/.test(asked[0]) && keep(), "今すぐ読み込む: やめると点数はそのまま");
    const sk2 = D.getElementById("sh-sk");
    if (sk2) { asked = []; sk2.value = schs[0]; sk2.dispatchEvent(new w.Event("change", { bubbles: true })); await sleep(50);
      ok(asked.length === 1 && D.getElementById("sh-sk").value === "" && keep(), "学校でしぼる: やめると選んだ学校も元どおり"); }
    asked = []; click(q('[data-sh="leave"]')); await sleep(50);
    ok(asked.length === 1 && /この画面を出ると/.test(asked[0]) && keep(), "コードを入れ直す: やめると画面に残る");
    ans = true; asked = []; click(qa(".sh-tabs .day-tab").find((t) => t.dataset.d === "2")); await sleep(50);
    ok(asked.length === 1 && dayNow() === "2" && !scoreBox(), "切り替えると答えると2日目へ(入れかけの点数は閉じる)");
    asked = []; click(qa(".sh-tabs .day-tab").find((t) => t.dataset.d === "1")); await sleep(50);
    ok(asked.length === 0 && dayNow() === "1", "入れかけの点数がなければ何も聞かない");
    click(q('[data-sh="edit"]')); await sleep(30); asked = [];
    click(q('[data-sh="sview"][data-v="sheet"]')); await sleep(50);
    ok(asked.length === 0 && !!q(".sh-sheet"), "開いただけで何も打っていなければ聞かない");
    click(q('[data-sh="sview"][data-v="list"]')); await sleep(30);
    w.confirm = () => true;
    // 1日だけ・会場なしの練習試合はタブなし(今までどおり)
    data = Object.assign({}, data, { rounds: data.rounds.filter((r) => r.day === 2).map((r) => Object.assign({}, r, { day: 1, vn: undefined })), venues: [] });
    click(q('[data-sh="reload"]')); await sleep(300);
    ok(!q(".sh-tabs") && heads().length === 1 && /^1回転目$/.test(heads()[0]), "1日だけの練習試合はタブなし: " + heads().join(" | "));
    ok(errs.length === 0, "エラーなし " + errs.join(" | "));
  } catch (x) { ng++; console.log("ERR", x.stack); }
  console.log(ng ? `NG ${ng}` : "エラーなし"); process.exit(ng ? 1 : 0);
}, 1500);
