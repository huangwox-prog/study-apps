// テスト用のページを tests/site/clear/ に作る(node tests/prepare.mjs)
// - cloud.html : ログインあり(偽の Supabase = mock-supabase.js)
// - plain.html / new.html / xss.html : ログインなし(今までどおり)
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url)), root = join(here, ".."), out = process.env.SITE_OUT ? join(process.env.SITE_OUT, "clear") : join(here, "site", "clear");
mkdirSync(out, { recursive: true });
const cloudPath = join(root, "src", "cloud.js"), real = readFileSync(cloudPath, "utf8");
const build = () => { execSync("node build.mjs" + (process.env.NOMIN ? " --no-min" : ""), { cwd: root }); return readFileSync(join(root, "nico-new", "index.html"), "utf8"); };
try {
  writeFileSync(cloudPath, real.replace(/const SUPABASE_URL = "[^"]*";/, 'const SUPABASE_URL = "https://x.supabase.co";').replace(/const SUPABASE_ANON_KEY = "[^"]*";/, 'const SUPABASE_ANON_KEY = "test";').replace(/const TURNSTILE_SITE_KEY = "[^"]*";/, 'const TURNSTILE_SITE_KEY = "";')); // ロボット対策は captcha.cjs だけで試す
  const cloudHtml = build();
  writeFileSync(join(out, "cloud.html"), cloudHtml.replace(/<script src="https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@[^"]*"[^>]*><\/script>/, '<script src="/mock-supabase.js"></script>'));
  // remote.html: mock-server.cjs につなぐ版(何台のブラウザからでも同じデータ)
  writeFileSync(join(out, "remote.html"), cloudHtml.replace(/<script src="https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@[^"]*"[^>]*><\/script>/, '<script src="/mock-supabase-remote.js"></script>'));
  // cloud-cap.html: ロボット対策(Turnstile)のテスト用のキーを入れた版(captcha.cjs だけが使う)
  writeFileSync(cloudPath, real.replace(/const SUPABASE_URL = "[^"]*";/, 'const SUPABASE_URL = "https://x.supabase.co";').replace(/const SUPABASE_ANON_KEY = "[^"]*";/, 'const SUPABASE_ANON_KEY = "test";').replace(/const TURNSTILE_SITE_KEY = "[^"]*";/, 'const TURNSTILE_SITE_KEY = "1x00000000000000000000AA";'));
  writeFileSync(join(out, "cloud-cap.html"), build().replace(/<script src="https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@[^"]*"[^>]*><\/script>/, '<script src="/mock-supabase.js"></script>'));
  writeFileSync(cloudPath, real.replace(/const SUPABASE_URL = "[^"]*";/, 'const SUPABASE_URL = "";'));
  const plain = build();
  for (const n of ["plain", "new", "xss"]) writeFileSync(join(out, n + ".html"), plain);
  // テストでは「1分で体験」を最初から終えた扱いにする(案内が画面をふさいで、ほかのテストが押せなくなるため)。
  // tour.cjs は URL に ?tour=1 をつけて、体験を出す
  const TOUR_OFF = `<script>try{if(!/[?&]tour=1/.test(location.search))localStorage.setItem("nico-tour-done","1")}catch(e){}</script>`;
  for (const n of ["plain", "new", "xss", "cloud", "remote", "cloud-cap"]) {
    const f = join(out, n + ".html");
    try { writeFileSync(f, readFileSync(f, "utf8").replace(/<head>/i, "<head>" + TOUR_OFF)); } catch (e) {}
  }
} finally { writeFileSync(cloudPath, real); execSync("node build.mjs", { cwd: root }); }
copyFileSync(join(here, "mock-supabase.js"), join(out, "..", "mock-supabase.js"));
copyFileSync(join(here, "mock-supabase-remote.js"), join(out, "..", "mock-supabase-remote.js"));
console.log("テスト用のページを作りました");
