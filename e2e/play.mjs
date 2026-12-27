// End-to-end playthrough on the dev server (npm run dev first). Writes screenshots + video + report into media/.
import fs from 'node:fs';
import { launch, startAs, st, sleep, BASE } from './lib.mjs';
const OUT = new URL('../media/', import.meta.url).pathname; fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(OUT + 'raw', { recursive: true });
const report = { checks: [], notes: {} }; let fails = 0;
const check = (c, m, extra) => { report.checks.push({ ok: !!c, m, extra }); console.log((c ? 'PASS ' : 'FAIL ') + m + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); if (!c) fails++; };
const { browser, ctx, page, errors, logs } = await launch({ width: 1100, height: 650, video: OUT + 'raw' });
const shot = n => page.screenshot({ path: OUT + n });
const G = (fn, ...a) => page.evaluate(([fn, a]) => window.__game[fn](...a), [fn, a]);
const hold = async (key, ms) => { await page.keyboard.down(key); await sleep(ms); await page.keyboard.up(key); };
// hold a key until a predicate on the game state is true (the box renders with a software GPU, so wall-clock timing is unreliable)
const holdUntil = async (key, pred, maxMs = 25000) => { await page.keyboard.down(key); const t = Date.now(); let s; while (Date.now() - t < maxMs) { s = await st(page); if (pred(s)) break; await sleep(150); } await page.keyboard.up(key); return s; };

