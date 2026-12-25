// 練習試合の会場分け(12/25): 選手のタブで会場を分ける → 会場ごとのタブで組む → 成績・PDF・目安。jsdom で動かす: JSDOM=…/node_modules/jsdom node tests/venue.cjs ../nico/index.html
const jsd = require(process.env.JSDOM || "jsdom"), fs = require("fs");
const html = fs.readFileSync(process.argv[2], "utf8");
const errs = [], vc = new jsd.VirtualConsole();
vc.on("jsdomError", (e) => { const s = String((e && e.message) || e); if (!/parse CSS|Not implemented/.test(s)) errs.push(s.slice(0, 300)); });
const dom = new jsd.JSDOM(html, { runScripts: "dangerously", pretendToBeVisual: true, url: "http://localhost/clear/plain.html", virtualConsole: vc,
  beforeParse(w) { w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }); w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {}; w.print = () => {}; w.confirm = () => true; w.CSS = { escape: (s) => String(s).replace(/["\\]/g, "\\$&"), supports: () => true }; } });
const w = dom.window, D = w.document;
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
const click = (el) => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
const change = (el, v) => { el.value = v; el.dispatchEvent(new w.Event("change", { bubbles: true })); };
const q = (s) => D.querySelector(s), qa = (s) => [...D.querySelectorAll(s)];
setTimeout(() => {
  try {
    const App = w.App, Core = w.eval("Core");
    App.askOk = () => true;
    App.A.sample({ dataset: { type: "demo" } });
    let e = App.ev();
    e.practice.rounds = []; App.commit && App.commit();
    const schools = [...new Set(e.players.map((p) => p.school.trim()))];
    ok(schools.length >= 2, `見本の学校 ${schools.length}校・${e.players.length}人`);
    // 選手のタブの「会場を分ける」(閉じた形・登録の一覧のすぐ上)と、左のメニュー(広い画面)
    App.ui.tab = "players"; App.render();
    let card = q(".vn-card");
    ok(!!card && card.tagName === "DETAILS" && !card.open, "選手のタブに「会場を分ける」(閉じた形)");
    const iv = qa(".card").indexOf(card), il = qa(".card").findIndex((c) => /^登録/.test((c.querySelector("h2") || {}).textContent || ""));
    ok(iv >= 0 && il === iv + 1, "会場の欄は「登録」の一覧のすぐ上");
    ok(qa(".tabs .tab").map((t) => t.textContent).join("|") === "1 選手|2 対戦(回転ごと)|3 成績", "上のタブは今までどおり");
    const side = qa(".pr-side .tk-side-b").map((b) => b.textContent.trim());
    ok(side.slice(0, 4).join("|") === "選手|対戦(回転ごと)|成績|会場を分ける" && side.includes("Excelに貼り付け") && side.includes("設定を変える"), "左のメニュー: " + side.join(" / "));
    ok(qa(".pr-side [data-action]").every((b) => typeof App.A[b.dataset.action] === "function"), "左のメニューのボタンは、今あるボタンと同じ動き");
    App.ui.tab = "rounds"; App.render();
    click(qa(".pr-side .tk-side-b").find((b) => /会場を分ける/.test(b.textContent)));
    card = q(".vn-card");
    ok(App.ui.tab === "players" && card && card.open, "メニューの「会場を分ける」で選手のタブの欄が開く");
    click(qa(".pr-side .tk-side-b").find((b) => /成績/.test(b.textContent)));
    ok(App.ui.tab === "pstats" && /成績/.test(q(".pr-side .tk-side-b.on").textContent), "メニューの「成績」で成績のタブ");
    click(qa(".pr-side .tk-side-b").find((b) => /設定を変える/.test(b.textContent)));
    ok(!!q(".hero-settings"), "メニューの「設定を変える」で上の設定が開く");
    click(qa(".pr-side .tk-side-b").find((b) => /設定を変える/.test(b.textContent)));
    App.ui.tab = "players"; App.ui.vnOpen = `${App.ev().id}:1`; App.render();
    click(q('[data-action="vn-split"]'));
    e = App.ev();
    ok((e.practice.venues || []).length === 2 && e.practice.venues.every((v) => v.day === 1), "1日目に会場が2つ");
    // 名前
    const ins = qa('input[data-change="vn-name"]');
    change(ins[0], "第1体育館"); change(qa('input[data-change="vn-name"]')[1], "第2<b>体育館</b>");
    e = App.ev();
    ok(e.practice.venues[0].name === "第1体育館", "名前1");
    ok(!/[<>]/.test(e.practice.venues[1].name), `名前2にHTMLの文字が残らない(${e.practice.venues[1].name})`);
    const [v1, v2] = e.practice.venues;
    // 学校ごと全員を第2へ
    const s2 = schools[1];
    const btn = qa('[data-action="vn-school"]').find((b) => b.dataset.sch === s2 && b.dataset.vn === v2.id);
    ok(!!btn && /全員を/.test(btn.textContent), "学校ごとの「全員を〇〇に」ボタン");
    click(btn);
    e = App.ev();
    const inV2 = e.players.filter((p) => Core.playerVenue(e, 1, p.id) === v2.id);
    ok(inV2.length === e.players.filter((p) => p.school.trim() === s2).length, `第2に${s2}の全員(${inV2.length}人)`);
    // 1人だけ第1の学校から第2へ
    const one = e.players.find((p) => p.school.trim() === schools[0]);
    const pb = qa('[data-action="vn-player"]').find((b) => b.dataset.id === one.id && b.dataset.vn === v2.id);
    click(pb);
    e = App.ev();
    ok(Core.playerVenue(e, 1, one.id) === v2.id, "1人ずつでも選べる");
    ok(e.practice.venues.flatMap((v) => v.ids).filter((x) => x === one.id).length === 1, "1人が2つの会場に入らない");
    // 対戦のタブ
    App.ui.tab = "rounds"; App.render();
    const tabs = qa(".vn-tabs .vn-tab"), dtabs = qa(".day-tabs:not(.vn-tabs) .day-tab");
    ok(tabs.length === 2 && /第1体育館/.test(tabs[0].textContent) && /第2/.test(tabs[1].textContent), "対戦のタブの2段目が会場ごと: " + tabs.map((t) => t.textContent).join(" / "));
    ok(q(".vn-row-label") && q(".vn-row-label").textContent === "1日目の会場" && q(".vn-row-label").nextElementSibling === q(".vn-tabs"), "日の段と会場の段のあいだに「1日目の会場」");
    ok(dtabs.length === 1 && /1日目/.test(dtabs[0].textContent) && /2会場/.test(dtabs[0].textContent), "上の段は日のタブ1つ(2会場): " + dtabs.map((t) => t.textContent).join(" / "));
    // 全員シングルス → 第1で作る
    const singleBefore = Object.fromEntries(App.ev().players.map((p) => [p.id, !!p.single]));
    App.A["all-single"]();
    e = App.ev();
    const v1ids = Core.venueMembers(e, 1, v1.id), v2ids = Core.venueMembers(e, 1, v2.id);
    ok(e.players.filter((p) => v1ids.has(p.id) && !Core.pairOfPlayer(e, p.id)).every((p) => p.single) && e.players.filter((p) => v2ids.has(p.id)).every((p) => !!p.single === singleBefore[p.id]), "「全員シングルス」はこの会場の人だけ");
    // 名簿にはこの会場の人だけ
    const rosterNames = qa("#first-round .roster .c-name .nmt").length || qa("#first-round .roster tr .c-name").length;
    ok(rosterNames === v1ids.size, `名簿は第1の人だけ(${rosterNames}/${v1ids.size})`);
    App.A["first-round"]();
    e = App.ev();
    let r1 = e.practice.rounds[0];
    ok(r1 && r1.vn === v1.id, "第1の1回転目");
    const placed1 = Core.pPlaced(r1);
    ok(placed1.length > 0 && placed1.every((id) => v1ids.has(id)), "第1の試合は第1の人だけ");
    // 第2を選んで作る(第2の人はまだシングルスでない→全員シングルスに)
    click(qa(".vn-tabs .vn-tab")[1]);
    ok(qa(".vn-tabs .vn-tab.on")[0] === qa(".vn-tabs .vn-tab")[1], "第2のタブを選べる");
    ok(!q(`#round-${r1.id}`), "第2のタブに第1の回転は出ない");
    App.A["all-single"]();
    App.A["first-round"]();
    e = App.ev();
    const r2 = e.practice.rounds.find((r) => r.vn === v2.id);
    ok(!!r2 && Core.pPlaced(r2).every((id) => v2ids.has(id)) && Core.pPlaced(r2).length > 0, "第2の試合は第2の人だけ");
    ok(!(r2.rest || []).some((id) => v1ids.has(id)) && !(r2.out || []).some((id) => v1ids.has(id)), "第1の人は第2の休み・出場しないにも入らない");
    const ri2 = e.practice.rounds.indexOf(r2);
    ok(Core.roundNo(e, ri2) === 1, "第2の回転の番号は1から");
    ok(/^1日目\(第2/.test(Core.roundTitle(e, ri2)) && /1回転目$/.test(Core.roundTitle(e, ri2)), "見出し: " + Core.roundTitle(e, ri2));
    // 第1の2回転目
    click(qa(".vn-tabs .vn-tab")[0]);
    App.A["first-round"]();
    e = App.ev();
    const r1b = e.practice.rounds.filter((r) => r.vn === v1.id)[1];
    ok(r1b && Core.roundNo(e, e.practice.rounds.indexOf(r1b)) === 2, "第1の2回転目は2回転目");
    ok(Core.pPlaced(r1b).every((id) => v1ids.has(id)), "第1の2回転目も第1の人だけ");
    // 2日目は会場を分けない
    App.A["day-add"](); App.A["first-round"]();
    e = App.ev();
    const d2 = e.practice.rounds.filter((r) => r.day === 2);
    ok(d2.length === 1 && !d2[0].vn, "2日目は会場なし");
    ok(Core.pPlaced(d2[0]).length > placed1.length, "2日目は全員から組む");
    ok(Core.roundTitle(e, e.practice.rounds.indexOf(d2[0])) === "2日目 1回転目", "2日目の見出し");
    // 保存して読み直しても残る
    const re = Core.migrate(JSON.parse(JSON.stringify(e)));
    ok(re.practice.venues.length === 2 && re.practice.rounds.filter((r) => r.vn).length === 3, "読み直しても会場と回転の会場が残る");
    // 古いデータ(会場なし)はそのまま
    const old = JSON.parse(JSON.stringify(e)); delete old.practice.venues; old.practice.rounds.forEach((r) => delete r.vn);
    const ro = Core.migrate(old);
    ok(!ro.practice.venues && Core.roundTitle(ro, 1) === "1日目 2回転目", "会場のない前のデータは今までどおり: " + Core.roundTitle(ro, 1));
    // 成績: 対戦結果のタブ
    App.ui.tab = "pstats"; App.ui.pView = "sheet"; App.render();
    const stabs = qa(".day-tabs .day-tab").map((t) => t.textContent);
    ok(stabs.length === 4 && /第1体育館/.test(stabs[1]) && /第2/.test(stabs[2]) && /2日目/.test(stabs[3]), "成績のタブ: " + stabs.join(" / "));
    const opts = qa('select[data-change="sheet-day"] option').map((o) => o.textContent);
    ok(opts.some((t) => /全部の会場/.test(t)) && opts.some((t) => /第1体育館/.test(t)), "PDFの選択に会場: " + opts.join(" / "));
    // 会場ごとのPDF
    const sel = q('select[data-change="sheet-day"]'); change(sel, `1:${v2.id}`);
    const ph = App.resultSheetHTML(e, { day: `1:${v2.id}` });
    ok(/第2/.test(ph) && !/第1体育館/.test(ph), "第2だけのPDFに第1の回転が入らない");
    // 勝率の日の列はまとめて
    const st = Core.pStats(e);
    ok(st.days.join(",") === "1,2", "勝率の日は1日目・2日目のまま(会場はまとめて)");
    // 選手用コードの目安: 会場ごと
    r1.matches.forEach((m, i) => (m.ct = "A" + (i + 1)));
    r2.matches.slice(0, 2).forEach((m, i) => (m.ct = "B" + (i + 1)));
    r1.matches[0].live = true;
    const eta = Core.etaPractice(e, Date.now(), 1);
    ok(eta.ctOf.get(r2.matches[0].id) === 2 && eta.ctOf.get(r1.matches[0].id) === r1.matches.length, "目安のコート数は会場ごと");
    ok(eta.wait.get(r2.matches[0].id) && eta.wait.get(r2.matches[0].id).ahead === 0, "第2の最初の試合は前に待ちなし");
    // 会場を消す
    App.ui.tab = "players"; App.render();
    ok(/2日目/.test((q(".vn-card") || {}).textContent || ""), "選手のタブの会場の欄は、いま選んでいる日(2日目)");
    click(qa('[data-action="vn-day"]').find((b) => b.dataset.d === "1"));
    click(qa('[data-action="vn-del"]').find((b) => b.dataset.vn === v2.id));
    e = App.ev();
    ok(e.practice.venues.length === 1 && !e.practice.rounds.some((r) => r.vn === v2.id), "第2を消すと、その回転も消える");
    ok(e.practice.rounds.length === 3, "残りは第1の2回転と2日目");
    // ---- 12/25 追加: ペアの相手を勝手に動かさない・対戦のタブから会場の名前と「＋ 会場」 ----
    App.ui.tab = "players"; App.render();
    click(qa('[data-action="vn-day"]').find((b) => b.dataset.d === "1"));
    App.A["vn-add"]();
    e = App.ev();
    const vs1 = Core.venuesOf(e, 1), vA = vs1[0], vB = vs1[1];
    ok(vs1.length === 2, "選手のタブで会場を足すと2つ");
    App.ui.tab = "players"; App.render();
    const pr = e.pairs.find((x) => Core.playerVenue(e, 1, x.a) === vA.id && Core.playerVenue(e, 1, x.b) === vA.id);
    ok(!!pr, "同じ会場のペアがいる");
    const pbtn = () => qa('[data-action="vn-player"]').find((b) => b.dataset.id === pr.a && b.dataset.vn === vB.id);
    click(pbtn());
    e = App.ev();
    ok(!!q(".modal [data-action=vn-ask]") && Core.playerVenue(e, 1, pr.a) === vA.id && Core.playerVenue(e, 1, pr.b) === vA.id, "ペアの相手がちがう会場なら、聞く(まだ動かさない)");
    ok(/ペアの相手は/.test(q(".modal h3").textContent) && qa(".modal [data-action=vn-ask]").length === 3, "3つから選ぶ: " + qa(".modal [data-action=vn-ask]").map((b) => b.textContent).join(" / "));
    click(qa(".modal [data-action=vn-ask]").find((b) => b.dataset.k === "no"));
    e = App.ev();
    ok(!q(".modal [data-action=vn-ask]") && Core.playerVenue(e, 1, pr.a) === vA.id, "「移さない」で何も変わらない");
    click(pbtn()); click(qa(".modal [data-action=vn-ask]").find((b) => b.dataset.k === "one"));
    e = App.ev();
    ok(Core.playerVenue(e, 1, pr.a) === vB.id && Core.playerVenue(e, 1, pr.b) === vA.id, "「この人だけ」で相手は残る");
    const back = qa('[data-action="vn-player"]').find((b) => b.dataset.id === pr.b && b.dataset.vn === vB.id);
    click(back);
    e = App.ev();
    ok(!q(".modal [data-action=vn-ask]") && Core.playerVenue(e, 1, pr.a) === vB.id && Core.playerVenue(e, 1, pr.b) === vB.id, "相手のいる会場へ移すときは聞かずに移る");
    click(qa('[data-action="vn-player"]').find((b) => b.dataset.id === pr.a && b.dataset.vn === vA.id));
    click(qa(".modal [data-action=vn-ask]").find((b) => b.dataset.k === "both"));
    e = App.ev();
    ok(Core.playerVenue(e, 1, pr.a) === vA.id && Core.playerVenue(e, 1, pr.b) === vA.id, "「ペアも」で2人とも移る");
    // 1人だけ移した人は、移った先の名簿で「シングルス」(ペアの印・ダブルスの選択は出さない)。2人とも名簿から消えない
    click(qa('[data-action="vn-player"]').find((b) => b.dataset.id === pr.a && b.dataset.vn === vB.id));
    click(q('.modal [data-action=vn-ask][data-k="one"]'));
    App.ui.tab = "rounds"; App.render();
    click(qa(".vn-tabs .vn-tab").find((t) => t.dataset.vn === vB.id));
    {
      const row = qa("#first-round tr").find((t) => t.innerHTML.includes(pr.a));
      ok(!!row && /この会場ではシングルス/.test(row.textContent) && /ペアの .+ は/.test(row.textContent) && !row.querySelector('input[value="pair"]'), "1人だけ移した人は、移った先でシングルス: " + (row ? row.textContent.replace(/\s+/g, " ").slice(0, 60) : "なし"));
      ok(!row.querySelector(".pair-rank-cell"), "ペアのランクの欄(2行分)は出さない");
    }
    click(qa(".vn-tabs .vn-tab").find((t) => t.dataset.vn === vA.id));
    ok(qa("#first-round tr").some((t) => t.innerHTML.includes(pr.b) && /この会場ではシングルス/.test(t.textContent)), "残った相手も、その会場でシングルス");
    App.ui.tab = "players"; App.render();
    click(qa('[data-action="vn-player"]').find((b) => b.dataset.id === pr.a && b.dataset.vn === vA.id));
    e = App.ev();
    ok(Core.playerVenue(e, 1, pr.a) === vA.id && !q(".modal [data-action=vn-ask]"), "相手のいる会場に戻すときは聞かない");
    // 学校ごとのボタンは、その学校の人だけ
    const cross = e.pairs.find((x) => { const a = e.players.find((p) => p.id === x.a), b = e.players.find((p) => p.id === x.b); return a.school.trim() !== b.school.trim(); });
    if (cross) {
      const sa = e.players.find((p) => p.id === cross.a).school.trim();
      const bBefore = Core.playerVenue(e, 1, cross.b);
      const tgt = bBefore === vA.id ? vB.id : vA.id;
      click(qa('[data-action="vn-school"]').find((b) => b.dataset.sch === sa && b.dataset.vn === tgt));
      e = App.ev();
      ok(Core.playerVenue(e, 1, cross.a) === tgt && Core.playerVenue(e, 1, cross.b) === bBefore, "学校ごとのボタンで、ほかの学校のペアの相手は動かない");
    } else ok(true, "(見本にほかの学校とのペアはなし)");
    // 対戦のタブ: 会場の名前を変える・「＋ 会場」「＋ 3日目」
    App.ui.tab = "rounds"; App.render();
    click(qa(".vn-tabs .vn-tab").find((t) => t.dataset.vn === vB.id));
    const nin = q('.vn-bar input[data-change="vn-name"]');
    ok(!!nin && nin.dataset.vn === vB.id, "対戦のタブに、いまの会場の名前の欄");
    change(nin, "サブアリーナ");
    App.render(); // 名前の欄は、Tab で次の欄へ移ってから描き直す(少しあと)
    e = App.ev();
    ok(Core.venuesOf(e, 1)[1].name === "サブアリーナ" && qa(".vn-tabs .vn-tab").some((t) => /サブアリーナ/.test(t.textContent)), "対戦のタブから名前を変えるとタブも変わる");
    const addV = qa(".day-tabs .day-add").find((b) => /会場/.test(b.textContent));
    const addD = qa(".day-tabs .day-add").find((b) => /日目/.test(b.textContent));
    ok(!!addV && !!addD && /＋ 3日目/.test(addD.textContent), "対戦のタブに「＋ 3日目」「＋ 会場」: " + qa(".day-tabs .day-add").map((b) => b.textContent).join(" / "));
    click(addV);
    e = App.ev();
    ok(Core.venuesOf(e, 1).length === 3 && q(".vn-tabs .vn-tab.on").dataset.vn === Core.venuesOf(e, 1)[2].id, "「＋ 会場」で会場が増えて、そのタブになる");
    click(qa(".day-tabs .day-add").find((b) => /日目/.test(b.textContent)));
    e = App.ev();
    ok(qa(".day-tabs .day-tab").some((t) => /3日目/.test(t.textContent)) && !Core.venuesOf(e, 3).length, "「＋ 3日目」で3日目(会場は分けない)");
    click(qa(".day-tabs .day-add").find((b) => /会場/.test(b.textContent)));
    e = App.ev();
    ok(Core.venuesOf(e, 3).length === 2, "3日目でも「＋ 会場」で2つに分けられる");
    ok(qa(".vn-tabs .vn-tab").length === 2 && q(".day-tabs:not(.vn-tabs) .day-tab.on").dataset.d === "3", "3日目の会場のタブが2つ(2段目)");
    // 日のタブを押すと、その日の会場が2段目に出る
    click(qa(".day-tabs:not(.vn-tabs) .day-tab").find((t) => t.dataset.d === "1"));
    ok(qa(".vn-tabs .vn-tab").length === 3 && /サブアリーナ/.test(q(".vn-tabs").textContent), "1日目を押すと2段目は1日目の会場3つ");
    click(qa(".day-tabs:not(.vn-tabs) .day-tab").find((t) => t.dataset.d === "2"));
    ok(!q(".vn-tabs") && !q(".vn-bar") && !q(".vn-row-label"), "会場を分けていない日は2段目も見出しもなし");
    // 回転がなくても、会場を分けた日を消すときは確かめる
    App.A["day-add"](); App.A["vn-split"](); e = App.ev();
    const dN = Math.max(...e.practice.venues.map((v) => v.day));
    App.A["day-del"]({ dataset: { d: String(dN) } });
    ok(!!q('[data-action="day-del-yes"]') && /会場の分け方も消えます/.test(q(".confirm").textContent) && Core.venuesOf(App.ev(), dN).length === 2, "会場を分けた日は、回転がなくても消す前に確かめる");
    click(q('[data-action="day-del-yes"]'));
    ok(!Core.venuesOf(App.ev(), dN).length, "消すと、その日の会場も消える");
    // 会場を分ける欄をたたむ・開く
    App.ui.tab = "players"; App.render();
    click(qa('[data-action="vn-day"]').find((b) => b.dataset.d === "1"));
    ok(q("details.vn-card").open, "会場を分ける欄は開いている");
    click(q('details.vn-card > summary'));
    ok(!q("details.vn-card").open && /1日目: /.test(q("details.vn-card > summary").textContent), "たたむと閉じて、会場の名前だけ見える: " + q("details.vn-card > summary").textContent);
    App.render();
    ok(!q("details.vn-card").open, "描き直してもたたんだまま");
    App.A["side-venues"]();
    ok(q("details.vn-card").open, "左のメニューの「会場を分ける」で開く");
    click(q('details.vn-card > summary')); click(q('details.vn-card > summary'));
    ok(q("details.vn-card").open, "もう一度押すと開く");
    App.ui.tab = "rounds"; App.render();
    ok(errs.length === 0, "画面のエラーなし " + errs.join(" | "));
  } catch (x) { ng++; console.log("ERR", x.stack); }
  console.log(ng ? `NG ${ng}` : "エラーなし");
  process.exit(ng ? 1 : 0);
}, 1500);
