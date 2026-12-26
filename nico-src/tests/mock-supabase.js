// テスト用の偽 Supabase(メモリと localStorage だけで動く)
(() => {
  const DB0 = JSON.parse(localStorage.getItem("__mockdb") || '{"events":[],"backups":[],"roster":[],"users":{"t@example.com":{"id":"u-1","pw":"password1"}}}');
  const DB = window.__SHARED_DB || Object.assign({ roster: [], shares: [], coach_codes: [], event_coaches: [], profiles: {}, chat: [] }, DB0);
  DB.profiles = DB.profiles || {};
  DB.chat = DB.chat || [];
  DB.notices = DB.notices || [];
  DB.coach_requests = DB.coach_requests || [];
  // お知らせ(supabase/notify.sql と同じ決まり)
  const who = (id) => ((DB.profiles[id] && DB.profiles[id].nickname) || "名前なし") + (DB.profiles[id] && DB.profiles[id].team ? "(" + DB.profiles[id].team + ")" : "");
  const evName = (o, e) => { const r = DB.events.find((x) => x.user_id === o && x.id === e); return (r && r.data && r.data.name) || "練習試合"; };
  const notify = (user, kind, body, owner, event_id) => { const id = DB.notices.reduce((m, x) => Math.max(m, x.id), 0) + 1; DB.notices.push({ id, user_id: user, kind, body, owner, event_id, at: new Date().toISOString(), read: false }); };
  window.__notify = notify;
  if (!("u-1" in DB.profiles)) DB.profiles["u-1"] = { nickname: "たなか" };
  if (!("u-2" in DB.profiles)) DB.profiles["u-2"] = { nickname: "すずき" };
  DB.users["n@example.com"] = DB.users["n@example.com"] || { id: "u-3", pw: "password3" }; // ニックネームをまだ決めていない人
  DB.users["c@example.com"] = DB.users["c@example.com"] || { id: "u-2", pw: "password2" }; // ほかの学校の先生(コーチ)
  const persist = () => localStorage.setItem("__mockdb", JSON.stringify(DB));
  window.__mockdb = DB;
  let session = JSON.parse(localStorage.getItem("__mocksess") || "null");
  const subs = [];
  let tries = 0;
  const emit = (ev, s) => subs.forEach((f) => f(ev, s));
  const uidNow = () => (session ? session.user.id : null);
  const coachOf = (r) => DB.event_coaches.some((x) => x.owner === r.user_id && x.event_id === r.id && x.coach === uidNow());
  // events の決まり(RLS): 自分の行はなんでも。顧問・コーチとして入っている行は読む・書きかえるだけ
  const canSee = (table, r) => table !== "events" || r.user_id === uidNow() || coachOf(r);
  const bump = (r) => { r.rev = (r.rev || 0) + 1; };
  const q = (table) => {
    const st = { table, filters: [], op: "select" };
    const run = async () => {
      if (navigator.onLine === false) return { data: null, error: { message: "TypeError: Failed to fetch" } }; 
      // cohost.sql をまだ流していない本番のまね(rev・nickname の列が無い)
      if ((localStorage.getItem("__nocohost") && ((table === "events" && /rev/.test(st.cols || "")) || (table === "profiles" && /nickname/.test(st.cols || "")))) ||
          ((localStorage.getItem("__nocohost") || localStorage.getItem("__noteam")) && table === "profiles" && /team/.test(st.cols || "")))
        return { data: null, error: { code: "42703", message: "column does not exist" } };
      if (table === "profiles") { const id = (st.filters.find(([k]) => k === "id") || [])[1]; const p = id === uidNow() ? DB.profiles[id] || null : null;
        const d = p ? { is_subscribed: !!p.is_subscribed, subscription_status: p.subscription_status || null, current_period_end: p.current_period_end || null, stripe_customer_id: p.stripe_customer_id || null, nickname: p.nickname || null, team: p.team || null } : null; return { data: st.single ? d : d ? [d] : [], error: null }; }
      let rows = DB[table].filter((r) => canSee(table, r) && st.filters.every(([k, v]) => r[k] === v));
      if (st.op === "update") {
        if (table === "events") rows = rows.filter((r) => r.user_id === uidNow() || coachOf(r));
        rows.forEach((r) => { Object.assign(r, st.patch); if (table === "events") bump(r); }); persist();
        return { data: st.ret ? rows.map((r) => ({ rev: r.rev })) : null, error: null }; }
      if (st.op === "delete") { if (table === "events") rows = rows.filter((r) => r.user_id === uidNow());
        if (table === "event_coaches") rows.forEach((x) => { const ev = evName(x.owner, x.event_id); if (uidNow() === x.coach) notify(x.owner, "leave", who(x.coach) + " が「" + ev + "」から抜けました", x.owner, x.event_id); else notify(x.coach, "removed", "「" + ev + "」の主催の " + who(x.owner) + " が、あなたを外しました", x.owner, x.event_id); }); if (table === "event_coaches") rows.slice().forEach((x) => { const sh = DB.events.find((r) => r.user_id === x.owner && r.id === x.event_id); if (sh && sh.data.tkShell && sh.data.taikai) DB.event_coaches.forEach((y) => { const k = DB.events.find((r) => r.user_id === y.owner && r.id === y.event_id); if (y.owner === x.owner && y.coach === x.coach && y.event_id !== x.event_id && k && k.data.taikai && k.data.taikai.id === sh.data.taikai.id) rows.push(y); }); });
        DB[table] = DB[table].filter((r) => !rows.includes(r)); persist(); return { data: null, error: null }; }
      const pick = (r) => (table === "shares" ? { code: r.code, enabled: r.enabled } : table === "events" ? { id: r.id, data: r.data, rev: r.rev || 0, user_id: r.user_id } : table === "event_coaches" ? { owner: r.owner, event_id: r.event_id, coach: r.coach } : { id: r.id, data: r.data });
      if (st.single) return { data: rows[0] ? pick(rows[0]) : null, error: null };
      return { data: rows.map(pick), error: null };
    };
    const b = {
      select(c) { if (st.op === "update") st.ret = true; else st.cols = c; return b; }, eq(k, v) { st.filters.push([k, v]); return b; },
      maybeSingle() { st.single = true; return run(); },
      delete() { st.op = "delete"; return b; },
      update(patch) { st.op = "update"; st.patch = patch; return b; },
      async upsert(row) { if (navigator.onLine === false) return { data: null, error: { message: "TypeError: Failed to fetch" } }; if (row.user_id !== uidNow()) return { error: { message: "permission denied" } };
        const i = DB[table].findIndex((r) => r.user_id === row.user_id && r.id === row.id);
        if (i >= 0) { const rev = DB[table][i].rev || 0; DB[table][i] = Object.assign(row, { rev: rev + 1 }); } else DB[table].push(Object.assign(row, { rev: 0 })); persist(); return { error: null }; },
      then(res, rej) { return run().then(res, rej); },
    };
    return b;
  };
  window.supabase = { createClient: () => ({
    from: (t) => { const b = q(t); if ((t === "shares" || t === "coach_codes") && session) b.eq("user_id", session.user.id); return b; },
    // 生徒用コードの関数(supabase/share.sql と同じ決まり)
    async rpc(fn, a) { if (navigator.onLine === false) return { data: null, error: { message: "TypeError: Failed to fetch" } }; 
      const find = (c) => { if (tries >= 10) throw new Error("too many tries"); const s = /^[0-9]{8}$/.test(c) && DB.shares.find((x) => x.code === c && x.enabled && !x.expired); if (!s) tries++; return s; };
      const get = (c) => { const s = find(c); if (!s) return null; return view(s); };
      const view = (s) => { const ev = DB.events.find((r) => r.user_id === s.user_id && r.id === s.event_id); const d = ev && ev.data; if (d && d.tkShell) { const kids = DB.events.filter((r) => r.user_id === s.user_id && r.data.taikai && r.data.taikai.id === d.taikai.id && !r.data.tkShell).map((r) => r.data).sort((x, y) => (x.catOrder || 0) - (y.catOrder || 0));
          return { kind: "taikai", name: d.taikai.name, venue: d.taikai.venue, date: d.date, plan: d.plan, restMin: d.restMin, venues: (Array.isArray(d.venues) ? d.venues : []).map((v) => ({ id: v.id, name: v.name, courts: v.courts })), kids: kids.map((k) => ({ id: k.id, cat: k.cat, catOrder: k.catOrder, name: k.name, mode: k.mode, type: k.type, games: k.games, points: k.points, teamFmt: k.teamFmt, subGames: k.subGames, tThird: k.tThird, tFifth: k.tFifth, players: (k.players || []).map((p) => ({ id: p.id, name: p.name, school: p.school, kana: p.kana })), pairs: (k.pairs || []).map((q) => ({ id: q.id, a: q.a, b: q.b })), leagues: k.leagues || [], results: k.results || {}, bracket: k.bracket ? { slots: k.bracket.slots, results: k.bracket.results, seeds: k.bracket.seeds } : null, ct: k.ct, lv: k.lv, tie: k.tie, fin: k.fin, restMin: k.restMin, fromLeague: k.fromLeague, venue: k.venue, lgVenue: k.lgVenue })), updatedAt: d.updatedAt }; }
          if (!d || d.mode !== "practice") return null;
        return JSON.parse(JSON.stringify({ name: d.name, date: d.date, games: d.games, points: d.points, noDeuce: d.noDeuce, matchMin: d.matchMin, players: d.players.map((p) => ({ id: p.id, name: p.name, school: p.school })),
          rounds: d.practice.rounds.map((r) => ({ id: r.id, day: r.day, matches: r.matches.map((m) => ({ id: m.id, ct: m.ct, a: m.a, b: m.b, g: m.g || [], win: m.win, live: m.live })) })), updatedAt: d.updatedAt })); };
      try {
        if (fn === "send_report") { if (localStorage.getItem("__noreport")) return { data: null, error: { code: "PGRST202", message: "Could not find the function public.send_report" } };
          if (!["bug", "idea", "other"].includes(a.p_kind) || !String(a.p_body || "").trim()) throw new Error("bad body");
          (DB.reports = DB.reports || []).push({ user_id: session ? session.user.id : null, kind: a.p_kind, body: a.p_body.trim(), page: a.p_page, contact: a.p_contact || null, ua: a.p_ua }); persist(); return { data: null, error: null }; }
        if (fn === "send_error") { (DB.reports = DB.reports || []).push({ user_id: session ? session.user.id : null, kind: "error", body: String(a.p_body || ""), page: a.p_page, ua: a.p_ua }); persist(); return { data: null, error: null }; }
        if (fn === "share_create") { if (!session) throw new Error("login required"); const uid = session.user.id; if (!DB.events.some((r) => r.user_id === uid && r.id === a.p_event)) throw new Error("event not found");
          DB.shares = DB.shares.filter((x) => !(x.user_id === uid && x.event_id === a.p_event)); let c; do c = String(Math.floor(Math.random() * 1e8)).padStart(8, "0"); while (DB.shares.some((x) => x.code === c));
          DB.shares.push({ code: c, user_id: uid, event_id: a.p_event, enabled: true }); persist(); return { data: c, error: null }; }
        // Web申込・団体戦のオーダー(supabase の entry_* / order_* と同じ決まり)
        if (/^entry_|^order_/.test(fn)) {
          DB.entry_forms = DB.entry_forms || []; DB.entry_subs = DB.entry_subs || []; DB.order_codes = DB.order_codes || []; DB.order_subs = DB.order_subs || [];
          const mk = () => Math.random().toString(36).slice(2, 8) + Math.random().toString(36).slice(2, 8).padEnd(6, "0");
          const me = () => { if (!session) throw new Error("login required"); return session.user.id; };
          const shellOf = (sid) => DB.events.find((r) => r.user_id === me() && r.id === sid && r.data.tkShell);
          if (fn === "entry_create") { const sh = shellOf(a.p_shell); if (!sh) throw new Error("event not found"); let f = DB.entry_forms.find((x) => x.user_id === me() && x.taikai_id === sh.data.taikai.id); if (f && !a.p_new) { f.deadline = a.p_deadline || null; f.enabled = true; } else { DB.entry_forms = DB.entry_forms.filter((x) => x !== f); f = { code: mk(), user_id: me(), taikai_id: sh.data.taikai.id, enabled: true, deadline: a.p_deadline || null }; DB.entry_forms.push(f); } persist(); return { data: f.code, error: null }; }
          if (fn === "entry_enable") { const sh = shellOf(a.p_shell); const f = DB.entry_forms.find((x) => x.user_id === me() && x.taikai_id === sh.data.taikai.id); if (f) f.enabled = a.p_on; persist(); return { data: null, error: null }; }
          if (fn === "entry_mark") { const x = DB.entry_subs.find((y) => y.id === a.p_id && y.user_id === me()); if (x) x.done = a.p_done; persist(); return { data: null, error: null }; }
          if (fn === "entry_list") { const sh = shellOf(a.p_shell); if (!sh) throw new Error("event not found"); const f = DB.entry_forms.find((x) => x.user_id === me() && x.taikai_id === sh.data.taikai.id) || {}; return { data: { code: f.code || null, deadline: f.deadline || null, enabled: f.enabled, subs: DB.entry_subs.filter((x) => x.user_id === me() && x.taikai_id === sh.data.taikai.id).slice().reverse() }, error: null }; }
          if (fn === "entry_get" || fn === "entry_submit") {
            const f = DB.entry_forms.find((x) => x.code === a.p_code); if (!f) { tries++; if (tries > 10) throw new Error("too many tries"); if (fn === "entry_submit") throw new Error("not found"); return { data: null, error: null }; }
            const sh = DB.events.find((r) => r.user_id === f.user_id && r.data.tkShell && r.data.taikai.id === f.taikai_id);
            const open = f.enabled && (!f.deadline || new Date(f.deadline) > new Date());
            const kids = DB.events.filter((r) => r.user_id === f.user_id && r.data.taikai && r.data.taikai.id === f.taikai_id && !r.data.tkShell && !r.data.stage && !r.data.fromLeague).sort((x, y) => (x.data.catOrder || 0) - (y.data.catOrder || 0)).map((r) => ({ id: r.id, cat: r.data.cat, type: r.data.type, teamFmt: r.data.teamFmt }));
            if (fn === "entry_get") return { data: { name: sh.data.taikai.name, venue: sh.data.taikai.venue, date: sh.data.date, deadline: f.deadline, open, kids }, error: null };
            if (!open) throw new Error("closed");
            if (!a.p_school || !a.p_person || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(a.p_email || "")) throw new Error("bad input");
            const id = (DB.entry_subs.length ? Math.max(...DB.entry_subs.map((x) => x.id)) : 0) + 1;
            DB.entry_subs.push({ id, user_id: f.user_id, taikai_id: f.taikai_id, school: a.p_school, person: a.p_person, email: a.p_email, note: a.p_note || "", body: a.p_body, done: false, at: new Date().toISOString() }); persist(); return { data: id, error: null };
          }
          if (fn === "order_create") { const ev = DB.events.find((r) => r.user_id === me() && r.id === a.p_event && r.data.type === "team"); if (!ev) throw new Error("event not found"); const out = {}; a.p_teams.forEach((t) => { let c = DB.order_codes.find((x) => x.user_id === me() && x.event_id === a.p_event && x.team_id === t); if (!c) { c = { code: mk(), user_id: me(), event_id: a.p_event, team_id: t }; DB.order_codes.push(c); } out[t] = c.code; }); persist(); return { data: out, error: null }; }
          if (fn === "order_status") { const codes = {}, subs = {}; DB.order_codes.filter((x) => x.user_id === me() && x.event_id === a.p_event).forEach((x) => (codes[x.team_id] = x.code)); DB.order_subs.filter((x) => x.user_id === me() && x.event_id === a.p_event).forEach((x) => (subs[x.tie_key] = subs[x.tie_key] || []).push(x.team_id)); return { data: { codes, subs }, error: null }; }
          if (fn === "order_get" || fn === "order_submit") {
            const o = DB.order_codes.find((x) => x.code === a.p_code); if (!o) { tries++; if (tries > 10) throw new Error("too many tries"); if (fn === "order_submit") throw new Error("not found"); return { data: null, error: null }; }
            const row = DB.events.find((r) => r.user_id === o.user_id && r.id === o.event_id);
            const view = () => { const d = row.data; const mine = {}, theirs = {}; DB.order_subs.filter((s) => s.user_id === o.user_id && s.event_id === o.event_id).forEach((s) => { if (s.team_id === o.team_id) mine[s.tie_key] = s.lineup; }); DB.order_subs.filter((s) => s.user_id === o.user_id && s.event_id === o.event_id && s.team_id !== o.team_id && mine[s.tie_key] && s.tie_key.split("__").includes(o.team_id)).forEach((s) => (theirs[s.tie_key] = s.lineup));
              const started = Object.keys(d.tie || {}).filter((k) => k.split("__").includes(o.team_id) && (d.tie[k].subs || []).some((x) => (x.g || []).length || x.wo));
              return JSON.parse(JSON.stringify({ id: o.event_id, team: o.team_id, taikai: d.taikai.name, cat: d.cat, name: d.name, mode: d.mode, type: d.type, teamFmt: d.teamFmt, teamOrd: d.teamOrd, subGames: d.subGames, points: d.points, games: d.games, players: d.players.map((p) => ({ id: p.id, name: p.name, school: p.school })), leagues: d.leagues || [], results: d.results || {}, bracket: d.bracket ? { slots: d.bracket.slots, results: d.bracket.results, seeds: d.bracket.seeds } : undefined, mine, theirs, started, updatedAt: d.updatedAt })); };
            if (fn === "order_get") return { data: view(), error: null };
            const d = row.data, k = a.p_key, [x, y] = k.split("__"); if (!(x < y) || ![x, y].includes(o.team_id)) throw new Error("match not found");
            if (DB.order_subs.filter((s) => s.user_id === o.user_id && s.event_id === o.event_id && s.tie_key === k).length >= 2) throw new Error("locked");
            const kinds = { "2d3s": "DDSSS", "2d1s": "DSD", "1d2sb": "SDS", "3s2d": "SDSDS", "5mix": "DDSSD" }[d.teamFmt] || "DSS";
            const mem = d.players.filter((p) => (p.school || "").trim() === o.team_id.slice(2)).map((p) => p.name.trim());
            if (!Array.isArray(a.p_lineup) || a.p_lineup.length !== kinds.length || a.p_lineup.some((l, i) => !Array.isArray(l) || l.length !== (kinds[i] === "D" ? 2 : 1) || l.some((n) => !mem.includes(String(n).trim())))) throw new Error("bad lineup");
            DB.order_subs = DB.order_subs.filter((s) => !(s.user_id === o.user_id && s.event_id === o.event_id && s.tie_key === k && s.team_id === o.team_id));
            DB.order_subs.push({ user_id: o.user_id, event_id: o.event_id, tie_key: k, team_id: o.team_id, lineup: a.p_lineup });
            const opp = x === o.team_id ? y : x, other = DB.order_subs.find((s) => s.user_id === o.user_id && s.event_id === o.event_id && s.tie_key === k && s.team_id === opp);
            if (other) { const la = x === o.team_id ? a.p_lineup : other.lineup, lb = x === o.team_id ? other.lineup : a.p_lineup; d.tie = d.tie || {}; d.tie[k] = d.tie[k] || { subs: [] }; for (let i = 0; i < kinds.length; i++) d.tie[k].subs[i] = Object.assign(d.tie[k].subs[i] || {}, { pa: la[i], pb: lb[i] }); d.updatedAt = Date.now(); bump(row); }
            persist(); return { data: view(), error: null };
          }
        }
        // 審判用(supabase の ref_* と同じ決まり)
        if (fn === "ref_create") { if (!session) throw new Error("login required"); const sh = DB.events.find((r) => r.user_id === session.user.id && r.id === a.p_shell && r.data.tkShell); if (!sh) throw new Error("event not found"); DB.ref_codes = DB.ref_codes || []; let c = DB.ref_codes.find((x) => x.user_id === session.user.id && x.taikai_id === sh.data.taikai.id); if (!c || a.p_new) { DB.ref_codes = DB.ref_codes.filter((x) => x !== c); c = { code: "Ref" + Math.random().toString(36).slice(2, 11).padEnd(9, "0"), user_id: session.user.id, taikai_id: sh.data.taikai.id }; DB.ref_codes.push(c); persist(); } return { data: c.code, error: null }; }
        if (fn === "ref_get" || fn === "ref_score") {
          const rc = (DB.ref_codes || []).find((x) => x.code === a.p_code); if (!rc) { tries++; if (tries > 10) throw new Error("too many tries"); return { data: null, error: null }; }
          const row = DB.events.find((r) => r.user_id === rc.user_id && r.id === a.p_event && r.data.taikai && r.data.taikai.id === rc.taikai_id && !r.data.tkShell); if (!row) return { data: null, error: null };
          const view = (d) => JSON.parse(JSON.stringify({ id: d.id, taikai: d.taikai.name, cat: d.cat, name: d.name, mode: d.mode, type: d.type, games: d.games, points: d.points, tThird: d.tThird, tFifth: d.tFifth, noDeuce: d.noDeuce, teamFmt: d.teamFmt, subGames: d.subGames, tieCut: d.tieCut, tie: d.tie, teamOrd: d.teamOrd, players: (d.players || []).map((p) => ({ id: p.id, name: p.name, school: p.school })), pairs: (d.pairs || []).map((q) => ({ id: q.id, a: q.a, b: q.b })), leagues: d.leagues || [], results: d.results || {}, bracket: d.bracket ? { slots: d.bracket.slots, results: d.bracket.results, seeds: d.bracket.seeds } : undefined, ct: d.ct, updatedAt: d.updatedAt }));
          if (fn === "ref_get") return { data: view(row.data), error: null };
          const d = row.data;
          if (d.type === "team") { // sql/ref_team.sql と同じ決まり
            const m = /^(.*)#([0-9])$/.exec(a.p_key); if (!m || d.teamOrd !== 2) throw new Error("match not found");
            const bk = m[1], si = +m[2], n = ["2d3s", "3s2d", "5mix"].includes(d.teamFmt) ? 5 : 3, ng = d.subGames === 1 ? 1 : 3; if (si >= n) throw new Error("match not found");
            const ids = [...new Set((d.players || []).filter((p) => (p.school || "").trim()).map((p) => "T_" + p.school.trim()))];
            let A, B, mid = null, cur;
            if (d.mode === "tournament" && /^b:/.test(bk)) { mid = bk.slice(2); A = a.p_a; B = a.p_b; if (!A || !B || A === B || !ids.includes(A) || !ids.includes(B)) throw new Error("match not found"); cur = (d.bracket.results || {})[mid]; if (cur && (cur.a !== A || cur.b !== B)) cur = null; }
            else if (d.mode === "league" && /^l:.+__.+$/.test(bk)) { [A, B] = bk.slice(2).split("__"); if (!(A < B) || !(d.leagues || []).some((l) => l.ids.includes(A) && l.ids.includes(B))) throw new Error("match not found"); cur = (d.results || {})[bk.slice(2)]; }
            else throw new Error("match not found");
            if (cur && (cur.wo || cur.win)) throw new Error("conflict");
            const flip = !(A < B), tk = flip ? B + "__" + A : A + "__" + B, F = (g) => (g || []).map((x) => (flip ? [x[1], x[0]] : x));
            d.tie = d.tie || {}; const t = d.tie[tk] || (d.tie[tk] = { subs: [] }); while (t.subs.length < n) t.subs.push({}); const sub = t.subs[si] || (t.subs[si] = {});
            const J = (x) => JSON.stringify(x || []); if (sub.wo) throw new Error("conflict"); if (a.p_base && J(F(sub.g)) !== J(a.p_base)) throw new Error("conflict");
            const res = (s) => { const need = ng === 3 ? 2 : 1; if (s.wo === "a") return [0, need]; if (s.wo === "b") return [need, 0]; let x = 0, y = 0; (s.g || []).slice(0, ng).forEach((g) => { if (g[0] != null && g[1] != null) { if (g[0] > g[1]) x++; else if (g[1] > g[0]) y++; } }); return x >= need || y >= need ? [x, y] : [null, null]; };
            const need = Math.ceil(n / 2), wins = t.subs.map(res).filter((r) => r[0] != null), wa = wins.filter((r) => r[0] > r[1]).length, wb = wins.length - wa;
            if ((wa >= need || wb >= need) && !F(sub.g).length && d.tieCut !== false) throw new Error("decided");
            sub.g = F(a.p_g); const der = t.subs.map(res);
            if (mid) { d.bracket.results = d.bracket.results || {}; d.bracket.results[mid] = { a: A, b: B, g: flip ? der.map((x) => [x[1], x[0]]) : der }; } else { d.results = d.results || {}; d.results[tk] = Object.assign(d.results[tk] || {}, { g: der }); }
            d.updatedAt = Date.now(); bump(row); persist(); return { data: view(d), error: null };
          }
          const k = a.p_key, J = (x) => JSON.stringify(x || []);
          if (d.mode === "tournament" && /^b:/.test(k)) { const mid = k.slice(2); d.bracket.results = d.bracket.results || {}; let cur = d.bracket.results[mid]; if (cur && (cur.a !== a.p_a || cur.b !== a.p_b)) cur = null; if (cur && (cur.wo || cur.win)) throw new Error("conflict"); if (a.p_base && J(cur && cur.g) !== J(a.p_base)) throw new Error("conflict"); d.bracket.results[mid] = { a: a.p_a, b: a.p_b, g: a.p_g }; }
          else if (d.mode === "league" && /^l:/.test(k)) { const kk = k.slice(2); d.results = d.results || {}; const cur = d.results[kk]; if (cur && (cur.wo || cur.win)) throw new Error("conflict"); if (a.p_base && J(cur && cur.g) !== J(a.p_base)) throw new Error("conflict"); d.results[kk] = { g: a.p_g }; }
          else throw new Error("match not found");
          d.updatedAt = Date.now(); bump(row); persist(); return { data: view(d), error: null };
        }
        if (fn === "share_get") { const out = get(a.p_code);
          // 選手コードで見た試合(nico-seen-1226/db/change.sql と同じ決まり): ログイン中で、主催でも共同の顧問・コーチでもない人だけ覚える
          const s = out && DB.shares.find((x) => x.code === a.p_code && x.enabled), me = uidNow();
          if (s && me && me !== s.user_id && !DB.event_coaches.some((x) => x.owner === s.user_id && x.event_id === s.event_id && x.coach === me)) {
            DB.seen = DB.seen || []; const o = DB.seen.find((x) => x.user_id === me && x.owner === s.user_id && x.event_id === s.event_id);
            if (o) { o.code = s.code; o.at = Date.now(); } else DB.seen.push({ user_id: me, owner: s.user_id, event_id: s.event_id, code: s.code, at: Date.now() }); persist(); }
          return { data: out, error: null }; }
        if (/^seen_/.test(fn)) {
          if (localStorage.getItem("__noseen")) return { data: null, error: { code: "PGRST202", message: "Could not find the function public." + fn } };
          if (!session) throw new Error("login required"); const me = uidNow(); DB.seen = DB.seen || []; window.__seenCalls = (window.__seenCalls || []).concat([fn]);
          const evOf = (o, e) => DB.events.find((r) => r.user_id === o && r.id === e);
          // コードを止めた(その試合の shares の行がない・enabled でない)試合は出さない・読ませない。作り直したコードは数える。30日の期限は見ない
          const alive = (o, e) => DB.shares.some((y) => y.user_id === o && y.event_id === e && y.enabled);
          const mineOrCoach = (o, e) => o === me || DB.event_coaches.some((y) => y.owner === o && y.event_id === e && y.coach === me);
          if (fn === "seen_list") return { data: DB.seen.filter((x) => x.user_id === me && !mineOrCoach(x.owner, x.event_id) && alive(x.owner, x.event_id)).sort((x, y) => y.at - x.at).map((x) => { const r = evOf(x.owner, x.event_id), d = r && r.data; if (!d || (!d.tkShell && d.mode !== "practice")) return null;
              const sh = DB.shares.find((y) => y.code === x.code && y.user_id === x.owner && y.event_id === x.event_id && y.enabled && !y.expired);
              const o = { owner: x.owner, event: x.event_id, kind: d.tkShell ? "taikai" : "practice", name: d.tkShell ? d.taikai.name : d.name, date: d.date, seenCode: x.code };
              if (d.tkShell) o.cats = DB.events.filter((k) => k.user_id === x.owner && k.data.taikai && k.data.taikai.id === d.taikai.id && !k.data.tkShell).length; else o.players = (d.players || []).length;
              if (sh) o.code = sh.code; return JSON.parse(JSON.stringify(o)); }).filter(Boolean), error: null };
          if (fn === "seen_get") { if (!DB.seen.some((x) => x.user_id === me && x.owner === a.p_owner && x.event_id === a.p_event) || !evOf(a.p_owner, a.p_event) || !alive(a.p_owner, a.p_event)) return { data: null, error: null }; return { data: view({ user_id: a.p_owner, event_id: a.p_event }), error: null }; }
          if (fn === "seen_forget") { DB.seen = DB.seen.filter((x) => !(x.user_id === me && x.owner === a.p_owner && x.event_id === a.p_event)); persist(); return { data: null, error: null }; }
        }
        if (fn === "share_score") { const s = find(a.p_code); if (!s) return { data: null, error: null }; const ev = DB.events.find((r) => r.user_id === s.user_id && r.id === s.event_id);
          const r = ev.data.practice.rounds.find((x) => x.id === a.p_round); if (!r) throw new Error("round not found"); const m = r.matches.find((x) => x.id === a.p_mid); if (!m) throw new Error("match not found");
          const d = ev.data, pts = d.points || 21, ng = d.games === 3 ? 3 : 1, cap = pts === 21 ? 30 : pts === 15 ? 21 : 15;
          if (a.p_base != null && JSON.stringify(m.g || []) !== JSON.stringify(a.p_base)) throw new Error("conflict");
          if (!Array.isArray(a.p_g) || !a.p_g.length || a.p_g.length > ng) throw new Error("bad score");
    const need = ng === 3 ? 2 : 1; let wa = 0, wb = 0, gap = false;
          for (const g of a.p_g) {
            if (!Array.isArray(g) || g.length !== 2 || g.some((v) => v !== null && !(Number.isInteger(v) && v >= 0 && v <= cap))) throw new Error("bad score");
            if (g[0] == null && g[1] == null) { gap = true; continue; }
      if (gap || wa >= need || wb >= need) throw new Error("bad score");
      if (g[0] != null && g[1] != null) { const hi = Math.max(...g), lo = Math.min(...g); if ((hi === lo && hi >= cap) || (hi > pts && hi - lo > 2)) throw new Error("bad score"); if (hi !== lo && (hi >= cap || (hi >= pts && hi - lo >= 2))) { if (g[0] > g[1]) wa++; else wb++; } }
          }
          m.g = a.p_g; m.win = null; ev.data.updatedAt = Date.now(); bump(ev); persist(); return { data: get(a.p_code), error: null }; }
        if (fn === "share_court") { const s = find(a.p_code); if (!s) return { data: null, error: null }; if (a.p_ct == null || [...a.p_ct].length > 8 || /[\u0000-\u001f\u007f<>]/.test(a.p_ct)) throw new Error("bad court"); // sql/share_eta.sql と同じ決まり
          const ev = DB.events.find((r) => r.user_id === s.user_id && r.id === s.event_id); const r = ev.data.practice.rounds.find((x) => x.id === a.p_round); if (!r) throw new Error("round not found");
          const m = r.matches.find((x) => x.id === a.p_mid); if (!m) throw new Error("match not found"); m.ct = a.p_ct; bump(ev); persist(); return { data: get(a.p_code), error: null }; }
        if (fn === "share_live") { const s = find(a.p_code); if (!s) return { data: null, error: null };
          const ev = DB.events.find((r) => r.user_id === s.user_id && r.id === s.event_id); const r = ev.data.practice.rounds.find((x) => x.id === a.p_round); if (!r) throw new Error("round not found");
          const m = r.matches.find((x) => x.id === a.p_mid); if (!m) throw new Error("match not found"); m.live = !!a.p_on; bump(ev); persist(); return { data: get(a.p_code), error: null }; }
        // コーチ用コード(supabase/coach.sql と同じ決まり)
        const code8 = () => { let c; do c = String(Math.floor(Math.random() * 1e8)).padStart(8, "0"); while (DB.shares.some((x) => x.code === c) || DB.coach_codes.some((x) => x.code === c)); return c; };
        if (fn === "coach_create") { if (!session) throw new Error("login required"); const uid = session.user.id; if (!DB.events.some((r) => r.user_id === uid && r.id === a.p_event)) throw new Error("event not found");
          DB.coach_codes = DB.coach_codes.filter((x) => !(x.user_id === uid && x.event_id === a.p_event)); const c = code8(); DB.coach_codes.push({ code: c, user_id: uid, event_id: a.p_event }); persist(); return { data: c, error: null }; }
        if (fn === "coach_join") { if (!session) throw new Error("login required"); const uid = session.user.id; if (tries >= 10) throw new Error("too many tries");
          const k = /^[0-9]{8}$/.test(a.p_code) && DB.coach_codes.find((x) => x.code === a.p_code); if (!k) { tries++; return { data: null, error: null }; }
          if (k.user_id === uid) throw new Error("own event");
          const noAp = localStorage.getItem("__noapprove") || localStorage.getItem("__nocohost");
          if (!noAp && !DB.event_coaches.some((x) => x.owner === k.user_id && x.event_id === k.event_id && x.coach === uid)) {
            // supabase/approve.sql と同じ決まり: 申請にして、主催の許可を待つ
            const mineR = DB.coach_requests.filter((x) => x.coach === uid), has = DB.coach_requests.some((x) => x.owner === k.user_id && x.event_id === k.event_id && x.coach === uid);
            if (mineR.length >= 10 && !has) throw new Error("too many requests");
            if (!has) { DB.coach_requests.push({ owner: k.user_id, event_id: k.event_id, coach: uid, at: new Date().toISOString() }); notify(k.user_id, "request", who(uid) + " が「" + evName(k.user_id, k.event_id) + "」に顧問・コーチとして参加したいと申請しています", k.user_id, k.event_id); }
            persist(); return { data: { owner: k.user_id, event: k.event_id, pending: true, name: evName(k.user_id, k.event_id), owner_name: who(k.user_id) }, error: null }; }
          if (!DB.event_coaches.some((x) => x.owner === k.user_id && x.event_id === k.event_id && x.coach === uid)) { DB.event_coaches.push({ owner: k.user_id, event_id: k.event_id, coach: uid }); notify(k.user_id, "join", who(uid) + " が「" + evName(k.user_id, k.event_id) + "」に顧問・コーチとして参加しました", k.user_id, k.event_id); }
          persist(); return { data: { owner: k.user_id, event: k.event_id }, error: null }; }
        if (["coach_requests_get", "coach_decide", "coach_request_cancel"].includes(fn) && (localStorage.getItem("__noapprove") || localStorage.getItem("__nocohost"))) return { data: null, error: { code: "PGRST202", message: "Could not find the function public." + fn } };
        if (fn === "coach_requests_get") { if (!session) throw new Error("login required"); const uid = session.user.id;
          return { data: { incoming: DB.coach_requests.filter((r) => r.owner === uid).map((r) => ({ event: r.event_id, coach: r.coach, who: who(r.coach), name: evName(r.owner, r.event_id), at: r.at })),
            outgoing: DB.coach_requests.filter((r) => r.coach === uid).map((r) => ({ owner: r.owner, event: r.event_id, who: who(r.owner), name: evName(r.owner, r.event_id), at: r.at })) }, error: null }; }
        if (fn === "coach_decide") { if (!session) throw new Error("login required"); const uid = session.user.id;
          const i = DB.coach_requests.findIndex((r) => r.owner === uid && r.event_id === a.p_event && r.coach === a.p_coach); if (i < 0) return { data: false, error: null };
          DB.coach_requests.splice(i, 1); const ev = evName(uid, a.p_event);
          if (a.p_ok) { if (!DB.event_coaches.some((x) => x.owner === uid && x.event_id === a.p_event && x.coach === a.p_coach)) { DB.event_coaches.push({ owner: uid, event_id: a.p_event, coach: a.p_coach }); notify(uid, "join", who(a.p_coach) + " が「" + ev + "」に顧問・コーチとして参加しました", uid, a.p_event); }
            { const sh = DB.events.find((r) => r.user_id === uid && r.id === a.p_event); if (sh && sh.data.tkShell && sh.data.taikai) DB.events.filter((r) => r.user_id === uid && r.id !== a.p_event && r.data.taikai && r.data.taikai.id === sh.data.taikai.id).forEach((r) => { if (!DB.event_coaches.some((x) => x.owner === uid && x.event_id === r.id && x.coach === a.p_coach)) DB.event_coaches.push({ owner: uid, event_id: r.id, coach: a.p_coach }); }); }
            notify(a.p_coach, "approved", "「" + ev + "」の主催の " + who(uid) + " が、参加を許可しました", uid, a.p_event); }
          else notify(a.p_coach, "rejected", "「" + ev + "」への参加は、主催の " + who(uid) + " に断られました", uid, a.p_event);
          persist(); return { data: true, error: null }; }
        if (fn === "coach_request_cancel") { if (!session) throw new Error("login required"); DB.coach_requests = DB.coach_requests.filter((r) => !(r.owner === a.p_owner && r.event_id === a.p_event && r.coach === session.user.id)); persist(); return { data: null, error: null }; }
        if (fn === "coach_events") { if (!session) throw new Error("login required"); const uid = session.user.id;
          const out = DB.event_coaches.filter((x) => x.coach === uid).map((x) => { const ev = DB.events.find((r) => r.user_id === x.owner && r.id === x.event_id); const d = ev && ev.data; if (!d || (d.mode !== "practice" && !d.tkShell)) return null;
            let s = DB.shares.find((y) => y.user_id === x.owner && y.event_id === x.event_id); if (!s && d.mode === "practice") { s = { code: code8(), user_id: x.owner, event_id: x.event_id, enabled: true }; DB.shares.push(s); }
            return { owner: x.owner, owner_name: (DB.profiles[x.owner] && DB.profiles[x.owner].nickname) || null, event: x.event_id, name: d.name, date: d.date, share: s && s.enabled ? s.code : null, mine: (d.players || []).filter((p) => p.by === uid && p.rid).map((p) => p.rid) }; }).filter(Boolean);
          persist(); return { data: out, error: null }; }
        if (fn === "coach_add_players") { if (!session) throw new Error("login required"); const uid = session.user.id;
          if (!DB.event_coaches.some((x) => x.owner === a.p_owner && x.event_id === a.p_event && x.coach === uid)) throw new Error("not a coach");
          const ev = DB.events.find((r) => r.user_id === a.p_owner && r.id === a.p_event); let n = 0;
          (a.p_players || []).forEach((x) => { const nm = String(x.name || "").trim(), sc = String(x.school || "").trim(); if (!nm) return;
            if (ev.data.players.some((p) => (p.name === nm && (p.school || "") === sc) || (p.by === uid && p.rid === x.rid))) return;
            ev.data.players.push({ id: "c" + Math.random().toString(36).slice(2, 12), rid: x.rid, by: uid, name: nm, school: sc, level: x.level || 3, grade: x.grade || 0, pref: "", block: "", single: false }); n++; });
          if (n) { ev.data.updatedAt = Date.now(); bump(ev); } persist(); return { data: n, error: null }; }
        // 共同開催・ニックネーム・先生どうしの連絡(supabase/cohost.sql と同じ決まり)
        const member = (o, ev) => session && (session.user.id === o || DB.event_coaches.some((x) => x.owner === o && x.event_id === ev && x.coach === session.user.id));
        if (fn === "set_nickname") { if (!session) throw new Error("login required"); const n = String(a.p_name || "").trim(); if (!n || n.length > 20) throw new Error("bad nickname");
          DB.profiles[session.user.id] = Object.assign(DB.profiles[session.user.id] || {}, { nickname: n }); persist(); return { data: n, error: null }; }
        const nick = (id) => (DB.profiles[id] && DB.profiles[id].nickname) || null;
        const team = (id) => (DB.profiles[id] && DB.profiles[id].team) || null;
        if (fn === "set_profile") { if (localStorage.getItem("__noteam")) return { data: null, error: { code: "PGRST202", message: "Could not find the function public.set_profile" } };
          if (!session) throw new Error("login required"); const n = String(a.p_nick || "").trim(), t = String(a.p_team || "").trim(); if (!n || n.length > 20) throw new Error("bad nickname"); if (t.length > 30) throw new Error("bad team");
          DB.profiles[session.user.id] = Object.assign(DB.profiles[session.user.id] || {}, { nickname: n, team: t || null }); persist(); return { data: { nickname: n, team: t || null }, error: null }; }
        if (fn === "event_members") { if (!member(a.p_owner, a.p_event)) throw new Error("not a member");
          return { data: [{ id: a.p_owner, role: "owner", name: nick(a.p_owner), team: team(a.p_owner) }].concat(DB.event_coaches.filter((x) => x.owner === a.p_owner && x.event_id === a.p_event).map((x) => ({ id: x.coach, role: "coach", name: nick(x.coach), team: team(x.coach) }))), error: null }; }
        if (fn === "chat_get") { if (!member(a.p_owner, a.p_event)) throw new Error("not a member");
          return { data: DB.chat.filter((m) => m.owner === a.p_owner && m.event_id === a.p_event && m.id > (a.p_after || 0)).slice(-200).map((m) => ({ id: m.id, by: m.author, name: nick(m.author), team: team(m.author), body: m.body, at: m.at })), error: null }; }
        if (fn === "chat_post") { if (!member(a.p_owner, a.p_event)) throw new Error("not a member"); const b = String(a.p_body || "").trim(); if (!b || b.length > 300) throw new Error("bad body");
          const id = DB.chat.reduce((m, x) => Math.max(m, x.id), 0) + 1; DB.chat.push({ id, owner: a.p_owner, event_id: a.p_event, author: session.user.id, body: b, at: new Date().toISOString() });
          { const msg = who(session.user.id) + " から連絡(「" + evName(a.p_owner, a.p_event) + "」): " + b.slice(0, 40) + (b.length > 40 ? "…" : ""); [a.p_owner].concat(DB.event_coaches.filter((x) => x.owner === a.p_owner && x.event_id === a.p_event).map((x) => x.coach)).filter((u, i, l) => u !== session.user.id && l.indexOf(u) === i).forEach((u) => notify(u, "chat", msg, a.p_owner, a.p_event)); } persist(); return { data: id, error: null }; }
        if (fn === "notices_get" || fn === "notices_read") { if (localStorage.getItem("__nonotify") || localStorage.getItem("__nocohost")) return { data: null, error: { code: "PGRST202", message: "Could not find the function public." + fn } };
          if (!session) throw new Error("login required"); const mine = DB.notices.filter((n) => n.user_id === session.user.id);
          if (fn === "notices_read") { mine.forEach((n) => (n.read = true)); persist(); return { data: null, error: null }; }
          return { data: mine.slice().sort((x, y) => y.id - x.id).slice(0, 50).map((n) => ({ id: n.id, kind: n.kind, body: n.body, owner: n.owner, event: n.event_id, at: n.at, read: n.read })), error: null }; }
        return { data: null, error: { message: "unknown function" } };
      } catch (e) { return { data: null, error: { message: e.message } }; }
    },
    channel: () => { const c = { on: () => c, subscribe: () => c }; return c; },
    // 課金の Edge Function のかわり(本物は Stripe の画面の URL を返す)
    functions: { async invoke(fn, opt) { if (!session) return { data: null, error: { message: "401", context: { json: async () => ({ error: "login" }) } } };
      const p = DB.profiles[session.user.id] || {}; (DB.billCalls = DB.billCalls || []).push(fn); persist();
      if (fn === "billing-checkout") { if (p.is_subscribed) return { data: null, error: { message: "409", context: { json: async () => ({ error: "already" }) } } }; p.stripe_customer_id = p.stripe_customer_id || "cus_test"; DB.profiles[session.user.id] = p; persist(); return { data: { url: "https://checkout.stripe.com/c/pay/test" }, error: null }; }
      if (fn === "account-delete") { if (!opt || !opt.body || opt.body.confirm !== "削除") return { data: null, error: { message: "400", context: { json: async () => ({ error: "confirm" }) } } };
        if (localStorage.getItem("__delfail")) return { data: null, error: { message: "502", context: { json: async () => ({ error: "billing" }) } } };
        const id = session.user.id; DB.deleted = (DB.deleted || []).concat([{ id, sub: !!p.stripe_customer_id }]);
        Object.keys(DB.users).forEach((e) => { if (DB.users[e].id === id) delete DB.users[e]; }); delete DB.profiles[id];
        DB.events = DB.events.filter((r) => r.user_id !== id); DB.shares = DB.shares.filter((r) => r.user_id !== id); if (DB.roster) DB.roster = DB.roster.filter((r) => r.user_id !== id);
        persist(); return { data: { ok: true }, error: null }; }
      if (fn === "billing-invoice") { const b = (opt && opt.body) || {}; DB.invCalls = (DB.invCalls || []).concat([b]); persist();
        if (b.action === "start") { if (p.is_subscribed) return { data: null, error: { message: "409", context: { json: async () => ({ error: "already" }) } } }; if (!b.name) return { data: null, error: { message: "400", context: { json: async () => ({ error: "name" }) } } };
          p.stripe_customer_id = p.stripe_customer_id || "cus_test"; p.inv_name = b.name; DB.profiles[session.user.id] = p; persist();
          return { data: { ok: true, page: "https://invoice.stripe.com/i/test", pdf: "https://pay.stripe.com/invoice/test/pdf", days: 30 }, error: null }; }
        if (b.action === "name") { p.inv_name = b.name; DB.profiles[session.user.id] = p; persist(); return { data: { ok: true, name: b.name }, error: null }; }
        if (!p.stripe_customer_id) return { data: { name: "", items: [] }, error: null };
        return { data: { name: p.inv_name || "", seller: "にこシステム運営", items: [
          { id: "in_2", number: "NICO-0002", status: "open", amount: 1000, currency: "jpy", created: Date.parse("2027-02-04"), due: Date.parse("2027-03-06"), paid_at: null, period_start: Date.parse("2027-02-04"), period_end: Date.parse("2027-03-04"), name: p.inv_name || "", how: "invoice", pdf: "https://pay.stripe.com/invoice/2/pdf", page: "https://invoice.stripe.com/i/2", receipt: "" },
          { id: "in_1", number: "NICO-0001", status: "paid", amount: 1000, currency: "jpy", created: Date.parse("2027-01-04"), due: null, paid_at: Date.parse("2027-01-10"), period_start: Date.parse("2027-01-04"), period_end: Date.parse("2027-02-04"), name: p.inv_name || "", how: "invoice", pdf: "javascript:alert(1)", page: "https://evil.example.com/x", receipt: "" } ] }, error: null }; }
      if (fn === "billing-portal") return p.stripe_customer_id ? { data: { url: "https://billing.stripe.com/p/session/test" }, error: null } : { data: null, error: { message: "404", context: { json: async () => ({ error: "no customer" }) } } };
      return { data: null, error: { message: "unknown" } }; } },
    auth: {
      onAuthStateChange(f) { subs.push(f); setTimeout(() => f("INITIAL_SESSION", session), 0); return { data: { subscription: { unsubscribe() {} } } }; },
      async getSession() { return { data: { session } }; },
      async signInWithPassword({ email, password, options }) { window.__lastCaptcha = options && options.captchaToken; const u = DB.users[email]; if (!u || u.pw !== password) return { error: { message: "Invalid login credentials" } }; session = { user: { id: u.id, email } }; localStorage.setItem("__mocksess", JSON.stringify(session)); emit("SIGNED_IN", session); return { data: { session }, error: null }; },
      async signUp({ email, options }) { window.__lastCaptcha = options && options.captchaToken; window.__lastSignUp = { email, nickname: options && options.data && options.data.nickname, redirect: options && options.emailRedirectTo }; if (DB.users[email]) return { data: {}, error: { message: "User already registered" } }; return { data: { session: null }, error: null }; },
      async resetPasswordForEmail(e, o) { window.__lastCaptcha = o && o.captchaToken; return { error: null }; },
      async updateUser() { return { error: null }; },
      async signOut(o) { (window.__signOuts = window.__signOuts || []).push((o && o.scope) || "global"); session = null; localStorage.removeItem("__mocksess"); emit("SIGNED_OUT", null); },
    },
  }) };
})();
