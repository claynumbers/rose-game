// (rose-game copy: SpringSystem accepts an optional config 'setup'; see roster.json) 
// Real-time damped-spring secondary motion for jiggle + hair bones.
// Each spring bone owns a point mass at its tail. The rest target ("rigid-follow" tail) moves with the
// parent bone, so parent/body acceleration — from the dance or from the user dragging her — drives the mass.
// Mirrors the Blender bake (dance-01/scripts/04_jiggle_bake.py): freq/damping-ratio springs, damping on
// velocity relative to the target, gravity with rest-sag compensation, soft (tanh) swing clamp, gain, stretch.
import * as THREE from 'three';
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
const _m = new THREE.Matrix4();

export const DEFAULTS = {
  breast: { freq: 2.25, zeta: 0.11, maxDeg: 26, stretch: 0.05, gain: 1.3, gravity: 1, length: 0.138 },
  glute:  { freq: 2.6, zeta: 0.16, maxDeg: 20, stretch: 0.04, gain: 1.2, gravity: 1, length: 0.112 },
  hair:   [{ freq: 1.6, zeta: 0.45, maxDeg: 10 }, { freq: 1.3, zeta: 0.40, maxDeg: 14 }, { freq: 1.1, zeta: 0.35, maxDeg: 18 }],
};

class SpringBone {
  constructor(bone, p) {
    this.bone = bone; this.p = { ...p };
    this.restQ = bone.quaternion.clone(); this.restS = bone.scale.clone();
    const child = bone.children.find(c => c.isBone);
    bone.updateWorldMatrix(true, false);
    const ws = new THREE.Vector3(); bone.matrixWorld.decompose(_v1, _q1, ws);
    if (child) { this.axis = child.position.clone().normalize(); this.len = child.position.length() * ws.x; }
    else { this.axis = new THREE.Vector3(0, 1, 0); this.len = p.length || 0.1; }
    this.x = new THREE.Vector3(); this.v = new THREE.Vector3(); this.prevTarget = new THREE.Vector3();
    this.head = new THREE.Vector3(); this.target = new THREE.Vector3(); this.sag = new THREE.Vector3();
    this.colliders = []; this.parentRestQ = bone.parent.getWorldQuaternion(new THREE.Quaternion());
    this.maxSwing = 0;
  }
  get k() { return (2 * Math.PI * this.p.freq) ** 2; }
  get c() { return 2 * this.p.zeta * Math.sqrt(this.k); }
  computeTarget() {
    const b = this.bone;
    b.quaternion.copy(this.restQ); b.scale.copy(this.restS);
    b.updateWorldMatrix(false, true);
    b.matrixWorld.decompose(this.head, _q1, _v3);
    this.worldQ = _q1.clone();
    this.target.copy(this.axis).applyQuaternion(_q1).multiplyScalar(this.len).add(this.head);
  }
  reset() { this.computeTarget(); this.x.copy(this.target); this.v.set(0, 0, 0); this.prevTarget.copy(this.target); }
  step(dt, gravity) {
    this.computeTarget();
    const k = this.k, c = this.c;
    // target velocity -> damping relative to the rigid-follow target (material damping, not air drag)
    const vt = _v1.subVectors(this.target, this.prevTarget).divideScalar(dt);
    // gravity with rest-sag compensation that rotates with the parent (as in the Blender bake):
    // equilibrium == rigid target in the bind pose; leaning/turning the torso changes the sag direction
    const gs = this.p.gravity ?? 1;
    const pq = this.bone.parent.getWorldQuaternion(_q2).multiply(_q3.copy(this.parentRestQ).invert());
    const comp = _v3.set(0, 9.81 * gs / k, 0).applyQuaternion(pq);
    const a = _v2.subVectors(this.x, this.target).sub(comp).multiplyScalar(-k);
    a.y -= 9.81 * gs;
    a.addScaledVector(vt.sub(this.v).negate(), -c);
    this.v.addScaledVector(a, dt);
    this.x.addScaledVector(this.v, dt);
    this.prevTarget.copy(this.target);
    void gravity;
  }
  apply(strength) {
    // displayed tail = target + (sim - target) * gain * strength, soft-clamped swing, limited stretch
    const p = this.p, g = (p.gain ?? 1) * strength;
    const d0 = _v1.subVectors(this.target, this.head);
    const d = _v2.copy(this.x).sub(this.target).multiplyScalar(g).add(this.target).sub(this.head);
    for (const col of this.colliders) col.push(this.head, d, this.len);
    let L = d.length(); if (L < 1e-6) return;
    const ang = d0.angleTo(d), lim = THREE.MathUtils.degToRad(p.maxDeg);
    let dir = d.clone().normalize();
    if (ang > 1e-4) {
      const axis = _v3.crossVectors(d0, d).normalize();
      const na = lim * Math.tanh(ang / lim);
      dir = d0.clone().normalize().applyAxisAngle(axis, na);
      this.maxSwing = Math.max(this.maxSwing, THREE.MathUtils.radToDeg(na));
    }
    const st = p.stretch || 0; const dl = THREE.MathUtils.clamp(L, this.len * (1 - st), this.len * (1 + st));
    // rotation that maps rest dir -> new dir, applied in world, then back to parent-local
    _q2.setFromUnitVectors(d0.normalize(), dir);
    const worldQ = _q3.copy(_q2).multiply(this.worldQ);
    const parentQ = this.bone.parent.getWorldQuaternion(new THREE.Quaternion());
    this.bone.quaternion.copy(parentQ.invert().multiply(worldQ));
    if (st > 0) { const s = dl / this.len; this.bone.scale.set(this.restS.x / Math.sqrt(s), this.restS.y * s, this.restS.z / Math.sqrt(s)); }
    this.bone.updateWorldMatrix(false, true);
  }
}

