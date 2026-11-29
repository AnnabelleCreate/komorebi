/* Komorebi web — Sand garden (karesansui). The engine is the team's V2 web prototype, which the Swift
   GardenEngine/GardenController were ported from: same palettes, rocks, tines, rings, trace paths, sweep and
   One Euro "Steady touch" presets. Logical units are 402 pt wide; the height follows the screen. */
const SG_PAL = {
  night:{sand:'#3A3E5A', sandLo:'#30344E', ridge:'#595A6E', groove:'#23273B',
         rock:'#6E768F', rockShade:'#4A5068', cast:'rgba(20,23,38,.45)', contour:'rgba(251,237,214,.2)', rim:'rgba(232,243,254,.45)',
         shadow:'rgba(8,9,18,.5)', leaf:'#F6CE87', leafLine:'#C9A262', guide:'rgba(251,237,214,.55)', light:'246,206,135', lightDot:'#F6CE87', edge:'rgba(251,237,214,.55)',
         head:'rgba(251,237,214,.5)', grain:[251,237,214], grainA:.045, ui:'night'},
  bright:{sand:'#C1B8B1', sandLo:'#B2AAA7', ridge:'#E2D6C6', groove:'#979296',
          rock:'#9AA3B7', rockShade:'#7A8399', cast:'rgba(28,33,57,.22)', contour:'rgba(251,237,214,.4)', rim:'rgba(251,237,214,.7)',
          shadow:'rgba(28,33,57,.28)', leaf:'#F6CE87', leafLine:'#B98E4C', guide:'rgba(28,33,57,.85)', light:'226,142,120', lightDot:'#1C2139', edge:'rgba(28,33,57,.7)',
          head:'rgba(28,33,57,.45)', grain:[28,33,57], grainA:.06, ui:'bright'},
};
const SG_ROCKS = [{x:104,y:246,r:48,sx:1.18,sy:.94,seed:3},{x:312,y:626,r:30,sx:1.1,sy:.95,seed:8},{x:266,y:690,r:17,sx:1.15,sy:.92,seed:13}];
const SG_LEAF = {x:322,y:178,r:15,a:-.55};
function sgRng(seed){return function(){seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
function sgResample(pts,step=4){
  const out=[pts[0]];let carry=0;
  for(let i=1;i<pts.length;i++){let [x0,y0]=pts[i-1];const [x1,y1]=pts[i];let d=Math.hypot(x1-x0,y1-y0);
    while(carry+d>=step){const t=(step-carry)/d;x0+= (x1-x0)*t;y0+=(y1-y0)*t;out.push([x0,y0]);d=Math.hypot(x1-x0,y1-y0);carry=0;}
    carry+=d;}
  return out;
}
const sgQd=(a,c,b,n=40)=>Array.from({length:n+1},(_,i)=>{const t=i/n,u=1-t;return [u*u*a[0]+2*u*t*c[0]+t*t*b[0],u*u*a[1]+2*u*t*c[1]+t*t*b[1]];});
const SG_SHAPES={
  ginkgo:{name:'Ginkgo leaf',make(){const ax=201,ay=572,R=168,pts=[];const P=(deg)=>{const a=deg*Math.PI/180,r=R-16*Math.exp(-Math.pow((deg-90)/9,2));return [ax+Math.cos(a)*r,ay-Math.sin(a)*r];};
    pts.push(...sgQd([ax,700],[ax-6,640],[ax,ay],24));pts.push(...sgQd([ax,ay],[126,580],P(158)));
    for(let d=158;d>=22;d-=1)pts.push(P(d));pts.push(...sgQd(P(22),[276,580],[ax,ay]));return pts;}},
  river:{name:'Winding river',make(){const p=[];for(let i=0;i<=260;i++){const t=i/260;p.push([201+125*Math.sin(Math.PI*2*t+.2),140+t*650]);}return p;}},
  spiral:{name:'Spiral',make(){const p=[];const turns=3,n=600;for(let i=0;i<=n;i++){const t=i/n,a=-Math.PI/2+t*turns*Math.PI*2,r=156-138*t;p.push([201+Math.cos(a)*r,452+Math.sin(a)*r]);}return p;}},
};
const SG_KEYS=Object.keys(SG_SHAPES);
const sgShuffled=()=>{const a=[...SG_KEYS];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};

class Garden{
  constructor(canvas,{w=402,h=874,rocks=SG_ROCKS,leaf=SG_LEAF,pal='night',scale=2,tines=5,space=9,ringGap=30}={}){
    Object.assign(this,{c:canvas,w,h,rocks,leaf,scale,tines,space,ringGap});
    canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);this.ctx=canvas.getContext('2d');
    this.base=document.createElement('canvas');this.base.width=canvas.width;this.base.height=canvas.height;
    const mk=()=>{const c=document.createElement('canvas');c.width=canvas.width;c.height=canvas.height;const x=c.getContext('2d');x.setTransform(scale,0,0,scale,0,0);x.lineCap='round';x.lineJoin='round';return [c,x];};
    [this.gR,this.rc]=mk();[this.gG,this.gc]=mk();
    this.rockShapes=rocks.map(r=>this.makeRock(r));
    this.setPal(pal);
  }
  setPal(name){this.palName=name;this.p=SG_PAL[name]||SG_PAL.night;this.makeBase();}
  makeBase(){
    const b=this.base.getContext('2d'),s=this.scale,w=this.w,h=this.h,p=this.p;
    const gr=b.createRadialGradient(w*s*.8,0,10,w*s*.6,h*s*.3,h*s*1.05);gr.addColorStop(0,p.sand);gr.addColorStop(1,p.sandLo);
    b.fillStyle=gr;b.fillRect(0,0,w*s,h*s);
    const r=sgRng(7),[R,G,B]=p.grain,n=Math.floor(w*h*s*s/20);
    for(let i=0;i<n;i++){b.fillStyle=`rgba(${R},${G},${B},${(r()*p.grainA).toFixed(3)})`;b.fillRect(r()*w*s,r()*h*s,s*.8,s*.8);}
    for(let i=0;i<n/3;i++){b.fillStyle=`rgba(0,0,0,${(r()*p.grainA).toFixed(3)})`;b.fillRect(r()*w*s,r()*h*s,s*.8,s*.8);}
  }
  makeRock(k){
    const r=sgRng(k.seed),A=[.07+r()*.03,.04+r()*.03,.015+r()*.015],Ph=[r()*6.3,r()*6.3,r()*6.3];
    k.rad=t=>k.r*(1+A[0]*Math.sin(2*t+Ph[0])+A[1]*Math.sin(3*t+Ph[1])+A[2]*Math.sin(5*t+Ph[2]));
    const ring=(scale,off,phase=0)=>{const pts=[];for(let i=0;i<72;i++){const t=i/72*Math.PI*2;const rr=k.rad(t+phase)*scale;pts.push([k.x+off[0]+Math.cos(t)*rr*k.sx,k.y+off[1]+Math.sin(t)*rr*k.sy]);}return pts;};
    const peak=[k.r*.14,-k.r*.18];
    const contours=[.78,.57,.38,.2].map((lv,i)=>ring(lv,[peak[0]*(1-lv),peak[1]*(1-lv)],(i+1)*.35*(r()-.5)));
    return {k,outer:ring(1,[0,0]),contours,peak};
  }
  clearTop(y){for(const x of [this.rc,this.gc]){x.save();x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,x.canvas.width,Math.max(0,y*this.scale));x.restore();}}
  clear(){this.clearTop(this.h+20);}
  inRock(x,y,pad=5){for(const k of this.rocks){const dx=(x-k.x)/k.sx,dy=(y-k.y)/k.sy;if(Math.hypot(dx,dy)<k.rad(Math.atan2(dy,dx))+pad)return true;}return false;}
  tinesAt(x,y,nx,ny,count=this.tines){const out=[],m=(count-1)/2;for(let i=0;i<count;i++){const o=(i-m)*this.space;out.push([x+nx*o,y+ny*o]);}return out;}
  seg(a,b,dir){
    const L=a.length-1;let lo=0,hi=L;
    if(dir){const fw=a.map((q,i)=>(b[i][0]-q[0])*dir.x+(b[i][1]-q[1])*dir.y>-.05);lo=fw.indexOf(true);hi=fw.lastIndexOf(true);if(lo<0)return;
      for(let i=lo;i<=hi;i++)if(!fw[i]){if(i-lo<hi-i)lo=i+1;else hi=i-1;}if(lo>hi)return;}
    let ex=a[hi][0]-a[lo][0],ey=a[hi][1]-a[lo][1];const el=Math.hypot(ex,ey)||1;ex/=el;ey/=el;const pad=4.2;
    let fx=b[hi][0]-b[lo][0],fy=b[hi][1]-b[lo][1];const fl=Math.hypot(fx,fy)||1;fx/=fl;fy/=fl;
    for(const g of [this.rc,this.gc]){g.save();g.globalCompositeOperation='destination-out';g.beginPath();
      g.moveTo(a[lo][0]-ex*pad,a[lo][1]-ey*pad);g.lineTo(a[hi][0]+ex*pad,a[hi][1]+ey*pad);g.lineTo(b[hi][0]+fx*pad,b[hi][1]+fy*pad);g.lineTo(b[lo][0]-fx*pad,b[lo][1]-fy*pad);g.closePath();g.fill();g.restore();}
    const ok=a.map((q,i)=>i>=lo&&i<=hi&&!(this.inRock(q[0],q[1])||this.inRock(b[i][0],b[i][1])));
    const r=this.rc,g=this.gc,p=this.p;
    r.strokeStyle=p.ridge;r.lineWidth=6.8;r.beginPath();for(let i=0;i<=L;i++){if(!ok[i])continue;r.moveTo(a[i][0]-.8,a[i][1]-.8);r.lineTo(b[i][0]-.8,b[i][1]-.8);}r.stroke();
    g.strokeStyle=p.groove;g.lineWidth=3.2;g.beginPath();for(let i=0;i<=L;i++){if(!ok[i])continue;g.moveTo(a[i][0]+.5,a[i][1]+.5);g.lineTo(b[i][0]+.5,b[i][1]+.5);}g.stroke();
  }
  rakeAlong(pts,count){let prev=null;
    for(let i=0;i<pts.length;i++){const a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)];let dx=b[0]-a[0],dy=b[1]-a[1];const L=Math.hypot(dx,dy)||1;dx/=L;dy/=L;
      const t=this.tinesAt(pts[i][0],pts[i][1],-dy,dx,count);if(prev)this.seg(prev,t);prev=t;}}
  blobPath(g,k,grow){g.beginPath();for(let i=0;i<=72;i++){const t=i/72*Math.PI*2,rr=k.rad(t)+grow;const x=k.x+Math.cos(t)*rr*k.sx,y=k.y+Math.sin(t)*rr*k.sy;i?g.lineTo(x,y):g.moveTo(x,y);}g.closePath();}
  clearRockApron(k){for(const g of [this.rc,this.gc]){g.save();g.globalCompositeOperation='destination-out';this.blobPath(g,k,12);g.fill();g.restore();}}
  ringPts(k,a0,a1){const pts=[];const n=Math.max(2,Math.ceil((a1-a0)/0.05));for(let i=0;i<=n;i++){const a=a0+(a1-a0)*i/n,rr=k.rad(a);pts.push([k.x+Math.cos(a)*(rr*k.sx+this.ringGap),k.y+Math.sin(a)*(rr*k.sy+this.ringGap)]);}return pts;}
  paintRing(k){this.clearRockApron(k);this.rakeAlong(this.ringPts(k,0,Math.PI*2+.1));}
  paintParallel(step){step=step||this.tines*this.space+8;for(let y=30;y<this.h+20;y+=step){const pts=[];for(let x=-10;x<=this.w+10;x+=5)pts.push([x,y+Math.sin(x/70+y*.01)*2.2]);this.rakeAlong(pts);}}
  drawRocks(ctx){const p=this.p;
    const poly=(pts,dx=0,dy=0)=>{ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x+dx,y+dy):ctx.moveTo(x+dx,y+dy));ctx.closePath();};
    for(const R of this.rockShapes){const k=R.k,u=k.r/40;
      ctx.fillStyle=p.cast;poly(R.outer,-7*u-2,8*u+2);ctx.fill();
      ctx.save();poly(R.outer);ctx.clip();
      ctx.fillStyle=p.rockShade;poly(R.outer);ctx.fill();
      ctx.fillStyle=p.rock;poly(R.outer,5*u+1,-6*u-1);ctx.fill();
      ctx.strokeStyle=p.rim;ctx.lineWidth=2.2;poly(R.outer,-1.6,1.6);ctx.stroke();
      ctx.restore();
      ctx.strokeStyle=p.edge;ctx.lineWidth=1.5;poly(R.outer);ctx.stroke();
      ctx.strokeStyle=p.contour;ctx.lineWidth=1.1;for(const c of R.contours){poly(c);ctx.stroke();}
    }}
  drawLeaf(ctx){const L=this.leaf;if(!L)return;const p=this.p;
    ctx.save();ctx.translate(L.x,L.y);ctx.rotate(L.a);
    ctx.fillStyle=p.shadow;ctx.filter='blur(2px)';ctx.beginPath();ctx.moveTo(2,3);ctx.arc(2,3,L.r,Math.PI*1.12,Math.PI*1.88);ctx.closePath();ctx.fill();ctx.filter='none';
    ctx.fillStyle=p.leaf;ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,L.r,Math.PI*1.12,Math.PI*1.47);ctx.lineTo(0,-L.r*.62);ctx.arc(0,0,L.r,Math.PI*1.53,Math.PI*1.88);ctx.closePath();ctx.fill();
    ctx.strokeStyle=p.leafLine;ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(0,L.r*.9);ctx.stroke();ctx.restore();}
  render(extra){const ctx=this.ctx,s=this.scale;ctx.setTransform(1,0,0,1,0,0);
    ctx.drawImage(this.base,0,0);ctx.drawImage(this.gR,0,0);ctx.drawImage(this.gG,0,0);
    ctx.setTransform(s,0,0,s,0,0);if(extra&&extra.under)extra.under(ctx);this.drawLeaf(ctx);this.drawRocks(ctx);if(extra&&extra.over)extra.over(ctx);}
}
function sgDrawGuide(ctx,p,pts,covered,alpha=1){
  ctx.save();ctx.globalAlpha=alpha;ctx.fillStyle=p.guide;
  for(let i=0;i<pts.length;i+=3){if(covered&&covered[i])continue;ctx.beginPath();ctx.arc(pts[i][0],pts[i][1],1.7,0,Math.PI*2);ctx.fill();}
  ctx.restore();
}

