/* ============================================================
   にこシステム 生徒用ページ (share) — 公開ページだけで使う
   - 顧問・コーチが出した8桁のコードを入れると、その練習試合の対戦と点数が見られて、点数だけ入れられる
   - ログインはいらない。サーバーの関数(share_get / share_score)だけを通るので、
     名前・学校・点数より多いもの(ランク・メモなど)はそもそも届かない
   ============================================================ */
(() => {
  "use strict";
  const esc = Core.esc;
  /* ふりがなは名前の上に(<ruby>) */
  const rbn = (p) => (p ? (p.kana ? `<ruby class="nm">${esc(p.name)}<rt>${esc(p.kana)}</rt></ruby>` : esc(p.name)) : "?");
  const CODE_LEN = 8;
  const POLL_MS = 20000;
  const CSS = `
.sh-wrap{max-width:760px;margin:0 auto;padding:20px 14px 60px;display:flex;flex-direction:column;gap:14px}
.sh-top{display:flex;align-items:center;justify-content:space-between;gap:10px;font-weight:800;letter-spacing:.06em}
.sh-code{font-size:1.6rem;letter-spacing:.3em;text-align:center;font-variant-numeric:tabular-nums}
.sh-names{display:grid;grid-template-columns:1fr auto 1fr;gap:8px;align-items:center;text-align:center;font-weight:650;font-size:1.35rem;line-height:1.35}
.sh-confirm{border:2px solid var(--error);}
.ob-chip{display:block;margin-top:3px;font-size:.66rem;font-weight:700;color:var(--warn,#b26a00);letter-spacing:.02em}
.ob-chip.is-clash{color:var(--error)}
.sh-confirm h3{color:var(--error);margin:0}
.sh-sum{padding:10px 12px;border-radius:18px;background:var(--surface-soft);font-variant-numeric:tabular-nums;font-size:1.15rem}
.sh-flash{animation:shflash 3s ease-out 1}@keyframes shflash{0%,40%{box-shadow:0 0 0 3px var(--accent)}100%{box-shadow:0 0 0 0 transparent}}
.sh-search{position:sticky;top:0;z-index:6;box-shadow:0 8px 18px -14px rgba(0,0,0,.35)}
@media (max-width:640px){.sh-search{position:static;box-shadow:none}} /* スマホでは上に貼りつけない(画面の3分の1をふさいでいた) */
@media (max-width:640px){
.sh-page{padding-left:10px;padding-right:10px}
.sh-page .hero{padding:14px 16px;gap:6px}
.sh-page .hero-name{font-size:1.3rem;line-height:1.3}
.sh-page .hero-stats{gap:16px}
.sh-page .card{padding:12px 10px}
.sh-page .pgrid{gap:12px}
/* スマホ: 1段目に 番号・コート・試合開始、2段目に 左の選手|右の選手、3段目に点数(名前が1行に入るように) */
.sh-page .pmatch{grid-template-columns:minmax(0,1fr) minmax(0,1fr)!important;gap:8px 8px;padding:10px 10px 12px;border-radius:18px}
.sh-page .pmatch>.pm-num,.sh-page .pmatch>.pm-extra,.sh-page .pmatch>.pm-mid{grid-column:1/-1!important}
.sh-page .pmatch>.team.a{grid-column:1!important;grid-row:2}
.sh-page .pmatch>.team.b{grid-column:2!important;grid-row:2}
.sh-page .pmatch>.pm-mid{grid-row:3}
.sh-page .pm-num{flex-direction:row!important;align-items:center;gap:8px;font-size:1.05rem;padding-bottom:6px;border-bottom:1px solid var(--hairline)}
.sh-page .pm-num .court-in{order:2}.sh-page .pm-num .court-lb{order:1;font-size:.72rem;margin-left:6px}.sh-page .pm-num .live-btn{order:3;margin-left:auto;font-size:.8rem;padding:6px 12px}
.sh-page .court-in{width:2.8em;height:2em;font-size:.9rem;border-radius:18px}
.sh-page .hero,.sh-page .card{border-radius:18px!important}
.sh-page .hero{padding:18px 18px 16px}
.sh-page .sh-search{padding:10px 12px 12px}
.sh-page .team{padding:4px 4px!important;border-width:1px;border-radius:18px;gap:2px}
.sh-page .team.b{align-items:stretch!important;text-align:right!important}
.sh-page .member{padding:4px 6px;display:block}
.sh-page .member .pname{font-size:.95rem;line-height:1.3;display:block;overflow-wrap:anywhere}
.sh-page .member .pschool{font-size:.7rem;line-height:1.3}
.sh-page .pm-mid{min-width:64px!important;padding:2px 0!important;justify-self:stretch!important}
.sh-page .glines{gap:0}
.sh-page .glines small{display:none}
.sh-page .glines b{font-size:.9rem}
.sh-page .pm-extra{padding-top:6px}
.sh-page .pm-extra .game{justify-content:center}
.sh-page .card-head h2{font-size:1.15rem}
}
.court-in.dup{border-color:#e0a100;background:rgba(255,190,0,.18)}
.sh-btns{display:grid;grid-template-columns:1fr 1fr;gap:10px}
/* 選手の試合カード: 顧問・コーチの対戦カードと同じ並び(しだ 12/29)。左に番号・コート、左右に選手、まん中に上が合計・下に第1〜第3の点数。
   抜く・消す・点数の入力欄などの操作は出さない(点数はまん中を押して入れる)。スマホでも1行に並べて、1画面に何試合も入るように */
.sh-page .pmatch.pmatch{grid-template-columns:32px minmax(0,1fr) auto minmax(0,1fr)!important;grid-template-rows:auto!important;column-gap:4px!important;row-gap:6px!important;padding:8px 5px!important;align-items:center!important}
.sh-page .pmatch.pmatch>.pm-num{grid-column:1!important;grid-row:1!important;flex-direction:column!important;align-items:center!important;justify-content:center!important;gap:3px!important;padding:0!important;border:0!important;margin:0!important;font-size:1.05rem!important;flex-wrap:nowrap!important}
.sh-page .pmatch.pmatch>.team.a{grid-column:2!important;grid-row:1!important;padding-left:4px!important}
.sh-page .pmatch.pmatch>.pm-mid{grid-column:3!important;grid-row:1!important;border-top:0!important;padding:0 2px!important;min-width:0!important;min-height:0!important;justify-self:center!important;display:flex!important;flex-direction:column!important;align-items:center!important;gap:3px!important}
.sh-page .pmatch.pmatch>.team.b{grid-column:4!important;grid-row:1!important}
.sh-page .pmatch.pmatch>.pm-extra{grid-column:1/-1!important;grid-row:2!important}
.sh-page .pmatch .pm-num .court-in{order:1;width:36px!important;height:26px!important;min-height:0!important;padding:0!important;margin:0!important}
.sh-page .pmatch .pm-num .court-lb{order:2;font-size:.6rem!important;margin:0!important}
.sh-page .pmatch .pm-num .live-btn,.sh-page .pmatch .pm-num .eta-chip{order:3;margin:0!important;font-size:.66rem!important;padding:2px 6px!important;min-height:0!important;height:auto!important;line-height:1.3!important;white-space:nowrap}
.sh-page .pmatch .team{padding:0 2px!important;gap:2px!important;border:0!important}
.sh-page .pmatch .member{padding:1px 3px 1px 5px!important}
.sh-page .pmatch .member .pname{font-size:clamp(.66rem,3.3vw,.78rem)!important;font-weight:700;line-height:1.3!important;letter-spacing:-.04em;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important}
.sh-page .pmatch .member .pschool{font-size:.68rem!important;line-height:1.2!important}
.sh-page .pmatch .pm-win{font-size:.68rem!important;padding:1px 8px!important;margin-top:2px!important;min-height:0!important;align-self:flex-start}
.sh-page .pmatch .team.b .pm-win{align-self:flex-end}
.sh-page .pmatch .pm-mid .gtotal{order:-1;border:0!important;margin:0!important;padding:0!important}
.sh-page .pmatch .pm-mid .gtotal .pst{display:flex!important;gap:6px;align-items:center;font-size:1.6rem!important;font-weight:900!important;line-height:1.1!important;color:#4a4c54}
.sh-page .pmatch .pm-mid .gtotal .pst .w{color:var(--success)!important}
.sh-page .pmatch .pm-mid .gtotal .pst-d{font-style:normal;font-size:1.05rem;font-weight:800;color:var(--text-tertiary,#656771)}
:root[data-theme="dark"] .sh-page .pmatch .pm-mid .gtotal .pst{color:var(--text)}
.sh-page .pmatch .pm-mid .glines{margin:0!important;gap:3px!important;display:flex!important;flex-direction:column!important;align-items:center!important}
.sh-page .pmatch .pm-mid .glines .gl{position:static!important;display:grid!important;grid-template-columns:1.1em 2em .5em 2em!important;column-gap:2px!important;align-items:center!important}
.sh-page .pmatch .pm-mid .glines .gl.one{grid-template-columns:2em .5em 2em!important}
/* 名前は1行(2行にしない。しだ 12/29)。細いスマホ(380px以下)は「第1」の字を外して名前の幅をあける */
@media (max-width:380px){.sh-page .pmatch.pmatch .pm-mid .glines small{display:none!important}.sh-page .pmatch.pmatch .pm-mid .glines .gl,.sh-page .pmatch.pmatch .pm-mid .glines .gl.one{grid-template-columns:1.9em .45em 1.9em!important}.sh-page .pmatch.pmatch{grid-template-columns:28px minmax(0,1fr) auto minmax(0,1fr)!important;column-gap:3px!important}.sh-page .pmatch .pm-num .court-in{width:28px!important}}
.sh-page .pmatch .pm-mid .glines small{display:block!important;position:static!important;transform:none!important;margin:0!important;font-size:.6rem!important;color:var(--text-tertiary);text-align:right}
.sh-page .pmatch .pm-mid .glines b{display:block;text-align:center!important;font-size:.86rem!important;font-weight:700;line-height:1.7;border-radius:9px;background:color-mix(in srgb,var(--text) 6%,transparent)}
.sh-page .pmatch .pm-mid .glines i{text-align:center}
.sh-page .pmatch .pm-mid .tks-word{font-size:.7rem!important}
@media (max-width:640px){.sh-page .card:has(>.pgrid),.sh-page section.card:has(.pgrid){padding-left:5px!important;padding-right:5px!important}}
.sh-page .tks-m .pm-num .tks-lbl{font-size:.6rem!important;line-height:1.2;text-align:center;word-break:keep-all}
.sh-page .sh-sheet:has(.sh-st){background:transparent!important;border:0!important;box-shadow:none!important;padding:0!important}
.sh-page .sh-sheet:has(.sh-st)>.card-head{padding:12px 12px 0}
.sh-page .sh-sheet .sh-st{margin:0}
.sh-page .st-score .glines small{display:inline!important}
.sh-page .st-score .glines b{font-size:inherit!important}
.sh-page .pmatch .pm-mid>.faint{font-size:.66rem!important;white-space:nowrap}
`;

  const S = {
    code: "",
    data: null,
    err: "",
    busy: false,
    q: "",
    sk: "", // 選手の画面: 学校でしぼる
    sview: "list", // 選手の画面: "list"(対戦・点数を入れる) / "sheet"(対戦結果の表)
    sday: 0, // 日・会場のタブ(顧問・コーチの「対戦」と同じ2段)。0 はまだ選んでいない(今日か、いちばん後の日)
    svn: "", // その日の会場(会場を分けた日だけ)
    spick: false, // 日のタブを自分で押したか(押していなければ、今日・いちばん後の日に自動で合わせる)
    sround: "", // 回転のタブ。"" はまだ選んでいない(いまの回転に自動で合わせる)。"all" は全部の回転
    edit: null, // { r, m, g:[[x,y],...] }
    ask: false, // 「よろしいですか？」を出している
    timer: null,
    drafts: {},
    conflict: null,
    sendErr: "",
    flash: null,
    coach: null, // 顧問・コーチ用コードで入った顧問・コーチ: { owner, event, name, mine:[マイ選手のid] }
    view: "list", // コーチ: "list"(対戦) / "stats"(成績)
    pick: null, // コーチ: マイ選手から選んでいる id の並び
    seen: null, // 見るだけ(はじめの画面の「選手コードで見た試合」から。コードが使えなくなった試合): { owner, event }
    seenFrom: "", // 見るだけに切り替える前に使っていたコード(コードが切れて切り替えたとき)。見るだけも見られなければ、コードの画面に戻す
    fallback: null, // 一覧のカードから入ったとき: { owner, event, code }。そのコードが切れたら見るだけへ
    seq: 0, // 開き直すたびに増やす(読んでいるあいだに別の試合へ移ったか)
    loadedKey: "", // いま出している試合(コード、または見るだけの試合)
  };
  /* 見るだけの試合を開き直したとき(ページの読み込み直し)に同じ画面に戻るための控え。URL の #seen と組みで使う */
  const SEEN_KEY = "nico-seen";
  const SEEN_RO = "見るだけです。コードの期限が切れたか、顧問・コーチがコードを止めたので、点数は入れられません。";
  const SEEN_GONE = "この試合は見られなくなりました(顧問・コーチが新しいコードにした・試合が消されたなど)。";
  const SEEN_LOGIN = "ログインが切れています。ログインすると見られます。";
  const DEAD = "このコードは使えなくなりました(顧問・コーチが止めたか、新しいコードにしたか、試合の日から1か月たちました)。";
  const seenClear = () => {
    try {
      sessionStorage.removeItem(SEEN_KEY);
    } catch (e) {}
  };
  const app = () => document.getElementById("app");
  /* 電波がないときの点数(しだ 12/27): 「はい」で送れなかった点数を、この端末(localStorage)にためておき、つながったら自動で送る。
     1試合1件(あとの方で置きかえ)。送るときも「開いたときの点数」(base)をつけるので、ほかの人が先に記録していたら上書きせずに知らせる */
  const OB_KEY = (code) => "nico-outbox:" + code;
  function obRead(code) {
    if (!code) return [];
    try {
      const v = JSON.parse(localStorage.getItem(OB_KEY(code)) || "[]");
      return Array.isArray(v) ? v.filter((x) => x && typeof x.r === "string" && typeof x.m === "string" && Array.isArray(x.g)) : [];
    } catch (e) {
      return [];
    }
  }
  function obWrite(code, l) {
    try {
      if (l.length) localStorage.setItem(OB_KEY(code), JSON.stringify(l));
      else localStorage.removeItem(OB_KEY(code));
    } catch (e) {}
  }
  const obOf = (mid) => (S.seen ? null : obRead(S.code).find((x) => x.m === mid) || null);
  function obPut(it) {
    obWrite(S.code, [...obRead(S.code).filter((x) => x.m !== it.m), it]);
  }
  function obDrop(mid) {
    const l = obRead(S.code);
    if (l.some((x) => x.m === mid)) obWrite(S.code, l.filter((x) => x.m !== mid));
  }
  const isNet = (err) => !!err && /Failed to fetch|NetworkError|network/i.test(err.message || "");
  async function obFlush() {
    if (S.obBusy || S.seen || !S.code || !S.data) return;
    const code = S.code,
      todo = obRead(code).filter((x) => !x.conflict);
    if (!todo.length) return;
    S.obBusy = true;
    let sent = 0,
      clash = 0;
    const gone = [];
    try {
      for (const it of todo) {
        const { data, error } = await call("share_score", { p_code: code, p_round: it.r, p_mid: it.m, p_g: it.g, p_base: it.base });
        if (S.code !== code) return;
        if (isNet(error)) break; // まだつながらない: 残りはそのまま
        if (error && /conflict/.test(error.message || "")) {
          obPut({ ...it, conflict: true });
          clash++;
          continue;
        }
        obDrop(it.m);
        if (error || !data) {
          gone.push(error ? jaErr(error) : DEAD);
          continue;
        }
        S.data = data;
        sent++;
      }
    } finally {
      S.obBusy = false;
    }
    if (S.code !== code) return;
    if (clash) await load(code, true);
    const msg = [
      sent ? `ためていた点数を${sent}試合送りました` : "",
      clash ? `${clash}試合は、ほかの人が先に記録していました。「確かめる」の試合を押してください` : "",
      gone.length ? `送れなかった点数があります(${gone[0]})` : "",
    ].filter(Boolean);
    if (msg.length) toast(msg.join("。"));
    if (!S.edit && !S.ask) draw();
  }
  function toast(t) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = t;
    el.classList.add("show");
    clearTimeout(toast.t);
    toast.t = setTimeout(() => el.classList.remove("show"), 2600);
  }
  const ev = () => {
    const d = S.data;
    return {
      games: d.games === 3 ? 3 : 1,
      points: Number(d.points) || 21,
      noDeuce: d.noDeuce === true, // 15点(延長なし)。ないと 15-14 が終わった試合にならない
      matchMin: d.matchMin, // 1試合の目安(分)。呼び出しの目安に使う
      players: d.players || [],
      // 回転の種類は届かないので、中身から決める(見出しの「シングルス」「ダブルス」を正しく)
      practice: {
        // 古いデータで日が入っていない回転は1日目(見出しが「null日目」にならないように)
        rounds: (d.rounds || []).map((r) => Object.assign({}, r, { kind: r.kind || "mixed", day: Number(r.day) || 1 })),
        // 会場(同じ日を会場ごとに分けた練習試合)。名前と日だけ届く
        venues: (Array.isArray(d.venues) ? d.venues : [])
          .filter((v) => v && typeof v.id === "string")
          .map((v) => ({ id: v.id, day: Number(v.day) || 1, name: Core.venueText ? Core.venueText(v.name) : "", ids: [] })),
      },
    };
  };
  function jaErr(err) {
    const m = String((err && err.message) || err || "");
    if (/too many tries/.test(m))
      return "まちがいが続いたので、少しのあいだ入れません。10分ほど待ってからやり直してください。";
    if (/Failed to fetch|NetworkError|network/i.test(m)) return "つながりませんでした。電波の状態を確かめてください。";
    if (/match not found|round not found/.test(m)) return "この試合は顧問・コーチが組み直しました。画面を新しくします。";
    if (/bad score/.test(m)) return "点数の形が正しくありません。";
    return "うまくいきませんでした。もう一度ためしてください。";
  }

  /* サーバーを呼ぶ。電波が切れて例外になっても、エラーとして返す(「記録しています…」のまま止まらないように) */
  async function call(fn, args) {
    /* 見るだけのときは、読む関数(seen_get)のほかは送らない(点数・コート・試合開始などは書きこまない) */
    if (S.seen && fn !== "seen_get") return { data: null, error: { message: "read only" } };
    try {
      const r = await window.Cloud.client.rpc(fn, args);
      return r || { data: null, error: { message: "Failed to fetch" } };
    } catch (e) {
      return { data: null, error: { message: "Failed to fetch" } };
    }
  }
  async function hasSession() {
    try {
      const r = await window.Cloud.client.auth.getSession();
      return !!(r && r.data && r.data.session);
    } catch (e) {
      return true; // 分からないときは読みに行く(だめならサーバーが null を返す)
    }
  }
  /* コードが切れたとき、見るだけに切り替える先を探す。一覧のカードから入ったならその試合、
     そうでなければ(QRコード・コードを入れた)ログイン中のときだけ seen_list を1回読んで、そのコードで入った試合。切り替えたら true */
  async function toSeen(code, seq) {
    let t = S.fallback && S.fallback.code === code ? S.fallback : null;
    if (!t) {
      if (!(window.Cloud && window.Cloud.client) || !(await hasSession()) || S.seq !== seq) return false;
      const r = await call("seen_list");
      if (S.seq !== seq || S.seen) return false;
      const l = r && !r.error && Array.isArray(r.data) ? r.data : [];
      t = l.find((x) => x && x.seenCode === code && typeof x.owner === "string" && typeof x.event === "string" && x.owner && x.event);
      if (!t) return false;
    }
    if (S.seq !== seq) return false;
    window.Share.openSeen(t.owner, t.event, code);
    return true;
  }
  const gTxt = (g) =>
    (g || [])
      .filter((x) => x && (x[0] != null || x[1] != null))
      .map((x) => `${x[0] ?? ""}-${x[1] ?? ""}`)
      .join("、") || "なし";
  const sameG = (a, b) => JSON.stringify(a || []) === JSON.stringify(b || []);

  async function load(code, quiet) {
    const c = window.Cloud && window.Cloud.client;
    if (!c) return;
    if (!quiet) {
      S.busy = true;
      draw();
    }
    const before = S.data,
      seen = S.seen,
      seq = S.seq,
      key = seen ? "s:" + seen.owner + ":" + seen.event : code;
    /* 見るだけはログインが要る。切れていたら(読み込み直し・長く開いたまま)、ログインの案内を出す */
    if (seen && !(await hasSession())) {
      if (S.seen !== seen || S.seq !== seq) return;
      S.busy = false;
      S.data = null;
      S.err = SEEN_LOGIN;
      return draw();
    }
    const { data, error } = seen ? await call("seen_get", { p_owner: seen.owner, p_event: seen.event }) : await call("share_get", { p_code: code });
    if (S.seen !== seen || S.seq !== seq) return; // 読んでいるあいだに別の試合へ移った
    /* コードが切れた(止めた・新しいコードにした・1か月たった): ログイン中で、前にこのコードで入った試合なら、見るだけで開く */
    if (!seen && !error && !data && !S.coach && code && (await toSeen(code, seq))) return;
    if (S.seq !== seq) return;
    if (!quiet) S.busy = false;
    if (seen && !error && !data && S.seenFrom) {
      /* コードから切り替えた見るだけも見られない(新しいコードにしたなど): いつものコードの画面と知らせに戻す */
      S.code = S.seenFrom;
      S.seenFrom = "";
      S.seen = null;
      S.data = null;
      S.err = DEAD;
      seenClear();
      try {
        history.replaceState(null, "", location.pathname);
      } catch (e) {}
      document.title = "選手用コードで参加 | にこシステム";
      return draw();
    }
    if (error) {
      S.err = jaErr(error);
      if (!quiet) S.data = null;
    } else if (!data) {
      S.data = null;
      S.err = seen
        ? SEEN_GONE
        : quiet
        ? DEAD
        : "コードがちがうか、もう使えないコードです。顧問・コーチに確かめてください。";
    } else {
      /* 自動更新で点数が変わった試合は、少しのあいだ光らせる */
      if (quiet && before) {
        const old = {};
        (before.rounds || []).forEach((r) => r.matches.forEach((m) => (old[m.id] = m)));
        S.flash = new Set();
        (data.rounds || []).forEach((r) =>
          r.matches.forEach((m) => {
            const o = old[m.id];
            if (o && (!sameG(o.g, m.g) || (o.ct || "") !== (m.ct || ""))) S.flash.add(m.id);
          })
        );
      } else S.flash = null;
      if (!before || key !== S.loadedKey) {
        // 別の練習試合に入ったら、日・会場のタブは選び直し
        S.sday = 0;
        S.svn = "";
        S.spick = false;
        S.sround = "";
      }
      S.data = data;
      S.loadedKey = key;
      S.err = "";
      if (!seen) setTimeout(obFlush, 0); // つながった: ためていた点数を送る
      if (!seen) {
        // 見るだけ: コードも URL も残さない(開き直しは #seen と控えで)
        S.code = code;
        try {
          sessionStorage.setItem("sumatch-code", code);
          /* 開き直しても同じ試合に入れるよう、URL にコードを付ける */
          if (new URLSearchParams(location.search).get("code") !== code)
            history.replaceState(null, "", location.pathname + "?code=" + code);
        } catch (e) {}
      }
    }
    /* 自動更新では、何かを打っている最中(検索・コート・点数)は画面を作り直さない(打った字が消えないように)。次の更新で映す */
    const ae = document.activeElement,
      typing = !!(ae && /^(INPUT|TEXTAREA)$/.test(ae.tagName) && app().contains(ae));
    if (!(quiet && (S.edit || S.ask || typing))) draw();
    else if (S.edit) noteChanged();
  }
  /* 入力欄を開いているあいだに、ほかの人がその試合を記録したら、欄の上に知らせる(打った数字はそのまま) */
  function noteChanged() {
    const m = S.edit && findMatch(S.edit.r, S.edit.m),
      el = document.getElementById("sh-note");
    if (!m || !el) return;
    const changed = !sameG(m.g, S.edit.base);
    el.hidden = !changed;
    el.textContent = changed
      ? `ほかの人がこの試合を記録しました(いま:${gTxt(m.g)})。このまま記録すると上書きします。`
      : "";
  }

  /* ---------- 画面 ---------- */
  /* 作り直しても、いま入力している欄・カーソルの位置・スクロールを保つ */
  function draw() {
    const ae = document.activeElement,
      fid = ae && ae.id && app() && app().contains(ae) ? ae.id : null;
    let selS = null,
      selE = null;
    try {
      if (fid && typeof ae.selectionStart === "number") {
        selS = ae.selectionStart;
        selE = ae.selectionEnd;
      }
    } catch (x) {}
    const y = window.scrollY;
    drawNow();
    window.scrollTo(0, y);
    const n = fid && document.getElementById(fid);
    if (n && n.tagName !== "BUTTON") {
      n.focus({ preventScroll: true });
      try {
        if (selS != null) n.setSelectionRange(selS, selE);
      } catch (x) {}
    }
  }
  /* ---------- 大会運営の選手用ページ(見るだけ。点数は入れられない) ---------- */
  const tkEv = (k) => (typeof Core !== "undefined" ? Core.migrate(Object.assign({ v: Core.SCHEMA }, JSON.parse(JSON.stringify(k)))) : null);
  const tkNo = (n) => (typeof n === "number" ? `第${n}試合` : n);
  function tkMatches(d) {
    const out = [];
    (d.kids || []).forEach((k, ki) => {
      const e = tkEv(k);
      if (!e) return;
      const em = Core.entryMap(e);
      const lv = (key, o) => !(o && o.winner) && ((e.lv && e.lv[key] === true) || (!(e.lv && e.lv[key] === false) && !!(o && o.started)));
      const add = (a, b, o, label, num, key, order, wait) =>
        out.push({ wait: wait || [], ki, cat: e.cat || e.name, label, num, A: em[a], B: em[b], o: o || {}, aId: a, bId: b, key, court: (e.ct || {})[key] || "", live: a && b && a !== "?" && b !== "?" && lv(key, o), order, e });
      if (e.mode === "tournament" && e.bracket) Core.bracketMatches(Core.bracketState(e)).forEach((n) => add(n.a, n.b, n.o, n.label, n.num, "b:" + n.mid, n.r * 1000 + n.num, [(n.L || {}).wait, (n.R || {}).wait]));
      else if (e.mode === "league")
        e.leagues.forEach((l, li) => {
          let c = 0;
          Core.roundRobin(l.ids).forEach((r, ri) => r.pairs.forEach(([a, b]) => add(a, b, Core.outcome(e, a, b), `${Core.letter(li)}リーグ`, `${Core.letter(li)}${++c}`, "l:" + Core.keyOf(a, b), ri * 1000 + c)));
        });
    });
    return out;
  }
  /* 大会の試合カード: 練習試合の選手画面のカードと同じ形(番号 / 左右の選手 / ゲームの点数と合計)。見るだけ。しだ 12/29 */
  function tkGameArr(m) {
    const e = m.e;
    if (!e || e.type === "team") return [];
    let g = [];
    if (m.key && m.key.startsWith("b:") && e.bracket) {
      const r = e.bracket.results[m.key.slice(2)];
      if (r && (r.g || []).length) g = r.a === m.aId ? r.g : r.g.map((x) => (x ? [x[1], x[0]] : x));
    } else if (Core.gamesOf) g = Core.gamesOf(e, m.aId, m.bId) || [];
    return g.filter((x) => x && (x[0] != null || x[1] != null));
  }
  /* 大会の選手画面: 名前でも学校・チームでも探せる(練習試合と同じ。初心者の点検 12/29) */
  const tkNorm = (t) => String(t || "").replace(/\s+/g, "");
  const tkHit = (x, q) => !!x && !!q && (tkNorm(x.name).includes(q) || tkNorm(x.school).includes(q));
  /* 日付はコーチ用の画面と同じ「2026/12/29」の書き方で(初心者の点検 12/29) */
  const dSlash = (t) => String(t || "").replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$1/$2/$3");
  function tkRow(m, q) {
    const e = m.e,
      o = m.o || {},
      pm = e && e.players ? Object.fromEntries(e.players.map((p) => [p.id, p])) : {},
      SC = e && window.App && App.schoolColors ? App.schoolColors(e) : { cls: () => "" };
    const hit = q && [m.A, m.B].some((x) => tkHit(x, q));
    const side = (x, id, s) => {
      const win = !!o.winner && o.winner === id;
      if (!x) return `<div class="team ${s}" style="padding-left:6px"><div class="member"><span class="pname"><i class="faint">${esc(m.wait[s === "a" ? 0 : 1] || "(まだ決まっていない)")}</i></span></div></div>`;
      // ダブルスは2人を1行ずつ(練習試合と同じ)。団体戦は学校・チームの名前1行
      const mems = x.kind === "pair" && Array.isArray(x.ids) ? x.ids.map((i) => pm[i]).filter(Boolean) : x.kind === "p" ? [pm[x.id] || x] : [{ name: x.name, school: "" }];
      return `<div class="team ${s} ${mems.length === 2 ? "pair" : ""} ${win ? "win" : ""}" style="padding-left:6px">${mems
        .map((p) => `<div class="member ${esc(SC.cls(p.school || x.school || x.name || ""))}"><span class="pname"><button class="tks-nb" data-tkq="${esc(p.name)}">${esc(p.name)}</button></span>${p.school && p.school !== p.name ? `<span class="pschool">${esc(p.school)}</span>` : ""}</div>`)
        .join("")}${win ? `<span class="pm-win">○ 勝ち</span>` : ""}</div>`;
    };
    const gs = tkGameArr(m),
      many = !!e && e.games > 1;
    const gtxt = gs.map((x, g) => `<span class="gl ${many ? "" : "one"}">${many ? `<small>第${g + 1}</small>` : ""}<b>${x[0] ?? ""}</b><i>-</i><b>${x[1] ?? ""}</b></span>`).join("");
    const word = o.wo ? (o.ret ? "途中棄権" : "不戦勝") : o.cut ? "打ち切り" : "";
    const tot =
      !o.wo && o.ga != null && (o.winner || o.cut || o.started) && (many || (e && e.type === "team"))
        ? `<span class="gtotal"><span class="pst"><span class="${o.winner === m.aId ? "w" : ""}">${o.ga}</span><i class="pst-d">−</i><span class="${o.winner === m.bId ? "w" : ""}">${o.gb}</span></span></span>`
        : "";
    const mid = gtxt || tot || word ? `${word ? `<span class="tks-word">${esc(word)}</span>` : ""}${gtxt ? `<span class="glines num">${gtxt}</span>` : ""}${tot}` : `<span class="faint" style="font-size:.72rem">まだ</span>`;
    return `<div class="pmatch tks-m ${o.winner ? "is-done" : m.live ? "is-live" : ""} ${hit ? "is-hit" : ""}"><span class="pm-num" title="${esc(tkNo(m.num))}">${esc(String(m.num))}<span class="tks-lbl">${m.showCat ? `${esc(m.cat)} · ` : ""}${esc(m.label)}</span>${m.court ? `<span class="court-lb">${esc(Core.courtLabel(m.court))}</span>` : ""}${!o.winner && m.live ? `<span class="eta-chip">試合中</span>` : ""}</span>${side(m.A, m.aId, "a")}
      <div class="pm-mid" style="text-align:center;min-width:64px">${mid}</div>
      ${side(m.B, m.bId, "b")}</div>`;
  }
  /* ---------- 呼び出しの目安(選手の画面) ----------
     今日の大会・練習試合だけ(日付がちがう日は出さない。日付の書き方が読めないときは出す) */
  const isToday = (date) => !/^\d{4}-\d{2}-\d{2}$/.test(String(date || "")) || date === Core.today();
  /* 練習試合: 日付は1日目のもの。何日かある練習試合は、2日目からも出す。
     続きの日なら今日が何日目か(1〜)を返す。日があいているときは、その日の試合が始まってから出す。出さない日は 0 */
  function practiceDay(date, e) {
    const rs = e.practice.rounds,
      last = rs.reduce((n, r) => Math.max(n, r.day || 1), 1);
    if (isToday(date)) return 1;
    const n = Math.round((Date.parse(Core.today()) - Date.parse(date)) / 86400000);
    if (!(n > 0) || last < 2) return 0;
    if (n < last) return n + 1;
    // 試合と試合のあいだ(試合中が0)でも消えないように、今日 点数などが変わっていれば、終わった試合でも「始まっている」と見る
    const u = new Date(Number(S.data.updatedAt) || 0),
      moved = u.getFullYear() * 10000 + (u.getMonth() + 1) * 100 + u.getDate() === Number(Core.today().replace(/-/g, ""));
    const on = rs.filter((r) => (r.day || 1) > 1 && r.matches.some((m) => liveOf(Core.pOutcome(e, m), m)));
    if (on.length) return on[on.length - 1].day;
    // 今日だれも試合中でないが、今日 先生が直した・点数が入った: いちばん後の日が今日(12/27 朝、3日目の回転を作ってまだ始まる前に2日目で開いていた)
    return moved ? last : 0;
  }
  /* いま試合中のコート: 「コート」の字を上に。まだ決まっていなければ「未定」(初心者の点検 12/29: 「−」だけでは何の印かわからない) */
  const nowCt = (ct) => `<small class="now-ctl">コート</small>${ct ? esc(ct) : `<span class="now-tbd">未定</span>`}`;
  /* いま試合中の欄の見出し: 選手の画面でははじめ たたんで「いま試合中 8試合 開く」の1行だけ。押すと開く(初心者の点検 12/29、しだが案1を選んだ)。
     顧問・コーチの画面は今までどおり開いたまま */
  const nowOpen = () => !!(S.coach || S.nowOpen);
  const nowHead = (n) =>
    S.coach
      ? `<h3>いま試合中</h3>`
      : `<h3 class="now-h"><button type="button" class="now-tg-row" data-sh="nowtg" aria-expanded="${S.nowOpen ? "true" : "false"}"><span>いま試合中</span><span class="now-n">${n}試合</span><span class="now-tg">${S.nowOpen ? "閉じる ▲" : "開く ▼"}</span></button></h3>`;
  /* いま試合中の試合(コートの名前順) */
  const byCourt = (a, b) => String(a.court || "~").localeCompare(String(b.court || "~"), "ja", { numeric: true });
  function tkLiveHTML(ms) {
    const lv = ms.filter((m) => m.live).sort(byCourt);
    if (!lv.length) return "";
    const nm = (x) => (x ? `<button class="tks-nb" data-tkq="${esc(x.name)}">${esc(x.name)}</button>${x.school && x.school !== x.name ? `<small>${esc(x.school)}</small>` : ""}` : "?");
    if (!nowOpen()) return `<div class="now-box is-closed">${nowHead(lv.length)}</div>`;
    return `<div class="now-box">${nowHead(lv.length)}<ul>${lv
      .map((m) => `<li><b class="now-ct${esc(Core.ctCls(m.court))}">${nowCt(m.court)}</b><span><span class="now-cat">${esc(m.cat)} · ${esc(tkNo(m.num))}</span><span class="now-vs">${nm(m.A)}<i>vs</i>${nm(m.B)}</span></span></li>`)
      .join("")}</ul></div>`;
  }
  function taikaiHTML(d) {
    const ms = tkMatches(d),
      q = (S.tkQ || "").replace(/\s+/g, ""),
      cur = S.tkCat == null ? (q ? "me" : 0) : S.tkCat;
    const tabs = `<div class="tabs tk-tabs" role="tablist">${q ? `<button class="tab ${cur === "me" ? "is-active" : ""}" data-tk="me">見つかった試合</button>` : ""}${(d.kids || []).map((k, i) => `<button class="tab ${cur === i ? "is-active" : ""}" data-tk="${esc(i)}">${esc(k.cat || k.name)}</button>`).join("")}</div>`;
    let body = "";
    if (cur === "me") {
      const mine = ms.filter((m) => [m.A, m.B].some((x) => tkHit(x, q)));
      // 勝ち負けの数(見つかった人の側が勝ったか)
      let nw = 0,
        nl = 0;
      mine.forEach((m) => {
        if (!m.o.winner) return;
        const side = tkHit(m.A, q) ? m.aId : m.bId;
        if (m.o.winner === side) nw++;
        else nl++;
      });
      body = mine.length
        ? (nw + nl ? `<p class="tks-wl"><b>${esc(S.tkQ.trim())}</b> の結果: ${nw}勝${nl}敗</p>` : "") + `<div class="pgrid">${mine.map((m) => tkRow(Object.assign({}, m, { showCat: true }), q)).join("")}</div>`
        : `<p class="faint">「${esc(S.tkQ)}」の試合は見つかりません。</p>`;
    } else {
      const k = (d.kids || [])[cur];
      const list = ms.filter((m) => m.ki === cur).sort((x, y) => x.order - y.order);
      let stand = "";
      // トーナメントは表の図を上に出す(横に動かすと全部見える)
      if (k && k.mode !== "league" && k.bracket && window.App && App.bracketViewSVG) {
        try {
          const svg = App.bracketViewSVG(tkEv(k));
          if (svg) stand = `<div class="tks-bk"><p class="faint bracket-legend">［1］はシード、太い線は勝ち上がりです。</p><div class="bracket-wrap">${svg}</div></div>`;
        } catch (x) {}
      }
      if (k && k.mode === "league") {
        const e = tkEv(k);
        stand = e.leagues
          .map((l, li) => {
            const st = Core.standings(e, l);
            // 星取表(誰に勝ったか)。選手が順位の理由を確かめられるように、開くと出す(12/30 コーチ目線の点検)
            const ids = l.ids.filter((id) => st.rows.some((r) => r.id === id)),
              rowOf = {};
            st.rows.forEach((r) => (rowOf[r.id] = r));
            const short = (p) => esc(String(p.name || "").split("・").map((x) => x.trim().split(/\s+/)[0]).join("・"));
            const hoshi = st.finished
              ? `<details class="tks-hoshi"><summary>星取表(誰に勝ったか)</summary><div class="table-wrap"><table class="hoshi"><thead><tr><th></th>${ids.map((id) => `<th>${short(rowOf[id].p)}</th>`).join("")}<th>勝</th><th>敗</th></tr></thead><tbody>${ids
                  .map((a) => {
                    const r = rowOf[a];
                    return `<tr><td class="name-cell">${esc(r.p.name)}<span class="pschool">${esc(r.p.school || "")}</span></td>${ids
                      .map((b) => {
                        if (a === b) return `<td class="self"></td>`;
                        const o = Core.outcome(e, a, b);
                        if (!o.winner) return `<td></td>`;
                        const win = o.winner === a;
                        return `<td class="${win ? "win" : "lose"}"><span class="mark">${win ? "○" : "●"}</span><span class="sc num">${esc((App.xlScore ? App.xlScore(e, o) : `${o.ga}-${o.gb}`).replace("－", "-"))}</span></td>`;
                      })
                      .join("")}<td class="num">${r.w}</td><td class="num">${r.l}</td></tr>`;
                  })
                  .join("")}</tbody></table></div></details>`
              : "";
            return `<h3 class="tks-lh">${Core.letter(li)}リーグ</h3><table class="tks-st"><tbody>${st.sorted.map((r) => `<tr class="${q && tkHit(r.p, q) ? "is-hit" : ""}"><td>${st.finished ? r.rank : "−"}</td><td><b><button class="tks-nb" data-tkq="${esc(r.p.name)}">${esc(r.p.name)}</button></b><small>${esc(r.p.school || "")}</small></td><td>${r.w}勝${r.l}敗${st.finished && r.played && r.why && r.why !== "抽選" ? `<small class="why">${esc(r.why)}</small>` : ""}</td></tr>`).join("")}</tbody></table>${hoshi}`;
          })
          .join("");
      }
      /* 試合の一覧: コーチ用と同じ「試合と点数」の見出しと 全部・まだ・終わった(初心者の点検 12/29: 32試合をずっとスクロールしていた) */
      const nDone = list.filter((m) => m.o.winner).length,
        tf = S.tkF === "todo" || S.tkF === "done" ? S.tkF : "all",
        shown = list.filter((m) => (tf === "all" ? true : tf === "done" ? !!m.o.winner : !m.o.winner)),
        fb = (v, t, n) => `<button class="${tf === v ? "on" : ""}" data-tkf="${v}">${t} <span class="num">${n}</span></button>`;
      const head = list.length ? `<div class="tks-mh"><h3>試合と点数</h3><div class="seg tks-f" role="group" aria-label="試合のしぼり込み">${fb("all", "全部", list.length)}${fb("todo", "まだ", list.length - nDone)}${fb("done", "終わった", nDone)}</div></div>` : "";
      body = (k && !list.length ? `<p class="faint">まだ組み合わせがありません。</p>` : "") + stand + head + (list.length ? (shown.length ? `<div class="pgrid">${shown.map((m) => tkRow(m, q)).join("")}</div>` : `<p class="faint">${tf === "done" ? "終わった試合はまだありません。" : "残っている試合はありません。"}</p>`) : "");
    }
    /* 上: 練習試合の選手画面と同じ黒い枠(初心者の点検 12/29: 大会だけ白い枠だった) */
    const fin = ms.filter((m) => m.o && m.o.winner).length;
    const hero = `<section class="hero tks-hero"><span class="kicker">大会</span><div class="hero-name" style="white-space:normal">${esc(d.name || "大会")}</div><div class="hero-sub">${d.date ? `<span>${esc(dSlash(d.date))}</span>` : ""}${d.venue ? `<span>${esc(d.venue)}</span>` : ""}</div><div class="hero-stats"><div><span class="stat-value num">${(d.kids || []).length}</span><span class="stat-label">種目</span></div><div><span class="stat-value num">${fin}/${ms.length}</span><span class="stat-label">試合 終了/全体</span></div></div></section>`;
    /* 探す欄と学校・チームのチップ: 練習試合の選手画面・コーチ用と同じ形。チップの色は試合カードの色の線と同じ(押すとその学校の試合) */
    const kidI = typeof cur === "number" ? cur : typeof S.tkLast === "number" ? S.tkLast : 0,
      kid = (d.kids || [])[kidI],
      kSC = kid && window.App && App.schoolColors ? App.schoolColors(tkEv(kid)) : { cls: () => "", list: [] };
    const chips = kSC.list.length > 1 ? `<div class="school-legend sh-sch" role="group" aria-label="学校・チームでしぼる">${kSC.list.map((x) => `<button type="button" class="chip sh-skc ${esc(kSC.cls(x))} ${q && tkNorm(x) === q ? "on" : ""}" data-tksk="${esc(x)}" aria-pressed="${q && tkNorm(x) === q ? "true" : "false"}">${esc(x)}</button>`).join("")}</div><p class="faint sh-sch-note">色は学校・チーム。押すと、そこだけ出ます。</p>` : "";
    return `${hero}<section class="card stack tks">
      <div class="qbox"><input class="input" id="tks-q" type="search" value="${esc(S.tkQ || "")}" placeholder="名前・学校・チームで探す" autocomplete="off"></div>${chips}
      ${tkLiveHTML(ms)}${tabs}<div class="tks-list">${body}</div><p class="faint" style="margin:0;font-size:.8rem">見るだけのページです(点数は顧問・コーチが入れます)。自動で新しくなります。</p></section>`;
  }
  function bindTaikai(root) {
    if (window.App && App.trimBrackets) App.trimBrackets(root);
    root.querySelectorAll("[data-tksk]").forEach((b) =>
      b.addEventListener("click", () => {
        const v = b.dataset.tksk || "";
        if (typeof S.tkCat === "number") S.tkLast = S.tkCat;
        S.tkQ = tkNorm(S.tkQ) === tkNorm(v) ? "" : v;
        S.tkCat = S.tkQ ? "me" : typeof S.tkLast === "number" ? S.tkLast : 0;
        drawNow();
      })
    );
    root.querySelectorAll("[data-tkf]").forEach((b) =>
      b.addEventListener("click", () => {
        S.tkF = b.dataset.tkf;
        drawNow();
      })
    );
    root.querySelectorAll("[data-tk]").forEach((b) =>
      b.addEventListener("click", () => {
        S.tkCat = b.dataset.tk === "me" ? "me" : Number(b.dataset.tk);
        if (typeof S.tkCat === "number") S.tkLast = S.tkCat;
        drawNow();
      })
    );
    // 名前(試合の一覧・トーナメント表)を押すと、その人の試合と勝ち負け
    root.querySelectorAll("[data-tkq], .tks-bk [data-nm]").forEach((b) =>
      b.addEventListener("click", () => {
        S.tkQ = b.dataset.tkq || b.dataset.nm || "";
        S.tkCat = "me";
        drawNow();
        const box = root.querySelector(".tks");
        if (box) box.scrollIntoView({ behavior: "smooth", block: "start" });
      })
    );
    const qi = root.querySelector("#tks-q");
    if (qi)
      qi.addEventListener("input", (ev) => {
        if (ev.isComposing) return;
        S.tkQ = qi.value;
        S.tkCat = qi.value.trim() ? "me" : S.tkCat === "me" ? 0 : S.tkCat;
        draw();
      });
  }
  /* ---------- 日・会場のタブ(にこ先生 12/26「選手用も1日目2日目みたいにタブを分けて」) ----------
     顧問・コーチの「対戦」のタブと同じ形: 上の段は日、下の段は「N日目の会場」とその日の会場。足す・消すボタンはない */
  /* 先生の画面と同じく、1日目から最後の日まで(回転がない日も点線で出す) */
  const sDays = (e) => {
    const last = Math.max(0, ...e.practice.rounds.map((r) => r.day || 1), ...e.practice.venues.map((v) => v.day));
    return Array.from({ length: last }, (_, i) => i + 1);
  };
  /* タブを出すのは、日が2つ以上か、会場を分けた日があるときだけ(1日だけの練習試合は今までどおり) */
  const sTabsOn = (e) => sDays(e).length > 1 || e.practice.venues.length > 0;
  function sSheet(e) {
    const ds = sDays(e);
    if (!ds.length) return { day: 1, vn: "" };
    let day = S.spick && ds.includes(S.sday) ? S.sday : 0;
    if (!day) {
      const t = S.data.date ? practiceDay(S.data.date, e) : 0; // 日付がない練習試合は「今日」と見ない
      const withR = ds.filter((d) => e.practice.rounds.some((r) => (r.day || 1) === d));
      // まだ始まっていない練習試合(試合の日が先)は、最初の日から
      const future = S.data.date && Date.parse(S.data.date) > Date.parse(Core.today());
      day = ds.includes(t) ? t : (future ? withR[0] : withR.pop()) || ds[0];
    }
    const vs = Core.venuesOf(e, day);
    let vn = vs.some((v) => v.id === S.svn) ? S.svn : S.svn === "*" && S.sview === "sheet" && vs.length > 1 ? "*" : "";
    if (vs.length && !vn) {
      // 学校でしぼっているときは、その学校が出ている会場を先に
      const pm = Object.fromEntries(e.players.map((p) => [p.id, p]));
      const mine = S.sk && vs.find((v) => e.practice.rounds.some((r) => (r.day || 1) === day && Core.vnOf(e, r) === v.id && r.matches.some((m) => m.a.concat(m.b).some((id) => pm[id] && (pm[id].school || "").trim() === S.sk))));
      // 名前で探しているときはその人のいる会場、ほかは回転のある会場を先に(1つ目の会場がまだ0回転のとき、空のタブで開かないように)
      const qn = !mine && (S.q || "").trim(),
        me = qn && vs.find((v) => e.practice.rounds.some((r) => (r.day || 1) === day && Core.vnOf(e, r) === v.id && r.matches.some((m) => m.a.concat(m.b).some((id) => pm[id] && pm[id].name === qn)))),
        withRv = vs.find((v) => e.practice.rounds.some((r) => (r.day || 1) === day && Core.vnOf(e, r) === v.id));
      vn = (mine || me || withRv || vs[0]).id;
    }
    return { day, vn };
  }
  const inSSheet = (e, r, sh) => (sh && sh.vn === "*" ? (r.day || 1) === sh.day : Core.sameSheet(e, r, sh));
  /* 「全部の会場」(結果の表だけ。会場を分けずにその日を全部。しだ 12/29) */
  const shLabel = (e, sh) => (sh.vn === "*" ? `${sh.day}日目(全部の会場)` : Core.sheetLabel(e, sh.day, sh.vn));
  /* 結果の表で選んでいる回転(上の回転のタブ)。"all" は全部 */
  const sheetRound = (r) => !S.rSelNow || S.rSelNow === "all" || r.id === S.rSelNow;
  function sTabsHTML(e, sh) {
    const rs = e.practice.rounds;
    const dayTabs = sDays(e)
      .map((d) => {
        const n = rs.filter((r) => (r.day || 1) === d).length,
          nv = Core.venuesOf(e, d).length,
          on = d === sh.day;
        return `<span class="day-wrap"><button role="tab" aria-selected="${esc(on)}" class="day-tab ${on ? "on" : ""} ${n ? "" : "empty-day"}" data-sh="sday" data-d="${esc(d)}">${d}日目${nv ? `<small class="vn-count-tag">${nv}会場</small>` : ""}${n ? `<small>${n}回転</small>` : ""}</button></span>`;
      })
      .join("");
    const vs = Core.venuesOf(e, sh.day);
    const vnRow = vs.length
      ? `<p class="vn-row-label" id="sh-vn-label">${sh.day}日目の会場</p><div class="day-tabs vn-tabs" role="tablist" aria-labelledby="sh-vn-label">${vs
          .map((v, i) => {
            const n = rs.filter((r) => (r.day || 1) === sh.day && Core.vnOf(e, r) === v.id).length,
              on = v.id === sh.vn,
              nm = esc(Core.venueName(v, i));
            return `<span class="day-wrap vn-wrap"><button role="tab" aria-selected="${esc(on)}" class="day-tab vn-tab ${on ? "on" : ""} ${n ? "" : "empty-day"}" data-sh="svn" data-d="${esc(sh.day)}" data-vn="${esc(v.id)}" title="${nm}"><span class="vn-name">${nm}</span>${n ? `<small>${n}回転</small>` : ""}</button></span>`;
          })
          .join("")}${S.sview === "sheet" && vs.length > 1 ? `<span class="day-wrap vn-wrap"><button role="tab" aria-selected="${esc(sh.vn === "*")}" class="day-tab vn-tab vn-all ${sh.vn === "*" ? "on" : ""}" data-sh="svn" data-d="${esc(sh.day)}" data-vn="*"><span class="vn-name">全部の会場</span><small>分けない</small></button></span>` : ""}</div>`
      : "";
    return `<div class="sh-tabs stack" style="gap:10px"><div class="day-tabs" role="tablist" aria-label="日の切り替え">${dayTabs}</div>${vnRow}</div>`;
  }

  /* 選手画面のいちばん上(練習試合も大会も同じ形。初心者の点検 12/29: 大会だけ大きいロゴと下線の字で形がちがった) */
  function shNav() {
    return `<nav class="nav sh-nav"><button class="lockup" data-sh="home" aria-label="はじめの画面へ">${window.App && App.LOGO ? App.LOGO(48) : "にこシステム"}</button>${window.App && App.trialBadge ? App.trialBadge() : ""}<div class="nav-right">${S.coach || S.seen ? "" : `<button class="btn btn-ghost btn-sm" data-sh="leave">コードを入れ直す</button>`}<button class="btn btn-ghost btn-sm" data-sh="home">はじめの画面へ</button></div></nav>`;
  }

  function drawNow(onlyList, into) {
    const root = into || app();
    if (!root) return;
    const msg = S.err ? `<div class="auth-msg err" role="alert">${esc(S.err)}</div>` : "";
    const top = `<div class="sh-top"><button class="lockup sh-logo" data-sh="home" aria-label="はじめの画面へ">${window.App && App.LOGO ? App.LOGO(72) : "<span>にこシステム</span>"}</button>${window.App && App.trialBadge ? App.trialBadge() : ""}<button class="link-btn" data-sh="home">はじめの画面へ</button></div>`;
    /* 見るだけの試合: 読み込み中・見られなくなった・つながらない。コードの入力欄は出さない */
    if (!S.data && S.seen) {
      const gone = S.err === SEEN_GONE,
        login = S.err === SEEN_LOGIN;
      root.innerHTML = `<div class="sh-wrap">${top}<section class="card stack sh-seen-msg">${
        S.busy || !S.err
          ? `<p class="faint" style="margin:0">読み込んでいます…</p>`
          : `<div class="auth-msg err" role="alert">${esc(S.err)}</div><div class="row">${
              login ? `<button class="btn btn-primary" data-sh="login">ログイン</button><button class="btn btn-secondary" data-sh="home">はじめの画面へ</button>` : `${gone ? "" : `<button class="btn btn-secondary" data-sh="reload">もう一度読み込む</button>`}<button class="btn btn-primary" data-sh="home">はじめの画面へ</button>`
            }</div>`
      }</section></div>`;
      bind(root);
      return;
    }
    if (!S.data) {
      root.innerHTML = `<div class="sh-wrap">${top}<form class="card stack" id="sh-form" novalidate>
        <h2 style="margin:0">選手用コードで参加</h2>${msg}
        <p class="faint" style="margin:0">顧問・コーチから聞いた${CODE_LEN}桁の数字を入れてください。</p>
        <input class="input sh-code" name="code" inputmode="numeric" autocomplete="off" maxlength="${CODE_LEN}" pattern="[0-9]*" value="${esc(S.code)}" placeholder="${"0".repeat(CODE_LEN)}" aria-label="選手用コード">
        <button class="btn btn-player" type="submit" ${S.busy ? "disabled" : ""}>${S.busy ? "確かめています…" : "参加する"}</button></form></div>`;
      const f = document.getElementById("sh-form");
      const inp = f.elements.code;
      inp.addEventListener("input", () => {
        inp.value = inp.value.normalize("NFKC").replace(/\D/g, "").slice(0, CODE_LEN);
        if (inp.value.length === CODE_LEN && !S.busy) f.requestSubmit ? f.requestSubmit() : f.submit();
      });
      f.addEventListener("submit", (e) => {
        e.preventDefault();
        const v = inp.value.replace(/\D/g, "");
        S.code = v;
        if (v.length !== CODE_LEN) {
          S.err = `${CODE_LEN}桁の数字を入れてください。`;
          draw();
          return;
        }
        load(v);
      });
      bind(root);
      if (!S.busy) inp.focus();
      return;
    }
    const roNote = S.seen ? `<div class="note warn sh-ro" role="note" style="white-space:normal">${esc(SEEN_RO)}</div>` : "";
    const obN = S.seen ? [] : obRead(S.code),
      obWait = obN.filter((x) => !x.conflict).length,
      obClash = obN.length - obWait,
      obNote = obN.length
        ? `<div class="note warn sh-ob" role="status" style="white-space:normal">${obWait ? esc(`電波がないので、${obWait}試合の点数をこの端末にためています。つながると自動で送ります。`) : ""}${obClash ? esc(`${obWait ? " " : ""}${obClash}試合は、ほかの人が先に記録していました。「確かめる」の試合を押して、どちらにするか選んでください。`) : ""}</div>`
        : "";
    if (S.data.kind === "taikai") {
      root.innerHTML = `${shNav()}<div class="sh-wrap sh-tk-wrap">${roNote}${msg}<div class="sh-page sh-tk" style="display:contents">${taikaiHTML(S.data)}</div><footer class="made-by"><a href="${location.hostname === "huangwox-prog.github.io" ? "https://huangwox-prog.github.io/study-apps/loveall/" : "https://nico-system.com/about/"}" target="_blank" rel="noopener"><span>にこシステムで作成</span></a></footer></div>`;
      bind(root);
      bindTaikai(root);
      return;
    }
    const e = ev(),
      d = S.data,
      pm = Object.fromEntries(e.players.map((p) => [p.id, p])),
      SC = window.App && App.schoolColors ? App.schoolColors(e) : { cls: () => "", list: [] },
      rs = e.practice.rounds,
      hasVn = e.practice.venues.length > 0,
      multi = rs.some((r) => r.day !== (rs[0] && rs[0].day)) || hasVn,
      ttl = (ri) => (sTabsOn(e) ? `${Core.sheetLabel(e, rs[ri].day || 1, Core.vnOf(e, rs[ri]))} ${Core.roundNo(e, ri)}回転目` : multi ? Core.roundTitle(e, ri) : `${Core.roundNo(e, ri)}回転目`), // 「2日目(第1体育館) 3回転目」。タブがあるときは、いつも日(と会場)を付ける
      q = S.q.trim(),
      tabsOn = sTabsOn(e),
      sh = tabsOn ? sSheet(e) : null,
      inTab = (r) => !sh || inSSheet(e, r, sh);
    // 一度出したタブは、そのまま覚えておく(学校のしぼりを外したり、20秒ごとに読み直したりしても、勝手に動かない)
    if (sh) {
      S.sday = sh.day;
      S.svn = sh.vn;
    }
    // 日を自分で選んでいないときは、次に描くときも今日・いちばん後の日に合わせる(先生が次の日の回転を作ったら、そちらへ)
    /* 顧問・コーチの対戦カードと同じ形(ランク・試合数・抜くボタンは出さない) */
    /* ほかの回転(同じ日)でまだ試合中の人(顧問・コーチの画面と同じしるし)。rounds が回転ごとに入れる */
    let liveElse = new Map();
    const team = (ids, s, win, open) =>
      `<div class="team ${esc(s)} ${ids.length === 2 ? "pair" : ""} ${win ? "win" : ""}" style="padding-left:6px">${(
        ids || []
      )
        .filter(Boolean)
        .map((id) => {
          const p = pm[id],
            at = open && p ? liveElse.get(id) : "";
          return `<div class="member ${esc(p ? SC.cls(p.school) : "")}${at ? " is-else-live" : ""}"><span class="pname">${p ? `<button class="tks-nb" data-pq="${esc(p.name)}">${rbn(p)}</button>` : "?"}</span>${p && p.school ? `<span class="pschool">${esc(p.school)}</span>` : ""}${at ? `<span class="else-live">${esc(at)}で試合中</span>` : ""}</div>`;
        })
        .join("")}${win ? `<span class="pm-win">○ 勝ち</span>` : ""}</div>`;
    /* 探す: 空白・全角半角・カタカナひらがなの違いは気にしない(「結城心春」でも「結城 心春」が出る) */
    const qn = qNorm(q);
    const skOn = !S.coach && S.sk;
    const hit = (m) =>
      (!skOn || m.a.concat(m.b).some((id) => pm[id] && (pm[id].school || "").trim() === S.sk)) &&
      (!qn || m.a.concat(m.b).some((id) => pm[id] && (qNorm(pm[id].name).includes(qn) || qNorm(pm[id].school).includes(qn))));
    const restHit = q ? e.players.filter((p) => qNorm(p.name).includes(qn) && (!skOn || (p.school || "").trim() === S.sk)) : [];
    const notFound = () =>
      q && restHit.length
        ? `${restHit.slice(0, 3).map((p) => `<b>${rbn(p)}</b>`).join("、")}${restHit.length > 3 ? " ほか" : ""} は、まだ試合に入っていません(休み)。`
        : q
        ? `「${esc(q)}」は見つかりませんでした。${skOn ? `(${esc(S.sk)}の中で探しています)` : ""}<br>登録されている名前と同じ書き方(漢字・ひらがな・カタカナ)で入れてみてください。`
        : skOn
          ? `${esc(S.sk)}の試合はまだありません。`
          : "見つかりませんでした";
    /* いま試合中の欄のため(待ち時間の目安の札は 12/28 しだの頼みで消した) */
    const today = practiceDay(d.date, e),
      eta = today ? Core.etaPractice(e, Date.now(), today) : null;
    const names = (ids) =>
      (ids || [])
        .filter(Boolean)
        .map((id) => (pm[id] ? `<button class="tks-nb" data-pq="${esc(pm[id].name)}">${esc(pm[id].name)}</button>` : "?"))
        .join("・");
    /* いま試合中の欄: 名前の脇に学校の色のまっすぐな縦棒(試合カードと同じ。しだ 12/27) */
    const nowSide = (ids) => {
      const p = (ids || []).map((id) => pm[id]).find((x) => x && x.school);
      return `<span class="now-tm ${p ? esc(SC.cls(p.school)) : ""}">${names(ids)}</span>`;
    };
    const liveBox = () => {
      const lv = eta ? eta.live.slice().sort((a, b) => String(a.m.ct || "~").localeCompare(String(b.m.ct || "~"), "ja", { numeric: true })) : [];
      if (!lv.length) return "";
      if (!nowOpen()) return `<section class="card now-box is-closed">${nowHead(lv.length)}</section>`;
      return `<section class="card now-box">${nowHead(lv.length)}<ul>${lv
        .map((x) => {
          return `<li><b class="now-ct${esc(Core.ctCls(x.m.ct))}">${nowCt(x.m.ct)}</b><span><span class="now-cat">${hasVn || tabsOn ? ttl(x.ri) : `${Core.roundNo(e, x.ri)}回転目`} ${x.mi + 1}番</span><span class="now-vs">${nowSide(x.m.a)}<i>vs</i>${nowSide(x.m.b)}</span></span></li>`;
        })
        .join("")}</ul></section>`;
    };
    const card = (r, m, mi) => {
      const o = Core.pOutcome(e, m),
        open = S.edit && S.edit.m === m.id && S.edit.r === r.id,
        many = e.games > 1;
      const qd = obOf(m.id),
        gs = ((qd ? qd.g : m.g) || []).slice(0, e.games);
      const gtxt = gs
        .map(([x, y], g) =>
          x != null || y != null
            ? `<span class="gl ${many ? "" : "one"}">${many ? `<small>第${g + 1}</small>` : ""}<b>${x ?? ""}</b><i>-</i><b>${y ?? ""}</b></span>`
            : ""
        )
        .join("");
      const tot =
        o.started && many
          ? `<span class="gtotal"><span class="pst"><span class="${o.winner === "a" ? "w" : ""}">${o.ga}</span><i class="pst-d">−</i><span class="${o.winner === "b" ? "w" : ""}">${o.gb}</span></span></span>`
          : "";
      const inputs = open
        ? `<div class="pm-extra" style="grid-column:1/-1">${S.edit.g
            .map(
              (g, i) =>
                `<div class="game">${many ? `<span class="game-label">第${i + 1}</span>` : ""}<input class="score" id="se-${esc(i)}-0" inputmode="numeric" maxlength="2" autocomplete="off" data-g="${esc(i)}" data-s="0" value="${esc(g[0] ?? "")}" aria-label="第${esc(i + 1)}ゲーム 左の点数"><span>-</span><input class="score" id="se-${esc(i)}-1" inputmode="numeric" maxlength="2" autocomplete="off" data-g="${esc(i)}" data-s="1" value="${esc(g[1] ?? "")}" aria-label="第${esc(i + 1)}ゲーム 右の点数"></div>`
            )
            .join("")}
          <div class="note warn" id="sh-note" style="white-space:normal" ${!sameG(m.g, S.edit.base) ? "" : "hidden"}>${!sameG(m.g, S.edit.base) ? esc(`ほかの人がこの試合を記録しました(いま:${gTxt(m.g)})。このまま記録すると上書きします。`) : ""}</div>
          ${S.edit.err ? `<div class="note err" style="white-space:normal">${esc(S.edit.err)}</div>` : ""}
          <div class="row"><button class="btn btn-primary btn-sm" data-sh="save">記録する</button><button class="btn btn-ghost btn-sm" data-sh="cancel">× 閉じる</button></div></div>`
        : "";
      /* 見るだけ: コートは字だけ、試合開始のボタンなし、点数は押せない */
      if (S.seen)
        return `<div class="pmatch ${o.winner ? "is-done" : liveOf(o, m) ? "is-live" : ""} ${S.flash && S.flash.has(m.id) ? "sh-flash" : ""}"><span class="pm-num">${mi + 1}${m.ct ? `<span class="court-lb">${esc(Core.courtLabel(m.ct))}</span>` : ""}${!o.winner && liveOf(o, m) ? `<span class="eta-chip">試合中</span>` : ""}</span>${team(m.a, "a", o.winner === "a", !o.winner)}
      <div class="pm-mid" style="text-align:center;min-width:64px">${gtxt ? `<span class="glines num">${gtxt}</span>` : `<span class="faint" style="font-size:.72rem">−</span>`}${tot}</div>
      ${team(m.b, "b", o.winner === "b", !o.winner)}</div>`;
      return `<div class="pmatch ${o.winner ? "is-done" : liveOf(o, m) ? "is-live" : ""} ${open ? "is-edit" : ""} ${S.flash && S.flash.has(m.id) ? "sh-flash" : ""}"><span class="pm-num">${mi + 1}<input class="court-in sh-court${esc(Core.ctCls(m.ct))} ${m.ct && r.matches.some((x) => x !== m && x.ct === m.ct) ? "dup" : ""}" id="sc-${esc(m.id)}" data-r="${esc(r.id)}" data-m="${esc(m.id)}" value="${esc(m.ct || "")}" placeholder="コート" maxlength="${Core.COURT_MAX}" autocomplete="off" autocapitalize="characters" aria-label="${esc(mi + 1)}番の試合のコート番号"><label class="court-lb" for="sc-${esc(m.id)}">コート</label>${o.winner ? "" : `<button class="live-btn ${liveOf(o, m) ? "on" : ""}" data-sh="live" data-r="${esc(r.id)}" data-m="${esc(m.id)}" aria-pressed="${esc(liveOf(o, m))}">${liveOf(o, m) ? "試合中" : "試合開始"}</button>`}</span>${team(m.a, "a", o.winner === "a", !o.winner)}
      <button class="pm-mid" data-sh="edit" data-r="${esc(r.id)}" data-m="${esc(m.id)}" aria-label="点数を入れる" style="text-align:center;min-width:64px">${gtxt ? `<span class="glines num">${gtxt}</span>` : `<span class="pm-inbtn">点数を<wbr>入れる</span>`}${qd ? "" : tot}${qd ? `<span class="ob-chip ${qd.conflict ? "is-clash" : ""}">${qd.conflict ? "確かめる" : "送信待ち"}</span>` : ""}</button>
      ${team(m.b, "b", o.winner === "b", !o.winner)}${inputs}</div>`;
    };
    /* 回転のタブ(しだ 12/27: 7・8回転目まで進むと縦に長くなって迷う)。
       開いたときは「いまの回転」(点数・試合中・勝ちが入っているいちばん後の回転。そこが全部終わっていれば次の回転)。
       自分で押したらその回転のまま。名前で探しているときは全部の回転から出す */
    const tabRis = rs.map((r, ri) => ri).filter((ri) => inTab(rs[ri]));
    const busyM = (m) => {
      const o = Core.pOutcome(e, m);
      return !!o.winner || !!o.started || liveOf(o, m);
    };
    const curRi = (() => {
      const act = tabRis.filter((ri) => rs[ri].matches.some(busyM)).pop();
      if (act == null) return tabRis[0];
      const after = tabRis.filter((ri) => ri > act);
      return rs[act].matches.every((m) => Core.pOutcome(e, m).winner) && after.length ? after[0] : act;
    })();
    /* 回転のタブは「対戦・点数」と「結果の表」に(結果の表にも付けた。しだ 12/29)。「全部の会場」のときは回転の番号が会場ごとに重なるので出さない */
    const rOn = (tabRis.length >= 2 && S.sview !== "win" && S.sview !== "graph" && !(sh && sh.vn === "*")) || (S.coach && tabRis.length >= 2);
    const rSel = !rOn || q ? "all" : S.sround === "all" || (S.sround === "" && S.sview === "sheet") ? "all" : tabRis.some((ri) => rs[ri].id === S.sround) ? S.sround : curRi != null ? rs[curRi].id : "all";
    S.rSelNow = S.sview === "sheet" ? rSel : "all";
    const inRound = (r) => rSel === "all" || r.id === rSel;
    const rTabs = rOn
      ? `<div class="sh-rtabs-wrap">${q ? `<p class="sh-rnote faint">名前で探している間は、全部の回転から出します</p>` : ""}<div class="day-tabs sh-rtabs" role="tablist" aria-label="回転の切り替え">${tabRis
          .map((ri) => {
            const r = rs[ri],
              n = r.matches.length,
              dn = r.matches.filter((m) => Core.pOutcome(e, m).winner).length,
              on = rSel === r.id,
              now = ri === curRi;
            return `<span class="day-wrap"><button role="tab" aria-selected="${on}" class="day-tab ${on ? "on" : ""} ${now ? "is-now" : ""}" data-sh="sround" data-r="${esc(r.id)}">${Core.roundNo(e, ri)}回転目<small>${now ? "いま · " : ""}${dn}/${n}終了</small></button></span>`;
          })
          .join("")}<span class="day-wrap"><button role="tab" aria-selected="${rSel === "all"}" class="day-tab ${rSel === "all" ? "on" : ""}" data-sh="sround" data-r="all">全部<small>${tabRis.length}回転</small></button></span></div></div>`
      : "";
    /* 切り替えのバー(しだ 12/27): 日・会場と回転のタブを、画面のいちばん上(ナビのすぐ下)に。スクロールしても残る */
    /* 見かた(対戦・点数/結果の表/勝率)は、上に残るバーの中に(下のほうからでも切り替えられるように。しだ 12/28) */
    /* 勝率グラフのタブは、日が2つ以上のときだけ(しだ 12/29) */
    const hasGraph = !S.coach && window.App && App.studentHasGraph && App.studentHasGraph(e);
    if (S.sview === "graph" && !hasGraph) S.sview = "win";
    const views = S.coach ? "" : `<div class="seg sh-views" role="group" aria-label="見かた"><button class="${S.sview !== "sheet" && S.sview !== "win" && S.sview !== "graph" ? "on" : ""}" data-sh="sview" data-v="list">対戦・点数</button><button class="${S.sview === "sheet" ? "on" : ""}" data-sh="sview" data-v="sheet">結果の表</button><button class="${S.sview === "win" ? "on" : ""}" data-sh="sview" data-v="win">勝率</button>${hasGraph ? `<button class="${S.sview === "graph" ? "on" : ""}" data-sh="sview" data-v="graph">勝率グラフ</button>` : ""}</div>`;
    const barHTML = (() => {
      const dt = sh && !((S.sview === "win" || S.sview === "graph") && !S.coach) ? sTabsHTML(e, sh) : "";
      return dt || rTabs || views ? `<div class="sh-bar">${views}${dt}${rTabs}</div>` : "";
    })();
    /* 名前で探したとき: まだ終わっていない試合がある回転を先に出す(前の回転の結果を通りすぎなくても、これからの試合に点数を入れられる 12/31)。
       顧問・コーチの画面と、名前で探していないときは、今までどおり回転の順 */
    const order = rs.map((r, ri) => ri);
    if (q && !S.coach) {
      const yet = order.filter((ri) => rs[ri].matches.some((m) => hit(m) && !Core.pOutcome(e, m).winner));
      if (yet.length) order.splice(0, order.length, ...yet, ...order.filter((ri) => !yet.includes(ri)));
    }
    const rounds0 = order
      .map((ri) => {
        const r = rs[ri];
        if (!inTab(r) || !inRound(r)) return "";
        const done = r.matches.filter((m) => Core.pOutcome(e, m).winner).length;
        liveElse = Core.pLiveElsewhere(e, ri);
        const ms = r.matches.map((m, mi) => (hit(m) ? card(r, m, mi) : "")).join("");
        return ms
          ? `<section class="card"><div class="card-head"><div><h2>${ttl(ri)}</h2><p class="faint">${r.matches.length}試合 · ${done}/${r.matches.length} 終了</p></div></div><div class="pgrid">${ms}</div></section>`
          : "";
      })
      .join("");
    // 選んだ回転に(学校でしぼったら)試合がないとき
    const rounds = rounds0 || (rOn && rSel !== "all" && tabRis.some((ri) => rs[ri].matches.some(hit)) ? `<section class="card"><p class="sh-none">${esc(ttl(rs.findIndex((r) => r.id === rSel)))}には${skOn ? `${esc(S.sk)}の` : ""}試合はありません。ほかの回転のタブを押してください。</p></section>` : "");
    /* 名前・学校でしぼったとき、いまのタブにはなくても、ほかの日・会場にある試合へ行けるように */
    const elseHint = () => {
      if (!sh || !(q || skOn)) return "";
      const seen = new Map();
      rs.forEach((r) => {
        if (inTab(r) || !r.matches.some(hit)) return;
        const k = `${r.day || 1}:${Core.vnOf(e, r) || ""}`;
        if (!seen.has(k)) seen.set(k, { d: r.day || 1, vn: Core.vnOf(e, r) || "" });
      });
      if (!seen.size) return "";
      return `<p class="faint sh-else">ほかの日・会場にもあります: ${[...seen.values()]
        .map((x) => `<button class="link-btn" data-sh="${x.vn ? "svn" : "sday"}" data-d="${esc(x.d)}" data-vn="${esc(x.vn)}">${esc(Core.sheetLabel(e, x.d, x.vn))}</button>`)
        .join(" ")}</p>`;
    };
    /* 対戦結果の表(顧問・コーチの「成績 → 対戦結果」と同じ形)。ランクは絶対に出さない */
    const sheet = () =>
      `<section class="card stack sh-sheet"><div class="card-head" style="margin:0"><div><h2>対戦結果</h2><p class="faint">勝った側に「勝ち」。上の欄で名前・学校をしぼれます。</p></div><button class="btn btn-secondary btn-sm" data-sh="pdf">PDFで保存</button></div>${sheetBody(e, sh)}${elseHint()}</section>`;
    const all = rs.flatMap((r) => r.matches),
      fin = all.filter((m) => Core.pOutcome(e, m).winner).length;
    root.innerHTML = `${shNav()}
      <main class="page sh-page"><div id="sh-barbox" style="display:contents">${S.coach && S.view === "stats" ? "" : barHTML}</div><section class="hero"><span class="kicker">練習試合</span>
      <div class="hero-name" style="white-space:normal">${esc(d.name || "練習試合")}</div>
      <div class="hero-sub">${d.date ? `<span>${esc(dSlash(d.date))}</span>` : ""}<span>${e.points}点${e.noDeuce ? "(延長なし)" : ""}・${e.games === 3 ? "3ゲーム(2ゲーム先取)" : "1ゲーム"}</span></div>
      <div class="hero-stats"><div><span class="stat-value num">${rs.length}</span><span class="stat-label">${new Set(rs.map((r) => r.day)).size > 1 ? `回転(${new Set(rs.map((r) => r.day)).size}日の合計)` : "回転"}</span></div><div><span class="stat-value num">${fin}/${all.length}</span><span class="stat-label">試合 終了/全体</span></div></div></section>
      ${roNote}${obNote}${msg}${S.coach ? coachBarHTML() : ""}${S.coach && S.view === "stats" ? coachStatsHTML(e) : `<section class="card stack sh-search">${
        ""
      }<div class="qbox"><input class="input" id="sh-q" type="search" placeholder="名前・学校・チームで探す" value="${esc(S.q)}" autocomplete="off">${S.coach ? `<button class="btn btn-secondary btn-sm" data-sh="reload">↻ 最新にする</button>` : ""}</div>${
        /* 学校・チームでしぼる: コーチ用の画面と同じ学校のチップ(色は名前の横の線と同じ)。押すとその学校だけ、もう一度押すと全部(初心者の点検 12/29) */
        !S.coach && SC.list.length > 1
          ? `<div class="school-legend sh-sch" role="group" aria-label="学校・チームでしぼる">${SC.list.map((x) => `<button type="button" class="chip sh-skc ${esc(SC.cls(x))} ${S.sk === x ? "on" : ""}" data-sh="sk" data-s="${esc(x)}" aria-pressed="${S.sk === x ? "true" : "false"}">${esc(x)} ${e.players.filter((p) => (p.school || "").trim() === x).length}人</button>`).join("")}</div><p class="faint sh-sch-note">色は学校・チーム。押すと、そこだけ出ます。</p>`
          : ""
      }
      <p class="faint" style="margin:0">${S.sview === "graph" && !S.coach ? "選手ごとの、日ごとの勝率のグラフです。" : S.sview === "win" && !S.coach ? "勝率の高い順です。「—」は試合がなかった日です。" : S.sview === "sheet" && !S.coach ? "試合の結果を表で見られます。PDFで保存もできます。" : S.seen ? "点数は20秒ごとに自動で新しくなります。" : "点数は20秒ごとに自動で新しくなります。"}${S.coach ? "" : ` <button class="link-btn" data-sh="reload">今すぐ読み込む</button>`}</p></section>
      <div id="sh-rounds" style="display:contents">${
        (S.sview === "win" || S.sview === "graph") && !S.coach
          ? window.App && App.studentWinHTML
            ? App.studentWinHTML(e, S.sview === "graph" ? "graph" : "")
            : ""
          : S.sview === "sheet" && !S.coach
          ? rs.length
            ? sheet()
            : `<section class="card"><p class="faint" style="margin:0">まだ対戦がありません。顧問・コーチが組むまで待ってください。</p></section>`
          : rounds
          ? liveBox() + elseHint() + rounds
          : `${liveBox()}<section class="card"><p class="sh-none">${elseHint() ? (q || skOn ? `${sh ? `${esc(shLabel(e, sh))}には、` : ""}${q ? `「${esc(q)}」の試合はありません。` : `${esc(S.sk)}の試合はありません。`}` : "") : rs.length && (q || skOn) ? notFound() : sh && rs.length ? `${esc(shLabel(e, sh))}の対戦はまだありません。` : "まだ対戦がありません。顧問・コーチが組むまで待ってください。"}</p>${elseHint()}</section>`
      }</div>`}
      ${S.edit && S.ask ? askHTML(e, pm) : ""}${S.coach && S.pick ? pickHTML() : ""}${S.coach && S.add ? addHTML() : ""}
      <footer class="made-by"><a href="${location.hostname === "huangwox-prog.github.io" ? "https://huangwox-prog.github.io/study-apps/loveall/" : "https://nico-system.com/about/"}" target="_blank" rel="noopener"><span>にこシステムで作成</span></a></footer></main>`;
    if (onlyList) return;
    bindPick(root);
    const sks = document.getElementById("sh-sk");
    if (sks)
      sks.addEventListener("change", () => {
        if (!okToDrop("しぼり方を変える", "しぼり方を変え")) {
          sks.value = S.sk;
          return;
        }
        S.sk = sks.value;
        S.edit = null;
        draw();
      });
    const qi = document.getElementById("sh-q");
    if (!qi) return bind(root); // コーチの成績の画面(検索の欄がない)
    /* 日本語入力の変換中は作り直さない(変換が切れるので)。確定したら絞り込む */
    /* 打つたびに画面全部を作り直さない(スマホでキーボードが閉じたり、入力が切れたりしないように)。試合の一覧だけ入れかえる */
    const applyQ = () => {
      if (S.q === qi.value) return;
      S.q = qi.value;
      const box = document.getElementById("sh-rounds");
      if (!box) return draw();
      const tmp = document.createElement("div");
      drawNow(true, tmp);
      const nb = tmp.querySelector("#sh-rounds");
      if (!nb) return;
      box.innerHTML = nb.innerHTML;
      const bb = document.getElementById("sh-barbox"),
        nbb = tmp.querySelector("#sh-barbox");
      if (bb && nbb) {
        bb.innerHTML = nbb.innerHTML;
        bind(bb);
      }
      bind(box);
    };
    qi.addEventListener("input", (ev) => {
      if (!ev.isComposing) applyQ();
    });
    qi.addEventListener("compositionend", () => setTimeout(applyQ, 0));
    bind(root);
  }

  /* 上に残るバー(.sh-bar)の、貼りついたときの下のはし */
  function barBottom() {
    const bar = document.querySelector(".sh-bar");
    return bar ? (parseFloat(getComputedStyle(bar).top) || 0) + bar.offsetHeight : 0;
  }
  /* el の上のはしを、バーのすぐ下に出す(もう見えていれば動かさない) */
  function showUnderBar(el) {
    if (!el) return;
    const r = el.getBoundingClientRect(),
      b = barBottom() + 8;
    if (r.top >= b && r.top < innerHeight * 0.6) return;
    window.scrollTo({ top: Math.max(0, r.top + window.scrollY - b), behavior: "instant" });
  }
  function qNorm(s) {
    return String(s || "")
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[\s　]+/g, "")
      .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
  }
  function names(pm, ids) {
    return (ids || [])
      .filter(Boolean)
      .map((id) => `<span class="nw">${rbn(pm[id])}</span>`)
      .join("<br>"); // 1人1行(名前の途中で折り返さない)
  }
  /* 本当にありえない点数だけ止める(サーバーの share_score と同じ決まり)。途中の点数・片方だけ・勝負がつく前でも入れてよい */
  function check(e, g) {
    return Core.scoreProblem(e, g);
  }
  function askHTML(e, pm) {
    const x = S.edit,
      m = findMatch(x.r, x.m);
    if (!m) return "";
    const sum = x.g
      .map((g, i) =>
        g[0] != null || g[1] != null
          ? `${e.games > 1 ? `第${i + 1}ゲーム ` : ""}<b>${g[0] ?? ""} - ${g[1] ?? ""}</b>`
          : ""
      )
      .filter(Boolean)
      .join("<br>");
    const btn = (k, t) =>
      `<button class="btn btn-primary" data-sh="${esc(k)}" ${S.busy ? "disabled" : ""}>${S.busy ? "記録しています…" : t}</button>`;
    const err = S.sendErr ? `<div class="auth-msg err" role="alert">${esc(S.sendErr)}</div>` : "";
    const head = `<div class="sh-names"><span>${names(pm, m.a)}</span><span class="faint">vs</span><span>${names(pm, m.b)}</span></div>`;
    if (S.conflict)
      return `<div class="modal-bg"><div class="modal stack sh-confirm" role="alertdialog" aria-modal="true" aria-labelledby="sh-ask">
      <h3 id="sh-ask">ほかの人が先に、この試合を記録しました</h3>${head}
      <div class="sh-sum"><span class="faint">いまの点数</span><br><b>${esc(gTxt(S.conflict))}</b></div>
      <div class="sh-sum"><span class="faint">あなたが入れた点数</span><br>${sum || "なし"}</div>
      <p class="faint" style="margin:0">あなたの点数で上書きしますか？</p>${err}
      <div class="sh-btns"><button class="btn btn-secondary" data-sh="cancel">やめる(いまのまま)</button>${btn("force", "上書きする")}</div></div></div>`;
    const had = (x.base || []).some((g) => g && (g[0] != null || g[1] != null));
    return `<div class="modal-bg"><div class="modal stack sh-confirm" role="alertdialog" aria-modal="true" aria-labelledby="sh-ask">
      <h3 id="sh-ask">${had ? "この記録を更新します。" : "この点数を記録します。"}<br>よろしいですか？</h3>${head}
      ${had ? `<div class="sh-sum"><span class="faint">前の点数</span><br>${esc(gTxt(x.base))}</div>` : ""}
      <div class="sh-sum">${had ? `<span class="faint">新しい点数</span><br>` : ""}${sum || "点数を消します"}</div>
      ${had ? `<p class="faint" style="margin:0">前の点数は書きかわります。</p>` : ""}${err}
      <div class="sh-btns"><button class="btn btn-secondary" data-sh="no">いいえ</button>${btn("yes", "はい")}</div></div></div>`;
  }
  /* 試合中: 「試合開始」を押したか、点数が1つでも入っていて、勝敗がまだ(顧問・コーチの画面と同じ決まり) */
  const liveOf = (o, m) => !o.winner && (m.live === true || (m.live !== false && (m.g || []).some((x) => x && (x[0] != null || x[1] != null))));
  function findMatch(rid, mid) {
    const r = S.data && (S.data.rounds || []).find((x) => x.id === rid);
    return r && r.matches.find((m) => m.id === mid);
  }

  /* ============ コーチ(ほかの学校の顧問・コーチ) ============ */
  const rosterList = () => {
    const R = window.App && App.Roster && App.Roster.get ? App.Roster.get() : null;
    return R ? R.players.filter((p) => p.active !== false) : [];
  };
  const inEvent = (p) =>
    (S.coach.mine || []).includes(p.id) ||
    ((S.data && S.data.players) || []).some((x) => x.name === p.name && (x.school || "") === (p.school || ""));
  function coachBarHTML() {
    const left = rosterList().filter((p) => !inEvent(p)).length;
    return `<section class="card stack coach-bar"><div><b>顧問・コーチとして参加しています</b><span class="faint">自分のマイ選手を入れる・成績を見る・点数を入れることができます。対戦を組むのは主催の顧問・コーチです。</span></div>
    <div class="row"><button class="btn btn-primary btn-sm" data-sh="add-open">選手を入れる(名前・学校・ランク)</button><button class="btn btn-secondary btn-sm" data-sh="pick-open">マイ選手から選んで入れる${left ? `(まだ${left}人)` : ""}</button><div class="seg" role="group"><button class="${S.view !== "stats" ? "on" : ""}" data-sh="view" data-v="list">対戦</button><button class="${S.view === "stats" ? "on" : ""}" data-sh="view" data-v="stats">成績(選手の強さ)</button></div></div></section>`;
  }
  /* 対戦結果の表(押せるところなし・ランクなし)。名前の検索は対戦の一覧と同じ決まり(空白・全角半角・カタカナひらがなを気にしない) */
  /* 選手の「結果の表」: 顧問・コーチの成績の「対戦結果」と同じカード(回転ごと・勝ちは緑)。ランク・番号・操作は出さない(しだ 12/29) */
  const CIRC = "①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳㉑㉒㉓㉔㉕㉖㉗㉘㉙㉚㉛㉜㉝㉞㉟㊱㊲㊳㊴㊵㊶㊷㊸㊹㊺㊻㊼㊽㊾㊿".split("");
  function stSheetHTML(e, sh, only, sk) {
    const pm = Object.fromEntries(e.players.map((p) => [p.id, p])),
      SC = window.App && App.schoolColors ? App.schoolColors(e) : { cls: () => "" },
      many = e.games > 1;
    const schOf = (ids) => [...new Set(ids.filter((id) => pm[id]).map((id) => (pm[id].school || "").trim()).filter(Boolean))].join("・");
    const side = (ids, cls, win) => {
      const list = ids.filter((id) => id && pm[id]),
        sch = schOf(list),
        one = list.length && !sch.includes("・") ? pm[list[0]] : null;
      return `<div class="st-side ${esc(cls)} ${esc(one ? SC.cls(one.school) : "")}"><div class="st-names">${list.map((id) => `<span class="plink" data-pid="${esc(id)}">${esc(pm[id].name)}</span>`).join("<i>・</i>") || `<span class="faint">(空き)</span>`}</div><span class="st-meta">${esc(sch)}${win ? `<span class="st-win">勝ち</span>` : ""}</span></div>`;
    };
    const cards = e.practice.rounds
      .map((r, ri) => {
        if ((sh && !inSSheet(e, r, sh)) || !sheetRound(r)) return "";
        const rows = r.matches
          .map((m, mi) => {
            if (only && !only.has(m)) return "";
            const ids = m.a.concat(m.b);
            if (sk && !ids.some((id) => pm[id] && (pm[id].school || "").trim() === sk)) return "";
            const o0 = Core.pOutcome(e, m),
              fl = !!sk && !m.a.some((id) => pm[id] && (pm[id].school || "").trim() === sk) && m.b.some((id) => pm[id] && (pm[id].school || "").trim() === sk),
              A = fl ? m.b : m.a,
              B = fl ? m.a : m.b,
              wA = o0.winner === (fl ? "b" : "a"),
              wB = o0.winner === (fl ? "a" : "b"),
              live = !o0.winner && liveOf(o0, m),
              dbl = m.a.length === 2 || m.b.length === 2;
            const gs = (m.g || []).slice(0, e.games).filter((x) => x && (x[0] != null || x[1] != null)).map((x) => (fl ? [x[1], x[0]] : x));
            const small = gs.map(([x, y], g) => `<span class="gl ${many ? "" : "one"}">${many ? `<small>第${g + 1}<span class="st-gw">ゲーム</span></small>` : ""}<b>${x ?? ""}</b><i>-</i><b>${y ?? ""}</b></span>`).join("");
            const ga = fl ? o0.gb : o0.ga,
              gb = fl ? o0.ga : o0.gb,
              state = wA ? "a" : wB ? "b" : live ? "live" : "none";
            const big =
              state === "none"
                ? `<b class="st-none">—</b>`
                : !many && small
                  ? ""
                  : `<span class="pst"><span class="${wA ? "w" : ""}">${!many ? (wA ? "勝" : "負") : ga || 0}</span> − <span class="${wB ? "w" : ""}">${!many ? (wB ? "勝" : "負") : gb || 0}</span></span>`;
            const score = `<div class="st-score ${live ? "is-live" : ""}">${small ? `<span class="glines num">${small}</span>` : ""}${big ? (small ? `<span class="gtotal">${big}</span>` : big) : ""}${live ? `<em>試合中</em>` : ""}</div>`;
            return `<div class="st-row ${o0.winner ? "is-done" : live ? "is-live" : ""}"><span class="st-no">${CIRC[mi] || mi + 1}</span><span class="st-kind"><span class="kind ${dbl ? "k-dbl" : "k-sgl"}">${dbl ? "ダブルス" : "シングルス"}</span></span>${side(A, `a ${wA ? "win" : ""}`, wA)}${score}${side(B, `b ${wB ? "win" : ""}`, wB)}</div>`;
          })
          .join("");
        if (!rows) return "";
        const done = r.matches.filter((m) => Core.pOutcome(e, m).winner).length;
        return `<section class="card st-card sh-st"><div class="card-head"><div><h2>${Core.roundNo(e, ri)}回転目</h2><p class="faint">${esc(Core.sheetLabel(e, r.day || 1, Core.vnOf(e, r)))} · ${r.matches.length}試合 · ${done}/${r.matches.length} 終了</p></div>${done === r.matches.length && r.matches.length ? `<span class="chip chip-ok">全試合終了</span>` : ""}</div><div class="st-list">${rows}</div></section>`;
      })
      .join("");
    return cards || `<p class="sh-none">まだ試合がありません。</p>`;
  }
  function sheetBody(e, sh) {
    if (!(window.App && App.sheetHTML)) return "";
    const pm = Object.fromEntries(e.players.map((p) => [p.id, p])),
      qn = qNorm(S.q.trim()),
      sk = S.sk || "";
    // 名前でしぼるときも、試合を抜かずに「出す試合」だけ渡す(抜くと、試合番号が1から付け直される 12/25)
    // 日・会場のタブで選んだところの試合だけ(番号はそのまま)
    const all = e.practice.rounds.filter((r) => (!sh || inSSheet(e, r, sh)) && sheetRound(r)).flatMap((r) => r.matches);
    const only =
      qn || sh
        ? new Set(all.filter((m) => !qn || m.a.concat(m.b).some((id) => pm[id] && (qNorm(pm[id].name).includes(qn) || qNorm(pm[id].school).includes(qn)))))
        : null;
    // PDFのとき(印刷用)は大会の結果表と同じ並びの表。画面では今までの表
    let html = App.printing && App.resultSheetHTML ? App.resultSheetHTML(e, { sk, ids: only }) : stSheetHTML(e, sh, only, sk);
    const any = all.some((m) => (!only || only.has(m)) && (!sk || m.a.concat(m.b).some((id) => pm[id] && (pm[id].school || "").trim() === sk)));
    if (sh && !all.length) return `<p class="sh-none">${esc(shLabel(e, sh))}の対戦はまだありません。</p>`;
    const hitM = (m) =>
      (!sk || m.a.concat(m.b).some((id) => pm[id] && (pm[id].school || "").trim() === sk)) &&
      (!qn || m.a.concat(m.b).some((id) => pm[id] && (qNorm(pm[id].name).includes(qn) || qNorm(pm[id].school).includes(qn))));
    if (sh && (qn || sk) && !any && e.practice.rounds.some((r) => !inSSheet(e, r, sh) && r.matches.some(hitM)))
      return `<p class="sh-none">${esc(shLabel(e, sh))}には、${qn ? `「${esc(S.q.trim())}」` : esc(sk)}の試合はありません。</p>`;
    if ((qn || sk) && !any)
      return `<p class="sh-none">${qn ? `「${esc(S.q.trim())}」は見つかりませんでした。${sk ? `(${esc(sk)}の中で探しています)` : ""}<br>登録されている名前と同じ書き方(漢字・ひらがな・カタカナ)で入れてみてください。` : `${esc(sk)}の試合はまだありません。`}</p>`;
    html = html.replace(/ data-action="[^"]*"/g, "").replace(/<button class="plink([^"]*)"([^>]*)>([\s\S]*?)<\/button>/g, '<span class="plink$1">$3</span>');
    // 念のため: ランクの欄が混ざっていたら消す
    const box = document.createElement("div");
    box.innerHTML = html;
    box.querySelectorAll(".rk").forEach((n) => n.remove());
    return box.innerHTML;
  }
  function printSheet(e) {
    const d = S.data || {};
    const sh = sTabsOn(e) ? sSheet(e) : null;
    const html = `<div class="pp"><div class="pp-head"><b>${esc(d.name || "練習試合")}</b><span>対戦結果${sh ? ` · ${esc(shLabel(e, sh))}` : ""}${S.sk ? ` · ${esc(S.sk)}` : ""}${S.q.trim() ? ` · 「${esc(S.q.trim())}」` : ""}</span><span>${esc(d.date || "")}</span></div>${(() => {
      // PDFのときだけ、名前のあとに学年を出す
      if (window.App) App.printing = true;
      try {
        return sheetBody(e, sh);
      } finally {
        if (window.App) App.printing = false;
      }
    })()}</div>`;
    window.ppPrint(html);
  }
  function coachStatsHTML(e) {
    const html = window.App && App.coachStatsHTML ? App.coachStatsHTML(e) : "";
    return `<section class="card stack"><h2 style="margin:0">成績(選手の強さ)</h2><p class="faint" style="margin:0">学校に関係なく、勝率の高い順。シングルス・ダブルス・日ごとの勝率も出ます。</p>${html.replace(/ data-action="[^"]*"/g, "")}</section>`;
  }
  function pickHTML() {
    const list = rosterList(),
      sel = S.pick || [];
    return `<div class="modal-bg"><div class="modal stack"><div class="card-head" style="margin:0"><div><h2>マイ選手から選んで入れる</h2><p class="faint" style="margin:0">チェックを入れた人だけ、この練習試合に入ります。</p></div><button class="btn btn-ghost btn-sm" data-sh="pick-close">やめる</button></div>
    ${
      list.length
        ? `<div class="row"><button class="btn btn-ghost btn-sm" data-sh="pick-all">まだ入っていない人を全部選ぶ</button>${sel.length ? `<button class="btn btn-ghost btn-sm" data-sh="pick-none">選ぶのをやめる</button>` : ""}</div>
      <div class="rs-picks">${list
        .map((p) => {
          const done = inEvent(p),
            on = sel.includes(p.id);
          return `<label class="rs-pick ${done ? "is-in" : ""} ${on ? "on" : ""}"><input type="checkbox" data-pick="${esc(p.id)}" ${on ? "checked" : ""} ${done ? "disabled" : ""}><span><b>${esc(p.name)}</b><span class="faint">${esc(p.school || "")}<span class="rk"> · ランク${p.level || 3}</span>${p.tag ? " · " + esc(p.tag) : ""}${done ? " · 入っています" : ""}</span></span></label>`;
        })
        .join("")}</div>
      <div class="row"><button class="btn btn-primary" data-sh="pick-go" ${sel.length ? "" : "disabled"}>${sel.length}人を入れる</button></div>`
        : `<p style="margin:0">マイ選手がまだいません。はじめの画面の「マイ選手」で登録してから来てください。</p>`
    }</div></div>`;
  }
  /* マイ選手に入っていない人も、名前・学校・ランクを打って入れられる(続けて何人でも) */
  function addHTML() {
    const R = window.App && App.Roster && App.Roster.get ? App.Roster.get() : null,
      sc = S.addSchool ?? ((R && R.school) || "");
    return `<div class="modal-bg"><form class="modal stack" id="sh-add"><div class="card-head" style="margin:0"><div><h2>選手を入れる</h2><p class="faint" style="margin:0">名前・学校・ランクを入れて「入れる」。続けて何人でも入れられます。</p></div><button type="button" class="btn btn-ghost btn-sm" data-sh="add-close">× 閉じる</button></div>
    <label class="field"><span>名前</span><input class="input" name="name" id="sh-add-name" maxlength="30" autocomplete="off" required></label>
    <label class="field"><span>学校・チーム</span><input class="input" name="school" maxlength="30" autocomplete="off" value="${esc(sc)}"></label>
    <div class="field"><span>ランク(5がいちばん強い)</span><span class="lvpick">${[1, 2, 3, 4, 5].map((i) => `<button type="button" class="lv-b ${i === (S.addLv || 3) ? "cur" : ""}" data-sh="add-lv" data-lv="${esc(i)}">${i}</button>`).join("")}</span></div>
    ${S.addMsg ? `<p class="note" style="margin:0">${esc(S.addMsg)}</p>` : ""}
    <button class="btn btn-primary" type="submit">入れる</button></form></div>`;
  }
  async function addSubmit(f) {
    const name = String(f.elements.name.value || "").trim(),
      school = String(f.elements.school.value || "").trim();
    if (!name || S.busy) return;
    S.addSchool = school;
    S.busy = true;
    const { data, error } = await call("coach_add_players", {
      p_owner: S.coach.owner,
      p_event: S.coach.event,
      p_players: [{ rid: "m-" + Math.random().toString(36).slice(2, 12), name, school, level: S.addLv || 3, grade: 0 }],
    });
    S.busy = false;
    if (error) {
      toast(/not a coach/.test(error.message || "") ? "この練習試合の顧問・コーチではありません。顧問・コーチ用コードを入れ直してください" : jaErr(error));
      return;
    }
    S.addMsg = data ? `${name}(${school || "学校なし"}・ランク${S.addLv || 3})を入れました。主催の顧問・コーチの画面にも出ます` : `${name}(${school || "学校なし"})は、もう入っています`;
    await load(S.code, true);
    const n = document.getElementById("sh-add-name");
    if (n) n.focus();
  }
  function bindPick(root) {
    const af = root.querySelector("#sh-add");
    if (af)
      af.addEventListener("submit", (ev) => {
        ev.preventDefault();
        addSubmit(af);
      });
    root.querySelectorAll("[data-pick]").forEach((x) =>
      x.addEventListener("change", () => {
        const id = x.dataset.pick;
        S.pick = (S.pick || []).filter((y) => y !== id);
        if (x.checked) S.pick.push(id);
        draw();
      })
    );
  }
  async function coachAct(k, b) {
    if (k === "view") {
      S.view = b.dataset.v;
      return draw();
    }
    if (k === "add-open") {
      S.add = true;
      S.addMsg = "";
      draw();
      const n = document.getElementById("sh-add-name");
      if (n) n.focus();
      return;
    }
    if (k === "add-close") {
      S.add = false;
      return draw();
    }
    if (k === "add-lv") {
      S.addLv = Number(b.dataset.lv);
      const f = document.getElementById("sh-add"),
        nm = f && f.elements.name.value,
        sc = f && f.elements.school.value;
      S.addSchool = sc;
      draw();
      const f2 = document.getElementById("sh-add");
      if (f2 && nm) f2.elements.name.value = nm;
      return;
    }
    if (k === "pick-open") {
      if (window.App && App.Roster && App.Roster.load && !rosterList().length) await App.Roster.load();
      S.pick = [];
      return draw();
    }
    if (k === "pick-close") {
      S.pick = null;
      return draw();
    }
    if (k === "pick-all") {
      S.pick = rosterList().filter((p) => !inEvent(p)).map((p) => p.id);
      return draw();
    }
    if (k === "pick-none") {
      S.pick = [];
      return draw();
    }
    if (k === "pick-go") {
      const ids = S.pick || [];
      const ps = rosterList()
        .filter((p) => ids.includes(p.id))
        .map((p) => ({ rid: p.id, name: p.name, ...(p.kana ? { kana: p.kana } : {}), school: p.school || "", level: p.level || 3, grade: p.grade || 0 }));
      if (!ps.length || S.busy) return;
      S.busy = true;
      b.disabled = true;
      const { data, error } = await call("coach_add_players", { p_owner: S.coach.owner, p_event: S.coach.event, p_players: ps });
      S.busy = false;
      if (error) {
        toast(/not a coach/.test(error.message || "") ? "この練習試合の顧問・コーチではありません。顧問・コーチ用コードを入れ直してください" : jaErr(error));
        return draw();
      }
      S.coach.mine = (S.coach.mine || []).concat(ps.map((p) => p.rid));
      S.pick = null;
      toast(data ? `${data}人を入れました。主催の顧問・コーチの画面にも出ます` : "もう入っている人だけでした");
      return load(S.code, true);
    }
  }
  /* 切り替えのバーを、上の帯(ナビ)のすぐ下に貼りつける。バーがあるときは「探す」の欄は貼りつけない(上が埋まらないように) */
  function pinBar() {
    /* 大会の種目のタブも、練習試合のバーと同じく上に残す(初心者の点検 12/29: 下のほうから種目を変えられなかった) */
    const tkt = document.querySelector(".sh-tk .tk-tabs");
    if (tkt) {
      const nv = document.querySelector(".nav");
      tkt.style.top = (nv && getComputedStyle(nv).position === "sticky" ? nv.offsetHeight : 0) + "px";
    }
    const bar = document.querySelector(".sh-bar");
    if (!bar) return;
    const nav = document.querySelector(".nav"),
      sr = document.querySelector(".sh-search");
    if (sr) sr.style.position = "static";
    bar.style.top = (nav && getComputedStyle(nav).position === "sticky" ? nav.offsetHeight : 0) + "px";
    // 選んでいるタブが横に隠れていたら、見えるところへ
    bar.querySelectorAll(".day-tabs").forEach((row) => {
      const on = row.querySelector(".day-tab.on");
      if (on && row.scrollWidth > row.clientWidth) {
        const a = on.getBoundingClientRect(),
          b = row.getBoundingClientRect();
        row.scrollLeft = Math.max(0, row.scrollLeft + a.left - b.left - (b.width - a.width) / 2);
      }
    });
  }
  /* タブを押したあと: 選んだ日・回転の試合の始まりを、バーのすぐ下に出す */
  function toBarTop() {
    const bar = document.querySelector(".sh-bar"),
      first = document.querySelector("#sh-rounds > *");
    if (!bar || !first) return;
    window.scrollBy(0, first.getBoundingClientRect().top - bar.getBoundingClientRect().bottom - 10);
  }
  /* 回転のタブを押したとき: 「いま試合中」の欄をとばして、選んだ回転の見出しをバーのすぐ下に(初心者の点検 12/29: 1回転目を押しても いま試合中 が出ていた) */
  function toRoundTop() {
    const bar = document.querySelector(".sh-bar"),
      sec = [...document.querySelectorAll("#sh-rounds > section.card")].find((x) => !x.classList.contains("now-box"));
    if (!bar || !sec) return toBarTop();
    window.scrollBy(0, sec.getBoundingClientRect().top - bar.getBoundingClientRect().bottom - 10);
  }
  function bind(root) {
    pinBar();
    // 練習試合: 名前を押すと、その人で探したとき(次の試合・その人の試合と点数)と同じ画面。もう一度押すと全部に戻る
    // 「結果の表」「勝率」の名前も同じ(勝率の表からは、試合が並ぶ「対戦・点数」へ動く)
    if (!S.coach)
      root.querySelectorAll(".sh-sheet .plink, .wr-table .c-name [data-pid], .wr-table .c-name > b, .wl-name [data-pid], .wl-name > b").forEach((n) => {
        if (n.querySelector("[data-pid]")) return; // ペアは1人ずつ
        const c = n.cloneNode(true);
        c.querySelectorAll("rt").forEach((x) => x.replaceWith(""));
        n.dataset.pq = c.textContent.trim();
        n.classList.add("tks-nb");
      });
    root.querySelectorAll("[data-pq]").forEach((b) =>
      b.addEventListener("click", () => {
        S.q = S.q === b.dataset.pq && S.sview !== "win" && S.sview !== "graph" ? "" : b.dataset.pq;
        if (S.sview === "win" || S.sview === "graph") S.sview = "list";
        drawNow();
        const box = document.querySelector(".sh-search");
        if (box) box.scrollIntoView({ behavior: "smooth", block: "start" });
      })
    );
    root.querySelectorAll("[data-sh]").forEach((b) => b.addEventListener("click", () => act(b.dataset.sh, b)));
    /* コート名:「1」「A1」「1コート」「第2コート」など8文字まで。全角英数は半角に、英字は大文字に。決まったら(欄を離れたら)すぐ記録する
       (打っている途中は日本語の変換を切らないよう、そろえるのは欄を離れたときだけ) */
    root.querySelectorAll(".sh-court").forEach((inp) => {
      const norm = () => Core.courtName(inp.value);
      inp.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") inp.blur();
      });
      inp.addEventListener("change", () => saveCourt(inp, norm()));
    });
    /* 点数の欄:全角でも入る。2けた入れたら次の欄へ(顧問・コーチの画面と同じ) */
    const boxes = [...root.querySelectorAll(".pm-extra .score")],
      pts = S.data ? ev().points : 21,
      cap = S.data ? Core.scoreCap(ev()) : Core.scoreCap({ points: pts });
    /* 勝ち負けが決まったら(2ゲーム先取で2-0など)、残りのゲームは飛ばして「記録する」へ */
    const decided = () => {
      if (!S.data) return false;
      const g = [];
      for (let k = 0; k < boxes.length; k += 2) {
        const a = boxes[k].value === "" ? null : Number(boxes[k].value),
          b = boxes[k + 1] && boxes[k + 1].value !== "" ? Number(boxes[k + 1].value) : null;
        g.push([a, b]);
      }
      try {
        return !!Core.pOutcome(ev(), { a: ["x"], b: ["y"], g }).winner;
      } catch (x) {
        return false;
      }
    };
    const next = (i) => {
      if (i % 2 === 1 && decided()) {
        const sv = root.querySelector('.pm-extra [data-sh="save"]');
        if (sv) return sv.focus();
      }
      const n = boxes[i + 1];
      if (!n) return;
      n.focus();
      n.select();
    };
    boxes.forEach((inp, i) => {
      /* 1けたでも、2けたにできない数字(15点なら3〜9・0)なら、すぐ次の欄へ。2けたになったら次の欄へ */
      const done = (v) => v.length === 2 || (v.length === 1 && (v === "0" || Number(v) * 10 > cap));
      const take = (composing) => {
        const v = inp.value.normalize("NFKC").replace(/\D/g, "").slice(0, 2);
        if (composing) {
          /* 日本語入力:2けたで確定させ、確定したら次の欄へ */
          if (v.length >= 2) {
            inp._adv = true;
            inp.blur();
          }
          return;
        }
        if (inp.value !== v) inp.value = v;
        if (!S.edit || !S.edit.g[+inp.dataset.g]) return; // 閉じたあと(画面を作り直したとき)に届いた知らせは無視
        S.edit.g[+inp.dataset.g][+inp.dataset.s] = v === "" ? null : Number(v);
        if ((document.activeElement === inp || inp._adv) && done(v)) {
          inp._adv = false;
          next(i);
        }
        inp._adv = false;
      };
      inp.addEventListener("input", (ev) => take(ev.isComposing));
      inp.addEventListener("compositionend", () => {
        inp._adv = inp._adv || inp.value.normalize("NFKC").replace(/\D/g, "").length >= 1;
        setTimeout(() => take(false), 0);
      });
      inp.addEventListener("blur", () => {
        if (!inp._adv) take(false);
      });
      /* 押したら中身を選ぶ(直すとき、打った数字で置きかわる) */
      inp.addEventListener("focus", () => {
        inp._fresh = true;
        inp.select();
      });
      /* 押したすぐあと、指(マウス)を離したときに選びが外れないようにする */
      inp.addEventListener("mouseup", (ev) => {
        if (inp._fresh) {
          ev.preventDefault();
          inp.select();
        }
        inp._fresh = false;
      });
      inp.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          if (boxes[i + 1]) next(i);
          else act("save");
        }
      });
    });
  }
  /* 開いている試合に、まだ記録していない点数があるか(記録済みの点数と比べる) */
  function editDirty() {
    if (!S.edit) return false;
    const m = findMatch(S.edit.r, S.edit.m),
      cur = (m && m.g) || [];
    return S.edit.g.some((g, i) => (g[0] ?? null) !== ((cur[i] || [])[0] ?? null) || (g[1] ?? null) !== ((cur[i] || [])[1] ?? null));
  }
  /* 入れかけの点数があるのに画面を切り替える・出るときは確かめる(しだ 12/26「確認を出そう」) */
  function okToDrop(verb, stem) {
    if (!editDirty()) return true;
    return confirm(`記録していない点数があります。${verb}と、入れかけの点数は消えます。${stem}ますか？`);
  }
  async function act(k, b) {
    if (k === "nowtg") {
      S.nowOpen = !S.nowOpen;
      draw();
      return;
    }
    /* 見るだけ: 点数・コート・試合開始は何もしない。「コードを入れ直す」は出さないが、来たら はじめの画面へ */
    if (S.seen && /^(edit|save|yes|force|no|cancel|live)$/.test(k)) return;
    if (S.seen && k === "leave") k = "home";
    if (k === "login") {
      /* ログインの画面へ(はじめの画面の「ログイン・新規登録」と同じ)。#seen と控えを消してから(読み込み直しでまたここに来ないように) */
      stopPoll();
      seenClear();
      try {
        sessionStorage.removeItem("sumatch-code");
        history.replaceState(null, "", location.pathname);
      } catch (e) {}
      if (window.Cloud && window.Cloud.goLogin) window.Cloud.goLogin();
      else location.href = location.pathname;
      return;
    }
    if (S.coach && /^(view|pick-|add-)/.test(k)) return coachAct(k, b);
    if ((k === "home" || k === "leave") && !okToDrop("この画面を出る", "この画面を出")) return;
    if ((k === "home" || k === "leave") && !S.seen && obRead(S.code).length && !confirm(`まだ送っていない点数が${obRead(S.code).length}試合あります。この端末に残るので、同じコードでまた開いて電波がつながると送られます。この画面を出ますか？`)) return;
    if (k === "live") return saveLive(b);
    if (k === "home") {
      /* はじめの画面(ログインしていればいつもの画面、していなければログインの画面)へ */
      stopPoll();
      try {
        sessionStorage.removeItem("sumatch-code");
      } catch (e) {}
      seenClear();
      location.href = location.pathname;
      return;
    }
    if (k === "leave" && S.coach) {
      stopPoll();
      location.href = location.pathname;
      return;
    }
    if (k === "leave") {
      stopPoll();
      if (S.data) {
        S.data = null;
        S.code = "";
        S.sday = 0;
        S.svn = "";
        S.spick = false;
        S.sround = "";
        S.err = "";
        try {
          sessionStorage.removeItem("sumatch-code");
          history.replaceState(null, "", location.pathname + "#join");
        } catch (e) {}
        draw();
      } else location.href = location.pathname;
      return;
    }
    if (k === "reload") {
      if (!okToDrop("読み込み直す", "読み込み直し")) return;
      return load(S.code);
    }
    if (k === "sview") {
      if (!okToDrop("見かたを切り替える", "見かたを切り替え")) return;
      S.sview = b.dataset.v === "sheet" || b.dataset.v === "win" || b.dataset.v === "graph" ? b.dataset.v : "list";
      S.edit = null;
      draw();
      /* 上のバーで切り替えたとき: 下のほうにいたら、切り替えた中身の始まりへ(しだ 12/28) */
      const top = app().querySelector("#sh-rounds > *");
      if (top && top.getBoundingClientRect().top < barBottom()) showUnderBar(top);
      return;
    }
    if (k === "pdf") return printSheet(ev());
    if (k === "sday" || k === "svn") {
      if (!okToDrop("切り替える", "切り替え")) return;
      S.sday = Number(b.dataset.d) || 1;
      S.svn = k === "svn" ? b.dataset.vn || "" : ""; // 日を選んだら、その日の会場は自動(学校でしぼっていれば、その学校の会場)
      S.spick = true;
      S.sround = ""; // 日・会場を変えたら、回転はその日のいまの回転に
      S.edit = null;
      draw();
      toBarTop();
      return;
    }
    if (k === "sk") {
      if (!okToDrop("しぼり方を変える", "しぼり方を変え")) return;
      S.sk = S.sk === (b.dataset.s || "") ? "" : b.dataset.s || "";
      S.edit = null;
      draw();
      return;
    }
    if (k === "sround") {
      if (!okToDrop("切り替える", "切り替え")) return;
      S.sround = b.dataset.r || "";
      S.edit = null;
      draw();
      toRoundTop();
      return;
    }
    if (k === "edit") {
      const m = findMatch(b.dataset.r, b.dataset.m);
      if (!m) return;
      if (S.edit && S.edit.r === b.dataset.r && S.edit.m === b.dataset.m) {
        /* もう開いている試合:入れかけの数字は消さない */
        const box = app().querySelector(".pm-extra .score");
        if (box) box.focus();
        return;
      }
      const n = ev().games;
      /* 別の試合を開くとき、打ちかけの数字はとっておく(戻ってきたら続きから) */
      if (S.edit) S.drafts[S.edit.m] = S.edit;
      const qd = obOf(b.dataset.m),
        from = qd ? qd.g : m.g;
      S.edit = (!qd && S.drafts[b.dataset.m]) || {
        r: b.dataset.r,
        m: b.dataset.m,
        base: JSON.parse(JSON.stringify(qd ? qd.base || [] : m.g || [])),
        g: Array.from({ length: n }, (_, i) => {
          const g = (from || [])[i] || [null, null];
          return [g[0] ?? null, g[1] ?? null];
        }),
      };
      delete S.drafts[b.dataset.m];
      S.edit.err = "";
      S.ask = false;
      /* ためていた点数が、ほかの人の記録とぶつかった: いつもの「ほかの人が先に記録しました」で選んでもらう */
      if (qd && qd.conflict) {
        S.ask = true;
        S.conflict = JSON.parse(JSON.stringify(m.g || []));
        S.sendErr = "";
        return draw();
      }
      draw();
      const f = app().querySelector(".pm-extra .score");
      if (f) {
        /* 開いた試合の番号と名前が、上に残るバーの下に隠れないように(しだ 12/28) */
        f.focus({ preventScroll: true });
        showUnderBar(f.closest(".pmatch"));
      }
      return;
    }
    if (k === "cancel") {
      if (S.edit && !S.conflict && editDirty() && !confirm("記録していない点数があります。閉じると消えます。閉じますか？")) return;
      if (S.edit && S.conflict) obDrop(S.edit.m); // ためていた点数より、いまの点数を残すと決めた
      S.edit = null;
      S.conflict = null;
      draw();
      return;
    }
    if (k === "save") {
      S.edit.err = check(ev(), S.edit.g);
      if (S.edit.err) {
        draw();
        return;
      }
      S.ask = true;
      draw();
      return;
    }
    if (k === "no") {
      S.ask = false;
      S.conflict = null;
      draw();
      return;
    }
    if (k === "yes" || k === "force") {
      if (S.busy) return;
      S.busy = true;
      S.sendErr = "";
      draw();
      let g = S.edit.g.slice();
      while (g.length > 1 && g[g.length - 1][0] == null && g[g.length - 1][1] == null) g.pop();
      const { data, error } = await call("share_score", {
        p_code: S.code,
        p_round: S.edit.r,
        p_mid: S.edit.m,
        p_g: g,
        /* 開いたときの点数。ほかの人が先に記録していたら、サーバーが止めて知らせる。「上書きする」を選んだときは、いまの点数を渡す */
        p_base: k === "force" && S.conflict ? S.conflict : S.edit.base,
      });
      S.busy = false;
      if (error && /conflict/.test(error.message || "")) {
        await load(S.code, true);
        const m = findMatch(S.edit.r, S.edit.m);
        S.conflict = JSON.parse(JSON.stringify((m && m.g) || []));
        draw();
        return;
      }
      if (isNet(error)) {
        /* 電波: この端末にためて、つながったら自動で送る(しだ 12/27)。開いたときの点数(base)もいっしょに残す */
        obPut({ r: S.edit.r, m: S.edit.m, g, base: k === "force" && S.conflict ? S.conflict : S.edit.base, at: Date.now() });
        S.ask = false;
        S.conflict = null;
        S.sendErr = "";
        S.edit = null;
        draw();
        toast("電波がないので、この端末にためました。つながったら自動で送ります");
        return;
      }
      S.ask = false;
      S.conflict = null;
      if (error || !data) {
        const msg = error ? jaErr(error) : "このコードは使えなくなりました(顧問・コーチが止めたか、新しいコードにしたか、試合の日から1か月たちました)。";
        if (error && /bad score/.test(error.message || "")) {
          S.edit.err = msg;
          draw();
          return;
        }
        S.edit = null;
        toast(msg);
        if (error && /not found/.test(error.message || "")) return load(S.code, true);
        if (!error) {
          S.data = null;
          S.err = msg;
        }
        draw();
        return;
      }
      obDrop(S.edit.m);
      S.data = data;
      S.edit = null;
      S.flash = null;
      draw();
      toast("記録しました");
    }
  }

  async function saveCourt(inp, v) {
    if (S.seen) return;
    const m = findMatch(inp.dataset.r, inp.dataset.m);
    inp.value = v;
    if (!m || (m.ct || "") === v) return;
    const { data, error } = await call("share_court", {
      p_code: S.code,
      p_round: inp.dataset.r,
      p_mid: inp.dataset.m,
      p_ct: v,
    });
    if (error || !data) {
      toast(error ? jaErr(error) : "このコードは使えなくなりました(顧問・コーチが止めたか、新しいコードにしたか、試合の日から1か月たちました)。");
      return load(S.code, true);
    }
    S.data = data;
    const r = S.data.rounds.find((x) => x.id === inp.dataset.r),
      dup = v && r ? r.matches.map((x, i) => (x.id !== inp.dataset.m && x.ct === v ? i + 1 : 0)).filter(Boolean) : [];
    toast(
      dup.length
        ? `${Core.courtLabel(v)}は重複しています(この回転の${dup.join("・")}番の試合でも使っています)`
        : v
          ? `${Core.courtLabel(v)}にしました`
          : "コート番号を消しました"
    );
    if (!S.edit) draw();
  }

  /* 試合開始: 押すと「試合中」(顧問・コーチの画面にも出る)。もう一度押すと取り消し */
  async function saveLive(b) {
    if (S.seen) return;
    const m = findMatch(b.dataset.r, b.dataset.m);
    if (!m || S.busy) return;
    const on = !liveOf(Core.pOutcome(ev(), m), m);
    S.busy = true;
    b.disabled = true;
    const { data, error } = await call("share_live", { p_code: S.code, p_round: b.dataset.r, p_mid: b.dataset.m, p_on: on });
    S.busy = false;
    if (error || !data) {
      toast(error ? jaErr(error) : "このコードは使えなくなりました(顧問・コーチが止めたか、新しいコードにしたか、試合の日から1か月たちました)。");
      return load(S.code, true);
    }
    S.data = data;
    toast(on ? "試合中にしました" : "試合中を取り消しました");
    if (!S.edit) draw();
  }

  function stopPoll() {
    clearInterval(S.timer);
    S.timer = null;
  }
  function startPoll() {
    stopPoll();
    S.timer = setInterval(() => {
      if (S.data && !S.busy && !S.ask && !S.add && !S.pick && document.visibilityState === "visible") load(S.code, true);
    }, POLL_MS);
  }

  window.Share = {
    /* 生徒用ページを開く(code があれば、すぐ確かめる) */
    /* fb: はじめの画面の「選手コードで見た試合」のカードから入ったとき { owner, event }。このコードが切れていたら見るだけで開く */
    open(code, coach, fb) {
      S.on = true; // 生徒用ページを出している間は、いつもの画面の描き直し(お知らせの読み込みなど)で上書きしない
      S.coach = coach || null;
      S.seq++;
      S.seenFrom = "";
      S.fallback = !coach && fb && fb.owner && fb.event && code ? { owner: String(fb.owner), event: String(fb.event), code: String(code) } : null;
      // いつもの入り方(コード)では、見るだけの控えを消す(前の控えで別の試合に入らないように)
      if (S.seen) S.data = null;
      S.seen = null;
      seenClear();
      S.view = "list";
      S.pick = null;
      if (!document.getElementById("sh-css")) {
        const st = document.createElement("style");
        st.id = "sh-css";
        st.textContent = CSS;
        document.head.appendChild(st);
      }
      document.title = "選手用コードで参加 | にこシステム";
      if (!S.onlineHooked) {
        S.onlineHooked = true;
        window.addEventListener("online", () => S.on && S.code && !S.seen && load(S.code, true));
      }
      let saved = "";
      try {
        saved = sessionStorage.getItem("sumatch-code") || "";
      } catch (e) {}
      const c = String(code || saved || "").replace(/\D/g, "");
      startPoll();
      if (c.length === CODE_LEN) load(c);
      else {
        S.code = c;
        draw();
      }
    },
    /* 見るだけで開く(はじめの画面の「選手コードで見た試合」から。コードが使えなくなった試合)。seen_get で読む。点数などは送らない */
    /* from: コードが切れて切り替えたときの、そのコード(見るだけも見られなければ、コードの画面に戻す) */
    openSeen(owner, event, from) {
      owner = String(owner || "");
      event = String(event || "");
      if (!owner || !event) return;
      S.on = true;
      S.seq++;
      S.seenFrom = from ? String(from) : "";
      S.fallback = null;
      S.coach = null;
      S.view = "list";
      S.pick = null;
      S.seen = { owner, event };
      Object.assign(S, { data: null, code: "", err: "", busy: false, q: "", tkQ: "", tkCat: null, tkF: "all", nowOpen: false, sk: "", sview: "list", sday: 0, svn: "", spick: false, sround: "", edit: null, ask: false, drafts: {}, conflict: null, sendErr: "", flash: null, meFor: null, loadedKey: "" });
      if (!document.getElementById("sh-css")) {
        const st = document.createElement("style");
        st.id = "sh-css";
        st.textContent = CSS;
        document.head.appendChild(st);
      }
      document.title = "選手コードで見た試合 | にこシステム";
      try {
        sessionStorage.removeItem("sumatch-code");
        sessionStorage.setItem(SEEN_KEY, JSON.stringify(S.seen));
        history.replaceState(null, "", location.pathname + "#seen");
      } catch (e) {}
      startPoll();
      load("");
    },
    /* 開き直したとき: URL が #seen で、この画面の控えがあれば見るだけで開く({ owner, event })。?code= があれば、そちらが先 */
    seenWanted() {
      let v = null;
      try {
        const p = new URLSearchParams(location.search);
        if (p.has("code") || p.has("coach") || p.has("ref") || p.has("entry") || p.has("order")) {
          sessionStorage.removeItem(SEEN_KEY);
          return null;
        }
        if (location.hash !== "#seen") return null;
        v = JSON.parse(sessionStorage.getItem(SEEN_KEY) || "null");
        if (!v || typeof v.owner !== "string" || typeof v.event !== "string" || !v.owner || !v.event) {
          sessionStorage.removeItem(SEEN_KEY);
          history.replaceState(null, "", location.pathname + location.search);
          return null;
        }
      } catch (e) {
        return null;
      }
      return { owner: v.owner, event: v.event };
    },
    isOn: () => !!S.on,
    /* テスト用: 大会の選手用ページをサーバーなしで描く */
    _tkTest(d) {
      S.on = true;
      S.data = d;
      S.err = "";
      drawNow();
    },
    /* URL が ?code=12345678 か #join のとき、生徒用ページで開く */
    wanted() {
      const p = new URLSearchParams(location.search);
      if (p.has("code")) return p.get("code") || "";
      return location.hash === "#join" ? "" : null;
    },
  };
})();
