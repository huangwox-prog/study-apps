// 1. 大会を作る → 名簿をExcelから一度に入れる(64人)
const { open, shot } = require("./lib.cjs");
(async () => {
  const { ctx, p } = await open(1280, 900, true);
  const notes = [];
  await p.click('[data-action="pick-mode"][data-mode="taikai"]');
  await p.waitForTimeout(300);
  await p.fill('form[data-form="taikai-create"] input[name=name]', "テスト 新人戦 地区予選");
  await p.fill('form[data-form="taikai-create"] input[name=venue]', "市民体育館");
  for (const i of [0, 1, 2, 3, 5]) await p.check(`form[data-form="taikai-create"] input[name=ev][value="${i}"]`);
  await p.click('form[data-form="taikai-create"] button[type=submit]'); await p.waitForTimeout(400);
  console.log("種目:", await p.$$eval(".tk-row", (r) => r.map((x) => x.innerText.split("\n")[0]).join(" / ")));
  // 64人の名簿
  const S = ["桜ヶ丘", "青葉台", "若葉", "緑ヶ丘", "白樺", "朝日ヶ丘", "若松", "千歳"];
  const B = ["佐藤", "鈴木", "高橋", "田中", "伊藤", "渡辺", "山本", "中村", "小林", "加藤", "吉田", "山田", "佐々木", "山口", "松本", "井上", "木村", "林", "斎藤", "清水", "山崎", "森", "池田", "橋本", "阿部", "石川", "山下", "中島", "石井", "小川", "前田", "岡田"];
  const BN = ["大翔", "蓮", "陽翔", "湊", "悠真"], GN = ["陽葵", "凛", "結菜", "芽依", "紬"];
  const rows = [["名前", "学校", "種目", "ペアの相手", "ランク"]];
  let n = 0;
  S.forEach((sc, si) => {
    const boys = [0, 1, 2, 3].map((i) => `${B[(si * 4 + i) % 32]} ${BN[i]}`), girls = [0, 1, 2, 3].map((i) => `${B[(si * 4 + i + 7) % 32]} ${GN[i]}`);
    boys.forEach((nm, i) => rows.push([nm, sc, "男子S・男子D・男子団体", boys[i ^ 1], String(1 + ((si + i) % 5))]));
    girls.forEach((nm, i) => rows.push([nm, sc, i < 4 ? "女子S・女子D" : "女子S", girls[i ^ 1], String(1 + ((si * 3 + i) % 5))]));
    n += 8;
  });
  await p.click("details[data-bulk] summary"); await p.waitForTimeout(200);
  await p.fill("#tk-bulk", rows.map((r) => r.join("\t")).join("\n")); await p.waitForTimeout(300);
  console.log("確認:", (await p.textContent("#tk-bulk-prev")).slice(0, 200).replace(/\s+/g, " "));
  await shot(p, "s1-bulk", "details[data-bulk]");
  await p.click('[data-action="tk-bulk-go"]'); await p.waitForTimeout(600);
  const res = await p.evaluate(() => Object.values(App.events()).filter((e) => e.taikai && !e.tkShell).map((e) => `${e.cat}: ${e.players.length}人 ペア${(e.pairs || []).length} 方式${e.mode} ${e.games}G${e.points}点${e.teamFmt ? " " + e.teamFmt : ""}`));
  console.log(res.join("\n"));
  console.log("errs", p.errs);
  await shot(p, "s1-top");
  await ctx.close();
})();
