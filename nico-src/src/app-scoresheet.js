/* ============================================================
   にこシステム 画面 (app-scoresheet) — 審判用紙(スコアシート)の印刷
   - A4横で1試合1枚。にこ先生の見本に近い並び(協会の用紙の写しではなく、にこシステムの自前のデザイン): 上の左に期日・大会名・場所、まん中に選手名・所属とスコア、
     右に種目・試合番号・コート番号。ゲームごとに「名前の枠2つ+マス目」の段と、続きのマス目だけの段。下に勝者署名・主審署名・コール時間
   - リーグ戦・トーナメントの「審判用紙を印刷」から(まだ終わっていない、相手が決まっている試合)
   ============================================================ */
(() => {
  "use strict";
  const App = window.App,
    { A, ui, esc } = App;
  const ev = App.ev,
    toast = (m) => App.toast(m);

  /* 1ゲーム分のマス目(A4横): 上の段は「第○ゲーム・名前の枠2つ・小さい欄・マス目」、
     下の段(続き)はマス目だけ。どちらも2行(1行に1人。ダブルスはペアで1行) */
  const COLS = 43,
    KANJI = ["一", "二", "三"];
  function gameGrid(sides, g) {
    const cells = "<td></td>".repeat(COLS),
      cols = "<col>".repeat(COLS);
    const top = `<table class="ss-grid"><colgroup><col class="ss-glab"><col class="ss-gname"><col class="ss-gsr">${cols}</colgroup><tbody>${sides
      .map((names, i) => `<tr>${i === 0 ? `<th class="ss-glab" rowspan="${sides.length}"><span>第<br>${KANJI[g]}<br>ゲ<br>｜<br>ム</span></th>` : ""}<th class="ss-gn">${names.filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join("")}</th><td class="ss-sr"></td>${cells}</tr>`)
      .join("")}</tbody></table>`;
    const cont = `<table class="ss-grid ss-cont"><colgroup>${cols}</colgroup><tbody>${sides.map(() => `<tr>${cells}</tr>`).join("")}</tbody></table>`;
    return `<div class="ss-game">${top}${cont}</div>`;
  }
  /* 審判用のQR: 大会の個人戦で、主催者がログインしていて審判コードがあるとき。読むと、その試合の点数を入れるページが開く */
  const all = () => Object.values(App.events ? App.events() : {});
  const refShell = (e) => {
    if (!e || !e.taikai || e.tkShell) return null;
    if (!(window.Cloud && window.Cloud.client && window.Cloud.user)) return null;
    if (App.Store.foreign && App.Store.foreign(e.id)) return null;
    const sh = all().find((x) => x.tkShell && x.taikai && x.taikai.id === e.taikai.id);
    return sh && !(App.Store.foreign && App.Store.foreign(sh.id)) ? sh : null;
  };
  const refUrl = (code, e, key) => `${location.origin}${location.pathname}?ref=${encodeURIComponent(code)}&e=${encodeURIComponent(e.id)}&k=${encodeURIComponent(key)}`;
  function refQR(e, m) {
    const sh = refShell(e);
    if (!sh || !sh.refCode || !m.key || typeof window.qrcode !== "function") return "";
    try {
      const q = window.qrcode(0, "M");
      q.addData(refUrl(sh.refCode, e, m.key));
      q.make();
      return `<span class="ss-qr">${q.createSvgTag({ cellSize: 3, margin: 0, scalable: true, alt: "審判用のQRコード" })}<small>審判はここから<br>点数を入れられます</small></span>`;
    } catch (x) {
      return "";
    }
  }
  /* 印刷の前に、審判コードがなければ作る(大会ごとに1つ。作れなかったらQRなしで印刷) */
  async function ensureRef(e) {
    const sh = refShell(e);
    if (!sh || sh.refCode) return;
    try {
      // 作ったばかりの大会は、まだサーバーに届いていないことがある。先に保存してから作る
      const St = App.Store;
      if (St.pending && St.pending.has(sh.id) && St.flush) {
        clearTimeout(St.timers && St.timers.get(sh.id));
        await St.flush(sh.id);
      }
      const { data, error } = await window.Cloud.client.rpc("ref_create", { p_shell: sh.id });
      if (error || !data) return;
      sh.refCode = data;
      App.Store.save(sh);
    } catch (x) {}
  }
  App.tkRefUrl = (e, key) => {
    const sh = refShell(e);
    return sh && sh.refCode ? refUrl(sh.refCode, e, key) : "";
  };
  const jpDate = (d) => {
    const x = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || "");
    return x ? `${+x[1]}年${+x[2]}月${+x[3]}日` : d || "";
  };
  /* 1試合分(A4横・見本のスコアシートの並び) */
  function sheetHTML(e, m) {
    const t = e.taikai || null,
      dbl = m.sub ? m.sub === "doubles" : e.type === "doubles";
    const nm = (s) => (dbl ? s.names || [s.name, ""] : [s.name || ""]),
      A_ = nm(m.A),
      B_ = nm(m.B);
    const games = e.type === "team" ? (e.subGames === 1 ? 1 : 3) : e.games === 3 ? 3 : 1;
    // 上の選手名・所属の枠: 2行。シングルスは「名前 / 所属」、ダブルスは「1人目(所属) / 2人目(所属)」。名前がまだ空なら所属だけ
    const lines = (s, names) => {
      const sch = s.school || "",
        has = names.some((x) => x);
      if (!has) return [sch, ""];
      if (!dbl) return [names[0], sch];
      return names.map((x) => (x && sch ? `${x}(${sch})` : x || ""));
    };
    const LA = lines(m.A, A_),
      LB = lines(m.B, B_);
    const lr = (rs) => `<td class="ss-lr" rowspan="${rs}">L<br>・<br>R</td>`;
    const scores = `<td class="ss-score" rowspan="2"><div class="ss-scs">${Array.from({ length: games }, () => `<i></i><b>—</b><i></i>`).join("")}</div></td>`;
    const field = (l, v, cls = "") => `<div class="ss-f ${cls}"><span>${l}:</span><b>${v ? esc(v) : ""}</b></div>`;
    const ev_ = (t && e.cat) || (e.type === "team" ? "団体戦" : dbl ? "ダブルス" : "シングルス");
    const rule = `${e.points}点${e.noDeuce ? "・延長なし" : ""}${games === 3 ? "・3ゲーム" : "・1ゲーム"}`;
    const no = [m.round || "", m.no ? `第${m.no}試合` : ""].filter(Boolean).join(" ");
    const sides = [A_, B_].map((n, i) => (n.some((x) => x) ? n : [(i ? m.B : m.A).school || ""]));
    return `<section class="ss-page">
      <div class="ss-title">審判用紙(スコアシート)${refQR(e, m)}</div>
      <div class="ss-top">
        <div class="ss-fields">${field("期日", jpDate(e.date))}${field("大会名", t ? t.name : e.name)}${field("場所", t ? t.venue || "" : "")}</div>
        <table class="ss-vs"><colgroup><col class="ss-clr"><col class="ss-cname"><col class="ss-cscore"><col class="ss-cname"><col class="ss-clr"></colgroup><tbody>
          <tr class="ss-vh"><th colspan="2">選手名・所属</th><th>スコア</th><th colspan="2">選手名・所属</th></tr>
          <tr class="ss-v1">${lr(2)}<td class="ss-pn">${esc(LA[0])}</td>${scores}<td class="ss-pn">${esc(LB[0])}</td>${lr(2)}</tr>
          <tr class="ss-v2"><td class="ss-pn">${esc(LA[1])}</td><td class="ss-pn">${esc(LB[1])}</td></tr>
        </tbody></table>
        <div class="ss-fields">${field("種目", `${ev_}(${rule})`)}${field("試合番号", no, "ss-big")}${field("コート番号", m.court || "", "ss-big")}</div>
      </div>
      ${Array.from({ length: games }, (_, g) => gameGrid(sides, g)).join("")}
      <div class="ss-sign">${field("勝者署名", "")}${field("主審署名", "")}<div class="ss-f"><span>コール時間</span><b class="ss-time">:</b></div></div>
      <div class="ss-made">にこシステムで作成</div>
    </section>`;
  }

  /* 印刷する試合: 相手が決まっていて、まだ終わっていないもの(onlyId があればその1試合) */
  function matchesFor(e, onlyKey) {
    const em = Core.entryMap(e),
      out = [];
    if (e.mode === "practice") return practiceMatches(e, onlyKey);
    if (e.mode === "tournament") {
      const st = Core.bracketState(e);
      if (!st) return out;
      Core.bracketMatches(st).forEach((n) => {
        if (!(n.a && n.a !== "?" && n.b && n.b !== "?")) return;
        const k = "b:" + n.mid;
        if (onlyKey ? k !== onlyKey : n.o && n.o.winner) return;
        out.push({ A: em[n.a], B: em[n.b], no: n.num, round: n.label, court: (e.ct || {})[k] || "", key: k });
      });
    } else if (e.mode === "league") {
      e.leagues.forEach((l, li) => {
        if (!onlyKey && ui.league != null && ui.league !== li) return;
        let no = 0;
        Core.roundRobin(l.ids).forEach((r) =>
          r.pairs.forEach(([a, b]) => {
            no++;
            const k = "l:" + Core.keyOf(a, b);
            const o = Core.outcome(e, a, b);
            if (onlyKey ? k !== onlyKey : o.winner) return;
            if (em[a] && em[b]) out.push({ A: em[a], B: em[b], no: `${Core.letter(li)}${no}`, round: `${Core.letter(li)}リーグ`, court: (e.ct || {})[k] || "", key: k });
          })
        );
      });
    }
    return out;
  }
  /* 練習試合: onlyKey は「p:回転id」(その回転のまだ終わっていない試合)か「m:試合id」(その1試合)。
     ダブルスは2人の名前、学校は2人の学校(違えば「東高・西高」) */
  function practiceMatches(e, onlyKey) {
    const pm = Core.playerMap(e),
      out = [];
    const side = (ids) => {
      const ps = (ids || []).filter((x) => x && pm[x]).map((x) => pm[x]);
      const school = [...new Set(ps.map((p) => (p.school || "").trim()).filter(Boolean))].join("・");
      return ps.length === 2 ? { name: "", names: ps.map((p) => p.name), school } : { name: ps[0] ? ps[0].name : "", school };
    };
    const [kind, id] = String(onlyKey || "").split(":");
    e.practice.rounds.forEach((r, ri) => {
      if (kind === "p" && r.id !== id) return;
      r.matches.forEach((m, mi) => {
        if (kind === "m" ? m.id !== id : Core.pOutcome(e, m).winner) return;
        const a = (m.a || []).filter(Boolean),
          b = (m.b || []).filter(Boolean);
        if (!a.length || !b.length) return; // 空き枠のある試合は出さない
        out.push({ A: side(a), B: side(b), no: mi + 1, round: Core.roundTitle(e, ri), court: m.ct || "", sub: a.length === 2 ? "doubles" : "singles", key: "" });
      });
    });
    return out;
  }
  /* 団体戦: 1対戦を、中の試合(単1・複1…)ごとに1枚ずつ。選手はオーダーが入っていればその名前、なければ空欄 */
  function expandTeam(e, list, onlyKey) {
    if (e.type !== "team") return list;
    if (onlyKey) {
      // トーナメント表などで1つの対戦を押したとき: まだの試合の用紙。全部終わっていたら(個人戦と同じく)全部の試合の用紙
      const left = expandTeam(e, list);
      return left.length ? left : expandTeam(e, list, null, true);
    }
    const all = arguments[3] === true,
      out = [];
    list.forEach((m) => {
      const subs = Core.tieOf(e, m.A.id, m.B.id),
        need = Core.needOf(e),
        decided = subs.filter((s) => s.o.winner === "a").length >= need || subs.filter((s) => s.o.winner === "b").length >= need;
      subs.forEach((s, si) => {
        if (!all && s.o.winner) return;
        if (!all && decided && e.tieCut !== false) return; // 勝ちが決まった対戦の残り(打ち切り)は、審判用紙を出さない
        const dbl = s.k[0] === "D";
        const side = (team, names) => ({ name: dbl ? "" : names[0] || "", names: dbl ? [names[0] || "", names[1] || ""] : undefined, school: team.name, dbl });
        out.push({ A: side(m.A, s.pa), B: side(m.B, s.pb), no: m.no, round: `${m.round} ${s.label}`, court: m.court, sub: dbl ? "doubles" : "singles", key: m.key ? `${m.key}#${si}` : "" });
      });
    });
    return out;
  }
  async function printSheets(onlyKey) {
    const e = ev();
    if (!e) return;
    if (window.claude && typeof window.claude.use === "function") return toast("claude.ai の中では印刷・PDF保存ができません。公開ページで開いて印刷してください");
    // 団体戦: 審判が入れる試合の並び(teamOrd)をサーバーにもそろえておく
    if (e.type === "team" && window.Cloud && window.Cloud.user && !(App.Store.foreign && App.Store.foreign(e.id))) {
      try {
        App.Store.save(e);
        const St = App.Store;
        if (St.flush) {
          clearTimeout(St.timers && St.timers.get(e.id));
          await St.flush(e.id);
        }
      } catch (x) {}
    }
    await ensureRef(e);
    const list = expandTeam(e, matchesFor(e, onlyKey), onlyKey);
    if (!list.length && e.mode === "practice") return toast("今、審判用紙を出せる試合はありません。まだ終わっていない試合の用紙を出します");
    if (!list.length) return toast(onlyKey ? "この試合は、まだ相手が決まっていません。前の試合が終わると、審判用紙を出せます" : "今、審判用紙を出せる試合はありません。相手が決まっていて、まだ終わっていない試合の用紙をまとめて出します");
    const html = `<div class="ss-wrap">${list.map((m) => sheetHTML(e, m)).join("")}</div>`;
    App.printOverride = html;
    const area = document.getElementById("print-area");
    if (area) area.innerHTML = html;
    document.body.classList.add("has-print", "print-ss");
    const done = () => {
      App.printOverride = null;
      document.body.classList.remove("has-print", "print-ss");
      removeEventListener("afterprint", done);
    };
    addEventListener("afterprint", done);
    try {
      window.print();
    } catch (x) {}
  }
  App.scoreSheetHTML = (e, onlyKey) => expandTeam(e, matchesFor(e, onlyKey), onlyKey).map((m) => sheetHTML(e, m)).join("");
  Object.assign(A, {
    "print-scoresheets": () => printSheets(null),
    "print-scoresheet": (b) => {
      if (ui.bmenu) {
        ui.bmenu = null;
        App.render();
      }
      let k = b.dataset.k;
      // 団体戦の対戦カードから: チーム2つから試合の鍵を探す
      const ta = b.dataset.teamA,
        tb = b.dataset.teamB,
        e = ev();
      if (ta && tb && e && e.mode === "tournament") {
        const n = Core.bracketMatches(Core.bracketState(e)).find((x) => (x.a === ta && x.b === tb) || (x.a === tb && x.b === ta));
        if (n) k = "b:" + n.mid;
      }
      printSheets(k);
    },
  });
})();
