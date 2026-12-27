// Facial expression controller: ARKit-style morph targets, presets, auto-blink, idle micro-expressions,
// eye look-at, and a dance-synced expression timeline. Everything is a pure function of time (deterministic for capture)
// except manual preset cross-fades in live mode.
import * as THREE from 'three';
export const MORPHS = ['eyeBlinkL','eyeBlinkR','eyeWideL','eyeWideR','cheekSquintL','cheekSquintR','browDownL','browDownR','browOuterUpL','browOuterUpR','browInnerUp',
  'mouthSmileL','mouthSmileR','mouthFrownL','mouthFrownR','mouthPressL','mouthPressR','mouthPucker','mouthFunnel','jawOpen','mouthClose','mouthRollLower'];
const both = (k, v) => ({ [k + 'L']: v, [k + 'R']: v });
export const PRESETS = {
  neutral: {},
  smile: { ...both('mouthSmile', 0.85), ...both('cheekSquint', 0.45), ...both('browOuterUp', 0.15), jawOpen: 0.04 },
  smirk: { mouthSmileL: 0.8, mouthSmileR: 0.08, cheekSquintL: 0.4, mouthPressR: 0.35, browOuterUpL: 0.35, browDownR: 0.25, eyeBlinkR: 0.18, eyeBlinkL: 0.1 },
  wink: { eyeBlinkL: 1.0, cheekSquintL: 0.7, browDownL: 0.35, mouthSmileL: 0.65, mouthSmileR: 0.35, browOuterUpR: 0.3 },
  pout: { mouthPucker: 1.0, mouthFunnel: 0.15, browInnerUp: 0.35, ...both('eyeBlink', 0.2), mouthRollLower: 0.0 },
  surprised: { jawOpen: 0.42, ...both('eyeWide', 1.0), browInnerUp: 0.85, ...both('browOuterUp', 0.7), mouthFunnel: 0.3, mouthClose: 0.0 },
  sultry: { ...both('eyeBlink', 0.48), ...both('browDown', 0.12), ...both('browOuterUp', 0.25), ...both('mouthSmile', 0.22), jawOpen: 0.07, mouthRollLower: 0.35, ...both('cheekSquint', 0.15) },
  // visemes
  aa: { jawOpen: 0.5, mouthFunnel: 0.1 }, ee: { ...both('mouthSmile', 0.55), jawOpen: 0.14, ...both('mouthPress', 0.2) },
  ih: { jawOpen: 0.25, ...both('mouthSmile', 0.25) }, oh: { jawOpen: 0.33, mouthFunnel: 0.65, mouthPucker: 0.3 }, ou: { mouthPucker: 0.85, mouthFunnel: 0.4, jawOpen: 0.08 },
};
export const PRESET_LABELS = { neutral: 'Neutral', smile: 'Smile', smirk: 'Flirty smirk', wink: 'Wink', pout: 'Pout / kiss', surprised: 'Surprised', sultry: 'Sultry half-lidded', aa: 'Viseme AA', ee: 'Viseme EE', ih: 'Viseme IH', oh: 'Viseme OH', ou: 'Viseme OU' };
// dance clip time (s) -> expression. 120 BPM, beat = 0.5 s. Wink lands on the beat after the hair flip, smirk on each turn.
export const DANCE_TIMELINE = [
  [0.0, 'sultry'], [2.9, 'smirk'], [5.0, 'sultry'], [6.05, 'smirk'], [7.4, 'smile'], [8.4, 'smirk'], [9.45, 'sultry'],
  [9.95, 'wink'], [10.45, 'smile'], [12.2, 'pout'], [13.4, 'sultry'], [14.05, 'smirk'],
];
function mulberry(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const smooth = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

export class FaceController {
  constructor(root) {
    this.meshes = []; root.traverse(o => { if (o.isMesh && o.morphTargetDictionary && 'eyeBlinkL' in o.morphTargetDictionary) this.meshes.push(o); });
    this.available = MORPHS.filter(m => this.meshes.length && m in this.meshes[0].morphTargetDictionary);
    this.presets = PRESETS;        // per-character preset table (face_ext.js swaps in an extended copy for that character only)
    this.mode = 'dance';           // 'dance' (timeline) or a preset name
    this.manual = {};              // slider overrides (additive)
    this.autoBlink = true; this.micro = true; this.lookAt = true;
    this.cur = {}; this.from = {}; this.fadeT = 1;
    const r = mulberry(1234); this.blinks = []; let t = 0.8;
    while (t < 400) { this.blinks.push(t); if (r() < 0.18) { this.blinks.push(t + 0.32); t += 0.32; } t += 2.0 + r() * 3.5; }
    // eyes
    const find = n => { let f = null; root.traverse(o => { if (o.isBone && o.name === n) f = o; }); return f; };
    this.eyes = ['EyeBallL', 'EyeBallR'].map(find).filter(Boolean).map(b => ({ bone: b, restQ: b.quaternion.clone() }));
  }
  presetAt(t) {
    // cross-fade 0.22 s between timeline entries
    const T = DANCE_TIMELINE; let i = 0; for (let k = 0; k < T.length; k++) if (t >= T[k][0]) i = k;
    const cur = this.presets[T[i][1]] || {}, prev = this.presets[T[Math.max(0, i - 1)][1]] || {};
    const u = i === 0 ? 1 : smooth((t - T[i][0]) / 0.22);
    return this.mix(prev, cur, u);
  }
  mix(a, b, u) { const o = {}; for (const m of new Set([...MORPHS, ...Object.keys(a), ...Object.keys(b)])) o[m] = (a[m] || 0) * (1 - u) + (b[m] || 0) * u; return o; }
  blinkAt(t) {
    let w = 0; for (const b of this.blinks) { if (b > t + 1) break; const d = t - b; if (d >= 0 && d < 0.3) w = Math.max(w, d < 0.09 ? smooth(d / 0.09) : 1 - smooth((d - 0.09) / 0.21)); }
    return w;
  }
  weights(t, liveDt = null) {
    let base;
    if (this.mode === 'dance') base = this.presetAt(t);
    else {
      const tgt = this.presets[this.mode] || {};
      if (liveDt == null) base = this.mix({}, tgt, 1);
      else { if (this._last !== this.mode) { this.from = { ...this.cur }; this.fadeT = 0; this._last = this.mode; } this.fadeT = Math.min(1, this.fadeT + liveDt / 0.3); base = this.mix(this.from, tgt, smooth(this.fadeT)); }
    }
    const w = { ...base };
    if (this.micro) {
      const n = (f, ph) => Math.sin(t * f + ph) * 0.5 + Math.sin(t * f * 2.13 + ph * 1.7) * 0.5;
      w.browInnerUp = (w.browInnerUp || 0) + 0.06 * Math.max(0, n(0.7, 1.1));
      w.browOuterUpL = (w.browOuterUpL || 0) + 0.05 * Math.max(0, n(0.53, 2.0));
      w.mouthSmileL = (w.mouthSmileL || 0) + 0.04 * n(0.41, 0.3); w.mouthSmileR = (w.mouthSmileR || 0) + 0.04 * n(0.37, 1.9);
      w.mouthPressL = (w.mouthPressL || 0) + 0.05 * Math.max(0, n(0.29, 4.0)); w.mouthPressR = (w.mouthPressR || 0) + 0.05 * Math.max(0, n(0.29, 4.0));
      w.cheekSquintL = (w.cheekSquintL || 0) + 0.03 * Math.max(0, n(0.6, 0.2)); w.cheekSquintR = (w.cheekSquintR || 0) + 0.03 * Math.max(0, n(0.6, 0.2));
    }
    if (this.autoBlink) { const b = this.blinkAt(t); w.eyeBlinkL = Math.max(w.eyeBlinkL || 0, b); w.eyeBlinkR = Math.max(w.eyeBlinkR || 0, b); }
    for (const [k, v] of Object.entries(this.manual)) w[k] = (w[k] || 0) + v;
    // keep jaw-open lips believable
    for (const k of new Set([...MORPHS, ...Object.keys(w)])) w[k] = Math.min(1, Math.max(0, w[k] || 0));
    this.cur = base; return w;
  }
  apply(w) {
    for (const m of this.meshes) { const d = m.morphTargetDictionary; for (const k of this.available) m.morphTargetInfluences[d[k]] = w[k] || 0; }
  }
  look(camPos, t) {
    if (!this.eyes.length) return;
    for (const e of this.eyes) {
      const b = e.bone; b.quaternion.copy(e.restQ); b.updateWorldMatrix(true, false);
      if (!this.lookAt) continue;
      const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); b.matrixWorld.decompose(p, q, s);
      const fwd = new THREE.Vector3(0, 1, 0).applyQuaternion(q).normalize();
      // tiny deterministic saccades
      const sac = new THREE.Vector3(Math.sin(t * 1.7) * 0.012 * (Math.sin(t * 0.43) > 0.6 ? 1 : 0), Math.sin(t * 2.3 + 1) * 0.006, 0);
      const dir = camPos.clone().add(sac).sub(p).normalize();
      let ang = fwd.angleTo(dir); const lim = THREE.MathUtils.degToRad(28);
      const qd = new THREE.Quaternion().setFromUnitVectors(fwd, dir);
      if (ang > lim) qd.slerp(new THREE.Quaternion(), 1 - lim / ang);
      const wq = qd.multiply(q); const pq = b.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
      b.quaternion.copy(pq.multiply(wq));
      b.updateWorldMatrix(false, false);
    }
  }
}
