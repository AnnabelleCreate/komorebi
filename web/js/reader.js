/* Komorebi web — reading and listening. Mirrors Features/Reading/ReaderView.swift (paged reader with read-along,
   reading comfort sheet, bookmark, "The end" page) and Features/Reading/ListenView.swift (player, sleep timer). */

/* ---------- Pagination (StoryPaginator in StoryPages.swift) ---------- */
function paragraphHTML(text, slice, active) {
  const p = text.paragraphs[slice.p];
  const units = [];
  for (let i = slice.start; i < slice.end; i++) units.push(`<span class="u${i === active ? " on" : ""}" data-u="${i}">${esc(text.units[i].text)}</span>`);
  if (p.kind === "heading") return `<div class="ttl cg" data-first="${slice.start}" style="font-size:calc(var(--rs) + 2px);line-height:1.3" role="heading" aria-level="2">${esc(text.units[slice.start].text)}</div>`;
  return `<div class="ptext" style="font:400 var(--rs)/1.62 var(--rf)">${units.join(p.kind === "stanza" ? "<br>" : " ")}</div>`;
}
function paginate(text, size, serif, width, height, measure) {
  measure.style.width = width + "px";
  measure.style.setProperty("--rs", size + "px");
  measure.style.setProperty("--rf", serif ? "var(--serif)" : "var(--body)");
  const avail = height * 0.94, gap = size * 0.9;
  const h = slice => { measure.innerHTML = paragraphHTML(text, slice, -1); return measure.offsetHeight + (text.paragraphs[slice.p].kind === "heading" ? 12 : 0); };
  const pages = []; let cur = [], used = 0;
  text.paragraphs.forEach((para, pi) => {
    let start = para.start;
    while (start < para.end) {
      const spacing = cur.length ? gap : 0, whole = { p: pi, start, end: para.end }, wh = h(whole), isHeading = para.kind === "heading";
      if (used + spacing + wh <= avail && !(isHeading && used + spacing + wh > avail * 0.85)) { cur.push(whole); used += spacing + wh; break; }
      let fit = 0;
      if (!isHeading) {
        let lo = 1, hi = para.end - start - 1;
        while (lo <= hi) { const mid = (lo + hi) >> 1; if (used + spacing + h({ p: pi, start, end: start + mid }) <= avail) { fit = mid; lo = mid + 1; } else hi = mid - 1; }
      }
      if (fit > 0) { cur.push({ p: pi, start, end: start + fit }); start += fit; }
      if (!cur.length) { cur.push({ p: pi, start, end: start + 1 }); start += 1; }
      pages.push(cur); cur = []; used = 0;
    }
  });
  if (cur.length) pages.push(cur);
  measure.innerHTML = "";
  return pages.map(slices => ({ slices, first: slices[0].start, last: slices[slices.length - 1].end - 1 }));
}

