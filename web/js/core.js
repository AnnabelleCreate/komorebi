/* Komorebi web — core services. Mirrors Model/AppStore.swift, Model/Stories.swift, Services/SoundEngine.swift,
   Services/NarrationPlayer.swift, Services/Haptics.swift and App/Router.swift. */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wait = ms => new Promise(r => setTimeout(r, ms));
const dollars = c => "$" + Math.floor(c / 100) + "." + String(c % 100).padStart(2, "0");
const playbackTime = s => { s = Math.max(0, Math.floor(isFinite(s) ? s : 0)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
const clockString = m => new Date(2000, 0, 1, Math.floor(m / 60), m % 60).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const fmtDate = (d, opts) => new Date(d).toLocaleDateString("en-US", opts);
const abbrevDate = d => fmtDate(d, { month: "short", day: "numeric", year: "numeric" });
const monthDay = d => fmtDate(d, { month: "short", day: "numeric" });
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const addMonths = (d, n) => { const x = new Date(d); x.setMonth(x.getMonth() + n); return x; };

/* ---------------- Store (AppStore + AppState) ---------------- */
const PRICE_CENTS = 1800;
function defaultState() {
  return {
    schemaVersion: 1, onboarded: false, name: "", textStep: 0,
    settings: { gentleSounds: true, ambience: true, volume: 0.7, haptics: true, gardenLight: "night", warmScreen: 0,
      reduceMotion: "followPhone", steady: "steadiest", oneTapRaking: false, tapInsteadOfHold: false },
    comfort: { size: 18.5, serif: true, warmth: 0.35 },
    evening: { isOn: true, style: "notification", days: "every", customDays: [2, 3, 4, 5, 6], startMinutes: 20 * 60, endMinutes: 22 * 60 },
    favorites: ["garden", "lantern", "yuki-onna"], orders: [], savedAddress: null, progress: {}, audioPositions: {},
    lastStoryID: null, keptLines: [], goTo: "garden", widgetActivity: null, lastListenedID: null, bookmarks: {},
  };
}
/* App text size (AppTextStep / AppTextSize in Swift): a slider with five stops, 0 (standard) to 4 (largest).
   Each stop scales every screen's text, like the Dynamic Type range the app applies. The old three-choice
   picker (textSize: standard / large / larger) carries over. */
const TEXT_SCALES = [1, 1.12, 1.18, 1.25, 1.34], TEXT_STEP_NAMES = ["Standard", "Large", "Larger", "Extra large", "Largest"];
const OLD_TEXT_SIZES = { standard: 0, large: 1, larger: 3 };
const textStepOf = v => clamp(Math.round(+v || 0), 0, TEXT_SCALES.length - 1);
const textScale = v => TEXT_SCALES[textStepOf(v)];
/* The slider used in Settings and onboarding: a small "A", five stops, a large "A". */
const textSizeSlider = (id, step) => `<div class="row g12"><span class="c2" aria-hidden="true" style="font:500 14px/1 var(--body)">A</span><div style="flex:1;min-width:0;display:flex">${slider(id, textStepOf(step), "Text size", 0, TEXT_SCALES.length - 1, 1)}</div><span class="c2" aria-hidden="true" style="font:500 24px/1 var(--body)">A</span></div>`;
function bindTextSize(el, id, fn) {
  const r = el.querySelector("#" + id); if (!r) return;
  const label = () => r.setAttribute("aria-valuetext", TEXT_STEP_NAMES[textStepOf(r.value)]);
  label();
  let last = textStepOf(r.value);
  bindRange(el, id, v => { label(); const s = textStepOf(v); if (s !== last) { last = s; Haptics.selection(); fn(s); } });
}

/* Reader text size (ReadingComfort.size in Models.swift): a slider from 14 to 26 points.
   A size saved by the old five-step picker carries over. */
const READ_SIZE_MIN = 14, READ_SIZE_MAX = 26, READ_OLD_SIZES = [15, 17, 18.5, 20, 22];
function readSize(c) {
  return clamp(typeof c.size === "number" ? c.size : 18.5, READ_SIZE_MIN, READ_SIZE_MAX);
}

const Store = (() => {
  const KEY = "komorebi.web.state.v1";
  let state = defaultState(), recovered = false, saveProblem = null, timer = 0;
  const listeners = new Set();
  function merge(base, saved) {
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) return base;
    for (const k of Object.keys(base)) {
      if (!(k in saved)) continue;
      const b = base[k], s = saved[k];
      if (b && typeof b === "object" && !Array.isArray(b) && s && typeof s === "object" && !Array.isArray(s) && Object.keys(b).length) base[k] = merge(b, s);
      else if (s !== undefined && (b === null || typeof s === typeof b || (Array.isArray(b) && Array.isArray(s)))) base[k] = s;
    }
    return base;
  }
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) { try {
      const saved = JSON.parse(raw);
      state = merge(defaultState(), saved);
      // The reader's text size used to be a five-step picker (sizeIndex); keep the size that was chosen.
      const oc = saved && saved.comfort;
      if (oc && typeof oc.size !== "number" && typeof oc.sizeIndex === "number") state.comfort.size = READ_OLD_SIZES[oc.sizeIndex] || 18.5;
      // App text size used to be three choices (textSize); it is now a slider stop (textStep).
      if (saved && typeof saved.textStep !== "number" && typeof saved.textSize === "string") state.textStep = OLD_TEXT_SIZES[saved.textSize] || 0;
      state.textStep = textStepOf(state.textStep); delete state.textSize;
    } catch (e) { recovered = true; try { localStorage.setItem(KEY + ".damaged." + Date.now(), raw); } catch (_) {} } }
  } catch (e) { /* storage blocked: run in memory */ }
  function saveNow() {
    clearTimeout(timer);
    try { localStorage.setItem(KEY, JSON.stringify(state)); saveProblem = null; } catch (e) { saveProblem = "Komorebi couldn't save just now. Your browser may be blocking storage."; }
  }
  return {
    get state() { return state; },
    get recovered() { return recovered; }, set recovered(v) { recovered = v; },
    get saveProblem() { return saveProblem; }, set saveProblem(v) { saveProblem = v; },
    update(fn, quiet) {
      const before = JSON.stringify(state.settings) + state.textStep;
      fn(state);
      clearTimeout(timer); timer = setTimeout(saveNow, 400);
      if (JSON.stringify(state.settings) + state.textStep !== before) applySettings();
      if (!quiet) listeners.forEach(l => l());
    },
    saveNow,
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    emit() { listeners.forEach(l => l()); },
    erase() {
      try { Object.keys(localStorage).filter(k => k.startsWith("komorebi.")).forEach(k => localStorage.removeItem(k)); } catch (e) {}
      state = defaultState(); saveNow(); applySettings(); listeners.forEach(l => l());
    },
    isFavorite: key => state.favorites.includes(key),
    toggleFavorite(key) {
      Store.update(s => {
        const i = s.favorites.indexOf(key);
        if (i >= 0) { s.favorites.splice(i, 1); if (s.goTo === key) s.goTo = s.favorites[0] || null; if (s.widgetActivity === key) s.widgetActivity = null; }
        else { s.favorites.push(key); if (!s.goTo) s.goTo = key; }
      });
    },
    saveProgress(storyID, blockIndex, blockCount) {
      Store.update(s => {
        const fraction = blockCount > 1 ? blockIndex / (blockCount - 1) : 1, prev = s.progress[storyID];
        s.progress[storyID] = { blockIndex, fraction: Math.min(1, fraction), finished: (prev && prev.finished) || fraction >= 0.98, updatedAt: new Date().toISOString() };
        s.lastStoryID = storyID;
      });
    },
    keep(line, storyID) { if (Store.hasKept(line, storyID)) return; Store.update(s => s.keptLines.unshift({ id: uid(), storyID, text: line, keptAt: new Date().toISOString() })); },
    hasKept: (line, storyID) => state.keptLines.some(k => k.storyID === storyID && k.text === line),
    get widgetKey() { return state.widgetActivity || state.goTo || state.favorites[0] || "garden"; },
  };
})();
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