/* ---------------- Saved garden (GardenStorage) ---------------- */
const GardenStorage = {
  key: bright => "komorebi.garden." + (bright ? "bright" : "night"),
  save(G) {
    if (!G || !G.dirtySinceSave) return;
    try { localStorage.setItem(this.key(G.palName === "bright"), JSON.stringify({ r: G.gR.toDataURL("image/png"), g: G.gG.toDataURL("image/png") })); G.dirtySinceSave = false; } catch (e) { /* storage full: the garden just isn't kept */ }
  },
  load(G, done) {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(this.key(G.palName === "bright")) || "null"); } catch (e) {}
    if (!saved) { done(); return; }
    let left = 2;
    const put = (url, ctx) => { const img = new Image(); img.onload = () => { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(img, 0, 0, ctx.canvas.width, ctx.canvas.height); ctx.restore(); if (--left === 0) done(); }; img.onerror = () => { if (--left === 0) done(); }; img.src = url; };
    put(saved.r, G.rc); put(saved.g, G.gc);
  },
  erase(bright) { try { localStorage.removeItem(this.key(bright)); } catch (e) {} },
};

/* ---------------- GardenView + GardenController ---------------- */
const STEADY = {
  off: null,
  gentle: { minCutoff: 1, beta: 0.0008, turnLen: 7, speed: 280, cover: 24, tapMove: 16, tapMs: 650 },
  strong: { minCutoff: 0.45, beta: 0.0004, turnLen: 9, speed: 260, cover: 30, tapMove: 24, tapMs: 900 },
  steadiest: { minCutoff: 0.25, beta: 0.0002, turnLen: 11, speed: 240, cover: 34, tapMove: 30, tapMs: 1100 },
};
const UNFILTERED = { turnLen: 5, speed: 300, cover: 20, tapMove: 10, tapMs: 450 };
class OneEuro {
  constructor(o) { this.o = o; this.x = null; this.dx = 0; this.t = 0; }
  static a(cut, dt) { const r = 2 * Math.PI * cut * dt; return r / (r + 1); }
  f(x, y, t) {
    if (this.x === null) { this.x = [x, y]; this.t = t; return { x, y }; }
    const dt = Math.max(1 / 240, (t - this.t) / 1000); this.t = t;
    const v = Math.hypot(x - this.x[0], y - this.x[1]) / dt; this.dx += OneEuro.a(1, dt) * (v - this.dx);
    const a = OneEuro.a(this.o.minCutoff + this.o.beta * this.dx, dt);
    this.x = [this.x[0] + a * (x - this.x[0]), this.x[1] + a * (y - this.x[1])];
    return { x: this.x[0], y: this.x[1] };
  }
}
function gardenPaletteName() {
  const l = Store.state.settings.gardenLight;
  if (l === "bright") return "bright";
  if (l === "matchPhone") return matchMedia("(prefers-color-scheme: light)").matches ? "bright" : "night";
  return "night";
}

