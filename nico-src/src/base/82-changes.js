  // ---- src/base/82-changes.js: 入力を変えたとき(App.Ch)。前の app-base.js を分けたもの(build で 00〜90 を順につなげて1つにもどす) ----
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
      // 「15n」= 15点で延長なし(14オールでも15点目で決まる)。ローカルルールの大会用
      ev().points = parseInt(t.value, 10) || 21;
      if (/n$/.test(t.value)) ev().noDeuce = true;
      else delete ev().noDeuce;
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
