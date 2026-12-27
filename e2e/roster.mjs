// Data-driven roster checks: every roster entry can be the player (others become NPCs), and a dropped file works.
import fs from 'node:fs';
import { launch, startAs, st, sleep, BASE } from './lib.mjs';
let fails = 0; const check = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (x !== undefined ? '  ' + JSON.stringify(x) : '')); if (!c) fails++; };
const ids = JSON.parse(fs.readFileSync(new URL('../public/characters/roster.json', import.meta.url))).characters.map(c => c.id);
for (const id of ids.filter(i => i !== 'rose')) {
  const { browser, page, errors } = await launch({ width: 640, height: 400 });
  await startAs(page, id, '?debug=1&lowfx=1'); await sleep(2500);
  const s = await st(page); check(s.player.id === id && s.npcs.length === ids.length - 1 && s.npcs.some(n => n.id === 'rose'), 'player=' + id + ': others (incl. Rose) spawn as NPCs', s.npcs.map(n => n.id));
  // hold W until she has actually moved (the sim runs slower than real time on a loaded box / software GL), read state while still held
  await page.keyboard.down('KeyW'); let s2 = s; for (let i = 0; i < 16; i++) { await sleep(500); s2 = await st(page); if (Math.hypot(s2.player.x - s.player.x, s2.player.z - s.player.z) > 0.3) break; } await page.keyboard.up('KeyW');
  check(Math.hypot(s2.player.x - s.player.x, s2.player.z - s.player.z) > 0.3 || s2.player.speed > 0, id + ' walks', s2.player.clip);
  if (id === 'alex') { const j = await page.evaluate(() => window.__game.G.npcs.find(n => n.id === 'rose').ch.springs.springs.length); check(j === 13, 'Rose as an NPC keeps her 13 spring bones', j); }
  check(errors.length === 0, id + ': no console errors', errors.slice(0, 3)); await browser.close();
}
{ // dropped file -> custom player character (uses Michelle.glb as a stand-in for a Tripo export)
  const { browser, page, errors, logs } = await launch({ width: 640, height: 400 });
  await page.goto(BASE + '?debug=1&lowfx=1'); await page.waitForSelector('#age-yes'); await page.click('#age-yes'); await page.waitForSelector('.card');
  await page.setInputFiles('#file', new URL('../public/models/Michelle.glb', import.meta.url).pathname);
  await page.waitForSelector('.card[data-id=custom-1]'); await page.click('.card[data-id=custom-1]');
  await page.waitForFunction(() => window.__game.state().running, null, { timeout: 120000 }); await sleep(1500);
  const s = await st(page); check(s.player.id === 'custom-1' && s.player.clip === 'idle', 'dropped .glb loads as playable character with retargeted idle', s.player);
  check(errors.length === 0, 'dropped file: no console errors', errors.slice(0, 3)); await browser.close();
}
process.exit(fails ? 1 : 0);
