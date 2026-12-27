// Short after-video (software-rendered on the box, so the frame rate in the file is low).
import fs from 'node:fs';
import { launch, startAs, sleep } from './lib.mjs';
const OUT = new URL('../media/aaa/', import.meta.url).pathname; const RAW = OUT + 'raw/'; fs.mkdirSync(RAW, { recursive: true });
const { browser, ctx, page } = await launch({ width: 960, height: 540, video: RAW });
await startAs(page, 'rose', '?debug=1&seed=7&q=' + (process.env.QL || 'high'));
const G = (fn, ...a) => page.evaluate(([fn, a]) => window.__game[fn](...a), [fn, a]);
await G('teleport', -2, 8, 0); await G('setCam', Math.PI + 0.3, 0.2, 4.2); await sleep(3000);
await page.keyboard.down('KeyW'); await sleep(9000); await page.keyboard.down('ShiftLeft'); await sleep(6000); await page.keyboard.up('ShiftLeft'); await page.keyboard.up('KeyW');
for (let i = 0; i < 20; i++) { await G('setCam', Math.PI + 0.3 + i * 0.12, 0.15, 3.6); await sleep(400); }
await page.keyboard.press('KeyT'); await sleep(600); await page.keyboard.press('Digit3'); await G('setCam', 0.2, 0.1, 2.6); await sleep(7000);
const v = page.video(); await ctx.close(); fs.copyFileSync(await v.path(), RAW + 'after.webm'); await browser.close(); console.log('ok');
