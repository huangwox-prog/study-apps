// 試合中のまま残っている試合の一覧(しだ 12/26)
const { ok, finish, sleep, openDom } = require("./lib/dom.cjs");
const { w, D, errs, q, qa, click } = openDom();
(async () => {
  await sleep(600);
  const App = w.App; App.askOk = () => true;
  App.A.sample({ dataset: { type: "demo" } });
  let e = App.ev(); e.practice.rounds = []; App.commit();
  App.ui.tab = "rounds"; App.render();
  App.A["first-round"](); App.A["first-round"](); App.A["day-add"](); App.A["first-round"](); App.A["first-round"](); e = App.ev();
  const rs = e.practice.rounds;
  ok(rs.length === 4 && rs[3].day === 2, "1日目2回転・2日目2回転を作った");
  App.render();
  ok(!q('[data-action="pstuck-open"]'), "試合中が無いときはボタンなし");
  const fin = [[15, 3], [15, 4]];
  rs.forEach((r) => r.matches.forEach((m) => (m.g = fin.map((g) => g.slice()))));
  const s1 = rs[0].matches[1]; s1.g = [[8, 6]];               // 1日目1回転目: 途中で止まった
  const s2 = rs[1].matches[0]; s2.g = []; s2.live = true;       // 1日目2回転目: 試合開始のまま
  const s3 = rs[2].matches[2]; s3.g = [[15, 9], [3, 1]];       // 2日目1回転目: 前の回転で試合中
  const now = rs[3].matches[0]; now.g = [[5, 5]];               // 2日目2回転目(いま進んでいる回転): 数えない
  const undo = rs[0].matches[3]; undo.g = [[4, 2]]; undo.live = false; // 「試合中」を取り消した: 数えない
  App.commit(); App.render();
  const btn = q('[data-action="pstuck-open"]');
  ok(btn && /3/.test(btn.textContent), "ボタン「試合中のまま 3」: " + (btn && btn.textContent));
  click(btn); await sleep(30);
  const li = qa(".stuck-list li");
  ok(li.length === 3, "一覧は3試合: " + li.map((x) => x.textContent.replace(/\s+/g, " ")).join(" / "));
  ok(/1日目.*1回転目 2番/.test(li[0].textContent) && /途中/.test(li[0].textContent), "1日目1回転目2番が途中で出る");
  ok(!li.some((x) => x.textContent.includes(App.ev().players.find((p) => p.id === now.a[0]).name) && /2日目.*2回転目/.test(x.textContent)), "いま進んでいる回転は出ない");
  // 表で見る → その日のタブに切り替わる
  App.A["day-sel"]({ dataset: { d: "2" } });
  click(q('.stuck-list [data-action="pjump"]')); await sleep(30);
  ok(App.ui.tab === "rounds" && q(".day-tab.on") && q(".day-tab.on").dataset.d === "1" && !!D.getElementById("pm-" + s1.id), "表で見るで1日目のその試合へ");
  // 点数を入れて終わると消える
  s1.g = [[15, 6], [15, 8]]; App.commit(); App.render();
  ok(q('[data-action="pstuck-open"]') && /2/.test(q('[data-action="pstuck-open"]').textContent) && qa(".stuck-list li").length === 2, "終わった試合は一覧から消える");
  // 「試合中」を取り消すと消える
  App.A["day-sel"]({ dataset: { d: "1" } }); App.render();
  const lb = D.querySelector(`#pm-${s2.id} .live-btn`); click(lb); await sleep(30);
  ok(qa(".stuck-list li").length === 1, "「試合中」を取り消すと消える");
  const before = JSON.stringify(App.ev().practice.rounds.map((r) => r.matches.map((m) => [m.g, m.live])));
  click(q('[data-action="pstuck-open"]')); click(q('[data-action="pstuck-open"]')); await sleep(30);
  ok(JSON.stringify(App.ev().practice.rounds.map((r) => r.matches.map((m) => [m.g, m.live]))) === before, "開け閉めでデータは変わらない");
  ok(!errs.length, "画面のエラーなし " + errs.join(" / "));
  finish();
})();
