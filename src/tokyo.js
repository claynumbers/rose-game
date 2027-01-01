import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// A compact fictional entertainment district. Batch the architecture by shader.
export const hotels=[
 {name:'Sakura',jp:'桜',color:'#ff548e',x:-10,z:4,theme:'Rose suite'},
 {name:'Aoi',jp:'葵',color:'#46dcff',x:10,z:-4,theme:'Skyline suite'},
 {name:'Tsuki',jp:'月',color:'#ffc571',x:-10,z:-16,theme:'Amber suite'}
];
export function buildTokyo(scene,renderer){
 const env=new RoomEnvironment(),pm=new T.PMREMGenerator(renderer);
 scene.environment=pm.fromScene(env,.04).texture;
 scene.environmentIntensity=.38;
 pm.dispose();env.dispose();
 const city=new T.Group(),suite=new T.Group();
 scene.add(city,suite);suite.visible=false;
 scene.background=new T.Color(0x16142e);
 scene.fog=new T.FogExp2(0x342851,.022);
 const key=new T.DirectionalLight(0xffe1ca,2.1);
 key.position.set(4,9,5);
 const rim=new T.DirectionalLight(0x99cfff,1.18);
 rim.position.set(-3,4,-6);
 scene.add(key,rim,new T.HemisphereLight(0xffe5fe,0xd8bbcd,.82));
 const W={shells:[],WATER_Y:-1,occluders:[],setQuality(){},updateSun(){},
   homes:[[-2,9],[3,13],[4,3],[-4,0],[0,-9],[-12,11],[14,11],[15,-11],[-15,-11],[2,-19]]};
 let seed=7563;
 function random(){seed=seed*16807%2147483647;return seed/2147483647}
 const cube=new T.BoxGeometry(),tmp=new T.Object3D(),batches=new Map();
 function box(x,y,z,w,h,d,color,lit=false,angle=0,parent=city){
   const id=parent.id+'-'+lit;
   if(!batches.has(id))batches.set(id,{lit,parent,items:[]});
   tmp.position.set(x,y,z);tmp.scale.set(w,h,d);tmp.rotation.y=angle;tmp.updateMatrix();
   batches.get(id).items.push([tmp.matrix.clone(),new T.Color(color)]);
 }
 function flush(){
   for(const {parent,lit,items} of batches.values()){
     const mat=lit?new T.MeshBasicMaterial({toneMapped:false}):new T.MeshStandardMaterial({roughness:.74});
     const mesh=new T.InstancedMesh(cube,mat,items.length);
     items.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color)});
     parent.add(mesh);
   }
   batches.clear();
 }
 const panels=new Map();
 function sign(x,y,z,w,h,title,sub,color,angle=0,parent=city){
   const id=title+sub+color;
   let mat=panels.get(id);
   if(!mat){
     const c=document.createElement('canvas');c.width=512;c.height=160;
     const g=c.getContext('2d');
     g.fillStyle='#100f24';g.fillRect(0,0,512,160);
     g.strokeStyle=g.fillStyle=g.shadowColor=color;g.shadowBlur=11;g.lineWidth=4;g.strokeRect(7,7,498,146);
     g.textAlign='center';g.font='bold 74px sans-serif';g.fillText(title,256,88,472);
     g.font='bold 30px sans-serif';g.fillStyle='white';g.fillText(sub,256,134,475);
     const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
     mat=new T.MeshBasicMaterial({map,toneMapped:false});panels.set(id,mat);
   }
   const m=new T.Mesh(new T.PlaneGeometry(w,h),mat);m.position.set(x,y,z);m.rotation.y=angle;parent.add(m);return m;
 }
 const blocks=[],walls=[],glass=new T.MeshBasicMaterial({visible:false,side:T.DoubleSide});
 function barrier(x,z,w,d,h,list=walls){
   const m=new T.Mesh(cube,glass);m.scale.set(w,h,d);m.position.set(x,h/2,z);m.updateMatrixWorld();list.push(m);
 }
 // Fine-grained pavement with streaks of light below shop signs.
 const road=document.createElement('canvas');road.width=road.height=1024;
 const ctx=road.getContext('2d');ctx.fillStyle='#262638';ctx.fillRect(0,0,1024,1024);
 for(let i=0;i<38000;i++){
   ctx.fillStyle=random()>.5?'#ffffff14':'#08021633';ctx.fillRect(random()*1024,random()*1024,1+random()*5,1);
 }
 for(let i=0;i<24;i++){
   const x=random()*1024,y=random()*1024;
   const glow=ctx.createRadialGradient(x,y,0,x,y,65);
   glow.addColorStop(0,i%2?'#d5509a44':'#549cd644');glow.addColorStop(1,'#00000000');
   ctx.fillStyle=glow;ctx.fillRect(x-65,y-65,130,130);
 }
 const asphalt=new T.CanvasTexture(road);asphalt.colorSpace=T.SRGBColorSpace;
 asphalt.wrapS=asphalt.wrapT=T.RepeatWrapping;asphalt.repeat.set(7,7);
 const pavement=new T.Mesh(new T.PlaneGeometry(140,140).rotateX(-Math.PI/2),new T.MeshStandardMaterial({map:asphalt,roughness:.43,metalness:.14}));
 pavement.position.y=-.01;city.add(pavement);
 for(const z of [-33,-11,11,33]){
   for(let i=-4;i<=4;i++){
     for(const side of [-1,1]){
       box(i*.77,.008,z+side*4,.4,.012,2.2,'#bbb4cb');
       box(side*4,.008,z+i*.77,2.2,.012,.4,'#bbb4cb');
     }
   }
 }
 for(const side of [-1,1]){
   for(let j=-32;j<=32;j+=2)box(side*4.4,.002,j,.11,.01,1.4,'#e2b657');
   for(let i=0;i<25;i++){
     const x=side*(29+random()*20),z=i*3.8-46,h=12+random()*46;
     box(x,h/2,z,7,h,5,'#22223d');
     for(let k=3;k<h;k+=3)box(x-side*3.52,k,z,.05,.5,2.8,k%2?'#786081':'#a59dac',true);
   }
 }
 const shops=[['カラオケ','KARAOKE  •  5F','#ff6a93'],['純喫茶','KISSA  24','#ffc777'],['ラーメン','RAMEN','#ff7959'],['ゲーム','ARCADE','#63e4ff'],['レコード','VINYL  2F','#c18cff']];
 for(const side of [-1,1])for(const z of [-22,0,22]){
   const x=side*15;
   blocks.push([x,z,9,8]);barrier(x,z,18,16,26);
   box(x,-.015,z,20,.03,18,'#575169');
   for(const dz of [-4,4]){
     const front=z+dz,h=10+Math.floor(random()*6)*3;
     const hotel=hotels.find(a=>Math.sign(a.x)===side&&Math.abs(a.z-front)<3);
     const [title,sub,color]=hotel?[hotel.jp+' '+hotel.name.toUpperCase(),'♥  LOVE HOTEL  •  24H',hotel.color]:shops[Math.floor(random()*shops.length)];
     box(x,h/2,front,17.98,h,7.98,hotel?'#50324a':'#353448');
     box(x,h+.4,front,5,.8,4,'#202030');
     const face=side*5.96,rot=-side*Math.PI/2;
     sign(face,3.55,front,6.8,1.85,title,sub,color,rot);
     box(side*5.55,2.53,front,1,.14,7.8,color,true);
     for(let j=-3;j<=3;j++){
       box(face,1.26,front+j,.06,2.35,.92,Math.abs(j)<1?'#34233a':'#92665e',true);
       box(side*5.89,1.22,front+j,.1,.06,.95,color,true);
     }
     for(let y=5.5;y<h;y+=2.65){
       for(let j=-3;j<=3;j+=1.5)box(face,y,front+j,.09,1.45,1.15,random()<.45?'#211f39':random()<.5?'#ffcc95':'#8899d9',true);
       for(let j=-8;j<=8;j+=2)box(x+j,y,z+Math.sign(dz)*8.03,1.5,1.4,.1,random()<.5?'#222333':'#cca581',true);
     }
     sign(x,3,z+Math.sign(dz)*8.08,7,2,title,sub,color,dz<0?Math.PI:0);
     for(const edge of [-1,1])box(face,6,front+edge*3.84,.12,12,.1,color,true);
     if(hotel){
       sign(side*5.95,8,front,6,1.9,'♥  HOTEL',hotel.name+'  /  休憩',color,rot);
       const light=new T.PointLight(color,13,7);light.position.set(side*4,3,front);city.add(light);
     }
     for(let j=-3;j<=3;j+=2){
       box(side*5.14,2.14,front+j,.3,.55,.3,color,true);
       box(side*5.14,2.43,front+j,.32,.08,.32,'#251b30');
     }
   }
 }
 // Lanterns, automatic drink dispensers and illuminated pavement edges.
 const lantern=new T.SphereGeometry(.21,12,9),paper=new T.MeshBasicMaterial({color:0xff6544});
 const strings=new T.InstancedMesh(lantern,paper,36);
 for(let i=0;i<36;i++){
   const j=i%12;
   tmp.position.set(j-5.5,4.6+.026*(j-5.5)**2,Math.floor(i/12)*22-22);
   tmp.rotation.set(0,0,0);tmp.scale.set(1,1.45,1);tmp.updateMatrix();strings.setMatrixAt(i,tmp.matrix);
   box(tmp.position.x,tmp.position.y+.32,tmp.position.z,.17,.11,.17,'#1a1832');
   box(tmp.position.x,(tmp.position.y+5.7)/2,tmp.position.z,.018,5.7-tmp.position.y,.018,'#202031');
 }
 city.add(strings);
 for(const z of [-22,0,22]){
   box(0,5.7,z,12,.025,.025,'#191934');
   for(const side of [-1,1]){
     const x=side*5.5;
     box(x,1,z,.8,2,1.25,'#bb2442');
     box(x-side*.42,1.37,z,.06,.9,1.12,'#c5edff',true);
     for(let j=0;j<3;j++)for(let k=-2;k<=2;k++)box(x-side*.47,1.1+j*.27,z+k*.19,.07,.2,.12,['#da3753','#1f679d','#ffba43'][(k+j+3)%3]);
     box(x-side*.45,.46,z,.04,.27,.75,'#151525');
     box(side*5,.02,z,.045,.02,16,'#fed275',true);
     blocks.push([x,z,.5,.66]);
   }
 }
 // Station viaduct and a passing commuter train.
 box(0,5,32,62,.7,4,'#413950');box(0,5.39,32,62,.08,4.2,'#70f4ec',true);
 for(let i=-24;i<=24;i+=8)box(i,2.5,32,.8,5,2,'#42405b');
 sign(0,4.85,29.9,7,1.6,'東京  東口','TOKYO  •  EAST EXIT','#9df4ff',Math.PI);
 const train=new T.Group();city.add(train);
 for(let i=0;i<4;i++){
   box(i*10,6.7,32,9.8,2.5,2.6,'#9a9bb3',false,0,train);
   box(i*10,6.2,30.65,9.8,.22,.1,'#52efbc',true,0,train);
   for(let j=-4;j<=4;j++)box(i*10+j,7,30.65,.78,.83,.1,'#ffe4ae',true,0,train);
 }
 for(let i=-4;i<=4;i++){
   const h=10+random()*24;
   box(i*7,h/2,-36,7,h,6,'#27263e');
   for(let y=2;y<h;y+=2)box(i*7,y,-32.9,5,.52,.1,random()<.5?'#aca9e9':'#cca381',true);
 }
 sign(0,6,-32.7,10,3,'新宿  夜','SHINJUKU  /  NIGHT WALK','#ff64b1');
 flush();
 W.occluders=walls;
 W.collide=(x,z,r=.35)=>{
   if(x>90)return [T.MathUtils.clamp(x,116,124),T.MathUtils.clamp(z,-4,4)];
   x=T.MathUtils.clamp(x,-26,26);z=T.MathUtils.clamp(z,-31,30);
   for(const [cx,cz,w,d] of blocks){
     const dx=x-cx,dz=z-cz,u=w+r-Math.abs(dx),v=d+r-Math.abs(dz);
     if(u>0&&v>0){if(u<v)x+=Math.sign(dx||1)*u;else z+=Math.sign(dz||1)*v}
   }
   return [x,z];
 };
 W.blocked=(x,z,r)=>{const [a,b]=W.collide(x,z,r);return Math.hypot(x-a,z-b)>.001};
 const token=new T.OctahedronGeometry(.22),gold=new T.MeshBasicMaterial({color:0xffd876});
 [[3,8],[-3,-3],[10,10],[-14,12],[16,-10],[-20,-12],[3,24],[-4,-24]].forEach(([x,z],idx)=>{
   const m=new T.Mesh(token,gold);m.position.set(x,.55,z);m.userData.idx=idx;city.add(m);W.shells.push(m);
 });
 W.makeBlob=()=>{
   const m=new T.Mesh(new T.CircleGeometry(.32,20).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0x110d23,transparent:true,opacity:.45,depthWrite:false}));
   scene.add(m);return m;
 };
 W.update=(dt,t)=>{train.position.x=(t*9)%126-78};

 const roomWalls=[],room=(x,y,z,w,h,d,c,lit=false)=>box(120+x,y,z,w,h,d,c,lit,0,suite);
 room(0,-.09,0,12,.18,12,'#623e50');
 for(const side of [-1,1]){
   room(0,3,side*6,12,6,.1,'#382338');barrier(120,side*6,12,.1,6,roomWalls);
   room(side*6,3,0,.1,6,12,'#42273c');barrier(120+side*6,0,.1,12,6,roomWalls);
   for(let i=-5;i<=5;i++)room(5.9,2.5,i,.12,5,.11,'#96715b');
   room(side*2.65,.4,4.8,1,.8,1,'#372143');
   room(side*2.65,1.1,4.8,.1,.7,.1,'#e7b86b');
   room(side*2.65,1.55,4.8,.74,.55,.74,'#ffe3bb',true);
   soft(side*1,1.16,4.83,1.74,.4,.87,new T.MeshStandardMaterial({color:0xffece1}),-.38);
 }
 room(0,5.99,0,12,.1,12,'#261d37');
 room(0,.01,0,5,.02,5,'#955368');
 const fabric=new T.MeshStandardMaterial({color:0xf2b0b5,roughness:.85});
 function soft(x,y,z,w,h,d,mat,angle=0){
   const cushion=new T.Mesh(new RoundedBoxGeometry(w,h,d,3,.14),mat);
   cushion.position.set(120+x,y,z);cushion.rotation.x=angle;suite.add(cushion);
 }
 const velvet=new T.MeshStandardMaterial({color:0x81294e,roughness:.75});
 for(let j=-4;j<=4;j++)soft(j*.5,1.52,5.39,.49,1.65,.28,velvet);
 for(let i=-1;i<=1;i++)soft(-5.13,.94,i*1.54,1.12,.24,1.48,velvet);
 soft(0,.83,3.66,4.35,.3,2.2,fabric);
 soft(0,1,3.03,4.37,.12,.8,velvet);
 room(0,.35,4.1,4.3,.7,3.1,'#42243a');room(0,.73,4.1,4.2,.15,3,'#d3919f');
 room(0,1.1,5.6,4.6,2,.24,'#863c59');
 room(0,2.35,-5.87,9,4,.1,'#14142f',true);
 for(let i=-8;i<=8;i++){
   const h=.5+random()*2.7;
   room(i*.5,.5+h/2,-5.76,.48,h,.05,'#353258',true);
   for(let y=.7;y<h+.4;y+=.3)room(i*.5,y,-5.71,.25,.09,.04,random()<.5?'#eebf7d':'#6482da',true);
 }
 for(let i=-2;i<=2;i++)room(i*2,2.35,-5.66,.07,4,.08,'#271a33');
 room(-5.82,1,0,.9,1,5,'#803251');room(-5.22,.45,0,1,.9,5,'#ad6179');
 flush();
 const lamps=hotels.map(h=>sign(120,3.2,5.82,4.6,1.4,h.jp+' '+h.name.toUpperCase(),h.theme,h.color,Math.PI,suite));
 const glow=new T.PointLight(0xff4488,38,12);glow.position.set(118,3,2);suite.add(glow);
 const edge=new T.Mesh(new T.BoxGeometry(11.95,.12,11.95),new T.MeshBasicMaterial());edge.position.set(120,4.8,0);suite.add(edge);
 W.hotel=h=>{
   city.visible=!h;suite.visible=!!h;W.occluders=h?roomWalls:walls;
   if(h){glow.color.set(h.color);edge.material.color.set(h.color);lamps.forEach((m,i)=>m.visible=hotels[i]===h)}
 };
 return W;
}
