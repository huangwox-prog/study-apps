  // ---- src/base/10-store.js: 保存(この端末・アカウント・同時に変えたとき)。前の app-base.js を分けたもの(build で 00〜90 を順につなげて1つにもどす) ----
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

