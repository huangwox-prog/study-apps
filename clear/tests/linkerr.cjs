const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const srv = http.createServer((q, r) => { const f = path.join(__dirname, "site", q.url.split("?")[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": f.endsWith(".js") ? "text/javascript" : "text/html" }); r.end(d); }); }).listen(8781);
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const p = await br.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto("http://localhost:8781/clear/cloud.html#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired");
  await p.waitForSelector("#auth-form");
  const t = await p.textContent(".auth-msg").catch(() => "");
  console.log((t.includes("期限") ? "OK  " : "NG  ") + "期限切れのリンク: わけが出る " + t.slice(0, 30));
  console.log(errs.length ? "ERR " + errs.join(" | ") : "エラーなし"); await br.close(); srv.close();
})();
