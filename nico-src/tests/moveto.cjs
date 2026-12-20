// アドレスの引っ越し(2026-12-20 nico-system.com へ)を、本番と同じ2つのアドレスで通しで確かめる
// 前のアドレス https://huangwox-prog.github.io/study-apps/nico/ → ../../nico/、新しいアドレス https://nico-system.com/ → ../../../nico-system/
const { chromium, webkit } = require(process.env.PLAYWRIGHT || "playwright");
const fs = require("fs"), path = require("path");
const OLD = path.join(__dirname, "..", "..", "nico"), NEW = path.join(__dirname, "..", "..", "..", "nico-system");
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
const serve = (dir, strip) => (route) => { const u = new URL(route.request().url()); let p = u.pathname.replace(strip, "") || "index.html"; if (p.endsWith("/")) p += "index.html"; const f = path.join(dir, p); if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: "" }); route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: f.endsWith(".js") ? "text/javascript" : f.endsWith(".png") ? "image/png" : "text/html; charset=utf-8" }); };
async function run(B, name) {
  console.log("== " + name);
  let br; try { br = await B.launch(name === "chromium" ? { args: ["--no-sandbox"] } : {}); } catch (e) { if (!/Executable doesn't exist/.test(e.message)) throw e; console.log("(この環境には " + name + " がないので、とばす)"); return; }
  const ctx = await br.newContext({ viewport: { width: 820, height: 1100 } });
  await ctx.route(/^https:\/\/huangwox-prog\.github\.io\/study-apps\/nico\//, serve(OLD, /^\/study-apps\/nico\//));
  await ctx.route(/^https:\/\/nico-system\.com\//, serve(NEW, /^\//));
  await ctx.route(/jsdelivr|goatcounter|zgo\.at|challenges\.cloudflare|supabase\.co/, (r) => r.abort());
  const P = await ctx.newPage(); const errs = []; P.on("pageerror", (e) => errs.push(e.message));
  const O = "https://huangwox-prog.github.io/study-apps/nico/";
  // 1) 何もない人: すぐ転送。?code= と # もそのまま
  await P.goto(O + "?code=AB12#x");
  await P.waitForURL(/nico-system\.com/, { timeout: 8000 }).catch(() => {});
  ok(P.url() === "https://nico-system.com/?code=AB12#x", "データがない人は新しいアドレスへ転送(?code= と # も渡す) " + P.url());
  // 2) ログインせずに作った試合がある人: 前のアドレスのまま開き、案内が出る
  await P.goto(O + "manifest.webmanifest");
  await P.evaluate(() => { localStorage.clear(); localStorage.setItem("arca-league-v1", JSON.stringify({ ev1: { id: "ev1", name: "前の練習試合", type: "practice", players: [], rounds: [] }, s1: { id: "s1", guestSample: true, name: "見本" } })); localStorage.setItem("clear-guest", "1"); localStorage.setItem("sb-abc123-auth-token", '{"fake":1}'); localStorage.setItem("arca-league-theme", "dark"); localStorage.setItem("other-app", "x"); localStorage.setItem("arca-league-v1#roster", JSON.stringify({ players: [{ id: "r1", name: "山田", active: true }, { id: "r2", name: "佐藤", active: true }], updatedAt: 5 })); localStorage.setItem("arca-league-v1:0a1b-2c", JSON.stringify({ ev5: { id: "ev5", name: "まだ送っていない試合", updatedAt: 9 } })); localStorage.setItem("arca-league-v1:0a1b-2c:dirty", JSON.stringify(["ev5"])); });
  await P.goto(O); await P.waitForTimeout(1500);
  ok(P.url().startsWith(O), "データがある人は前のアドレスのまま開く");
  await P.waitForSelector(".move-note", { timeout: 8000 }).catch(() => {});
  const note = await P.evaluate(() => (document.querySelector(".move-note") || {}).innerText || "");
  ok(/nico-system\.com/.test(note) && /引っ越しました/.test(note), "はじめの画面に引っ越しの案内が出る");
  // 新しいアドレスには前から別の試合がある(上書きしないこと)
  const N = await ctx.newPage(); await N.goto("https://nico-system.com/manifest.webmanifest"); await N.evaluate(() => { localStorage.clear(); localStorage.setItem("arca-league-v1", JSON.stringify({ ev9: { id: "ev9", name: "新しい方の試合" } })); localStorage.setItem("arca-league-theme", "light"); localStorage.setItem("arca-league-v1#roster", JSON.stringify({ players: [{ id: "r2", name: "佐藤(新)", active: true }, { id: "r9", name: "鈴木", active: true }], updatedAt: 3 })); localStorage.setItem("arca-league-v1:0a1b-2c:dirty", JSON.stringify(["ev7"])); }); await N.close();
  const pop = P.waitForEvent("popup").catch(() => null);
  await P.click('.move-note [data-action="move-out"]');
  await pop;
  await P.waitForURL(/nico-system\.com/, { timeout: 15000 }).catch(() => {});
  await P.waitForTimeout(1500);
  ok(/^https:\/\/nico-system\.com\/$/.test(P.url()), "押すと新しいアドレスに移る " + P.url());
  const got = await P.evaluate(() => ({ ev: Object.keys(JSON.parse(localStorage.getItem("arca-league-v1") || "{}")).sort().join(","), g: localStorage.getItem("clear-guest"), sb: localStorage.getItem("sb-abc123-auth-token"), th: localStorage.getItem("arca-league-theme"), other: localStorage.getItem("other-app"), ro: (JSON.parse(localStorage.getItem("arca-league-v1#roster") || "{}").players || []).map((x) => x.name).join(","), uc: Object.keys(JSON.parse(localStorage.getItem("arca-league-v1:0a1b-2c") || "{}")).join(","), di: localStorage.getItem("arca-league-v1:0a1b-2c:dirty"), toast: (document.querySelector("#toast") || {}).textContent || "" }));
  ok(got.ev === "ev1,ev9,s1", "試合が移り、新しい方の試合も残る " + got.ev);
  ok(got.g === "1" && got.sb === '{"fake":1}', "ログインせずに使う設定とログインのしるしも移る");
  ok(got.th === "light", "新しい方にもともとある設定は上書きしない");
  ok(got.ro === "佐藤(新),鈴木,山田", "マイ選手(名簿)も移る。新しい方の選手はそのまま " + got.ro);
  ok(got.uc === "ev5" && got.di === '["ev7","ev5"]', "ログイン中の人の控えと、まだ送っていない変更も移る " + got.uc + " " + got.di);
  ok(got.other === null, "にこシステム以外のデータは運ばない");
  ok(/1 件の試合を移しました/.test(got.toast), "何件移したか出る: " + got.toast);
  ok(ctx.pages().length === 1, "開いた画面は閉じて、1つだけになる (" + ctx.pages().length + ")");
  // 3) もう一度前のアドレスを開くと、転送される
  await P.goto(O + "?code=ZZ"); await P.waitForURL(/nico-system\.com/, { timeout: 8000 }).catch(() => {});
  ok(P.url() === "https://nico-system.com/?code=ZZ", "移ったあとは前のアドレスを開いても転送 " + P.url());
  // 4) マイ選手(名簿)だけある人も、転送せず前のアドレスで案内を出す
  await P.goto(O + "manifest.webmanifest");
  await P.evaluate(() => { localStorage.clear(); localStorage.setItem("arca-league-v1#roster", JSON.stringify({ players: [{ id: "r1", name: "山田", active: true }], updatedAt: 1 })); });
  await P.goto(O); await P.waitForTimeout(1500);
  ok(P.url().startsWith(O), "マイ選手だけある人も前のアドレスのまま開く " + P.url());
  ok(!errs.length, "エラーなし " + errs.join(" / "));
  await br.close();
}
(async () => { for (const [B, n] of [[chromium, "chromium"], [webkit, "webkit"]]) await run(B, n); console.log(ng ? `NG ${ng}` : "全部OK"); process.exit(ng ? 1 : 0); })();
