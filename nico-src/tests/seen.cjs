// 選手コードで見た試合(12/26): ログイン中の選手のはじめの画面の一覧・コードがあればいつもどおり・なければ見るだけ(点数・コート・試合開始を送らない)
// ・読み込み直し・はじめの画面へ・一覧から外す・試合が消えたとき・大会運営・ゲスト・SQL を流す前
// jsdom で動かす: node tests/prepare.mjs のあと JSDOM=…/node_modules/jsdom node tests/seen.cjs [tests/site/clear/cloud.html]
const jsd = require(process.env.JSDOM || "jsdom"), fs = require("fs"), path = require("path");
const page = process.argv[2] || path.join(__dirname, "site", "clear", "cloud.html");
const mock = fs.readFileSync(path.join(__dirname, "mock-supabase.js"), "utf8");
const html = fs.readFileSync(page, "utf8").replace(/<script src="\/mock-supabase\.js"><\/script>/, () => `<script>${mock}</script>`);
if (!/__mockdb/.test(html)) { console.log("NG  偽の Supabase が入ったページではありません(node tests/prepare.mjs で作った cloud.html を渡す)"); process.exit(1); }
const errs = [];
let ng = 0;
const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const BASE = "http://localhost/clear/cloud.html";
const PLAYER = { user: { id: "u-5", email: "p@example.com" } }, TEACHER = { user: { id: "u-1", email: "t@example.com" } };
/* 1つの画面(タブ)を開く。db・ログイン・このタブの控え(sessionStorage)を渡す */
function open({ url = BASE, db, sess, ss = {}, ls = {} }) {
  const vc = new jsd.VirtualConsole();
  vc.on("jsdomError", (e) => { const s = String((e && e.message) || e); if (!/parse CSS|Not implemented/.test(s)) errs.push(s.slice(0, 300)); });
  const nav = [];
  const dom = new jsd.JSDOM(html, { runScripts: "dangerously", pretendToBeVisual: true, url, virtualConsole: vc,
    beforeParse(w) {
      w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
      w.scrollTo = () => {}; w.scrollBy = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {}; w.print = () => {}; w.confirm = () => true;
      w.CSS = { escape: (s) => String(s).replace(/["\\]/g, "\\$&"), supports: () => true };
      w.localStorage.clear(); w.sessionStorage.clear();
      w.localStorage.setItem("nico-welcome-off", "1");
      if (db) w.localStorage.setItem("__mockdb", JSON.stringify(db));
      if (sess) w.localStorage.setItem("__mocksess", JSON.stringify(sess));
      Object.entries(ls).forEach(([k, v]) => w.localStorage.setItem(k, v));
      Object.entries(ss).forEach(([k, v]) => w.sessionStorage.setItem(k, v));
      // 呼んだサーバーの関数を全部控える(見るだけのときに書きこむ関数を呼んでいないか)
      let real = null;
      Object.defineProperty(w, "supabase", { configurable: true, get: () => real, set(v) { real = { createClient: (...a) => { const c = v.createClient(...a), rpc = c.rpc.bind(c); c.rpc = (fn, args) => { w.__rpc.push(fn); return rpc(fn, args); }; return c; } }; } });
      w.__rpc = [];
      w.__nav = nav;
      // 20秒ごとの読み直しは、テストから呼ぶ
      const si = w.setInterval.bind(w);
      w.setInterval = (f, ms, ...a) => { if (ms === 20000) w.__poll = f; return si(f, ms, ...a); };
    } });
  return dom.window;
}
const until = async (f, ms = 4000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (f()) return true; } catch (x) {} await sleep(40); } return false; };
const click = (w, el) => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
const txt = (w) => w.document.getElementById("app").textContent + (w.document.getElementById("toast") || {}).textContent;
const dbOf = (w) => JSON.parse(JSON.stringify(w.__mockdb));
const WRITES = ["share_score", "share_court", "share_live", "coach_add_players", "share_get"];

(async () => {
  try {
    // ---- 主催(先生): 練習試合(結果入り)と大会の見本を作り、選手用コードを出す ----
    let w = open({ sess: TEACHER });
    ok(await until(() => w.App && w.document.querySelector(".make-grid")), "先生: はじめの画面");
    ok(!w.document.querySelector(".seen-list"), "先生: 自分の画面には「選手コードで見た試合」が出ない(まだ何も見ていない)");
    w.App.askOk = () => true;
    await w.App.A.sample({ dataset: { type: "demo" } });
    const pe = w.App.ev();
    pe.name = "春の練習試合";
    w.App.commit && w.App.commit();
    await w.App.A["sample-taikai"]({ dataset: {} });
    await sleep(300);
    const evs = Object.values(w.App.events());
    const shell = evs.find((x) => x.tkShell);
    ok(!!pe.practice.rounds.length && !!shell, `先生: 練習試合(${pe.practice.rounds.length}回転)と大会を作った`);
    await until(() => w.__mockdb.events.length >= evs.length, 3000);
    let db = dbOf(w);
    // 保存が届いていない分は入れておく(サーバーの中身だけを使うテスト)
    evs.forEach((x) => { const r = db.events.find((y) => y.user_id === "u-1" && y.id === x.id); if (r) r.data = JSON.parse(JSON.stringify(x)); else db.events.push({ user_id: "u-1", id: x.id, data: JSON.parse(JSON.stringify(x)), rev: 0 }); });
    db.shares.push({ code: "11112222", user_id: "u-1", event_id: pe.id, enabled: true }, { code: "33334444", user_id: "u-1", event_id: shell.id, enabled: true });
    w.close();

    // ---- 選手(ログイン中): 選手用コードで入ると、サーバーが覚える ----
    w = open({ url: BASE + "?code=11112222", db, sess: PLAYER });
    ok(await until(() => w.document.querySelector(".pmatch")), "選手: ?code= でいつもの選手の画面");
    await w.Cloud.client.rpc("share_get", { p_code: "33334444" });
    db = dbOf(w);
    ok((db.seen || []).filter((x) => x.user_id === "u-5").length === 2, "選手: 入った試合を2つ覚えた(練習試合・大会)");
    w.close();
    // 主催が自分のコードで開いても覚えない
    w = open({ url: BASE + "?code=11112222", db, sess: TEACHER });
    await until(() => w.document.querySelector(".pmatch"));
    ok(!(dbOf(w).seen || []).some((x) => x.user_id === "u-1"), "主催が自分の選手用コードで開いても、一覧には入らない");
    w.close();

    // ---- はじめの画面の一覧(コードがまだ使える) ----
    w = open({ db, sess: PLAYER });
    ok(await until(() => w.document.querySelector(".seen-list .event-card")), "選手: はじめの画面に「選手コードで見た試合」");
    let cards = [...w.document.querySelectorAll(".seen-list .event-card")];
    ok(cards.length === 2, "カードが2枚: " + cards.map((c) => c.textContent.replace(/\s+/g, " ").trim()).join(" / "));
    const pc = cards.find((c) => /練習試合/.test(c.querySelector(".chip").textContent)), tc = cards.find((c) => /大会運営/.test(c.querySelector(".chip").textContent));
    ok(pc && /春の練習試合/.test(pc.querySelector(".event-name").textContent) && new RegExp(`${pe.players.length}人`).test(pc.textContent), "練習試合のカード: 名前・人数");
    ok(tc && /\d+種目/.test(tc.textContent), "大会のカード: 種目の数");
    ok(cards.every((c) => /一覧から外す/.test(c.querySelector(".event-del").textContent)), "カードに「一覧から外す」");
    ok(!/ランク|レベル/.test(w.document.querySelector(".seen-list").textContent), "ランクの字は出ない");
    const h3 = [...w.document.querySelectorAll("h3")].map((x) => x.textContent);
    ok(h3.includes("選手コードで見た試合") && (!h3.includes("続きから") || h3.indexOf("続きから") < h3.indexOf("選手コードで見た試合")), "見出しは「続きから」のあと: " + h3.join(" / "));
    // 描き直しのたびには読まない
    const n0 = w.__rpc.filter((f) => f === "seen_list").length;
    for (let i = 0; i < 5; i++) w.App.render();
    await sleep(150);
    ok(n0 === 1 && w.__rpc.filter((f) => f === "seen_list").length === n0, `開いたときに1回だけ読む・描き直しでは読み直さない(${n0}回)`);
    // コードがあるカード → いつもどおり(点数が入れられる)。描き直したので、カードは探し直す
    click(w, [...w.document.querySelectorAll(".seen-list .event-card")].find((c) => /春の練習試合/.test(c.textContent)).querySelector(".event-open"));
    ok(await until(() => w.document.querySelector(".pmatch")), "コードがあるカード: 選手の画面が開く");
    ok(!!w.document.querySelector(".sh-court") && !!w.document.querySelector('.pm-mid[data-sh="edit"]') && !w.document.querySelector(".sh-ro"), "いつもどおり: コート・点数の欄がある・見るだけの知らせなし");
    ok(/[?&]code=11112222/.test(w.location.search) && !w.sessionStorage.getItem("nico-seen"), "URL は ?code= (見るだけの控えはない)");
    // いつもどおり点数が入れられる(share_score が呼ばれる)
    {
      const D = w.document, mid = D.querySelector('.pm-mid[data-sh="edit"]');
      click(w, mid);
      const ins = [...D.querySelectorAll(".pm-extra .score")];
      ins[0].value = "15"; ins[0].dispatchEvent(new w.Event("input", { bubbles: true }));
      ins[1].value = "3"; ins[1].dispatchEvent(new w.Event("input", { bubbles: true }));
      click(w, D.querySelector('.pm-extra [data-sh="save"]'));
      click(w, D.querySelector('.sh-confirm [data-sh="yes"]'));
      ok(await until(() => w.__rpc.includes("share_score") && /記録しました/.test(D.getElementById("toast").textContent)), "いつもどおり: 点数を記録できる(share_score)");
    }
    w.close();

    // ---- コードが使えなくなった(主催がコードを止めた) → 見るだけ ----
    db.shares.forEach((s) => (s.enabled = false));
    w = open({ db, sess: PLAYER });
    ok(await until(() => w.document.querySelectorAll(".seen-list .event-card").length === 2), "コードを止めても一覧に残る");
    const before = JSON.stringify(dbOf(w).events);
    click(w, [...w.document.querySelectorAll(".seen-list .event-card")].find((c) => /練習試合/.test(c.querySelector(".chip").textContent)).querySelector(".event-open"));
    ok(await until(() => w.document.querySelector(".pmatch")), "コードがないカード: 見るだけで開く");
    const D = w.document;
    ok(D.querySelector(".sh-ro") && D.querySelector(".sh-ro").textContent === "見るだけです。コードの期限が切れたか、顧問・コーチがコードを変えたので、点数は入れられません。", "上に「見るだけです…」");
    ok(!D.querySelector(".sh-court") && !D.querySelector('[data-sh="live"]') && !D.querySelector('[data-sh="edit"]') && !D.querySelector(".pm-extra .score"), "コート番号・試合開始・点数の入力がない");
    ok(!D.querySelector('[data-sh="leave"]') && !!D.querySelector('[data-sh="home"]'), "「コードを入れ直す」なし・「はじめの画面へ」あり");
    ok(!/ランク|レベル/.test(txt(w)), "ランクの字は出ない");
    ok(/春の練習試合/.test(D.querySelector(".hero-name").textContent), "試合の名前");
    ok(w.location.hash === "#seen" && !/code=/.test(w.location.search) && !w.sessionStorage.getItem("sumatch-code"), "URL は #seen(コードは付けない)");
    // 見るだけで使える機能: 結果の表・勝率・名前で探す・PDF
    click(w, D.querySelector('[data-sh="sview"][data-v="sheet"]'));
    ok(!!D.querySelector(".sh-sheet table"), "結果の表が見られる");
    let printed = "";
    w.ppPrint = (h) => (printed = h);
    click(w, D.querySelector('[data-sh="pdf"]'));
    ok(/春の練習試合/.test(printed) && !/ランク/.test(printed), "PDFで保存が動く");
    click(w, D.querySelector('[data-sh="sview"][data-v="win"]'));
    ok(!!D.querySelector(".wr-table") || /勝率/.test(txt(w)), "勝率が見られる");
    click(w, D.querySelector('[data-sh="sview"][data-v="list"]'));
    const p0 = pe.players[0].name;
    const qi = D.getElementById("sh-q"); qi.value = p0; qi.dispatchEvent(new w.Event("input", { bubbles: true }));
    const shown = [...D.querySelectorAll(".pmatch")];
    ok(shown.length > 0 && shown.every((m) => m.textContent.replace(/\s+/g, "").includes(p0.replace(/\s+/g, ""))), `名前で探せる(${p0}: ${shown.length}試合)`);
    ok(w.localStorage.getItem(`nico-me:s:u-1:${pe.id}`) === p0, "探した名前は主催と試合ごとに覚える(コードなし)");
    // 20秒ごとの読み直しも seen_get。主催が点数を入れたら映る
    {
      const r0 = w.__mockdb.events.find((r) => r.id === pe.id).data.practice.rounds.slice(-1)[0], m0 = r0.matches[0], keep = JSON.stringify(m0);
      m0.g = [[15, 7], [15, 9]]; m0.win = null;
      qi.value = ""; qi.dispatchEvent(new w.Event("input", { bubbles: true })); D.activeElement && D.activeElement.blur && D.activeElement.blur();
      const k = w.__rpc.filter((f) => f === "seen_get").length;
      ok(typeof w.__poll === "function", "20秒ごとの読み直しがある");
      w.__poll();
      ok(await until(() => w.__rpc.filter((f) => f === "seen_get").length === k + 1), "20秒ごとの読み直しは seen_get");
      ok(await until(() => [...D.querySelectorAll(".pmatch")].some((x) => /15-7|15\s*-\s*7/.test(x.textContent.replace(/\s+/g, "")))), "主催が入れた点数が映る(15-7)");
      r0.matches[0] = JSON.parse(keep); // テストで変えた分を戻す
    }
    // 書きこむ関数を呼んでいない。読むのは seen_get
    ok(w.__rpc.includes("seen_get") && !w.__rpc.some((f) => WRITES.includes(f)), "呼んだ関数: " + [...new Set(w.__rpc)].join(","));
    ok(JSON.stringify(dbOf(w).events) === before, "サーバーの試合は変わっていない");
    // 20秒ごとの読み直しも seen_get
    const ss = w.sessionStorage.getItem("nico-seen");
    ok(ss && JSON.parse(ss).owner === "u-1" && JSON.parse(ss).event === pe.id, "このタブに控え(nico-seen)");
    const href = w.location.href;
    w.close();

    // ---- 読み込み直し: 同じ見るだけの画面 ----
    w = open({ url: href, db, sess: PLAYER, ss: { "nico-seen": ss }, ls: { [`nico-me:s:u-1:${pe.id}`]: p0 } }); // 端末の控え(localStorage)は読み込み直しでも残る
    ok(await until(() => w.document.querySelector(".pmatch") && w.document.querySelector(".sh-ro")), "読み込み直しても見るだけの画面に戻る");
    ok(!w.document.querySelector(".sh-court") && !w.document.querySelector('[data-sh="edit"]'), "読み込み直しても点数・コートは入れられない");
    ok(w.document.getElementById("sh-q").value === p0, "探した名前も戻る");
    // はじめの画面へ → 控えを消す
    click(w, w.document.querySelector('.nav [data-sh="home"]'));
    ok(!w.sessionStorage.getItem("nico-seen"), "「はじめの画面へ」で控えを消す");
    w.close();
    // 控えが残っていても、#seen でなければ はじめの画面(ふつうに開いたとき)
    w = open({ db, sess: PLAYER, ss: { "nico-seen": ss } });
    ok(await until(() => w.document.querySelector(".seen-list")) && !w.document.querySelector(".sh-ro"), "ふつうに開くと はじめの画面(控えに引っぱられない)");
    w.close();
    // ?code= のリンクは、控えより先
    db.shares.find((s) => s.code === "33334444").enabled = true;
    w = open({ url: BASE + "?code=33334444#seen", db, sess: PLAYER, ss: { "nico-seen": ss } });
    ok(await until(() => w.document.querySelector(".tks")), "?code= のリンクは、見るだけの控えがあっても その試合を開く");
    ok(!w.document.querySelector(".sh-ro") && !w.sessionStorage.getItem("nico-seen"), "そのとき控えは消える");
    w.close();
    // #seen でも控えがなければ はじめの画面
    w = open({ url: BASE + "#seen", db, sess: PLAYER });
    ok(await until(() => w.document.querySelector(".seen-list")) && !w.document.querySelector(".sh-ro") && w.location.hash === "", "#seen だけ(控えなし)は はじめの画面");
    w.close();
    db.shares.find((s) => s.code === "33334444").enabled = false;

    // ---- 大会運営の見るだけ ----
    w = open({ db, sess: PLAYER });
    await until(() => w.document.querySelectorAll(".seen-list .event-card").length === 2);
    click(w, [...w.document.querySelectorAll(".seen-list .event-card")].find((c) => /大会運営/.test(c.querySelector(".chip").textContent)).querySelector(".event-open"));
    ok(await until(() => w.document.querySelector(".tks")), "大会: 見るだけで開く");
    ok(!!w.document.querySelector(".sh-ro") && !w.document.querySelector('[data-sh="leave"]'), "大会: 上に「見るだけです…」・「コードを入れ直す」なし");
    ok(w.document.querySelectorAll(".tk-tabs .tab").length >= 2 && !/ランク|レベル/.test(txt(w)), "大会: 種目のタブ・ランクなし");
    const tq = w.document.getElementById("tks-q"); tq.value = "a"; tq.dispatchEvent(new w.Event("input", { bubbles: true }));
    ok(!!w.document.querySelector('.tk-tabs [data-tk="me"]'), "大会: 名前で探せる");
    ok(!w.__rpc.some((f) => WRITES.includes(f)), "大会: 書きこむ関数を呼んでいない");
    w.close();

    // ---- 試合が消された → 見られなくなった ----
    const db2 = JSON.parse(JSON.stringify(db));
    db2.events = db2.events.filter((r) => r.id !== pe.id);
    w = open({ url: BASE + "#seen", db: db2, sess: PLAYER, ss: { "nico-seen": ss } });
    ok(await until(() => /この試合は見られなくなりました\(試合が消されたなど\)。/.test(txt(w))), "試合が消されたら「この試合は見られなくなりました…」");
    ok(!w.document.querySelector("#sh-form") && !!w.document.querySelector('.sh-seen-msg [data-sh="home"]'), "コードの入力欄は出さない・はじめの画面へ戻れる");
    w.close();
    w = open({ db: db2, sess: PLAYER });
    await sleep(400);
    ok(w.document.querySelectorAll(".seen-list .event-card").length === 1, "消された試合は一覧に出ない");
    w.close();

    // ---- 一覧から外す ----
    w = open({ db, sess: PLAYER });
    await until(() => w.document.querySelectorAll(".seen-list .event-card").length === 2);
    let pcard = () => [...w.document.querySelectorAll(".seen-list .event-card")].find((c) => /春の練習試合/.test(c.textContent));
    click(w, pcard().querySelector(".event-del"));
    ok(/「春の練習試合」を一覧から外しますか？/.test(pcard().textContent) && /試合は消えません。もう一度入るには選手コードが要ります。/.test(pcard().textContent), "外す前に確かめる");
    click(w, pcard().querySelector('[data-action="seen-del-no"]'));
    ok(!pcard().classList.contains("is-confirm"), "やめる で元に戻る");
    click(w, pcard().querySelector(".event-del"));
    click(w, pcard().querySelector('[data-action="seen-del-yes"]'));
    ok(await until(() => w.document.querySelectorAll(".seen-list .event-card").length === 1), "外す で一覧から消える");
    ok(!dbOf(w).seen.some((x) => x.user_id === "u-5" && x.event_id === pe.id) && dbOf(w).events.some((r) => r.id === pe.id), "サーバーの一覧からも消える(試合は消えない)");
    w.close();

    // ---- ゲスト・SQL を流す前・何も見ていない ----
    w = open({ db, ls: { "clear-guest": "1" } });
    ok(await until(() => w.document.querySelector(".make-grid")), "ゲスト: はじめの画面");
    await sleep(300);
    ok(!w.document.querySelector(".seen-list") && !w.__rpc.includes("seen_list"), "ゲストには出さない(読みにも行かない)");
    w.close();
    w = open({ db, sess: PLAYER, ls: { __noseen: "1" } });
    ok(await until(() => w.document.querySelector(".make-grid")), "SQL を流す前: はじめの画面");
    await sleep(400);
    ok(w.__rpc.includes("seen_list") && !w.document.querySelector(".seen-list") && !/エラー|うまくいきません/.test(txt(w)), "SQL を流す前は何も出さない(知らせも出さない)");
    w.close();
    w = open({ db, sess: { user: { id: "u-7", email: "q@example.com" } } });
    ok(await until(() => w.document.querySelector(".make-grid")), "何も見ていない人: はじめの画面");
    await sleep(400);
    ok(!w.document.querySelector(".seen-list"), "一覧が空なら何も出さない");
    w.close();
    // 電波がないとき(関数が例外)
    w = open({ db, sess: PLAYER, ls: {} });
    await until(() => w.Cloud && w.Cloud.client);
    { const rpc = w.Cloud.client.rpc; w.Cloud.client.rpc = (fn, a) => (fn === "seen_list" ? Promise.reject(new Error("Failed to fetch")) : rpc(fn, a)); }
    await until(() => w.document.querySelector(".make-grid"));
    await sleep(400);
    ok(!w.document.querySelector(".seen-list"), "読めないとき(例外)も何も出さない");
    w.close();
  } catch (x) {
    ng++;
    console.log("ERR", x.stack);
  }
  ok(errs.length === 0, "エラーなし " + errs.slice(0, 3).join(" / "));
  console.log(ng ? `NG ${ng}` : "エラーなし");
  process.exit(ng ? 1 : 0);
})();
