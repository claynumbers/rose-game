import { launch, startAs, sleep } from './lib.mjs';
const { browser, page } = await launch({ width: 900, height: 560 });
await startAs(page, 'rose'); const G = (fn, ...a) => page.evaluate(([fn, a]) => window.__game[fn](...a), [fn, a]);
await G('teleport', 0, 4, 0); await G('npcTo', 'marcus', 0, 5.2); await G('setCharm', 'marcus', 100); await sleep(800);
await page.keyboard.press('KeyE'); await page.waitForSelector('#menu', { state: 'visible' }); await page.click('#menu button[data-act=__intimate]'); await sleep(600);
console.log(JSON.stringify(await page.$eval('#menu button[data-act=lotus]', b => [b.innerHTML, b.textContent])));
await page.screenshot({ path: '/workspace/rose-game/media/mocap-demo/menu.png' }); await browser.close();
