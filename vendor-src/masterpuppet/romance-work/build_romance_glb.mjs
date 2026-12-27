// MasterPuppet "Romance Pack" -> public/animations/masterpuppet-romance.glb
// Source: "Romance Pack[FBX]" (per-clip FBX on the pack's own Unity humanoid rig, Starter-Assets bone names) + its Tpose.fbx,
// which carries the full rig (local rest position/rotation for every bone) as a 1-frame clip. We rebuild that skeleton
// (T-pose rest, cm under a 0.01 group, faces +Z, character-left = +X) and attach every *_Loop clip (quaternions + Hips.position).
// Pair layout from the pack readme: the partner playing the Male_* clip stands 0.3 m behind along the shared forward axis.
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import fs from 'fs';
import path from 'path';
THREE.TextureLoader.prototype.load = function () { return new THREE.Texture(); };
globalThis.FileReader = class { readAsArrayBuffer(b) { b.arrayBuffer().then(r => { this.result = r; this.onloadend && this.onloadend(); }); } readAsDataURL(b) { b.arrayBuffer().then(r => { this.result = 'data:' + (b.type || 'application/octet-stream') + ';base64,' + Buffer.from(r).toString('base64'); this.onloadend && this.onloadend(); }); } };
const [DIR, OUT] = process.argv.slice(2);
const load = p => { const buf = fs.readFileSync(p); return new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), ''); };
const tp = load(path.join(DIR, 'Tpose/Tpose.fbx')).animations[0];
const T = {}; for (const t of tp.tracks) { const [b, p] = t.name.split('.'); (T[b] ??= {})[p] = Array.from(t.values.slice(0, p === 'quaternion' ? 4 : 3)); }
const PAR = { Hips: 'Skeleton', Spine: 'Hips', Chest: 'Spine', UpperChest: 'Chest', Neck: 'UpperChest', Head: 'Neck', Neck_Twist_A: 'Neck', Jaw: 'Head', Left_Eye: 'Head', Right_Eye: 'Head' };
for (const S of ['Left', 'Right']) {
  PAR[S + '_UpperLeg'] = 'Hips'; PAR[S + '_LowerLeg'] = S + '_UpperLeg'; PAR[S + '_Foot'] = S + '_LowerLeg'; PAR[S + '_Toes'] = S + '_Foot'; PAR[S + '_ToesEnd'] = S + '_Toes';
  PAR[S + '_Shoulder'] = 'UpperChest'; PAR[S + '_UpperArm'] = S + '_Shoulder'; PAR[S + '_LowerArm'] = S + '_UpperArm'; PAR[S + '_Hand'] = S + '_LowerArm';
  for (const F of ['Index', 'Middle', 'Pinky', 'Ring', 'Thumb']) { const b = S + '_' + F; PAR[b + 'Proximal'] = S + '_Hand'; PAR[b + 'Intermediate'] = b + 'Proximal'; PAR[b + 'Distal'] = b + 'Intermediate'; PAR[b + 'DistalEnd'] = b + 'Distal'; }
}
const bones = {}, list = [];
const mk = n => { if (bones[n]) return bones[n]; const b = new THREE.Bone(); b.name = n; const v = T[n]; if (v) { b.position.fromArray(v.position); b.quaternion.fromArray(v.quaternion).normalize(); } bones[n] = b; list.push(b); if (PAR[n]) mk(PAR[n]).add(b); return b; };
for (const n of Object.keys(PAR)) { if (!T[n]) throw new Error('no tpose data for ' + n); mk(n); }
const root = new THREE.Group(); root.name = 'RomanceRig'; root.scale.setScalar(0.01); root.add(bones.Skeleton);
root.updateMatrixWorld(true);
const W = n => bones[n].getWorldPosition(new THREE.Vector3()).toArray().map(v => +v.toFixed(3));
console.log('T-pose (m): hips', W('Hips'), 'head', W('Head'), 'L.foot', W('Left_Foot'), 'L.toes', W('Left_Toes'), 'L.hand', W('Left_Hand'), 'R.hand', W('Right_Hand'));
const geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 90, 0, 1, 90, 0, 0, 91, 0], 3));
geo.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Array(12).fill(0), 4));
geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4));
const anchor = new THREE.SkinnedMesh(geo, new THREE.MeshBasicMaterial({ visible: false })); anchor.name = 'SkeletonAnchor'; anchor.frustumCulled = false;
root.add(anchor); root.updateMatrixWorld(true); anchor.bind(new THREE.Skeleton(list.filter(b => b.name !== 'Skeleton')));
const clips = [];
for (const side of ['Female', 'Male']) for (const f of fs.readdirSync(path.join(DIR, side)).filter(f => /_Loop\d\.fbx$/.test(f)).sort()) {
  const c = load(path.join(DIR, side, f)).animations[0];
  c.tracks = c.tracks.filter(t => { const [b, p] = t.name.split('.'); return bones[b] && (p === 'quaternion' || (p === 'position' && b === 'Hips')); });
  c.name = f.replace(/\.fbx$/, ''); clips.push(c);
}
console.log('clips', clips.length, clips.map(c => c.name + ':' + c.tracks.length + ':' + c.duration.toFixed(2)).join(' '));
const scene = new THREE.Scene(); scene.add(root);
const rest = new Map(list.map(b => [b, [b.position.clone(), b.quaternion.clone()]]));
const mixer = new THREE.AnimationMixer(root);
const pose = (clip, t) => { for (const [b, [p, q]] of rest) { b.position.copy(p); b.quaternion.copy(q); } mixer.stopAllAction(); mixer.clipAction(clip).reset().play(); mixer.setTime(t); root.updateMatrixWorld(true);
  const o = {}; for (const n of ['Hips', 'Head', 'Left_Hand', 'Right_Hand', 'Left_Foot', 'Right_Foot', 'Left_Toes']) o[n] = bones[n].getWorldPosition(new THREE.Vector3()); return o; };
const report = {};
const pairs = {}; for (const c of clips) { const m = c.name.match(/^(Female|Male)_(.+)$/); (pairs[m[2]] ??= {})[m[1]] = c; }
const r2 = v => v.toArray().map(x => +x.toFixed(2));
for (const [k, p] of Object.entries(pairs)) {
  const F = pose(p.Female, 0), M = pose(p.Male, 0); for (const v of Object.values(M)) v.z -= 0.3;
  const fwd = o => { const d = o.Left_Toes.clone().sub(o.Left_Foot); d.y = 0; return r2(d.normalize()); };
  report[k] = { hipsDist: +F.Hips.distanceTo(M.Hips).toFixed(3), F_hips: r2(F.Hips), M_hips: r2(M.Hips), F_head: r2(F.Head), M_head: r2(M.Head), F_toeDir: fwd(F), M_toeDir: fwd(M) };
  console.log(k.padEnd(22), JSON.stringify(report[k]));
}
fs.writeFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), 'pair-geometry.json'), JSON.stringify(report, null, 1));
for (const [b, [p, q]] of rest) { b.position.copy(p); b.quaternion.copy(q); } mixer.stopAllAction(); mixer.uncacheRoot(root); root.updateMatrixWorld(true);
new GLTFExporter().parse(scene, res => { fs.writeFileSync(OUT, Buffer.from(res)); console.log('wrote', OUT, res.byteLength); }, e => { console.error('export error', e); process.exit(1); }, { binary: true, animations: clips, onlyVisible: false });
