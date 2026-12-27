import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import fs from 'fs';
THREE.TextureLoader.prototype.load = function () { return new THREE.Texture(); };
const load = p => { const buf = fs.readFileSync(p); return new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), ''); };
const D = process.argv[2];
for (const f of ['Tpose/Tpose.fbx', 'Male/Male_Standing_Lotus_Loop0.fbx']) { const g = load(D + '/' + f); const a = g.animations[0];
  console.log('##', f, [...new Set(a.tracks.map(t => t.name))].slice(0, 60).join(' ')); }
// Anima pack: any Pose/Tpose-like clip names?
