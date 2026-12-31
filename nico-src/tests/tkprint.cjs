// 大会運営の印刷: 大会の結果一覧・学校ごとの参加者一覧・リーグの順位表
const { ok, finish, TAB, launch, newPage, openFresh, showAllSections, makePDF } = require("./lib/browser.cjs");
(async () => {
  const br = await launch();
  const { p, errs } = await newPage(br, 1280, 1000); await showAllSections(p);
  await openFresh(p);
  await p.click('[data-action="sample-taikai"]'); await p.waitForTimeout(400);
  await p.evaluate(() => { window.print = () => {}; });
  // 印刷のボタンを押して、紙の文字とPDFを取る。max = 多くても何枚か
  const grab = async (sel, name, max) => {
    await p.click(sel); await p.waitForTimeout(150);
    const text = await p.evaluate(() => document.getElementById("print-area").textContent), pdf = await makePDF(p, { format: "A4", preferCSSPageSize: true });
    ok(pdf.pages >= 1 && pdf.pages <= max, `${name}は ${pdf.pages}枚(${max}枚まで)`);
    await p.evaluate(() => { document.body.classList.remove("has-print"); App.printOverride = null; });
    return [text, pdf];
  };
  const [r, rPDF] = await grab('[data-action="tk-print-results"]', "大会の結果一覧", 4);
  ok(/大会の結果一覧/.test(r) && /男子シングルス/.test(r) && /女子ダブルス/.test(r) && /男子団体/.test(r) && /Aリーグ 1位/.test(r), "大会の結果一覧: 全部の実施種目(トーナメントは優勝〜、リーグは各リーグ1〜3位)");
  const bk = await p.evaluate(() => { const t = document.createElement("div"); t.innerHTML = document.getElementById("print-area").innerHTML; const v = t.querySelector(".tkb-page .bracket-svg"); return { n: t.querySelectorAll(".tkb-page .bracket-svg").length, land: !!t.querySelector(".tkb-l"), box: v ? v.querySelectorAll(".bnode").length : 0, act: t.querySelectorAll(".tkb-page [data-action]").length }; });
  ok(bk.n === 2 && bk.land && bk.box === 32 && !bk.act, "トーナメント表のPDFは画面と同じ形・横向き(男子シングルス32試合と男子団体) " + JSON.stringify(bk));
  const size = rPDF.size(2);
  ok(+size[1] > +size[2], "2枚目のトーナメント表は横向きの紙");
  const [s] = await grab('[data-action="tk-print-schools"]', "学校ごとの参加者一覧", 6);
  ok(/学校ごとの参加者一覧/.test(s) && /桜ヶ丘/.test(s) && /合計/.test(s), "学校ごとの参加者一覧: 学校ごと・実施種目ごとの数と合計");
  const nm = await p.evaluate(() => { const e = Object.values(App.events()).find((x) => !x.tkShell && x.type === "doubles"); return e.players[0].name; });
  ok(s.includes(nm) && /ペア/.test(s), `学校ごとの参加者一覧: 選手の名前と、ダブルスのペアの相手も出る(${nm})`);
  const tot = await p.evaluate(() => { const ev = Object.values(App.events()).filter((x) => !x.tkShell); const keys = new Set(); ev.forEach((e) => e.players.forEach((q) => keys.add(q.name.replace(/\s+/g, "") + "|" + q.school))); return keys.size; });
  ok(new RegExp("合計.*" + tot).test(s.replace(/\s+/g, "")), `選手の数の合計 = 実人数(${tot})`);
  await p.click(".tk-row:nth-child(2) .tk-open"); await p.click(TAB("overview")); await p.waitForTimeout(150);
  const [l] = await grab('[data-action="tk-print-league"]', "リーグの順位表", 2);
  ok(/順位表/.test(l) && /Aリーグ/.test(l) && /Bリーグ/.test(l) && /得失ゲーム/.test(l), "リーグの順位表をPDFに(各リーグの順位・勝敗・得失)");
  ok(!errs.length, "エラーなし " + errs.join(" / "));
  await finish();
})();
