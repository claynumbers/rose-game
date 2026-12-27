import { launch, startAs, sleep } from './lib.mjs';
const [player, npc, item] = process.argv.slice(2);
const { browser, page, errors } = await launch({ width: 900, height: 560 });
await startAs(page, player);
const G = (fn, ...a) => page.evaluate(([fn, a]) => window.__game[fn](...a), [fn, a]);
await G('teleport', 0, 4, 0); await G('npcTo', npc, 0, 5.2); await G('setCharm', npc, 100); await sleep(800);
await page.keyboard.press('KeyE'); await page.waitForSelector('#menu', { state: 'visible' }); await page.click('#menu button[data-act=__intimate]'); await sleep(200);
const b = await page.$('#menu button[data-act=' + item + ']'); await b.scrollIntoViewIfNeeded(); await b.click();
await page.waitForFunction(() => window.__game.G.pair); await sleep(2500);
for (let k = 0; k < 4; k++) { const out = await page.evaluate(() => { const g = window.__game.G; const res = {}; for (const [k, a] of [['A', g.player], ['B', g.pair.npc]]) { const ch = a.ch; ch.root.updateMatrixWorld(true); const y0 = ch.root.position.y; const per = {}; const V = ch.root.position.constructor;
  ch.model.traverse(o => { if (o.isSkinnedMesh) { o.skeleton.update(); const pos = o.geometry.attributes.position; let mn = 1e9; const v = new V(); for (let i = 0; i < pos.count; i += 3) { o.getVertexPosition(i, v); v.applyMatrix4(o.matrixWorld); mn = Math.min(mn, v.y); } per[o.name + '/' + (o.material.name||'')] = +(mn - y0).toFixed(3); } });
  const bones = {}; for (const [r, bb] of Object.entries(ch.roles)) bones[r] = +(bb.getWorldPosition(new V()).y - y0).toFixed(3);
  res[k] = { id: a.id, dy: ch.groundDy, per, bones, hipsY: bones.hips, root: y0 }; } return res; });
 console.log(k, JSON.stringify(Object.fromEntries(Object.entries(out).map(([kk,v]) => [kk, [v.id, v.dy, Object.entries(v.per).filter(([m]) => /Skin|Surface|Body|Joints/.test(m)).map(([m,x]) => m+':'+x).join(' '), v.root]])))); await sleep(2500); }
await browser.close();
