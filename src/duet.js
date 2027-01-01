import {Vector3,Quaternion,MathUtils} from 'three';
const V=()=>new Vector3(), Q=()=>new Quaternion();
const pos=b=>b.getWorldPosition(V());
const up=new Vector3(0,1,0);
const parts=['spine2','head','L.arm','L.forearm','L.hand','R.arm','R.forearm','R.hand'];
export function supportsDuet(ch){return !!ch.springs && parts.every(k=>ch.roles?.[k]);}

// Restore before the next mixer evaluation, including bones with no animation track.
export function releaseDuet(pair){
 if(!pair?.saved)return;
 for(const [bone,q] of pair.saved)bone.quaternion.copy(q);
 pair.saved.clear();
}
function rotate(bone,rotation,weight){
 const parent=bone.parent.getWorldQuaternion(Q());
 const local=parent.clone().invert().multiply(rotation).multiply(parent).multiply(bone.quaternion);
 bone.quaternion.slerp(local,weight);
 bone.updateWorldMatrix(false,false);
}
function aim(bone,end,target,w){
 const start=pos(bone);
 rotate(bone,Q().setFromUnitVectors(pos(end).sub(start).normalize(),target.clone().sub(start).normalize()),w);
}
// Two-link reach with the elbow below and outside the shoulder. Keep a slight
// bend at full extension and preserve the model's original segment lengths.
function reach(r,side,target,out,w){
 const a=r[side+'.arm'],b=r[side+'.forearm'],c=r[side+'.hand'];
 const start=pos(a),l=pos(b).distanceTo(start),m=pos(c).distanceTo(pos(b));
 const v=target.clone().sub(start),d=MathUtils.clamp(v.length(),Math.abs(l-m)+.005,(l+m)*.985);
 if(v.lengthSq()<1e-6||l<.01||m<.01)return;
 v.normalize();
 const pole=out.clone().multiplyScalar(.66).addScaledVector(up,-1);
 pole.addScaledVector(v,-pole.dot(v)).normalize();
 const x=(d*d+l*l-m*m)/(2*d);
 const elbow=start.clone().addScaledVector(v,x).addScaledVector(pole,Math.sqrt(Math.max(0,l*l-x*x)));
 aim(a,b,elbow,w);
 aim(b,c,start.addScaledVector(v,d),w);
}
export function poseDuet(pair,player,time){
 const mode=pair.it.duet,actors=[player,pair.npc],t=time-pair.t0;
 const w=MathUtils.smoothstep(t,.22,1.06);
 if(!w)return;
 const saved=pair.saved??=new Map();
 const forward=new Vector3(Math.sin(player.lock.heading),0,Math.cos(player.lock.heading));
 const left=V().crossVectors(up,forward);
 const beat=Math.sin(2.1*t),breath=Math.sin(t*1.65);
 for(const [k,a] of actors.entries()){
   const r=a.ch.roles;
   for(const key of parts)saved.set(r[key],r[key].quaternion.clone());
   const inward=k?-1:1;
   rotate(r.spine2,Q().setFromAxisAngle(left,inward*(mode==='sway'?.045:.095)+.012*breath),w);
   rotate(r.spine2,Q().setFromAxisAngle(forward,mode==='sway'?.105*beat:.024*breath),w);
   rotate(r.head,Q().setFromAxisAngle(forward,inward*(mode==='cheek'?.19:.09)+.03*beat),w);
 }
 const [a,b]=actors.map(actor=>actor.ch.roles);
 const mid=pos(a.spine2).lerp(pos(b.spine2),.5);
 for(const [i,r] of [a,b].entries()){
   const other=i?a:b,sign=i?-1:1;
   for(const side of ['L','R']){
     const sideSign=side==='L'?1:-1,dir=left.clone().multiplyScalar(sign*sideSign);
     let goal;
     if(mode==='sway'){
       goal=mid.clone().addScaledVector(dir,.245).addScaledVector(left,-.06*beat)
         .addScaledVector(up,.005+.085*sign*sideSign*Math.sin(2.1*t+.6)).addScaledVector(forward,-sign*.054);
     }else if(mode==='cheek'){
       if(side==='R')continue;
       goal=pos(other.head).addScaledVector(dir,.105).addScaledVector(up,-.035+.016*breath).addScaledVector(forward,-sign*.07);
     }else{
       const shoulder=pos(other[side==='L'?'R.arm':'L.arm']);
       goal=shoulder.addScaledVector(dir,.042).addScaledVector(forward,sign*(.07+.012*breath))
         .addScaledVector(up,side==='L'?.016:-.125);
     }
     reach(r,side,goal,dir,w);
   }
 }
}
