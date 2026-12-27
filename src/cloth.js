// Game copy of Motion's chars-02/out/veronica/cloth.js (original untouched in motion-studio). Quality scaling lives in character.js setClothLevel().
// cloth.js — live garment motion for three.js characters (chars-02 / veronica).
// Method: VRM-SpringBone-style cloth chains, upgraded to a small position-based (Verlet) cloth:
//   * each garment part is a set of bone chains C_<part>_<chain>_<seg> (root -> hem), skinned to the garment;
//   * one particle per bone tail, fixed-step Verlet at the host's sim step (three-01 main.js steps springs at 120 Hz);
//   * constraints per iteration: segment length (exact), ring links between neighbouring chains (keeps the flare /
//     hem shape, allows a little stretch), soft pull toward the animated rest pose (stiffness), capsule colliders
//     (limb + torso capsules, never inside the body), cone limit around the rest direction, and an optional
//     "no-rise" limit so a hem can never lift above its rest height (suggestive-safe);
//   * bones are re-aimed at the particles root->tip, like spring.js does for J_/H_ bones.
// Config lives in the model: armature node extras.cloth (JSON) written by the Blender rig step, so the model is
// self-describing. Hook (two lines after SpringSystem is created):  import { attachCloth } from './cloth.js';
//   const cloth = attachCloth(model, springs);   // wraps springs.step/reset so it runs on the same fixed step
import * as THREE from 'three';
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
const strip = s => s.replace(/[.:\s]/g, '');

function closestOnSeg(p, a, b, out) { const ab = _w.subVectors(b, a); const t = THREE.MathUtils.clamp(_v.subVectors(p, a).dot(ab) / Math.max(ab.lengthSq(), 1e-12), 0, 1); return out.copy(a).addScaledVector(ab, t); }

