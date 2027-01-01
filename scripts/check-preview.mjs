import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {readFileSync as read} from 'node:fs';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {detectRoles} from '../src/retarget.js';
const json=f=>JSON.parse(read('build-output/data/'+f+'.json'));
for(const src of json('animation-library').sources.slice(0,2)){
 const model=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(Uint8Array.from(read('build-output'+src.url.slice(8))).buffer,'');
 const roles=detectRoles(model.scene,json('bonemap-presets'));
 if(!roles.hips||!roles['L.foot'])throw Error('Missing joints');
 model.scene.traverse(o=>{if(o.isMesh)throw Error('Stand-in mesh')});
 for(const clip of Object.values(src.clips))if(!model.animations.some(a=>a.name===clip))throw Error(clip);
}

import {AnimationMixer,Vector3} from 'three';
import {SpringSystem} from '../src/spring.js';
import {FACING, captureRest, retargetClip} from '../src/retarget.js';
const roster=JSON.parse(read('build-output/characters/roster.json'));
function rig(root){root.updateMatrixWorld(true);return {root,rest:captureRest(root),roles:detectRoles(root,json('bonemap-presets')),facing:FACING['+Z']}}
if(!roster.characters.every(c=>c.springs?.groups.some(g=>g.kind==='hair' && g.bones.length)))throw Error('Missing hair setup');
for(const c of roster.characters.filter(c=>['max','olivia','sam','kira','taylor'].includes(c.id))){
 const raw=read('build-output'+c.model.slice(8));
 const len=raw.readUInt32LE(12), g=JSON.parse(raw.subarray(20,20+len));
 // Skip texture decoding on the headless Node runner.
 delete g.images;delete g.textures;g.materials=[{}];
 raw.write(JSON.stringify(g).padEnd(len),20,len);
 const root=(await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')).scene;
 for(const name of c.springs.groups.filter(g=>g.kind==='hair').flatMap(g=>g.bones)){
   let count=0;
   root.traverse(m=>{
     if(!m.isSkinnedMesh)return;
     const index=m.skeleton.bones.findIndex(b=>b.name===name);
     const {skinIndex,skinWeight}=m.geometry.attributes;
     for(let i=0;i<skinIndex.array.length;i++)if(skinIndex.array[i]===index && skinWeight.array[i]>.1)count++;
   });
   if(count<1)throw Error('Unweighted hair bone '+c.id+' '+name);
 }
 // These four atlases have small separate UV islands. A long UV edge
 // indicates that simplification joined unrelated parts of the texture.
 root.traverse(m=>{
   if(!m.isSkinnedMesh)return;
   const uv=m.geometry.attributes.uv, ix=m.geometry.index.array;
   for(let i=0;i<ix.length;i++){
     const a=ix[i], b=ix[i%3===2?i-2:i+1];
     const span=Math.max(Math.abs(uv.getX(a)-uv.getX(b)),Math.abs(uv.getY(a)-uv.getY(b)));
     if(!(span<=.1))throw Error('UV seam crossed '+c.id+' '+i+' '+span);
   }
 });
 const target=rig(root), springs=new SpringSystem(root,undefined,c.springs);
 let original=0, strong=0;
 springs.setBodyMode('Strong');
 if(Object.keys(target.roles).length<22||springs.springs.length!==(c.id==='sam'?7:6))throw Error(c.id+JSON.stringify(Object.keys(target.roles)));
 for(const source of json('animation-library').sources.slice(0,2)){
  const src=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(Uint8Array.from(read('build-output'+source.url.slice(8))).buffer,'');
  const from=rig(src.scene);
  for(const [name,key] of Object.entries(source.clips)){
   if(!['idle','walk','run','dance_samba'].includes(name))continue;
   const clip=retargetClip(from,src.animations.find(a=>a.name===key),target,{name,armAbductDeg:6});
   if(!clip.tracks.length||clip.tracks.some(t=>!t.values.every(Number.isFinite)))throw Error(name);
   const mixer=new AnimationMixer(root);mixer.clipAction(clip).play();
   for(let i=0;i<120;i++){springs.restore();mixer.update(1/120);root.updateMatrixWorld(true);springs.step(1/120);
    if(i%10===0){
     const total=()=>springs.jiggle.reduce((sum,s)=>sum+s.bone.quaternion.angleTo(s.restQ),0);
     springs.setBodyMode('Original'); springs.apply(); original+=total();
     springs.setBodyMode('Off'); springs.apply(); if(total()>.001)throw Error('Off mode '+c.id);
     springs.setBodyMode('Strong'); springs.apply(); strong+=total();
    }
    if(i%20===0){
     root.updateMatrixWorld(true);
     root.traverse(m=>{
      if(!m.isSkinnedMesh)return;
      // Capture a reproducible pose for offline shoulder comparisons.
      if(i===40 && (name==='idle'||name==='run')){
        m.skeleton.update();
        const matrices=m.skeleton.boneMatrices;
        console.log('POSEX',c.id,name,Buffer.from(matrices.buffer,matrices.byteOffset,matrices.byteLength).toString('base64'));
      }
      const pos=m.geometry.attributes.position,ix=m.geometry.index.array;
      const v=new Vector3(),points=new Float32Array(pos.count*3);
      let low=Infinity,high=-Infinity,maxEdge=0;
      for(let j=0;j<pos.count;j++){
       m.getVertexPosition(j,v).applyMatrix4(m.matrixWorld).toArray(points,j*3);
       low=Math.min(low,v.y);high=Math.max(high,v.y);
      }
      for(let j=0;j<ix.length;j++){
       const a=ix[j]*3,b=ix[j%3===2?j-2:j+1]*3;
       maxEdge=Math.max(maxEdge,Math.hypot(points[a]-points[b],points[a+1]-points[b+1],points[a+2]-points[b+2]));
      }
      console.log(c.id,name,i,low,high,maxEdge);
      if(!(low>-.18 && high>1.15 && maxEdge<.24 && (name!=='idle'||Math.abs(low)<.1)))throw Error('Mesh bounds '+[c.id,name,low,high,maxEdge]);
     });
    }
   }
   springs.restore();mixer.stopAllAction();
  }
 }
 if(!springs.springs.every(s=>s.maxSwing>0&&Number.isFinite(s.maxSwing)))throw Error('spring '+c.id);
 if(!(strong>original*1.1))throw Error('Body motion '+c.id+' '+strong+' '+original);
 console.log('Motion ratio',c.id,strong/original);
 console.log('Rig check passed',c.id);
}

await import('./check-picker.mjs');
