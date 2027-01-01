// 大人数のトーナメントの組み合わせ(2027-01-02): 速い計算にしても、前の計算と同じ並びになる / 512人でもすぐできる
//   node drawspeed.cjs            … 確かめる
//   node drawspeed.cjs <core.js>  … ほかの core.js の並びの印を出す(下の WANT を作り直すとき。WANT は 1/2 より前の計算で作った)
const crypto = require("crypto"), path = require("path");
const C = require(process.argv[2] ? path.resolve(process.argv[2]) : "../src/core.js");
const rnd = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const KEYS = ["pair", "rank", "school", "block", "pref"];
/** 架空の名簿。学校の数・1校だけ多い・シード・優先順位・前の年の1回戦・同じ大会のペア を、番号ごとに変える */
const make = (n, k) => {
  const r = rnd(n * 1000 + k), dbl = k % 5 === 3, e = C.blankEvent({ mode: "tournament", type: dbl ? "doubles" : "singles" });
  const S = k % 4 === 3 ? 4 : k % 4 === 2 ? Math.ceil(n / 2) : Math.max(3, Math.ceil(n / 5));
  const P = (id) => { const s = k % 4 === 1 && r() < 0.35 ? 0 : Math.floor(r() * S); return { id, name: "選手" + id, school: "学校" + s, pref: ["山形県", "宮城県", "秋田県"][s % 3], block: "地区" + (s % 7), level: 1 + Math.floor(r() * 5) }; };
  for (let i = 0; i < (dbl ? 2 * n : n); i++) e.players.push(P("p" + i));
  if (dbl) for (let i = 0; i < n; i++) e.pairs.push({ id: "w" + i, a: "p" + 2 * i, b: "p" + (2 * i + 1), level: 3 });
  if (k % 3 === 0) C.entries(e).slice(0, Math.min(16, n >> 1)).forEach((x, i) => (e.seeds[x.id] = i + 1));
  if (k % 6 >= 4) e.drawPri = KEYS.slice(k % 5).concat(KEYS.slice(0, k % 5));
  if (k % 8 === 5) e.drawOff = [KEYS[k % 5]];
  if (!dbl && n > 16 && k % 4 === 2) { e.partnerOf = {}; for (let i = 0; i + 1 < n / 2; i += 2) { e.partnerOf["p" + i] = "p" + (i + 1); e.partnerOf["p" + (i + 1)] = "p" + i; } }
  if (!dbl && k % 7 === 2) e.prevR1 = e.players.slice(0, n >> 1).map((p, i) => [`${p.name}|${p.school}`, `${e.players[n - 1 - i].name}|${e.players[n - 1 - i].school}`]);
  return e;
};
const sign = (n) => { const h = crypto.createHash("md5"); for (let k = 0; k < (n > 40 ? 4 : 24); k++) { const e = make(n, k); C.buildBracket(e, n * 7 + k); h.update(JSON.stringify(e.bracket)); } return h.digest("hex").slice(0, 12); };
const WANT = {"5":"addde80a40cc","8":"78cd757f23a3","13":"67eca45cda05","16":"87777b0f1e45","24":"869876689dfb","32":"a66a7c0e0288","48":"f9f0ee3b27e4","64":"609407ae6528"};
const SIZES = [5, 8, 13, 16, 24, 32, 48, 64];
if (process.argv[2]) { console.log(JSON.stringify(Object.fromEntries(SIZES.map((n) => [n, sign(n)])))); process.exit(0); }
const { ok, finish } = require("./lib/check.cjs");
SIZES.forEach((n) => ok(sign(n) === WANT[n], `${n}人: 前の計算と同じ並び`));
for (const n of [256, 512]) {
  const e = make(n, 2), t = Date.now(); C.buildBracket(e, 1); const ms = Date.now() - t, s = e.bracket.slots;
  ok(ms < 3000, `${n}人: すぐできる(${ms}ミリ秒。前は256人で約13秒、512人で2分半)`);
  ok(new Set(s).size === n && s.length === n, `${n}人: 全員が1回ずつ表に入る`);
  const m = C.entryMap(e); let same = 0; for (let i = 0; i < n; i += 2) if (m[s[i]].school === m[s[i + 1]].school) same++;
  ok(same === 0, `${n}人: 1回戦で同じ学校が当たらない`);
}
// 作ってある表は、読み直しても並びが変わらない
{ const e = make(32, 1); C.buildBracket(e, 5); const b = JSON.stringify(e.bracket); const m = C.migrate(JSON.parse(JSON.stringify(e))); C.bracketState(m); ok(JSON.stringify(m.bracket.slots) === JSON.stringify(JSON.parse(b).slots), "作ってある表は、開き直しても組み直さない"); }
finish();
