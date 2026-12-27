// Fixed-camera comparison shots for the visual overhaul.  BASE=... PREFIX=before|after Q='&q=high' node e2e/aaa-shots.mjs
import fs from 'node:fs';
import { launch, startAs, st, sleep } from './lib.mjs';
const OUT = process.env.OUT || new URL('../media/aaa/', import.meta.url).pathname; fs.mkdirSync(OUT, { recursive: true });
const PREFIX = process.env.PREFIX || 'after', Q = process.env.Q || '';
const W = +(process.env.W || 1280), Hh = +(process.env.H || 720);
const { browser, page, errors } = await launch({ width: W, height: Hh });
await startAs(page, 'rose', '?debug=1&seed=7' + Q);
const G = (fn, ...a) => page.evaluate(([fn, a]) => window.__game[fn](...a), [fn, a]);
const wait = +(process.env.WAIT || 3500);
const spots = [
  ['beach', async () => { await G('teleport', 0, 24, 0); await G('setCam', Math.PI + 0.45, 0.16, 4.5); }],
  ['town', async () => { await G('teleport', 0, 4, Math.PI); await G('setCam', 0.35, 0.22, 5.5); }],
  ['rose-close', async () => { await G('teleport', 0, 14, Math.PI); await G('setCam', Math.PI - 0.35, 0.08, 2.1); }],
  ['shore', async () => { await G('teleport', -4, 33.5, 0.6); await G('setCam', Math.PI - 0.7, 0.06, 3.6); }],
  ['overview', async () => { await G('teleport', -6, 18, 2.4); await G('setCam', 0.9, 0.55, 9); }],
  ['npc', async () => { await G('teleport', 0, 14, Math.PI / 2); await G('npcTo', 'michelle', 1.3, 14); await G('setCam', -0.6, 0.15, 3.4); }],
];
for (const [name, fn] of spots) { await fn(); await sleep(wait); await page.screenshot({ path: OUT + PREFIX + '-' + name + '.png' }); console.log('shot', PREFIX + '-' + name); }
await page.keyboard.press('KeyE'); await sleep(1500); await page.screenshot({ path: OUT + PREFIX + '-npc-menu.png' });
const s = await st(page); console.log('state', JSON.stringify({ q: s.quality, fps: s.fps }));
console.log('errors', errors.length, errors.slice(0, 3)); await browser.close();
