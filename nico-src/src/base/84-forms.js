  // ---- src/base/84-forms.js: フォームを送ったとき(App.F)・ほかのファイルに渡すもの。前の app-base.js を分けたもの(build で 00〜90 を順につなげて1つにもどす) ----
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
    /* 請求書払いで申し込む(supabase/functions/billing-invoice の start) */
    "bill-inv": async (f) => {
      const b = ui.billInv;
      if (!b || b.sending) return;
      const name = String(f.elements.name.value || "").trim(),
        email = String(f.elements.email.value || "").trim();
      Object.assign(b, { name, email });
      if (!name) return toast("請求書の宛名を入れてください");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return toast("メールアドレスを確かめてください");
      b.sending = true;
      render();
      try {
        const r = await window.Cloud.billInvoice("start", { name, email });
        b.sending = false;
        b.done = r;
        render();
      } catch (e) {
        b.sending = false;
        render();
        const m = String((e && e.message) || "");
        toast(m === "already" ? "もう有料会員です(お申し込みは済んでいます)" : m === "not configured" ? "お支払いの準備中です" : m === "name" ? "請求書の宛名を入れてください" : m === "email" ? "メールアドレスを確かめてください" : "請求書を作れませんでした。少し時間をおいてもう一度試してください");
      }
    },
    /* 宛名を変える(領収書の印刷と、このあとの請求書に入る) */
    "bill-name": async (f) => {
      const d = ui.billDocs;
      if (!d || d.saving) return;
      const name = String(f.elements.name.value || "").trim();
      d.name = name;
      d.saving = true;
      render();
      try {
        await window.Cloud.billInvoice("name", { name });
        toast("宛名を保存しました");
      } catch (e) {
        toast("保存できませんでした。電波の状態を確かめてください");
      }
      if (ui.billDocs) ui.billDocs.saving = false;
      render();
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
      const name = String(d.get("name") || "").trim() || (ui.createMode === "practice" ? practiceAutoName() : "");
      newEvent(ui.createMode, name, d.get("type") === "doubles" ? "doubles" : "singles");
    },
    "add-player": (f) => {
      const e = ev(),
        d = new FormData(f),
        name = String(d.get("name") || "").replace(/[\u3000\s]+/g, " ").trim(),
        school = String(d.get("school") || "").trim();
      if (!name) return;
      if (!school) {
        toast("学校・チームを入れてください(必須)");
        return;
      }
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
        ...(text("kana") ? { kana: text("kana").slice(0, 40) } : {}),
        grade: Core.gradeFix(d.get("grade")),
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
      const two = ui.imp && ui.imp.two; // 「2つ目は下の名前」の選びは、続けて書き足しても残す
      ui.imp = analyzeImport(t.value);
      if (ui.imp && two) ui.imp.two = two;
      if (ui.imp) ui.imp.text = t.value;
      $("#import-preview").innerHTML = importPreviewHTML(ev());
      return true;
    }
    return false;
  };
  // 選手タブの「○試合 ›」からも、その人の試合の一覧を開けるように(練習試合)
  App.views.players = (e) =>
    playersHTML(e) + (e.mode === "practice" && ui.pPlayer && App.playerPageHTML ? App.playerPageHTML(e, ui.pPlayer) : "");
  App.lvTxt = lvTxt;
  Object.assign(App, {
    isDark,
    setTheme,
    THEME_KEY,
  });

