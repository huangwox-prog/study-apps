// 名簿の貼り付け: ダブルスのペアの書き方(学校なし・(学校)・「-」・空白)と「2行で1ペア」。大会は、写せる試合ができるまで「Excelに貼り付け」を出さない(1/1)
const { ok, finish, sleep, openDom } = require("./lib/dom.cjs");
const P = [["相川 美緒", "石田 楓"], ["上野 沙羅", "江口 凛"], ["大森 結衣", "加藤 奈々"], ["木下 花", "小西 真央"]], S = ["青空高校", "若葉高校", "東高校", "青空高校"];
const f = (n) => n.split(" ")[0], z = (n) => n.replace(" ", ""), J = (g) => P.map(([a, b], i) => g(a, b, S[i], i)).join("\n");
const F = "相川 美緒+石田 楓/青空高校", N = "相川 美緒+石田 楓/", M = "相川+石田/青空高校";
// [説明, 貼る字, 1組目, 押すもの]
const pairs = [
  ["氏名・氏名 だけ", J((a, b) => `${a}・${b}`), N],
  ["1組だけでも", "相川 美緒・石田 楓", N, "", 1],
  ["氏名・氏名(学校)", J((a, b, s) => `${a}・${b}(${s})`), F],
  ["氏名・氏名（学校）全角", J((a, b, s) => `${a}・${b}（${s}）`), F],
  ["全部が半角の空白", J((a, b, s) => `${a}・${b} ${s}`), F],
  ["全部が全角の空白", J((a, b, s) => `${a}・${b} ${s}`.replace(/ /g, "　")), F],
  ["「・」の前後に空白", J((a, b, s) => `${a} ・ ${b}　${s}`), F],
  ["学校が前", J((a, b, s) => `${s}　${a}・${b}`), F],
  ["「高校」のない学校", "相川 美緒・石田 楓 青空\n上野 沙羅・江口 凛 若葉", "相川 美緒+石田 楓/青空", "", 2],
  ["名字-名字 学校", J((a, b, s) => `${f(a)}-${f(b)} ${s}`), M],
  ["氏名 - 氏名 学校", J((a, b, s) => `${a} - ${b} ${s}`), F],
  ["名字/名字 学校", J((a, b, s) => `${f(a)}/${f(b)} ${s}`), M],
  ["氏名 / 氏名", J((a, b) => `${a} / ${b}`), N],
  ["氏名　氏名　学校", J((a, b, s) => `${a}　${b}　${s}`), F],
  ["氏名　氏名 だけ", J((a, b) => `${a}　${b}`), N],
  ["番号 1. つき", J((a, b, s, i) => `${i + 1}. ${a}・${b}　${s}`), F],
  ["ランクつき", J((a, b, s) => `${a}・${b}　${s}　4`), F],
  ["見出しつき", "選手・選手　学校\n" + J((a, b, s) => `${a}・${b}　${s}`), F],
  ["2人の学校がちがう", J((a, b, s) => `${a}(${s})・${b}(南高校)`), "相川 美緒+石田 楓/青空高校,南高校"],
  ["2人の学校がちがう(空白)", J((a, b, s) => `${a} ${s}・${b} 南高校`), "相川 美緒+石田 楓/青空高校,南高校"],
  ["名字 名字 学校 は「1行に1ペア」で", J((a, b, s) => `${f(a)} ${f(b)} ${s}`), M, "pair"],
  ["氏名・氏名 だけを「1行に1ペア」で", J((a, b) => `${a}・${b}`), N, "pair"],
  ["今までの 名字・名字　学校", J((a, b, s) => `${f(a)}・${f(b)}　${s}`), M],
  ["Excel 名字-名字|学校", J((a, b, s) => `${f(a)}-${f(b)}\t${s}`), M],
  ["Excel 氏名・氏名|学校", J((a, b, s) => `${a}・${b}\t${s}`), F],
  ["Excel 氏名|氏名|学校", J((a, b, s) => `${a}\t${b}\t${s}`), F],
  ["2行で1ペア", J((a, b, s) => `${a}　${s}\n${b}　${s}`), F, "two"],
  ["2行で1ペア 名前だけ", J((a, b) => `${a}\n${b}`), N, "two"],
  ["2行で1ペア 空いた行あり", J((a, b, s) => `${a}　${s}\n${b}　${s}\n`), F, "two"],
  ["2行で1ペア Excel", "氏名\t学校\n" + J((a, b, s) => `${a}\t${s}\n${b}\t${s}`), F, "two"],
  ["2行で1ペア 学校がちがう", J((a, b, s) => `${a}　${s}\n${b}　南高校`), "相川 美緒+石田 楓/青空高校,南高校", "two"],
];
// 1人の行は、ペアにしない
const ones = [
  ["氏名 学校", J((a, b, s) => `${a} ${s}\n${b} ${s}`), "相川 美緒/青空高校"],
  ["氏名だけ", J((a, b) => `${a}\n${b}`), "相川 美緒/"],
  ["つめた氏名　学校", J((a, b, s) => `${z(a)}　${s}\n${z(b)}　${s}`), "相川美緒/青空高校"],
  ["2つの学校(県-学校)", J((a, b) => `${a} 山形-中央高校\n${b} 山形-中央高校`), "相川 美緒/山形-中央高校"],
  ["チームで出る 2校の名前", J((a, b) => `${a}　東高・西高\n${b}　東高・西高`), "相川 美緒/東高"],
  ["氏名 - 学校", J((a, b, s) => `${a} - ${s}\n${b} - ${s}`), null],
  ["2行の名簿で「1行に1人」", J((a, b, s) => `${a}・${b}　${s}`), null, "one"],
];
(async () => {
  const { w, q, qa, click, errs } = openDom();
  await sleep(1500);
  const paste = (text, k) => {
    const e = w.App.ev(); e.players.length = 0; e.pairs.length = 0; w.App.ui.imp = null;
    const box = q("#paste-box"); box.value = text; box.dispatchEvent(new w.Event("input", { bubbles: true }));
    if (k) click(q(`[data-action="imp-layout"][data-k="${k}"]`));
    click(q('[data-action="imp-go"]'));
    return w.App.ev();
  };
  const open = (mode, type) => { w.App.newEvent(mode, "x", type); click(qa("button").find((b) => b.textContent === "名簿を貼り付け")); };
  const show = (e) => { const p = e.pairs[0]; if (!p) return e.players.slice(0, 2).map((x) => x.name + "/" + x.school).join(" "); const a = e.players.find((x) => x.id === p.a), b = e.players.find((x) => x.id === p.b); return `${a.name}+${b.name}/${[...new Set([a.school, b.school])].join(",")}`; };
  for (const [mode, type] of [["tournament", "doubles"], ["practice", "singles"]]) {
    open(mode, type);
    const lab = mode === "practice" ? "練習: " : "大会: ";
    for (const [label, text, want, k, n = 4] of pairs) {
      if (k === "two" && mode === "practice") continue;
      const e = paste(text, k), got = show(e);
      ok(got === want && e.pairs.length === n && e.players.length === n * 2, `${lab}${label} → ${got} ${e.players.length}人${e.pairs.length}組`);
    }
    for (const [label, text, want, k] of ones) {
      const e = paste(text, k === "one" ? k : ""), p = e.players[0];
      ok(e.pairs.length === 0 && (want == null || `${p.name}/${p.school}` === want), `${lab}1人のまま: ${label} → ${p.name}/${p.school} ${e.players.length}人${e.pairs.length}組`);
    }
    const lay = () => { const b = q("#paste-box"); b.value = "相川 美緒"; b.dispatchEvent(new w.Event("input", { bubbles: true })); return !!q('[data-k="two"]'); };
    ok(lay() === (mode !== "practice"), lab + "「2行で1ペア」は" + (mode === "practice" ? "出ない" : "出る"));
  }
  // 学校と同じ終わり方の名字(田中・日高・阿部など)は、左でも右でも名字のまま
  for (const mode of ["tournament", "practice"]) {
    open(mode, mode === "practice" ? "singles" : "doubles");
    for (const x of ["田中", "日高", "阿部", "長谷部", "倉中"]) {
      const A = `${x} 美里`, B = "佐藤 花", s = "若葉高校";
      const list = [[`${A}・${B}　${s}`, A, B, s], [`${B}・${A}　${s}`, B, A, s], [`${A}・${B} ${s}`, A, B, s], [`${B}・${A} ${s}`, B, A, s], [`${A}・${B}`, A, B, ""], [`${B}・${A}`, B, A, ""], [`${A}・${B}（${s}）`, A, B, s], [`${B}・${A}(${s})`, B, A, s], [`${s}　${A}・${B}`, A, B, s], [`${s}　${B}・${A}`, B, A, s], [`${A} 東高・${B} 西高`, A, B, "東高,西高"], [`${A} - ${B} ${s}`, A, B, s], [`${A} ${B} ${s}`, A, B, s], [`${A} ${B}`, A, B, ""], [`${B} ${A}`, B, A, ""]];
      const bad = list.filter(([text, a, b, sc]) => show(paste(text)) !== `${a}+${b}/${sc}`).map(([text]) => text + " → " + show(paste(text)));
      ok(!bad.length, `${mode} 名字「${x}」${list.length}通り ${bad.join(" | ")}`);
      const one = paste(`${A}　${s}\n${B}　${s}`);
      ok(one.pairs.length === 0 && one.players[0].name === A && one.players[0].school === s, `${mode} 名字「${x}」1人の行はそのまま`);
    }
    for (const [text, want] of [["田中 美里・阿部 花　若葉高校", "田中 美里+阿部 花/若葉高校"], ["田中・阿部　若葉高校", "田中+阿部/若葉高校"], ["東高 相川・石田", "相川+石田/東高"], ["東高　相川 美緒・石田 楓", "相川 美緒+石田 楓/東高"], ["東中 田中 美里・佐藤 花", "田中 美里+佐藤 花/東中"]]) {
      const got = show(paste(text));
      ok(got === want, `${mode} ${text} → ${got}`);
    }
  }
  // まちがえて下の名前が学校に入っている人がいても、貼り足したペアの下の名前は学校にしない
  open("tournament", "doubles");
  for (const text of ["高木 凛・土屋 花　若葉高校", "高木 凛・土屋 花", "高木 凛・土屋 花 若葉高校", "若葉高校　高木 凛・土屋 花", "高木 凛・土屋 花（若葉高校）", "高木 凛 土屋 花 若葉高校", "高木 凛 土屋 花", "高木 凛 - 土屋 花 若葉高校"]) {
    const e = w.App.ev(); e.players.length = 0; e.pairs.length = 0; w.App.ui.imp = null;
    for (const s of ["凛", "花"]) e.players.push({ id: "k" + s, name: "相川 " + s + "子", school: s, level: 3 });
    const b = q("#paste-box"); b.value = text; b.dispatchEvent(new w.Event("input", { bubbles: true })); click(q('[data-action="imp-go"]'));
    const got = show(w.App.ev());
    ok(got === "高木 凛+土屋 花/" + (text.includes("若葉") ? "若葉高校" : ""), `学校が「凛」「花」の人がいる: ${text} → ${got}`);
  }
  // 確かめる名簿は、1組(1人)で1行
  const prev = (text, k) => { const b = q("#paste-box"); b.value = text; b.dispatchEvent(new w.Event("input", { bubbles: true })); if (k) click(q(`[data-action="imp-layout"][data-k="${k}"]`)); return [q(".imp-box p b").parentElement.textContent, ...[...qa(".imp-list li")].map((x) => [...x.children].map((y) => y.textContent).join("|") || x.textContent)].join(" / "); };
  open("tournament", "doubles");
  let v = prev(J((a, b, s) => `${a}　${s}\n${b}　${s}`), "two");
  ok(v === "ペア4組(8人) を取り込みます / 相川 美緒・石田 楓|青空高校・ランク3 / 上野 沙羅・江口 凛|若葉高校・ランク3 / 大森 結衣・加藤 奈々|東高校・ランク3 / ほか1組", "1組で1行: " + v);
  v = prev(J((a, b) => `${a}\n${b}`));
  ok(v === "8人 を取り込みます / 相川 美緒|学校なし・ランク3 / 石田 楓|学校なし・ランク3 / 上野 沙羅|学校なし・ランク3 / ほか5人", "1人で1行: " + v);
  v = prev("相川 美緒　青空高校");
  ok(v === "1人 を取り込みます / 相川 美緒|青空高校・ランク3", "3行までなら「ほか」は出ない: " + v);
  // あまった1人・ふりがな・学年
  open("tournament", "doubles");
  let e = paste("氏名\tふりがな\t学校\t学年\n相川 美緒\tあいかわ みお\t青空高校\t2\n石田 楓\tいしだ かえで\t若葉高校\t1\n上野 沙羅\tうえの さら\t青空高校\t2", "two");
  ok(e.players.length === 3 && e.pairs.length === 1 && e.players[0].kana === "あいかわ みお" && e.players[1].school === "若葉高校" && e.players[1].grade, "2行で1ペア: あまった1人はペアなし・ふりがなと学年はそれぞれ");
  open("tournament", "singles");
  const b = q("#paste-box"); b.value = "相川 美緒"; b.dispatchEvent(new w.Event("input", { bubbles: true }));
  ok(!q('[data-k="two"]') && !q('[data-k="pair"]'), "シングルスには出ない");
  // 緑のボタン: 大会の種目は、試合ができてから。練習試合と、1つだけの対戦表は今までどおり
  ok(!!q('.hero [data-action="toggle-export"]'), "大会でない対戦表は今までどおり出る");
  w.App.newEvent("practice", "p"); ok(!!q('.hero [data-action="toggle-export"]'), "練習試合は今までどおり出る");
  click(q('[data-action="home"]')); click(q('.make-grid [data-mode="taikai"]')); q("[name=name]").value = "大会"; qa("input[name=ev]")[2].click();
  click(q('form[data-form="taikai-create"] button[type=submit]')); await sleep(50); click(q(".tk-open"));
  ok(!q('.hero [data-action="toggle-export"]'), "大会の種目: 名簿を入れる前は出ない");
  click(qa("button").find((x) => x.textContent === "名簿を貼り付け")); paste(pairs[0][1]);
  ok(!q('.hero [data-action="toggle-export"]'), "名簿だけでも出ない");
  click(q('.tab[data-tab="bracket"]')); click(q('[data-action="build"]')); await sleep(50);
  ok(!!q('.hero [data-action="toggle-export"]'), "表を作ると出る"); click(q('[data-action="toggle-export"]'));
  ok(!!q('[data-action="x-copy"]'), "押すとコピーできる");
  ok(!errs.length, "エラーなし " + errs.join(" / "));
  await finish();
})();
