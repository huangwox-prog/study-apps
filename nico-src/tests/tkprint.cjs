// 大会運営の印刷: 結果の表(トーナメント表・星取表・団体戦の箱)・学校ごとの参加者一覧・リーグの順位表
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
  const [r, rPDF] = await grab('[data-action="tk-print-results"]', "結果の表", 5);
  ok(!/結果一覧/.test(r) && /男子シングルス トーナメント表/.test(r) && /女子ダブルス リーグ戦の結果/.test(r) && /男子団体 トーナメント表/.test(r) && /男子団体 対戦ごとの結果/.test(r), "結果の表: 順位だけの一覧は出さず、種目の形に合わせた表が全部の種目で出る");
  const bk = await p.evaluate(() => { const t = document.createElement("div"); t.innerHTML = document.getElementById("print-area").innerHTML; const v = t.querySelector(".tkb-page .bracket-svg"); return { first: !!(t.firstElementChild && t.firstElementChild.querySelector(".bracket-svg .bsc")), n: t.querySelectorAll(".tkb-page .bracket-svg").length, land: !!t.querySelector(".tkb-l"), box: v ? v.querySelectorAll(".bnode").length : 0, act: t.querySelectorAll(".tkb-page [data-action]").length, hs: t.querySelectorAll(".hs").length, self: t.querySelectorAll(".hs-self").length, win: [...t.querySelectorAll(".hs-mk")].filter((x) => x.textContent[0] === "○").length, rk: [...t.querySelectorAll("tbody .hs-rk")].map((x) => x.textContent).sort().join(""), ties: t.querySelectorAll(".tkd-box").length }; });
  ok(bk.first && bk.n === 2 && bk.land && bk.box === 32 && !bk.act, "1枚目から点数入りのトーナメント表。画面と同じ形・横向き(男子シングルス32試合と男子団体) " + JSON.stringify(bk));
  ok(bk.hs === 4 && bk.self === 16 && bk.win === 24 && bk.rk === "1111222233334444", "リーグは星取表(4リーグ・斜線16・○が24試合ぶん・順位1〜4)"); ok(bk.ties === 7, "団体戦は対戦ごとの箱(7対戦)");
  const [w, wPDF] = await grab('[data-action="tk-print-hoshi-blank"]', "リーグの白い表", 2);
  const bl = await p.evaluate(() => { const t = document.createElement("div"); t.innerHTML = document.getElementById("print-area").innerHTML; const g = [...t.querySelectorAll(".hs-box")]; return { t: g.length, svg: t.querySelectorAll(".bracket-svg").length, mark: t.querySelectorAll(".hs-mk").length, fill: [...t.querySelectorAll("tbody .hs-wl, tbody .hs-df, tbody .hs-rk")].filter((x) => x.textContent).length, no: g[0] ? [...g[0].querySelectorAll("tbody .hs-w")].map((x) => x.textContent).sort().join("") : "", ord: g[0] ? [...g[0].querySelectorAll(".hs-or i")].map((x) => x.textContent).join("") : "" }; });
  ok(bl.t === 4 && !bl.svg && !bl.mark && !bl.fill && !/\d+-\d+/.test(w.replace(/\d{4}-\d\d-\d\d/g, "")), "リーグの白い表: 結果が入っている大会でも、点数・勝敗・順位は空欄 " + JSON.stringify(bl));
  ok(bl.no === "A1A1A2A2A3A3A4A4A5A5A6A6" && bl.ord === "A1A2A3A4A5A6" && /山本 結衣/.test(w) && /桜ヶ丘/.test(w), "名前・学校と、試合の番号(マスと順番で同じ)が入る"); ok(wPDF.pages === 2, "4リーグで2枚");
  const size = rPDF.size(1);
  ok(+size[1] > +size[2], "1枚目のトーナメント表は横向きの紙");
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