const systemReduce = matchMedia("(prefers-reduced-motion: reduce)");
function reduceMotion() {
  const p = Store.state.settings.reduceMotion;
  return p === "on" ? true : p === "off" ? false : systemReduce.matches;
}
function applySettings() {
  const s = Store.state.settings;
  Sound.configure(s.gentleSounds, s.ambience, s.volume);
  const dev = document.getElementById("device");
  if (dev) {
    dev.style.setProperty("--t", textScale(Store.state.textStep));
    dev.classList.toggle("reduce", reduceMotion());
  }
  const tint = document.getElementById("tint");
  if (tint) tint.style.opacity = s.warmScreen * 0.22;
}

/* ---------------- Stories (StoryLibrary + StoryText) ---------------- */
const COLLECTIONS = [{ id: "myth", name: "Mythology" }, { id: "poems", name: "Poems" }, { id: "lit", name: "Literature" }];
const Library = {
  stories: [], byID: {}, timings: {}, loadError: null,
  async load() {
    try {
      const r = await fetch("data/stories.json");
      if (!r.ok) throw new Error(r.status);
      this.stories = await r.json();
      // When each word is spoken in the narration (timings.json, made by tools/align-narration.py). Optional.
      try { const t = await fetch("data/timings.json"); if (t.ok) this.timings = (await t.json()).stories || {}; } catch (e) {}
      for (const s of this.stories) {
        s.origin = s.origin.replace(/�/g, "·");
        const words = s.blocks.reduce((t, b) => t + ((b.text || "") + " " + (b.stanzas || []).flat().join(" ")).split(/\s+/).filter(Boolean).length, 0);
        s.isPoems = s.kind === "poems";
        s.readMinutes = Math.max(2, Math.round(words / (s.isPoems ? 130 : 200)));
        s.listenMinutes = Math.max(1, Math.round(s.audioSeconds / 60));
        s.collectionName = (COLLECTIONS.find(c => c.id === s.collection) || { name: "Stories" }).name;
        this.byID[s.id] = s;
      }
    } catch (e) { this.loadError = "The stories couldn't be opened. Check your connection and reload."; }
  },
  story(id) { return id ? this.byID[id] || null : null; },
  in(collection) { return this.stories.filter(s => s.collection === collection); },
};
const segmenter = typeof Intl !== "undefined" && Intl.Segmenter ? new Intl.Segmenter("en", { granularity: "sentence" }) : null;
function sentences(text) {
  let out = segmenter ? [...segmenter.segment(text)].map(x => x.segment.trim()) : (text.match(/[^.!?]+[.!?]+["'”’)]*\s*|[^.!?]+$/g) || [text]).map(x => x.trim());
  out = out.filter(Boolean);
  return out.length ? out : [text];
}
/* "I", "II", "12", "IV." and the like. */
const isSectionNumber = t => /^[0-9IVXLCivxlc.]+$/.test(t.trim());
class StoryText {
  constructor(story) {
    const units = [], paragraphs = [];
    // Index of each unit's first word, counted the way tools/align-narration.py counts them (whitespace words in
    // reading order, headings included), so the narration timings still line up when a heading isn't shown.
    const wordStarts = []; let wordCount = 0;
    const words = t => t.split(/\s+/).filter(Boolean).length;
    const add = (texts, kind) => {
      const start = units.length;
      for (const t of texts) if (t && t.trim()) { units.push({ text: t, paragraph: paragraphs.length }); wordStarts.push(wordCount); wordCount += words(t); }
      if (units.length > start) paragraphs.push({ kind, start, end: units.length });
    };
    for (const b of story.blocks) {
      // Section numbers ("I", "II") aren't shown above the text; real headings are.
      if (b.type === "heading") { if (isSectionNumber(b.text || "")) wordCount += words(b.text || ""); else add([b.text || ""], "heading"); }
      else if (b.type === "paragraph") add(sentences(b.text || ""), "prose");
      // The poem's number (b.text) isn't shown; the stanzas follow one another.
      else if (b.type === "poem") (b.stanzas || []).forEach(st => add(st, "stanza"));
    }
    this.units = units; this.paragraphs = paragraphs;
    let total = 0; this.charStarts = units.map(u => { const s = total; total += Math.max(1, u.text.length); return s; });
    this.totalChars = Math.max(1, total);
    // Each unit starts at its first word; words are counted the same way tools/align-narration.py counts them.
    const times = Library.timings[story.id];
    if (times && times.length) {
      this.unitStarts = wordStarts.map(w => times[Math.min(w, times.length - 1)] / 100);
    } else this.unitStarts = null;
  }
  span(duration) { const start = Math.min(18, duration * 0.1); return { start, length: Math.max(1, duration - start - Math.min(10, duration * 0.05)) }; }
  time(i, duration) {
    if (!this.units.length) return 0;
    if (this.unitStarts) return Math.max(0, this.unitStarts[clamp(i, 0, this.units.length - 1)] - 0.15);
    const sp = this.span(duration); i = clamp(i, 0, this.units.length - 1); return sp.start + sp.length * this.charStarts[i] / this.totalChars; }
  unitAt(seconds, duration) {
    if (!this.units.length) return 0;
    if (this.unitStarts) {
      // A small lead so the highlight arrives with the voice rather than just after it.
      const t = seconds + 0.25, st = this.unitStarts;
      let lo = 0, hi = st.length - 1;
      while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (st[mid] <= t) lo = mid; else hi = mid - 1; }
      return lo;
    }
    const sp = this.span(duration), target = Math.floor((seconds - sp.start) / sp.length * this.totalChars);
    if (target <= 0) return 0;
    let lo = 0, hi = this.units.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (this.charStarts[mid] <= target) lo = mid; else hi = mid - 1; }
    return lo;
  }
  minutesLeft(from) { const words = this.units.slice(Math.max(0, from)).reduce((t, u) => t + u.text.split(" ").length, 0); return Math.max(1, Math.ceil(words / 200)); }
}

/* ---------------- Activities (ActivityItem in TonightView.swift) ---------------- */
function activityItem(key) {
  if (key === "garden") return { id: "garden", kind: "garden", title: "Sand garden", subtitle: "Rake slow lines in the sand, or follow a path. It stays until you smooth it away.", shortLine: "Ritual · as long as you like", tags: [["Any length", "clock", false], ["Garden", "leaf", true]], art: "img/art-garden.png" };
  if (key === "lantern") return { id: "lantern", kind: "lantern", title: "Lantern release", subtitle: "Put a thought into a paper lantern and let the river carry it. Nothing is saved.", shortLine: "Ritual · 2 min", tags: [["2 min", "clock", false], ["Ritual", "flame", true]], art: "img/art-lantern.png" };
  const s = Library.story(key);
  if (!s) return null;
  return { id: s.id, kind: "story", story: s, title: s.title, subtitle: s.synopsis, shortLine: `${s.origin} · ${s.readMinutes} min read`, tags: [[`${s.readMinutes} min`, "clock", false], [s.isPoems ? "Poems" : "Story", "book", true]], art: `img/cover-${s.id}.png` };
}
function openItem(item) {
  if (item.kind === "garden") Router.open({ type: "garden" });
  else if (item.kind === "lantern") Router.open({ type: "lantern" });
  else Router.open({ type: "reader", id: item.id });
}

/* ---------------- Haptics ---------------- */
const Haptics = {
  buzz(ms) { if (Store.state.settings.haptics && navigator.vibrate) try { navigator.vibrate(ms); } catch (e) {} },
  tap() { this.buzz(8); }, selection() { this.buzz(4); }, success() { this.buzz([10, 40, 14]); }, warning() { this.buzz([18, 60, 18]); }, grain(i) { this.buzz(Math.max(2, Math.round(6 * i))); },
};

/* ---------------- Sound (SoundEngine.swift) ---------------- */
const Sound = (() => {
  let ctx = null, master = null, fxBus = null, ambBus = null, effectsOn = true, ambienceOn = true, volume = 0.7;
  const buffers = {}, loops = {}, targets = {};
  const FILES = { bell: "bell.m4a", chime: "chime.m4a", tap: "tap.m4a", page: "page.m4a", fold: "fold.m4a", sweep: "sweep.m4a", sand: "sand-loop.wav", river: "river-loop.wav", wind: "wind-loop.wav" };
  function ensure() {
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return ctx; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = volume; master.connect(ctx.destination);
    fxBus = ctx.createGain(); fxBus.connect(master);
    ambBus = ctx.createGain(); ambBus.connect(master);
    for (const k of Object.keys(FILES)) load(k);
    return ctx;
  }
  function load(k) {
    if (buffers[k]) return buffers[k];
    buffers[k] = fetch("sounds/" + FILES[k]).then(r => r.arrayBuffer()).then(b => new Promise((res, rej) => ctx.decodeAudioData(b, res, rej))).catch(() => null);
    return buffers[k];
  }
  ["pointerdown", "keydown", "touchend"].forEach(ev => window.addEventListener(ev, () => ensure(), { capture: true, passive: true }));
  return {
    ensure, get ctx() { return ctx; }, get master() { return master; },
    configure(fx, amb, vol) {
      effectsOn = fx; ambienceOn = amb; volume = clamp(vol, 0, 1);
      if (!ctx) return;
      master.gain.setTargetAtTime(volume, ctx.currentTime, 0.05);
      for (const k of Object.keys(loops)) {
        const allowed = k === "sand" ? effectsOn : ambienceOn;
        loops[k].gain.gain.setTargetAtTime(allowed ? (targets[k] || 0) : 0, ctx.currentTime, 0.1);
      }
    },
    async play(effect, vol = 1) {
      if (!effectsOn || !ensure()) return;
      const buf = await load(effect); if (!buf) return;
      const src = ctx.createBufferSource(), g = ctx.createGain();
      src.buffer = buf; g.gain.value = vol; src.connect(g); g.connect(fxBus); src.start();
    },
    async setLoop(name, level, fade = 0.25) {
      targets[name] = level;
      if (!ensure()) return;
      const allowed = name === "sand" ? effectsOn : ambienceOn;
      const target = allowed ? level : 0;
      if (!loops[name]) {
        if (target < 0.0001) return;
        const gain = ctx.createGain(); gain.gain.value = 0; gain.connect(ambBus);
        loops[name] = { gain, src: null };
        const buf = await load(name);
        if (!buf || !loops[name]) return;
        const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.connect(gain); src.start();
        loops[name].src = src;
      }
      loops[name].gain.gain.setTargetAtTime(allowed ? targets[name] : 0, ctx.currentTime, Math.max(0.02, fade / 3));
    },
    stopLoop(name, fade = 0.8) {
      targets[name] = 0;
      const l = loops[name]; if (!l || !ctx) return;
      l.gain.gain.setTargetAtTime(0, ctx.currentTime, Math.max(0.02, fade / 3));
      setTimeout(() => { if (loops[name] === l && (targets[name] || 0) < 0.001) { try { l.src && l.src.stop(); } catch (e) {} l.gain.disconnect(); delete loops[name]; } }, fade * 1000 + 300);
    },
    stopAllLoops() { for (const k of Object.keys(loops)) this.stopLoop(k); },
  };
})();

/* ---------------- Narration (NarrationPlayer.swift) ---------------- */
const SLEEP = { off: { label: "Off" }, five: { label: "5 min", s: 300 }, fifteen: { label: "15 min", s: 900 }, thirty: { label: "30 min", s: 1800 }, endOfStory: { label: "End of story" } };
const Narration = (() => {
  const audio = new Audio();
  audio.preload = "auto";
  let gain = null, wired = false, fadeTimer = 0, lastSaved = -1, emitT = 0, pendingSeek = null;
  const N = { liveEnded: true, story: null, isPlaying: false, elapsed: 0, duration: 0, problem: null, isReady: false, sleepTimer: "off", sleepEndsAt: null, askStillAwake: false, rate: 1 };
  const listeners = new Set();
  const emit = () => listeners.forEach(l => l());
  function wire() {
    if (wired) return;
    const ctx = Sound.ensure();
    if (!ctx || !ctx.createMediaElementSource) return;
    try { const src = ctx.createMediaElementSource(audio); gain = ctx.createGain(); src.connect(gain); gain.connect(ctx.destination); wired = true; } catch (e) {}
  }
  const setVol = v => { if (gain) gain.gain.value = v; else audio.volume = clamp(v, 0, 1); };
  function savePosition() { if (N.story) Store.update(s => { s.audioPositions[N.story.id] = N.elapsed; }, true); }
  audio.addEventListener("loadedmetadata", () => {
    N.duration = audio.duration || N.story?.audioSeconds || 0; N.isReady = true;
    if (pendingSeek !== null) { try { audio.currentTime = pendingSeek; } catch (e) {} N.elapsed = pendingSeek; pendingSeek = null; }
    emit();
  });
  audio.addEventListener("canplay", () => { if (!N.isReady) { N.isReady = true; emit(); } });
  audio.addEventListener("error", () => { if (N.story) { N.problem = "This narration couldn't be opened. You can still read the story."; N.isReady = true; N.isPlaying = false; emit(); } });
  audio.addEventListener("timeupdate", () => {
    if (pendingSeek !== null) return;
    N.elapsed = audio.currentTime;
    if (Math.floor(N.elapsed / 10) !== Math.floor(lastSaved / 10)) { lastSaved = N.elapsed; savePosition(); }
    if (N.sleepEndsAt && N.isPlaying && !fadeTimer && Date.now() >= N.sleepEndsAt - 8000 && N.sleepTimer !== "endOfStory") fadeOut();
    const now = performance.now(); if (now - emitT > 200) { emitT = now; emit(); }
  });
  audio.addEventListener("ended", () => {
    N.isPlaying = false; if (N.story) Store.update(s => { s.audioPositions[N.story.id] = 0; }, true);
    N.sleepTimer = "off"; N.sleepEndsAt = null; N.liveEnded = true; emit(); Store.emit();
  });
  function fadeOut() {
    const start = Date.now();
    fadeTimer = setInterval(() => {
      const t = (Date.now() - start) / 8000;
      setVol(Math.max(0, 1 - t));
      if (t >= 1) {
        clearInterval(fadeTimer); fadeTimer = 0;
        N.pause(); setVol(1); N.sleepTimer = "off"; N.sleepEndsAt = null; N.askStillAwake = true; emit();
      }
    }, 100);
  }
  Object.assign(N, {
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    load(story) {
      if (N.story && N.story.id === story.id && !N.problem) return;
      if (N.story) savePosition();
      N.story = story; N.problem = null; N.isReady = false; N.isPlaying = false;
      N.duration = story.audioSeconds; N.elapsed = Store.state.audioPositions[story.id] || 0;
      audio.src = `audio/${story.id}.mp3`;
      audio.playbackRate = N.rate;
      pendingSeek = N.elapsed > 0 ? N.elapsed : null;
      emit();
    },
    play() {
      if (!N.story || N.problem) return;
      wire(); setVol(1);
      if (N.duration > 0 && N.elapsed >= N.duration - 1) N.seek(0);
      audio.playbackRate = N.rate;
      const p = audio.play();
      if (p && p.catch) p.catch(() => { N.isPlaying = false; emit(); });
      N.isPlaying = true; N.askStillAwake = false; N.liveEnded = false;
      Store.update(s => { s.lastStoryID = N.story.id; s.lastListenedID = N.story.id; });
      emit();
    },
    pause() { audio.pause(); N.isPlaying = false; savePosition(); emit(); Store.emit(); },
    toggle() { N.isPlaying ? N.pause() : N.play(); },
    skip(sec) { N.seek(N.elapsed + sec); },
    seek(sec) {
      const t = Math.max(0, Math.min(N.duration > 0 ? N.duration - 0.5 : sec, sec)); N.elapsed = t;
      if (audio.readyState < 1) pendingSeek = t; else { try { audio.currentTime = t; } catch (e) {} }
      emit();
    },
    setRate(r) { N.rate = r; audio.playbackRate = r; emit(); },
    setSleepTimer(t) {
      N.sleepTimer = t;
      if (SLEEP[t].s) N.sleepEndsAt = Date.now() + SLEEP[t].s * 1000;
      else if (t === "endOfStory" && N.duration > 0) N.sleepEndsAt = Date.now() + Math.max(0, (N.duration - N.elapsed) / N.rate) * 1000;
      else N.sleepEndsAt = null;
      emit();
    },
    addTime(min) {
      const base = Math.max(Date.now(), N.sleepEndsAt || Date.now());
      N.sleepEndsAt = base + min * 60000;
      if (N.sleepTimer === "off" || N.sleepTimer === "endOfStory") N.sleepTimer = "thirty";
      Haptics.selection(); emit();
    },
    addFifteenMinutes() { N.askStillAwake = false; N.setSleepTimer("fifteen"); N.play(); },
    // Stop (the Live Activity's Stop button): voice off, sleep timer cleared, activity gone; the place is kept.
    stop() {
      if (fadeTimer) { clearInterval(fadeTimer); fadeTimer = 0; }
      savePosition(); audio.pause(); setVol(1);
      N.isPlaying = false; N.sleepTimer = "off"; N.sleepEndsAt = null; N.liveEnded = true; emit(); Store.emit();
    },
  });
  setInterval(() => { if (N.sleepEndsAt) emit(); }, 1000);
  window.addEventListener("pagehide", () => { savePosition(); Store.saveNow(); });
  return N;
})();

/* ---------------- Notifications (PromptScheduler, web version) ---------------- */
const Prompts = {
  get permission() {
    if (!("Notification" in window)) return "denied";
    return { default: "notDetermined", granted: "allowed", denied: "denied" }[Notification.permission] || "denied";
  },
  request(cb) {
    if (!("Notification" in window)) { cb && cb(false); return; }
    Notification.requestPermission().then(p => { Store.emit(); cb && cb(p === "granted"); });
  },
  sendPreview() {
    setTimeout(() => {
      const item = activityItem(Store.widgetKey) || activityItem("garden");
      try { new Notification("Komorebi", { body: `Tonight: ${item.title}. A little less to carry.`, silent: true, icon: "img/art-garden.png" }); } catch (e) {}
    }, 5000);
    toast("A preview arrives in 5 seconds.");
  },
};

/* ---------------- UI plumbing: navigation, covers, sheets, dialogs, loading ---------------- */
const UI = {
  tab: "tonight",
  stacks: { tonight: [], kits: [], profile: [] },
  cover: null, // { route, screen }
};

/** A screen: { el, render() -> html, actions: {name(el, ev)}, mounted?(el), unmount?(), title, back, large, trailing } */
function mountScreen(container, screen, animate) {
  const el = document.createElement("section");
  el.className = "scr";
  screen.el = el;
  container.appendChild(el);
  renderScreen(screen);
  if (animate && !reduceMotion()) { el.classList.add("enter"); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove("enter"))); }
  else if (animate) { el.classList.add("enter"); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove("enter"))); }
  return el;
}
function renderScreen(screen) {
  const el = screen.el; if (!el) return;
  const sc = el.querySelector(".sc"), top = sc ? sc.scrollTop : 0;
  const focusedId = document.activeElement && el.contains(document.activeElement) ? document.activeElement.id : null;
  let nav = "";
  if (screen.navTitle !== undefined) {
    nav = `<div class="nb"><div class="bar">${screen.noBack ? "" : `<button class="back" data-act="__back" aria-label="Back">${icon("chevron.left")}</button>`}<div class="title"${screen.large ? ' style="opacity:0;transition:opacity .2s"' : ""}>${esc(screen.navTitle)}</div><div class="trail">${screen.trailing ? screen.trailing() : ""}</div></div></div>`;
  }
  el.innerHTML = nav + screen.render();
  if (screen.large) {
    // Large title scrolls with the content and hands over to the inline title, like iOS.
    const s = el.querySelector(".sc"), t = el.querySelector(".nb .title");
    s.insertAdjacentHTML("afterbegin", `<h1 class="large" style="padding:2px 16px 10px;font:700 calc(34px * var(--t))/1.1 var(--head)">${esc(screen.navTitle)}</h1>`);
    s.addEventListener("scroll", () => { t.style.opacity = s.scrollTop > 40 ? 1 : 0; }, { passive: true });
  }
  const sc2 = el.querySelector(".sc"); if (sc2) sc2.scrollTop = top;
  if (focusedId) { const f = document.getElementById(focusedId); if (f) f.focus(); }
  screen.mounted && screen.mounted(el);
}
function screenFor(el) {
  for (const tab of Object.keys(UI.stacks)) for (const s of UI.stacks[tab]) if (s.el && s.el.contains(el)) return s;
  if (UI.cover && UI.cover.screen.el && UI.cover.screen.el.contains(el)) return UI.cover.screen;
  for (const s of UI.extra) if (s.el && s.el.contains(el)) return s;
  return null;
}
UI.extra = new Set();
document.addEventListener("click", e => {
  const a = e.target.closest("[data-act]"); if (!a) return;
  const screen = screenFor(a); if (!screen) return;
  const name = a.dataset.act;
  if (name === "__back") { Nav.pop(); return; }
  const fn = screen.actions && screen.actions[name];
  if (fn) { e.preventDefault(); fn(a, e); }
});

