  // ---- src/base/90-boot.js: 起動。前の app-base.js を分けたもの(build で 00〜90 を順につなげて1つにもどす) ----
  /* ============ 起動 ============ */
  App.boot = async () => {
    try {
      const t = localStorage.getItem(THEME_KEY);
      document.documentElement.dataset.theme = t === "dark" ? "dark" : "light";
    } catch (e) {
      document.documentElement.dataset.theme = "light";
    }
    let hr = false;
    try {
      hr = localStorage.getItem(HIDE_RK_KEY) === "1";
    } catch (e) {}
    setHideRk(hr);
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
    else if (Store.cloud) Store.watchNet();
  };
  /* 横にはみ出すところ(大会の種目のタブ・トーナメント表・日や回転のバー)に、続きの合図(しだ 12/28)。
     続きがある側をうすくする(.xs-l / .xs-r)。トーナメント表には「横にずらすと続きが見えます」も */
  (() => {
    const SEL = ".tk-tabs, .bracket-wrap, .p-dbar .day-tabs, .sh-bar .day-tabs, .table-wrap"; // 成績の表も(右に続きがあるとうすく。初心者の点検 12/29)
    const mark = (el) => {
      const over = el.scrollWidth > el.clientWidth + 4,
        l = over && el.scrollLeft > 4,
        r = over && el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
      if (el.classList.contains("xs-l") !== l) el.classList.toggle("xs-l", l);
      if (el.classList.contains("xs-r") !== r) el.classList.toggle("xs-r", r);
      if (el.classList.contains("bracket-wrap")) {
        const p = el.previousElementSibling,
          has = !!(p && p.classList.contains("xs-hint"));
        if (over && !has) el.insertAdjacentHTML("beforebegin", '<p class="xs-hint">横にずらすと続きが見えます →</p>');
        else if (!over && has) p.remove();
      }
    };
    let raf = 0;
    const later = () => raf || (raf = requestAnimationFrame(() => ((raf = 0), document.querySelectorAll(SEL).forEach(mark))));
    document.addEventListener("scroll", (ev) => ev.target && ev.target.matches && ev.target.matches(SEL) && mark(ev.target), true);
    addEventListener("resize", later);
    try {
      new MutationObserver(later).observe(document.body || document.documentElement, { childList: true, subtree: true });
    } catch (_) {}
  })();
})();
