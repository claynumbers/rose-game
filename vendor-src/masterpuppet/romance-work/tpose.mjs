import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import fs from 'fs';
THREE.TextureLoader.prototype.load = function () { return new THREE.Texture(); };
const load = p => { const buf = fs.readFileSync(p); return new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), ''); };
const D = process.argv[2];
const a = load(D + '/Tpose/Tpose.fbx').animations[0];
const T = {}; for (const t of a.tracks) { const [b, p] = t.name.split('.'); (T[b] ??= {})[p] = Array.from(t.values.slice(0, p === 'quaternion' ? 4 : 3)).map(v => +v.toFixed(4)); }
fs.writeFileSync('tpose.json', JSON.stringify(T, null, 0));
for (const [b, v] of Object.entries(T)) console.log(b.padEnd(26), 'p', JSON.stringify(v.position), 'q', JSON.stringify(v.quaternion), 's', JSON.stringify(v.scale));
const m = load(D + '/Male/Male_Standing_Lotus_Loop0.fbx').animations[0];
const hp = m.tracks.find(t => t.name === 'Hips.position'); console.log('male hips pos', hp.times.length, Array.from(hp.values.slice(0, 6)));
const f = load(D + '/Female/Female_Standing_Lotus_Loop0.fbx').animations[0];
const fp = f.tracks.find(t => t.name === 'Hips.position'); console.log('female hips pos', Array.from(fp.values.slice(0, 6)));
