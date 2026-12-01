/* Komorebi web — startup. Mirrors App/KomorebiApp.swift and App/RootView.swift:
   splash (about 1.2 s) → onboarding the first time → Tonight / Kits / Profile with the Komorebi tab bar. */
(async function boot() {
  const device = $("#device");
  device.innerHTML = `
    <div class="sbar" id="sbar" aria-hidden="true"><span id="sbTime"></span><span class="island"></span><span class="icons">
      <svg width="18" height="12" viewBox="0 0 18 12" fill="currentColor"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg>
      <svg width="16" height="12" viewBox="0 0 16 12" fill="currentColor"><path d="M8 2.2c2.3 0 4.4.9 6 2.4l1.1-1.2A10.4 10.4 0 0 0 8 .6 10.4 10.4 0 0 0 .9 3.4L2 4.6a8.7 8.7 0 0 1 6-2.4zm0 3.3c1.4 0 2.7.5 3.7 1.4l1.1-1.2A7.2 7.2 0 0 0 8 3.9a7.2 7.2 0 0 0-4.8 1.8l1.1 1.2c1-.9 2.3-1.4 3.7-1.4zm0 3.3c-.6 0-1.1.2-1.5.6L8 11l1.5-1.6c-.4-.4-.9-.6-1.5-.6z"/></svg>
      <svg width="27" height="13" viewBox="0 0 27 13"><rect x=".5" y=".5" width="23" height="12" rx="3.5" fill="none" stroke="currentColor" opacity=".4"/><rect x="2" y="2" width="18" height="9" rx="2" fill="currentColor"/><path d="M25 4.5v4c.8-.3 1.3-1.1 1.3-2s-.5-1.7-1.3-2z" fill="currentColor" opacity=".45"/></svg></span></div>
    <div id="app">
      <div class="tabs" id="tabs" hidden>
        <div class="tabpanes"><div class="tabpane on" id="pane-tonight"></div><div class="tabpane" id="pane-kits"></div><div class="tabpane" id="pane-profile"></div></div>
        <div class="mini-wrap" id="mini"></div>
        <nav class="tabbar" role="tablist" aria-label="Komorebi">
          <button role="tab" data-tab="tonight" aria-selected="true"><span class="ic">${icon("house")}</span>Tonight</button>
          <button role="tab" data-tab="kits" aria-selected="false"><span class="ic">${icon("shippingbox")}</span>Kits</button>
          <button role="tab" data-tab="profile" aria-selected="false"><span class="ic">${icon("person")}</span>Profile</button></nav>
      </div>
      <div class="layer" id="onboard" hidden></div>
      <div id="covers"></div>
      <div id="overlays"></div>
    </div>
    <div class="tint" id="tint"></div>
    <div class="banner" id="banner" role="status"></div>
    <div class="splash" id="splash" role="img" aria-label="Komorebi"></div>`;
  applySettings();
  const clock = () => { $("#sbTime").textContent = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }).replace(/\s?[AP]M/i, ""); };
  clock(); setInterval(clock, 15000);

  // Stories, fonts and the splash load together, so the first frame never jumps.
  const splashMin = wait(1200);
  let slow = null;
  const slowTimer = setTimeout(() => { slow = showLoading("Settling in…", { delay: 0 }); }, 1800);
  await Promise.all([Library.load(), document.fonts ? Promise.race([Promise.all(["700 20px Urbanist", "800 20px Urbanist", "400 16px Prompt", "500 16px Prompt", "400 16px Literata"].map(f => document.fonts.load(f))), wait(3000)]) : null]);
  await splashMin;
  clearTimeout(slowTimer); slow && slow();

  function showTabs() {
    $("#tabs").hidden = false;
    if (!UI.stacks.tonight.length) {
      const roots = { tonight: TonightScreen(), kits: KitsHomeScreen(), profile: ProfileScreen() };
      for (const tab of Object.keys(roots)) { UI.stacks[tab].push(roots[tab]); mountScreen($(`#pane-${tab}`), roots[tab], false); }
    }
  }
  if (Store.state.onboarded) showTabs();
  else {
    const ob = $("#onboard"); ob.hidden = false;
    const sc = OnboardingScreen(() => {
      UI.extra.delete(sc); showTabs(); applySettings();
      ob.style.transition = "opacity .45s"; ob.style.opacity = 0;
      setTimeout(() => { ob.hidden = true; ob.innerHTML = ""; }, 460);
    });
    UI.extra.add(sc);
    mountScreen(ob, sc, false);
  }
  $("#splash").classList.add("gone");

  $$(".tabbar button").forEach(b => b.addEventListener("click", () => Nav.selectTab(b.dataset.tab)));
  Store.on(() => Nav.refresh());
  Store.on(applySettings);
  systemReduce.addEventListener && systemReduce.addEventListener("change", applySettings);
  if (Store.recovered) toast("Komorebi couldn’t read its saved data, so it started fresh. A backup was kept in this browser.");
  MiniPlayer($("#mini"));

  // Deep links: index.html#open/garden, #listen/yuki-onna, #kits …
  const hash = location.hash.replace(/^#\/?/, "");
  if (hash && Store.state.onboarded) Router.handle("komorebi://" + hash);
  addEventListener("keydown", e => {
    if (e.key !== "Escape") return;
    const o = $$("#overlays .scrim.on"); if (o.length) { o[o.length - 1].click(); return; }
    if (UI.cover) Router.close(); else Nav.pop();
  });
})();
