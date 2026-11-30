/* Komorebi web — the iPhone widgets, shown live beside the phone on wide screens.
   Mirrors KomorebiWidgets/KomorebiWidgets.swift: "Your go-to" (small, medium, Lock Screen), "Your story",
   and the Listening Live Activity. Tapping one follows the same deep link as on iPhone. */
function promptMoment(date = new Date()) {
  const ev = Store.state.evening; if (!ev.isOn) return "standard";
  const minutes = date.getHours() * 60 + date.getMinutes(), weekday = date.getDay() + 1;
  const days = ev.days === "every" ? [1, 2, 3, 4, 5, 6, 7] : ev.customDays;
  const start = ev.startMinutes, end = ev.endMinutes, crosses = end <= start;
  const inWindow = crosses ? (minutes >= start || minutes < end) : (minutes >= start && minutes < end);
  const day = crosses && minutes < end ? (weekday === 1 ? 7 : weekday - 1) : weekday;
  return inWindow && days.includes(day) ? "evening" : "standard";
}
function widgetSnapshot() {
  const s = Store.state, story = Library.story(s.lastListenedID || s.lastStoryID), act = activityItem(Store.widgetKey) || activityItem("garden");
  let minutesLeft = 0;
  if (story) {
    const listened = s.audioPositions[story.id] || 0;
    minutesLeft = listened > 5 ? Math.max(1, Math.floor((story.audioSeconds - listened) / 60)) : Math.max(1, Math.floor(story.readMinutes * (1 - ((s.progress[story.id] || {}).fraction || 0))));
  }
  return { story, progress: story ? ((s.progress[story.id] || {}).fraction || 0) : 0, act, minutesLeft };
}
function activityCopy(w) {
  if (w.act.id === "garden") return { label: "Rake a sand garden", sub: "One line at a time, right here.", button: "Rake a line", ic: "water.waves", art: "img/WidgetGarden.png" };
  if (w.act.id === "lantern") return { label: "Release a lantern", sub: "Put one thought down for the night.", button: "Begin", ic: "flame", art: "img/WidgetLantern.png" };
  const reading = w.story && w.story.id === w.act.id && w.progress > 0.02;
  return { label: (reading ? "Continue " : "Read ") + w.act.title, sub: reading && w.minutesLeft > 0 ? `${w.minutesLeft} min left` : w.act.shortLine, button: reading ? "Continue" : "Read", ic: "book", cover: w.act.id };
}
const Widgets = (() => {
  let el = null, pending = 0, lastHTML = "";
  function art(c) {
    return c.cover ? `<div style="position:absolute;inset:0;background:var(--raised);display:grid;place-items:center;padding:14px 0"><img src="img/cover-${c.cover}.png" alt="" style="height:100%;border-radius:2px 5px 5px 2px"></div>` : `<img src="${c.art}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">`;
  }
  function render() {
    if (!el || getComputedStyle(el).display === "none" || !Library.stories.length) return;
    const w = widgetSnapshot(), c = activityCopy(w), evening = promptMoment() === "evening", N = Narration;
    const link = "komorebi://open/" + w.act.id, storyLink = w.story ? "komorebi://open/" + w.story.id : "komorebi://tonight";
    const sym = c.cover ? "book" : w.act.id === "lantern" ? "flame" : "leaf";
    const now = new Date();
    let dyn = null;
    const live = N.story && !N.liveEnded ? (() => {
      // The countdown, elapsed time and progress change every second; they are filled in after the markup
      // (see below), so the buttons aren't rebuilt every second and a click always lands.
      const left = N.sleepEndsAt && N.sleepEndsAt > Date.now() ? playbackTime((N.sleepEndsAt - Date.now()) / 1000) : null;
      dyn = { laTimer: left || "Off", laEl: playbackTime(N.elapsed), laBar: (N.duration ? Math.min(100, N.elapsed / N.duration * 100) : 0) + "%" };
      // Same layout as ListeningLockScreenView: compact rows, more room above and below (iOS allows 160 pt).
      return `<div class="lock"><div class="row g12"><div class="col grow" style="gap:2px;min-width:0"><span class="row md cg" style="gap:5px;font-size:12px">${icon("headphones", 12)}komorebi</span><span class="ttl one" style="font-size:18px">${esc(N.story.title)}</span></div>
          <button style="width:36px;height:36px;border-radius:18px;display:grid;place-items:center;background:rgba(251,237,214,.12);color:var(--text)" data-w="toggle" aria-label="${N.isPlaying ? "Pause" : "Play"}">${icon(N.isPlaying ? "pause.fill" : "play.fill", 16)}</button></div>
        <div class="col g4"><div class="progress" style="background:rgba(255,255,255,.2)"><i id="laBar" style="background:var(--text);width:0"></i></div><div class="row between bd c2" style="font-size:12px"><span id="laEl"></span><span>${playbackTime(N.duration)}</span></div></div>
        <div class="row g8"><div class="col grow"><span class="bd c2" style="font-size:12px">Sleep timer</span><span class="md cg" id="laTimer" style="font-size:15px;font-variant-numeric:tabular-nums"></span></div>
          <button class="md" style="font-size:14px;height:32px;padding:0 14px;border-radius:8px;background:var(--gold);color:var(--bg)" data-w="add15" aria-label="Add 15 minutes to the sleep timer">+15 min</button><button class="md" style="font-size:14px;height:32px;padding:0 14px;border-radius:8px;box-shadow:inset 0 0 0 1px var(--text)" data-w="stop" aria-label="Stop the story">Stop</button></div></div>`;
    })() : "";
    const html = `<div class="col g6"><h1>Komorebi</h1><p>The web version of the beta, built from the Xcode project. On iPhone, these widgets live on the Home Screen and Lock Screen. They update as you use the app, and tapping one opens it, just like on a phone.</p></div>
      <div class="col g10"><h2>HOME SCREEN · YOUR GO-TO</h2>
        <button class="wmed" data-link="${link}"><div style="position:relative;flex:1;border-radius:12px;overflow:hidden">${art(c)}</div>
          <div class="col g6" style="flex:1;padding:4px 0">${evening ? `<span class="md cg" style="font-size:11px;letter-spacing:.11em">TONIGHT</span>` : ""}<span class="ttl two" style="font-size:17px">${esc(c.label)}</span><span class="bd c2 two" style="font-size:13px">${evening ? "A little less to carry." : esc(c.sub)}</span><span class="grow"></span>
          <span class="row g6 jc md" style="font-size:14px;min-height:36px;border-radius:18px;background:var(--gold);color:var(--bg)">${icon(c.ic, 16)}${esc(c.button)}</span></div></button>
        <div class="wrow"><button class="wsmall" data-link="${link}">${art(c)}<div style="position:absolute;inset:0;background:linear-gradient(transparent 50%,rgba(20,23,38,.85))"></div><div class="col g2" style="position:absolute;left:16px;right:16px;bottom:16px">${evening ? `<span class="md cg" style="font-size:10px;letter-spacing:.12em">TONIGHT</span>` : ""}<span class="md two" style="font-size:14px">${esc(c.label)}</span></div></button>
          <button class="wsmall col g6" style="padding:16px" data-link="${storyLink}">${w.story ? `<img src="img/cover-${w.story.id}.png" alt="" style="height:62px;border-radius:4px;align-self:flex-start">` : `<span class="cg">${icon("book", 26)}</span>`}<span class="grow"></span>
            <span class="ttl two" style="font-size:15px">${w.story ? esc(w.story.title) : "Start a story"}</span>${w.story ? `<span class="bd c2" style="font-size:11px">${Math.max(1, w.minutesLeft)} min left</span><div class="progress"><i style="width:${w.progress * 100}%"></i></div>` : `<span class="bd c2" style="font-size:11px">Tonight’s story is waiting</span>`}</button></div></div>
      <div class="col g10"><h2>LOCK SCREEN${live ? " · LIVE ACTIVITY" : ""}</h2>
        <div class="lockwall"><span class="date">${now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</span><span class="time">${now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }).replace(/\s?[AP]M/i, "")}</span>
          <div class="row g8"><button class="accrect" data-link="${link}"><span class="bx">${icon(sym, 16)}</span><span class="col" style="min-width:0"><span class="md one" style="font-size:12px">${evening ? "A little less to carry." : "komorebi"}</span><span class="ttl one" style="font-size:15px;color:#fff">${esc(c.label)}</span><span class="bd one" style="font-size:12px;opacity:.8">${esc(c.sub)}</span></span></button>
            <button style="width:58px;height:58px;border-radius:29px;display:grid;place-items:center;color:#fff;background:conic-gradient(var(--gold) ${w.progress * 360}deg, rgba(255,255,255,.2) 0)" data-link="${storyLink}" aria-label="${w.story ? `${esc(w.story.title)}, ${Math.round(w.progress * 100)} percent` : "Komorebi stories"}"><span style="width:50px;height:50px;border-radius:25px;background:#1c1f33;display:grid;place-items:center">${icon("book", 18)}</span></button></div>
          ${live}</div></div>
      <p>Widget taps open the matching screen in the phone. Notifications use your browser’s permission.</p>`;
    if (html !== lastHTML) { el.innerHTML = html; lastHTML = html; }
    if (dyn) {
      el.querySelector("#laTimer").textContent = dyn.laTimer;
      el.querySelector("#laEl").textContent = dyn.laEl;
      el.querySelector("#laBar").style.width = dyn.laBar;
    }
  }
  function schedule() { if (pending) return; pending = requestAnimationFrame(() => { pending = 0; render(); }); }
  return {
    start(panel) {
      el = panel;
      el.addEventListener("click", e => {
        const l = e.target.closest("[data-link]"); if (l) { Router.handle(l.dataset.link); return; }
        const b = e.target.closest("[data-w]"); if (!b) return;
        if (b.dataset.w === "toggle") Narration.toggle();
        if (b.dataset.w === "add15") Narration.addTime(15);
        if (b.dataset.w === "stop") { Narration.stop(); render(); }
      });
      Store.on(schedule); Narration.on(schedule);
      setInterval(render, 30000); addEventListener("resize", schedule);
      render();
    },
  };
})();
