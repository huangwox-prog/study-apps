/* ============================================================
   にこシステム ログインとクラウド保存 (cloud) — 公開ページ(GitHub Pages)だけで使う
   - SUPABASE_URL と SUPABASE_ANON_KEY が空のあいだは何もしない(今までどおりこの端末に保存)
   - 入れると、ログインしないと使えなくなり、データは Supabase の events 表に保存される
   - claude.ai 版には入れない(build で外している)
   ============================================================ */
(() => {
  "use strict";
  /* ここに Supabase の「Project URL」と「anon public」キーを貼る。
   anon キーは公開してよいキー(表ごとの RLS で守る)。service_role キーは絶対に貼らない */
  const SUPABASE_URL = "https://wcpksigsukcpljazeomp.supabase.co";
  const SUPABASE_ANON_KEY = "sb_publishable_L9oVlsQcfcsvBp7u6igWlw_-dNfnobY";
  /* true のあいだは、ログイン画面に「ログインせずに使う」を出す(今までの使い方。データはその端末だけ)。
   前から使っている人が締め出されないようにするための一時的な入口。有料だけにするときに false にする */
  const ALLOW_GUEST = true;
  /* 有料会員の申し込み・解約の画面を出すか。特商法の表示などがそろうまでは false。
   テストするときだけ、URL に ?billing=1 を付けて開いているあいだだけ出る(端末には覚えない。2026-12-24 にしださんの指示で変更) */
  const BILLING_ON = false;
  /* ロボットによる大量登録を防ぐ確認(Cloudflare Turnstile)。Cloudflare の「サイトキー」(公開してよい方)を貼る。
   空のあいだは出さない。貼ったら Supabase の Authentication → Attack Protection でも Turnstile をオンにして、秘密キーを入れる */
  const TURNSTILE_SITE_KEY = "0x4AAAAAAGfm-bXrFXTM5b0i";
  const GUEST_KEY = "clear-guest";
  /* ログインせずに作ったデータを「アカウントに取り込む」案内は、ログインせずに使っていた人が
     自分で「ログイン・新規登録」を押したときだけ出す(共用の iPad で、次にログインした別の先生に出さないため)。
     押した時刻を入れておき、1日たったら出さない */
  const IMPORT_WANT_KEY = "nico-import-want";
  /* はじめて開いたときは、ログインの画面ではなく はじめの画面(ログインせずに使う)を出す(12/25 しださんの指示)。
     ログインの画面を出すのは、自分で「ログイン・新規登録」を押したときとログアウトしたときだけ。
     そのしるし。タブを閉じると消える(sessionStorage)ので、次に開いたときは またはじめの画面から */
  const WANT_LOGIN_KEY = "nico-want-login";
  const wantLoginOnce = () => {
    try {
      const v = sessionStorage.getItem(WANT_LOGIN_KEY) === "1";
      sessionStorage.removeItem(WANT_LOGIN_KEY);
      return v;
    } catch (e) {
      return false;
    }
  };
  const askLoginNext = () => {
    try {
      sessionStorage.setItem(WANT_LOGIN_KEY, "1");
    } catch (e) {}
  };
  const IMPORT_WANT_MS = 24 * 60 * 60 * 1000;
  /* この端末に残している、そのアカウントの控え(試合・名簿・まだ送っていない変更・チャットの既読など)を消す。
     ログアウトとアカウント削除のとき。キーには必ずアカウント番号(uuid)が入っている */
  function wipeLocal(id) {
    if (!id) return;
    try {
      const evIds = new Set();
      const LS = "arca-league-v1";
      [LS + ":" + id, LS + ":" + id + ":co"].forEach((k) => {
        try {
          const m = JSON.parse(localStorage.getItem(k) || "{}") || {};
          Object.keys(m).forEach((x) => evIds.add(x.split("/").pop()));
        } catch (e) {}
      });
      const tids = new Set();
      [LS + ":" + id].forEach((k) => {
        try {
          const m = JSON.parse(localStorage.getItem(k) || "{}") || {};
          Object.values(m).forEach((v) => v && v.taikai && v.taikai.id && tids.add(String(v.taikai.id)));
        } catch (e) {}
      });
      Object.keys(localStorage)
        .filter((k) => {
          if (k.includes(":" + id)) return true;
          const m = /^nico-in(?:log|mine)(?:-p)?:(.+)$/.exec(k);
          return !!(m && (evIds.has(m[1]) || tids.has(m[1])));
        })
        .forEach((k) => localStorage.removeItem(k));
    } catch (e) {}
    // 大会の「前の状態に戻す」の控え(app-undo.js)
    try {
      indexedDB.deleteDatabase("nico-undo:arca-league-v1:" + id);
    } catch (e) {}
  }

  const esc = Core.esc;
  const inClaude = !!(window.claude && typeof window.claude.use === "function");
  const here = () => location.origin + location.pathname;
  /* 顧問・コーチ用コードのQRから来て新規登録したとき: 確認メールのリンクにもコードを付けて、開いたあと参加の画面を出す */
  const coachQ = () => {
    const c = (window.App && window.App.coachPend && window.App.coachPend()) || "";
    return /^\d{8}$/.test(c) ? "?coach=" + c + (window.NICO_STAY ? "&school=1" : "") : "";
  };

  const CSS = `
.auth-wrap{min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:24px 16px}
.auth-card{width:100%;max-width:420px;display:flex;flex-direction:column;gap:14px}
.auth-card h2{margin:0;font-size:1.4rem;letter-spacing:-.02em}
.auth-card .btn{width:100%}
.auth-brand{display:flex;align-items:center;gap:8px;font-weight:800;letter-spacing:.06em}
.auth-links{display:flex;flex-wrap:wrap;gap:6px 14px;justify-content:center}
.auth-msg{font-size:.86rem;padding:8px 12px;border-radius:18px;background:var(--surface-soft);color:var(--text-secondary)}
.auth-msg.err{background:var(--error-soft);color:var(--error)}.auth-msg.ok{background:var(--success-soft);color:var(--success)}.auth-msg.coach{background:var(--accent-soft);color:var(--accent)}
.auth-guest{display:flex;flex-direction:column;gap:6px;text-align:center}.auth-guest .btn{min-height:48px;font-size:1rem;white-space:normal;background:var(--accent-soft);color:var(--accent);border:1px solid var(--accent)}.auth-guest .btn:hover{background:var(--accent);color:var(--accent-text)}.auth-card .input{border-width:1.5px;border-color:var(--text-tertiary);border-color:color-mix(in srgb,var(--text-tertiary) 55%,transparent)}.auth-card .input:hover{border-color:var(--text-tertiary)}.auth-card .input:focus{border-color:var(--accent)}.auth-guest-note{font-size:.84rem;line-height:1.6;color:var(--text-secondary)}.auth-pjoin{display:flex;flex-direction:column;gap:8px;text-align:center;margin-top:6px;padding:12px 14px;border:1px solid color-mix(in srgb,var(--success) 50%,transparent);border-radius:18px;background:var(--success-soft)}.auth-pjoin>b{font-size:1rem;color:var(--success)}.auth-pjoin-row{display:flex;gap:8px}.auth-card .auth-pjoin-row .input{flex:1 1 auto;width:100%;min-width:0;min-height:46px;text-align:center;font-size:1.2rem;letter-spacing:.12em;font-variant-numeric:tabular-nums;border-color:color-mix(in srgb,var(--success) 45%,transparent)}.auth-card .auth-pjoin-row .input:focus{border-color:var(--success)}.auth-card .auth-pjoin-row .btn{flex:0 0 auto;width:auto;min-height:46px;padding:0 20px;background:var(--success);color:#fff;border:1px solid var(--success)}.auth-pjoin-row .btn:hover{filter:brightness(1.08)}.auth-pjoin .auth-msg{margin:0;text-align:left}.auth-cap-wait{opacity:.55;cursor:wait}.auth-or{display:flex;align-items:center;gap:10px;margin:2px 0;font-size:.8rem;color:var(--text-tertiary)}.auth-or::before,.auth-or::after{content:"";flex:1;border-top:1px solid var(--hairline)}
.auth-tag{margin:-4px 0 4px;text-align:center;font-size:.86rem;color:var(--text-secondary);line-height:1.6}.auth-tag a{margin-left:4px;white-space:nowrap}
.auth-legal{display:flex;flex-wrap:wrap;justify-content:center;gap:4px 14px;margin:6px 0 0;font-size:.78rem}.auth-legal a{color:var(--text-tertiary)}
.account-box{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;margin-top:8px}
.auth-cap{display:flex;justify-content:center;min-height:65px}
`;

  /* Supabase のエラーを日本語に */
  function jaError(err) {
    const m = String((err && (err.message || err.error_description)) || err || "");
    if (/captcha/i.test(m)) return "ロボットでないかの確認がうまくいきませんでした。少し待ってからもう一度押してください";
    if (/Invalid login credentials/i.test(m)) return "メールアドレスかパスワードが違います";
    if (/Email not confirmed/i.test(m)) return "メールの確認がまだです。届いたメールのリンクを押してください";
    if (/already registered|already been registered|User already exists/i.test(m))
      return "このメールアドレスはもう登録されています。ログインしてください";
    if (/Password should be at least/i.test(m)) return "パスワードは8文字以上にしてください";
    if (/weak|pwned/i.test(m)) return "このパスワードは弱すぎます。別のものにしてください";
    if (/rate limit|too many/i.test(m)) return "短い時間に何度も送られました。少し待ってからやり直してください";
    if (/invalid.*email|Unable to validate email/i.test(m)) return "メールアドレスの形が正しくありません";
    if (/Failed to fetch|NetworkError|network/i.test(m)) return "つながりませんでした。電波の状態を確かめてください";
    if (/same.*password|different from the old/i.test(m)) return "前と同じパスワードは使えません";
    return "うまくいきませんでした(" + m + ")";
  }

  /* Store が使う形(collection / doc / get / set / delete / onSnapshot)で Supabase の表を読み書きする */
  /* 電波がないときだけ: この端末に残っている前回のログイン(期限切れでも、ユーザーが分かれば控えで開ける) */
  function offlineSession() {
    if (typeof navigator === "undefined" || navigator.onLine !== false) return null;
    try {
      const ref = new URL(SUPABASE_URL).hostname.split(".")[0];
      const v = JSON.parse(localStorage.getItem("sb-" + ref + "-auth-token") || "null");
      const ses = v && (v.currentSession || v);
      return ses && ses.user && ses.user.id ? ses : null;
    } catch (e) {
      return null;
    }
  }
  function makeDb(client, uid) {
    /* events は、自分の行と、顧問・コーチとして入っている行が読める(RLS)。owner = その行の持ち主 */
    const isEv = (t) => t === "events";
    /* 共同開催の SQL(cohost.sql)をまだ流していないときは rev の列が無い。そのときは前と同じ読み方にもどす */
    let hasRev = true;
    const noCol = (error) => error && (error.code === "42703" || /column .*rev/i.test(error.message || ""));
    const cols = (table) => (isEv(table) ? (hasRev ? "id,data,rev,user_id" : "id,data,user_id") : "id,data");
    const fetchRow = async (table, id, owner = uid) => {
      const go = () => client.from(table).select(cols(table)).eq("user_id", owner).eq("id", id).maybeSingle();
      let { data, error } = await go();
      if (noCol(error) && hasRev) {
        hasRev = false;
        ({ data, error } = await go());
      }
      if (error) throw error;
      return data;
    };
    const subscribed = new Set();
    const api = {
      watch() {},
      uid,
      client,
      collection(table) {
        return {
          async get() {
            const go = () => {
              let qy = client.from(table).select(cols(table));
              if (!isEv(table)) qy = qy.eq("user_id", uid);
              return qy;
            };
            let { data, error } = await go();
            if (noCol(error) && hasRev) {
              hasRev = false;
              ({ data, error } = await go());
            }
            if (error) throw error;
            return {
              docs: (data || []).map((r) => ({
                id: r.id,
                exists: true,
                rev: r.rev,
                owner: r.user_id || uid,
                data: () => r.data,
              })),
            };
          },
          doc(id, owner = uid) {
            return {
              async get() {
                const r = await fetchRow(table, id, owner);
                return { exists: !!r, rev: r ? r.rev : null, data: () => (r ? r.data : undefined) };
              },
              /* rev を渡すと「その版のままなら書く」。ほかの人が先に書いていたら { ok:false } */
              async set(obj, opt = {}) {
                const now = new Date().toISOString();
                if ((opt.rev != null && hasRev) || owner !== uid) {
                  const { data, error } = await client
                    .from(table)
                    .update({ data: obj, updated_at: now })
                    .eq("user_id", owner)
                    .eq("id", id)
                    .eq("rev", opt.rev == null ? -1 : opt.rev)
                    .select("rev");
                  if (error) throw error;
                  const row = (data || [])[0];
                  if (row) return { ok: true, rev: row.rev };
                  if (owner !== uid) return { ok: false };
                  // 自分の行がまだ無い(消したあと等)ときだけ、新しく作る
                  const cur = await fetchRow(table, id);
                  if (cur) return { ok: false };
                }
                const { error } = await client
                  .from(table)
                  .upsert({ user_id: uid, id, data: obj, updated_at: now }, { onConflict: "user_id,id" });
                if (error) throw error;
                const r = isEv(table) ? await fetchRow(table, id) : null;
                return { ok: true, rev: r ? r.rev : null };
              },
              async delete() {
                const { error } = await client.from(table).delete().eq("user_id", uid).eq("id", id);
                if (error) throw error;
              },
            };
          },
          /* ほかの端末・ほかの顧問・コーチが変えたら、こちらにも映す。大きいデータは通知に中身が載らないことがあるので、そのときは読み直す */
          onSnapshot(cb, onErr) {
            const send = async (type, row) => {
              if (!row || !row.id) return;
              let data = row.data,
                rev = row.rev;
              const owner = row.user_id || uid;
              if (type !== "removed" && (data === undefined || data === null)) {
                try {
                  const r = await fetchRow(table, row.id, owner);
                  if (!r) return;
                  data = r.data;
                  rev = r.rev;
                } catch (e) {
                  return;
                }
              }
              cb({ docChanges: () => [{ type, doc: { id: row.id, owner, rev, data: () => data } }] });
            };
            client
              .channel("clear-" + table + "-" + uid)
              .on("postgres_changes", { event: "INSERT", schema: "public", table, filter: "user_id=eq." + uid }, (p) =>
                send("added", p.new)
              )
              .on("postgres_changes", { event: "UPDATE", schema: "public", table, filter: "user_id=eq." + uid }, (p) =>
                send("modified", p.new)
              )
              // 削除の通知は絞り込みが効かないので、自分の行かどうかをここで確かめる
              .on("postgres_changes", { event: "DELETE", schema: "public", table }, (p) => {
                if (p.old && p.old.user_id === uid) send("removed", p.old);
              })
              .subscribe((status) => {
                if (status === "CHANNEL_ERROR" && onErr) onErr();
              });
            /* ほかの顧問・コーチの練習試合(顧問・コーチとして入っているもの)も見張る */
            api.watch = (id, owner) => {
              const k = owner + "/" + id;
              if (owner === uid || subscribed.has(k)) return;
              subscribed.add(k);
              client
                .channel("clear-co-" + k)
                .on("postgres_changes", { event: "UPDATE", schema: "public", table, filter: "id=eq." + id }, (p) => {
                  if (p.new && p.new.user_id === owner) send("modified", p.new);
                })
                .subscribe();
            };
          },
        };
      },
      async rpc(fn, args) {
        const { data, error } = await client.rpc(fn, args || {});
        if (error) throw error;
        return data;
      },
    };
    return api;
  }

  const Cloud = (window.Cloud = {
    configured: !inClaude && !!(SUPABASE_URL && SUPABASE_ANON_KEY),
    allowGuest: ALLOW_GUEST,
    client: null,
    user: null,
    profile: null,
    guest: false,
    isGuestSaved() {
      try {
        return localStorage.getItem(GUEST_KEY) === "1";
      } catch (e) {
        return false;
      }
    },
    /* ログインせずに使う人が、ホームからログインに切り替える */
    goLogin() {
      try {
        localStorage.removeItem(GUEST_KEY);
        localStorage.setItem(IMPORT_WANT_KEY, String(Date.now()));
      } catch (e) {}
      askLoginNext();
      location.reload();
    },
    /* ログイン前のデータの取り込みを案内してよいか(ログインせずに使っていた人が、自分でログインに切り替えたときだけ) */
    importWanted() {
      try {
        const t = parseInt(localStorage.getItem(IMPORT_WANT_KEY), 10) || 0;
        return t > 0 && Date.now() - t < IMPORT_WANT_MS;
      } catch (e) {
        return false;
      }
    },
    importDone() {
      try {
        localStorage.removeItem(IMPORT_WANT_KEY);
      } catch (e) {}
    },

    /* ログインが済むまで待って、Store 用の db を返す。使えないときは null(この端末に保存) */
    async start() {
      if (!this.configured) return null;
      if (!window.supabase || typeof window.supabase.createClient !== "function") return null; // 部品を読めなかった(電波なしなど)
      const st = document.createElement("style");
      st.textContent = CSS;
      document.head.appendChild(st);
      const client = (this.client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
      }));
      let recovering = /type=recovery/.test(location.hash);
      /* メールのリンクの失敗(#error=...&error_code=otp_expired など) */
      const linkErr = /[#&?]error(_code|_description)?=/.test(location.hash + location.search)
        ? decodeURIComponent((location.hash + location.search).replace(/\+/g, " "))
        : "";
      // 生徒用(?code=… か #join)は、ログインなしで生徒用ページだけを開く。顧問・コーチの画面には進まない
      // 審判用(?ref=…)は、ログインなしで審判用ページだけを開く
      // Web申込(?entry=…)・監督用(?order=…)も、ログインなしでそのページだけを開く
      for (const P of [window.Entry, window.Order]) {
        const w = P ? P.wanted() : null;
        if (w) {
          P.open(w);
          return new Promise(() => {});
        }
      }
      const ref = window.Ref ? window.Ref.wanted() : null;
      if (ref) {
        window.Ref.open(ref);
        return new Promise(() => {});
      }
      // 見るだけの試合(はじめの画面の「選手コードで見た試合」から開いた)を、読み込み直したとき。#seen と、このタブの控えがあるときだけ
      const seen = window.Share && window.Share.seenWanted ? window.Share.seenWanted() : null;
      if (seen) {
        window.Share.openSeen(seen.owner, seen.event);
        return new Promise(() => {});
      }
      const join = window.Share ? window.Share.wanted() : null;
      if (join !== null) {
        window.Share.open(join);
        return new Promise(() => {});
      }
      return new Promise((resolve) => {
        let done = false;
        /* ログインしていないときに最初に出す画面: ふだんは はじめの画面(ログインせずに使う)。
           自分で「ログイン・新規登録」を押した/ログアウトした直後だけ ログインの画面 */
        const firstScreen = (wantLogin) => (ALLOW_GUEST && !wantLogin ? UI.guest() : UI.show("login"));
        UI.guest = () => {
          if (done) return;
          done = true;
          this.guest = true;
          try {
            localStorage.setItem(GUEST_KEY, "1");
          } catch (e) {}
          resolve(null);
        };
        const finish = (session) => {
          if (done || !session) return;
          done = true;
          this.user = session.user;
          if (/type=(signup|email)/.test(location.hash))
            setTimeout(() => window.App && App.toast && App.toast("メールの確認が終わりました。ログインしています"), 900);
          if (location.hash && /access_token|type=/.test(location.hash))
            history.replaceState(null, "", here() + location.search);
          resolve(makeDb(client, session.user.id));
          /* 使った日を1日1回だけ記録する(しだの管理画面用、2026-12-29)。人と日だけ。関数がまだないとき・失敗したときは何もしない */
          try {
            const k = "nico-active-day", today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10), v = session.user.id + ":" + today;
            if (localStorage.getItem(k) !== v)
              client.rpc("touch_active").then((r) => { if (r && !r.error) localStorage.setItem(k, v); }, () => {});
          } catch (e) {}
          /* 先生が画面を使っている分数(しだの管理画面用、2026-12-29)。画面が見えていて、3分以内に触ったときだけ1分ずつ数える。
             5分たまったときと画面を離れたときに送る(1回10分まで)。関数がまだないとき・失敗したときは数えた分を捨てる */
          try {
            if (!window.__nicoMin) {
              window.__nicoMin = 1;
              let last = Date.now(), n = 0;
              const touch = () => { last = Date.now(); };
              ["pointerdown", "keydown", "touchstart", "wheel", "scroll"].forEach((ev) => addEventListener(ev, touch, { passive: true, capture: true }));
              const send = () => {
                if (n <= 0) return;
                const m = Math.min(10, n);
                n -= m;
                client.rpc("add_minutes", { p_min: m }).then((r) => { if (r && r.error) n = 0; }, () => {});
              };
              setInterval(() => {
                if (document.visibilityState === "visible" && Date.now() - last < 180e3 && ++n >= 5) send();
              }, 60e3);
              document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") send(); });
            }
          } catch (e) {}
          // ニックネームは任意。あとで読んで、あれば上に出す(使い始めるのは止めない)
          this.loadProfile()
            .then(() => window.App && App.render && App.render())
            .catch(() => {});
          // Stripe の支払い画面から戻ってきたとき。会員の状態は Stripe の知らせで少し遅れて変わるので、何回か読み直す
          const bm = /[?&]billing=(done|cancel)\b/.exec(location.search);
          if (bm) {
            history.replaceState(null, "", here() + location.search.replace(/[?&]billing=(done|cancel)\b/, "").replace(/^&/, "?") + location.hash);
            const say = (t) => setTimeout(() => window.App && App.toast && App.toast(t), 900);
            if (bm[1] === "cancel") say("お申し込みは取り消しました(料金はかかっていません)");
            else {
              say("お申し込みありがとうございます。反映まで少し待ってください");
              let n = 0;
              const again = () =>
                this.loadProfile()
                  .then((p) => {
                    window.App && App.render && App.render();
                    if (p && p.is_subscribed) window.App && App.toast && App.toast("有料会員になりました");
                    else if (++n < 8) setTimeout(again, 2500);
                  })
                  .catch(() => {});
              setTimeout(again, 2000);
            }
          }
        };
        client.auth.onAuthStateChange((event, session) => {
          // この中で Supabase の別の呼び出しを待つと止まることがあるので、次の順番に回す
          setTimeout(() => {
            if (event === "PASSWORD_RECOVERY") {
              recovering = true;
              UI.show("newpass");
              return;
            }
            if (event === "SIGNED_OUT") {
              if (done) location.reload();
              else UI.show("login");
              return;
            }
            if (session && !recovering) finish(session);
          }, 0);
        });
        client.auth
          .getSession()
          .then(({ data }) => {
            const wantLogin = wantLoginOnce();
            if (recovering) {
              UI.show("newpass");
              return;
            }
            if (data && data.session) finish(data.session);
            else if (offlineSession()) finish(offlineSession()); // 電波がないので確かめられない: 前回のログインのまま、この端末の控えで開く
            else if (linkErr) {
              /* メールのリンクが使えなかった(期限切れ・もう使った など)。黙ってゲストにしないで、わけを出す */
              history.replaceState(null, "", here() + location.search);
              UI.show(
                "login",
                /expired|invalid/i.test(linkErr)
                  ? "メールのリンクの期限が切れているか、もう使われています。登録がすんでいれば、そのままメールアドレスとパスワードでログインできます。すんでいなければ、もう一度「新規登録」をしてください。"
                  : "メールのリンクを開けませんでした。メールアドレスとパスワードでログインしてみてください。",
                "err"
              );
            } else if ((() => {
              try {
                const d = sessionStorage.getItem("nico-deleted");
                sessionStorage.removeItem("nico-deleted");
                return d;
              } catch (e) {
                return null;
              }
            })())
              UI.show("login", "アカウントを削除しました。これまでありがとうございました。", "ok");
            else {
              let want = false,
                fromLink = false;
              try {
                want = !!(sessionStorage.getItem("coach-want") || (window.App && window.App.coachPend && window.App.coachPend()));
                fromLink = !!(sessionStorage.getItem("coach-want") || sessionStorage.getItem("coach-code"));
              } catch (e) {}
              const guestSaved = ALLOW_GUEST && this.isGuestSaved();
              // 顧問・コーチ用コードの招待のリンクを開いたときは、前に「ログインせずに使う」を選んだ端末でも、先にログインの画面で案内する(12/24)。
              // 控え(2日)だけが残っているときは、いつもどおり開く(はじめの画面の上に招待の案内が出る)
              if (want && (fromLink || !guestSaved)) UI.show("login", COACH_MSG, "coach");
              else firstScreen(wantLogin); // ふだんは はじめの画面(前に「ログインせずに使う」を選んだ端末も、はじめての端末も)
            }
          })
          .catch(() => (offlineSession() ? finish(offlineSession()) : firstScreen(wantLoginOnce())));
      });
    },

    async signOut() {
      if (!this.client) return;
      const id = this.user && this.user.id;
      // この端末だけログアウトする(12/24)。前は「全部の端末」からログアウトしていて、スマホや共用のiPadでログアウトすると、
      // 先生のPCなど ほかの端末も1時間ほどあとに勝手にログアウトされていた
      try {
        await this.client.auth.signOut({ scope: "local" });
      } catch (e) {}
      // 電波がなくて上が失敗しても、この端末のログインは必ず消す(前の人のまま開かないように)
      try {
        await this.client.auth.signOut({ scope: "local" });
      } catch (e) {}
      try {
        const ref = new URL(SUPABASE_URL).hostname.split(".")[0];
        localStorage.removeItem("sb-" + ref + "-auth-token");
      } catch (e) {}
      wipeLocal(id); // 共用の iPad で、前の人の試合・名簿の控えが残らないように
      try {
        localStorage.removeItem(IMPORT_WANT_KEY);
      } catch (e) {}
      askLoginNext(); // ログアウトした直後は、次の人がログインできるようにログインの画面を出す
      location.reload();
    },

    /* 有料会員かどうか(Stripe をつないだあとで使う。今は読むだけ) */
    async loadProfile() {
      if (!this.client || !this.user) return null;
      const base = "is_subscribed,subscription_status,current_period_end,stripe_customer_id";
      // team.sql・cohost.sql をまだ流していないときは、その列なしで読む
      for (const c of [base + ",nickname,team", base + ",nickname", base]) {
        const { data, error } = await this.client.from("profiles").select(c).eq("id", this.user.id).maybeSingle();
        if (!error) {
          this.profile = data || null;
          return this.profile;
        }
        if (!(error.code === "42703" || /column/i.test(error.message || ""))) throw error;
      }
      return null;
    },
    /* 課金(Stripe)。申し込み・解約の画面を出すか */
    billingOn() {
      if (BILLING_ON) return true;
      try {
        // 前は ?billing=1 を一度開いた端末に印を残して、ずっと申し込みのボタンを出していた。その印は消す
        localStorage.removeItem("nico-billing-test");
        return /[?&]billing=1\b/.test(location.search);
      } catch (e) {
        return false;
      }
    },
    /* 有料会員になる: Stripe の支払い画面へ(supabase/functions/billing-checkout) */
    async startCheckout() {
      return this._billing("billing-checkout");
    },
    /* お支払い・解約の管理: Stripe のカスタマーポータルへ(supabase/functions/billing-portal) */
    async openPortal() {
      return this._billing("billing-portal");
    },
    async _billing(fn) {
      if (!this.client || !this.user) throw new Error("login");
      const { data, error } = await this.client.functions.invoke(fn, { body: {} });
      if (error) {
        let m = "";
        try {
          m = (await error.context.json()).error || "";
        } catch (e) {}
        throw new Error(m || error.message || "error");
      }
      if (!data || !data.url || !/^https:\/\/(checkout|billing)\.stripe\.com\//.test(data.url)) throw new Error("bad url");
      location.href = data.url;
    },
    /* 請求書払い(学校の経費・部費)と、領収書・請求書の一覧(supabase/functions/billing-invoice)
       action: "start"(請求書払いで申し込む)・"list"(一覧)・"name"(宛名を変える) */
    async billInvoice(action, extra) {
      if (!this.client || !this.user) throw new Error("login");
      const { data, error } = await this.client.functions.invoke("billing-invoice", { body: Object.assign({ action }, extra || {}) });
      if (error) {
        let m = "";
        try {
          m = (await error.context.json()).error || "";
        } catch (e) {}
        throw new Error(m || error.message || "error");
      }
      return data || {};
    },
    /* アカウントを削除する(supabase/functions/account-delete)。この端末の控えも消して、ログインの画面に戻る */
    async deleteAccount() {
      if (!this.client || !this.user) throw new Error("login");
      const id = this.user.id;
      const { error } = await this.client.functions.invoke("account-delete", { body: { confirm: "削除" } });
      if (error) {
        let m = "";
        try {
          m = (await error.context.json()).error || "";
        } catch (e) {}
        throw new Error(m || error.message || "error");
      }
      wipeLocal(id);
      try {
        sessionStorage.setItem("nico-deleted", "1");
      } catch (e) {}
      try {
        await this.client.auth.signOut({ scope: "local" });
      } catch (e) {}
      location.reload();
    },
    /* 顧問・コーチ用コードで参加したい(ログインのあと、コードを入れる画面を出す) */
    wantCoach() {
      try {
        sessionStorage.setItem("coach-want", "1");
      } catch (e) {}
    },
    nickname() {
      return (this.profile && this.profile.nickname) || "";
    },
    team() {
      return (this.profile && this.profile.team) || "";
    },
    async setNickname(name) {
      const nn = String(name || "").trim();
      const { error } = await this.client.rpc("set_nickname", { p_name: nn });
      if (error) throw error;
      this.profile = Object.assign({}, this.profile || {}, { nickname: nn });
      return nn;
    },
    /* アカウントの設定(ニックネーム・チーム・学校名) */
    async setProfile(nick, team) {
      const nn = String(nick || "").trim(),
        tm = String(team || "").trim();
      const { error } = await this.client.rpc("set_profile", { p_nick: nn, p_team: tm });
      if (error) {
        // team.sql をまだ流していない: ニックネームだけ保存する
        if (/set_profile|PGRST202|function/i.test((error.code || "") + (error.message || ""))) {
          await this.setNickname(nn);
          if (tm) throw new Error("no team");
          return;
        }
        throw error;
      }
      this.profile = Object.assign({}, this.profile || {}, { nickname: nn, team: tm || null });
    },
    /* 不具合・要望を送る(supabase/report.sql)。ログインしていなくても送れる */
    async sendReport(kind, body, page, contact) {
      const c = this.client;
      if (!c) throw new Error("offline");
      const { error } = await c.rpc("send_report", {
        p_kind: kind,
        p_body: String(body || "").slice(0, 2000),
        p_page: String(page || "").slice(0, 200),
        p_contact: String(contact || "").slice(0, 100),
        p_ua: String(navigator.userAgent || "").slice(0, 300),
      });
      if (error) throw error;
    },
  });

  /* ============ ログインの画面 ============ */
  const LEGAL = (location.hostname === "huangwox-prog.github.io" ? "https://huangwox-prog.github.io/study-apps/loveall/" : "https://nico-system.com/about/") /* 紹介ページ・規約: 前のアドレスで開いた人(学校のフィルター)は前の場所、ほかは nico-system.com/about/(12/26) */;
  const legalLinks = `<p class="auth-legal"><a href="${esc(LEGAL)}terms.html" target="_blank" rel="noopener">利用規約</a><a href="${esc(LEGAL)}privacy.html" target="_blank" rel="noopener">プライバシーポリシー</a><a href="${esc(LEGAL)}tokushoho.html" target="_blank" rel="noopener">特定商取引法に基づく表記</a></p>`;
  /* ログインせずに使う入口は、ログイン画面のいちばん上に大きく出す(はじめての先生が、登録の手間で離れないように) */
  /* 選手用コードの入口も、ログインせずに使うのすぐ下に同じ大きさで(8桁を入れて「入る」で、そのまま選手用画面へ。しだ 12/29) */
  const PJOIN = () =>
    window.Share
      ? `<div class="auth-pjoin"><b>選手用コードで参加</b><div class="auth-pjoin-row"><input class="input" name="pcode" inputmode="numeric" autocomplete="off" maxlength="8" pattern="[0-9]*" placeholder="00000000" aria-label="選手用コード(8桁)"><button type="button" class="btn" data-auth-pgo>入る</button></div>${UI.pjErr ? `<div class="auth-msg err" role="alert">${esc(UI.pjErr)}</div>` : ""}<span class="auth-guest-note">顧問・コーチから聞いた8桁の数字を入れてください。</span></div>`
      : "";
  const GUEST_TOP = () => `<div class="auth-guest"><button type="button" class="btn" data-auth-guest>ログインせずに使う</button><span class="auth-guest-note">登録なしで、すぐ使えます。データはこの端末に保存されます。あとからいつでもログインできます。</span></div>${PJOIN()}<div class="auth-or">または ログイン</div>`;
  /* 顧問・コーチ用の案内は青紫(選手用の緑と分ける。しだ 12/30) */
  const COACH_MSG =
    "顧問・コーチ用コードで参加するには、ログインしてください。はじめての方は「新規登録」から。ログインすると、コードを入れる画面が出ます。";
  const UI = {
    mode: "login",
    msg: "",
    msgKind: "",
    busy: false,
    email: "",
    guest: null,
    show(mode, msg = "", kind = "") {
      this.mode = mode;
      this.msg = msg;
      this.msgKind = kind;
      this.busy = false;
      this.pjErr = "";
      this.draw();
    },
    draw() {
      const app = document.getElementById("app");
      if (!app) return;
      const msg = this.msg ? `<div class="auth-msg ${esc(this.msgKind)}" role="alert">${esc(this.msg)}</div>` : "";
      const email = `<label class="field"><span>メールアドレス</span><input class="input" type="email" name="email" autocomplete="email" required value="${esc(this.email)}"></label>`;
      const pass = (ac, label = "パスワード") =>
        `<label class="field"><span>${label}</span><input class="input" type="password" name="password" autocomplete="${esc(ac)}" minlength="8" required></label>`;
      const nick = `<label class="field"><span>ニックネーム(いっしょに練習試合を開くほかの顧問・コーチに見えます)</span><input class="input" name="nick" maxlength="20" autocomplete="nickname" required placeholder="例: 山田" value="${esc(this.nick || "")}"></label>`;
      const dis = this.busy ? "disabled" : "";
      const link = (to, t) => `<button type="button" class="link-btn" data-auth-go="${esc(to)}">${t}</button>`;
      let body = "";
      const capBox = TURNSTILE_SITE_KEY ? `<div class="auth-cap" id="auth-cap"></div>` : "";
      this.captcha = "";
      if (this.mode === "login")
        body = `${ALLOW_GUEST ? GUEST_TOP() : "<h2>ログイン</h2>"}${msg}${email}${pass("current-password")}${capBox}<button class="btn ${ALLOW_GUEST ? "btn-secondary" : "btn-primary"}" type="submit" ${dis}>ログイン</button><div class="auth-links">${link("signup", "はじめての方(新規登録)")}${link("reset", "パスワードを忘れた")}</div><button type="button" class="btn btn-secondary" data-auth-coach>顧問・コーチ用コードで参加(共同開催)</button>`;
      else if (this.mode === "signup")
        body = `<h2>新規登録</h2>${msg}${nick}${email}${pass("new-password", "パスワード(8文字以上)")}<p class="faint" style="margin:0;font-size:.82rem">登録すると、利用規約とプライバシーポリシーに同意したことになります。</p>${capBox}<button class="btn btn-primary" type="submit" ${dis}>登録する</button><div class="auth-links">${link("login", "登録済みの方はログイン")}</div>`;
      else if (this.mode === "reset")
        body = `<h2>パスワードの再設定</h2>${msg}<p class="faint" style="margin:0">登録したメールアドレスに、再設定のリンクを送ります。</p>${email}${capBox}<button class="btn btn-primary" type="submit" ${dis}>リンクを送る</button><div class="auth-links">${link("login", "ログインに戻る")}</div>`;
      else if (this.mode === "newpass")
        body = `<h2>新しいパスワード</h2>${msg}${pass("new-password", "新しいパスワード(8文字以上)")}<button class="btn btn-primary" type="submit" ${dis}>変更してはじめる</button>`;
      else if (this.mode === "sent")
        body = `<h2>メールを送りました</h2>${msg}<div class="auth-links">${link("login", "ログインへ")}</div>`;
      app.innerHTML = `<div class="auth-wrap"><form class="card auth-card" id="auth-form" novalidate>
      <div class="auth-brand">${window.App && App.LOGO ? App.LOGO(80) : "<span>にこシステム</span>"}${window.App && App.trialBadge ? App.trialBadge() : ""}</div><p class="auth-tag">バドミントン部の顧問・コーチ向け。練習試合・合同練習・リーグ戦・トーナメントの組み合わせを、ランクと学校を見て自動で作ります。<a href="${esc(LEGAL)}" target="_blank" rel="noopener">くわしく見る</a></p>${body}${legalLinks}</form></div>`;
      const f = document.getElementById("auth-form");
      f.addEventListener("submit", (e) => {
        e.preventDefault();
        this.submit(f);
      });
      f.querySelectorAll("[data-auth-go]").forEach((b) =>
        b.addEventListener("click", () => {
          const em = f.elements.email;
          if (em) this.email = em.value.trim();
          this.show(b.dataset.authGo);
        })
      );
      const cj = f.querySelector("[data-auth-coach]");
      if (cj)
        cj.addEventListener("click", () => {
          Cloud.wantCoach();
          this.show("login", COACH_MSG, "coach");
        });
      const j = f.querySelector("[data-auth-join]");
      if (j) j.addEventListener("click", () => window.Share.open(""));
      const pc = f.elements.pcode,
        pg = f.querySelector("[data-auth-pgo]");
      if (pc && pg) {
        const goP = () => {
          const v = pc.value.normalize("NFKC").replace(/\D/g, "");
          if (v.length !== 8) {
            this.pjErr = "8桁の数字を入れてください。";
            const em = f.elements.email;
            if (em) this.email = em.value.trim();
            this.draw();
            const p2 = document.querySelector("#auth-form [name=pcode]");
            if (p2) ((p2.value = v), p2.focus());
            return;
          }
          this.pjErr = "";
          window.Share.open(v);
        };
        pc.addEventListener("input", () => (pc.value = pc.value.normalize("NFKC").replace(/\D/g, "").slice(0, 8)));
        pc.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter") (ev.preventDefault(), goP());
        });
        pg.addEventListener("click", goP);
      }
      const g = f.querySelector("[data-auth-guest]");
      if (g) g.addEventListener("click", () => this.guest && this.guest());
      this.capFail = false;
      clearTimeout(this.capT);
      if (capBox) {
        this.mountCaptcha();
        /* 20秒たっても確認が終わらない(読み込めないなど)ときは、押せないまま固まらないように押せるようにもどす */
        this.capT = setTimeout(() => {
          if (!this.captcha) ((this.capFail = true), this.capBtn());
        }, 20000);
      }
      this.capBtn();
      const first = f.querySelector("input");
      /* ログインせずに使う入口があるときは、メール欄に自動で入らない(スマホで下に動いて、上の入口が見えなくなるため) */
      if (this.mode === "login" && ALLOW_GUEST && !this.msg) {
      } else if (first && !first.value) first.focus();
      else if (f.elements.password) f.elements.password.focus();
    },
    /* Cloudflare Turnstile(ロボットでないかの確認)。たいていは何もしなくても自動で終わる */
    mountCaptcha() {
      /* 起動アニメーション(splash.html)の間は待つ。この確認は重い処理が走り、アニメーションがカクつくため */
      if (document.getElementById("nico-splash")) {
        if (!this.capWait) {
          this.capWait = true;
          document.addEventListener("nico-splash-done", () => ((this.capWait = false), this.mountCaptcha()), { once: true });
        }
        return;
      }
      const go = () => {
        const box = document.getElementById("auth-cap");
        if (!box || !window.turnstile) return;
        this.capId = window.turnstile.render(box, {
          sitekey: TURNSTILE_SITE_KEY,
          language: "ja",
          callback: (t) => ((this.captcha = t), (this.capFail = false), this.capBtn()),
          "expired-callback": () => ((this.captcha = ""), this.capBtn()),
          "error-callback": () => ((this.captcha = ""), (this.capFail = true), this.capBtn()),
        });
      };
      if (window.turnstile) return go();
      window.__tsReady = go;
      if (!document.getElementById("ts-script")) {
        const sc = document.createElement("script");
        sc.id = "ts-script";
        sc.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=__tsReady";
        sc.async = true;
        sc.onerror = () => ((this.capFail = true), this.capBtn());
        document.head.appendChild(sc);
      }
    },
    /* ロボットでないかの確認が終わるまで、送るボタン(ログイン・登録する・リンクを送る)を押せなくする(しだ 12/29)。
       確認がうまくいかなかったときは押せるようにもどし、押したら案内を出す */
    capBtn() {
      const b = document.querySelector("#auth-form button[type=submit]");
      if (!b || !TURNSTILE_SITE_KEY || !["login", "signup", "reset"].includes(this.mode)) return;
      if (!b.dataset.label) b.dataset.label = b.textContent;
      const wait = !this.captcha && !this.capFail;
      b.disabled = !!this.busy || wait;
      b.textContent = wait ? "ロボットでないかを確認中…" : b.dataset.label;
      b.classList.toggle("auth-cap-wait", wait);
    },
    capOpts() {
      return TURNSTILE_SITE_KEY ? { captchaToken: this.captcha } : {};
    },
    async submit(f) {
      if (this.busy) return;
      const c = Cloud.client,
        em = f.elements.email,
        pw = f.elements.password;
      if (em) this.email = em.value.trim();
      const nk = f.elements.nick;
      if (nk) this.nick = nk.value.trim();
      if (nk && (!this.nick || this.nick.length > 20)) {
        this.show(this.mode, "ニックネームを入れてください(20文字まで)", "err");
        return;
      }
      if (em && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.email)) {
        this.show(this.mode, "メールアドレスを入れてください", "err");
        return;
      }
      if (pw && pw.value.length < 8) {
        this.show(this.mode, "パスワードは8文字以上にしてください", "err");
        return;
      }
      if (TURNSTILE_SITE_KEY && ["login", "signup", "reset"].includes(this.mode) && !this.captcha) {
        this.show(this.mode, this.capFail ? "ロボットでないかの確認がうまくいきませんでした。ページを読み込み直してから、もう一度ためしてください" : "ロボットでないかの確認が終わるまで、少し待ってからもう一度押してください", "err");
        return;
      }
      this.busy = true;
      f.querySelector("button[type=submit]").disabled = true;
      try {
        if (this.mode === "login") {
          const { error } = await c.auth.signInWithPassword({ email: this.email, password: pw.value, options: this.capOpts() });
          if (error) throw error; // 成功したら onAuthStateChange が続きを始める
        } else if (this.mode === "signup") {
          const { data, error } = await c.auth.signUp({
            email: this.email,
            password: pw.value,
            options: Object.assign({ emailRedirectTo: here() + coachQ(), data: { nickname: this.nick } }, this.capOpts()),
          });
          if (error) throw error;
          // メールの確認がいる設定なら、session は空で返る
          if (!data.session)
            this.show(
              "sent",
              `${this.email} に確認のメールを送りました。メールのリンクを押すと登録が終わります。届かないときは迷惑メールのフォルダも見てください。`,
              "ok"
            );
        } else if (this.mode === "reset") {
          const { error } = await c.auth.resetPasswordForEmail(this.email, Object.assign({ redirectTo: here() }, this.capOpts()));
          if (error) throw error;
          this.show(
            "sent",
            `${this.email} に再設定のリンクを送りました。メールのリンクを押して、新しいパスワードを決めてください。`,
            "ok"
          );
        } else if (this.mode === "newpass") {
          const { error } = await c.auth.updateUser({ password: pw.value });
          if (error) throw error;
          location.replace(here()); // 開き直して、そのままログインした状態ではじめる
        }
      } catch (err) {
        this.show(this.mode, jaError(err), "err");
      }
    },
  };

  /* ============ 画面のエラーを自動で知らせる(supabase/error-report.sql) ============
   使っている人の画面で起きたエラーを、持ち主に送る(メールで届く)。1回開くあいだに3件まで。
   電波・拡張機能・ブラウザのよくある無害なものは送らない */
  const errSent = new Set();
  function sendError(msg, stack, src) {
    try {
      const C = window.Cloud;
      if (!C || !C.client || errSent.size >= 3) return;
      const m = String(msg || "").trim();
      if (!m || /^Script error\.?$/i.test(m) || /ResizeObserver loop|Failed to fetch|NetworkError|Load failed|network|AbortError|The user aborted|turnstile|chrome-extension|moz-extension/i.test(m)) return;
      if (src && !String(src).startsWith(location.origin)) return; // ほかのサイト・拡張機能のもの
      if (/chrome-extension:|moz-extension:|safari-extension:/i.test(String(stack || ""))) return;
      const key = m.slice(0, 200);
      if (errSent.has(key)) return;
      errSent.add(key);
      const A = window.App,
        u = A && A.ui;
      const where = u ? `画面: ${u.view || ""}${u.tab ? " / " + u.tab : ""}` : "";
      const body = [m, String(stack || "").split("\n").slice(0, 12).join("\n"), where, location.pathname].filter(Boolean).join("\n").slice(0, 2000);
      C.client.rpc("send_error", { p_body: body, p_page: location.pathname.slice(0, 200), p_ua: String(navigator.userAgent || "").slice(0, 300) }).then(
        () => {},
        () => {}
      );
    } catch (e) {}
  }
  window.addEventListener("error", (e) => {
    if (!e || !e.message) return; // 画像が読めない などは送らない
    sendError(e.message, e.error && e.error.stack, e.filename);
  });
  window.addEventListener("unhandledrejection", (e) => {
    const r = e && e.reason;
    if (!r) return;
    // サーバーの返事(Supabase のエラー)やログインまわりは、画面の不具合ではないので送らない
    if (r && (r.code || r.status || r.__isAuthError)) return;
    sendError((r && r.message) || String(r), r && r.stack, "");
  });
})();
