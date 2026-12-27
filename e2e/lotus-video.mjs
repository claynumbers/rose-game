// Deterministic frame-by-frame capture of the lotus pair (sim paused, animation time + camera set per frame) -> /tmp/lotusframes -> mp4
import { launch, startAs, sleep } from './lib.mjs';
import fs from 'fs';
const NPC = process.argv[2] || 'alex', FR = +(process.argv[3] || 150), DIR = '/tmp/lotusframes';
fs.rmSync(DIR, { recursive: true, force: true }); fs.mkdirSync(DIR, { recursive: true });
const { browser, page, errors } = await launch({ width: 960, height: 540 });
await startAs(page, 'rose');
const G = (fn, ...a) => page.evaluate(([fn, a]) => window.__game[fn](...a), [fn, a]);
await G('teleport', 0, 4, 0); await G('npcTo', NPC, 0, 5.2); await G('setCharm', NPC, 100); await sleep(800);
await page.keyboard.press('KeyE'); await page.waitForSelector('#menu', { state: 'visible' }); await page.click('#menu button[data-act=__intimate]'); await sleep(200);
await page.click('#menu button[data-act=lotus]'); await page.waitForFunction(() => window.__game.state().pair === 'lotus'); await sleep(6000);
await page.addStyleTag({ content: '#pairbar,#hud,.tag,.nametag,#hint,#toast{opacity:0!important}' });
await page.evaluate(() => { window.__game.G.paused = true; });
for (let i = 0; i < FR; i++) {
  const t = (i / 30) * 0.5 % 0.5, yaw = 0.35 + (i / FR) * Math.PI * 2 * 0.75;   // half speed (0.5x), 270 degree orbit
  await page.evaluate(([t, yaw]) => { const g = window.__game.G; for (const ch of [g.player.ch, g.pair.npc.ch]) { for (const a of ch.mixer._actions) if (a.isScheduled()) { a.time = t % a.getClip().duration; } ch.mixer.update(0); ch.root.updateMatrixWorld(true); } Object.assign(g.cam, { yaw, pitch: 0.14, dist: 2.4 }); }, [t, yaw]);
  await sleep(120); await page.screenshot({ path: DIR + '/f' + String(i).padStart(4, '0') + '.png' });
}
console.log('errors', errors.length); await browser.close();
