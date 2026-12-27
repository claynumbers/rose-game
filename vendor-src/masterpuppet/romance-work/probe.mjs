import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import fs from 'fs';
THREE.TextureLoader.prototype.load = function () { return new THREE.Texture(); };
const buf = fs.readFileSync(process.argv[2]);
const g = new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
let body; g.traverse(o => { if (o.isSkinnedMesh && o.name === 'Body') body = o; });
const rb = body.skeleton.bones[0]; let r = rb; while (r.parent && r.parent.isBone) r = r.parent;
console.log('root bone', r.name, 'parent', r.parent.type, r.parent.name, 'parent q', r.parent.quaternion.toArray().map(v=>v.toFixed(3)), 'g q', g.quaternion.toArray().map(v=>v.toFixed(3)), 'body parent', body.parent.name, body.parent.type);
console.log('skeleton bones', body.skeleton.bones.length, body.skeleton.bones.slice(0,5).map(b=>b.name));
const W = n => { let f; g.traverse(o => { if (!f && o.isBone && o.name === n) f = o; }); return f.getWorldPosition(new THREE.Vector3()).toArray().map(v => +v.toFixed(1)); };
const mixer = new THREE.AnimationMixer(g);
for (const nm of ['Female_Standing_Lotus_Loop0', 'Male_Standing_Lotus_Loop0', 'Female_Resting_Cowgirl_Loop0', 'Male_Resting_Cowgirl_Loop0']) {
  mixer.stopAllAction(); const a = mixer.clipAction(g.animations.find(x => x.name === nm)); a.reset().play(); mixer.setTime(0.01); g.updateMatrixWorld(true);
  console.log(nm, 'pelvis', W('pelvis'), 'head', W('headx'), 'footl', W('footl'), 'toes', W('toes_01l'), 'handl', W('handl'));
}
