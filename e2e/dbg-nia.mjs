import { launch, startAs, st, sleep } from './lib.mjs';
const { browser, page, errors } = await launch({ width: 640, height: 400 });
await startAs(page, process.argv[2]||'nia', '?debug=1&lowfx=1'); await sleep(2500);
const s = await st(page); console.log('start', JSON.stringify(s.player));
await page.keyboard.down('KeyW');
for (let i=0;i<6;i++){ await sleep(1000); const t = await st(page); console.log(i, JSON.stringify(t.player)); }
await page.keyboard.up('KeyW');
const info = await page.evaluate(()=>{const P=window.__game.G.player; return {clips:[...P.ch.clips.keys()], cur:P.ch.curName, hasWalk:P.ch.clips.has('walk'), retargeted:P.ch.retargeted.slice(0,20)}});
console.log(JSON.stringify(info)); console.log('errors', errors.slice(0,3));
await browser.close();
