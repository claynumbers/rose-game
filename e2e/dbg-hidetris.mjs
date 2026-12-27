// Lists triangles that are stretched > MAXE metres in the idle pose (defective bridge triangles). Output: roster "hideTris" JSON.
import { launch, startAs, sleep } from './lib.mjs';
const id = process.argv[2], MAXE = +(process.argv[3] || 0.3);
const { browser, page } = await launch({ width: 800, height: 500 });
await startAs(page, id, '?debug=1&q=low'); await sleep(2500);
const out = await page.evaluate((MAXE) => { const ch = window.__game.G.player.ch; ch.root.updateMatrixWorld(true); const res = {}; const V1 = ch.root.position.clone(), V2 = V1.clone(), V3 = V1.clone();
  ch.model.traverse(o => { if (!o.isSkinnedMesh || !o.geometry.index) return; o.skeleton.update(); const idx = o.geometry.index.array; const list = [];
    for (let t = 0; t < idx.length; t += 3) { o.getVertexPosition(idx[t], V1); o.getVertexPosition(idx[t + 1], V2); o.getVertexPosition(idx[t + 2], V3); const e = Math.max(V1.distanceTo(V2), V2.distanceTo(V3), V3.distanceTo(V1)) * ch.holder.scale.x; if (e > MAXE) list.push(t / 3); }
    if (list.length) res[o.name] = list; }); return res; }, MAXE);
console.log(JSON.stringify(out)); await browser.close();
