// 組み忘れ防止(12/27): 回転を作る前に「出場しない」の人を名前つきで確かめる。jsdom: JSDOM=…/node_modules/jsdom node tests/outcheck.cjs nico-new/index.html
const jsd = require(process.env.JSDOM || "jsdom"), fs = require("fs");
const html = fs.readFileSync(process.argv[2], "utf8");
const errs = [], vc = new jsd.VirtualConsole();
vc.on("jsdomError", (e) => { const s = String((e && e.message) || e); if (!/parse CSS|Not implemented/.test(s)) errs.push(s.slice(0, 300)); });
const dom = new jsd.JSDOM(html, { runScripts: "dangerously", pretendToBeVisual: true, url: "http://localhost/clear/plain.html", virtualConsole: vc,
  beforeParse(w) { w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }); w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {}; w.print = () => {}; w.confirm = () => true; w.CSS = { escape: (s) => String(s).replace(/["\\]/g, "\\$&"), supports: () => true }; } });
const w = dom.window;
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
setTimeout(() => {
  try {
    const App = w.App, Core = w.eval("Core");
    const asks = []; let answer = true;
    App.askOk = (m) => (asks.push(m), answer);
    App.A.sample({ dataset: { type: "demo" } });
    let e = App.ev();
    e.practice.rounds = []; e.pairs.slice().forEach((p) => Core.removePair(e, p.id));
    e.players.forEach((p) => (p.single = true));
    const [x, y, z] = e.players;
    x.single = false; y.single = false;
    App.commit(); App.ui.tab = "rounds"; App.render();
    // 1回目: 聞く。いいえ → 作らない
    answer = false; asks.length = 0;
    App.A["first-round"]();
    e = App.ev();
    ok(asks.length === 1 && asks[0].includes(x.name) && asks[0].includes(y.name) && /出場しない」の人が 2人/.test(asks[0]), "その日の最初の回転: 出場しない2人を名前つきで聞く");
    ok(e.practice.rounds.length === 0, "「いいえ」なら回転を作らない");
    ok(!/前の回転で試合に出ていた/.test(asks[0]), "まだだれも試合に出ていないときは「前に出ていた」の印なし");
    // はい → 作る
    answer = true; asks.length = 0;
    App.A["first-round"]();
    e = App.ev();
    ok(e.practice.rounds.length === 1 && asks.length === 1, "「はい」なら今までどおり作る");
    const r1 = e.practice.rounds[0];
    ok(!r1.matches.some((m) => [...m.a, ...m.b].some((id) => id === x.id || id === y.id)), "出場しない人は試合に入らない(今までどおり)");
    // 2回目: 同じ顔ぶれ → 聞かない
    asks.length = 0;
    App.A["first-round"]();
    e = App.ev();
    ok(e.practice.rounds.length === 2 && asks.length === 0, "前の回転と同じ顔ぶれなら聞かない");
    // 3回目: z が新しく出場しない → 聞く。前に出ていた印
    const zp = e.players.find((p) => p.id === z.id); zp.single = false; App.commit();
    asks.length = 0;
    App.A["first-round"]();
    ok(asks.length === 1 && /出場しない」の人が 3人/.test(asks[0]), "新しく出場しない人が増えたら聞く(3人)");
    const zl = asks[0].split("\n").find((l) => l.includes(zp.name)) || "";
    ok(/前の回転で試合に出ていた/.test(zl), "前の回転で出ていた人に印: " + zl);
    ok(asks[0].split("\n").indexOf(zl) < asks[0].split("\n").findIndex((l) => l.includes(x.name)), "前に出ていた人を先に並べる");
    // 全員出る → 聞かない
    App.ev().players.forEach((p) => (p.single = true)); App.commit();
    asks.length = 0;
    App.A["first-round"]();
    ok(asks.length === 0, "出場しない人がいなければ聞かない");
  } catch (err) { ng++; console.log("NG  例外 " + (err && err.stack)); }
  if (errs.length) { ng++; console.log("NG  画面のエラー: " + errs.join(" / ")); }
  console.log(ng ? `NG ${ng}件` : "エラーなし");
  process.exit(ng ? 1 : 0);
}, 300);
