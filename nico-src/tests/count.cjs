// 訪問者数(src/count.js, 2026-12-24): 送る中身を確かめる。ブラウザは使わず、作ったページ(../../../nico-system/index.html と
// ../../nico/index.html・../../loveall/)の中の数えるコードを、そのまま Node の中で動かす。本物の GoatCounter・Supabase には送らない
// 前に node build.mjs --root を流しておく。 node tests/count.cjs
const fs = require("fs"), path = require("path"), vm = require("vm");
const ROOT = path.join(__dirname, "..", "..");
let ng = 0;
const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
const scripts = (f) => [...fs.readFileSync(f, "utf8").matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
const NEW = scripts(path.join(ROOT, "..", "nico-system", "index.html"));
const OLD = scripts(path.join(ROOT, "nico", "index.html"));
const COUNT_NEW = NEW.find((s) => /count_visit/.test(s));
const COUNT_OLD = OLD.find((s) => /count_visit/.test(s));
const GATE = OLD.find((s) => /NICO_LEAVING/.test(s) && /location\.replace/.test(s));
const UA = {
  iphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  line: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/14.20.0",
  ipad: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
  win: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  edge: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
  android: "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
};
const SECRETS = ["ABCD1234", "EVSECRET", "KEYSECRET", "87654321", "11223344", "55667788", "99001122", "%E3%81%AB"];

/* ページを1つ開いたことにして、送ろうとしたものを集める */
function visit(url, opt = {}) {
  const u = new URL(url);
  const gc = [], sb = [], raw = [];
  let replaced = null;
  const store = Object.assign({}, opt.storage || {});
  const ctx = {
    location: { hostname: u.hostname, pathname: u.pathname, search: u.search, hash: u.hash, replace: (x) => { replaced = x; } },
    navigator: { userAgent: opt.ua || UA.iphone, webdriver: !!opt.webdriver, maxTouchPoints: opt.touch ? 5 : 0, standalone: opt.home === true ? true : undefined },
    document: { referrer: opt.referrer || "", documentElement: { className: "" } },
    screen: { width: opt.w || 390 },
    matchMedia: (q) => ({ matches: !!opt.home && /standalone/.test(q) }),
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, get length() { return Object.keys(store).length; }, key: (i) => Object.keys(store)[i] },
    URL, URLSearchParams, JSON, Math, String, Object,
    Image: function () { const me = this; Object.defineProperty(me, "src", { set(v) { raw.push(v); gc.push(Object.fromEntries(new URL(v).searchParams)); } }); },
    fetch: (to, o) => { raw.push(to + " " + o.body + " " + JSON.stringify(o.headers)); sb.push({ to, ...JSON.parse(o.body), ref: o.referrerPolicy }); return Promise.resolve({}); },
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const s of opt.code || [COUNT_NEW]) vm.runInContext(s, ctx);
  if (opt.after) opt.after(ctx);
  return { gc, sb, raw, replaced };
}
const leaks = (r) => r.raw.filter((x) => SECRETS.some((s) => x.includes(s)));

