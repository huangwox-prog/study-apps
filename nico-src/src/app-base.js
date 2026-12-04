/* ============================================================
   にこシステム 画面 (app-base) — 土台・保存・はじめの画面・選手とペア・取り込み・Excel
   ============================================================ */
(() => {
  "use strict";
  const { RANK_MAX, clamp, clone, uid, to5, playerMap, isDbl } = Core;
  const LS_KEY = "arca-league-v1"; // 旧名のまま(変えると今までのデータが読めなくなる)
  const THEME_KEY = "arca-league-theme";
  const BACKUP_KEY = "arca-league-v1-backup";
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]
    );
  const lvTxt = (v) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
  /* ロゴ「nico SYSTEM」(o がシャトル。コルクが笑顔)。文字も図形にしてあるので、どの端末でも同じ形 */
  const LOGO = (h = 30) => `<svg class="nico-logo" height="${h}" style="height:${h}px;width:auto;display:block;color:var(--accent)" viewBox="-2 16 394 140" fill="none" role="img" aria-label="にこシステム"><defs><mask id="nico-face" maskUnits="userSpaceOnUse" x="0" y="0" width="40" height="52"><rect width="40" height="52" fill="#fff"/><circle cx="15.6" cy="35.5" r="2" fill="#000"/><circle cx="24.4" cy="35.5" r="2" fill="#000"/><path d="M14 40.5c2.6 3.6 9.4 3.6 12 0" stroke="#000" stroke-width="2.5" stroke-linecap="round" fill="none"/></mask></defs><path d="M23.7 122.6C23.7 116.6 26.3 113.7 30.9 113.7C35.4 113.7 38.0 116.6 38.0 121.8V150.0H57.6V117.4C57.6 105.0 51.7 97.2 40.2 97.2C32.1 97.2 26.9 101.1 23.4 107.0V98.4H4.1V150.0H23.7Z M64.5 150.0H84.0V98.4H64.5ZM74.2 95.0C80.3 95.0 84.6 91.1 84.6 85.5C84.6 80.1 80.3 76.2 74.2 76.2C68.1 76.2 63.8 80.1 63.8 85.5C63.8 91.1 68.1 95.0 74.2 95.0Z M116.5 151.1C132.0 151.1 142.8 141.7 142.8 128.4H124.2C123.9 133.1 121.0 136.0 116.9 136.0C111.7 136.0 108.7 131.5 108.7 124.2C108.7 116.7 111.7 112.4 116.9 112.4C121.0 112.4 123.9 115.2 124.2 119.8H142.8C142.4 106.4 131.6 97.2 116.5 97.2C100.0 97.2 88.9 108.1 88.9 124.2C88.9 140.3 99.9 151.1 116.5 151.1Z" fill="currentColor"/><g transform="rotate(-12 178.0 120.1) translate(126.4 22.1) scale(2.5)"><path d="M3 2h34l-9 26H12z" fill="currentColor" opacity=".35"/><path d="M11 2l3 26M20 2v26M29 2l-3 26M6 12h28" stroke="currentColor" stroke-width="2.2" opacity=".6"/><path d="M11 27h18" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/><circle cx="20" cy="38" r="12" fill="currentColor" mask="url(#nico-face)"/></g><path d="M234.8 150.3C240.2 150.3 243.3 147.7 243.3 143.7C243.3 140.1 240.4 138.2 236.8 137.4L234.8 136.9C232.9 136.4 231.3 135.7 231.3 134.1C231.3 132.7 232.6 131.6 234.9 131.6C237.1 131.6 238.5 132.6 238.7 134.3H243.0C242.9 130.5 239.7 127.8 234.9 127.8C230.2 127.8 226.7 130.5 226.7 134.4C226.7 137.6 228.9 139.4 232.6 140.3L235.0 140.9C237.4 141.5 238.8 142.2 238.8 143.7C238.8 145.4 237.2 146.5 234.8 146.5C232.4 146.5 230.6 145.4 230.5 143.2H226.1C226.2 147.8 229.6 150.3 234.8 150.3Z M260.8 150.0H265.3V141.7L273.2 128.1H268.0L264.4 134.9C263.9 135.9 263.5 136.8 263.1 138.0C262.6 136.8 262.2 135.9 261.7 134.9L258.0 128.1H252.7L260.8 141.7Z M291.4 150.3C296.7 150.3 299.8 147.7 299.8 143.7C299.8 140.1 297.0 138.2 293.3 137.4L291.3 136.9C289.5 136.4 287.9 135.7 287.9 134.1C287.9 132.7 289.1 131.6 291.4 131.6C293.7 131.6 295.1 132.6 295.2 134.3H299.5C299.5 130.5 296.3 127.8 291.5 127.8C286.7 127.8 283.3 130.5 283.3 134.4C283.3 137.6 285.5 139.4 289.2 140.3L291.6 140.9C294.0 141.5 295.3 142.2 295.3 143.7C295.3 145.4 293.8 146.5 291.4 146.5C289.0 146.5 287.2 145.4 287.0 143.2H282.7C282.8 147.8 286.2 150.3 291.4 150.3Z M309.7 131.8H316.4V150.0H320.8V131.8H327.5V128.1H309.7Z M338.1 150.0H352.7V146.2H342.6V140.8H351.9V137.1H342.6V131.8H352.7V128.1H338.1Z M363.8 150.0H368.3V139.7C368.3 138.0 368.1 134.8 368.1 132.2C368.9 135.1 369.7 138.1 370.3 139.7L373.9 150.0H377.7L381.3 139.7C381.8 138.1 382.8 134.9 383.5 132.0C383.4 134.7 383.3 138.0 383.3 139.7V150.0H387.8V128.1H380.9L377.5 138.1C377.0 139.5 376.3 142.5 375.8 144.8C375.3 142.4 374.7 139.5 374.2 138.1L370.7 128.1H363.8Z" fill="currentColor"/></svg>`;
  const ARC = (s = 22) =>
    `<svg class="arc-mark" width="${s}" height="${s}" viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M4.5 17c2.6 8.6 14 9.6 19 2.4" stroke="currentColor" stroke-width="3.3" stroke-linecap="round"/><circle cx="10.5" cy="11" r="2.4" fill="currentColor"/><circle cx="19.5" cy="11" r="2.4" fill="currentColor"/><path d="M21.6 21.4l3-8 4.4 3.2z" fill="currentColor" opacity=".55"/><circle cx="27.4" cy="13.4" r="2.5" fill="currentColor"/></svg>`;
  const TRASH = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

  /* 他のファイルと共有する入れ物 */
  /* claude.ai の中では confirm() が使えない(いつも false)ので、その場合は確認なしで進める */
  const askOk = (m) => (window.claude && typeof window.claude.use === "function" ? true : confirm(m));
  const App = (window.App = {
    LOGO,
    /* 試用期間中の印(ロゴの横に大きく)。正式に始めたら TRIAL を false にする */
    TRIAL: true,
    /* 有料化の日(例 "2027-04-01")。入れると、それより前の試合を「有料化前のデータ」に折りたたむ。空のあいだは何もしない */
    LAUNCH: "",
    trialBadge: () => (App.TRIAL ? `<span class="trial-badge" title="いまは試用期間中です。無料で使えます">試用期間中</span>` : ""),
    askOk,
    A: {},
    Ch: {},
    F: {},
    ui: null,
    ev: null,
    render: null,
    commit: null,
    toast: null,
    esc,
    lvTxt,
    $,
    views: {},
  });
  let events = {},
    currentId = null,
    toastTimer;
  const ui = (App.ui = {
    view: "home",
    tab: "players",
    createMode: null,
    createType: "singles",
    confirm: null,
    confirmDel: null,
    sel: [],
    newLevel: 3,
    plSort: "school",
    addMode: "one",
    imp: null,
    copyText: null,
    exportOpen: false,
    showSettings: false,
    q: "",
  });
  const ev = (App.ev = () => events[currentId]);
  App.hasEvent = (id) => !!events[id];
  App.events = () => events;
  App.setCurrent = (id) => {
    currentId = id;
  };

  function toast(msg, ms = 2800) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), ms);
  }
  App.toast = toast;

  /* ============ 保存 ============
   まず、古い形のデータの控えを残してから新しい形(v2)に移す。控えは消さない */
  const Store = {
    db: null,
    base: new Map(), // 練習試合ごとに、サーバーにあると最後に分かっている形(選手の点数を消さないためのつき合わせに使う)
    timers: new Map(),
    pending: new Map(),
    writing: new Set(),
    lsKey: LS_KEY,
    cloud: false,
    async init() {
      if (window.claude && typeof window.claude.use === "function") {
        try {
          this.db = await window.claude.use("db");
        } catch (e) {
          this.db = null;
        }
        return;
      }
      // 公開ページでログインを使う設定のとき:ログインが済むまで待つ。
      // この端末の控えはアカウントごとに別のキーに置く(ログイン前の今までのデータ LS_KEY は、そのまま残して取り込みに使う)
      if (window.Cloud && window.Cloud.configured) {
        try {
          this.db = await window.Cloud.start();
        } catch (e) {
          this.db = null;
        }
        if (this.db && window.Cloud.user) {
          this.cloud = true;
          this.lsKey = LS_KEY + ":" + window.Cloud.user.id;
        } else if (!window.Cloud.guest) toast("ログインの部品を読み込めませんでした。この端末に保存します");
      }
    },
    lsRaw() {
      try {
        return localStorage.getItem(this.lsKey) || "";
      } catch (e) {
        return "";
      }
    },
    lsRead() {
      try {
        return JSON.parse(this.lsRaw() || "{}") || {};
      } catch (e) {
        return {};
      }
    },
    /* ほかの顧問・コーチの練習試合(顧問・コーチとして入っているもの)。id → 主催の人の id */
    owner: new Map(),
    rev: new Map(), // id → サーバーの版番号(だれかが保存するたびに増える)
    foreign(id) {
      return this.owner.has(id);
    },
    lsWrite() {
      try {
        const mine = {};
        Object.keys(events).forEach((k) => {
          if (!this.owner.has(k)) mine[k] = events[k];
        });
        localStorage.setItem(this.lsKey, JSON.stringify(mine));
      } catch (e) {}
    },
    /* ログイン前にこの端末に保存していたデータのうち、まだアカウントに無いもの */
    localOnly() {
      if (!this.cloud) return [];
      let raw = {};
      try {
        raw = JSON.parse(localStorage.getItem(LS_KEY) || "{}") || {};
      } catch (e) {
        raw = {};
      }
      return Object.keys(raw)
        .filter((k) => raw[k] && !events[k])
        .map((k) => Object.assign(Core.migrate(raw[k]), { id: k }));
    },
    backupLocal(raw) {
      // 新しい形に移す前の元データを、そのまま別のキーに残す(すでにあれば上書きしない)
      const key = this.lsKey === LS_KEY ? BACKUP_KEY : BACKUP_KEY + this.lsKey.slice(LS_KEY.length);
      try {
        if (raw && !localStorage.getItem(key)) localStorage.setItem(key, raw);
      } catch (e) {}
    },
    async loadAll() {
      if (this.db) {
        try {
          const snap = await this.db.collection("events").get();
          const out = {};
          const me = this.db.uid;
          for (const d of snap.docs) {
            if (!d.exists) continue;
            const raw = d.data();
            if (d.rev != null) this.rev.set(d.id, d.rev);
            if (me && d.owner && d.owner !== me) {
              if (out[d.id]) continue; // 同じ id が自分にもある(まず無い)ときは自分のを使う
              this.owner.set(d.id, d.owner);
              out[d.id] = Object.assign(Core.migrate(raw), { id: d.id });
              this.base.set(d.id, clone(out[d.id]));
              continue;
            }
            this.owner.delete(d.id);
            if (raw.v !== Core.SCHEMA) {
              try {
                const b = await this.db.collection("backups").doc(d.id).get();
                if (!b.exists) await this.db.collection("backups").doc(d.id).set(raw);
              } catch (e) {}
            }
            out[d.id] = Object.assign(Core.migrate(raw), { id: d.id });
            this.base.set(d.id, clone(out[d.id]));
          }
          /* 送る前に閉じた・読み込み直した変更(この端末には残っている)を、サーバーのものより優先して、あとで送る */
          const dirty = this.dirtyRead(),
            local = this.lsRead();
          this.resume = [];
          dirty.forEach((id) => {
            const l = local[id];
            if (!l || this.owner.has(id)) return;
            if (!out[id] || (l.updatedAt || 0) > (out[id].updatedAt || 0)) {
              out[id] = Object.assign(Core.migrate(l), { id });
              this.resume.push(id);
            }
          });
          if (this.resume.length)
            setTimeout(() => this.resume.forEach((id) => events[id] && (this.pending.set(id, events[id].updatedAt), this.flush(id))), 300);
          else this.dirtyWrite([]);
          return out;
        } catch (e) {
          this.db = null;
          toast("オンライン保存に接続できませんでした。この端末に保存します");
        }
      }
      const rawText = this.lsRaw(),
        raw = this.lsRead();
      if (Object.values(raw).some((x) => x && x.v !== Core.SCHEMA)) this.backupLocal(rawText);
      const out = {};
      Object.keys(raw).forEach((k) => {
        out[k] = Object.assign(Core.migrate(raw[k]), { id: k });
      });
      return out;
    },
    /* まだサーバーに送っていない変更がある試合の id(この端末に残す。読み込み直しても失わないように) */
    dirtyKey() {
      return this.lsKey + ":dirty";
    },
    dirtyRead() {
      try {
        return JSON.parse(localStorage.getItem(this.dirtyKey()) || "[]") || [];
      } catch (e) {
        return [];
      }
    },
    dirtyWrite(ids) {
      try {
        if (ids.length) localStorage.setItem(this.dirtyKey(), JSON.stringify(ids));
        else localStorage.removeItem(this.dirtyKey());
      } catch (e) {}
    },
    save(e) {
      e.updatedAt = Date.now();
      this.lsWrite();
      if (!this.db) {
        setSave("local");
        return;
      }
      if (!this.owner.has(e.id)) {
        const d = this.dirtyRead();
        if (!d.includes(e.id)) this.dirtyWrite(d.concat(e.id));
      }
      const stamp = e.updatedAt;
      this.pending.set(e.id, stamp);
      this.gen.set(e.id, (this.gen.get(e.id) || 0) + 1);
      setSave("saving");
      clearTimeout(this.timers.get(e.id));
      this.timers.set(
        e.id,
        setTimeout(() => this.flush(e.id), 700)
      );
    },
    async flush(id) {
      if (this.writing.has(id)) {
        this.timers.set(
          id,
          setTimeout(() => this.flush(id), 400)
        );
        return;
      }
      const e = events[id];
      if (!e) {
        this.pending.delete(id);
        return;
      }
      const stamp = this.pending.get(id);
      this.writing.add(id);
      const owner = this.owner.get(id);
      try {
        /* だれか(ほかの顧問・コーチ・選手・ほかの端末)が先に保存していたら、サーバーの最新と合わせてから書く。
           点数・コート・試合中は両方の分を残す。組み立て(選手・回転・設定)を両方が変えていたら、
           後から保存した方(こちら)をやめて最新にし、「やり直してください」と出す */
        let conflict = false,
          wrote = false;
        for (let tries = 0; tries < 5; tries++) {
          let cur = events[id];
          if (!cur) break;
          const known = this.rev.has(id) ? this.rev.get(id) : null;
          if (this.cloud && this.base.has(id) && (known == null || tries > 0 || cur.mode === "practice")) {
            try {
              const snap = await this.db.collection("events").doc(id, owner).get();
              if (snap.exists && (snap.rev == null || snap.rev !== known)) {
                const S = Object.assign(Core.migrate(snap.data()), { id }),
                  B = this.base.get(id),
                  me = App.myKey(),
                  myMs = cur.ms && cur.ms[me];
                // 読みこみで足される決まった項目(学年など)で違って見えないように、同じ形にそろえてから比べる
                const K = (x) => Core.structKey(Object.assign(Core.migrate(clone(x)), { id }));
                if (K(S) === K(B)) {
                  if (Core.mergeShared(cur, S, B)) this.lsWrite();
                } else {
                  const mineChanged = K(cur) !== K(B);
                  const R = clone(S);
                  Core.mergeShared(R, cur, B); // こちらで入れた点数などは残す
                  if (mineChanged) conflict = true;
                  events[id] = cur = R;
                  this.lsWrite();
                }
                // 「自分のチーム」の印: ほかの人の分はサーバーの最新、自分の分はこちら
                cur.ms = Object.assign({}, S.ms || {}, myMs !== undefined ? { [me]: myMs } : {});
                if (snap.rev != null) this.rev.set(id, snap.rev);
                this.base.set(id, clone(S));
                render();
              } else if (!snap.exists && owner) {
                // 主催が消したか、外された
                delete events[id];
                this.owner.delete(id);
                this.pending.delete(id);
                render();
                toast("この練習試合は、主催の顧問・コーチが消したか、参加が外されました");
                return;
              }
            } catch (x) {}
          }
          const sent = clone(cur);
          const res = await this.db.collection("events").doc(id, owner).set(sent, this.cloud ? { rev: this.rev.has(id) ? this.rev.get(id) : null } : undefined);
          if (res && res.ok === false) continue; // 読んでから書くまでのあいだに、だれかが書いた。もう一度
          if (res && res.rev != null) this.rev.set(id, res.rev);
          this.base.set(id, clone(sent));
          wrote = true;
          break;
        }
        if (!wrote && events[id]) throw new Error("busy");
        if (conflict)
          toast("ほかの顧問・コーチが先に変えていたので、最新にしました。もう一度やり直してください", 6000);
        this.gen.set(id, (this.gen.get(id) || 0) + 1);
        if (this.pending.get(id) === stamp) {
          this.pending.delete(id);
          if (wrote) this.dirtyWrite(this.dirtyRead().filter((x) => x !== id));
        }
        setSave(this.pending.size ? "saving" : "saved");
      } catch (err) {
        this.pending.delete(id);
        setSave("error");
        toast("保存できませんでした。この端末には残っています");
      } finally {
        this.writing.delete(id);
      }
    },
    async remove(id) {
      this.lsWrite();
      this.dirtyWrite(this.dirtyRead().filter((x) => x !== id));
      if (!this.db) return;
      if (this.owner.has(id)) {
        const owner = this.owner.get(id);
        this.owner.delete(id);
        try {
          const { error } = await this.db.client.from("event_coaches").delete().eq("owner", owner).eq("event_id", id).eq("coach", this.db.uid);
          if (error) throw error;
        } catch (e) {
          toast("抜けたことを保存できませんでした");
        }
        return;
      }
      try {
        await this.db.collection("events").doc(id).delete();
      } catch (e) {
        toast("削除を保存できませんでした");
      }
    },
    /* サーバーから読んだ形を画面に入れる。こちらが新しければ、選手が入れた点数・コートだけ取り込む。入れたら true */
    apply(id, d, rev) {
      if (rev != null) this.rev.set(id, rev);
      const prev = this.base.get(id);
      let changed = false;
      if (!events[id] || (d.updatedAt || 0) >= (events[id].updatedAt || 0)) {
        changed = JSON.stringify(events[id] || null) !== JSON.stringify(d);
        events[id] = d;
      } else if (prev && Core.mergeShared(events[id], d, prev)) {
        this.lsWrite();
        changed = true;
      }
      this.base.set(id, clone(d));
      return changed;
    },
    refreshing: new Map(),
    gen: new Map(), // 保存を始める・終えるたびに増やす。読み直しのあいだに保存があったら、その読み直しは古いので捨てる
    refresh(id) {
      clearTimeout(this.refreshing.get(id));
      this.refreshing.set(
        id,
        setTimeout(async () => {
          this.refreshing.delete(id);
          if (this.pending.has(id) || this.writing.has(id)) return;
          const g0 = this.gen.get(id) || 0;
          try {
            const snap = await this.db.collection("events").doc(id, this.owner.get(id)).get();
            if (!snap.exists && this.owner.has(id) && !this.pending.has(id) && !this.writing.has(id)) {
              delete events[id];
              this.owner.delete(id);
              if (currentId === id) {
                currentId = null;
                ui.view = "home";
              }
              toast("この練習試合は、主催の顧問・コーチが消したか、参加が外されました");
              render();
              return;
            }
            if (!snap.exists || this.pending.has(id) || this.writing.has(id)) return;
            if ((this.gen.get(id) || 0) !== g0) return this.refresh(id);
            if (this.apply(id, Object.assign(Core.migrate(snap.data()), { id }), snap.rev)) {
              this.lsWrite();
              render();
            }
          } catch (x) {}
        }, 250)
      );
    },
    subscribe() {
      if (!this.db) return;
      this.db.collection("events").onSnapshot(
        (snap) => {
          let changed = false;
          snap.docChanges().forEach((ch) => {
            const id = ch.doc.id;
            if (this.pending.has(id) || this.writing.has(id)) return;
            if (ch.type === "removed") {
              if (events[id]) {
                delete events[id];
                changed = true;
              }
              return;
            }
            if (ch.doc.owner && this.db.uid && ch.doc.owner !== this.db.uid && this.owner.get(id) !== ch.doc.owner) return;
            const d = Object.assign(Core.migrate(ch.doc.data()), { id });
            /* 練習試合(選手も書きこむ)は、届いた中身を信じずにサーバーの最新を読み直す。
               遅れて届いた古い知らせで、顧問・コーチがいま保存した点数を前の値にもどさないため */
            if (d.mode === "practice" && this.cloud) {
              this.refresh(id);
              return;
            }
            if (this.apply(id, d, ch.doc.rev)) changed = true;
          });
          if (changed) {
            if (!events[currentId]) {
              currentId = null;
              ui.view = "home";
            }
            render();
          }
        },
        () => {}
      );
      this.watchForeign();
      /* ほかの顧問・コーチの練習試合は、知らせが届かないこともあるので、ときどき読み直す */
      setInterval(() => {
        if (document.visibilityState === "hidden") return;
        this.owner.forEach((o, id) => this.refresh(id));
      }, 15000);
    },
    /* 顧問・コーチ用コードで入った練習試合を、自分の一覧に足す。足せたら true */
    async addForeign(owner, id) {
      if (!this.db || !this.cloud) return false;
      try {
        const snap = await this.db.collection("events").doc(id, owner).get();
        if (!snap.exists) return false;
        const d = Object.assign(Core.migrate(snap.data()), { id });
        this.owner.set(id, owner);
        if (snap.rev != null) this.rev.set(id, snap.rev);
        this.base.set(id, clone(d));
        events[id] = d;
        if (this.db.watch) this.db.watch(id, owner);
        render();
        return true;
      } catch (e) {
        return false;
      }
    },
    /* 画面を閉じる・別のアプリに切りかえるときは、待たずにすぐ送る */
    flushAll() {
      this.pending.forEach((st, id) => {
        clearTimeout(this.timers.get(id));
        if (!this.writing.has(id)) this.flush(id);
      });
    },
    watchForeign() {
      if (this.db && this.db.watch) this.owner.forEach((o, id) => this.db.watch(id, o));
    },
  };
  App.Store = Store;
  addEventListener("pagehide", () => Store.flushAll());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") Store.flushAll();
  });
  let saveState = "saved";
  function setSave(s) {
    saveState = s;
    const el = $("#save-state");
    if (el) el.outerHTML = saveHTML();
  }
  function saveHTML() {
    const m = {
      saved: ["", "保存済み"],
      saving: ["is-saving", "保存中…"],
      local: ["is-local", "この端末に保存"],
      error: ["is-error", "保存に失敗"],
    };
    const [c, l] = m[saveState] || m.saved;
    return `<span id="save-state" class="save-state ${c}">${l}</span>`;
  }
  const commit = (App.commit = () => {
    const e = ev();
    if (e) Store.save(e);
  });
  /* ログインせずに使っているとき:
     - 新しく作れるのは3試合まで(この端末で作った数を覚えておく。消しても数はもどらない)。その3試合は人数の制限なし
     - 見本と、前に使ったデータ(ログイン前のもの)は、人の追加が1つにつき3人まで(試せる程度) */
  const GUEST_ADDS = 3,
    GUEST_MAKE = 3,
    GUEST_MADE_KEY = "clear-guest-made";
  const isGuest = (App.isGuest = () => !!(window.Cloud && window.Cloud.guest));
  const guestMade = () => {
    try {
      return Math.max(0, parseInt(localStorage.getItem(GUEST_MADE_KEY), 10) || 0);
    } catch (x) {
      return GUEST_MAKE;
    }
  };
  /* いまは試してもらう段階なので、ログインしていなくても制限なし(GUEST_LIMITS を true にすると、3試合・3人の制限がもどる) */
  const GUEST_LIMITS = false;
  const guestMakeLeft = () => (GUEST_LIMITS ? Math.max(0, GUEST_MAKE - guestMade()) : Infinity);
  const guestLeft = (e) =>
    GUEST_LIMITS && isGuest() && !e.guestMade ? Math.max(0, GUEST_ADDS - (e.guestAdds || 0)) : Infinity;
  const guestNeedLogin = (what) => toast(`ログインしていないので、${what}。「ログイン・新規登録」からどうぞ`);
  const sortedEvents = () =>
    Object.values(events).sort(
      (a, b) => (b.date || "").localeCompare(a.date || "") || (b.updatedAt || 0) - (a.updatedAt || 0)
    );

  /* ============ 呼び名 ============ */
  const MODES = {
    practice: ["練習試合"],
    league: ["リーグ戦"],
    tournament: ["トーナメント"],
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
    return isDbl(e) ? "ペア" : "選手";
  }
  function countText(e, n) {
    return isDbl(e) ? `${n}組` : `${n}人`;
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
  Object.assign(App, { pname, pn, modeName, unitWord, countText, schoolColors });
  const levelBar = (lv) =>
    `<span class="lv"><span class="lv-bar">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= Math.round(lv) ? "on" : ""}"></i>`).join("")}</span>${lvTxt(lv)}</span>`;
  const levelPicker = (attrs, cur) =>
    `<span class="lvpick" role="group" aria-label="ランク">${[1, 2, 3, 4, 5].map((i) => `<button type="button" class="lv-b ${i === cur ? "cur" : ""}" ${attrs} data-lv="${i}" aria-pressed="${i === cur}">${i}</button>`).join("")}</span>`;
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

  /* ============ 描画の入口 ============ */
  const root = () => $("#app");
  const draftCache = {};
  const dropDraft = (name) => Object.keys(draftCache).forEach((k) => k.startsWith(name + ":") && delete draftCache[k]);
  function render() {
    const app = root();
    if (!ready) {
      app.innerHTML = `<div class="loading">読み込み中…</div>`;
      return;
    }
    const e = ui.view === "event" ? ev() : null;
    const keepY = scrollY;
    const ae = document.activeElement,
      focus = ae && ae.id;
    // 描き直すと入力欄のカーソルが先頭に戻ってしまう(「21」が「12」になる)ので、位置を覚えておいて戻す
    let selS = null,
      selE = null;
    try {
      if (ae && typeof ae.selectionStart === "number") {
        selS = ae.selectionStart;
        selE = ae.selectionEnd;
      }
    } catch (x) {}
    // 入力途中の「名前・学校」などは、ほかの操作(ランクを押す など)で描き直しても消さない。
    // 選手の追加・マイ選手の登録の欄を守る(登録したら名前は空にしてから描き直す)
    /* 入力の控えは、欄がいったん消えても(「名簿を貼り付け」を見てもどる など)覚えておく。試合ごとに分ける */
    const dk = (f) => f + ":" + (ui.view === "event" ? currentId : ui.view);
    document.querySelectorAll('form.add-form[data-form="add-player"],form.add-form[data-form="rs-add"],form.add-form[data-form="chat"],form[data-form="acct-set"]').forEach((f) => {
      draftCache[dk(f.dataset.form)] = [...f.elements]
        .filter((x) => x.name && /^(INPUT|TEXTAREA|SELECT)$/.test(x.tagName) && x.type !== "file")
        .map((x) => [x.name, x.value]);
    });
    // 不具合・要望の欄も、描き直しで消さない
    const rf = ui.report && document.querySelector('form[data-form="report"]');
    if (rf) {
      ui.report.body = rf.elements.body.value;
      if (rf.elements.contact) ui.report.contact = rf.elements.contact.value;
      const k = rf.querySelector("input[name=kind]:checked");
      if (k) ui.report.kind = k.value;
    }
    const drafts = Object.entries(draftCache)
      .filter(([k]) => k.endsWith(":" + (ui.view === "event" ? currentId : ui.view)))
      .map(([k, v]) => [k.split(":")[0], v]);
    app.innerHTML = pageHTML(e);
    drafts.forEach(([k, vals]) => {
      const f = document.querySelector(`form[data-form="${k}"]`);
      if (f)
        vals.forEach(([n, v]) => {
          const x = f.elements[n];
          if (v && x && !(x instanceof RadioNodeList)) x.value = v;
        });
    });
    if (focus) {
      const n = document.getElementById(focus);
      if (n && n.tagName !== "BUTTON") {
        n.focus({ preventScroll: true });
        if (selS != null) {
          try {
            n.setSelectionRange(selS, selE);
          } catch (x) {}
        }
      }
    }
    scrollTo(0, keepY);
    markMine();
    const cm = document.querySelector(".chat-msgs");
    if (cm) cm.scrollTop = cm.scrollHeight;
    syncHistory();
  }
  /* スマホの「戻る」(左から右へのスワイプ・戻るボタン)で前の画面にもどれるように、画面が変わるたびに履歴に残す。
     残さないと、QRコードやURLで開いた人が「戻る」を押すと、にこシステムから出てしまう */
  let histKey = null,
    popping = false;
  const navKey = () => (ui.view === "event" && currentId && events[currentId] ? "e:" + currentId : ui.view === "roster" ? "roster" : "home");
  function syncHistory() {
    if (!ready) return;
    const k = navKey();
    if (histKey === null) {
      histKey = k;
      try {
        history.replaceState(Object.assign({}, history.state || {}, { nico: k }), "");
      } catch (x) {}
      return;
    }
    if (k === histKey) return;
    histKey = k;
    if (popping) return;
    try {
      history.pushState({ nico: k }, "");
    } catch (x) {}
  }
  addEventListener("popstate", (evt) => {
    if (!ready) return;
    const k = (evt.state && evt.state.nico) || "home";
    Object.assign(ui, { confirm: null, confirmDel: null, copyText: null, createMode: null, acctOpen: false });
    if (k.startsWith("e:") && events[k.slice(2)]) {
      if (currentId !== k.slice(2)) {
        currentId = k.slice(2);
        ui.tab = "players";
        ui.sel = [];
      }
      ui.view = "event";
    } else if (k === "roster" && App.views.roster) ui.view = "roster";
    else ui.view = "home";
    popping = true;
    try {
      render();
    } finally {
      popping = false;
    }
    scrollTo(0, 0);
  });
  function pageHTML(e) {
    return `<nav class="nav">${navHTML(e)}</nav><main class="page ${e && e.mode === "practice" && ui.tab === "rounds" ? "wide" : ""}">${e ? eventHTML(e) : ui.view === "roster" && App.views.roster ? App.views.roster() : homeHTML()}</main>${acctSetHTML()}${reportHTML(e)}`;
  }
  /* 一部だけ描き直す(検索で打つたびに画面全部を作り直すと、スマホでキーボードが閉じたり、日本語入力が切れたりする)。
     [data-part] の付いた場所だけ入れかえる。入力欄そのものはさわらない */
  function renderPart() {
    const app = root();
    if (!ready) return render();
    const e = ui.view === "event" ? ev() : null;
    const tmp = document.createElement("div");
    tmp.innerHTML = pageHTML(e);
    const parts = [...app.querySelectorAll("[data-part]")];
    if (!parts.length) return render();
    parts.forEach((el) => {
      const nu = tmp.querySelector(`[data-part="${el.dataset.part}"]`);
      if (nu) el.innerHTML = nu.innerHTML;
    });
    markMine();
  }
  /* 自分のチームの選手(選手の一覧で「自分のチーム」にチェックした人)。顧問・コーチごとに別(共同開催でも、それぞれ自分の分だけ) */
  const myKey = () => (Store.db && Store.db.uid) || "local";
  App.myKey = myKey;
  /* マーキング: 学校ごとにチェック(e.ms = { 顧問・コーチの id: [学校名] })。チェックした学校の選手全員を薄く塗る */
  App.markedSchools = (e) => new Set(((e && e.ms) || {})[myKey()] || []);
  App.setMarkSchools = (e, schools, on) => {
    const k = myKey(),
      cur = new Set(((e.ms || {})[k]) || []);
    schools.forEach((s) => (on ? cur.add(s) : cur.delete(s)));
    e.ms = Object.assign({}, e.ms || {}, { [k]: [...cur] });
  };
  App.mineSet = (e) => {
    const ss = App.markedSchools(e);
    return new Set(ss.size ? ((e && e.players) || []).filter((p) => (p.school || "").trim() && ss.has(canonSchool(p.school))).map((p) => p.id) : []);
  };
  function markChk(e, s) {
    const on = App.markedSchools(e).has(canonSchool(s));
    return `<label class="mine-chk ${on ? "on" : ""}"><input type="checkbox" data-action="mark-school" data-s="${esc(canonSchool(s))}" ${on ? "checked" : ""} aria-label="${esc(s)} をマーキング"><span>マーキング</span></label>`;
  }
  App.markChk = markChk;
  /* 対戦・成績の画面で、自分のチームの選手の名前を薄く塗る */
  function markMine() {
    const e = ui.view === "event" ? ev() : null;
    const set = e && e.mode === "practice" ? App.mineSet(e) : new Set();
    const app = root();
    app.querySelectorAll(".plink[data-id], [data-pid]").forEach((n) => {
      const id = n.dataset.pid || n.dataset.id;
      n.classList.toggle("is-mine", set.has(id));
    });
    app.querySelectorAll(".member").forEach((m) => m.classList.toggle("is-mine", !!m.querySelector(".plink.is-mine")));
  }
  App.markMine = markMine;
  App.render = render;
  App.renderPart = renderPart;
  let ready = false;
  function navHTML(e) {
    const sel =
      Object.keys(events).length > 1 && e
        ? `<select class="select" id="ev-switch" data-change="switch-event" aria-label="作ったものを切り替える">${sortedEvents()
            .map((x) => `<option value="${x.id}" ${x.id === currentId ? "selected" : ""}>${esc(x.name)}</option>`)
            .join("")}</select>`
        : "";
    return `<button class="lockup" data-action="home" aria-label="はじめの画面へ">${LOGO(46)}</button>${App.trialBadge()}${sel}
    <div class="nav-right">${App.bellHTML ? App.bellHTML() : ""}${acctHTML()}${window.Cloud && (window.Cloud.guest || !window.Cloud.user) && saveState === "local" ? "" : saveHTML()}${window.Cloud && window.Cloud.configured ? `<button class="report-btn" data-action="report-open" aria-label="不具合・要望・アイデアを送る" title="不具合・要望・アイデアを送る">✉<span class="tt"> 不具合・要望・アイデア</span></button>` : ""}<button class="theme-btn" data-action="theme" aria-label="ライト/ダークの切り替え">${isDark() ? `☀<span class="tt"> ライトにする</span>` : `☾<span class="tt"> ダークにする</span>`}</button></div>`;
  }
  /* ログインしているか、上にいつも大きく出す。押すと メール・ログアウト(ログイン中)/ログイン画面(未ログイン) */
  /* 選手が試合コード(QRで開く番号)で入る入口。ログインしていてもいなくても、はじめの画面に出す */
  const joinCard = () =>
    window.Share
      ? `<button class="card rs-home rs-home-btn" data-action="join-code"><span class="rs-home-ico" aria-hidden="true">📱</span><span><b>試合コードで参加(選手の方)</b><span class="faint">8桁のコードかQRコードで、対戦表を見る・点数を入れる</span></span><span class="rs-home-go">›</span></button>`
      : "";
  function acctHTML() {
    const C = window.Cloud;
    if (!C) return "";
    if (C.guest || !C.user)
      return `<button class="acct acct-off" data-action="go-login" title="ログインすると、PCとスマホで同じデータを使えます"><span class="acct-ic" aria-hidden="true">!</span><span><b>ログインしていません</b><small>この端末だけに保存</small></span></button>`;
    const em = C.user.email || "",
      nn = C.nickname ? C.nickname() : "",
      tm = C.team ? C.team() : "";
    return `<span class="acct-wrap"><button class="acct acct-on" data-action="acct-menu" aria-expanded="${!!ui.acctOpen}"><span class="acct-ic" aria-hidden="true">✓</span><span><b>ログイン中${nn ? `<span class="acct-nick">${esc(nn)}</span>` : ""}</b><small>${esc(em)}</small></span></button>${
      ui.acctOpen
        ? `<span class="acct-pop"><span class="faint">ログイン中のアカウント</span><b>${esc(nn || "ニックネームなし")}${tm ? `<small class="acct-team">${esc(tm)}</small>` : ""}</b><span class="faint">${esc(em)}</span><button class="btn btn-ghost btn-sm" data-action="acct-settings">アカウントの設定(ニックネーム・チーム名)</button><span class="faint">データはアカウントに保存され、PCとスマホで同じものが見られます。</span>${billingHTML(C)}<button class="btn btn-secondary btn-sm" data-action="logout">ログアウト</button></span>`
        : ""
    }</span>`;
  }
  /* 有料会員(Stripe)。申し込み・解約はStripeの画面でする。会員の状態はStripeの知らせ(Webhook)だけが書き換える */
  function billingHTML(C) {
    if (!C.billingOn || !C.billingOn()) return "";
    const p = C.profile || {},
      st = String(p.subscription_status || ""),
      end = p.current_period_end ? new Date(p.current_period_end).toLocaleDateString("ja-JP") : "";
    if (p.is_subscribed)
      return `<span class="acct-bill"><b>有料会員です</b><span class="faint">${st.includes(":canceling") ? `解約済み(${esc(end)}まで使えます)` : end ? `次の更新日: ${esc(end)}` : ""}</span><button class="btn btn-ghost btn-sm" data-action="bill-portal" ${ui.billBusy ? "disabled" : ""}>お支払い・解約の管理</button></span>`;
    return `<span class="acct-bill"><span class="faint">${st && st !== "canceled" ? "お支払いが確認できていません" : "無料で使っています"}</span><button class="btn btn-primary btn-sm" data-action="bill-start" ${ui.billBusy ? "disabled" : ""}>有料会員になる(月500円)</button>${p.stripe_customer_id ? `<button class="btn btn-ghost btn-sm" data-action="bill-portal" ${ui.billBusy ? "disabled" : ""}>お支払いの履歴・カードの変更</button>` : ""}</span>`;
  }
  /* 不具合・要望を送る(supabase/report.sql)。どの画面から送ったかは自動で付ける */
  function reportWhere(e) {
    if (!e) return ui.view === "roster" ? "部員名簿" : "はじめの画面";
    const m = { practice: "練習試合", league: "リーグ戦", tournament: "トーナメント" }[e.mode] || e.mode || "";
    const t = tabsFor(e).find((x) => x[0] === ui.tab);
    return `${m}「${String(e.name || "").slice(0, 40)}」${t ? ` / ${t[1]}` : ""}`;
  }
  function reportHTML(e) {
    const C = window.Cloud;
    if (!ui.report || !C || !C.configured) return "";
    const r = ui.report;
    const kinds = [
      ["bug", "不具合(動かない・おかしい)"],
      ["idea", "要望(こうしてほしい)"],
      ["other", "その他"],
    ];
    return `<div class="modal-bg" data-action="report-bg"><form class="modal stack report-form" data-form="report"><div class="card-head" style="margin:0"><div><h2>不具合・要望・アイデアを送る</h2></div><button type="button" class="btn btn-ghost btn-sm" data-action="report-close">閉じる</button></div>
    <div class="report-intro"><p>にこシステムは、いま個人で開発中のアプリです。</p><p>「ここが動かない」「こうなったら使いやすい」「こんな機能がほしい」など、気づいたことがあれば、どんな小さなことでもどんどん送ってください。いただいた声は、なるべく反映します。</p><p>よりよいアプリにするために、ぜひ開発にご協力ください。</p></div>
    <div class="row report-kinds" role="radiogroup" aria-label="種類">${kinds
      .map(([v, t]) => `<label class="report-kind"><input type="radio" name="kind" value="${v}" ${r.kind === v ? "checked" : ""}> ${t}</label>`)
      .join("")}</div>
    <label class="field"><span>内容(2000文字まで)</span><textarea class="input" name="body" id="report-body" rows="6" maxlength="2000" required placeholder="例: 2回転目を作ると、同じ人が2回入ってしまう。&#10;どの操作をしたら、どうなったかを書いてもらえると助かります。">${esc(r.body || "")}</textarea></label>
    ${C.user ? "" : `<label class="field"><span>返事の連絡先(なくてもOK・メールなど)</span><input class="input" name="contact" maxlength="100" autocomplete="email" value="${esc(r.contact || "")}"></label>`}
    <p class="faint" style="margin:0;font-size:.85rem">送った画面: ${esc(r.where || reportWhere(e))}(自動で付きます)。名前などの個人情報は、なるべく書かないでください。</p>
    <div class="row"><button class="btn btn-primary" type="submit" ${r.sending ? "disabled" : ""}>${r.sending ? "送っています…" : "送る"}</button></div></form></div>`;
  }
  async function billGo(fn) {
    const C = window.Cloud;
    if (!C || ui.billBusy) return;
    ui.billBusy = true;
    render();
    try {
      await C[fn]();
    } catch (e) {
      ui.billBusy = false;
      render();
      const m = String((e && e.message) || "");
      toast(m === "already" ? "もう有料会員です" : m === "not configured" ? "お支払いの準備中です" : "お支払いの画面を開けませんでした");
    }
  }
  /* アカウントの設定: ニックネーム(必須)・チーム・学校名(なくてもOK)。いっしょに練習試合を開くほかの顧問・コーチに見える */
  function acctSetHTML() {
    const C = window.Cloud;
    if (!ui.acctSet || !C || !C.user) return "";
    return `<div class="modal-bg" data-action="acct-set-bg"><form class="modal stack acct-set" data-form="acct-set"><div class="card-head" style="margin:0"><div><h2>アカウントの設定</h2></div><button type="button" class="btn btn-ghost btn-sm" data-action="acct-set-close">閉じる</button></div>
    <label class="field"><span>ニックネーム(必須・20文字まで)</span><input class="input" name="nick" id="set-nick" maxlength="20" required autocomplete="nickname" placeholder="例: 山田" value="${esc(C.nickname())}"></label>
    <label class="field"><span>チーム・学校名(なくてもOK・30文字まで)</span><input class="input" name="team" id="set-team" maxlength="30" autocomplete="organization" placeholder="例: 西高校 バドミントン部" value="${esc(C.team())}"></label>
    <p class="faint" style="margin:0;font-size:.85rem">いっしょに練習試合を開く(共同開催)ほかの顧問・コーチに、「参加している顧問・コーチ」と「顧問・コーチどうしの連絡」で見えます。選手には見えません。</p>
    <p class="faint" style="margin:0;font-size:.85rem">メールアドレス: ${esc(C.user.email || "")}</p>
    <button class="btn btn-primary" type="submit">保存する</button>
    <details class="acct-danger"${ui.delOpen ? " open" : ""}><summary data-action="acct-del-toggle">アカウントを削除する</summary>
    <div class="stack" style="gap:.5rem;margin-top:.5rem"><p style="margin:0">アカウントと、アカウントに保存したデータ(作った試合・マイ選手・選手用コード・顧問・コーチどうしのつながり)が、すべて消えます。<b>元には戻せません。</b></p>
    ${C.profile && C.profile.stripe_customer_id ? `<p style="margin:0">有料会員の場合は、その場で解約されます(このあとの請求は止まります。残りの日数分の返金はありません)。</p>` : ""}
    <p class="faint" style="margin:0;font-size:.85rem">残しておきたい結果は、先に各試合の「Excelにコピー」で取っておいてください。</p>
    <label class="field"><span>消してよければ「削除」と入れてください</span><input class="input" id="del-word" autocomplete="off" placeholder="削除"></label>
    <button type="button" class="btn btn-danger" data-action="acct-delete" ${ui.delBusy ? "disabled" : ""}>${ui.delBusy ? "削除しています…" : "アカウントを削除する"}</button></div></details></form></div>`;
  }
  function isDark() {
    const t = document.documentElement.dataset.theme;
    return t ? t === "dark" : matchMedia("(prefers-color-scheme:dark)").matches;
  }
  function setTheme(t) {
    document.documentElement.dataset.theme = t;
    try {
      localStorage.setItem(THEME_KEY, t);
    } catch (e) {}
  }

  /* ============ はじめの画面 ============ */
  function homeHTML() {
    const list = sortedEvents();
    if (ui.createMode) return createHTML(ui.createMode);
    const makeGrid = `<div class="make-grid">${Object.entries(MODES)
      .map(([k, [n]]) => `<button class="make-card" data-action="pick-mode" data-mode="${k}"><b>${n}</b></button>`)
      .join("")}</div>`;
    if (isGuest()) {
      const left = guestMakeLeft(),
        mine = list.filter((x) => x.guestMade || x.guestSample),
        old = list.filter((x) => !x.guestMade && !x.guestSample);
      return `<div class="home-head"><h2 class="home-title">何を作りますか？</h2></div>
    <section class="guest-bar"><div><b>ログインせずに使っています</b><span>${
      !GUEST_LIMITS
        ? "データはこの端末だけに保存されます。ログインすると、PCとスマホで同じデータを使えて、マイ選手・選手用コードも使えます。"
        : left
          ? `ログインしなくても、あと${left}試合作れます(この端末だけに保存)。`
          : `ログインせずに作れる${GUEST_MAKE}試合を使い切りました。続けて作るには、ログイン(新規登録)してください。`
    }</span></div><button class="btn btn-primary" data-action="go-login">ログイン・新規登録</button></section>
    ${left ? makeGrid : ""}
    <p class="faint" style="margin:0">見てみたいとき: <button class="link-btn" data-action="sample" data-type="practice64">見本の練習試合(64人・名簿だけ)</button> <button class="link-btn" data-action="sample" data-type="demo">見本(64人・結果入り。成績の見え方を見る)</button>${GUEST_LIMITS ? `(見本は人の追加${GUEST_ADDS}人まで)` : ""}</p>
    ${App.rosterHomeCard ? App.rosterHomeCard() : ""}${joinCard()}${App.coachHomeHTML ? App.coachHomeHTML() : ""}
    ${mine.length ? `<section class="stack"><h3>続きから</h3><div class="event-grid">${mine.map(eventCardHTML).join("")}</div></section>` : ""}
    ${
      old.length
        ? `<section class="card stack"><h3 style="margin:0">前に使ったことがある人</h3><p class="faint" style="margin:0">この端末に前のデータがあります。このまま開けます${GUEST_LIMITS ? `(人の追加は${GUEST_ADDS}人まで)` : ""}。</p><div class="event-grid">${old.map(eventCardHTML).join("")}</div>
      <p class="faint" style="margin:0"><b>引き継ぎ方:</b>前に使った端末で ①「ログイン・新規登録」でアカウントを作る ②ログインする ③ホームの下の「アカウントに取り込む」を押す。これで、ほかの端末からも見られて、制限なく使えます。元のデータは消えません。</p></section>`
        : ""
    }
    ${accountHTML()}${legalFooter()}`;
    }
    const old = list.filter(isLegacy),
      cur = old.length ? list.filter((x) => !isLegacy(x)) : list;
    return `<div class="home-head"><h2 class="home-title">何を作りますか？</h2></div>
    ${makeGrid}
    <p class="faint" style="margin:0">見てみたいとき: <button class="link-btn" data-action="sample" data-type="practice64">見本の練習試合(64人・名簿だけ)</button> <button class="link-btn" data-action="sample" data-type="demo">見本(64人・結果入り。成績の見え方を見る)</button></p>
    ${App.rosterHomeCard ? App.rosterHomeCard() : ""}${joinCard()}${App.coachHomeHTML ? App.coachHomeHTML() : ""}
    ${cur.length ? `<section class="stack"><h3>続きから</h3><div class="event-grid">${cur.map(eventCardHTML).join("")}</div></section>` : ""}
    ${old.length ? legacyHTML(old) : ""}
    ${accountHTML()}${legalFooter()}`;
  }
  /* 有料化前のデータ: App.LAUNCH より前に作って、それから使っていない自分の試合。折りたたんでおき、開けば見られる。「取り込む」で上の一覧に戻す */
  function launchTs() {
    const t = App.LAUNCH ? Date.parse(App.LAUNCH + "T00:00:00+09:00") : NaN;
    return isNaN(t) ? 0 : t;
  }
  function isLegacy(x) {
    const t = launchTs();
    if (!t || !x || x.legacyIn || x.guestSample || Store.foreign(x.id)) return false;
    return (x.date || "") < App.LAUNCH && (x.updatedAt || 0) < t;
  }
  function legacyHTML(old) {
    return `<details class="card legacy"${ui.legacyOpen ? " open" : ""}><summary data-action="legacy-toggle"><b>有料化前のデータ</b><span class="faint">(${old.length}件)</span></summary>
    <div class="stack" style="margin-top:.75rem"><p class="faint" style="margin:0">有料化の前に作った試合を、ここにまとめています。消えてはいません。押せば今までどおり開けます。続けて使うものは「上の一覧に戻す」を押してください。</p>
    <div class="row"><button class="btn btn-ghost btn-sm" data-action="legacy-in-all">全部を上の一覧に戻す</button></div>
    <div class="event-grid">${old.map((x) => `<div class="legacy-item">${eventCardHTML(x)}<button class="btn btn-ghost btn-sm" data-action="legacy-in" data-id="${esc(x.id)}">上の一覧に戻す</button></div>`).join("")}</div></div></details>`;
  }
  /* 規約などへのリンク(はじめの画面のいちばん下) */
  function legalFooter() {
    const u = "https://huangwox-prog.github.io/study-apps/loveall/";
    return `<p class="legal-foot"><a href="${u}terms.html" target="_blank" rel="noopener">利用規約</a><a href="${u}privacy.html" target="_blank" rel="noopener">プライバシーポリシー</a><a href="${u}tokushoho.html" target="_blank" rel="noopener">特定商取引法に基づく表記</a>${window.Cloud && window.Cloud.configured ? `<button class="link-btn" data-action="report-open">不具合・要望・アイデアを送る</button>` : ""}</p>`;
  }
  /* ログインしているときだけ:アカウントとログアウト、ログイン前のデータの取り込み */
  function accountHTML() {
    if (window.Cloud && window.Cloud.guest) return ""; // 案内は、はじめの画面の上(guest-bar)に出している
    if (!Store.cloud || !window.Cloud || !window.Cloud.user) return "";
    const loc = Store.localOnly();
    const imp = loc.length
      ? `<div class="card stack"><b>この端末に、ログイン前のデータが ${loc.length} 件あります</b><span class="faint">${loc
          .slice(0, 5)
          .map((x) => esc(x.name || "(名前なし)"))
          .join(
            "、"
          )}${loc.length > 5 ? " ほか" : ""}</span><div class="row"><button class="btn btn-primary btn-sm" data-action="import-local">アカウントに取り込む</button></div><span class="faint">取り込むと、ほかの端末(スマホなど)からも見られます。この端末の元のデータは消えません。</span></div>`
      : "";
    return `<section class="stack">${imp}<div class="account-box faint"><span>ログイン中:${esc(window.Cloud.user.email || "")}</span><button class="link-btn" data-action="logout">ログアウト</button></div></section>`;
  }
  /* ほかの顧問・コーチが主催の練習試合(顧問・コーチとして入っている)の印 */
  const hostTag = (x) => {
    if (!Store.foreign(x.id)) {
      const n = App.cohostCount ? App.cohostCount(x.id) : 0;
      return n ? `<span class="chip chip-cohost">共同開催・顧問・コーチ ${n}人が参加</span>` : "";
    }
    const n = App.ownerName ? App.ownerName(x.id) : "";
    return `<span class="chip chip-cohost">共同開催・主催 ${esc(n || "ほかの顧問・コーチ")}</span>`;
  };
  function eventCardHTML(x) {
    const fo = Store.foreign(x.id);
    if (ui.confirmDel === x.id)
      return fo
        ? `<div class="card event-card is-confirm"><b>「${esc(x.name)}」から抜けますか？</b><span class="faint">主催の顧問・コーチの試合は消えません。もう一度入るには、顧問・コーチ用コードが要ります。</span><div class="row"><button class="btn btn-del btn-sm" data-action="del-home-yes" data-id="${x.id}">抜ける</button><button class="btn btn-ghost btn-sm" data-action="del-home-no">やめる</button></div></div>`
        : `<div class="card event-card is-confirm"><b>「${esc(x.name)}」を削除しますか？</b><span class="faint">元に戻せません。</span><div class="row"><button class="btn btn-del btn-sm" data-action="del-home-yes" data-id="${x.id}">削除する</button><button class="btn btn-ghost btn-sm" data-action="del-home-no">やめる</button></div></div>`;
    const t = Core.totals(x);
    return `<div class="card event-card${fo ? " is-cohost" : ""}"><button class="event-open" data-action="open-event" data-id="${x.id}"><span class="chip chip-live">${modeName(x)}${x.type === "doubles" ? "・ダブルス" : ""}</span>${hostTag(x)}<b class="event-name">${esc(x.name)}</b><span class="faint">${esc(x.date || "")} · ${x.players.length}人 · 試合 ${t.finished}/${t.total}</span></button><button class="event-del" data-action="del-home" data-id="${x.id}">${fo ? "抜ける" : `${TRASH} 削除`}</button></div>`;
  }
  function createHTML(mode) {
    const dbl = mode !== "practice";
    return `<button class="back-btn" data-action="cancel-create"><span>‹</span>戻る</button>
    <form class="card stack" data-form="create"><h2>${MODES[mode][0]}を作る</h2>
      <label class="field"><span>名前</span><input class="input" name="name" maxlength="60" placeholder="例:春の部内戦" required></label>
      ${
        dbl
          ? `<div class="field"><span>種目</span><div class="choice-grid two">
        <label class="choice"><input type="radio" name="type" value="singles" checked><b>シングルス</b><span class="faint">1人ずつ</span></label>
        <label class="choice"><input type="radio" name="type" value="doubles"><b>ダブルス</b><span class="faint">2人を選んでペアにする</span></label></div></div>`
          : `<p class="faint" style="margin:0">練習試合は、回転ごとにシングルスかダブルスを選べます。</p>`
      }
      <div class="row"><button class="btn btn-aurora" type="submit">作る</button></div></form>`;
  }

  /* ============ 作ったものの画面 ============ */
  function tabsFor(e) {
    if (e.mode === "practice")
      return [
        ["players", "選手"],
        ["rounds", "対戦(回転ごと)"],
        ["pstats", "成績"],
      ];
    if (e.mode === "tournament")
      return [
        ["players", isDbl(e) ? "ペア" : "選手"],
        ["bracket", "トーナメント"],
      ];
    return [
      ["players", isDbl(e) ? "ペア" : "選手"],
      ["leagues", "リーグ分け"],
      ["matches", "試合と結果"],
      ["overview", "順位一覧"],
    ];
  }
  function eventHTML(e) {
    const tabs = tabsFor(e);
    if (!tabs.some((t) => t[0] === ui.tab)) ui.tab = tabs[0][0];
    const body = (App.views[ui.tab] || (() => ""))(e);
    return `${heroHTML(e)}<div class="tabs" role="tablist">${tabs.map(([k, n], i) => `<button class="tab ${ui.tab === k ? "is-active" : ""}" role="tab" data-action="tab" data-tab="${k}">${i + 1} ${n}</button>`).join("")}</div>
    ${ui.exportOpen ? exportHTML(e) : ""}${ui.copyText ? copyBoxHTML() : ""}${body}${App.rosterPickHTML ? App.rosterPickHTML(e) : ""}${App.shareHTML ? App.shareHTML(e) : ""}${App.chatModalHTML ? App.chatModalHTML(e) : ""}`;
  }
  function heroHTML(e) {
    const t = Core.totals(e);
    const n = isDbl(e) ? e.pairs.length : e.players.length;
    const stats =
      e.mode === "practice"
        ? [
            [e.players.length, "選手"],
            [new Set(e.players.map((p) => (p.school || "").trim()).filter(Boolean)).size, "学校・チーム"],
            [e.practice.rounds.length, (() => { const n = new Set(e.practice.rounds.map((r) => r.day)).size; return n > 1 ? `回転(${n}日の合計)` : "回転"; })()],
            [`${t.finished}/${t.total}`, "試合 終了/全体"],
          ]
        : [
            [n, unitWord(e)],
            [new Set(e.players.map((p) => (p.school || "").trim()).filter(Boolean)).size, "学校・チーム"],
            [
              e.mode === "league" ? e.leagues.length : e.bracket ? Core.bracketMatches(Core.bracketState(e)).length : 0,
              e.mode === "league" ? "リーグ" : "試合",
            ],
            [`${t.finished}/${t.total}`, "試合 終了/全体"],
          ];
    const fmt = `${e.points}点・${e.games === 3 ? "3ゲーム(2ゲーム先取)" : "1ゲーム"}`;
    return `<section class="hero"><span class="kicker">${modeName(e)}${isDbl(e) ? "・ダブルス" : e.mode === "practice" ? "" : "・シングルス"}</span>
    <textarea class="hero-name" id="ev-name" rows="1" data-change="ev-name" aria-label="名前">${esc(e.name)}</textarea>
    <div class="hero-sub"><label>日付 <input class="input" type="date" value="${esc(e.date)}" data-change="ev-date"></label><span>${fmt}</span><button class="btn btn-ghost btn-sm" data-action="toggle-settings">設定を変える</button></div>
    <div class="hero-stats">${stats.map(([v, l]) => `<div><span class="stat-value num">${v}</span><span class="stat-label">${l}</span></div>`).join("")}</div>
    ${hostTag(e)}${App.membersHTML ? App.membersHTML(e) : ""}
    <div class="hero-actions"><button class="btn btn-excel btn-sm" data-action="toggle-export">Excelに貼り付け</button>${App.shareBtn ? App.shareBtn(e) : ""}</div>
    ${ui.showSettings ? settingsHTML(e) : ""}</section>`;
  }
  function settingsHTML(e) {
    return `<div class="hero-settings">
    <label>ゲーム <select class="select" data-change="ev-games"><option value="1" ${e.games === 1 ? "selected" : ""}>1ゲーム</option><option value="3" ${e.games === 3 ? "selected" : ""}>3ゲーム(2ゲーム先取)</option></select></label>
    <label>点数 <select class="select" data-change="ev-points">${[21, 15, 11].map((p) => `<option ${e.points === p ? "selected" : ""}>${p}</option>`).join("")}</select></label>
    ${
      Store.foreign(e.id)
        ? ui.confirm === "del-event"
          ? `<span class="confirm" style="background:var(--error-soft);color:var(--ink-text)"><b>この練習試合から抜けます(主催の顧問・コーチの試合は消えません)。</b><button class="btn btn-del btn-sm" data-action="del-event">抜ける</button><button class="btn btn-ghost btn-sm" data-action="cancel">やめる</button></span>`
          : `<button class="btn btn-ghost btn-sm btn-danger" data-action="ask-del-event">この練習試合から抜ける</button>`
        : ui.confirm === "del-event"
          ? `<span class="confirm" style="background:var(--error-soft);color:var(--ink-text)"><b>削除します。元に戻せません。</b><button class="btn btn-del btn-sm" data-action="del-event">削除する</button><button class="btn btn-ghost btn-sm" data-action="cancel">やめる</button></span>`
          : `<button class="btn btn-ghost btn-sm btn-danger" data-action="ask-del-event">${TRASH} このデータを削除</button>`
    }</div>`;
  }

  /* ============ 選手の詳細(学年・県・ブロック) ============ */
  const PREFS =
    "北海道 青森県 岩手県 宮城県 秋田県 山形県 福島県 茨城県 栃木県 群馬県 埼玉県 千葉県 東京都 神奈川県 新潟県 富山県 石川県 福井県 山梨県 長野県 岐阜県 静岡県 愛知県 三重県 滋賀県 京都府 大阪府 兵庫県 奈良県 和歌山県 鳥取県 島根県 岡山県 広島県 山口県 徳島県 香川県 愛媛県 高知県 福岡県 佐賀県 長崎県 熊本県 大分県 宮崎県 鹿児島県 沖縄県".split(
      " "
    );
  const BLOCKS = ["北海道", "東北", "関東", "北信越", "東海", "近畿", "中国", "四国", "九州"];
  const detailLists = () =>
    `<datalist id="prefs">${PREFS.map((s) => `<option value="${s}">`).join("")}</datalist><datalist id="blocks">${BLOCKS.map((s) => `<option value="${s}">`).join("")}</datalist>`;
  const gradeOptions = (v) =>
    `<option value="0">—</option>${[1, 2, 3, 4, 5, 6].map((g) => `<option value="${g}" ${Number(v) === g ? "selected" : ""}>${g}年</option>`).join("")}`;
  const detailText = (p) => [p.grade ? `${p.grade}年` : "", p.pref || "", p.block || ""].filter(Boolean).join("・");
  function detailFields(p, attr) {
    const f = (name, label, list, ph) =>
      `<label class="field"><span>${label}</span><input class="input" ${attr(name)} list="${list}" maxlength="12" autocomplete="off" placeholder="${ph}" value="${esc(p[name] || "")}"></label>`;
    return `<label class="field"><span>学年</span><select class="select" ${attr("grade")}>${gradeOptions(p.grade)}</select></label>${f("pref", "県", "prefs", "例: 山形県")}${f("block", "ブロック", "blocks", "例: 東北")}`;
  }

  /* 県・ブロックは、同じ高校なら同じ。1人に入れたら、同じ学校の全員に自動で入れる */
  const sameSchool = (e, p) =>
    (p.school || "").trim()
      ? e.players.filter((q) => q.id !== p.id && (q.school || "").trim() === p.school.trim())
      : [];
  function shareSchool(e, p, key) {
    const list = sameSchool(e, p);
    list.forEach((q) => (q[key] = p[key] || ""));
    return list;
  }

  /* ============ 選手・ペア ============ */
  const pairCapable = (e) => isDbl(e) || e.mode === "practice";
  const canonSchool = (s) => String(s || "").trim();
  App.canonSchool = canonSchool;
  function playersHTML(e) {
    const dbl = isDbl(e),
      SC = schoolColors(e); // ペア・シングルスの操作は、ダブルスのリーグ戦・トーナメントの登録だけ。練習試合は、回転ごとの名簿(対戦タブ)で決める
    const cnt = Core.pCum(e),
      last = cnt.length ? cnt[cnt.length - 1] : {};
    const list = keepOrder(
      `players:${e.id}:${ui.plSort}`,
      e.players,
      ui.plSort === "school"
        ? (a, b) => a.school.localeCompare(b.school, "ja") || b.level - a.level
        : (a, b) => b.level - a.level || a.school.localeCompare(b.school, "ja")
    );
    const dupNames = {};
    e.players.forEach((p) => {
      const k = `${p.name}|${p.school}`;
      dupNames[k] = (dupNames[k] || 0) + 1;
    });
    // 学校別(初期)のときは、学校ごとの見出しを入れる
    const mine = App.mineSet(e);
    const cols = (dbl ? 1 : 0) + 3 + (dbl ? 1 : 0) + (e.mode === "practice" ? 1 : 0) + 1,
      schoolN = {};
    e.players.forEach((p) => {
      const k = (p.school || "").trim();
      schoolN[k] = (schoolN[k] || 0) + 1;
    });
    let lastSk = null;
    const rows = list
      .map((p) => {
        const sk0 = (p.school || "").trim();
        const shead =
          ui.plSort === "school" && sk0 !== lastSk
            ? ((lastSk = sk0),
              `<tr class="school-head ${SC.cls(p.school)}"><td colspan="${cols}"><b>${esc(sk0 || "学校なし")}</b> <span class="faint">${schoolN[sk0]}人</span>${e.mode === "practice" && sk0 ? markChk(e, sk0) : ""}</td></tr>`)
            : "";
        const partner = Core.partnerOf(e, p.id);
        return `${shead}<tr class="${mine.has(p.id) ? "is-mine-row" : ""}">${dbl ? `<td><input type="checkbox" class="chk" data-action="sel" data-id="${p.id}" ${ui.sel.includes(p.id) ? "checked" : ""} aria-label="${esc(p.name)} を選ぶ"></td>` : ""}
      <td class="c-name ${SC.cls(p.school)}"><input class="cell-input" value="${esc(p.name)}" data-change="p-name" data-id="${p.id}" aria-label="名前">${dupNames[`${p.name}|${p.school}`] > 1 ? `<span class="chip chip-warn">重複</span>` : ""}</td>
      <td><input class="cell-input" list="schools" value="${esc(p.school)}" data-change="p-school" data-id="${p.id}" aria-label="学校・チーム">${ui.detailMode ? `<button type="button" class="detail-btn ${ui.detailId === p.id ? "on" : ""}" data-action="p-detail" data-id="${p.id}" aria-expanded="${ui.detailId === p.id}">詳細<span data-detail="${p.id}">${detailText(p) ? ` ${esc(detailText(p))}` : ""}</span></button>` : ""}</td>
      <td>${levelPicker(`data-action="set-level" data-id="${p.id}"`, p.level)}</td>
      ${dbl ? `<td>${partner ? `<span class="pairtag">${esc(pn(e, partner))}</span>` : e.mode === "practice" ? (p.single ? `<button type="button" class="chip chip-live" data-action="single-toggle" data-id="${p.id}" title="シングルスで出るのをやめる">シングルスで出る ×</button>` : `<button type="button" class="btn btn-secondary btn-sm" data-action="single-toggle" data-id="${p.id}">シングルスで出る</button>`) : `<span class="faint">—</span>`}</td>` : ""}
      ${e.mode === "practice" ? `<td><button class="link-btn" data-action="pplayer" data-id="${p.id}">${last[p.id] || 0}試合 ›</button></td>` : ""}
      <td><button class="icon-btn" data-action="del-player" data-id="${p.id}" aria-label="${esc(p.name)} を削除">${TRASH}</button></td></tr>${ui.detailMode && ui.detailId === p.id ? `<tr class="detail-row"><td colspan="${cols}"><div class="detail-grid">${detailFields(p, (n) => `id="pd-${n}" data-change="p-extra" data-field="${n}" data-id="${p.id}"`)}</div></td></tr>` : ""}`;
      })
      .join("");
    const selNames = ui.sel.map((id) => esc(pn(e, id)));
    return `<section class="card"><div class="card-head"><div><h2>${isDbl(e) ? "ペアを作る" : "選手を入れる"}</h2><p class="faint">ランクは 1〜5(5 がいちばん強い)。${dbl ? "ペアは、一覧から2人を選んで作ります。" : ""}</p></div>
      <div class="row"><button type="button" class="onoff ${ui.detailMode ? "is-on" : ""}" data-action="detail-mode" role="switch" aria-checked="${!!ui.detailMode}" aria-label="詳細設定">詳細設定<span class="onoff-track"><i></i></span><b>${ui.detailMode ? "オン" : "オフ"}</b></button><div class="seg" role="group"><button class="${ui.addMode === "one" ? "on" : ""}" data-action="add-mode" data-k="one">1人ずつ</button><button class="${ui.addMode === "paste" ? "on" : ""}" data-action="add-mode" data-k="paste">名簿を貼り付け</button></div>${App.rosterPickBtn ? App.rosterPickBtn(e) : ""}</div></div>
    ${GUEST_LIMITS && isGuest() && !e.guestMade ? `<p class="note ${guestLeft(e) ? "" : "warn"}" style="margin:0 0 8px">ログインしていないので、追加できるのはあと${guestLeft(e)}人です(1つにつき${GUEST_ADDS}人まで)。<button class="link-btn" data-action="go-login">ログイン・新規登録</button></p>` : ""}
    ${
      ui.addMode === "one"
        ? `<form class="add-form" data-form="add-player"><label class="field"><span>名前</span><input class="input" name="name" id="new-name" maxlength="30" autocomplete="off" required></label>
      <label class="field"><span>学校・チーム</span><input class="input" name="school" list="schools" maxlength="30" autocomplete="off"></label>
      <div class="field"><span>ランク</span>${levelPicker(`data-action="new-level"`, ui.newLevel)}</div><button class="btn btn-primary" type="submit">追加</button>
      ${ui.detailMode ? `<div class="add-more"><div class="detail-grid">${detailFields({}, (n) => `name="${n}" id="new-${n}"`)}</div></div>` : ""}</form>`
        : pasteHTML(e)
    }
    ${detailLists()}<datalist id="schools">${SC.list.map((s) => `<option value="${esc(s)}">`).join("")}</datalist></section>
  <section class="card"><div class="card-head"><div><h2>登録 ${e.players.length}人</h2></div>
      <div class="seg"><button class="${ui.plSort === "level" ? "on" : ""}" data-action="plsort" data-k="level">ランク順</button><button class="${ui.plSort === "school" ? "on" : ""}" data-action="plsort" data-k="school">学校順</button></div></div>
    ${
      dbl && e.players.length > 1
        ? (() => {
            const unp = Core.unpairedPlayers(e).length;
            if (e.pairs.length && !unp) return "";
            return `<div class="confirm" style="background:var(--accent-soft);margin-bottom:12px;flex-direction:column;align-items:flex-start"><b style="color:var(--accent)">ペアの作り方${unp && e.pairs.length ? `(まだペアになっていない人が ${unp}人います)` : ""}</b><span>① 下の一覧で、組ませたい2人の左の □ にチェックを入れる。<br>② 画面の下に出る「この2人をペアにする」を押す。</span>${e.mode === "practice" ? `<span>③ ダブルスに出ない人は、その人の行の右の「シングルスで出る」を押す(何人かまとめるときは、チェックを入れて下のボタン)。</span>` : ""}${e.mode === "practice" ? `<button class="btn btn-secondary btn-sm" data-action="auto-pairs">同じ学校で自動作成</button>` : ""}</div>`;
          })()
        : ""
    }
    ${e.players.length ? `<div class="table-wrap"><table class="ptable plist"><thead><tr>${dbl ? "<th>ペアに<br>する</th>" : ""}<th>名前</th><th>学校・チーム</th><th class="rk">ランク</th>${dbl ? (e.mode === "practice" ? "<th>ペア / シングルス</th>" : "<th>ペア</th>") : ""}${e.mode === "practice" ? "<th>試合</th>" : ""}<th></th></tr></thead><tbody>${rows}</tbody></table></div>` : `<p class="muted" style="margin:0">まだ選手がいません。上の欄から入れてください。</p>`}
    ${
      e.mode === "practice" && SC.list.length
        ? `<div class="mark-box"><b>マーキング</b><span class="faint">自分の学校・チームにチェックすると、その選手全員が「対戦」「成績」で薄く塗られます(自分の画面だけ)。</span><div class="school-legend">${SC.list.map((s) => `<span class="mark-sch"><span class="chip ${SC.cls(s)}">${esc(s)} ${e.players.filter((p) => canonSchool(p.school) === s).length}人</span>${markChk(e, s)}</span>`).join("")}</div></div>`
        : SC.list.length > 1
          ? `<div class="school-legend" style="margin-top:14px">${SC.list.map((s) => `<span class="chip ${SC.cls(s)}">${esc(s)} ${e.players.filter((p) => canonSchool(p.school) === s).length}人</span>`).join("")}</div>`
          : ""
    }</section>
  ${dbl ? pairsCardHTML(e) : ""}${dbl && ui.sel.length ? pairBarHTML(e, selNames) : ""}`;
  }
  function pairBarHTML(e, names) {
    if (ui.confirm && ui.confirm.startsWith("cross:")) {
      const [a, b] = ui.sel,
        A = playerMap(e)[a],
        B = playerMap(e)[b];
      return `<div class="pairbar"><span><b>学校がちがうペアです。</b> ${esc(pn(e, a))}(${esc(A.school || "学校なし")}) と ${esc(pn(e, b))}(${esc(B.school || "学校なし")}) で、よいですか？</span><span class="row"><button class="btn btn-primary btn-sm" data-action="pair-go">この組でよい</button><button class="btn btn-ghost btn-sm" data-action="cancel">やめる</button></span></div>`;
    }
    return `<div class="pairbar"><span>${ui.sel.length === 1 ? `${names[0]} と組む人をもう1人選んでください` : `${names[0]} と ${names[1]}`}</span><span class="row"><button class="btn btn-primary btn-sm" data-action="pair-go" ${ui.sel.length === 2 ? "" : "disabled"}>この2人をペアにする</button>${e.mode === "practice" ? `<button class="btn btn-secondary btn-sm" data-action="sel-single">選んだ${ui.sel.length}人をシングルスで出す</button>` : ""}<button class="btn btn-ghost btn-sm" data-action="sel-clear">選び直す</button></span></div>`;
  }
  function pairsCardHTML(e) {
    const unp = Core.unpairedPlayers(e);
    const rows = e.pairs
      .map((pr) => {
        const A = playerMap(e)[pr.a],
          B = playerMap(e)[pr.b],
          lv = Core.pairLevel(e, pr),
          cross = Core.isCrossSchool(e, pr);
        return `<div class="pair-row"><div class="pname">${esc(A.name)}・${esc(B.name)}<span class="pschool">${esc(Core.schoolsOf(A, B))}${cross ? " (学校がちがう)" : ""} · ペアのランク</span></div>
      <span class="pair-lv"><button data-action="pair-lv" data-id="${pr.id}" data-d="-1" aria-label="ペアのランクを下げる">−</button><output>${lvTxt(lv)}</output><button data-action="pair-lv" data-id="${pr.id}" data-d="1" aria-label="ペアのランクを上げる">＋</button></span>
      <button class="btn btn-ghost btn-sm" data-action="pair-del" data-id="${pr.id}">解除</button></div>`;
      })
      .join("");
    return `<section class="card"><div class="card-head"><div><h2>ペア ${e.pairs.length}組</h2><p class="faint">${isDbl(e) ? "リーグ戦・トーナメントには、ペアが出ます。" : "毎回組み替えでも、ここに作ったペアは崩しません。固定のときは、このペアで組みます。"}</p></div>
      ${e.mode === "practice" ? `<button class="btn btn-secondary btn-sm" data-action="auto-pairs">同じ学校で自動作成</button>` : ""}</div>
    ${rows || `<p class="muted" style="margin:0">まだペアがありません。上の一覧で2人にチェックを入れてください。</p>`}
    ${
      e.mode === "practice" && e.players.some((p) => p.single)
        ? `<p style="margin:12px 0 0"><span class="chip chip-live">シングルスで出る ${e.players.filter((p) => p.single).length}人</span> ${e.players
            .filter((p) => p.single)
            .map((p) => esc(p.name))
            .join("、")}</p>`
        : ""
    }
    ${isDbl(e) && unp.length ? `<p class="faint" style="margin:12px 0 0"><span class="chip chip-warn">ペアなし ${unp.length}人</span> ${unp.map((p) => esc(p.name)).join("、")}</p>` : ""}</section>`;
  }

  /* ---- 名簿の貼り付け(1行に1ペア / 1行に1人 のどちらでも) ---- */
  const PAIR_SEP = /[・\/／&＆]/;
  const toHalf = (s) =>
    String(s || "")
      .replace(/[０-９]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0xfee0))
      .trim();
  const IMP_ROLES = [
    ["name", "名前"],
    ["name2", "2人目(1行1ペアのとき)"],
    ["school", "学校・チーム"],
    ["level", "ランク(1〜5)"],
    ["rank", "部内順位(1が強い)"],
    ["skip", "使わない"],
  ];
  const IMP_KW = [
    [/2人目|パートナー|相方/, "name2"],
    [/名前|氏名|選手|プレーヤー|プレイヤー|ペア|1人目|^name$/i, "name"],
    [/学校|所属|チーム|校名|団体|クラブ/, "school"],
    [/ランク|レベル|強さ|^level$/i, "level"],
    [/順位|ランキング|序列/, "rank"],
    [/^no\.?$|番号|学年|^年$|^組$|ふりがな|フリガナ|よみ|かな|性別|備考|学籍|^#$/i, "skip"],
  ];
  const SCHOOL_RE = /(高校|高等学校|高|中学校|中学|中|学園|学院|大学|小学校|小)$/;
  function parseTable(text) {
    const lines = text.replace(/\r\n?/g, "\n").split("\n"),
      tab = lines.some((l) => l.includes("\t"));
    return lines
      .map((l) => l.split(tab ? "\t" : ",").map((c) => c.trim().replace(/^"(.*)"$/, "$1")))
      .filter((r) => r.some((c) => c !== ""));
  }
  const roleOfHeader = (h) => {
    for (const [re, r] of IMP_KW) if (re.test(h)) return r;
    return null;
  };
  function guessRoles(rows, header) {
    const width = Math.max(...rows.map((r) => r.length)),
      body = header ? rows.slice(1) : rows,
      roles = new Array(width).fill(null),
      taken = (r) => roles.includes(r);
    if (header)
      rows[0].forEach((h, j) => {
        let r = roleOfHeader(h);
        if (r === "name" && taken("name")) r = !taken("name2") ? "name2" : "skip";
        else if (r && r !== "skip" && taken(r)) r = "skip";
        roles[j] = r;
      });
    for (let j = 0; j < width; j++) {
      if (roles[j]) continue;
      const vals = body.map((r) => (r[j] || "").trim()).filter(Boolean);
      if (!vals.length) {
        roles[j] = "skip";
        continue;
      }
      const nums = vals.map((v) => (/^[0-9０-９]+$/.test(v) ? parseInt(toHalf(v), 10) : null));
      if (nums.every((n) => n !== null)) {
        /* 数字の列:1〜5 だけならランク(3,4,5 のように順に並んでいてもランク)。
           1,2,3… と1から順に並ぶ通し番号らしい列が、ほかのランクらしい列と並んでいたら、通し番号のほうはとばす */
        const fromOne = vals.length > 2 && nums.every((n, i) => n === i + 1),
          in5 = nums.every((n) => n >= 1 && n <= RANK_MAX),
          in10 = nums.every((n) => n >= 1 && n <= 10),
          otherRank = () =>
            Array.from({ length: width }, (_, k) => k).some((k) => {
              if (k === j || roles[k]) return false;
              const v2 = body.map((r) => (r[k] || "").trim()).filter(Boolean);
              return v2.length && v2.every((v) => /^[0-9０-９]+$/.test(v) && +toHalf(v) >= 1 && +toHalf(v) <= 10);
            });
        if (taken("level") || (fromOne && otherRank())) roles[j] = "skip";
        else if (in5 || (in10 && !fromOne)) roles[j] = "level";
        else roles[j] = "skip";
        continue;
      }
      const schoolish = vals.filter((v) => SCHOOL_RE.test(v)).length >= vals.length * 0.6,
        repeats = vals.length >= 3 && new Set(vals).size < vals.length * 0.8;
      if ((schoolish || repeats) && !taken("school")) roles[j] = "school";
      else if (!taken("name")) roles[j] = "name";
      else if (!taken("name2")) roles[j] = "name2";
      else if (!taken("school")) roles[j] = "school";
      else roles[j] = "skip";
    }
    return roles;
  }
  function analyzeImport(text) {
    if (!text.trim()) return null;
    if (!/[\t,]/.test(text)) return { text, free: true, layout: "auto" };
    const rows = parseTable(text);
    if (!rows.length) return null;
    const header =
      rows.length > 1 && rows[0].some((c) => roleOfHeader(c)) && !rows[0].some((c) => /^[0-9０-９]+$/.test(c.trim()));
    return { text, free: false, rows, header, roles: guessRoles(rows, header), layout: "auto" };
  }
  const lvOf = (v, ten) => {
    v = parseInt(toHalf(v), 10);
    return v ? (ten ? to5(v) : clamp(v, 1, RANK_MAX)) : 3;
  };
  /* 貼り付けの1行(自由な書き方)→ { names:[…], school, level } */
  function parseLine(line, layout) {
    const sep = line.includes("\t") || line.includes(",") || line.includes("、");
    let cols = line.includes("\t")
      ? line.split("\t")
      : line.includes(",")
        ? line.split(",")
        : line.includes("、")
          ? line.split("、")
          : line.trim().split(/\s{2,}|　+/);
    if (cols.length === 1) cols = line.trim().split(/\s+/);
    cols = cols.map((c) => c.trim()).filter((c, i) => c !== "" || i < 2);
    if (!cols[0] || /^(名前|氏名|選手|ペア|1人目)/.test(cols[0])) return null;
    let level = 3;
    const last = String(cols[cols.length - 1]);
    if (cols.length >= 2 && /^[0-9０-９]+$/.test(last)) {
      level = lvOf(last, parseInt(toHalf(last), 10) > RANK_MAX);
      cols = cols.slice(0, -1);
    }
    const looksPair =
      PAIR_SEP.test(cols[0]) ||
      (sep && cols.length >= 3 && !SCHOOL_RE.test(cols[1]) && SCHOOL_RE.test(cols[2])) ||
      (!sep &&
        cols.length >= 4 &&
        !SCHOOL_RE.test(cols[1]) &&
        SCHOOL_RE.test(cols[cols.length - 1]) &&
        layout === "pair");
    const asPair = layout === "pair" ? true : layout === "one" ? false : looksPair;
    if (asPair) {
      let names,
        school = "";
      if (PAIR_SEP.test(cols[0])) {
        names = cols[0].split(PAIR_SEP).map((s) => s.trim());
        school = cols.slice(1).join(" ");
      } else if (sep && cols.length >= 3) {
        names = [cols[0], cols[1] || ""];
        school = cols[2] || "";
      } else if (sep) {
        const t = cols[0].split(/[\s　]+/).filter(Boolean);
        names = t.length === 4 ? [t.slice(0, 2).join(" "), t.slice(2).join(" ")] : [t[0], t.slice(1).join(" ")];
        school = cols[1] || "";
      } else {
        const nm = cols.length >= 3 ? cols.slice(0, -1) : cols;
        school = cols.length >= 3 ? cols[cols.length - 1] : "";
        names = nm.length === 4 ? [nm.slice(0, 2).join(" "), nm.slice(2).join(" ")] : [nm[0], nm.slice(1).join(" ")];
      }
      return { names: names.slice(0, 2).filter((x) => x !== undefined), school, level };
    }
    let name,
      school = "";
    if (cols.length >= 3 && !sep) {
      school = cols[cols.length - 1];
      name = cols.slice(0, -1).join(" ");
    } else {
      name = cols[0];
      school = cols[1] || "";
    }
    return { names: [name], school, level };
  }
  /* 取り込む行を作る。{ rows:[{names,school,level}], empty, dup } */
  function buildImport(e) {
    const imp = ui.imp;
    if (!imp) return { rows: [], empty: 0, dup: 0 };
    let rows;
    if (imp.free)
      rows = imp.text
        .split(/\r?\n/)
        .filter((l) => l.trim())
        .map((l) => parseLine(l, imp.layout))
        .filter(Boolean);
    else {
      const body = imp.header ? imp.rows.slice(1) : imp.rows,
        ci = Object.fromEntries(["name", "name2", "school", "level", "rank"].map((r) => [r, imp.roles.indexOf(r)]));
      if (ci.name < 0) return { rows: [], empty: 0, dup: 0, noName: true };
      const ten = ci.level >= 0 && body.some((r) => parseInt(toHalf(r[ci.level]), 10) > RANK_MAX),
        n = body.length;
      imp.tenScaled = ten;
      rows = body.map((r) => {
        let names = [(r[ci.name] || "").trim()];
        const n2 = ci.name2 >= 0 ? (r[ci.name2] || "").trim() : "";
        if (imp.layout !== "one") {
          if (n2) names.push(n2);
          else if (imp.layout === "pair" || (imp.layout === "auto" && PAIR_SEP.test(names[0])))
            names = names[0]
              .split(PAIR_SEP)
              .map((s) => s.trim())
              .slice(0, 2);
        }
        let level = 3;
        if (ci.level >= 0) level = lvOf(r[ci.level], ten);
        else if (ci.rank >= 0) {
          const v = parseInt(toHalf(r[ci.rank]), 10);
          if (v) level = clamp(RANK_MAX - Math.floor(((v - 1) * RANK_MAX) / Math.max(n, 1)), 1, RANK_MAX);
        }
        return { names, school: ci.school >= 0 ? (r[ci.school] || "").trim() : "", level };
      });
    }
    const norm = (s) => s.replace(/[\s　]+/g, "");
    const have = new Set(e.players.map((p) => norm(p.name) + "|" + canonSchool(p.school)));
    let empty = 0,
      dup = 0;
    const out = [];
    rows.forEach((r) => {
      if (!r.names[0]) {
        empty++;
        return;
      }
      const keys = r.names.filter(Boolean).map((nm) => norm(nm) + "|" + canonSchool(r.school));
      if (keys.some((k) => have.has(k))) {
        dup++;
        return;
      }
      keys.forEach((k) => have.add(k));
      out.push(r);
    });
    return { rows: out, empty, dup };
  }
  function pasteHTML(e) {
    return `<textarea class="input" id="paste-box" data-input="paste" rows="6" style="width:100%;font-family:ui-monospace,Consolas,monospace;font-size:.86rem" placeholder="Excel から行を選んでコピーして貼り付け。1行に1人でも、1行に1ペアでも読めます。&#10;山田 太郎　東高　3&#10;山田・佐藤　東高　4">${esc(ui.imp ? ui.imp.text : "")}</textarea><div id="import-preview">${importPreviewHTML(e)}</div>`;
  }
  function importPreviewHTML(e) {
    const imp = ui.imp;
    if (!imp) return "";
    const res = buildImport(e),
      pairs = res.rows.filter((r) => r.names.length === 2).length,
      ones = res.rows.length - pairs;
    const sample = res.rows
      .slice(0, 3)
      .map((r) => `${esc(r.names.join("・"))}(${esc(r.school) || "学校なし"}・ランク${r.level})`)
      .join("、");
    const notes = [
      res.dup ? `もう入っている ${res.dup}行はとばします` : "",
      !imp.free && imp.tenScaled
        ? "ランクに6以上があるので、10段階とみなして5段階に直しています(ちがうときは、ランクの列を1〜5にしてください)"
        : "",
      res.empty ? `名前が空の ${res.empty}行はとばします` : "",
    ]
      .filter(Boolean)
      .join(" / ");
    let table = "";
    if (!imp.free) {
      const width = Math.max(...imp.rows.map((r) => r.length));
      const sel = (j) =>
        `<select class="select imp-role ${imp.roles[j] === "skip" ? "is-skip" : ""}" data-change="imp-role" data-col="${j}" aria-label="${j + 1}列目は何か">${IMP_ROLES.map(([r, l]) => `<option value="${r}" ${imp.roles[j] === r ? "selected" : ""}>${l}</option>`).join("")}</select>`;
      const shown = imp.rows.slice(0, imp.header ? 7 : 6);
      table = `<div class="table-wrap"><table class="imp-table"><thead><tr>${Array.from({ length: width }, (_, j) => `<th>${sel(j)}</th>`).join("")}</tr></thead><tbody>${shown.map((r, i) => `<tr class="${imp.header && i === 0 ? "is-head" : ""}">${Array.from({ length: width }, (_, j) => `<td class="${imp.roles[j] === "skip" ? "is-skip" : ""}">${esc(r[j] || "")}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
      ${imp.rows.length > shown.length ? `<p class="faint" style="margin:0">ほか ${imp.rows.length - shown.length} 行</p>` : ""}<label class="check"><input type="checkbox" data-change="imp-header" ${imp.header ? "checked" : ""}>1行目は見出し(取り込まない)</label>`;
    }
    const lay = `<div class="seg"><button class="${imp.layout === "auto" ? "on" : ""}" data-action="imp-layout" data-k="auto">自動</button><button class="${imp.layout === "one" ? "on" : ""}" data-action="imp-layout" data-k="one">1行に1人</button>${pairCapable(e) ? `<button class="${imp.layout === "pair" ? "on" : ""}" data-action="imp-layout" data-k="pair">1行に1ペア</button>` : ""}</div>`;
    return `<div class="imp-box">${lay}${table}${res.noName ? `<p class="imp-warn">「名前」の列を1つ選んでください。</p>` : `<p style="margin:0"><b>${ones}人${pairs ? ` + ペア${pairs}組(${pairs * 2}人)` : ""}</b> を取り込みます${sample ? `:${sample}${res.rows.length > 3 ? " …" : ""}` : ""}</p>`}
    ${notes ? `<p class="faint" style="margin:0">${notes}</p>` : ""}<div class="row"><button class="btn btn-primary" data-action="imp-go" ${res.rows.length ? "" : "disabled"}>取り込む</button><button class="btn btn-ghost btn-sm" data-action="imp-clear">やめる</button></div></div>`;
  }
  function importGo(e) {
    const res = buildImport(e);
    if (isGuest()) {
      const n = res.rows.reduce((t, r) => t + (r.names.length === 2 && r.names[1] ? 2 : 1), 0),
        left = guestLeft(e);
      if (n > left) {
        guestNeedLogin(
          left ? `追加できるのはあと${left}人です(取り込もうとしたのは${n}人)` : `人の追加は${GUEST_ADDS}人までです`
        );
        return;
      }
      e.guestAdds = (e.guestAdds || 0) + n;
    }
    res.rows.forEach((r) => {
      const mk = (nm, school) => {
        const p = { id: uid(), name: nm, school: school || "", level: r.level };
        e.players.push(p);
        return p;
      };
      // 「東高・西高」のように2校書いてあれば、それぞれの学校にする
      const [s1, s2] = (r.school || "").includes("・")
        ? r.school.split("・").map((x) => x.trim())
        : [r.school, r.school];
      const a = mk(r.names[0], s1);
      if (r.names.length === 2 && r.names[1]) {
        const b = mk(r.names[1], s2 || s1);
        e.pairs.push({ id: uid(), a: a.id, b: b.id, level: r.level });
      }
    });
    ui.imp = null;
    commit();
    render();
    toast(`${res.rows.length}行を取り込みました${res.dup ? `(${res.dup}行はとばしました)` : ""}`);
  }
  Object.assign(App, { pairCapable, importGo, importPreviewHTML, analyzeImport });
  App.pairBarFor = (e) =>
    ui.sel.length
      ? pairBarHTML(
          e,
          ui.sel.map((id) => esc(pn(e, id)))
        )
      : "";

  /* ============ Excelへのコピー ============ */
  const xlGames = (e, games) => {
    const out = [];
    for (let g = 0; g < e.games; g++) {
      const [x, y] = games[g] || [null, null];
      out.push(x == null || y == null ? "" : `${x}－${y}`);
    }
    return out;
  };
  const xlScore = (e, o) => (o.wo ? "不戦" : o.quick ? "" : e.games === 1 ? `${o.pa}－${o.pb}` : `${o.ga}－${o.gb}`);
  const gameHeads = (e) => (e.games === 1 ? ["スコア"] : ["第1ゲーム", "第2ゲーム", "第3ゲーム"]);
  Object.assign(App, { xlGames, xlScore, gameHeads });
  function exportBlocks(e) {
    const blocks = [];
    App.blocks.forEach((f) => {
      const b = f(e);
      if (b) blocks.push(...[].concat(b));
    });
    return blocks;
  }
  App.blocks = [];
  function exportHTML(e) {
    const blocks = exportBlocks(e);
    return `<section class="card"><div class="card-head"><div><h2>Excelに貼り付け</h2><p class="faint">押すとコピーされます。Excel で貼りたいセルを選んで Ctrl+V。スコアは日付に化けません。</p></div><button class="btn btn-ghost btn-sm" data-action="toggle-export">閉じる</button></div>
    ${blocks.length ? `<p class="muted" style="margin:0 0 12px">${blocks.map((b) => esc(b.title)).join(" / ")}</p><button class="btn btn-excel" data-action="x-copy">Excelにコピー</button>` : `<p class="muted" style="margin:0">まだコピーできる表がありません。</p>`}</section>`;
  }
  function copyBoxHTML() {
    return `<section class="card copybox"><div class="card-head"><div><h3>コピー用テキスト</h3><p class="faint">自動でコピーできなかったので、下を全部選んでコピーし、Excel に貼り付けてください。</p></div><button class="btn btn-ghost btn-sm" data-action="close-copy">閉じる</button></div><textarea class="input" id="copy-area" readonly>${esc(ui.copyText)}</textarea></section>`;
  }
  function copyTables(blocks, what) {
    const e = ev(),
      width = Math.max(2, ...blocks.flatMap((b) => b.rows.map((r) => r.length)));
    const text = [
      `${e.name}\t${e.date}`,
      ...blocks.map((b) => [b.title, ...b.rows.map((r) => r.join("\t"))].join("\n")),
    ].join("\n\n");
    const td = (v, head) => {
      const st = (head ? "font-weight:bold;background:#eef0f7;" : "") + "border:1px solid #c8cad3;";
      return typeof v === "number"
        ? `<td style="${st}">${v}</td>`
        : `<td style="${st}mso-number-format:'\\@'">${esc(v)}</td>`;
    };
    // 列の幅: 中身のいちばん長いものに合わせる(全角は2、半角は1と数える)。Excel は <col width> を列の幅として使う
    const wOf = (v) => [...String(v ?? "")].reduce((n, c) => n + (c.charCodeAt(0) > 0xff ? 2 : 1), 0);
    const colW = Array.from({ length: width }, (_, j) =>
      Math.min(40, Math.max(6, ...blocks.flatMap((b) => b.rows.map((r) => wOf(r[j])))))
    );
    const cols = colW.map((w) => `<col width="${w * 8 + 16}" style="width:${w * 6 + 12}pt">`).join("");
    const html = `<meta charset="utf-8"><table>${cols}<tr><td colspan="${width}" style="font-weight:bold;font-size:14pt">${esc(e.name)} ${esc(e.date)}</td></tr>${blocks.map((b) => `<tr><td colspan="${width}"></td></tr><tr><td colspan="${width}" style="font-weight:bold">${esc(b.title)}</td></tr>${b.rows.map((r, i) => `<tr>${r.map((v) => td(v, i === 0)).join("")}</tr>`).join("")}`).join("")}</table>`;
    const done = () => {
      ui.copyText = null;
      render();
      toast(`${what}をコピーしました。Excel で貼りたいセルを選んで Ctrl+V`);
    };
    const fail = () => {
      ui.copyText = text;
      render();
      const ta = $("#copy-area");
      if (ta) {
        ta.scrollIntoView({ block: "center" });
        ta.focus();
        ta.select();
      }
    };
    const plain = () => {
      try {
        navigator.clipboard.writeText(text).then(done, fail);
      } catch (err) {
        fail();
      }
    };
    try {
      if (navigator.clipboard && navigator.clipboard.write && window.ClipboardItem)
        navigator.clipboard
          .write([
            new ClipboardItem({
              "text/plain": new Blob([text], { type: "text/plain" }),
              "text/html": new Blob([html], { type: "text/html" }),
            }),
          ])
          .then(done, plain);
      else if (navigator.clipboard && navigator.clipboard.writeText) plain();
      else fail();
    } catch (err) {
      plain();
    }
  }
  App.copyTables = copyTables;

  /* ============ 操作(ボタン・入力) ============ */
  const A = App.A,
    Ch = App.Ch,
    F = App.F;
  function newEvent(mode, name, type) {
    if (isGuest() && !guestMakeLeft()) {
      guestNeedLogin(`作れるのは${GUEST_MAKE}試合までです`);
      return;
    }
    const e = Core.blankEvent({
      id: uid(),
      name: name || "名前なし",
      mode,
      type: mode === "practice" ? "singles" : type,
    });
    if (mode === "practice") {
      e.games = 3;
      e.points = 15;
    }
    if (isGuest()) {
      /* ログインせずに作った試合(人数の制限なし)。作った数を覚えておく */
      e.guestMade = true;
      try {
        localStorage.setItem(GUEST_MADE_KEY, String(guestMade() + 1));
      } catch (x) {}
    }
    events[e.id] = e;
    currentId = e.id;
    ui.view = "event";
    ui.tab = "players";
    ui.createMode = null;
    Store.save(e);
    render();
    scrollTo(0, 0);
  }
  App.newEvent = newEvent;
  Object.assign(A, {
    tab: (b) => {
      ui.tab = b.dataset.tab;
      ui.orders = {};
      ui.sel = [];
      ui.confirm = null;
      render();
    },
    home: () => {
      Object.assign(ui, { view: "home", createMode: null, confirm: null, copyText: null });
      render();
      scrollTo(0, 0);
    },
    theme: () => {
      setTheme(isDark() ? "light" : "dark");
      render();
    },
    "open-event": (b) => {
      currentId = b.dataset.id;
      ui.view = "event";
      ui.confirmDel = null;
      ui.orders = {};
      ui.tab = "players";
      ui.sel = [];
      ui.imp = null;
      render();
      scrollTo(0, 0);
    },
    "del-home": (b) => {
      ui.confirmDel = b.dataset.id;
      render();
    },
    "del-home-no": () => {
      ui.confirmDel = null;
      render();
    },
    "join-code": () => window.Share && window.Share.open(""),
    "acct-settings": () => {
      ui.acctSet = true;
      ui.acctOpen = false;
      render();
      const x = document.getElementById("set-nick");
      if (x) x.focus();
    },
    "legacy-toggle": (b, evt) => {
      if (evt) evt.preventDefault();
      ui.legacyOpen = !ui.legacyOpen;
      render();
    },
    "legacy-in": (b) => {
      const x = events[b.dataset.id];
      if (!x) return;
      x.legacyIn = true;
      Store.save(x);
      render();
      toast("上の一覧に戻しました");
    },
    "legacy-in-all": () => {
      const l = Object.values(events).filter(isLegacy);
      l.forEach((x) => {
        x.legacyIn = true;
        Store.save(x);
      });
      render();
      toast(`${l.length} 件を上の一覧に戻しました`);
    },
    "acct-del-toggle": (b, evt) => {
      if (evt) evt.preventDefault();
      ui.delOpen = !ui.delOpen;
      render();
    },
    "acct-delete": async () => {
      const C = window.Cloud,
        w = document.getElementById("del-word");
      if (!C || ui.delBusy) return;
      if (!w || w.value.trim() !== "削除") {
        toast("消すときは「削除」と入れてください");
        if (w) w.focus();
        return;
      }
      if (Store.pending.size && !askOk("まだ保存が終わっていない変更があります。このまま削除しますか？")) return;
      ui.delBusy = true;
      render();
      try {
        await C.deleteAccount();
      } catch (e) {
        ui.delBusy = false;
        render();
        const m = String((e && e.message) || "");
        toast(m === "billing" ? "お支払いを止められなかったので、削除していません。少し時間をおいてもう一度試してください" : "削除できませんでした。電波の状態を確かめてください");
      }
    },
    "bill-start": () => billGo("startCheckout"),
    "bill-portal": () => billGo("openPortal"),
    "report-open": () => {
      ui.report = { kind: "bug", body: "", contact: "", where: reportWhere(ui.view === "event" ? ev() : null) };
      ui.acctOpen = false;
      render();
      const x = document.getElementById("report-body");
      if (x) x.focus();
    },
    "report-close": () => {
      ui.report = null;
      render();
    },
    "report-bg": (b, evt) => {
      if (evt && evt.target !== b) return;
      ui.report = null;
      render();
    },
    "acct-set-close": () => {
      ui.acctSet = false;
      ui.delOpen = false;
      render();
      dropDraft("acct-set");
    },
    "acct-set-bg": (b, evt) => {
      if (evt && evt.target !== b) return;
      ui.acctSet = false;
      ui.delOpen = false;
      render();
      dropDraft("acct-set");
    },
    "acct-menu": () => {
      ui.acctOpen = !ui.acctOpen;
      render();
    },
    logout: () => {
      ui.acctOpen = false;
      if (Store.pending.size && !askOk("まだ保存が終わっていない変更があります。ログアウトしますか？")) return;
      window.Cloud && window.Cloud.signOut();
    },
    "go-login": () => {
      window.Cloud && window.Cloud.goLogin();
    },
    "import-local": () => {
      const loc = Store.localOnly();
      if (!loc.length) return;
      loc.forEach((x) => {
        events[x.id] = x;
        Store.save(x);
      });
      render();
      toast(`${loc.length} 件を取り込みました`);
    },
    "del-home-yes": (b) => {
      const id = b.dataset.id;
      delete events[id];
      ui.confirmDel = null;
      const fo = Store.foreign(id);
      Store.remove(id);
      render();
      toast(fo ? "抜けました" : "削除しました");
    },
    "pick-mode": (b) => {
      if (isGuest() && !guestMakeLeft()) {
        guestNeedLogin(`作れるのは${GUEST_MAKE}試合までです`);
        return;
      }
      ui.createMode = b.dataset.mode;
      render();
      scrollTo(0, 0);
    },
    "cancel-create": () => {
      ui.createMode = null;
      render();
    },
    "toggle-settings": () => {
      ui.showSettings = !ui.showSettings;
      ui.confirm = null;
      render();
    },
    "ask-del-event": () => {
      ui.confirm = "del-event";
      render();
    },
    "del-event": () => {
      const id = currentId;
      delete events[id];
      currentId = null;
      Object.assign(ui, { view: "home", confirm: null, showSettings: false });
      const fo = Store.foreign(id);
      Store.remove(id);
      render();
      toast(fo ? "抜けました" : "削除しました");
    },
    cancel: () => {
      ui.confirm = null;
      render();
    },
    "toggle-export": () => {
      ui.exportOpen = !ui.exportOpen;
      ui.copyText = null;
      render();
    },
    "close-copy": () => {
      ui.copyText = null;
      render();
    },
    "x-copy": () => {
      const e = ev();
      copyTables(exportBlocks(e), "表");
    },
    sample: (b) => {
      const s = App.makeSample(b.dataset.type);
      if (isGuest()) s.guestSample = true;
      events[s.id] = s;
      currentId = s.id;
      ui.view = "event";
      ui.tab = s.mode === "practice" ? (s.practice.rounds.length ? "pstats" : "players") : "matches";
      Store.save(s);
      render();
      scrollTo(0, 0);
    },
    "add-mode": (b) => {
      ui.addMode = b.dataset.k;
      render();
    },
    "new-level": (b) => {
      ui.newLevel = Number(b.dataset.lv);
      b.closest(".lvpick")
        .querySelectorAll(".lv-b")
        .forEach((x) => {
          const on = Number(x.dataset.lv) === ui.newLevel;
          x.classList.toggle("cur", on);
          x.setAttribute("aria-pressed", String(on));
        });
    },
    "set-level": (b) => {
      const p = playerMap(ev())[b.dataset.id];
      if (p) {
        p.level = Number(b.dataset.lv);
        commit();
        keepInPlace(b, render);
      }
    },
    "detail-mode": () => {
      ui.detailMode = !ui.detailMode;
      if (!ui.detailMode) ui.detailId = null;
      render();
    },
    "p-detail": (b) => {
      ui.detailId = ui.detailId === b.dataset.id ? null : b.dataset.id;
      render();
    },
    plsort: (b) => {
      ui.plSort = b.dataset.k === "school" ? "school" : "level";
      ui.orders = {};
      render();
    },
    "del-player": (b) => {
      const e = ev(),
        id = b.dataset.id,
        p = playerMap(e)[id];
      if (!p) return;
      const used =
        e.practice.rounds.some((r) => Core.pPlaced(r).includes(id)) ||
        Object.keys(e.results).some((k) => k.split("__").includes(id));
      if (
        used &&
        !askOk(`${p.name} は試合に入っています。削除すると、その試合の組み合わせや結果も消えます。削除しますか？`)
      )
        return;
      e.players = e.players.filter((x) => x.id !== id);
      e.pairs = e.pairs.filter((x) => x.a !== id && x.b !== id);
      ui.sel = ui.sel.filter((x) => x !== id);
      e.practice.rounds.forEach((r) => {
        const drop = (list) => (list || []).filter((x) => x !== id);
        r.autoRest = drop(r.autoRest);
        r.toSingles = drop(r.toSingles);
        r.out = drop(r.out);
        r.left = drop(r.left);
        r.restInfo = (r.restInfo || []).map((x) => ({ ...x, ids: drop(x.ids) })).filter((x) => x.ids.length);
        r.rest = r.rest.filter((x) => x !== id);
        r.matches.forEach((m) => {
          m.a = m.a.map((x) => (x === id ? null : x));
          m.b = m.b.map((x) => (x === id ? null : x));
        });
      });
      e.practice.dayOff = e.practice.dayOff.filter((x) => x.id !== id);
      const ids = new Set(Core.entries(e).map((x) => x.id));
      e.leagues.forEach((l) => (l.ids = l.ids.filter((x) => ids.has(x))));
      e.bracket = e.bracket && e.bracket.slots.some((s) => s && !ids.has(s)) ? null : e.bracket;
      commit();
      render();
    },
    sel: (b) => {
      const id = b.dataset.id,
        i = ui.sel.indexOf(id);
      if (i >= 0) ui.sel.splice(i, 1);
      else {
        if (ui.sel.length >= 2) ui.sel.shift();
        ui.sel.push(id);
      }
      ui.confirm = null;
      render();
    },
    "sel-clear": () => {
      ui.sel = [];
      ui.confirm = null;
      render();
    },
    "pair-go": () => {
      const e = ev();
      if (ui.sel.length !== 2) return;
      const [a, b] = ui.sel;
      if (!ui.confirm && Core.isCrossSchool(e, { a, b })) {
        ui.confirm = "cross:" + a;
        render();
        return;
      }
      const r = Core.makePair(e, a, b);
      ui.sel = [];
      ui.confirm = null;
      commit();
      render();
      toast(`${pn(e, a)}・${pn(e, b)} をペアにしました${r && r.broke.length ? "(前の組は解きました)" : ""}`);
    },
    "mark-school": (b) => {
      const e = ev();
      if (!e) return;
      App.setMarkSchools(e, [b.dataset.s], !App.markedSchools(e).has(b.dataset.s));
      Store.save(e);
      render();
    },
    "single-toggle": (b) => {
      const e = ev(),
        id = b.dataset.id,
        p = playerMap(e)[id];
      if (!p) return;
      if (p.single) {
        Core.setSingle(e, [id], false);
        commit();
        render();
        toast(`${p.name} は、シングルスで出ないようにしました`);
        return;
      }
      const pr = Core.pairOfPlayer(e, id);
      if (
        pr &&
        !askOk(
          `${p.name} は、${pn(e, pr.a === id ? pr.b : pr.a)} とペアになっています。ペアを解除して、シングルスで出ますか？`
        )
      )
        return;
      Core.setSingle(e, [id], true);
      commit();
      render();
      toast(`${p.name} を、シングルスで出る人にしました${pr ? "(ペアは解除しました)" : ""}`);
    },
    "sel-single": () => {
      const e = ev(),
        ids = ui.sel.slice();
      if (!ids.length) return;
      const paired = ids.filter((id) => Core.pairOfPlayer(e, id));
      if (
        paired.length &&
        !askOk(`ペアになっている人が ${paired.length}人います。ペアを解除して、シングルスで出ますか？`)
      )
        return;
      Core.setSingle(e, ids, true);
      ui.sel = [];
      ui.confirm = null;
      commit();
      render();
      toast(`${ids.length}人を、シングルスで出る人にしました`);
    },
    "pair-del": (b) => {
      Core.removePair(ev(), b.dataset.id);
      const e = ev();
      e.leagues.forEach((l) => (l.ids = l.ids.filter((x) => x !== b.dataset.id)));
      commit();
      render();
    },
    "pair-lv": (b) => {
      const e = ev(),
        pr = e.pairs.find((x) => x.id === b.dataset.id);
      if (!pr) return;
      pr.level = Core.clamp(Core.roundHalf(Core.pairLevel(e, pr) + Number(b.dataset.d)), 1, RANK_MAX);
      commit();
      keepInPlace(b, render);
    },
    "auto-pairs": () => {
      const e = ev();
      /* 「シングルスで出る」と決めた人と、まだ決めていない人がまざっているときは、シングルスの人も組むか聞く
         (2回転目で新しく入れた人だけ組みたいのに、前の回転でシングルスにした人まで組まれてしまうのを防ぐ) */
      const inP = new Set(e.pairs.flatMap((p) => [p.a, p.b])),
        free = e.players.filter((p) => !inP.has(p.id) && (p.school || "").trim()),
        sg = free.filter((p) => p.single);
      let keepSingles = false;
      if (e.mode === "practice" && sg.length && sg.length < free.length)
        keepSingles = !askOk(`シングルスで出る人(${sg[0].name}${sg.length > 1 ? ` ほか${sg.length - 1}人` : ""})も、ペアにしますか？\n「OK」でペアにします。「キャンセル」なら、シングルスのまま残して、ほかの人だけでペアを作ります。`);
      const n = Core.autoPairs(e, { keepSingles });
      commit();
      render();
      toast(n ? `${n}組のペアを作りました` : "作れるペアがありません(同じ学校で2人以上の人がいません)");
    },
    "imp-go": () => importGo(ev()),
    "imp-clear": () => {
      ui.imp = null;
      render();
    },
    "imp-layout": (b) => {
      if (!ui.imp) return;
      ui.imp.layout = b.dataset.k;
      $("#import-preview").innerHTML = importPreviewHTML(ev());
    },
  });
  Object.assign(Ch, {
    "ev-name": (t) => {
      const e = ev();
      e.name = t.value.trim() || "名前なし";
      commit();
      render();
    },
    "ev-date": (t) => {
      ev().date = t.value;
      commit();
      render();
    },
    "ev-games": (t) => {
      ev().games = Number(t.value) === 3 ? 3 : 1;
      commit();
      render();
    },
    "ev-points": (t) => {
      ev().points = Number(t.value);
      commit();
      render();
    },
    "ev-maxday": (t) => {
      ev().maxPerDay = clamp(Number(t.value), 1, 12);
      commit();
      render();
    },
    "switch-event": (t) => {
      currentId = t.value;
      ui.orders = {};
      ui.tab = "players";
      ui.sel = [];
      render();
    },
    // 詳細の欄は、入力のたびに画面を作り直さない(次の欄に移るときに、カーソルが外れないように)
    "p-extra": (t) => {
      const p = playerMap(ev())[t.dataset.id];
      if (!p) return;
      const k = t.dataset.field;
      if (k === "grade") p.grade = clamp(parseInt(t.value, 10) || 0, 0, 6);
      else p[k] = t.value.trim();
      commit();
      const same = k === "pref" || k === "block" ? shareSchool(ev(), p, k) : [];
      if (same.length) {
        commit();
        toast(`${p.school}の全員(${same.length + 1}人)の${k === "pref" ? "県" : "ブロック"}をそろえました`);
      }
      [p, ...same].forEach((q) => {
        const n = document.querySelector(`[data-detail="${q.id}"]`);
        if (n) n.textContent = detailText(q) ? ` ${detailText(q)}` : "";
      });
    },
    "p-name": (t) => {
      const p = playerMap(ev())[t.dataset.id];
      if (p) {
        p.name = t.value.trim();
        commit();
        render();
      }
    },
    // 学校を変えたら、新しい学校の県・ブロックに合わせる(その学校にまだ入っていなければ、そのまま)
    "p-school": (t) => {
      const e = ev(),
        p = playerMap(e)[t.dataset.id];
      if (p) {
        p.school = t.value.trim();
        ["pref", "block"].forEach((k) => {
          const q = sameSchool(e, p).find((x) => x[k]);
          if (q) p[k] = q[k];
        });
        commit();
        render();
      }
    },
    "imp-role": (t) => {
      const imp = ui.imp;
      if (!imp) return;
      const j = Number(t.dataset.col),
        r = t.value;
      if (r !== "skip")
        imp.roles.forEach((x, k) => {
          if (x === r && k !== j) imp.roles[k] = "skip";
        });
      imp.roles[j] = r;
      $("#import-preview").innerHTML = importPreviewHTML(ev());
    },
    "imp-header": (t) => {
      if (!ui.imp) return;
      ui.imp.header = t.checked;
      ui.imp.roles = guessRoles(ui.imp.rows, ui.imp.header);
      $("#import-preview").innerHTML = importPreviewHTML(ev());
    },
  });
  Object.assign(F, {
    report: async (f) => {
      const r = ui.report;
      if (!r || r.sending) return;
      const kind = (f.querySelector("input[name=kind]:checked") || {}).value || "bug",
        body = String(f.elements.body.value || "").trim(),
        contact = f.elements.contact ? String(f.elements.contact.value || "").trim() : "";
      Object.assign(r, { kind, body, contact });
      if (!body) return toast("内容を書いてください");
      r.sending = true;
      render();
      try {
        await window.Cloud.sendReport(kind, body, r.where, contact);
        ui.report = null;
        render();
        toast("送りました。ありがとうございます");
      } catch (e) {
        r.sending = false;
        render();
        const m = (e && (e.code || "") + (e.message || "")) || "";
        toast(/busy/.test(m) ? "少し時間をおいてから送ってください" : /send_report|PGRST202/.test(m) ? "まだ送れません(準備中)" : "送れませんでした。電波の状態を確かめてください");
      }
    },
    "acct-set": async (f) => {
      const v = String(f.elements.nick.value || "").trim(),
        t = String(f.elements.team.value || "").trim();
      if (!v || v.length > 20) return toast("ニックネームを入れてください(20文字まで)");
      if (t.length > 30) return toast("チーム・学校名は30文字までにしてください");
      try {
        await window.Cloud.setProfile(v, t);
        ui.acctSet = false;
        render();
        dropDraft("acct-set");
        toast("保存しました");
      } catch (e) {
        render();
        toast(/no team/.test(e.message || "") ? "ニックネームは保存しました。チーム・学校名は、まだ保存できません(準備中)" : "保存できませんでした。電波の状態を確かめてください");
      }
    },
    create: (f) => {
      if (isGuest() && !guestMakeLeft()) {
        guestNeedLogin(`作れるのは${GUEST_MAKE}試合までです`);
        return;
      }
      const d = new FormData(f);
      newEvent(ui.createMode, String(d.get("name") || "").trim(), d.get("type") === "doubles" ? "doubles" : "singles");
    },
    "add-player": (f) => {
      const e = ev(),
        d = new FormData(f),
        name = String(d.get("name") || "").trim(),
        school = String(d.get("school") || "").trim();
      if (!name) return;
      if (e.players.some((p) => p.name === name && p.school === school)) {
        toast("同じ名前・同じ学校の人がもういます");
        return;
      }
      if (guestLeft(e) < 1) {
        guestNeedLogin(`人の追加は${GUEST_ADDS}人までです`);
        return;
      }
      const text = (k) => String(d.get(k) || "").trim(),
        mate = (k) => {
          const q = school && e.players.find((p) => p.school === school && p[k]);
          return q ? q[k] : "";
        };
      const np = {
        id: uid(),
        name,
        school,
        level: ui.newLevel,
        grade: clamp(parseInt(d.get("grade"), 10) || 0, 0, 6),
        pref: text("pref") || mate("pref"),
        block: text("block") || mate("block"),
      };
      if (isGuest()) e.guestAdds = (e.guestAdds || 0) + 1;
      e.players.push(np);
      ["pref", "block"].forEach((k) => {
        if (text(k)) shareSchool(e, np, k);
      });
      f.elements.name.value = "";
      commit();
      render();
      // 名前だけ空にする(学校は、続けて入れやすいよう残す)
      const n = $("#new-name");
      if (n) n.focus();
    },
  });
  App.input = (t) => {
    if (t.dataset.input === "paste") {
      ui.imp = analyzeImport(t.value);
      if (ui.imp) ui.imp.text = t.value;
      $("#import-preview").innerHTML = importPreviewHTML(ev());
      return true;
    }
    return false;
  };
  App.views.players = playersHTML;
  App.lvTxt = lvTxt;
  Object.assign(App, {
    setReady: () => {
      ready = true;
    },
    isDark,
    setTheme,
    THEME_KEY,
  });

  /* ============ 起動 ============ */
  App.boot = async () => {
    try {
      const t = localStorage.getItem(THEME_KEY);
      document.documentElement.dataset.theme = t === "dark" ? "dark" : "light";
    } catch (e) {
      document.documentElement.dataset.theme = "light";
    }
    render();
    await Store.init();
    events = await Store.loadAll();
    if (App.Roster) await App.Roster.load();
    const list = sortedEvents();
    currentId = list.length ? list[0].id : null;
    ready = true;
    render();
    Store.subscribe();
    if (!Store.db) setSave("local");
  };
})();
