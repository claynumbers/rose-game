// Visual + sanity test for the MasterPuppet lotus demo pair. Usage: node e2e/lotus.mjs [npcId] [outPrefix]
import { launch, startAs, st, sleep } from './lib.mjs';
const NPC = process.argv[2] || 'marcus', OUT = '/workspace/rose-game/media/mocap-demo/' + (process.argv[3] || 'lotus');
const { browser, page, logs, errors } = await launch({ width: 1100, height: 650 });
await startAs(page, 'rose');
const G = (fn, ...a) => page.evaluate(([fn, a]) => window.__game[fn](...a), [fn, a]);
await G('teleport', 0, 4, 0); await G('npcTo', NPC, 0, 5.2); await G('setCharm', NPC, 100); await sleep(1200);
await page.keyboard.press('KeyE'); await page.waitForSelector('#menu', { state: 'visible' }); await sleep(500);
await page.click('#menu button[data-act=__intimate]'); await sleep(300);
console.log('intimate labels:', await page.$$eval('#menu button', b => b.map(x => x.innerText.replace(/s+/g, ' '))));
await page.click('#menu button[data-act=lotus]'); await page.waitForFunction(() => window.__game.state().pair === 'lotus'); await page.addStyleTag({ content: '#pairbar,#hud,.tag,.nametag,#hint{opacity:0!important}' }); await sleep(6000);
const info = await page.evaluate(() => { const g = window.__game.G, p = g.pair; const w = ch => ch.mixer._actions.filter(a => a.isScheduled()).map(a => ({ clip: a.getClip().name, w: +a.getEffectiveWeight().toFixed(2), t: +a.time.toFixed(2) }));
  const hips = ch => { const b = ch.roles.hips; return b ? b.position.toArray().map(v => +v.toFixed(3)) : null; };
  return { A: w(g.player.ch), B: w(p.npc.ch), clipA: g.pair.clipA, clipB: g.pair.clipB, A_has: g.player.ch.has('lotus_female'), B_has: p.npc.ch.has('lotus_male'), retargetedA: g.player.ch.retargeted.filter(x => /lotus/.test(x)), retargetedB: p.npc.ch.retargeted.filter(x => /lotus/.test(x)), px: [g.player.x, g.player.z], nx: [p.npc.x, p.npc.z], guardA: g.player.ch.recoveries || 0, guardB: p.npc.ch.recoveries || 0 }; });
console.log(JSON.stringify(info));
const angles = [[0.0, 0.12, 2.3], [Math.PI / 2, 0.05, 2.3], [Math.PI, 0.12, 2.3], [-Math.PI / 2, 0.05, 2.3], [0.9, 0.2, 2.6], [2.4, 0.2, 2.6]];
let i = 0; for (const [yaw, pitch, dist] of angles) { await G('setCam', yaw, pitch, dist); await sleep(900); await page.screenshot({ path: OUT + '-' + (++i) + '.png' }); }
console.log('errors', errors.length, errors.slice(0, 3)); await browser.close();
