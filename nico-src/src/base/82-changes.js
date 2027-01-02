  // ---- src/base/82-changes.js: 入力を変えたとき(App.Ch)。前の app-base.js を分けたもの(build で 00〜90 を順につなげて1つにもどす) ----
  /* 点数が入ったあとにゲーム数・点数を変えると、勝ち負けが変わったり「終わっていない」扱いに戻ったりする(点数は消えない)。
     黙って結果が消えたように見えないよう、変わる試合があるときだけ確かめる(12/24 本物のChromeでのバグチェック) */
  const winSig = (e) => {
    const out = [];
    try {
      if (e.practice && e.practice.rounds) e.practice.rounds.forEach((r) => r.matches.forEach((m) => out.push(Core.pOutcome(e, m).winner || "")));
      else if (e.mode === "tournament" && e.bracket) Core.bracketMatches(Core.bracketState(e)).forEach((n) => out.push((n.o && n.o.winner) || ""));
      else if (e.mode === "league") (e.leagues || []).forEach((l) => Core.roundRobin(l.ids).forEach((r) => r.pairs.forEach(([a, b]) => out.push(Core.outcome(e, a, b).winner || ""))));
    } catch (x) {
      return [];
    }
    return out;
  };
  const okWinChange = (e, before) => {
    const after = winSig(e);
    let n = 0;
    for (let i = 0; i < Math.max(before.length, after.length); i++) if ((before[i] || "") !== (after[i] || "")) n++;
    return !n || askOk(`点数が入っている試合のうち ${n}試合の勝ち負けが変わります(終わっていない扱いに戻る試合もあります)。入れた点数は消えないので、元の設定に戻せば元どおりです。変えますか？`);
  };
  /* 団体戦は学校名がチームの名前。1人ずつ直していくと、最後の1人でもとのチームがなくなり、そのチームの結果が黙って消えていた(1/2)。
     結果が入ったあとは、チームの名前が変わる直し方だけ止める(もうあるほかのチームへ移すのはよい) */
  function okTeamSchool(e, p, sc) {
    const old = (p.school || "").trim(),
      id = "T_" + old;
    if (sc === old || !old) return true;
    const last = !e.players.some((x) => x !== p && (x.school || "").trim() === old),
      fresh = !!sc && !e.players.some((x) => x !== p && (x.school || "").trim() === sc),
      u = Core.drawUse(e, [id]);
    if (!u.ids.length || (!last && !fresh)) return true;
    if (e.mode === "tournament" ? u.any : u.own) return toast(`団体戦は学校名がチームの名前です。もう結果が入っているので、「${old}」は変えられません`, 8000), false;
    if (!last) return true;
    if (!askOk(`${p.name} は「${old}」の最後の1人です。学校を変えると、「${old}」は作ってある表から外れます。変えますか？`)) return false;
    Core.dropFromDraw(e, [id]);
    return true;
  }
  Object.assign(Ch, {
    "ev-name": (t) => {
      const e = ev();
      if (App.tkKidName && App.tkKidName(e, t.value.trim())) return render();
      e.name = t.value.trim() || "名前なし";
      commit();
      /* 練習試合は描き直さない(名前が出る所だけ入れかえる)。描き直すと、名前を打った直後に押したボタンが1回きかない */
      if (e.mode !== "practice") return render();
      t.value = e.name;
      if (t.parentNode.dataset) t.parentNode.dataset.v = e.name;
      const sw = document.getElementById("ev-switch");
      if (sw) sw.innerHTML = swOptions();
    },
    "ev-date": (t) => {
      const e = ev(),
        md = (x) => (x ? x.split("-").slice(1).map(Number) : null),
        o = md(e.date),
        auto = e.mode === "practice" && o && t.value && new RegExp(`^${o[0]}月${o[1]}日の練習試合(\\(\\d+\\))?$`).test(e.name);
      e.date = t.value;
      // 名前がまだ日付のままなら、名前の日付も合わせる
      if (auto) {
        e.name = "";
        e.name = practiceAutoName(t.value);
      }
      commit();
      render();
    },
    "ev-games": (t) => {
      const e = ev(),
        old = e.games;
      const sig = winSig(e);
      e.games = Number(t.value) === 3 ? 3 : 1;
      if (!okWinChange(e, sig)) {
        e.games = old;
        return render();
      }
      commit();
      render();
    },
    "ev-points": (t) => {
      // 「15n」= 15点で延長なし(14オールでも15点目で決まる)。ローカルルールの大会用
      const e = ev(),
        old = { points: e.points, noDeuce: e.noDeuce };
      const sig = winSig(e);
      e.points = parseInt(t.value, 10) || 21;
      if (/n$/.test(t.value)) e.noDeuce = true;
      else delete e.noDeuce;
      if (!okWinChange(e, sig)) {
        e.points = old.points;
        if (old.noDeuce) e.noDeuce = old.noDeuce;
        else delete e.noDeuce;
        return render();
      }
      commit();
      render();
    },
    // 練習試合の1試合の目安(分)。空 = 点数とゲーム数から
    "ev-matchmin": (t) => {
      const v = parseInt(t.value, 10);
      if (v >= 3 && v <= 90) ev().matchMin = v;
      else delete ev().matchMin;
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
      if (k === "grade") p.grade = Core.gradeFix(t.value);
      else p[k] = t.value.trim();
      commit();
      const same = k === "pref" || k === "block" ? shareSchool(ev(), p, k) : [];
      if (same.length) {
        commit();
        toast(`${p.school}の全員(${same.length + 1}人)の${k === "pref" ? "県" : "地区"}をそろえました`);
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
    "p-kana": (t) => {
      const p = playerMap(ev())[t.dataset.id];
      if (p) {
        const v = t.value.trim().slice(0, 40);
        if (v) p.kana = v;
        else delete p.kana;
        commit();
        render();
      }
    },
    // 学校を変えたら、新しい学校の県・ブロックに合わせる(その学校にまだ入っていなければ、そのまま)
    "p-school": (t) => {
      const e = ev(),
        p = playerMap(e)[t.dataset.id];
      if (p) {
        const sc = t.value.trim();
        if (e.type === "team" && !okTeamSchool(e, p, sc)) return render();
        p.school = sc;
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