ok(!!COUNT_NEW && !!COUNT_OLD && !!GATE, "作ったページに、数えるコードと前のアドレスの入口がある");
for (const [f, list] of [["nico-system/index.html", NEW], ["nico/index.html", OLD]]) {
  let bad = "";
  list.forEach((s, i) => { try { new vm.Script(s); } catch (e) { bad += ` #${i}:${e.message}`; } });
  ok(!bad, f + ": どの <script> も文法の誤りなし" + bad);
  ok(!fs.readFileSync(path.join(ROOT, f.startsWith("nico-system") ? "../nico-system/index.html" : f), "utf8").includes("gc.zgo.at"), f + ": GoatCounter の count.js を読まない");
}
const N = "https://nico-system.com/";
let r;
// 1) 先生(iPhone Safari・直接)
r = visit(N);
ok(r.gc.length === 1 && r.gc[0].p === "/" && r.gc[0].t === "先生" && !r.gc[0].q && !r.gc[0].r && r.gc[0].e === "false" && r.gc[0].s === "390", "先生: GoatCounter に / を1回 " + JSON.stringify(r.gc));
ok(r.sb.length === 1 && r.sb[0].p_page === "先生" && r.sb[0].p_src === "直接" && r.sb[0].p_dev === "iPhone" && r.sb[0].p_br === "Safari", "先生: Supabase に 先生・直接・iPhone・Safari " + JSON.stringify(r.sb));
ok(r.sb[0] && r.sb[0].to === "https://wcpksigsukcpljazeomp.supabase.co/rest/v1/rpc/count_visit" && r.sb[0].ref === "no-referrer", "Supabase の送り先は count_visit だけ(アドレスも送らない)");
// 2) 審判(?ref=審判コード&e=&k=)
r = visit(N + "?ref=ABCD1234&e=EVSECRET&k=KEYSECRET", { ua: UA.win, w: 1280 });
ok(r.gc.length === 1 && r.gc[0].p === "/審判" && !r.gc[0].q && !r.gc[0].r, "審判: /審判 として数える " + JSON.stringify(r.gc));
ok(r.sb[0] && r.sb[0].p_page === "審判" && r.sb[0].p_dev === "Windows" && r.sb[0].p_br === "Chrome", "審判: Supabase に 審判・Windows・Chrome " + JSON.stringify(r.sb));
ok(leaks(r).length === 0, "審判: 審判コード・大会番号・鍵がどこにも送られない " + leaks(r).join(" | "));
// 3) 選手(QR・LINEのカメラ)
r = visit(N + "?code=87654321&from=qr", { ua: UA.line });
ok(r.gc[0] && r.gc[0].p === "/選手" && r.gc[0].q === "?ref=QR", "選手(QR): /選手、入口は QR " + JSON.stringify(r.gc));
ok(r.sb[0] && r.sb[0].p_page === "選手" && r.sb[0].p_src === "QR" && r.sb[0].p_br === "LINE", "選手(QR): Supabase に 選手・QR・LINE " + JSON.stringify(r.sb));
ok(leaks(r).length === 0, "選手: 試合番号が送られない");
r = visit(N + "#join");
ok(r.gc[0] && r.gc[0].p === "/選手", "選手(#join): /選手");
// 4) 選手(リンクをLINEで送られて開いた)
r = visit(N + "?code=87654321", { ua: UA.line });
ok(r.gc[0] && r.gc[0].q === "?ref=LINE" && r.sb[0] && r.sb[0].p_src === "LINE", "選手(リンク・LINE): 入口は LINE " + JSON.stringify(r.gc));
// 5) 顧問・コーチ招待(Google検索・Android)
r = visit(N + "?coach=11223344&openExternalBrowser=1", { ua: UA.android, referrer: "https://www.google.com/search?q=%E3%81%AB%E3%81%93" });
ok(r.gc[0] && r.gc[0].p === "/顧問・コーチ招待" && r.gc[0].r === "https://www.google.com/" && !r.gc[0].q, "招待(検索): 参照元は https://www.google.com/ だけ(検索の言葉は送らない) " + JSON.stringify(r.gc));
ok(r.sb[0] && r.sb[0].p_page === "顧問・コーチ招待" && r.sb[0].p_src === "検索" && r.sb[0].p_dev === "Android" && r.sb[0].p_br === "Chrome", "招待: Supabase に 検索・Android・Chrome " + JSON.stringify(r.sb));
ok(leaks(r).length === 0, "招待: 招待コードと検索の言葉が送られない " + leaks(r).join(" | "));
// 6) Web申込(iPad)・監督オーダー(Mac)・Edge・ホーム画面
r = visit(N + "?entry=55667788", { ua: UA.ipad, touch: true, w: 820 });
ok(r.gc[0] && r.gc[0].p === "/Web申込" && r.sb[0] && r.sb[0].p_dev === "iPad" && r.sb[0].p_br === "Safari", "Web申込: /Web申込、iPad の Safari と分かる " + JSON.stringify(r.sb));
ok(leaks(r).length === 0, "Web申込: 申込コードが送られない");
r = visit(N + "?order=99001122", { ua: UA.ipad, w: 1280 });
ok(r.gc[0] && r.gc[0].p === "/監督オーダー" && r.sb[0] && r.sb[0].p_dev === "Mac", "監督オーダー: /監督オーダー(タッチなしは Mac) " + JSON.stringify(r.sb));
ok(leaks(r).length === 0, "監督オーダー: コードが送られない");
r = visit(N, { ua: UA.edge, w: 1280 });
ok(r.sb[0] && r.sb[0].p_br === "Edge" && r.sb[0].p_dev === "Windows", "Edge を Chrome とまちがえない");
r = visit(N, { home: true });
ok(r.sb[0] && r.sb[0].p_br === "ホーム画面", "ホーム画面に追加したアプリから開いたと分かる");
// 7) ほかのサイト・サイト内・Yahoo
r = visit(N, { referrer: "https://nico-system.com/?code=87654321" });
ok(r.sb[0] && r.sb[0].p_src === "サイト内" && !r.gc[0].r && leaks(r).length === 0, "サイト内(読み直しなど): 参照元は送らない");
r = visit(N, { referrer: "https://search.yahoo.co.jp/search?p=x" });
ok(r.sb[0] && r.sb[0].p_src === "検索" && r.gc[0].r === "https://search.yahoo.co.jp/", "Yahoo!検索も「検索」");
r = visit(N, { referrer: "https://example.org/blog/post?id=3" });
ok(r.sb[0] && r.sb[0].p_src === "ほかのサイト" && r.gc[0].r === "https://example.org/", "ほかのサイト: サイト名だけ送る");
// 8) 前のアドレス → 新しいアドレス(すぐ移る人は、前のアドレスでは数えない)
r = visit("https://huangwox-prog.github.io/study-apps/nico/?code=87654321", { code: [GATE, COUNT_OLD] });
ok(r.replaced === "https://nico-system.com/?code=87654321" && r.gc.length === 0 && r.sb.length === 0, "前のアドレス: すぐ移る人はここでは数えない(移った先で数える) " + r.replaced);
r = visit(N + "?code=87654321", { referrer: "https://huangwox-prog.github.io/study-apps/nico/?code=87654321" });
ok(r.sb[0] && r.sb[0].p_src === "前のアドレス" && r.gc[0].r === "https://huangwox-prog.github.io/" && !r.gc[0].q, "移った先: 入口は「前のアドレス」、参照元はサイト名だけ " + JSON.stringify(r.gc));
ok(leaks(r).length === 0, "移った先: 試合番号が送られない");
// 9) 学校用の入口(前のアドレスのまま使う)
r = visit("https://huangwox-prog.github.io/study-apps/nico/?school=1", { code: [GATE, COUNT_OLD] });
ok(!r.replaced && r.gc.length === 1 && r.gc[0].p === "/study-apps/nico/" && r.sb[0] && r.sb[0].p_page === "先生", "学校用の入口: /study-apps/nico/ の先生として数える " + JSON.stringify(r.gc));
// 10) 紹介ページ(loveall/ の9ページ)
for (const f of ["index.html", "privacy.html", "terms.html", "tokushoho.html", "code/index.html", "guide/index.html", "guide/goudou.html", "guide/kumiawase.html", "guide/league-juni.html"]) {
  const list = scripts(path.join(ROOT, "loveall", f));
  const c = list.filter((s) => /count_visit/.test(s));
  const url = "https://huangwox-prog.github.io/study-apps/loveall/" + f.replace(/index\.html$/, "");
  const rr = c.length === 1 ? visit(url, { code: c, ua: UA.win, w: 1280 }) : { gc: [], sb: [] };
  ok(c.length === 1 && rr.gc.length === 1 && rr.gc[0].p === "/study-apps/loveall/" + f.replace(/index\.html$/, "") && rr.sb[0] && rr.sb[0].p_page === "紹介ページ" && !/gc\.zgo\.at/.test(fs.readFileSync(path.join(ROOT, "loveall", f), "utf8")), "紹介ページ " + f + " " + JSON.stringify(rr.gc));
}
// 10b) 紹介ページを nico-system.com/about/ に写したもの(12/26)。紹介ページとして数え、アプリへのリンクは / になっている
for (const f of ["index.html", "privacy.html", "terms.html", "tokushoho.html", "code/index.html", "guide/index.html", "guide/goudou.html", "guide/kumiawase.html", "guide/league-juni.html"]) {
  const file = path.join(ROOT, "..", "nico-system", "about", f), html = fs.readFileSync(file, "utf8");
  const c = scripts(file).filter((s) => /count_visit/.test(s));
  const url = "https://nico-system.com/about/" + f.replace(/index\.html$/, "");
  const rr = c.length === 1 ? visit(url, { code: c, ua: UA.win, w: 1280 }) : { gc: [], sb: [] };
  ok(c.length === 1 && rr.gc.length === 1 && rr.gc[0].p === "/about/" + f.replace(/index\.html$/, "") && rr.sb[0] && rr.sb[0].p_page === "紹介ページ", "nico-system.com/about/" + f + " を紹介ページとして数える " + JSON.stringify(rr.gc));
  ok(!/\.\.\/(\.\.\/)?nico\//.test(html) && html.includes('<link rel="canonical" href="' + url + '">'), "nico-system.com/about/" + f + ": 前のアドレスへのリンクなし・canonical が自分");
}
ok(visit("https://nico-system.com/about/", { code: [COUNT_NEW], ua: UA.win }).sb[0].p_page === "紹介ページ", "アプリの数えるコード(count.js)でも /about/ は紹介ページ");
// 11) イベント(1分で体験など): 決めた名前だけ
r = visit(N, { after: (w) => { w.nicoCount("体験-開始"); w.nicoCount("体験-完了"); w.nicoCount("ほかの名前"); } });
const ev = r.gc.filter((g) => g.e === "true").map((g) => g.p);
ok(ev.join(",") === "体験-開始,体験-完了", "イベント: 体験-開始・体験-完了だけ送る " + JSON.stringify(ev));
ok(r.sb.filter((s) => /^体験-/.test(s.p_page) && s.p_src === "").length === 2, "イベント: Supabase にも2件");
// 12) 数えないとき
ok(visit("https://localhost.test/?code=87654321").raw.length === 0, "公開ページでないとき(テスト用のアドレス)は数えない");
ok(visit(N, { webdriver: true }).raw.length === 0, "自動操作のブラウザ(テスト・ボット)は数えない");
// 13) QR のアドレスに &from=qr が付く
const page = fs.readFileSync(path.join(ROOT, "..", "nico-system", "index.html"), "utf8");
ok((page.match(/from=qr/g) || []).length >= 2, "QR(選手用・招待・Web申込・監督オーダー)のアドレスに from=qr を付ける");
console.log(ng ? `NG ${ng}` : "エラーなし");
process.exit(ng ? 1 : 0);
