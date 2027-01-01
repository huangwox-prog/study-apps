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
     下の段(続き)はマス目だけで、上の段の「小さい欄」の下から始める。どちらも2行(1行に1人。ダブルスはペアで1行) */
  const COLS = 43,
    KANJI = ["一", "二", "三"];
  function gameGrid(sides, g, four) {
    const cells = "<td></td>".repeat(COLS),
      cols = "<col>".repeat(COLS);
    const top = `<table class="ss-grid"><colgroup><col class="ss-glab"><col class="ss-gname"><col class="ss-gsr">${cols}</colgroup><tbody>${sides
      .map((names, i) => `<tr${four && i > 1 ? ` class="ss-under${i === 2 ? " ss-mid" : ""}"` : ""}>${i === 0 ? `<th class="ss-glab" rowspan="${esc(sides.length)}"><span>第<br>${KANJI[g]}<br>ゲ<br>｜<br>ム</span></th>` : ""}<th class="ss-gn">${names.filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join("")}</th><td class="ss-sr"></td>${cells}</tr>`)
      .join("")}</tbody></table>`;
    // 続きの段は、上の段の「小さい欄」の下から始める(上の段と同じ位置からマスが並ぶように。前は1マス右から始まっていた)
    const cont = `<table class="ss-grid ss-cont"><colgroup><col class="ss-gsr">${cols}</colgroup><tbody>${sides.map((_, i) => `<tr${four && i > 1 ? ` class="ss-under${i === 2 ? " ss-mid" : ""}"` : ""}><td></td>${cells}</tr>`).join("")}</tbody></table>`;
    return `<div class="ss-game${four ? " ss-four" : ""}">${top}${cont}</div>`;
  }
  /* 審判用ページのアドレス(大会の個人戦で、主催者がログインしていて審判コードがあるとき)。審判用紙にはQRを入れない(しだ 12/21) */
  const all = () => Object.values(App.events ? App.events() : {});
  const refShell = (e) => {
    if (!e || !e.taikai || e.tkShell) return null;
    if (!(window.Cloud && window.Cloud.client && window.Cloud.user)) return null;
    if (App.Store.foreign && App.Store.foreign(e.id)) return null;
    const sh = all().find((x) => x.tkShell && x.taikai && x.taikai.id === e.taikai.id);
    return sh && !(App.Store.foreign && App.Store.foreign(sh.id)) ? sh : null;
  };
  const refUrl = (code, e, key) => `${location.origin}${location.pathname}?ref=${encodeURIComponent(code)}&e=${encodeURIComponent(e.id)}&k=${encodeURIComponent(key)}`;
  App.tkRefUrl = (e, key) => {
    const sh = refShell(e);
    return sh && sh.refCode ? refUrl(sh.refCode, e, key) : "";
  };
  const jpDate = (d) => {
    const x = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || "");
    return x ? `${+x[1]}年${+x[2]}月${+x[3]}日` : d || "";
  };
  /* 用紙の形は2つ。"" = 今までの形(にこ先生の見本。ダブルスはペアで1行) / "full" = 大会用(協会の大会で使われているスコアシートと同じ欄。ダブルスは1人1行)。
     大会は大会ごと(大会の入れ物の ssForm)、単独の種目はその種目に覚える。練習試合はいつも今までの形 */
  const formHost = (e) => (e && e.taikai ? all().find((x) => x.tkShell && x.taikai && x.taikai.id === e.taikai.id) || e : e);
  const isFull = (e) => e.mode !== "practice" && (formHost(e) || {}).ssForm === "full";
  App.ssFormHTML = (e) => {
    const on = isFull(e);
    return `<div class="bk-paper"><span class="faint">審判用紙の形</span><div class="seg" role="group" aria-label="審判用紙の形">${[["", "いつもの形"], ["full", "大会用(欄が多い・ダブルスは1人1行)"]].map(([v, l]) => `<button class="${on === !!v ? "on" : ""}" data-action="ss-form" data-v="${esc(v)}" aria-pressed="${on === !!v}">${l}</button>`).join("")}</div></div>`;
  };
  A["ss-form"] = (b) => {
    const h = formHost(ev());
    if (!h) return;
    if (b.dataset.v) h.ssForm = "full";
    else delete h.ssForm;
    App.Store.save(h);
    App.render();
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
    const lr = (rs) => `<td class="ss-lr" rowspan="${esc(rs)}">L<br>・<br>R</td>`;
    const scores = `<td class="ss-score" rowspan="2"><div class="ss-scs">${Array.from({ length: games }, () => `<i></i><b>—</b><i></i>`).join("")}</div></td>`;
    const field = (l, v, cls = "") => `<div class="ss-f ${esc(cls)}"><span>${l}:</span><b${[...(v || "")].length > 11 ? ` class="ss-long"` : ""}>${v ? esc(v) : ""}</b></div>`;
    const ev_ = (t && e.cat) || (e.type === "team" ? "団体戦" : dbl ? "ダブルス" : "シングルス");
    const rule = `${e.points}点${e.noDeuce ? "・延長なし" : ""}${games === 3 ? "・3ゲーム" : "・1ゲーム"}`;
    const full = isFull(e),
      four = full && dbl;
    const own = (n, x) => (n.some((y) => y) ? [[n[0]], [n[1]]] : [[x.school || ""], [""]]);
    const sides = four ? [...own(A_, m.A), ...own(B_, m.B)] : [A_, B_].map((n, i) => (n.some((x) => x) ? n : [(i ? m.B : m.A).school || ""]));
    // 見出しの帯: 左に用紙の名前、右に試合番号・コート番号の箱(12/24 にこシステムの形に。協会の用紙と見た目を分ける)
    const box = (l, v) => `<div class="ss-box"><span>${l}</span><b>${v ? esc(v) : ""}</b></div>`;
    return `<section class="ss-page${full ? " ss-full" : ""}">
      <div class="ss-head"><div class="ss-title">審判用紙<small>スコアシート</small></div><div class="ss-boxes">${box("試合番号", m.no ? `第${m.no}試合` : "")}${box("コート", m.court || "")}</div></div>
      <div class="ss-top">
        <div class="ss-fields">${field("大会名", t ? t.name : e.name)}${field("期日", jpDate(e.date))}${field("場所", t ? t.venue || "" : "")}</div>
        <table class="ss-vs"><colgroup><col class="ss-clr"><col class="ss-cname"><col class="ss-cscore"><col class="ss-cname"><col class="ss-clr"></colgroup><tbody>
          <tr class="ss-vh"><th colspan="2">選手名・所属</th><th>スコア</th><th colspan="2">選手名・所属</th></tr>
          <tr class="ss-v1">${lr(2)}<td class="ss-pn">${esc(LA[0])}</td>${scores}<td class="ss-pn">${esc(LB[0])}</td>${lr(2)}</tr>
          <tr class="ss-v2"><td class="ss-pn">${esc(LA[1])}</td><td class="ss-pn">${esc(LB[1])}</td></tr>
        </tbody></table>
        <div class="ss-fields">${field("種目", ev_)}${field("試合形式", rule)}${field("回戦", m.round || "")}</div>
      </div>
      ${Array.from({ length: games }, (_, g) => gameGrid(sides, g, four)).join("")}
      ${
        full
          ? `<table class="ss-sign ss-sign2"><tbody><tr>${["予定", "コール", "開始", "終了"].map((x) => `<th>${x}</th><td class="ss-time">:</td>`).join("")}<th>かかった時間</th><td class="ss-u">分</td><th>使ったシャトル</th><td class="ss-u">個</td></tr></tbody></table><div class="ss-who">${["主審", "サービスジャッジ", "レフェリー", "勝った側のサイン"].map((x, i) => `<div class="ss-box${i === 3 ? " ss-win" : ""}"><span>${x}</span><b></b></div>`).join("")}</div><div class="ss-key">マスに書く印　けが I ・ 中断 S ・ 棄権 R ・ 警告 W ・ フォルト F ・ 失格 D ・ レフェリーを呼んだ レ</div>`
          : `<table class="ss-sign"><tbody><tr><th>コール</th><td class="ss-time">:</td><th>開始</th><td class="ss-time">:</td><th>終了</th><td class="ss-time">:</td><th>主審署名</th><td></td><th>勝者署名</th><td></td></tr></tbody></table>`
      }
      <div class="ss-made">にこシステムで作成</div>
    </section>`;
  }

  /* ---------- 団体戦の記録用紙(1/2) ----------
     1対戦(学校 対 学校)で1枚、A4の縦。中の試合(複1・単1…)を上から順に並べ、ゲームの点は縦に積む。見た目は審判用紙の「大会用」とそろえる。
     オーダー・点数が入っていれば印刷し、まだなら手で書けるよう空けておく。合計は、対戦の勝ちが決まったときだけ入れる */
  function tieSheetHTML(e, m) {
    const t = e.taikai || null,
      ng = e.subGames === 1 ? 1 : 3,
      subs = Core.tieOf(e, m.A.id, m.B.id),
      need = Core.needOf(e),
      won = (x) => subs.filter((s) => s.o.winner === x).length,
      end = won("a") >= need || won("b") >= need || subs.every((s) => s.o.winner || s.cut);
    const has = (g) => !!g && g[0] != null && g[1] != null;
    const sum = (f) => subs.reduce((c, s) => (s.g || []).filter(has).reduce((d, g) => [d[0] + f(g[0], g[1]), d[1] + f(g[1], g[0])], c), [0, 0]);
    const pt = sum((x) => x),
      gm = subs.reduce((c, s) => [c[0] + (s.o.ga || 0), c[1] + (s.o.gb || 0)], [0, 0]);
    const pair = (v, show) => `<i>${show ? esc(v[0]) : ""}</i><em>–</em><i>${show ? esc(v[1]) : ""}</i>`;
    const f = (l, v) => `<div class="ss-f"><span>${l}:</span><b${[...(v || "")].length > 22 ? ` class="ss-long"` : ""}>${v ? esc(v) : ""}</b></div>`;
    const box = (l, v, c = "") => `<div class="ss-box ${esc(c)}"><span>${l}</span><b>${v ? esc(v) : ""}</b></div>`;
    const names = (s, ns, w) => `<td class="tmr-n"><div><span class="tmr-ps">${(s.k[0] === "D" ? [0, 1] : [0]).map((j) => `<b>${esc(ns[j] || "")}</b>`).join("")}</span><i class="tmr-w ${s.o.winner === w ? "on" : ""}">勝</i></div></td>`;
    const row = (s, i) =>
      `<tr><th class="tmr-l"><small>${esc(i + 1)}</small>${esc(s.label)}${s.cut ? `<em>打ち切り</em>` : s.wo ? `<em>棄権</em>` : ""}</th>${names(s, s.pa, "a")}<td class="tmr-g">${Array.from({ length: ng }, (_, g) => `<div>${ng > 1 ? `<small>第${esc(g + 1)}</small>` : ""}${pair(s.g[g] || [], has(s.g[g]))}</div>`).join("")}</td>${names(s, s.pb, "b")}<td class="tmr-k">${pair([s.o.ga || 0, s.o.gb || 0], !!s.o.winner || s.cut)}</td></tr>`;
    const rule = `${(Core.TEAM_FMT[e.teamFmt] || {}).label || "団体戦"}・${e.points}点${e.noDeuce ? "・延長なし" : ""}・${ng}ゲーム`;
    return `<section class="ss-page tmr${ng === 1 ? " tmr-1g" : ""}">
      <div class="ss-head"><div class="ss-title">団体戦の記録用紙</div><div class="ss-boxes">${box("試合番号", m.no ? `第${m.no}試合` : "")}${box("コート", m.court || "")}</div></div>
      <div class="tmr-f">${f("大会名", t ? t.name : e.name)}${f("種目", (t && e.cat) || "団体戦")}${f("期日", jpDate(e.date))}${f("試合形式", rule)}${f("場所", t ? t.venue || "" : "")}${f("回戦", m.round || "")}</div>
      <div class="tmr-vs"><b>${esc(m.A.name)}</b><div><small>取ったマッチ</small><p>${pair([won("a"), won("b")], end)}</p></div><b>${esc(m.B.name)}</b></div>
      <table class="tmr-t"><colgroup><col class="tmr-c1"><col class="tmr-c2"><col class="tmr-c3"><col class="tmr-c2"><col class="tmr-c4"></colgroup><thead><tr><th>試合</th><th>${esc(m.A.name)}</th><th>ゲームの点</th><th>${esc(m.B.name)}</th><th>ゲーム</th></tr></thead><tbody>${subs.map(row).join("")}</tbody></table>
      <div class="tmr-sum">${[["マッチの合計", [won("a"), won("b")]], ["ゲームの合計", gm], ["ポイントの合計", pt]].map(([l, v]) => `<div><span>${l}</span><p>${pair(v, end)}</p></div>`).join("")}</div>
      <div class="tmr-b">${box("勝ったチーム", end && won("a") !== won("b") ? (won("a") > won("b") ? m.A : m.B).name : "", "tmr-win")}${["開始", "終了"].map((x) => `<div class="ss-box tmr-tm"><span>${x}</span><b>:</b></div>`).join("")}${box("記録した人", "")}${box("レフェリー", "")}</div>
      <div class="tmr-s">${[m.A, m.B].map((x) => box(`${esc(x.name)} 責任者のサイン`, "")).join("")}</div>
      <div class="ss-key">勝った側の「勝」に丸を付ける。途中で終わった試合は、試合の名前の下に「棄権」か「打ち切り」と書く。${need}マッチ取ったチームの勝ち${e.tieCut === false ? "(残りの試合も最後まで行う)" : ""}。</div>
      <div class="ss-made">にこシステムで作成</div>
    </section>`;
  }
  /* 出す対戦: 1つ押したらその対戦。まとめては、まだ終わっていない対戦(全部終わっていれば、全部の記録) */
  function tieList(e, onlyKey) {
    const l = matchesFor(e, onlyKey);
    return l.length || onlyKey ? l : matchesFor(e, null, true);
  }
  App.tieSheetsHTML = (e, onlyKey) => tieList(e, onlyKey).map((m) => tieSheetHTML(e, m)).join("");

  /* 印刷する試合: 相手が決まっていて、まだ終わっていないもの(onlyId があればその1試合。done なら終わった試合も) */
  function matchesFor(e, onlyKey, done) {
    const em = Core.entryMap(e),
      out = [];
    if (e.mode === "practice") return practiceMatches(e, onlyKey);
    if (e.mode === "tournament") {
      const st = Core.bracketState(e);
      if (!st) return out;
      Core.bracketMatches(st).forEach((n) => {
        if (!(n.a && n.a !== "?" && n.b && n.b !== "?")) return;
        const k = "b:" + n.mid;
        if (onlyKey ? k !== onlyKey : !done && n.o && n.o.winner) return;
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
            if (onlyKey ? k !== onlyKey : !done && o.winner) return;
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
    const side = (ids, dbl) => {
      const ps = (ids || []).filter((x) => x && pm[x]).map((x) => pm[x]);
      const school = [...new Set(ps.map((p) => (p.school || "").trim()).filter(Boolean))].join("・");
      return dbl ? { name: "", names: [0, 1].map((i) => (ps[i] ? ps[i].name : "")), school } : { name: ps[0] ? ps[0].name : "", school };
    };
    const [kind, id] = String(onlyKey || "").split(":");
    e.practice.rounds.forEach((r, ri) => {
      if (kind === "p" && r.id !== id) return;
      r.matches.forEach((m, mi) => {
        if (kind === "m" ? m.id !== id : Core.pOutcome(e, m).winner) return;
        const a = (m.a || []).filter(Boolean),
          b = (m.b || []).filter(Boolean);
        if (!a.length || !b.length) return; // 片方にだれもいない試合は出さない
        const dbl = m.a.length === 2 || m.b.length === 2; // 1人空いているダブルスは、空いた名前を空欄にして出す(手で書ける)
        out.push({ A: side(a, dbl), B: side(b, dbl), no: mi + 1, round: Core.roundTitle(e, ri), court: m.ct || "", sub: dbl ? "doubles" : "singles", key: "" });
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
        if (!all && (s.o.winner || s.cut)) return; // 終わった試合・本部が打ち切りにした試合は出さない
        if (!all && decided && e.tieCut !== false) return; // 勝ちが決まった対戦の残り(打ち切り)は、審判用紙を出さない
        const dbl = s.k[0] === "D";
        const side = (team, names) => ({ name: dbl ? "" : names[0] || "", names: dbl ? [names[0] || "", names[1] || ""] : undefined, school: team.name, dbl });
        out.push({ A: side(m.A, s.pa), B: side(m.B, s.pb), no: m.no, round: `${m.round} ${s.label}`, court: m.court, sub: dbl ? "doubles" : "singles", key: m.key ? `${m.key}#${si}` : "" });
      });
    });
    return out;
  }
  /* ---------- 刷った印(1/2) ----------
     刷った試合は e.ssp[試合の鍵] に、刷ったときの対戦の中身(名前と所属)の短い印を残す。相手や名前が変わると印が合わなくなり、
     ひとりでに「まだ」に戻る。まとめて印刷は「まだ」の用紙だけを出す。練習試合には付けない */
  const sigOf = (m) => {
    const s = JSON.stringify([m.A, m.B].map((x) => [x.names || [x.name || ""], x.school || ""]));
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
    return h.toString(36);
  };
  const isPrinted = (e, m) => !!(m.key && e.ssp && e.ssp[m.key] === sigOf(m));
  const tally = (e) => {
    const list = e.mode === "practice" ? [] : expandTeam(e, matchesFor(e, null), null),
      done = list.filter((m) => isPrinted(e, m));
    return { list, done: done.length, left: list.length - done.length };
  };
  const inAppNow = () => !!(App.inAppBrowser && App.inAppBrowser());
  /* 刷った印を付ける。jobs = [[種目, 試合の並び], …]。最後の1回分は、刷れなかったときに外せるように覚えておく */
  let last = null;
  function markPrinted(jobs) {
    const undo = [];
    jobs.forEach(([e, list]) => {
      const keys = list.filter((m) => m.key && !isPrinted(e, m));
      if (!keys.length) return;
      e.ssp = e.ssp || {};
      keys.forEach((m) => {
        undo.push([e.id, m.key, e.ssp[m.key]]);
        e.ssp[m.key] = sigOf(m);
      });
      App.Store.save(e);
    });
    last = undo.length ? undo : null;
    if (undo.length) App.render();
  }
  const undoBtn = (ids) => {
    const n = last ? last.filter((x) => ids.includes(x[0])).length : 0;
    return n ? `<button class="btn btn-secondary btn-sm" data-action="ss-undo">刷れなかった(${n}枚の印を外す)</button>` : "";
  };
  /* 試合のカードの「刷った」の印 */
  App.ssTag = (e, k, a, b) => {
    if (!e.ssp || !k || !a || !b) return "";
    const list = expandTeam(e, [{ A: a, B: b, key: k }], null);
    return list.length && list.every((m) => isPrinted(e, m)) ? `<span class="ss-done">✓ 用紙は刷った</span>` : "";
  };
  /* まとめて印刷のボタン: まだの用紙だけ。全部刷ってあるときは、もう一度全部 */
  App.ssMainBtn = (e, label) => {
    const t = tally(e);
    return `<button class="btn btn-secondary btn-sm" data-action="print-scoresheets">${!t.done ? label : t.left ? `まだの審判用紙を印刷(${t.left}枚)` : `もう一度、審判用紙を印刷(${t.done}枚)`}</button>${e.type === "team" ? `<button class="btn btn-secondary btn-sm" data-action="print-tiesheet">団体戦の記録用紙を印刷</button>` : ""}`;
  };
  App.ssStateHTML = (e) => {
    const t = tally(e);
    if (!t.done) return "";
    return `<div class="ss-state"><span><b class="ss-done">✓ 刷った ${t.done}枚</b>${t.left ? `<b class="ss-left">まだ ${t.left}枚</b>` : ""}</span>${t.left ? `<button class="btn btn-secondary btn-sm" data-action="print-scoresheets" data-all="1">刷った分も入れて全部印刷</button>` : ""}${undoBtn([e.id])}</div>`;
  };
  A["ss-undo"] = () => {
    const l = last || [],
      hit = new Set();
    last = null;
    l.forEach(([id, k, old]) => {
      const e = App.events()[id];
      if (!e || !e.ssp) return;
      if (old) e.ssp[k] = old;
      else delete e.ssp[k];
      hit.add(e);
    });
    hit.forEach((e) => App.Store.save(e));
    App.render();
    toast(`${l.length}枚の印を外しました。もう一度印刷できます`);
  };
  /* 試合の進行: 大会の全部の種目の、まだ刷っていない用紙をまとめて出す。jobs は [[種目, 試合の並び], …] */
  const tkJobs = (rows) => {
    const by = new Map();
    rows.forEach((x) => by.set(x.e, [...(by.get(x.e) || []), x]));
    return [...by].map(([e, xs]) => {
      const list = expandTeam(e, xs.map((x) => ({ A: x.A, B: x.B, no: x.num, round: x.label, court: x.court, key: x.k })), null);
      return [e, list.filter((m) => !isPrinted(e, m)), list.length];
    });
  };
  App.ssRunHTML = (rows) => {
    const jobs = tkJobs(rows),
      left = jobs.reduce((t, j) => t + j[1].length, 0),
      done = jobs.reduce((t, j) => t + j[2] - j[1].length, 0),
      undo = undoBtn(jobs.map((j) => j[0].id));
    if (!left && !done) return "";
    return `<div class="ss-state ss-run">${left ? `<button class="btn btn-secondary btn-sm" data-action="print-run-all">まだの審判用紙をまとめて印刷(${left}枚)</button>` : ""}${done ? `<b class="ss-done">✓ 刷った ${done}枚</b>` : ""}${undo}</div>`;
  };
  App.ssPrintRows = (rows) => {
    if (window.claude && typeof window.claude.use === "function") return toast("claude.ai の中では印刷・PDF保存ができません。公開ページで開いて印刷してください");
    const jobs = tkJobs(rows).filter((j) => j[1].length);
    if (!jobs.length) return toast("まだ刷っていない審判用紙はありません");
    window.ppPrint(`<div class="ss-wrap">${jobs.map(([e, l]) => l.map((m) => sheetHTML(e, m)).join("")).join("")}</div>`, "print-ss");
    if (!inAppNow()) markPrinted(jobs);
  };
  async function printSheets(onlyKey, again) {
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
    let list = expandTeam(e, matchesFor(e, onlyKey), onlyKey);
    // まとめて印刷: まだの用紙だけ(全部刷ってあれば、もう一度全部)
    if (!onlyKey && !again && e.mode !== "practice") {
      const left = list.filter((m) => !isPrinted(e, m));
      if (left.length) list = left;
    }
    if (!list.length && e.mode === "practice") return toast("今、審判用紙を出せる試合はありません。まだ終わっていない試合の用紙を出します");
    if (!list.length) return toast(onlyKey ? "この試合は、まだ相手が決まっていません。前の試合が終わると、審判用紙を出せます" : "今、審判用紙を出せる試合はありません。相手が決まっていて、まだ終わっていない試合の用紙をまとめて出します");
    const html = `<div class="ss-wrap">${list.map((m) => sheetHTML(e, m)).join("")}</div>`;
    window.ppPrint(html, "print-ss");
    if (e.mode !== "practice" && !inAppNow()) markPrinted([[e, list]]);
  }
  App.scoreSheetHTML = (e, onlyKey) => expandTeam(e, matchesFor(e, onlyKey), onlyKey).map((m) => sheetHTML(e, m)).join("");
  // 団体戦の対戦カードから: チーム2つから試合の鍵を探す
  const keyFrom = (b) => {
    const ta = b.dataset.teamA,
      tb = b.dataset.teamB,
      e = ev();
    if (ta && tb && e && e.mode === "tournament") {
      const n = Core.bracketMatches(Core.bracketState(e)).find((x) => (x.a === ta && x.b === tb) || (x.a === tb && x.b === ta));
      if (n) return "b:" + n.mid;
    }
    return b.dataset.k;
  };
  Object.assign(A, {
    "print-scoresheets": (b) => printSheets(null, !!(b && b.dataset && b.dataset.all)),
    "print-scoresheet": (b) => {
      if (ui.bmenu) {
        ui.bmenu = null;
        App.render();
      }
      printSheets(keyFrom(b));
    },
    /* 団体戦の記録用紙: 対戦カードからはその1枚、上のボタンからはまとめて */
    "print-tiesheet": (b) => {
      const e = ev();
      if (!e || e.type !== "team") return;
      if (window.claude && typeof window.claude.use === "function") return toast("claude.ai の中では印刷・PDF保存ができません。公開ページで開いて印刷してください");
      const html = App.tieSheetsHTML(e, keyFrom(b) || null);
      if (!html) return toast("今、記録用紙を出せる対戦はありません。相手が決まった対戦の用紙を出します");
      window.ppPrint(`<div class="ss-wrap">${html}</div>`, "print-ss");
    },
  });
})();