const Nav = {
  push(screen, tab = UI.tab) {
    const stack = UI.stacks[tab], pane = $(`#pane-${tab}`);
    const prev = stack[stack.length - 1];
    stack.push(screen);
    mountScreen(pane, screen, true);
    if (prev) { prev.el.classList.add("below"); setTimeout(() => { if (stack.includes(prev) && stack[stack.length - 1] !== prev) prev.el.style.visibility = "hidden"; }, 450); }
    Sound.play("tap", 0.35);
  },
  pop(tab = UI.tab) {
    const stack = UI.stacks[tab]; if (stack.length < 2) return;
    const top = stack.pop(), prev = stack[stack.length - 1];
    prev.el.style.visibility = ""; renderScreen(prev);
    requestAnimationFrame(() => prev.el.classList.remove("below"));
    top.el.classList.add("enter");
    top.unmount && top.unmount();
    setTimeout(() => top.el.remove(), 450);
  },
  /** Replaces the stack above the root with the given screens (like setting a NavigationStack path). */
  setPath(screens, tab = UI.tab) {
    const stack = UI.stacks[tab];
    while (stack.length > 1) { const s = stack.pop(); s.unmount && s.unmount(); s.el.remove(); }
    const root = stack[0]; root.el.classList.remove("below"); root.el.style.visibility = ""; renderScreen(root);
    for (const s of screens) Nav.push(s, tab);
  },
  selectTab(tab) {
    if (UI.tab === tab) { return; }
    UI.tab = tab;
    $$(".tabpane").forEach(p => p.classList.toggle("on", p.id === `pane-${tab}`));
    $$(".tabbar button").forEach(b => b.setAttribute("aria-selected", b.dataset.tab === tab));
    const top = UI.stacks[tab][UI.stacks[tab].length - 1]; if (top) renderScreen(top);
    Haptics.selection();
  },
  refresh() {
    for (const tab of Object.keys(UI.stacks)) {
      const stack = UI.stacks[tab], top = stack[stack.length - 1];
      if (top && !top.static) renderScreen(top);
      for (const s of stack) if (s !== top) s.dirty = true;
    }
    for (const s of UI.extra) if (!s.static) renderScreen(s);
  },
};

