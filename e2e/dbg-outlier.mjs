import { launch, startAs, sleep } from './lib.mjs';
const [player, npc, item] = process.argv.slice(2);
const { browser, page } = await launch({ width: 900, height: 560 });
await startAs(page, player);
const G = (fn, ...a) => page.evaluate(([fn, a]) => window.__game[fn](...a), [fn, a]);
await G('teleport', 0, 4, 0); await G('npcTo', npc, 0, 5.2); await G('setCharm', npc, 100); await sleep(800);
await page.keyboard.press('KeyE'); await page.waitForSelector('#menu', { state: 'visible' }); await page.click('#menu button[data-act=__intimate]'); await sleep(200);
const b = await page.$('#menu button[data-act=' + item + ']'); await b.scrollIntoViewIfNeeded(); await b.click();
await page.waitForFunction(() => window.__game.G.pair); await sleep(7000);
const out = await page.evaluate(() => { const ch = window.__game.G.player.ch; const y0 = ch.root.position.y; const V = ch.root.position.constructor; const res = [];
  ch.model.traverse(o => { if (o.isSkinnedMesh && /Skin/.test(o.material.name)) { o.skeleton.update(); const pos = o.geometry.attributes.position, si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight; const v = new V(); const hist = {}; let n = 0, tot = pos.count;
    for (let i = 0; i < pos.count; i++) { o.getVertexPosition(i, v); v.applyMatrix4(o.matrixWorld); if (v.y - y0 < -0.1) { n++; let bi = 0, bw = 0; for (let k = 0; k < 4; k++) if (sw.getComponent(i, k) > bw) { bw = sw.getComponent(i, k); bi = si.getComponent(i, k); } const nm = o.skeleton.bones[bi].name; hist[nm] = (hist[nm] || 0) + 1; } }
    res.push({ mesh: o.name, tot, below: n, hist }); } }); return res; });
console.log(JSON.stringify(out)); await browser.close();
