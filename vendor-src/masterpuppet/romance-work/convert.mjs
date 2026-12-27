// MasterPuppet Romance Pack (Anima rig FBX, all clips) -> public/animations/masterpuppet-romance.glb
// Skeleton only (tiny invisible anchor mesh, no Anima body), bind pose as rest, metres, Y-up. Loop clips only.
// Also prints the pair geometry at frame 0 so the in-game offsets can be checked.
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import fs from 'fs';
THREE.TextureLoader.prototype.load = function () { return new THREE.Texture(); };
globalThis.FileReader = class { readAsArrayBuffer(b) { b.arrayBuffer().then(r => { this.result = r; this.onloadend && this.onloadend(); }); } readAsDataURL(b) { b.arrayBuffer().then(r => { this.result = 'data:' + (b.type || 'application/octet-stream') + ';base64,' + Buffer.from(r).toString('base64'); this.onloadend && this.onloadend(); }); } };
const [IN, OUT] = process.argv.slice(2);
const buf = fs.readFileSync(IN);
const g = new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
let body = null; g.traverse(o => { if (o.isSkinnedMesh && o.name === 'Body') body = o; });
const sk = body.skeleton;
// rename nested duplicates (helper leaves) so every bone name is unique; tracks bind to the outer (real) bone
const seen = new Map(); g.traverse(o => { if (!o.isBone) return; const n = seen.get(o.name) || 0; if (n) o.name = o.name + '_dup' + n; seen.set(o.name.replace(/_dup\d+$/, ''), n + 1); });
// bind pose as rest
g.updateMatrixWorld(true); sk.pose(); g.updateMatrixWorld(true);
const armature = g.getObjectByName('Armature');
const rootBone = armature.children.find(c => c.isBone);
const P = n => g.getObjectByName(n).getWorldPosition(new THREE.Vector3());
const sc = 1 / Math.max(1e-6, P('headx').y - Math.min(P('footl').y, P('footr').y));
console.log('bind: pelvis', P('pelvis').toArray().map(v => v.toFixed(1)), 'head', P('headx').toArray().map(v => v.toFixed(1)), 'footl', P('footl').toArray().map(v => v.toFixed(1)), 'toes_01l', P('toes_01l').toArray().map(v => v.toFixed(1)));
const toeDir = P('toes_01l').sub(P('footl')); toeDir.y = 0; toeDir.normalize(); console.log('facing (toe dir)', toeDir.toArray().map(v => v.toFixed(2)));
// export scene: Group(scale .01 metres) > Armature (world transform baked) > bones
const root = new THREE.Group(); root.name = 'Romance';
const holder = new THREE.Group(); holder.name = 'ArmatureRoot';
armature.updateMatrixWorld(true); armature.matrixWorld.decompose(holder.position, holder.quaternion, holder.scale);
holder.position.multiplyScalar(0.01); holder.scale.multiplyScalar(0.01);
holder.add(rootBone); root.add(holder);
const bones = []; rootBone.traverse(o => { if (o.isBone) bones.push(o); });
const geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
geo.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Array(12).fill(0), 4));
geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4));
const anchor = new THREE.SkinnedMesh(geo, new THREE.MeshBasicMaterial({ visible: false })); anchor.name = 'SkeletonAnchor'; anchor.frustumCulled = false;
holder.add(anchor); root.updateMatrixWorld(true); anchor.bind(new THREE.Skeleton(bones));
const names = new Set(bones.map(b => b.name));
const want = g.animations.filter(a => /_Loop\d$/.test(a.name));
const clips = want.map(a => { const c = a.clone(); c.tracks = c.tracks.filter(t => { const [b, prop] = t.name.split('.'); return names.has(b) && (prop === 'quaternion' || (prop === 'position' && b === 'pelvis')); }); return c; });
console.log('clips', clips.length, clips.map(c => c.name + ':' + c.tracks.length).join(' '));
// pair geometry at t=0 (male shifted -0.3 m along facing, as the pack readme says)
const scene = new THREE.Scene(); scene.add(root); root.updateMatrixWorld(true);
const rest = new Map(); bones.forEach(b => rest.set(b, [b.position.clone(), b.quaternion.clone()]));
const mixer = new THREE.AnimationMixer(root);
const sample = (clip, t) => { bones.forEach(b => { const [p, q] = rest.get(b); b.position.copy(p); b.quaternion.copy(q); }); mixer.stopAllAction(); const ac = mixer.clipAction(clip); ac.reset().play(); mixer.setTime(t); root.updateMatrixWorld(true);
  const w = n => root.getObjectByName(n).getWorldPosition(new THREE.Vector3()); return { pelvis: w('pelvis'), head: w('headx'), handl: w('handl'), handr: w('handr'), footl: w('footl') }; };
const pairs = {};
for (const c of clips) { const m = c.name.match(/^(Female|Male)_(.+)$/); (pairs[m[2]] ??= {})[m[1]] = c; }
const geom = {};
for (const [k, p] of Object.entries(pairs)) { if (!p.Female || !p.Male) { console.log('unpaired', k); continue; }
  const F = sample(p.Female, 0), M = sample(p.Male, 0), off = toeDir.clone().multiplyScalar(-0.3);
  for (const v of Object.values(M)) v.add(off);
  const d = F.pelvis.distanceTo(M.pelvis);
  geom[k] = { pelvisDist: +d.toFixed(3), Fpelvis: F.pelvis.toArray().map(v => +v.toFixed(2)), Mpelvis: M.pelvis.toArray().map(v => +v.toFixed(2)), Fhead: F.head.toArray().map(v => +v.toFixed(2)), Mhead: M.head.toArray().map(v => +v.toFixed(2)) };
  console.log(k.padEnd(24), JSON.stringify(geom[k])); }
fs.writeFileSync('pair-geometry.json', JSON.stringify({ facing: toeDir.toArray(), geom }, null, 1));
bones.forEach(b => { const [p, q] = rest.get(b); b.position.copy(p); b.quaternion.copy(q); }); mixer.stopAllAction(); mixer.uncacheRoot(root); root.updateMatrixWorld(true);
new GLTFExporter().parse(scene, res => { fs.writeFileSync(OUT, Buffer.from(res)); console.log('wrote', OUT, res.byteLength); }, e => { console.error('export error', e); process.exit(1); }, { binary: true, animations: clips, onlyVisible: false });
