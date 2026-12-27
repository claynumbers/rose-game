// Live check: 4 new characters load, Veronica absent, console clean, group screenshot. Credentials from env, never printed.
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { sleep } from './lib.mjs';
const URL = 'https://138-197-108-128.sslip.io/';
const OUT = '/workspace/rose-game/media/new-chars'; fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2, httpCredentials: { username: 'player', password: process.env.GAME_PASSWORD } });
const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push('PAGEERROR ' + e.message)); page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()); });
page.on('response', r => { if (r.status() >= 400) errors.push('HTTP ' + r.status() + ' ' + r.url().replace(URL, '/')); });
const v = await ctx.request.get(URL + 'characters/veronica/model.glb'); console.log('veronica model.glb HTTP', v.status());
const ro = await (await ctx.request.get(URL + 'characters/roster.json')).json(); console.log('live roster', ro.characters.map(c => c.id).join(','));
await page.goto(URL + '?debug=1&q=high'); await page.waitForSelector('#age-yes', { state: 'visible', timeout: 60000 }); await page.click('#age-yes');
await page.waitForSelector('.card'); console.log('cards', (await page.evaluate(() => [...document.querySelectorAll('.card')].map(c => c.dataset.id))).join(','));
await page.click('.card[data-id=fiona]');
await page.waitForFunction(() => window.__game.state().running, null, { timeout: 300000 });
const G = (fn, ...a) => page.evaluate(([fn, a]) => window.__game[fn](...a), [fn, a]);
await page.addStyleTag({ content: '#hud,#hint,.tag,.nametag,#prompt,#toast{opacity:0!important}' });
const H = Math.PI, Z0 = 14, X = { bianca: -2.1, chloe: -0.7, elena: 0.7, fiona: 2.1 };
await G('teleport', 0, Z0, H);
await page.evaluate(([X, Z0, H]) => { const g = window.__game.G; for (const a of g.npcs) { if (X[a.id] === undefined) { a.x = 30; a.z = -30; a.state = 'idle'; a.timer = 1e9; a.sync(); continue; } a.x = X[a.id]; a.z = Z0 + (a.id === 'chloe' || a.id === 'elena' ? 0.2 : 0); a.heading = H + (a.id === 'bianca' ? 0.2 : a.id === 'fiona' ? -0.2 : 0); a.state = 'idle'; a.timer = 1e9; a.hold = true; a.sync(); a.ch.root.updateMatrixWorld(true); a.ch.springs?.reset(); a.ch.setExpression('smile', 600); a.ch.face.autoBlink = false; } }, [X, Z0, H]);
await sleep(1500);
console.log('actors', await page.evaluate(() => window.__game.G.actors.map(a => a.id + (a.ch.cloth ? '+cloth' : '')).join(',')));
console.log('player meshes', await page.evaluate(() => { let n = 0; window.__game.G.player.ch.model.traverse(o => { if (o.isMesh) n++; }); return n; }));
await G('setCam', H, 0.1, 5.0); await sleep(5000);
await page.screenshot({ path: OUT + '/live-four.png' });
for (const id of ['bianca', 'chloe', 'elena']) {
  await page.evaluate(([id]) => { const g = window.__game.G; const a = g.actors.find(a => a.id === id); const P = g.player; if (a !== P) { P.ch.root.visible = false; if (P.blob) P.blob.visible = false; } window.__game.teleport(a.x, a.z + 0.1, Math.PI); }, [id]);
  await G('setCam', H + 0.2, 0.05, 2.4); await sleep(1800); await page.screenshot({ path: OUT + '/live-' + id + '.png' });
}
await sleep(1000);
console.log('errors/warnings', errors.length, JSON.stringify(errors.slice(0, 8))); await browser.close();
