// Same-gender lotus capture. Usage: node e2e/lotus-samegender.mjs [player] [npc] [item] [outfile]
import { launch, startAs, sleep } from './lib.mjs';
const [P, NPC, ITEM, OUTF] = [process.argv[2] || 'rose', process.argv[3] || 'jade', process.argv[4] || 'lotus', process.argv[5] || '/workspace/rose-game/media/mocap-demo/lotus-samegender.png'];
const { browser, page, errors } = await launch({ width: 1100, height: 650 });
await startAs(page, P);
const G = (fn, ...a) => page.evaluate(([fn, a]) => window.__game[fn](...a), [fn, a]);
const ALL = ['rose', 'michelle', 'jade', 'alex', 'marcus', 'nia'];
for (const o of ALL.filter(x => x !== P && x !== NPC)) await G('npcTo', o, 30, 30);
await G('teleport', 0, 4, 0); await G('npcTo', NPC, 0, 5.2); await G('setCharm', NPC, 100); await sleep(1200);
await page.keyboard.press('KeyE'); await page.waitForSelector('#menu', { state: 'visible' }); await sleep(500);
await page.click('#menu button[data-act=__intimate]'); await sleep(300);
console.log('intimate labels:', await page.$$eval('#menu button', b => b.map(x => x.innerText.replace(/\s+/g, ' ') + (x.disabled ? ' [disabled]' : ''))));
await page.screenshot({ path: OUTF.replace(/\.png$/, '-menu.png') });
await page.click('#menu button[data-act=' + ITEM + ']'); await page.waitForFunction(id => window.__game.state().pair === id, ITEM); await sleep(6000);
const info = await page.evaluate(() => { const g = window.__game.G, p = g.pair; const w = ch => ch.mixer._actions.filter(a => a.isScheduled()).map(a => ({ clip: a.getClip().name, w: +a.getEffectiveWeight().toFixed(2) }));
  return { pair: p.it.id, clipA: p.clipA, clipB: p.clipB, A: w(g.player.ch), B: w(p.npc.ch), cur: [g.player.ch.curName, p.npc.ch.curName], dist: +Math.hypot(g.player.x - p.npc.x, g.player.z - p.npc.z).toFixed(3), recoveries: [g.player.ch.recoveries || 0, p.npc.ch.recoveries || 0] }; });
console.log(JSON.stringify(info));
const angles = [[Math.PI / 2, 0.05, 2.3], [0.9, 0.2, 2.6], [0.0, 0.12, 2.3]];
let i = 0; for (const [yaw, pitch, dist] of angles) { await G('setCam', yaw, pitch, dist); await sleep(900); await page.screenshot({ path: OUTF.replace(/\.png$/, '-view' + (++i) + '.png') }); }
console.log('errors', errors.length, errors.slice(0, 3)); await browser.close();
