/* Komorebi web — Lantern release. Mirrors Features/Lantern/LanternView.swift and Services/BreathDetector.swift.
   Write one thought, fold it into the paper lantern, breathe out (or hold) to send it down the river.
   The words are never saved: they live only in this screen and are cleared when the lantern drifts away. */

/* Breath detector: only loudness is read from the microphone; nothing is recorded. */
function BreathDetector() {
  const B = { status: "idle", level: 0, progress: 0, onComplete: null, onChange: null };
  let stream = null, ctx = null, an = null, timer = 0, samples = 0, floor = -60;
  B.start = async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { B.status = "unavailable"; B.onChange && B.onChange(); return; }
    B.status = "asking"; B.onChange && B.onChange();
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
    catch (e) { B.status = e && e.name === "NotAllowedError" ? "denied" : "unavailable"; B.onChange && B.onChange(); return; }
    if (B.status !== "asking") { stream.getTracks().forEach(t => t.stop()); return; }
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    an = ctx.createAnalyser(); an.fftSize = 1024;
    ctx.createMediaStreamSource(stream).connect(an);
    const buf = new Float32Array(an.fftSize);
    B.status = "listening"; B.progress = 0; samples = 0; floor = -60; B.onChange && B.onChange();
    timer = setInterval(() => {
      an.getFloatTimeDomainData(buf);
      let sum = 0; for (const v of buf) sum += v * v;
      const db = 20 * Math.log10(Math.sqrt(sum / buf.length) + 1e-9);
      samples++;
      // Learn the room's quiet level for the first half second (an average, so one click doesn't raise it).
      if (samples < 10) { floor = samples === 1 ? db : floor + (db - floor) / samples; return; }
      // Sensitive on purpose: a soft breath or ordinary talking moves the lantern. The quiet level is kept between
      // -62 and -46 dB so a noisy room doesn't demand a shout, and slowly follows the room while no one is blowing.
      const base = clamp(floor, -62, -46), above = db - base;
      const blowing = (above > 10 && db > -50) || db > -38;
      if (!blowing) floor += (db - floor) * 0.02;
      B.level = clamp(above / 20, 0, 1);
      if (blowing) {
        // About 1 to 2 seconds of breath or speech releases it; stronger breath goes faster.
        const before = B.progress; B.progress = Math.min(1, B.progress + 0.025 + 0.035 * B.level);
        if (Math.floor(B.progress * 20) !== Math.floor(before * 20)) Haptics.grain(0.3);
        if (B.progress >= 1) { const done = B.onComplete; B.stop(); done && done(); return; }
      } else B.progress = Math.max(0, B.progress - 0.002);
      B.onChange && B.onChange();
    }, 50);
  };
  B.stop = () => {
    clearInterval(timer); timer = 0;
    if (stream) stream.getTracks().forEach(t => t.stop()); stream = null;
    if (ctx) ctx.close().catch(() => {}); ctx = null;
    if (B.status === "listening" || B.status === "asking") B.status = "idle";
    B.level = 0;
  };
  return B;
}

