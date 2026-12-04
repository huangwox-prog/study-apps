// 共同開催: 顧問・コーチも主催と同じ画面で使える / ニックネーム必須 / 参加している顧問・コーチ / 顧問・コーチどうしの連絡 / 同時に変えたとき
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const srv = http.createServer((q, r) => { const f = path.join(__dirname, "site", q.url.split("?")[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": f.endsWith(".js") ? "text/javascript" : "text/html; charset=utf-8" }); r.end(d); }); }).listen(8779);
const U = "http://localhost:8779/clear/cloud.html";
let ng = 0;
const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
(async () => {
  const W = Number(process.argv[2] || 390);
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const ctx = await br.newContext({ viewport: { width: W, height: 844 } });
  const P = await ctx.newPage(); const errs = []; P.on("pageerror", (e) => errs.push(e.message));
  P.on("dialog", (d) => d.accept());
  const T = (ms = 300) => P.waitForTimeout(ms);
  const login = async (email, pw, wait = ".make-grid") => {
    await P.evaluate(() => localStorage.removeItem("__mocksess")); await P.goto(U); await P.waitForSelector("#auth-form");
    await P.fill("input[name=email]", email); await P.fill("input[name=password]", pw); await P.click("button[type=submit]");
    await P.waitForSelector(wait);
  };
  const db = () => P.evaluate(() => JSON.parse(localStorage.getItem("__mockdb")));
  const flush = () => P.evaluate(async () => { const S = App.Store, id = App.ev().id; clearTimeout(S.timers.get(id)); await S.flush(id); });
  const toastText = () => P.textContent("#toast");
  const shot = (n) => (process.env.SHOTS ? P.screenshot({ path: `${process.env.SHOTS}/${W}_${n}.png` }) : null);

  await P.goto(U); await P.evaluate(() => (localStorage.clear(), localStorage.setItem("__noapprove", "1")));

  // ---- ニックネーム(登録のときは必須)・アカウントの設定(ニックネーム・チーム・学校名) ----
  await P.goto(U); await P.waitForSelector("#auth-form");
  await P.click('[data-auth-go="signup"]');
  ok(await P.isVisible("input[name=nick]"), "新規登録: ニックネームの欄がある");
  await P.fill("input[name=email]", "new@example.com"); await P.fill("input[name=password]", "password9"); await P.click("button[type=submit]");
  await P.waitForSelector(".auth-msg.err"); ok((await P.textContent(".auth-msg")).includes("ニックネーム"), "新規登録: ニックネームが空だと登録できない");
  await P.fill("input[name=nick]", "やまだ"); await P.fill("input[name=password]", "password9"); await P.click("button[type=submit]"); await P.waitForSelector(".auth-msg.ok");
  ok((await P.evaluate(() => window.__lastSignUp && window.__lastSignUp.nickname)) === "やまだ", "新規登録: ニックネームを登録の情報に入れて送る");

  await login("n@example.com", "password3");
  ok(true, "前からいる人(ニックネームなし): 聞かれずに、そのままはじめの画面が出る");
  await P.click('[data-action="acct-menu"]'); await P.click('[data-action="acct-settings"]'); await P.waitForSelector('form[data-form="acct-set"]');
  ok(await P.isVisible("#set-team"), "アカウントの設定: ニックネームとチーム・学校名の欄がある");
  await shot("アカウントの設定");
  await P.fill("#set-nick", ""); await P.click('form[data-form="acct-set"] button[type=submit]'); await T();
  ok(!(await db()).profiles["u-3"] || !(await db()).profiles["u-3"].nickname, "アカウントの設定: ニックネームが空では保存しない");
  await P.fill("#set-nick", "  ほし  "); await P.fill("#set-team", "東高校 バドミントン部");
  await P.evaluate(() => App.render()); ok((await P.inputValue("#set-team")) === "東高校 バドミントン部", "アカウントの設定: 画面が描き直されても入力中の文字は消えない");
  await P.click('form[data-form="acct-set"] button[type=submit]'); await T();
  let pf = (await db()).profiles["u-3"];
  ok(pf.nickname === "ほし" && pf.team === "東高校 バドミントン部", "アカウントの設定: 保存できる(前後の空白は消す)");
  ok(!(await P.$('form[data-form="acct-set"]')), "アカウントの設定: 保存したら閉じる");
  ok((await P.textContent(".acct-on")).includes("ほし") || W <= 640, "ニックネーム: 上のログイン中に出る(PC)");
  await P.click('[data-action="acct-menu"]'); ok((await P.textContent(".acct-pop")).includes("東高校 バドミントン部"), "アカウントのメニューにチーム・学校名が出る");
  await P.click('[data-action="acct-settings"]'); await P.fill("#set-team", "途中まで"); await P.click('[data-action="acct-set-close"]');
  await P.click('[data-action="acct-menu"]'); await P.click('[data-action="acct-settings"]');
  ok((await P.inputValue("#set-team")) === "東高校 バドミントン部", "アカウントの設定: 保存せずに閉じたら、次に開くと保存した値にもどっている");
  await P.fill("#set-team", ""); await P.click('form[data-form="acct-set"] button[type=submit]'); await T();
  ok((await db()).profiles["u-3"].team == null, "アカウントの設定: チーム・学校名は空にもできる");
  // team.sql をまだ流していないとき
  await P.evaluate(() => localStorage.setItem("__noteam", "1")); await P.reload(); await P.waitForSelector(".make-grid");
  await P.click('[data-action="acct-menu"]'); await P.click('[data-action="acct-settings"]'); await P.fill("#set-nick", "ほしの"); await P.fill("#set-team", "東高");
  await P.click('form[data-form="acct-set"] button[type=submit]'); await T();
  ok((await db()).profiles["u-3"].nickname === "ほしの" && (await toastText()).includes("ニックネームは保存しました"), "SQL前: ニックネームだけ保存して、そう知らせる");
  await P.evaluate(() => localStorage.removeItem("__noteam"));
  // 主催・コーチのチーム名
  await P.evaluate(() => { const D = JSON.parse(localStorage.getItem("__mockdb")); D.profiles["u-1"].team = "西高"; D.profiles["u-2"].team = "北高"; localStorage.setItem("__mockdb", JSON.stringify(D)); });

  // ---- 主催の顧問・コーチ: 練習試合とコーチ用コード ----
  await login("t@example.com", "password1");
  await P.evaluate(() => App.A.sample({ dataset: { type: "practice" } })); await P.waitForSelector("#new-name"); await T(1000);
  const evId = await P.evaluate(() => App.ev().id);
  // 1人で続けて変えても「ほかの顧問・コーチが…」は出ない(読みこみで足される項目を、ほかの人の変更とまちがえない)
  await P.evaluate(() => { window.__t = []; new MutationObserver(() => window.__t.push(document.querySelector("#toast").textContent)).observe(document.querySelector("#toast"), { childList: true, characterData: true, subtree: true }); App.ui.tab = "rounds"; App.render(); });
  await P.click('[data-action="auto-pairs"]'); await T(200); await P.click('[data-action="all-single"]'); await T(900); await flush();
  await P.evaluate(() => { App.ev().players[0].level = 5; App.Store.save(App.ev()); }); await flush();
  ok(!(await P.evaluate(() => window.__t.some((x) => x.includes("ほかの顧問・コーチ")))), "主催1人: 続けて変えても『ほかの顧問・コーチが先に変えていた』は出ない");
  ok(await P.evaluate(() => App.ev().players.filter((p) => p.single).length > 0 && App.ev().players[0].level === 5), "主催1人: 変えた内容が消えない");
  await P.evaluate(() => { App.ui.tab = "players"; App.render(); });
  ok(!(await P.$(".members")), "主催だけのとき: 参加している顧問・コーチの欄は出ない");
  await P.click('[data-action="coach-open"]'); await P.waitForSelector('[data-action="coach-new"]');
  await P.click('[data-action="coach-new"]'); await P.waitForSelector(".share-code.coach");
  const code = (await P.textContent(".share-code.coach")).replace(/\D/g, "");
  await P.click('[data-action="share-close"]');

  // ---- コーチ: コードで入ると、主催と同じ画面で開く ----
  await login("c@example.com", "password2");
  await P.click('[data-action="coach-join-open"]'); await P.fill('form[data-form="coach-join"] input[name=code]', code); await P.click('form[data-form="coach-join"] button[type=submit]');
  await P.waitForSelector(".hero"); await T(600);
  ok(await P.evaluate((id) => App.ev() && App.ev().id === id, evId), "コーチ: 入るとその練習試合が開く");
  ok(await P.isVisible('[data-tab="rounds"], [data-action="tab"][data-tab="rounds"]') || (await P.$$("[data-tab]")).length >= 3, "コーチ: 主催と同じタブ(選手・対戦・成績)がある");
  ok((await P.textContent(".hero")).includes("共同開催・主催 たなか"), "コーチ: 『共同開催・主催 たなか』と出る");
  ok(!(await P.$('.hero [data-action="coach-open"]')), "コーチ: 顧問・コーチ用コードは出せない(主催だけ)");
  ok(!!(await P.$('.hero [data-action="share-open"]')), "コーチ: 選手用コード(QR)は見られる");
  await P.waitForSelector(".members"); const mem = await P.textContent(".members");
  ok(/主催\s*たなか\s*西高/.test(mem) && /顧問・コーチ\s*すずき\s*北高\s*\(あなた\)/.test(mem), "参加している顧問・コーチ: 主催 たなか と 顧問・コーチ すずき(あなた) " + mem.replace(/\s+/g, " "));
  ok(!(await P.$(".mem-x")), "コーチ: ほかの顧問・コーチを外すボタンは無い");
  await P.evaluate(() => scrollTo(0, 0)); await shot("コーチの上の部分");
  // 選手用コードを見る(作り直し・止めるは無い)
  await P.click('.hero [data-action="share-open"]'); await P.waitForSelector(".share-code"); await T(400);
  ok(/\d{4} \d{4}/.test(await P.textContent(".modal .share-code")), "コーチ: 選手用コードの番号が出る");
  ok(!(await P.$('.modal [data-action="share-new"]')) && !(await P.$('.modal [data-action="share-toggle"]')), "コーチ: 選手用コードの作り直し・止めるは無い");
  ok(!(await P.$('.modal [data-action="coach-new"]')), "コーチ: 選手用コードの画面にも顧問・コーチ用コードは出ない");
  await P.click('[data-action="share-close"]');
  // 選手を足す(主催と同じ欄)
  await P.evaluate(() => { App.ui.tab = "players"; App.render(); });
  await P.fill("#new-name", "北村 一"); await P.fill('form[data-form="add-player"] input[name="school"]', "北高"); await P.click('form[data-form="add-player"] button[type=submit]'); await T(200);
  await flush();
  let d = await db(); let row = d.events.find((r) => r.user_id === "u-1" && r.id === evId);
  ok(row.data.players.some((p) => p.name === "北村 一"), "コーチ: 足した選手が主催の試合(サーバー)に入る");
  ok(!d.events.some((r) => r.user_id === "u-2"), "コーチ: 自分の試合としては保存しない(主催の行に書く)");
  // 回転を作る
  await P.evaluate(() => { App.ui.tab = "rounds"; App.render(); });
  const r0 = row.data.practice.rounds.length;
  await P.click('[data-action="auto-pairs"]'); await T(150); await P.click('[data-action="first-round"]'); await T(400);
  await flush();
  row = (await db()).events.find((r) => r.user_id === "u-1" && r.id === evId);
  ok(row.data.practice.rounds.length === r0 + 1, `コーチ: 回転を作れる(サーバー ${r0}→${row.data.practice.rounds.length})`);

  // ---- 同時に変えたとき ----
  // (1) 主催が選手を足した(サーバーだけ)+コーチは点数だけ入れた → 両方残る、注意は出ない
  const addOnServer = (name) => P.evaluate(([id, name]) => { const D = JSON.parse(localStorage.getItem("__mockdb")); const r = D.events.find((x) => x.user_id === "u-1" && x.id === id);
    r.data.players.push({ id: "srv" + Math.random().toString(36).slice(2, 8), name, school: "南高", level: 3, grade: 0, pref: "", block: "", single: false }); r.rev = (r.rev || 0) + 1; r.data.updatedAt = Date.now(); localStorage.setItem("__mockdb", JSON.stringify(D)); Object.assign(window.__mockdb, D); }, [evId, name]);
  await addOnServer("主催が足した人");
  await P.evaluate(() => { const e = App.ev(), r = e.practice.rounds[e.practice.rounds.length - 1], m = r.matches[0]; m.g = [[21, 15]]; App.Store.save(e); });
  await P.evaluate(() => { document.querySelector("#toast").textContent = ""; });
  await flush();
  row = (await db()).events.find((r) => r.user_id === "u-1" && r.id === evId);
  const lastR = row.data.practice.rounds[row.data.practice.rounds.length - 1];
  ok(row.data.players.some((p) => p.name === "主催が足した人") && JSON.stringify(lastR.matches[0].g) === "[[21,15]]", "同時: 主催が足した選手と、コーチの点数の両方が残る");
  ok(!(await toastText()).includes("最新にしました"), "同時: 点数だけなら『やり直して』は出ない");
  ok(await P.evaluate(() => App.ev().players.some((p) => p.name === "主催が足した人")), "同時: コーチの画面にも主催が足した選手が出る");
  // (2) 主催が選手を足した+コーチも選手を足した(両方が組み立てを変えた) → コーチの分はやめて最新に、注意が出る。点数は残る
  await addOnServer("主催がまた足した人");
  await P.evaluate(() => { const e = App.ev(); e.players.push({ id: "loc1", name: "コーチが足した人", school: "北高", level: 3, grade: 0, pref: "", block: "", single: false });
    const r = e.practice.rounds[e.practice.rounds.length - 1]; r.matches[1].g = [[21, 19]]; App.Store.save(e); });
  await flush();
  ok((await toastText()).includes("ほかの顧問・コーチが先に変えていた"), "同時: 両方が組み立てを変えたら『最新にしました。もう一度』と出る");
  row = (await db()).events.find((r) => r.user_id === "u-1" && r.id === evId);
  const lr2 = row.data.practice.rounds[row.data.practice.rounds.length - 1];
  ok(row.data.players.some((p) => p.name === "主催がまた足した人") && !row.data.players.some((p) => p.name === "コーチが足した人"), "同時: 先に保存した主催の分が残り、データが二重にならない");
  ok(JSON.stringify(lr2.matches[1].g) === "[[21,19]]", "同時: そのときコーチが入れた点数は消えない");
  ok(await P.evaluate(() => !App.ev().players.some((p) => p.name === "コーチが足した人") && App.ev().players.some((p) => p.name === "主催がまた足した人")), "同時: コーチの画面は最新になっている(やり直せる)");
  // (3) やり直すとちゃんと入る
  await P.evaluate(() => { App.ui.tab = "players"; App.render(); });
  await P.fill("#new-name", "コーチが足した人"); await P.click('form[data-form="add-player"] button[type=submit]'); await T(200); await flush();
  row = (await db()).events.find((r) => r.user_id === "u-1" && r.id === evId);
  ok(row.data.players.filter((p) => p.name === "コーチが足した人").length === 1, "同時: やり直すと1人だけ入る");

  // ---- 顧問・コーチどうしの連絡 ----
  // ニックネームが無い人は、連絡を開くとニックネームをつける欄が出る
  await P.evaluate(() => { window.Cloud.profile = Object.assign({}, window.Cloud.profile, { nickname: null }); const D = JSON.parse(localStorage.getItem("__mockdb")); D.profiles["u-2"].nickname = null; localStorage.setItem("__mockdb", JSON.stringify(D)); Object.assign(window.__mockdb, D); App.render(); });
  await P.click('[data-action="chat-open"]'); await P.waitForSelector(".chat-panel"); await T(300);
  ok(await P.isVisible(".chat-nick") && !(await P.$("#chat-body")), "連絡(ニックネームなし): 『ニックネームをつけてください』と入れる欄が出て、まだ送れない");
  ok((await P.textContent(".chat-nick")).includes("ニックネームをつけてください"), "連絡(ニックネームなし): 文がわかりやすい");
  await shot("連絡ニックネーム");
  await P.fill("#chat-nick", "   "); await P.evaluate(() => document.querySelector('form[data-form="chat-nick"]').requestSubmit()); await T(200);
  ok(!(await db()).profiles["u-2"].nickname, "連絡(ニックネームなし): 空白だけでは決まらない");
  await P.fill("#chat-nick", "すずき"); await P.click('form[data-form="chat-nick"] button[type=submit]'); await T(400);
  ok((await db()).profiles["u-2"].nickname === "すずき" && (await db()).profiles["u-2"].team === "北高" && !!(await P.$("#chat-body")), "連絡: つけるとすぐ送れるようになる(チーム名はそのまま)");
  ok((await P.textContent(".chat-msgs")).includes("まだ連絡はありません"), "連絡: はじめは空");
  await P.click('[data-action="chat-quick"][data-i="0"]'); await T(400);
  ok((await P.textContent(".chat-msgs")).includes("自分のチームの選手を追加してください"), "連絡: ボタン1つで『自分のチームの選手を追加してください』を送れる");
  await P.fill("#chat-body", "北高は5人です<b>太字</b>"); await P.click('form[data-form="chat"] button[type=submit]'); await T(400);
  const txt = await P.textContent(".chat-msgs");
  ok(txt.includes("北高は5人です<b>太字</b>") && !(await P.$(".chat-msgs b b")), "連絡: 書いて送れる(タグは文字のまま)");
  ok((await P.inputValue("#chat-body")) === "", "連絡: 送ったら入力欄は空になる");
  await P.fill("#chat-body", "書きかけ"); await P.evaluate(() => App.render()); ok((await P.inputValue("#chat-body")) === "書きかけ", "連絡: 画面が描き直されても書きかけは消えない");
  await P.fill("#chat-body", ""); await shot("連絡");
  if (W <= 640) { const bx = await P.evaluate(() => { const r = document.querySelector(".chat-panel").getBoundingClientRect(); return r.right <= innerWidth + 1 && r.left >= -1; }); ok(bx, "連絡: スマホで画面からはみ出さない"); }
  await P.click('[data-action="chat-close"]');

  // ---- 主催の画面: 参加している顧問・コーチ・連絡の未読・外す ----
  await login("t@example.com", "password1");
  await P.click(`[data-action="open-event"][data-id="${evId}"]`); await P.waitForSelector(".members"); await T(300);
  const mem2 = await P.textContent(".members");
  ok(/主催\s*たなか\s*西高\s*\(あなた\)/.test(mem2) && /すずき/.test(mem2), "主催: 参加している顧問・コーチに すずき が出る");
  ok((await P.textContent(".hero")).includes("共同開催・顧問・コーチ 1人が参加"), "主催: 試合の上にも『共同開催』の印");
  await P.click('[data-action="home"]'); await T(400);
  ok((await P.textContent(`.event-card:has([data-id="${evId}"])`)).includes("共同開催・顧問・コーチ 1人が参加"), "主催: 一覧のカードに『共同開催』の印");
  ok(!(await P.$$eval(".event-card .chip-cohost", (a) => a.length > 1)), "主催: 共同開催でない試合には印は出ない");
  await P.click(`[data-action="open-event"][data-id="${evId}"]`); await P.waitForSelector(".members"); await T(200);
  ok(await P.evaluate(() => App.ev().players.some((p) => p.name === "北村 一") && App.ev().practice.rounds.length >= 1), "主催: コーチが入れた選手・回転が出る");
  await P.waitForSelector(".chat-badge"); ok((await P.textContent(".chat-badge")).trim() === "2", "主催: 連絡の未読の数が出る(2)");
  ok(await P.evaluate(() => { const r = document.querySelector(".chat-fab").getBoundingClientRect(); return r.right <= innerWidth && r.bottom <= innerHeight && getComputedStyle(document.querySelector(".chat-fab")).position === "fixed"; }), "連絡: 右下にいつも出ている(スクロールしても)");
  await shot("連絡ボタン");
  await P.click('[data-action="chat-open"]'); await P.waitForSelector(".chat-msg"); await T(200);
  ok(/すずき\s*北高/.test(await P.textContent(".chat-msgs .chat-meta")), "主催: だれが書いたか(ニックネームとチーム・学校名)が出る");
  await P.click('[data-action="chat-quick"][data-i="1"]'); await T(400); await shot("連絡(主催)");
  ok((await P.textContent(".chat-msg.mine:last-child")).includes("追加できました"), "主催: 『追加できました』と返せる(自分の分は右側)");
  await P.click('[data-action="chat-close"]');
  ok(!(await P.$(".chat-badge")), "主催: 読んだら未読の数は消える");

  // ---- お知らせ(ベル) ----
  await P.waitForSelector(".bell-btn");
  ok((await P.textContent(".bell-badge")).trim() === "3", "ベル: 未読のお知らせの数が出る(参加1・連絡2)");
  await P.click('[data-action="bell-open"]'); await P.waitForSelector(".bell-pop");
  const bt = await P.textContent(".bell-list");
  ok(bt.includes("すずき(北高) が「") && bt.includes("顧問・コーチとして参加しました"), "ベル: 『すずき(北高) が「…」に顧問・コーチとして参加しました』が出る");
  ok(bt.includes("すずき(北高) から連絡") && bt.includes("自分のチームの選手を追加してください"), "ベル: 連絡が来たことも出る");
  ok(!bt.includes("追加できました"), "ベル: 自分が書いた連絡は自分には知らせない");
  if (W <= 640) ok(await P.evaluate(() => { const r = document.querySelector(".bell-pop").getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }), "ベル: スマホで画面からはみ出さない");
  await shot("ベル");
  await T(300); ok(!(await P.$(".bell-badge")), "ベル: 開いたら未読の数は消える");
  ok((await db()).notices.filter((n) => n.user_id === "u-1").every((n) => n.read), "ベル: 開いたら読んだことになる(サーバー)");
  await P.click('[data-action="home"]'); await T(300);
  await P.click('[data-action="bell-open"]'); await P.click('.bell-item:has-text("から連絡")'); await P.waitForSelector(".chat-panel");
  ok((await P.evaluate(() => App.ev() && App.ev().id)) === evId, "ベル: 連絡のお知らせを押すと、その練習試合と連絡が開く");
  await P.click('[data-action="chat-close"]');

  // コーチの画面で返事が見える
  await login("c@example.com", "password2");
  ok((await P.textContent(`.event-card.is-cohost`)).includes("共同開催・主催 たなか"), "コーチ: 自分の一覧に『共同開催・主催 たなか』の印つきで出る");
  ok((await P.textContent(`.event-card.is-cohost .event-del`)).includes("抜ける"), "コーチ: 一覧は『削除』ではなく『抜ける』");
  await (await P.$(".event-card.is-cohost")).scrollIntoViewIfNeeded(); await shot("コーチの一覧");
  await P.click(`[data-action="open-event"][data-id="${evId}"]`); await P.waitForSelector(".chat-badge"); await T(200);
  await P.click('[data-action="chat-open"]'); await T(300);
  ok((await P.textContent(".chat-msgs")).includes("追加できました"), "コーチ: 主催の返事が見える");
  await P.click('[data-action="chat-close"]');
  await P.click('[data-action="toggle-settings"]');
  ok((await P.textContent(".hero-settings")).includes("この練習試合から抜ける") && !(await P.textContent(".hero-settings")).includes("このデータを削除"), "コーチ: 設定に『削除』は無く『抜ける』がある");

  // 主催がコーチを外す → コーチの画面から消える
  await login("t@example.com", "password1");
  await P.click(`[data-action="open-event"][data-id="${evId}"]`); await P.waitForSelector(".mem-x");
  await P.click(".mem-x"); await T(400);
  ok(!(await P.$(".members")), "主催: コーチを外せる(主催だけになり欄が消える)");
  ok((await db()).events.find((r) => r.user_id === "u-1" && r.id === evId).data.players.some((p) => p.name === "北村 一"), "主催: 外してもコーチが入れた選手は残る");
  await login("c@example.com", "password2");
  ok(!(await P.$(`[data-action="open-event"][data-id="${evId}"]`)), "外されたコーチ: 一覧から消える");
  await P.waitForSelector(".bell-badge"); await P.click('[data-action="bell-open"]');
  ok((await P.textContent(".bell-list")).includes("あなたを外しました"), "ベル(コーチ): 外されたことが知らされる");
  await P.click('.bell-item:has-text("あなたを外しました")'); await T(200);
  ok(!(await P.$(".hero")) && (await toastText()).includes("外れています"), "ベル(コーチ): 外された試合のお知らせを押しても開かず、そう知らせる");

  // 入り直して、自分で抜ける
  await P.click('[data-action="coach-join-open"]'); await P.fill('form[data-form="coach-join"] input[name=code]', code); await P.click('form[data-form="coach-join"] button[type=submit]');
  await P.waitForSelector(".hero"); await P.click('[data-action="home"]');
  await P.click(`.event-card.is-cohost .event-del`); await P.click('[data-action="del-home-yes"]'); await T(300);
  d = await db();
  ok(!d.event_coaches.some((x) => x.coach === "u-2" && x.event_id === evId) && d.events.some((r) => r.user_id === "u-1" && r.id === evId), "コーチ: 抜けても主催の試合は消えない");
  await P.reload(); await P.waitForSelector(".make-grid");
  ok(!(await P.$(`[data-action="open-event"][data-id="${evId}"]`)), "コーチ: 抜けたら開き直しても出ない");
  await login("t@example.com", "password1"); await P.waitForSelector(".bell-badge");
  await P.click('[data-action="bell-open"]'); ok((await P.textContent(".bell-list")).includes("すずき(北高) が「") && (await P.textContent(".bell-list")).includes("から抜けました"), "ベル(主催): コーチが抜けたことが知らされる");
  await P.click('[data-action="bell-close"]');
  ok(!(await P.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("__mockdb")).events.filter((r) => r.user_id === "u-2")).length)), "コーチ: 主催の試合が自分の試合として残らない");

  ok(errs.length === 0, "画面のエラーなし " + errs.join(" / "));
  console.log(ng ? `NG ${ng}件` : "全部OK");
  await br.close(); srv.close();
})().catch((e) => { console.log("NG 例外 " + e.message); process.exit(1); });