/* Full-screen activities (fullScreenCover). */
const Router = {
  open(route) {
    Haptics.tap();
    const make = ACTIVITY_SCREENS[route.type];
    if (!make) return;
    const host = $("#covers");
    const old = UI.cover;
    const screen = make(route);
    const el = document.createElement("section");
    el.className = "cover";
    screen.el = el; host.appendChild(el);
    UI.cover = { route, screen };
    renderScreen(screen);
    $("#sbar").classList.toggle("hide", route.type !== "listen");
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("on")));
    if (old) { old.screen.unmount && old.screen.unmount(); setTimeout(() => old.screen.el.remove(), 500); }
  },
  close() {
    const c = UI.cover; if (!c) return;
    UI.cover = null;
    c.screen.unmount && c.screen.unmount();
    c.screen.el.classList.remove("on");
    $("#sbar").classList.remove("hide", "dark");
    setTimeout(() => c.screen.el.remove(), 520);
    Nav.refresh();
  },
  /** Deep links from widgets and notifications (Router.handle in Swift). */
  handle(link) {
    const [host, id] = link.replace("komorebi://", "").split("/");
    if (host === "garden") return Router.open({ type: "garden" });
    if (host === "lantern") return Router.open({ type: "lantern" });
    if (host === "read" && Library.story(id)) return Router.open({ type: "reader", id });
    if (host === "listen" && Library.story(id)) return Router.open({ type: "listen", id });
    if (host === "open") {
      if (id === "garden" || id === "lantern") return Router.open({ type: id });
      if (Library.story(id)) return Router.open({ type: (Store.state.audioPositions[id] || 0) > 5 ? "listen" : "reader", id });
    }
    if (UI.cover) Router.close();
    Nav.selectTab(host === "kits" ? "kits" : "tonight");
  },
};
const ACTIVITY_SCREENS = {};

