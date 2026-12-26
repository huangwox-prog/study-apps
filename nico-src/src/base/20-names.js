  // ---- src/base/20-names.js: 呼び名・小さな部品(ランクの選び方・並び順を保つ)。前の app-base.js を分けたもの(build で 00〜90 を順につなげて1つにもどす) ----
  /* ============ 呼び名 ============ */
  const MODES = {
    practice: ["練習試合"],
    league: ["リーグ戦"],
    tournament: ["トーナメント"],
    taikai: ["大会運営"],
  };
  const modeName = (e) => MODES[e.mode][0];
  function pname(e, id) {
    const m = Core.entryMap(e)[id];
    return m ? m.name || "(名前なし)" : "";
  }
  const pn = (e, id) => {
    const p = playerMap(e)[id];
    return p ? p.name || "(名前なし)" : "—";
  };
  function unitWord(e) {
    return e.type === "team" ? "チーム" : isDbl(e) ? "ペア" : "選手";
  }
  function countText(e, n) {
    return e.type === "team" ? `${n}チーム` : isDbl(e) ? `${n}組` : `${n}人`;
  }
  function schoolColors(e) {
    const list = [...new Set(e.players.map((p) => (p.school || "").trim()).filter(Boolean))].sort((a, b) =>
      a.localeCompare(b, "ja")
    );
    const pal = [0, 3, 2, 1, 4, 5, 6, 7],
      m = {};
    list.forEach((s, i) => (m[s] = `lg-${pal[i % 8]}`));
    return { cls: (s) => m[String(s || "").trim()] || "", list };
  }
  /* ふりがなは、いつも名前の上に出す(<ruby>) */
  const rb = (name, kana) =>
    kana ? `<ruby class="nm">${esc(name)}<rt>${esc(kana)}</rt></ruby>` : esc(name);
  /* PDF・印刷のときだけ、名前のあとに学年を出す(App.printing を立てている間) */
  const rbp = (p) =>
    p
      ? rb(p.name || "(名前なし)", p.kana) +
        (App.printing && Core.gradeLabel(p.grade) ? `<small class="pgrade">${Core.gradeLabel(p.grade)}</small>` : "")
      : "—";
  /* 学年の選び方。高校が上か、小学校が上かは選べる(この端末に覚える) */
  const gradeHigh = () => {
    try {
      return localStorage.getItem("nico-grade-order") !== "low";
    } catch (x) {
      return true;
    }
  };
  const gradeOpts = (v) => {
    const L = Core.GRADE_HIGH_FIRST.slice();
    if (!gradeHigh()) L.reverse();
    return `<option value="0">—</option>${L.map((g) => `<option value="${esc(g)}" ${Number(v) === g ? "selected" : ""}>${Core.gradeLabel(g)}</option>`).join("")}`;
  };
  const gradeOrderBtn = () =>
    `<button type="button" class="grade-order" data-action="grade-order" title="学年の並びを逆にする">${gradeHigh() ? "高校が上" : "小学校が上"} ⇅</button>`;
  App.A["grade-order"] = () => {
    try {
      localStorage.setItem("nico-grade-order", gradeHigh() ? "low" : "high");
    } catch (x) {}
    App.render();
  };
  const pnr = (e, id) => rbp(playerMap(e)[id]);
  Object.assign(App, { pname, pn, modeName, unitWord, countText, schoolColors, rb, rbp, pnr, gradeOpts, gradeOrderBtn });
  const levelBar = (lv) =>
    `<span class="lv"><span class="lv-bar">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= Math.round(lv) ? "on" : ""}"></i>`).join("")}</span>${lvTxt(lv)}</span>`;
  const levelPicker = (attrs, cur) =>
    `<span class="lvpick" role="group" aria-label="ランク">${[1, 2, 3, 4, 5].map((i) => `<button type="button" class="lv-b ${i === cur ? "cur" : ""}" ${attrs} data-lv="${esc(i)}" aria-pressed="${i === cur}">${i}</button>`).join("")}</span>`;
  /* 名簿の並び。ランクを変えても、行はその場から動かさない(押している行が飛ぶと、次に別の人を押してしまう)。
   並べ直すのは、画面を開き直したとき・並び順を切り替えたとき・人の増減や学校の変更があったときだけ */
  function keepOrder(key, list, cmp) {
    const sig = list
        .map((p) => `${p.id}:${p.school}`)
        .sort()
        .join("|"),
      memo = ui.orders || (ui.orders = {});
    if (!memo[key] || memo[key].sig !== sig)
      memo[key] = {
        sig,
        ids: list
          .slice()
          .sort(cmp)
          .map((p) => p.id),
      };
    const at = {};
    memo[key].ids.forEach((id, i) => (at[id] = i));
    return list.slice().sort((a, b) => at[a.id] - at[b.id]);
  }
  /* 押したボタンが、画面の同じ場所に残るようにする(上にある注意書きが増減しても、指の下がずれない) */
  function keepInPlace(b, redraw) {
    const sel =
      "#app " +
      [...b.attributes]
        .filter((a) => a.name.startsWith("data-"))
        .map((a) => `[${a.name}="${CSS.escape(a.value)}"]`)
        .join("");
    const top = b.getBoundingClientRect().top;
    redraw();
    const n = document.querySelector(sel);
    if (n) scrollBy({ top: n.getBoundingClientRect().top - top, behavior: "instant" });
  }
  Object.assign(App, { levelBar, levelPicker, keepOrder, keepInPlace });

