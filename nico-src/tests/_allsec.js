// 前からあるテスト用: 大会の画面の欄を、広い画面でも全部出す(左のメニューで切り替える前と同じ並び)。
// 左のメニューそのものの動きは sidebar.cjs で確かめる
module.exports = (p) =>
  p.addInitScript(() => {
    const add = () => { const s = document.createElement("style"); s.textContent = ".tk-shell:not(.is-kid) .tk-sec{display:block!important}.tk-shell .tk-hero{display:block!important}"; document.head.appendChild(s); };
    if (document.head) add(); else document.addEventListener("DOMContentLoaded", add);
  });