function openSheet(screen) {
  const host = $("#overlays");
  const scrim = document.createElement("div"); scrim.className = "scrim";
  const el = document.createElement("div"); el.className = "sheet"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true");
  host.append(scrim, el);
  screen.el = el; UI.extra.add(screen);
  const close = () => { UI.extra.delete(screen); scrim.classList.remove("on"); el.classList.remove("on"); setTimeout(() => { scrim.remove(); el.remove(); }, 450); screen.onClose && screen.onClose(); };
  screen.close = close;
  scrim.addEventListener("click", close);
  renderScreen(screen);
  requestAnimationFrame(() => requestAnimationFrame(() => { scrim.classList.add("on"); el.classList.add("on"); }));
  return close;
}

/** confirmationDialog: title, message, options [{label, danger, run}], cancel label. */
function confirmDialog({ title, message, options, cancel = "Cancel" }) {
  const host = $("#overlays");
  const scrim = document.createElement("div"); scrim.className = "scrim";
  const el = document.createElement("div"); el.className = "dialog"; el.setAttribute("role", "alertdialog"); el.setAttribute("aria-modal", "true");
  el.innerHTML = `<div class="grp"><div class="msg">${title ? `<div class="md f14 c2">${esc(title)}</div>` : ""}${message ? `<div class="bd f13 c3" style="margin-top:4px">${esc(message)}</div>` : ""}</div>${options.map((o, i) => `<button class="opt${o.danger ? " danger" : ""}" data-i="${i}">${esc(o.label)}</button>`).join("")}</div><button class="opt cancel" data-i="-1">${esc(cancel)}</button>`;
  host.append(scrim, el);
  const close = () => { scrim.classList.remove("on"); el.classList.remove("on"); setTimeout(() => { scrim.remove(); el.remove(); }, 420); };
  scrim.addEventListener("click", close);
  el.addEventListener("click", e => { const b = e.target.closest("[data-i]"); if (!b) return; close(); const o = options[+b.dataset.i]; if (o) o.run(); });
  requestAnimationFrame(() => requestAnimationFrame(() => { scrim.classList.add("on"); el.classList.add("on"); el.querySelector(".opt").focus(); }));
}

