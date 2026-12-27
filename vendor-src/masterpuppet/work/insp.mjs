import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import fs from 'fs';
THREE.TextureLoader.prototype.load = function(){ return new THREE.Texture(); };
const buf = fs.readFileSync(process.argv[2]);
const g = new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset+buf.byteLength), '');
g.updateMatrixWorld(true);
console.log('animations', g.animations.length);
g.traverse(o => {
  if (o.isBone || o.isSkinnedMesh || o.isMesh || o.type==='Group'||o.type==='Object3D') {
    const p=new THREE.Vector3(); o.getWorldPosition(p);
    console.log(o.type.padEnd(11), (o.parent? o.parent.name:'-').padEnd(14), o.name.padEnd(22), p.toArray().map(v=>v.toFixed(3)).join(','), 'scale', o.scale.x.toFixed(3));
  }
});
