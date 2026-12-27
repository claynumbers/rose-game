import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import fs from 'fs';
globalThis.FileReader = class { readAsArrayBuffer(b){ b.arrayBuffer().then(r=>{ this.result=r; this.onloadend&&this.onloadend(); }); } readAsDataURL(b){ b.arrayBuffer().then(r=>{ this.result='data:'+(b.type||'application/octet-stream')+';base64,'+Buffer.from(r).toString('base64'); this.onloadend&&this.onloadend(); }); } };
const J = JSON.parse(fs.readFileSync(process.argv[2]));
// canonical T-pose, three space (character faces +Z, character-left = +X). rest offsets are local; all rest rotations identity.
const R = { hips:[0,0.988,0], spine:[0,0.139,0], chest:[0,0.124,0], upper:[0,0.1015,0], neck:[0,0.129,0], head:[0,0.041,0] };
const spec = [
 ['mixamorigHips',null,[0,0.988,0]],['mixamorigSpine','mixamorigHips',[0,0.139,0]],['mixamorigSpine1','mixamorigSpine',[0,0.124,0]],['mixamorigSpine2','mixamorigSpine1',[0,0.1015,0]],
 ['mixamorigNeck','mixamorigSpine2',[0,0.129,0]],['mixamorigHead','mixamorigNeck',[0,0.041,0]],['mixamorigHeadTop_End','mixamorigHead',[0,0.17,0]],
];
for (const [S,sg] of [['Left',1],['Right',-1]]) {
  spec.push([`mixamorig${S}Shoulder`,'mixamorigSpine2',[sg*0.04,0.0764,0]],[`mixamorig${S}Arm`,`mixamorig${S}Shoulder`,[sg*0.107,0,0]],[`mixamorig${S}ForeArm`,`mixamorig${S}Arm`,[sg*0.271,0,0]],[`mixamorig${S}Hand`,`mixamorig${S}ForeArm`,[sg*0.226,0,0]],[`mixamorig${S}HandMiddle1`,`mixamorig${S}Hand`,[sg*0.09,0,0]],
    [`mixamorig${S}UpLeg`,'mixamorigHips',[sg*0.085,-0.049,0]],[`mixamorig${S}Leg`,`mixamorig${S}UpLeg`,[0,-0.462,0]],[`mixamorig${S}Foot`,`mixamorig${S}Leg`,[0,-0.388,0]],[`mixamorig${S}ToeBase`,`mixamorig${S}Foot`,[0,-0.07,0.12]],[`mixamorig${S}Toe_End`,`mixamorig${S}ToeBase`,[0,0,0.06]]);
}
const bones = {}, list = [];
for (const [n,p,o] of spec) { const b = new THREE.Bone(); b.name = n; b.position.set(...o); bones[n]=b; list.push(b); if (p) bones[p].add(b); }
const root = new THREE.Group(); root.name='Armature'; root.add(bones.mixamorigHips);
// tiny skinned mesh so the glTF has a skin (three only creates Bone objects for skin joints)
const g = new THREE.BufferGeometry();
g.setAttribute('position', new THREE.Float32BufferAttribute([0,0.9,0, 0.01,0.9,0, 0,0.91,0], 3));
g.setAttribute('normal', new THREE.Float32BufferAttribute([0,0,1,0,0,1,0,0,1], 3));
g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([0,0,0,0, 0,0,0,0, 0,0,0,0], 4));
g.setAttribute('skinWeight', new THREE.Float32BufferAttribute([1,0,0,0, 1,0,0,0, 1,0,0,0], 4));
const mesh = new THREE.SkinnedMesh(g, new THREE.MeshBasicMaterial({ visible:false })); mesh.name='SkeletonAnchor'; mesh.frustumCulled=false;
root.add(mesh); root.updateMatrixWorld(true);
mesh.bind(new THREE.Skeleton(list));
const scene = new THREE.Scene(); scene.add(root);
const clips = [];
const parent = J.par;
for (const [key, cname] of [['female','Female_Lotus'],['male','Male_Lotus']]) {
  const C = J.clips[key], times = new Float32Array(C.times), N = times.length, tracks = [];
  // local = inv(parentWorld) * world, per frame
  const loc = {}; for (const n of Object.keys(C.frames[0].q)) loc[n] = new Float32Array(N*4);
  C.frames.forEach((f, i) => {
    for (const [n, q] of Object.entries(f.q)) {
      const w = new THREE.Quaternion(...q).normalize(); let l = w;
      const p = parent[n]; if (p) l = new THREE.Quaternion(...f.q[p]).normalize().invert().multiply(w);
      if (i > 0) { const prev = new THREE.Quaternion().fromArray(loc[n], (i-1)*4); if (prev.dot(l) < 0) l.set(-l.x,-l.y,-l.z,-l.w); }
      l.toArray(loc[n], i*4);
    }
  });
  for (const n of Object.keys(loc)) tracks.push(new THREE.QuaternionKeyframeTrack(n + '.quaternion', times, loc[n]));
  const pos = new Float32Array(N*3); C.frames.forEach((f,i)=>pos.set(f.hips, i*3));
  tracks.push(new THREE.VectorKeyframeTrack('mixamorigHips.position', times, pos));
  clips.push(new THREE.AnimationClip(cname, times[N-1], tracks));
}
new GLTFExporter().parse(scene, (res) => { fs.writeFileSync(process.argv[3], Buffer.from(res)); console.log('wrote', process.argv[3], res.byteLength); }, (e)=>{ console.error('export error', e); process.exit(1); }, { binary:true, animations: clips, onlyVisible:false });
