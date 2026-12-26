/* ============================================================
   にこシステム 画面 (app-taikai-venue) — 大会の会場(会場が2つ以上の大会)
   - 会場ごとにコートの数を決める(タイムテーブルは会場ごとのコートで組む)
   - リーグ戦はリーグごと、トーナメントは種目ごとに会場を決める
   - 「同じ学校は同じ会場に」の自動の割り振り: 引率の先生が1人で男子・女子の両方を見られるように、
     同じ学校が出ているリーグ(種目)をなるべく同じ会場に集める。コートの数に合わせて試合数もならす
   - データ: 大会の殻(shell).venues = [{ id, name, courts }] / 種目.lgVenue = { リーグid: 会場id } / 種目.venue = 会場id(トーナメント)
   ============================================================ */
(() => {
  "use strict";
  const App = window.App,
    { A, Ch, ui, esc } = App;
  const render = () => App.render(),
    toast = (m, ms) => App.toast(m, ms);
  const all = () => Object.values(App.events() || {});
  const kidsOf = (tid) =>
    all()
      .filter((x) => x.taikai && x.taikai.id === tid && !x.tkShell)
      .sort((a, b) => (a.catOrder || 0) - (b.catOrder || 0));
  const shellOf = (tid) => all().find((x) => x.tkShell && x.taikai && x.taikai.id === tid) || null;
  const venuesOf = (tid) => {
    const sh = shellOf(tid);
    return (sh && Array.isArray(sh.venues) ? sh.venues : []).filter((v) => v && v.id);
  };
  const uid = () => "v" + Math.random().toString(36).slice(2, 8);
  const vName = (tid, vid) => (venuesOf(tid).find((v) => v.id === vid) || {}).name || "";

  /* ---------- 試合 → 会場 ---------- */
  function leagueOfKey(e, key) {
    const m = /^l:(.+)__(.+)$/.exec(key || "");
    if (!m) return null;
    return (e.leagues || []).find((l) => l.ids.includes(m[1]) && l.ids.includes(m[2])) || null;
  }
  // 会場が2つ以上あるときだけ意味がある。決まっていなければ ""
  function venueIdOf(e, key) {
    if (!e || !e.taikai) return "";
    const vs = venuesOf(e.taikai.id);
    if (vs.length < 2) return "";
    let vid = "";
    if (e.mode === "league") {
      const l = leagueOfKey(e, key);
      vid = l && e.lgVenue ? e.lgVenue[l.id] || "" : "";
    } else vid = e.venue || "";
    return vs.some((v) => v.id === vid) ? vid : "";
  }
  App.tkVenues = venuesOf;
  App.tkVenueIdOf = venueIdOf;
  App.tkVenueName = (e, key) => (e && e.taikai ? vName(e.taikai.id, venueIdOf(e, key)) : "");
  // リーグの見出しの横に出す小さな印
  App.tkVenueChip = (e, l) => {
    if (!e || !e.taikai || venuesOf(e.taikai.id).length < 2) return "";
    const n = vName(e.taikai.id, (e.lgVenue || {})[l.id]);
    return n ? `<span class="venue-chip">${esc(n)}</span>` : `<span class="venue-chip is-none">会場未定</span>`;
  };

  /* ---------- 学校(引率の単位) ---------- */
  function schoolsOfEntry(e, id) {
    const em = Core.entryMap(e),
      pm = Core.playerMap(e),
      q = em[id];
    if (!q) return [];
    const ids = q.ids || q.members || [];
    const s = ids.map((i) => pm[i] && String(pm[i].school || "").trim()).filter(Boolean);
    if (!s.length && q.school) s.push(String(q.school).trim());
    return [...new Set(s)];
  }
  // 割り振る単位: リーグ戦はリーグ1つ、トーナメントは種目まるごと
  function unitsOf(tid) {
    const out = [];
    kidsOf(tid).forEach((e) => {
      if (e.mode === "league" && e.leagues && e.leagues.length)
        e.leagues.forEach((l, li) => {
          const n = l.ids.length;
          out.push({ e, lid: l.id, label: `${e.cat || e.name} ${Core.letter(li)}リーグ`, schools: new Set(l.ids.flatMap((id) => schoolsOfEntry(e, id))), load: (n * (n - 1)) / 2 * (e.type === "team" ? 3 : 1) });
        });
      else {
        const ids = Core.entries(e).map((x) => x.id);
        if (!ids.length) return;
        out.push({ e, lid: null, label: e.cat || e.name, schools: new Set(ids.flatMap((id) => schoolsOfEntry(e, id))), load: Math.max(1, ids.length - 1) * (e.type === "team" ? 3 : 1) });
      }
    });
    return out;
  }
  const getV = (u) => (u.lid ? (u.e.lgVenue || {})[u.lid] || "" : u.e.venue || "");
  function setV(u, vid) {
    if (u.lid) {
      u.e.lgVenue = Object.assign({}, u.e.lgVenue || {});
      if (vid) u.e.lgVenue[u.lid] = vid;
      else delete u.e.lgVenue[u.lid];
    } else if (vid) u.e.venue = vid;
    else delete u.e.venue;
  }

  /* ---------- 自動の割り振り ----------
     1) 同じ学校が出ている単位どうしをつなぐ(つながったかたまりは、同じ会場に入れたい)
     2) かたまりを大きい順に、コートの数のわりに試合が少ない会場へ入れる
     3) かたまりが大きすぎて1つの会場に入らないときは、単位ごとに「同じ学校が多い会場」へ(入りすぎないように)入れる */
  function autoAssign(tid) {
    const vs = venuesOf(tid),
      units = unitsOf(tid);
    if (vs.length < 2 || !units.length) return null;
    const cap = vs.map((v) => Math.max(1, v.courts || 1)),
      capSum = cap.reduce((s, x) => s + x, 0),
      total = units.reduce((s, u) => s + u.load, 0);
    // かたまり(union-find)
    const par = units.map((_, i) => i),
      find = (i) => (par[i] === i ? i : (par[i] = find(par[i])));
    const bySchool = new Map();
    units.forEach((u, i) =>
      u.schools.forEach((s) => {
        if (bySchool.has(s)) par[find(i)] = find(bySchool.get(s));
        else bySchool.set(s, i);
      })
    );
    const comps = new Map();
    units.forEach((u, i) => {
      const r = find(i);
      if (!comps.has(r)) comps.set(r, []);
      comps.get(r).push(u);
    });
    const load = vs.map(() => 0),
      vSchools = vs.map(() => new Set()),
      put = (u, vi) => {
        setV(u, vs[vi].id);
        load[vi] += u.load;
        u.schools.forEach((s) => vSchools[vi].add(s));
      };
    // 会場ごとの「入ってよい試合数」(コートの数の割合 + 少しゆとり)
    const limit = cap.map((c) => (total * c) / capSum * 1.15 + 1);
    const big = [];
    [...comps.values()]
      .map((us) => ({ us, load: us.reduce((s, u) => s + u.load, 0) }))
      .sort((a, b) => b.load - a.load)
      .forEach((c) => {
        let vi = -1,
          best = Infinity;
        vs.forEach((_, i) => {
          if (load[i] + c.load > limit[i]) return;
          const r = (load[i] + c.load) / cap[i];
          if (r < best) (best = r), (vi = i);
        });
        if (vi >= 0) c.us.forEach((u) => put(u, vi));
        else big.push(...c.us);
      });
    big
      .sort((a, b) => b.load - a.load)
      .forEach((u) => {
        let vi = 0,
          best = -Infinity;
        vs.forEach((_, i) => {
          let shared = 0;
          u.schools.forEach((s) => vSchools[i].has(s) && shared++);
          const over = Math.max(0, load[i] + u.load - limit[i]) / Math.max(1, total / capSum);
          const sc = shared * 10 - over * 25 - ((load[i] + u.load) / cap[i]) * 0.01;
          if (sc > best) (best = sc), (vi = i);
        });
        put(u, vi);
      });
    return reportOf(tid);
  }
  // 会場が分かれてしまった学校と、会場ごとの試合数
  function reportOf(tid) {
    const vs = venuesOf(tid),
      units = unitsOf(tid);
    const where = new Map();
    units.forEach((u) => {
      const v = getV(u);
      u.schools.forEach((s) => {
        if (!where.has(s)) where.set(s, new Set());
        where.get(s).add(v || "?");
      });
    });
    const split = [...where.entries()].filter(([, set]) => set.size > 1).map(([s]) => s);
    const none = units.filter((u) => !vs.some((v) => v.id === getV(u))).length;
    const loads = vs.map((v) => ({ v, load: units.filter((u) => getV(u) === v.id).reduce((s, u) => s + u.load, 0) }));
    return { split, none, loads };
  }
  App.tkVenueAuto = autoAssign;
  App.tkVenueReport = reportOf;

  /* ---------- 画面: 会場の欄 ---------- */
  App.tkVenueHTML = (t) => {
    const sh = t.shell;
    if (!sh) return "";
    const vs = venuesOf(t.id),
      units = unitsOf(t.id);
    const rows = vs
      .map(
        (v, i) => `<div class="venue-row"><label class="field"><span>会場${i + 1}の名前</span><input class="input" value="${esc(v.name)}" maxlength="20" data-change="venue-name" data-v="${esc(v.id)}"></label><label class="field"><span>コートの数</span><input class="input" type="number" min="1" max="40" value="${esc(v.courts || 1)}" data-change="venue-courts" data-v="${esc(v.id)}"></label><button class="btn btn-ghost btn-sm" data-action="venue-del" data-v="${esc(v.id)}" aria-label="${esc(v.name)}を消す">消す</button></div>`
      )
      .join("");
    let assign = "";
    if (vs.length >= 2) {
      const r = reportOf(t.id);
      const opts = (cur) => `<option value="">未定</option>${vs.map((v) => `<option value="${esc(v.id)}" ${v.id === cur ? "selected" : ""}>${esc(v.name)}</option>`).join("")}`;
      assign = units.length
        ? `<div class="stack venue-assign"><div class="row" style="justify-content:space-between;align-items:center"><h3 style="margin:0">どこの会場でするか</h3><button class="btn btn-primary btn-sm" data-action="venue-auto">同じ学校は同じ会場に(自動で割り振る)</button></div>
      <p class="faint" style="margin:0">リーグ戦はリーグごと、トーナメントは種目ごとに会場を決めます。「自動で割り振る」は、同じ学校が出ているリーグをなるべく同じ会場に集め、試合の数もコートの数に合わせてならします。手でも直せます。</p>
      <div class="venue-load">${r.loads.map((x) => `<span class="venue-chip">${esc(x.v.name)}: ${x.load}試合 / ${x.v.courts || 1}コート</span>`).join("")}</div>
      ${r.split.length ? `<p class="venue-warn">会場が分かれている学校: ${r.split.map(esc).join("・")}</p>` : r.none ? "" : `<p class="venue-ok">どの学校も、全部の試合が同じ会場です。</p>`}
      ${r.none ? `<p class="venue-warn">会場が決まっていないものが${r.none}つあります。</p>` : ""}
      <table class="venue-t"><thead><tr><th>リーグ・種目</th><th>学校</th><th>会場</th></tr></thead><tbody>${units
        .map((u) => `<tr><td>${esc(u.label)}</td><td class="faint">${[...u.schools].map(esc).join("・")}</td><td><select class="input" data-change="venue-set" data-id="${esc(u.e.id)}" data-lid="${esc(u.lid || "")}" aria-label="${esc(u.label)}の会場">${opts(getV(u))}</select></td></tr>`)
        .join("")}</tbody></table></div>`
        : `<p class="faint" style="margin:0">リーグ分けやトーナメントを作ると、ここでどこの会場でするか決められます。</p>`;
    }
    return `<section class="card stack venues"><h2 style="margin:0">会場</h2>
    <p class="faint" style="margin:0">会場が2つ以上ある大会で使います。会場ごとにコートの数を入れると、タイムテーブルも会場ごとのコートで組みます。会場が1つなら、入れなくて大丈夫です。</p>
    ${rows || ""}<div class="row"><button class="btn btn-secondary btn-sm" data-action="venue-add">${vs.length ? "会場を足す" : "会場を入れる(2つ)"}</button></div>${assign}</section>`;
  };
  const saveShell = (sh) => {
    App.Store.save(sh);
    render();
  };
  A["venue-add"] = () => {
    const sh = shellOf(ui.taikaiId);
    if (!sh) return;
    const vs = (sh.venues = Array.isArray(sh.venues) ? sh.venues.slice() : []);
    const mk = () => ({ id: uid(), name: `会場${"ABCDEFGH"[vs.length] || vs.length + 1}`, courts: 4 });
    vs.push(mk());
    if (vs.length === 1) vs.push(mk()); // 1つだけでは意味がないので、はじめは2つ
    if (vs.length > 8) vs.length = 8;
    saveShell(sh);
  };
  A["venue-del"] = (b) => {
    const sh = shellOf(ui.taikaiId);
    if (!sh || !Array.isArray(sh.venues)) return;
    sh.venues = sh.venues.filter((v) => v.id !== b.dataset.v);
    saveShell(sh);
  };
  Ch["venue-name"] = (el) => {
    const sh = shellOf(ui.taikaiId),
      v = sh && (sh.venues || []).find((x) => x.id === el.dataset.v);
    if (!v) return;
    v.name = String(el.value || "").trim().slice(0, 20) || v.name;
    saveShell(sh);
  };
  Ch["venue-courts"] = (el) => {
    const sh = shellOf(ui.taikaiId),
      v = sh && (sh.venues || []).find((x) => x.id === el.dataset.v);
    if (!v) return;
    v.courts = Math.max(1, Math.min(40, parseInt(el.value, 10) || 1));
    saveShell(sh);
  };
  Ch["venue-set"] = (el) => {
    const e = App.events()[el.dataset.id];
    if (!e) return;
    setV({ e, lid: el.dataset.lid || null }, el.value);
    App.Store.save(e);
    render();
  };
  A["venue-auto"] = () => {
    const tid = ui.taikaiId,
      r = autoAssign(tid);
    if (!r) return;
    kidsOf(tid).forEach((e) => App.Store.save(e));
    render();
    toast(r.split.length ? `割り振りました。コートの数のつごうで、${r.split.length}校は会場が分かれます(表で直せます)` : "割り振りました。どの学校も、全部の試合が同じ会場です", 6000);
  };

  /* ---------- 試合の進行: 会場でしぼる ---------- */
  App.tkVenueFilterHTML = (tid) => {
    const vs = venuesOf(tid);
    if (vs.length < 2) return "";
    const cur = (ui.tkVF || {})[tid] || "";
    return `<div class="seg venue-f" role="group" aria-label="会場でしぼる"><button class="${!cur ? "on" : ""}" data-action="venue-f" data-v="" aria-pressed="${!cur}">全部の会場</button>${vs.map((v) => `<button class="${cur === v.id ? "on" : ""}" data-action="venue-f" data-v="${esc(v.id)}" aria-pressed="${cur === v.id}">${esc(v.name)}</button>`).join("")}</div>`;
  };
  App.tkVenuePass = (tid, x) => {
    const cur = (ui.tkVF || {})[tid] || "";
    if (!cur || venuesOf(tid).length < 2) return true;
    return venueIdOf(x.e, x.k) === cur;
  };
  A["venue-f"] = (b) => {
    ui.tkVF = Object.assign({}, ui.tkVF, { [ui.taikaiId]: b.dataset.v || "" });
    render();
  };
})();
