import * as T from 'three';
import {captureRest,FACING} from './retarget.js';

const roles=['hips','spine','spine1','spine2','neck','head'];
const parent=[-1,0,1,2,3,4];
for(const side of ['L','R']){
  const j=roles.length;
  parent.push(3,j,j+1,j+2,0,j+4,j+5,j+6);
  for(const limb of ['shoulder','arm','forearm','hand','upleg','leg','foot','toe'])roles.push(side+'.'+limb);
}
function check(ok){if(!ok)throw Error('Invalid animation pack')}
function numbers(v,n){check(v?.length===n && v.every(x=>Number.isFinite(x)&&Math.abs(x)<5))}
function validateRotations(v,offset){
  for(let i=offset;i<offset+88;i+=4)check(Math.abs(Math.hypot(v[i],v[i+1],v[i+2],v[i+3])-1)<.002);
}
function clip(name,encoded,bones){
  const raw=atob(encoded),count=raw.length/364;
  check(Number.isInteger(count)&&count>0&&count<=121);
  const frames=new Float32Array(Uint8Array.from(raw,c=>c.charCodeAt(0)).buffer);
  numbers(frames,count*91);
  for(let i=0;i<count;i++)validateRotations(frames,i*91+3);
  const times=Array.from({length:Math.max(2,count)},(_,i)=>i/30);
  const values=(offset,n)=>times.flatMap((_,i)=>{
    const a=Math.min(i,count-1)*91+offset;
    return Array.from(frames.subarray(a,a+n));
  });
  const tracks=[new T.VectorKeyframeTrack(bones[0].name+'.position',times,values(0,3))];
  bones.forEach((b,i)=>tracks.push(new T.QuaternionKeyframeTrack(b.name+'.quaternion',times,values(3+4*i,4))));
  return new T.AnimationClip(name,times.at(-1),tracks);
}
export function decodePack(text){
  check(text.length<3000000);
  const data=JSON.parse(text);
  check(data.format==='rose-pairs-1'&&data.rest.length===22&&data.sets.length>0&&data.sets.length<=20);
  numbers(data.rotation,88);validateRotations(data.rotation,0);
  const root=new T.Group(),bones=[],map={},clips={},items=[];
  roles.forEach((role,i)=>{
    const b=new T.Bone();b.name='LocalJoint'+i;
    numbers(data.rest[i],3);b.position.fromArray(data.rest[i]);
    b.quaternion.fromArray(data.rotation,4*i).normalize();
    (bones[parent[i]]||root).add(b);bones.push(b);map[role]=b;
  });
  data.sets.forEach(({label,pairs,prop},i)=>{
    check(typeof label==='string'&&/^[a-zA-Z0-9 /()-]{1,64}$/.test(label)&&pairs.length===4);
    check(['','Wall','Platform'].includes(prop));
    const variants=pairs.map((pair,v)=>{
      check(pair.length===2);
      const keys=pair.map((bytes,j)=>{
        const key='rp_private_'+i+'_'+v+'_'+j;
        clips[key]=clip(key,bytes,bones);return key;
      });
      check(clips[keys[0]].duration===clips[keys[1]].duration);
      return keys;
    });
    items.push({id:'local_'+i,label,icon:'♥',minCharm:75,variants,scenery:prop,
      A:[variants[0][0]],B:[variants[0][1]],offset:{meet:true,forward:-.3,yawDeg:0}});
  });
  return {items,source:{local:true,ground:true,lazyClips:'^rp_private_',data:{root,roles:map,clips,rest:captureRest(root),facing:FACING['+Z']}}};
}

// The deployment supplies the private data separately. No player file picker.
export async function loadInstalledPairs(cfg,library){
 const badge=document.createElement('small');
 badge.id='installed-pairs';
 document.querySelector('#select h1').after(badge);
 try{
   const pack=decodePack(atob('ROSE_INSTALLED_MOTION_V1'));
   cfg.intimate.unshift(...pack.items);
   library.sources.push(pack.source);
   badge.textContent='✓ '+pack.items.length+' paired sets ready';
 }catch{
   badge.textContent='Extra animations unavailable · base game ready';
 }
}