// sphere collider attached to a bone (offset given in world space at bind time)
class Sphere {
  constructor(bone, worldCenter, radius) {
    this.bone = bone; this.r = radius;
    bone.updateWorldMatrix(true, false);
    this.local = bone.worldToLocal(worldCenter.clone());
    this.c = new THREE.Vector3();
  }
  push(head, d, len) {
    this.c.copy(this.local); this.bone.localToWorld(this.c);
    const tip = _v3.copy(head).add(d); const off = tip.sub(this.c); const L = off.length();
    if (L < this.r && L > 1e-6) { off.multiplyScalar(this.r / L); d.copy(this.c).add(off).sub(head).setLength(d.length()); }
  }
}

export class SpringSystem {
  // setup (optional, from roster.json "springs"): { strength, hairStrength, colliders:[{bone,offset,radius}], groups:[{kind:'jiggle'|'hair',bones:[...],params:{...}}] }
  // Without setup the original hard-coded Rose bone names are used (kept for reference/back-compat).
  constructor(root, params = DEFAULTS, setup = null) {
    this.strength = 1; this.hairStrength = 1; this.springs = []; this.enabled = true;
    const byName = n => { let f = null; root.traverse(o => { if (o.isBone && o.name === n) f = o; }); return f; };
    this.byName = byName;
    root.updateMatrixWorld(true);
    const wp = b => b.getWorldPosition(new THREE.Vector3());
    if (setup) {
      this.strength = setup.strength ?? 1; this.hairStrength = setup.hairStrength ?? 1;
      const sph = [];
      for (const c of setup.colliders || []) { const b = byName(c.bone); if (b) sph.push(new Sphere(b, wp(b).add(new THREE.Vector3(...(c.offset || [0, 0, 0]))), c.radius)); }
      this.missing = [];
      for (const g of setup.groups || []) for (const n of g.bones) {
        const b = byName(n); if (!b) { this.missing.push(n); continue; }
        const kind = g.kind === 'hair' ? 'hair' : 'jiggle';
        const s = Object.assign(new SpringBone(b, { ...DEFAULTS.breast, ...g.params }), { kind, group: g.label || kind });
        if (kind === 'hair' || g.colliders) s.colliders = sph;
        this.springs.push(s);
      }
      this.reset(); return;
    }
    for (const n of ['J_BreastL', 'J_BreastR']) { const b = byName(n); if (b) this.springs.push(Object.assign(new SpringBone(b, params.breast), { kind: 'jiggle' })); }
    for (const n of ['J_GluteL', 'J_GluteR']) { const b = byName(n); if (b) this.springs.push(Object.assign(new SpringBone(b, params.glute), { kind: 'jiggle' })); }
    const sph = [];
    const head = byName('Head'), sp2 = byName('Spine02'), sp1 = byName('Spine01'), pel = byName('Pelvis');
    if (head) sph.push(new Sphere(head, wp(head).add(new THREE.Vector3(-0.02, 0.06, 0)), 0.12));
    if (sp2) sph.push(new Sphere(sp2, wp(sp2).add(new THREE.Vector3(-0.04, 0.05, 0)), 0.17));
    if (sp1) sph.push(new Sphere(sp1, wp(sp1).add(new THREE.Vector3(-0.04, 0, 0)), 0.16));
    if (pel) sph.push(new Sphere(pel, wp(pel).add(new THREE.Vector3(-0.06, -0.02, 0)), 0.19));
    for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) {
      const b = byName(`H_${c}_${k}`); if (!b) continue;
      const hp = { ...params.hair[k], stretch: 0, gain: 1, gravity: 1, length: 0.26 };
      const s = Object.assign(new SpringBone(b, hp), { kind: 'hair' }); s.colliders = sph; this.springs.push(s);
    }
    this.reset();
  }
  reset() { for (const s of this.springs) s.reset(); }
  // one fixed sub-step; call after the animation mixer has posed the skeleton for this time
  step(dt) {
    // parents first (array order), so chain children see their parent's simulated pose
    for (const s of this.springs) { s.step(dt); s.apply(s.kind === 'hair' ? this.hairStrength * Math.min(1, this.strength) : this.strength); }
  }
  apply() {
    for (const s of this.springs) s.apply(s.kind === 'hair' ? this.hairStrength * Math.min(1, this.strength) : this.strength);
  }
  restore() { for (const s of this.springs) { s.bone.quaternion.copy(s.restQ); s.bone.scale.copy(s.restS); } }
  setBodyMode(mode) {
    for (const s of this.jiggle) {
      const base = s.baseMotion ??= { gain: s.p.gain ?? 1, maxDeg: s.p.maxDeg };
      const strong = mode === 'Strong';
      s.p.gain = base.gain * (mode === 'Off' ? 0 : strong ? 1.65 : 1);
      s.p.maxDeg = strong ? Math.min(34, base.maxDeg * 1.35) : base.maxDeg;
    }
  }
  get jiggle() { return this.springs.filter(s => s.kind === 'jiggle'); }
  setParam(kind, key, val) { for (const s of this.springs) if (s.kind === kind || (kind === 'breast' && s.bone.name.startsWith('J_Breast')) || (kind === 'glute' && s.bone.name.startsWith('J_Glute'))) s.p[key] = val; }
}
