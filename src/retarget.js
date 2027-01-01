// Runtime humanoid retargeter: samples a source clip on a source skeleton and bakes a new AnimationClip for a
// target skeleton using world-space delta transfer (same method as the Blender retarget used for Rose's dances):
//   R_T(f) = F * (R_S(f) * R_S_rest^-1) * F^-1 * ALIGN     (F = source-facing -> target-facing yaw)
// Bones are matched by *role* (hips, spine, L.arm, ...). Roles are auto-detected from bone names
// (public/data/bonemap-presets.json) and can be overridden per character with retarget.boneMap in roster.json.
import * as THREE from 'three';

const CHILD_ROLE = { shoulder: 'arm', arm: 'forearm', forearm: 'hand', upleg: 'leg', leg: 'foot', foot: 'toe' };
const norm = n => n.toLowerCase().replace(/^mixamorig[:_]?/, '').replace(/[^a-z0-9]/g, '');
export const FACING = { '+X': new THREE.Vector3(1, 0, 0), '-X': new THREE.Vector3(-1, 0, 0), '+Z': new THREE.Vector3(0, 0, 1), '-Z': new THREE.Vector3(0, 0, -1) };
export const FACING_YAW = { '+Z': 0, '-Z': Math.PI, '+X': -Math.PI / 2, '-X': Math.PI / 2 };   // holder yaw that makes the model face +Z

// bone-origin -> body-surface distance (m at 1.75 m height), for ground contact of lying / sitting poses
export const BONE_RADIUS = { hips: 0.11, spine: 0.10, spine1: 0.11, spine2: 0.11, neck: 0.05, head: 0.10, shoulder: 0.05, arm: 0.05, forearm: 0.04, hand: 0.03, upleg: 0.09, leg: 0.06, foot: 0.05, toe: 0.03 };
export const radiusOf = (role, scale) => (BONE_RADIUS[role.replace(/^[LR]\./, '')] ?? 0.04) * scale;

export function listBones(root) { const out = []; root.traverse(o => { if (o.isBone) out.push(o); }); return out; }

// returns { role: Bone }
export function detectRoles(root, presets, overrides = {}) {
  const bones = listBones(root), byNorm = new Map(), byName = new Map();
  for (const b of bones) { byName.set(b.name, b); const k = norm(b.name); if (!byNorm.has(k)) byNorm.set(k, b); }
  const map = {};
  for (const [role, aliases] of Object.entries(presets.center)) for (const a of aliases) if (byNorm.has(a)) { map[role] = byNorm.get(a); break; }
  for (const side of ['L', 'R']) for (const [role, aliases] of Object.entries(presets.sided)) {
    outer: for (const a of aliases) for (const w of presets.sideWords[side]) for (const k of [w + a, a + w]) if (byNorm.has(k)) { map[side + '.' + role] = byNorm.get(k); break outer; }
  }
  for (const [role, name] of Object.entries(overrides)) { const b = byName.get(name) || byNorm.get(norm(name)); if (b) map[role] = b; else console.warn('boneMap: bone not found', role, name); }
  return map;
}

// Snapshot of a rig in its rest pose (call before any animation has touched it).
export function captureRest(root) {
  root.updateMatrixWorld(true);
  const rest = new Map();
  root.traverse(o => {
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); o.matrixWorld.decompose(p, q, s);
    rest.set(o, { wp: p, wq: q, ws: s, lp: o.position.clone(), lq: o.quaternion.clone(), ls: o.scale.clone() });
  });
  return rest;
}

