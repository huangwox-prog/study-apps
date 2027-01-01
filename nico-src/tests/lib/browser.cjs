// 画面のテスト(Playwright)の共通の準備。ページを開く・ログインする・大会を作る
// 場所は環境変数で変えられる: PLAYWRIGHT / CHROME(Chrome の場所) / SITE(prepare.mjs が作ったページ)
// BROWSER=webkit で Safari(iPhone・iPad)と同じエンジン。webkit 入りの playwright が別の場所にあるときは WK_PLAYWRIGHT
const { ok, finish: end } = require("./check.cjs");
const { spawn, execFileSync } = require("child_process"), os = require("os"), http = require("http"), fs = require("fs"), path = require("path");
const WEBKIT = process.env.BROWSER === "webkit";
const playwright = (webkit = WEBKIT) => require((webkit && process.env.WK_PLAYWRIGHT) || process.env.PLAYWRIGHT || "playwright");
const SITE = process.env.SITE || path.join(__dirname, "..", "site");
/** ログインなしの版(サーバーなしで開ける) */
const PLAIN = "file://" + path.join(SITE, "clear", "plain.html");

/** Safari のまね(iPad)。iPad の Safari は指タッチ */
/* 「選手・対戦・成績」などのタブの、見えているほう(広い画面は左のメニュー、スマホは上の帯の中、大会は上のタブ) */
const TAB = (k) => `:is([data-action="tab"], [data-action="p-bnav"])${k ? `[data-tab="${k}"]` : ""}:visible`;
const IPAD_UA = "Mozilla/5.0 (iPad; CPU OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1";

const open = []; // finish() で閉じるもの
const launch = async (webkit = WEBKIT) => {
  const PW = playwright(webkit), br = webkit ? await PW.webkit.launch() : await PW.chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  open.push(() => br.close()); return br;
};
/** site/ を http://localhost:port で配る。ログインありの版(cloud.html)に使う。swap で別のファイルに差し替え */
const serve = (port, swap = (u) => u) => {
  const srv = http.createServer((q, r) => {
    const f = path.join(SITE, swap(decodeURIComponent(q.url.split(/[?#]/)[0])));
    fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": f.endsWith(".js") ? "text/javascript" : "text/html; charset=utf-8" }); r.end(d); });
  }).listen(port);
  open.push(() => srv.close()); return srv;
};
/** 何台からでも同じデータを読み書きできる偽のサーバー(mock-server.cjs)を動かす。api(道, 中身) でサーバーのデータを直接見る・変える */
const startMockServer = async (port) => {
  const srv = spawn(process.execPath, [path.join(__dirname, "..", "mock-server.cjs"), String(port)], { stdio: "ignore" });
  open.push(() => srv.kill()); await new Promise((r) => setTimeout(r, 600));
  return (p, body) => fetch(`http://localhost:${port}${p}`, body ? { method: "POST", body: JSON.stringify(body) } : undefined).then((r) => r.json());
};
/** 開いたブラウザとサーバーを閉じて、合計を出して終わる */
const finish = async () => { for (const f of open) await f(); end(); };

/** 新しい端末(覚えているデータなし)で1ページ。errs に画面のエラーがたまる */
const newPage = async (br, width, height, opt = {}) => {
  const ctx = await br.newContext({ viewport: { width, height }, ...opt }), p = await ctx.newPage(), errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  return { p, errs, ctx };
};
/** 端末のデータを消して、はじめて開いたときの画面にする */
const openFresh = async (p, url = PLAIN) => { await p.goto(url); await p.waitForTimeout(400); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400); };

/** ログインの画面を出す。はじめに出るのは はじめの画面(12/25 から)なので、自分で「ログイン・新規登録」を押したのと同じにする */
const openLogin = async (p, url) => {
  await p.goto(url); await p.waitForSelector("#auth-form, .home-title");
  if (!(await p.$("#auth-form"))) { await p.evaluate(() => window.Cloud.goLogin()); await p.waitForSelector("#auth-form"); }
};
/** ログインの画面で、メールとパスワードを入れて押す */
const signIn = async (p, email = "t@example.com", password = "password1") => { await p.fill("input[name=email]", email); await p.fill("input[name=password]", password); await p.click("button[type=submit]"); };

/** ログインした先生の画面を開く。もうログインしている端末なら、そのまま開く */
const openAsTeacher = async (p, url) => {
  await p.goto(url); await p.waitForSelector("#auth-form, .home-title");
  if (await p.evaluate(() => !!window.Cloud.user)) return;
  await openLogin(p, url); await signIn(p);
};

/** 「大会運営」で大会を作り、大会の画面まで進む */
const makeTaikai = async (p, name = "新人戦") => {
  await p.click('.make-card[data-mode="taikai"]'); await p.fill('form[data-form="taikai-create"] input[name=name]', name); await p.click('form[data-form="taikai-create"] button[type=submit]'); await p.waitForTimeout(200);
};
/** 大会の画面の欄を、広い画面でも全部出す(左のメニューで切り替える前と同じ並び)。左のメニューそのものは sidebar.cjs で確かめる */
const showAllSections = (p) => p.addInitScript(() => {
  const add = () => { const s = document.createElement("style"); s.textContent = ".tk-shell:not(.is-kid) .tk-sec{display:block!important}.tk-shell .tk-hero{display:block!important}"; document.head.appendChild(s); };
  if (document.head) add(); else document.addEventListener("DOMContentLoaded", add);
});
/** 印刷の画面にして、印刷される中身(HTML)を返す */
const printHTML = (p) => p.evaluate(() => { window.dispatchEvent(new Event("beforeprint")); return document.getElementById("print-area").innerHTML; });
/** 目で見たいときの写真。SHOTS=フォルダ を付けて動かしたときだけ撮る */
const shot = (p, name, opt = {}) => (process.env.SHOTS ? p.screenshot({ path: path.join(process.env.SHOTS, name + ".png"), ...opt }) : null);
let pdfs = 0;
/** 印刷の画面をPDFにする。pages = 枚数、text(n) = n枚目の文字、size(n) = n枚目の大きさ(pdfinfo・pdftotext を使う) */
const makePDF = async (p, opt = { format: "A4" }) => {
  const f = path.join(os.tmpdir(), `nico-test-${process.pid}-${++pdfs}.pdf`), run = (...a) => execFileSync(a[0], a.slice(1)).toString();
  await p.emulateMedia({ media: "print" }); await p.pdf({ path: f, ...opt }); await p.emulateMedia({ media: "screen" });
  open.push(() => fs.rmSync(f, { force: true }));
  return { pages: +run("pdfinfo", f).match(/Pages:\s+(\d+)/)[1], text: (n) => run("pdftotext", "-f", `${n}`, "-l", `${n}`, f, "-"), size: (n) => run("pdfinfo", "-f", `${n}`, "-l", `${n}`, f).match(/size:\s+([\d.]+) x ([\d.]+)/) };
};
module.exports = { ok, finish, WEBKIT, playwright, SITE, PLAIN, TAB, IPAD_UA, launch, serve, startMockServer, newPage, openFresh, openLogin, signIn, openAsTeacher, makeTaikai, showAllSections, printHTML, shot, makePDF };
