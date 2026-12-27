import { launch, startAs, sleep } from './lib.mjs';
const id = process.argv[2] || 'elena';
const { browser, page } = await launch({ width: 800, height: 500 });
await startAs(page, id, '?debug=1&q=low'); await sleep(2500);
const out = await page.evaluate(() => { const ch = window.__game.G.player.ch; ch.mixer.stopAllAction(); ch.springs = null; for (const [b, q] of ch.restQ) if (q) b.quaternion.copy(q); ch.root.updateMatrixWorld(true); const res = [];
  const hp = ch.roles.hips.getWorldPosition(ch.roles.hips.position.clone()); const V = hp.clone();
  ch.model.traverse(o => { if (!o.isSkinnedMesh) return; o.skeleton.update(); const pos = o.geometry.attributes.position, si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight; let n = 0, far = [];
    for (let i = 0; i < pos.count; i++) { o.getVertexPosition(i, V); V.applyMatrix4(o.matrixWorld); let best0 = 0, bi0 = 0; for (let k = 0; k < 4; k++) if (sw.getComponent(i, k) > best0) { best0 = sw.getComponent(i, k); bi0 = si.getComponent(i, k); } const bp = o.skeleton.bones[bi0].getWorldPosition(o.position.clone()); const d = V.distanceTo(bp); if (d > 0.45) { n++; if (far.length < 3) { let best = 0, bi = 0; for (let k = 0; k < 4; k++) if (sw.getComponent(i, k) > best) { best = sw.getComponent(i, k); bi = si.getComponent(i, k); } far.push({ d: +d.toFixed(2), bone: o.skeleton.bones[bi].name, w: +best.toFixed(2), p: [V.x, V.y, V.z].map(x => +x.toFixed(2)) }); } } }
    res.push({ mesh: o.name, nFar: n, far }); }); return res; });
console.log(JSON.stringify(out, null, 0)); await browser.close();
