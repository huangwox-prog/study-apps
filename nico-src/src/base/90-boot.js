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
})();