/* ---------- Reader ---------- */
ACTIVITY_SCREENS.reader = route => {
  const story = Library.story(route.id);
  const text = new StoryText(story);
  let pages = [], page = 0, layoutKey = "", restored = false, lastManualTurn = 0, openedAtBookmark = false, offStore, offNarr, ro, active = null, scrollT = 0;
  const comfort = () => Store.state.comfort;
  const listeningHere = () => Narration.story && Narration.story.id === story.id && !Narration.problem;
  const activeUnit = () => (listeningHere() && Narration.duration > 0 && (Narration.isPlaying || Narration.elapsed > 1)) ? text.unitAt(Narration.elapsed, Narration.duration) : null;
  const endPage = () => pages.length;
  Store.update(s => { s.lastStoryID = story.id; }, true);

  const sc = {
    static: true,
    render() {
      return `<div class="reader">
        <div class="row g12 px16" style="padding-top:var(--st);padding-bottom:8px">
          <button class="cib" data-act="close" aria-label="Close">${icon("xmark")}</button>
          <div class="col g2 grow"><div class="ttl f20 one">${esc(story.title)}</div><div class="bd f14 c2 one" id="rInfo"></div></div></div>
        <div class="pages" id="pages" aria-live="off"></div>
        <div id="rMini"></div>
        <div class="col g10 px16" style="padding-bottom:calc(var(--sb) + 8px)">
          <div class="progress" aria-hidden="true"><i id="rBar" style="width:0"></i></div>
          <div class="row g12"><button class="cib" data-act="prev" aria-label="Previous page">${icon("arrow.left")}</button><span class="grow"></span>
            <button class="cib" data-act="along" id="rAlong"></button><button class="cib" data-act="mark" id="rMark"></button><button class="cib" data-act="comfort" aria-label="Reading settings">${icon("gearshape")}</button>
            <span class="grow"></span><button class="cib" data-act="next" aria-label="Next page">${icon("arrow.right")}</button></div></div>
        <div class="measure" id="rMeasure"></div>
        <div style="position:absolute;inset:0;pointer-events:none;background:#FF9A3C;mix-blend-mode:multiply;opacity:${comfort().warmth * 0.3}" id="rWarm"></div>
      </div>`;
    },
    mounted(el) {
      const pagesEl = el.querySelector("#pages");
      ro = new ResizeObserver(() => layout());
      ro.observe(pagesEl);
      pagesEl.addEventListener("scroll", () => {
        cancelAnimationFrame(scrollT);
        scrollT = requestAnimationFrame(() => {
          const w = pagesEl.clientWidth || 1, p = Math.round(pagesEl.scrollLeft / w);
          if (p !== page && Math.abs(pagesEl.scrollLeft - p * w) < 4) setPage(p, false);
        });
      }, { passive: true });
      pagesEl.addEventListener("pointerdown", () => { lastManualTurn = Date.now(); });
      pagesEl.addEventListener("wheel", () => { lastManualTurn = Date.now(); }, { passive: true });
      // Tap a sentence and the narrator reads from there (tap a heading or poem number: from its first line).
      pagesEl.addEventListener("click", e => {
        const u = e.target.closest(".u[data-u]"), para = e.target.closest("[data-first]");
        if (!u && !para) return;
        narrateFrom(u ? +u.dataset.u : +para.dataset.first);
      });
      el.addEventListener("keydown", e => { if (e.key === "ArrowRight") turn(1); if (e.key === "ArrowLeft") turn(-1); });
      offStore = Store.on(() => {
        const c = comfort(), key = `${readSize(c)}-${c.serif}`;
        el.querySelector("#rWarm").style.opacity = c.warmth * 0.3;
        if (!layoutKey.endsWith(key)) layout(true);
        chrome();
      });
      offNarr = Narration.on(() => follow());
    },
    unmount() { ro && ro.disconnect(); offStore && offStore(); offNarr && offNarr(); },
    actions: {
      close() { Router.close(); },
      comfort() { openSheet(ComfortSheet()); },
      prev() { turn(-1); }, next() { turn(1); },
      along() { toggleReadAlong(); },
      mark() {
        if (!pages[page]) return;
        const b = Store.state.bookmarks[story.id], on = b !== undefined && b >= pages[page].first && b <= pages[page].last;
        Store.update(s => { if (on) delete s.bookmarks[story.id]; else s.bookmarks[story.id] = pages[page].first; });
        if (on) openedAtBookmark = false;
        Haptics.selection(); chrome();
      },
      keep() { Store.keep(story.keepLine, story.id); Haptics.success(); Sound.play("bell", 0.5); renderEnd(); },
      done() { Router.close(); },
      mini(b, e) { if (e.target.closest("[data-act=miniToggle]")) return; Router.open({ type: "listen", id: story.id }); },
      miniToggle() { Narration.toggle(); },
    },
  };

  function layout(force) {
    const el = sc.el, pagesEl = el && el.querySelector("#pages"); if (!pagesEl) return;
    const W = pagesEl.clientWidth, H = pagesEl.clientHeight; if (W < 60 || H < 100) return;
    const c = comfort(), size = readSize(c) * (parseFloat(getComputedStyle(sc.el).getPropertyValue("--t")) || 1);
    const key = `${W}x${H}-${readSize(c)}-${c.serif}`;
    if (!force && key === layoutKey) return;
    // Keep the same place when the pages are laid out again; on the bookmarked page, keep the bookmark itself.
    const mark = Store.state.bookmarks[story.id];
    const anchor = pages[page] ? (mark !== undefined && mark >= pages[page].first && mark <= pages[page].last ? mark : pages[page].first) : null;
    layoutKey = key;
    const end = showLoading("Opening the book…", { delay: 400, host: sc.el });
    pages = paginate(text, size, c.serif, W - 32, H - 16, el.querySelector("#rMeasure"));
    end();
    pagesEl.style.setProperty("--rs", size + "px");
    pagesEl.style.setProperty("--rf", c.serif ? "var(--serif)" : "var(--body)");
    pagesEl.innerHTML = pages.map((pg, i) => `<div class="page" aria-label="Page ${i + 1}" style="gap:${size * 0.9}px">${pg.slices.map(s => `<div data-first="${s.start}">${paragraphHTML(text, s, -1)}</div>`).join("")}</div>`).join("") + `<div class="page" id="rEnd" style="overflow-y:auto"></div>`;
    renderEnd();
    let target = 0;
    if (anchor !== null) target = Math.max(0, pages.findIndex(p => anchor >= p.first && anchor <= p.last));
    else if (!restored) {
      restored = true;
      const mark = Store.state.bookmarks[story.id], marked = mark === undefined ? -1 : pages.findIndex(p => mark >= p.first && mark <= p.last);
      if (marked >= 0) {
        // A bookmarked book always opens at its bookmark.
        target = marked; openedAtBookmark = true;
      } else {
        const saved = Store.state.progress[story.id];
        if (saved && !saved.finished) target = Math.max(0, pages.findIndex(p => saved.blockIndex >= p.first && saved.blockIndex <= p.last));
        const u = activeUnit(); if (u !== null) target = Math.max(0, pages.findIndex(p => u >= p.first && u <= p.last));
      }
    }
    page = -1; setPage(target, true); active = null; follow(true);
  }
  function renderEnd() {
    const end = sc.el && sc.el.querySelector("#rEnd"); if (!end) return;
    const kept = Store.hasKept(story.keepLine, story.id);
    end.innerHTML = `<div class="col g16" style="align-items:center;text-align:center;padding-top:24px">
      <span style="width:52px;height:52px;border-radius:26px;background:var(--gold);color:var(--bg);display:grid;place-items:center">${icon("moon", 24)}</span>
      <div class="ttl f24">The end.</div><div class="bd f14 c2">${esc(story.title)} · ${esc(story.author)}</div>
      <div class="card flat r16 col g12 p16 w100" style="text-align:left"><div class="row between"><span class="md f14 cg" style="letter-spacing:.07em">A LINE TO KEEP</span>
        <button class="ib" data-act="keep"${kept ? " disabled" : ""} aria-label="${kept ? "Kept in your Profile" : "Keep this line"}">${icon(kept ? "bookmark.fill" : "bookmark")}</button></div>
        <p style="font:400 calc(18px*var(--t))/1.55 var(--serif)" class="c1">“${esc(story.keepLine)}”</p></div>
      <button class="btn primary full" style="margin-top:8px" data-act="done">Back to Tonight</button></div>`;
  }
  function setPage(p, jump) {
    const pagesEl = sc.el.querySelector("#pages");
    p = clamp(p, 0, endPage());
    if (jump) pagesEl.scrollTo({ left: p * pagesEl.clientWidth, behavior: "auto" });
    if (p === page) return;
    const first = page === -1; page = p;
    if (!first) Sound.play("page", 0.5);
    if (openedAtBookmark) { const m = Store.state.bookmarks[story.id]; if (!(pages[page] && m >= pages[page].first && m <= pages[page].last)) openedAtBookmark = false; }
    if (page >= endPage()) Store.saveProgress(story.id, Math.max(0, text.units.length - 1), text.units.length);
    else Store.saveProgress(story.id, pages[page].first, text.units.length);
    chrome();
  }
  function turn(d) {
    lastManualTurn = Date.now();
    const pagesEl = sc.el.querySelector("#pages"), next = clamp(page + d, 0, endPage());
    pagesEl.scrollTo({ left: next * pagesEl.clientWidth, behavior: reduceMotion() ? "auto" : "smooth" });
  }
  function chrome() {
    const el = sc.el; if (!el || !pages.length) return;
    el.querySelector("#rInfo").textContent = page >= endPage() ? "Finished"
      : openedAtBookmark ? `Opened at your bookmark · Page ${page + 1} of ${pages.length}`
      : `Page ${page + 1} of ${pages.length} · ${text.minutesLeft(pages[page].first)} min left`;
    el.querySelector("#rBar").style.width = Math.min(page + 1, pages.length) / pages.length * 100 + "%";
    const playing = listeningHere() && Narration.isPlaying;
    const a = el.querySelector("#rAlong"); a.innerHTML = icon(playing ? "pause" : "headphones"); a.setAttribute("aria-label", playing ? "Pause narration" : "Read along with narration");
    const b = Store.state.bookmarks[story.id], on = pages[page] && b !== undefined && b >= pages[page].first && b <= pages[page].last;
    const m = el.querySelector("#rMark"); m.innerHTML = icon(on ? "bookmark.fill" : "bookmark"); m.setAttribute("aria-label", on ? "Remove bookmark" : "Bookmark this page");
    m.setAttribute("aria-pressed", on ? "true" : "false"); m.disabled = !pages[page];
    el.querySelector("[data-act=prev]").disabled = page === 0;
    el.querySelector("[data-act=next]").disabled = page >= endPage();
    const mini = el.querySelector("#rMini");
    if (listeningHere() && (Narration.isPlaying || Narration.elapsed > 1)) {
      mini.innerHTML = `<div class="mini" data-act="mini" role="button" aria-label="Open player"><span class="md f16 c1 grow one">${esc(story.title)}</span><span class="bd f14 c2" style="font-variant-numeric:tabular-nums">${playbackTime(Math.max(0, Narration.duration - Narration.elapsed))} left</span>
        <button class="playbig" style="width:40px;height:40px;margin:2px" data-act="miniToggle" aria-label="${Narration.isPlaying ? "Pause" : "Play"}">${icon(Narration.isPlaying ? "pause.fill" : "play.fill", 16)}</button></div>`;
    } else mini.innerHTML = "";
  }
  function follow(force) {
    if (!sc.el) return;
    const u = activeUnit();
    if (u !== active || force) {
      const pagesEl = sc.el.querySelector("#pages");
      pagesEl.querySelectorAll(".u.on").forEach(x => x.classList.remove("on"));
      pagesEl.querySelectorAll(".ptext").forEach(x => x.classList.toggle("along", u !== null));
      if (u !== null) { const s = pagesEl.querySelector(`.u[data-u="${u}"]`); s && s.classList.add("on"); }
      active = u;
      if (u !== null && Date.now() - lastManualTurn > 8000) {
        const target = pages.findIndex(p => u >= p.first && u <= p.last);
        if (target >= 0 && target !== page) pagesEl.scrollTo({ left: target * pagesEl.clientWidth, behavior: reduceMotion() ? "auto" : "smooth" });
      }
    }
    chrome();
  }
  function narrateFrom(unit) {
    Narration.load(story);
    if (Narration.problem) { toast(Narration.problem); return; }
    Narration.seek(text.time(unit, Narration.duration > 0 ? Narration.duration : story.audioSeconds));
    lastManualTurn = 0;
    if (!Narration.isPlaying) Narration.play();
    Haptics.selection();
    follow(true);
  }
  function toggleReadAlong() {
    if (listeningHere() && Narration.isPlaying) { Narration.pause(); return; }
    Narration.load(story);
    if (Narration.problem) { toast(Narration.problem); return; }
    if (pages[page]) {
      const dur = Narration.duration > 0 ? Narration.duration : story.audioSeconds;
      const cur = Narration.duration > 0 ? text.unitAt(Narration.elapsed, Narration.duration) : -1;
      if (!(cur >= pages[page].first && cur <= pages[page].last)) Narration.seek(text.time(pages[page].first, dur));
    }
    lastManualTurn = 0;
    Narration.play();
  }
  return sc;
};

