import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import fs from 'fs';
THREE.TextureLoader.prototype.load = function(){ return new THREE.Texture(); };
const buf = fs.readFileSync(process.argv[2]);
const g = new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset+buf.byteLength), '');
g.updateMatrixWorld(true);
const out=[]; const seen=new Set();
g.traverse(o=>{ if(!o.isBone) return; const p=new THREE.Vector3(),q=new THREE.Quaternion(),s=new THREE.Vector3(); o.matrixWorld.decompose(p,q,s);
  out.push({name:o.name,uuid:o.uuid,parent:o.parent&&o.parent.isBone?o.parent.uuid:null,parentName:o.parent&&o.parent.isBone?o.parent.name:null,wp:p.toArray(),wq:q.toArray(),lp:o.position.toArray(),lq:o.quaternion.toArray(),ls:o.scale.toArray()});});
// dedupe: duplicate-named bones appear (rootx x3)
console.log(out.length, out.filter(b=>b.name==='rootx').length);
fs.writeFileSync(process.argv[3], JSON.stringify(out));
