import { launch, startAs, sleep } from './lib.mjs';
const { browser, page } = await launch({ width: 1000, height: 700 });
await startAs(page, 'elena', '?debug=1&q=high'); await sleep(2500);
const G = (fn, ...a) => page.evaluate(([fn, a]) => window.__game[fn](...a), [fn, a]);
await page.addStyleTag({ content: '#hud,#hint,.tag,#prompt,#toast{opacity:0!important}' });
await G('teleport', 0, 14, Math.PI); await G('setCam', Math.PI + 0.3, 0.0, 2.8); await sleep(2500);
await page.screenshot({ path: '/tmp/el-a.png' });
await G('setJiggle', false); await sleep(1500); await page.screenshot({ path: '/tmp/el-b.png' });
// which bones are far from the body: report max distance of any bone from hips
const out = await page.evaluate(() => { const ch = window.__game.G.player.ch; ch.root.updateMatrixWorld(true); const hp = ch.roles.hips.getWorldPosition(ch.roles.hips.position.clone()); const r = []; ch.model.traverse(o => { if (o.isBone) { const p = o.getWorldPosition(o.position.clone()); r.push([o.name, +p.distanceTo(hp).toFixed(2)]); } }); r.sort((a, b) => b[1] - a[1]); return r.slice(0, 8); });
console.log(JSON.stringify(out)); await browser.close();
