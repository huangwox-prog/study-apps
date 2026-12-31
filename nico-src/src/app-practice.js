/* ============================================================
   にこシステム 画面 (app-practice) — 練習試合(回転の作成・組み直し・ドラッグ・点数)と、画面の操作のつなぎ
   ============================================================ */
(() => {
  "use strict";
  const { clamp, uid, playerMap } = Core;
  const App = window.App,
    { A, Ch, F, ui, esc, $, lvTxt } = App;
  const ev = App.ev,
    commit = App.commit,
    render = App.render,
    toast = App.toast,
    pn = App.pn,
    pnr = App.pnr,
    rbp = App.rbp;
  Object.assign(ui, {
    pCardsOpen: true,
    pOpen: null,
    pView: "sheet",
    pSort: "all",
    nextDay: null,
    nextRest: [],
    pPlayer: null,
    pPair: null,
    ask: null,
  });

  /* 組み方の優先順位:項目のカードを上から並べる(上ほど優先)。つかんで動かす・▲▼で動かす・チェックで使う/使わない */
  const PRIO_INFO = {
    fresh: ["前に当たった組み合わせを避ける", "同じ相手・同じ組が続くのを、なるべく避けます"],
    school: ["別の学校の人と当てる", "同じ学校どうしを避けて、まだ当たっていない学校の人を先に選びます"],
    level: ["ランクが近い人と当てる", "ランクの差が小さい相手に当てます"],
    grade: ["近い学年どうしで組む", "学年が入っている人だけ、学年の近い相手に当てます"],
    pref: ["同じ県どうしを避ける", "県が入っている人だけ、同じ県どうしを避けます"],
    block: ["同じ地区どうしを避ける", "地区が入っている人だけ、同じ地区どうしを避けます"],
  };
  const prioOn = (e, k) => Core.PRIO_ON[k](e.practice);
  /* 画面の並び:使う項目を上にまとめ、使わない項目は下に分ける(使わない項目は計算に関係しないので、並びを変えても組み方は同じ) */
  const prioShown = (o) => {
    const l = Core.prioList(o);
    return l.filter((k) => Core.PRIO_ON[k](o)).concat(l.filter((k) => !Core.PRIO_ON[k](o)));
  };
  function prioHTML(e) {
    const o = e.practice,
      list = prioShown(o),
      cur = o.tol,
      firstOff = list.findIndex((k) => !prioOn(e, k));
    let no = 0;
    const cards = list
      .map((k, i) => {
        const on = prioOn(e, k),
          [t, d] = PRIO_INFO[k];
        return `${i === firstOff ? `<li class="prio-sep">使わない項目(チェックを入れると、使う項目のいちばん下に入ります)</li>` : ""}<li class="prio-card ${esc(on ? `step-${Math.min(no + 1, 4)}` : "is-off")}" data-drag="prio" data-drag-id="${esc(k)}" data-drag-label="${esc(t)}" data-drop="prio" data-drop-id="${esc(k)}">
      <span class="grip" aria-hidden="true">⠿</span><span class="prio-no">${on ? `<b>${++no}</b><small>${no === 1 ? "最優先" : "番目"}</small>` : "<small>使わない</small>"}</span>
      <label class="check prio-main"><input type="checkbox" data-change="p-prio-on" data-key="${esc(k)}" ${on ? "checked" : ""}><span><b>${t}</b><br><span class="faint">${d}</span></span></label>
      <span class="prio-mv">${on ? `<button class="icon-btn" data-action="prio-mv" data-k="${esc(k)}" data-d="-1" ${i === 0 ? "disabled" : ""} aria-label="${esc(t)} を上へ">▲</button><button class="icon-btn" data-action="prio-mv" data-k="${esc(k)}" data-d="1" ${i === (firstOff < 0 ? list.length : firstOff) - 1 ? "disabled" : ""} aria-label="${esc(t)} を下へ">▼</button>` : ""}</span></li>`;
      })
      .join("");
    const tols = [...new Set([0, 1, 2, cur])].filter((k) => k >= 0 && k <= Core.RANK_MAX - 1).sort((a, b) => a - b);
    const tolOpts = tols
      .map(
        (k) =>
          `<option value="${esc(k)}" ${cur === k ? "selected" : ""}>${k === 0 ? "前後0まで(同じランクだけ)" : `前後${k}まで`}</option>`
      )
      .join("");
    return `<div class="field prio"><div class="prio-title"><strong>組むときの優先順位</strong><small>上ほど優先。<span class="prio-grab">つかむか </span>▲▼ で並べかえます</small></div><div class="prio-wrap"><div class="prio-axis" aria-hidden="true"><b>優先<br>高</b><i></i><b>低</b></div><ol class="prio-list">${cards}</ol></div></div>
    <div class="settings"><label class="field"><span>ランク差の上限</span><select class="select" data-change="p-tol">${tolOpts}</select></label>
    <div class="field"><span>かぶりをなくす範囲</span><div class="rds" role="radiogroup" aria-label="かぶりをなくす範囲">${[
      ["day", "その日の回転だけ"],
      ["all", "全部の日"],
    ]
      .map(([v, t]) => {
        const on = (o.repeatScope === "day" ? "day" : "all") === v;
        return `<label class="rd ${on ? "on" : ""}"><input type="radio" name="repeat-scope" value="${esc(v)}" data-change="p-scope" ${on ? "checked" : ""}>${t}</label>`;
      })
      .join("")}</div></div></div>
    <label class="check" title="ランク5が少人数のときなどに、同じ相手ばかりになるのを防ぎます"><input type="checkbox" data-change="p-opt" data-key="widenTol" ${o.widenTol ? "checked" : ""} ${prioOn(e, "fresh") ? "" : "disabled"}>同じ相手が続きそうなときは、ランク差の上限を超えて、違う相手に当てる</label>`;
  }
  const rById = (e, id) => e.practice.rounds.find((r) => r.id === id);
  const mixedLabel = (r) => {
    const d = r.matches.some((m) => m.a.length === 2),
      s = r.matches.some((m) => m.a.length === 1);
    return d && !s ? "ダブルス" : s && !d ? "シングルス" : "シングルス+ダブルス";
  }; // 実際の中身に合わせる(全部ダブルスなら「ダブルス」)
  const kindLabel = (r) =>
    r.kind === "mixed"
      ? mixedLabel(r)
      : r.kind === "doubles"
        ? r.fixed
          ? "ダブルス(ペア固定)"
          : "ダブルス(毎回組み替え)"
        : "シングルス";
  const nextKindOf = (e) =>
    e.practice.kind === "doubles" ? (e.practice.pairMode === "fixed" ? "fixed" : "rotate") : "singles";
  const restAll = (e, r, ri) => [...new Set([...r.rest, ...Core.keptAt(e, ri)])];
  const isKept = (e, id, ri) => Core.keptAt(e, ri).includes(id);
  /* 次に作る回転で休む人(前の回転で「次も抜く」を押した人のうち、名簿でダブルス・シングルスになっている人) */
  const keptNext = (e) => {
    const here = Core.venueMembers(e, curDay(e), curVn(e));
    return Core.keptAt(e, insertAt(e, curDay(e))).filter((id) => {
      const p = playerMap(e)[id];
      return p && (!here || here.has(id)) && playMode(e, p) !== "out";
    });
  };
  const matchById = (e, mid) => {
    for (const r of e.practice.rounds) {
      const m = r.matches.find((x) => x.id === mid);
      if (m) return [r, m];
    }
    return [null, null];
  };

  /* コート名(8文字まで。例 A3・1コート・第2コート)。全角英数は半角に、英字は大文字にそろえる。打っている途中で画面は作り直さない(入力が切れないように) */
  const courtText = (v) => Core.courtName(v);
  /* 同じ回転で、同じコート番号を使っている試合の番号(1から) */
  const courtDup = (r, m) =>
    m.ct ? r.matches.map((x, i) => (x !== m && x.ct === m.ct ? i + 1 : 0)).filter(Boolean) : [];
  const markDup = (r) =>
    r.matches.forEach((x) =>
      document
        .querySelectorAll(`input.court-in[data-m="${x.id}"]`)
        .forEach((n) => n.classList.toggle("dup", courtDup(r, x).length > 0))
    );
  function setCourt(t, done) {
    const [r, m] = matchById(ev(), t.dataset.m);
    if (!m) return;
    m.ct = courtText(t.value);
    if (done) t.value = m.ct;
    document.querySelectorAll(`input.court-in[data-m="${m.id}"]`).forEach((n) => {
      if (n !== t) n.value = m.ct;
      n.classList.toggle("ct-long", !!Core.ctCls(m.ct)); // 長い名前は欄を広げる(対戦表と試合カードの両方)
    }); // 対戦表と試合カードの欄をそろえる
    commit();
    if (r) markDup(r);
    if (done && r && courtDup(r, m).length)
      toast(`${Core.courtLabel(m.ct)}は重複しています(この回転の${courtDup(r, m).join("・")}番の試合でも使っています)`);
  }
  /* 組み直しても、コートは番号の位置に残す */
  const keepCourts = (before, after) =>
    after.forEach((m, i) => {
      if (before[i] && before[i].ct) m.ct = before[i].ct;
    });

  /* ---------- 日ごとのシート ---------- */
  const daysOf = (e) => [...new Set(e.practice.rounds.map((r) => r.day))].sort((a, b) => a - b);
  const DAY_TABS = 5; // 日は5日目まで。前のデータにそれより後の日があれば、その日も出す
  const lastDay = (e) => {
    const ds = daysOf(e);
    return ds.length ? ds[ds.length - 1] : 0;
  };
  /* 上に出す日の数。最初は1日目だけ。「＋」で足した日と、回転がある日までを出す(足しただけで回転のない日は、開き直すと消える) */
  const shownDays = (e) =>
    Math.max(1, lastDay(e), (ui.dayMax || {})[e.id] || 0, ...((e.practice.venues || []).map((v) => v.day))); // 会場を分けた日は、回転がまだなくても出す
  function curDay(e) {
    const sel = (ui.daySel || {})[e.id];
    return sel && sel <= shownDays(e) ? sel : lastDay(e) || 1;
  }
  const setDay = (e, d, vn) => {
    (ui.daySel || (ui.daySel = {}))[e.id] = d;
    if (vn !== undefined) (ui.vnSel || (ui.vnSel = {}))[e.id] = vn;
  };
  /* 会場を分けた日の、いま見ている会場(分けていない日は "") */
  function curVn(e) {
    const vs = Core.venuesOf(e, curDay(e)),
      sel = (ui.vnSel || {})[e.id];
    return vs.length ? (vs.some((v) => v.id === sel) ? sel : vs[0].id) : "";
  }
  const curSheet = (e) => ({ day: curDay(e), vn: curVn(e) });
  const inSheet = (e, r) => Core.sameSheet(e, r, curSheet(e));
  App.pSheet = curSheet;
  /* day の回転を足す位置(回転は日の順に並べておく)。「次も抜く」の開始位置もずらす */
  const insertAt = (e, day) => e.practice.rounds.filter((r) => r.day <= day).length;
  function addRound(e, at, r) {
    if (at < e.practice.rounds.length)
      e.practice.dayOff.forEach((x) => {
        if (x.from >= at) x.from++;
      });
    e.practice.rounds.splice(at, 0, r);
    setDay(e, r.day, Core.vnOf(e, r) || undefined);
  }
  function dayTabsHTML(e) {
    const cur = curDay(e),
      shown = shownDays(e),
      all = Array.from({ length: shown }, (_, i) => i + 1);
    const del = /^dday:\d+$/.test(ui.confirm || "") ? Number(ui.confirm.slice(5)) : 0,
      delN = del ? e.practice.rounds.filter((r) => r.day === del).length : 0;
    const ask = del
      ? `<div class="confirm"><b>${del}日目を消します。</b><span>${delN ? `この日の回転 ${delN}つと、入れた結果も消えます。` : ""}${Core.venuesOf(e, del).length ? "この日の会場の分け方も消えます。" : ""}${lastDay(e) > del ? `${del + 1}日目から後は、1つ前の日にくり上がります。` : ""}</span><button class="btn btn-del btn-sm" data-action="day-del-yes" data-d="${esc(del)}">消す</button><button class="btn btn-ghost btn-sm" data-action="cancel">やめる</button></div>`
      : "";
    const cvn = curVn(e),
      cvs = Core.venuesOf(e, cur),
      canVn = e.players.length && cvs.length < Core.VENUE_MAX;
    // 上の段: 日のタブ(会場を分けた日も1つ)。下の段: 会場を分けた日だけ、その日の会場のタブ(しだ 12/25「日ごとにまとめる」)
    const dayTabs = all
      .map((d) => {
        const n = e.practice.rounds.filter((r) => r.day === d).length,
          nv = Core.venuesOf(e, d).length;
        return `<span class="day-wrap"><button role="tab" aria-selected="${d === cur}" class="day-tab ${d === cur ? "on" : ""} ${n ? "" : "empty-day"}" data-action="day-sel" data-d="${esc(d)}">${d}日目${nv ? `<small class="vn-count-tag">${nv}会場</small>` : ""}${n ? `<small>${n}回転</small>` : ""}</button></span>`;
      })
      .join("");
    const addDay = shown < DAY_TABS ? `<button class="day-add day-add-txt" data-action="day-add" aria-label="${esc(shown + 1)}日目を追加" title="${esc(shown + 1)}日目を追加">＋ ${shown + 1}日目</button>` : "";
    const addVn = canVn ? `<button class="day-add day-add-txt" data-action="${cvs.length ? "vn-add" : "vn-split"}" title="${esc(cur)}日目に会場を足す">＋ 会場</button>` : "";
    const vnRow = cvs.length
      ? `<p class="vn-row-label" id="vn-row-label">${cur}日目の会場</p><div class="day-tabs vn-tabs" role="tablist" aria-labelledby="vn-row-label">${cvs
          .map((v, i) => {
            const n = e.practice.rounds.filter((r) => r.day === cur && Core.vnOf(e, r) === v.id).length,
              on = v.id === cvn;
            return `<span class="day-wrap vn-wrap"><button role="tab" aria-selected="${esc(on)}" class="day-tab vn-tab ${on ? "on" : ""} ${n ? "" : "empty-day"}" data-action="day-sel" data-d="${esc(cur)}" data-vn="${esc(v.id)}" title="${esc(Core.venueName(v, i))}"><span class="vn-name">${esc(Core.venueName(v, i))}</span>${n ? `<small>${n}回転</small>` : ""}</button></span>`;
          })
          .join("")}<span class="day-adds">${addVn}</span></div>`
      : "";
    /* 日を消すのは、いま選んでいる日だけ。チップの角の小さな「×」ではなく、字のボタン(しだ 12/28 言葉をそろえる) */
    const delDay = cur > 1 ? `<button class="day-add day-add-txt day-del-txt" data-action="day-del" data-d="${esc(cur)}">${esc(cur)}日目を消す</button>` : "";
    const tabs = `<div class="day-tabs" role="tablist" aria-label="日の切り替え">${dayTabs}<span class="day-adds">${addDay}${cvs.length ? "" : addVn}${delDay}</span></div>${vnRow}`;
    /* その日(会場)の回転が2つ以上なら、回転へ飛ぶボタンの列を足す。押すとその回転の始まりへ。いまいる回転が青くなる(スクロールで付け替え)。
       いちばん後ろの回転に「いま」。最後に「＋ 次の回転」(作るところへ)。選手用の画面の回転のバーと同じ見た目(しだ 12/28「3OK」) */
    const sheetRis = e.practice.rounds.map((r, ri) => ri).filter((ri) => inSheet(e, e.practice.rounds[ri]));
    const rRow =
      sheetRis.length >= 2
        ? `<div class="day-tabs p-rtabs" role="navigation" aria-label="回転へ移る">${sheetRis
            .map((ri, k) => {
              const r = e.practice.rounds[ri],
                n = r.matches.length,
                dn = r.matches.filter((m) => Core.pOutcome(e, m).winner).length,
                now = k === sheetRis.length - 1;
              return `<span class="day-wrap"><button type="button" class="day-tab ${now ? "is-now" : ""}" data-action="p-rjump" data-r="${esc(r.id)}">${Core.roundNo(e, ri)}回転目<small>${now ? "いま · " : ""}${dn}/${n}終了</small></button></span>`;
            })
            .join("")}<span class="day-wrap"><button type="button" class="day-tab p-rnew" data-action="p-rjump" data-r="">＋ 次の回転<small>作る</small></button></span></div>`
        : "";
    /* 日が2つ以上か会場を分けた日か回転が2つ以上は、上に残すバーに(選手用の画面の切り替えバーと同じ。しだ 12/28) */
    return `${shown > 1 || cvs.length || rRow ? `<div class="p-dbar">${tabs}${rRow}</div>` : tabs}${ask}${venueBarHTML(e, cur)}`;
  }
  /* 会場を分けた日: いま見ている会場の名前を、対戦のタブでも変えられる。行き先は選手のタブの欄で */
  function venueBarHTML(e, day) {
    const vs = Core.venuesOf(e, day);
    if (!vs.length) return "";
    const cvn = curVn(e),
      i = Math.max(0, vs.findIndex((v) => v.id === cvn)),
      v = vs[i];
    return `<div class="vn-bar"><label class="field vn-name-in"><span>この会場の名前</span><input class="input" id="vn-bar-name" data-change="vn-name" data-vn="${esc(v.id)}" value="${esc(v.name || "")}" maxlength="${Core.VENUE_NAME_MAX}" placeholder="会場${esc(i + 1)}(例: 第1体育館)" autocomplete="off"></label><button class="link-btn" data-action="side-venues">だれがどの会場に行くかを決める</button></div>`;
  }

  /* ---------- 会場(同じ日を会場ごとに分ける。にこ先生 12/25) ---------- */
  const VN_PH = "例: 第1体育館";
  /* withMate: ペアの相手もいっしょに移す(相手を勝手に動かさない。しだ 12/25) */
  function setVenue(e, day, pid, vn, withMate) {
    const vs = Core.venuesOf(e, day);
    if (!vs.length) return;
    [pid, withMate ? Core.partnerOf(e, pid) : null].filter(Boolean).forEach((id) => {
      vs.forEach((v) => (v.ids = (v.ids || []).filter((x) => x !== id)));
      const t = vs.find((v) => v.id === vn) || vs[0];
      t.ids.push(id);
    });
  }
  /* 選手のタブの「登録」の一覧の上に出す(しだの希望 12/25)。日を選んで、会場の名前と、学校ごとに行く会場を決める */
  function venueHTML(e) {
    const day = curDay(e),
      vs = Core.venuesOf(e, day),
      shown = shownDays(e);
    const dayPick =
      shown > 1
        ? `<div class="seg vn-days" role="group" aria-label="日を選ぶ">${Array.from({ length: shown }, (_, k) => k + 1)
            .map((d) => `<button class="${d === day ? "on" : ""}" data-action="vn-day" data-d="${esc(d)}">${d}日目${Core.venuesOf(e, d).length ? `<small>(${Core.venuesOf(e, d).length}会場)</small>` : ""}</button>`)
            .join("")}</div>`
        : "";
    const anyVn = !!(e.practice.venues && e.practice.venues.length),
      folded = !!(ui.vnFold || {})[e.id];
    if (!vs.length)
      return `<details class="card more vn-card" ${!folded && (anyVn || ui.vnOpen === `${e.id}:${day}`) ? "open" : ""}><summary data-action="vn-fold"><b>会場を分ける</b> <span class="faint">同じ日に体育館が2つ以上あるとき</span></summary><div class="stack" style="margin-top:8px">${dayPick}<p class="faint" style="margin:0">分けると、「対戦」のタブの日の下に会場のタブが出て、会場ごとに試合を組めます。</p><div class="row"><button class="btn btn-secondary btn-sm" data-action="vn-split">${day}日目を会場ごとに分ける</button></div></div></details>`;
    const cnt = (v) => e.players.filter((p) => Core.playerVenue(e, day, p.id) === v.id).length,
      rn = (v) => e.practice.rounds.filter((r) => r.day === day && Core.vnOf(e, r) === v.id).length;
    const opts = (cur) =>
      vs.map((v, i) => `<option value="${esc(v.id)}" ${cur === v.id ? "selected" : ""}>${esc(Core.venueName(v, i))}</option>`).join("");
    const names = vs
      .map(
        (v, i) =>
          `<div class="vn-row"><label class="field"><span>会場${i + 1}の名前</span><input class="input" id="vn-name-${esc(v.id)}" data-change="vn-name" data-vn="${esc(v.id)}" value="${esc(v.name || "")}" maxlength="${Core.VENUE_NAME_MAX}" placeholder="${VN_PH}" autocomplete="off"></label><span class="faint vn-count">${cnt(v)}人・${rn(v)}回転</span>${vs.length > 1 ? `<button class="btn btn-ghost btn-sm" data-action="vn-del" data-vn="${esc(v.id)}">この会場を消す</button>` : ""}</div>`
      )
      .join("");
    // 1人ずつ、どの会場へ行くか(同じ学校でも分かれることがある。しだ 12/25)。学校ごとに「全員をこの会場に」も
    const bySch = new Map();
    e.players.forEach((p) => {
      const k = (p.school || "").trim();
      (bySch.get(k) || bySch.set(k, []).get(k)).push(p);
    });
    const schs = [...bySch.keys()].sort((a, b) => (a || "\uffff").localeCompare(b || "\uffff", "ja"));
    const vnBtns = (cur, attrs, label) =>
      `<div class="seg vn-seg" role="group" aria-label="${esc(label)}">${vs
        .map((v, i) => `<button class="${cur === v.id ? "on" : ""}" ${attrs} data-vn="${esc(v.id)}" aria-pressed="${cur === v.id}">${esc(Core.venueName(v, i))}</button>`)
        .join("")}</div>`;
    const rows = schs
      .map((k) => {
        const ps = bySch.get(k),
          sk = esc(k);
        const allBtns = vs
          .map(
            (v, i) =>
              `<button class="btn btn-ghost btn-sm" data-action="vn-school" data-sch="${sk}" data-vn="${esc(v.id)}">全員を${esc(Core.venueName(v, i))}に</button>`
          )
          .join("");
        return `<tr class="school-head ${esc(SCcls(e, k))}"><td colspan="2"><b>${esc(k || "学校なし")}</b> <span class="faint">${ps.length}人</span><div class="vn-all">${allBtns}</div></td></tr>${ps
          .map(
            (p) =>
              `<tr><td class="c-name">${esc(p.name || "(名前なし)")}</td><td>${vnBtns(Core.playerVenue(e, day, p.id), `data-action="vn-player" data-id="${esc(p.id)}"`, `${p.name || ""} の会場`)}</td></tr>`
          )
          .join("")}`;
      })
      .join("");
    // 分けた後も、たたんでしまえる(しだ 12/25)。たたんでいる間は会場の名前だけ見せる
    const sum = vs.map((v, i) => esc(Core.venueName(v, i))).join("・");
    return `<details class="card more vn-card vn-card-split" ${folded ? "" : "open"}><summary data-action="vn-fold"><b>会場を分ける</b> <span class="faint">${day}日目: ${sum}</span></summary><div class="stack" style="margin-top:8px"><p class="faint" style="margin:0">「対戦」のタブで、会場ごとに試合を組みます。1人がその日に入るのは、1つの会場だけです。</p>${dayPick}
      <h3 style="margin:0">${day}日目の会場</h3>
      ${names}
      <div class="row">${vs.length < Core.VENUE_MAX ? `<button class="btn btn-secondary btn-sm" data-action="vn-add">会場を足す</button>` : ""}${vs.length === 1 ? `<button class="btn btn-ghost btn-sm" data-action="vn-off">会場で分けるのをやめる</button>` : ""}</div>
      <div class="table-wrap"><table class="ptable vn-table"><thead><tr><th>名前</th><th>行く会場</th></tr></thead><tbody>${rows}</tbody></table></div>
    </div></details>`;
  }
  const SCcls = (e, k) => (App.schoolColors ? App.schoolColors(e).cls(k) : "");
  /* ペアの相手が別の会場のとき: 3つから選ぶ */
  function vnAskHTML(e) {
    const a = ui.vnAsk,
      day = curDay(e),
      vs = Core.venuesOf(e, day),
      mate = Core.partnerOf(e, a.id);
    if (!mate || !vs.length) return "";
    const nameOf = (id) => {
      const i = vs.findIndex((v) => v.id === id);
      return Core.venueName(vs[Math.max(0, i)], Math.max(0, i));
    };
    const to = esc(nameOf(a.vn)),
      at = esc(nameOf(Core.playerVenue(e, day, mate)));
    return `<div class="modal-bg" data-action="vn-ask-bg"><div class="modal stack" role="dialog" aria-modal="true"><h3>ペアの相手は${at}にいます</h3><p class="muted" style="margin:0">${pnr(e, a.id)} を${to}に移します。ペアの ${pnr(e, mate)} は${at}にいます。どうしますか？</p>
    <div class="stack" style="gap:8px"><button class="btn btn-primary" data-action="vn-ask" data-k="both">ペアも${to}に移す</button><button class="btn btn-secondary" data-action="vn-ask" data-k="one">${pnr(e, a.id)} だけ${to}に移す</button><button class="btn btn-ghost" data-action="vn-ask" data-k="no">移さない</button></div>
    <p class="faint" style="margin:0">1人だけ移すと、その日はペアを組めないので、2人ともそれぞれの会場でシングルスに出ます。</p></div></div>`;
  }
  App.venueCardHTML = (e) =>
    e && e.mode === "practice" && e.players.length ? venueHTML(e) + (ui.vnAsk && ui.vnAsk.ev === e.id ? vnAskHTML(e) : "") : "";

  /* 日を丸ごと消す。後ろの日は1つ前にくり上げる(日の番号に空きを作らない) */
  function removeDay(e, d) {
    const shown = shownDays(e),
      cur = curDay(e),
      rs = e.practice.rounds;
    e.practice.dayOff.forEach((x) => (x.from -= rs.slice(0, x.from).filter((r) => r.day === d).length));
    e.practice.rounds = rs.filter((r) => r.day !== d);
    e.practice.rounds.forEach((r) => {
      if (r.day > d) r.day--;
    });
    if (e.practice.venues) {
      e.practice.venues = e.practice.venues.filter((v) => v.day !== d);
      e.practice.venues.forEach((v) => {
        if (v.day > d) v.day--;
      });
      if (!e.practice.venues.length) delete e.practice.venues;
    }
    (ui.dayMax || (ui.dayMax = {}))[e.id] = Math.max(1, shown - 1);
    setDay(e, Math.max(1, cur >= d ? cur - 1 : cur));
  }

  /* ---------- 回転の作成・組み直し ---------- */
  function genFor(e, r, ri, must, reunite) {
    return Core.genRound(
      e,
      r.kind,
      restAll(e, r, ri),
      ri,
      must,
      undefined,
      !!reunite,
      r.kind === "doubles" ? !!r.fixed : false
    );
  }
  /* 人を抜いても、試合の並び(番号・コート)は動かさない。空いた枠はその場に残す */
  function emptyLast() {}
  function regen(e, r, must, msg, reunite) {
    if (r.kind === "mixed") {
      // 1回転目(シングルス+ダブルス): 手で休みにした人は残して、奇数の休みは作り直す
      const ri0 = e.practice.rounds.indexOf(r),
        manual = r.rest.filter((id) => !(r.autoRest || []).includes(id) && !(must || []).includes(id)),
        g = Core.genMixed(e, ri0, manual, undefined, must || [], r.day, Core.vnOf(e, r));
      keepCourts(r.matches, g.matches);
      r.matches = g.matches;
      r.rest = g.rest;
      r.autoRest = g.autoRest;
      r.restInfo = g.restInfo;
      r.toSingles = g.toSingles;
      r.out = g.out;
      commit();
      render();
      if (msg) toast(msg);
      return;
    }
    const ri = e.practice.rounds.indexOf(r),
      g = genFor(e, r, ri, must || [], reunite);
    keepCourts(r.matches, g.matches);
    r.matches = g.matches;
    r.left = g.leftover || [];
    commit();
    render();
    if (msg) toast(msg);
  }
  function createRound(e, reunite) {
    const kindSel = nextKindOf(e),
      kind = kindSel === "singles" ? "singles" : "doubles",
      fixed = kindSel === "fixed";
    if (kind === "doubles" && fixed && !e.pairs.length) {
      toast("ペア固定には、先に選手の画面でペアを作ってください(同じ学校で自動作成もできます)");
      return;
    }
    e.practice.kind = kind;
    e.practice.pairMode = fixed ? "fixed" : "rotate";
    e.practice.dayOff.forEach((x) => (x.from = Math.min(x.from, e.practice.rounds.length)));
    const day = curDay(e),
      ri = insertAt(e, day);
    const r = {
      id: uid(),
      day,
      ...(curVn(e) ? { vn: curVn(e) } : {}),
      kind,
      fixed: kind === "doubles" && fixed,
      rest: [...new Set([...ui.nextRest, ...Core.keptAt(e, ri)])],
      matches: [],
    };
    addRound(e, ri, r);
    const g = genFor(e, r, ri, [], reunite);
    r.matches = g.matches;
    r.left = g.leftover || [];
    ui.nextRest = [];
    ui.ask = null;
    commit();
    render();
    toast(
      g.matches.length
        ? `${Core.roundTitle(e, ri)}を作りました(${g.matches.length}試合)`
        : "試合を作れませんでした(人数が足りません)"
    );
    setTimeout(() => {
      showRound(document.getElementById(`round-${r.id}`));
    }, 50);
  }
  /* その回転の始まりを、上に残る日・回転のバーのすぐ下に出す。バーは2回転目から出るので、
     ふつうの scrollIntoView だと「○回転目」の見出しと印刷のボタンがバーの下に隠れていた(12/31) */
  function showRound(n, behavior = "smooth") {
    if (!n) return;
    const bar = $(".p-dbar"),
      nav = $("#app .nav");
    // バーが上に貼りついたときの下のはし(まだ貼りついていないときも、貼りついたあとの位置で数える)
    const stuck = bar ? (parseFloat(getComputedStyle(bar).top) || 0) + bar.offsetHeight : Math.max(70, nav ? nav.offsetHeight : 0);
    window.scrollTo({ top: Math.max(0, n.getBoundingClientRect().top + window.scrollY - stuck - 8), behavior });
  }
  /* 固定ペアの片方が休むとき、どうするか聞く(休む人に登録ペアの相方がいて、その相方は休まないとき) */
  function brokenFixed(e, restIds) {
    const out = [];
    restIds.forEach((id) => {
      const mate = Core.partnerOf(e, id);
      if (mate && !restIds.includes(mate) && !out.some((x) => x.mate === id)) out.push({ id, mate });
    });
    return out;
  }

  /* ---------- ドラッグ&ドロップで動かす ---------- */
  function takeOut(e, r, id, keep) {
    r.matches.forEach((m) => {
      m.a = m.a.map((x) => (x === id ? null : x));
      m.b = m.b.map((x) => (x === id ? null : x));
    });
    if (!r.rest.includes(id)) r.rest.push(id);
    const ri = e.practice.rounds.indexOf(r);
    if (keep) {
      e.practice.dayOff = e.practice.dayOff.filter((x) => x.id !== id).concat({ id, from: ri });
      e.practice.rounds.forEach((x, k) => {
        if (k > ri && !Core.pPlaced(x).includes(id) && !x.rest.includes(id)) x.rest.push(id);
      });
    }
    emptyLast(r);
  }
  /* 点数か勝ち負けが入っている試合。中の人を変えると、成績(勝ち負け)が別の人のものになる */
  const hasResult = (m) => !!m && (!!m.win || !Core.isEmptyGames(m.g));
  /* 点数の入った試合の人を変える前に確かめる(12/25)。ms: 変わる試合。やめるときは false */
  const okResult = (ms, out) =>
    !ms.some(hasResult) ||
    App.askOk(
      out
        ? "この試合には点数が入っています。抜くと、点数は残りますが、この試合はだれの勝ち負けにも数えなくなります。抜きますか？"
        : "点数が入っている試合です。点数はそのまま残り、勝ち負けは新しく入った人のものになります。変えますか？"
    );
  /* 空き枠に ids(1人か2人)を入れる。入れたら true。点数の入った試合には、自動では入れない */
  function placeInto(r, ids) {
    for (const m of r.matches.filter((x) => !hasResult(x)))
      for (const side of ["a", "b"]) {
        const empties = m[side].map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
        if (ids.length === 2 ? m[side].length === 2 && empties.length === 2 : empties.length >= 1) {
          ids.forEach((id, k) => (m[side][empties[k]] = id));
          return true;
        }
      }
    return false;
  }
  function fillEmpty(r, ri, id) {
    if (r.matches.some((m) => [...m.a, ...m.b].filter((x) => x === id).length)) return;
    let ok = false;
    for (const m of r.matches.filter((x) => !hasResult(x)))
      for (const side of ["a", "b"]) {
        const i = m[side].indexOf(null);
        if (!ok && i >= 0) {
          m[side][i] = id;
          ok = true;
        }
      }
    return ok;
  }
  function bringBack(e, r, id, silent) {
    const ri = e.practice.rounds.indexOf(r);
    r.rest = r.rest.filter((x) => x !== id);
    if (isKept(e, id, ri)) {
      e.practice.dayOff = e.practice.dayOff.filter((x) => x.id !== id);
      e.practice.rounds.forEach((x, k) => {
        if (k > ri) x.rest = x.rest.filter((y) => y !== id);
      });
    }
    if (Core.pPlaced(r).includes(id)) {
      commit();
      render();
      return;
    }
    const mate = Core.partnerOf(e, id);
    const pairBack = r.kind === "doubles" && mate && r.rest.includes(mate) && placeInto(r, [id, mate]);
    if (pairBack) {
      r.rest = r.rest.filter((x) => x !== mate);
      if (isKept(e, mate, ri)) {
        e.practice.dayOff = e.practice.dayOff.filter((x) => x.id !== mate);
      }
    } else if (!fillEmpty(r, ri, id)) {
      // 空き枠がないときも、ほかの試合は組み直さない(並びがずれないように)
      toast(`${pn(e, id)} は待機にしました。空き枠がないので、入れるときは ⇄ で誰かと入れ替えてください`);
    }
    commit();
    render();
  }
  function rd(e, ri) {
    return e.practice.rounds[Number(ri)];
  }
  App.drops = App.drops || {};
  App.drops.pteam = (from, to) => {
    const e = ev(),
      [ri, mi, side] = from.split(":"),
      r = rd(e, ri);
    if (!r) return;
    const src = r.matches[Number(mi)][side];
    if (!to.includes(":")) {
      // 待機へ:ペアごと外す
      if (to !== ri) return;
      if (!okResult([r.matches[Number(mi)]], true)) return;
      src.filter(Boolean).forEach((id) => takeOut(e, r, id));
      commit();
      render();
      toast("ペアごと「今回だけ抜く」にしました");
      return;
    }
    const [tri, tmi, tside] = to.split(":");
    if (tri !== ri || (tmi === mi && tside === side)) return;
    const dst = r.matches[Number(tmi)][tside];
    const a = r.matches[Number(mi)],
      b = r.matches[Number(tmi)];
    if (src.length !== dst.length) {
      // 混ぜた回転: ペアとシングルスの1人を入れ替えると、2対1の試合になってしまう
      toast("ペアとシングルスの人は入れ替えられません。1人ずつ ⇄ で入れ替えてください");
      return;
    }
    if (!okResult([a, b])) return;
    [a[side], b[tside]] = [dst, src];
    commit();
    render();
    toast("ペアごと入れ替えました");
  };
  App.drops.pmember = (from, to) => {
    const e = ev(),
      [ri, mi, side, pos] = from.split(":"),
      r = rd(e, ri);
    if (!r) return;
    const m = r.matches[Number(mi)],
      id = m[side][Number(pos)];
    if (!id) return;
    if (!to.includes(":")) {
      // 待機へ:1人だけ外す
      if (to !== ri) return;
      if (!okResult([m], true)) return;
      const mate = r.kind === "doubles" ? m[side].find((x) => x && x !== id) : null;
      if (mate && Core.partnerOf(e, id) === mate) {
        ui.ask = { ri: Number(ri), mi: Number(mi), side, id, mate };
        render();
        return;
      }
      takeOut(e, r, id);
      // 空いた枠はそのまま残す(待機の人は自動で入れない)。ほかの試合も動かさない
      commit();
      render();
      toast(`${pn(e, id)} を「今回だけ抜く」にしました(空き枠はそのままです)`);
      return;
    }
    const parts = to.split(":"),
      [tri, tmi, tside] = parts;
    if (tri !== ri) return;
    const tpos =
      parts.length === 4 ? Number(parts[3]) : m[side].length === 1 ? 0 : tside === side && tmi === mi ? -1 : null;
    const tm = r.matches[Number(tmi)];
    if (parts.length < 4) {
      // チームの上に落とした:空き枠があればそこへ
      const i = tm[tside].indexOf(null);
      if (i < 0) return;
      if (!okResult([m, tm])) return;
      m[side][Number(pos)] = null;
      tm[tside][i] = id;
      emptyLast(r);
      commit();
      render();
      return;
    }
    if (tmi === mi && tside === side && tpos === Number(pos)) return;
    const other = tm[tside][tpos];
    const brk = [id, other].filter(Boolean).some((x) => {
      const mate = Core.partnerOf(e, x);
      return mate && (m[side].includes(mate) || tm[tside].includes(mate)) && !(m === tm && side === tside);
    });
    if (brk && !App.askOk("登録したペアの組が変わります。入れ替えますか？")) return;
    if (!(m === tm && side === tside) && !okResult([m, tm])) return; // 同じペアの中の並べ替えは、成績が変わらない
    m[side][Number(pos)] = other || null;
    tm[tside][tpos] = id;
    emptyLast(r);
    commit();
    render();
    toast(other ? `${pn(e, id)} と ${pn(e, other)} を入れ替えました` : "動かしました");
  };
  /* 1回転目(混ぜた回転)の「出場しない」「休み」の印も外す(手で試合に入れたとき) */
  function unRest(r, id) {
    if (r.out) r.out = r.out.filter((x) => x !== id);
    if (r.autoRest) r.autoRest = r.autoRest.filter((x) => x !== id);
    if (r.restInfo) r.restInfo = r.restInfo.map((x) => ({ ...x, ids: x.ids.filter((y) => y !== id) })).filter((x) => x.ids.length);
  }
  App.drops.pbenchp = (from, to) => {
    const e = ev(),
      [ri, id] = from.split(":"),
      r = rd(e, ri);
    if (!r || !to.includes(":")) return;
    const parts = to.split(":"),
      [tri, tmi, tside] = parts;
    if (tri !== ri) return;
    const tm = r.matches[Number(tmi)];
    if ((parts.length === 4 || tm[tside].includes(null)) && !okResult([tm])) return;
    r.rest = r.rest.filter((x) => x !== id);
    unRest(r, id);
    if (isKept(e, id, Number(ri))) e.practice.dayOff = e.practice.dayOff.filter((x) => x.id !== id);
    if (parts.length === 4) {
      const old = tm[tside][Number(parts[3])];
      tm[tside][Number(parts[3])] = id;
      if (old) {
        r.rest.push(old);
      }
    } else {
      const i = tm[tside].indexOf(null);
      if (i < 0) {
        r.rest.push(id);
        toast("空き枠がありません");
        return;
      }
      tm[tside][i] = id;
    }
    emptyLast(r);
    commit();
    render();
  };

  /* ---------- 画面 ---------- */
  const isLive = (o, m) => !o.winner && !!m && (m.live === true || (m.live !== false && (m.g || []).some((x) => x && (x[0] != null || x[1] != null)))); // 試合中:「試合開始」を押したか、点数が1つでも入っていて、勝敗がまだ決まっていない(「試合中」を押して取り消したときは false)
  const m2 = (r, mi) => r.matches[mi].a.length === 2; // ダブルスの試合は、1人ずつのランクは出さずに、ペアのランクを出す
  /* 結果表のランクの欄。ダブルスはペアのランク(ペアにしたことがない組は —) */
  const rankCell = (e, ids) => {
    const l = ids.filter(Boolean),
      pm = playerMap(e);
    if (ids.length !== 2) return idStack(l.map((id) => pm[id].level));
    const v = l.length === 2 ? Core.pairRank(e, l[0], l[1]) : null;
    return v == null ? "—" : lvTxt(v);
  };
  /* ほかの回転(同じ日)でまだ試合中の人。pRoundHTML が回転ごとに入れる(にこ先生の要望 12/25) */
  let liveElse = new Map();
  function memberHTML(e, SC, r, ri, mi, side, pos, id, cum) {
    const p = playerMap(e)[id],
      key = `${ri}:${mi}:${side}:${pos}`;
    const busyAt = id && p && liveElse.get(id) && !Core.pOutcome(e, r.matches[mi]).winner ? liveElse.get(id) : "";
    if (!id || !p)
      return `<button type="button" class="empty-slot" data-action="pslot" data-r="${esc(ri)}" data-drop="pmember pbenchp" data-drop-id="${esc(key)}"><b>＋ 選手を入れる</b><small>ここをタップして選びます</small></button>`;
    const q = ui.q && App.qMatch(p);
    return `<div class="member ${esc(SC.cls(p.school))}${busyAt ? " is-else-live" : ""}" data-drag="pmember" data-drag-id="${esc(key)}" data-drag-label="${esc(p.name)}" data-drop="pmember pbenchp" data-drop-id="${esc(key)}" ${q ? `style="outline:2px solid var(--accent)"` : ""}>
    <button class="plink" data-action="pplayer" data-id="${esc(id)}">${rbp(p)}</button><span class="mem-btns"><button class="swap-btn" data-action="pick" data-kind="pmember" data-id="${esc(key)}" data-label="${esc(p.name)}" title="${esc(p.name)} を入れ替える" aria-label="${esc(p.name)} を入れ替える"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/></svg></button><button class="mem-x" data-action="pout" data-r="${esc(ri)}" data-m="${esc(mi)}" data-s="${esc(side)}" data-p="${esc(pos)}" title="${esc(p.name)} だけ抜く">抜く</button></span>
    <span class="pschool">${esc(p.school)}${m2(r, mi) ? "" : `<span class="rk"> · ランク${lvTxt(p.level)}</span>`} · ${cum[id] || 0}試合目</span>${busyAt ? `<span class="else-live">${esc(busyAt)}で試合中</span>` : ""}</div>`;
  }
  function teamHTML(e, SC, r, ri, mi, side, cum, win) {
    const m = r.matches[mi],
      ids = m[side],
      pair = ids.length === 2,
      key = `${ri}:${mi}:${side}`;
    const reg = pair && ids[0] && ids[1] && Core.partnerOf(e, ids[0]) === ids[1];
    return `<div class="team ${esc(side)} ${pair ? "pair" : ""} ${win ? "win" : ""}" data-drop="pteam pbenchp" data-drop-id="${esc(key)}">
    ${
      pair
        ? `<span class="team-grip" data-drag="pteam" data-drag-id="${esc(key)}" data-drag-label="ペア ${esc(
            ids
              .filter(Boolean)
              .map((x) => pn(e, x))
              .join("・")
          )}" title="ペアごと動かす(タップで選んで、入れ替え先をタップ)">⠿</span>`
        : ""
    }
    ${ids.map((id, pos) => memberHTML(e, SC, r, ri, mi, side, pos, id, cum)).join("")}
    ${
      pair
        ? `<span class="faint" style="font-size:.7rem">${(() => {
            const v = ids[0] && ids[1] ? Core.pairRank(e, ids[0], ids[1]) : null;
            return v != null
              ? `${reg ? "登録ペア · " : ""}<span class="rk" style="white-space:nowrap">ペアのランク ${lvTxt(v)}</span>`
              : ids[0] && ids[1]
                ? "この回転だけのペア"
                : "";
          })()}</span>`
        : ""
    }
    ${pair ? `<button class="mem-x" data-action="pout-team" data-r="${esc(ri)}" data-m="${esc(mi)}" data-s="${esc(side)}">ペアで抜く</button>` : ""}${win ? `<span class="pm-win">○ 勝ち</span>` : ""}</div>`;
  }
  /* ゲーム数(2−0 など)を点数の欄の上に大きく。大会運営の .m-tally と同じ見た目。数は前と同じ pOutcome の ga・gb。
     まだ点数がない試合も同じ高さをとっておく(1つ目の点数を入れたときにカードの高さが変わって指がずれないように) */
  function pTallyHTML(e, o) {
    if (!o.started) return e.games > 1 ? `<div class="m-tally is-empty" aria-hidden="true"><b>0</b><span>−</span><b>0</b></div>` : "";
    if (e.games === 1 && !o.quick) return "";
    const one = e.games === 1,
      A = one ? (o.winner === "a" ? "勝" : "負") : o.ga,
      B = one ? (o.winner === "b" ? "勝" : "負") : o.gb;
    return `<div class="m-tally" aria-label="ゲーム数 ${A}対${B}"><b class="${o.winner === "a" ? "lead" : ""}">${A}</b><span>−</span><b class="${o.winner === "b" ? "lead" : ""}">${B}</b></div>`;
  }
  function pMatchHTML(e, SC, r, ri, mi, iss, cum) {
    const m = r.matches[mi],
      o = Core.pOutcome(e, m),
      open = ui.pOpen === m.id;
    const notes = (iss.per[mi] || [])
      .map((n) =>
        n.lv === "dup"
          ? `<span class="dupnote"><b>${esc(n.label)}</b>${esc(n.where)}と同じ</span>`
          : `<span class="note ${n.lv === "err" ? "err" : n.lv === "dup" ? "dup" : n.lv === "warn" ? "warn" : ""}">${esc(n.t)}</span>`
      )
      .join("");
    const gapNote = o.gameGap ? `<span class="note warn">前のゲームの点数が入っていないか、終わっていません</span>` : "";
    const cur = `data-m="${esc(m.id)}"`;
    const delAsk =
      ui.confirm === `pmdel:${m.id}`
        ? `<div class="pm-extra confirm" style="grid-column:1/-1"><b>${mi + 1}番の試合を消します。</b>${o.started || m.win ? "入れた点数も消えます。" : ""}入っていた人は「休み」になります。<button class="btn btn-del btn-sm" data-action="pmdel-yes" ${cur}>消す</button><button class="btn btn-ghost btn-sm" data-action="cancel">やめる</button></div>`
        : "";
    /* 点数の欄は大会運営(リーグ戦・トーナメント)の試合カードと同じ形で、いつも出しておく(12/26 しだ)。
       カードの「審判用紙を印刷」は練習試合ではいらない(しだ)。回転ごとの「審判用紙」ボタンは今までどおり。
       入れたときの動き(App.scoreCommit・保存する形 m.g)は前の「点数を入れる」を押して出していた欄と同じ */
    const inputs = Array.from({ length: e.games }, (_, g) => {
      const [x, y] = m.g[g] || [null, null],
        bad = Core.gameWarn(e, x, y);
      return `<div class="game ${e.games > 1 ? "has-lb" : ""}">${e.games > 1 ? `<span class="game-label">第${g + 1}</span>` : ""}<input class="score ${bad ? "bad" : ""}" id="ps-${esc(m.id)}-${esc(g)}-0" inputmode="numeric" maxlength="2" autocomplete="off" data-input="pscore" ${cur} data-g="${esc(g)}" data-s="0" value="${esc(x ?? "")}" aria-label="${esc(mi + 1)}番の試合 左 第${esc(g + 1)}ゲームの点数"><span>-</span><input class="score ${bad ? "bad" : ""}" id="ps-${esc(m.id)}-${esc(g)}-1" inputmode="numeric" maxlength="2" autocomplete="off" data-input="pscore" ${cur} data-g="${esc(g)}" data-s="1" value="${esc(y ?? "")}" aria-label="${esc(mi + 1)}番の試合 右 第${esc(g + 1)}ゲームの点数"></div>`;
    }).join("");
    const live = isLive(o, m);
    return `<div class="pmatch pm-lk ${o.winner ? "is-done" : live ? "is-live" : ""} ${open ? "is-open" : ""}" id="pm-${esc(m.id)}"><span class="pm-num">${mi + 1}<input class="court-in${esc(Core.ctCls(m.ct))} ${courtDup(r, m).length ? "dup" : ""}" id="ct-${esc(m.id)}" data-input="pcourt" data-change="pcourt" data-m="${esc(m.id)}" value="${esc(m.ct || "")}" maxlength="${Core.COURT_MAX}" autocomplete="off" autocapitalize="characters" aria-label="${esc(mi + 1)}番の試合のコート番号"><label class="court-lb" for="ct-${esc(m.id)}">コート</label>${o.winner ? "" : `<button class="live-btn ${live ? "on" : ""}" data-action="plive" ${cur} aria-pressed="${esc(live)}" title="${live ? "押すと「試合中」を取り消します" : "この試合を始めたら押します"}">${live ? "試合中" : "試合開始"}</button>`}<button class="pm-del" data-action="pmdel" ${cur} title="この試合を消す" aria-label="${esc(mi + 1)}番の試合を消す">消す</button></span>${teamHTML(e, SC, r, ri, mi, "a", cum, o.winner === "a")}
    <div class="pm-mid m-scores">${pTallyHTML(e, o)}${inputs}</div>
    ${teamHTML(e, SC, r, ri, mi, "b", cum, o.winner === "b")}${notes || gapNote ? `<div class="pm-extra pm-notes">${gapNote}${notes}</div>` : ""}${delAsk}</div>`;
  }
  function benchHTML(e, SC, r, ri, iss) {
    const placed = new Set(Core.pPlaced(r)),
      pm = playerMap(e),
      keptNow = new Set(Core.keptAt(e, ri));
    const rest = r.rest.filter((id) => pm[id] && !placed.has(id)),
      spare = iss.unplaced.filter((id) => !r.rest.includes(id));
    const chip = (
      id,
      cls
    ) => `<span class="bchip ${esc(cls)} ${esc(SC.cls(pm[id].school))}" data-drag="pbenchp" data-drag-id="${esc(ri)}:${esc(id)}" data-drag-label="${esc(pm[id].name)}"><button class="plink" style="border:none;background:none;font-weight:650;padding:0" data-action="pplayer" data-id="${esc(id)}">${esc(pm[id].name)}</button><button class="swap-btn" data-action="pick" data-kind="pbenchp" data-id="${esc(ri)}:${esc(id)}" data-label="${esc(pm[id].name)}" title="${esc(pm[id].name)} を試合に入れる" aria-label="${esc(pm[id].name)} を試合に入れる"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/></svg></button>
    ${cls === "spare" ? `<button data-action="pbench-rest" data-r="${esc(ri)}" data-id="${esc(id)}">今回だけ抜く</button>` : `<button data-action="pkeep" data-r="${esc(ri)}" data-id="${esc(id)}" title="次の回転も抜くか切り替え">${keptNow.has(id) ? "次も抜く ✓" : "次も抜く"}</button>`}<button data-action="pback" data-r="${esc(ri)}" data-id="${esc(id)}">戻す</button></span>`;
    return `<div class="bench" data-drop="pteam pmember" data-drop-id="${esc(ri)}"><b>試合に入っていない人</b>
    ${(() => {
      if (r.kind !== "doubles") return "";
      const solo = (r.left || []).filter((id) => spare.includes(id) && pm[id]);
      if (!solo.length) return "";
      const sch = (id) => (pm[id].school || "").trim();
      const sameSchoolLeft = solo.some((a) => solo.some((b) => a !== b && sch(a) === sch(b)));
      return `<p class="note warn" style="white-space:normal">相方がいない人: ${solo.map((id) => esc(pm[id].name) + "(" + esc(pm[id].school) + ")").join("、")}。同じ学校どうしで組むため、学校の人数が奇数だと1人あまります。${sameSchoolLeft ? "" : "全員を試合に入れたいときは、選手の画面で、この人たちを選んで手でペアにしてください(学校がちがうペアになります)。"}</p>${solo.length >= 2 ? `<button class="btn btn-primary btn-sm" style="align-self:flex-start" data-action="pair-solos" data-r="${esc(ri)}">${esc(pm[solo[0]].name)} と ${esc(pm[solo[1]].name)} をペアにして、全員で組み直す</button><span class="faint">学校がちがうペアになります。このペアは、あとの回転でも崩しません(選手の画面で解除できます)。</span>` : ""}<button class="btn btn-secondary btn-sm" style="align-self:flex-start" data-action="tab" data-tab="players">選手の画面でペアを作る</button>`;
    })()}
    <div class="bench-list">${rest.length || spare.length ? rest.map((id) => chip(id, keptNow.has(id) ? "rest keep" : "rest")).join("") + spare.map((id) => chip(id, "spare")).join("") : `<span class="muted">全員が試合に入っています</span>`}</div></div>`;
  }
  /* 1回転目(混ぜた回転)の、試合に入っていない人(休み・出場しない)。ドラッグか ⇄ で空き枠へ入れられる */
  function benchList(e, r, iss) {
    const pm = playerMap(e),
      placed = new Set(Core.pPlaced(r));
    const rest = r.rest.filter((id) => pm[id] && !placed.has(id)),
      other = iss.unplaced.filter((id) => pm[id] && !r.rest.includes(id));
    return { rest, other, otherLabel: r.kind === "mixed" ? "出場しない" : "待機" };
  }
  function mixedBenchHTML(e, SC, r, ri, iss) {
    const pm = playerMap(e),
      { rest, other } = benchList(e, r, iss),
      kept = new Set(Core.keptAt(e, ri)),
      auto = r.autoRest || []; // 人数の余りで休みになった人には「次も抜く」を出さない(次は出る人なので)
    const keep = (id, cls) =>
      cls === "spare" || auto.includes(id) ? "" : `<button data-action="pkeep" data-r="${esc(ri)}" data-id="${esc(id)}" aria-pressed="${kept.has(id)}">${kept.has(id) ? "次も抜く ✓" : "次も抜く"}</button>`;
    const chip = (id, tag, cls) =>
      `<span class="bchip ${esc(cls)} ${esc(SC.cls(pm[id].school))}" data-drag="pbenchp" data-drag-id="${esc(ri)}:${esc(id)}" data-drag-label="${esc(pm[id].name)}"><span class="btag">${tag}</span><button class="plink" style="border:none;background:none;font-weight:650;padding:0" data-action="pplayer" data-id="${esc(id)}">${esc(pm[id].name)}</button><button class="swap-btn" data-action="pick" data-kind="pbenchp" data-id="${esc(ri)}:${esc(id)}" data-label="${esc(pm[id].name)}" title="${esc(pm[id].name)} を試合に入れる" aria-label="${esc(pm[id].name)} を試合に入れる"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/></svg></button>${keep(id, cls)}</span>`;
    return `<div class="bench" data-drop="pteam pmember" data-drop-id="${esc(ri)}"><b>試合に入っていない人</b><span class="faint">名前を試合の枠へドラッグすると入ります(⇄ を押してから、枠をタップしても入ります)</span>
    <div class="bench-list">${rest.length || other.length ? rest.map((id) => chip(id, "休み", kept.has(id) && !auto.includes(id) ? "rest keep" : "rest")).join("") + other.map((id) => chip(id, "出場しない", "spare")).join("") : `<span class="muted">全員が試合に入っています</span>`}</div></div>`;
  }
  /* 空き枠をタップしたとき: 入れる人を選ぶ */
  function slotAskHTML(e) {
    const a = ui.slotAsk,
      r = e.practice.rounds[a.ri];
    if (!r) return "";
    const pm = playerMap(e),
      { rest, other, otherLabel } = benchList(e, r, Core.pIssues(e, a.ri));
    const btn = (id) =>
      `<button class="rchip-name" style="border:1px solid var(--border-soft);border-radius:18px" data-action="pslot-go" data-id="${esc(id)}">${esc(pm[id].name)} <span class="faint">${esc(pm[id].school)}</span></button>`;
    const grp = (t, l) => (l.length ? `<div class="field"><span>${t}</span><div class="rchips">${l.map(btn).join("")}</div></div>` : "");
    return `<div class="modal-bg" data-action="pslot-bg"><div class="modal stack slot-ask" role="dialog" aria-label="空き枠に入れる人"><h3>空き枠に入れる人を選んでください</h3>${rest.length || other.length ? grp("休み", rest) + grp(otherLabel, other) : `<p class="muted" style="margin:0">試合に入っていない人がいません。</p>`}<div class="row"><button class="btn btn-ghost" data-action="pslot-no">やめる</button></div></div></div>`;
  }
  function pRoundHTML(e, SC, ri, cumAll) {
    const r = e.practice.rounds[ri],
      iss = Core.pIssues(e, ri),
      cum = cumAll[ri];
    liveElse = Core.pLiveElsewhere(e, ri);
    const done = r.matches.filter((m) => Core.pOutcome(e, m).winner).length,
      dup = iss.dup.length,
      hasDup = r.matches.flatMap((_, i) => iss.per[i]).filter((n) => n.lv === "dup").length;
    const askMsg =
      ui.confirm === `preg:${r.id}`
        ? `<div class="confirm"><b>組み直します。</b>${r.matches.some((m) => m.win || !Core.isEmptyGames(m.g)) ? "入れた結果は消えます。" : ""}<button class="btn btn-primary btn-sm" data-action="preg-yes" data-r="${esc(r.id)}">組み直す</button><button class="btn btn-ghost btn-sm" data-action="cancel">やめる</button></div>`
        : ui.confirm === `pdel:${r.id}`
          ? `<div class="confirm"><b>${Core.roundTitle(e, ri)}を消します。</b>結果も消えます。<button class="btn btn-del btn-sm" data-action="pdel-yes" data-r="${esc(r.id)}">消す</button><button class="btn btn-ghost btn-sm" data-action="cancel">やめる</button></div>`
          : "";
    return `<section class="card" id="round-${esc(r.id)}"><div class="card-head"><div><h2>${Core.roundNo(e, ri)}回転目</h2><p class="faint">${kindLabel(r)} · ${r.matches.length}試合 · ${done}/${r.matches.length} 終了${hasDup ? ` · <span class="chip" style="background:var(--arc-2-soft);color:var(--arc-2)">かぶり ${hasDup}</span>` : ""}</p></div>
      <div class="row"><button class="btn btn-secondary btn-sm" data-action="print-round" data-r="${esc(r.id)}">印刷・PDF</button><button class="btn btn-secondary btn-sm" data-action="print-scoresheet" data-k="p:${esc(r.id)}">審判用紙</button><button class="btn btn-secondary btn-sm" data-action="preg" data-r="${esc(r.id)}">組み直す</button><button class="btn btn-ghost btn-sm btn-danger" data-action="pdel" data-r="${esc(r.id)}">消す</button></div></div>
    ${askMsg}${dup ? `<div class="confirm perr"><b>同じ人が同じ回転に2回入っています。</b>直してください。</div>` : ""}
    ${r.kind === "mixed" ? mixedTableHTML(e, r, ri) + `<div class="cards-box"><h3 class="cards-head">点数の入力・入れ替え(試合カード)</h3>` : ""}
    <div class="pgrid">${r.matches.map((_, mi) => pMatchHTML(e, SC, r, ri, mi, iss, cum)).join("")}</div>${r.kind === "mixed" ? mixedBenchHTML(e, SC, r, ri, iss) : benchHTML(e, SC, r, ri, iss)}${r.kind === "mixed" ? "</div>" : ""}</section>`;
  }
  App.qMatch = (p) => {
    const q = norm(ui.q);
    return !q || norm(p.name).includes(q) || norm(p.school || "").includes(q);
  };
  const norm = (s) =>
    String(s || "")
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[\s　]+/g, "")
      .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
  function searchHTML(e, SC) {
    const q = ui.q,
      hits = q ? e.players.filter(App.qMatch) : [];
    return `<div class="qbox"><input class="input" id="q" type="search" data-input="q" value="${esc(q)}" placeholder="名前・学校・チームで探す" autocomplete="off" aria-label="名前・学校・チームで探す"><button class="btn btn-ghost btn-sm" data-action="qclear" ${q ? "" : "hidden"}>消す</button></div>
    <div data-part="qhits">${
      q && hits.length && hits.length <= 6
        ? hits
            .map(
              (p) =>
                `<div class="note" style="margin-top:6px">${esc(p.name)}:${e.practice.rounds
                  .map((r, ri) => {
                    const m = r.matches.find((x) => x.a.includes(p.id) || x.b.includes(p.id));
                    if (!m) return `${Core.roundTitle(e, ri)} ${r.rest.includes(p.id) ? "休み" : "待機"}`;
                    const opp = (m.a.includes(p.id) ? m.b : m.a)
                      .filter(Boolean)
                      .map((x) => pn(e, x))
                      .join("・");
                    return `<button class="link-btn" data-action="pjump" data-m="${esc(m.id)}">${Core.roundTitle(e, ri)} vs ${esc(opp)}</button>`;
                  })
                  .join(" / ")}</div>`
            )
            .join("")
        : q && !hits.length
          ? `<p class="faint">見つかりません</p>`
          : ""
    }</div>`;
  }
  /* ---------- 1回転目: 名簿で「ダブルス / シングルス / 出場しない」を決めて、混ぜて作る ---------- */
  /* 試合番号: ①などの丸数字は端末(iOS/Android/Windows)で形や太さが変わり、21からは丸数字が無いので、ふつうの数字をCSSの丸で囲む */
  const CIRC = Array.from({ length: 999 }, (_, i) => `<span class="no-c">${i + 1}</span>`);
  function playMode(e, p) {
    return Core.pairOfPlayer(e, p.id) ? "pair" : p.single ? "single" : "out";
  }
  /* 「前の回転に出ていない人に入れ替え」。押したあとは「入れ替える前に戻す」になる(次の回転を作る・日や会場を替えると、戻せなくなる)。
     前の回転に全員が出ているとき(入れ替える人が2人いないとき)は出さない */
  const swapUndo = (e) => {
    const u = ui.swapUndo,
      last = e.practice.rounds[e.practice.rounds.length - 1];
    return u && last && u.ev === e.id && u.day === curDay(e) && u.vn === curVn(e) && u.n === e.practice.rounds.length && u.last === last.id ? u : null;
  };
  const formKey = (e) => JSON.stringify([e.pairs.map((p) => [p.a, p.b].sort().join("|")).sort(), e.players.filter((p) => p.single).map((p) => p.id).sort()]);
  function swapBtnHTML(e) {
    if (swapUndo(e)) return `<button class="btn btn-secondary btn-sm" data-action="swap-idle-undo">入れ替える前に戻す</button>`;
    return Core.idleIds(e, curDay(e), curVn(e)).length >= 2 ? `<button class="btn btn-secondary btn-sm" data-action="swap-idle">前の回転に出ていない人に入れ替え</button>` : "";
  }
  App.pOff = keptNext;
  function firstRoundHTML(e, SC) {
    const pmap = playerMap(e),
      pairIdx = {},
      pairOf = {};
    // 会場を分けた日は、その会場に来る人だけの名簿
    const here = Core.venueMembers(e, curDay(e), curVn(e)),
      atV = (p) => !!p && (!here || here.has(p.id));
    e.pairs.forEach((pr, i) => {
      pairIdx[pr.a] = i;
      pairIdx[pr.b] = i;
      pairOf[pr.a] = pr;
      pairOf[pr.b] = pr;
    });
    // 名簿: 学校ごとにまとめる(学校の中は、ランクの強い順)。同じ学校のペアは、その学校の中に。学校がちがう「混合ペア」は、いちばん下に別にまとめる。ペアの2人は、かならず上下に並べる
    const isMixed = (pr) =>
      pr && pmap[pr.a] && pmap[pr.b] && (pmap[pr.a].school || "").trim() !== (pmap[pr.b].school || "").trim();
    // ペアの相手が別の会場にいる人(会場を分けた日に1人だけ移した人)。この会場ではシングルスに出る(組むときも同じ)
    const away = (p) => !!(here && pairOf[p.id] && !atV(pmap[Core.partnerOf(e, p.id)]));
    const awayName = (id) => {
      const vs = Core.venuesOf(e, curDay(e)),
        i = vs.findIndex((v) => v.id === Core.playerVenue(e, curDay(e), id));
      return i < 0 ? "別の会場" : Core.venueName(vs[i], i);
    };
    const mixedPairs = e.pairs.filter((pr) => isMixed(pr) && atV(pmap[pr.a]) && atV(pmap[pr.b])),
      mixedIds = new Set(e.pairs.filter(isMixed).flatMap((pr) => [pr.a, pr.b]));
    const base = e.players.filter((p) => atV(p) && (!mixedIds.has(p.id) || away(p)));
    /* 学校ごとに、ペアをいちばん上(ペアのランクの高い順)、その下にペアでない人(ランクの高い順)。
       ペアを作る・解くと並べ直す。ランクを変えただけでは行を動かさない(押している行が飛ばないように。開き直すと並ぶ) */
    const units = [],
      useen = new Set();
    base.forEach((p) => {
      if (useen.has(p.id)) return;
      const pr = pairOf[p.id],
        m = pr && pmap[Core.partnerOf(e, p.id)];
      if (m && !mixedIds.has(m.id) && atV(m)) {
        useen.add(p.id);
        useen.add(m.id);
        const two = [p, m].sort((x, y) => y.level - x.level || (x.name || "").localeCompare(y.name || "", "ja"));
        units.push({ id: "pair:" + pr.id, school: p.school, pair: 1, lv: Core.pairLevel(e, pr), name: two[0].name || "", members: two });
      } else {
        useen.add(p.id);
        units.push({ id: p.id, school: p.school, pair: 0, lv: p.level, name: p.name || "", members: [p] });
      }
    });
    const ordered = App.keepOrder(
      `roster:${e.id}`,
      units,
      (a, b) =>
        (a.school || "").localeCompare(b.school || "", "ja") ||
        b.pair - a.pair ||
        b.lv - a.lv ||
        a.name.localeCompare(b.name, "ja")
    );
    const rows = [],
      partnerRow = new Set();
    ordered.forEach((u) => {
      rows.push(...u.members);
      if (u.members[1]) partnerRow.add(u.members[1].id);
    });
    const mixedStart = rows.length;
    mixedPairs.forEach((pr) => {
      rows.push(pmap[pr.a], pmap[pr.b]);
      partnerRow.add(pr.b);
    });
    const schoolCount = {};
    base.forEach((p) => {
      const k = (p.school || "").trim();
      schoolCount[k] = (schoolCount[k] || 0) + 1;
    });
    let lastSchool = null;
    // 「次も抜く」の人は、この回転では休み。相方は、この回転だけシングルス(組むときも同じ)
    const off = new Set(keptNext(e)),
      mateOff = (p) => !!(pairOf[p.id] && !away(p) && !off.has(p.id) && off.has(Core.partnerOf(e, p.id)));
    const nPair = e.pairs.filter((pr) => atV(pmap[pr.a]) && atV(pmap[pr.b]) && !off.has(pr.a) && !off.has(pr.b)).length,
      nSingle = e.players.filter((p) => atV(p) && !off.has(p.id) && ((p.single && !pairOf[p.id]) || away(p) || mateOff(p))).length,
      nOut = e.players.filter((p) => playMode(e, p) === "out" && atV(p)).length,
      allOut = !(nPair + nSingle); // まだだれも出ないとき: 上に理由を出す(出場しない人は、いつでも赤で強調する。しだ 12/25)
    const firstOfPair = new Set();
    const body = rows
      .map((p, ri) => {
        const lone = away(p),
          mode = lone ? "single" : playMode(e, p),
          pr = lone ? null : pairOf[p.id],
          idx = pr ? pairIdx[p.id] : null;
        const first = pr && !firstOfPair.has(pr.id) ? (firstOfPair.add(pr.id), true) : false;
        const rd = (v, t) =>
          `<label class="rd ${mode === v ? "on" : ""}"><input type="radio" name="pm-${esc(p.id)}" value="${esc(v)}" data-change="play-mode" data-id="${esc(p.id)}" ${mode === v ? "checked" : ""}>${t}</label>`;
        const sk = (p.school || "").trim();
        let head = "";
        if (ri === mixedStart && mixedPairs.length)
          head = `<tr class="school-head mixed-head"><td colspan="5"><b>混合ペア</b> <span class="faint">学校がちがうペア ${mixedPairs.length}組</span></td></tr>`;
        else if (ri < mixedStart && !partnerRow.has(p.id) && sk !== lastSchool) {
          lastSchool = sk;
          head = `<tr class="school-head ${esc(SC.cls(p.school))}"><td colspan="5"><b>${esc(sk || "学校なし")}</b> <span class="faint">${schoolCount[sk]}人</span></td></tr>`;
        }
        const gap = `<tr class="pair-gap"><td colspan="5"></td></tr>`;
        return `${head}${first ? gap : ""}<tr class="${mode === "out" ? "row-out" : ""} ${esc(pr ? `row-pair ${first ? "pair-first" : "pair-second"}` : "")}" ${pr ? `style="--pc:var(--lg-${"abcdefgh"[idx % 8]})"` : ""}>
      <td class="c-chk"><input type="checkbox" class="chk" data-action="sel" data-id="${esc(p.id)}" ${ui.sel.includes(p.id) ? "checked" : ""} aria-label="${esc(p.name)} を選ぶ"></td>
      <td class="c-name ${esc(SC.cls(p.school))}"><b><button type="button" class="plink nmt" data-action="pplayer" data-id="${esc(p.id)}">${rbp(p)}</button></b>${pr ? ` <span class="pairlabel">ペア${Core.LETTERS[idx % 26]}</span>` : ""}${lone ? ` <span class="faint vn-away">ペアの ${pnr(e, Core.partnerOf(e, p.id))} は${esc(awayName(Core.partnerOf(e, p.id)))}</span>` : ""}${off.has(p.id) ? ` <span class="offlabel">休み</span><button type="button" class="btn btn-ghost btn-sm off-back" data-action="pkeep-off" data-id="${esc(p.id)}" aria-label="${esc(p.name)} を試合に戻す">戻す</button>` : ""}${mateOff(p) ? ` <span class="faint mate-off">相方が休み・シングルス</span>` : ""}${mode === "out" ? ` <span class="outlabel">出場しない</span>` : ""}</td>
      <td class="c-sch">${esc(p.school)}</td>
      ${pr ? (first ? `<td rowspan="2" class="pair-rank-cell c-lv"><div class="faint" style="margin-bottom:4px">ペアのランク</div>${App.levelPicker(`data-action="pair-level-set" data-pair="${esc(pr.id)}"`, Math.round(Core.pairLevel(e, pr)))}</td>` : "") : `<td class="c-lv">${App.levelPicker(`data-action="set-level" data-id="${esc(p.id)}"`, p.level)}</td>`}
      <td class="c-rd">${lone ? `<span class="faint">この会場ではシングルス</span>` : `<div class="rds">${rd("pair", "ダブルス")}${rd("single", "シングルス")}${rd("out", "出場しない")}</div>`}</td></tr>${pr && !first ? gap : ""}`;
      })
      .join("");
    const warn = [];
    if (nSingle % 2) warn.push(`シングルスが ${nSingle}人(奇数)なので、1人は休みになります。`);
    if (nPair === 1)
      warn.push(
        `ペアが1組だけです。ダブルスの試合には、2組以上必要です。${nSingle ? "この2人は、シングルスに回ります。" : ""}`
      );
    else if (nPair % 2)
      warn.push(`ペアが ${nPair}組(奇数)なので、1組の2人はシングルスに回ります(当たる相手がいないときは休み)。`);
    const day = curDay(e),
      vn = curVn(e),
      nRound = e.practice.rounds.filter((r) => inSheet(e, r)).length + 1,
      dayHead = vn ? `${Core.sheetLabel(e, day, vn)} ` : day > 1 || daysOf(e).length > 1 ? `${day}日目 ` : "";
    if (here && !here.size)
      return `<section class="card stack" id="first-round"><h2>${dayHead}1回転目を作る</h2><p class="muted" style="margin:0">この会場に来る人がまだいません。「選手」のタブの「会場を分ける」で、この会場に行く人を選んでください。</p><div class="row"><button class="btn btn-primary btn-sm" data-action="side-venues">行く人を選ぶ</button></div></section>`;
    return `<section class="card stack" id="first-round"><div class="card-head" style="margin:0"><div><h2>${dayHead}${nRound}回転目を作る</h2><p class="faint">${e.practice.rounds.length ? "前の回転の設定が入っています。この回転で変えたいところだけ直してください。" : ""}名簿で1人ずつ、ダブルス・シングルス・出場しないのどれか<span class="rk">と、ランク1〜5</span>を決めます。ペアは2人にチェックして「この2人をペアにする」を押します。学校がちがっても組めます。</p></div></div>
    <div class="row"><span class="chip chip-live">ダブルス ${nPair}組</span><span class="chip chip-ok">シングルス ${nSingle}人</span><span class="chip ${nOut ? "chip-err" : ""}">出場しない ${nOut}人</span>${off.size ? `<span class="chip chip-warn">休み ${off.size}人</span>` : ""}</div>${allOut ? `<p class="faint" style="margin:0">ダブルスかシングルスで出る人を、1人以上決めてください</p>` : ""}
    ${warn.length ? `<div class="confirm"><b>確認:</b><span>${warn.join(" ")}休みの人は、表の枠の外に出ます。</span></div>` : ""}
    <div class="row">${swapBtnHTML(e)}<button class="btn btn-secondary btn-sm" data-action="auto-pairs">同じ学校でペアを自動作成</button><button class="btn btn-secondary btn-sm" data-action="all-single">ペアになっていない人を、全員シングルスに</button><button class="btn btn-ghost btn-sm" data-action="all-out">全員を「出場しない」に戻す</button></div>
    <div class="table-wrap"><table class="ptable roster"><thead><tr><th>選ぶ</th><th>名前</th><th>学校・チーム</th><th class="rk">ランク</th><th>出場形式</th></tr></thead><tbody>${body}</tbody></table></div>
    ${e.pairs.some((pr) => atV(pmap[pr.a]) && atV(pmap[pr.b])) ? `<div class="row">${e.pairs.map((pr, i) => !(atV(pmap[pr.a]) && atV(pmap[pr.b])) ? "" : `<span class="pairchip" style="--pc:var(--lg-${esc("abcdefgh"[i % 8])})"><span class="pairlabel">ペア${Core.LETTERS[i % 26]}</span> ${pnr(e, pr.a)}・${pnr(e, pr.b)}<button class="btn btn-ghost btn-sm" data-action="pair-del" data-id="${esc(pr.id)}">解除</button></span>`).join("")}</div>` : ""}
    ${(() => {
      const sg = rows.filter((p) => !off.has(p.id) && (away(p) || mateOff(p) || playMode(e, p) === "single")),
        ot = rows.filter((p) => !away(p) && playMode(e, p) === "out"),
        nm = (p) =>
          `${rbp(p)}<span class="pschool" style="display:inline;margin-left:4px">${esc(p.school || "")}</span>`;
      return `${sg.length ? `<div class="namerow"><span class="pairlabel sgl-label">シングルス ${sg.length}人</span>${sg.map((p) => `<span class="namechip">${nm(p)}</span>`).join("")}</div>` : ""}${ot.length ? `<div class="namerow"><span class="outlabel">出場しない ${ot.length}人</span>${ot.map((p) => `<span class="namechip is-out">${nm(p)}</span>`).join("")}</div>` : ""}`;
    })()}
    <details class="more" open><summary>組み方の設定</summary><div class="settings">
      ${prioHTML(e)}
      <label class="field"><span>点数</span><select class="select" data-change="ev-points">${[["21", "21点"], ["15", "15点"], ["15n", "15点(延長なし)"], ["11", "11点"]].map(([v, l]) => `<option value="${esc(v)}" ${(e.noDeuce ? e.points + "n" : String(e.points)) === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      <label class="field"><span>ゲーム</span><select class="select" data-change="ev-games"><option value="1" ${e.games === 1 ? "selected" : ""}>1ゲーム</option><option value="3" ${e.games === 3 ? "selected" : ""}>3ゲーム(2ゲーム先取)</option></select></label></div></details>
    <div class="row"><button class="btn btn-aurora btn-lg" data-action="first-round" ${nPair + nSingle ? "" : "disabled"}>${nRound}回転目を作成</button>${nPair + nSingle ? "" : `<span class="faint">ダブルスかシングルスで出る人を、1人以上決めてください</span>`}</div></section>`;
  }
  /* 1回転目の対戦表: 番号 ①〜 / 種目 / 対戦カード / 学校名。シングルスとダブルスが同じ表に並ぶ。休みの人は、表の枠の外 */
  function mixedTableHTML(e, r, ri) {
    const nm = (ids) =>
      ids
        .filter(Boolean)
        .map((id) => `<button type="button" class="plink nmt" data-action="pplayer" data-id="${esc(id)}"><span data-pid="${esc(id)}">${pnr(e, id)}</span></button>`)
        .join("・");
    const rows = r.matches
      .map((m, i) => {
        const dbl = m.a.length === 2;
        return `<tr class="${isLive(Core.pOutcome(e, m), m) ? "row-live" : ""}"><td class="mt-court"><button type="button" class="mt-go" data-action="p-score" data-m="${esc(m.id)}" aria-label="${esc(i + 1)}番の試合の点数へ" title="点数の欄へ">${CIRC[i] || i + 1}</button></td><td class="mt-ct"><input class="court-in${esc(Core.ctCls(m.ct))}" id="ctt-${esc(m.id)}" data-input="pcourt" data-change="pcourt" data-m="${esc(m.id)}" value="${esc(m.ct || "")}" maxlength="${Core.COURT_MAX}" placeholder="コート" autocomplete="off" autocapitalize="characters" aria-label="${esc(i + 1)}番の試合のコート番号"></td><td><span class="kind ${dbl ? "k-dbl" : "k-sgl"}">${dbl ? "ダブルス" : "シングルス"}</span></td><td class="mt-vs"><b>${nm(m.a)}</b><i>vs</i><b>${nm(m.b)}</b></td><td class="mt-sch">${esc(sideSch(e, m.a))}<i>vs</i>${esc(sideSch(e, m.b))}</td></tr>`;
      })
      .join("");
    const info = (r.restInfo || [])
      .map((x) => ({ ...x, ids: x.ids.filter((id) => playerMap(e)[id]) }))
      .filter((x) => x.ids.length); // 削除した選手は出さない
    const manual = r.rest.filter((id) => !(r.autoRest || []).includes(id) && playerMap(e)[id]);
    const back = (ids) =>
      `<button class="btn btn-primary btn-sm" data-action="mixed-back" data-r="${esc(ri)}" data-ids="${esc(ids.join(","))}">戻す</button>`;
    const restBlock = `<div class="rest-out" data-drop="pteam pmember" data-drop-id="${esc(ri)}"><b>休みになっています</b>(表には入りません)${info.length ? "" : `<div class="faint" style="margin-top:6px">${manual.length ? "抜いた人は、下の「試合に入っていない人」にいます。" : "休みの人はいません。"}</div>`}${info.map((x) => `<div class="rest-row"><span class="chip chip-warn">休み</span> <b>${nm(x.ids)}</b><span class="pschool" style="display:inline">${esc(sideSch(e, x.ids))}</span> <span class="faint">${x.kind === "pair" ? "ペアの数が奇数のため、この組は休みです" : "シングルスに出る人が奇数なので、1人だけ休みになります"}</span> ${x.kind === "pair" ? back(x.ids) : `<button class="btn btn-secondary btn-sm" data-action="mixed-back" data-r="${esc(ri)}" data-ids="${esc(x.ids.join(","))}">別の人と替える</button>`}</div>`).join("")}</div>`;
    const ts = (r.toSingles || []).filter((id) => playerMap(e)[id]);
    const tsNote = ts.length
      ? `<p class="faint" style="margin:8px 0 0">${ts.map((id) => pnr(e, id)).join("・")} は、ペアの数が奇数か相方が休みなので、この回転だけシングルスで出ます。</p>`
      : "";
    return `<div class="table-wrap" style="margin-top:6px"><table class="mtable"><thead><tr><th>番号</th><th>コート</th><th>種目</th><th>対戦カード</th><th>学校名</th></tr></thead><tbody>${rows || `<tr><td colspan="5" class="faint">試合がありません</td></tr>`}</tbody></table></div>${tsNote}${restBlock}`;
  }
  function practiceHTML(e) {
    const SC = App.schoolColors(e),
      rs = e.practice.rounds,
      cumAll = Core.pCum(e);
    if (e.players.length < 2)
      return `<section class="card empty"><h2>選手が足りません</h2><p class="muted">「選手」のタブで、2人以上入れてください。</p><button class="btn btn-primary" data-action="tab" data-tab="players">選手の画面へ</button></section>`;
    return `${rs.length ? `<section class="card stack">${searchHTML(e, SC)}${SC.list.length > 1 ? `<div class="school-legend">${SC.list.map((s) => `<span class="chip ${esc(SC.cls(s))}">${esc(s)} ${e.players.filter((p) => (p.school || "").trim() === s).length}人</span>`).join("")}</div>` : ""}</section>` : ""}
    <div data-part="prounds" style="display:contents">${App.pToolsHTML ? App.pToolsHTML(e) : ""}${dayTabsHTML(e)}${rs.map((r, ri) => (inSheet(e, r) ? pRoundHTML(e, SC, ri, cumAll) : "")).join("")}${firstRoundHTML(e, SC)}</div>${App.pJumpHTML ? App.pJumpHTML(e, curSheet(e)) : ""}${App.pairBarFor(e)}${ui.ask ? askHTML(e) : ""}${ui.swapAsk ? swapAskHTML() : ""}${ui.slotAsk ? slotAskHTML(e) : ""}${ui.pPlayer ? App.playerPageHTML(e, ui.pPlayer) : ""}`;
  }
  /* 片方が休むときのポップアップ */
  function askHTML(e) {
    const a = ui.ask;
    if (a.type === "create")
      return `<div class="modal-bg"><div class="modal stack"><h3>固定ペアの片方が休みです</h3>${a.list.map((x) => `<div class="note warn">${pnr(e, x.id)} が休み → 相方の ${pnr(e, x.mate)}</div>`).join("")}<p class="muted" style="margin:0">相方はどうしますか？(今回の回転すべての組に同じ扱いです)</p>
    <div class="row"><button class="btn btn-primary" data-action="ask-create" data-k="wait">相方も待機にする</button><button class="btn btn-secondary" data-action="ask-create" data-k="swap">別の人と組む</button><button class="btn btn-ghost" data-action="ask-cancel">やめる</button></div></div></div>`;
    const r = e.practice.rounds[a.ri],
      placed = Core.pPlaced(r),
      pool = Core.partnerCandidates(
        e,
        a.mate,
        e.players.map((p) => p.id).filter((id) => !placed.includes(id) && id !== a.id)
      ).slice(0, 8);
    return `<div class="modal-bg"><div class="modal stack"><h3>${pnr(e, a.id)} を抜きます</h3><p class="muted" style="margin:0">ペアの相方 ${pnr(e, a.mate)} はどうしますか？</p>
    <div class="row"><button class="btn btn-primary" data-action="ask-go" data-k="both">相方も待機にする</button></div>
    ${pool.length ? `<div class="field"><span>その回転だけ、別の人と組む(近い順)</span><div class="rchips">${pool.map((p) => `<button class="rchip-name" style="border:1px solid var(--border-soft);border-radius:18px" data-action="ask-go" data-k="swap" data-with="${esc(p.id)}">${esc(p.name)} <span class="faint">${esc(p.school)}<span class="rk">・ランク${p.level}</span></span></button>`).join("")}</div></div>` : `<p class="faint">待機中の人がいないので、別の人とは組めません。</p>`}
    <div class="row"><button class="btn btn-ghost" data-action="ask-cancel">やめる</button></div></div></div>`;
  }

  /* ---------- 成績の画面(app-stats.js)と分け合う小さな関数 ---------- */
  const sideTxt = (e, ids) =>
    ids
      .filter(Boolean)
      .map((x) => pn(e, x))
      .join("・");
  const sideSch = (e, ids) =>
    [
      ...new Set(
        ids
          .filter((x) => x && playerMap(e)[x])
          .map((x) => (playerMap(e)[x].school || "").trim())
          .filter(Boolean)
      ),
    ].join("・");
  const playerNo = (e) => {
    const m = {};
    e.players.forEach((p, i) => (m[p.id] = i + 1));
    return m;
  };
  const idStack = (arr) => arr.filter((x) => x !== "" && x != null).join("<br>");
  App.P = { CIRC, daysOf, isLive, kindLabel, rankCell, sideTxt, sideSch, playerNo, idStack };
  App.views.rounds = practiceHTML;

  /* ---------- 操作 ---------- */
  Object.assign(A, {
    pround: () => {
      const e = ev(),
        kind = nextKindOf(e),
        ri = e.practice.rounds.length;
      if (kind === "fixed") {
        const rest = [...new Set([...ui.nextRest, ...Core.keptAt(e, ri)])],
          list = brokenFixed(e, rest);
        if (list.length) {
          ui.ask = { type: "create", list };
          render();
          return;
        }
      }
      createRound(e, false);
    },
    "pair-level-set": (b) => {
      const e = ev(),
        pr = e.pairs.find((x) => x.id === b.dataset.pair);
      if (!pr) return;
      pr.level = Core.clamp(Number(b.dataset.lv), 1, Core.RANK_MAX);
      commit();
      App.keepInPlace(b, render);
    },
    "mixed-back": (b) => {
      const e = ev(),
        r = e.practice.rounds[Number(b.dataset.r)];
      if (!r) return;
      const ids = b.dataset.ids.split(",").filter(Boolean);
      const auto = ids.every((x) => (r.autoRest || []).includes(x));
      // 空き枠があれば、そこへ入れるだけ(ほかの試合は組み直さない)
      const pair = ids.length === 2 && placeInto(r, ids);
      const done = pair ? ids : ids.length === 1 && placeInto(r, ids) ? ids : [];
      if (done.length) {
        done.forEach((x) => {
          r.rest = r.rest.filter((y) => y !== x);
          unRest(r, x);
        });
        commit();
        render();
        toast(`${done.map((x) => pn(e, x)).join("・")} を空き枠に入れました`);
        return;
      }
      if (!auto) {
        toast("空き枠がありません。⇄ で誰かと入れ替えてください");
        return;
      }
      const touched = r.matches.some((m) => m.win || m.live || !Core.isEmptyGames(m.g));
      if (touched && !App.askOk("この回転を組み直します。入れた点数と、手で入れ替えたところは消えます。組み直しますか？")) return;
      regen(
        e,
        r,
        ids,
        auto
          ? `${ids.map((x) => pn(e, x)).join("・")} を試合に入れて、別の人を休みにしました`
          : `${ids.map((x) => pn(e, x)).join("・")} を試合に戻しました`
      );
    },
    "swap-idle": () => {
      const e = ev(),
        day = curDay(e),
        vn = curVn(e),
        rs = e.practice.rounds,
        undo = { ev: e.id, day, vn, n: rs.length, last: rs[rs.length - 1].id, pairs: e.pairs.map((p) => ({ ...p })), single: new Map(e.players.map((p) => [p.id, !!p.single])) };
      const ids = Core.swapToIdle(e, day, vn);
      undo.after = formKey(e);
      ui.swapUndo = undo;
      ui.sel = [];
      commit();
      render();
      toast(`前の回転に出ていない ${ids.length}人に入れ替えました`);
    },
    "swap-idle-undo": () => {
      const e = ev(),
        u = swapUndo(e);
      if (!u) return render();
      if (formKey(e) !== u.after && !App.askOk("入れ替えたあとに直したペアやシングルスも、入れ替える前に戻ります。戻しますか？")) return;
      const pm = playerMap(e);
      e.pairs.slice().forEach((p) => Core.removePair(e, p.id)); // 解いたペアのランクは控えておく
      e.pairs = u.pairs.filter((p) => pm[p.a] && pm[p.b]);
      e.players.forEach((p) => u.single.has(p.id) && (p.single = u.single.get(p.id))); // あとから足した選手はそのまま
      ui.swapUndo = null;
      ui.sel = [];
      commit();
      render();
      toast("入れ替える前に戻しました");
    },
    /* 名簿の「戻す」: 「次も抜く」をやめて、次の回転から出す */
    "pkeep-off": (b) => {
      const e = ev();
      e.practice.dayOff = e.practice.dayOff.filter((x) => x.id !== b.dataset.id);
      commit();
      render();
      toast(`${pn(e, b.dataset.id)} は次の回転から出ます`);
    },
    "all-single": () => {
      const e = ev(),
        here = Core.venueMembers(e, curDay(e), curVn(e)); // 会場を分けた日は、この会場の人だけ
      e.players.forEach((p) => {
        if (!Core.pairOfPlayer(e, p.id) && (!here || here.has(p.id))) p.single = true;
      });
      commit();
      render();
    },
    "all-out": () => {
      const e = ev();
      const here = Core.venueMembers(e, curDay(e), curVn(e)),
        mine = (id) => !here || here.has(id);
      if (!App.askOk(here ? "この会場の人のペアも解除して、全員を「出場しない」に戻しますか？" : "ペアも解除して、全員を「出場しない」に戻しますか？")) return;
      e.pairs.slice().forEach((p) => (mine(p.a) || mine(p.b)) && Core.removePair(e, p.id));
      e.players.forEach((p) => mine(p.id) && (p.single = false));
      commit();
      render();
    },
    "first-round": () => {
      const e = ev(),
        day = curDay(e),
        vn = curVn(e),
        n = insertAt(e, day),
        g = Core.genMixed(e, n, keptNext(e), undefined, [], day, vn);
      if (!g.matches.length) {
        toast(
          `試合を作れません(今はペア${e.pairs.length}組)。ダブルスはペアが2組以上、シングルスは2人以上いると試合になります。`
        );
        return;
      }

      const r = {
        id: uid(),
        day,
        ...(vn ? { vn } : {}),
        kind: "mixed",
        fixed: false,
        rest: g.rest,
        autoRest: g.autoRest,
        restInfo: g.restInfo,
        toSingles: g.toSingles,
        out: g.out,
        matches: g.matches,
      };
      addRound(e, n, r);
      ui.sel = [];
      commit();
      render();
      toast(
        `${Core.roundTitle(e, n)}を作りました(${g.matches.length}試合${g.restInfo.length ? "・休みの人がいます" : ""})`
      );
      setTimeout(() => {
        showRound(document.getElementById(`round-${r.id}`));
      }, 50);
    },
    "ask-create": (b) => {
      const e = ev();
      ui.ask = null;
      createRound(e, b.dataset.k === "swap");
    },
    "ask-cancel": () => {
      ui.ask = null;
      render();
    },
    "ask-go": (b) => {
      const e = ev(),
        a = ui.ask,
        r = e.practice.rounds[a.ri],
        m = r.matches[a.mi];
      ui.ask = null;
      if (b.dataset.k === "both") {
        [a.id, a.mate].forEach((x) => takeOut(e, r, x));
        toast("ペアごと「今回だけ抜く」にしました");
      } else {
        const w = b.dataset.with;
        r.rest = r.rest.filter((x) => x !== w);
        takeOut(e, r, a.id);
        const sd = m.a.includes(a.mate) ? "a" : "b";
        const i = m[sd].indexOf(null);
        if (i >= 0) m[sd][i] = w;
        emptyLast(r);
        toast(`${pn(e, a.mate)} の相方を ${pn(e, w)} にしました(この回転だけ)`);
      }
      commit();
      render();
    },
    popen: (b) => {
      ui.pOpen = ui.pOpen === b.dataset.m ? null : b.dataset.m;
      render();
    },
    pout: (b) => {
      const e = ev(),
        r = e.practice.rounds[Number(b.dataset.r)],
        m = r.matches[Number(b.dataset.m)],
        side = b.dataset.s,
        id = m[side][Number(b.dataset.p)];
      if (!id) return;
      App.drops.pmember(`${b.dataset.r}:${b.dataset.m}:${side}:${b.dataset.p}`, b.dataset.r);
    },
    "pout-team": (b) => {
      App.drops.pteam(`${b.dataset.r}:${b.dataset.m}:${b.dataset.s}`, b.dataset.r);
    },
    "pbench-rest": (b) => {
      const e = ev(),
        r = e.practice.rounds[Number(b.dataset.r)];
      if (!r.rest.includes(b.dataset.id)) r.rest.push(b.dataset.id);
      commit();
      render();
    },
    pkeep: (b) => {
      const e = ev(),
        ri = Number(b.dataset.r),
        id = b.dataset.id;
      if (e.practice.rounds[ri].kind === "mixed") {
        // 混ぜた回転: 印だけ付ける。次の回転を作るときに休みになる(もうある回転は変えない)
        const on = !isKept(e, id, ri),
          mate = Core.partnerOf(e, id);
        e.practice.dayOff = e.practice.dayOff.filter((x) => x.id !== id);
        if (on) e.practice.dayOff.push({ id, from: ri });
        commit();
        App.keepInPlace(b, render);
        toast(
          on
            ? `${pn(e, id)} は次の回転も休みにします${mate && !isKept(e, mate, ri) ? `(相方の ${pn(e, mate)} はシングルスで出ます)` : ""}`
            : `${pn(e, id)} は次の回転から出ます`
        );
        return;
      }
      if (isKept(e, id, ri)) {
        e.practice.dayOff = e.practice.dayOff.filter((x) => x.id !== id);
        e.practice.rounds.forEach((x, k) => {
          if (k > ri) x.rest = x.rest.filter((y) => y !== id);
        });
      } else {
        const r = e.practice.rounds[ri];
        e.practice.dayOff = e.practice.dayOff.filter((x) => x.id !== id).concat({ id, from: ri });
        if (!r.rest.includes(id)) r.rest.push(id);
        e.practice.rounds.forEach((x, k) => {
          if (k > ri && !Core.pPlaced(x).includes(id) && !x.rest.includes(id)) x.rest.push(id);
        });
      }
      commit();
      render();
    },
    "pair-solos": (b) => {
      const e = ev(),
        r = e.practice.rounds[Number(b.dataset.r)];
      if (!r) return;
      const placed = Core.pPlaced(r),
        solo = (r.left || []).filter((id) => !placed.includes(id) && playerMap(e)[id]);
      if (solo.length < 2) return;
      // 相方がいない人のうち、ランクがいちばん近い2人を組ませる
      let best = [solo[0], solo[1]],
        bd = Infinity;
      for (let i = 0; i < solo.length; i++)
        for (let j = i + 1; j < solo.length; j++) {
          const d = Math.abs(playerMap(e)[solo[i]].level - playerMap(e)[solo[j]].level);
          if (d < bd) {
            bd = d;
            best = [solo[i], solo[j]];
          }
        }
      Core.makePair(e, best[0], best[1]);
      const benched = e.players.map((p) => p.id).filter((id) => !placed.includes(id) && !r.rest.includes(id)); // 人数の余りで待機の人(手で抜いた人は含めない)
      regen(e, r, benched, `${pn(e, best[0])}・${pn(e, best[1])} をペアにして、組み直しました`);
    },
    pback: (b) => {
      const e = ev();
      bringBack(e, e.practice.rounds[Number(b.dataset.r)], b.dataset.id);
    },
    preg: (b) => {
      ui.confirm = `preg:${b.dataset.r}`;
      render();
    },
    "preg-yes": (b) => {
      const e = ev(),
        r = rById(e, b.dataset.r);
      ui.confirm = null;
      regen(e, r, [], "組み直しました");
    },
    pmdel: (b) => {
      ui.confirm = ui.confirm === `pmdel:${b.dataset.m}` ? null : `pmdel:${b.dataset.m}`;
      render();
    },
    "pmdel-yes": (b) => {
      const e = ev(),
        r = e.practice.rounds.find((x) => x.matches.some((m) => m.id === b.dataset.m));
      ui.confirm = null;
      if (!r) return render();
      const mi = r.matches.findIndex((m) => m.id === b.dataset.m),
        m = r.matches[mi],
        ids = [...m.a, ...m.b].filter(Boolean);
      ids.forEach((id) => takeOut(e, r, id));
      r.matches.splice(mi, 1);
      if (ui.pOpen === m.id) ui.pOpen = null;
      commit();
      render();
      toast(ids.length ? `試合を消しました。${ids.map((x) => pn(e, x)).join("・")} は「休み」にしました` : "試合を消しました");
    },
    pslot: (b) => {
      ui.slotAsk = { ri: Number(b.dataset.r), key: b.dataset.dropId };
      render();
    },
    "pslot-go": (b) => {
      const a = ui.slotAsk;
      ui.slotAsk = null;
      if (!a) return render();
      App.drops.pbenchp(`${a.ri}:${b.dataset.id}`, a.key);
      if (document.querySelector(".slot-ask")) render();
    },
    "pslot-no": () => {
      ui.slotAsk = null;
      render();
    },
    "pslot-bg": (b, evt) => {
      if (evt && evt.target !== b) return;
      ui.slotAsk = null;
      render();
    },
    pdel: (b) => {
      ui.confirm = `pdel:${b.dataset.r}`;
      render();
    },
    "pdel-yes": (b) => {
      const e = ev(),
        at = e.practice.rounds.findIndex((r) => r.id === b.dataset.r);
      if (at >= 0) e.practice.dayOff.forEach((x) => x.from > at && x.from--); // 「次も抜く」の開始位置もずらす
      e.practice.rounds = e.practice.rounds.filter((r) => r.id !== b.dataset.r);
      ui.confirm = null;
      commit();
      render();
      toast("消しました");
    },
    "prio-mv": (b) => {
      const l = prioShown(ev().practice),
        i = l.indexOf(b.dataset.k),
        j = i + Number(b.dataset.d);
      if (i < 0 || j < 0 || j >= l.length) return;
      prioMove(b.dataset.k, l[j]);
    },
    /* 試合開始: 押すと「試合中」。もう一度押すと取り消し。勝敗が決まれば自然に消える */
    plive: (b) => {
      const [, m] = matchById(ev(), b.dataset.m);
      if (!m) return;
      m.live = !isLive(Core.pOutcome(ev(), m), m);
      commit();
      render();
    },
    pplayer: (b) => {
      ui.pPlayer = b.dataset.id;
      ui.pPair = null;
      render();
    },
    /* ダブルスの勝率: ペアの名前を押すと、そのペアの試合の一覧 */
    ppair: (b) => {
      ui.pPair = b.dataset.ids;
      ui.pPlayer = null;
      render();
    },
    "ppair-close": () => {
      ui.pPair = null;
      render();
    },
    "ppair-close-bg": (b, evt) => {
      if (evt.target === b) {
        ui.pPair = null;
        render();
      }
    },
    "pplayer-close": () => {
      ui.pPlayer = null;
      render();
    },
    "pplayer-close-bg": (b, evt) => {
      if (evt.target === b) {
        ui.pPlayer = null;
        render();
      }
    },
    "day-add": () => {
      const e = ev(),
        d = shownDays(e) + 1;
      if (d > DAY_TABS) return;
      (ui.dayMax || (ui.dayMax = {}))[e.id] = d;
      setDay(e, d); // 新しい日は会場を分けない(今までどおり)。分けるときは「＋ 会場」
      ui.pOpen = null;
      ui.confirm = null;
      ui.sel = [];
      render();
    },
    "day-del": (b) => {
      const e = ev(),
        d = Number(b.dataset.d);
      if (d < 2) return;
      // 回転がある日と、会場を分けた日(行き先を選んだ手間が消える)は確かめてから
      if (e.practice.rounds.some((r) => r.day === d) || Core.venuesOf(e, d).length) {
        ui.confirm = `dday:${d}`;
        render();
        return;
      }
      removeDay(e, d);
      ui.confirm = null;
      ui.pOpen = null;
      commit();
      render();
      toast(`${d}日目を消しました`);
    },
    "day-del-yes": (b) => {
      const e = ev(),
        d = Number(b.dataset.d);
      if (d < 2) return;
      removeDay(e, d);
      ui.confirm = null;
      ui.pOpen = null;
      commit();
      render();
      toast(`${d}日目を消しました`);
    },
    /* 会場ごとに分ける: 2つの会場を作る。その日の回転と選手は、まず1つ目の会場に入れる */
    "vn-split": () => {
      const e = ev(),
        day = curDay(e);
      if (Core.venuesOf(e, day).length) return;
      const v1 = { id: uid(), day, name: "", ids: [] },
        v2 = { id: uid(), day, name: "", ids: [] };
      e.practice.venues = (e.practice.venues || []).concat(v1, v2);
      e.practice.rounds.forEach((r) => {
        if (r.day === day) r.vn = v1.id;
      });
      ui.vnOpen = `${e.id}:${day}`;
      setDay(e, day, v1.id);
      commit();
      render();
      toast("会場を2つにしました。会場の名前と、1人ずつの行き先を選んでください");
    },
    "vn-school": (b) => {
      const e = ev(),
        day = curDay(e),
        ps = e.players.filter((p) => (p.school || "").trim() === b.dataset.sch);
      ps.forEach((p) => setVenue(e, day, p.id, b.dataset.vn));
      commit();
      App.keepInPlace ? App.keepInPlace(b, render) : render();
      // ほかの学校とのペアの相手は動かさない(知らせるだけ)
      const apart = ps.filter((p) => {
        const m = Core.partnerOf(e, p.id);
        return m && !ps.some((x) => x.id === m) && Core.playerVenue(e, day, m) !== b.dataset.vn;
      });
      if (apart.length)
        toast(`${apart.map((p) => pn(e, Core.partnerOf(e, p.id))).join("・")} (ほかの学校のペアの相手)は、今の会場のままです`);
    },
    "vn-player": (b) => {
      const e = ev(),
        day = curDay(e),
        id = b.dataset.id,
        mate = Core.partnerOf(e, id);
      if (Core.playerVenue(e, day, id) === b.dataset.vn) return;
      if (mate && Core.playerVenue(e, day, mate) !== b.dataset.vn) {
        ui.vnAsk = { ev: e.id, id, vn: b.dataset.vn };
        render();
        return;
      }
      setVenue(e, day, id, b.dataset.vn);
      commit();
      App.keepInPlace ? App.keepInPlace(b, render) : render();
    },
    "vn-fold": (b, evt) => {
      if (evt) evt.preventDefault();
      const e = ev(),
        d = b.closest("details"),
        f = ui.vnFold || (ui.vnFold = {});
      if (d && d.open) f[e.id] = true;
      else {
        delete f[e.id];
        ui.vnOpen = `${e.id}:${curDay(e)}`;
      }
      App.keepInPlace ? App.keepInPlace(b, render) : render();
    },
    "vn-ask": (b) => {
      const e = ev(),
        a = ui.vnAsk;
      ui.vnAsk = null;
      if (!a || a.ev !== e.id || b.dataset.k === "no") return render();
      setVenue(e, curDay(e), a.id, a.vn, b.dataset.k === "both");
      commit();
      render();
    },
    "vn-ask-bg": (b, evt) => {
      if (evt && evt.target !== b) return;
      ui.vnAsk = null;
      render();
    },
    "vn-day": (b) => {
      const e = ev();
      setDay(e, Number(b.dataset.d));
      render();
    },
    "vn-add": () => {
      const e = ev(),
        day = curDay(e),
        vs = Core.venuesOf(e, day);
      if (!vs.length || vs.length >= Core.VENUE_MAX) return;
      const v = { id: uid(), day, name: "", ids: [] };
      e.practice.venues.push(v);
      ui.vnOpen = `${e.id}:${day}`;
      setDay(e, day, v.id);
      commit();
      render();
    },
    "vn-del": (b) => {
      const e = ev(),
        day = curDay(e),
        vs = Core.venuesOf(e, day),
        i = vs.findIndex((v) => v.id === b.dataset.vn);
      if (i < 0 || vs.length < 2) return;
      const v = vs[i],
        name = Core.venueName(v, i),
        rs = e.practice.rounds,
        gone = rs.filter((r) => r.day === day && Core.vnOf(e, r) === v.id);
      if (
        !App.askOk(
          gone.length
            ? `「${name}」を消します。この会場の回転 ${gone.length}つと、入れた結果も消えます。この会場の人は、ほかの会場に移ります。消しますか？`
            : `「${name}」を消します。この会場の人は、ほかの会場に移ります。消しますか？`
        )
      )
        return;
      e.practice.dayOff.forEach((x) => (x.from -= rs.slice(0, x.from).filter((r) => gone.includes(r)).length));
      e.practice.rounds = rs.filter((r) => !gone.includes(r));
      e.practice.venues = e.practice.venues.filter((x) => x !== v);
      // 1つ目の会場を消したら、残った回転の会場の印を付け直す
      const first = Core.venuesOf(e, day)[0];
      e.practice.rounds.forEach((r) => {
        if (r.day === day && !Core.venuesOf(e, day).some((x) => x.id === r.vn)) r.vn = first.id;
      });
      setDay(e, day, first.id);
      ui.pOpen = null;
      commit();
      render();
      toast(`「${name}」を消しました`);
    },
    /* 会場が1つだけのとき: 分けるのをやめる(回転は残る) */
    "vn-off": () => {
      const e = ev(),
        day = curDay(e);
      if (Core.venuesOf(e, day).length !== 1) return;
      e.practice.venues = e.practice.venues.filter((v) => v.day !== day);
      if (!e.practice.venues.length) delete e.practice.venues;
      e.practice.rounds.forEach((r) => {
        if (r.day === day) delete r.vn;
      });
      commit();
      render();
      toast(`${day}日目を、会場で分けない形に戻しました`);
    },
    "day-sel": (b) => {
      const e = ev();
      setDay(e, Number(b.dataset.d), b.dataset.vn || undefined);
      ui.pOpen = null;
      ui.confirm = null;
      render();
      const bar = $(".p-dbar");
      if (bar) {
        // 上に残るバーのとき: 選んだ日・会場の始まりを、バーのすぐ下に出す(選手用の画面と同じ)
        const nx = bar.nextElementSibling,
          d = nx ? nx.getBoundingClientRect().top - bar.getBoundingClientRect().bottom - 10 : 0;
        if (d < 0) window.scrollBy(0, d);
        return;
      }
      const n = $(".day-tabs");
      if (n && n.getBoundingClientRect().top < 70) n.scrollIntoView({ block: "start", behavior: "instant" });
    },
    /* 回転へ飛ぶ(上のバーの「○回転目」「＋ 次の回転」)。その回転の始まりを、バーのすぐ下に出す */
    "p-rjump": (b) => {
      const n = b.dataset.r ? document.getElementById(`round-${b.dataset.r}`) : document.getElementById("first-round");
      if (!n) return;
      showRound(n, "instant");
      App.pRtabsMark && App.pRtabsMark();
    },
    /* 対戦表の番号: その試合のカードを上のバーのすぐ下に出して、まだ入っていない点数の欄にカーソルを置く。終わった試合は、カードへ動くだけ */
    "p-score": (b) => {
      const n = document.getElementById(`pm-${b.dataset.m}`);
      if (!n) return;
      showRound(n, "instant");
      const box = n.classList.contains("is-done") ? null : [...n.querySelectorAll("input.score")].find((x) => !x.value);
      if (box) box.focus({ preventScroll: true });
      n.style.boxShadow = "0 0 0 4px var(--accent)";
      setTimeout(() => (n.style.boxShadow = ""), 1400);
    },
    pjump: (b) => {
      {
        const e = ev(),
          [r] = matchById(e, b.dataset.m);
        if (r) setDay(e, r.day, Core.vnOf(e, r) || undefined);
      }
      ui.pPlayer = null;
      ui.tab = "rounds";
      ui.pOpen = null; // 点数の欄はいつも出ている(12/26)。前は開いた印にしていたが、ほかの試合の欄を押したときに描き直しが入るのでやめた
      render();
      const n = document.getElementById(`pm-${b.dataset.m}`);
      if (n) {
        n.scrollIntoView({ block: "center", behavior: "smooth" });
        n.style.boxShadow = "0 0 0 4px var(--accent)";
        setTimeout(() => (n.style.boxShadow = ""), 1400);
      }
    },
    qclear: () => {
      ui.q = "";
      render();
      const n = $("#q");
      if (n) n.focus({ preventScroll: true });
    },
  });
  Object.assign(Ch, {
    "vn-name": (t) => {
      const e = ev(),
        v = (e.practice.venues || []).find((x) => x.id === t.dataset.vn);
      if (!v) return;
      v.name = Core.venueText(t.value);
      commit();
      // Tab で次の欄やボタンへ移ってから描き直し、移った先にもう一度カーソルを置く(すぐ描き直すと、次に入れなかった)
      setTimeout(() => {
        const a = document.activeElement,
          key = a && a !== document.body && a.dataset ? [a.tagName, a.dataset.action || "", a.dataset.change || "", a.dataset.vn || "", a.dataset.id || ""] : null;
        render();
        if (!key) return;
        const n = [...document.querySelectorAll(key[0].toLowerCase())].find(
          (x) => (x.dataset.action || "") === key[1] && (x.dataset.change || "") === key[2] && (x.dataset.vn || "") === key[3] && (x.dataset.id || "") === key[4]
        );
        if (n && document.activeElement !== n) n.focus({ preventScroll: true });
      }, 0);
    },
    pcourt: (t) => setCourt(t, true),
    "play-mode": (t) => {
      const e = ev(),
        id = t.dataset.id,
        p = playerMap(e)[id];
      if (!p) return;
      const pr = Core.pairOfPlayer(e, id),
        v = t.value;
      if (v === "pair") {
        if (!pr) toast("ペアにするには、2人にチェックを入れて「この2人をペアにする」を押してください");
        render();
        return;
      }
      if (
        pr &&
        !App.askOk(
          `${p.name} は、${pn(e, pr.a === id ? pr.b : pr.a)} とペアになっています。ペアを解除しますか？(相方は「出場しない」になります)`
        )
      ) {
        render();
        return;
      }
      if (pr) Core.removePair(e, pr.id);
      p.single = v === "single";
      if (p.single) e.practice.dayOff = e.practice.dayOff.filter((x) => x.id !== id); // 名簿で出ると決めたら「次も抜く」は終わり
      commit();
      render();
    },
    "p-prio-on": (t) => {
      const k = t.dataset.key,
        f = Core.PRIO_FLAG[k],
        o = ev().practice;
      if (!f) return;
      if (t.checked) {
        /* 使う項目のいちばん下に入れる */
        const on = prioShown(o).filter((x) => x !== k && Core.PRIO_ON[x](o)),
          off = prioShown(o).filter((x) => x !== k && !Core.PRIO_ON[x](o));
        on.push(k);
        o.prio = on.concat(off);
      }
      o[f] = t.checked;
      if (!t.checked) o.prio = prioShown(o);
      commit();
      render();
    },
    "p-opt": (t) => {
      ev().practice[t.dataset.key] = t.checked;
      commit();
      render();
    },
    /* 成績を学校でしぼる(画面だけ。保存はしない) */
    pschool: (t) => {
      ui.pSchool = t.value;
      render();
    },
    "p-scope": (t) => {
      ev().practice.repeatScope = t.value === "day" ? "day" : "all";
      commit();
      render();
    },
    "p-tol": (t) => {
      ev().practice.tol = clamp(Number(t.value), 0, Core.RANK_MAX - 1);
      commit();
      render();
    },
  });
  const prioMove = (from, to) => {
    const o = ev().practice,
      l = prioShown(o),
      i = l.indexOf(from),
      j = l.indexOf(to);
    if (i < 0 || j < 0 || i === j) return;
    l.splice(i, 1);
    l.splice(j, 0, from);
    o.prio = l;
    commit();
    render();
  };
  App.drops.prio = prioMove;
  const prevIn = App.input;
  App.input = (t) => {
    if (prevIn(t)) return true;
    const e = ev();
    if (t.dataset.input === "q") {
      applySearch(t);
      return true;
    }
    if (t.dataset.input === "pcourt") {
      setCourt(t, false);
      return true;
    }
    if (t.dataset.input === "pscore") {
      const [, m] = matchById(e, t.dataset.m);
      if (!m) return true;
      const g = Number(t.dataset.g),
        s = Number(t.dataset.s);
      App.scoreCommit(
        e,
        t,
        (n) => {
          while (m.g.length <= g) m.g.push([null, null]);
          m.g[g][s] = n;
          m.win = null;
          if (m.g.every((x) => x[0] == null && x[1] == null)) m.g = [];
        },
        () => m.g,
        `ps-${m.id}`
      );
      return true;
    }
    return false;
  };
  function applySearch(t) {
    const pos = t.selectionStart;
    ui.q = t.value;
    /* 検索の欄はそのままにして、結果のところ(data-part)だけ描き直す。「消す」は出すか隠すかだけ */
    const cb = t.parentNode && t.parentNode.querySelector('[data-action="qclear"]');
    if (cb) cb.hidden = !t.value;
    if (document.querySelector("[data-part]")) return App.renderPart();
    render();
    const n = $("#q");
    if (n) {
      n.focus({ preventScroll: true });
      try {
        n.setSelectionRange(pos, pos);
      } catch (x) {}
    }
  }
  App.applySearch = applySearch;

  /* ---------- Excel に出す表(練習試合) ---------- */
  App.blocks.push((e) => {
    if (e.mode !== "practice" || !e.practice.rounds.length) return null;
    const hasVn = !!(e.practice.venues && e.practice.venues.length),
      vnTxt = (r) => {
        const vs = Core.venuesOf(e, r.day),
          i = vs.findIndex((v) => v.id === Core.vnOf(e, r));
        return i < 0 ? "" : Core.venueName(vs[i], i);
      };
    const rows = [
      ["回転", "日", ...(hasVn ? ["会場"] : []), "形式", "試合", "コート", "左", "左の学校", "右", "右の学校", ...App.gameHeads(e), "勝ち"],
    ];
    e.practice.rounds.forEach((r, ri) =>
      r.matches.forEach((m, mi) => {
        const o = Core.pOutcome(e, m);
        rows.push([
          Core.roundNo(e, ri),
          r.day,
          ...(hasVn ? [vnTxt(r)] : []),
          m.a.length === 2 ? "ダブルス" : "シングルス",
          mi + 1,
          m.ct || "",
          sideTxt(e, m.a),
          sideSch(e, m.a),
          sideTxt(e, m.b),
          sideSch(e, m.b),
          ...App.xlGames(e, m.g),
          o.winner ? (o.winner === "a" ? "左" : "右") : "",
        ]);
      })
    );
    const st = Core.pStats(e),
      srows = [["選手", "学校", "ランク", "試合", "勝", "敗", "勝率(%)", ...st.days.map((d) => `${d}日目勝率(%)`)]];
    st.rows
      .slice()
      .sort(
        (a, b) =>
          (a.p.school || "").localeCompare(b.p.school || "", "ja") ||
          b.p.level - a.p.level ||
          a.p.name.localeCompare(b.p.name, "ja")
      )
      .forEach((r) =>
        srows.push([
          r.p.name,
          r.p.school,
          r.p.level,
          r.games,
          r.w,
          r.l,
          r.rate == null ? "" : r.rate,
          ...st.days.map((d) => (r.day[d].rate == null ? "" : r.day[d].rate)),
        ])
      );
    const blocks = [
      { title: "回転ごとの対戦と結果", rows },
      { title: "成績(個人)", rows: srows },
    ];
    const ps = Core.pairStats(e);
    if (ps.length)
      blocks.push({
        title: "成績(ペア)",
        rows: [
          ["ペア", "学校", "試合", "勝", "敗", "勝率(%)"],
          ...ps.map((p) => [sideTxt(e, p.ids), sideSch(e, p.ids), p.games, p.w, p.l, p.rate == null ? "" : p.rate]),
        ],
      });
    return blocks;
  });

  /* ============ ドラッグ&ドロップ(マウスでも指でも) ============ */
  let drag = null,
    suppressUntil = 0;
  const dropAt = (x, y, kind) => {
    const el = document.elementFromPoint(x, y);
    if (!el) return null;
    for (let n = el; n; n = n.parentElement)
      if (n.dataset && n.dataset.drop && n.dataset.drop.split(" ").includes(kind)) return n;
    return null;
  };
  /* 指で触ったとき: スクロールと間違えないように、長押し(0.35秒)してから動かしたときだけドラッグにする */
  const HOLD = 350;
  document.addEventListener("pointerdown", (evt) => {
    const el = evt.target.closest && evt.target.closest("[data-drag]");
    if (!el || evt.button > 0 || evt.target.closest("select,input,textarea,a,button:not(.plink)")) return; // 名前(.plink)をつかんでもドラッグできる
    const touch = evt.pointerType === "touch" || evt.pointerType === "pen";
    drag = {
      el,
      kind: el.dataset.drag,
      id: el.dataset.dragId,
      label: el.dataset.dragLabel || "",
      x: evt.clientX,
      y: evt.clientY,
      on: false,
      ghost: null,
      over: null,
      touch,
      armed: !touch,
    };
    if (touch) {
      const d = drag;
      d.timer = setTimeout(() => {
        if (drag !== d) return;
        d.armed = true;
        el.classList.add("drag-armed");
        try {
          navigator.vibrate && navigator.vibrate(12);
        } catch (x) {}
      }, HOLD);
    }
  });
  // 長押しが済んだあとの指の動きは、スクロールにしない
  addEventListener(
    "touchmove",
    (t) => {
      if (drag && drag.armed && drag.touch) t.preventDefault();
    },
    { passive: false }
  );
  addEventListener(
    "pointermove",
    (evt) => {
      if (!drag) return;
      if (!drag.on) {
        const far = Math.hypot(evt.clientX - drag.x, evt.clientY - drag.y);
        if (!drag.armed) {
          // 長押しの前に動いた = スクロール。ドラッグはやめる
          if (far >= 8) endDrag(true);
          return;
        }
        if (far < 6) return;
        drag.on = true;
        drag.ghost = document.createElement("div");
        drag.ghost.className = "drag-ghost";
        drag.ghost.textContent = drag.label;
        document.body.appendChild(drag.ghost);
        drag.el.classList.add("drag-src");
        document.body.classList.add("is-dragging");
      }
      evt.preventDefault();
      drag.cx = evt.clientX;
      drag.cy = evt.clientY;
      const z = parseFloat(getComputedStyle(document.documentElement).zoom) || 1; // PCでは表示を110%にしているので、指の位置に合わせる
      drag.ghost.style.transform = `translate(${(evt.clientX + 12) / z}px,${(evt.clientY + 12) / z}px)`;
      updateOver();
      if (!drag.raf) drag.raf = requestAnimationFrame(autoScroll);
    },
    { passive: false }
  );
  function updateOver() {
    const t = dropAt(drag.cx, drag.cy, drag.kind);
    if (t !== drag.over) {
      if (drag.over) drag.over.classList.remove("drop-over");
      drag.over = t;
      if (t) t.classList.add("drop-over");
    }
  }
  function autoScroll() {
    if (!drag || !drag.on) return;
    const edge = 80,
      y = drag.cy,
      v =
        y < edge ? -Math.ceil((edge - y) / 4) : y > innerHeight - edge ? Math.ceil((y - (innerHeight - edge)) / 4) : 0;
    if (v) {
      scrollBy(0, v);
      updateOver();
    }
    drag.raf = requestAnimationFrame(autoScroll);
  }
  function endDrag(cancel) {
    if (!drag) return;
    const d = drag;
    drag = null;
    clearTimeout(d.timer);
    d.el.classList.remove("drag-armed");
    if (d.raf) cancelAnimationFrame(d.raf);
    if (d.ghost) d.ghost.remove();
    d.el.classList.remove("drag-src");
    if (d.over) d.over.classList.remove("drop-over");
    document.body.classList.remove("is-dragging");
    if (d.on) suppressUntil = Date.now() + 350;
    if (!d.on || cancel || !d.over) return;
    const f = App.drops[d.kind];
    if (!f) return;
    // 練習試合の選手・ペアの入れ替えは、ドラッグで離したら確かめてから
    if (PICK.has(d.kind)) {
      const to = d.over;
      if (to.dataset.dropId === d.id && d.kind !== "pbenchp") return;
      const toLabel = to.dataset.dragLabel || (to.closest("[data-drag-label]") && to.closest("[data-drag-label]").dataset.dragLabel) || "";
      const place = to.classList.contains("empty-slot") ? "空き枠" : to.matches(".bench,.rest-out") ? "試合に入っていない人の場所" : "";
      ui.swapAsk = {
        kind: d.kind,
        from: d.id,
        to: to.dataset.dropId,
        text: place ? `「${d.label}」を${place}へ動かしますか？` : toLabel ? `「${d.label}」と「${toLabel}」を入れ替えますか？` : `「${d.label}」をここへ動かしますか？`,
      };
      return render();
    }
    f(d.id, d.over.dataset.dropId);
  }
  function swapAskHTML() {
    const a = ui.swapAsk;
    return `<div class="modal-bg" data-action="swap-no-bg"><div class="modal stack swap-ask" role="dialog" aria-label="入れ替えの確認"><h3>${esc(a.text)}</h3><div class="row"><button class="btn btn-primary" data-action="swap-yes">${a.kind === "pteam" || /入れ替え/.test(a.text) ? "入れ替える" : "動かす"}</button><button class="btn btn-secondary" data-action="swap-no">やめる</button></div></div></div>`;
  }
  A["swap-yes"] = () => {
    const a = ui.swapAsk;
    ui.swapAsk = null;
    if (a && App.drops[a.kind]) App.drops[a.kind](a.from, a.to);
    if (document.querySelector(".swap-ask")) render(); // 途中でやめたとき(登録ペアの確認で「いいえ」)も、確認の画面は閉じる
  };
  A["swap-no"] = () => {
    ui.swapAsk = null;
    render();
  };
  A["swap-no-bg"] = (b, ev) => {
    if (ev && ev.target !== b) return;
    A["swap-no"]();
  };
  addEventListener("pointerup", () => endDrag(false));
  addEventListener("pointercancel", () => endDrag(true));
  addEventListener(
    "click",
    (c) => {
      if (Date.now() < suppressUntil) {
        c.stopPropagation();
        c.preventDefault();
      }
    },
    true
  );
  addEventListener("keydown", (evt) => {
    if (evt.key === "Escape") {
      endDrag(true);
      if (pick) return setPick(null);
      if (ui.swapAsk || ui.slotAsk) {
        ui.swapAsk = ui.slotAsk = null;
        return render();
      }
      if (ui.ask) {
        ui.ask = null;
        render();
      } else if (ui.pPlayer) {
        ui.pPlayer = null;
        render();
      } else if (ui.pPair) {
        ui.pPair = null;
        render();
      } else if (ui.pOpen) {
        ui.pOpen = null;
        render();
      }
    }
  });

  /* ============ タップで入れ替え(タブレットでドラッグしにくいとき) ============
     ⇄ を押す(または名前の横の空いたところ・ペアの ⠿ をタップ)と選んだ状態になり、
     次にタップした相手・空き枠・待機の場所へ、ドラッグしたときと同じように動かす */
  const PICK = new Set(["pmember", "pteam", "pbenchp"]);
  let pick = null;
  function setPick(p) {
    pick = p;
    document.body.dataset.pick = p ? p.kind : "";
    if (!p) delete document.body.dataset.pick;
    let st = document.getElementById("pick-style");
    if (!st) {
      st = document.createElement("style");
      st.id = "pick-style";
      document.head.appendChild(st);
    }
    st.textContent = p ? `[data-drag="${esc(p.kind)}"][data-drag-id="${CSS.escape(p.id)}"]{outline:3px solid var(--accent);outline-offset:2px;background:var(--accent-soft)}` : "";
    let bar = document.getElementById("pick-bar");
    if (!p) return bar && bar.remove();
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "pick-bar";
      bar.setAttribute("role", "status");
      document.body.appendChild(bar);
    }
    const where =
      p.kind === "pteam"
        ? "入れ替えるペア、または「試合に入っていない人」の場所"
        : p.kind === "pbenchp"
          ? "入れる場所(選手・空き枠)"
          : "入れ替える相手・空き枠、または「試合に入っていない人」の場所";
    bar.innerHTML = `<span><b>「${esc(p.label)}」を選びました。</b>${where}をタップしてください</span><button class="btn btn-secondary btn-sm" data-pick-cancel>やめる</button>`;
  }
  App.pickCancel = () => setPick(null);
  A.pick = (b) => {
    if (pick && pick.kind === b.dataset.kind && pick.id === b.dataset.id) return setPick(null);
    setPick({ kind: b.dataset.kind, id: b.dataset.id, label: b.dataset.label || "" });
  };
  addEventListener(
    "click",
    (c) => {
      const t = c.target;
      if (!t.closest || Date.now() < suppressUntil) return;
      if (t.closest("[data-pick-cancel]")) {
        c.stopImmediatePropagation();
        return setPick(null);
      }
      if (!pick) {
        // ボタン以外のところ(ペアの ⠿・名前の横)をタップしたら選ぶ
        const d = t.closest("[data-drag]");
        if (!d || !PICK.has(d.dataset.drag) || t.closest("select,button,input,textarea,a")) return;
        c.stopImmediatePropagation();
        return setPick({ kind: d.dataset.drag, id: d.dataset.dragId, label: d.dataset.dragLabel || "" });
      }
      if (t.closest("#pick-bar")) return;
      // 選んでいる最中: 自分をもう一度タップしたらやめる。動かせる場所なら動かす
      const src = t.closest(`[data-drag="${pick.kind}"]`);
      const dst = (() => {
        for (let n = t; n; n = n.parentElement) if (n.dataset && n.dataset.drop && n.dataset.drop.split(" ").includes(pick.kind)) return n;
        return null;
      })();
      const own = (src && src.dataset.dragId === pick.id) || (dst && dst.dataset.dropId === pick.id && pick.kind !== "pbenchp");
      if (own) {
        c.stopImmediatePropagation();
        c.preventDefault();
        return setPick(null);
      }
      if (!dst) {
        // 動かせない場所(タブ・ほかのボタン)を押したら、選ぶのをやめて、そのまま押した動きをする
        setPick(null);
        return;
      }
      c.stopImmediatePropagation();
      c.preventDefault();
      const p = pick;
      setPick(null);
      const f = App.drops[p.kind];
      if (f) f(p.id, dst.dataset.dropId);
    },
    true
  );

  /* ============ 1回転ごとの印刷(掲示用の対戦表。ランクは出さない) ============ */
  A["print-round"] = (b) => {
    App.printRoundId = b.dataset.r;
    App.doPrint();
  };

  /* ============ イベントのつなぎ ============ */
  /* 時間がかかる操作は、先に「作っています」を出してから動かす(出さないと、押しても止まって見える)。真ん中はロゴのにこマーク(App.LOGO のシャトルと同じ図形) */
  const BUSY = {
    sample: (b) => (b.dataset.type === "demo" ? "見本を作っています\n90人・3日間・試合の結果入り" : "見本を作っています"),
    "sample-taikai": (b) => (b && b.dataset.blank ? "見本の大会を作っています\n結果なし(組み合わせまで)" : "見本の大会を作っています"),
    "first-round": () => "組み合わせを考えています",
    pround: () => "組み合わせを考えています",
  };
  App.busy = (msg, fn) => {
    let el = document.getElementById("busy");
    if (!el) {
      el = document.createElement("div");
      el.id = "busy";
      el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");
      el.innerHTML = `<div class="busy-card"><div class="busy-ring"><svg viewBox="0 0 40 52" aria-hidden="true"><defs><mask id="busy-face" maskUnits="userSpaceOnUse" x="0" y="0" width="40" height="52"><rect width="40" height="52" fill="#fff"/><circle cx="15.6" cy="35.5" r="2" fill="#000"/><circle cx="24.4" cy="35.5" r="2" fill="#000"/><path d="M14 40.5c2.6 3.6 9.4 3.6 12 0" stroke="#000" stroke-width="2.5" stroke-linecap="round" fill="none"/></mask></defs><path d="M3 2h34l-9 26H12z" fill="currentColor" opacity=".35"/><path d="M11 2l3 26M20 2v26M29 2l-3 26M6 12h28" stroke="currentColor" stroke-width="2.2" opacity=".6"/><path d="M11 27h18" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/><circle cx="20" cy="38" r="12" fill="currentColor" mask="url(#busy-face)"/></svg></div><b class="busy-msg"></b><small class="busy-sub"></small><span class="busy-bar"><i></i></span></div>`;
      document.body.appendChild(el);
    }
    const [m1, m2] = String(msg).split("\n");
    el.querySelector(".busy-msg").textContent = m1;
    el.querySelector(".busy-sub").textContent = m2 || "";
    el.classList.add("on");
    // 画面に出してから(2回描き終わってから)、重い処理を始める
    requestAnimationFrame(() =>
      requestAnimationFrame(() =>
        setTimeout(() => {
          try {
            fn();
          } finally {
            el.classList.remove("on");
          }
        }, 0)
      )
    );
  };
  document.addEventListener("click", (evt) => {
    const b = evt.target.closest && evt.target.closest("[data-action]");
    if (!b) return;
    const f = A[b.dataset.action];
    if (!f) return;
    if (BUSY[b.dataset.action] && !b.disabled) return App.busy(BUSY[b.dataset.action](b), () => f(b, evt));
    f(b, evt);
  });
  // 点数の入力欄は、その試合の外を押したら閉じる(上の処理のあとで調べる)
  document.addEventListener("click", (evt) => {
    const t = evt.target;
    if (!ui.pOpen || !t.closest) return;
    /* 点数の欄がこの画面に無いとき(ほかのタブ)は、覚えていた印だけ消す。描き直すと、打っている途中の名前などが消える */
    if (!document.getElementById(`pm-${ui.pOpen}`)) {
      ui.pOpen = null;
      return;
    }
    if (
      t.closest(`#pm-${ui.pOpen}`) ||
      t.closest('[data-action="popen"],[data-action="pjump"],select,option,input.court-in')
    )
      return;
    ui.pOpen = null;
    render();
  });
  document.addEventListener("change", (evt) => {
    const t = evt.target;
    if (!t.dataset) return;
    if (t.dataset.change && Ch[t.dataset.change]) Ch[t.dataset.change](t);
  });
  // 点数の欄は、日本語入力(全角)のままでも入るようにする:2文字打ったら確定させ、確定したら保存して次の枠へ
  const isScoreBox = (t) => !!(t.dataset && /^(pscore|score|bscore)$/.test(t.dataset.input || ""));
  document.addEventListener("input", (evt) => {
    const t = evt.target;
    if (!t.dataset || !t.dataset.input) return;
    /* 日本語の変換中は何もしない(検索も、変換が終わってから絞り込む。途中で画面を作り直すと変換が切れる) */
    if (evt.isComposing) {
      if (isScoreBox(t) && t.value.normalize("NFKC").replace(/\D/g, "").length >= 2) t.blur();
      return;
    }
    App.input(t);
  });
  document.addEventListener("compositionend", (evt) => {
    const t = evt.target;
    if (isScoreBox(t))
      setTimeout(() => {
        if (t.isConnected) App.input(t);
      }, 0);
  });
  document.addEventListener("compositionend", (evt) => {
    const t = evt.target;
    if (t.dataset && t.dataset.input === "q") applySearch(t);
  });
  document.addEventListener("submit", (evt) => {
    const f = evt.target.dataset && F[evt.target.dataset.form];
    if (f) {
      evt.preventDefault();
      f(evt.target);
    }
  });
  document.addEventListener(
    "toggle",
    (evt) => {
      const t = evt.target;
      if (t.dataset && t.dataset.toggle) ui[t.dataset.toggle] = t.open;
    },
    true
  );
  document.addEventListener("keydown", (evt) => {
    if (evt.key === "Enter" && evt.target.id === "ev-name") {
      evt.preventDefault();
      evt.target.blur();
    }
  });
  document.addEventListener("focusout", (evt) => {
    /* 名前欄は textarea。変更は change で拾う */
  });
})();
