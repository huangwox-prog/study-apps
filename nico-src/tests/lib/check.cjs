// 全部のテストで使う OK / NG の数え方と、終わり方(ここだけにある)
//   const { ok, finish } = require("./lib/check.cjs");
//   ok(条件, "確かめたこと");  …  最後に finish();
let ng = 0;
const ok = (c, m) => { if (!c) ng++; console.log((c ? "OK  " : "NG  ") + m); return !!c; };
/** 合計を出して終わる。NG が1つでもあれば終了コード 1 */
const finish = () => { console.log(ng ? `NG ${ng}件` : "全部OK"); process.exit(ng ? 1 : 0); };
// 途中で止まったときも、黙って終わらずに NG にする
const crash = (e) => {
  if (/runAnimationFrameCallbacks/.test((e && e.stack) || "")) return; // jsdom の都合: 閉じた画面に描画の予約が残っていると落ちる(アプリとは関係ない)
  ok(false, "途中で止まった: " + ((e && e.stack) || e)); finish();
};
process.on("unhandledRejection", crash);
process.on("uncaughtException", crash);
module.exports = { ok, finish };