/* Reading comfort sheet */
function ComfortSheet() {
  const sc = {
    render() {
      const c = Store.state.comfort;
      return `<div class="grab"></div><div class="col g18 p16" style="overflow-y:auto">
        <div class="row between"><h2 class="ttl f24">Reading comfort</h2><button class="cib" data-act="close" aria-label="Close">${icon("xmark")}</button></div>
        <div class="card r16 col">
          <div class="col g10 p16"><span class="bd f16 c1">Text size</span>
            <div class="row g10"><span class="c2">${icon("textformat.size.smaller", 20)}</span>
              <input type="range" id="cSize" style="flex:1;min-width:0" min="${READ_SIZE_MIN}" max="${READ_SIZE_MAX}" step="0.5" value="${readSize(c)}" aria-label="Text size" aria-valuetext="${Math.round(readSize(c))} point">
              <span class="c2">${icon("textformat.size.larger", 20)}</span></div>
            <div id="cPreview" class="c2" style="font:400 ${readSize(c)}px/1.45 ${c.serif ? "var(--serif)" : "var(--body)"}" aria-hidden="true">The river carried the lantern into the dark.</div></div>
          <div class="divider"></div>
          <div class="srow"><span class="bd f16 c1 grow">Typeface</span><div style="width:170px">${pill("face", [["serif", "Serif"], ["sans", "Sans"]], c.serif ? "serif" : "sans", "Typeface")}</div></div>
          <div class="divider"></div>
          <div class="col g8 p16"><span class="bd f16 c1">Warmth</span><div class="row g10"><span class="c2">${icon("sun.max", 20)}</span>${slider("warmth", c.warmth, "Warmth")}<span class="cw">${icon("flame", 20)}</span></div></div>
        </div>
        <button class="btn primary full" data-act="close">Done</button></div>`;
    },
    mounted(el) {
      bindRange(el, "warmth", v => Store.update(s => { s.comfort.warmth = v; }));
      // The preview follows the slider; the book lays out its pages again when the slider is let go.
      const r = el.querySelector("#cSize"), pv = el.querySelector("#cPreview");
      const fill = () => r.style.setProperty("--p", (r.value - READ_SIZE_MIN) / (READ_SIZE_MAX - READ_SIZE_MIN) * 100 + "%");
      fill();
      r.addEventListener("input", () => { pv.style.fontSize = r.value + "px"; r.setAttribute("aria-valuetext", Math.round(+r.value) + " point"); fill(); });
      r.addEventListener("change", () => Store.update(s => { s.comfort.size = +r.value; }));
    },
    actions: {
      close() { sc.close(); },
      face(b) { Store.update(s => { s.comfort.serif = b.dataset.v === "serif"; }); Haptics.selection(); Sound.play("tap", 0.6); renderScreen(sc); },
    },
  };
  return sc;
}

