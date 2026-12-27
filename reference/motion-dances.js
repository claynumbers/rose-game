// Dance picker: Mixamo-derived dances (js/../dances.glb) + the original baked dance, crossfaded through one AnimationMixer.
// Additive module: main.js only calls Dances.load() once and replaces poseAt(t) with dances.pose(t).
// pose(t) is a pure function of the simulation clock t (deterministic, works for live play and window.render(t) capture):
// each selection starts a segment at t0; the previous segment keeps playing underneath for FADE seconds while the new one
// fades in (smoothstep). Every dance loops through a self-crossfade (the last FADE seconds overlap the first ones of the
// next cycle) so there is no visible pop at the loop point. Jiggle/hair/eye tracks are dropped: spring.js drives those live.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const DANCE_LIST = [
  ['blended', 'Blended routine (default)'],
  ['belly', 'Belly dance'],
  ['samba', 'Samba'],
  ['hiphop', 'Hip hop'],
  ['salsa', 'Salsa'],
  ['original', 'Original dance'],
];
const FADE = 0.4;
const ss = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const DROP = /^(J_|H_|EyeBall)/;

export class Dances {
  constructor(model, mixer, originalClip, { loopFade = true } = {}) {
    this.model = model; this.mixer = mixer; this.fade = FADE; this.loopFade = loopFade;
    this.dances = {};            // name -> { dur, a, b } (b = second action on a cloned clip, for the loop overlap)
    this.segs = [];              // [{ name, t0 }]
    this.current = null; this.ready = false;
    if (originalClip) this._add('original', originalClip);
  }
  _add(name, clip) {
    clip = clip.clone(); clip.tracks = clip.tracks.filter(t => !DROP.test(t.name));
    const clipB = clip.clone(); clipB.name = clip.name + '_b';
    const mk = c => { const act = this.mixer.clipAction(c); act.setLoop(THREE.LoopOnce, 1); act.clampWhenFinished = true; act.enabled = false; act.play(); act.paused = false; return act; };
    this.dances[name] = { name, dur: clip.duration, a: mk(clip), b: mk(clipB) };
  }
  async load(url = './dances.glb') {
    const g = await new GLTFLoader().loadAsync(url);
    for (const c of g.animations) this._add(c.name.toLowerCase(), c);
    this.ready = true; return Object.keys(this.dances);
  }
  has(n) { return !!this.dances[n]; }
  select(name, t) {
    if (!this.dances[name] || name === this.current) return;
    this.segs = this.segs.filter(s => t - s.t0 < 60);
    this.segs.push({ name, t0: t }); this.current = name;
    if (this.segs.length > 3) this.segs.splice(0, this.segs.length - 3);
  }
  // [{act, time, w}] for one segment at absolute time t
  _segPose(seg, t) {
    const d = this.dances[seg.name], u = Math.max(0, t - seg.t0), out = [];
    if (!this.loopFade || d.dur <= 2 * this.fade + 0.1) { out.push({ act: d.a, time: u % d.dur, w: 1 }); return out; }
    const P = d.dur - this.fade, k = Math.floor(u / P), x = u - k * P;   // x in [0,P)
    if (k > 0 && x < this.fade) { const w = ss(x / this.fade); out.push({ act: d.a, time: x, w }); out.push({ act: d.b, time: P + x, w: 1 - w }); }
    else out.push({ act: d.a, time: x, w: 1 });
    return out;
  }
  pose(t) {
    if (!this.segs.length) return;
    const items = []; const n = this.segs.length;
    // weight of the last segment = smoothstep fade-in; earlier ones share the remainder (only the one right before matters)
    let wl = n > 1 ? ss((t - this.segs[n - 1].t0) / this.fade) : 1;
    for (let i = n - 1; i >= 0; i--) {
      let w = i === n - 1 ? wl : (i === n - 2 ? 1 - wl : 0);
      if (w <= 1e-4) continue;
      for (const p of this._segPose(this.segs[i], t)) items.push({ ...p, w: p.w * w });
    }
    // an 'a'/'b' action can appear twice if the same dance is re-selected within a fade: merge by max
    const use = new Map(); for (const it of items) use.set(it.act, it);
    for (const d of Object.values(this.dances)) for (const act of [d.a, d.b]) { if (!use.has(act)) { act.enabled = false; act.weight = 0; } }
    for (const [act, it] of use) { act.enabled = true; act.paused = false; act.time = it.time; act.setEffectiveWeight(it.w); }
    this.mixer.update(0);
  }
}

// UI: a "Dance" row at the top of the control panel (built in JS so index.html stays untouched)
export function addDancePicker(ui, dances, getTime, current) {
  const row = document.createElement('div'); row.className = 'row';
  row.innerHTML = '<span>Dance</span><select id="dance"></select>';
  const sel = row.querySelector('select');
  for (const [k, label] of DANCE_LIST) { if (!dances.has(k)) continue; const o = document.createElement('option'); o.value = k; o.textContent = label; sel.appendChild(o); }
  sel.value = current; sel.onchange = () => dances.select(sel.value, getTime());
  const first = ui.querySelector('.row'); ui.insertBefore(row, first);
  return sel;
}