/* The night river with a paper lantern (LanternScene). */
function LanternScene(canvas) {
  // nudge (0…1): how far the breath has pushed it so far; push (0…1): how hard someone is blowing right now.
  const S = { driftStart: null, showLantern: true, glow: 0.25, noteInside: false, nudge: 0, push: 0 };
  let raf = 0, nudge = 0, push = 0;
  const riverCenter = (fy, w) => { const d = (fy - 0.42) / 0.58; return w * (0.46 + 0.14 * d * Math.sin(d * 7.5 + 0.4)); };
  const riverHalf = (fy, w) => { const d = Math.max(0, (fy - 0.42) / 0.58); return w * (0.004 + 0.2 * Math.pow(d, 1.3)); };
  function drawLantern(ctx, x, y, s) {
    const glow = S.glow;
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    const halo = 46 + 30 * glow, g = ctx.createRadialGradient(0, -14, 0, 0, -14, halo);
    g.addColorStop(0, `rgba(255,210,122,${0.45 * glow})`); g.addColorStop(1, "rgba(255,210,122,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, -14, halo, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 3; i++) { const yy = 10 + i * 6, ww = 22 - i * 5; ctx.fillStyle = `rgba(246,206,135,${0.5 * glow})`; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-ww / 2, yy, ww, 2.2, 1.1) : ctx.rect(-ww / 2, yy, ww, 2.2); ctx.fill(); }
    ctx.fillStyle = "#5B3D2F"; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-22, 0, 44, 7, 2) : ctx.rect(-22, 0, 44, 7); ctx.fill();
    const poly = (pts, fill) => { ctx.beginPath(); pts.forEach(([a, b], i) => i ? ctx.lineTo(a, b) : ctx.moveTo(a, b)); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); };
    const lit = 0.55 + 0.45 * glow;
    poly([[-16, 0], [6, 0], [6, -28], [-16, -28]], `rgba(244,232,208,${0.85 + 0.15 * lit})`);
    poly([[6, 0], [17, -5], [17, -33], [6, -28]], "#E2C79A");
    poly([[-16, -28], [6, -28], [17, -33], [-5, -33]], "#FFF3D6");
    ctx.beginPath(); ctx.moveTo(-5, -6); ctx.quadraticCurveTo(-11, -12, -5, -19); ctx.quadraticCurveTo(1, -12, -5, -6); ctx.fillStyle = `rgba(224,138,111,${0.5 + 0.5 * glow})`; ctx.fill();
    if (S.noteInside) { ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-12, -26, 8, 6, 1) : ctx.rect(-12, -26, 8, 6); ctx.fill(); }
    ctx.restore();
  }
  function frame(now) {
    const reduce = reduceMotion(), t = now / 1000;
    const dpr = Math.min(2, devicePixelRatio || 1), w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) { raf = requestAnimationFrame(frame); return; }
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    const ctx = canvas.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const horizon = h * 0.42;
    let g = ctx.createLinearGradient(0, 0, 0, horizon); g.addColorStop(0, "#1C2139"); g.addColorStop(1, "#30345A");
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, horizon + 2);
    ctx.fillStyle = "#F6CE87"; ctx.beginPath(); ctx.arc(w * 0.76 + h * 0.05, h * 0.1 + h * 0.05, h * 0.05, 0, Math.PI * 2); ctx.fill();
    [[0.12, 0.08], [0.3, 0.17], [0.55, 0.06], [0.9, 0.3], [0.2, 0.3], [0.64, 0.22]].forEach(([sx, sy], i) => {
      const tw = reduce ? 0.6 : 0.4 + 0.4 * Math.sin(t * 0.8 + i * 1.7); ctx.fillStyle = `rgba(174,184,202,${tw})`; ctx.beginPath(); ctx.arc(sx * w + 1, sy * h + 1, 1, 0, Math.PI * 2); ctx.fill();
    });
    ctx.fillStyle = "#2B2F4D"; ctx.fillRect(0, horizon, w, h - horizon);
    const left = [], right = [];
    for (let i = 0; i <= 48; i++) { const fy = 0.42 + 0.58 * i / 48, c = riverCenter(fy, w), half = riverHalf(fy, w); left.push([c - half, Math.max(horizon, h * fy)]); right.push([c + half, Math.max(horizon, h * fy)]); }
    g = ctx.createLinearGradient(0, horizon, 0, h); g.addColorStop(0, "#5C5E8A"); g.addColorStop(1, "#7B7DAA");
    ctx.fillStyle = g; ctx.beginPath(); [...left, ...right.reverse()].forEach(([a, b], i) => i ? ctx.lineTo(a, b) : ctx.moveTo(a, b)); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(232,243,254,.2)"; ctx.lineWidth = 1.4; ctx.lineCap = "round";
    for (let i = 0; i < 5; i++) { const fy = 0.55 + i * 0.09, cx = riverCenter(fy, w), half = riverHalf(fy, w), shift = reduce ? 0 : Math.sin(t * 0.6 + i) * half * 0.15; ctx.beginPath(); ctx.moveTo(cx - half * 0.35 + shift, h * fy); ctx.lineTo(cx + half * 0.2 + shift, h * fy); ctx.stroke(); }
    ctx.fillStyle = "#1A1D31"; ctx.beginPath(); ctx.moveTo(0, horizon + 4);
    ctx.bezierCurveTo(w * 0.12, horizon - h * 0.16, w * 0.3, horizon - h * 0.12, w * 0.42, horizon - h * 0.03);
    ctx.bezierCurveTo(w * 0.6, horizon + h * 0.03, w * 0.78, horizon - h * 0.2, w, horizon - h * 0.08);
    ctx.lineTo(w, horizon + 4); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(138,145,165,.6)"; ctx.lineJoin = "round";
    [[0.14, 0.72], [0.82, 0.62], [0.1, 0.9], [0.88, 0.86]].forEach(([fx, fy]) => { const x = w * fx, y = h * fy; ctx.beginPath(); ctx.moveTo(x - 6, y - 12); ctx.lineTo(x, y); ctx.lineTo(x + 5, y - 14); ctx.stroke(); });
    if (S.showLantern) {
      let p = 0;
      if (S.driftStart) { p = Math.min(1, (performance.now() - S.driftStart) / (reduce ? 4000 : 10000)); p = 1 - Math.pow(1 - p, 1.4); }
      // While breathing out, the lantern edges up the river (up to a fifth of the way) and rocks with the breath.
      // Once it is released it carries on from wherever the breath had taken it.
      if (!S.driftStart) nudge += (S.nudge - nudge) * 0.12;
      push += (S.push - push) * 0.25;
      const n0 = 0.2 * nudge; p = n0 + (1 - n0) * p;
      const sway = reduce ? 0 : Math.sin(t * 6) * 5 * push;
      const fy = 0.78 - (0.78 - 0.42) * p, y = h * fy, x = riverCenter(fy, w) + (reduce ? 0 : Math.sin(t * 0.9) * 2) + sway;
      const scale = (h / 320) * (1 - 0.9 * p), bob = reduce ? 0 : Math.sin(t * 1.3) * 1.5 * (1 - p) - 3 * push;
      ctx.save(); ctx.beginPath(); ctx.rect(0, horizon, w, h - horizon); ctx.clip(); drawLantern(ctx, x, y + bob, scale); ctx.restore();
    }
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  S.stop = () => cancelAnimationFrame(raf);
  S.nudgeNow = () => nudge;
  S.setNudge = v => { nudge = v; };
  S.lanternPoint = () => { const w = canvas.clientWidth, h = canvas.clientHeight; return { x: riverCenter(0.78, w), y: h * 0.78 - 14 * h / 320 }; };
  return S;
}

