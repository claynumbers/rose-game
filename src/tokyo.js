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
 scene.fog=new T.FogExp2(0x312449,.018);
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
 const pavement=new T.Mesh(new T.PlaneGeometry(140,140).rotateX(-Math.PI/2),new T.MeshStandardMaterial({map:asphalt,roughness:.31,metalness:.28,bumpMap:asphalt,bumpScale:.014}));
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
 // Lantern district. All thresholds are generated in the same local frame as their triggers.
 // Soft luminous halos share a single quad batch. Keep them on low graphics too.
 const halo=document.createElement('canvas');halo.width=halo.height=128;
 const hc=halo.getContext('2d'),falloff=hc.createRadialGradient(64,64,0,64,64,64);
 for(const [t,a] of [[0,1],[.16,.52],[.5,.12],[1,0]])falloff.addColorStop(t,'rgba(255,255,255,'+a+')');
 hc.fillStyle=falloff;hc.fillRect(0,0,128,128);
 const softMap=new T.CanvasTexture(halo),lights=[];
 function haloAt(x,y,z,w,h,angle,color){
   tmp.position.set(x,y,z);tmp.scale.set(w,h,1);tmp.rotation.set(0,angle,0);tmp.updateMatrix();
   lights.push([tmp.matrix.clone(),new T.Color(color)]);
 }
 const doors=[];
 W.doorAt=(x,z)=>doors.find(d=>{
   const dx=x-d.x,dz=z-d.z;
   const along=dx*d.nx+dz*d.nz;
   return along>=0 && along<2.35 && Math.abs(dx*d.nz-dz*d.nx)<1.55;
 })?.hotel;
 function entrance(hotel,x,z,angle){
   const nx=Math.sin(angle),nz=Math.cos(angle),c=hotel.color;
   haloAt(x+nx*1.56,2.38,z+nz*1.56,5.4,1.8,angle,c);
   doors.push({hotel,x,z,nx,nz});
   const part=(u,y,v,w,h,d,t,lit=false)=>box(x+nz*u+nx*v,y,z-nx*u+nz*v,w,h,d,t,lit,angle);
   part(0,1.24,.14,3,2.48,.12,'#191324');
   part(0,.025,.92,2.92,.045,1.85,'#702443');
   for(const r of [-1,1]){
     part(.54*r,1.15,.23,1.03,2.3,.07,'#201b32');
     part(.54*r,1.35,.27,.87,1.65,.025,'#593755',true);
     for(let i=0;i<7;i++)part(.54*r,.64+i*.22,.293,.88,.022,.018,'#e8a776');
     part(.12*r,1.1,.32,.045,.64,.065,'#ffe1a4',true);
     part(1.3*r,1.21,.33,.28,2.42,.34,'#38203b');
     part(1.3*r,1.21,.53,.075,2.42,.055,c,true);
     part(1.32*r,.06,.95,.035,.02,1.78,c,true);
   }
   part(0,2.43,.72,3.4,.19,1.55,'#30182c');
   part(0,2.34,1.5,3.44,.065,.04,c,true);
   sign(x+nx*1.53,2.45,z+nz*1.53,1.55,.39,'入口  ENTER','',c,angle);
 }
 // Translucent light pools and broken reflections on wet pavement.
 const pool=document.createElement('canvas');pool.width=256;pool.height=512;
 const brush=pool.getContext('2d');
 const gradient=brush.createRadialGradient(128,256,0,128,256,125);
 gradient.addColorStop(0,'#ffffffbd');gradient.addColorStop(1,'#ffffff00');
 brush.translate(0,-256);brush.scale(1,2);brush.fillStyle=gradient;brush.fillRect(0,0,256,512);
 brush.resetTransform();brush.globalCompositeOperation='destination-out';
 for(let i=0;i<2400;i++){
   brush.globalAlpha=random()*.8;brush.fillRect(random()*256-16,random()*512,random()*48+3,random()*3+.5);
 }
 const shimmer=new T.CanvasTexture(pool),quad=new T.PlaneGeometry(1,1);
 function reflection(x,z,w,d,color,angle=0){
   const mat=new T.MeshBasicMaterial({map:shimmer,color,transparent:true,opacity:.67,depthWrite:false,blending:T.AdditiveBlending});
   const m=new T.Mesh(quad,mat);m.rotation.order='YXZ';m.rotation.set(-Math.PI/2,angle,0);m.position.set(x,.038,z);m.scale.set(w,d,1);city.add(m);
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
     haloAt(side*5.04,3.3,front,10,4,rot,color);
     for(const j of [-3,-1,1,3])haloAt(side*4.96,2.14,front+j,1.5,1.7,rot,color);
     reflection(side*4.65,front,4.6,10,color,Math.PI/2);
     if(hotel){
       entrance(hotel,face,front,rot);
       entrance(hotel,x,z+Math.sign(dz)*8.08,dz<0?Math.PI:0);
       reflection(x,z+Math.sign(dz)*9,4.6,6,color);
     }else{
       for(let k=-3;k<=3;k++){
         box(side*5.87,.24,front+k,.07,.47,.94,'#30202d');
         for(let j=0;j<3;j++)box(side*5.82,.62+j*.55,front+k,.15,.055,.96,'#654453');
         for(let j=0;j<4;j++)box(side*5.83,.83,front+k-.33+j*.22,.12,.32,.14,j%2?color:'#ffe4a4',true);
       }
     }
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
   haloAt(j-5.5,4.6+.026*(j-5.5)**2,Math.floor(i/12)*22-22+.23,1.6,1.9,0,'#ff5738');
   haloAt(j-5.5,4.6+.026*(j-5.5)**2,Math.floor(i/12)*22-22-.23,1.6,1.9,Math.PI,'#ff5738');
   box(j-5.5,4.6+.026*(j-5.5)**2+.32,Math.floor(i/12)*22-22,.17,.11,.17,'#1a1832');
   box(j-5.5,(4.6+.026*(j-5.5)**2+5.7)/2,Math.floor(i/12)*22-22,.018,5.7-4.6-.026*(j-5.5)**2,.018,'#202031');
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
 const glassWire=new T.MeshBasicMaterial({color:0x110e1b});
 // Street infrastructure, projecting blade signs and glowing windows.
 const blades=[['居酒屋','#ffa267'],['カラオケ','#ff55bc'],['喫茶店','#67efff'],['ゲーム','#c39aff']];
 function blade(x,z,index){
   const [name,tint]=blades[index%4],cv=document.createElement('canvas');cv.width=128;cv.height=512;
   const pen=cv.getContext('2d');pen.fillStyle='#150d26';pen.fillRect(0,0,128,512);
   pen.fillStyle=pen.strokeStyle=pen.shadowColor=tint;pen.shadowBlur=12;pen.lineWidth=6;pen.strokeRect(6,6,116,500);
   pen.font='bold 90px sans-serif';pen.textAlign='center';pen.textBaseline='middle';
   [...name].forEach((letter,i)=>pen.fillText(letter,64,45+(i+.5)*420/name.length));
   const map=new T.CanvasTexture(cv);map.colorSpace=T.SRGBColorSpace;
   const mat=new T.MeshBasicMaterial({map,toneMapped:false});
   box(x,6.1,z,1.22,4.86,.22,tint,true);
   for(const side of [-1,1]){
     haloAt(x,6.1,z+side*.16,3.8,8.5,side===1?0:Math.PI,tint);
     const m=new T.Mesh(quad,mat);m.scale.set(1.19,4.8,1);m.position.set(x,6.1,z+side*.12);m.rotation.y=side===1?0:Math.PI;city.add(m);
   }
 }
 for(const side of [-1,1]){
   for(let i=0;i<6;i++){
     const z=[-26,-18,-4,4,18,26][i];
     blade(side*4.96,z+side*2.6,i+(side>0?2:0));
     for(let k=0;k<3;k++)box(side*5.6,4.3+k*1.8,z+side*2.6,1.4,.075,.08,'#1d1924');
     // Facade ribs, air conditioning units and rooftop antennae.
     for(const edge of [-3.65,3.65])box(side*5.89,5,z+edge,.19,10,.16,'#403949');
     box(side*5.67,5.4,z+2, .56,.8,1.25,'#a0999e');
     for(let k=0;k<6;k++)box(side*5.37,5.14+k*.097,z+2,.035,.038,1.12,'#1c2131');
   }
   for(const z of [-29,-14,7,29]){
     box(side*4.68,3.55,z,.12,7.1,.12,'#272134');
     box(side*4.68,6.76,z,1.3,.12,.12,'#332a39');
     box(side*4.1,3.6,z,1.2,.09,.12,'#232034');
     box(side*3.58,3.5,z,.55,.13,.36,'#ffe2ae',true);
     for(let j=0;j<4;j++)box(side*4.68,.25+j*.22,z,.15,.12,.15,j%2?'#ffc750':'#251e32');
   }
   for(const [a,b] of [[-29,-14],[-14,7],[7,29]]){
     for(let j=-1;j<2;j++){
       const x=side*4.68+j*.35, y=6.9+j*.08;
       const path=new T.QuadraticBezierCurve3(new T.Vector3(x,y,a),new T.Vector3(x,y-1.9,(a+b)/2),new T.Vector3(x,y,b));
       city.add(new T.Mesh(new T.TubeGeometry(path,14,.017,4,false),glassWire));
     }
   }
 }
 // A tiled noodle counter with stools, bottles, a noren curtain and a menu board.
 const counterZ=18;
 box(-5.32,.55,counterZ,1.2,1.1,6,'#522936');
 box(-5.25,1.12,counterZ,1.37,.12,6.1,'#df9358');
 box(-4.6,.93,counterZ,.06,.064,6,'#ffb465',true);
 blocks.push([-5.3,counterZ,.7,3.05]);
 for(let j=-2;j<=2;j++){
   const z=counterZ+j*1.11;
   box(-5,2.05,z,.055,.77,1.04,'#992034');
   box(-4.96,1.78,z,.04,.045,1.04,'#ffe6b5',true);
   box(-4.15,.37,z,.12,.74,.12,'#3c3135');box(-4.15,.74,z,.48,.12,.48,'#c23639');
   box(-5.14,1.26,z,.25,.16,.25,'#e8d2ae');
   for(let k=0;k<3;k++)box(-5.62,1.37,z+k*.14,.1,.4,.1,k===1?'#e09b4b':'#437762');
 }
 sign(-4.95,3.54,counterZ,6.8,1.85,'夜食堂','MIDNIGHT NOODLES  •  24H','#ff8957',Math.PI/2);
 // Curbside taxi, two-tone paint, inset windows and wheel arches.
 const tire=new T.CylinderGeometry(.34,.34,.25,20).rotateZ(Math.PI/2);
 const rubber=new T.MeshStandardMaterial({color:0x15131e});
 function taxi(x,z,paint){
   const trim=new T.MeshStandardMaterial({color:paint,metalness:.48,roughness:.24});
   const shell=new T.Mesh(new RoundedBoxGeometry(1.8,.72,4.25,3,.18),trim);
   shell.position.set(x,.71,z);city.add(shell);
   box(x,1.33,z,1.59,.66,2.4,'#192438');
   box(x,1.69,z,1.66,.095,2.45,paint);
   box(x,1.85,z,.6,.23,.26,'#ffe096',true);
   for(const r of [-1,1]){
     box(x+r*.81,1.34,z,.065,.68,.084,paint);
     box(x+r*.905,.84,z,.025,.11,3.87,'#ebbc45',true);
     box(x+r*.66,.79,z-2.12,.34,.17,.055,'#fffcd3',true);
     box(x+r*.66,.79,z+2.12,.34,.17,.055,'#ff334e',true);
     for(const k of [-1,1]){
       const wheel=new T.Mesh(tire,rubber);wheel.position.set(x+r*.81,.35,z+k*1.25);city.add(wheel);
       box(x+r*.95,.36,z+k*1.25,.035,.25,.25,'#aaaab6');
       box(x+r*.8,1.33,z+k*1.17,.085,.68,.08,paint);
     }
   }
   blocks.push([x,z,.98,2.15]);barrier(x,z,1.86,4.3,1.73);
   reflection(x,z-2.45,2,4,'#ffd498');
 }
 taxi(2.94,18,'#144456');taxi(-2.98,-23,'#862247');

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
 // Layered station skyline with a lit observation tower and individual office floors.
 for(let i=-5;i<=5;i++){
   if(!i)continue;
   const h=12+random()*26,z=40+random()*7,x=i*6.6;
   box(x,h/2,z,6.35,h,7,'#1b2036');
   box(x,h+.13,z,6.4,.16,7,i%2?'#ff4b88':'#62bbff',true);
   for(let y=3;y<h-1;y+=1.95)for(let j=-2;j<=2;j++){
     if(random()<.28)continue;
     box(x+j*1.18,y,z-3.55,.91,.98,.05,random()<.4?'#ffc479':'#96c3ed',true);
   }
 }
 const steel=new T.MeshBasicMaterial({color:0xff7834});
 const beams=[];
 function beam(x1,y1,x2,y2,z,r){
   const a=new T.Vector3(x1,y1,z),b=new T.Vector3(x2,y2,z),v=b.clone().sub(a);
   const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.clone().normalize());
   beams.push(new T.Matrix4().compose(a.lerp(b,.5),q,new T.Vector3(r,v.length(),r)));
 }
 for(let i=0;i<11;i++){
   const y=3+i*2.3,base=5*(1-i/13)**2+.26,top=5*(1-(i+1)/13)**2+.26;
   for(const side of [-1,1]){
     beam(side*base,y,side*top,y+2.3,39,.19);
     beam(side*base,y,-side*top,y+2.3,39,.075);
   }
   box(0,y,39,base*2,.11,1,'#ffb15a',true);
 }
 const mast=new T.InstancedMesh(cube,steel,beams.length);beams.forEach((m,i)=>mast.setMatrixAt(i,m));city.add(mast);
 for(const y of [14,23]){
   const width=y===14?5.8:3.2;
   box(0,y,39,width,1.8,3,'#37223b');
   for(const dy of [-.85,0,.85])box(0,y+dy,39,width+.1,.23,3.1,dy?'#ff7e34':'#ffe6ad',true);
   haloAt(0,y,37,10,4,Math.PI,'#ff652d');
 }
 for(let i=0;i<9;i++)box(0,28+i*.77,39,.32,.77,.32,i%2?'#ffe2bc':'#ff3520',true);
 haloAt(0,34.4,38,3,3,Math.PI,'#ff4726');
 const haze=new T.InstancedMesh(quad,new T.MeshBasicMaterial({map:softMap,transparent:true,opacity:.44,blending:T.AdditiveBlending,depthWrite:false}),lights.length);
 lights.forEach(([m,c],i)=>{haze.setMatrixAt(i,m);haze.setColorAt(i,c)});city.add(haze);
 // A lightweight scrolling curtain of rain catches the neon.
 const drops=new Float32Array(1800);
 for(let i=0;i<drops.length;i+=6){
   const x=random()*28-14,y=random()*16,z=random()*60-30;
   drops.set([x,y,z,x+.024,y+.15,z],i);
 }
 const rain=new T.LineSegments(new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(drops,3)),new T.LineBasicMaterial({color:0xc5d7ff,transparent:true,opacity:.23,depthWrite:false}));
 const second=rain.clone();city.add(rain,second);
 W.setQuality=pr=>{rain.visible=second.visible=!!pr.bloom};
 flush();
 W.occluders=walls;
 W.collide=(x,z,r=.35)=>{
   if(x>90){
     x=T.MathUtils.clamp(x,116,124);
     return [x,T.MathUtils.clamp(z,-4,Math.abs(x-120)<2.3+r?2.5-r:3.55)];
   }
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
   const m=new T.Mesh(new T.PlaneGeometry(1.28,1.28).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0x080519,map:softMap,transparent:true,opacity:.85,depthWrite:false}));
   scene.add(m);return m;
 };
 W.update=(dt,t)=>{train.position.x=(t*9)%126-78;rain.position.y=-(t*7%16);second.position.y=rain.position.y+16};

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
 // Slatted walnut panels, framed luminous art, bedside tables and skylight trim.
 const framed=[];
 for(const side of [-1,1]){
   for(let j=0;j<7;j++)room(side*(3.28+j*.38),2.5,5.87,.28,5,.14,'#6c3f37');
   for(let j=0;j<3;j++)room(side*2.65,.16+j*.22,4.28,.91,.17,.04,'#764542');
   room(side*4.77,2.35,-5.5,.65,4.7,.5,'#663748');
   for(let j=0;j<7;j++)room(side*(4.06+.15*j),2.35,-5.15,.11,4.6,.24,'#966570');
   room(0,4.18,side*5.87,11.7,.05,.06,'#ffce89',true);
   room(side*5.81,4.18,0,.06,.05,11.7,'#ffce89',true);
 }
 for(let panel=-1;panel<=1;panel++){
   const canvas=document.createElement('canvas');canvas.width=256;canvas.height=384;
   const g=canvas.getContext('2d');g.fillStyle='#231431';g.fillRect(0,0,256,384);
   g.fillStyle='#ffe4a8';g.beginPath();g.arc(120-panel*220,130,101,0,Math.PI*2);g.fill();
   for(let i=0;i<14;i++){
     g.fillStyle=['#642651','#9c3859','#542350','#241632'][i%4];
     g.beginPath();g.moveTo(0,384);
     for(let j=0;j<=256;j++)g.lineTo(j,210+i*13+Math.sin((j+panel*256)/66+i*.72)*28);
     g.lineTo(256,384);g.fill();
   }
   const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
   const art=new T.Mesh(quad,new T.MeshBasicMaterial({map}));framed.push(art);
   art.scale.set(1.34,2.04,1);art.rotation.y=Math.PI/2;art.position.set(114.23,2.55,panel*-1.48);suite.add(art);
 }
 const lamps=hotels.map(h=>sign(120,3.2,5.82,4.6,1.4,h.jp+' '+h.name.toUpperCase(),h.theme,h.color,Math.PI,suite));
 const glow=new T.PointLight(0xff4488,38,12);glow.position.set(118,3,2);suite.add(glow);
 const edge=new T.Mesh(new T.BoxGeometry(11.95,.12,11.95),new T.MeshBasicMaterial());edge.position.set(120,4.8,0);suite.add(edge);
 W.hotel=h=>{
   city.visible=!h;suite.visible=!!h;W.occluders=h?roomWalls:walls;
   if(h){
     velvet.color.set(['#81294e','#164865','#a85024'][hotels.indexOf(h)]);
     fabric.color.set(['#f2b0b5','#bcdaff','#ffe3bd'][hotels.indexOf(h)]);
     framed.forEach(art=>art.material.color.set(h.color).lerp(new T.Color(0xffffff),.54));
     glow.color.set(h.color);edge.material.color.set(h.color);lamps.forEach((m,i)=>m.visible=hotels[i]===h)}
 };
 return W;
}
