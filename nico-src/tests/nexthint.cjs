// 名簿を入れたあとの「次は対戦へ」の案内(12/27)。jsdom: JSDOM=…/node_modules/jsdom node tests/nexthint.cjs nico-new/index.html
const jsd = require(process.env.JSDOM || "jsdom"), fs = require("fs");
const html = fs.readFileSync(process.argv[2], "utf8");
const errs = [], vc = new jsd.VirtualConsole();
vc.on("jsdomError", (e) => { const s = String((e && e.message) || e); if (!/parse CSS|Not implemented/.test(s)) errs.push(s.slice(0, 300)); });
const dom = new jsd.JSDOM(html, { runScripts: "dangerously", pretendToBeVisual: true, url: "http://localhost/clear/plain.html", virtualConsole: vc,
  beforeParse(w) { w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }); w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {}; w.print = () => {}; w.confirm = () => true; w.CSS = { escape: (s) => String(s), supports: () => true }; } });
const w = dom.window, D = w.document;
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); };
const q = (s) => D.querySelector(s);
setTimeout(() => {
  try {
    const App = w.App;
    App.askOk = () => true;
    App.A.sample({ dataset: { type: "demo" } });
    let e = App.ev(); e.practice.rounds = []; App.commit();
    // 道しるべを閉じた人(前から使っている人)
    w.localStorage.setItem("nico-guide-off", "1");
    App.ui.tab = "players"; App.render();
    const h = q(".next-hint");
    ok(!!h && /次は「2 対戦\(回転ごと\)」/.test(h.textContent), "回転がまだないとき、選手の画面に「次は対戦へ」の案内");
    const cards = [...D.querySelectorAll(".card h2")].map((x) => x.textContent);
    ok(h && h.nextElementSibling && /会場|登録/.test(h.nextElementSibling.textContent), "案内は「登録」の一覧の上");
    h.querySelector("button").dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
    ok(App.ui.tab === "rounds", "「対戦へ進む」で対戦のタブ");
    // 回転を作ったら出ない
    App.A["all-single"](); App.A["first-round"](); App.ui.tab = "players"; App.render();
    ok(App.ev().practice.rounds.length === 1 && !q(".next-hint"), "回転を作ったあとは出ない");
    // 道しるべが出ている人には重ねない
    e = App.ev(); e.practice.rounds = []; App.commit(); w.localStorage.removeItem("nico-guide-off"); App.render();
    ok(!!q(".guide") === !q(".next-hint"), "道しるべが出ているときは重ねない(道しるべ " + !!q(".guide") + ")");
    // 選手1人だけのときは出ない
    w.localStorage.setItem("nico-guide-off", "1"); e = App.ev(); const keep = e.players; e.players = keep.slice(0, 1); App.render();
    ok(!q(".next-hint"), "選手が1人だけのときは出ない");
    e.players = keep; App.render();
    // 追加ボタンは学年・県・地区のあと(並びの順番は CSS の order)
    const css = [...D.querySelectorAll("style")].map((s) => s.textContent).join("\n");
    const c2 = css.replace(/\s+/g, "").replace(/"/g, "");
    ok(/add-form\[data-form=add-player\]>\.add-more\{order:1/.test(c2) && /add-form\[data-form=add-player\]>button\[type=submit\]\{order:2/.test(c2), "iPad・スマホで「追加」を学年・県・地区のあとに(CSS)");
  } catch (x) { ng++; console.log("NG  例外 " + (x && x.stack)); }
  if (errs.length) { ng++; console.log("NG  画面のエラー: " + errs.join(" / ")); }
  console.log(ng ? `NG ${ng}件` : "エラーなし"); process.exit(ng ? 1 : 0);
}, 300);
