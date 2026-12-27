// Phone emulation (390x844 @3x, touch, iPhone UA): quality auto-detection, touch joystick / look / buttons, adaptive scaling.
// Also runs the tier-detection heuristics against a table of real GPU strings (fake GL object) in the page.
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { st, sleep, BASE } from './lib.mjs';
const OUT = new URL('../media/aaa/', import.meta.url).pathname; fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const check = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (x !== undefined ? '  ' + JSON.stringify(x) : '')); if (!c) fails++; };
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' });
const page = await ctx.newPage(); const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
const cdp = await ctx.newCDPSession(page);
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
await page.goto(BASE + '?debug=1&seed=3'); await page.evaluate(() => localStorage.clear()); await page.reload();
await page.waitForSelector('#age-yes', { state: 'visible', timeout: 60000 }); await page.tap('#age-yes'); await page.waitForSelector('.card'); await page.screenshot({ path: OUT + 'after-phone-select.png' });
await page.tap('.card[data-id=rose]'); await page.waitForFunction(() => window.__game.state().running, null, { timeout: 240000 });
await page.waitForSelector('#tbtns', { state: 'visible', timeout: 90000 }).catch(() => {}); await sleep(2000);   // first frames are slow on the software renderer
let s = await st(page); const q0 = s.quality;
console.log('PHONE CONTEXT quality:', JSON.stringify({ detected: q0.detected, why: q0.why, mode: q0.mode, tier: q0.tier, res: q0.res, mobile: q0.mobile, touch: q0.touch, gpu: q0.gpu }));
check(q0.mobile && q0.touch && q0.detected === 'low', 'phone context detected as mobile+touch -> Low preset', { detected: q0.detected, why: q0.why });
check(s.touchUI && await page.isVisible('#tbtns') && await page.isVisible('#joy-zone'), 'touch controls visible (joystick zone + buttons)');
// joystick: press in the left-bottom zone and push up = forward
const p0 = s.player; await touch('touchStart', [[95, 700]]); await sleep(100);
for (let i = 1; i <= 6; i++) { await touch('touchMove', [[95, 700 - i * 10]]); await sleep(30); }
const t0 = Date.now(); while (Date.now() - t0 < 20000) { s = await st(page); if (Math.hypot(s.player.x - p0.x, s.player.z - p0.z) > 1.2) break; await sleep(200); }
const tj = await page.evaluate(() => window.__game.touch()); await page.screenshot({ path: OUT + 'after-phone-joystick.png' });
await touch('touchEnd', []); s = await st(page);
check(Math.hypot(s.player.x - p0.x, s.player.z - p0.z) > 1.0, 'virtual joystick moves the player', { from: [p0.x, p0.z], to: [s.player.x, s.player.z], stick: tj });
// drag to look on the right half
const c0 = s.cam; await touch('touchStart', [[300, 400]]); for (let i = 1; i <= 8; i++) { await touch('touchMove', [[300 - i * 15, 400]]); await sleep(30); } await touch('touchEnd', []); await sleep(800);
s = await st(page); check(Math.hypot(s.cam.x - c0.x, s.cam.z - c0.z) > 0.3, 'one-finger drag on the right rotates the camera', { before: c0, after: s.cam });
// run toggle
await page.tap('#tb-run'); check((await page.evaluate(() => window.__game.touch())).run === true, 'Run button toggles running'); await page.tap('#tb-run');
// E button opens the NPC menu, menu buttons are tappable
await page.evaluate(() => { window.__game.teleport(0, 14, Math.PI / 2); window.__game.npcTo('michelle', 1.4, 14); }); await sleep(2500);
await page.tap('#tb-e'); await page.waitForSelector('#menu', { state: 'visible', timeout: 20000 }); s = await st(page); check(s.menu === 'michelle', 'E button opens the interaction menu');
await page.screenshot({ path: OUT + 'after-phone-menu.png' });
const before = s.npcs.find(n => n.id === 'michelle').charm; await page.tap('#menu button[data-act=talk]'); await sleep(700);
s = await st(page); check(s.npcs.find(n => n.id === 'michelle').charm !== before || /charm/.test(await page.textContent('#log')), 'menu action works by tap');
await page.tap('#tb-e'); await sleep(500); check(!(await page.isVisible('#menu')), 'E button closes the menu');
// emotes + pause menu buttons
await page.tap('#tb-t'); await sleep(500); check(await page.isVisible('#emotes'), 'emote button opens emotes'); await page.tap('#emotes button[data-n="1"]'); await sleep(1500);
await page.tap('#tb-menu'); await sleep(500); check(await page.isVisible('#pause') && /Graphics: Auto/.test(await page.textContent('#pause [data-act=quality]')), 'menu button opens pause with Graphics: Auto override', await page.textContent('#pause [data-act=quality]'));
await page.screenshot({ path: OUT + 'after-phone-pause.png' });
await page.tap('#pause [data-act=quality]'); const lab = await page.textContent('#pause [data-act=quality]'); check(/Low/.test(lab), 'Graphics button cycles Auto -> Low (manual override)', lab);
await page.tap('#pause [data-act=quality]'); await page.tap('#pause [data-act=quality]'); await page.tap('#pause [data-act=quality]'); await page.tap('#pause [data-act=quality]');
check(/Auto/.test(await page.textContent('#pause [data-act=quality]')), 'cycles back to Auto'); await page.tap('#pause [data-act=resume]');
// adaptive scaling on this (software-rendered) device: watch the auto controller for ~25 s while walking
await page.evaluate(() => window.__game.teleport(0, 20, 0)); await touch('touchStart', [[95, 700]]); await touch('touchMove', [[95, 650]]);
await sleep(25000); await touch('touchEnd', []); s = await st(page);
console.log('ADAPTIVE', JSON.stringify({ fps: s.fps, tier: s.quality.tier, res: s.quality.res, history: s.quality.history }));
check(s.quality.mode === 'auto' && (s.quality.history.length > 0 || s.fps >= 40), 'auto mode adapts (steps down resolution when fps is low)', s.quality.history);
await page.screenshot({ path: OUT + 'after-phone-beach.png' });
// detection heuristics against real GPU strings
const table = await page.evaluate(async () => {
  const { detectDevice } = await import('/src/quality.js');
  const fake = g => ({ getExtension: () => ({ UNMASKED_RENDERER_WEBGL: 1 }), getParameter: () => g });
  const gpus = ['ANGLE (Intel Inc., Intel(R) HD Graphics 4000 OpenGL Engine, OpenGL 4.1)', 'ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)', 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0)',
    'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0)', 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11)', 'ANGLE (NVIDIA, NVIDIA GeForce GT 650M OpenGL Engine)', 'Apple GPU', 'Adreno (TM) 740', 'Mali-G52'];
  return gpus.map(g => { const d = detectDevice(fake(g)); return [g.replace(/ANGLE \(|Direct3D.*|OpenGL.*|Unspecified.*/g, ''), d.tier, d.why]; });
});
console.log('DETECTION TABLE (this phone context = mobile, so desktop GPUs below are judged as if on a phone UA):'); for (const r of table) console.log('  ', JSON.stringify(r));
check(errors.length === 0, 'no console errors on phone', errors.slice(0, 3));
await browser.close(); process.exit(fails ? 1 : 0);
