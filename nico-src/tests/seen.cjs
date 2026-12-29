// 選手コードで見た試合(12/26): ログイン中の選手のはじめの画面の一覧・コードがあればいつもどおり・なければ見るだけ(点数・コート・試合開始を送らない)
// ・読み込み直し・はじめの画面へ・一覧から外す・試合が消えたとき・大会運営・ゲスト・SQL を流す前
// ・(2回目)コードが切れたら見るだけへ(カードから・QRコードの20秒ごとの読み直しから)・止めたコードも見るだけで見られる・作り直したコードは見るだけも不可(12/27)・主催/共同の顧問・コーチは出さない
//   ・ログインが切れた #seen・置き場所は「試合コードで参加」のすぐ下・外す確かめは画面を移ると閉じる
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
function open({ url = BASE, db, sess, ss = {}, ls = {}, over = null, noSess = false }) {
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
      Object.defineProperty(w, "supabase", { configurable: true, get: () => real, set(v) { real = { createClient: (...a) => { const c = v.createClient(...a), rpc = c.rpc.bind(c); c.rpc = (fn, args) => { w.__rpc.push(fn); return over && over[fn] ? Promise.resolve(over[fn](args)) : rpc(fn, args); };
        if (noSess) c.auth.getSession = async () => ({ data: { session: null } }); // ログインが切れた(期限切れ)
        return c; } }; } });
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
    // 主催・共同の顧問・コーチは、記録が残っていても seen_list に出ない(SQL と同じ)。画面でも自分の試合・共同開催の試合は外す
    {
      const dc = JSON.parse(JSON.stringify(db));
      dc.event_coaches.push({ owner: "u-1", event_id: pe.id, coach: "u-2" });
      dc.seen = (dc.seen || []).concat([{ user_id: "u-1", owner: "u-1", event_id: pe.id, code: "11112222", at: 1 }, { user_id: "u-2", owner: "u-1", event_id: pe.id, code: "11112222", at: 1 }]);
      for (const sess of [TEACHER, { user: { id: "u-2", email: "c@example.com" } }]) {
        w = open({ db: dc, sess });
        await until(() => w.Cloud && w.Cloud.client && w.document.querySelector(".make-grid"));
        const r = await w.Cloud.client.rpc("seen_list");
        ok(Array.isArray(r.data) && r.data.length === 0, `${sess.user.id}: 主催・共同の顧問・コーチには seen_list が空`);
        w.close();
      }
      const fake = () => ({ data: [{ owner: "u-1", event: pe.id, kind: "practice", name: "春の練習試合", players: 3, seenCode: "11112222" }, { owner: "u-9", event: "ev-other", kind: "practice", name: "よその練習試合", players: 4, seenCode: "99990000" }], error: null });
      w = open({ db: dc, sess: TEACHER, over: { seen_list: fake } });
      ok(await until(() => w.document.querySelectorAll(".seen-list .event-card").length === 1), "主催: サーバーが返しても、自分の試合は出さない(よその試合だけ)");
      ok(/よその練習試合/.test(w.document.querySelector(".seen-list").textContent) && !/春の練習試合/.test(w.document.querySelector(".seen-list").textContent), "主催: 出るのは よその練習試合 だけ");
      w.close();
      w = open({ db: dc, sess: { user: { id: "u-2", email: "c@example.com" } }, over: { seen_list: fake } });
      ok(await until(() => w.App && w.App.Store.foreign(pe.id) && w.document.querySelectorAll(".seen-list .event-card").length === 1), "共同の顧問・コーチ: 共同開催で入っている試合(同じ主催)は出さない");
      ok(/続きから/.test(w.document.getElementById("app").textContent) && !/春の練習試合/.test(w.document.querySelector(".seen-list").textContent), "共同の顧問・コーチ: 「続きから」にだけ出る");
      w.close();
    }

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
    {
      const sec = w.document.querySelector(".seen-list"), prev = sec.previousElementSibling;
      ok(prev && prev.matches('[data-action="join-code"]') && /選手用コードで参加\(選手の方\)/.test(prev.textContent), "置き場所は「選手用コードで参加(選手の方)」のすぐ下");
    }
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
      await until(() => D.querySelector('.sh-confirm [data-sh="yes"]')); // 確かめの画面は少しあとに出ることがある(電波なしの点数の確認のあと)
      click(w, D.querySelector('.sh-confirm [data-sh="yes"]'));
      ok(await until(() => w.__rpc.includes("share_score") && /記録しました/.test(D.getElementById("toast").textContent)), "いつもどおり: 点数を記録できる(share_score)");
    }
    w.close();

    const db0 = JSON.parse(JSON.stringify(db)); // コードがまだ使えるときの控え
    // ---- コードが使えなくなった(主催がコードを止めた・試合の日から1か月たった) → 見るだけ ----
    db.shares.find((s) => s.code === "11112222").enabled = false; // 止めた(前に入った人は見るだけで見られる。12/27)
    db.shares.find((s) => s.code === "33334444").expired = true; // 1か月たった
    w = open({ db, sess: PLAYER });
    ok(await until(() => w.document.querySelectorAll(".seen-list .event-card").length === 2), "止めても・1か月たっても一覧に残る");
    {
      const r = await w.Cloud.client.rpc("seen_list"), x = r.data.find((y) => y.event === pe.id), y = r.data.find((z) => z.event === shell.id);
      ok(x && !x.code && x.seenCode === "11112222" && y && !y.code && y.seenCode === "33334444", "seen_list: code は使えるときだけ・seenCode は最後に入ったコード");
    }
    const before = JSON.stringify(dbOf(w).events);
    click(w, [...w.document.querySelectorAll(".seen-list .event-card")].find((c) => /練習試合/.test(c.querySelector(".chip").textContent)).querySelector(".event-open"));
    ok(await until(() => w.document.querySelector(".pmatch")), "コードがないカード: 見るだけで開く");
    const D = w.document;
    ok(D.querySelector(".sh-ro") && D.querySelector(".sh-ro").textContent === "見るだけです。コードの期限が切れたか、顧問・コーチがコードを止めたので、点数は入れられません。", "上に「見るだけです…」");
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
    ok(!Object.keys(w.localStorage).some((k) => k.startsWith("nico-me:")), "探した名前は端末に覚えない(12/28 待ち時間の目安を消した)");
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
    ok(w.document.getElementById("sh-q").value === "", "前に覚えた名前が端末に残っていても、名前の欄には入れない");
    // はじめの画面へ → 控えを消す
    click(w, w.document.querySelector('.nav [data-sh="home"]'));
    ok(!w.sessionStorage.getItem("nico-seen"), "「はじめの画面へ」で控えを消す");
    w.close();
    // 控えが残っていても、#seen でなければ はじめの画面(ふつうに開いたとき)
    w = open({ db, sess: PLAYER, ss: { "nico-seen": ss } });
    ok(await until(() => w.document.querySelector(".seen-list")) && !w.document.querySelector(".sh-ro"), "ふつうに開くと はじめの画面(控えに引っぱられない)");
    w.close();
    // ?code= のリンクは、控えより先
    db.shares.find((s) => s.code === "33334444").expired = false;
    w = open({ url: BASE + "?code=33334444#seen", db, sess: PLAYER, ss: { "nico-seen": ss } });
    ok(await until(() => w.document.querySelector(".tks")), "?code= のリンクは、見るだけの控えがあっても その試合を開く");
    ok(!w.document.querySelector(".sh-ro") && !w.sessionStorage.getItem("nico-seen"), "そのとき控えは消える");
    w.close();
    // #seen でも控えがなければ はじめの画面
    w = open({ url: BASE + "#seen", db, sess: PLAYER });
    ok(await until(() => w.document.querySelector(".seen-list")) && !w.document.querySelector(".sh-ro") && w.location.hash === "", "#seen だけ(控えなし)は はじめの画面");
    w.close();
    db.shares.find((s) => s.code === "33334444").expired = true;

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
    ok(await until(() => /この試合は見られなくなりました\(顧問・コーチが新しいコードにした・試合が消されたなど\)。/.test(txt(w))), "試合が消されたら「この試合は見られなくなりました…」");
    ok(!w.document.querySelector("#sh-form") && !!w.document.querySelector('.sh-seen-msg [data-sh="home"]'), "コードの入力欄は出さない・はじめの画面へ戻れる");
    w.close();
    w = open({ db: db2, sess: PLAYER });
    await sleep(400);
    ok(w.document.querySelectorAll(".seen-list .event-card").length === 1, "消された試合は一覧に出ない");
    w.close();

    // ---- 主催が新しいコードにした → 前のコードで入った人は一覧に出ない・見るだけも見られない(security-1226) ----
    {
      const d3 = JSON.parse(JSON.stringify(db));
      d3.shares.find((x) => x.event_id === pe.id).code = "55556666";
      w = open({ db: d3, sess: PLAYER });
      ok(await until(() => w.document.querySelectorAll(".seen-list .event-card").length === 1), "新しいコードにした試合は一覧に出ない(大会だけ)");
      ok(!/春の練習試合/.test(w.document.querySelector(".seen-list").textContent), "新しいコードにした練習試合のカードはない");
      const g = await w.Cloud.client.rpc("seen_get", { p_owner: "u-1", p_event: pe.id });
      ok(g.data === null, "新しいコードにした試合は seen_get も null");
      w.close();
      w = open({ url: BASE + "#seen", db: d3, sess: PLAYER, ss: { "nico-seen": ss } });
      ok(await until(() => /この試合は見られなくなりました\(顧問・コーチが新しいコードにした・試合が消されたなど\)。/.test(txt(w))), "新しいコードにした試合を読み込み直すと「見られなくなりました」");
      ok(!w.document.querySelector(".pmatch") && !w.document.querySelector(".sh-ro"), "新しいコードにした試合は見るだけでも出ない");
      w.close();
    }

    // ---- カードを押すまでにコードが切れた → 見るだけで開く / 新しいコードにしていたら いつもの知らせ ----
    {
      w = open({ db: db0, sess: PLAYER });
      ok(await until(() => w.document.querySelectorAll(".seen-list .event-card").length === 2), "コードが使えるときの一覧");
      w.__mockdb.shares.find((x) => x.event_id === pe.id).enabled = false; // 一覧を出したあとで、主催がコードを止めた
      click(w, [...w.document.querySelectorAll(".seen-list .event-card")].find((c) => /春の練習試合/.test(c.textContent)).querySelector(".event-open"));
      ok(await until(() => w.document.querySelector(".pmatch") && w.document.querySelector(".sh-ro")), "カード: コードが切れていたら、見るだけで開く");
      ok(!w.document.querySelector("#sh-form") && !w.document.querySelector(".sh-court") && w.location.hash === "#seen", "カード: コードの入力欄は出ない・#seen");
      ok(w.__rpc.filter((f) => f === "seen_list").length === 1, "カード: seen_list は読み直さない(カードの試合を使う)");
      w.close();
      w = open({ db: db0, sess: PLAYER });
      await until(() => w.document.querySelectorAll(".seen-list .event-card").length === 2);
      w.__mockdb.shares.find((x) => x.event_id === pe.id).code = "77778888"; // 一覧を出したあとで、主催が新しいコードにした
      click(w, [...w.document.querySelectorAll(".seen-list .event-card")].find((c) => /春の練習試合/.test(c.textContent)).querySelector(".event-open"));
      ok(await until(() => w.document.querySelector("#sh-form") && /このコードは使えなくなりました/.test(txt(w))), "カード: 新しいコードにしていたら、いつもの「このコードは使えなくなりました」");
      ok(!w.document.querySelector(".sh-ro") && !w.document.querySelector(".pmatch") && w.location.hash !== "#seen" && !w.sessionStorage.getItem("nico-seen"), "カード: 新しいコードにしていたら見るだけにしない(控えも残さない)");
      ok(w.__rpc.includes("seen_get") && !w.__rpc.some((f) => WRITES.slice(0, 4).includes(f)), "カード: 書きこむ関数は呼ばない");
      w.close();
    }

    // ---- QRコードで入っていて、20秒ごとの読み直しでコードが切れた ----
    {
      // ログイン中: seen_list を1回読んで、そのコードで入った試合を見るだけで開く
      w = open({ url: BASE + "?code=11112222", db: db0, sess: PLAYER });
      ok(await until(() => w.document.querySelector(".sh-court")), "QR: いつもの選手の画面");
      w.__mockdb.shares.find((x) => x.event_id === pe.id).enabled = false; // 止めた
      w.__poll();
      ok(await until(() => w.document.querySelector(".pmatch") && w.document.querySelector(".sh-ro")), "QR(ログイン中): コードが切れたら見るだけに切り替わる");
      ok(!w.document.querySelector(".sh-court") && !w.document.querySelector("#sh-form") && w.location.hash === "#seen" && !/code=/.test(w.location.search), "QR(ログイン中): コート・点数・入力欄なし・#seen");
      ok(w.__rpc.filter((f) => f === "seen_list").length === 1, "QR(ログイン中): seen_list は1回だけ");
      w.__poll();
      await sleep(200);
      ok(!!w.document.querySelector(".sh-ro") && w.__rpc.filter((f) => f === "seen_get").length >= 2, "QR(ログイン中): そのあとの読み直しは seen_get");
      w.close();
      // ログインしていない: 今までどおりの知らせ
      w = open({ url: BASE + "?code=11112222", db: db0 });
      ok(await until(() => w.document.querySelector(".sh-court")), "QR(ログインなし): いつもの選手の画面");
      w.__mockdb.shares.find((x) => x.event_id === pe.id).code = "77778888";
      w.__poll();
      ok(await until(() => /このコードは使えなくなりました\(顧問・コーチが止めたか、新しいコードにしたか、試合の日から1か月たちました\)。/.test(txt(w))), "QR(ログインなし): 今までどおり「このコードは使えなくなりました…」");
      ok(!w.document.querySelector(".sh-ro") && !w.__rpc.includes("seen_list") && !w.__rpc.includes("seen_get"), "QR(ログインなし): 見るだけにしない(seen_* を呼ばない)");
      w.close();
      // ログイン中でも、主催が新しいコードにしたら今までどおり
      w = open({ url: BASE + "?code=11112222", db: db0, sess: PLAYER });
      await until(() => w.document.querySelector(".sh-court"));
      w.__mockdb.shares.find((x) => x.event_id === pe.id).code = "77778888";
      w.__poll();
      ok(await until(() => /このコードは使えなくなりました/.test(txt(w))), "QR(ログイン中・新しいコード): 今までどおりの知らせ");
      ok(!w.document.querySelector(".sh-ro") && w.__rpc.filter((f) => f === "seen_list").length === 1, "QR(ログイン中・新しいコード): 見るだけにしない(seen_list は1回)");
      w.close();
    }

    // ---- ログインしていない・ログインが切れたまま #seen を開き直した ----
    for (const [nm, o] of [["ログインなし", {}], ["ログインが切れた", { sess: PLAYER, noSess: true }]]) {
      w = open(Object.assign({ url: BASE + "#seen", db, ss: { "nico-seen": ss } }, o));
      ok(await until(() => /ログインが切れています。ログインすると見られます。/.test(txt(w))), `${nm}: 「ログインが切れています。ログインすると見られます。」`);
      const box = w.document.querySelector(".sh-seen-msg");
      ok(box && box.querySelector('[data-sh="login"]') && box.querySelector('[data-sh="home"]') && !box.querySelector('[data-sh="reload"]'), `${nm}: ログインと はじめの画面へ のボタン(読み込み直しの繰り返しはない)`);
      ok(!w.__rpc.includes("seen_get"), `${nm}: seen_get は呼ばない`);
      click(w, box.querySelector('[data-sh="login"]'));
      ok(!w.sessionStorage.getItem("nico-seen") && w.location.hash !== "#seen" && w.sessionStorage.getItem("nico-want-login") === "1", `${nm}: ログインを押すと、控えと #seen を消して ログインの画面へ`);
      w.close();
    }

    // ---- 「一覧から外す」の確かめは、ほかの画面へ動くと閉じる・削除の確かめと同時に開かない ----
    {
      w = open({ db, sess: PLAYER });
      await until(() => w.document.querySelectorAll(".seen-list .event-card").length === 2);
      w.App.askOk = () => true;
      await w.App.A.sample({ dataset: { type: "demo" } });
      const mine = w.App.ev().id;
      w.App.A.home();
      ok(await until(() => w.document.querySelector(`.event-card [data-action="del-home"][data-id="${mine}"]`) && w.document.querySelectorAll(".seen-list .event-card").length === 2), "自分の試合(続きから)と一覧の両方がある");
      {
        const secs = [...w.document.querySelectorAll("#app section")], i = secs.findIndex((x) => x.classList.contains("seen-list")), j = secs.findIndex((x) => /^続きから/.test((x.querySelector("h3") || {}).textContent || ""));
        ok(i >= 0 && j >= 0 && i < j, "「選手コードで見た試合」は「続きから」より上");
      }
      const D = w.document, sdel = () => D.querySelector(".seen-list .event-del"), mconf = () => !!D.querySelector(`[data-action="del-home-yes"][data-id="${mine}"]`), sconf = () => !!D.querySelector(".seen-list .is-confirm");
      click(w, sdel());
      ok(sconf(), "外す確かめが開く");
      click(w, D.querySelector(`[data-action="del-home"][data-id="${mine}"]`));
      ok(mconf() && !sconf(), "削除の確かめを開くと、外す確かめは閉じる");
      click(w, sdel());
      ok(sconf() && !mconf(), "外す確かめを開くと、削除の確かめは閉じる");
      click(w, D.querySelector(`[data-action="open-event"][data-id="${mine}"]`));
      ok(await until(() => w.App.ui.view === "event"), "試合を開く");
      w.App.A.home();
      ok(await until(() => D.querySelectorAll(".seen-list .event-card").length === 2) && !sconf(), "試合を開いて戻ると、外す確かめは閉じている");
      click(w, sdel());
      ok(sconf(), "もう一度開く");
      w.dispatchEvent(new w.PopStateEvent("popstate", { state: { nico: "home" } }));
      await sleep(100);
      ok(!sconf(), "戻る(popstate)でも閉じる");
      w.close();
    }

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
