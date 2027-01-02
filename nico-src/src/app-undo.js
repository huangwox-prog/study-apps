/* ============================================================
   にこシステム 画面 (app-undo) — 大会運営の「前の状態に戻す」(2027-01-02、しだ「ここなおしていこう」)
   - 先生は何もしなくていい。種目ごとに、表・名簿・点数が大きく変わる「直前」と、点数を入れているあいだの10分ごとに、ひとりでに控えを取る
   - 戻すのは種目1つずつ。ほかの種目の点数は動かない。戻す直前の形も控えるので、まちがえて戻しても元に戻せる
   - 控えはこの端末の中(IndexedDB)だけ。サーバーには送らない。アカウントごとに別の箱で、ログアウト・アカウント削除で消える(cloud.js の wipeLocal)
   - 大会をまるごと消したときは、控えも消す(選手の名前を残さないため)
   - 保存の入口(Store.save / Store.remove)を外から包んで見ているだけなので、ほかの画面のコードは変えていない
   ============================================================ */
(() => {
  "use strict";
  const App = window.App,
    { A, ui, esc } = App;
  const S = App.Store,
    EVERY = 10 * 60000, // 点数を入れているあいだの控えの間
    SAME = 60000, // 同じ直し方が続いたときは、はじめの1つと、いちばん新しい1つだけ(間は残さない)。消す直前は、続いても1つずつ必ず残す
    MAX = 40, // 1つの大会で残す数
    MAX_AUTO = 3, // そのうち、種目ごとの「自動」の数
    DAYS = 60;
  const last = new Map(), // 種目id → { u, json, sum } 前に保存したときの形
    at = new Map(), // 種目id → 最後に控えを取った時刻
    recent = new Map(); // 種目id + 理由 → { t: 続きのはじめの時刻, mid: いちばん新しい控えの番号 }
  let off = typeof indexedDB === "undefined";

  /* ---------- 控えの箱 ---------- */
  let dbp = null,
    dbName = "";
  const open = () => {
    const name = "nico-undo:" + S.lsKey;
    if (dbp && dbName === name) return dbp;
    dbName = name;
    return (dbp = new Promise((ok, ng) => {
      const r = indexedDB.open(name, 1);
      r.onupgradeneeded = () => r.result.createObjectStore("s", { keyPath: "no", autoIncrement: true }).createIndex("tid", "tid");
      r.onsuccess = () => {
        r.result.onversionchange = () => r.result.close();
        ok(r.result);
      };
      r.onerror = () => ng(r.error);
    }));
  };
  const run = (mode, fn) =>
    open().then(
      (db) =>
        new Promise((ok, ng) => {
          const t = db.transaction("s", mode),
            q = fn(t.objectStore("s"));
          t.oncomplete = () => ok(q && q.result);
          t.onerror = t.onabort = () => ng(t.error);
        })
    );
  // 順番に1つずつ(取る・消す・読むが入れ違わないように)。使えないブラウザでは、あきらめて欄を出さない
  let chain = Promise.resolve();
  const queue = (fn) =>
    (chain = chain.then(fn).catch(() => {
      off = true;
    }));
  const list = (tid) => run("readonly", (s) => s.index("tid").getAll(tid));

  /* ---------- いつ控えるか ---------- */
  const isKid = (e) => !!(e && e.taikai && e.taikai.id && !e.tkShell && (e.mode === "league" || e.mode === "tournament"));
  const sumOf = (e) => ({
    np: (e.players || []).length,
    nr: (e.pairs || []).length,
    draw: e.mode === "league" ? ((e.leagues || []).length ? "l" + e.leagues.map((l) => l.ids.join()).join("/") : "") : e.bracket ? "b" + e.bracket.slots.join() : "",
    rc: Object.keys(e.mode === "league" ? e.results || {} : (e.bracket && e.bracket.results) || {}).length,
  });
  const see = (e) => {
    last.set(e.id, { u: e.updatedAt, json: JSON.stringify(e), sum: sumOf(e) });
    if (!at.has(e.id)) at.set(e.id, Date.now()); // 10分は、開いたときから数える
  };
  function whyOf(a, b) {
    if (a.draw && !b.draw) return "組み合わせを消す前";
    if (b.np < a.np || b.nr < a.nr) return "選手を減らす前";
    if (a.draw && a.draw !== b.draw) return "組み合わせを変える前";
    if (a.np && b.np >= a.np + 2) return "名簿を入れる前";
    if (b.rc <= a.rc - 2) return "点数を消す前";
    return "";
  }
  // 消えるものがある直し(組み合わせ・表に入っている選手・点数)。直前の控えを、いつも1つずつ残す
  const loses = (a, b) => !!((a.draw && !b.draw) || (a.draw && (b.np < a.np || b.nr < a.nr)) || b.rc < a.rc);
  function put(id, json, why, keep) {
    const now = Date.now(),
      k = id + why,
      r = recent.get(k),
      more = !keep && !!r && now - r.t < SAME, // 同じ直し方の続き
      me = more ? r : { t: now, mid: null };
    if (!keep) recent.set(k, me);
    at.set(id, now);
    const e = JSON.parse(json),
      tid = e.taikai.id;
    let q = { finished: 0, total: 0 };
    try {
      q = Core.totals(e);
    } catch (x) {}
    const n = e.type === "team" ? Core.entries(e).length : e.type === "doubles" ? (e.pairs || []).length : (e.players || []).length;
    const rec = { tid, kid: id, cat: e.cat || e.name || "", at: now, why, n: App.countText(e, n), done: q.finished, total: q.total, json };
    queue(async () => {
      if (more && me.mid != null) await run("readwrite", (s) => s.delete(me.mid));
      const no = await run("readwrite", (s) => s.add(rec));
      if (more) me.mid = no;
      const all = (await list(tid)).sort((x, y) => y.no - x.no),
        autos = {};
      const drop = all.filter((x, i) => i >= MAX || x.at < now - DAYS * 86400000 || (x.why === AUTO && (autos[x.kid] = (autos[x.kid] || 0) + 1) > MAX_AUTO));
      if (drop.length) await run("readwrite", (s) => drop.forEach((x) => s.delete(x.no)));
      if (view.tid === tid) await load(tid);
    });
  }
  const AUTO = "10分ごとの控え";
  const save0 = S.save,
    remove0 = S.remove;
  S.save = function (e) {
    if (!off && isKid(e)) {
      const a = last.get(e.id);
      if (a) {
        const why = whyOf(a.sum, sumOf(e));
        if (why) put(e.id, a.json, why, loses(a.sum, sumOf(e)));
        else if (a.sum.rc && Date.now() - (at.get(e.id) || 0) >= EVERY && JSON.stringify(e) !== a.json) put(e.id, a.json, AUTO);
      }
    }
    const r = save0.apply(this, arguments);
    if (!off && isKid(e)) see(e);
    return r;
  };
  S.remove = function (id) {
    const a = last.get(id);
    if (!off && a && !this.foreign(id) && (a.sum.np || a.sum.draw)) put(id, a.json, "種目を消す前", true);
    last.delete(id);
    return remove0.apply(this, arguments);
  };
  // 大会の画面を描くたびに、まだ見ていない・ほかの端末で変わった種目の「今の形」を覚える
  const seeAll = (tid) => {
    if (off || !tid) return;
    Object.values(App.events()).forEach((e) => isKid(e) && e.taikai.id === tid && (last.get(e.id) || {}).u !== e.updatedAt && see(e));
  };
  const taikai0 = App.views.taikai,
    wrap0 = App.tkWrapKid;
  App.views.taikai = function () {
    seeAll(ui.taikaiId);
    return taikai0.apply(this, arguments);
  };
  App.tkWrapKid = function (e) {
    seeAll(e.taikai.id);
    return wrap0.apply(this, arguments);
  };
  /* 大会をまるごと消したとき */
  App.undoDrop = (tid) =>
    queue(async () => {
      const all = await list(tid);
      if (all.length) await run("readwrite", (s) => all.forEach((x) => s.delete(x.no)));
    });
  App.undoOn = () => !off;

  /* ---------- 画面 ---------- */
  const view = { tid: "", rows: null };
  const load = async (tid) => {
    const rows = (await list(tid)).sort((x, y) => y.no - x.no);
    Object.assign(view, { tid, rows });
    if (ui.view === "taikai" && ui.taikaiId === tid) App.render();
  };
  const when = (t) => {
    const d = new Date(t),
      n = new Date();
    return `${d.toDateString() === n.toDateString() ? "" : `${d.getMonth() + 1}/${d.getDate()} `}${Core.hm(t)}`;
  };
  const now = (e) => {
    const q = Core.totals(e),
      n = e.type === "team" ? Core.entries(e).length : e.type === "doubles" ? e.pairs.length : e.players.length;
    return { n: App.countText(e, n), ...q };
  };
  App.undoHTML = (t) => {
    if (off) return "";
    if (view.tid !== t.id) {
      Object.assign(view, { tid: t.id, rows: null });
      queue(() => load(t.id));
    }
    const rows = view.rows || [],
      show = ui.undoAll ? rows : rows.slice(0, 6);
    return `<section class="card stack undo"><h2 style="margin:0">前の状態に戻す</h2><p class="faint" style="margin:0">まちがえて消したり作り直したりしたときに、種目ごとに戻せます。控えは、大きく変わる前と10分ごとに、この端末にひとりでに残ります。</p>${
      !rows.length
        ? `<p class="tk-empty">${view.rows ? "まだ控えはありません。" : "読み込んでいます…"}</p>`
        : `<ul class="undo-list">${show
            .map((x) => {
              const e = App.events()[x.kid];
              if (ui.undoAsk === x.no) {
                const c = e && now(e);
                return `<li class="confirm"><b>「${esc(x.cat)}」を、${when(x.at)}の状態に戻しますか？</b><span>${c ? `いま: ${esc(c.n)}・試合 ${c.finished}/${c.total} → ` : ""}戻すと: ${esc(x.n)}・試合 ${x.done}/${x.total}</span><span class="faint">${c ? "そのあとに入れた点数や直しは、この種目だけ消えます。" : "消した種目がもう一度出ます。"}ほかの種目は変わりません。</span><div class="row"><button class="btn btn-primary btn-sm" data-action="undo-yes" data-no="${esc(x.no)}">戻す</button><button class="btn btn-ghost btn-sm" data-action="undo-no">やめる</button></div></li>`;
              }
              return `<li><span class="undo-t num">${when(x.at)}</span><span class="undo-m"><b>${esc(x.cat)}</b><span class="faint"><span>${esc(x.why)}</span> <span>${esc(x.n)}・試合 ${x.done}/${x.total}</span></span></span><button class="btn btn-secondary btn-sm" data-action="undo-ask" data-no="${esc(x.no)}">戻す</button></li>`;
            })
            .join("")}</ul>${rows.length > show.length ? `<button class="btn btn-ghost btn-sm" data-action="undo-all">もっと前のもの(あと${rows.length - show.length})</button>` : ""}`
    }</section>`;
  };
  A["undo-ask"] = (b) => {
    ui.undoAsk = Number(b.dataset.no);
    App.render();
  };
  A["undo-no"] = () => {
    ui.undoAsk = null;
    App.render();
  };
  A["undo-all"] = () => {
    ui.undoAll = true;
    App.render();
  };
  A["undo-yes"] = (b) => {
    const x = (view.rows || []).find((r) => r.no === Number(b.dataset.no)),
      t = x && App.tkInfo(x.tid);
    ui.undoAsk = null;
    if (!t) return App.render();
    const evs = App.events(),
      cur = evs[x.kid],
      e = Object.assign(Core.migrate(JSON.parse(x.json)), { id: x.kid });
    // 大会名・会場・日付は、いまのまま
    e.taikai = { id: t.id, name: t.name, venue: t.venue || "" };
    e.date = t.date || e.date;
    if (cur) {
      put(x.kid, JSON.stringify(cur), "戻す前", true);
      if (cur.ms) e.ms = cur.ms;
    } else {
      // 消した種目: サーバーには新しく作る
      S.rev.delete(x.kid);
      S.base.delete(x.kid);
    }
    evs[x.kid] = e;
    see(e); // 戻したことそのものを「変わった」と数えない
    S.save(e);
    App.render();
    App.toast(`「${x.cat}」を${when(x.at)}の状態に戻しました`);
  };
})();