export class ClothSystem {
  constructor(model, cfg) {
    this.cfg = cfg; this.enabled = true; this.strength = 1; this.chains = []; this.colliders = []; this.links = [];
    const by = {}; model.traverse(o => { if (o.isBone) by[o.name] = o; }); this.by = by;
    const g = new THREE.Vector3(...(cfg.gravity || [0, -9.81, 0]));
    this.g = g;
    for (const part of cfg.parts) {
      const chains = [];
      for (let c = 0; c < part.chains; c++) {
        const bones = []; for (let s = 0; ; s++) { const b = by[strip('C_' + part.name + '_' + c + '_' + s)]; if (!b) break; bones.push(b); }
        if (!bones.length) continue;
        const ch = { part, bones, restQ: bones.map(b => b.quaternion.clone()), axis: [], len: [], x: [], xp: [], tgt: [] };
        for (let i = 0; i < bones.length; i++) {
          const child = bones[i + 1]; const ax = child ? child.position.clone() : new THREE.Vector3(0, 1, 0);
          const L = child ? ax.length() : (part.tipLen || (ch.len[i - 1] || 0.05) / Math.max(1e-6, bones[i].scale.y));
          ch.axis.push(ax.normalize()); ch.len.push(L);
          ch.x.push(new THREE.Vector3()); ch.xp.push(new THREE.Vector3()); ch.tgt.push(new THREE.Vector3());
        }
        chains.push(ch); this.chains.push(ch);
      }
      // ring links between neighbouring chains (same segment), closed if the part is a tube (sleeve)
      for (let c = 0; c < chains.length; c++) {
        const d = part.closed ? (c + 1) % chains.length : c + 1; if (d >= chains.length || d === c) continue;
        const n = Math.min(chains[c].bones.length, chains[d].bones.length);
        for (let s = 0; s < n; s++) this.links.push({ a: chains[c], b: chains[d], s, rest: 0, part });
      }
    }
    for (const col of cfg.colliders || []) { const a = by[strip(col.a)], b = by[strip(col.b || col.a)]; if (a && b) this.colliders.push({ a, b, r: col.r, ta: col.ta || 0, tb: col.tb ?? 1, pa: new THREE.Vector3(), pb: new THREE.Vector3() }); }
    this.reset();
    this.links.forEach(l => { l.rest = l.a.x[l.s].distanceTo(l.b.x[l.s]); });
  }
  // rest-pose targets for the current animated parent pose
  targets(ch) {
    for (let i = 0; i < ch.bones.length; i++) ch.bones[i].quaternion.copy(ch.restQ[i]);
    ch.bones[0].updateMatrixWorld(true);
    ch.bones[0].getWorldPosition(ch.root = ch.root || new THREE.Vector3());
    const ws = ch.bones[0].getWorldScale(_b).x;
    for (let i = 0; i < ch.bones.length; i++) {
      const b = ch.bones[i];
      if (ch.bones[i + 1]) ch.bones[i + 1].getWorldPosition(ch.tgt[i]);
      else { b.getWorldQuaternion(_q); ch.tgt[i].copy(ch.axis[i]).applyQuaternion(_q).multiplyScalar(ch.len[i] * ws).add(b.getWorldPosition(_a)); }
    }
    ch.ws = ws;
  }
  updColliders() { for (const c of this.colliders) { c.a.getWorldPosition(_a); c.b.getWorldPosition(_b); c.pa.lerpVectors(_a, _b, c.ta); c.pb.lerpVectors(_a, _b, c.tb); } }
  reset() { for (const ch of this.chains) { this.targets(ch); for (let i = 0; i < ch.x.length; i++) { ch.x[i].copy(ch.tgt[i]); ch.xp[i].copy(ch.tgt[i]); } this.apply(ch); } }
  step(dt) {
    if (!this.enabled) return;
    this.updColliders();
    const it = this.cfg.iterations || 4;
    for (const ch of this.chains) {
      this.targets(ch); const p = ch.part; const damp = p.damping ?? 0.12;
      for (let i = 0; i < ch.x.length; i++) {      // Verlet
        const x = ch.x[i], xp = ch.xp[i];
        _v.subVectors(x, xp).multiplyScalar(1 - damp);
        const vmax = (p.maxSpeed || 6) * dt; if (_v.length() > vmax) _v.setLength(vmax);
        xp.copy(x); x.add(_v).addScaledVector(this.g, (p.gravity ?? 1) * dt * dt);
        // stiffness: pull toward the animated rest shape (stronger near the root)
        const k = 1 - Math.pow(1 - THREE.MathUtils.clamp((p.stiffness ?? 0.25) * (1 - 0.5 * i / ch.x.length) / this.strength, 0, 1), dt * 120);
        x.lerp(ch.tgt[i], k);
      }
    }
    for (let k = 0; k < it; k++) {
      for (const l of this.links) {             // ring links: keep the spread between chains (stretch <= maxStretch)
        const a = l.a.x[l.s], b = l.b.x[l.s]; _v.subVectors(b, a); const d = _v.length() || 1e-9;
        const lo = l.rest * (l.part.minStretch ?? 0.7), hi = l.rest * (l.part.maxStretch ?? 1.12);
        const t = d < lo ? lo : d > hi ? hi : d; if (t === d) continue;
        _v.multiplyScalar((d - t) / d * 0.5); a.add(_v); b.sub(_v);
      }
      for (const ch of this.chains) this.solveChain(ch);
    }
    for (const ch of this.chains) this.apply(ch);
  }
  solveChain(ch) {
    const p = ch.part; const cone = THREE.MathUtils.degToRad(p.maxDeg ?? 40); const cosC = Math.cos(cone);
    let prev = ch.root; let prevT = ch.root;
    for (let i = 0; i < ch.x.length; i++) {
      const x = ch.x[i];
      // no-rise (hem can never lift above its animated rest height)
      if (p.noRise) { const lim = ch.tgt[i].y + (p.noRise === true ? 0.01 : p.noRise); if (x.y > lim) x.y = lim; }
      // cone limit around the rest direction of this segment
      const rd = _b.subVectors(ch.tgt[i], prevT).normalize(); _v.subVectors(x, prev); let L = _v.length() || 1e-9; _v.divideScalar(L);
      const c0 = _v.dot(rd);
      if (c0 < cosC) { // rotate _v toward rd onto the cone
        const ax = _w.crossVectors(rd, _v); if (ax.lengthSq() < 1e-12) ax.set(1, 0, 0); ax.normalize();
        _v.copy(rd).applyAxisAngle(ax, cone);
      }
      // exact segment length
      const segL = ch.len[i] * ch.ws; x.copy(prev).addScaledVector(_v, segL);
      // colliders last: push out of capsules (after the length fix so nothing is left inside)
      for (const c of this.colliders) { const q = closestOnSeg(x, c.pa, c.pb, _a); _v.subVectors(x, q); const d = _v.length(); const r = c.r * ch.ws + (p.margin ?? 0.004);
        if (d < r) x.copy(q).addScaledVector(d > 1e-9 ? _v.divideScalar(d) : _v.set(0, 0, 1), r); }
      prev = x; prevT = ch.tgt[i];
    }
  }
  apply(ch) {
    const s = THREE.MathUtils.clamp(this.strength, 0, 1);
    for (let i = 0; i < ch.bones.length; i++) {
      const b = ch.bones[i]; b.quaternion.copy(ch.restQ[i]); b.updateMatrixWorld(true);
      b.getWorldPosition(_a); b.getWorldQuaternion(_q);
      const restDir = _b.copy(ch.axis[i]).applyQuaternion(_q).normalize();
      const want = _v.subVectors(ch.x[i], _a); if (want.lengthSq() < 1e-12) continue; want.normalize();
      _q2.setFromUnitVectors(restDir, want); if (s < 1) _q2.slerp(_q3.identity(), 1 - s);
      const pq = b.parent.getWorldQuaternion(_q3);
      // new world = delta * current world ; local = parent^-1 * new world
      const nw = _q2.multiply(_q); b.quaternion.copy(pq.invert().multiply(nw));
      b.updateMatrixWorld(true);
    }
  }
}

export function clothConfig(model) {
  let cfg = null; model.traverse(o => { if (!cfg && o.userData && o.userData.cloth) cfg = typeof o.userData.cloth === 'string' ? JSON.parse(o.userData.cloth) : o.userData.cloth; });
  return cfg;
}
// wraps the SpringSystem so cloth runs on the same fixed step and resets with it
export function attachCloth(model, springs, cfg = clothConfig(model)) {
  if (!cfg) return null;
  const cloth = new ClothSystem(model, cfg);
  const st = springs.step.bind(springs), rs = springs.reset.bind(springs);
  springs.step = dt => { st(dt); cloth.strength = Math.max(0.05, springs.strength); cloth.step(dt); };
  springs.reset = () => { rs(); cloth.reset(); };
  springs.cloth = cloth; if (typeof window !== 'undefined') window.__cloth = cloth;
  return cloth;
}
