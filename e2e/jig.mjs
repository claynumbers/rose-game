import { launch, startAs, st, sleep } from './lib.mjs';
const { browser, page, errors } = await launch({ width: 640, height: 400 });
await startAs(page, 'rose', '?debug=1&lowfx=1'); await sleep(3000);
const samp = async (label, n = 8) => { const out = []; for (let i = 0; i < n; i++) { const j = await page.evaluate(() => window.__game.jiggle()); out.push(j.bones.slice(0, 4).map(b => b.dev).join('/')); await sleep(250); } console.log(label, out.join('  ')); };
await samp('idle(heading0)');
await page.evaluate(() => window.__game.teleport(0, 14, Math.PI)); await samp('after teleport heading pi');
await page.keyboard.down('KeyS'); await sleep(1200); await samp('walking'); await page.keyboard.up('KeyS'); await sleep(2500); await samp('stopped');
console.log(JSON.stringify(await page.evaluate(() => window.__game.state().player)), errors);
await browser.close();