// src/tgt: { root, rest (captureRest), roles (detectRoles), facing: Vector3 }
// opts: { fps, name, armAbductDeg, skip: RegExp (bone names that get no track) }
export function retargetClip(src, srcClip, tgt, opts = {}) {
  const fps = opts.fps || 30, skip = opts.skip || /^(J_|H_|EyeBall)/;
  const F = new THREE.Quaternion().setFromUnitVectors(src.facing, tgt.facing), Fi = F.clone().invert();
  const bones = listBones(tgt.root);
  const tRoleOf = new Map(Object.entries(tgt.roles).map(([r, b]) => [b, r]));
  const sRole = src.roles;
  const sub = (a, b) => a.clone().sub(b);
  const align = new Map();
  for (const b of bones) {
    const role = tRoleOf.get(b); if (!role || !sRole[role]) continue;
    const R = tgt.rest.get(b); let C = new THREE.Quaternion();
    const [side, kind] = role.includes('.') ? role.split('.') : [null, null];
    if (kind && CHILD_ROLE[kind]) {
      const cr = side + '.' + CHILD_ROLE[kind], tc = tgt.roles[cr], sc = sRole[cr];
      if (tc && sc) {
        const dT = sub(tgt.rest.get(tc).wp, R.wp).normalize();
        const dS = sub(src.rest.get(sc).wp, src.rest.get(sRole[role]).wp).applyQuaternion(F).normalize();
        C = new THREE.Quaternion().setFromUnitVectors(dT, dS);
      }
    }
    align.set(b, C.multiply(R.wq.clone()));
  }
  const leg = (rest, roles) => { const a = roles['L.upleg'], b = roles['L.foot']; return a && b ? Math.abs(rest.get(a).wp.y - rest.get(b).wp.y) : 1; };
  const ratio = leg(tgt.rest, tgt.roles) / leg(src.rest, src.roles);
  const sHip = sRole.hips, tHip = tgt.roles.hips;
  const mixer = new THREE.AnimationMixer(src.root); const action=mixer.clipAction(srcClip);
  if(opts.once){action.setLoop(THREE.LoopOnce,1);action.clampWhenFinished=true}
  action.play();
  const N = Math.max(2, Math.ceil(srcClip.duration * fps) + 1), times = new Float32Array(N);
  const arrs = new Map(), prevQ = new Map(), hipLocal = [], hipD = [];
  const P = new THREE.Vector3(), Qt = new THREE.Quaternion(), S = new THREE.Vector3();
  const spine2B = tgt.roles.spine2;
  let gSum = 0, gScale = 1;   // ground contact of the source clip (lowest body-surface point, averaged over frames)
  if (opts.ground && sRole.head) { src.root.updateMatrixWorld(true); gScale = Math.max(0.5, src.rest.get(sRole.head).wp.y * 1.08 / 1.75); }
  for (let f = 0; f < N; f++) {
    const t = Math.min(srcClip.duration, f / fps); times[f] = t; mixer.setTime(t); src.root.updateMatrixWorld(true);
    const sq = {}; let sHipP = null;
    let gMin = 1e9;
    for (const [role, b] of Object.entries(sRole)) { b.matrixWorld.decompose(P, Qt, S); sq[role] = Qt.clone(); if (role === 'hips') sHipP = P.clone(); if (opts.ground) gMin = Math.min(gMin, P.y - radiusOf(role, gScale)); }
    if (opts.ground) gSum += gMin;
    const wq = new Map();
    for (const b of bones) {
      const R = tgt.rest.get(b), par = b.parent, pRest = par && tgt.rest.get(par);
      const pQ = par ? (wq.get(par) || pRest.wq) : new THREE.Quaternion();
      const role = tRoleOf.get(b); let Rw;
      if (role && sq[role] && align.has(b)) {
        Rw = F.clone().multiply(sq[role].clone().multiply(src.rest.get(sRole[role]).wq.clone().invert())).multiply(Fi).multiply(align.get(b));
        if (opts.armAbductDeg && role.endsWith('.arm') && spine2B && wq.has(spine2B)) {
          const fw = tgt.facing.clone().applyQuaternion(wq.get(spine2B).clone().multiply(tgt.rest.get(spine2B).wq.clone().invert()));
          Rw = new THREE.Quaternion().setFromAxisAngle(fw, THREE.MathUtils.degToRad(opts.armAbductDeg) * (role[0] === 'L' ? 1 : -1)).multiply(Rw);
        }
      } else Rw = pQ.clone().multiply(R.lq);
      wq.set(b, Rw);
      if (skip.test(b.name)) continue;
      let local = pQ.clone().invert().multiply(Rw);
      const pv = prevQ.get(b); if (pv && pv.dot(local) < 0) local.set(-local.x, -local.y, -local.z, -local.w);
      prevQ.set(b, local);
      let arr = arrs.get(b); if (!arr) { arr = new Float32Array(N * 4); arrs.set(b, arr); }
      local.toArray(arr, f * 4);
      if (b === tHip && sHip) {
        hipD.push(sub(sHipP, src.rest.get(sHip).wp).applyQuaternion(F).multiplyScalar(ratio));
        hipLocal.push({ pQ: pQ.clone(), pRest });
      }
    }
  }
  mixer.stopAllAction(); mixer.uncacheRoot(src.root); mixer.uncacheClip(srcClip);
  const tracks = [];
  for (const [b, arr] of arrs) tracks.push(new THREE.QuaternionKeyframeTrack(b.name + '.quaternion', times, arr));
  if (hipD.length) {
    const d0 = hipD[0], dN = hipD[N - 1], pos = new Float32Array(N * 3), R = tgt.rest.get(tHip);
    for (let f = 0; f < N; f++) {
      const u = f / (N - 1), d = hipD[f].clone();
      d.x -= (dN.x - d0.x) * u; d.z -= (dN.z - d0.z) * u;
      if (opts.inPlace !== false) { /* keep sway, drop drift only */ }
      const w = R.wp.clone().add(d), { pQ, pRest } = hipLocal[f];
      const Mp = new THREE.Matrix4().compose(pRest ? pRest.wp : new THREE.Vector3(), pQ, pRest ? pRest.ws : new THREE.Vector3(1, 1, 1));
      w.applyMatrix4(Mp.invert()).toArray(pos, f * 3);
    }
    tracks.push(new THREE.VectorKeyframeTrack(tHip.name + '.position', times, pos));
  }
  const out = new THREE.AnimationClip(opts.name || srcClip.name, srcClip.duration, tracks);
  if (opts.ground) out.userData = { groundSrc: gSum / N, ratio };   // consumed by groundFit()
  return out;
}

