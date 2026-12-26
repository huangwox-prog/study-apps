/* ============================================================
   にこシステム 画面 (app-taikai-entry) — 大会の Web申込(主催者の側) と 団体戦の監督用コード(主催者の側)
   - Web申込: 申込のURLを作る → 届いた申込を見る → 「名簿に入れる」で、いつもの「名簿をExcelから一度に入れる」に入れて確かめてから取り込む
   - 団体戦: チームごとに監督用コード(URL・QR)を出す。オーダーを出したチームの数だけ見える(中身は両方そろうまで見えない)
   ============================================================ */
(() => {
  "use strict";
  const App = window.App,
    { A, F, ui, esc } = App,
    Ch = App.Ch;
  const render = () => App.render(),
    toast = (m, ms) => App.toast(m, ms);
  const cloud = () => (window.Cloud && window.Cloud.client && window.Cloud.user ? window.Cloud : null);
  const rpc = async (fn, args) => {
    try {
      return (await window.Cloud.client.rpc(fn, args)) || { error: { message: "no response" } };
    } catch (x) {
      return { error: { message: String((x && x.message) || x) } };
    }
  };
  const base = () => `${location.origin}${location.pathname}`;
  const qr = (url, cell) => {
    if (typeof window.qrcode !== "function") return "";
    try {
      const q = window.qrcode(0, "M");
      q.addData(url + (url.indexOf("?") > -1 ? "&" : "?") + "from=qr"); // QRから来たことを数えるため(src/count.js)
      q.make();
      return q.createSvgTag({ cellSize: cell || 4, margin: 2, scalable: true, alt: "QRコード" });
    } catch (x) {
      return "";
    }
  };
  const copy = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      toast(`${label}をコピーしました`);
    } catch (x) {
      toast("コピーできませんでした。長押しして選んでください");
    }
  };
  const fmtAt = (s) => {
    const d = new Date(s);
    return isNaN(d) ? "" : `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
  };
  const localInput = (s) => {
    if (!s) return "";
    const d = new Date(s);
    if (isNaN(d)) return "";
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  };

  /* ================= Web申込(主催者) ================= */
  const EN = {}; // 大会の入れ物の id → { loading, at, code, deadline, enabled, subs, err }
  async function loadEntry(shell, force) {
    const r = EN[shell.id] || (EN[shell.id] = {});
    if (r.loading || (!force && r.at && Date.now() - r.at < 20000)) return;
    r.loading = true;
    const { data, error } = await rpc("entry_list", { p_shell: shell.id });
    r.loading = false;
    r.at = Date.now();
    // サーバーにまだ申込の仕組みがない(準備中)ときは、この欄を出さない
    if (error && /Could not find the function|PGRST202|does not exist/i.test(error.message || "")) r.missing = true;
    else if (error) r.err = /event not found/.test(error.message || "") ? "まだ保存中です。少し待ってから開き直してください" : "読み込めませんでした";
    else Object.assign(r, data || {}, { err: "" });
    render();
  }
  const entryUrl = (code) => `${base()}?entry=${encodeURIComponent(code)}`;
  /* 申込1件を、「名簿をExcelから一度に入れる」の形(名前・学校・種目・ペアの相手)にする */
  function entryTSV(t, sub) {
    const rows = [["名前", "学校", "種目", "ペアの相手", "学年", "ランク"]];
    (sub.body || []).forEach((x) => {
      const kid = t.kids.find((k) => k.id === x.kid);
      if (!kid) return;
      const cat = kid.cat || kid.name || "";
      // 学年・ランク(申込で選んだときだけ。rows と同じ並び)
      const inf = (i, j) => (Array.isArray(x.info) && Array.isArray(x.info[i]) && Array.isArray(x.info[i][j]) ? x.info[i][j] : ["", ""]).map((v) => String(v || "").slice(0, 4));
      (x.rows || []).forEach((r, i) => {
        if (kid.type === "doubles" && r.length === 2) {
          rows.push([r[0], sub.school, cat, r[1], ...inf(i, 0)]);
          rows.push([r[1], sub.school, cat, r[0], ...inf(i, 1)]);
        } else r.forEach((n, j) => rows.push([n, sub.school, cat, "", ...inf(i, j)]));
      });
    });
    return rows.map((r) => r.map((c) => String(c || "").replace(/[\t\r\n]+/g, " ")).join("\t")).join("\n");
  }
  function subSummary(t, sub) {
    return (sub.body || [])
      .map((x) => {
        const kid = t.kids.find((k) => k.id === x.kid);
        const n = (x.rows || []).length;
        if (!kid || !n) return "";
        const unit = kid.type === "doubles" ? "組" : kid.type === "team" ? "人(団体)" : "人";
        const min = kid.type === "team" && App.teamMinMembers ? App.teamMinMembers(kid.teamFmt) : 0;
        return `${esc(kid.cat || kid.name)} ${n}${unit}${min && n < min ? `<b class="perr">(${min}人いるので、足りません)</b>` : ""}`;
      })
      .filter(Boolean)
      .join("・");
  }
  App.tkEntryHTML = (t) => {
    const sh = t.shell;
    if (!sh || !t.kids.length || (App.Store.foreign && App.Store.foreign(sh.id))) return "";
    const head = `<div><h2 style="margin:0">Web申込</h2><p class="faint" style="margin:4px 0 0">申込のURLを参加校の先生に送ると、ログインなしで選手を申し込めます。届いた申込は、中身を見てから名簿に入れます。</p></div>`;
    if (!cloud()) return `<section class="card stack tk-entry">${head}<p class="faint" style="margin:0">Web申込は、ログインすると使えます。</p></section>`;
    const r = EN[sh.id];
    if (!r || (!r.loading && Date.now() - (r.at || 0) > 20000)) setTimeout(() => loadEntry(sh), 0);
    if (r && r.missing) return "";
    if (!r || (r.loading && !r.at)) return `<section class="card stack tk-entry">${head}<p class="faint" style="margin:0">読み込んでいます…</p></section>`;
    if (r.err) return `<section class="card stack tk-entry">${head}<p class="faint" style="margin:0">${esc(r.err)}</p><button class="btn btn-ghost btn-sm" data-action="entry-reload">読み直す</button></section>`;
    const dl = `<label class="row" style="gap:6px">締め切り <input class="input" type="datetime-local" name="deadline" value="${esc(localInput(r.deadline))}" style="max-width:15em"></label>`;
    if (!r.code)
      return `<section class="card stack tk-entry">${head}<form class="row" data-form="entry-make">${dl}<button class="btn btn-primary btn-sm" type="submit">Web申込を受け付ける</button></form><p class="faint" style="margin:0">締め切りは空でもかまいません(あとで変えられます)。</p></section>`;
    const url = entryUrl(r.code),
      closed = !r.enabled || (r.deadline && new Date(r.deadline) <= new Date());
    const subs = r.subs || [],
      todo = subs.filter((s) => !s.done).length;
    const list = subs.length
      ? `<ul class="en-list">${subs
          .map(
            (s) =>
              `<li class="${s.done ? "is-done" : ""}"><div class="en-m"><b>${esc(s.school)}</b><span class="faint">${esc(s.person)} · ${esc(s.email)} · ${fmtAt(s.at)}</span><span>${subSummary(t, s) || "(種目なし)"}</span>${s.note ? `<span class="faint">連絡: ${esc(s.note)}</span>` : ""}</div><div class="row">${
                s.done ? `<span class="faint">名簿に入れました</span><button class="btn btn-ghost btn-sm" data-action="entry-undone" data-id="${esc(s.id)}">印を外す</button>` : `<button class="btn btn-secondary btn-sm" data-action="entry-import" data-id="${esc(s.id)}">名簿に入れる</button>`
              }</div></li>`
          )
          .join("")}</ul>`
      : `<p class="faint" style="margin:0">まだ申込はありません。</p>`;
    return `<section class="card stack tk-entry">${head}
      <div class="en-url"><span class="en-qr">${qr(url, 3)}</span><div class="stack" style="gap:6px;min-width:0"><code class="tk-inv-url">${esc(url)}</code><div class="row"><button class="btn btn-secondary btn-sm" data-action="entry-copy">URLをコピー</button><button class="btn btn-ghost btn-sm" data-action="entry-reload">新しい申込を読む</button></div>
      <span class="${closed ? "busy-chip" : "faint"}">${closed ? "受け付けを止めています" : r.deadline ? `受付中(締め切り ${fmtAt(r.deadline)})` : "受付中(締め切りなし)"}</span></div></div>
      <form class="row" data-form="entry-make">${dl}<button class="btn btn-ghost btn-sm" type="submit">締め切りを変える</button>${r.enabled ? `<button type="button" class="btn btn-ghost btn-sm" data-action="entry-stop">受け付けを止める</button>` : `<button type="button" class="btn btn-ghost btn-sm" data-action="entry-start">また受け付ける</button>`}</form>
      <div class="row" style="justify-content:space-between"><b>届いた申込 ${subs.length}件${todo ? `(まだ名簿に入れていない ${todo}件)` : ""}</b></div>${list}
      <p class="faint" style="margin:0">「名簿に入れる」を押すと、「名簿の一括入力」の欄に入ります。中身を確かめてから「入れる」を押してください。同じ学校から2回届いたときは、新しい方だけ入れてください。</p></section>`;
  };
  const shellNow = () => {
    const t = App.tkInfo && App.tkInfo(ui.taikaiId);
    return t && t.shell;
  };
  F["entry-make"] = async (form) => {
    const sh = shellNow();
    if (!sh) return;
    const v = form.querySelector("[name=deadline]").value;
    const d = v ? new Date(v) : null;
    if (d && isNaN(d)) return toast("締め切りの日時を確かめてください");
    App.Store.flush && App.Store.pending && App.Store.pending.has(sh.id) && (await App.Store.flush(sh.id));
    const { data, error } = await rpc("entry_create", { p_shell: sh.id, p_deadline: d ? d.toISOString() : null });
    if (error || !data) return toast(/too many/.test((error && error.message) || "") ? "作るのが続いたので、少し待ってからやり直してください" : "作れませんでした。電波を確かめてください");
    toast(d ? "Web申込の締め切りを決めました" : "Web申込のURLを作りました");
    loadEntry(sh, true);
  };
  Object.assign(A, {
    "entry-reload": () => {
      const sh = shellNow();
      if (sh) loadEntry(sh, true);
    },
    "entry-copy": () => {
      const sh = shellNow(),
        r = sh && EN[sh.id];
      if (r && r.code) copy(entryUrl(r.code), "申込のURL");
    },
    "entry-stop": async () => {
      const sh = shellNow();
      if (!sh) return;
      const { error } = await rpc("entry_enable", { p_shell: sh.id, p_on: false });
      if (error) return toast("止められませんでした");
      toast("Web申込の受け付けを止めました");
      loadEntry(sh, true);
    },
    "entry-start": async () => {
      const sh = shellNow();
      if (!sh) return;
      const { error } = await rpc("entry_enable", { p_shell: sh.id, p_on: true });
      if (error) return toast("始められませんでした");
      toast("Web申込をまた受け付けます");
      loadEntry(sh, true);
    },
    "entry-import": (b) => {
      const t = App.tkInfo(ui.taikaiId),
        r = t && t.shell && EN[t.shell.id];
      const sub = r && (r.subs || []).find((s) => String(s.id) === b.dataset.id);
      if (!sub) return;
      ui.tkBulk = entryTSV(t, sub);
      ui.tkBulkOpen = true;
      ui.tkEntryPending = sub.id;
      // 広い画面は左のメニューで欄を切り替えているので、「名簿の一括入力」の欄に移ってから見せる
      ui.tkSecOf = Object.assign({}, ui.tkSecOf, { [t.id]: "bulk" });
      render();
      setTimeout(() => {
        const box = document.querySelector("[data-bulk]");
        if (box) box.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
      toast(`${sub.school}の申込を「名簿の一括入力」に入れました。中身を確かめてから「入れる」を押してください`, 5000);
    },
    "entry-undone": async (b) => {
      const sh = shellNow();
      await rpc("entry_mark", { p_id: Number(b.dataset.id), p_done: false });
      if (sh) loadEntry(sh, true);
    },
  });
  // 取り込んだら、その申込に「名簿に入れた」の印を付ける
  const bulkGo = A["tk-bulk-go"];
  A["tk-bulk-go"] = async (...args) => {
    const id = ui.tkEntryPending;
    const res = bulkGo.apply(null, args);
    ui.tkEntryPending = null;
    if (id && cloud()) {
      await rpc("entry_mark", { p_id: Number(id), p_done: true });
      const sh = shellNow();
      if (sh) loadEntry(sh, true);
    }
    return res;
  };
  const bulkClear = A["tk-bulk-clear"];
  A["tk-bulk-clear"] = (...args) => {
    ui.tkEntryPending = null;
    return bulkClear.apply(null, args);
  };

  /* ================= 団体戦の監督用コード(主催者) ================= */
  const OR = {}; // 実施種目の id → { loading, at, codes, subs, err }
  async function loadOrder(e, force) {
    const r = OR[e.id] || (OR[e.id] = {});
    if (r.loading || (!force && r.at && Date.now() - r.at < 20000)) return;
    r.loading = true;
    const { data, error } = await rpc("order_status", { p_event: e.id });
    r.loading = false;
    r.at = Date.now();
    if (error && /Could not find the function|PGRST202|does not exist/i.test(error.message || "")) r.missing = true;
    else if (error) r.err = "読み込めませんでした";
    else Object.assign(r, data || {}, { err: "" });
    render();
  }
  const orderUrl = (code) => `${base()}?order=${encodeURIComponent(code)}`;
  App.teamOrderHTML = (e) => {
    if (!e || e.type !== "team" || !e.taikai || (App.Store.foreign && App.Store.foreign(e.id))) return "";
    const head = `<div><h2 style="margin:0">監督用コード(オーダーを封筒方式で出す)</h2><p class="faint" style="margin:4px 0 0">チームごとのコードを監督に渡すと、監督はスマホから次の対戦のオーダーを出せます。相手のオーダーは、両方のチームが出すまでおたがいに見えません。両方そろうと、試合のオーダーに自動で入ります。</p></div>`;
    if (!cloud()) return `<section class="card stack tk-order">${head}<p class="faint" style="margin:0">監督用コードは、ログインすると使えます。</p></section>`;
    const teams = Core.entries(e);
    if (!teams.length) return "";
    const r = OR[e.id];
    if (!r || (!r.loading && Date.now() - (r.at || 0) > 20000)) setTimeout(() => loadOrder(e), 0);
    if (r && r.missing) return "";
    const codes = (r && r.codes) || {};
    const has = Object.keys(codes).length;
    const subs = (r && r.subs) || {};
    const nm = (id) => (teams.find((x) => x.id === id) || { name: id.slice(2) }).name;
    const waiting = Object.keys(subs)
      .filter((k) => (subs[k] || []).length === 1)
      .map((k) => `<li>${esc(k.split("__").map(nm).join(" 対 "))}: <b>${esc(nm(subs[k][0]))}</b> が出しました(相手はまだ)</li>`)
      .join("");
    const both = Object.keys(subs).filter((k) => (subs[k] || []).length >= 2).length;
    const rows = teams
      .map((tm) => {
        const c = codes[tm.id];
        return `<li><b>${esc(tm.name)}</b>${c ? `<code class="tk-inv-url">${esc(orderUrl(c))}</code><button class="btn btn-secondary btn-sm" data-action="order-copy" data-url="${esc(orderUrl(c))}">コピー</button>` : `<span class="faint">まだ</span>`}</li>`;
      })
      .join("");
    return `<section class="card stack tk-order">${head}
      ${has ? `<ul class="or-list">${rows}</ul><div class="row"><button class="btn btn-secondary btn-sm" data-action="order-print">監督用コードを印刷(チームごとに切って渡す)</button>${teams.some((tm) => !codes[tm.id]) ? `<button class="btn btn-ghost btn-sm" data-action="order-make">新しいチームのコードを作る</button>` : ""}<button class="btn btn-ghost btn-sm" data-action="order-reload">出たオーダーを読む</button></div>
      <p class="faint" style="margin:0">オーダーが両方そろった対戦: ${both}</p>${waiting ? `<ul class="or-wait">${waiting}</ul>` : ""}` : `<button class="btn btn-primary btn-sm" data-action="order-make">チームごとの監督用コードを作る</button>`}</section>`;
  };
  Object.assign(A, {
    "order-make": async () => {
      const e = App.ev();
      if (!e || e.type !== "team") return;
      App.Store.flush && App.Store.pending && App.Store.pending.has(e.id) && (await App.Store.flush(e.id));
      const { data, error } = await rpc("order_create", { p_event: e.id, p_teams: Core.entries(e).map((x) => x.id) });
      if (error || !data) return toast(/too many/.test((error && error.message) || "") ? "作るのが続いたので、少し待ってからやり直してください" : "作れませんでした。電波を確かめてください");
      toast("監督用コードを作りました");
      loadOrder(e, true);
    },
    "order-reload": () => {
      const e = App.ev();
      if (e) loadOrder(e, true);
    },
    "order-copy": (b) => copy(b.dataset.url, "監督用のURL"),
    "order-print": () => {
      const e = App.ev(),
        r = e && OR[e.id];
      if (!r || !r.codes) return;
      if (window.claude && typeof window.claude.use === "function") return toast("claude.ai の中では印刷・PDF保存ができません。公開ページで開いて印刷してください");
      const cards = Core.entries(e)
        .filter((tm) => r.codes[tm.id])
        .map((tm) => {
          const url = orderUrl(r.codes[tm.id]);
          return `<div class="or-card"><div class="or-qr">${qr(url, 4)}</div><div><b>${esc(tm.name)}</b><span>${esc((e.taikai && e.taikai.name) || "")} ${esc(e.cat || e.name || "")}</span><span>監督用コード(オーダーを出す)</span><small>スマホのカメラで読み取ると、オーダーを出す画面が開きます。ほかのチームには見せないでください。</small><small class="or-url">${esc(url)}</small></div></div>`;
        })
        .join("");
      App.printHTML ? App.printHTML(`<div class="or-cards">${cards}</div>`) : null;
    },
  });
  /* ================= 学校ごとの県・地区(主催者) =================
     選手を入れたあと(Web申込・名簿の一括入力・1人ずつ のどれでも)、学校ごとに県・地区をまとめて入れる・直す。
     入れると、その大会の全部の種目の、その学校の選手全員の「県」「地区」(選手の詳細と同じ欄 pref・block)に入る */
  const own = (x) => !(App.Store.foreign && App.Store.foreign(x.id));
  const schKey = (s) => String(s || "").trim();
  const most = (vals) => {
    const n = {};
    vals.filter(Boolean).forEach((v) => (n[v] = (n[v] || 0) + 1));
    const ks = Object.keys(n).sort((a, b) => n[b] - n[a]);
    return { v: ks[0] || "", mixed: ks.length > 1 };
  };
  function schoolRows(t, only) {
    const m = new Map();
    (t.kids || []).filter(own).forEach((e) =>
      (e.players || []).forEach((p) => {
        const k = schKey(p.school);
        if (!k) return;
        const r = m.get(k) || { school: k, names: new Set(), pref: [], block: [], inKid: false };
        r.names.add(String(p.name || "").trim());
        r.pref.push(String(p.pref || "").trim());
        r.block.push(String(p.block || "").trim());
        if (only && e.id === only.id) r.inKid = true;
        m.set(k, r);
      })
    );
    return [...m.values()].filter((r) => !only || r.inKid).sort((a, b) => a.school.localeCompare(b.school, "ja"));
  }
  App.tkSchoolsHTML = (t, only) => {
    if (!t || !t.kids || !t.kids.length) return "";
    const rows = schoolRows(t, only);
    const lists = `<datalist id="tks-prefs">${(App.PREFS || []).map((s) => `<option value="${esc(s)}">`).join("")}</datalist><datalist id="tks-blocks">${(App.BLOCKS || []).map((s) => `<option value="${esc(s)}">`).join("")}</datalist>`;
    const fld = (r, k, label, ph) => {
      const x = most(r[k]);
      return `<label class="tks-f"><span>${label}${x.mixed ? ` <span class="chip chip-warn">ばらばら</span>` : ""}</span><input class="input" list="tks-${esc(k)}s" maxlength="12" autocomplete="off" placeholder="${esc(ph)}" value="${esc(x.v)}" data-change="tk-sch" data-k="${esc(k)}" data-school="${esc(r.school)}" aria-label="${esc(r.school)}の${esc(label)}"></label>`;
    };
    const body = rows.length
      ? `<div class="tks-list">${rows.map((r) => `<div class="tks-row"><div class="tks-name"><b>${esc(r.school)}</b><span class="faint">全種目で${r.names.size}人</span></div>${fld(r, "pref", "県", "例: 山形県")}${fld(r, "block", "地区", "例: 最上地区")}</div>`).join("")}</div>`
      : `<p class="faint" style="margin:0">選手を入れると、ここに学校が出ます。</p>`;
    return `<section class="card tks"><div class="card-head"><div><h2 style="margin:0">学校ごとの県・地区</h2><p class="faint" style="margin:4px 0 0">選手を入れたあとに、学校ごとにまとめて入れたり直したりできます。入れると、この大会の全部の種目の、その学校の選手全員に入ります。組み合わせの「同じ県・地区を早く当てない」に使います。空のままでもかまいません。</p></div>${rows.length ? `<span class="chip">${rows.length}校</span>` : ""}</div>${body}${lists}</section>`;
  };
  Ch["tk-sch"] = (el) => {
    const cur = App.ev ? App.ev() : null,
      t = App.tkInfo && App.tkInfo((cur && cur.taikai && cur.taikai.id) || ui.taikaiId);
    const k = el.dataset.k === "block" ? "block" : "pref",
      school = el.dataset.school || "",
      v = String(el.value || "").trim().slice(0, 12);
    if (!t || !school) return;
    let n = 0;
    const who = new Set();
    t.kids.filter(own).forEach((e) => {
      let ch = false;
      (e.players || []).forEach((p) => {
        if (schKey(p.school) !== school) return;
        who.add(String(p.name || "").trim());
        if ((p[k] || "") !== v) {
          p[k] = v;
          ch = true;
        }
      });
      if (ch) {
        n++;
        App.Store.save(e);
      }
    });
    if (n) toast(`${school}の${who.size}人の${k === "pref" ? "県" : "地区"}を${v ? `「${v}」にしました` : "消しました"}`);
    const lab = el.closest(".tks-f"),
      w = lab && lab.querySelector(".chip-warn");
    if (w) w.remove();
  };

  // 団体戦の選手の画面の下に出す。大会の種目の選手の画面には、学校ごとの県・地区も出す
  const prevPlayers = App.views.players;
  App.views.players = (e) =>
    prevPlayers(e) +
    (e && e.type === "team" && e.taikai ? App.teamOrderHTML(e) : "") +
    (e && e.taikai && !e.tkShell && own(e) && App.tkInfo ? App.tkSchoolsHTML(App.tkInfo(e.taikai.id), e) : "");
})();