ACTIVITY_SCREENS.garden = () => {
  let G = null, LH = 874, FY = 1, raf = 0, running = false, ro = null, filt = null;
  const st = { layer: "intro", path: false, sound: true, label: "", hinted: false, target: null, f: null, raw: null, dir: null, prev: null, down: false, tap: null,
    travel: 0, activeSec: 0, nudged: false, ripples: [], auto: [], sweep: null, order: sgShuffled(), oi: 0, guide: null, covered: null, count: 0, maxCov: 0, doneAt: 0, fadeGuide: 1, lineRow: 0, lastT: performance.now() };
  const cfg = () => STEADY[Store.state.settings.steady] || UNFILTERED;
  const live = t => { const l = sc.el && sc.el.querySelector("#gLive"); if (l && t) { l.textContent = ""; setTimeout(() => { l.textContent = t; }, 60); } };
  const bright = () => G && G.palName === "bright";

  const sc = {
    static: true,
    render() {
      return `<div class="garden" id="gRoot" style="background:${SG_PAL[gardenPaletteName()].sandLo}">
        <div class="gview" id="gView"><canvas id="gCanvas" role="img" aria-label="Sand garden with three stones and a ginkgo leaf."></canvas></div>
        <div class="sr" aria-live="polite" id="gLive"></div>
        <div class="gui" id="gUI"></div></div>`;
    },
    mounted(el) {
      ro = new ResizeObserver(() => fit()); ro.observe(el.querySelector("#gRoot"));
      fit(); ui();
      const cv = el.querySelector("#gCanvas");
      cv.addEventListener("pointerdown", down); cv.addEventListener("pointermove", move);
      cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
      running = true; st.lastT = performance.now(); raf = requestAnimationFrame(step);
      if (Store.state.settings.ambience) Sound.setLoop("wind", 0.22, 1.5);
    },
    unmount() { running = false; cancelAnimationFrame(raf); ro && ro.disconnect(); Sound.stopLoop("sand", 0.3); Sound.stopLoop("wind", 1); GardenStorage.save(G); $("#sbar").classList.remove("dark"); },
    actions: {
      leave() { Router.close(); },
      trace() { begin(true); }, free() { begin(false); },
      finish() { finish(); },
      oneTap() { Store.update(s => { s.settings.oneTapRaking = !s.settings.oneTapRaking; }, true); live(Store.state.settings.oneTapRaking ? "One-tap raking on. Buttons to rake lines and rings are at the bottom." : "One-tap raking off."); ui(); Haptics.tap(); },
      path() { togglePath(); Haptics.tap(); },
      sound() { st.sound = !st.sound; if (!st.sound) Sound.setLoop("sand", 0); ui(); Haptics.tap(); },
      smooth() { smooth(); },
      again() { st.layer = "intro"; st.hinted = false; st.path = false; st.guide = null; st.label = ""; ui(); },
      line() { rakeLine(); }, ring(b) { rippleStone(+b.dataset.i); }, next() { traceNextPart(); },
    },
  };

  function fit() {
    const root = sc.el && sc.el.querySelector("#gRoot"); if (!root) return;
    const W = root.clientWidth || 402, H = root.clientHeight || 874, k = W / 402, lh = Math.round(H / k);
    const view = root.querySelector("#gView"), cv = root.querySelector("#gCanvas");
    view.style.width = "402px"; view.style.height = lh + "px"; view.style.transform = `scale(${k})`;
    cv.style.width = "402px"; cv.style.height = lh + "px";
    const pal = gardenPaletteName();
    if (G && Math.abs(lh - LH) < 1 && G.palName === pal) return;
    if (G) GardenStorage.save(G);
    LH = lh; FY = LH / 874;
    const rocks = SG_ROCKS.map(r => ({ ...r, y: r.y * FY })), leaf = { ...SG_LEAF, y: SG_LEAF.y * FY };
    G = new Garden(cv, { h: LH, rocks, leaf, pal, scale: Math.min(2, Math.max(1.5, (devicePixelRatio || 1) * k)) });
    G.dirtySinceSave = false;
    GardenStorage.load(G, () => {});
    root.style.background = G.p.sandLo;
    if (st.path) loadShape();
  }

  /* ----- controls, laid out like GardenView.swift ----- */
  function ui() {
    const u = sc.el && sc.el.querySelector("#gUI"); if (!u || !G) return;
    const oneTap = Store.state.settings.oneTapRaking, b = bright();
    sc.el.querySelector("#gRoot").classList.toggle("bright", b);
    $("#sbar").classList.toggle("dark", b && st.layer !== "rest");
    const btn = (ic, act, label, on) => `<button class="gbtn" data-act="${act}" aria-label="${label}"${on !== undefined ? ` aria-pressed="${on}"` : ""}>${icon(ic)}</button>`;
    if (st.layer === "intro") {
      u.innerHTML = `<div class="col" style="height:100%;padding:calc(var(--st) + 4px) 0 0">
        <div class="px16">${btn("chevron.left", "leave", "Leave the garden")}</div><span class="grow"></span>
        <div class="col g10 p20" style="margin:0 12px calc(var(--sb) + 30px);border-radius:26px;background:rgba(28,33,57,.94)">
          <div class="eb">Karesansui · Japanese dry garden</div><h1 class="ttl f28">Sand garden</h1>
          <p class="bd f16 c2 lh">Rake slow lines. Tap a stone to ripple it. Your garden stays until you smooth it away.</p>
          <div class="row g10" style="padding-top:8px"><button class="btn primary grow" style="padding:0 12px" data-act="trace">Trace a path</button><button class="btn secondary grow" data-act="free">Rake freely</button></div></div></div>`;
    } else if (st.layer === "garden") {
      const chips = [];
      if (st.path && st.guide) chips.push(["next", "", "Trace the next part", "Trace the next part of the path"]);
      chips.push(["line", "", "Rake a line", "Rake a line"]);
      ["large", "middle", "small"].forEach((n, i) => chips.push(["ring", i, `Rings: ${n} stone`, `Rake rings around the ${n} stone`]));
      u.innerHTML = `<div class="col" style="height:100%;padding-top:calc(var(--st) + 4px)">
        <div class="row g10 px16">${btn("xmark", "finish", "Done")}<span class="grow"></span>${btn("hand.tap", "oneTap", "One-tap raking", oneTap)}${btn("scribble.variable", "path", "Trace a path", st.path)}${btn(st.sound ? "speaker.wave.2" : "speaker.slash", "sound", st.sound ? "Mute sound" : "Turn sound on")}</div>
        <div class="glabel" id="gLabel" style="${st.label ? "" : "opacity:0"}" aria-hidden="true">${esc(st.label)}</div>
        <span class="grow" style="pointer-events:none"></span>
        ${!st.hinted && !st.path && !oneTap ? `<div class="ghint" id="gHint" aria-hidden="true">Drag slowly</div><span class="grow" style="pointer-events:none"></span>` : ""}
        ${oneTap ? `<div class="row g8 jc px16" style="flex-wrap:wrap;margin-bottom:14px" role="group" aria-label="One-tap raking">${chips.map(([a, i, t, l]) => `<button class="gchip" data-act="${a}" data-i="${i}" aria-label="${l}">${t}</button>`).join("")}</div>` : ""}
        <div class="row g10 jc" style="padding-bottom:calc(var(--sb) + 36px)"><button class="btn primary" data-act="smooth">${icon("wind")}Smooth it away</button><button class="btn secondary gdone" data-act="finish">Done</button></div></div>`;
    } else {
      u.innerHTML = `<div class="col g14" style="height:100%;align-items:center;background:rgba(20,23,38,.93);text-align:center">
        <span class="grow"></span><span class="cg">${icon("moon", 30)}</span><h1 class="ttl f28">Rest well.</h1><p class="bd f16 c2">Your garden will be here next time.</p><span class="grow"></span>
        <button class="btn secondary" data-act="again">Rake again</button><button class="btn primary" style="margin-bottom:calc(var(--sb) + 44px)" data-act="leave">Leave the garden</button></div>`;
    }
    describe();
  }
  function setLabel(t) {
    st.label = t; if (t) live(t); describe();
    const l = sc.el && sc.el.querySelector("#gLabel"); if (l) { l.style.opacity = t ? 1 : 0; if (t) l.textContent = t; }
  }
  function describe() {
    const cv = sc.el && sc.el.querySelector("#gCanvas"); if (!cv) return;
    let d = "Sand garden with three stones and a ginkgo leaf.";
    if (st.path && st.guide) d += ` Path: ${SG_SHAPES[st.order[st.oi]].name}, ${Math.round(Math.min(1, st.count / st.guide.length / 0.86) * 100)}% traced.`;
    else if (st.layer === "garden") d += " Raking freely.";
    cv.setAttribute("aria-label", d);
  }

  /* ----- modes ----- */
  function begin(tracing) {
    st.layer = "garden"; st.path = tracing; st.label = "";
    if (tracing) { st.order = sgShuffled(); st.oi = 0; loadShape(); } else st.guide = null;
    ui();
  }
  function togglePath() {
    st.path = !st.path;
    if (st.path) { if (!st.guide || st.oi >= st.order.length) { st.order = sgShuffled(); st.oi = 0; } loadShape(); }
    else { st.guide = null; st.label = ""; }
    ui();
  }
  function loadShape() {
    if (st.oi >= st.order.length) { st.guide = null; setLabel("That’s all three. Smooth it away whenever you’re ready."); return; }
    const key = st.order[st.oi];
    st.guide = sgResample(SG_SHAPES[key].make().map(([x, y]) => [x, y * FY]));
    st.covered = new Uint8Array(st.guide.length); st.count = 0; st.maxCov = 0; st.doneAt = 0; st.fadeGuide = 1;
    st.label = SG_SHAPES[key].name; live("Trace the path: " + st.label); describe();
    const l = sc.el && sc.el.querySelector("#gLabel"); if (l) { l.style.opacity = 1; l.textContent = st.label; }
  }
  function finish() {
    st.target = st.raw = st.prev = st.f = st.dir = null; st.down = false; st.tap = null; st.sweep = null;
    Sound.setLoop("sand", 0, 0.3);
    st.layer = "rest"; GardenStorage.save(G); ui(); live("Rest well.");
  }

  /* ----- input ----- */
  const toLogical = e => { const r = sc.el.querySelector("#gCanvas").getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * 402, y: (e.clientY - r.top) / r.height * LH }; };
  const rockAt = (x, y) => G.rocks.find(k => { const dx = (x - k.x) / k.sx, dy = (y - k.y) / k.sy; return Math.hypot(dx, dy) < k.rad(Math.atan2(dy, dx)) + 8; });
  const smoothPt = (p, t) => { const c = STEADY[Store.state.settings.steady]; if (!c) return p; if (!filt) filt = new OneEuro(c); filt.o = c; return filt.f(p.x, p.y, t); };
  function beginStroke(p) { filt = null; st.raw = p; st.target = smoothPt(p, performance.now()); st.f = { ...st.target }; st.dir = null; st.prev = null; }
  function down(e) {
    if (st.layer !== "garden" || st.sweep || !G) return;
    try { e.target.setPointerCapture(e.pointerId); } catch (er) {}
    const p = toLogical(e); st.down = true;
    const k = rockAt(p.x, p.y);
    if (k) { st.tap = { k, x: p.x, y: p.y, t: performance.now() }; return; }
    beginStroke(p);
  }
  function move(e) {
    if (!st.down) return;
    const p = toLogical(e);
    if (st.tap) { if (Math.hypot(p.x - st.tap.x, p.y - st.tap.y) > cfg().tapMove) { st.tap = null; beginStroke(p); } return; }
    st.raw = p;
  }
  function up() { if (!st.down) return; st.down = false; if (st.tap && performance.now() - st.tap.t < cfg().tapMs) ripple(st.tap.k); st.tap = null; }

  /* ----- one-tap raking ----- */
  function ripple(k) {
    G.clearRockApron(k); G.dirtySinceSave = true; Haptics.grain(0.5);
    if (reduceMotion()) { G.rakeAlong(G.ringPts(k, 0, Math.PI * 2 + 0.1)); return; }
    st.ripples = st.ripples.filter(r => r.k !== k); st.ripples.push({ k, t0: performance.now(), a: -Math.PI / 2 });
  }
  function rippleStone(i) { if (G.rocks[i]) { ripple(G.rocks[i]); live("Rings raked around the stone."); } }
  function autoRake(pts, done) { G.dirtySinceSave = true; if (reduceMotion()) { G.rakeAlong(pts); done && done(); } else st.auto.push({ pts, t0: performance.now(), i: 0, done }); }
  function rakeLine() {
    st.lineRow++;
    const y = 30 + (st.lineRow * 53) % (LH - 34), pts = [];
    for (let x = -10; x <= 412; x += 5) pts.push([x, y + Math.sin(x / 70 + y * 0.01) * 2.2]);
    autoRake(pts); live("Raked a line.");
  }
  function traceNextPart() {
    const g = st.guide; if (!g || st.doneAt) return;
    const from = st.maxCov, to = Math.min(g.length - 1, from + Math.ceil(g.length * 0.15));
    autoRake(g.slice(Math.max(0, from - 1), to + 1), () => { for (let i = from; i <= to; i++) if (!st.covered[i]) { st.covered[i] = 1; st.count++; } st.maxCov = to; describe(); });
  }
  function smooth() {
    st.target = st.raw = st.prev = null; st.sweep = { t0: performance.now() };
    Sound.setLoop("sand", 0); Sound.play("sweep", 0.8); setLabel(""); live("Smoothing the sand.");
  }

  /* ----- frame loop (GardenController.step) ----- */
  function step(now) {
    if (!running) return;
    raf = requestAnimationFrame(step);
    if (!G) return;
    const dt = Math.min(0.1, (now - st.lastT) / 1000); st.lastT = now;
    const c = cfg();
    if (st.raw && st.f) st.target = smoothPt(st.raw, now);
    if (st.target && st.f) {
      const dx = st.target.x - st.f.x, dy = st.target.y - st.f.y, d = Math.hypot(dx, dy);
      const ease = 1 - Math.pow(0.86, dt * 60), MAX = c.speed * dt;
      let mx = dx * ease, my = dy * ease; const sp = Math.hypot(mx, my);
      if (sp > MAX) { mx *= MAX / sp; my *= MAX / sp; }
      st.f.x += mx; st.f.y += my;
      const v = Math.min(sp, MAX), vf = v / Math.max(dt * 60, 0.01);
      if (vf > 0.25) {
        const ux = mx / v, uy = my / v, k = Math.min(1, v / c.turnLen);
        if (!st.dir) st.dir = { x: ux, y: uy }; else { st.dir.x += (ux - st.dir.x) * k; st.dir.y += (uy - st.dir.y) * k; const n = Math.hypot(st.dir.x, st.dir.y) || 1; st.dir.x /= n; st.dir.y /= n; }
        const t = G.tinesAt(st.f.x, st.f.y, -st.dir.y, st.dir.x); if (st.prev) G.seg(st.prev, t, st.dir); st.prev = t; G.dirtySinceSave = true;
        st.travel += v; if (st.travel > 36) { st.travel = 0; Haptics.grain(0.25); }
        st.activeSec += dt;
        if (!st.hinted) { st.hinted = true; const h = sc.el.querySelector("#gHint"); if (h) h.style.opacity = 0; }
        if (st.path && st.guide && !st.doneAt) {
          const g = st.guide, cov = st.covered, R = c.cover;
          for (let i = 0; i < g.length; i++) if (!cov[i] && Math.abs(g[i][0] - st.f.x) < R && Math.abs(g[i][1] - st.f.y) < R && Math.hypot(g[i][0] - st.f.x, g[i][1] - st.f.y) < R) { cov[i] = 1; st.count++; if (i > st.maxCov && i < st.maxCov + 40) st.maxCov = i; }
          while (st.maxCov < g.length - 1 && cov[st.maxCov + 1]) st.maxCov++;
        }
      }
      if (st.sound) Sound.setLoop("sand", Math.min(0.7, vf * 0.11), 0.12);
      const gap = st.raw ? Math.hypot(st.raw.x - st.f.x, st.raw.y - st.f.y) : 0;
      if (!st.down && d < 0.6 && gap < 0.6) { st.target = st.raw = st.prev = null; st.f = null; Sound.setLoop("sand", 0, 0.3); }
    }
    if (!st.path && !st.nudged && st.activeSec > 180 && st.layer === "garden") { st.nudged = true; setLabel("Smooth it away whenever you’re ready."); }
    if (st.path && st.guide && st.layer === "garden") {
      const g = st.guide;
      if (!st.doneAt) { if (st.count / g.length >= 0.86) { st.doneAt = now; setLabel("Lovely."); Haptics.success(); Sound.play("bell", 0.5); } }
      else { st.fadeGuide = Math.max(0, 1 - (now - st.doneAt) / 900); if (now - st.doneAt > 2200) { st.oi++; loadShape(); ui(); } }
    }
    for (const r of st.ripples) { const p = Math.min(1, (now - r.t0) / 1600), aEnd = -Math.PI / 2 + p * (Math.PI * 2 + 0.12); if (aEnd > r.a) { G.rakeAlong(G.ringPts(r.k, r.a - 0.03, aEnd)); r.a = aEnd; } r.done = p >= 1; }
    st.ripples = st.ripples.filter(r => !r.done);
    for (const a of st.auto) { const p = Math.min(1, (now - a.t0) / 1400), upto = Math.floor(p * (a.pts.length - 1)); if (upto > a.i) { G.rakeAlong(a.pts.slice(Math.max(0, a.i - 1), upto + 1)); a.i = upto; } if (p >= 1) { a.fin = true; a.done && a.done(); } }
    st.auto = st.auto.filter(a => !a.fin);
    if (!st.target && st.sound) Sound.setLoop("sand", st.ripples.length || st.auto.length ? 0.4 : 0, 0.25);
    let over = null;
    if (st.sweep) {
      const p = Math.min(1, (now - st.sweep.t0) / (reduceMotion() ? 10 : 2400)), e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2, y = e * (LH + 26) - 10;
      G.clearTop(y);
      over = ctx => { const gr = ctx.createLinearGradient(0, y - 26, 0, y + 10); gr.addColorStop(0, "rgba(251,237,214,0)"); gr.addColorStop(0.75, bright() ? "rgba(251,237,214,.45)" : "rgba(251,237,214,.16)"); gr.addColorStop(1, "rgba(0,0,0,0)"); ctx.fillStyle = gr; ctx.fillRect(0, y - 26, 402, 36); ctx.fillStyle = "rgba(28,33,57,.88)"; ctx.fillRect(-4, y + 4, 410, 7); };
      if (p >= 1) {
        st.sweep = null; G.clear(); G.dirtySinceSave = false; GardenStorage.erase(bright()); st.nudged = false; st.activeSec = 0; setLabel("Sand smoothed.");
        if (st.path) setTimeout(() => { if (!running || st.layer !== "garden" || st.sweep || !st.path) return; st.order = sgShuffled(); st.oi = 0; loadShape(); ui(); }, 2200);
      }
    }
    const head = st.target && st.f && st.dir;
    G.render({
      under: st.path && st.guide && st.layer === "garden" ? (ctx => sgDrawGuide(ctx, G.p, st.guide, st.covered, st.fadeGuide)) : null,
      over: ctx => { if (over) over(ctx); if (head) { ctx.fillStyle = G.p.head; for (const q of G.tinesAt(st.f.x, st.f.y, -st.dir.y, st.dir.x)) { ctx.beginPath(); ctx.arc(q[0], q[1], 2.6, 0, Math.PI * 2); ctx.fill(); } } },
    });
  }
  return sc;
};