// Keep the source's ground contact on a retargeted clip: sample the target pose, find its lowest body-surface point and raise/lower the
// hips track so it matches (source lowest point * leg ratio). Without this the different proportions sink lying characters into the floor / float them.
// body-surface sample vertices (skin/body meshes only: hair cards, lashes, eyes, cloth/dress/latex hang through the floor when lying) for ground contact
const SPRING_BONE = /^(H_|hair)/i;
const NOT_BODY = /hair|lash|brow|eye|tear|teeth|mouth|socket|face|latex|dress|cloth/i;
export function groundSamples(model, maxPts = 1500) {
  const meshes = []; model.traverse(o => { if (o.isSkinnedMesh && o.geometry?.attributes?.position && !NOT_BODY.test((o.material?.name || '') + ' ' + o.name)) meshes.push(o); });
  const total = meshes.reduce((n, m) => n + m.geometry.attributes.position.count, 0); if (!total) return null;
  const stride = Math.max(1, Math.floor(total / maxPts));
  return meshes.map(mesh => { const idx = [], g = mesh.geometry.attributes, bn = mesh.skeleton.bones;
    for (let i = 0; i < g.position.count; i += stride) { let bi = 0, bw = -1; if (g.skinIndex) for (let k = 0; k < 4; k++) { const w = g.skinWeight.getComponent(i, k); if (w > bw) { bw = w; bi = g.skinIndex.getComponent(i, k); } }
      if (!SPRING_BONE.test(bn[bi]?.name || '')) idx.push(i); }   // skip vertices driven by hair-tip bones: they hang through the floor
    return { mesh, idx }; });
}
export function groundFit(model, roles, scale, root, clip, samples) {
  const u = clip.userData; if (!u || u.groundSrc === undefined || !roles.hips) return 0;
  const hips = roles.hips, tr = clip.tracks.find(t => t.name === hips.name + '.position'); if (!tr) return 0;
  const rb = Object.entries(roles).map(([role, b]) => [b, radiusOf(role, scale)]);
  root.updateMatrixWorld(true);
  const mx = new THREE.AnimationMixer(model); mx.clipAction(clip).play();
  const P = new THREE.Vector3(); let sum = 0; const K = 6;
  for (let i = 0; i < K; i++) {
    mx.setTime(clip.duration * i / K); root.updateMatrixWorld(true);
    root.getWorldPosition(P); const y0 = P.y; let m = 1e9;
    if (samples) { for (const { mesh, idx } of samples) { mesh.skeleton.update(); for (const j of idx) { mesh.getVertexPosition(j, P); P.applyMatrix4(mesh.matrixWorld); if (P.y - y0 < m) m = P.y - y0; } } }
    else for (const [b, r] of rb) { b.getWorldPosition(P); if (P.y - y0 - r < m) m = P.y - y0 - r; }
    sum += m;
  }
  mx.stopAllAction(); mx.uncacheRoot(model); mx.uncacheClip(clip); root.updateMatrixWorld(true);
  const dy = u.groundSrc * u.ratio - sum / K;   // metres to raise the hips (world up)
  if (Math.abs(dy) < 1e-4) return 0;
  const par = hips.parent, up = new THREE.Vector3(0, dy, 0);
  if (par) { par.updateWorldMatrix(true, false); const a = par.worldToLocal(root.localToWorld(new THREE.Vector3())), b = par.worldToLocal(root.localToWorld(up.clone())); up.copy(b.sub(a)); }
  const v = tr.values; for (let i = 0; i < v.length; i += 3) { v[i] += up.x; v[i + 1] += up.y; v[i + 2] += up.z; }
  return dy;
}
