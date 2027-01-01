  // ---- src/base/60-players.js: 選手の詳細・選手とペア・名簿の貼り付け。前の app-base.js を分けたもの(build で 00〜90 を順につなげて1つにもどす) ----
  /* ============ 選手の詳細(学年・県・地区。地区は前の「ブロック」) ============ */
  const PREFS =
    "北海道 青森県 岩手県 宮城県 秋田県 山形県 福島県 茨城県 栃木県 群馬県 埼玉県 千葉県 東京都 神奈川県 新潟県 富山県 石川県 福井県 山梨県 長野県 岐阜県 静岡県 愛知県 三重県 滋賀県 京都府 大阪府 兵庫県 奈良県 和歌山県 鳥取県 島根県 岡山県 広島県 山口県 徳島県 香川県 愛媛県 高知県 福岡県 佐賀県 長崎県 熊本県 大分県 宮崎県 鹿児島県 沖縄県".split(
      " "
    );
  const BLOCKS = ["北海道", "東北", "関東", "北信越", "東海", "近畿", "中国", "四国", "九州"];
  App.PREFS = PREFS;
  App.BLOCKS = BLOCKS;
  const detailLists = () =>
    `<datalist id="prefs">${PREFS.map((s) => `<option value="${esc(s)}">`).join("")}</datalist><datalist id="blocks">${BLOCKS.map((s) => `<option value="${esc(s)}">`).join("")}</datalist>`;
  const gradeOptions = (v) => gradeOpts(v);
  const detailText = (p) => [Core.gradeLabel(p.grade), p.pref || "", p.block || ""].filter(Boolean).join("・");
  function detailFields(p, attr) {
    const f = (name, label, list, ph) =>
      `<label class="field"><span>${label}</span><input class="input" ${attr(name)} list="${esc(list)}" maxlength="12" autocomplete="off" placeholder="${esc(ph)}" value="${esc(p[name] || "")}"></label>`;
    return `<label class="field"><span>学年 ${gradeOrderBtn()}</span><select class="select" ${attr("grade")}>${gradeOptions(p.grade)}</select></label>${f("pref", "県", "prefs", "例: 山形県")}${f("block", "地区", "blocks", "例: 中央地区")}`;
  }

  /* 県・地区は、同じ高校なら同じ。1人に入れたら、同じ学校の全員に自動で入れる */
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
    // リーグ戦・トーナメントのダブルスは、ペアのランクだけで組む → 1人ずつのランクは聞かない(並びは学校順だけ)
    // 団体戦も、1人ずつのランクは聞かない(学校ランクを下の「チーム」の欄で決める)
    const team = e.type === "team",
      noRk = (dbl && e.mode !== "practice") || team,
      bySchool = noRk || App.hideRk || ui.plSort === "school";
    const list = keepOrder(
      `players:${e.id}:${bySchool ? "school" : ui.plSort}`,
      e.players,
      bySchool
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
    const cols = (dbl ? 1 : 0) + (noRk ? 2 : 3) + (dbl ? 1 : 0) + (e.mode === "practice" || e.taikai ? 1 : 0) + 1,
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
          bySchool && sk0 !== lastSk
            ? ((lastSk = sk0),
              `<tr class="school-head ${esc(SC.cls(p.school))}"><td colspan="${esc(cols)}"><b>${esc(sk0 || "学校なし")}</b> <span class="faint">${schoolN[sk0]}人</span>${(e.mode === "practice" || e.taikai) && sk0 ? markChk(e, sk0) : ""}</td></tr>`)
            : "";
        const partner = Core.partnerOf(e, p.id);
        return `${shead}<tr class="${mine.has(p.id) ? "is-mine-row" : ""}">${dbl ? `<td><input type="checkbox" class="chk" data-action="sel" data-id="${esc(p.id)}" ${ui.sel.includes(p.id) ? "checked" : ""} aria-label="${esc(p.name)} を選ぶ"></td>` : ""}
      <td class="c-name ${esc(SC.cls(p.school))}"><input class="cell-input kana-in" value="${esc(p.kana || "")}" data-change="p-kana" data-id="${esc(p.id)}" placeholder="ふりがな" maxlength="40" aria-label="ふりがな"><input class="cell-input" value="${esc(p.name)}" data-change="p-name" data-id="${esc(p.id)}" aria-label="名前">${dupNames[`${p.name}|${p.school}`] > 1 ? `<span class="chip chip-warn">重複</span>` : ""}</td>
      <td><input class="cell-input" list="schools" value="${esc(p.school)}" data-change="p-school" data-id="${esc(p.id)}" aria-label="学校・チーム">${ui.detailMode ? `<button type="button" class="detail-btn ${ui.detailId === p.id ? "on" : ""}" data-action="p-detail" data-id="${esc(p.id)}" aria-expanded="${ui.detailId === p.id}">詳細<span data-detail="${esc(p.id)}">${detailText(p) ? ` ${esc(detailText(p))}` : ""}</span></button>` : ""}</td>
      ${noRk ? "" : `<td>${levelPicker(`data-action="set-level" data-id="${esc(p.id)}"`, p.level)}</td>`}
      ${dbl ? `<td>${partner ? `<span class="pairtag">${pnr(e, partner)}</span>` : e.mode === "practice" ? (p.single ? `<button type="button" class="chip chip-live" data-action="single-toggle" data-id="${esc(p.id)}" title="シングルスで出るのをやめる">シングルスで出る ×</button>` : `<button type="button" class="btn btn-secondary btn-sm" data-action="single-toggle" data-id="${esc(p.id)}">シングルスで出る</button>`) : `<span class="faint">—</span>`}</td>` : ""}
      ${e.mode === "practice" ? `<td><button class="link-btn" data-action="pplayer" data-id="${esc(p.id)}">${last[p.id] || 0}試合 ›</button></td>` : e.taikai ? `<td><button class="link-btn" data-action="tk-player" data-id="${esc(p.id)}">試合 ›</button></td>` : ""}
      <td><button class="btn btn-ghost btn-sm del-txt" data-action="del-player" data-id="${esc(p.id)}" aria-label="${esc(p.name)} を消す">消す</button></td></tr>${ui.detailMode && ui.detailId === p.id ? `<tr class="detail-row"><td colspan="${esc(cols)}"><div class="detail-grid">${detailFields(p, (n) => `id="pd-${n}" data-change="p-extra" data-field="${esc(n)}" data-id="${esc(p.id)}"`)}</div></td></tr>` : ""}`;
      })
      .join("");
    const selNames = ui.sel.map((id) => pnr(e, id));
    return `<section class="card"><div class="card-head"><div><h2>${isDbl(e) ? "ペアを作る" : "選手を入れる"}</h2><p class="faint">${team ? "団体戦では選手1人ずつのランクは使いません。ランクは学校ごとに、下の「チーム」の欄の学校ランクで決めます。" : noRk ? "ランクはペアごとに決めます(下の「ペア」の欄で 1〜5)。" : "ランクは 1〜5(5 がいちばん強い)。"}${dbl ? "ペアは、一覧から2人を選んで作ります。" : ""}</p></div>
      <div class="row"><button type="button" class="onoff ${ui.detailMode ? "is-on" : ""}" data-action="detail-mode" role="switch" aria-checked="${!!ui.detailMode}" aria-label="詳細設定">詳細設定<span class="onoff-track"><i></i></span><b>${ui.detailMode ? "オン" : "オフ"}</b></button><div class="seg" role="group"><button class="${ui.addMode === "one" ? "on" : ""}" data-action="add-mode" data-k="one">1人ずつ</button><button class="${ui.addMode === "paste" ? "on" : ""}" data-action="add-mode" data-k="paste">名簿を貼り付け</button></div>${App.rosterPickBtn ? App.rosterPickBtn(e) : ""}</div></div>
    ${GUEST_LIMITS && isGuest() && !e.guestMade ? `<p class="note ${guestLeft(e) ? "" : "warn"}" style="margin:0 0 8px">ログインしていないので、追加できるのはあと${guestLeft(e)}人です(1つにつき${GUEST_ADDS}人まで)。<button class="link-btn" data-action="go-login">ログイン・新規登録</button></p>` : ""}
    ${
      ui.addMode === "one"
        ? `<form class="add-form" data-form="add-player"><label class="field"><span>名前 <em class="req">必須</em></span><input class="input" name="name" id="new-name" maxlength="30" autocomplete="off" required></label><label class="field"><span>ふりがな</span><input class="input" name="kana" maxlength="40" autocomplete="off" placeholder="例:やまだ"></label>
      <label class="field"><span>学校・チーム <em class="req">必須</em></span><input class="input" name="school" list="schools" maxlength="30" autocomplete="off" required></label>
      ${noRk ? "" : `<div class="field rk"><span>ランク <em class="req">必須</em></span>${levelPicker(`data-action="new-level"`, ui.newLevel)}</div>`}<button class="btn btn-primary" type="submit">追加</button>
      <div class="add-more"><div class="detail-grid">${detailFields({}, (n) => `name="${esc(n)}" id="new-${n}"`)}</div></div></form>`
        : pasteHTML(e)
    }
    ${detailLists()}<datalist id="schools">${SC.list.map((s) => `<option value="${esc(s)}">`).join("")}</datalist></section>
  ${App.venueCardHTML ? App.venueCardHTML(e) : ""}<section class="card"><div class="card-head"><div><h2>登録 ${e.players.length}人</h2></div>
      ${noRk || App.hideRk ? "" : `<div class="seg"><button class="${ui.plSort === "level" ? "on" : ""}" data-action="plsort" data-k="level">ランク順</button><button class="${ui.plSort === "school" ? "on" : ""}" data-action="plsort" data-k="school">学校順</button></div>`}</div>
    ${
      dbl && e.players.length > 1
        ? (() => {
            const unp = Core.unpairedPlayers(e).length;
            if (e.pairs.length && !unp) return "";
            return `<div class="confirm" style="background:var(--accent-soft);margin-bottom:12px;flex-direction:column;align-items:flex-start"><b style="color:var(--accent)">ペアの作り方${unp && e.pairs.length ? `(まだペアになっていない人が ${unp}人います)` : ""}</b><span>① 下の一覧で、組ませたい2人の左の □ にチェックを入れる。<br>② 画面の下に出る「この2人をペアにする」を押す。</span>${e.mode === "practice" ? `<span>③ ダブルスに出ない人は、その人の行の右の「シングルスで出る」を押す(何人かまとめるときは、チェックを入れて下のボタン)。</span>` : ""}${e.mode === "practice" ? `<button class="btn btn-secondary btn-sm" data-action="auto-pairs">同じ学校で自動作成</button>` : ""}</div>`;
          })()
        : ""
    }
    ${e.players.length ? `<div class="table-wrap"><table class="ptable plist"><thead><tr>${dbl ? "<th>ペアに<br>する</th>" : ""}<th>名前</th><th>学校・チーム</th>${noRk ? "" : `<th class="rk">ランク</th>`}${dbl ? (e.mode === "practice" ? "<th>ペア / シングルス</th>" : "<th>ペア</th>") : ""}${e.mode === "practice" || e.taikai ? "<th>試合</th>" : ""}<th></th></tr></thead><tbody>${rows}</tbody></table></div>` : `<p class="muted" style="margin:0">まだ選手がいません。上の欄から入れてください。</p>`}
    ${
      (e.mode === "practice" || e.taikai) && SC.list.length
        ? `<div class="mark-box"><b>マーキング</b><span class="faint">${e.taikai ? "自分の学校・チームにチェックすると、この大会の全部の実施種目で、その学校の選手がトーナメント表・試合のカードで薄く塗られます(" : "自分の学校・チームにチェックすると、その選手全員が「対戦」「成績」で薄く塗られます("}自分の画面だけ)。</span><div class="school-legend">${SC.list.map((s) => `<span class="mark-sch"><span class="chip ${esc(SC.cls(s))}">${esc(s)} ${e.players.filter((p) => canonSchool(p.school) === s).length}人</span>${markChk(e, s)}</span>`).join("")}</div></div>`
        : SC.list.length > 1
          ? `<div class="school-legend" style="margin-top:14px">${SC.list.map((s) => `<span class="chip ${esc(SC.cls(s))}">${esc(s)} ${e.players.filter((p) => canonSchool(p.school) === s).length}人</span>`).join("")}</div>`
          : ""
    }</section>
  ${dbl ? pairsCardHTML(e) : ""}${dbl && ui.sel.length ? pairBarHTML(e, selNames) : ""}`;
  }
  function pairBarHTML(e, names) {
    if (ui.confirm && ui.confirm.startsWith("cross:")) {
      const [a, b] = ui.sel,
        A = playerMap(e)[a],
        B = playerMap(e)[b];
      return `<div class="pairbar"><span><b>学校がちがうペアです。</b> ${pnr(e, a)}(${esc(A.school || "学校なし")}) と ${pnr(e, b)}(${esc(B.school || "学校なし")}) で、よいですか？</span><span class="row"><button class="btn btn-primary btn-sm" data-action="pair-go">この組でよい</button><button class="btn btn-ghost btn-sm" data-action="cancel">やめる</button></span></div>`;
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
      <span class="pair-lv-pick">${levelPicker(`data-action="pair-level-set" data-pair="${esc(pr.id)}"`, Math.round(lv))}</span>
      <button class="btn btn-ghost btn-sm" data-action="pair-del" data-id="${esc(pr.id)}">解除</button></div>`;
      })
      .join("");
    return `<section class="card"><div class="card-head"><div><h2>ペア ${e.pairs.length}組</h2><p class="faint">${isDbl(e) ? "リーグ戦・トーナメントには、ペアが出ます。" : "毎回組み替えでも、ここに作ったペアは崩しません。固定のときは、このペアで組みます。"}</p></div>
      ${e.mode === "practice" ? `<button class="btn btn-secondary btn-sm" data-action="auto-pairs">同じ学校で自動作成</button>` : ""}</div>
    ${rows || `<p class="muted" style="margin:0">まだペアがありません。上の一覧で2人にチェックを入れてください。</p>`}
    ${
      e.mode === "practice" && e.players.some((p) => p.single)
        ? `<p style="margin:12px 0 0"><span class="chip chip-live">シングルスで出る ${e.players.filter((p) => p.single).length}人</span> ${e.players
            .filter((p) => p.single)
            .map((p) => rbp(p))
            .join("、")}</p>`
        : ""
    }
    ${isDbl(e) && unp.length ? `<p class="faint" style="margin:12px 0 0"><span class="chip chip-warn">ペアなし ${unp.length}人</span> ${unp.map((p) => rbp(p)).join("、")}</p>` : ""}</section>`;
  }

  /* ---- 名簿の貼り付け(1行に1ペア / 1行に1人 のどちらでも) ---- */
  const PAIR_SEP = /[・\/／&＆]/;
  /* 「相川 美緒・石田 楓」のような、自由な書き方のペアの1行を読む。ペアと言い切れないときは null(今までの読み方にまかせる)。
     学校は、(学校)・後ろ・前・2人それぞれの後ろのどれでもよく、書いていなくてもよい。force は「1行に1ペア」を選んだとき */
  const JP_WORD = /^[\u3005\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff]+$/,
    HEAD_RE = /^(名前|氏名|選手|ペア|1人目)/, // 見出しの行
    KANA_ONLY = /^[\u3040-\u30ff]+$/,
    NOT_NAME = /^(男|女|男子|女子|[小中高大]?[一二三四五六]年)$/,
    DASH = /([\u3005\u3040-\u30ff\u3400-\u9fff)）])([\s\u3000]*)[-‐‑–—―−－]([\s\u3000]*)(?=[\u3005\u3040-\u30ff\u3400-\u9fff])/;
  /* 「田中」「日高」「阿部」は、「東中」「東高」「〜部」と同じ終わり方なので学校に見える。ペアの行では、後ろに下の名前が続けば名字と読む */
  const SEI_LIKE = /^.{1,2}[中高小部]$/,
    SEI = new Set(
      "田中 山中 竹中 武中 畑中 野中 浜中 濱中 弘中 村中 川中 谷中 日高 小高 大高 尾高 矢高 穂高 阿部 安部 渡部 服部 岡部 磯部 矢部 田部 長谷部 園部 綾部 黒部 宮部 石部 江部 海部 刑部 建部 軽部 財部 川部 草部 日下部 曽我部 長部 苅部 刈部 武部 多部 坂部 真部 眞部 間部".split(" ")
    );
  function readPair(line, isSch, force) {
    if (HEAD_RE.test(line.trim())) return null;
    let t = line.trim().replace(/^(?:[(（]?[0-9０-９]{1,3}[)）.．:：]|[0-9０-９]{1,3}(?=[\s\u3000])|[①-⑳])[\s\u3000]*/, ""),
      level = 3;
    const num = /^(.*[^0-9０-９])[\s\u3000]+([0-9０-９]+)$/.exec(t);
    if (num) {
      t = num[1].trim();
      level = lvOf(num[2], parseInt(toHalf(num[2]), 10) > RANK_MAX);
    }
    const words = (x) => x.split(/[\s\u3000]+/).filter(Boolean),
      word = (x) => SCHOOL_RE.test(x) || CLUB_RE.test(x),
      sch = (x) => !!x && isSch(x), // もう入っている学校も学校と見る。まちがえて下の名前が学校に入っていても、氏名と氏名の行では下の名前を学校にしない(word だけで見る)
      sei = (x, other) => SEI.has(x) || (SEI_LIKE.test(x) && !SEI_LIKE.test(other || "")), // 2人とも学校に見えるときは、よくある名字だけ
      nameOnly = (a, b) => [a, b].every((w, k) => w.every((x, i) => JP_WORD.test(x) && !NOT_NAME.test(x) && (!(i ? word : sch)(x) || (!i && w.length > 1 && sei(x, [b, a][k][0]))))) && !(KANA_ONLY.test(b.join("")) && !KANA_ONLY.test(a.join(""))), // 後ろがかなだけなら、ふりがな
      out = (a, b, s1, s2, weak) => ({ weak, names: [a.join(" "), b.join(" ")], school: s1 && s2 && s1 !== s2 ? `${s1}・${s2}` : s1 || s2 || "", level });
    // (学校) をはずして取っておく
    const paren = (x) => {
      const m = /^(.*?)[\s\u3000]*[(（]([^()（）]+)[)）]$/.exec(x.trim());
      return m ? [m[1], m[2].trim()] : [x, ""];
    };
    let L,
      R,
      dash = false;
    const k = t.search(PAIR_SEP);
    if (k > 0) [L, R] = [t.slice(0, k), t.slice(k + 1)];
    else {
      const d = DASH.exec(t);
      if (d) {
        const i = d.index + d[1].length;
        [L, R] = [t.slice(0, i), t.slice(d.index + d[0].length)];
        dash = d[2] || d[3] ? "wide" : "tight";
      }
    }
    if (L != null) {
      const [l0, ls] = paren(L),
        [r0, rs] = paren(R);
      let a = words(l0),
        b = words(r0),
        s1 = ls,
        s2 = rs;
      if (!a.length || !b.length) return null;
      const cnt = (w) => w.length - (w.length > 1 && (w.length > 2 ? sch : word)(w[w.length - 1]) ? 1 : 0), // 学校をのぞいた言葉の数
        full2 = cnt(a) === 2 && cnt(b) === 2,
        seiB = cnt(b) > 1 && sei(b[0], a[0]);
      if (a.length > 1 && sch(a[0]) && !(full2 && sei(a[0], b[0]))) s1 = s1 || a.shift();
      // 「相川 美緒 東高・石田 楓 西高」は2人それぞれの学校。「相川 美緒　東高・西高」は1人の行なので読まない
      const given = (w) => w.length === 2 && cnt(b) > 1 && !word(w[1]); // 右も氏名なら、2つ目は下の名前
      if (a.length > 1 && sch(a[a.length - 1]) && !given(a)) {
        if (b.length < 2 || !sch(b[b.length - 1])) return null;
        s1 = s1 || a.pop();
      }
      if (sch(b[0]) && !seiB) return null;
      const school = b.length > 1 && sch(b[b.length - 1]) && !(a.length > 1 && given(b));
      if (a.length > 2 || (a.length > 1 && b.length < 2 && !s1 && !s2 && !force) || [...a, ...b].some((x) => /^[0-9０-９]/.test(x) && !/年/.test(x))) return null;
      if (dash && (/[-‐‑–—―−－]/.test(a.join("")) || (!force && a.length === 1 && b.length === 1 && dash === "wide" && !s1 && !s2))) return null; // 「相川 - 青空」は名前と学校かもしれない
      // 右の名前は、左と同じ数の言葉まで。残りが学校
      const n = school ? (b.length === 2 ? 1 : Math.min(2, b.slice(0, -1).filter((x, i) => !(i && a.length > 1 ? word : sch)(x) || (!i && seiB)).length)) : Math.min(a.length, b.length);
      const rest = b.slice(n).join(" ");
      if (dash && !nameOnly(a, b.slice(0, n))) return null;
      if (rest) s2 = s2 || rest;
      return out(a, b.slice(0, n), s1, s2, !!dash);
    }
    // 区切りが空白だけ: 「相川 美緒 石田 楓 (学校)」か「相川美緒　石田楓　学校」だけ。「相川 石田 学校」は氏名と見分けられない
    const [t0, ps] = paren(t);
    let w = words(t0),
      s = ps;
    if (!s && w.length > 2 && (w.length === 4 ? word : sch)(w[w.length - 1])) s = w.pop();
    else if (!s && w.length > 2 && sch(w[0]) && !SEI.has(w[0]) && !(w.length === 4 && sei(w[0], w[2]))) s = w.shift();
    if (!s && w.length === 5 && force) s = w.pop();
    const full = w.length === 2 && s && w.every((x) => x.length >= 4);
    const h = w.length / 2;
    return (w.length === 4 || full) && nameOnly(w.slice(0, h), w.slice(h)) ? out(w.slice(0, h), w.slice(h), s, "", true) : null;
  }
  /* 表の1つの欄に2人書いてあるとき(相川・石田 / 相川-石田)。2人でなければ null */
  const splitPair = (x) => {
    if (PAIR_SEP.test(x)) return x.split(PAIR_SEP).map((y) => y.trim()).slice(0, 2);
    const d = DASH.exec(x);
    return d && d.index >= 0 ? [x.slice(0, d.index + d[1].length).trim(), x.slice(d.index + d[0].length).trim()] : null;
  };
  const toHalf = (s) =>
    String(s || "")
      .replace(/[０-９]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0xfee0))
      .trim();
  const IMP_ROLES = [
    ["name", "名前"],
    ["mei", "下の名前"],
    ["name2", "2人目(1行1ペアのとき)"],
    ["school", "学校・チーム"],
    ["level", "ランク(1〜5)"],
    ["rank", "部内順位(1が強い)"],
    ["kana", "ふりがな"],
    ["grade", "学年"],
    ["gender", "男女"],
    ["skip", "使わない"],
  ];
  const IMP_KW = [
    [/^(姓|名字|苗字|氏)$/, "name"],
    [/^(名|下の名前)$/, "mei"],
    [/^(せい|セイ|めい|メイ)$/, "skip"],
    [/2人目|パートナー|相方/, "name2"],
    [/名前|氏名|選手|プレーヤー|プレイヤー|ペア|1人目|^name$/i, "name"],
    [/学校|所属|チーム|校名|団体|クラブ/, "school"],
    [/ランク|レベル|強さ|^level$/i, "level"],
    [/順位|ランキング|序列/, "rank"],
    [/ふりがな|フリガナ|よみ|かな|カナ/i, "kana"],
    [/学年|^年$/, "grade"],
    [/性別|男女|^男\/女$/, "gender"],
    [/^no\.?$|番号|^組$|備考|学籍|^#$/i, "skip"],
  ];
  const SCHOOL_RE = /(高校|高等学校|高|中学校|中学|中|学園|学院|大学|小学校|小)$/;
  /* マイ選手の「まとめて登録」でも同じ読み取りを使う */
  App.impTools = { analyze: (t) => analyzeImport(t), parseTable: (t) => parseTable(t), guessRoles: (rows, header) => guessRoles(rows, header), roleOfHeader: (h) => roleOfHeader(h), toHalf: (s) => toHalf(s) };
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
  /* 名前の列のとなりが「下の名前」らしいか: ほとんどがかなで、左の列(名字)は空白のない、かなでない言葉。
     漢字どうし(相川|石田)は、名字だけのペアと見分けられないので、今までどおり2人目にする(先生が選び直せる) */
  const KANA_RE = /^[ぁ-んァ-ヶー]+$/;
  const isGiven = (body, j) => {
    const two = body.map((r) => [(r[j - 1] || "").trim(), (r[j] || "").trim()]).filter(([a, b]) => a && b);
    return two.length > 0 && two.filter(([a, b]) => !/[\s\u3000]/.test(a) && !KANA_RE.test(a) && KANA_RE.test(b)).length >= two.length * 0.6;
  };
  /* 見出しのない名簿で、ふりがなの列か: 名前の列はかなでなく、この列はほとんどがかな。
     「あおぞら ようた」のように空白があるか、空白がなくても長い(平均5文字以上で、クラブなどで終わらない)とき。
     これがないと、ふりがなが「2人目」に読まれて、人数が2倍になる(1/2) */
  const isKanaCol = (body, j, n) => {
    const two = body.map((r) => [(r[n] || "").trim(), (r[j] || "").trim()]).filter(([a, b]) => a && b),
      most = (f) => two.filter(f).length >= two.length * 0.6,
      bare = (x) => x.replace(/[\s\u3000・]/g, "");
    if (!two.length || !most(([a, b]) => !KANA_RE.test(bare(a)) && KANA_RE.test(bare(b)) && !CLUB_RE.test(b))) return false;
    return most(([, b]) => /[\s\u3000]/.test(b)) || (most(([a]) => /[\s\u3000]/.test(a)) && two.reduce((t, [, b]) => t + bare(b).length, 0) >= two.length * 5);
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
      else if (isKanaCol(body, j, roles.indexOf("name"))) roles[j] = taken("kana") ? "skip" : "kana";
      else if (!taken("name2")) roles[j] = !taken("mei") && j > 0 && roles[j - 1] === "name" && isGiven(body, j) ? "mei" : "name2";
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
  /* 「相川 みお」のように言葉が2つだけの行は、2つ目が学校か下の名前か、1行だけでは決まらない。貼った全部の行を見て決める。
     学校らしい言葉(高・中・クラブなど)・もう入っている学校・3つ書いた行の学校と同じ → 学校。
     残りは、同じ言葉が何度も出れば学校、ばらばらなら下の名前。当てただけのときは、先生が選べるようにする(unsure) */
  const CLUB_RE = /(クラブ|ジュニア|教室|チーム|附属|付属|校|部)$/;
  const isSchoolWord = (e) => {
    const known = new Set(e.players.map((p) => canonSchool(p.school)).filter(Boolean));
    return (x) => SCHOOL_RE.test(x) || CLUB_RE.test(x) || known.has(canonSchool(x));
  };
  function twoWords(e, imp, lines) {
    const two = [],
      known = new Set(e.players.map((p) => canonSchool(p.school)).filter(Boolean));
    lines.forEach((l) => {
      if (/[\t,、]/.test(l)) return;
      let c = l.trim().split(/\s{2,}|\u3000+/);
      if (c.length === 1) c = l.trim().split(/\s+/);
      if (c.length > 1 && /^[0-9０-９]+$/.test(c[c.length - 1])) c.pop();
      if (c.length === 2 && !/[\s\u3000]/.test(c[0]) && !PAIR_SEP.test(c[0])) two.push(c);
      else if (c.length > 1) known.add(canonSchool(c[c.length - 1]));
    });
    const isSch = (b) => SCHOOL_RE.test(b) || CLUB_RE.test(b) || known.has(canonSchool(b)),
      rest = two.filter((c) => !isSch(c[1])),
      many = rest.length >= 3 && new Set(rest.map((c) => c[1])).size < rest.length * 0.7, // 8人で6通りは下の名前、3人で2通りは学校
      sure = !rest.length || two.length - rest.length >= two.length / 2 || rest.filter((c) => c[0].length >= 4).length > rest.length / 2; // 左がもう姓名なら、右は学校
    const as = imp.two || (sure || many ? "school" : "name");
    return { ask: !sure, as, word: rest.length ? rest[0][1] : "", of: (b) => (isSch(b) ? "school" : as) };
  }
  /* 貼り付けの1行(自由な書き方)→ { names:[…], school, level } */
  function parseLine(line, layout, two) {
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
      if (!sep && two && cols.length === 2 && !/[\s\u3000]/.test(name) && two.of(school) === "name") {
        name += " " + school;
        school = "";
      }
    }
    return { names: [name], school, level };
  }
  /* 「2行で1ペア」: 上から2行ずつを1組にする。名前が空の行はとばし、1人あまったらペアなしで入れる */
  function byTwo(rows) {
    const named = rows.filter((r) => r.names[0]),
      out = rows.filter((r) => !r.names[0]);
    for (let i = 0; i < named.length; i += 2) {
      const [a, b] = [named[i], named[i + 1]];
      if (!b) out.push(a);
      else
        out.push({
          names: [a.names[0], b.names[0]],
          school: [...new Set([a.school, b.school].filter(Boolean))].join("・"),
          level: Math.round((a.level + b.level) / 2),
          each: [a, b],
        });
    }
    return out;
  }
  /* 取り込む行を作る。{ rows:[{names,school,level}], empty, dup } */
  function buildImport(e) {
    const imp = ui.imp;
    if (!imp) return { rows: [], empty: 0, dup: 0 };
    let rows;
    imp.ask2 = null;
    /* 自由な書き方は、先にペアの行を読む。残りの行だけで「2つ目は学校か下の名前か」を見る */
    const oneEach = imp.layout === "one" || imp.layout === "two",
      isSch = isSchoolWord(e),
      lines = imp.free
        ? imp.text
            .split(/\r?\n/)
            .filter((l) => l.trim())
            .map((l) => ({ l, pair: oneEach || l.includes("、") ? null : readPair(l, isSch, imp.layout === "pair") }))
        : [];
    // 「-」や空白だけで分けた行は、ほかの行も全部ペアで、2人目の名字がほぼばらばらのときだけペアにする(学校や役の書いてある1人の名簿とまちがえない)
    const weak = lines.filter((x) => x.pair && x.pair.weak);
    if (weak.length && imp.layout !== "pair" && (lines.some((x) => !x.pair && !HEAD_RE.test(x.l.trim())) || (weak.length > 2 && new Set(weak.map((x) => x.pair.names[1].split(" ")[0])).size < weak.length * 0.7)))
      weak.forEach((x) => (x.pair = null));
    const two = imp.free && imp.layout !== "pair" ? twoWords(e, imp, lines.filter((x) => !x.pair).map((x) => x.l)) : null;
    if (two && two.ask) imp.ask2 = { word: two.word, on: two.as, opts: [["name", "下の名前"], ["school", "学校・チーム"]] };
    if (imp.free)
      rows = lines.map((x) => x.pair || parseLine(x.l, oneEach ? "one" : imp.layout, two)).filter(Boolean);
    else {
      const body = imp.header ? imp.rows.slice(1) : imp.rows,
        ci = Object.fromEntries(["name", "mei", "name2", "school", "level", "rank", "kana", "grade", "gender"].map((r) => [r, imp.roles.indexOf(r)]));
      if (ci.name < 0) return { rows: [], empty: 0, dup: 0, noName: true };
      // 名字と名前が別の列か、2人のペアか、見出しで分からないときは選べるようにする
      const j2 = ci.name + 1,
        was = imp.roles[j2],
        w2 = (body.find((r) => (r[ci.name] || "").trim() && (r[j2] || "").trim()) || [])[j2];
      if ((was === "name2" || was === "mei") && w2 && !(imp.header && ["name2", "mei"].includes(roleOfHeader(imp.rows[0][j2] || ""))) && !body.some((r) => /[\s\u3000]/.test((r[ci.name] || "").trim())))
        imp.ask2 = { word: w2.trim(), on: was, opts: [["mei", "下の名前"], ["name2", "2人目"]] };
      const ten = ci.level >= 0 && body.some((r) => parseInt(toHalf(r[ci.level]), 10) > RANK_MAX),
        n = body.length;
      imp.tenScaled = ten;
      // 6以上の人数と、ランクの欄に何か書いてあるのに数として読めない人数(読めないときは3にする)を数えて、知らせに出す(12/24)
      imp.tenCount = ci.level >= 0 ? body.filter((r) => parseInt(toHalf(r[ci.level]), 10) > RANK_MAX).length : 0;
      imp.badLv = ci.level >= 0 ? body.filter((r) => (r[ci.name] || "").trim() && String(r[ci.level] || "").trim() && !(parseInt(toHalf(r[ci.level]), 10) >= 1)).length : 0;
      rows = body.map((r) => {
        let names = [[r[ci.name], ci.mei >= 0 ? r[ci.mei] : ""].map((x) => (x || "").trim()).filter(Boolean).join(" ")];
        const n2 = ci.name2 >= 0 ? (r[ci.name2] || "").trim() : "";
        if (!oneEach) {
          if (n2) names.push(n2);
          else names = splitPair(names[0]) || names;
        }
        let level = 3;
        if (ci.level >= 0) level = lvOf(r[ci.level], ten);
        else if (ci.rank >= 0) {
          const v = parseInt(toHalf(r[ci.rank]), 10);
          if (v) level = clamp(RANK_MAX - Math.floor(((v - 1) * RANK_MAX) / Math.max(n, 1)), 1, RANK_MAX);
        }
        return { names, school: ci.school >= 0 ? (r[ci.school] || "").trim() : "", level, kana: ci.kana >= 0 ? (r[ci.kana] || "").trim() : "", grade: ci.grade >= 0 ? (r[ci.grade] || "").trim() : "", gender: ci.gender >= 0 ? (r[ci.gender] || "").trim() : "" };
      });
    }
    if (imp.layout === "two") rows = byTwo(rows);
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
      const keys = r.names.filter(Boolean).map((nm, i) => norm(nm) + "|" + canonSchool(r.each ? r.each[i].school : r.school));
      if (keys.some((k) => have.has(k))) {
        dup++;
        return;
      }
      keys.forEach((k) => have.add(k));
      r.names = r.names.map((nm) => (nm ? String(nm).replace(/[\u3000\s]+/g, " ").trim() : nm)); // 全角の空白は半角1つに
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
    /* 確かめる名簿: 1組(1人)で1行 */
    const rest = res.rows.slice(3),
      restP = rest.filter((r) => r.names.length === 2).length,
      restN = [rest.length - restP ? `${rest.length - restP}人` : "", restP ? `${restP}組` : ""].filter(Boolean).join("と"),
      sample = res.rows.length
        ? `<ul class="imp-list">${res.rows
            .slice(0, 3)
            .map((r) => `<li><span class="imp-nm">${esc(r.names.join("・"))}</span><span class="imp-sch">${esc(r.school) || "学校なし"}${e.type === "team" ? "" : `・ランク${r.level}`}</span></li>`)
            .join("")}${rest.length ? `<li class="imp-rest">ほか${restN}</li>` : ""}</ul>`
        : "";
    const notes = [
      res.dup ? `同じ名前・学校の人がもう入っている(または2回書いてある)ので、${res.dup}行はまとめて1人にします` : "",
      !imp.free && imp.tenScaled
        ? `ランクに6以上が${imp.tenCount || 1}人いるので、10段階とみなして全員のランクを5段階に直しています。1〜5で付けているなら、6以上の人のランクを直してください`
        : "",
      !imp.free && imp.badLv ? `ランクが数で書かれていない人が${imp.badLv}人いるので、その人はランク3にします` : "",
      res.empty ? `名前が空の ${res.empty}行はとばします` : "",
    ]
      .filter(Boolean)
      .join(" / ");
    let table = "";
    if (!imp.free) {
      const width = Math.max(...imp.rows.map((r) => r.length));
      const sel = (j) =>
        `<select class="select imp-role ${imp.roles[j] === "skip" ? "is-skip" : ""}" data-change="imp-role" data-col="${esc(j)}" aria-label="${esc(j + 1)}列目は何か">${IMP_ROLES.map(([r, l]) => `<option value="${esc(r)}" ${imp.roles[j] === r ? "selected" : ""}>${l}</option>`).join("")}</select>`;
      const shown = imp.rows.slice(0, imp.header ? 7 : 6);
      table = `<div class="table-wrap"><table class="imp-table"><thead><tr>${Array.from({ length: width }, (_, j) => `<th>${sel(j)}</th>`).join("")}</tr></thead><tbody>${shown.map((r, i) => `<tr class="${imp.header && i === 0 ? "is-head" : ""}">${Array.from({ length: width }, (_, j) => `<td class="${imp.roles[j] === "skip" ? "is-skip" : ""}">${esc(r[j] || "")}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
      ${imp.rows.length > shown.length ? `<p class="faint" style="margin:0">ほか ${imp.rows.length - shown.length} 行</p>` : ""}<label class="check"><input type="checkbox" data-change="imp-header" ${imp.header ? "checked" : ""}>1行目は見出し(取り込まない)</label>`;
    }
    const four = isDbl(e), // 「2行で1ペア」はダブルスのリーグ戦・トーナメントだけ。練習試合の画面は今までどおり
      lay = `<div class="seg${four ? " imp-lay4" : ""}"><button class="${imp.layout === "auto" ? "on" : ""}" data-action="imp-layout" data-k="auto">自動</button><button class="${imp.layout === "one" ? "on" : ""}" data-action="imp-layout" data-k="one">1行に1人</button>${pairCapable(e) ? `<button class="${imp.layout === "pair" ? "on" : ""}" data-action="imp-layout" data-k="pair">1行に1ペア</button>` : ""}${four ? `<button class="${imp.layout === "two" ? "on" : ""}" data-action="imp-layout" data-k="two">2行で1ペア</button>` : ""}</div>`;
    const ask2 = imp.ask2 ? `<div class="row imp-two" role="group" aria-label="2つ目の言葉は何か"><b>「${esc(imp.ask2.word)}」は</b><div class="seg">${imp.ask2.opts.map(([k, l]) => `<button class="${imp.ask2.on === k ? "on" : ""}" data-action="imp-two" data-k="${esc(k)}" aria-pressed="${imp.ask2.on === k}">${l}</button>`).join("")}</div></div>` : "";
    return `<div class="imp-box">${lay}${table}${ask2}${res.noName ? `<p class="imp-warn">「名前」の列を1つ選んでください。</p>` : `<p style="margin:0"><b>${four && pairs && !ones ? "" : `${ones}人${pairs ? " + " : ""}`}${pairs ? `ペア${pairs}組(${pairs * 2}人)` : ""}</b> を取り込みます</p>${sample}`}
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
      const mk = (nm, school, level = r.level) => {
        const p = { id: uid(), name: nm, school: school || "", level };
        e.players.push(p);
        return p;
      };
      const more = (p, x) => {
        if (x.kana) p.kana = x.kana.slice(0, 40);
        const g = Core.gradeParse(x.grade, p.school),
          sx = Core.genderParse(x.gender);
        if (g) p.grade = g;
        if (sx) p.gender = sx;
      };
      if (r.each) {
        // 2行で1ペア: 学校・ふりがな・学年は、それぞれの行のまま
        const [a, b] = r.each.map((x, i) => {
          const p = mk(r.names[i], x.school, x.level);
          more(p, x);
          return p;
        });
        e.pairs.push({ id: uid(), a: a.id, b: b.id, level: r.level });
        return;
      }
      // 「東高・西高」のように2校書いてあれば、それぞれの学校にする
      const [s1, s2] = (r.school || "").includes("・")
        ? r.school.split("・").map((x) => x.trim())
        : [r.school, r.school];
      const a = mk(r.names[0], s1);
      if (r.names.length === 1) more(a, r);
      if (r.names.length === 2 && r.names[1]) {
        const b = mk(r.names[1], s2 || s1);
        e.pairs.push({ id: uid(), a: a.id, b: b.id, level: r.level });
      }
    });
    ui.imp = null;
    commit();
    render();
    toast(`${res.rows.length}${res.rows.some((r) => r.each) ? "組" : "行"}を取り込みました${res.dup ? `(重複していた${res.dup}行はまとめました)` : ""}`);
  }
  Object.assign(App, { pairCapable, importGo, importPreviewHTML, analyzeImport });
  App.pairBarFor = (e) =>
    ui.sel.length
      ? pairBarHTML(
          e,
          ui.sel.map((id) => pnr(e, id))
        )
      : "";

