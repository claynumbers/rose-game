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
await page.evaluate(([X, Z0, H]) => { const g = window.__game.G; for (const a of g.npcs) { if (X[a.id] === undefined) { a.x = 30; a.z = -30; a.state = 'idle'; a.timer = 1e9; a.sync(); continue; } a.x = X[a.id]; a.z = Z0 + (a.id === 'chloe' || a.id === 'elena' ? 0.25 : 0); a.heading = H + (a.id === 'bianca' ? 0.25 : a.id === 'fiona' ? -0.25 : 0); a.state = 'idle'; a.timer = 1e9; a.hold = true; a.sync(); a.ch.root.updateMatrixWorld(true); a.ch.springs?.reset(); a.ch.setExpression('smile', 600); a.ch.face.autoBlink = false; } window.__game.G.player.ch.root.visible = true; }, [X, Z0, H]);
await G('setCam', H, 0.1, 5.2); await sleep(5000);
await page.screenshot({ path: OUT + '/all-five-group' + SUF + '.png' });
// face close-ups (hidden player stands at the character so the follow camera frames her)
const FD = +(process.env.FD || 1.6), FP = +(process.env.FP || 0.03);
for (const id of (process.env.IDS ? process.env.IDS.split(',') : order)) {
  await page.evaluate(([id]) => { const g = window.__game.G; const a = g.actors.find(a => a.id === id); const P = g.player; if (a !== P) { P.ch.root.visible = false; if (P.blob) P.blob.visible = false; } window.__game.teleport(a === P ? 0 : a.x, a === P ? 14 : a.z + 0.1, Math.PI); }, [id]);
  await page.evaluate(([id]) => { const g = window.__game.G; const P = g.player; const a = g.actors.find(a => a.id === id); if (a === P) { P.ch.root.visible = true; if (P.blob) P.blob.visible = true; } }, [id]);
  await G('setCam', H + 0.22, FP, FD); await sleep(2200); await page.screenshot({ path: OUT + '/face-' + id + SUF + '.png', clip: { x: 400, y: 0, width: 800, height: 450 } });
  await G('setCam', H, 0.1, 2.7); await sleep(1500); await page.screenshot({ path: OUT + '/body-' + id + SUF + '.png' });
}
// Fiona belly dance, three frames
await page.evaluate(([Z0, H]) => { const g = window.__game.G; for (const a of g.npcs) { a.x = 30; a.z = -30; a.hold = true; a.sync(); }
  const a = g.npcs.find(n => n.id === 'fiona'); a.x = 0; a.z = Z0; a.heading = H; a.hold = true; a.anim = { until: 1e9 }; a.sync(); a.ch.setExpression('smile', 600);
  const P = g.player; P.ch.root.visible = false; if (P.blob) P.blob.visible = false; window.__game.teleport(0, Z0 + 0.1, H); a.ch.play('belly', { fade: 0, restart: true }); }, [Z0, H]);
await G('setCam', H + 0.3, 0.05, 3.2);
for (let i = 0; i < 4; i++) { await sleep(i ? 650 : 2400); await page.screenshot({ path: OUT + '/fiona-belly-dance-' + (i + 1) + SUF + '.png' }); }
console.log('errors', errors.length, errors.slice(0, 6)); await browser.close();