ACTIVITY_SCREENS.lantern = () => {
  const LIMIT = 160;
  let fitOff = null;
  let step = "begin", thought = "", holding = false, holdStart = 0, holdRAF = 0, holdProgress = 0, scene = null, timers = [];
  const breath = BreathDetector();
  const settings = () => Store.state.settings;
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));
  const glow = () => step === "begin" || step === "write" ? 0.25 : step === "folding" ? (scene && scene.noteInside ? 0.7 : 0.3) : step === "release" ? 0.55 + 0.45 * Math.max(breath.progress, holdProgress) : 1;
  const panelH = h => step === "write" ? Math.min(220, h * 0.26) : Math.min(320, h * 0.36);

  const sc = {
    static: true,
    render() {
      const head = `<div class="row g12" style="padding:var(--st) 8px 0;height:calc(56px + var(--st))"><button class="ib" data-act="back" aria-label="${step === "write" ? "Back" : "Close"}">${icon(step === "begin" || step === "write" ? "arrow.left" : "xmark")}</button><h2 class="ttl f20">Lantern release</h2></div>`;
      const sceneBox = `<div class="lscene" id="lsc"><canvas id="lcv" aria-hidden="true"></canvas><div class="hold-bar" id="hbar"><i></i></div></div>`;
      let body = "";
      if (step === "begin") body = `${sceneBox}<div class="col g8 px16" style="padding-top:16px"><h1 class="ttl f24">A little less to carry.</h1><p class="bd f16 c2 lh">Put a thought into a paper lantern. Let the river carry it for a while.</p>
          <div class="md f14 cg" style="letter-spacing:.086em;padding-top:18px">ABOUT THIS RITUAL</div><p class="bd f14 c2 lh">Inspired by tōrō nagashi, Japan’s lantern-floating custom of remembrance. This is a quiet, personal moment of letting go.</p></div>
          <span class="grow"></span><div class="px16" style="padding-bottom:calc(var(--sb) + 24px)"><button class="btn primary full" data-act="begin">Begin</button></div>`;
      else if (step === "write") body = `<div class="lscroll" id="lscroll">${sceneBox}<div class="col g8 px16" style="padding:16px 16px 8px"><h1 class="ttl f24">What’s on your mind?</h1><p class="bd f14 c2">A worry, a thought, or a positive moment. How are you feeling today?</p>
          <div class="col g8 p16" style="margin-top:8px;border-radius:12px;background:var(--bg);box-shadow:inset 0 0 0 1px var(--outline2)"><div class="row between"><label class="md f14 cg" style="letter-spacing:.07em" for="lta">YOUR THOUGHT</label><button class="btn ghost md f14 ldone" data-act="donewrite" aria-label="Done writing">Done</button></div><textarea class="ta" id="lta" maxlength="${LIMIT}" enterkeyhint="done" placeholder="A worry, a thank-you, something unfinished…" aria-label="Your thought" aria-describedby="lhint">${esc(thought)}</textarea><span class="sr" id="lhint">Press Done on the keyboard when you’ve finished.</span></div>
          <div class="row between bd f14 c3" id="lend"><span>Not saved anywhere</span><span id="lcount" aria-label="${LIMIT - thought.length} characters left">${thought.length}/${LIMIT}</span></div></div></div>
          <div class="col g4 px16 lfoot" style="align-items:center"><button class="btn primary full" data-act="fold" id="lfold"${thought.trim() ? "" : " disabled"}>Fold into a lantern</button><button class="btn ghost" data-act="fold">Release without words</button><p class="bd f14 c3 center lnote-hint">Your words disappear when you release them or leave this ritual.</p></div>`;
      else if (step === "folding") body = `${sceneBox}<p class="bd f16 c2 center" style="padding-top:24px" id="lfoldtx" aria-live="polite">Folding it into the lantern…</p><div class="note" id="lnote"><i></i><i></i><i></i><i></i></div>`;
      else if (step === "release") body = `<div class="col g6 center" style="padding:18px 24px"><h1 class="ttl f24">Blow softly. Let it go.</h1><p class="bd f14 c2" id="linst">${esc(releaseInstruction())}</p></div>${sceneBox}
          ${settings().haptics ? `<div style="align-self:center;margin-top:16px;padding:6px 12px;border-radius:999px;background:var(--surface);color:var(--bg)" class="row g6 bd f14">${icon("iphone.radiowaves.left.and.right", 16)}Gentle haptics on</div>` : ""}
          <span class="grow"></span><div class="px16" style="padding-bottom:calc(var(--sb) + 24px)"><button class="btn secondary full" data-act="release">Tap to release instead</button></div>`;
      else if (step === "drifting") body = `<div class="col g6 center" style="padding:18px 0"><h1 class="ttl f24">Let the river take it.</h1><p class="bd f14 c2">You don’t need to do anything now.</p></div>${sceneBox}
          <p class="bd f16 c2 center" style="padding-top:40px">Nothing to hold on to.</p><span class="grow"></span><div class="col" style="align-items:center;padding-bottom:calc(var(--sb) + 24px)"><button class="btn ghost" data-act="rest">Done for tonight</button><p class="bd f14 c3">Leave whenever you’re ready.</p></div>`;
      else body = `<div class="col g6 center" style="padding:18px 0"><h1 class="ttl f24">For now, you can rest.</h1><p class="bd f14 c2">The thought has passed.<br>There’s nothing you need to keep.</p></div>${sceneBox}
          <div class="col g6 center" style="padding-top:36px"><p class="bd f16 cg">Your words weren’t saved.</p><p class="bd f14 c2">No history. No streak. Just this moment.</p></div><span class="grow"></span>
          <div class="col px16" style="align-items:center;padding-bottom:calc(var(--sb) + 16px)"><button class="btn primary full" data-act="close">Rest for tonight</button><button class="btn ghost" data-act="again">Release another thought</button></div>`;
      return `<div class="lantern">${head}${body}</div>`;
    },
    mounted(el) {
      const box = el.querySelector("#lsc"), cv = el.querySelector("#lcv");
      const H = el.clientHeight || 800;
      box.style.height = panelH(H) + "px";
      const prev = scene; scene = LanternScene(cv);
      if (prev) { scene.driftStart = prev.driftStart; scene.noteInside = prev.noteInside; scene.nudge = prev.nudge; scene.setNudge(prev.nudgeNow()); prev.stop(); }
      scene.showLantern = step !== "rest";
      scene.glow = glow();
      const ta = el.querySelector("#lta");
      if (fitOff) { fitOff(); fitOff = null; }
      if (ta) {
        const inner = el.querySelector(".lantern");
        setTimeout(() => { if (ta.isConnected) ta.focus({ preventScroll: true }); }, 350);
        ta.addEventListener("input", () => {
          // A lantern note is one short thought, so new lines (from pasting) become spaces.
          if (/\n/.test(ta.value) && !ta.isComposing) ta.value = ta.value.replace(/\n+/g, " ");
          thought = ta.value.slice(0, LIMIT);
          el.querySelector("#lcount").textContent = `${thought.length}/${LIMIT}`;
          el.querySelector("#lcount").setAttribute("aria-label", `${LIMIT - thought.length} characters left`);
          el.querySelector("#lfold").disabled = !thought.trim();
        });
        // The keyboard's return key reads "Done" and closes the keyboard instead of starting a new line.
        // Korean, Japanese and Chinese keyboards use Enter to finish a character, so that's left alone.
        ta.addEventListener("keydown", e => {
          if (e.key === "Enter" && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); ta.blur(); }
        });
        // Keep the buttons just above the keyboard: iOS lays the keyboard over the page without resizing it.
        const vv = window.visualViewport;
        const fit = () => {
          if (!inner.isConnected) return;
          const covered = vv ? window.innerHeight - vv.height : 0;
          if (vv && document.activeElement === ta && covered > 80) inner.style.height = Math.round(vv.height + vv.offsetTop) + "px";
          else inner.style.height = "";
        };
        if (vv) { vv.addEventListener("resize", fit); vv.addEventListener("scroll", fit); fitOff = () => { vv.removeEventListener("resize", fit); vv.removeEventListener("scroll", fit); }; }
        ta.addEventListener("focus", () => {
          box.style.height = "150px"; inner.classList.add("kb"); fit();
          for (let n = inner.parentElement; n; n = n.parentElement) if (n.scrollTop && n !== document.scrollingElement) n.scrollTop = 0;
          setTimeout(() => { fit(); scrollNoteIntoView(); }, 350);
        });
        // Scroll only the note's own area, never the app frame behind it.
        const scrollNoteIntoView = () => {
          const sv = el.querySelector("#lscroll"), end = el.querySelector("#lend");
          if (!sv || !end) return;
          const over = end.getBoundingClientRect().bottom - sv.getBoundingClientRect().bottom + 8;
          if (over > 0) sv.scrollTo({ top: sv.scrollTop + over, behavior: reduceMotion() ? "auto" : "smooth" });
        };
        ta.addEventListener("blur", () => { box.style.height = panelH(el.clientHeight) + "px"; inner.classList.remove("kb"); fit(); });
        // Tapping anywhere outside the note closes the keyboard. Buttons still do their own thing.
        inner.addEventListener("click", e => { if (document.activeElement === ta && !ta.contains(e.target)) ta.blur(); });
        // Pressing a button while typing must not shift the layout before the tap lands, so the button keeps focus
        // in the note until its own action runs (Fold and Done close the keyboard themselves).
        inner.addEventListener("mousedown", e => { if (document.activeElement === ta && e.target.closest("button")) e.preventDefault(); });
      }
      if (step === "release") {
        box.style.cursor = "pointer"; box.setAttribute("role", "button");
        box.setAttribute("aria-label", settings().tapInsteadOfHold ? "Lantern. Tap to release it." : "Lantern. Press and hold while you breathe out to release it.");
        box.addEventListener("click", () => { if (settings().tapInsteadOfHold) release(); });
        box.addEventListener("pointerdown", e => { if (settings().tapInsteadOfHold) return; e.preventDefault(); holding = true; holdStart = performance.now(); Sound.setLoop("wind", 0.35, 0.4); holdLoop(); });
        const up = () => { if (!holding) return; holding = false; if (step === "release") { Sound.setLoop("wind", 0, 0.4); easeHoldBack(); } };
        box.addEventListener("pointerup", up); box.addEventListener("pointerleave", up); box.addEventListener("pointercancel", up);
      }
    },
    unmount() { if (fitOff) { fitOff(); fitOff = null; } breath.stop(); thought = ""; timers.forEach(clearTimeout); cancelAnimationFrame(holdRAF); scene && scene.stop(); Sound.stopLoop("river", 1.2); Sound.setLoop("wind", 0, 1); },
    actions: {
      back() { if (step === "write") go("begin"); else Router.close(); },
      begin() { go("write"); Sound.play("tap", 0.6); },
      fold() { startFold(); },
      donewrite() { const ta = sc.el.querySelector("#lta"); ta && ta.blur(); },
      release() { release(); },
      rest() { go("rest"); },
      close() { Router.close(); },
      again() { holdProgress = 0; scene.driftStart = null; scene.nudge = 0; scene.setNudge(0); scene.push = 0; scene.noteInside = false; go("write"); },
    },
  };
  function releaseInstruction() {
    if (settings().tapInsteadOfHold) return "Breathe out slowly, then tap the lantern.";
    if (breath.status === "listening") return "One gentle breath toward your phone, or press and hold the lantern.";
    if (breath.status === "denied" || breath.status === "unavailable") return "Press and hold the lantern while you breathe out.";
    return "One gentle breath toward your phone.";
  }
  function go(next) {
    step = next;
    const el = sc.el, inner = el.querySelector(".lantern");
    inner.style.transition = "opacity .3s"; inner.style.opacity = 0;
    setTimeout(() => { renderScreen(sc); const n = el.querySelector(".lantern"); n.style.opacity = 0; requestAnimationFrame(() => { n.style.transition = "opacity .45s"; n.style.opacity = 1; }); if (next === "release") startListening(); }, reduceMotion() ? 120 : 280);
  }
  function setBar(p) { if (scene) scene.nudge = step === "release" ? p : 0; const b = sc.el.querySelector("#hbar"); if (!b) return; b.style.opacity = p > 0.01 ? 1 : 0; b.firstChild.style.width = p * 100 + "%"; scene.glow = glow(); }
  function holdLoop() {
    cancelAnimationFrame(holdRAF);
    const f = () => {
      if (!holding || step !== "release") return;
      holdProgress = Math.min(1, (performance.now() - holdStart) / 2400);
      setBar(Math.max(holdProgress, breath.progress));
      if (holdProgress >= 1) { holding = false; release(); return; }
      holdRAF = requestAnimationFrame(f);
    };
    holdRAF = requestAnimationFrame(f);
  }
  function easeHoldBack() {
    const start = holdProgress, t0 = performance.now();
    const f = () => { if (holding) return; const k = Math.min(1, (performance.now() - t0) / 500); holdProgress = start * (1 - k); setBar(Math.max(holdProgress, breath.progress)); if (k < 1) holdRAF = requestAnimationFrame(f); };
    holdRAF = requestAnimationFrame(f);
  }
  function startFold() {
    const ta = sc.el.querySelector("#lta"); ta && ta.blur();
    Haptics.tap(); Sound.play("fold", 0.8);
    scene.noteInside = false;
    step = "folding"; renderScreen(sc);
    const el = sc.el, note = el.querySelector("#lnote"), box = el.querySelector("#lsc");
    const H = el.clientHeight, panel = panelH(H), top = box.offsetTop;
    const lp = scene.lanternPoint();
    const startY = top + panel + 140 - 85, endY = top + lp.y - 85, endX = lp.x + 16 - el.clientWidth / 2;
    note.style.top = startY + "px";
    const travel = reduceMotion() ? 350 : 1600;
    later(() => {
      const anim = note.animate([
        { transform: "translate(0,0) scale(1) rotateY(0deg)" },
        { transform: `translate(${endX * 0.4}px,${(endY - startY) * 0.4}px) scale(.62,.75) rotateY(${reduceMotion() ? 0 : 38}deg)`, offset: 0.4 },
        { transform: `translate(${endX * 0.75}px,${(endY - startY) * 0.75}px) scale(.3,.3) rotateX(${reduceMotion() ? 0 : 38}deg)`, offset: 0.75 },
        { transform: `translate(${endX}px,${endY - startY}px) scale(.08)` },
      ], { duration: travel, easing: "ease-in-out", fill: "forwards" });
      anim.onfinish = () => {
        if (step !== "folding") return;
        note.style.transition = "opacity .5s"; note.style.opacity = 0; scene.noteInside = true; scene.glow = 0.7;
        const tx = el.querySelector("#lfoldtx"); if (tx) tx.textContent = "Your thought is inside.";
        Haptics.grain(0.5); Sound.play("tap", 0.5);
        later(() => { if (step === "folding") go("release"); }, 1000);
      };
    }, 250);
  }
  function startListening() {
    holdProgress = 0;
    if (settings().tapInsteadOfHold) return;
    breath.onComplete = () => release();
    breath.onChange = () => { if (scene) scene.push = step === "release" ? breath.level : 0; if (step !== "release" || !sc.el) return; const i = sc.el.querySelector("#linst"); if (i) i.textContent = releaseInstruction(); setBar(Math.max(holdProgress, breath.progress)); };
    breath.start();
  }
  function release() {
    if (step !== "release") return;
    breath.stop(); thought = "";
    Haptics.success(); Sound.play("chime", 0.6); Sound.setLoop("wind", 0, 1);
    holding = false; cancelAnimationFrame(holdRAF);
    scene.push = 0;
    scene.driftStart = performance.now();
    go("drifting");
    later(() => { if (step === "drifting") go("rest"); }, reduceMotion() ? 5000 : 11000);
  }
  if (Store.state.settings.ambience) Sound.setLoop("river", 0.35, 2);
  return sc;
};