let toastTimer = 0;
function toast(text) {
  const b = $("#banner");
  b.innerHTML = `<span class="cg">${icon("exclamationmark.circle", 20)}</span><span class="bd f14 c1 grow">${esc(text)}</span>`;
  b.classList.add("on"); clearTimeout(toastTimer); toastTimer = setTimeout(() => b.classList.remove("on"), 3200);
}

/* LoadingView + LeafOrbit (Design/LoadingView.swift) */
function ginkgoPath(ctx, r) {
  ctx.beginPath(); ctx.moveTo(0, 0);
  ctx.arc(0, 0, r, Math.PI * 1.12, Math.PI * 1.47); ctx.lineTo(0, -r * 0.62); ctx.arc(0, 0, r, Math.PI * 1.53, Math.PI * 1.88); ctx.closePath();
  ctx.rect(-r * 0.04, 0, r * 0.08, r * 0.6);
}
function leafOrbit(canvas) {
  const dpr = Math.min(2, devicePixelRatio || 1), size = 96;
  canvas.width = size * dpr; canvas.height = size * dpr;
  const ctx = canvas.getContext("2d"); let raf = 0;
  const frame = t => {
    t /= 1000; const reduce = reduceMotion();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, size, size);
    const c = size / 2, R = size * 0.3, L = size * 0.17;
    ctx.strokeStyle = "rgba(122,129,153,.45)"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(c, c, R, 0, Math.PI * 2); ctx.stroke();
    const a = reduce ? -Math.PI / 2 : ((t % 3.2) / 3.2) * Math.PI * 2 - Math.PI / 2;
    const px = c + Math.cos(a) * R, py = c + Math.sin(a) * R;
    if (!reduce) for (let i = 1; i <= 10; i++) { const b = a - i * 0.09, r = 2.6 - i * 0.18; ctx.fillStyle = `rgba(246,206,135,${0.42 - i * 0.04})`; ctx.beginPath(); ctx.arc(c + Math.cos(b) * R, c + Math.sin(b) * R, r, 0, Math.PI * 2); ctx.fill(); }
    const breathe = reduce ? 0.75 + 0.25 * Math.sin(t * 2 * Math.PI / 3) : 1, glow = L * 1.2;
    const g = ctx.createRadialGradient(px, py, 0, px, py, glow); g.addColorStop(0, `rgba(246,206,135,${0.3 * breathe})`); g.addColorStop(1, "rgba(246,206,135,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, glow, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.translate(px, py); ctx.rotate(a + Math.PI); ctx.translate(0, L * 0.2);
    const lg = ctx.createLinearGradient(0, -L, 0, L * 0.2); lg.addColorStop(0, "#FFE3A6"); lg.addColorStop(0.5, "#F6CE87"); lg.addColorStop(1, "#E2B262");
    ctx.fillStyle = lg; ginkgoPath(ctx, L); ctx.fill(); ctx.restore();
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(raf);
}
/** Shows the loading layer after `delay`; returns end(). */
function showLoading(message = "Just a moment…", { delay = 400, slowAfter = 8000, slowMessage = "This is taking a little longer than usual.", slowAction, slowActionTitle, host } = {}) {
  host = host || $("#device");
  const el = document.createElement("div"); el.className = "loading"; el.setAttribute("role", "status");
  el.innerHTML = `<canvas aria-hidden="true"></canvas><div class="col g8"><div class="bd f16 c1">${esc(message)}</div><div class="slow" hidden><div class="bd f14 c2">${esc(slowMessage)}</div>${slowActionTitle ? `<button class="btn secondary" style="margin-top:16px">${esc(slowActionTitle)}</button>` : ""}</div></div>`;
  el.style.zIndex = 85;
  host.appendChild(el);
  const stop = leafOrbit(el.querySelector("canvas"));
  if (slowActionTitle) el.querySelector(".slow button").addEventListener("click", () => { end(); slowAction && slowAction(); });
  const t1 = setTimeout(() => el.classList.add("on"), delay);
  const t2 = setTimeout(() => { el.querySelector(".slow").hidden = false; }, slowAfter);
  function end() { clearTimeout(t1); clearTimeout(t2); el.classList.remove("on"); setTimeout(() => { stop(); el.remove(); }, 400); }
  return end;
}

/* Small shared renderers */
const tag = (text, ic, fill) => `<span class="tag${fill ? " fill" : ""}">${ic ? icon(ic) : ""}${esc(text)}</span>`;
const toggle = (id, on, label, disabled) => `<button class="tg" role="switch" id="${id}" data-act="${id}" aria-checked="${!!on}" aria-label="${esc(label)}"${disabled ? " disabled" : ""}></button>`;
const pill = (act, options, value, label, outer) => {
  const inner = options.map(([v, l]) => `<button data-act="${act}" data-v="${esc(v)}" aria-pressed="${String(v) === String(value)}">${esc(l)}</button>`).join("");
  return outer ? `<div class="pill outer" role="group" aria-label="${esc(label)}"><div class="pillin">${inner}</div></div>` : `<div class="pill" role="group" aria-label="${esc(label)}">${inner}</div>`;
};
const slider = (id, value, label, min = 0, max = 1, step = 0.01) => `<input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${value}" aria-label="${esc(label)}" style="--p:${((value - min) / (max - min)) * 100}%">`;
function bindRange(el, id, fn, done) {
  const r = el.querySelector("#" + id); if (!r) return;
  const paint = () => r.style.setProperty("--p", ((r.value - r.min) / (r.max - r.min)) * 100 + "%");
  r.addEventListener("input", () => { paint(); fn(+r.value); });
  if (done) r.addEventListener("change", () => done(+r.value));
}
const screenTitle = (title, sub) => `<div class="screen-title"><h1 class="ttl xb f32">${esc(title)}</h1>${sub ? `<p class="bd f16 c2 lh">${esc(sub)}</p>` : ""}</div>`;
const emptyState = (ic, title, msg, actTitle, act) => `<div class="empty">${icon(ic)}<div class="ttl f20">${esc(title)}</div><div class="bd f14 c2">${esc(msg)}</div>${actTitle ? `<button class="btn secondary" data-act="${act}" style="margin-top:4px">${esc(actTitle)}</button>` : ""}</div>`;
const coverImg = (s, w) => `<img class="cover-img" src="img/cover-${s.id}.png" alt="" style="width:${w}px" loading="lazy">`;
