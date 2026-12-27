// Group shot of the five new characters + close-ups of Elena and Fiona dancing. Usage: node e2e/new-chars-dance-shot.mjs [outDir]
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { sleep } from './lib.mjs';
const URL = process.env.BASE || 'http://127.0.0.1:5173/';
const OUT = process.argv[2] || '/workspace/rose-game/media/new-chars'; fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } });
const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(URL + '?debug=1&q=high'); await page.waitForSelector('#age-yes', { state: 'visible', timeout: 60000 }); await page.click('#age-yes');
await page.waitForSelector('.card[data-id=veronica]'); await page.click('.card[data-id=veronica]');
await page.waitForFunction(() => window.__game.state().running, null, { timeout: 240000 });
const G = (fn, ...a) => page.evaluate(([fn, a]) => window.__game[fn](...a), [fn, a]);
await page.addStyleTag({ content: '#hud,#hint,.tag,.nametag,#prompt,#toast{opacity:0!important}' });
const H = Math.PI, order = ['bianca', 'chloe', 'veronica', 'elena', 'fiona'], X = { bianca: -2.8, chloe: -1.4, veronica: 0, elena: 1.4, fiona: 2.8 }, Z0 = 14;
await G('teleport', 0, Z0, H);
const place = ([X, Z0, H]) => { const g = window.__game.G; for (const a of g.npcs) { if (X[a.id] === undefined) { a.x = 30; a.z = -30; a.state = 'idle'; a.timer = 1e9; a.sync(); continue; } a.x = X[a.id]; a.z = Z0 + (a.id === 'chloe' || a.id === 'elena' ? 0.25 : 0); a.heading = H + (a.id === 'bianca' ? 0.25 : a.id === 'fiona' ? -0.25 : 0); a.state = 'idle'; a.timer = 1e9; a.hold = true; a.sync(); a.ch.root.updateMatrixWorld(true); a.ch.springs?.reset(); a.ch.setExpression('smile', 600); a.ch.face.autoBlink = false; } };
await page.evaluate(place, [X, Z0, H]);
await G('setCam', H, 0.1, 5.2); await sleep(5000);
await page.screenshot({ path: OUT + '/all-five-group.png' });
const clips = {};
for (const id of ['elena', 'fiona']) {
  await page.evaluate(([id, X, Z0, H]) => { const g = window.__game.G; for (const a of g.npcs) { a.x = 30; a.z = -30; a.hold = true; a.sync(); }
    const a = g.npcs.find(n => n.id === id); a.x = 0; a.z = Z0; a.heading = H; a.hold = true; a.anim = { until: 1e9 }; a.sync();
    const P = g.player; P.ch.root.visible = false; if (P.blob) P.blob.visible = false; window.__game.teleport(0, Z0 + 0.1, H);
    const names = [...a.ch.clips.keys()]; const c = ['belly', 'hiphop', 'salsa'].find(n => names.includes(n)) || names.find(n => /dance/i.test(n)); a.ch.play(c, { fade: 0, restart: true }); a.__c = c; }, [id, X, Z0, H]);
  clips[id] = await page.evaluate(([id]) => window.__game.G.npcs.find(n => n.id === id).__c, [id]);
  await G('setCam', H + 0.35, 0.05, 2.4); await sleep(2600); await page.screenshot({ path: OUT + '/' + id + '-dance-closeup.png' });
  await sleep(700); await page.screenshot({ path: OUT + '/' + id + '-dance-closeup-2.png' });
}
await page.evaluate(() => { const P = window.__game.G.player; P.ch.root.visible = true; if (P.blob) P.blob.visible = true; });
console.log('clips', JSON.stringify(clips), 'errors', errors.length, errors.slice(0, 3)); await browser.close();
