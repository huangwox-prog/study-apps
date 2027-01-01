// 団体戦の記録用紙(2027-01-02): 1対戦1枚・オーダーと点数・合計・トーナメントとリーグ・まだの対戦だけまとめて(部品なしで動く)
const { ok, finish } = require("./lib/check.cjs");
const w = require("./lib/html.cjs")(), { App, Core } = w;
const mk = (mode, fmt, sub = 3) => {
  const e = Core.blankEvent({ id: "E", mode, type: "team", name: "男子団体", cat: "男子団体", date: "2027-01-10", taikai: { id: "T", name: "見本 学校対抗", venue: "体育館" }, games: 3, points: 15, teamFmt: fmt, subGames: sub, teamOrd: 2 });
  ["桜高", "青葉高", "若葉高", "<緑>高"].forEach((s, i) => { for (let k = 0; k < 6; k++) e.players.push({ id: `p${i}${k}`, name: `選手${i}${k}`, school: s, level: 3 }); });
  if (mode === "tournament") Core.buildBracket(e, 1); else e.leagues = [{ id: "L", ids: Core.entries(e).map((t) => t.id) }];
  App.events().E = e; App.setCurrent("E"); return e;
};
const txt = (h) => h.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const count = (h, x) => h.split(x).length - 1;
{
  const e = mk("tournament", "2d3s"), h0 = App.tieSheetsHTML(e);
  ok(count(h0, 'class="ss-page tmr') === 2, "4校のトーナメント: 1回戦の2枚(決勝は相手が決まっていないので出さない)");
  ok(!h0.includes("<緑>") && h0.includes("&lt;緑&gt;高"), "学校名の記号はそのままHTMLにならない");
  const n = Core.bracketMatches(Core.bracketState(e)).find((x) => x.r === 1), em = Core.entryMap(e), A = em[n.a], B = em[n.b];
  Core.tieSetPlayers(e, n.a, n.b, 0, 0, [A.members[0], A.members[1]]); Core.tieSetPlayers(e, n.a, n.b, 2, 1, [B.members[3]]);
  const put = (i, gs) => gs.forEach((g, gi) => { Core.tieSetScore(e, n.a, n.b, i, gi, 0, g[0]); Core.tieSetScore(e, n.a, n.b, i, gi, 1, g[1]); });
  put(0, [[15, 11], [15, 9]]); Core.tieSyncAny(e, n.a, n.b);
  let h = App.tieSheetsHTML(e, "b:" + n.mid);
  ok(count(h, 'class="ss-page tmr') === 1, "対戦カードから: その1枚だけ");
  ok(h.includes(A.members[0]) && h.includes(A.members[1]) && h.includes(B.members[3]), "オーダーの名前が入る");
  ok(/第1<\/small><i>15<\/i><em>–<\/em><i>11<\/i>/.test(h), "入れてある点数が入る");
  ok(/マッチの合計<\/span><p><i><\/i>/.test(h), "勝ちが決まる前は、合計は空けておく(手で書く)");
  ok(count(h, "tmr-w on") === 1, "終わった試合の勝った側だけ丸");
  put(1, [[12, 15], [15, 13], [11, 15]]); put(2, [[15, 7], [16, 14]]); put(3, [[15, 12], [13, 15], [15, 10]]); Core.tieSyncAny(e, n.a, n.b);
  h = App.tieSheetsHTML(e, "b:" + n.mid);
  const sum = (l) => (new RegExp(l + "</span><p><i>(\\d+)</i><em>–</em><i>(\\d+)</i>").exec(h) || []).slice(1).join("-");
  ok(sum("マッチの合計") === "3-1" && sum("ゲームの合計") === "7-3" && sum("ポイントの合計") === "142-121", `合計: ${sum("マッチの合計")} / ${sum("ゲームの合計")} / ${sum("ポイントの合計")}`);
  ok(new RegExp(`勝ったチーム</span><b>${A.name}`).test(h.replace(/&lt;/g, "<").replace(/&gt;/g, ">")), "勝ったチームが入る");
  const all = App.tieSheetsHTML(e);
  ok(!all.includes("142"), "まとめて: 終わった対戦は出さない");
}
for (const [fmt, sub, rows] of [["1d2s", 1, 3], ["2d1s", 3, 3], ["3s2d", 3, 5], ["5mix", 3, 5]]) {
  const e = mk("league", fmt, sub), h = App.tieSheetsHTML(e);
  ok(count(h, 'class="ss-page tmr') === 6 && count(h, 'class="tmr-l"') === 6 * rows, `リーグ戦 ${fmt}・${sub}ゲーム: 6対戦ぶん、1枚に${rows}試合`);
  ok(/第?A1/.test(txt(h)) && h.includes("Aリーグ"), `リーグ戦 ${fmt}: 試合番号とリーグ名`);
}
{
  const e = mk("tournament", "1d2s"), v = App.views.bracket(e);
  ok(count(v, "団体戦の記録用紙を印刷") === 1 && count(v, "記録用紙を印刷</button>") === 3, "ボタン: 上に1つ、対戦カードに1つずつ");
  const s = Core.blankEvent({ id: "S", mode: "tournament", type: "singles", name: "単" }); for (let i = 0; i < 8; i++) s.players.push({ id: "s" + i, name: "選手" + i, school: "校" + i, level: 3 }); Core.buildBracket(s, 1); App.events().S = s;
  ok(!App.views.bracket(s).includes("記録用紙"), "個人戦には出さない");
}
finish();
