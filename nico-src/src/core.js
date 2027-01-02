/* ============================================================
   にこシステム 計算部 (core)  — 画面(DOM)には一切触らない。
   データ v2:
     players[]  { id, name, school, level(1〜5), grade(学年 0=なし,1〜6), pref(県), block(ブロック) } … 選手は1人ずつ
     pairs[]    { id, a, b, level(1〜5) }                … 2人をつなぐ記録。level はペアのランク(初めは2人の平均。そのあとは自分で決める)
     pairMemo   { "idA|idB の鍵": level }                … 解いたペアのランクの控え(組み直しても、過去の回転でも同じランクを使う)
     リーグ戦・トーナメントの「出場単位(entry)」 = シングルスは選手、ダブルスはペア(id で呼ぶ)
     練習試合の試合の側 = 選手idの配列(1人 or 2人)。2人のときは登録ペアがあればそれを使う
   ============================================================ */
const Core = (() => {
  "use strict";
  const RANK_MAX = 5;
  const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const clone = (o) => JSON.parse(JSON.stringify(o));
  /* 画面に出す文字の &<>"' を書きかえる(名前などに入った HTML が動かないように)。画面のどのファイルもこれを使う */
  const esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]
    );
  /* 時刻を「9:05」の形に(端末の時計で) */
  const hm = (t) => {
    const d = new Date(t);
    return `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
  };
  let _uidN = 0;
  const uid = () => Math.random().toString(36).slice(2, 9) + (Date.now() + _uidN++).toString(36).slice(-4);
  const to5 = (v) => clamp(Math.ceil(v / 2), 1, RANK_MAX);
  /* コート名: 先生・選手が自由に付ける名前(「1」「A1」「1コート」「第2コート」「メイン」など)。8文字まで。
     全角の英数字は半角に、英字は大文字に、空白はつめる */
  const COURT_MAX = 8;
  const courtName = (v) =>
    Array.from(
      String(v == null ? "" : v)
        .normalize("NFKC")
        .replace(/[\u0000-\u001f\u007f<>]/g, "")
        .replace(/\s+/g, "")
        .replace(/[a-z]/g, (c) => c.toUpperCase())
    )
      .slice(0, COURT_MAX)
      .join("");
  /* 画面に出すとき: 「3」「A1」は「3コート」「A1コート」、もう「コート」と付いている名前はそのまま */
  const courtLabel = (ct) => (!ct ? "" : /(コート|COURT)$/.test(ct) ? ct : ct + "コート");
  /* 放送で読むとき: 数字だけなら「第3コート」 */
  const courtCall = (ct) => (!ct ? "" : /^\d+$/.test(ct) ? `第${ct}コート` : courtLabel(ct));
  /* 4文字以上の名前は、欄を広げて字を小さくする印 */
  const ctCls = (ct) => (Array.from(String(ct || "")).length > 3 ? " ct-long" : "");
  if (typeof document !== "undefined" && document.addEventListener)
    document.addEventListener("input", (ev) => {
      const t = ev.target;
      if (t && t.classList && t.classList.contains("court-in")) t.classList.toggle("ct-long", Array.from(t.value || "").length > 3);
    });
  /* 名前の中の数字(タイムテーブルで何番目のコートか)。なければ 0 */
  const courtNo = (ct) => {
    const m = String(ct || "").match(/\d+/);
    return m ? parseInt(m[0], 10) : 0;
  };
  const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };

  function rng(seed) {
    let s = seed >>> 0 || 1;
    return () => {
      s ^= s << 13;
      s ^= s >>> 17;
      s ^= s << 5;
      return ((s >>> 0) % 100000) / 100000;
    };
  }
  function shuffle(arr, rand) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
  const isEmptyGames = (g) => !g || g.every((x) => x[0] == null && x[1] == null);
  const keyOf = (a, b) => (a < b ? `${a}__${b}` : `${b}__${a}`);

  /* ---------- 選手とペア(全形式で共通) ---------- */
  /* 1回の描画のあいだだけ、同じ計算(名簿の引き表・大会の全試合など)を使い回す(2027-01-02)。
     前は試合のカード1枚ごとに全員分を作り直していたので、512人の表で描画に時間がかかっていた。
     fn の中では大会の中身を変えないこと。fn が終わったら捨てる */
  let drawMemo = null;
  function oneDraw(fn) {
    if (drawMemo) return fn();
    drawMemo = new Map();
    try {
      return fn();
    } finally {
      drawMemo = null;
    }
  }
  function memo(kind, key, make) {
    if (!drawMemo) return make();
    let m = drawMemo.get(kind);
    if (!m) drawMemo.set(kind, (m = new Map()));
    if (!m.has(key)) m.set(key, make());
    return m.get(key);
  }
  function playerMap(e) {
    return memo("pm", e, () => {
      const m = {};
      e.players.forEach((p) => (m[p.id] = p));
      return m;
    });
  }
  function pairMap(e) {
    const m = {};
    e.pairs.forEach((p) => (m[p.id] = p));
    return m;
  }
  function pairOfPlayer(e, id) {
    return e.pairs.find((p) => p.a === id || p.b === id) || null;
  }
  function partnerOf(e, id) {
    const pr = pairOfPlayer(e, id);
    return pr ? (pr.a === id ? pr.b : pr.a) : null;
  }
  function schoolsOf(a, b) {
    const x = (a.school || "").trim(),
      y = (b.school || "").trim();
    return x === y ? x : [x, y].filter(Boolean).join("・");
  }
  function pairLevel(e, pr) {
    return pr.level != null ? pr.level : 3;
  }
  /* 初めて組んだペアのランク: 2人のランクの平均(四捨五入)。そのあとはペアごとに決める(1人のランクを変えても動かない) */
  function startLevel(A, B) {
    const v = ((A && A.level) || 3) + ((B && B.level) || 3);
    return Math.min(5, Math.max(1, Math.round(v / 2)));
  }
  /* 2人(a, b)の「ペアのランク」。今ペアなら登録の値、前にペアだった2人は控えの値、ペアにしたことがなければ null */
  function pairRank(e, a, b) {
    const pr = e.pairs.find((p) => (p.a === a && p.b === b) || (p.a === b && p.b === a));
    if (pr) return pairLevel(e, pr);
    const v = e.pairMemo && e.pairMemo[keyOf(a, b)];
    return v == null ? null : v;
  }
  /* ペアを解く前に、ランクを控えておく */
  function rememberPairs(e, list) {
    if (!list.length) return;
    e.pairMemo = e.pairMemo || {};
    list.forEach((p) => (e.pairMemo[keyOf(p.a, p.b)] = pairLevel(e, p)));
  }
  const roundHalf = (v) => clamp(Math.round(v * 2) / 2, 1, RANK_MAX);
  function isCrossSchool(e, pr) {
    const pm = playerMap(e),
      A = pm[pr.a],
      B = pm[pr.b];
    return !!(A && B && (A.school || "").trim() !== (B.school || "").trim());
  }
  /* 2人をペアにする。すでに組んでいる人は、その組を解いてから。戻り値 { pair, cross, broke:[解いたペア] } */
  function makePair(e, a, b) {
    if (a === b) return null;
    const pm = playerMap(e);
    if (!pm[a] || !pm[b]) return null;
    const broke = e.pairs.filter((p) => [a, b].some((x) => p.a === x || p.b === x));
    rememberPairs(e, broke);
    e.pairs = e.pairs.filter((p) => !broke.includes(p));
    const memo = pairRank(e, a, b);
    const pair = { id: uid(), a, b, level: memo == null ? startLevel(pm[a], pm[b]) : memo };
    pm[a].single = false;
    pm[b].single = false; // ペアに入る人は、シングルスで出る印をはずす
    e.pairs.push(pair);
    return { pair, cross: isCrossSchool(e, pair), broke };
  }
  function removePair(e, pairId) {
    rememberPairs(
      e,
      e.pairs.filter((p) => p.id === pairId)
    );
    e.pairs = e.pairs.filter((p) => p.id !== pairId);
  }

  /* 出場単位(entry)。シングルス=選手、ダブルス=ペア、団体戦=チーム(選手の欄に1チーム1行) */
  function isDbl(e) {
    return e.type === "doubles";
  }
  /* 団体戦の形: 試合の順番(S=シングルス D=ダブルス)。勝ち数の過半数で勝ち
     順番は大会の要項でよく使われるもの:
       1複2単 = 複→単1→単2(国民スポーツ大会)
       2複3単 = 複1→複2→単1→単2→単3(高校の団体戦・インターハイ予選など)
       2複1単 = 複1→単→複2(中学校の団体戦) */
  const TEAM_FMT = {
    "1d2s": { label: "1複2単", order: ["D1", "S1", "S2"], flow: "複→単1→単2" },
    "2d3s": { label: "2複3単", order: ["D1", "D2", "S1", "S2", "S3"], flow: "複1→複2→単1→単2→単3" },
    "2d1s": { label: "2複1単", order: ["D1", "S1", "D2"], flow: "複1→単→複2" },
    // 1複2単でシングルスから始める大会もあるので、もう1つの順番も用意(要項で決まっている方を選ぶ)
    "1d2sb": { label: "1複2単(単から)", order: ["S1", "D1", "S2"], flow: "単1→複→単2" },
    // トマス杯・ユーバー杯の形(シングルスとダブルスを交互に)
    "3s2d": { label: "3単2複", order: ["S1", "D1", "S2", "D2", "S3"], flow: "単1→複1→単2→複2→単3" },
    // 都道府県対抗などの5種目(男女のシングルス・ダブルスと混合ダブルス)。名前は種目名で出す
    "5mix": {
      label: "5種目(男女単複・混複)",
      order: ["D1", "D2", "S1", "S2", "D3"],
      flow: "男複→女複→男単→女単→混複",
      names: { D1: "男子ダブルス", D2: "女子ダブルス", S1: "男子シングルス", S2: "女子シングルス", D3: "混合ダブルス" },
    },
  };
  /* 前の版の順番(しまってある試合の並びを、新しい順番に入れ替えるため) */
  const TEAM_FMT_V1 = { "1d2s": ["S1", "D1", "S2"], "2d3s": ["S1", "D1", "S2", "D2", "S3"], "2d1s": ["D1", "S1", "D2"] };
  const isTeam = (e) => e.type === "team";
  const teamOrder = (e) => (TEAM_FMT[e.teamFmt] || TEAM_FMT["1d2s"]).order;
  /* 試合の名前。その形にダブルス(シングルス)が1つだけなら「第1」を付けない(1複2単の「ダブルス」、2複1単の「シングルス」) */
  const subName = (k, order, fmt) => {
    const nm = fmt && TEAM_FMT[fmt] && TEAM_FMT[fmt].names;
    if (nm && nm[k]) return nm[k];
    const kind = k[0] === "S" ? "シングルス" : "ダブルス";
    return order && order.filter((x) => x[0] === k[0]).length === 1 ? kind : `第${k[1]}${kind}`;
  };
  /* 1対戦の「ゲーム」の数と、勝つのに要る数。団体戦は、1つ1つの試合を1ゲームとして数える */
  const gN = (e) => (isTeam(e) ? teamOrder(e).length : e.games);
  const needOf = (e) => (isTeam(e) ? Math.ceil(teamOrder(e).length / 2) : e.games === 1 ? 1 : 2);
  /* 団体戦: 選手は1人ずつ(いつもの名簿の入れ方)。同じ「学校・チーム」の選手がまとまって1チームになる。
     チームの id は "T_学校名"。ランクは学校ランク e.teamLv[id](団体戦では選手のランクは聞かない。
     学校ランクが未設定なら、前に入れた選手のランクの上位の平均。なければ3) */
  function teamEntries(e) {
    const by = {};
    e.players.forEach((p) => {
      const sc = (p.school || "").trim();
      if (!sc) return;
      (by[sc] = by[sc] || []).push(p);
    });
    return Object.keys(by).map((sc) => {
      const ms = by[sc],
        id = "T_" + sc,
        top = ms.map((p) => p.level || 3).sort((x, y) => y - x).slice(0, 3),
        avg = Math.round((top.reduce((t, v) => t + v, 0) / top.length) * 2) / 2;
      const auto = e.teamLvV === 2 ? 3 : avg || 3; // 学校ランクが未設定なら3(前の版のデータだけ選手のランクから)
      return { id, kind: "team", name: sc, kana: "", grade: 0, school: sc, level: (e.teamLv && e.teamLv[id]) || auto, ids: ms.map((p) => p.id), members: ms.map((p) => p.name) };
    });
  }
  function entries(e) {
    if (e.type === "team") return teamEntries(e);
    if (!isDbl(e))
      return e.players.map((p) => ({
        id: p.id,
        kind: "p",
        name: p.name,
        kana: p.kana || "",
        grade: p.grade || 0,
        school: (p.school || "").trim(),
        level: p.level,
        ids: [p.id],
      }));
    const pm = playerMap(e);
    return e.pairs
      .filter((pr) => pm[pr.a] && pm[pr.b])
      .map((pr) => ({
        id: pr.id,
        kind: "pair",
        name: `${pm[pr.a].name}・${pm[pr.b].name}`,
        names: [pm[pr.a].name, pm[pr.b].name],
        kanas: [pm[pr.a].kana || "", pm[pr.b].kana || ""],
        grades: [pm[pr.a].grade || 0, pm[pr.b].grade || 0],
        school: schoolsOf(pm[pr.a], pm[pr.b]),
        level: pairLevel(e, pr),
        ids: [pr.a, pr.b],
      }));
  }
  function entryMap(e) {
    return memo("em", e, () => {
      const m = {};
      entries(e).forEach((x) => (m[x.id] = x));
      return m;
    });
  }
  /* ダブルスで、どのペアにも入っていない選手(リーグ・トーナメントには出られない) */
  function unpairedPlayers(e) {
    const inP = new Set(e.pairs.flatMap((p) => [p.a, p.b]));
    return e.players.filter((p) => !inP.has(p.id) && !p.single);
  }
  /* 練習試合で「シングルスで出る」人。ペアには入れない(ペアに入っていた人は、ペアを解く) */
  function setSingle(e, ids, on) {
    const pm = playerMap(e),
      broke = [];
    ids.forEach((id) => {
      if (!pm[id]) return;
      if (on) {
        const pr = pairOfPlayer(e, id);
        if (pr) {
          broke.push(pr);
          rememberPairs(e, [pr]);
          e.pairs = e.pairs.filter((x) => x.id !== pr.id);
        }
        pm[id].single = true;
      } else pm[id].single = false;
    });
    return broke;
  }
  function unitWord(e) {
    return isDbl(e) ? "ペア" : "選手";
  }
  function letter(i) {
    return LETTERS[i] || String(i + 1);
  }

  /* ---------- リーグ分け ---------- */
  function dupCost(list) {
    const c = {};
    list.forEach((p) => {
      const k = (p.school || "").trim();
      if (k) c[k] = (c[k] || 0) + 1;
    });
    return Object.values(c).reduce((s, n) => s + (n * (n - 1)) / 2, 0);
  }
  function planSizes(n, size) {
    if (n < 2) return n ? [n] : [];
    let K = Math.max(1, Math.round(n / size));
    while (K > 1 && Math.floor(n / K) < 3) K--;
    const base = Math.floor(n / K),
      extra = n % K;
    return Array.from({ length: K }, (_, i) => base + (i < extra ? 1 : 0));
  }
  function groupSizesFor(e, n) {
    const sizes = planSizes(n, e.groupSize);
    if (e.splitMethod !== "balanced" || sizes.length < 2) return sizes;
    const K = sizes.length,
      out = new Array(K).fill(0);
    for (let i = 0; i < n; i++) {
      const r = Math.floor(i / K),
        j = i % K;
      out[r % 2 === 0 ? j : K - 1 - j]++;
    }
    return out;
  }
  /* e.leagues = [{ id, ids:[entry id] }] を作る */
  function autoAssign(e, seed) {
    const rand = rng(seed == null ? Date.now() : seed);
    const ps = shuffle(entries(e), rand).sort((a, b) => b.level - a.level);
    const sizes = planSizes(ps.length, e.groupSize);
    const K = sizes.length;
    let groups, canSwap;
    if (e.splitMethod === "balanced") {
      groups = Array.from({ length: K }, () => []);
      const pot = {};
      ps.forEach((p, i) => {
        const r = Math.floor(i / K),
          j = i % K;
        groups[r % 2 === 0 ? j : K - 1 - j].push(p);
        pot[p.id] = r;
      });
      canSwap = (p, q) => pot[p.id] === pot[q.id];
    } else {
      groups = [];
      let k = 0;
      sizes.forEach((n) => {
        groups.push(ps.slice(k, k + n));
        k += n;
      });
      canSwap = (p, q) => Math.abs(p.level - q.level) <= e.tolerance;
    }
    if (e.spreadSchools) {
      for (let iter = 0; iter < 300; iter++) {
        let improved = false;
        for (let i = 0; i < K && !improved; i++)
          for (let j = i + 1; j < K && !improved; j++) {
            const before = dupCost(groups[i]) + dupCost(groups[j]);
            if (before === 0) continue;
            for (let a = 0; a < groups[i].length && !improved; a++)
              for (let b = 0; b < groups[j].length && !improved; b++) {
                const p = groups[i][a],
                  q = groups[j][b];
                if (p.school === q.school || !canSwap(p, q)) continue;
                groups[i][a] = q;
                groups[j][b] = p;
                if (dupCost(groups[i]) + dupCost(groups[j]) < before) improved = true;
                else {
                  groups[i][a] = p;
                  groups[j][b] = q;
                }
              }
          }
        if (!improved) break;
      }
    }
    e.leagues = groups.map((g) => ({ id: uid(), ids: g.sort((a, b) => b.level - a.level).map((p) => p.id) }));
  }
  /* 2日目のリーグ分け: 1日目の成績が近いどうしを同じリーグに。
     1日目と同じ相手(同じリーグだった人)・同じ県どうしは、なるべく同じリーグにしない(近い順位のリーグと入れかえて減らす) */
  function nextDayGroups(e) {
    const em = entryMap(e),
      prev = {},
      ranked = [];
    e.leagues.forEach((l, li) => {
      const st = standings(e, l);
      st.sorted.forEach((r) => {
        prev[r.id] = li;
        ranked.push({ id: r.id, rank: st.finished && typeof r.rank === "number" ? r.rank : 99, w: r.w, l: r.l, gd: r.gw - r.gl, pd: r.pf - r.pa, rate: r.played ? r.w / r.played : 0 });
      });
    });
    entries(e).forEach((p) => {
      if (!(p.id in prev)) ranked.push({ id: p.id, rank: 99, w: 0, l: 0, gd: 0, pd: 0, rate: 0 });
    });
    ranked.sort((a, b) => a.rank - b.rank || b.rate - a.rate || b.w - a.w || b.gd - a.gd || b.pd - a.pd);
    // それより前の日(2日目→3日目なら1日目)に当たった組も、なるべく当てない
    const past = new Set(e.pastPairs || []);
    const sizes = planSizes(ranked.length, e.groupSize),
      groups = [];
    let k = 0;
    sizes.forEach((n) => {
      groups.push(ranked.slice(k, k + n).map((x) => x.id));
      k += n;
    });
    const prefOf = (id) => {
      const p = em[id];
      if (!p) return "";
      if (p.pref) return p.pref;
      const pm = playerMap(e);
      return ((p.ids || p.members || []).map((x) => pm[x] && pm[x].pref).find(Boolean)) || "";
    };
    const cost = (g) => {
      let c = 0;
      for (let i = 0; i < g.length; i++)
        for (let j = i + 1; j < g.length; j++) {
          if ((prev[g[i]] != null && prev[g[i]] === prev[g[j]]) || past.has(keyOf(g[i], g[j]))) c += 10;
          const a = prefOf(g[i]);
          if (a && a === prefOf(g[j])) c += 3;
        }
      return c;
    };
    for (let iter = 0; iter < 400; iter++) {
      let improved = false;
      for (let i = 0; i < groups.length && !improved; i++)
        for (let j = i + 1; j < Math.min(groups.length, i + 3) && !improved; j++) {
          const before = cost(groups[i]) + cost(groups[j]);
          if (!before) continue;
          for (let a = 0; a < groups[i].length && !improved; a++)
            for (let b = 0; b < groups[j].length && !improved; b++) {
              const p = groups[i][a],
                q = groups[j][b];
              groups[i][a] = q;
              groups[j][b] = p;
              if (cost(groups[i]) + cost(groups[j]) < before) improved = true;
              else {
                groups[i][a] = p;
                groups[j][b] = q;
              }
            }
        }
      if (!improved) break;
    }
    const left = groups.reduce((t, g) => t + cost(g), 0);
    // 今日までに当たった組(次の日に引きつぐ)
    const played = new Set(past);
    e.leagues.forEach((l) => l.ids.forEach((a, i) => l.ids.slice(i + 1).forEach((b) => played.add(keyOf(a, b)))));
    const repeat = groups.reduce((t, g) => t + g.filter((x, i) => g.some((y, j) => j > i && played.has(keyOf(x, y)))).length, 0);
    return { groups, repeat, left, played: [...played] };
  }
  function leagueIndexOf(e, id) {
    return e.leagues.findIndex((l) => l.ids.includes(id));
  }
  function unassigned(e) {
    const s = new Set(e.leagues.flatMap((l) => l.ids));
    return entries(e).filter((p) => !s.has(p.id));
  }
  function moveToLeague(e, id, to) {
    const em = entryMap(e);
    e.leagues.forEach((l) => (l.ids = l.ids.filter((x) => x !== id)));
    if (to >= 0 && e.leagues[to]) {
      e.leagues[to].ids.push(id);
      e.leagues[to].ids.sort((x, y) => em[y].level - em[x].level);
    }
  }

  function roundRobin(ids) {
    const arr = ids.slice();
    if (arr.length < 2) return [];
    if (arr.length % 2) arr.push(null);
    const n = arr.length,
      rounds = [];
    for (let r = 0; r < n - 1; r++) {
      const pairs = [];
      let bye = null;
      for (let i = 0; i < n / 2; i++) {
        const a = arr[i],
          b = arr[n - 1 - i];
        if (a && b) pairs.push(r % 2 && i === 0 ? [b, a] : [a, b]);
        else bye = a || b;
      }
      rounds.push({ pairs, bye });
      arr.splice(1, 0, arr.pop());
    }
    return rounds;
  }
  const matchCount = (n) => (n * (n - 1)) / 2;
  const dayCount = (e, n) => Math.max(1, Math.ceil(Math.max(0, n - 1) / e.maxPerDay));
  function splitDays(rounds, max) {
    const days = [];
    let cur = [],
      cnt = {};
    rounds.forEach((r) => {
      const ids = r.pairs.flat();
      if (cur.length && ids.some((id) => (cnt[id] || 0) + 1 > max)) {
        days.push(cur);
        cur = [];
        cnt = {};
      }
      cur.push(r);
      ids.forEach((id) => (cnt[id] = (cnt[id] || 0) + 1));
    });
    if (cur.length) days.push(cur);
    return days;
  }

  /* ---------- 結果(リーグ戦: 出場単位どうし) ---------- */
  function gamesOf(e, a, b) {
    const r = e.results[keyOf(a, b)];
    const g = (r && r.g) || [];
    return g.slice(0, gN(e)).map((x) => (a < b ? [x[0], x[1]] : [x[1], x[0]]));
  }
  function cleanResult(R, key) {
    const r = R[key];
    if (r && isEmptyGames(r.g) && !r.wo && !r.win && !r.cut) delete R[key];
  }
  function setScore(e, a, b, gi, side, val) {
    const key = keyOf(a, b);
    const r = e.results[key] || (e.results[key] = { g: [] });
    while (r.g.length <= gi) r.g.push([null, null]);
    r.g[gi][a < b ? side : 1 - side] = val;
    delete r.win;
    cleanResult(e.results, key);
  }
  function setWo(e, a, b, who) {
    const key = keyOf(a, b);
    const r = e.results[key] || (e.results[key] = { g: [] });
    if (who) {
      r.wo = who;
      delete r.win;
      delete r.cut;
    } else delete r.wo;
    cleanResult(e.results, key);
  }
  /* 打ち切り(個人戦): 試合の途中で止めて、勝ちを本部が決める。そこまでの点数は残す(あとから直せる)。who = 勝った側の id、null で外す
     (協会の大会運営規程に個人戦の打ち切りの条文はなく、時間の都合などは大会の要項・レフェリーが決める。しだ 12/25: 勝ちを決めて打ち切り) */
  function setCut(e, a, b, who) {
    const key = keyOf(a, b);
    const r = e.results[key] || (e.results[key] = { g: [] });
    if (who === a || who === b) {
      r.cut = who;
      delete r.wo;
      delete r.win;
    } else delete r.cut;
    cleanResult(e.results, key);
  }
  function setWin(e, a, b, who) {
    const key = keyOf(a, b);
    const r = e.results[key] || (e.results[key] = { g: [] });
    if (who) {
      r.win = who;
      r.g = [];
      delete r.wo;
      delete r.cut;
    } else delete r.win;
    cleanResult(e.results, key);
  }
  const woOf = (e, a, b) => {
    const r = e.results[keyOf(a, b)];
    return (r && r.wo) || null;
  };
  const winOf = (e, a, b) => {
    const r = e.results[keyOf(a, b)];
    return (r && r.win) || null;
  };
  const cutOf = (e, a, b) => {
    const r = e.results[keyOf(a, b)];
    return (r && r.cut) || null;
  };
  function outcomeOf(e, games, a, b, wo, win, cut) {
    const need = needOf(e);
    if (wo === a || wo === b) {
      const winner = wo === a ? b : a,
        // 団体戦の「ゲーム」は中の試合なので、取ったゲームは「勝つのに要る試合の数 × その試合で要るゲームの数」(12/25 まで点数を掛けていた)
        P = isTeam(e) ? need * (e.subGames === 1 ? 1 : 2) : need * e.points;
      return {
        winner,
        wo,
        ga: winner === a ? need : 0,
        gb: winner === b ? need : 0,
        pa: winner === a ? P : 0,
        pb: winner === b ? P : 0,
        started: true,
        // 途中棄権: 試合が始まってから棄権(棄権する前の点数がある)。協会の規程どおり、棄権直前のスコアも残す
        ret: !isEmptyGames(games),
        retScore: isEmptyGames(games) ? "" : games.filter((g) => g && (g[0] != null || g[1] != null)).map((g) => `${g[0] ?? 0}-${g[1] ?? 0}`).join(" "),
      };
    }
    if ((win === a || win === b) && isEmptyGames(games)) {
      return {
        winner: win,
        quick: true,
        ga: win === a ? need : 0,
        gb: win === b ? need : 0,
        pa: 0,
        pb: 0,
        started: true,
      };
    }
    let ga = 0,
      gb = 0,
      pa = 0,
      pb = 0,
      started = false;
    // 1試合のゲームは順に数える: 空いた(途中の)ゲームより後ろのゲームと、勝負がついたあとのゲームは数えない
    // (第1ゲームが空で第2・第3だけ入っていても勝ちにしない)。団体戦の中の試合は並べて行うので、順は問わない
    const seq = !isTeam(e);
    let gap = false,
      stop = false;
    games.slice(0, gN(e)).forEach((g) => {
      const [x, y] = g || [null, null];
      if (x != null || y != null) started = true;
      if (seq && (stop || gap)) {
        if (gap && !stop && (x != null || y != null)) gap = "late";
        return;
      }
      if (x == null || y == null) {
        if (seq) gap = true;
        return;
      }
      pa += x;
      pb += y;
      // 打ちかけ(11-8)や終わり方がおかしい点数(15-14)のゲームは、どちらの取ったゲームにも数えない(後ろのゲームも数えない)。
      // 団体戦の対戦そのもの(1つ1つが中の試合の勝ち数)は点数ではないので、今までどおり
      if (seq && !gameDone(e, x, y)) {
        stop = true;
        return;
      }
      if (x > y) ga++;
      else if (y > x) gb++;
      if (seq && (ga >= need || gb >= need)) stop = true;
    });
    // 打ち切り(個人戦): 勝ちは本部が決めた側。ゲーム数は終わったゲームだけ、点数は途中のゲームも入れて数える
    if (!isTeam(e) && (cut === a || cut === b))
      return { winner: cut, cut: true, ga, gb, pa, pb, started: true, cutScore: games.slice(0, gN(e)).filter((g) => g && (g[0] != null || g[1] != null)).map((g) => `${g[0] ?? 0}-${g[1] ?? 0}`).join(" ") };
    const winner = ga >= need ? a : gb >= need ? b : null;
    const out = { winner, ga, gb, pa, pb, started };
    // 前のゲームが空いたまま、後ろのゲームに点数がある(入れまちがいのことが多い)
    if (gap === "late") out.gameGap = true;
    return out;
  }
  /* ---------- 団体戦: 1対戦の中の試合(単1・複1…) ---------- */
  const subEv = (e) => ({ games: e.subGames === 1 ? 1 : 3, points: e.points, noDeuce: e.noDeuce });
  function tieOf(e, a, b) {
    const key = keyOf(a, b),
      raw = (e.tie && e.tie[key]) || { subs: [] },
      flip = !(a < b);
    return teamOrder(e).map((k, i) => {
      const s = raw.subs[i] || {};
      const g = (s.g || []).map((x) => (flip ? [x[1], x[0]] : [x[0], x[1]]));
      const cut = !!s.cut,
        wo = !cut && s.wo ? (flip ? (s.wo === "a" ? "b" : "a") : s.wo) : null;
      let o = outcomeOf(subEv(e), g, "a", "b", wo, null);
      // 打ち切り(本部が途中で止めた試合): そこまでの点数は残し、勝ちはどちらにも付けない
      if (cut) o = Object.assign({}, o, { winner: null, cut: true });
      return { k, label: subName(k, teamOrder(e), e.teamFmt), pa: (flip ? s.pb : s.pa) || [], pb: (flip ? s.pa : s.pb) || [], g, wo, cut, o };
    });
  }
  /* 団体戦の試合の点数・選手・棄権を入れる(a, b の向きで渡す。しまうときは keyOf の向きにする) */
  function tieSub(e, a, b, i) {
    const key = keyOf(a, b);
    e.tie = e.tie || {};
    const t = e.tie[key] || (e.tie[key] = { subs: [] });
    while (t.subs.length <= i) t.subs.push({});
    const s = t.subs[i];
    s.g = s.g || [];
    return { s, flip: !(a < b) };
  }
  function tieSetScore(e, a, b, i, gi, side, val) {
    const { s, flip } = tieSub(e, a, b, i);
    while (s.g.length <= gi) s.g.push([null, null]);
    s.g[gi][flip ? 1 - side : side] = val;
  }
  /* who: "a" / "b"(その側が棄権)、"cut"(打ち切り: 点数は残して勝ちなし)、null(どちらもなし) */
  function tieSetWo(e, a, b, i, who) {
    const { s, flip } = tieSub(e, a, b, i);
    if (who === "cut") {
      s.cut = true;
      delete s.wo;
      return;
    }
    delete s.cut;
    if (who === "a" || who === "b") s.wo = flip ? (who === "a" ? "b" : "a") : who;
    else delete s.wo;
  }
  function tieSetPlayers(e, a, b, i, side, names) {
    const { s, flip } = tieSub(e, a, b, i);
    s[(flip ? 1 - side : side) === 0 ? "pa" : "pb"] = names.map((x) => String(x || "").slice(0, 30));
  }
  const tieGames = (e, a, b) => tieOf(e, a, b).map((x) => (x.o.winner ? [x.o.ga, x.o.gb] : [null, null]));
  /* リーグ戦: 団体戦の試合を入れたら、対戦の結果(results)をそろえる */
  /* 団体戦の対戦の結果を、中の試合からそろえる(リーグ戦は results、トーナメントは bracket の結果)。変わったら true */
  function tieSyncAny(e, a, b) {
    const J = (v) => JSON.stringify(v === undefined ? null : v);
    if (e.mode === "tournament" && e.bracket) {
      const n = bracketMatches(bracketState(e)).find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));
      if (!n) return false;
      const before = J((e.bracket.results || {})[n.mid]);
      tieGames(e, n.a, n.b).forEach(([x, y], i) => {
        setBScore(e, n, i, 0, x);
        setBScore(e, n, i, 1, y);
      });
      return before !== J((e.bracket.results || {})[n.mid]);
    }
    const k = keyOf(a, b),
      before = J((e.results || {})[k]);
    tieSync(e, a, b);
    return before !== J((e.results || {})[k]);
  }
  function tieSync(e, a, b) {
    const g = tieGames(e, a, b);
    g.forEach(([x, y], i) => {
      setScore(e, a, b, i, 0, x);
      setScore(e, a, b, i, 1, y);
    });
  }
  const outcome = (e, a, b) => outcomeOf(e, gamesOf(e, a, b), a, b, woOf(e, a, b), winOf(e, a, b), cutOf(e, a, b));
  function extraGame(e, games) {
    if (isTeam(e)) return false;
    const need = needOf(e);
    let ga = 0,
      gb = 0;
    for (const [x, y] of games.slice(0, gN(e))) {
      if (x == null && y == null) continue;
      if (ga >= need || gb >= need) return true;
      if (x != null && y != null) {
        if (!gameDone(e, x, y)) return false;
        if (x > y) ga++;
        else gb++;
      }
    }
    return false;
  }
  function gameWarn(e, x, y) {
    if (x == null || y == null) return false;
    const w = Math.max(x, y),
      l = Math.min(x, y),
      t = e.points;
    if (w === l) return true;
    // 延長なし(ローカルルール): ちょうどその点数を先に取った方の勝ち(14オールからでも15点で終わり)
    if (e.noDeuce) return w !== t;
    const cap = scoreCap(e);
    if (w === t) return l > t - 2;
    if (w > t && w < cap) return w - l !== 2;
    if (w === cap) return !(l === cap - 1 || l === cap - 2);
    return true;
  }
  /* 大会のゲームが終わっているか: 設定の点数に届いていて、終わり方がおかしくない */
  function gameDone(e, x, y) {
    return x != null && y != null && x !== y && Math.max(x, y) >= e.points && !gameWarn(e, x, y);
  }
  /* 入れてはいけない点数(サーバーの score_check / share_score と同じ決まり)。問題があれば言葉、なければ ""。
     途中の点数・片方だけ・勝負がつく前でも入れてよい。審判QR(ref.js)・選手の画面(share.js)はここを使う */
  function scoreProblem(e, g) {
    const cap = scoreCap(e),
      rule = `${e.points}点のゲームなので`,
      need = e.games === 3 ? 2 : 1;
    let wa = 0,
      wb = 0,
      gap = false;
    for (let i = 0; i < g.length; i++) {
      const [x, y] = g[i],
        L = e.games > 1 ? `第${i + 1}ゲーム:` : "";
      if (x == null && y == null) {
        gap = true;
        continue;
      }
      if (gap) return `${L}その前のゲームが空いています。前のゲームから入れてください。`;
      if (wa >= need || wb >= need)
        return `${L}もう${need}ゲーム先に取って勝負がついているので、このゲームはありません。点数を消してください。`;
      if ((x != null && x > cap) || (y != null && y > cap)) return `${L}${rule}、${cap}点より多くはなりません。`;
      if (x == null || y == null) continue;
      const hi = Math.max(x, y),
        lo = Math.min(x, y);
      if (hi === lo && hi >= cap) return `${L}${rule}、${x}-${y} にはなりません。`;
      if (hi > e.points && hi - lo > 2)
        return `${L}${rule}、${x}-${y} にはなりません(${e.points}点を超えるのは、${e.points - 1}点どうしから2点差がつくまで)。`;
      if (gameOver(e, x, y)) {
        if (x > y) wa++;
        else wb++;
      }
    }
    return "";
  }
  /* 入力できる点数の上限(21点なら30) */
  const scoreCap = (e) => (e.noDeuce ? e.points : e.points === 21 ? 30 : e.points === 15 ? 21 : 15);

  /* ---------- 選手が入れた点数を消さないためのつき合わせ ----------
   顧問・コーチの画面は練習試合をまるごと保存する。保存の直前にサーバーの最新(server)を読み、
   顧問・コーチが最後に知っていた形(base)とくらべて「サーバーでは変わった(選手が入れた)のに、顧問・コーチはさわっていない」
   試合の点数・勝ち・コートを、顧問・コーチのデータ(local)に取り込む。両方が変えていたら顧問・コーチのほうを残す。
   取り込んだら true */
  /* 大会(リーグ戦・トーナメント)で、試合ごとに入れるもの。顧問・コーチが別々の試合を同時に入れても、両方残す */
  const SHARED_MAPS = ["results", "ct", "lv", "tie", "fin", "absWo", "ssp"];
  function mergeMaps(local, server, base, clashes) {
    const J = (v) => JSON.stringify(v === undefined ? null : v);
    let changed = false;
    const one = (L, S, B, where) => {
      S = S || {};
      B = B || {};
      new Set([...Object.keys(S), ...Object.keys(B)]).forEach((k) => {
        // ほかの人が変えた(サーバーが読んだ時とちがう)のに、こちらは変えていない → ほかの人の分を入れる
        if (J(S[k]) !== J(B[k]) && J(L[k]) === J(B[k])) {
          if (S[k] === undefined) delete L[k];
          else L[k] = JSON.parse(J(S[k]));
          changed = true;
        } else if (clashes && where && S[k] !== undefined && J(S[k]) !== J(B[k]) && J(L[k]) !== J(B[k]) && J(L[k]) !== J(S[k])) {
          // 同じ試合の点数を、ほかの人も先に入れていた(12/24): 黙って上書きしないで、先に入れた方を残して知らせる
          clashes.push({ where, k, mine: L[k] === undefined ? null : JSON.parse(J(L[k])), theirs: JSON.parse(J(S[k])) });
          L[k] = JSON.parse(J(S[k]));
          changed = true;
        }
      });
    };
    /* 団体戦: 同じ対戦の中の別の試合(審判・監督・本部が別々に入れた)を、試合ごと・項目ごとに合わせる。
       対戦ごとまとめて比べると、こちらが1試合でも変えていたら、ほかの人が入れた別の試合の点数が消えるため */
    const tieTouched = [];
    if (isTeam(local) && (server.tie || base.tie)) {
      const L = (local.tie = local.tie || {}),
        S = server.tie || {},
        B = base.tie || {};
      new Set([...Object.keys(S), ...Object.keys(B)]).forEach((k) => {
        if (J(S[k]) === J(B[k])) return; // ほかの人は変えていない
        tieTouched.push(k);
        if (J(L[k]) === J(B[k])) {
          if (S[k] === undefined) delete L[k];
          else L[k] = JSON.parse(J(S[k]));
          changed = true;
          return;
        }
        // 両方が変えた: 試合ごと・項目ごと
        const ls = ((L[k] = L[k] || {}).subs = (L[k].subs || []).slice()),
          ss = (S[k] && S[k].subs) || [],
          bs = (B[k] && B[k].subs) || [];
        for (let i = 0; i < Math.max(ls.length, ss.length, bs.length); i++) {
          const lo = (ls[i] = Object.assign({}, ls[i] || {})),
            so = ss[i] || {},
            bo = bs[i] || {};
          new Set([...Object.keys(so), ...Object.keys(bo)]).forEach((f) => {
            if (J(so[f]) !== J(bo[f]) && J(lo[f]) === J(bo[f])) {
              if (so[f] === undefined) delete lo[f];
              else lo[f] = JSON.parse(J(so[f]));
              changed = true;
            }
          });
        }
        L[k].subs = ls;
        Object.keys(S[k] || {}).forEach((f) => {
          if (f !== "subs" && J(S[k][f]) !== J((B[k] || {})[f]) && J(L[k][f]) === J((B[k] || {})[f])) {
            L[k][f] = JSON.parse(J(S[k][f]));
            changed = true;
          }
        });
      });
    }
    SHARED_MAPS.forEach((f) => {
      if (f === "tie" && isTeam(local)) return;
      if (!server[f] && !base[f]) return;
      local[f] = local[f] || {};
      one(local[f], server[f], base[f], f === "results" ? "l" : null);
    });
    if (local.bracket && server.bracket && base.bracket && J(local.bracket.slots) === J(server.bracket.slots)) one((local.bracket.results = local.bracket.results || {}), server.bracket.results, base.bracket.results, "b");
    // 合わせた団体戦の対戦は、対戦の結果(リーグの results / トーナメントの結果)も中の試合からそろえ直す
    tieTouched.forEach((k) => {
      const [a, b] = k.split("__");
      if (a && b && tieSyncAny(local, a, b)) changed = true;
    });
    // 受付の欠席(大会の入れ物)
    if (J(server.absent) !== J(base.absent) && J(local.absent) === J(base.absent)) {
      local.absent = server.absent ? JSON.parse(J(server.absent)) : [];
      changed = true;
    }
    return changed;
  }
  /* clashes(配列)を渡すと、同じ試合の点数を両方が変えていたとき、先に保存された方(server)を残して、その試合を clashes に入れる */
  function mergeShared(local, server, base, clashes) {
    if (!local || !server || !base) return false;
    if (local.mode !== "practice") return mergeMaps(local, server, base, clashes);
    const idx = (d) => {
      const m = {};
      ((d.practice && d.practice.rounds) || []).forEach((r) =>
        (r.matches || []).forEach((x) => (m[r.id + "/" + x.id] = x))
      );
      return m;
    };
    const S = idx(server),
      B = idx(base),
      J = (v) => JSON.stringify(v === undefined ? null : v);
    let changed = false;
    (local.practice.rounds || []).forEach((r) =>
      (r.matches || []).forEach((m) => {
        const k = r.id + "/" + m.id,
          sm = S[k],
          bm = B[k];
        if (!sm || !bm) return;
        // 同じ試合の点数(g・win)を両方が変えていた: 先に保存された方を残して知らせる(12/24)
        const sc = (x) => J({ g: x.g || [], win: x.win || null });
        if (clashes && sc(sm) !== sc(bm) && sc(m) !== sc(bm) && sc(m) !== sc(sm)) {
          clashes.push({ where: "p", k, a: m.a, b: m.b, mine: { g: m.g || [], win: m.win || null }, theirs: { g: sm.g || [], win: sm.win || null } });
          m.g = sm.g === undefined ? undefined : JSON.parse(J(sm.g));
          m.win = sm.win === undefined ? undefined : JSON.parse(J(sm.win));
          changed = true;
        }
        ["g", "win", "ct", "live"].forEach((f) => {
          if (J(sm[f]) !== J(bm[f]) && J(m[f]) === J(bm[f])) {
            m[f] = sm[f] === undefined ? undefined : JSON.parse(J(sm[f]));
            changed = true;
          }
        });
      })
    );
    /* コーチ(ほかの学校の顧問・コーチ)がサーバーで足した選手: 読んだ時にはいなくて、こちらにもいない人を足す */
    const had = new Set((base.players || []).map((p) => p.id)),
      mine = new Set((local.players || []).map((p) => p.id));
    (server.players || []).forEach((p) => {
      if (p && p.by && !had.has(p.id) && !mine.has(p.id)) {
        local.players.push(JSON.parse(JSON.stringify(p)));
        changed = true;
      }
    });
    return changed;
  }

  /* 点数・コート・試合中・保存時刻を除いた「組み立て」(選手・回転・設定)。ほかの人が組み立てを変えたかを見る */
  function structKey(d) {
    if (!d) return "null";
    return JSON.stringify(d, function (k, v) {
      if (k === "updatedAt" || ((k === "id" || k === "mt" || k === "ms") && this === d)) return undefined; // mt: 顧問・コーチそれぞれの「自分のチーム」の印(人ごとに別なので、ぶつからない)
      if (this && Array.isArray(this.a) && Array.isArray(this.b) && (k === "g" || k === "win" || k === "ct" || k === "live")) return undefined;
      // 大会: 試合ごとの点数・コート・試合中・終わった時刻・欠席は、組み立てに入れない(別々に合わせる)
      if (this === d && (SHARED_MAPS.includes(k) || k === "absent")) return undefined;
      if (d.bracket && this === d.bracket && k === "results") return undefined;
      return v;
    });
  }

  /* ---------- 順位 (BWF 一般競技規程 16.2) ----------
     途中で棄権した人(どれか1試合でも棄権・不戦敗)の扱いは、大会ごとに本部が選ぶ(e.woRule。にこ先生の判断: 大会によって厳しさがちがう)
       "keep"(最初の設定・前からの動き): 相手の勝ち(必要ゲーム数×点数 対 0)として数え、ほかの試合もそのまま
       "delete": BWF 16.2.5 どおり、その人の試合は全部消す(どの人の成績にも入れない)。その人の順位は「棄権」 */
  /* 団体戦の1対戦で取った点数(a 側, b 側)。対戦ごと棄権なら、勝った側が「要る試合 × 要るゲーム × 点数」対 0 */
  function tiePoints(e, a, b, o) {
    if (o && o.wo) {
      const P = needOf(e) * (e.subGames === 1 ? 1 : 2) * e.points;
      return o.winner === a ? [P, 0] : [0, P];
    }
    let x = 0,
      y = 0;
    tieOf(e, a, b).forEach((s) => {
      x += s.o.pa || 0;
      y += s.o.pb || 0;
    });
    return [x, y];
  }
  /* 抽選の結果(1/2): league.lot = { 並んだ人のid(順にそろえて¦でつなぐ): [上の順位からid] }。
     だれとだれが並んだかを鍵にするので、点数が変わって並ぶ人が変われば、ひとりでに使われなくなる。
     リーグの中に持つ(選手の画面にもそのまま届く。サーバーの直しがいらない) */
  const lotKey = (t) =>
    t
      .map((r) => r.id)
      .sort()
      .join("¦");
  function lotOf(league, t) {
    const a = league.lot && league.lot[lotKey(t)],
      ids = t.map((r) => r.id);
    if (!Array.isArray(a)) return [];
    const p = a.filter((id, i) => ids.includes(id) && a.indexOf(id) === i);
    // 残りが1人なら、その人がいちばん下
    return p.length === ids.length - 1 ? p.concat(ids.filter((id) => !p.includes(id))) : p;
  }
  /* 抽選で決まった人を、上の順位から1人ずつ入れる。id なしで入れ直し */
  function setLot(league, key, id) {
    const lot = Object.assign({}, league.lot);
    if (!id) delete lot[key];
    else if (key.split("¦").includes(id)) lot[key] = (lot[key] || []).filter((x) => x !== id).concat(id);
    if (Object.keys(lot).length) league.lot = lot;
    else delete league.lot;
  }
  function standings(e, league) {
    const em = entryMap(e);
    const ids = league.ids.filter((id) => em[id]);
    const rows = ids.map((id, order) => ({ id, p: em[id], order, played: 0, w: 0, l: 0, gw: 0, gl: 0, pf: 0, pa: 0, tf: 0, ta: 0 }));
    const team = isTeam(e);
    const byId = {};
    rows.forEach((r) => (byId[r.id] = r));
    const out = new Set();
    if (e.woRule === "delete")
      for (let i = 0; i < ids.length; i++)
        for (let j = i + 1; j < ids.length; j++) {
          const w = woOf(e, ids[i], ids[j]);
          if (w === ids[i] || w === ids[j]) out.add(w);
        }
    let finished = 0;
    for (let i = 0; i < ids.length; i++)
      for (let j = i + 1; j < ids.length; j++) {
        const o = outcome(e, ids[i], ids[j]);
        if (!o.winner) continue;
        finished++;
        if (out.has(ids[i]) || out.has(ids[j])) continue;
        const A = byId[ids[i]],
          B = byId[ids[j]];
        A.played++;
        B.played++;
        A.gw += o.ga;
        A.gl += o.gb;
        B.gw += o.gb;
        B.gl += o.ga;
        A.pf += o.pa;
        A.pa += o.pb;
        B.pf += o.pb;
        B.pa += o.pa;
        // 団体戦: gw/gl は取ったマッチ、pf/pa は取ったゲーム。点数(tf/ta)は中の試合の点数を足す(BWF 16.3 の最後の比べ方)
        if (team) {
          const [x, y] = tiePoints(e, A.id, B.id, o);
          A.tf += x;
          A.ta += y;
          B.tf += y;
          B.ta += x;
        }
        if (o.winner === A.id) {
          A.w++;
          B.l++;
        } else {
          B.w++;
          A.l++;
        }
      }
    const tiers = rankTiers(
      e,
      rows.filter((r) => !out.has(r.id))
    );
    const sorted = [],
      draws = [];
    tiers.forEach((t) => {
      const rank = sorted.length + 1;
      t.sort((x, y) => x.order - y.order);
      const tie = t.length > 1 && t[0].played > 0,
        picks = tie ? lotOf(league, t) : [],
        done = tie && picks.length === t.length;
      if (tie) draws.push({ key: lotKey(t), rank, ids: t.map((r) => r.id), picks, done });
      if (done) t.sort((x, y) => picks.indexOf(x.id) - picks.indexOf(y.id));
      t.forEach((r, i) => {
        r.rank = done ? rank + i : rank;
        r.lots = t.length > 1 && r.played > 0 && !done;
        sorted.push(r);
      });
    });
    rows
      .filter((r) => out.has(r.id))
      .forEach((r) => {
        r.rank = "棄権";
        r.out = true;
        r.lots = false;
        sorted.push(r);
      });
    return {
      rows,
      sorted,
      finished,
      total: matchCount(ids.length),
      lots: draws.some((d) => !d.done),
      draws,
    };
  }
  /* 順位表の「差」の列(団体戦は マッチ・ゲーム・点、個人戦は ゲーム・点) */
  const diffHeads = (e) => (isTeam(e) ? ["得失マッチ", "得失ゲーム", "得失点"] : ["得失ゲーム", "得失点"]);
  const diffVals = (e, r) => (isTeam(e) ? [r.gw - r.gl, r.pf - r.pa, r.tf - r.ta] : [r.gw - r.gl, r.pf - r.pa]);
  /* 同じ順位になったときの決め方の文(順位表の下に出す) */
  const tieRuleText = (e) =>
    isTeam(e) ? "勝った対戦の数 → 2チームなら直接対戦 → 得失マッチの差 → 得失ゲームの差 → 得失点の差" : "勝ったマッチの数 → 2人なら直接対戦 → 得失ゲームの差 → 得失点の差";
  function rankTiers(e, rows) {
    const split = (arr, key) => {
      const m = new Map();
      arr.forEach((r) => {
        const k = key(r);
        if (!m.has(k)) m.set(k, []);
        m.get(k).push(r);
      });
      return [...m.entries()].sort((a, b) => b[0] - a[0]).map((x) => x[1]);
    };
    const h2h = ([a, b]) => {
      const w = outcome(e, a.id, b.id).winner;
      return w === a.id ? [[a], [b]] : w === b.id ? [[b], [a]] : null;
    };
    /* 順位の決め方(BWF 一般競技規程 16.2。日本バドミントン協会の大会運営規程にはリーグの順位の条文がなく、要項で決める):
       勝ったマッチの数 → (2人が並んだら)直接対戦の勝ち → 得失ゲーム「差」 → 得失点「差」(途中で2人に絞れたらそのつど直接対戦) → それでも同じなら抽選
       (12/19 まで「率」で比べていたのを、規程どおり「差」に直した。表に出している数字も差) */
    // 団体戦(BWF 16.3): 勝った対戦の数 → 直接対戦 → 得失マッチ差 → 得失ゲーム差 → 得失点差
    const keys = isTeam(e) ? [(r) => r.gw - r.gl, (r) => r.pf - r.pa, (r) => r.tf - r.ta] : [(r) => r.gw - r.gl, (r) => r.pf - r.pa];
    /* 勝ち数が同じ人の行に、何で順位が決まったか(why)を残す(順位一覧に出す。12/30 コーチ目線の点検) */
    const WHY = isTeam(e) ? ["得失マッチの差", "得失ゲームの差", "得失点の差"] : ["得失ゲームの差", "得失点の差"];
    const resolve = (grp, level) => {
      if (grp.length === 1) return [grp];
      if (grp.length === 2) {
        const h = h2h(grp);
        if (h) {
          grp.forEach((r) => (r.why = "直接対戦"));
          return h;
        }
      }
      if (level >= keys.length) {
        grp.forEach((r) => (r.why = "抽選"));
        return [grp];
      }
      const parts = split(grp, keys[level]);
      if (parts.length > 1) grp.forEach((r) => (r.why = WHY[level]));
      return parts.flatMap((p) => resolve(p, level + 1));
    };
    return split(rows, (r) => r.w).flatMap((g) => resolve(g, 0));
  }

  /* ---------- トーナメント ---------- */
  function seedPositions(N) {
    const pos = new Array(N);
    const place = (lo, size, s, atTop, topLevel) => {
      if (size === 1) {
        pos[lo] = s;
        return;
      }
      const half = size / 2;
      const partner = (N / size) * 2 + 1 - s;
      if (topLevel) {
        place(lo, half, s, true, false);
        place(lo + half, half, partner, true, false);
      } else if (atTop) {
        place(lo, half, s, true, false);
        place(lo + half, half, partner, false, false);
      } else {
        place(lo, half, partner, true, false);
        place(lo + half, half, s, false, false);
      }
    };
    if (N === 1) return [1];
    place(0, N, 1, true, true);
    return pos;
  }
  function roundName(K, r) {
    const d = K - r;
    return d === 0 ? "決勝" : d === 1 ? "準決勝" : d === 2 ? "準々決勝" : `${r}回戦`;
  }
  function bracketEntries(e, seed) {
    const list = shuffle(entries(e), rng(seed == null ? Date.now() : seed))
      .sort((a, b) => b.level - a.level)
      .map((p) => ({ id: p.id, tier: p.level }));
    const ranked = new Array(list.length).fill(null);
    const locked = new Set();
    list
      .filter((x) => e.seeds[x.id] && e.seeds[x.id] <= list.length)
      .sort((a, b) => e.seeds[a.id] - e.seeds[b.id])
      .forEach((x) => {
        ranked[e.seeds[x.id] - 1] = x;
        locked.add(x.id);
      });
    const rest = list.filter((x) => !locked.has(x.id));
    for (let i = 0; i < ranked.length; i++) if (!ranked[i]) ranked[i] = rest.shift();
    /* シードを1人も決めていないとき(12/30 コーチ目線の点検): ランクがほかより高い人(組)を、シードの位置に置いて動かさない。
       前は全員を「同じ学校をばらけさせる」で動かしていたので、ランク5の2組が初戦で当たることがあった(200回中35回)。
       数は表の大きさの4分の1まで(16の表なら第4シードまで)。そのすぐ下と同じランクの人は抽選のまま(動かす) */
    const auto = [];
    if (!locked.size && e.autoSeed !== false && rankSeeds(e) && ranked.length >= 4) {
      let N = 2;
      while (N < ranked.length) N *= 2;
      const k = Math.min(N / 4, ranked.length - 1);
      for (let i = 0; i < k; i++)
        if (ranked[i].tier > ranked[k].tier) {
          locked.add(ranked[i].id);
          auto.push(ranked[i].id);
        }
    }
    return { list: ranked, tol: e.tolerance, locked, auto };
  }
  /* 日本バドミントン協会の大会運営規程(シードの位置)どおりに、枠ごとの「順位」を決める。
     第1シード=一番上、第2シード=一番下。3・4 は上半分の一番下と下半分の一番上(どちらに入るかは抽選)。
     5〜8 は4つに分けたそれぞれの、まだシードのない端(抽選)、9〜16 は8つに分けた端(抽選)…と続ける。
     最後の段は「1回戦の相手の枠」。不戦勝(人数が足りない枠)は、上のシードの相手から順に入る */
  /* 抽選の順番を、上の山・下の山へ交互に(さらにその中も交互に)。
     5・6シードが同じ山に入ると、不戦勝(弱い順位の相手)が片方の山にかたよるので、それを防ぐ */
  function spreadDraw(items, lo, size, rand) {
    if (items.length <= 1 || size < 2) return items;
    const half = size / 2,
      top = spreadDraw(items.filter((x) => x.at < lo + half), lo, half, rand),
      bot = spreadDraw(items.filter((x) => x.at >= lo + half), lo + half, half, rand);
    const [a, b] = rand() < 0.5 ? [top, bot] : [bot, top],
      out = [];
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      if (i < a.length) out.push(a[i]);
      if (i < b.length) out.push(b[i]);
    }
    return out;
  }
  function drawRanks(N, rand) {
    const rankAt = new Array(N).fill(0);
    if (N === 1) return [1];
    rankAt[0] = 1;
    rankAt[N - 1] = 2;
    let next = 3;
    for (let size = N / 2; size >= 2; size /= 2) {
      const news = [];
      for (let lo = 0; lo < N; lo += size) {
        const hi = lo + size - 1;
        if (rankAt[lo] && !rankAt[hi]) news.push({ at: hi, by: rankAt[lo] });
        else if (rankAt[hi] && !rankAt[lo]) news.push({ at: lo, by: rankAt[hi] });
      }
      // いちばん下の段(1回戦の相手)は、弱い順位から強いシードの相手に(第1シードの相手が最後の順位=不戦勝になりやすい)。それ以外は抽選
      if (size === 2) news.sort((a, b) => b.by - a.by);
      else news.splice(0, news.length, ...spreadDraw(shuffle(news, rand), 0, N, rand));
      news.forEach((x) => (rankAt[x.at] = next++));
    }
    return rankAt;
  }
  function buildBracket(e, seed) {
    const { list, tol, locked, auto } = bracketEntries(e, seed);
    if (list.length < 2) return false;
    let N = 2;
    while (N < list.length) N *= 2;
    const rand = rng(((seed == null ? Date.now() : seed) ^ 0x5eed) >>> 0);
    const slots = drawRanks(N, rand).map((s) => (s <= list.length ? list[s - 1].id : null));
    if (DRAW_KEYS.some((k) => k !== "rank" && drawOn(e, k))) {
      const tier = {};
      list.forEach((x) => (tier[x.id] = x.tier));
      spreadBracket(e, slots, tier, tol, locked);
    }
    const seeds = {};
    locked.forEach((id) => {
      if (e.seeds[id]) seeds[id] = e.seeds[id];
    });
    e.bracket = { slots, results: {}, seeds };
    if (auto && auto.length) e.bracket.autoSeeds = auto.length;
    return true;
  }
  /* シングルスで、ダブルスでペアを組む相手(同じ大会のダブルスの種目から。名前と学校で同じ人を探す)。
     e.partnerOf = {シングルスの選手id: 相手のid} を外から渡す(大会の中のほかの種目は core からは見えないため) */
  function spreadBracket(e, slots, tier, tol, locked) {
    const em = entryMap(e);
    const N = slots.length,
      K = Math.log2(N);
    const P = (i) => (slots[i] && em[slots[i]]) || null;
    const school = (i) => (P(i) ? P(i).school || "" : "");
    const pmap = playerMap(e);
    const area = (i) => {
      const p = P(i);
      if (!p) return ["", ""];
      const q = (p.ids || []).map((x) => pmap[x]).filter(Boolean);
      // ダブルスは2人の県・ブロック(同じでなければ1人目)
      return [prefKey(q[0] || {}), blockKey(q[0] || {})];
    };
    const partner = e.partnerOf || {};
    /* 前の年の同じ大会の1回戦で当たった組(大会を複製したときに写す)。第30条: もう一度1回戦で当てない */
    const pkeyOf = (i) => {
      const p = P(i);
      if (!p) return "";
      return (p.ids || [])
        .map((x) => pmap[x])
        .filter(Boolean)
        .map((q) => `${(q.name || "").replace(/\s+/g, "")}|${(q.school || "").replace(/\s+/g, "")}`)
        .sort()
        .join("+");
    };
    const prev = new Set((Array.isArray(e.prevR1) ? e.prevR1 : []).map((x) => [x[0], x[1]].sort().join("~")));
    const meet = (i, j) => {
      let r = 1;
      while (i >> r !== j >> r) r++;
      return r;
    };
    /* 組み方の優先順位(先生が決める。e.drawPri): 上のものほどずっと重く見る
       pair = ダブルスのペアを反対の山に / school = 同じ学校 / block = 同じ地区 / pref = 同じ県 / rank = ランクの順(強い人を早く当てない) */
    /* 「ランク」が「同じ学校」より上のときは、ランクの高い人をシードの位置に固定することで守る。
       ほかの人を動かすときまでランクを重く見ると、同じ学校どうしの1回戦が400回中4回→35回に増えたので、動かすときのランクはいちばん軽く見る */
    const on = drawPriOf(e).filter((k) => drawOn(e, k)),
      pri = rankSeeds(e) ? on.filter((k) => k !== "rank").concat(on.includes("rank") ? ["rank"] : []) : on,
      W = { pair: 0, school: 0, block: 0, pref: 0, rank: 0 };
    const SCALE = [1e12, 1e9, 1e6, 1e3, 1];
    pri.forEach((k, i) => (W[k] = SCALE[i]));
    const tier0 = slots.map((id) => (id ? tier[id] : 0));
    /* 重さの決まり(早く当たるほど重い。1回戦で当たるのがいちばん重い)
       - 同じ学校・地区・県: 当たる回戦 r ごとに 4^(K-r)
       - ダブルスのペアの相手が同じ山: 4096 / ランクの位置からのずれ: 差×4096
       - リーグから作った決勝トーナメント(e.r1School): 1回戦で同じ学校は 1e17(1位と2位を反対の山に入れることより先に。しだ 12/24)
       - 同じ予選リーグの2人(e.lgOf = {id: [リーグの番号, 順位]})が1回戦でまた当たる: 1e16(同じ学校の次。反対の山より先。1/2)
       - 前の年の1回戦と同じ相手(prevR1): 1e18
       計算のしかた(2027-01-02): 決まりと、入れ替えを試す順番は前のまま。前は1回試すたびに表の全員を見直していたので、
       512人で2分半かかった。今は「この学校の人がこの枠に入ったら、どれだけ重いか」を表(D)に持ち、試すときは表を引くだけにした。
       前と同じ並びになることは tests/drawspeed.cjs で確かめる */
    const who = slots.filter(Boolean),
      idx = {};
    who.forEach((id, n) => (idx[id] = n));
    const at = slots.map((id) => (id ? idx[id] : -1)), // 枠 → 人の番号
      pos = new Int32Array(who.length); // 人の番号 → 枠
    at.forEach((n, i) => n >= 0 && (pos[n] = i));
    /* 人ごとの学校・地区・県を番号に。1人しかいない所は、だれとも重ならないので -1 */
    const number = (vals) => {
      const c = {},
        no = {};
      let g = 0;
      vals.forEach((v) => v && (c[v] = (c[v] || 0) + 1));
      const of = vals.map((v) => (v && c[v] > 1 ? (no[v] == null ? (no[v] = g++) : no[v]) : -1));
      return { of, n: g };
    };
    const areas = at.map((n, i) => (n >= 0 ? area(i) : null)),
      byWho = (f) => who.map((_, n) => f(pos[n]));
    const sch = number(byWho(school)),
      same = [
        [W.school, sch],
        [W.block, number(byWho((i) => areas[i][1]))],
        [W.pref, number(byWho((i) => areas[i][0]))],
      ]
        .filter(([w, g]) => w && g.n)
        .map(([w, g]) => ({ w, of: g.of, n: g.n, D: null }));
    const mate = who.map((id) => (W.pair && partner[id] && idx[partner[id]] != null ? idx[partner[id]] : -1));
    const lv = who.map((id) => tier[id]);
    const pk = prev.size ? byWho(pkeyOf) : null;
    const lg = e.lgOf && typeof e.lgOf === "object" ? who.map((id) => (Array.isArray(e.lgOf[id]) ? e.lgOf[id][0] : -1)) : null,
      again = (a, b) => (lg && a >= 0 && b >= 0 && lg[a] >= 0 && lg[a] === lg[b] ? 1e16 : 0);
    const P4 = Array.from({ length: K + 1 }, (_, r) => Math.pow(4, K - r));
    const near = (x, y) => P4[32 - Math.clz32(x ^ y)]; // x と y の枠の人が当たるときの重さ(x ≠ y)
    const half = (x, y) => (x >> (K - 1) === y >> (K - 1) ? 1 : 0);
    const table = () =>
      same.forEach((g) => {
        g.D = Array.from({ length: g.n }, () => new Float64Array(N));
        for (let y = 0; y < N; y++) {
          const d = at[y] >= 0 && g.of[at[y]] >= 0 ? g.D[g.of[at[y]]] : null;
          if (d) for (let x = 0; x < N; x++) if (x !== y) d[x] += near(x, y);
        }
      });
    /* 枠 ps の人を ns(人の番号)に替えたときの、重さの増え方(マイナスなら良くなる)。替えるのは2人か3人 */
    const change = (ps, ns) => {
      const M = ps.length;
      let d = 0;
      for (const g of same) {
        let c = 0;
        for (let t = 0; t < M; t++) {
          const a = g.of[at[ps[t]]],
            b = g.of[ns[t]];
          if (a >= 0) c -= g.D[a][ps[t]];
          if (b >= 0) {
            c += g.D[b][ps[t]];
            for (let u = 0; u < M; u++) if (u !== t) c += ((g.of[ns[u]] === b ? 1 : 0) - (g.of[at[ps[u]]] === b ? 1 : 0)) * near(ps[t], ps[u]);
          }
        }
        d += c * g.w;
      }
      const now = (x) => {
        const u = ps.indexOf(x);
        return u < 0 ? at[x] : ns[u];
      };
      for (let t = 0; t < M; t++) {
        const x = ps[t],
          a = at[x],
          b = ns[t];
        if (W.pair) {
          if (mate[a] >= 0) d -= half(x, pos[mate[a]]) * 4096 * W.pair;
          if (mate[b] >= 0) {
            const u = ns.indexOf(mate[b]);
            d += half(x, u < 0 ? pos[mate[b]] : ps[u]) * 4096 * W.pair;
          }
        }
        if (W.rank) d += (Math.abs(lv[b] - tier0[x]) - Math.abs(lv[a] - tier0[x])) * 4096 * W.rank;
        if (e.r1School || pk || lg) {
          const m0 = at[x ^ 1],
            m1 = now(x ^ 1);
          if (e.r1School) d += ((m1 >= 0 && sch.of[b] >= 0 && sch.of[m1] === sch.of[b] ? 1 : 0) - (m0 >= 0 && sch.of[a] >= 0 && sch.of[m0] === sch.of[a] ? 1 : 0)) * 1e17;
          d += again(b, m1) - again(a, m0);
          if (pk) d += ((m1 >= 0 && prev.has([pk[b], pk[m1]].sort().join("~")) ? 1 : 0) - (m0 >= 0 && prev.has([pk[a], pk[m0]].sort().join("~")) ? 1 : 0)) * 1e18;
        }
      }
      return d;
    };
    /* 2人の入れ替え(change と同じ答え)。何十万回も試すので、早く分かるものから見る */
    const plain = !W.pair && !e.r1School && !pk && !lg;
    const change2 = (i, j) => {
      const a = at[i],
        b = at[j];
      if (!plain && (mate[a] >= 0 || mate[b] >= 0 || e.r1School || pk || lg)) return change([i, j], [b, a]);
      const w = near(i, j);
      let d = 0;
      for (const g of same) {
        const ga = g.of[a],
          gb = g.of[b];
        if (ga === gb) continue;
        let c = 0;
        if (ga >= 0) c += g.D[ga][j] - w - g.D[ga][i];
        if (gb >= 0) c += g.D[gb][i] - w - g.D[gb][j];
        d += c * g.w;
      }
      if (W.rank && lv[a] !== lv[b]) d += (Math.abs(lv[b] - tier0[i]) - Math.abs(lv[a] - tier0[i]) + Math.abs(lv[a] - tier0[j]) - Math.abs(lv[b] - tier0[j])) * 4096 * W.rank;
      return d;
    };
    const put = (ps, ns) => {
      for (const g of same)
        for (let t = 0; t < ps.length; t++) {
          const x = ps[t],
            a = g.of[at[x]],
            b = g.of[ns[t]];
          if (a === b) continue;
          const da = a >= 0 ? g.D[a] : null,
            db = b >= 0 ? g.D[b] : null;
          for (let y = 0; y < N; y++) {
            if (y === x) continue;
            const w = near(x, y);
            if (da) da[y] -= w;
            if (db) db[y] += w;
          }
        }
      ps.forEach((x, t) => {
        at[x] = ns[t];
        pos[ns[t]] = x;
        slots[x] = who[ns[t]];
      });
    };
    const fixed = who.map((id) => !!(locked && locked.has(id)));
    const movable = (i) => at[i] >= 0 && !fixed[at[i]];
    const tierOk = (a, b) => !(pri[0] === "rank" && Math.abs(lv[a] - lv[b]) > tol);
    const stuck = (i) => {
      const me = at[i];
      if (me < 0) return false;
      if (mate[me] >= 0 && half(i, pos[mate[me]])) return true;
      if (again(me, at[i ^ 1])) return true;
      // 1回戦で同じ学校に当たっている人も、回す候補に(リーグから作った決勝トーナメント)
      return !!(e.r1School && sch.of[me] >= 0 && at[i ^ 1] >= 0 && sch.of[at[i ^ 1]] === sch.of[me]);
    };
    const climb = () => {
      table();
      for (let iter = 0; iter < 30; iter++) {
        let improved = false;
        for (let i = 0; i < N; i++) {
          if (!movable(i)) continue;
          for (let j = i + 1; j < N; j++) {
            if (!movable(j) || !tierOk(at[i], at[j])) continue;
            if (change2(i, j) < 0) {
              put([i, j], [at[j], at[i]]);
              improved = true;
            }
          }
        }
        /* 2人の入れ替えでは良くならないときは、反対の山に入れたい相手(partnerOf)と同じ山にいる人(と、決勝トーナメントで1回戦が同じ学校の人)を、ほかの2人と回す。
           例: 同じリーグの1位と2位を反対の山に入れたいが、1人動かすと1回戦で同じ学校に当たってしまうとき。
           2人の入れ替えだけでは、ここで止まって山が分かれないことがあった(12/25) */
        if (!improved)
          for (let i = 0; i < N && !improved; i++) {
            if (!movable(i) || !stuck(i)) continue;
            for (let j = 0; j < N && !improved; j++) {
              if (j === i || !movable(j)) continue;
              for (let k = j + 1; k < N && !improved; k++) {
                if (k === i || !movable(k)) continue;
                const ps = [i, j, k],
                  [a, b, c] = ps.map((x) => at[x]);
                // 回し方は2通り: i←j←k←i と i←k←j←i
                for (const ns of [
                  [b, c, a],
                  [c, a, b],
                ]) {
                  if (!tierOk(a, ns[0]) || !tierOk(b, ns[1]) || !tierOk(c, ns[2])) continue;
                  if (change(ps, ns) < 0) {
                    put(ps, ns);
                    improved = true;
                    break;
                  }
                }
              }
            }
          }
        if (!improved) break;
      }
    };
    climb();
    /* それでも反対の山に分かれない人が残るとき(リーグから作った決勝トーナメントなど、16枠まで): 動かせる人を並べ直して何度か探し直し、
       いちばん良かった並びを使う。3人を回すだけでは届かない形(4人を回すと分かれる)もあったため(12/25) */
    const total = () => {
      let c = 0;
      at.forEach((n, x) => {
        if (n < 0) return;
        for (const g of same) if (g.of[n] >= 0) c += g.D[g.of[n]][x] * g.w;
        if (mate[n] >= 0) c += half(x, pos[mate[n]]) * 4096 * W.pair;
        c += Math.abs(lv[n] - tier0[x]) * 4096 * W.rank;
        const m = at[x ^ 1];
        if (e.r1School && m >= 0 && sch.of[n] >= 0 && sch.of[m] === sch.of[n]) c += 1e17;
        c += again(n, m);
        if (pk && m >= 0 && prev.has([pk[n], pk[m]].sort().join("~"))) c += 1e18;
      });
      return c;
    };
    const left = () => slots.some((_, i) => movable(i) && stuck(i));
    if (Object.keys(partner).length && N <= 16 && pri[0] !== "rank" && left()) {
      const free = slots.map((_, i) => i).filter(movable);
      let best = slots.slice(),
        bestCost = total();
      for (let t = 0; t < 40 && left(); t++) {
        const ids = shuffle(
          free.map((i) => at[i]),
          Math.random
        );
        free.forEach((i, k) => {
          at[i] = ids[k];
          pos[ids[k]] = i;
          slots[i] = who[ids[k]];
        });
        climb();
        const c = total();
        if (c < bestCost) {
          bestCost = c;
          best = slots.slice();
        }
      }
      best.forEach((id, i) => (slots[i] = id));
    }
  }
  /* 並びの初め(先生が並べかえていない大会): ランクの高い人をシードに → 同じ学校 → 地区 → 県(12/30 しだ: 練習試合と同じ形で選べるように) */
  const DRAW_KEYS = ["pair", "rank", "school", "block", "pref"];
  const DRAW_LABEL = { pair: "ダブルスのペアを反対の山に", school: "同じ学校を早く当てない", block: "同じ地区を早く当てない", pref: "同じ県を早く当てない", rank: "ランクの高い人をシードにする" };
  function drawPriOf(e) {
    const a = Array.isArray(e.drawPri) ? e.drawPri.filter((k) => DRAW_KEYS.includes(k)) : [];
    DRAW_KEYS.forEach((k) => a.includes(k) || a.push(k));
    return a;
  }
  /* 使わない項目(練習試合の優先順位と同じく、チェックで使う/使わない)。e.drawOff がまだない大会は、
     前の「同じ学校・地区・県をばらけさせる」のチェック(e.spreadSchools)から決める */
  function drawOffOf(e) {
    if (Array.isArray(e.drawOff)) return e.drawOff.filter((k) => DRAW_KEYS.includes(k));
    return e.spreadSchools === false ? ["pair", "school", "block", "pref"] : [];
  }
  const drawOn = (e, k) => !drawOffOf(e).includes(k);
  /* ランクの高い人(組)をシードの位置に置いて動かさないか: 「ランク」を使っていて、「同じ学校」より上(か、同じ学校を使っていない)とき */
  function rankSeeds(e) {
    if (!drawOn(e, "rank")) return false;
    const p = drawPriOf(e);
    return !drawOn(e, "school") || p.indexOf("rank") < p.indexOf("school");
  }

  function bracketState(e) {
    const B = e.bracket;
    if (!B) return null;
    const em = entryMap(e);
    const N = B.slots.length,
      K = Math.log2(N);
    const slots = B.slots.map((id) => (id && em[id] ? id : null));
    const decide = (n) => {
      if (n.a && n.a !== "?" && n.b && n.b !== "?") {
        const res = B.results[n.mid];
        const same = res && res.a === n.a && res.b === n.b;
        n.g = same ? res.g || [] : []; // 1ゲームずつの点数(a から見た向き)。表に 15-11 のように出すため
        n.o = outcomeOf(e, n.g, n.a, n.b, same ? res.wo : null, same ? res.win : null, same ? res.cut : null);
        n.out = n.o.winner || "?";
      } else n.out = "?";
    };
    const rounds = [];
    // 決勝の枠: まだ決まっていない所は「Aリーグ1位」の札(wait)を持った「?」
    const wait = slots.map((id, i) => (id ? "" : waitLabel(B, i)));
    let prev = slots.map((id, i) => (wait[i] ? { out: "?", cnt: 1, wait: wait[i] } : { out: id, cnt: id ? 1 : 0 }));
    for (let r = 1; r <= K; r++) {
      const cur = [];
      for (let i = 0; i < prev.length / 2; i++) {
        const L = prev[2 * i],
          R = prev[2 * i + 1];
        const n = {
          r,
          i,
          mid: `r${r}-${i}`,
          a: L.out,
          b: R.out,
          L,
          R,
          cnt: L.cnt + R.cnt,
          real: L.cnt > 0 && R.cnt > 0,
        };
        if (!n.real) {
          n.out = L.cnt ? L.out : R.cnt ? R.out : null;
          n.wait = (L.cnt ? L : R).wait;
        }
        else decide(n);
        cur.push(n);
      }
      rounds.push(cur);
      prev = cur;
    }
    let third = null;
    if (e.tThird && K >= 2) {
      const [s1, s2] = rounds[K - 2];
      const loser = (s) => (s.o && s.o.winner ? (s.o.winner === s.a ? s.b : s.a) : "?");
      if (s1.real && s2.real) {
        third = { r: K, mid: "third", a: loser(s1), b: loser(s2), L: s1, R: s2, real: true, isThird: true };
        decide(third);
      }
    }
    /* 5〜8位決定戦(えらんだときだけ): 準々決勝で負けた4人で2試合 → 勝った2人で5位決定戦、負けた2人で7位決定戦 */
    const extra = [];
    if (e.tFifth && K >= 3) {
      const qf = rounds[K - 3];
      if (qf.length === 4 && qf.every((n) => n.real)) {
        const lose = (s) => (s.o && s.o.winner ? (s.o.winner === s.a ? s.b : s.a) : "?");
        const win = (s) => (s.o && s.o.winner ? s.o.winner : "?");
        const mk = (mid, a, b, L, R, src, label) => {
          const n = { r: K, mid, a, b, L, R, real: true, isExtra: true, src, label };
          decide(n);
          extra.push(n);
          return n;
        };
        const x1 = mk("p58a", lose(qf[0]), lose(qf[1]), qf[0], qf[1], "loser", "5〜8位決定戦");
        const x2 = mk("p58b", lose(qf[2]), lose(qf[3]), qf[2], qf[3], "loser", "5〜8位決定戦");
        mk("p7", lose(x1), lose(x2), x1, x2, "loser", "7位決定戦");
        mk("p5", win(x1), win(x2), x1, x2, "winner", "5位決定戦");
      }
    }
    let num = 1;
    for (let r = 0; r < K - 1; r++)
      rounds[r].forEach((n) => {
        if (n.real) n.num = num++;
      });
    extra.forEach((n) => (n.num = num++));
    if (third) third.num = num++;
    const final = rounds[K - 1][0];
    if (final.real) final.num = num++;
    rounds.forEach((nodes) => nodes.forEach((n) => (n.label = roundName(K, n.r))));
    if (third) third.label = "3位決定戦";
    const champion = final.real ? (final.o && final.o.winner) || null : final.out || null;
    // 5〜8位(決まった人だけ)
    const pl = (mid) => extra.find((n) => n.mid === mid);
    const place = {};
    [["p5", 5], ["p7", 7]].forEach(([mid, at]) => {
      const n = pl(mid);
      if (n && n.o && n.o.winner) {
        place[at] = n.o.winner;
        place[at + 1] = n.o.winner === n.a ? n.b : n.a;
      }
    });
    return { N, K, slots, wait, rounds, third, extra, place, final, champion };
  }
  /* ---------- 決勝の枠(1/2) ----------
     予選リーグが終わる前に作る決勝・下位トーナメント。だれが入るかの代わりに「どのリーグの何位か」を表の枠に持つ。
     e.bracket.seeds["~"] = { at: [[リーグの番号, 順位] か null …枠の順], got: [入れた id か null …], lot: 抽選のまま入れてよいリーグの番号 }
     リーグが終わるごとに fillFrame が本当の人(組・チーム)を入れる。
     置き場所が seeds の中なのは、選手用コードの画面に届く表が slots・results・seeds だけだから(share_get を変えずに枠も見せる)。"~" という id の人はいない */
  const frameOf = (B) => (B && B.seeds && B.seeds["~"]) || null;
  const frameLabel = (at) => `${letter(at[0])}リーグ${at[1]}位`;
  function waitLabel(B, i) {
    const f = frameOf(B);
    return f && f.at && f.at[i] && !(f.got && f.got[i]) ? frameLabel(f.at[i]) : "";
  }
  /* 表に描く名前: まだ決まっていない枠も、名前の代わりに札を持った1人として返す(表を描く所だけで使う) */
  function faces(e, st) {
    const em = entryMap(e);
    if (!st.wait || !st.wait.some(Boolean)) return { em, slots: st.slots };
    const m = Object.assign({}, em);
    return { em: m, slots: st.slots.map((id, i) => (st.wait[i] ? ((m["?" + i] = { id: "?" + i, name: st.wait[i], school: "", level: 0, ids: [], wait: true }), "?" + i) : id)) };
  }
  /* 枠のうち、まだ名前が入っていない数と、全部の数(ふつうの表は 0) */
  function frameLeft(e) {
    const f = frameOf(e.bracket);
    return f ? { left: f.at.filter((_, i) => waitLabel(e.bracket, i)).length, all: f.at.filter(Boolean).length } : { left: 0, all: 0 };
  }
  /* 枠を作る。counts = リーグごとの枠の数、from = 何位から(決勝は1、下位は「上位の次」)。
     並べ方はふつうの表と同じ計算。リーグを「学校」の代わりにして、同じリーグの人を早く当てない。Aリーグのいちばん上が第1シード */
  function buildFrame(e, counts, from, seed) {
    const tmp = blankEvent({ id: "frame", mode: "tournament", type: "singles" }),
      at = {};
    counts.forEach((n, li) => {
      for (let k = 0; k < n; k++) {
        const id = `f${li}_${k}`;
        at[id] = [li, from + k];
        tmp.players.push({ id, name: id, kana: "", school: "L" + li, level: 3, pref: "", block: "", grade: 0 });
      }
      if (n && li < 16) tmp.seeds[`f${li}_0`] = li + 1;
      if (n > 1) Object.assign((tmp.partnerOf = tmp.partnerOf || {}), { [`f${li}_0`]: `f${li}_1`, [`f${li}_1`]: `f${li}_0` });
    });
    if (!buildBracket(tmp, seed)) return false;
    const s = tmp.bracket.slots;
    e.bracket = { slots: s.map(() => null), results: {}, seeds: { "~": { at: s.map((id) => (id ? at[id] : null)), got: s.map(() => null), from, lot: [] } } };
    return true;
  }
  /* その枠の人が、もう試合を始めているか */
  function slotPlayed(e, st, id) {
    return bracketMatches(st).some((n) => (n.a === id || n.b === id) && ((n.o && (n.o.winner || n.o.started)) || (e.lv && e.lv["b:" + n.mid] === true)));
  }
  /* 終わったリーグの人を枠に入れる(リーグの点数を直して順位が変わったときは入れ直す)。
     手で入れ替えた枠・もう試合を始めた人がいるリーグには触らない。
     返すもの: { changed, lots: 抽選がいるリーグの番号, held: 順位が変わったのに試合が始まっていて直せないリーグの番号 }。dry のときは数えるだけ */
  function fillFrame(e, src, dry) {
    const B = e.bracket,
      f = frameOf(B),
      out = { changed: false, lots: [], held: [] };
    if (!f || !src || !src.leagues) return out;
    const st = bracketState(e),
      srcEm = entryMap(src);
    src.leagues.forEach((l, li) => {
      const mine = f.at.map((a, i) => (a && a[0] === li && (B.slots[i] || "-") === (f.got[i] || "-") ? i : -1)).filter((i) => i >= 0);
      if (!mine.length) return;
      const s = standings(src, l),
        done = s.total > 0 && s.finished >= s.total,
        rows = s.sorted.filter((r) => !r.out),
        tie = (i) => rows[i] && rows[i + 1] && rows[i].rank === rows[i + 1].rank && rows[i].lots;
      let lot = false;
      const want = mine.map((i) => {
        const k = f.at[i][1] - 1;
        if (!done) return null;
        if (!f.lot.includes(li) && (tie(k) || tie(k - 1))) return (lot = true), null;
        return rows[k] ? rows[k].id : "-"; // 棄権が多くてその順位の人がいないときは、不戦勝の枠にする
      });
      if (lot) out.lots.push(li);
      const diff = mine.map((i, j) => j).filter((j) => (f.got[mine[j]] || null) !== want[j]);
      if (!diff.length) return;
      if (diff.some((j) => B.slots[mine[j]] && slotPlayed(e, st, B.slots[mine[j]]))) return void out.held.push(li);
      out.changed = true;
      if (dry) return;
      const old = diff.map((j) => B.slots[mine[j]]).filter(Boolean);
      old.forEach((id) => {
        delete e.seeds[id];
        delete B.seeds[id];
        if (e.lgOf) delete e.lgOf[id];
      });
      diff.forEach((j) => {
        const i = mine[j],
          id = want[j];
        f.got[i] = id;
        B.slots[i] = id === "-" ? null : id;
        if (!id || id === "-") return;
        takeEntry(e, src, srcEm, id);
        (e.lgOf = e.lgOf || {})[id] = [li, f.at[i][1] - f.from]; // 全部入ったあとで「表を作り直す」とき、同じリーグの人を1回戦で当てない(makeFromLeague と同じ形)
        if (f.at[i][1] === f.from && li < 16) e.seeds[id] = B.seeds[id] = li + 1;
      });
      const stay = new Set(B.slots.filter(Boolean));
      old.filter((id) => !stay.has(id)).forEach((id) => dropEntry(e, srcEm[id], id));
    });
    return out;
  }
  function takeEntry(e, src, srcEm, id) {
    const x = srcEm[id];
    if (!x) return;
    const pm = playerMap(src);
    (x.ids || []).forEach((p) => pm[p] && !e.players.some((q) => q.id === p) && e.players.push(clone(pm[p])));
    if (isDbl(e) && !e.pairs.some((q) => q.id === id)) e.pairs.push(clone(src.pairs.find((q) => q.id === id)));
    if (isTeam(e)) e.teamLv = Object.assign({}, src.teamLv || {}, e.teamLv || {});
  }
  function dropEntry(e, x, id) {
    if (isDbl(e)) e.pairs = e.pairs.filter((q) => q.id !== id);
    const ids = new Set((x && x.ids) || [id]);
    e.players = e.players.filter((p) => !ids.has(p.id));
  }
  function bracketMatches(st) {
    const list = [];
    st.rounds.forEach((nodes) =>
      nodes.forEach((n) => {
        if (n.real) list.push(n);
      })
    );
    if (st.third) list.push(st.third);
    (st.extra || []).forEach((n) => list.push(n));
    return list.sort((x, y) => x.num - y.num);
  }
  function findNode(st, mid) {
    if (mid === "third") return st.third;
    if (/^p(58a|58b|5|7)$/.test(mid)) return (st.extra || []).find((n) => n.mid === mid) || null;
    for (const nodes of st.rounds) for (const n of nodes) if (n.mid === mid) return n;
    return null;
  }
  function bResult(e, n) {
    const R = e.bracket.results;
    let r = R[n.mid];
    if (!r || r.a !== n.a || r.b !== n.b) r = R[n.mid] = { a: n.a, b: n.b, g: [] };
    return r;
  }
  function setBScore(e, n, gi, side, val) {
    const r = bResult(e, n);
    while (r.g.length <= gi) r.g.push([null, null]);
    r.g[gi][side] = val;
    delete r.win;
    cleanResult(e.bracket.results, n.mid);
  }
  function setBWo(e, n, who) {
    const r = bResult(e, n);
    if (who) {
      r.wo = who;
      delete r.win;
      delete r.cut;
    } else delete r.wo;
    cleanResult(e.bracket.results, n.mid);
  }
  /* 打ち切り(トーナメント): setCut と同じ。who = 勝った側の id */
  function setBCut(e, n, who) {
    const r = bResult(e, n);
    if (who === n.a || who === n.b) {
      r.cut = who;
      delete r.wo;
      delete r.win;
    } else delete r.cut;
    cleanResult(e.bracket.results, n.mid);
  }
  function setBWin(e, n, who) {
    const r = bResult(e, n);
    if (who) {
      r.win = who;
      r.g = [];
      delete r.wo;
      delete r.cut;
    } else delete r.win;
    cleanResult(e.bracket.results, n.mid);
  }
  /* 出場単位(選手・ペア・チーム)がいなくなる前に、いまの表(トーナメント・リーグ)を見る。gone = いなくなる id(1/2)
     ids: 表に入っている分 / any: その表に結果(か試合中)が1つでもある / own: その分に結果(か試合中)がある。棄権だけのものは own に数えない */
  function drawUse(e, gone) {
    const br = e.mode === "tournament" && e.bracket,
      placed = new Set(br ? e.bracket.slots.filter(Boolean) : e.leagues.flatMap((l) => l.ids)),
      ids = gone.filter((id) => placed.has(id)),
      g = new Set(ids);
    const has = (r) => !!r && (!isEmptyGames(r.g) || !!r.win || !!r.cut),
      live = (k) => !!(e.lv && e.lv[k] === true);
    let any = false,
      own = false;
    const add = (a, b, full, on) => {
      if (on) any = true;
      if (full && (g.has(a) || g.has(b))) own = true;
    };
    if (br) {
      Object.values(e.bracket.results || {}).forEach((r) => r && add(r.a, r.b, has(r), has(r) || !!r.wo));
      bracketMatches(bracketState(e)).forEach((n) => add(n.a, n.b, live("b:" + n.mid), live("b:" + n.mid)));
    } else if (ids.length)
      e.leagues.forEach((l) =>
        l.ids.forEach((a, i) =>
          l.ids.slice(i + 1).forEach((b) => {
            const k = keyOf(a, b),
              r = e.results[k],
              on = live("l:" + k);
            add(a, b, has(r) || on, has(r) || on || !!(r && r.wo));
          })
        )
      );
    // 団体戦: 対戦の勝ちが決まる前でも、中の試合に点数が入っていれば結果
    if (isTeam(e))
      Object.entries(e.tie || {}).forEach(([k, t]) => {
        const [a, b] = k.split("__"),
          on = placed.has(a) && placed.has(b) && ((t && t.subs) || []).some((s) => s && (!isEmptyGames(s.g || []) || s.wo || s.cut));
        add(a, b, on, on);
      });
    return { ids, any, own };
  }
  /* いなくなった出場単位を表から外す。表はそのまま残し、トーナメントのその枠は空き(相手は不戦勝)にする */
  function dropFromDraw(e, gone) {
    const g = new Set(gone);
    if (!g.size) return;
    e.leagues.forEach((l) => (l.ids = l.ids.filter((x) => !g.has(x))));
    if (!e.bracket) return;
    e.bracket.slots = e.bracket.slots.map((x) => (g.has(x) ? null : x));
    if (e.bracket.slots.filter((x, i) => x || waitLabel(e.bracket, i)).length < 2) e.bracket = null;
  }
  function swapSlots(e, i, j) {
    const s = e.bracket.slots;
    const f = frameOf(e.bracket);
    if (i === j || !(s[i] || waitLabel(e.bracket, i)) || !(s[j] || waitLabel(e.bracket, j))) return false;
    [s[i], s[j]] = [s[j], s[i]];
    if (f) [f.at, f.got].forEach((a) => ([a[i], a[j]] = [a[j], a[i]])); // 決勝の枠は、どのリーグの何位かもいっしょに動かす
    return true;
  }

  /* ---------- 練習試合 ---------- */
  /* 試合の側 = 選手idの配列。まとめて「かたまり(unit)」として扱うための道具 */
  const sideIds = (side) => (Array.isArray(side) ? side.filter(Boolean) : side ? [side] : []);
  function sideLevel(e, side) {
    const ids = sideIds(side),
      pm = playerMap(e);
    if (ids.length === 2) {
      const v = pairRank(e, ids[0], ids[1]);
      if (v != null) return v;
    } // ペアのランク。ペアにしたことがない2人(その回転だけの組)だけ、2人の平均
    return ids.length ? ids.reduce((s, id) => s + (pm[id] ? pm[id].level : 3), 0) / ids.length : 0;
  }
  /* 練習試合の1ゲームが終わっているか。設定の点数に届いて2点差、または上限の点(21点なら30) */
  function gameOver(e, x, y) {
    if (x == null || y == null || x === y) return false;
    const hi = Math.max(x, y);
    return hi >= scoreCap(e) || (hi >= e.points && hi - Math.min(x, y) >= 2);
  }
  /* 練習試合の勝敗。途中の点数は勝ちに数えない(試合中)。途中で打ち切った試合は「左が勝ち/右が勝ち」で決める */
  function pOutcome(e, m) {
    const raw = (m.g || []).slice(0, e.games),
      empty = isEmptyGames(raw);
    const o = outcomeOf(
      e,
      raw.map((g) => (gameOver(e, g[0], g[1]) ? g : [null, null])),
      "a",
      "b",
      null,
      empty ? m.win : null
    );
    if (!empty) o.started = true;
    if (!o.winner && m.win && !isEmptyGames(m.g)) {
      const need = e.games === 1 ? 1 : 2;
      return Object.assign(o, {
        winner: m.win,
        ga: m.win === "a" ? need : Math.min(o.ga, need - 1),
        gb: m.win === "b" ? need : Math.min(o.gb, need - 1),
        started: true,
      });
    }
    return o;
  }
  /* 練習試合で、ほかの回転(同じ日)でまだ試合中の人。id → その回転の名前(「2回転目」)。
     試合中の決まりは画面と同じ:「試合開始」を押したか、点数が1つでも入っていて、勝敗がまだ(「試合中」を取り消したときは除く)。
     前の回転の試合が長引いて、次の回転の試合に出られない人を知らせるため(にこ先生の要望 12/25) */
  function pLiveElsewhere(e, ri) {
    const out = new Map(),
      rs = (e && e.practice && e.practice.rounds) || [],
      me = rs[ri];
    if (!me) return out;
    rs.forEach((r, i) => {
      if (i === ri || r.day !== me.day) return;
      (r.matches || []).forEach((m) => {
        const o = pOutcome(e, m);
        const live = !o.winner && (m.live === true || (m.live !== false && (m.g || []).some((x) => x && (x[0] != null || x[1] != null))));
        if (!live) return;
        (m.a || []).concat(m.b || []).forEach((id) => id && !out.has(id) && out.set(id, roundTitle(e, i)));
      });
    });
    return out;
  }
  /* ---------- 呼び出しの目安(練習試合) ----------
     1試合の時間: 先生が決めた分(e.matchMin)。なければ点数とゲーム数から(試合の入れ替えも入れた目安)
     21点1ゲーム13分・15点1ゲーム10分・11点1ゲーム7分、3ゲームはその1.9倍 */
  const matchMinOf = (e) =>
    e && e.matchMin > 0 ? e.matchMin : Math.round((e && e.points === 21 ? 13 : e && e.points === 15 ? 10 : 7) * (e && e.games === 3 ? 1.9 : 1));
  /* 今日の、試合中の試合と、待っている試合ごとの
     { ahead: 前に待っている試合の数, at: 始まりの目安の時刻, min: 何分後 }。
     回転・番号の順に、空いたコートへ入ると見る。試合中の試合は残り半分。同じ人の試合は、前の試合が終わってから。
     コートの数 = 試合中の数と、今の回転で付けたコート名の数の多いほう(どちらもなければ、分は出さない) */
  /* 今日の決め方: 試合が始まっている中でいちばん後の日(fromDay があれば、それより前の日にはしない)。
     その日が全部終わっていれば、次の日。1日目に残した試合があっても、2日目の目安が出る(12/25) */
  function etaPractice(e, now, fromDay) {
    const rs = (e && e.practice && e.practice.rounds) || [];
    const M = matchMinOf(e) * 60000;
    const all = [];
    rs.forEach((r, ri) =>
      (r.matches || []).forEach((m, mi) => {
        const o = pOutcome(e, m);
        all.push({ r, ri, m, mi, o, done: !!o.winner, live: !o.winner && (m.live === true || (m.live !== false && !!o.started)) });
      })
    );
    const res = { live: [], wait: new Map(), courts: 0, min: matchMinOf(e), day: null, ctOf: new Map() };
    const from = all.reduce((n, x) => (x.done || x.live ? Math.max(n, x.r.day || 1) : n), fromDay || 1);
    const cur0 = all.find((x) => !x.done && (x.r.day || 1) >= from);
    if (!cur0) return res;
    res.day = cur0.r.day;
    const dayAll = all.filter((x) => x.r.day === cur0.r.day);
    // 会場を分けた日は、会場ごとにコートと順番を数える(会場がちがえば、同じ時間に別々に進む)
    const sheets = new Map();
    dayAll.forEach((x) => {
      const k = vnOf(e, x.r);
      (sheets.get(k) || sheets.set(k, []).get(k)).push(x);
    });
    const ids = (m) => (m.a || []).concat(m.b || []).filter(Boolean);
    sheets.forEach((day) => {
      const cur = day.find((x) => !x.done) || day[0];
      const live = day.filter((x) => x.live);
      res.live.push(...live);
      const wait = day.filter((x) => !x.done && !x.live);
      const names = new Set((cur.r.matches || []).map((m) => m.ct).filter(Boolean));
      live.forEach((x) => x.m.ct && names.add(x.m.ct));
      const courts = Math.max(live.length, names.size);
      res.courts = Math.max(res.courts, courts);
      day.forEach((x) => res.ctOf.set(x.m.id, courts));
      if (!courts) {
        wait.forEach((x, i) => res.wait.set(x.m.id, { ahead: i }));
        return;
      }
      const free = live.map(() => now + M / 2);
      while (free.length < courts) free.push(now);
      const busy = new Map();
      live.forEach((x) => ids(x.m).forEach((id) => busy.set(id, now + M / 2)));
      wait.forEach((x, i) => {
        free.sort((a, b) => a - b);
        const at = Math.max(free[0], ...ids(x.m).map((id) => busy.get(id) || 0));
        free[0] = at + M;
        ids(x.m).forEach((id) => busy.set(id, at + M));
        res.wait.set(x.m.id, { ahead: i, at, min: Math.max(0, Math.round((at - now) / 60000)) });
      });
    });
    return res;
  }
  /* 「約25分後(10:40ごろ)」。5分以内は「もうすぐ」 */
  const etaText = (min, at) => {
    if (min == null) return "";
    if (min <= 5) return "もうすぐ呼ばれます";
    const d = new Date(at),
      hm = `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
    const t = min < 60 ? `約${min}分後` : `約${Math.floor(min / 60)}時間${min % 60 ? (min % 60) + "分" : ""}後`;
    return `${t}(${hm}ごろ)`;
  };
  function pPlaced(r) {
    const out = [];
    r.matches.forEach((m) => m.a.concat(m.b).forEach((x) => x && out.push(x)));
    return out;
  }
  /* 組み合わせの鍵。両側の顔ぶれがまったく同じときだけ同じ鍵(4人のうち1人でも違えば、別の組み合わせ)。左右は区別しない */
  const matchKey = (A, B) =>
    [sideIds(A).slice().sort().join("+"), sideIds(B).slice().sort().join("+")].sort().join(" vs ");
  /* day: これから見る回転の日。「かぶりをなくす範囲」が「その日だけ」のときは、同じ日の回転だけを、かぶりの元にする(出た試合数は、全部の日で数える) */
  function pHistory(e, upto, day, vn) {
    const here = day != null ? day : e.practice.rounds[upto] && e.practice.rounds[upto].day;
    // 会場を分けた日は、「直前の回転」を同じ会場の回転にする(ほかの会場の回転は、同じ時間に並んで進むため)
    const tgt = day != null ? { day, vn } : e.practice.rounds[upto] || null,
      split = !!(tgt && venuesOf(e, tgt.day || 1).length);
    let prevIdx = upto - 1;
    if (split) {
      prevIdx = -1;
      for (let i = Math.min(upto, e.practice.rounds.length) - 1; i >= 0; i--)
        if (sameSheet(e, e.practice.rounds[i], tgt)) {
          prevIdx = i;
          break;
        }
    }
    const onlyDay = e.practice.repeatScope === "day" && here != null;
    const met = {},
      partner = {},
      games = {};
    const add = (o, k, n) => {
      (o[k] || (o[k] = [])).push(n);
    };
    e.practice.rounds.slice(0, upto).forEach((r, ri) =>
      r.matches.forEach((m) => {
        const A = m.a.filter(Boolean),
          B = m.b.filter(Boolean),
          count = !onlyDay || r.day === here;
        if (count && A.length && A.length === m.a.length && B.length && B.length === m.b.length)
          add(met, matchKey(A, B), ri + 1);
        if (count && A.length === 2) add(partner, keyOf(A[0], A[1]), ri + 1);
        if (count && B.length === 2) add(partner, keyOf(B[0], B[1]), ri + 1);
        A.concat(B).forEach((x) => (games[x] = (games[x] || 0) + 1));
      })
    );
    const rests = {},
      justRested = {}; // これまでに休んだ回数と、直前の回転で休んだ人(手で抜いた回も数える。全部の日で数える)
    e.practice.rounds.slice(0, upto).forEach((r, ri, list) =>
      (r.rest || []).forEach((id) => {
        rests[id] = (rests[id] || 0) + 1;
        if (ri === prevIdx) justRested[id] = true;
      })
    );
    // 「いろいろな学校と当てる」用:選手ごとに、どの学校と何回当たったか(かぶりをなくす範囲に合わせる)
    const schoolOf = {};
    e.players.forEach((p) => (schoolOf[p.id] = (p.school || "").trim()));
    const schools = [...new Set(Object.values(schoolOf).filter(Boolean))],
      seenSchool = {};
    e.practice.rounds.slice(0, upto).forEach((r) => {
      if (onlyDay && r.day !== here) return;
      r.matches.forEach((m) =>
        [
          [m.a, m.b],
          [m.b, m.a],
        ].forEach(([mine, other]) =>
          mine.filter(Boolean).forEach((id) =>
            other.filter(Boolean).forEach((o) => {
              const s = schoolOf[o];
              if (!s || s === schoolOf[id]) return;
              const row = seenSchool[id] || (seenSchool[id] = {});
              row[s] = (row[s] || 0) + 1;
            })
          )
        )
      );
    });
    return {
      met,
      partner,
      games,
      rests,
      justRested,
      schools,
      seenSchool,
      prev: split ? prevIdx + 1 : upto,
      opt: e.practice,
      w: prioWeights(e.practice),
    };
  }
  const avgLv = (S) => S.reduce((s, p) => s + p.level, 0) / S.length;
  /* 組むときに使う強さ。ダブルスはペアのランク(選手のシングルスのランクは使わない) */
  const unitLevel = (e) => (S) => {
    if (S.length === 2) {
      const v = pairRank(e, S[0].id, S[1].id);
      if (v != null) return v;
    }
    return avgLv(S);
  };
  /* 県・ブロックは「山形」と「山形県」、「東北」と「東北ブロック」を同じとみなす */
  const prefKey = (p) =>
    String(p.pref || "")
      .trim()
      .replace(/^東京都$/, "東京")
      .replace(/(県|府)$/, "");
  const blockKey = (p) =>
    String(p.block || "")
      .trim()
      .replace(/(ブロック|地区)$/, "");
  /* 学年: 1〜6 = 中1〜高3(前からの値)、11〜16 = 小1〜小6。0 = なし
     gradeOrd は、上下を比べる数(小1=1 … 小6=6, 中1=7 … 高3=12) */
  const GRADE_LABEL = { 1: "中1", 2: "中2", 3: "中3", 4: "高1", 5: "高2", 6: "高3", 11: "小1", 12: "小2", 13: "小3", 14: "小4", 15: "小5", 16: "小6" };
  const GRADE_HIGH_FIRST = [6, 5, 4, 3, 2, 1, 16, 15, 14, 13, 12, 11];
  const gradeOrd = (g) => (g >= 11 ? g - 10 : g > 0 ? g + 6 : 0);
  const gradeLabel = (g) => GRADE_LABEL[g] || "";
  /* 「高2」「中１」「小6」「2年」などを学年の値に。学校名が中学・小学なら「2年」はそちら */
  const gradeParse = (v, school) => {
    const t = String(v || "").replace(/[０-９]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0xfee0)).replace(/\s/g, "");
    if (!t) return 0;
    let m = t.match(/(小|中|高)[^0-9]*([1-6])/);
    if (m) {
      const n = +m[2];
      return m[1] === "小" ? (n <= 6 ? 10 + n : 0) : m[1] === "中" ? (n <= 3 ? n : 0) : n <= 3 ? n + 3 : 0;
    }
    m = t.match(/^([1-6])(年|年生)?$/);
    if (!m) return 0;
    const n = +m[1],
      sc = String(school || "");
    if (/小/.test(sc)) return 10 + n;
    if (/中/.test(sc) && !/高/.test(sc)) return n <= 3 ? n : 0;
    return n <= 3 ? n + 3 : 0;
  };
  /* 性別: "m"(男子) / "f"(女子) / ""(なし) */
  const genderParse = (v) => {
    const t = String(v || "").trim();
    return /^(男|M|m|male|♂)/.test(t) || t === "男子" ? "m" : /^(女|F|f|female|♀)/.test(t) || t === "女子" ? "f" : "";
  };
  const genderLabel = (g) => (g === "m" ? "男子" : g === "f" ? "女子" : "");
  const gradeFix = (v) => {
    const n = parseInt(v, 10) || 0;
    return GRADE_LABEL[n] ? n : 0;
  };
  const gradeOf = (S) => {
    const g = S.map((p) => gradeOrd(p.grade || 0)).filter(Boolean);
    return g.length ? g.reduce((s, v) => s + v, 0) / g.length : 0;
  };
  /* 相手の学校 s と、ほかの学校より何回多く当たっているか(0〜2)。0 なら、いちばん当たっていない学校 */
  function schoolExtra(H, me, s) {
    const row = (H.seenSchool && H.seenSchool[me.id]) || {};
    // ほかの学校のうち、いちばん少なく当たった回数(人ごとに1回だけ数える。組み合わせを探すあいだ H は変わらない)
    const mins = H._sxMin || (H._sxMin = new Map());
    let lo = mins.get(me.id);
    if (lo === undefined) {
      const mine = String(me.school || "").trim(),
        others = (H.schools || []).filter((x) => x !== mine);
      lo = others.length ? Math.min(...others.map((x) => row[x] || 0)) : null;
      mins.set(me.id, lo);
    }
    if (lo === null) return 0;
    return Math.min(2, (row[s] || 0) - lo);
  }
  /* 同じ2つのかたまり(unit)の「悪さ」は、組み合わせを探すあいだ変わらないので、1回だけ計算して覚えておく(速くするため。結果は同じ) */
  function pairMemo() {
    const M = new Map();
    return (x, y, f) => {
      let r = M.get(x);
      if (!r) M.set(x, (r = new Map()));
      let v = r.get(y);
      if (v === undefined) r.set(y, (v = f()));
      return v;
    };
  }
  /* 組み方の優先順位。practice.prio に、7つの項目を優先する順に並べて持つ(上ほど優先)。
   項目ごとのオン・オフは、前からある印(avoidRepeat など)をそのまま使う。古いデータ(prio がない)は標準の並びになる */
  /* 「別の学校の人と当てる」は、同じ学校どうしを避けるのに加えて、まだ当たっていない学校の人を先に選ぶ(前は「いろいろな学校」として別の項目だった) */
  const PRIO_KEYS = ["fresh", "school", "level", "grade", "pref", "block"];
  const PRIO_ON = {
    fresh: (o) => o.avoidRepeat !== false,
    school: (o) => o.avoidSchool !== false,
    level: (o) => o.levelNear !== false,
    mix: (o) => o.avoidSchool !== false,
    grade: (o) => !!o.nearGrade,
    pref: (o) => !!o.avoidPref,
    block: (o) => !!o.avoidBlock,
  };
  const PRIO_FLAG = {
    fresh: "avoidRepeat",
    school: "avoidSchool",
    level: "levelNear",
    grade: "nearGrade",
    pref: "avoidPref",
    block: "avoidBlock",
  };
  function prioList(o) {
    const a = (Array.isArray(o && o.prio) ? o.prio : []).filter(
      (k, i, l) => PRIO_KEYS.includes(k) && l.indexOf(k) === i
    );
    PRIO_KEYS.forEach((k) => {
      if (!a.includes(k)) a.push(k);
    });
    return a;
  }
  /* 使う項目だけを上から数えて、重さを 250 → 50 → 10 … と上ほど5倍にする(上の項目ほど強い)。
   「まだ当たっていない学校」は「別の学校」の 1/5 の重さで、いっしょに効かせる。
   休み(2500〜5000)・ランク差の上限超え(2000/段)より、いつも軽くしておく */
  function prioWeights(o) {
    o = o || {};
    const on = prioList(o).filter((k) => PRIO_ON[k](o)),
      w = {};
    on.forEach((k, i) => (w[k] = 250 / Math.pow(5, i)));
    if (w.school && !o.noMix) w.mix = w.school / 5; /* noMix はテスト用 */
    return w;
  }
  const CAP_OVER = 2000;
  /* 1試合の「悪さ」。小さいほどよい。使う項目ごとに「どれだけ悪いか」を出し、優先順位で決まる重さをかける。
   ランク差の上限(tol)は、ふつうは1段超えるごとに 2000 で、ほぼ必ず守る。widenTol のときだけ、「前と違う相手」の重さの 0.67 倍で超えられる(かぶり1回 > 1段超え) */
  function pMatchCost(H, tol, avoid, A, B, byPair, levelOf) {
    const O = H.opt || {},
      W = H.w || (H.w = prioWeights(O));
    let c = 0;
    const capW = O.widenTol && W.fresh ? W.fresh * 0.67 : CAP_OVER,
      na = A.length,
      nb = B.length,
      pairs = na * nb;
    if (na === 2) {
      const d = Math.abs(levelOf(A) - levelOf(B));
      c += d * (W.level || 0) + (d > tol ? (d - tol) * capW : 0);
    }
    const wantSchool = avoid && W.school,
      wantPref = W.pref,
      wantBlock = W.block;
    let same = 0,
      sPref = 0,
      sBlock = 0;
    for (let i = 0; i < na; i++)
      for (let k = 0; k < nb; k++) {
        const x = A[i],
          y = B[k];
        if (na === 1) {
          const d = Math.abs(x.level - y.level);
          c += d * (W.level || 0) + (d > tol ? (d - tol) * capW : 0);
        }
        if (wantSchool && x.school && x.school === y.school) same++;
        if (wantPref && prefKey(x) && prefKey(x) === prefKey(y)) sPref++;
        if (wantBlock && blockKey(x) && blockKey(x) === blockKey(y)) sBlock++;
      }
    if (wantSchool) c += (same / pairs) * W.school;
    if (W.mix) {
      // いろいろな学校:その学校とすでに多く当たっている人ほど悪い
      let m = 0;
      for (const x of A)
        for (const y of B) {
          const sx = String(x.school || "").trim(),
            sy = String(y.school || "").trim();
          if (sx && sy && sx !== sy) m += schoolExtra(H, x, sy) + schoolExtra(H, y, sx);
        }
      c += (m / (pairs * 2)) * W.mix;
    }
    if (wantPref) c += (sPref / pairs) * W.pref;
    if (wantBlock) c += (sBlock / pairs) * W.block;
    if (W.grade) {
      const ga = gradeOf(A),
        gb = gradeOf(B);
      if (ga && gb) c += Math.abs(ga - gb) * W.grade;
    }
    // 前と同じ組み合わせ(ダブルスは4人とも同じで、組も同じとき)
    if (W.fresh) {
      const f =
        H.met[
          matchKey(
            A.map((p) => p.id),
            B.map((p) => p.id)
          )
        ];
      if (f) c += W.fresh * (f.length + (f.includes(H.prev) ? 0.5 : 0));
    }
    if (na === 2) {
      if (!byPair)
        [A, B].forEach(([p, q]) => {
          const f = H.partner[keyOf(p.id, q.id)];
          if (f) c += f.length * 100;
          c += Math.abs(p.level - q.level) * 0.3;
        });
    }
    return c;
  }
  /* 毎回組み替えのダブルスで、登録ペア以外の人をその回転だけ「同じ学校の中で」ペアにする。
   学校をまたぐ組は作らない。相方が見つからない人は待機に回る */
  function tempPairs(e, players, H, rand) {
    let left = players
      .slice()
      .sort((a, b) => b.level - a.level || (a.school || "").localeCompare(b.school || "", "ja"));
    // 学校の人数が奇数のときは1人あまる。毎回同じ人があまらないよう、そこまでの試合数がいちばん多い人を先に外す(同じなら乱数)
    const bySchool = {};
    left.forEach((p) => {
      const k = (p.school || "").trim();
      (bySchool[k] = bySchool[k] || []).push(p);
    });
    const dropped = new Set();
    Object.values(bySchool).forEach((g) => {
      if (g.length % 2 === 1) {
        const worst = g.slice().sort((a, b) => (H.games[b.id] || 0) - (H.games[a.id] || 0) || rand() - 0.5)[0];
        dropped.add(worst.id);
      }
    });
    left = left.filter((p) => !dropped.has(p.id));
    const out = [];
    for (let i = 0; i < left.length; i++) {
      const p = left[i];
      let bi = -1,
        bc = Infinity;
      for (let j = i + 1; j < left.length; j++) {
        const q = left[j];
        if ((p.school || "").trim() !== (q.school || "").trim()) continue;
        const c = Math.abs(p.level - q.level) + (H.partner[keyOf(p.id, q.id)] || []).length * 5 + rand() * 0.6;
        if (c < bc) {
          bc = c;
          bi = j;
        }
      }
      if (bi > 0) {
        out.push([p.id, left[bi].id]);
        left.splice(bi, 1);
        left.splice(i, 1);
        i--;
      }
    }
    return out;
  }
  /* 名前だけの名簿(だれの学校も空)。このときは、「同じ学校でペアを自動作成」で、全員を同じ学校の人とみなして組む(しだ 2027-01-01)。
     1人でも学校が入っていれば、学校が空の人は今までどおり組まない(ちがう学校の人どうしを組まないように) */
  const noSchoolAtAll = (e) => e.players.every((p) => !(p.school || "").trim());
  /* 自動ペアで組める人 */
  const autoPairable = (e) => {
    const inP = new Set(e.pairs.flatMap((p) => [p.a, p.b])),
      all = noSchoolAtAll(e);
    return e.players.filter((p) => !inP.has(p.id) && (all || (p.school || "").trim()));
  };
  /* 固定ペアを自動で作る:同じ学校の中でランクが近い人どうし。余った人はペアなし。登録済みのペアはそのまま。keepSingles なら、シングルスで出る人も組まない */
  function autoPairs(e, opt = {}) {
    const near = !!(e.practice && e.practice.nearGrade); // 近い学年どうしを組むときは、学年の順に並べてから組む
    const left = autoPairable(e)
      .filter((p) => !(opt.keepSingles && p.single) && (!opt.only || opt.only.has(p.id))) // keepSingles: 「シングルスで出る」人は組まない。only: この人たちだけで組む(会場)
      .sort((a, b) => (near ? gradeOrd(b.grade || 0) - gradeOrd(a.grade || 0) : 0) || b.level - a.level);
    const made = [];
    for (let i = 0; i < left.length; i++) {
      const j = left.findIndex((q, k) => k > i && (q.school || "").trim() === (left[i].school || "").trim());
      if (j > 0) {
        const memo = pairRank(e, left[i].id, left[j].id);
        made.push({ id: uid(), a: left[i].id, b: left[j].id, level: memo == null ? startLevel(left[i], left[j]) : memo });
        left[i].single = false;
        left[j].single = false; // ペアに入る人は、シングルスで出る印をはずす(残っていると試合に入らない)
        left.splice(j, 1);
        left.splice(i, 1);
        i--;
      }
    }
    e.pairs = e.pairs.concat(made);
    return made.length;
  }
  /* 抜く人(赤: 次の回転も)。id を ri 番目の回転から外す */
  function keepFrom(x) {
    return x.from;
  }
  function keptAt(e, ri) {
    return [...new Set(e.practice.dayOff.filter((x) => ri >= keepFrom(x)).map((x) => x.id))];
  }

  /* 組み合わせの探し方(焼きなまし): arr の2つずつ(0と1、2と3…)が試合、nSlot から後ろは休み。
     2か所を入れ替えて、重さ(costAt)が軽くなれば残し、重くなっても初めのうちはときどき残す(3500回)。
     いちばん軽かった並び local とその重さ localCost を返す(rand を呼ぶ順番は前と同じ) */
  function anneal(arr, nSlot, costAt, rand) {
    let cur = 0;
    for (let m = 0; m < nSlot; m += 2) cur += costAt(m);
    for (let k = nSlot; k < arr.length; k++) cur += costAt(k);
    let local = arr.slice(),
      localCost = cur;
    const N = 3500;
    for (let it = 0; it < N; it++) {
      const i = Math.floor(rand() * arr.length),
        j = Math.floor(rand() * arr.length);
      if (i === j || (i >= nSlot && j >= nSlot)) continue;
      const touch = (k) => (k < nSlot ? Math.floor(k / 2) * 2 : k);
      if (touch(i) === touch(j)) continue;
      const keys = [...new Set([touch(i), touch(j)])];
      const before = keys.reduce((s, k) => s + costAt(k), 0);
      [arr[i], arr[j]] = [arr[j], arr[i]];
      const after = keys.reduce((s, k) => s + costAt(k), 0);
      const T = 6 * (1 - it / N);
      if (after <= before || rand() < Math.exp(-(after - before) / Math.max(T, 0.01))) {
        cur += after - before;
        if (cur < localCost - 1e-9) {
          localCost = cur;
          local = arr.slice();
        }
      } else [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return { local, localCost };
  }
  /* 1回転ぶんの組み合わせ。kind: singles | doubles。rest: 休む人。upto: この回転の番号。must: 必ず入れる人
   戻り値 { matches:[{id,a:[ids],b:[ids],g:[],win:null}], bench:[ids] } */
  function genRound(e, kind, rest, upto, must = [], seed, reunite = false, fixedOverride) {
    const H = pHistory(e, upto),
      tol = e.practice.tol,
      avoid = e.practice.avoidSchool;
    const fixed = kind === "doubles" && (fixedOverride == null ? e.practice.pairMode === "fixed" : fixedOverride);
    const R0 = e.practice.rounds[upto],
      here = R0 ? venueMembers(e, R0.day || 1, vnOf(e, R0)) : null; // 会場を分けた日は、その会場の人だけ
    const pool = e.players.filter((p) => !rest.includes(p.id) && (!here || here.has(p.id)));
    const inPool = new Set(pool.map((p) => p.id));
    const pm = playerMap(e);
    const baseSeed = seed == null ? Date.now() : seed;
    const rand0 = rng((baseSeed ^ (upto * 104729)) >>> 0);
    let units,
      leftover = [];
    const regNow = kind === "doubles" ? e.pairs.filter((p) => inPool.has(p.a) && inPool.has(p.b)) : [];
    const byPair = kind === "doubles";
    if (byPair) {
      let pairs;
      if (fixed) pairs = regNow.map((p) => [p.a, p.b]);
      else {
        const used0 = new Set(regNow.flatMap((p) => [p.a, p.b]));
        pairs = regNow
          .map((p) => [p.a, p.b])
          .concat(
            tempPairs(
              e,
              pool.filter((p) => !used0.has(p.id)),
              H,
              rand0
            )
          );
      }
      units = pairs.map(([a, b]) => [pm[a], pm[b]]);
      // 固定ペアの片方が休むとき「別の人と組む」: 相方がいなくなった人を、同じ学校の中で組ませる
      if (fixed && reunite) {
        const u0 = new Set(units.flat().map((p) => p.id));
        tempPairs(
          e,
          pool.filter((p) => !u0.has(p.id)),
          H,
          rand0
        ).forEach(([a, b]) => units.push([pm[a], pm[b]]));
      }
      const used = new Set(units.flat().map((p) => p.id));
      leftover = pool.filter((p) => !used.has(p.id)).map((p) => p.id);
    } else units = pool.map((p) => [p]);
    // 単位(unit)は1人 or 1ペア。試合は2単位
    const nm = Math.floor(units.length / 2),
      nSlot = nm * 2;
    if (nm < 1) return { matches: [], bench: pool.map((p) => p.id), leftover };
    const gOf = (p) => H.games[p.id] || 0;
    const maxG = Math.max(0, ...pool.map(gOf));
    const sitCost = (u) => u.reduce((s, p) => s + 25 * (maxG - gOf(p)) + (must.includes(p.id) ? 5000 : 0), 0);
    const levelOf = unitLevel(e);
    const lvl = (u) => levelOf(u);
    const rand = rng((baseSeed ^ (upto * 7919)) >>> 0);
    let best = null,
      bestCost = Infinity;
    for (let t = 0; t < 10; t++) {
      const byGames = shuffle(units.slice(), rand).sort(
        (a, b) => b.reduce((s, p) => s + gOf(p), 0) - a.reduce((s, p) => s + gOf(p), 0)
      );
      const bench = byGames.slice(0, units.length - nSlot);
      const slots = shuffle(
        units.filter((u) => !bench.includes(u)),
        rand
      ).sort((a, b) => lvl(b) - lvl(a));
      const arr = slots.concat(bench);
      const memo = pairMemo();
      const costAt = (k) => {
        if (k >= nSlot) return sitCost(arr[k]);
        const m = Math.floor(k / 2) * 2,
          x = arr[m],
          y = arr[m + 1];
        return memo(x, y, () => pMatchCost(H, tol, avoid, x, y, byPair, levelOf));
      };
      const { local, localCost } = anneal(arr, nSlot, costAt, rand);
      if (localCost < bestCost) {
        bestCost = localCost;
        best = local;
      }
    }
    const matches = [];
    for (let m = 0; m < nSlot; m += 2)
      matches.push({ id: uid(), a: best[m].map((p) => p.id), b: best[m + 1].map((p) => p.id), g: [], win: null });
    const avg = (m) => (sideLevel(e, m.a) + sideLevel(e, m.b)) / 2;
    matches.sort((x, y) => avg(y) - avg(x));
    return {
      matches,
      bench: best
        .slice(nSlot)
        .flat()
        .map((p) => p.id)
        .concat(leftover),
      leftover,
    };
  }
  /* ---- 1回転目(シングルスとダブルスを混ぜて作る) ----
   名簿の「出場形式」で決める: ペアに入っている=ダブルス / single の印=シングルス / どちらでもない=出場しない。
   シングルスどうし・ペアどうしで当てる。ペアの数が奇数なら、余った1組の2人はシングルスに回す。シングルスの人数が奇数なら1人「休み」にする(枠外に出す)。試合の番号は ダブルス → シングルス の順で ①から振る */
  function solveUnits(e, units, H, rand, avoid, tol, levelOf, mustIds, ban) {
    const byPair = units.length && units[0].length === 2;
    const isMust = (u) => !!mustIds && u.some((p) => mustIds.has(p.id)); // 「戻す」で指定した人は、休みにしない
    /* 休みにするときの重さ。重い人ほど休みにしない:直前の回転で休んだ人 > 休んだ回数が多い人・試合数が少ない人。
     ランク差の上限を1段超える重さ(2000)より重くして、同じ人ばかりが休まないようにする */
    const maxG = Math.max(0, ...units.flat().map((p) => H.games[p.id] || 0));
    const restCost = (u) =>
      u.reduce(
        (s, p) =>
          s + (H.justRested[p.id] ? 5000 : 0) + (H.rests[p.id] || 0) * 2500 + (maxG - (H.games[p.id] || 0)) * 2500,
        0
      );
    const nm = Math.floor(units.length / 2),
      nSlot = nm * 2;
    if (nm < 1) return { pairs: [], bench: units.slice() };
    const gOf = (p) => H.games[p.id] || 0;
    const lvl = (u) => levelOf(u);
    let best = null,
      bestCost = Infinity;
    for (let t = 0; t < 10; t++) {
      const byGames = shuffle(units.slice(), rand).sort(
        (a, b) => b.reduce((s, p) => s + gOf(p), 0) - a.reduce((s, p) => s + gOf(p), 0)
      );
      const ordered = byGames
        .filter((u) => !isMust(u))
        .sort((a, b) => restCost(a) - restCost(b))
        .concat(byGames.filter(isMust)); // 指定した人は、休みの候補のいちばん最後
      const bench = ordered.slice(0, units.length - nSlot);
      const slots = shuffle(
        units.filter((u) => !bench.includes(u)),
        rand
      ).sort((a, b) => lvl(b) - lvl(a));
      const arr = slots.concat(bench);
      const memo = pairMemo();
      const costAt = (k) => {
        if (k >= nSlot) return (isMust(arr[k]) ? 1000000 : 0) + restCost(arr[k]);
        const x = arr[Math.floor(k / 2) * 2],
          y = arr[Math.floor(k / 2) * 2 + 1];
        return memo(x, y, () => pMatchCost(H, tol, avoid, x, y, byPair, levelOf) + (ban && ban(x, y) ? 3000 : 0));
      };
      const { local, localCost } = anneal(arr, nSlot, costAt, rand);
      if (localCost < bestCost) {
        bestCost = localCost;
        best = local;
      }
    }
    const pairs = [];
    for (let m = 0; m < nSlot; m += 2) pairs.push([best[m], best[m + 1]]);
    return { pairs, bench: best.slice(nSlot) };
  }
  /* manualRest: 手で休みにした人。戻り値 { matches, rest, autoRest, restInfo, out, toSingles } */
  /* vn: 会場を分けた日の会場。その会場に来る選手だけで組む(ほかの会場の人は、休みにも「出場しない」にも入れない) */
  function genMixed(e, upto, manualRest, seed, must, day, vn) {
    manualRest = manualRest || [];
    const mustIds = new Set(must || []);
    const here = venueMembers(e, day || 1, vn),
      atVenue = (id) => !here || here.has(id);
    const H0 = pHistory(e, upto || 0, day, vn),
      tol = e.practice.tol,
      avoid = e.practice.avoidSchool !== false; // 別の学校に当てるかどうかは、優先順位の「別の学校」で決まる
    const H = H0; // 前に当たった組み合わせは、いつも見る(どれだけ重く見るかは、優先順位で決まる)
    const pm = playerMap(e),
      rand = rng(((seed == null ? Date.now() : seed) ^ ((upto || 0) * 7919)) >>> 0);
    const free = (id) => pm[id] && atVenue(id) && !manualRest.includes(id);
    const inPair = new Set(e.pairs.flatMap((p) => [p.a, p.b]));
    const singles = e.players.filter((p) => p.single && !inPair.has(p.id) && free(p.id)).map((p) => [p]);
    const pairUnits = e.pairs
      .filter((p) => pm[p.a] && pm[p.b] && !pm[p.a].single && !pm[p.b].single && free(p.a) && free(p.b))
      .map((p) => [pm[p.a], pm[p.b]]);
    const out = e.players.filter((p) => !p.single && !inPair.has(p.id) && atVenue(p.id)).map((p) => p.id);
    const levelOf = unitLevel(e);
    const dbl = solveUnits(e, pairUnits, H, rand, avoid, tol, levelOf, mustIds);
    // ペアの数が奇数で余った1組は、休ませずにシングルスへ回す(2人ともシングルスで出る)
    // 相方が休み(抜いた)のペアの、残った1人もシングルスへ
    const lone = e.pairs
      .filter((p) => pm[p.a] && pm[p.b] && !pm[p.a].single && !pm[p.b].single && free(p.a) !== free(p.b))
      .map((p) => pm[free(p.a) ? p.a : p.b]);
    const extra = dbl.bench.flatMap((u) => u).concat(lone),
      extraIds = extra.map((p) => p.id);
    const partnerOf = {};
    e.pairs.forEach((p) => {
      partnerOf[p.a] = p.b;
      partnerOf[p.b] = p.a;
    });
    const sgl = solveUnits(
      e,
      singles.concat(extra.map((p) => [p])),
      H,
      rand,
      avoid,
      tol,
      levelOf,
      mustIds,
      (x, y) => partnerOf[x[0].id] === y[0].id
    ); // 元のペアどうしは、なるべく当てない
    const mk = (kind, [A, B]) => ({ id: uid(), a: A.map((p) => p.id), b: B.map((p) => p.id), g: [], win: null, kind });
    const byLevel = (x, y) => sideLevel(e, y.a) + sideLevel(e, y.b) - (sideLevel(e, x.a) + sideLevel(e, x.b));
    // 当たる相手がほかにいないと、余った組の2人どうしになる。そのシングルスは作らず、組のまま休みにする
    const stuck = sgl.pairs.filter(
      ([x, y]) => partnerOf[x[0].id] === y[0].id && extraIds.includes(x[0].id) && extraIds.includes(y[0].id)
    );
    const stuckIds = stuck.flatMap(([x, y]) => [x[0].id, y[0].id]),
      toSingles = extraIds.filter((id) => !stuckIds.includes(id));
    const dm = dbl.pairs.map((u) => mk("doubles", u)).sort(byLevel),
      sm = sgl.pairs
        .filter((u) => !stuck.includes(u))
        .map((u) => mk("singles", u))
        .sort(byLevel);
    const matches = dm.concat(sm).map((m, i) => {
      delete m.kind;
      m.court = i + 1;
      return m;
    });
    const restInfo = stuck.map(([x, y]) => ({ kind: "pair", ids: [x[0].id, y[0].id] }));
    sgl.bench.forEach((u) => restInfo.push({ kind: "single", ids: u.map((p) => p.id) }));
    const autoRest = restInfo.flatMap((x) => x.ids);
    return {
      matches,
      rest: [...new Set(manualRest.filter((id) => pm[id] && atVenue(id)).concat(autoRest))],
      autoRest,
      restInfo,
      out,
      toSingles,
    };
  }
  /* 固定ペアの片方が休むときの相方の候補(待機中の人から、ランクと学校が近い順) */
  function partnerCandidates(e, forId, pool) {
    const pm = playerMap(e),
      me = pm[forId];
    return pool
      .filter((id) => id !== forId && pm[id])
      .map((id) => pm[id])
      .sort(
        (x, y) =>
          ((x.school || "").trim() === (me.school || "").trim() ? 0 : 100) +
          Math.abs(x.level - me.level) -
          (((y.school || "").trim() === (me.school || "").trim() ? 0 : 100) + Math.abs(y.level - me.level))
      );
  }
  function pCum(e) {
    const out = [],
      cnt = {};
    e.practice.rounds.forEach((r) => {
      pPlaced(r).forEach((id) => (cnt[id] = (cnt[id] || 0) + 1));
      out.push({ ...cnt });
    });
    return out;
  }
  /* ---------- 会場(同じ日を会場ごとに分ける。にこ先生の要望 12/25) ----------
     e.practice.venues = [{ id, day, name, ids }]。日に会場が1つ以上あると、その日は会場ごとのシートになる。
     回転の r.vn はその会場のid(ない・見つからないときは、その日の1つ目の会場)。
     選手はその日1つの会場だけに行く(ids に入っている会場。どこにも入っていない人は1つ目の会場) */
  const VENUE_MAX = 4,
    VENUE_NAME_MAX = 20;
  const venuesOf = (e, day) => ((e && e.practice && e.practice.venues) || []).filter((v) => v.day === day);
  function vnOf(e, r) {
    const vs = venuesOf(e, (r && r.day) || 1);
    if (!vs.length) return "";
    return vs.some((v) => v.id === r.vn) ? r.vn : vs[0].id;
  }
  const sameSheet = (e, a, b) => (a.day || 1) === (b.day || 1) && vnOf(e, a) === vnOf(e, b);
  /* その日、その選手が行く会場のid(会場を分けていない日は "") */
  function playerVenue(e, day, pid) {
    const vs = venuesOf(e, day);
    if (!vs.length) return "";
    const v = vs.find((x) => (x.ids || []).includes(pid));
    return v ? v.id : vs[0].id;
  }
  /* その会場に来る選手のid。会場を分けていない日は null(全員) */
  function venueMembers(e, day, vn) {
    const vs = venuesOf(e, day);
    if (!vs.length) return null;
    const me = vs.some((v) => v.id === vn) ? vn : vs[0].id;
    return new Set(e.players.filter((p) => playerVenue(e, day, p.id) === me).map((p) => p.id));
  }
  /* 会場の名前は、回転の見出し(roundTitle)からそのまま画面に入るので、HTMLになる文字は使わない */
  const venueText = (t) =>
    String(t || "")
      .replace(/[<>"'&`\\\r\n\t]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, VENUE_NAME_MAX);
  const venueName = (v, i) => (v && venueText(v.name)) || `会場${(i || 0) + 1}`;
  /* 「2日目(第1体育館)」。会場を分けていない日は「2日目」 */
  function sheetLabel(e, day, vn) {
    const vs = venuesOf(e, day),
      i = vs.findIndex((v) => v.id === vn);
    return vs.length ? `${day}日目(${venueName(vs[Math.max(0, i)], Math.max(0, i))})` : `${day}日目`;
  }
  /* 回転の番号は日ごと(会場を分けた日は会場ごと)に数える。ri は全体での順番(0から) */
  function roundNo(e, ri) {
    const rs = e.practice.rounds,
      me = rs[ri];
    return rs.slice(0, ri + 1).filter((x) => sameSheet(e, x, me)).length;
  }
  function roundTitle(e, ri) {
    const rs = e.practice.rounds,
      r = rs[ri],
      multi = rs.some((x) => x.day !== rs[0].day) || r.day > 1 || venuesOf(e, r.day).length > 0;
    return `${multi ? `${sheetLabel(e, r.day, vnOf(e, r))} ` : ""}${roundNo(e, ri)}回転目`;
  }
  /* 回転の並びを短く書く。「1・6回転目」。ほかの日が混じるときは「1日目の2回転目、2日目の1・6回転目」 */
  function roundsText(e, list, today) {
    const by = new Map(),
      lab = new Map();
    list.forEach((i) => {
      const r = e.practice.rounds[i],
        k = `${r.day}:${vnOf(e, r)}`;
      lab.set(k, sheetLabel(e, r.day, vnOf(e, r)));
      (by.get(k) || by.set(k, []).get(k)).push(roundNo(e, i));
    });
    const here = today && typeof today === "object" ? `${today.day}:${vnOf(e, today)}` : `${today}:`;
    const needDay = by.size > 1 || !by.has(here);
    return [...by].map(([k, nos]) => `${needDay ? `${lab.get(k)}の` : ""}${nos.join("・")}回転目`).join("、");
  }
  function pIssues(e, ri) {
    const r = e.practice.rounds[ri],
      pm = playerMap(e),
      tol = e.practice.tol,
      H = pHistory(e, ri);
    const nm = (id) => (pm[id] ? pm[id].name || "(名前なし)" : "—");
    const placed = pPlaced(r),
      cnt = {};
    placed.forEach((id) => (cnt[id] = (cnt[id] || 0) + 1));
    const dup = Object.keys(cnt).filter((id) => cnt[id] > 1);
    const per = r.matches.map((m) => {
      const out = [];
      const A = m.a.filter(Boolean),
        B = m.b.filter(Boolean);
      const both = A.concat(B);
      if (A.length < m.a.length || B.length < m.b.length)
        out.push({ lv: "warn", t: "空き枠があります" });
      both
        .filter((id, i) => both.indexOf(id) !== i || dup.includes(id))
        .forEach((id) => out.push({ lv: "err", t: `${nm(id)} が同じ回転に2回入っています` }));
      if (A.length && B.length) {
        const d = A.length === m.a.length && B.length === m.b.length ? Math.abs(sideLevel(e, A) - sideLevel(e, B)) : 0; // ランク差は、両チームがそろった試合だけ
        if (d > tol)
          out.push({
            lv: "warn",
            t: `ランク差 ${Math.round(d * 10) / 10}(設定は${tol === 0 ? "前後0まで" : `前後${tol}まで`})`,
          });
        if (e.practice.avoidSchool) {
          const same = [];
          A.forEach((x) =>
            B.forEach((y) => {
              if (pm[x] && pm[y] && (pm[x].school || "").trim() && pm[x].school.trim() === (pm[y].school || "").trim())
                same.push(`${nm(x)} と ${nm(y)}`);
            })
          );
          if (same.length) out.push({ lv: "info", t: `同じ学校どうし:${same.join("、")}` });
        }
        const f = A.length === m.a.length && B.length === m.b.length ? H.met[matchKey(A, B)] : null;
        if (f) {
          const label = f.includes(H.prev) ? "続けてかぶり" : "かぶり",
            where = roundsText(
              e,
              f.map((n) => n - 1),
              r
            );
          out.push({ lv: "dup", label, where, t: `${label}:${where}と同じ組み合わせ` });
        } // 名前は試合カードに出ているので、書かない
      }
      [A, B].forEach((S) => {
        if (S.length === 2) {
          const reg = e.pairs.some((p) => (p.a === S[0] && p.b === S[1]) || (p.a === S[1] && p.b === S[0]));
          if (!reg) {
            const f = H.partner[keyOf(S[0], S[1])];
            if (f) out.push({ lv: "warn", t: `${nm(S[0])}・${nm(S[1])} は${roundTitle(e, f[0] - 1)}でもペア` });
          }
          if (pm[S[0]] && pm[S[1]] && (pm[S[0]].school || "").trim() !== (pm[S[1]].school || "").trim())
            out.push({ lv: "info", t: `別の学校どうしのペア:${schoolsOf(pm[S[0]], pm[S[1]])}` });
        }
      });
      return out;
    });
    const here = venueMembers(e, r.day || 1, vnOf(e, r)); // 会場を分けた日は、ほかの会場の人を「入っていない人」に数えない
    const unplaced = e.players
      .filter((p) => !placed.includes(p.id) && !r.rest.includes(p.id) && (!here || here.has(p.id)))
      .map((p) => p.id);
    return { per, dup, unplaced, resting: r.rest.filter((id) => pm[id]) };
  }
  /* 成績。個人ごと(pStats)とペアごと(pairStats) */
  /* 両方の側に人がそろっている試合(空き枠がない)。空き枠のまま点数を入れた試合は、だれの勝ち負けにも数えない(成績の表・選手のページ・ペアの表で同じ) */
  const pFull = (m) => [m.a, m.b].every((s) => s.length && s.every(Boolean));
  function pStats(e) {
    const rounds = e.practice.rounds;
    const days = [...new Set(rounds.map((r) => r.day))].sort((a, b) => a - b);
    const rate = (w, l) => (w + l ? Math.round((w / (w + l)) * 100) : null);
    const rows = e.players.map((p) => {
      const byR = rounds.map((r) => (pPlaced(r).includes(p.id) ? "play" : r.rest.includes(p.id) ? "rest" : "none"));
      let games = 0,
        w = 0,
        l = 0;
      const day = {};
      days.forEach((d) => (day[d] = { g: 0, w: 0, l: 0 }));
      rounds.forEach((r) =>
        r.matches.forEach((m) => {
          const side = m.a.includes(p.id) ? "a" : m.b.includes(p.id) ? "b" : null;
          if (!side) return;
          games++;
          day[r.day].g++;
          const o = pOutcome(e, m);
          if (o.winner && pFull(m)) {
            if (o.winner === side) {
              w++;
              day[r.day].w++;
            } else {
              l++;
              day[r.day].l++;
            }
          }
        })
      );
      let prev = null;
      days.forEach((d) => {
        const x = day[d];
        x.rate = rate(x.w, x.l);
        x.delta = x.rate != null && prev != null ? x.rate - prev : null;
        if (x.rate != null) prev = x.rate;
      });
      return { p, byR, games, w, l, rate: rate(w, l), day };
    });
    return { rows, days };
  }
  function pairStats(e) {
    const map = new Map();
    e.practice.rounds.forEach((r) =>
      r.matches.forEach((m) =>
        ["a", "b"].forEach((s) => {
          const ids = m[s].filter(Boolean);
          if (ids.length !== 2) return;
          const key = ids.slice().sort().join("+");
          const row = map.get(key) || { ids, games: 0, w: 0, l: 0 };
          const o = pOutcome(e, m);
          row.games++;
          if (o.winner && pFull(m)) {
            if (o.winner === s) row.w++;
            else row.l++;
          }
          map.set(key, row);
        })
      )
    );
    return [...map.values()].map((x) => ({ ...x, rate: x.w + x.l ? Math.round((x.w / (x.w + x.l)) * 100) : null }));
  }
  function totals(e) {
    let finished = 0,
      total = 0;
    if (e.mode === "practice") {
      e.practice.rounds.forEach((r) =>
        r.matches.forEach((m) => {
          total++;
          if (pOutcome(e, m).winner) finished++;
        })
      );
      return { finished, total };
    }
    if (e.mode === "league")
      e.leagues.forEach((l) => {
        const s = standings(e, l);
        finished += s.finished;
        total += s.total;
      });
    if (e.mode === "tournament") {
      const st = bracketState(e);
      if (st)
        bracketMatches(st).forEach((n) => {
          total++;
          if (n.o && n.o.winner) finished++;
        });
    }
    return { finished, total };
  }

  /* ---------- 保存データの形(v2)と、古い形からの移し替え ---------- */
  const SCHEMA = 2;
  function blankEvent(over) {
    return Object.assign(
      {
        v: SCHEMA,
        name: "名前なし",
        date: today(),
        mode: "league",
        type: "singles",
        games: 1,
        points: 21,
        maxPerDay: 99, /* 1人1日の上限は使わない(設定もなくした) */
        groupSize: 4,
        splitMethod: "level",
        spreadSchools: true,
        tolerance: 0,
        tTop: 2,
        tThird: false, // 全国大会の要項・協会の大会は3位決定戦をしない(3位は2人)。する大会だけチェック
        players: [],
        pairs: [],
        leagues: [],
        results: {},
        bracket: null,
        seeds: {},
        practice: {
          tol: 1,
          avoidSchool: true,
          pairMode: "rotate",
          kind: "singles",
          courts: 6,
          avoidRepeat: true,
          dayOff: [],
          rounds: [],
        },
        updatedAt: 0,
        ...(over && over.type === "team" ? { teamLvV: 2 } : {}), // 団体戦は学校ランクだけ(選手のランクは使わない)
      },
      over || {}
    );
  }
  /* 古い形(v1)や、v2 の読み込み。どちらも v2 を返す。元のオブジェクトは変えない */
  const numOrNull = (v) => {
    const n = v == null || v === "" ? NaN : Number(v);
    return Number.isFinite(n) ? n : null;
  };
  function migrate(raw) {
    raw = clone(raw || {});
    if (raw.v === SCHEMA) return normalize2(raw);
    const old = raw;
    const ev = blankEvent({
      id: old.id,
      name: old.name || "名前なし",
      date: old.date || today(),
      updatedAt: old.updatedAt || 0,
    });
    // 形式。「リーグ戦→決勝トーナメント(both)」は廃止:リーグ戦として開く(決勝の表は legacyBracket に残す)
    let mode = ["league", "tournament", "both", "practice"].includes(old.mode) ? old.mode : null;
    const hasL = old.leagues && old.leagues.length,
      hasB = !!(old.bracket && Array.isArray(old.bracket.slots));
    if (!mode) mode = hasB && (hasL || old.tSource === "league") ? "both" : hasB ? "tournament" : "league";
    if (mode === "both") {
      ev.legacyBracket = old.bracket || null;
      mode = "league";
    }
    ev.mode = mode;
    ev.type = old.type === "doubles" && mode !== "practice" ? "doubles" : "singles";
    ev.games = old.games === 3 ? 3 : 1;
    ev.points = [11, 15, 21].includes(old.points) ? old.points : 21;
    ev.maxPerDay = 99; /* 1人1日の上限は使わない */
    ev.groupSize = clamp(parseInt(old.groupSize, 10) || 4, 3, 8);
    ev.splitMethod = old.splitMethod === "balanced" || old.splitMethod === "level" ? old.splitMethod : "level";
    ev.spreadSchools = old.spreadSchools !== false;
    ev.tolerance = clamp(parseInt(old.tolerance, 10) || 0, 0, 4);
    ev.tTop = clamp(parseInt(old.tTop, 10) || 2, 1, 4);
    ev.tThird = old.tThird !== false;
    if (old.noDeuce === true) ev.noDeuce = true;
    const lvl = (v) => clamp(parseInt(v, 10) || 3, 1, 10);
    const oldPlayers = (Array.isArray(old.players) ? old.players : []).filter((p) => p && p.id);
    const needTo5 = old.rankScale !== RANK_MAX && oldPlayers.some((p) => lvl(p.level) > RANK_MAX);
    const L = (p) => {
      const v = lvl(p.level);
      return clamp(needTo5 ? to5(v) : v, 1, RANK_MAX);
    };
    const dbl = ev.type === "doubles";
    const idMap = {}; // 旧 player id -> 新しい entry id(ダブルスはペアid = 旧id のまま。結果のキーが変わらない)
    oldPlayers.forEach((p) => {
      const sid = String(p.id),
        name = String(p.name || ""),
        school = String(p.school || "");
      if (!dbl) {
        ev.players.push({ id: sid, name, school, level: L(p) });
        return;
      }
      const [s1, s2] = school.includes("・") ? school.split("・").map((x) => x.trim()) : [school, school];
      const a = { id: sid + "-1", name, school: s1, level: L(p) },
        b = { id: sid + "-2", name: String(p.name2 || ""), school: s2 || s1, level: L(p) };
      ev.players.push(a, b);
      ev.pairs.push({ id: sid, a: a.id, b: b.id, level: L(p) });
      idMap[sid] = sid;
    });
    const entryIds = new Set(dbl ? ev.pairs.map((x) => x.id) : ev.players.map((x) => x.id));
    const pids = new Set(ev.players.map((p) => p.id));
    const seen = new Set();
    ev.leagues = (Array.isArray(old.leagues) ? old.leagues : [])
      .filter((l) => l && typeof l === "object")
      .map((l) => ({
        id: String(l.id || uid()),
        ids: (l.playerIds || []).map(String).filter((id) => entryIds.has(id) && !seen.has(id) && seen.add(id)),
      }));
    ev.results = old.results && typeof old.results === "object" ? old.results : {};
    const usedSeed = new Set();
    Object.entries(old.seeds && typeof old.seeds === "object" ? old.seeds : {}).forEach(([id, s]) => {
      const n = parseInt(s, 10);
      if (entryIds.has(id) && n >= 1 && !usedSeed.has(n)) {
        ev.seeds[id] = n;
        usedSeed.add(n);
      }
    });
    const bs = old.bracket && Array.isArray(old.bracket.slots) ? old.bracket.slots.length : 0;
    if (mode === "tournament" && bs >= 2 && (bs & (bs - 1)) === 0) {
      ev.bracket = {
        slots: old.bracket.slots.map((x) => (x && entryIds.has(String(x)) ? String(x) : null)),
        results: old.bracket.results && typeof old.bracket.results === "object" ? old.bracket.results : {},
        seeds: old.bracket.seeds && typeof old.bracket.seeds === "object" ? old.bracket.seeds : {},
      };
    }
    // 練習試合
    const pr = old.practice && typeof old.practice === "object" ? old.practice : {};
    const tol = parseInt(pr.tol, 10);
    const idsAll = pids;
    const side = (arr, n) =>
      Array.from({ length: n }, (_, i) => {
        const id = Array.isArray(arr) ? arr[i] : null;
        return id && idsAll.has(String(id)) ? String(id) : null;
      });
    const seenP = new Set();
    const addPair = ([a, b]) => {
      a = String(a);
      b = String(b);
      if (!a || !b || a === b || !idsAll.has(a) || !idsAll.has(b) || seenP.has(a) || seenP.has(b)) return;
      seenP.add(a);
      seenP.add(b);
      ev.pairs.push({ id: uid(), a, b, level: null });
    };
    if (mode === "practice") {
      (Array.isArray(pr.locked) ? pr.locked : []).forEach((x) => Array.isArray(x) && addPair(x));
      (Array.isArray(pr.pairs) ? pr.pairs : []).forEach((x) => Array.isArray(x) && addPair(x));
      ev.practice = {
        tol: Number.isNaN(tol) ? 1 : clamp(tol, 0, RANK_MAX - 1),
        avoidSchool: pr.avoidSchool !== false,
        pairMode: pr.pairMode === "fixed" ? "fixed" : "rotate",
        kind: pr.kind === "doubles" ? "doubles" : "singles",
        dayOff: (Array.isArray(pr.dayOff) ? pr.dayOff : [])
          .filter((x) => x && idsAll.has(String(x.id)))
          .map((x) => ({
            id: String(x.id),
            from: x.fromId
              ? Math.max(
                  0,
                  (pr.rounds || []).findIndex((r) => r.id === x.fromId)
                )
              : Math.max(0, parseInt(x.from, 10) || 0),
          })),
        rounds: (Array.isArray(pr.rounds) ? pr.rounds : [])
          .filter((r) => r && typeof r === "object")
          .map((r) => {
            const kind = r.kind === "doubles" ? "doubles" : "singles",
              n = kind === "doubles" ? 2 : 1;
            return {
              id: String(r.id || uid()),
              day: clamp(parseInt(r.day, 10) || 1, 1, 30),
              kind,
              fixed: kind === "doubles" && !!r.fixed,
              rest: [...new Set((Array.isArray(r.rest) ? r.rest : []).map(String).filter((id) => idsAll.has(id)))],
              matches: (Array.isArray(r.matches) ? r.matches : [])
                .filter((m) => m && typeof m === "object")
                .map((m) => ({
                  id: String(m.id || uid()),
                  a: side(m.a, n),
                  b: side(m.b, n),
                  g: (Array.isArray(m.g) ? m.g : [])
                    .slice(0, 3)
                    .map((x) => [numOrNull(x && x[0]), numOrNull(x && x[1])]),
                  win: m.win === "a" || m.win === "b" ? m.win : null,
                })),
            };
          }),
      };
      // 1ゲーム時代の練習試合: 3ゲームマッチ(15点)に一度だけ切り替える
      if (!pr.fmt3b && ev.games !== 3) {
        const ms = ev.practice.rounds.flatMap((r) => r.matches);
        const realPts = ms.some((m) => m.g.some((x) => (x[0] || 0) > 2 || (x[1] || 0) > 2));
        ms.forEach((m) => {
          const x = m.g[0];
          const done = x && x[0] != null && x[1] != null && x[0] !== x[1];
          if (done) m.win = x[0] > x[1] ? "a" : "b";
          if (!done || Math.max(x[0], x[1]) <= 2) m.g = [];
          else m.g = [x];
        });
        ev.games = 3;
        if (!realPts) ev.points = 15;
      }
    }
    ev.legacy = { v: 1 }; // 移し替え済みの印
    return normalize2(ev);
  }
  /* v2 を整える(壊れた参照を捨てる)。何度かけても同じ結果 */
  function normalize2(ev) {
    const base = blankEvent();
    const e = Object.assign(base, ev);
    e.v = SCHEMA;
    // リーグ戦の「次の日」: 何日目か・前の日までに当たった組
    if (Array.isArray(e.pastPairs)) e.pastPairs = e.pastPairs.filter((x) => typeof x === "string").slice(0, 20000);
    else delete e.pastPairs;
    if (e.dayNo != null) e.dayNo = clamp(parseInt(e.dayNo, 10) || 1, 1, 5);
    // 大会運営: どの大会の種目か(大会ごとにまとめて見せる)。cat は種目名(例: 男子シングルス)
    if (e.taikai && typeof e.taikai === "object" && typeof e.taikai.id === "string" && e.taikai.id)
      e.taikai = { id: e.taikai.id.slice(0, 40), name: String(e.taikai.name || "").slice(0, 60), venue: String(e.taikai.venue || "").slice(0, 60) };
    else delete e.taikai;
    if (e.taikai) e.cat = String(e.cat || "").slice(0, 30);
    else delete e.cat;
    e.tFifth = !!e.tFifth;
    // 練習試合の1試合の目安(分)。選手の画面の「何分後に呼ばれるか」に使う。なければ点数・ゲーム数から
    if (!(Number.isInteger(e.matchMin) && e.matchMin >= 3 && e.matchMin <= 90)) delete e.matchMin;
    if (e.drawPri) e.drawPri = drawPriOf(e);
    // コート番号(e.ct)と試合中(e.lv)。リーグ戦・トーナメント
    const ctIn = e.ct && typeof e.ct === "object" ? e.ct : {};
    e.ct = {};
    Object.keys(ctIn).slice(0, 4000).forEach((k) => {
      const v = courtName(ctIn[k]);
      if (v) e.ct[k] = v;
    });
    const lvIn = e.lv && typeof e.lv === "object" ? e.lv : {};
    e.lv = {};
    Object.keys(lvIn).slice(0, 4000).forEach((k) => {
      if (typeof lvIn[k] === "boolean") e.lv[k] = lvIn[k];
    });
    // 審判用紙を刷った印(試合の鍵 → 刷ったときの対戦の中身の短い印)。まだ刷っていなければ持たない
    const spIn = e.ssp && typeof e.ssp === "object" && !Array.isArray(e.ssp) ? e.ssp : {};
    delete e.ssp;
    Object.keys(spIn).slice(0, 4000).forEach((k) => {
      if (typeof spIn[k] === "string" && /^[0-9a-z]{1,12}$/.test(spIn[k])) (e.ssp = e.ssp || {})[k] = spIn[k];
    });
    e.maxPerDay = 99; /* 1人1日の上限は使わない(前のデータの 6 なども外す) */
    e.mode = ["league", "tournament", "practice"].includes(e.mode) ? e.mode : "league";
    e.type = e.mode !== "practice" && (e.type === "doubles" || e.type === "team") ? e.type : "singles";
    if (e.type === "team") {
      e.teamFmt = TEAM_FMT[e.teamFmt] ? e.teamFmt : "1d2s";
      e.subGames = e.subGames === 1 ? 1 : 3;
      if (!e.tie || typeof e.tie !== "object") e.tie = {};
      // 試合の順番を正式な順に直した(2026-12)。前の版でしまった試合は、名前(単1・複1…)で新しい並びに移す
      if (e.teamOrd !== 2) {
        const oldO = TEAM_FMT_V1[e.teamFmt] || TEAM_FMT[e.teamFmt].order,
          newO = TEAM_FMT[e.teamFmt].order;
        Object.values(e.tie).forEach((t) => {
          if (!t || !Array.isArray(t.subs)) return;
          const old = t.subs;
          t.subs = newO.map((k) => old[oldO.indexOf(k)] || {});
        });
        e.teamOrd = 2;
      }
      if (!e.teamLv || typeof e.teamLv !== "object") e.teamLv = {};
    } else {
      delete e.teamFmt;
      delete e.tie;
    }
    e.games = e.games === 3 ? 3 : 1;
    e.points = [11, 15, 21].includes(e.points) ? e.points : 21;
    if (e.noDeuce !== true) delete e.noDeuce;
    e.players = (Array.isArray(e.players) ? e.players : [])
      .filter((p) => p && p.id)
      .map((p) => ({
        id: String(p.id),
        name: String(p.name || "").replace(/[\u3000\s]+/g, " ").trim(), // 全角の空白も半角1つにそろえる
        ...(p.kana ? { kana: String(p.kana).slice(0, 40) } : {}),
        ...(p.gender === "m" || p.gender === "f" ? { gender: p.gender } : {}),
        school: String(p.school || ""),
        level: clamp(parseInt(p.level, 10) || 3, 1, RANK_MAX),
        single: !!p.single,
        grade: gradeFix(p.grade),
        pref: String(p.pref || ""),
        block: String(p.block || ""),
        ...(p.rid ? { rid: String(p.rid) } : {}),
        ...(p.by ? { by: String(p.by) } : {}), // コーチ(ほかの学校の顧問・コーチ)が入れた人
      }));
    /* 団体戦の学校ランク(2026-12-21): 選手1人ずつのランクは使わなくなった。前の版で、学校ランクを決めずに
       選手のランクから自動で決まっていたチームは、その値(上位3人の平均を四捨五入)を学校ランクとして残す */
    if (e.type === "team" && e.teamLvV !== 2) {
      teamEntries({ ...e, teamLvV: 1 }).forEach((t) => {
        if (!(t.id in e.teamLv) && t.level !== 3) e.teamLv[t.id] = clamp(Math.round(t.level), 1, RANK_MAX);
      });
      e.teamLvV = 2;
    }
    const pids = new Set(e.players.map((p) => p.id)),
      used = new Set();
    e.pairs = (Array.isArray(e.pairs) ? e.pairs : [])
      .filter(
        (x) =>
          x &&
          x.id &&
          pids.has(x.a) &&
          pids.has(x.b) &&
          x.a !== x.b &&
          !used.has(x.a) &&
          !used.has(x.b) &&
          used.add(x.a) &&
          used.add(x.b)
      )
      .map((x) => {
        // 前の版で「2人の平均」にしていたペアは、そのときの値(四捨五入)をペアのランクとして固定する
        let lv = x.level;
        if (lv == null) {
          const A = e.players.find((p) => p.id === x.a),
            B = e.players.find((p) => p.id === x.b);
          lv = A && B ? (A.level + B.level) / 2 : 3;
        }
        return { id: String(x.id), a: x.a, b: x.b, level: clamp(Math.round(Number(lv)) || 3, 1, RANK_MAX) };
      });
    /* ペアに入っている人に、シングルスで出る印が残っていたら外す(前の版で、自動でペアを作ると残っていた) */
    {
      const inP = new Set(e.pairs.flatMap((x) => [x.a, x.b]));
      e.players.forEach((p) => {
        if (inP.has(p.id)) p.single = false;
      });
    }
    const eids = new Set(entries(e).map((x) => x.id));
    e.leagues = (Array.isArray(e.leagues) ? e.leagues : []).map((l) => ({
      id: String(l.id || uid()),
      ids: (l.ids || []).filter((id) => eids.has(id)),
      ...(l.lot && typeof l.lot === "object" && !Array.isArray(l.lot) ? { lot: l.lot } : {}),
    }));
    const pr = e.practice || {};
    e.practice = Object.assign(blankEvent().practice, pr);
    e.practice.rounds = (e.practice.rounds || [])
      .map((r) => ({
        ...r,
        day: clamp(parseInt(r.day, 10) || 1, 1, 30),
        rest: (r.rest || []).filter((id) => pids.has(id)),
      }))
      .sort((a, b) => a.day - b.day); // 日の順にそろえる(同じ日の中の順番は変えない)
    // 会場(同じ日を会場ごとに分ける)。1日に4つまで。選手はその日1つの会場だけ
    {
      const seenV = new Set(),
        perDay = {};
      const vs = (Array.isArray(e.practice.venues) ? e.practice.venues : [])
        .filter((v) => v && typeof v === "object" && typeof v.id === "string" && v.id && !seenV.has(v.id) && seenV.add(v.id))
        .map((v) => ({
          id: v.id.slice(0, 40),
          day: clamp(parseInt(v.day, 10) || 1, 1, 30),
          name: venueText(v.name),
          ids: [...new Set((Array.isArray(v.ids) ? v.ids : []).map(String).filter((id) => pids.has(id)))],
        }))
        .filter((v) => (perDay[v.day] = (perDay[v.day] || 0) + 1) <= VENUE_MAX);
      const taken = {};
      vs.forEach((v) => {
        const t = taken[v.day] || (taken[v.day] = new Set());
        v.ids = v.ids.filter((id) => !t.has(id) && t.add(id)); // 2つの会場に入っていたら、前の会場だけ
      });
      if (vs.length) e.practice.venues = vs;
      else delete e.practice.venues;
      e.practice.rounds.forEach((r) => {
        if (typeof r.vn !== "string" || !vs.some((v) => v.id === r.vn && v.day === r.day)) delete r.vn;
      });
    }
    // いない選手・ペアのidが、試合の側・トーナメントの枠・結果に残っていたら掃除する(選手を消したあとの取りこぼし)
    e.practice.rounds.forEach((r) =>
      r.matches.forEach((m) => {
        m.a = m.a.map((x) => (x && !pids.has(x) ? null : x));
        m.b = m.b.map((x) => (x && !pids.has(x) ? null : x));
      })
    );
    if (e.bracket && Array.isArray(e.bracket.slots))
      e.bracket.slots = e.bracket.slots.map((x) => (x && !eids.has(x) ? null : x));
    if (e.seeds && typeof e.seeds === "object")
      Object.keys(e.seeds).forEach((k) => {
        if (!eids.has(k)) delete e.seeds[k];
      });
    if (e.results && typeof e.results === "object")
      Object.keys(e.results).forEach((k) => {
        if (!k.split("__").every((x) => eids.has(x))) delete e.results[k];
      });
    return e;
  }

  return {
    esc,
    hm,
    GRADE_HIGH_FIRST,
    gradeOrd,
    gradeLabel,
    gradeFix,
    gradeParse,
    genderParse,
    genderLabel,
    RANK_MAX,
    LETTERS,
    clamp,
    clone,
    uid,
    to5,
    today,
    rng,
    shuffle,
    keyOf,
    isEmptyGames,
    setSingle,
    oneDraw,
    memo,
    playerMap,
    pairMap,
    pairOfPlayer,
    partnerOf,
    schoolsOf,
    pairLevel,
    pairRank,
    matchKey,
    gameOver,
    roundNo,
    roundTitle,
    venuesOf,
    vnOf,
    sameSheet,
    playerVenue,
    venueMembers,
    venueName,
    venueText,
    sheetLabel,
    VENUE_MAX,
    VENUE_NAME_MAX,
    roundHalf,
    isCrossSchool,
    makePair,
    removePair,
    isDbl,
    entries,
    entryMap,
    unpairedPlayers,
    unitWord,
    letter,
    dupCost,
    planSizes,
    faces,
    frameOf,
    frameLeft,
    buildFrame,
    fillFrame,
    groupSizesFor,
    autoAssign,
    leagueIndexOf,
    unassigned,
    moveToLeague,
    roundRobin,
    matchCount,
    dayCount,
    splitDays,
    gamesOf,
    setScore,
    setWo,
    setCut,
    cutOf,
    setWin,
    TEAM_FMT,
    isTeam,
    teamOrder,
    subName,
    tieOf,
    tieSetScore,
    tieSetWo,
    tieSetPlayers,
    tieGames,
    tieSync,
    tieSyncAny,
    gN,
    needOf,
    woOf,
    winOf,
    outcomeOf,
    outcome,
    extraGame,
    gameWarn,
    gameDone,
    scoreProblem,
    scoreCap,
    cleanResult,
    standings,
    diffHeads,
    diffVals,
    tieRuleText,
    setLot,
    nextDayGroups,
    rankTiers,
    seedPositions,
    drawRanks,
    drawPriOf,
    drawOffOf,
    rankSeeds,
    DRAW_LABEL,
    roundName,
    bracketEntries,
    buildBracket,
    bracketState,
    bracketMatches,
    findNode,
    setBScore,
    setBWo,
    setBCut,
    setBWin,
    swapSlots,
    drawUse,
    dropFromDraw,
    genMixed,
    PRIO_KEYS,
    PRIO_FLAG,
    PRIO_ON,
    prioList,
    prioWeights,
    sideIds,
    sideLevel,
    pOutcome,
    pLiveElsewhere,
    mergeShared,
    structKey,
    pPlaced,
    pHistory,
    pMatchCost,
    tempPairs,
    autoPairs,
    autoPairable,
    keptAt,
    genRound,
    partnerCandidates,
    pCum,
    pIssues,
    pStats,
    pFull,
    pairStats,
    totals,
    SCHEMA,
    COURT_MAX,
    courtName,
    courtLabel,
    courtCall,
    courtNo,
    ctCls,
    matchMinOf,
    etaPractice,
    etaText,
    blankEvent,
    migrate,
    normalize2,
  };
})();
if (typeof module !== "undefined") module.exports = Core;
