/* Komorebi web — tab screens. Mirrors Features/Tonight, Features/Reading/BookDetailView, Features/Kits,
   Features/Profile and Features/Onboarding in the Swift app. */

/* ================= Tonight (TonightView.swift) ================= */
function greeting() { const h = new Date().getHours(); return h < 5 ? "Still up?" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; }
function featuredSuggestion() {
  const s = Store.state, goTo = s.goTo, last = Library.story(s.lastStoryID), p = last && s.progress[last.id];
  if (last && p && p.fraction > 0.02 && !p.finished && last.id !== goTo) return { item: activityItem(last.id), eyebrow: "Pick up where you left off", cont: p.fraction };
  const h = new Date().getHours();
  if (h < 5 && goTo !== "garden") return { item: activityItem("garden"), eyebrow: "For a wakeful night" };
  if (h >= 21 && goTo !== "lantern") return { item: activityItem("lantern"), eyebrow: "For tonight" };
  const day = new Date().getDate(), c = Library.stories.filter(x => x.id !== goTo);
  if (c.length) return { item: activityItem(c[day % c.length].id), eyebrow: "For tonight" };
  return { item: activityItem(goTo === "lantern" ? "garden" : "lantern"), eyebrow: "For tonight" };
}
function nowPlayingHTML() {
  const story = Narration.story || Library.story(Store.state.lastListenedID);
  if (!story) return "";
  const cur = Narration.story && Narration.story.id === story.id;
  const pos = cur ? Narration.elapsed : (Store.state.audioPositions[story.id] || 0);
  const dur = cur && Narration.duration > 0 ? Narration.duration : story.audioSeconds;
  const playing = cur && Narration.isPlaying;
  if (!(playing || (pos > 5 && pos < dur - 5))) return "";
  return `<div class="card r16 row g12 p12" style="position:relative;cursor:pointer" data-act="npOpen" data-id="${story.id}" role="button" aria-label="Open player">
    <img src="img/cover-${story.id}.png" alt="" style="width:38px;border-radius:2px 5px 5px 2px">
    <div class="col g2 grow"><div class="md f14 cg">${playing ? "Now playing" : "Paused"}</div><div class="ttl f20 one">${esc(story.title)}</div><div class="bd f14 c2">${playbackTime(Math.max(0, dur - pos))} left</div></div>
    <button class="playbig" style="width:48px;height:48px" data-act="npToggle" data-id="${story.id}" aria-label="${playing ? "Pause" : "Resume"} ${esc(story.title)}">${icon(playing ? "pause.fill" : "play.fill", 20)}</button>
    <div class="np-bar" aria-hidden="true"><i style="width:${Math.min(100, pos / Math.max(1, dur) * 100)}%"></i></div></div>`;
}
function smallCard(item) {
  const fav = Store.isFavorite(item.id);
  return `<div style="position:relative;flex:1;min-width:0"><button class="card r16 clip w100" style="text-align:left;display:block" data-act="openItem" data-id="${item.id}" aria-label="${esc(item.title)}. ${esc(item.shortLine)}">
    <div class="art" style="height:96px"><img src="${item.art}" alt=""></div>
    <div class="col g3 p12"><div class="ttl f20 two">${esc(item.title)}</div><div class="bd f14 c2 two">${esc(item.shortLine)}</div></div></button>
    <button class="heart" data-act="fav" data-id="${item.id}" aria-label="${fav ? "Remove" : "Add"} ${esc(item.title)} ${fav ? "from" : "to"} favorites"><span>${icon(fav ? "heart.fill" : "heart")}</span></button></div>`;
}
function TonightScreen() {
  const sc = {
    collection: "myth", selected: null,
    render() {
      const s = Store.state, f = featuredSuggestion(), goTo = s.goTo && activityItem(s.goTo);
      const soundOn = s.settings.gentleSounds || s.settings.ambience;
      const item = f.item, st = item.story;
      return `<div class="sc pad-top"><div class="col g24 px16" style="padding-bottom:24px">
        <div class="row between" style="padding-top:16px"><h2 class="ttl f20">komorebi</h2><button class="cib" data-act="sound" aria-label="${soundOn ? "Sounds on" : "Sounds off"}">${icon(soundOn ? "speaker.wave.2" : "speaker.slash")}</button></div>
        ${screenTitle(greeting(), s.name ? `Here’s something for tonight, ${s.name}.` : "Here’s something for tonight.")}
        <div id="np" style="display:contents">${nowPlayingHTML()}</div>
        ${goTo ? `<button class="card r16 row g14 p12" style="text-align:left" data-act="openItem" data-id="${goTo.id}" aria-label="Your go-to: ${esc(goTo.title)}. ${esc(goTo.shortLine)}">
          <div class="art" style="width:64px;height:64px;border-radius:12px;flex-shrink:0"><img src="${goTo.art}" alt=""></div>
          <div class="col g3 grow"><div class="row g5 cg md f12" style="letter-spacing:.12em">${icon("star.fill", 12)}YOUR GO-TO</div><div class="ttl f20 one">${esc(goTo.title)}</div><div class="bd f14 c2 one">${esc(goTo.shortLine)}</div></div>
          <span class="playbig" style="width:44px;height:44px">${icon("arrow.right", 17)}</span></button>` : ""}
        <div class="card r22 clip">
          <div class="art" style="height:170px">${st ? `<div style="position:absolute;inset:0;background:linear-gradient(135deg,${st.palette[0] || "#E8DCC4"},${st.palette[st.palette.length - 1] || "#1C2139"});display:grid;place-items:center"><img src="img/cover-${st.id}.png" alt="" style="width:96px;height:auto;border-radius:3px 8px 8px 3px;box-shadow:0 12px 28px rgba(0,0,0,.45)"></div>` : `<img src="${item.art}" alt="">`}</div>
          <div class="col g10 p18">
            <div class="eb">${esc(f.eyebrow)}</div>
            <div class="ttl f24">${esc(item.title)}</div>
            <div class="row g6" style="flex-wrap:wrap">${item.tags.map(t => tag(...t)).join("")}</div>
            <p class="bd f16 c2 lh three">${f.cont !== undefined ? `${Math.round(f.cont * 100)}% read. ` : ""}${esc(item.subtitle)}</p>
            <div class="row g10" style="padding-top:4px"><button class="btn primary" data-act="openItem" data-id="${item.id}">${f.cont !== undefined ? "Continue" : "Open"}${icon("arrow.right")}</button>${st ? `<button class="btn secondary" style="padding:0 22px" data-act="listen" data-id="${st.id}">${icon("headphones")}Listen</button>` : ""}</div>
          </div></div>
        <div class="col g12"><div class="col g2"><h3 class="ttl f20">Rituals</h3><div class="bd f14 c2">Let the day go</div></div>
          <div class="row g12 top">${smallCard(activityItem("lantern"))}${smallCard(activityItem("garden"))}</div></div>
        ${this.shelfHTML()}
        <button class="card row g14 p16" style="text-align:left" data-act="kits"><div class="col g4 grow"><div class="ttl f20">Prefer paper?</div><div class="bd f14 c2">This month’s kit: a sand tray, two paperbacks and quiet hands.</div></div><span class="md f14 c1" style="padding:0 14px;min-height:44px;display:flex;align-items:center;border-radius:22px;box-shadow:inset 0 0 0 1px var(--outline2);white-space:nowrap">See kits</span></button>
        <p class="bd f14 c3 center" style="padding-top:4px">No scores. No streaks. Nothing to keep up with.</p>
      </div></div>`;
    },
    shelfHTML() {
      if (Library.loadError) return emptyState("book.closed", "Stories unavailable", Library.loadError);
      const stories = Library.in(this.collection), cur = Library.story(this.selected) || stories[0];
      return `<div class="col g14"><div class="col g4"><div class="eb">From across Asia</div><h3 class="ttl f24">Find a story to linger over.</h3></div>
        <div class="shelf-tabs" role="tablist">${COLLECTIONS.map(c => `<button role="tab" data-act="coll" data-id="${c.id}" aria-selected="${c.id === this.collection}">${c.name}</button>`).join("")}</div>
        <div class="shelf" id="shelf">${stories.map(s => `<a href="#" data-act="book" data-id="${s.id}" class="${s.id === cur.id ? "cur" : ""}" aria-label="${esc(s.title)}, ${esc(s.author)}. ${s.readMinutes} minute read.">${coverImg(s, 160)}</a>`).join("")}</div>
        <div class="col g8 center" id="shelfInfo">${this.infoHTML(cur, stories)}</div></div>`;
    },
    infoHTML(cur, stories) {
      return `<div class="dots" aria-hidden="true">${stories.map(s => `<i class="${s.id === cur.id ? "on" : ""}"></i>`).join("")}</div>
        <div class="ttl f24">${esc(cur.title)}</div><div class="bd f14 c2">${esc(cur.origin)} · ${esc(cur.author)}</div>
        <div class="row g14 jc bd f14 cg"><span class="row g5">${icon("book", 16)}${cur.readMinutes} min read</span><span class="row g5">${icon("headphones", 16)}${cur.listenMinutes} min listen</span></div>
        <button class="btn primary full" style="margin-top:4px" data-act="book" data-id="${cur.id}">Open${icon("arrow.right")}</button>`;
    },
    mounted(el) {
      const shelf = el.querySelector("#shelf"); if (!shelf) return;
      const stories = Library.in(this.collection);
      const centerOn = (id, smooth) => { const a = shelf.querySelector(`[data-id="${id}"]`); if (a) shelf.scrollTo({ left: a.offsetLeft - (shelf.clientWidth - a.offsetWidth) / 2, behavior: smooth ? "smooth" : "auto" }); };
      if (this.selected) centerOn(this.selected, false);
      let t = 0;
      shelf.addEventListener("scroll", () => {
        cancelAnimationFrame(t);
        t = requestAnimationFrame(() => {
          const mid = shelf.scrollLeft + shelf.clientWidth / 2;
          let best = null, bd = 1e9;
          for (const a of shelf.children) { const d = Math.abs(a.offsetLeft + a.offsetWidth / 2 - mid); if (d < bd) { bd = d; best = a; } }
          if (best && best.dataset.id !== (this.selected || stories[0].id)) {
            this.selected = best.dataset.id;
            for (const a of shelf.children) a.classList.toggle("cur", a === best);
            el.querySelector("#shelfInfo").innerHTML = this.infoHTML(Library.story(this.selected), stories);
            Haptics.selection();
          }
        });
      }, { passive: true });
    },
    actions: {
      sound() { const s = Store.state.settings, on = s.gentleSounds || s.ambience; Store.update(x => { x.settings.gentleSounds = !on; x.settings.ambience = !on; }); },
      openItem(b) { openItem(activityItem(b.dataset.id)); },
      listen(b) { Router.open({ type: "listen", id: b.dataset.id }); },
      fav(b) { Store.toggleFavorite(b.dataset.id); Haptics.selection(); },
      kits() { Nav.selectTab("kits"); },
      coll(b) { sc.collection = b.dataset.id; sc.selected = null; Haptics.selection(); renderScreen(sc); },
      book(b) { Nav.push(BookDetailScreen(b.dataset.id)); },
      npOpen(b, e) { if (e.target.closest("[data-act=npToggle]")) return; Router.open({ type: "listen", id: b.dataset.id }); },
      npToggle(b) { const s = Library.story(b.dataset.id); if (!Narration.story || Narration.story.id !== s.id) Narration.load(s); Narration.toggle(); },
    },
  };
  Narration.on(() => { const np = sc.el && sc.el.querySelector("#np"); if (np) np.innerHTML = nowPlayingHTML(); });
  return sc;
}

/* ================= Book detail (BookDetailView.swift) ================= */
function BookDetailScreen(id) {
  const story = Library.story(id);
  return {
    navTitle: "",
    trailing() { const f = Store.isFavorite(id); return `<button class="ib" data-act="fav" aria-label="${f ? "Remove from favorites" : "Add to favorites"}">${icon(f ? "heart.fill" : "heart")}</button>`; },
    render() {
      const p = Store.state.progress[id], listened = Store.state.audioPositions[id] || 0;
      const readTitle = !p ? "Read" : p.finished ? "Read again" : p.fraction > 0.02 ? "Continue" : "Read";
      return `<div class="sc"><div class="col g18" style="padding:8px 20px 30px">
        <div style="width:190px;margin:0 auto">${coverImg(story, 190)}</div>
        <div class="col g6"><div class="eb">${esc(story.collectionName)}</div><h1 class="ttl f28">${esc(story.title)}</h1><div class="bd f16 c2">${esc(story.author)} · ${esc(story.origin)}</div></div>
        <div class="row g8">${tag(`${story.readMinutes} min read`, "book")}${tag(`${story.listenMinutes} min listen`, "headphones")}</div>
        <p class="bd f16 c1" style="line-height:1.6">${esc(story.synopsis)}</p>
        ${p && p.fraction > 0.02 ? `<div class="progress" role="progressbar" aria-label="${p.finished ? "Finished" : Math.round(p.fraction * 100) + " percent read"}"><i style="width:${(p.finished ? 1 : p.fraction) * 100}%"></i></div>` : ""}
        <div class="row g10" style="padding-top:6px"><button class="btn primary grow" data-act="read">${icon("book")}${readTitle}</button><button class="btn secondary grow" data-act="listen">${icon("headphones")}${listened > 5 ? "Resume" : "Listen"}</button></div>
        <p class="bd f14 c3 lh" style="padding-top:8px">Text from Project Gutenberg (eBook #${story.gutenbergID}), from ${esc(story.source)}. Narration by a LibriVox volunteer. Both are in the public domain.</p>
      </div></div>`;
    },
    actions: {
      fav() { Store.toggleFavorite(id); Haptics.selection(); },
      read() { Router.open({ type: "reader", id }); },
      listen() { Router.open({ type: "listen", id }); },
    },
  };
}

/* ================= Kits (KitsViews.swift + Checkout.swift) ================= */
const US_STATES = new Set("AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY PR".split(" "));
function newCheckout() {
  const saved = Store.state.savedAddress;
  return { plan: "once", address: saved ? { ...saved } : { name: "", street: "", apartment: "", city: "", state: "", zip: "" },
    cardNumber: "", expiry: "", cvc: "", cardName: saved ? saved.name : "", saveAddress: true, addressErrors: {}, cardErrors: {}, paymentFailure: null, isPaying: false };
}
let Checkout = null;
const oneLine = a => [a.street, a.apartment && a.apartment.trim() ? a.apartment : null, `${a.city}, ${a.state} ${a.zip}`].filter(Boolean).join(", ");
const cardDigits = () => Checkout.cardNumber.replace(/\D/g, "");
function cardBrand() {
  const d = cardDigits();
  if (d.startsWith("4")) return "Visa";
  const two = +d.slice(0, 2), four = +d.slice(0, 4);
  if ((two >= 51 && two <= 55) || (four >= 2221 && four <= 2720)) return "Mastercard";
  if (d.startsWith("34") || d.startsWith("37")) return "American Express";
  if (d.startsWith("6011") || d.startsWith("65")) return "Discover";
  return "Card";
}
const paymentSummary = () => `${cardBrand()} ending ${cardDigits().slice(-4)}`;
function luhn(d) { let sum = 0; [...d].reverse().forEach((c, i) => { let n = +c; if (i % 2) { n *= 2; if (n > 9) n -= 9; } sum += n; }); return sum % 10 === 0; }
function validateAddress() {
  const a = Checkout.address, e = {};
  if (a.name.trim().length < 2) e.name = "Add the name for the box.";
  if (a.street.trim().length < 4 || !/\d/.test(a.street)) e.street = "Add a street address with a house or building number.";
  if (!a.city.trim()) e.city = "Add a city.";
  if (!US_STATES.has(a.state.trim().toUpperCase())) e.state = "Use a two-letter state, like PA.";
  if (!/^\d{5}(-\d{4})?$/.test(a.zip.trim())) e.zip = "Use a 5-digit ZIP code.";
  Checkout.addressErrors = e;
  if (!Object.keys(e).length) a.state = a.state.trim().toUpperCase();
  return !Object.keys(e).length;
}
function validateCard() {
  const e = {}, d = cardDigits();
  if (d.length < 13 || d.length > 19 || !luhn(d)) e.number = "That card number doesn’t look right. Check the digits.";
  const m = Checkout.expiry.match(/^(\d{2})\/(\d{2})$/);
  if (m && +m[1] >= 1 && +m[1] <= 12) {
    const yr = 2000 + +m[2], now = new Date(), ty = now.getFullYear(), tm = now.getMonth() + 1;
    if (yr < ty || (yr === ty && +m[1] < tm)) e.expiry = "This card has expired.";
    if (yr > ty + 20) e.expiry = "Check the expiry year.";
  } else e.expiry = "Use MM/YY, like 08/29.";
  const need = cardBrand() === "American Express" ? 4 : 3;
  if (Checkout.cvc.replace(/\D/g, "").length !== need) e.cvc = `Use the ${need}-digit code on your card.`;
  if (Checkout.cardName.trim().length < 2) e.cardName = "Add the name on the card.";
  Checkout.cardErrors = e;
  return !Object.keys(e).length;
}
function stage(order) { const days = (Date.now() - new Date(order.placedAt)) / 864e5; return days >= 7 ? 3 : days >= 3 ? 2 : days >= 1 ? 1 : 0; }
const STAGES = ["Ordered", "Packed", "On its way", "On your nightstand"];
function nextShipDate(o) {
  if (o.plan !== "monthly" || !o.isActive) return null;
  let next = addMonths(o.placedAt, 1); while (next < new Date()) next = addMonths(next, 1);
  if (o.skipNextBox) next = addMonths(next, 1);
  return next;
}
function stageDate(o, i) {
  if (i === 0) return abbrevDate(o.placedAt);
  if (i === 1) return "Within 2 days";
  if (i === 2) return monthDay(addDays(o.placedAt, 3));
  return "By " + monthDay(addDays(o.placedAt, 7));
}
function kitContents() {
  const row = (ic, t, d) => `<div class="row g12 top"><span class="cg" style="width:26px;display:grid;place-items:center">${icon(ic, 20)}</span><div class="col g2"><div class="md f16 c1">${t}</div><div class="bd f14 c2">${d}</div></div></div>`;
  return `<div class="col g10">${row("square.grid.3x3", "Sand tracing tray", "With a wooden stylus and three pattern cards")}${row("books.vertical", "Two short-story paperbacks", "From this month’s stories")}${row("circle.hexagongrid", "Three quiet fidget toys", "Soft, silent, made for restless hands")}</div>`;
}
function orderCardHTML(o, showActions) {
  const st = stage(o), next = nextShipDate(o);
  return `<div class="card col g12 p16">
    <div class="row between"><div class="md f16 c1">Order ${esc(o.number)}</div><div class="bd f16 c1">${dollars(o.totalCents)}</div></div>
    <div class="bd f14 c3">Placed ${abbrevDate(o.placedAt)} · ${esc(o.paymentSummary)}</div>
    <div class="col g8">${STAGES.map((l, i) => `<div class="row g10"><i style="width:10px;height:10px;border-radius:5px;background:${i <= st ? "var(--gold)" : "var(--outline)"}"></i><span class="bd f14 grow ${i <= st ? "c1" : "c3"}">${l}</span><span class="bd f14 c3">${stageDate(o, i)}</span></div>`).join("")}</div>
    ${o.plan === "monthly" ? `<div class="hair"></div>
      <div class="bd f14 c2">${o.isActive && next ? `Monthly plan · next box ships ${abbrevDate(next)}${o.skipNextBox ? " (one box skipped)" : ""}` : "Monthly plan cancelled. No more charges."}</div>
      ${showActions ? `<div class="row g10">${o.isActive ? `<button class="btn secondary grow" data-act="skip" data-id="${o.id}">${o.skipNextBox ? "Undo skip" : "Skip next box"}</button><button class="btn secondary grow" data-act="cancelPlan" data-id="${o.id}" aria-label="Cancel monthly plan">Cancel monthly</button>` : `<button class="btn secondary grow" data-act="restart" data-id="${o.id}">Restart monthly</button>`}</div>` : ""}` : ""}
  </div>`;
}
function updateOrder(id, fn) { Store.update(s => { const o = s.orders.find(x => x.id === id); if (o) fn(o); }); Haptics.selection(); }
const orderActions = {
  skip(b) { updateOrder(b.dataset.id, o => { o.skipNextBox = !o.skipNextBox; }); },
  restart(b) { updateOrder(b.dataset.id, o => { o.isActive = true; o.skipNextBox = false; }); },
  cancelPlan(b) {
    confirmDialog({ title: "Cancel your monthly kit?", message: "No more boxes and no more charges. The box already on its way still arrives.", cancel: "Keep it",
      options: [{ label: "Cancel monthly plan", danger: true, run: () => updateOrder(b.dataset.id, o => { o.isActive = false; }) }] });
  },
};
function startCheckout() { Checkout = newCheckout(); Nav.push(HowOftenScreen(), "kits"); }

function KitsHomeScreen() {
  return {
    render() {
      const month = new Date().toLocaleDateString("en-US", { month: "long" }), orders = Store.state.orders;
      return `<div class="sc pad-top"><div class="col g20 px16" style="padding-bottom:24px">
        <div style="padding-top:24px">${screenTitle("Kits", "Things you can hold. Fewer screens, more evening.")}</div>
        <button class="card r22 clip" style="text-align:left" data-act="detail"><div class="art" style="height:150px"><img src="img/art-kit.png" alt=""></div>
          <div class="col g8 p18"><div class="eb">Kit of the month · ${month}</div><div class="ttl f24">Quiet hands, slow evening</div><div class="bd f14 c2">${dollars(PRICE_CENTS)} with shipping and tax included. No food or drink.</div></div></button>
        <button class="btn primary full" data-act="get">Get this kit</button>
        <button class="card row p16" style="text-align:left" data-act="orders"><div class="col g3 grow"><div class="ttl f20">Your orders</div><div class="bd f14 c2">${orders.length ? "Track a delivery, skip or cancel" : "Nothing ordered yet"}</div></div><span class="c2">${icon("chevron.right")}</span></button>
      </div></div>`;
    },
    actions: { detail() { Nav.push(KitDetailScreen(), "kits"); }, get: startCheckout, orders() { Nav.push(OrdersScreen(), "kits"); } },
  };
}
function KitDetailScreen() {
  return {
    navTitle: "Kit of the month",
    render() {
      return `<div class="sc"><div class="col g18 px16" style="padding-top:8px;padding-bottom:24px">
        <div class="art r22" style="height:170px;border-radius:20px"><img src="img/art-kit.png" alt=""></div>
        <h1 class="ttl f28">Quiet hands, slow evening</h1>
        <p class="bd f16 c2 lh">A box for the evenings you’d rather not look at a screen. Trace the sand tray while a story plays, or read one of the paperbacks in bed.</p>
        <div class="card p16">${kitContents()}</div>
        <div class="col g6"><div class="md f16 c1">${dollars(PRICE_CENTS)} · shipping and tax included</div><div class="bd f14 c2">Same price once or monthly. No discounts to chase, no add-ons.</div></div>
      </div></div><div class="act"><button class="btn primary full" data-act="get">Get this kit</button></div>`;
    },
    actions: { get: startCheckout },
  };
}
function HowOftenScreen() {
  const sc = {
    navTitle: "How often", step: "often",
    render() {
      const opt = (plan, title, detail) => { const on = Checkout.plan === plan; return `<button class="card row g12 top p16" style="text-align:left;${on ? "box-shadow:inset 0 0 0 1.5px var(--gold)" : ""}" data-act="plan" data-v="${plan}" aria-pressed="${on}">
        <span style="color:${on ? "var(--gold)" : "var(--outline2)"}">${icon(on ? "largecircle.fill.circle" : "circle", 22)}</span>
        <div class="col g4 grow"><div class="row between g8"><div class="ttl f20">${title}</div><div class="md f16 c1">${dollars(PRICE_CENTS)}${plan === "monthly" ? " / month" : ""}</div></div><div class="bd f14 c2">${detail}</div></div></button>`; };
      return `<div class="sc"><div class="col g16 p16">${screenTitle("How often?", "Same price either way. No discounts to chase.")}
        ${opt("once", "Just this once", "One box. Nothing recurring.")}${opt("monthly", "Every month", "A new box each month. We’ll remind you 3 days before it ships. Skip or cancel anytime.")}</div></div>
        <div class="act"><button class="btn primary full" data-act="next">Continue</button></div>`;
    },
    actions: { plan(b) { Checkout.plan = b.dataset.v; Haptics.selection(); renderScreen(sc); }, next() { Nav.push(BagScreen(), "kits"); } },
  };
  return sc;
}
function BagScreen() {
  const line = (a, b, bold) => `<div class="row between"><span class="${bold ? "md" : "bd"} f16 c1">${a}</span><span class="${bold ? "md" : "bd"} f16 c1">${b}</span></div>`;
  return {
    navTitle: "Your bag",
    render() {
      return `<div class="sc"><div class="col g16 p16">
        <div class="card row g14 p14"><div class="art" style="width:90px;height:70px;border-radius:10px;flex-shrink:0"><img src="img/art-kit.png" alt=""></div><div class="col g3"><div class="ttl f20">Quiet hands, slow evening</div><div class="bd f14 c2">${Checkout.plan === "monthly" ? "Every month" : "Just this once"}</div></div></div>
        <div class="card col g8 p16">${line("Kit", dollars(PRICE_CENTS))}${line("Shipping", "Included")}${line("Tax", "Included")}<div class="hair"></div>${line("Total today", dollars(PRICE_CENTS), true)}</div>
      </div></div><div class="act"><button class="btn primary full" data-act="next">Continue to shipping</button></div>`;
    },
    actions: { next() { Nav.push(ShippingScreen(), "kits"); } },
  };
}
function field(id, label, value, error, attrs = "") {
  return `<div class="field${error ? " err" : ""}"><label class="md f14 c2" for="${id}">${esc(label)}</label><input id="${id}" value="${esc(value)}" ${attrs}${error ? ` aria-describedby="${id}-e" aria-invalid="true"` : ""}>${error ? `<div class="e" id="${id}-e">${icon("exclamationmark.circle")}${esc(error)}</div>` : ""}</div>`;
}
function ShippingScreen() {
  const sc = {
    navTitle: "Checkout", static: true, step: "shipping",
    render() {
      const a = Checkout.address, e = Checkout.addressErrors;
      return `<div class="sc"><form class="col g14 p16" onsubmit="return false">
        <div class="bd f14 c3">Step 1 of 3</div><h1 class="ttl f24">Where should it go?</h1>
        ${field("f-name", "Full name", a.name, e.name, 'autocomplete="name" data-k="name"')}
        ${field("f-street", "Street address", a.street, e.street, 'autocomplete="address-line1" data-k="street"')}
        ${field("f-apt", "Apartment, suite (optional)", a.apartment, null, 'autocomplete="address-line2" data-k="apartment"')}
        ${field("f-city", "City", a.city, e.city, 'autocomplete="address-level2" data-k="city"')}
        <div class="row g12 top"><div style="width:120px">${field("f-state", "State", a.state, e.state, 'autocomplete="address-level1" autocapitalize="characters" maxlength="2" data-k="state"')}</div><div class="grow">${field("f-zip", "ZIP code", a.zip, e.zip, 'autocomplete="postal-code" inputmode="numeric" data-k="zip"')}</div></div>
        <div class="row g12"><span class="bd f16 c1 grow">Remember this address on this phone</span>${toggle("saveAddr", Checkout.saveAddress, "Remember this address on this phone")}</div>
        <div class="bd f14 c3">Ships within the US. Arrives in 3–7 days.</div>
      </form></div><div class="act"><button class="btn primary full" data-act="next">Continue to payment</button></div>`;
    },
    mounted(el) { el.querySelectorAll("input[data-k]").forEach(i => i.addEventListener("input", () => { Checkout.address[i.dataset.k] = i.value; })); },
    actions: {
      saveAddr(b) { Checkout.saveAddress = !Checkout.saveAddress; b.setAttribute("aria-checked", Checkout.saveAddress); Haptics.selection(); },
      next() {
        if (validateAddress()) { renderScreen(sc); Nav.push(PaymentScreen(), "kits"); }
        else { Haptics.warning(); renderScreen(sc); const first = sc.el.querySelector(".err input"); if (first) first.focus(); }
      },
    },
  };
  return sc;
}
function PaymentScreen() {
  const sc = {
    navTitle: "Checkout", static: true, step: "payment",
    render() {
      const c = Checkout, e = c.cardErrors;
      return `<div class="sc"><form class="col g14 p16" onsubmit="return false">
        <div class="bd f14 c3">Step 2 of 3</div><h1 class="ttl f24">Payment</h1>
        <div class="row g10 top p12" style="border-radius:12px;background:rgba(246,206,135,.12)"><span class="cg">${icon("testtube.2", 20)}</span><span class="bd f14 c1 lh">Beta test mode: no money is taken. Use 4242 4242 4242 4242 with any future date and any 3 digits.</span></div>
        ${field("f-card", "Card number", c.cardNumber, e.number, 'autocomplete="cc-number" inputmode="numeric" data-k="cardNumber"')}
        <div class="row g12 top"><div class="grow">${field("f-exp", "Expiry (MM/YY)", c.expiry, e.expiry, 'autocomplete="cc-exp" inputmode="numeric" data-k="expiry"')}</div><div style="width:140px">${field("f-cvc", "Security code", c.cvc, e.cvc, 'autocomplete="cc-csc" inputmode="numeric" maxlength="4" data-k="cvc"')}</div></div>
        ${field("f-cname", "Name on card", c.cardName, e.cardName, 'autocomplete="cc-name" data-k="cardName"')}
      </form></div><div class="act"><button class="btn primary full" data-act="next">Review order</button></div>`;
    },
    mounted(el) {
      el.querySelectorAll("input[data-k]").forEach(i => i.addEventListener("input", () => {
        let v = i.value;
        if (i.dataset.k === "cardNumber") v = v.replace(/\D/g, "").slice(0, 19).replace(/(\d{4})(?=\d)/g, "$1 ");
        if (i.dataset.k === "expiry") { const d = v.replace(/\D/g, "").slice(0, 4); v = d.length > 2 ? d.slice(0, 2) + "/" + d.slice(2) : d; }
        if (i.dataset.k === "cvc") v = v.replace(/\D/g, "").slice(0, 4);
        if (v !== i.value) i.value = v;
        Checkout[i.dataset.k] = v;
      }));
    },
    actions: {
      next() {
        if (validateCard()) { renderScreen(sc); Nav.push(ReviewScreen(), "kits"); }
        else { Haptics.warning(); renderScreen(sc); const first = sc.el.querySelector(".err input"); if (first) first.focus(); }
      },
    },
  };
  return sc;
}
function ReviewScreen() {
  const fmt = d => d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  const sc = {
    navTitle: "Checkout",
    render() {
      const c = Checkout, row = (t, v, step) => `<div class="card r14 row top p14"><div class="col g3 grow"><div class="md f14 c2">${t}</div><div class="bd f16 c1">${esc(v)}</div></div>${step ? `<button class="md f14 cw" style="min-height:32px" data-act="change" data-step="${step}" aria-label="Change ${t.toLowerCase()}">Change</button>` : ""}</div>`;
      return `<div class="sc"><div class="col g14 p16">
        <div class="bd f14 c3">Step 3 of 3</div><h1 class="ttl f24">Review</h1>
        ${row("Kit", c.plan === "monthly" ? "Quiet hands, slow evening · every month" : "Quiet hands, slow evening · once", "often")}
        ${row("Ship to", `${c.address.name}, ${oneLine(c.address)}`, "shipping")}
        ${row("Arrives", `${fmt(addDays(new Date(), 3))} – ${fmt(addDays(new Date(), 7))}`)}
        ${row("Pay with", paymentSummary(), "payment")}
        <p class="bd f14 c2">${c.plan === "monthly" ? `${dollars(PRICE_CENTS)} today, then ${dollars(PRICE_CENTS)} each month. Cancel anytime in Profile.` : "One-time purchase. Nothing recurring."}</p>
        ${c.paymentFailure ? `<div class="row g8 top p12 bd f14 cw" style="border-radius:12px;background:rgba(226,142,120,.12)">${icon("exclamationmark.triangle", 18)}${esc(c.paymentFailure)}</div>` : ""}
      </div></div><div class="act"><button class="btn primary full" data-act="pay"${c.isPaying ? " disabled" : ""}>${c.isPaying ? "Confirming…" : `Place order · ${dollars(PRICE_CENTS)}`}</button><div class="bd f14 c3 center">Beta prototype: test mode, no real payment is taken.</div></div>`;
    },
    actions: {
      change(b) {
        const stack = UI.stacks.kits, target = b.dataset.step;
        if (!stack.some(s => s.step === target)) return;
        // Like path = path.prefix(through: step): go back to that step, keeping what was entered.
        while (stack[stack.length - 2].step !== target) { const s = stack.splice(stack.length - 2, 1)[0]; s.el.remove(); }
        Nav.pop("kits");
      },
      async pay() {
        if (Checkout.isPaying) return;
        Checkout.paymentFailure = null; Checkout.isPaying = true; renderScreen(sc);
        await wait(1400);
        Checkout.isPaying = false;
        const d = cardDigits();
        if (d === "4000000000000002") Checkout.paymentFailure = "Your card was declined. Nothing was charged. Try another card.";
        if (d === "4000000000009995") Checkout.paymentFailure = "The card doesn’t have enough funds. Nothing was charged.";
        if (Checkout.paymentFailure) { Haptics.warning(); renderScreen(sc); return; }
        const order = { id: uid(), number: "KM-" + (20000 + Math.floor(Math.random() * 80000)), placedAt: new Date().toISOString(), plan: Checkout.plan, isActive: Checkout.plan === "monthly",
          skipNextBox: false, address: { ...Checkout.address }, paymentSummary: paymentSummary(), totalCents: PRICE_CENTS };
        Store.update(s => { s.orders.unshift(order); if (Checkout.saveAddress) s.savedAddress = { ...Checkout.address }; });
        Haptics.success(); Sound.play("chime", 0.7);
        Nav.setPath([ConfirmedScreen(order.id)], "kits");
      },
    },
  };
  return sc;
}
function ConfirmedScreen(id) {
  return {
    navTitle: "Confirmed", noBack: true,
    render() {
      const o = Store.state.orders.find(x => x.id === id);
      return `<div class="sc"><div class="col g16 p16 center" style="align-items:center">
        <span class="cg" style="padding-top:30px">${icon("checkmark.circle", 48)}</span>
        <h1 class="ttl f28">It’s on its way soon.</h1>
        ${o ? `<p class="bd f16 c2 lh">${o.plan === "monthly" ? `Order ${o.number}. ${dollars(o.totalCents)} paid today (test mode). We’ll remind you 3 days before the next box.` : `Order ${o.number}. ${dollars(o.totalCents)} paid (test mode). Nothing else will be charged.`}</p><div class="w100" style="text-align:left">${orderCardHTML(o, false)}</div>` : ""}
        <button class="btn primary full" data-act="kits">Back to kits</button><button class="btn ghost" data-act="orders">View orders</button>
      </div></div>`;
    },
    actions: { kits() { Nav.setPath([], "kits"); }, orders() { Nav.setPath([OrdersScreen()], "kits"); } },
  };
}
function OrdersScreen() {
  return {
    navTitle: "Your orders",
    render() {
      const orders = Store.state.orders;
      return `<div class="sc"><div class="col g14 p16">${orders.length ? orders.map(o => orderCardHTML(o, true)).join("") + `<p class="bd f14 c3">Beta: orders are saved on this phone. Payments ran in test mode.</p>`
        : emptyState("shippingbox", "No orders yet", "When you get a kit, you can track it, skip a month or cancel here.")}</div></div>`;
    },
    actions: orderActions,
  };
}

/* ================= Profile (ProfileView.swift) ================= */
function ProfileScreen() {
  const sc = {
    segment: "favorites",
    render() {
      const s = Store.state, initial = s.name.trim()[0];
      return `<div class="sc pad-top"><div class="col g18 px16" style="padding-bottom:24px">
        <div class="row top between" style="padding-top:16px"><div style="width:100px;height:100px;border-radius:50px;background:var(--text);display:grid;place-items:center;color:${initial ? "var(--card)" : "#8A7F6C"}" aria-hidden="true">${initial ? `<span class="ttl xb f40" style="color:var(--card)">${esc(initial.toUpperCase())}</span>` : icon("person", 44)}</div>
          <button class="ib" data-act="settings" aria-label="Settings">${icon("gearshape", 24)}</button></div>
        <h1 class="ttl xb f32">${s.name ? `Welcome ${esc(s.name)}` : "Welcome"}</h1>
        ${pill("seg", [["favorites", "Favorited Activities"], ["purchases", "Purchase History"]], this.segment, "Profile sections", true)}
        ${this.segment === "favorites" ? this.favorites() : this.purchases()}
      </div></div>`;
    },
    favorites() {
      const items = Store.state.favorites.map(activityItem).filter(Boolean);
      if (!items.length) return emptyState("heart", "No favorites yet", "Tap the heart on any activity or story to keep it here.", "Browse activities", "browse");
      return `<div class="col g10"><p class="bd f14 c2 lh">Tap the star to make one your go-to. It sits at the top of Tonight, and your widget opens it.</p>${items.map(item => {
        const go = Store.state.goTo === item.id;
        return `<div class="card p16" style="position:relative;cursor:pointer;${go ? "box-shadow:inset 0 0 0 1.5px rgba(246,206,135,.7)" : ""}" data-act="openFav" data-id="${item.id}">
          <div class="row g16 top"><div class="art" style="width:80px;height:109px;border-radius:4px;flex-shrink:0"><img src="${item.art}" alt=""></div>
          <div class="col g10 grow" style="padding-right:40px"><div class="row g4" style="flex-wrap:wrap">${item.tags.map(t => tag(...t)).join("")}</div><div class="ttl f20">${esc(item.title)}</div>
          ${go ? `<div class="row g5 md f14 cg">${icon("star.fill", 15)}Your go-to</div>` : `<div class="bd f14 c2 one">${esc(item.subtitle)}</div>`}</div></div>
          <div class="col" style="position:absolute;top:6px;right:6px"><button class="ib" data-act="unfav" data-id="${item.id}" aria-label="Remove ${esc(item.title)} from favorites">${icon("heart.fill")}</button>
          <button class="ib" style="color:${go ? "var(--gold)" : "var(--text2)"}" data-act="goto" data-id="${item.id}" aria-label="${go ? `${esc(item.title)} is your go-to` : `Make ${esc(item.title)} your go-to`}">${icon(go ? "star.fill" : "star")}</button></div></div>`;
      }).join("")}</div>`;
    },
    purchases() {
      const orders = Store.state.orders;
      if (!orders.length) return emptyState("shippingbox", "No purchases yet", "Kits you order show up here. You can turn a monthly plan off anytime.", "See this month’s kit", "seeKit");
      return `<div class="col g10">${orders.map(o => `<div class="card row g16 p16" style="position:relative">
          <div class="art" style="width:80px;height:109px;flex-shrink:0"><img src="img/art-kit.png" alt=""></div>
          <div class="col g3 grow"><div class="ttl f20" style="padding-right:30px">${o.plan === "monthly" ? "Komorebi Monthly Kit" : "Komorebi Kit"}</div><div class="bd f16 c1">Purchased on ${new Date(o.placedAt).toLocaleDateString("en-US", { month: "numeric", day: "numeric" })}</div>
          ${o.plan === "monthly" ? `<div class="row g8" style="margin-top:4px"><span class="bd f16 c1 grow">Monthly Subscription</span>${toggle("sub-" + o.id, o.isActive, "Monthly Subscription").replace('data-act="sub-' + o.id + '"', `data-act="sub" data-id="${o.id}"`)}</div>` : `<div class="bd f16 c2">One-time box</div>`}</div>
          <button class="ib" style="position:absolute;top:4px;right:4px;width:44px" data-act="manage" aria-label="Manage order ${esc(o.number)}">${icon("pencil", 17)}</button></div>`).join("")}
        <p class="bd f14 c3 center">Beta: purchases are saved on this phone. Payments ran in test mode.</p></div>`;
    },
    actions: {
      settings() { Nav.push(SettingsScreen(), "profile"); },
      seg(b) { sc.segment = b.dataset.v; Haptics.selection(); Sound.play("tap", 0.6); renderScreen(sc); },
      browse() { Nav.selectTab("tonight"); },
      seeKit() { Nav.selectTab("kits"); },
      openFav(b, e) { if (e.target.closest("button")) return; openItem(activityItem(b.dataset.id)); },
      unfav(b) { Store.toggleFavorite(b.dataset.id); Haptics.selection(); },
      goto(b) { const item = activityItem(b.dataset.id); Store.update(s => { s.goTo = item.id; }); Haptics.success(); Sound.play("bell", 0.4); },
      sub(b) {
        const o = Store.state.orders.find(x => x.id === b.dataset.id);
        if (o.isActive) confirmDialog({ title: "Cancel your monthly kit?", message: "No more boxes and no more charges.", cancel: "Keep it", options: [{ label: "Cancel monthly plan", danger: true, run: () => updateOrder(o.id, x => { x.isActive = false; }) }] });
        else updateOrder(o.id, x => { x.isActive = true; x.skipNextBox = false; });
      },
      manage() { Nav.selectTab("kits"); Nav.setPath([OrdersScreen()], "kits"); },
    },
  };
  return sc;
}

/* ================= Settings (SettingsView.swift) ================= */
function SettingsScreen() {
  const DAYS = [[1, "S", "Sunday"], [2, "M", "Monday"], [3, "T", "Tuesday"], [4, "W", "Wednesday"], [5, "T", "Thursday"], [6, "F", "Friday"], [7, "S", "Saturday"]];
  const group = inner => `<div class="card r14 col">${inner}</div>`;
  const srow = (title, detail, trailing, act) => `<${act ? `button data-act="${act}"` : "div"} class="srow"><div class="tx"><span class="bd f16 c1">${esc(title)}</span>${detail ? `<span class="bd f14 c2">${esc(detail)}</span>` : ""}</div>${trailing}</${act ? "button" : "div"}>`;
  const toMin = v => { const [h, m] = v.split(":").map(Number); return h * 60 + m; };
  const toTime = m => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
  const sc = {
    navTitle: "Settings", large: true,
    render() {
      const s = Store.state, ev = s.evening, st = s.settings, perm = Prompts.permission;
      const favs = s.favorites.map(activityItem).filter(Boolean), goTo = s.goTo && activityItem(s.goTo);
      const pick = (key, title, detail) => srow(title, detail, s.widgetActivity === key ? `<span class="cg">${icon("checkmark")}</span>` : "", "widget" + (key ? ":" + key : ""));
      return `<div class="sc"><div class="col g14 px16" style="padding-bottom:30px">
        <h2 class="ttl f20">Notification Preferences</h2>
        <p class="bd f14 c2 lh">Choose your wind-down time. During it, the Komorebi widget suggests your go-to activity, and you can get one quiet notification. Never streaks.</p>
        ${perm === "denied" && ev.isOn && ev.style === "notification" ? `<div class="row g10 top p12" style="border-radius:12px;background:rgba(226,142,120,.12)"><span class="cw">${icon("bell.slash", 20)}</span><span class="bd f14 c1 lh">Notifications are off for Komorebi in this browser. The widget still follows your schedule.</span></div>` : ""}
        <div class="col g12">
          ${group(srow("Scheduled", null, toggle("evOn", ev.isOn, "Scheduled")))}
          <div class="col g12" style="${ev.isOn ? "" : "opacity:.45;pointer-events:none"}">
            ${group(`<button class="srow" data-act="days" data-v="every" style="min-height:50px"><span class="bd f16 c1 grow">Every Day</span>${ev.days === "every" ? icon("checkmark") : ""}</button><div class="divider"></div>
              <button class="srow" data-act="days" data-v="custom" style="min-height:50px"><span class="bd f16 c1 grow">Customize Days</span>${ev.days === "custom" ? icon("checkmark") : ""}</button>
              ${ev.days === "custom" ? `<div class="row g4 p12">${DAYS.map(([n, l, full]) => { const on = ev.customDays.includes(n); return `<button class="md f14" style="flex:1;height:44px;max-width:44px;margin:0 auto;border-radius:22px;${on ? "background:var(--gold);color:var(--bg)" : "box-shadow:inset 0 0 0 1px var(--outline);color:var(--text2)"}" data-act="day" data-v="${n}" aria-label="${full}" aria-pressed="${on}">${l}</button>`; }).join("")}</div>` : ""}`)}
            ${group(`<label class="srow" style="min-height:52px"><span class="bd f16 c1 grow">From</span><input type="time" id="evFrom" value="${toTime(ev.startMinutes)}"></label><div class="divider"></div><label class="srow" style="min-height:52px"><span class="bd f16 c1 grow">Until</span><input type="time" id="evUntil" value="${toTime(ev.endMinutes)}"></label>`)}
            ${group(srow("Quiet notification", "One notification with no sound when your wind-down time starts", toggle("evNote", ev.style === "notification", "Quiet notification")) + (ev.style === "notification" ? `<div class="divider"></div>${srow("Send a preview", "Arrives in 5 seconds", `<span class="cg">${icon("paperplane")}</span>`, "preview")}` : ""))}
          </div>
        </div>

        <h2 class="ttl f20" style="padding-top:10px">Widget</h2>
        <p class="bd f14 c2 lh">Tap the widget on your Home Screen or Lock Screen to go straight to this activity.</p>
        ${group(pick(null, "My go-to", goTo ? goTo.title : "Choose one in Profile → Favorites") + favs.map(f => `<div class="divider"></div>${pick(f.id, f.title, f.shortLine)}`).join(""))}
        ${favs.length ? "" : `<p class="bd f14 c3">Add favorites with the heart on any activity or story to choose them here.</p>`}

        <h2 class="ttl f20" style="padding-top:10px">Accessibility</h2>
        <p class="bd f14 c2">Applies to every activity: stories, the sand garden and the lantern.</p>
        <div class="seclabel">Seeing</div>
        ${group(`<div class="col g10 p16"><span class="bd f16 c1">Text size</span>${pill("textSize", [["standard", "Standard"], ["large", "Large"], ["larger", "Larger"]], s.textSize, "Text size")}</div><div class="divider"></div>
          <div class="col g10 p16"><span class="bd f16 c1">Activity light</span><span class="bd f14 c2">Dark sand for night, or lighter sand</span>${pill("light", [["night", "Night"], ["bright", "Bright"], ["matchPhone", "Match phone"]], st.gardenLight, "Activity light")}</div><div class="divider"></div>
          <div class="col g8 p16"><span class="bd f16 c1">Warm screen</span><span class="bd f14 c2">An amber tint everywhere outside the reader, which has its own</span>${slider("warm", st.warmScreen, "Warm screen")}</div><div class="divider"></div>
          <div class="col g10 p16"><span class="bd f16 c1">Reduce motion</span><span class="bd f14 c2">Soft fades instead of sliding, zooming or spinning</span>${pill("motion", [["followPhone", "Match phone"], ["on", "On"], ["off", "Off"]], st.reduceMotion, "Reduce motion")}</div>`)}
        <div class="seclabel" style="padding-top:6px">Touch</div>
        ${group(`<div class="col g10 p16"><span class="bd f16 c1">Steady touch</span><span class="bd f14 c2 lh">Smooths shaky or tremoring hands wherever you draw, trace or rake. Steadiest is on by default, so nobody has to ask for it.</span>${pill("steady", [["off", "Off"], ["gentle", "Gentle"], ["strong", "Strong"], ["steadiest", "Steadiest"]], st.steady, "Steady touch")}</div><div class="divider"></div>
          ${srow("One-tap raking", "Buttons in the sand garden that rake lines and rings for you. Helpful with VoiceOver or Switch Control.", toggle("oneTap", st.oneTapRaking, "One-tap raking"))}<div class="divider"></div>
          ${srow("Tap instead of hold", "Any press-and-hold, like releasing a lantern, becomes a single tap", toggle("tapHold", st.tapInsteadOfHold, "Tap instead of hold"))}`)}
        <div class="seclabel" style="padding-top:6px">Hearing &amp; feel</div>
        ${group(`${srow("Gentle sounds", "Soft taps, page turns, chimes", toggle("gentle", st.gentleSounds, "Gentle sounds"))}<div class="divider"></div>
          ${srow("Ambience", "Water, wind and sand in activities", toggle("amb", st.ambience, "Ambience"))}<div class="divider"></div>
          <div class="srow"><span class="bd f16 c1 grow">Volume</span><div style="width:150px">${slider("vol", st.volume, "Volume")}</div></div><div class="divider"></div>
          ${srow("Haptics", "Light taps on supported phones", toggle("hap", st.haptics, "Haptics"))}`)}

        <h2 class="ttl f20" style="padding-top:10px">Lines you kept</h2>
        ${group(s.keptLines.length ? s.keptLines.map((l, i) => { const st2 = Library.story(l.storyID); return `${i ? '<div class="divider"></div>' : ""}<div class="row top p16 g8"><div class="col g4 grow"><span style="font:400 calc(16px*var(--t))/1.5 var(--serif)" class="c1">“${esc(l.text)}”</span>${st2 ? `<span class="bd f14 c3">${esc(st2.title)} · ${esc(st2.author)}</span>` : ""}</div><button class="ib c3" data-act="letgo" data-id="${l.id}" aria-label="Let go of this line">${icon("xmark", 18)}</button></div>`; }).join("")
          : srow("Nothing kept yet", "When you finish a story, you can keep a line you liked.", ""))}

        <h2 class="ttl f20" style="padding-top:10px">More</h2>
        ${group(`${srow("Your orders", "Track, skip or cancel", `<span class="c2">${icon("chevron.right")}</span>`, "orders")}<div class="divider"></div>
          ${srow("About & credits", "Stories, narration, privacy", `<span class="c2">${icon("chevron.right")}</span>`, "about")}<div class="divider"></div>
          ${srow("Erase everything", "Favorites, progress, orders and settings on this phone", `<span class="cw">${icon("trash")}</span>`, "erase")}`)}
        <p class="bd f14 c3 center" style="padding-top:8px">Lantern thoughts are never saved. No streaks, no history.</p>
      </div></div>`;
    },
    mounted(el) {
      bindRange(el, "warm", v => Store.update(s => { s.settings.warmScreen = v; }, true));
      bindRange(el, "vol", v => Store.update(s => { s.settings.volume = v; }, true), () => Sound.play("tap"));
      const t1 = el.querySelector("#evFrom"), t2 = el.querySelector("#evUntil");
      t1 && t1.addEventListener("change", () => t1.value && Store.update(s => { s.evening.startMinutes = toMin(t1.value); }, true));
      t2 && t2.addEventListener("change", () => t2.value && Store.update(s => { s.evening.endMinutes = toMin(t2.value); }, true));
    },
    actions: {
      evOn() { const on = !Store.state.evening.isOn; Store.update(s => { s.evening.isOn = on; }); if (on && Store.state.evening.style === "notification" && Prompts.permission === "notDetermined") Prompts.request(); },
      days(b) { Store.update(s => { s.evening.days = b.dataset.v; }); Haptics.selection(); },
      day(b) { const n = +b.dataset.v; Store.update(s => { const d = s.evening.customDays; const i = d.indexOf(n); i >= 0 ? d.splice(i, 1) : d.push(n); }); Haptics.selection(); },
      evNote() { const on = Store.state.evening.style !== "notification"; Store.update(s => { s.evening.style = on ? "notification" : "widget"; }); if (on && Prompts.permission === "notDetermined") Prompts.request(); },
      preview() { if (Prompts.permission === "allowed") Prompts.sendPreview(); else Prompts.request(ok => ok ? Prompts.sendPreview() : toast("Notifications are off for Komorebi in this browser.")); },
      textSize(b) { Store.update(s => { s.textSize = b.dataset.v; }); Haptics.selection(); Sound.play("tap", 0.6); },
      light(b) { Store.update(s => { s.settings.gardenLight = b.dataset.v; }); Sound.play("tap", 0.6); },
      motion(b) { Store.update(s => { s.settings.reduceMotion = b.dataset.v; }); Sound.play("tap", 0.6); },
      steady(b) { Store.update(s => { s.settings.steady = b.dataset.v; }); Sound.play("tap", 0.6); },
      oneTap() { Store.update(s => { s.settings.oneTapRaking = !s.settings.oneTapRaking; }); },
      tapHold() { Store.update(s => { s.settings.tapInsteadOfHold = !s.settings.tapInsteadOfHold; }); },
      gentle() { Store.update(s => { s.settings.gentleSounds = !s.settings.gentleSounds; }); },
      amb() { Store.update(s => { s.settings.ambience = !s.settings.ambience; }); },
      hap() { Store.update(s => { s.settings.haptics = !s.settings.haptics; }); },
      letgo(b) { Store.update(s => { s.keptLines = s.keptLines.filter(l => l.id !== b.dataset.id); }); },
      orders() { Nav.push(OrdersScreen(), "profile"); },
      about() { Nav.push(AboutScreen(), "profile"); },
      erase() {
        confirmDialog({ title: "Erase everything Komorebi saved?", message: "This can’t be undone. Your garden, favorites, reading places, kept lines, orders and settings will be removed from this phone.", cancel: "Keep my things",
          options: [{ label: "Erase everything", danger: true, run: () => { Narration.stop(); Store.erase(); location.reload(); } }] });
      },
    },
  };
  const origClick = sc.actions;
  sc.actions = new Proxy(origClick, { get(t, name) { if (typeof name === "string" && name.startsWith("widget")) { const key = name.split(":")[1] || null; return () => { Store.update(s => { s.widgetActivity = key; }); Haptics.selection(); }; } return t[name]; } });
  return sc;
}
function AboutScreen() {
  const g = (t, x) => `<div class="card r14 col g6 p16"><div class="ttl f20">${t}</div><div class="bd f14 c2 lh">${x}</div></div>`;
  return {
    navTitle: "About",
    render() {
      return `<div class="sc"><div class="col g16 p16"><h1 class="ttl f28">Komorebi</h1><div class="bd f14 c2">Version 0.9 beta (web) · AIxD Project 3, Carnegie Mellon University</div>
        ${g("Stories", "Nine public-domain works from Project Gutenberg: Lafcadio Hearn’s Kwaidan (1904), Yei Theodora Ozaki’s Japanese Fairy Tales (1908), and Rabindranath Tagore’s Gitanjali (1912), The Gardener (1913) and The Hungry Stones and Other Stories (1916).")}
        ${g("Narration", "Read by LibriVox volunteers. LibriVox recordings are in the public domain.")}
        ${g("Your privacy", "Everything Komorebi remembers stays on this device: favorites, reading places, kept lines, your garden, orders and settings. Lantern thoughts are never stored. The microphone is only used during Lantern release to notice one breath, and nothing is recorded.")}
        ${g("Sounds", "Interface sounds and ambient loops were made for Komorebi.")}</div></div>`;
    },
  };
}

/* ================= Onboarding (OnboardingView.swift) ================= */
function OnboardingScreen(done) {
  const o = { step: 0, name: "", textSize: "standard", wantsPrompt: true, time: "20:00" };
  const sc = {
    static: true,
    render() {
      const st = o.step;
      const body = st === 0 ? `<div class="col g20" style="align-items:center;justify-content:center;flex:1;text-align:center">
          <div class="art" style="width:200px;height:270px;border-radius:28px"><img src="img/art-garden-tall.png" alt=""></div>
          <div class="col g10"><h1 class="ttl xb f40">komorebi</h1><p class="bd f16 c2 lh">Sunlight through leaves, at the end of the day. A few slow things to do before bed — and nothing to keep score of.</p></div></div>`
        : st === 1 ? `<div class="col g18" style="justify-content:center;flex:1;padding-bottom:20%"><h1 class="ttl f28">What should we call you?</h1><p class="bd f16 c2">Only used to greet you. It stays on this phone.</p>
          <input id="obName" class="card r14 bd f18" style="min-height:54px;padding:0 16px;outline:none;color:var(--text)" placeholder="Your first name" autocomplete="given-name" maxlength="30" value="${esc(o.name)}" aria-label="Your first name"></div>`
        : st === 2 ? `<div class="col g18" style="justify-content:center;flex:1;padding-bottom:12%"><h1 class="ttl f28">How big should text be?</h1><p class="bd f16 c2">You can change this anytime in Settings.</p>
          <div class="col g10">${[["standard", "Standard"], ["large", "Large"], ["larger", "Larger"]].map(([v, l]) => `<button class="card r14 row between px16" style="min-height:56px" data-act="size" data-v="${v}" aria-pressed="${o.textSize === v}"><span class="md f16 c1">${l}</span><span style="color:${o.textSize === v ? "var(--gold)" : "var(--outline2)"}">${icon(o.textSize === v ? "checkmark.circle.fill" : "circle", 22)}</span></button>`).join("")}</div>
          <p class="c2" style="font:400 calc(18px*var(--t))/1.5 var(--serif);padding-top:6px">“Only let me make my life simple and straight, like a flute of reed.”</p></div>`
        : `<div class="col g18" style="justify-content:center;flex:1;padding-bottom:12%"><h1 class="ttl f28">When do your evenings wind down?</h1><p class="bd f16 c2 lh">Komorebi can send one quiet suggestion around then. Never streaks, never reminders to come back.</p>
          <div class="card r14 col"><div class="srow"><span class="bd f16 c1 grow">Send me a gentle evening prompt</span>${toggle("want", o.wantsPrompt, "Send me a gentle evening prompt")}</div><div class="divider"></div>
          <label class="srow" style="${o.wantsPrompt ? "" : "opacity:.4"}"><span class="bd f16 c1 grow">Around</span><input type="time" id="obTime" value="${o.time}"${o.wantsPrompt ? "" : " disabled"}></label></div></div>`;
      return `<div class="col" style="height:100%;padding-top:var(--st);padding-bottom:calc(var(--sb) + 16px);background:var(--bg)">
        <div class="row px16" style="height:52px">${st > 0 ? `<button class="ib" data-act="back" aria-label="Back">${icon("chevron.left")}</button>` : ""}<span class="grow"></span>${st > 0 && st < 4 ? `<span class="bd f14 c3">${st} of 3</span><span class="grow"></span>` : ""}<button class="btn ghost" data-act="skip">Skip for now</button></div>
        <div class="col" style="flex:1;padding:0 20px;min-height:0">${body}</div>
        <div style="padding:0 20px"><button class="btn primary full" data-act="next">${st === 0 ? "Begin" : st === 3 ? "Start my evenings" : "Continue"}</button></div></div>`;
    },
    mounted(el) {
      const n = el.querySelector("#obName"); if (n) { n.addEventListener("input", () => { o.name = n.value; }); n.addEventListener("keydown", e => { if (e.key === "Enter") sc.actions.next(); }); setTimeout(() => n.focus(), 300); }
      const t = el.querySelector("#obTime"); if (t) t.addEventListener("change", () => { o.time = t.value || o.time; });
      el.style.setProperty("--t", { standard: 1, large: 1.12, larger: 1.25 }[o.textSize]);
    },
    actions: {
      back() { o.step--; renderScreen(sc); },
      next() { Haptics.tap(); if (o.step < 3) { o.step++; renderScreen(sc); } else finish(false); },
      skip() { finish(true); },
      size(b) { o.textSize = b.dataset.v; Haptics.selection(); renderScreen(sc); },
      want(b) { o.wantsPrompt = !o.wantsPrompt; renderScreen(sc); },
    },
  };
  function finish(skipped) {
    Store.update(s => {
      s.name = o.name.trim(); s.textSize = o.textSize;
      if (!skipped) { const [h, m] = o.time.split(":").map(Number); s.evening.startMinutes = h * 60 + m; s.evening.endMinutes = (s.evening.startMinutes + 120) % 1440; s.evening.isOn = o.wantsPrompt; s.evening.style = "notification"; }
      s.onboarded = true;
    });
    Sound.play("bell", 0.6);
    if (!skipped && o.wantsPrompt && Prompts.permission === "notDetermined") Prompts.request();
    done();
  }
  return sc;
}
