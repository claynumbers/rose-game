// v2 shots: group of five, face close-up of each, Fiona mid belly dance (+ extras). Usage: node e2e/new-chars-v2-shot.mjs [outDir]
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { sleep } from './lib.mjs';
const URL = process.env.BASE || 'http://127.0.0.1:5173/';
const OUT = process.argv[2] || '/workspace/rose-game/media/new-chars/v2'; fs.mkdirSync(OUT, { recursive: true });
const SUF = process.env.SUF || '';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: +(process.env.DSF || 1) });
const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text()); });
await page.goto(URL + '?debug=1&q=high'); await page.waitForSelector('#age-yes', { state: 'visible', timeout: 60000 }); await page.click('#age-yes');
await page.waitForSelector('.card[data-id=veronica]'); await page.click('.card[data-id=veronica]');
await page.waitForFunction(() => window.__game.state().running, null, { timeout: 240000 });
const G = (fn, ...a) => page.evaluate(([fn, a]) => window.__game[fn](...a), [fn, a]);
await page.addStyleTag({ content: '#hud,#hint,.tag,.nametag,#prompt,#toast{opacity:0!important}' });
const H = Math.PI, order = ['bianca', 'chloe', 'veronica', 'elena', 'fiona'], X = { bianca: -2.8, chloe: -1.4, veronica: 0, elena: 1.4, fiona: 2.8 }, Z0 = 14;
await G('teleport', 0, Z0, H);
await page.evaluate(([X, Z0, H]) => { const g = window.__game.G; for (const a of g.npcs) { if (X[a.id] === undefined) { a.x = 30; a.z = -30; a.sync(); continue; } a.x = X[a.id]; a.z = Z0; a.heading = H; a.state = 'idle'; a.timer = 1e9; a.hold = true; a.sync(); a.ch.face.autoBlink = false; a.ch.setExpression('smile', 600); } }, [X, Z0, H]);
const shots = [['veronica', 0.22, 0.03, 1.6, { x: 300, y: 200, width: 1000, height: 560 }, 'detail-veronica-shoulders'], ['veronica', -0.25, 0.05, 1.5, { x: 300, y: 200, width: 1000, height: 560 }, 'detail-veronica-shoulders-other'], ['fiona', 0.15, 0.1, 1.2, { x: 300, y: 100, width: 1000, height: 560 }, 'detail-fiona-neck']];
for (const [id, yaw, pitch, dist, clip, name] of shots) {
  await page.evaluate(([id, X]) => { const g = window.__game.G; const a = g.actors.find(a => a.id === id); const P = g.player; if (a !== P) { P.ch.root.visible = false; if (P.blob) P.blob.visible = false; } else { P.ch.root.visible = true; } window.__game.teleport(a === P ? 0 : a.x, a === P ? 14 : a.z + 0.1, Math.PI); }, [id, X]);
  await G('setCam', H + yaw, pitch, dist); await sleep(2200); await page.screenshot({ path: OUT + '/' + name + '.png', clip });
}
console.log('done', errors.length); await browser.close();
