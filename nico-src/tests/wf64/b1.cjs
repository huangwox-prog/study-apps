// B1: 種目を1つずつ足す → 種目ごとに名簿を貼る(全角空白・重複・ふりがな入り)。学校は強豪校にかたよる
const { open, toTop, goCat } = require("./lib2.cjs");
(async () => {
  const { ctx, p } = await open(1280, 900, true);
  await p.click('[data-action="pick-mode"][data-mode="taikai"]'); await p.waitForTimeout(200);
  await p.fill('form[data-form="taikai-create"] input[name=name]', "テストB 秋季大会");
  await p.click('form[data-form="taikai-create"] button[type=submit]'); await p.waitForTimeout(300);
  const add = async (sex, type, fmt) => {
    await p.click('[data-action="taikai-add"], [data-action="tk-add"]').catch(() => {});
    await p.waitForTimeout(150);
    const f = 'form[data-form="taikai-add"]';
    await p.check(`${f} input[name=sex][value="${sex}"]`, { force: true }); await p.check(`${f} input[name=type][value="${type}"]`, { force: true });
    if (fmt) await p.check(`${f} input[name=fmt][value="${fmt}"]`, { force: true });
    await p.click(`${f} button[type=submit]`); await p.waitForTimeout(250);
  };
  console.log("追加ボタン", await p.$$eval("[data-action]", (a) => a.map((x) => x.dataset.action).filter((x) => /add/.test(x)).join(",")));
  await add("男子", "singles"); await add("女子", "doubles"); await add("混合", "doubles"); await add("女子", "team", "2d1s"); await add("男子", "team", "1d2s");
  console.log("種目", await p.$$eval(".tk-row", (r) => r.map((x) => x.innerText.split("\n")[0]).join(" / ")));
  const SCH = ["北陵", "北陵", "北陵", "北陵", "北陵", "北陵", "南台", "南台", "南台", "東山", "東山", "西浜", "中央", "青葉", "若松", "千歳"]; // 北陵が多い
  const SN = ["佐藤", "鈴木", "高橋", "田中", "伊藤", "渡辺", "山本", "中村", "小林", "加藤", "吉田", "山田", "佐々木", "山口", "松本", "井上", "木村", "林", "斎藤", "清水", "山崎", "森", "池田", "橋本"];
  const paste = async (cat, text) => {
    await goCat(p, cat, "players");
    await p.click('[data-action="add-mode"][data-k="paste"]'); await p.waitForTimeout(150);
    await p.fill("#paste-box", text); await p.waitForTimeout(250);
    const prev = await p.evaluate(() => document.querySelector("#imp-prev, .imp-prev, [data-action=imp-go]")?.closest("div")?.innerText.slice(0, 160));
    await p.click('[data-action="imp-go"]'); await p.waitForTimeout(300);
    const r = await p.evaluate(() => { const e = App.ev(); return `${e.cat}: 選手${e.players.length} ペア${(e.pairs || []).length} チーム${e.type === "team" ? Core.entries(e).length : "-"}`; });
    console.log(r, "| プレビュー:", (prev || "").replace(/\s+/g, " ").slice(0, 120));
  };
  // 男子S 24人(北陵だけで9人)。全角空白・ランクは全角数字も混ぜる
  const ms = []; for (let i = 0; i < 24; i++) ms.push(`${SN[i]}　${["一郎", "二郎", "健太", "翔"][i % 4]}\t${SCH[i % 16] === "北陵" || i < 3 ? "北陵" : SCH[i % 16]}\t${i % 3 ? String(1 + (i % 5)) : "５"}`);
  ms.push(`${SN[0]}　一郎\t北陵\t5`); // 重複
  await paste("男子シングルス", ms.join("\n"));
  // 女子D 12組(1行に1ペア)
  const wd = []; for (let i = 0; i < 12; i++) wd.push(`${SN[i]} 花子・${SN[23 - i]} 由美\t${SCH[i]}\t${1 + (i % 5)}`);
  await paste("女子ダブルス", wd.join("\n"));
  // 混合D 8組
  const md = []; for (let i = 0; i < 8; i++) md.push(`${SN[i + 5]} 大輔・${SN[i + 10]} 舞\t${SCH[(i * 3) % 16]}\t${1 + (i % 5)}`);
  await paste("混合ダブルス", md.join("\n"));
  // 女子団体(2複1単) 4校×5人
  const wt = []; ["北陵", "南台", "東山", "西浜"].forEach((sc, si) => { for (let i = 0; i < 5; i++) wt.push(`${SN[si * 5 + i]} ${["さくら", "あおい", "ゆい", "りん", "めい"][i]}\t${sc}\t${1 + ((si + i) % 5)}`); });
  await paste("女子団体", wt.join("\n"));
  // 男子団体(1複2単) 5校×3人(1校は2人しかいない)
  const mt = []; ["北陵", "南台", "東山", "西浜", "中央"].forEach((sc, si) => { for (let i = 0; i < (si === 4 ? 2 : 3); i++) mt.push(`${SN[si * 3 + i + 2]} ${["太一", "大地", "海斗"][i]}\t${sc}\t${1 + ((si + i) % 5)}`); });
  await paste("男子団体", mt.join("\n"));
  await toTop(p);
  console.log("大会の上", (await p.$eval(".tk-hero", (x) => x.innerText)).replace(/\n+/g, " ").slice(0, 200));
  console.log("errs", p.errs); await ctx.close();
})();
