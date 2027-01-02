// build.ps1 と同じ作り方を Node で行う(PowerShell が無い環境用)
// 使い方: node build.mjs        → nico-new/index.html と nico-new/artifact.html を作る
//         node build.mjs --root → ../nico/index.html(公開ページ)と ../clear/index.html(古いアドレスの転送)を直接上書きする(artifact.html は nico-new/ に作る)
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import { execSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
// ログインの部品(supabase-js)。版を決めて、中身がすり替えられていたら読み込まない印(SRI)を付ける。
// 版を上げるときは、npm pack で取った dist/umd/supabase.js の sha384 を入れ直す(しだOK 12/21)
export const SB_TAG = `<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.1/dist/umd/supabase.js" integrity="sha384-FwcSWLQVADltHPNUvAcFYVAWQOxfo21+ooyn1d4/w2k41CctUzs4Fn9o3nO11RE7" crossorigin="anonymous"></script>`;

const root = dirname(fileURLToPath(import.meta.url));
const src = join(root, "src"), out = join(root, "nico-new");
mkdirSync(out, { recursive: true });
const rd = (n) => readFileSync(join(src, n), "utf8");
// 画面の土台(前の app-base.js)は src/base/ に機能ごとに分けてある。名前の順につなげて1つの (() => { ... })() にもどす
const css = rd("style.css"), core = rd("core.js"), a = readdirSync(join(src, "base")).filter((n) => n.endsWith(".js")).sort().map((n) => rd("base/" + n)).join(""), b = rd("app-league.js"), c = rd("app-practice.js"), cx = rd("app-practice-extra.js"), st = rd("app-stats.js"), tk = rd("app-taikai.js"), ss = rd("app-scoresheet.js"), bkp = rd("app-bracket-print.js"), tm = rd("app-team.js"), tr = rd("app-taikai-run.js"), tx = rd("app-taikai-extra.js"), tx2 = rd("app-taikai-entry.js"), tv = rd("app-taikai-venue.js"), und = rd("app-undo.js"), d = rd("app-roster.js"), cloud = rd("cloud.js"), share = rd("share.js"), refp = rd("ref.js"), enp = rd("entry.js"), odp = rd("order.js"), qr = rd("vendor-qrcode.js"), ash = rd("app-share.js"), ppg = rd("print-pages.js"), head = rd("head.html").trim(), splash = rd("splash.html").trim();

/* 軽くする: esbuild があれば、JS と CSS の説明(コメント)・空白を取り、中の名前を短くする(画面に出る文字・動きは同じ)
   esbuild はこのフォルダか ESBUILD_DIR、/home/claude/tools の node_modules から探す。なければそのまま(--no-min でも、そのまま) */
let esb = null;
if (!process.argv.includes("--no-min")) {
  try {
    const req = createRequire(import.meta.url);
    esb = req(req.resolve("esbuild", { paths: [root, process.env.ESBUILD_DIR || "", "/home/claude/tools"].filter(Boolean) }));
  } catch (x) {
    console.log("(esbuild が見つからないので、小さくしないで作ります。nico-src で npm ci を流すと入ります)");
  }
}
const mini = (code, loader) => (esb ? esb.transformSync(code, { loader, minify: true, target: loader === "css" ? ["safari15", "chrome100"] : "es2020", charset: "utf8", legalComments: "none" }).code.trim() : code);
const J = (...xs) => xs.join("\n");
// 訪問者数(src/count.js)は head.html の COUNT の印のところに入れる
const HEAD = head.replace("/*COUNT*/", () => mini(rd("count.js"), "js"));
const CSS = mini(css, "css"),
  CORE = mini(core, "js"),
  CLOUD = mini(J(cloud, share, refp, enp, odp), "js"),
  QR = mini(qr, "js"),
  APP = mini(J(a, b, c, cx, st, tk, ss, bkp, tm, tr, tx, tx2, tv, und, d, ash, ppg, "App.boot();"), "js");

// 公開ページ用:ログイン(Supabase)の部品を入れる。claude.ai 版には入れない
const page = (withCloud) => `<!doctype html>
<html lang="ja"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
${HEAD}
<style>
${CSS}
</style></head>
<body>
${withCloud ? splash + "\n" : ""}<div class="bg-glow"></div><div class="bg-ring"></div>
<div id="app"></div><div id="toast" class="toast" role="status" aria-live="polite"></div><div id="print-area"></div>
<script>
${CORE}
</script>
${withCloud ? `${SB_TAG}
<script>
${CLOUD}
</script>
<script>
${QR}
</script>
` : ""}<script>
${APP}
</script>
</body></html>`;

const html = page(true);
/* 公開先は /study-apps/nico/(12/1 に clear から変更)。clear/index.html(古いアドレス)は nico/ へ送るだけのページ。ソースは nico-src/(12/4 に clear/ から移した)
   (前に配ったQRコード・リンク・メールのリンクが使えるように、?code= や #access_token もそのまま渡す) */
const isRoot = process.argv.includes("--root");
const target = isRoot ? join(root, "..", "nico", "index.html") : join(out, "index.html");
if (isRoot) {
  mkdirSync(join(root, "..", "nico"), { recursive: true });
  writeFileSync(
    join(root, "..", "clear", "index.html"),
    `<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>にこシステム(移動しました)</title><meta name="robots" content="noindex"><link rel="canonical" href="https://nico-system.com/">
<script>location.replace("../nico/" + location.search + location.hash);</script>
</head><body style="font-family:sans-serif;padding:24px"><p>にこシステムは <a href="../nico/">新しい場所</a> に移りました。自動で移らないときは、リンクを押してください。</p></body></html>
`
  );
}
/* 2026-12-20 から本体は https://nico-system.com/ (リポジトリ huangwox-prog/nico-system。../../nico-system に置く)。
   前のアドレス(/study-apps/nico/)は同じ画面に「転送の入口」を足したもの:運ぶデータがない人は、すぐ新しいアドレスへ転送する。
   データがある人は前のアドレスのまま開き、はじめの画面の「新しいアドレスへ移る」で運ぶ(src/base/40-home.js)
   学校用の入口(2026-12-22): ?school=1 を付けて開いた端末は nico-stay を覚え、新しいアドレスへ移らない。
   学校のフィルターが新しいアドレスを止めるとき用。window.NICO_STAY が立つ */
const GATE = `<script>/* 前のアドレス用: 運ぶものがなければ新しいアドレスへ(?code= や #access_token もそのまま渡す) */(function(){try{var s=localStorage;if(/[?&]school=1(&|$)/.test(location.search))s.setItem("nico-stay","1");if(s.getItem("nico-stay")==="1"){window.NICO_STAY=true;return}if(s.getItem("nico-moved")!=="1"){var d=JSON.parse(s.getItem("arca-league-v1")||"{}")||{};for(var k in d)if(d[k]&&!d[k].guestSample)return;var r=JSON.parse(s.getItem("arca-league-v1#roster")||"null");if(r&&r.players&&r.players.length)return;for(var i=0;i<s.length;i++)if(/^sb-[a-z0-9]+-auth-token$/.test(s.key(i)))return}}catch(e){return}window.NICO_LEAVING=1;location.replace("https://nico-system.com/"+location.search+location.hash)})();</script>`;
/* 前のアドレスは検索に出さない(2026-12-27、しだ: 「にこシステム バドミントン」で前のアドレスが nico-system.com より上に出ていた)。
   canonical(nico-system.com)は12/20から入っているが、Google がまだ前のアドレスを出していたので noindex も付ける。見た目・動き・ログインは変わらない */
const oldHtml = html.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<meta name="robots" content="noindex">\n' + GATE);
writeFileSync(target, isRoot ? oldHtml : html);
console.log("built " + Buffer.byteLength(html) + " bytes -> " + target);
const newRepo = join(root, "..", "..", "nico-system");
if (isRoot) {
  mkdirSync(newRepo, { recursive: true });
  writeFileSync(join(newRepo, "index.html"), html);
  for (const f of ["sw.js", "manifest.webmanifest", "icon-192.png", "icon-512.png", "icon-maskable-512.png", "apple-touch-icon.png"]) writeFileSync(join(newRepo, f), readFileSync(join(root, "..", "nico", f)));
  writeFileSync(join(newRepo, "CNAME"), "nico-system.com\n");
  /* 検索向け: ロボットへの案内・ページの一覧・共有したときの絵(ogp.png は ../nico/ にある) */
  writeFileSync(join(newRepo, "ogp.png"), readFileSync(join(root, "..", "nico", "ogp.png")));
  writeFileSync(join(newRepo, "robots.txt"), "User-agent: *\nAllow: /\n\nSitemap: https://nico-system.com/sitemap.xml\n");
  /* 紹介ページ(2026-12-26): ../loveall/ を nico-system.com/about/ にも置く(検索で nico-system.com の1つのサイトとして見てもらうため)。
     元は ../loveall/ だけを直す(ここで写す)。前のアドレスの loveall/ も残す(学校のフィルター用)。どちらも canonical は nico-system.com/about/。
     写すときに変えるのはアプリへのリンクだけ(../nico/ → /、選手の入口の ../../nico/?code= → /?code=) */
  const intro = join(root, "..", "loveall"), about = join(newRepo, "about"), pages = [];
  rmSync(about, { recursive: true, force: true });
  const copyIntro = (rel) => {
    const from = join(intro, rel), to = join(about, rel);
    if (statSync(from).isDirectory()) { mkdirSync(to, { recursive: true }); for (const f of readdirSync(from)) copyIntro(join(rel, f)); return; }
    if (!/\.html$/.test(rel)) { writeFileSync(to, readFileSync(from)); return; }
    const h = readFileSync(from, "utf8").replace(/href="\.\.\/nico\/"/g, 'href="/"').replace(/"\.\.\/\.\.\/nico\/\?code="/g, '"/?code="');
    if (/\.\.\/(\.\.\/)?nico\//.test(h)) throw new Error("紹介ページに前のアドレスへのリンクが残っています: " + rel);
    writeFileSync(to, h);
    if (!/noindex/.test(h)) pages.push(rel.replace(/\\/g, "/").replace(/(^|\/)index\.html$/, "$1"));
  };
  copyIntro("");
  /* 更新日はそのファイルを最後に直した日(git)。分からなければ今日 */
  const today = new Date().toISOString().slice(0, 10);
  const changed = (f) => { try { return execSync(`git log -1 --format=%cs -- "${f}"`, { cwd: root, encoding: "utf8" }).trim() || today; } catch { return today; } };
  const urls = [["https://nico-system.com/", today], ...pages.sort().map((r) => ["https://nico-system.com/about/" + r, changed(join(intro, r.endsWith("/") || r === "" ? r + "index.html" : r))])];
  writeFileSync(join(newRepo, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(([u, d]) => `  <url><loc>${u}</loc><lastmod>${d}</lastmod></url>`).join("\n")}\n</urlset>\n`);
  writeFileSync(join(newRepo, ".nojekyll"), "");
  /* しだ専用の使われ方の画面(2026-12-29): nico-src/admin/index.html をそのまま /admin/ に置く。数字は admin_usage() がしだのアカウントにだけ返す */
  mkdirSync(join(newRepo, "admin"), { recursive: true });
  writeFileSync(join(newRepo, "admin", "index.html"), readFileSync(join(root, "admin", "index.html")));
  console.log("built (新しいアドレス) -> " + newRepo);
} else writeFileSync(join(out, "old.html"), oldHtml);
const art = page(false)
  .replace("<!doctype html>", "")
  .replace('<html lang="ja"><head><meta charset="utf-8">', "")
  .replace('<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">', '<meta name="claude:viewport-fit-sides" content="cover">')
  .replace("</style></head>", "</style>")
  .replace("<body>", "")
  .replace("</body></html>", "")
  .trim();
writeFileSync(join(out, "artifact.html"), art);
// claude.ai に出し直すとき用:<!DOCTYPE html> から始まる形(Artifact の publish はこの形でないと受け付けない)
writeFileSync(join(out, "artifact-doc.html"), '<!DOCTYPE html>\n<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">\n' + art.replace('<div class="bg-glow">', '</head><body>\n<div class="bg-glow">') + "\n</body></html>\n");
console.log("artifact " + Buffer.byteLength(art) + " bytes");
