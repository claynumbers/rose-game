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
 await page.goto('http://localhost/preview/');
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
} finally {await browser.close()}
