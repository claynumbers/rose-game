import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import fs from 'fs';
THREE.TextureLoader.prototype.load = function () { return new THREE.Texture(); };
const load = p => { const buf = fs.readFileSync(p); return new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), ''); };
const D = process.argv[2];
for (const f of ['Tpose/Tpose.fbx', 'Male/Male_Standing_Lotus_Loop0.fbx', 'Female/Female_Standing_Lotus_Loop0.fbx']) {
  const g = load(D + '/' + f); g.updateMatrixWorld(true);
  const bones = []; g.traverse(o => { if (o.isBone) bones.push(o); });
  const meshes = []; g.traverse(o => { if (o.isMesh) meshes.push(o.name); });
  const W = o => o.getWorldPosition(new THREE.Vector3()).toArray().map(v => +v.toFixed(2));
  const by = n => bones.find(b => b.name.toLowerCase().includes(n));
  console.log('##', f, 'bones', bones.length, 'meshes', meshes.join(','), 'anims', g.animations.map(a => a.name + ':' + a.duration.toFixed(2) + ':' + a.tracks.length).join(' '), 'gq', g.quaternion.toArray().map(v => v.toFixed(2)));
  console.log(bones.map(b => b.name).join(' '));
  for (const n of ['hips', 'head', 'leftfoot', 'lefttoe', 'lefthand']) { const b = by(n); if (b) console.log('  rest', n, b.name, W(b)); }
  if (g.animations[0]) { const m = new THREE.AnimationMixer(g); m.clipAction(g.animations[0]).play(); m.setTime(0.01); g.updateMatrixWorld(true);
    for (const n of ['hips', 'head', 'leftfoot', 'lefttoe', 'lefthand']) { const b = by(n); if (b) console.log('  anim', n, W(b)); } }
}
