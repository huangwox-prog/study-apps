  // ---- src/base/80-actions.js: ボタンを押したとき(App.A)。前の app-base.js を分けたもの(build で 00〜90 を順につなげて1つにもどす) ----
  /* ============ 操作(ボタン・入力) ============ */
  const A = App.A,
    Ch = App.Ch,
    F = App.F;
  const guestCount = () => {
    try {
      localStorage.setItem(GUEST_MADE_KEY, String(guestMade() + 1));
    } catch (x) {}
  };
  /* 練習試合は、ホームで「練習試合」を押したらすぐ開く(名前を入れる画面は出さない。しだ 1/1)。
     何も変えないうちは保存しない(ui.fresh にidを持つだけ)。何か1つ変えたら Store.save で普通の試合になる。
     何も変えずにほかの画面へ移ったら、なかったことにする(間違えて押しても、空の試合がたまらない)。
     もう保存してある試合は、空でもここでは消さない */
  App.freshKeep = () => {
    const e = ui.fresh && events[ui.fresh];
    if (e) Store.save(e);
  };
  App.freshSaved = (e) => {
    if (ui.fresh !== e.id) return;
    ui.fresh = null;
    if (e.guestMade) guestCount();
  };
  App.freshDrop = () => {
    const id = ui.fresh;
    if (!id || (ui.view === "event" && currentId === id)) return;
    // 打ちかけの字があるときは残す
    if (events[id] && [...document.querySelectorAll(".page input:not([type=checkbox]):not([type=radio]),.page textarea")].some((x) => x.value !== x.defaultValue && x.value.trim())) return App.freshKeep();
    ui.fresh = null;
    delete events[id];
    if (currentId === id) currentId = null;
  };
  function newEvent(mode, name, type, extra, fresh) {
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
    if (extra) Object.assign(e, extra);
    // 団体戦のリーグ戦は、順位に「マッチの差」を使うので、初めは勝ちが決まっても最後まで行う(12/25)
    if (e.type === "team" && e.mode === "league" && e.tieCut == null) e.tieCut = false;
    if (mode === "practice") {
      e.games = 3;
      e.points = 15;
    }
    if (isGuest()) {
      /* ログインせずに作った試合(人数の制限なし)。作った数を覚えておく */
      e.guestMade = true;
      if (!fresh) guestCount();
    }
    events[e.id] = e;
    currentId = e.id;
    ui.view = "event";
    ui.tab = "players";
    ui.createMode = null;
    if (fresh) Object.assign(ui, { fresh: e.id, freshAt: Date.now() });
    else Store.save(e);
    render();
    scrollTo(0, 0);
  }
  App.newEvent = newEvent;
  /* 大会(リーグ戦・トーナメント)で、選手・ペアを消す前の確かめ(1/2)。消してよければ true。
     前は、まだ試合をしていない人を消すと、確認なしで表と全員の結果が消えていた。
     結果が入ったトーナメント表に出ている人は消さず、かわりに欠席(出欠確認と同じ)にするか聞く */
  const KEEP_MS = 8000;
  function okDelPlayer(e, p, gone) {
    const u = Core.drawUse(e, gone);
    if (!u.ids.length) return true;
    const team = e.type === "team",
      em = Core.entryMap(e),
      br = e.mode === "tournament",
      last = team ? `「${em[u.ids[0]].name}」の最後の1人` : "";
    if (br && !u.any) return askOk(team ? `${p.name} は${last}です。消すと、作ってある表の「${em[u.ids[0]].name}」の場所は空き(相手は不戦勝)になります。消しますか？` : `${p.name} は、作ってある表に入っています。消すと、表のその場所は空き(相手は不戦勝)になります。消しますか？`);
    if (!br) {
      if (!u.own) return askOk(`${p.name} は${team ? `${last}で、` : "、"}リーグに入っています。消すと、リーグからも外れます(ほかの結果は残ります)。消しますか？`);
      return askOk(`${p.name} は${team ? `${last}で、` : "、"}もう試合の結果が入っています。消すと、その結果も消えて、順位も変わります。消しますか？${e.taikai && !team ? "\n\n出られなくなっただけのときは、消さずに、大会の画面の「出欠確認」で欠席にしてください。" : ""}`);
    }
    const no = (t) => (App.toast(t, KEEP_MS), false);
    if (team) return no(`${p.name} は${last}なので消せません(消すと、チームの結果も消えるため)`);
    const ab = App.tkAbsentOf ? App.tkAbsentOf(e, p) : null;
    if (ab && ab.on) return no(`${p.name} は、もう欠席になっています。表の名前は残ります`);
    // もう負けた人・優勝した人など、残りの試合がない人
    const st = Core.bracketState(e),
      ms = Core.bracketMatches(st),
      mine = ms.filter((n) => u.ids.includes(n.a) || u.ids.includes(n.b)),
      out = mine.some((n) => n.o && n.o.winner && !u.ids.includes(n.o.winner)) || u.ids.includes(st.champion);
    if (out && !mine.some((n) => !(n.o && n.o.winner))) return no(`${p.name} は、もう試合の結果が入っているので消せません`);
    if (!ab) return no(`${p.name} は、結果が入った表に出ているので消せません。試合に出ないときは、その試合の「棄権なし」の欄で棄権を選んでください`);
    if (askOk(`${p.name} は、結果が入った表に出ているので消せません。\nかわりに、欠席にしますか？\n\n${isDbl(e) ? `「${em[u.ids[0]].name}」` : p.name + " "}の残りの試合が棄権になります。${ab.cats.length ? `${ab.cats.map((c) => `「${c}」`).join("")}の試合も棄権になります。` : ""}表と、入れた結果はそのままです。`)) ab.set();
    return false;
  }
  /* ペアを解く(解除・組み直し)前の確かめ。解いてよければ true */
  function okUnpair(e, prs) {
    const u = Core.drawUse(e, prs.map((x) => x.id));
    if (!u.ids.length) return true;
    const nm = `「${u.ids.map((id) => Core.entryMap(e)[id].name).join("」「")}」`;
    if (e.mode === "tournament") {
      if (u.own) return App.toast(`${nm}は、もう試合の結果が入っているので、ペアを変えられません`, KEEP_MS), false;
      return askOk(`${nm}は、作ってある表に入っています。ペアを解くと、表のその場所は空き(相手は不戦勝)になります。新しいペアは、トーナメント表の画面で空いた枠に入れられます。ペアを解きますか？`);
    }
    return askOk(u.own ? `${nm}は、もう試合の結果が入っています。ペアを解くと、その結果も消えて、順位も変わります。ペアを解きますか？` : `${nm}は、リーグに入っています。ペアを解くと、リーグからも外れます。ペアを解きますか？`);
  }
  /* できあがった試合(2日目など)を加えて開く */
  App.addEventObj = (e, tab) => {
    if (isGuest() && !guestMakeLeft()) {
      guestNeedLogin(`作れるのは${GUEST_MAKE}試合までです`);
      return false;
    }
    events[e.id] = e;
    currentId = e.id;
    ui.view = "event";
    ui.tab = tab || "leagues";
    Store.save(e);
    render();
    scrollTo(0, 0);
    return true;
  };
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
    "hide-rk": () => {
      setHideRk(!App.hideRk);
      toast(App.hideRk ? "ランクを隠しました。この端末では、もう一度押すまで出ません" : "ランクを出しました");
      render();
    },
    theme: () => {
      setTheme(isDark() ? "light" : "dark");
      render();
    },
    "open-event": (b) => {
      currentId = b.dataset.id;
      ui.view = "event";
      ui.confirmDel = null;
      App.seenReset && App.seenReset();
      ui.orders = {};
      ui.tab = "players";
      ui.sel = [];
      ui.imp = null;
      render();
      scrollTo(0, 0);
    },
    "del-home": (b) => {
      ui.confirmDel = b.dataset.id;
      App.seenReset && App.seenReset(); // 「一覧から外す」の確かめと同時に開かない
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
    /* 請求書払い(学校の経費・部費) */
    "bill-inv": () => {
      const C = window.Cloud;
      if (!C || !C.user) return;
      ui.billInv = { name: (C.team && C.team()) || "", email: C.user.email || "" };
      ui.acctOpen = false;
      render();
      const x = document.getElementById("inv-name");
      if (x) x.focus();
    },
    "bill-inv-close": () => {
      const was = ui.billInv && ui.billInv.done;
      ui.billInv = null;
      render();
      if (was && window.Cloud) window.Cloud.loadProfile().then(render).catch(() => {});
    },
    "bill-inv-bg": (b, evt) => {
      if (evt && evt.target !== b) return;
      A["bill-inv-close"]();
    },
    /* 領収書・請求書の一覧 */
    "bill-docs": () => {
      ui.billDocs = { loading: true, items: [] };
      ui.acctOpen = false;
      billDocsLoad();
    },
    "bill-docs-close": () => {
      ui.billDocs = null;
      render();
    },
    "bill-docs-bg": (b, evt) => {
      if (evt && evt.target !== b) return;
      ui.billDocs = null;
      render();
    },
    "bill-rcpt": (b) => {
      const d = ui.billDocs;
      if (!d || !d.items) return;
      const it = d.items.find((x) => x.id === b.dataset.id);
      if (!it || it.status !== "paid") return;
      const inp = document.getElementById("docs-name"),
        name = String((inp && inp.value) || d.name || it.name || "").trim();
      if (!name && !askOk("宛名が空のままです。宛名なしで印刷しますか？")) return;
      printReceipt(it, name, d.seller);
    },
    "report-open": () => {
      ui.report = { kind: "bug", body: "", contact: (window.Cloud && window.Cloud.user && window.Cloud.user.email) || "", where: reportWhere(ui.view === "event" ? ev() : null) };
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
      if ((Store.pending.size || Store.dirtyRead().length) && !askOk("まだ保存が終わっていない変更があります。ログアウトすると、この端末からも消えます。ログアウトしますか？")) return;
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
      window.Cloud && window.Cloud.importDone && window.Cloud.importDone();
      render();
      toast(`${loc.length} 件を取り込みました`);
    },
    "import-skip": () => {
      window.Cloud && window.Cloud.importDone && window.Cloud.importDone();
      render();
      toast("取り込みの案内を閉じました。この端末の元のデータは消えていません");
    },
    "del-home-yes": (b) => {
      const id = b.dataset.id;
      delete events[id];
      ui.confirmDel = null;
      const fo = Store.foreign(id);
      Store.remove(id);
      render();
      toast(fo ? "抜けました" : "消しました");
    },
    "pick-mode": (b) => {
      if (isGuest() && !guestMakeLeft()) {
        guestNeedLogin(`作れるのは${GUEST_MAKE}試合までです`);
        return;
      }
      if (b.dataset.mode === "practice") return newEvent("practice", practiceAutoName(), "singles", null, true);
      ui.createMode = b.dataset.mode;
      render();
      scrollTo(0, 0);
    },
    /* 試合の名前の横の鉛筆: 名前の欄を選んだ形にする(そのまま打てば変わる) */
    "name-pen": () => {
      const n = document.getElementById("ev-name");
      if (!n) return;
      n.focus();
      n.select();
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
      toast(fo ? "抜けました" : "消しました");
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
      const rest = { players: e.players.filter((x) => x.id !== id), pairs: e.pairs.filter((x) => x.a !== id && x.b !== id) };
      let gone = [];
      if (e.mode === "practice") {
        const used = e.practice.rounds.some((r) => Core.pPlaced(r).includes(id)) || Object.keys(e.results).some((k) => k.split("__").includes(id));
        if (used && !askOk(`${p.name} は試合に入っています。消すと、その試合の組み合わせや結果も消えます。消しますか？`)) return;
      } else {
        const left = new Set(Core.entries({ ...e, ...rest }).map((x) => x.id));
        gone = Core.entries(e).map((x) => x.id).filter((x) => !left.has(x));
        if (!okDelPlayer(e, p, gone)) return;
      }
      Object.assign(e, rest);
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
      Core.dropFromDraw(e, gone);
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
      const broke = e.mode === "practice" ? [] : e.pairs.filter((x) => [x.a, x.b].some((y) => y === a || y === b));
      if (broke.some((x) => [a, b].includes(x.a) && [a, b].includes(x.b))) return toast("この2人は、もうペアになっています");
      if (!okUnpair(e, broke)) return;
      const r = Core.makePair(e, a, b);
      Core.dropFromDraw(e, broke.map((x) => x.id));
      ui.sel = [];
      ui.confirm = null;
      commit();
      render();
      toast(`${pn(e, a)}・${pn(e, b)} をペアにしました${r && r.broke.length ? "(前の組は解きました)" : ""}`);
    },
    "mark-school": (b) => {
      const e = ev();
      if (!e) return;
      const on = !App.markedSchools(e).has(b.dataset.s);
      // 大会運営: 大会の全部の実施種目にそろえる
      const all = e.taikai ? Object.values(events).filter((x) => x.taikai && x.taikai.id === e.taikai.id) : [e];
      all.forEach((x) => {
        App.setMarkSchools(x, [b.dataset.s], on);
        Store.save(x);
      });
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
      const e = ev(),
        pr = e.pairs.find((x) => x.id === b.dataset.id);
      if (!pr || (e.mode !== "practice" && !okUnpair(e, [pr]))) return;
      Core.removePair(e, pr.id);
      Core.dropFromDraw(e, [pr.id]);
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
      // 練習試合で会場を分けた日は、いま見ている会場の人だけで組む
      const sh = e.mode === "practice" && App.pSheet ? App.pSheet(e) : null,
        only = sh ? Core.venueMembers(e, sh.day, sh.vn) : null;
      const inP = new Set(e.pairs.flatMap((p) => [p.a, p.b])),
        free = Core.autoPairable(e).filter((p) => !only || only.has(p.id)),
        sg = free.filter((p) => p.single);
      /* 練習試合: 出る人を決めたあとは「出場しない」の人を組まない(しだ 2027-01-01)。
         まだだれも決めていないとき(と、1回転目で手でペアだけ作ったとき)は、今までどおり、残りの全員を組む */
      const anySg = e.players.some((p) => p.single && !inP.has(p.id) && (!only || only.has(p.id))), // 学校が空の人も「出る人」に数える
        chosen = e.mode === "practice" && (anySg || (e.practice.rounds.length > 0 && e.pairs.some((p) => !only || only.has(p.a) || only.has(p.b)))),
        some = sg.length < free.length; // 出る人と「出場しない」の人がまざっている
      if (chosen && some && sg.length && !askOk(`シングルスで出る ${sg.length}人を、同じ学校でペアにしますか？\n「出場しない」の人は組みません。`)) return;
      const n = Core.autoPairs(e, { only: chosen ? new Set(sg.map((p) => p.id)) : only });
      commit();
      render();
      toast(n ? `${n}組のペアを作りました` : chosen && !anySg && free.length ? "「出場しない」の人は組みません。出る人を先に「シングルス」にしてください" : "作れるペアがありません(同じ学校で2人以上の人がいません)");
    },
    "imp-go": () => importGo(ev()),
    "imp-clear": () => {
      ui.imp = null;
      render();
    },
    /* 「みお」は 下の名前 / 学校(1行に言葉が2つだけのとき)、下の名前 / 2人目(Excelの列のとき) */
    "imp-two": (b) => {
      const imp = ui.imp,
        k = b.dataset.k;
      if (!imp) return;
      if (imp.free) imp.two = k;
      else {
        imp.roles = imp.roles.map((x) => (x === "mei" || x === "name2" ? "skip" : x));
        imp.roles[imp.roles.indexOf("name") + 1] = k;
      }
      $("#import-preview").innerHTML = importPreviewHTML(ev());
    },
    "imp-layout": (b) => {
      if (!ui.imp) return;
      ui.imp.layout = b.dataset.k;
      $("#import-preview").innerHTML = importPreviewHTML(ev());
    },
  });
