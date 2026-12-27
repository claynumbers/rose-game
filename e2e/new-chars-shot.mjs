// Screenshots of the five new characters in the game world. Usage: node e2e/new-chars-shot.mjs [outDir]   (BASE/HOSTED_URL via env)
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { sleep } from './lib.mjs';
const URL = process.env.HOSTED_URL || process.env.BASE || 'http://127.0.0.1:5173/';
const OUT = process.argv[2] || '/workspace/rose-game/media/new-chars'; fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, ...(process.env.HOSTED_URL ? { httpCredentials: { username: 'player', password: process.env.GAME_PASSWORD } } : {}) });
const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(URL + '?debug=1&q=high'); await page.waitForSelector('#age-yes', { state: 'visible', timeout: 60000 }); await page.click('#age-yes');
await page.waitForSelector('.card[data-id=veronica]'); await page.click('.card[data-id=veronica]');
await page.waitForFunction(() => window.__game.state().running, null, { timeout: 240000 });
const G = (fn, ...a) => page.evaluate(([fn, a]) => window.__game[fn](...a), [fn, a]);
await page.addStyleTag({ content: '#hud,#hint,.tag,.nametag,#prompt,#toast{opacity:0!important}' });
const H = Math.PI, order = ['bianca', 'chloe', 'veronica', 'elena', 'fiona'], X = { bianca: -2.8, chloe: -1.4, veronica: 0, elena: 1.4, fiona: 2.8 }, Z0 = 14;
await G('teleport', 0, Z0, H);
await page.evaluate(([X, Z0, H]) => { const g = window.__game.G; for (const a of g.npcs) { if (X[a.id] === undefined) { a.x = 30; a.z = -30; a.state = 'idle'; a.timer = 1e9; a.sync(); continue; } a.x = X[a.id]; a.z = Z0 + (a.id === 'chloe' || a.id === 'elena' ? 0.25 : 0); a.heading = H + (a.id === 'bianca' ? 0.25 : a.id === 'fiona' ? -0.25 : 0); a.state = 'idle'; a.timer = 1e9; a.sync(); a.ch.root.updateMatrixWorld(true); a.ch.springs?.reset(); a.ch.setExpression('smile', 600); a.ch.face.autoBlink = false; } window.__game.G.player.ch.setExpression('smile', 600); }, [X, Z0, H]);
await G('setCam', H + 0.0, 0.1, 5.2); await sleep(5000);
await page.screenshot({ path: OUT + '/all-five.png' });
for (const id of order) { // one each: the (hidden) player stands at the character so the follow camera frames her
  await page.evaluate(([id]) => { const g = window.__game.G; const a = g.actors.find(a => a.id === id); const P = g.player; if (a !== P) { P.ch.root.visible = false; P.blob.visible = false; window.__game.teleport(a.x, a.z + 0.1, Math.PI); } }, [id]);
  await G('setCam', H + 0.3, 0.06, 2.7); await sleep(1800); await page.screenshot({ path: OUT + '/' + id + '.png' });
  if (id === 'elena') { await G('setCam', H + 0.3, -0.05, 1.5); await sleep(1200); await page.screenshot({ path: OUT + '/elena-hip-closeup.png' }); }
  await page.evaluate(() => { const P = window.__game.G.player; P.ch.root.visible = true; P.blob.visible = true; });
}
// Veronica dancing (cloth) from the player seat
await G('teleport', 0, Z0, H); await page.keyboard.press('KeyT'); await page.waitForSelector('#emotes', { state: 'visible' }); await page.click('#emotes button[data-n="4"]');
await G('setCam', H + 0.5, 0.1, 3.0); await sleep(3200); await page.screenshot({ path: OUT + '/veronica-dance-cloth.png' });
console.log('errors', errors.length, errors.slice(0, 3)); await browser.close();