// ---- 1. age gate + select ----
await page.goto(BASE + '?debug=1&luck=1'); await page.evaluate(() => localStorage.clear()); await page.reload();
await page.waitForSelector('#age-yes', { state: 'visible', timeout: 30000 });
check(await page.isVisible('#agegate'), 'age gate shown on first load'); await shot('01-age-gate.png');
check(!(await page.evaluate(() => window.__game.state().running)), 'game not running behind the gate');
await page.click('#age-yes'); await page.waitForSelector('.card');
const cards = await page.$$eval('.card', els => els.map(e => e.dataset.id)); check(cards.length >= 5 && cards[0] === 'rose', 'character select lists roster entries', cards); await shot('02-character-select.png');
const t0 = Date.now(); await page.click('.card[data-id=rose]');
await page.waitForFunction(() => window.__game.state().running, null, { timeout: 180000 }); report.notes.loadMs = Date.now() - t0;
let s = await st(page); check(s.player.id === 'rose' && s.npcs.length === cards.length - 1, 'Rose selected as player; roster.length-1 NPCs spawned', s.npcs.map(n => n.id));
check(logs.some(l => /retargeted/.test(l)) && logs.find(l => /rose":\{"clips":\d+,"retargeted":\[[^\]]+\],"springs":13/.test(l)), 'Rose: library clips retargeted + 13 spring bones built');
await sleep(2500);

// ---- 2. movement + third-person camera ----
s = await st(page); const p0 = s.player; await G('setCam', Math.PI, 0.3, 3.4);
s = await holdUntil('KeyW', s => Math.hypot(s.player.x - p0.x, s.player.z - p0.z) > 1.5);
check(Math.hypot(s.player.x - p0.x, s.player.z - p0.z) > 1.4, 'WASD: player moved', { from: [p0.x, p0.z], to: [s.player.x, s.player.z] });
check(s.player.clip === 'walk' || s.player.clip === 'idle', 'walk clip used while moving (or idle after stop)', s.player.clip);
await page.keyboard.down('KeyW'); await page.keyboard.down('ShiftLeft'); await sleep(900); s = await st(page); check(s.player.clip === 'run' && s.player.speed > 2.5, 'Shift = run clip + faster', { clip: s.player.clip, speed: s.player.speed });
await page.keyboard.up('ShiftLeft'); await page.keyboard.up('KeyW'); await sleep(600);
await G('teleport', 0, 14, 0); await G('setCam', Math.PI * 0.92, 0.2, 3.6); await sleep(1800); await shot('03-third-person-beach.png');
const cam = (await st(page)).cam; const pl = (await st(page)).player; check(cam.y > pl.x * 0 + 1 && Math.hypot(cam.x - pl.x, cam.z - pl.z) > 2.5, 'camera sits behind/above the player', { cam, player: [pl.x, pl.z] });

// ---- 3. collision with a building + camera does not clip into it ----
await G('teleport', -22, -5.5, Math.PI); await G('setCam', 0, 0.25, 3.4); await sleep(500);
s = await holdUntil('KeyW', s => s.player.z < -8.2, 12000); await sleep(1500); s = await st(page);
check(s.player.z > -8.25 && s.player.z < -7.5, 'building collision: stopped at the wall instead of walking through (house spans z -15.6..-8.4)', { z: s.player.z });
await G('teleport', -22, -16.8, 0); await G('setCam', 0, 0.12, 3.6); await sleep(1500); s = await st(page);
const inside = (c) => c.x > -26.6 && c.x < -17.4 && c.z > -15.6 && c.z < -8.4 && c.y < 3.7;
check(s.cam.hit && s.cam.dist < 3.0 && !inside(s.cam), 'third-person camera shortens instead of clipping through the house', s.cam); await shot('04-camera-wall-collision.png');

// ---- 4. NPC interaction ----
await G('teleport', 0, 14, Math.PI); await G('setCam', 0.5, 0.25, 3.2); await G('npcTo', 'michelle', 1.5, 14); await sleep(2500);
check(await page.isVisible('#prompt') && /Talk to Michelle/.test(await page.textContent('#prompt')), 'proximity prompt "Talk to Michelle"');
await page.keyboard.press('KeyE'); await page.waitForSelector('#menu', { state: 'visible' }); await sleep(800);
s = await st(page); check(s.menu === 'michelle', 'E opens interaction menu'); await shot('05-npc-menu.png');
const labels = await page.$$eval('#menu button', b => b.map(x => x.innerText.replace(/\s+/g, ' ')));
check(['Talk', 'Compliment', 'Flirt', 'gift', 'Intimate'].every(w => labels.some(l => l.includes(w))), 'menu shows Talk / Compliment / Flirt / Give gift / Intimate', labels);
check(await page.isDisabled('#menu button[data-act=__intimate]'), 'Intimate submenu locked at charm 0'); check(await page.isDisabled('#menu button[data-act=flirt]'), 'Flirt locked until charm 10');
const c0 = (await st(page)).npcs.find(n => n.id === 'michelle').charm;
await page.click('#menu button[data-act=talk]'); await sleep(600);
const c1 = (await st(page)).npcs.find(n => n.id === 'michelle').charm; check(c1 > c0, 'Talk increases charm', { c0, c1 });
check(/charm/.test(await page.textContent('#log')), 'result text shown'); check(await page.isDisabled('#menu button[data-act=talk]'), 'cooldown disables Talk');
await page.click('#menu button[data-act=gift]'); await sleep(500); s = await st(page); check(s.gifts === 4, 'gift consumed from inventory', s.gifts);
// persistence
await page.keyboard.press('KeyE'); await sleep(300);
// ---- 5. charm → unlock intimate ----
await G('setCharm', 'michelle', 55); await page.keyboard.press('KeyE'); await page.waitForSelector('#menu', { state: 'visible' }); await sleep(500);
check(await page.isDisabled('#menu button[data-act=__intimate]'), 'still locked at charm 55');
await page.click('#menu button[data-act=compliment]'); await sleep(600);
const c2 = (await st(page)).npcs.find(n => n.id === 'michelle').charm; check(c2 >= 60, 'Compliment pushes charm over threshold 60', c2);
check(/unlocked/i.test(await page.textContent('#log')), 'unlock message shown'); check(!(await page.isDisabled('#menu button[data-act=__intimate]')), 'Intimate submenu now enabled'); await shot('06-intimate-unlocked.png');
await page.click('#menu button[data-act=__intimate]'); await sleep(400);
const ilabels = await page.$$eval('#menu button', b => b.map(x => x.innerText.replace(/\s+/g, ' ')));
check(ilabels.some(l => /PLACEHOLDER/.test(l)) && ilabels.some(l => /Dance together/.test(l)), 'Intimate submenu lists registry entries, labelled PLACEHOLDER', ilabels); await shot('07-intimate-menu.png');
check(await page.isDisabled('#menu button[data-act=dance_together]') && !(await page.isDisabled('#menu button[data-act=hug]')), 'per-interaction charm tiers: Hug open at 60, Dance together still locked (needs 65)');
await G('setCharm', 'michelle', 70); await page.waitForSelector('#menu button[data-act=dance_together]:not([disabled])');
await page.click('#menu button[data-act=dance_together]'); await page.waitForFunction(() => window.__game.state().pair === 'dance_together'); await sleep(3500);
s = await st(page); const mi = s.npcs.find(n => n.id === 'michelle');
check(s.pair === 'dance_together' && s.player.clip === 'salsa' && mi.clip === 'dance_samba' && mi.lock, 'paired placeholder animation: Rose plays her own "salsa", Michelle plays retargeted "dance_samba"', { player: s.player.clip, npc: mi.clip });
const gap = Math.hypot(s.player.x - mi.x, s.player.z - mi.z); check(Math.abs(gap - 1.1) < 0.25, 'pairing offset applied (1.1 m face to face)', gap); await G('setCam', 2.4, 0.2, 3.8); await sleep(800); await shot('08-pair-animation.png');
check(await page.isVisible('#pairbar') && /PLACEHOLDER/.test(await page.textContent('#pairbar')), 'on-screen label marks it PLACEHOLDER');
await page.keyboard.press('KeyE'); await sleep(800); s = await st(page); check(s.pair === null, 'E stops the paired animation');
// ---- 6. emotes + jiggle ----
await G('teleport', 0, 16, 0); await G('setCam', Math.PI * 0.9, 0.12, 2.5); await sleep(1000);
await page.keyboard.press('KeyT'); await page.waitForSelector('#emotes', { state: 'visible' }); await page.click('#emotes button[data-n="2"]'); await sleep(2500);
s = await st(page); check(s.player.clip === 'belly', 'T emote menu plays Rose dance clip (belly)', s.player.clip); await shot('09-emote-dance.png');
s = await holdUntil('KeyW', s => s.player.clip !== 'belly', 10000); check(s.player.clip !== 'belly', 'moving cancels the emote', s.player.clip); await sleep(1200);
// jiggle: sample bone deviation from the rigid-follow pose while running vs standing, springs on vs off
const sample = (ms) => page.evaluate(async (ms) => { const out = []; const t = performance.now(); while (performance.now() - t < ms) { const j = window.__game.jiggle(); out.push(Math.max(...j.bones.filter(b => /Breast|Glute/.test(b.n)).map(b => b.dev)), ...[]); await new Promise(r => setTimeout(r, 60)); } return out; }, ms);
await G('setJiggle', true); await G('teleport', 0, 14, Math.PI); await G('setCam', 0.1, 0.12, 2.6); await sleep(1500);
const still = await sample(1500);
await page.keyboard.down('KeyS'); await page.keyboard.down('ShiftLeft'); await sleep(500); await shot('10-jiggle-run-a.png'); const run = await sample(1800); await shot('10-jiggle-run-b.png'); await page.keyboard.up('ShiftLeft'); await page.keyboard.up('KeyS');
await G('setJiggle', false); await G('teleport', 0, 14, Math.PI); await sleep(800);
await page.keyboard.down('KeyS'); await page.keyboard.down('ShiftLeft'); await sleep(500); const runOff = await sample(1800); await page.keyboard.up('ShiftLeft'); await page.keyboard.up('KeyS'); await G('setJiggle', true);
const mx = a => Math.max(...a), mean = a => a.reduce((x, y) => x + y, 0) / a.length;
report.notes.jiggleDeg = { standingMax: +mx(still).toFixed(2), runningMax: +mx(run).toFixed(2), runningMean: +mean(run).toFixed(2), runningSpringsOffMax: +mx(runOff).toFixed(2) };
check(mx(run) > 2 && mx(run) > mx(still) * 1.3 && mx(runOff) < 0.01, 'jiggle springs visibly run: bust/glute bones deviate while running, far less standing, zero when strength=0 (deg)', report.notes.jiggleDeg);
// ---- 7. persistence across reload ----
const before = (await st(page)).npcs.find(n => n.id === 'michelle').charm; const gifts = (await st(page)).gifts; await sleep(500);
await page.reload(); await page.waitForSelector('.card', { state: 'visible', timeout: 30000 }); check(!(await page.isVisible('#agegate')), 'age confirmation remembered after reload');
await page.click('.card[data-id=rose]'); await page.waitForFunction(() => window.__game.state().running, null, { timeout: 180000 });
s = await st(page); check(s.npcs.find(n => n.id === 'michelle').charm === before && s.gifts === gifts, 'charm + gifts saved in localStorage and restored', { charm: before, gifts });
await sleep(1500); await shot('11-after-reload.png');
check(errors.length === 0, 'no console errors / page errors during the whole run', errors.slice(0, 5));
report.fails = fails; fs.writeFileSync(OUT + 'e2e-report.json', JSON.stringify(report, null, 2));
const vid = page.video(); await ctx.close(); const vp = await vid.path(); fs.copyFileSync(vp, OUT + 'raw/gameplay.webm'); await browser.close();
console.log('video', vp, 'fails', fails); process.exit(fails ? 1 : 0);
