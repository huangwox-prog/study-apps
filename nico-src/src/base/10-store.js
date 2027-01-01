  // ---- src/base/10-store.js: 保存(この端末・アカウント・同時に変えたとき)。前の app-base.js を分けたもの(build で 00〜90 を順につなげて1つにもどす) ----
  /* ============ 保存 ============
   まず、古い形のデータの控えを残してから新しい形(v2)に移す。控えは消さない */
  /* 電波がない・つながらないときのエラーか(サーバーが断ったエラーとは分ける) */
  const netErr = (e) =>
    (typeof navigator !== "undefined" && navigator.onLine === false) ||
    /failed to fetch|networkerror|network request failed|load failed|fetch failed|err_internet|timeout|offline/i.test(String((e && (e.message || e)) || ""));
  /* 主催が消したか、参加が外されたときの知らせ。大会の種目は「大会」と言う(12/24)。大会は種目の数だけ同時に来るので1回だけ出す */
  const goneMsg = (e) =>
    e && (e.taikai || e.tkShell)
      ? `大会「${(e.taikai && e.taikai.name) || e.name || ""}」は、主催の顧問・コーチが消したか、参加が外されました`
      : "この練習試合は、主催の顧問・コーチが消したか、参加が外されました";
  /* 同じ試合の点数を、ほかの人(顧問・コーチ・審判)が先に入れていたとき(12/24)。先に入れた方を残したので、何が残ったかを知らせる */
  const clashToast = (e, clashes) => {
    try {
      const em = Core.entryMap(e),
        nm = (id) => (em[id] && em[id].name) || "?";
      const st = e.bracket ? Core.bracketState(e) : null;
      const pm = Core.playerMap(e);
      const pn = (ids) => (ids || []).map((i) => (pm[i] && pm[i].name) || "?").join("・");
      const label = (c) => {
        if (c.where === "p") return `${pn(c.a)} 対 ${pn(c.b)}`;
        if (c.where === "b" && st) {
          const n = Core.findNode(st, c.k);
          return n ? `第${n.num}試合${em[n.a] && em[n.b] ? `(${nm(n.a)} 対 ${nm(n.b)})` : ""}` : "トーナメントの試合";
        }
        const [a, b] = String(c.k).split("__");
        return `${nm(a)} 対 ${nm(b)}`;
      };
      const sc = (r) => (r && r.wo ? "棄権" : r && (r.g || []).length ? r.g.filter((x) => x && x[0] != null).map((x) => x.join("-")).join(" ") : r && r.win ? "勝ちだけ" : "なし");
      const c = clashes[0];
      toast(`${label(c)}の点数は、ほかの人が先に「${sc(c.theirs)}」と入れていたので、そちらを残しました(こちらで入れた「${sc(c.mine)}」は入っていません)。違っていたら入れ直してください${clashes.length > 1 ? `。ほかに${clashes.length - 1}試合も同じです` : ""}`, 9000);
    } catch (x) {}
  };
  let goneLast = { msg: "", at: 0 };
  const goneToast = (msg) => {
    if (goneLast.msg === msg && Date.now() - goneLast.at < 5000) return;
    goneLast = { msg, at: Date.now() };
    toast(msg, 5000);
  };
  const Store = {
    db: null,
    offline: false, // 電波がないまま開いた(この端末の控えで動いている)。つながったら読み直して送る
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
          if (!this.owner.has(k) && k !== ui.fresh) mine[k] = events[k];
        });
        localStorage.setItem(this.lsKey, JSON.stringify(mine));
        if (this.cloud) {
          const co = {};
          this.owner.forEach((o, k) => {
            if (events[k]) co[k] = { o, e: events[k] };
          });
          localStorage.setItem(this.lsKey + ":co", JSON.stringify(co));
        }
      } catch (e) {}
    },
    /* 電波がないまま開いたとき: この端末の控え(自分の分・ほかの顧問・コーチの分)で動く */
    loadOffline() {
      const out = {},
        raw = this.lsRead();
      Object.keys(raw).forEach((k) => {
        if (raw[k]) out[k] = Object.assign(Core.migrate(raw[k]), { id: k });
      });
      const dirty0 = new Set(this.dirtyRead()),
        kept0 = this.keptRead();
      let co = {};
      try {
        co = JSON.parse(localStorage.getItem(this.lsKey + ":co") || "{}") || {};
      } catch (e) {
        co = {};
      }
      Object.keys(co).forEach((k) => {
        const x = co[k];
        if (!x || !x.e || !x.o || out[k]) return;
        this.owner.set(k, x.o);
        out[k] = Object.assign(Core.migrate(x.e), { id: k });
      });
      /* つながったときのつき合わせに使う「サーバーにあると最後に分かっている形」(12/25):
         まだ送っていない変更が無い試合は、この端末の控えがそのままサーバーの形。ある試合は、変え始めたときに残した形 */
      Object.keys(out).forEach((k) => {
        if (kept0[k]) this.base.set(k, Object.assign(Core.migrate(clone(kept0[k])), { id: k }));
        else if (!dirty0.has(k)) this.base.set(k, clone(out[k]));
      });
      return out;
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
          let co = {};
          try {
            co = JSON.parse(localStorage.getItem(this.lsKey + ":co") || "{}") || {};
          } catch (x) {
            co = {};
          }
          const kept = this.keptRead(),
            clashAt = [],
            redo = [];
          const K = (x) => Core.structKey(Object.assign(Core.migrate(clone(x)), { id: x.id }));
          dirty.forEach((id) => {
            // ほかの顧問・コーチの練習試合は、控え(:co)の持ち主が今も同じときだけ
            const fo = this.owner.has(id);
            if (fo && !(co[id] && co[id].e && co[id].o === this.owner.get(id))) return;
            const l = fo ? co[id].e : local[id];
            if (!l || (fo && !out[id])) return;
            const L = Object.assign(Core.migrate(l), { id });
            if (!out[id]) {
              out[id] = L; // この端末で作って、まだ一度も送っていない
              this.resume.push(id);
              return;
            }
            const S = out[id],
              B0 = kept[id] ? Object.assign(Core.migrate(clone(kept[id])), { id }) : null;
            if (B0) {
              /* 変え始めたときの形(B0)とサーバー(S)・この端末(L)をつき合わせる(12/25)。
                 前は保存の時刻だけで「どちらか片方」をまるごと使っていたので、電波がないあいだに選手・審判・ほかの端末が入れた点数か、
                 この端末で入れた点数のどちらかが消えていた */
              if (K(S) === K(B0)) {
                const clashes = [];
                Core.mergeShared(L, S, B0, clashes);
                if (clashes.length) clashAt.push([id, clashes]);
                try {
                  const me = App.myKey();
                  L.ms = Object.assign({}, S.ms || {}, L.ms && L.ms[me] !== undefined ? { [me]: L.ms[me] } : {});
                } catch (x) {}
                out[id] = L;
              } else {
                const M = clone(S);
                Core.mergeShared(M, L, B0); // こちらで入れた点数などは残す
                if (K(L) !== K(B0)) redo.push(id);
                out[id] = M;
              }
              this.resume.push(id);
            } else if ((l.updatedAt || 0) > (S.updatedAt || 0)) {
              // 変え始めたときの形が無い(前の版で残った印): 今までどおり、新しいほう
              out[id] = L;
              this.resume.push(id);
            }
          });
          if (clashAt.length || redo.length)
            setTimeout(() => {
              if (clashAt.length && events[clashAt[0][0]]) clashToast(events[clashAt[0][0]], clashAt[0][1]);
              if (redo.length) toast("電波がないあいだに、ほかの端末で組み合わせや設定が変わっていたので、最新にしました。入れた点数は残しています。名前や組み合わせの変更は、もう一度やり直してください", 8000);
            }, 900);
          if (this.resume.length)
            setTimeout(() => this.resume.forEach((id) => events[id] && (this.pending.set(id, events[id].updatedAt), this.flush(id))), 300);
          else this.dirtyWrite([]);
          return out;
        } catch (e) {
          if (this.cloud && netErr(e)) {
            this.offline = true;
            setTimeout(() => {
              setSave("offline");
              toast("電波がないので、この端末の控えで開きました。入力した分は、つながったら自動で送ります", 6000);
            }, 400);
            this.watchNet();
            return this.loadOffline();
          }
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
      // 送り終わった試合の「変え始めたときの形」も消す
      const k = this.keptRead(),
        left = Object.keys(k).filter((id) => !ids.includes(id));
      if (left.length) {
        left.forEach((id) => delete k[id]);
        this.keptWrite(k);
      }
    },
    /* まだ送っていない変更がある試合ごとに、変え始めたときの「サーバーにあると最後に分かっている形」(12/25)。
       開き直してからつながったとき、これとサーバーの最新・この端末の分をつき合わせて、だれの点数も消さない */
    keptKey() {
      return this.lsKey + ":base";
    },
    keptRead() {
      try {
        return JSON.parse(localStorage.getItem(this.keptKey()) || "{}") || {};
      } catch (e) {
        return {};
      }
    },
    keptWrite(k) {
      try {
        if (Object.keys(k).length) localStorage.setItem(this.keptKey(), JSON.stringify(k));
        else localStorage.removeItem(this.keptKey());
      } catch (e) {}
    },
    keep(id) {
      if (!this.cloud || !this.base.has(id)) return;
      const k = this.keptRead();
      if (k[id]) return;
      k[id] = this.base.get(id);
      this.keptWrite(k);
    },
    save(e) {
      e.updatedAt = Date.now();
      App.freshSaved(e);
      this.lsWrite();
      if (!this.db) {
        setSave("local");
        return;
      }
      {
        this.keep(e.id);
        const d = this.dirtyRead();
        if (!d.includes(e.id)) this.dirtyWrite(d.concat(e.id));
      }
      const stamp = e.updatedAt;
      this.pending.set(e.id, stamp);
      this.gen.set(e.id, (this.gen.get(e.id) || 0) + 1);
      if (this.offline) {
        setSave("offline");
        return;
      }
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
        const clashes = []; // 同じ試合の点数を、ほかの人が先に入れていた(知らせは「点数が届きました」より後に出す)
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
                const snap0 = App.tkScoreSnap && cur.taikai && !cur.tkShell ? App.tkScoreSnap(cur) : null;
                const psnap0 = App.pScoreSnap && cur.mode === "practice" ? App.pScoreSnap(cur) : null;
                if (K(S) === K(B)) {
                  if (Core.mergeShared(cur, S, B, clashes)) this.lsWrite();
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
                if (snap0 && App.tkScoreArrived) App.tkScoreArrived(id, snap0);
                if (psnap0 && App.pScoreArrived) App.pScoreArrived(id, psnap0);
                if (clashes.length) clashToast(cur, clashes.splice(0));
                render();
              } else if (!snap.exists && owner) {
                // 主催が消したか、外された
                const msg = goneMsg(events[id]);
                delete events[id];
                this.owner.delete(id);
                this.pending.delete(id);
                if (currentId === id) {
                  currentId = null;
                  ui.view = "home";
                }
                render();
                goneToast(msg);
                return;
              }
            } catch (x) {}
          }
          const sent = clone(cur);
          if (App.tkScoreMine) App.tkScoreMine(sent);
          if (App.pScoreMine) App.pScoreMine(sent);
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
        } else if (wrote) {
          // 送っているあいだに、また変えた: 「変え始めたときの形」は、いま送った形にする(自分の前の点数を、ほかの人の分と見まちがえないように)
          const k = this.keptRead();
          k[id] = this.base.get(id);
          this.keptWrite(k);
        }
        setSave(this.pending.size ? "saving" : "saved");
      } catch (err) {
        if (this.cloud && netErr(err)) {
          // 電波がない: 印(dirty)と送る予定(pending)は残して、つながったら送る
          if (saveState !== "offline") toast("電波がありません。入力した分はこの端末に残して、つながったら自動で送ります", 5000);
          setSave("offline");
          this.watchNet();
        } else {
          this.pending.delete(id);
          setSave("error");
          toast("保存できませんでした。この端末には残っています");
        }
      } finally {
        this.writing.delete(id);
      }
    },
    /* つながったら送る: online の知らせと、念のため 15秒ごとの確かめ */
    watchNet() {
      if (this.netTimer) return;
      const tick = () => {
        if (typeof navigator !== "undefined" && navigator.onLine === false) return;
        if (this.offline || this.pending.size || saveState === "offline") this.reconnect();
      };
      addEventListener("online", tick);
      this.netTimer = setInterval(tick, 15000);
    },
    async reconnect() {
      if (this.reconnecting || !this.db) return;
      this.reconnecting = true;
      try {
        if (this.offline) {
          // 電波がないまま開いていた: サーバーの最新を読んで、この端末で変えた分(新しいほう)をあとから送る
          const keep = currentId;
          try {
            await this.db.collection("events").get();
          } catch (e) {
            return; // まだつながらない
          }
          this.offline = false;
          this.owner.clear();
          const out = await this.loadAll();
          if (this.offline) return;
          if (ui.fresh && events[ui.fresh]) out[ui.fresh] = events[ui.fresh]; // 作ったばかりで、まだ保存していない試合
          events = out;
          if (keep && !events[keep]) {
            currentId = null;
            ui.view = "home";
          }
          this.watchForeign();
          render();
          setSave(this.resume && this.resume.length ? "saving" : "saved");
          toast("つながりました。最新にしました");
          return;
        }
        const ids = new Set(this.dirtyRead());
        this.pending.forEach((st, id) => ids.add(id));
        let any = false;
        ids.forEach((id) => {
          if (!events[id]) return;
          any = true;
          if (!this.pending.has(id)) this.pending.set(id, events[id].updatedAt);
          clearTimeout(this.timers.get(id));
          if (!this.writing.has(id)) this.flush(id);
        });
        if (!any && saveState === "offline") setSave("saved");
        // 電波がないあいだにほかの人が変えた分も読み直す
        Object.keys(events).forEach((id) => this.refresh(id));
      } finally {
        this.reconnecting = false;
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
        toast("消したことを保存できませんでした");
      }
    },
    /* サーバーから読んだ形を画面に入れる。こちらが新しければ、選手が入れた点数・コートだけ取り込む。入れたら true */
    apply(id, d, rev) {
      /* 新しいか古いかは、わかるときは版番号(rev。サーバーが数える)で決める(12/25)。
         保存の時刻(updatedAt)は端末の時計なので、時計が遅れた端末の変更を「古い」とみなして、画面に入れずに上書きしていた */
      const known = this.rev.get(id);
      const newer = rev != null && known != null ? rev >= known : null;
      if (newer === false) return false; // 遅れて届いた古い知らせ
      if (rev != null) this.rev.set(id, rev);
      const prev = this.base.get(id);
      let changed = false;
      // 大会の実施種目: ほかの端末(審判・ほかの先生)から点数が届いたら知らせる。比べるため、今の点数を写しておく
      const snap = App.tkScoreSnap && events[id] && events[id].taikai && !events[id].tkShell ? App.tkScoreSnap(events[id]) : null;
      const psnap = App.pScoreSnap && events[id] && events[id].mode === "practice" ? App.pScoreSnap(events[id]) : null;
      try {
        return this.apply2(id, d, prev, changed, newer);
      } finally {
        if (snap && events[id] && App.tkScoreArrived) App.tkScoreArrived(id, snap);
        if (psnap && events[id] && App.pScoreArrived) App.pScoreArrived(id, psnap);
      }
    },
    apply2(id, d, prev, changed, newer) {
      if (!events[id] || (newer != null ? newer : (d.updatedAt || 0) >= (events[id].updatedAt || 0))) {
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
              const msg = goneMsg(events[id]);
              delete events[id];
              this.owner.delete(id);
              if (currentId === id) {
                currentId = null;
                ui.view = "home";
              }
              goneToast(msg);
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
      let tick = 0;
      setInterval(() => {
        if (document.visibilityState === "hidden") return;
        this.owner.forEach((o, id) => this.refresh(id));
        // 大会運営の共同開催: 1分ごとに、ほかの先生が追加した実施種目を探す
        if (++tick % 4 === 0 && [...this.owner.keys()].some((id) => events[id] && events[id].tkShell)) this.pullForeignNew();
      }, 15000);
    },
    /* 大会運営の共同開催: 大会(入れ物)に入っていると、実施種目もサーバー側で入れてもらえる。
       まだこの端末の一覧にない種目(あとから追加された種目など)を読み込む */
    async pullForeignNew() {
      if (!this.db || !this.cloud) return;
      try {
        const me = this.db.uid,
          snap = await this.db.collection("events").get();
        let added = false;
        for (const d of snap.docs) {
          if (!d.exists || !me || !d.owner || d.owner === me || events[d.id]) continue;
          const nd = Object.assign(Core.migrate(d.data()), { id: d.id });
          this.owner.set(d.id, d.owner);
          if (d.rev != null) this.rev.set(d.id, d.rev);
          this.base.set(d.id, clone(nd));
          events[d.id] = nd;
          if (this.db.watch) this.db.watch(d.id, d.owner);
          added = true;
        }
        if (added) render();
      } catch (e) {}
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
        if (d.tkShell) this.pullForeignNew();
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
      offline: ["is-offline", "電波なし(あとで送ります)"],
    };
    const [c, l] = m[saveState] || m.saved;
    return `<span id="save-state" class="save-state ${esc(c)}">${l}</span>`;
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
  /* 「届いた点数」(選手・ほかの端末から入った点数)の控え。練習試合(sfx "-p")と大会運営(sfx "")で同じしくみ
     - mine: このブラウザ(ほかのタブも)で保存した点数。サーバーから戻ってきても「届いた」に数えない(1試合12件まで)
     - log: 届いた点数の一覧(新しい順に60件まで) */
  App.scoreInbox = (sfx) => {
    const MK = (id) => "nico-inmine" + sfx + ":" + id,
      LK = (id) => "nico-inlog" + sfx + ":" + id;
    const mineRead = (id) => {
      try {
        return JSON.parse(localStorage.getItem(MK(id)) || "{}") || {};
      } catch (x) {
        return {};
      }
    };
    const remember = (id, s) => {
      const M = mineRead(id);
      let ch = false;
      Object.keys(s).forEach((k) => {
        const L = M[k] || [];
        if (L.includes(s[k])) return;
        L.push(s[k]);
        M[k] = L.slice(-12);
        ch = true;
      });
      if (!ch) return;
      try {
        localStorage.setItem(MK(id), JSON.stringify(M));
      } catch (x) {}
    };
    const logRead = (id) => {
      try {
        return JSON.parse(localStorage.getItem(LK(id)) || "[]");
      } catch (x) {
        return [];
      }
    };
    const logWrite = (id, L) => {
      try {
        localStorage.setItem(LK(id), JSON.stringify(L.slice(0, 60)));
      } catch (x) {}
    };
    return { mineRead, remember, logRead, logWrite };
  };
