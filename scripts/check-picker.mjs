import './test-talk.mjs';
import {chromium} from 'playwright-core';
import {readFileSync} from 'node:fs';
const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:430,height:729},isMobile:true,hasTouch:true});
 page.on('pageerror',e=>console.error(e));
 page.on('console',m=>{if(m.type()==='error')console.error(m.text())});
 let rosterURL;
 await page.route('**/*',async route=>{
   const path=new URL(route.request().url()).pathname;
   if(!path.startsWith('/preview/')||path.includes('..'))return route.abort();
   if(path.includes('roster'))rosterURL=path;
   try{await route.fulfill({path:'build-output/'+(path.slice(9)||'index.html')})}
   catch{await route.abort()}
 });
 await page.goto('http://localhost/preview/?debug');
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
 console.log('Paired interactions and cycling passed');
} finally {await browser.close()}
