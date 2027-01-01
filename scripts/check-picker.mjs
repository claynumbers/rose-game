import './test-talk.mjs';
import {chromium} from 'playwright-core';
import {readFileSync} from 'node:fs';
const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try{
 // Review just the public environment, independent of saves or installed content.
 const review=await browser.newPage({viewport:{width:420,height:704}});
 await review.route('**/*',route=>{
   const path=new URL(route.request().url()).pathname.slice(1);
   if(!path)return route.fulfill({contentType:'text/html',body:'<style>*{margin:0}</style><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script>'});
   if(!path.startsWith('node_modules/three/')&&path!=='src/tokyo.js')return route.abort();
   return route.fulfill({path,contentType:'text/javascript'});
 });
 await review.goto('http://localhost/');
 const shots=await review.evaluate(async()=>{
   const T=await import('three'),{buildTokyo,hotels}=await import('/src/tokyo.js');
   const r=new T.WebGLRenderer({antialias:true}),s=new T.Scene(),c=new T.PerspectiveCamera(58,420/704,.12,3000);
   r.setSize(420,704);r.toneMapping=T.ACESFilmicToneMapping;
   const w=buildTokyo(s,r);w.update(.01,6);
   return [[0,2.2,8.75,0,1.45,13],[-.1,1.9,8,-5,1.7,4],[120,1.9,-3,120,1.35,1,0],[0,2.15,14,0,2,-10]].map(([x,y,z,a,b,d,h])=>{
     w.hotel(hotels[h]);c.position.set(x,y,z);c.lookAt(a,b,d);r.render(s,c);
     return r.domElement.toDataURL('image/jpeg',.78).split(',')[1];
   });
 });
 shots.forEach((shot,i)=>{for(const part of shot.match(/.{1,4000}/g))console.log('CITYSHOT'+i+' '+part)});
 await review.close();
 const page=await browser.newPage({viewport:{width:430,height:729},isMobile:true,hasTouch:true});
 page.on('pageerror',e=>console.error(e));
 page.on('console',m=>{if(m.type()==='error')console.error(m.text())});
 // Exercise the installed animation loader with synthetic data only.
 const rest=[[0,.95,0],[0,.1,0],[0,.1,0],[0,.1,0],[0,.16,0],[0,.12,0]];
 for(const sign of [1,-1])rest.push([sign*.05,.1,0],[sign*.13,0,0],[sign*.24,0,0],[sign*.24,0,0],[sign*.09,0,0],[0,-.42,0],[0,-.42,0],[0,0,.12]);
 const rotation=rest.flatMap(()=>[0,0,0,1]),frame=[...rest[0],...rotation];
 const data=Buffer.from(new Float32Array([...frame,...frame]).buffer).toString('base64');
 const fixture={format:'rose-pairs-1',rest,rotation,sets:[{label:'Test pair',prop:'Platform',pairs:Array.from({length:4},()=>[data,data])}]};
 let rosterURL;
 await page.route('**/*',async route=>{
   const path=new URL(route.request().url()).pathname;
   if(!path.startsWith('/')||path.includes('..'))return route.abort();
   if(path.includes('roster'))rosterURL=path;
   try{
     const file='build-output/'+(path.slice(1)||'index.html');
     if(path.endsWith('.js')){
       const code=readFileSync(file,'utf8').replace('ROSE_INSTALLED_MOTION_V1',Buffer.from(JSON.stringify(fixture)).toString('base64'));
       return await route.fulfill({body:code,contentType:'text/javascript'});
     }
     await route.fulfill({path:file});
   }
   catch{await route.abort()}
 });
 await page.goto('http://localhost/?debug&map=tokyo');
 await page.locator('#age-yes').tap({timeout:12000});
 await page.locator('#cards .card').first().waitFor({timeout:10000});
 const ids=await page.locator('#cards .card').evaluateAll(els=>els.map(e=>e.dataset.id));
 console.log('Mobile picker',rosterURL,ids);
 if(!rosterURL?.includes('roster-')||ids.length!==11)throw Error('Wrong picker');
 for(const id of ['max','olivia','sam','kira','taylor']){
   const card=page.locator('#cards [data-id="'+id+'"]');
   await card.tap({trial:true,timeout:5000});
   const url=JSON.parse(readFileSync('build-output/characters/roster.json')).characters.find(c=>c.id===id).model;
   if(!url.includes('model-'))throw Error(url);
 }
 await page.locator('#cards [data-id="taylor"]').tap();
 await page.locator('#select').waitFor({state:'hidden',timeout:5000});
 await page.waitForFunction(()=>window.__game.state().running||document.getElementById('load-title').textContent==='Failed to load',null,{timeout:150000});
 await page.evaluate(()=>{
   const api=window.__game;
   if(api.state().npcs.length!==10)throw Error(document.getElementById('load-msg').textContent);
   api.G.save.gameTime+=5;
 });
 await page.waitForFunction(()=>document.querySelector('#buzz').textContent.includes('Has gossip'),null,{timeout:60000});
 await page.evaluate(()=>{
   const api=window.__game, g=api.G;
   const e=g.save.everybodyTalks.taylor.event;
   api.npcTo(e.to,g.player.x+.75,g.player.z);
   window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyE'}));
 });
 await page.locator('[data-act="buzz1"]').tap({timeout:20000});
 const phase=await page.evaluate(()=>window.__game.G.save.everybodyTalks.taylor.event.phase);
 if(phase!=='check')throw Error('Rumor did not advance');
 console.log('Everybody Talks mobile conversation passed');
 await page.evaluate(()=>{
   const g=window.__game.G;
   if(g.cfg.intimate.some(it=>it.placeholder))throw Error('Placeholder in menu');
   g.menu.a.st.charm=100;g.menu.a.st.mood=80;
 });
 await page.locator('[data-act="__intimate"]:enabled').tap({timeout:25000});
 await page.locator('[data-act="duet_sway"]').tap({timeout:25000});
 for(const mode of ['sway','embrace','cheek']){
   await page.waitForFunction(m=>{
     const g=window.__game.G,p=g.pair;
     return p?.it.duet===m && g.clock-p.t0>1.1 && p.saved?.size===16;
   },mode,{timeout:60000});
   await page.evaluate(()=>{
     const p=window.__game.G.pair;
     for(const bone of p.saved.keys())if(!bone.matrixWorld.elements.every(Number.isFinite))throw Error('Invalid duet pose');
   });
   if(mode==='cheek')break;
   await page.getByRole('button',{name:'Next',exact:true}).tap();
 }
 await page.getByRole('button',{name:'Previous',exact:true}).tap();
 if(await page.evaluate(()=>window.__game.state().pair)!=='duet_embrace')throw Error('Previous failed');
 await page.getByRole('button',{name:'Stop',exact:true}).tap();
 if(await page.evaluate(()=>window.__game.state().pair))throw Error('Stop failed');
 await page.evaluate(()=>{
   const g=window.__game.G;
   const a=g.npcs.find(n=>n.st.charm===100);
   window.__game.npcTo(a.id,g.player.x+.65,g.player.z);
   window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyE'}));
 });
 await page.locator('[data-act="__intimate"]:enabled').tap();
 await page.locator('[data-act="local_0"]').tap();
 await page.getByRole('button',{name:'Hide',exact:true}).tap();
 if(await page.locator('#pairbar, #tags, #hud').evaluateAll(nodes=>nodes.some(n=>n.getClientRects().length)))throw Error('Overlay still visible');
 const yaw=await page.evaluate(()=>window.__game.G.cam.yaw);
 for(let i=0;i<4;i++){
   await page.mouse.move(370,310);await page.mouse.down();await page.mouse.move(60,310);await page.mouse.up();
 }
 if(Math.abs(await page.evaluate(()=>window.__game.G.cam.yaw)-yaw)<2*Math.PI)throw Error('Orbit blocked');
 await page.getByRole('button',{name:'Show controls'}).tap();
 const framing=()=>page.evaluate(()=>{
   const {pair,player,cam}=window.__game.G;
   return JSON.stringify([pair.view,player.lock.heading,cam.yaw,cam.pitch,cam.dist]);
 });
 const orbit=await framing();
 await page.waitForFunction(()=>{
   const g=window.__game.G, t=g.cam.t, goal=t.clone().set(0,0,0);
   for(const a of [g.player,g.pair.npc]){
     const b=a.ch.roles;
     goal.addScaledVector(b.hips.getWorldPosition(t.clone()),.2);
     goal.addScaledVector((b.spine2||b.spine1||b.neck||b.head).getWorldPosition(t.clone()),.3);
   }
   return goal.distanceTo(t)<.12;
 },null,{timeout:45000});
 await page.getByRole('button',{name:'Free Cam',exact:true}).tap();
 const start=await framing();
 const session=await page.context().newCDPSession(page);
 const touch=(type,points)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([x,y],id)=>({x,y,id}))});
 await touch('touchStart',[[100,225],[230,225]]);
 await touch('touchMove',[[110,260],[310,260]]);
 await touch('touchEnd',[]);
 await page.waitForFunction(initial=>window.__game.G.pair.view.free.pos.y!==initial,JSON.parse(start)[0].free.pos.y);
 const before=await framing();
 await page.getByRole('button',{name:'Hide',exact:true}).tap();
 for(const name of ['Next animation','Previous animation']){
   const arrow=page.getByRole('button',{name,exact:true});
   const box=await arrow.boundingBox();
   if(!box||box.width<44||box.height<44||box.x+box.width>430||box.y+box.height>729)throw Error('Mini control outside safe bounds');
   await arrow.tap();
   const id=await page.evaluate(()=>window.__game.state().pair);
   if(!id || (id==='local_0')!==name.startsWith('Previous'))throw Error('Hidden cycle failed');
   if(await page.locator('#pairbar').isVisible() || await framing()!==before)throw Error('Hidden cycle disturbed the view');
 }
 await page.getByRole('button',{name:'Show controls'}).tap();
 if(await page.locator('#mini-controls').isVisible())throw Error('Mini controls still visible');
 console.log('Hidden animation cycling and free camera lock passed');
 if(before===start)throw Error('Free camera did not move');
 await page.getByRole('button',{name:'Next',exact:true}).tap();
 if(await framing()!==before || await page.evaluate(()=>window.__game.state().pair)==='local_0')throw Error('Next changed framing or failed');
 await page.getByRole('button',{name:'Previous',exact:true}).tap();
 if(await framing()!==before)throw Error('Previous changed framing');
 console.log('360 orbit, Hide/Show and stable camera passed');
 for(const word of ['Swap','Pose 1','Pose 2','Finish','Loop']){
   await page.getByRole('button',{name:word,exact:true}).tap();
   if(await framing()!==before)throw Error(word+' changed framing');
   if(!(await page.evaluate(()=>window.__game.G.pair.clipA.startsWith('rp_private_'))))throw Error('Pair import fallback');
 }
 await page.getByRole('button',{name:'Recenter',exact:true}).tap();
 if(await framing()!==orbit)throw Error('Orbit settings lost');
 console.log('Torso focus, free camera, touch movement and recenter passed');
 await page.getByRole('button',{name:'Stop',exact:true}).tap();
 console.log('Automatic animation load, playback, swapping and cycling passed');
 await page.evaluate(()=>{
   const api=window.__game,g=api.G;
   const key=code=>window.dispatchEvent(new KeyboardEvent('keydown',{code}));
   const click=id=>{
     const el=document.querySelector('#menu [data-act="'+id+'"]');
     if(!el||el.disabled)throw Error('Missing '+id);
     el.click();
   };
   const meet=a=>{
     for(const [i,n] of g.npcs.entries())api.npcTo(n.id,g.player.x+6+i,g.player.z);
     api.npcTo(a.id,g.player.x,g.player.z);
     a.st.charm=100;a.st.mood=80;key('KeyE');
     if(g.menu?.a!==a)throw Error('Wrong resident');
   };
   const [a,b]=g.npcs;
   meet(a);click('rel-menu');click('rel-exclusive');click('__leave');
   for(let i=0;i<3;i++){
     meet(b);
     const diary=JSON.stringify(g.save.everybodyTalks),x=g.player.x;
     click('hotels');click('suite-'+i);click('local_0');
     if(!api.state().privateRoom||g.player.x<100)throw Error('Room missing');
     key('BracketRight');key('KeyE');
     if(api.state().privateRoom||g.player.x!==x||a.st.charm!==100||diary!==JSON.stringify(g.save.everybodyTalks))throw Error('Room privacy failed');
   }
   console.log('Tokyo private visits, cycling, checkout passed');
   meet(b);click('__intimate');
   if(g.menu.sub!=='warning')throw Error('Missing consequence preview');
   click('__proceed');click('local_0');
   if(a.st.charm!==75)throw Error('Missing penalty');
   key('BracketRight');key('KeyE');
   if(a.st.charm!==75)throw Error('Duplicate penalty');
   key('Escape');
 });
 await page.locator('#pause [data-act=lovers]').tap();
 if(!(await page.locator('#lover-list').innerText()).includes('Hurt'))throw Error('Missing relationship history');
 await page.locator('#lover-back').tap();
 console.log('Relationship conversation, warning, single penalty and Lovers menu passed');
 await page.locator('#pause [data-act=resume]').tap();
 await page.evaluate(()=>{
   const api=window.__game,g=api.G;
   const key=code=>window.dispatchEvent(new KeyboardEvent('keydown',{code}));
   const diary=JSON.stringify(g.save.everybodyTalks);
   for(const [name,x,z] of [['Sakura',-5,4],['Aoi',5,-4],['Tsuki',-5,-18],['Tsuki',-15,-13],['Aoi',15,-9],['Sakura',-15,9]]){
     api.teleport(x,z);key('KeyE');
     if(api.state().privateRoom!==name||g.player.x<100||g.pair)throw Error('Door failed: '+name+' '+x+' '+z);
     document.querySelector('#room-out').click();
     if(api.state().privateRoom||g.player.x!==x||g.player.z!==z||diary!==JSON.stringify(g.save.everybodyTalks))throw Error('Solo checkout failed');
   }
   api.teleport(-5,4);
   g.npcs[1].st.charm=100;g.npcs[1].st.mood=80;
 });
 await page.locator('#prompt').filter({hasText:'Enter Sakura Hotel'}).tap({timeout:45000});
 await page.locator('#room-invite').tap();
 await page.locator('#guest-list button:enabled').first().tap();
 await page.locator('#guest-list button').first().tap();
 await page.waitForFunction(()=>window.__game.state().privateRoom==='Sakura'&&!!window.__game.G.pair);
 await page.getByRole('button',{name:'Stop',exact:true}).tap();
 if(await page.evaluate(()=>window.__game.state().privateRoom))throw Error('Guest checkout failed');
 console.log('Six hotel doors, mobile walk-in, invitation and checkout passed');
} finally {await browser.close()}
