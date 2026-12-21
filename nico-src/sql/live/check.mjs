// 本番の関数とリポジトリの SQL がずれていないかを確かめる
// 1) Supabase の SQL エディタで、下の QUERY を流して結果(JSON)を live.json に保存する
// 2) node sql/live/check.mjs sql/live/live.json  → リポジトリのどこにも同じ中身がない関数を出す
// 比べるのは、関数の中身(空白を除く)の md5
import { readFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
export const QUERY = `select json_agg(json_build_object('f', p.proname, 'm', md5(regexp_replace(prosrc, '\\s+', '', 'g')))) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.prokind = 'f';`;
const here = dirname(fileURLToPath(import.meta.url)), root = join(here, "..", "..");
const files = [join(root, "supabase"), join(root, "sql"), here].flatMap((d) => readdirSync(d).filter((n) => n.endsWith(".sql")).map((n) => join(d, n)));
const have = {};
for (const f of files) {
  const s = readFileSync(f, "utf8");
  for (const m of s.matchAll(/create or replace function public\.(\w+)\(/gi)) {
    const rest = s.slice(m.index + m[0].length), q = rest.match(/\bas\s+(\$[a-z_]*\$)/i);
    if (!q) continue;
    const a = q.index + q[0].length, b = rest.indexOf(q[1], a);
    (have[m[1]] ||= new Set()).add(createHash("md5").update(rest.slice(a, b).replace(/\s+/g, "")).digest("hex"));
  }
}
if (!process.argv[2]) { console.log("使い方: node sql/live/check.mjs live.json\n本番で流す SQL:\n" + QUERY); process.exit(0); }
const live = JSON.parse(readFileSync(process.argv[2], "utf8"));
const rows = Array.isArray(live) && live[0] && live[0].json_agg ? live[0].json_agg : live;
const bad = rows.filter((r) => !(have[r.f] && have[r.f].has(r.m))).map((r) => r.f);
console.log(bad.length ? "ずれている関数: " + bad.join(", ") : "全部そろっています(" + rows.length + "個)");
process.exitCode = bad.length ? 1 : 0;