/* ---------- Listen ---------- */
ACTIVITY_SCREENS.listen = route => {
  const story = Library.story(route.id);
  let off, endLoading = null, scrubbing = false;
  Narration.load(story);
  if (!Narration.problem && !Narration.isPlaying) Narration.play();
  const sc = {
    static: true,
    render() {
      return `<div class="col" style="height:100%;background:var(--bg);position:relative" id="lRoot">
        <div style="width:40px;height:5px;border-radius:3px;background:var(--outline2);margin:calc(var(--st) + 2px) auto 0" aria-hidden="true"></div>
        <div class="row" style="position:relative;justify-content:center;min-height:52px;padding:4px 8px 0">
          <button class="ib" data-act="home" aria-label="Home" style="position:absolute;left:8px;top:50%;transform:translateY(-50%)">${icon("house")}</button>
          <h2 class="ttl f20 center">Listening</h2></div>
        <div class="sc" id="lScroll"><div class="col g20 px16" style="align-items:center;justify-content:center;min-height:100%;padding-top:12px;padding-bottom:12px">
          <img src="img/cover-${story.id}.png" alt="" draggable="false" style="height:220px;width:auto;aspect-ratio:600/870;border-radius:8px;background:var(--card)">
          <div class="col g6 center"><h1 class="ttl f28">${esc(story.title)}</h1><div class="bd f14 c2">${esc(story.author)} · LibriVox recording</div></div>
          <div id="lBody" class="w100"></div></div></div>
        <div class="bd f14 c3 center px16" style="padding-bottom:calc(var(--sb) + 12px)">Audio keeps playing when your screen is off, and fades out gently.</div>
        <div id="lOverlay"></div></div>`;
    },
    mounted(el) {
      off = Narration.on(update);
      update();
      // Swipe down to go back to the reader, like closing a music player. Touch events (not pointer events) so
      // the browser's own scrolling can't cancel the swipe; only from the top of the content, and never from the
      // position slider or the sleep timer chips, which drag sideways.
      const root = el.querySelector("#lRoot"), scroller = el.querySelector("#lScroll");
      let y0 = null, x0 = 0, dy = 0, dx = 0, pulling = false;
      const start = (x, y, target) => {
        if (target.closest("input[type=range], .chip") || scroller.scrollTop > 2) return;
        y0 = y; x0 = x; dy = 0; dx = 0; pulling = false;
      };
      const move = (x, y, e) => {
        if (y0 === null) return;
        dy = y - y0; dx = x - x0;
        if (!pulling && dy > 8 && dy > Math.abs(dx)) pulling = true;
        if (!pulling) { if (Math.abs(dx) > 8 || dy < -8) y0 = null; return; }
        if (e && e.cancelable) e.preventDefault();
        if (!reduceMotion()) root.style.transform = `translateY(${Math.max(0, dy) * 0.6}px)`;
      };
      const end = () => {
        if (y0 === null) return;
        y0 = null;
        if (pulling && dy > 120) { backToReader(); return; }
        root.style.transition = "transform .35s var(--ease)"; root.style.transform = "";
        setTimeout(() => { root.style.transition = ""; }, 360);
      };
      root.addEventListener("touchstart", e => { const t = e.touches[0]; if (e.touches.length === 1) start(t.clientX, t.clientY, e.target); }, { passive: true });
      root.addEventListener("touchmove", e => { const t = e.touches[0]; move(t.clientX, t.clientY, e); }, { passive: false });
      root.addEventListener("touchend", end); root.addEventListener("touchcancel", end);
      // Mouse drag on laptops.
      root.addEventListener("mousedown", e => {
        if (e.button !== 0) return;
        start(e.clientX, e.clientY, e.target);
        // Stop the browser selecting text or dragging the cover image instead.
        if (y0 !== null && !e.target.closest("button, input")) e.preventDefault();
      });
      window.addEventListener("mousemove", onMouseMove = e => move(e.clientX, e.clientY, null));
      window.addEventListener("mouseup", onMouseUp = end);
      // Dragging fires a click on whatever was under the finger; swallow it so a swipe never presses a button.
      root.addEventListener("click", e => { if (pulling) { e.stopPropagation(); e.preventDefault(); pulling = false; } }, true);
    },
    unmount() {
      off && off(); endLoading && endLoading();
      window.removeEventListener("mousemove", onMouseMove); window.removeEventListener("mouseup", onMouseUp);
    },
    actions: {
      close() { backToReader(); },
      // Home: close the player and show Tonight; the story keeps playing in the mini player.
      home() { Haptics.tap(); Nav.selectTab("tonight"); Router.close(); },
      back15() { Narration.skip(-15); }, fwd15() { Narration.skip(15); },
      play() { Narration.toggle(); Haptics.tap(); },
      rate() { const r = Narration.rate; Narration.setRate(r >= 1 ? 0.9 : r >= 0.89 ? 0.8 : 1); Haptics.selection(); },
      timer(b) { Narration.setSleepTimer(b.dataset.v); Haptics.selection(); },
      add(b) { Narration.addTime(+b.dataset.v); },
      more() { Narration.addFifteenMinutes(); },
      night() { Narration.askStillAwake = false; Narration.pause(); Router.close(); },
      readInstead() { Router.open({ type: "reader", id: story.id }); },
    },
  };
  let lastShape = "", onMouseMove = null, onMouseUp = null;
  /* Back to the paged reader for this story; the narration keeps playing and the reader follows along. */
  function backToReader() { Router.open({ type: "reader", id: story.id }); }
  function update() {
    const el = sc.el; if (!el) return;
    const body = el.querySelector("#lBody"), N = Narration, mine = N.story && N.story.id === story.id;
    // loading layer while the narrator gets ready
    if (!N.isReady && !N.problem && !endLoading) endLoading = showLoading("Getting the narrator ready…", { delay: 300, slowAfter: 6000, host: el, slowMessage: "The narration is taking longer than usual to open.", slowActionTitle: "Read the story instead", slowAction: () => Router.open({ type: "reader", id: story.id }) });
    if ((N.isReady || N.problem) && endLoading) { endLoading(); endLoading = null; }
    const shape = N.problem && mine ? "problem" : !N.isReady ? "wait" : `ok-${N.sleepEndsAt ? 1 : 0}-${N.sleepTimer}-${N.isPlaying}-${N.rate}`;
    if (shape !== lastShape) {
      lastShape = shape;
      if (shape === "problem") body.innerHTML = `<div class="card col g12 p20 center" style="align-items:center"><span class="cg">${icon("speaker.slash", 28)}</span><p class="bd f16 c1">${esc(N.problem)}</p><button class="btn primary full" data-act="readInstead">Read the story</button></div>`;
      else if (shape === "wait") body.innerHTML = `<div style="height:220px"></div>`;
      else body.innerHTML = `<div class="col g20">
        <div class="col g6"><input type="range" id="lScrub" min="0" max="${Math.max(1, N.duration)}" step="0.5" value="${N.elapsed}" aria-label="Position"><div class="row between bd f14 c2" style="font-variant-numeric:tabular-nums"><span id="lEl"></span><span id="lLeft"></span></div></div>
        <div class="transport"><div class="row" style="justify-content:flex-end"><button class="round" data-act="back15" aria-label="Back 15 seconds">${icon("gobackward.15")}</button></div>
          <button class="playbig" data-act="play" aria-label="${N.isPlaying ? "Pause" : "Play"}">${icon(N.isPlaying ? "pause.fill" : "play.fill")}</button>
          <div class="row" style="gap:16px"><button class="round" data-act="fwd15" aria-label="Forward 15 seconds">${icon("goforward.15")}</button>
          <button class="md f14 c1" style="width:48px;height:32px;border-radius:16px;box-shadow:inset 0 0 0 1px rgba(251,237,214,.8)" data-act="rate" aria-label="Speed ${N.rate === 1 ? "normal" : N.rate.toFixed(1)}">${N.rate === 1 ? "1×" : N.rate.toFixed(1) + "×"}</button></div></div>
        <div class="col g12"><div class="row between"><span class="md f16 c1">Stop playing</span><span class="bd f14 cg" id="lFade"></span></div>
          <div class="row g8" style="overflow-x:auto;scrollbar-width:none">${["off", "endOfStory", "fifteen", "thirty"].map(k => `<button class="chip" data-act="timer" data-v="${k}" aria-pressed="${N.sleepTimer === k}">${SLEEP[k].label}</button>`).join("")}</div>
          ${N.sleepEndsAt ? `<div class="row g8"><span class="bd f14 c2 grow">Still awake? Add time</span><button class="chip gold" data-act="add" data-v="5" aria-label="Add 5 minutes">+ 5 min</button><button class="chip gold" data-act="add" data-v="15" aria-label="Add 15 minutes">+ 15 min</button></div>` : ""}</div></div>`;
      const r = body.querySelector("#lScrub");
      if (r) {
        r.addEventListener("pointerdown", () => { scrubbing = true; });
        r.addEventListener("input", () => { scrubbing = true; paint(+r.value); });
        r.addEventListener("change", () => { Narration.seek(+r.value); scrubbing = false; });
      }
    }
    const r = body.querySelector("#lScrub");
    if (r && !scrubbing) { r.max = Math.max(1, N.duration); r.value = N.elapsed; paint(N.elapsed); }
    const fade = body.querySelector("#lFade");
    if (fade) fade.textContent = N.sleepEndsAt && N.isPlaying ? "Fades out in " + playbackTime((N.sleepEndsAt - Date.now()) / 1000) : "";
    const ov = el.querySelector("#lOverlay");
    const want = N.askStillAwake ? "awake" : "";
    if (ov.dataset.k !== want) {
      ov.dataset.k = want;
      ov.innerHTML = want === "awake" ? `<div style="position:absolute;inset:0;background:rgba(0,0,0,.55);display:grid;place-items:center;padding:20px;z-index:20"><div class="card r24 col g14 center" style="padding:24px"><h2 class="ttl f24">Still awake?</h2><p class="bd f16 c2">The story paused where you left off. You’ll find it on Tonight.</p><button class="btn primary full" data-act="more">15 more minutes</button><button class="btn secondary full" data-act="night">Goodnight</button></div></div>` : "";
    }
  }
  function paint(v) {
    const body = sc.el.querySelector("#lBody"), r = body.querySelector("#lScrub"); if (!r) return;
    r.style.setProperty("--p", (v / Math.max(1, Narration.duration)) * 100 + "%");
    body.querySelector("#lEl").textContent = playbackTime(v);
    body.querySelector("#lLeft").textContent = "-" + playbackTime(Math.max(0, Narration.duration - v));
  }
  return sc;
};
