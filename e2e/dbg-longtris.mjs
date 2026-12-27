import { launch, startAs, sleep } from './lib.mjs';
const { browser, page } = await launch({ width: 800, height: 500 });
await startAs(page, 'rose', '?debug=1&q=low'); await sleep(2500);
const out = await page.evaluate(() => { const g = window.__game.G; const res = {};
  for (const a of g.actors.filter(a => a.id === 'elena')) { const ch = a.ch; ch.root.updateMatrixWorld(true);
    const P = ch.root.position.clone(); const V1 = P.clone(), V2 = P.clone(), V3 = P.clone(); const r = {};
    ch.model.traverse(o => { if (!o.isSkinnedMesh || !o.geometry.index) return; o.skeleton.update(); const idx = o.geometry.index.array; const hist = [0, 0, 0, 0]; let mx = 0, worst = null;
      for (let t = 0; t < idx.length; t += 3) { o.getVertexPosition(idx[t], V1); o.getVertexPosition(idx[t + 1], V2); o.getVertexPosition(idx[t + 2], V3); const e = Math.max(V1.distanceTo(V2), V2.distanceTo(V3), V3.distanceTo(V1)) * ch.holder.scale.x; if (e > 0.3) hist[0]++; if (e > 0.5) hist[1]++; if (e > 0.8) hist[2]++; if (e > mx) { mx = e; worst = [idx[t], idx[t+1], idx[t+2]]; } if (e > 0.4 && !r["__w"+o.name]) { const si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight; r["__w"+o.name] = [0,1,2].map(k => { const i = idx[t+k]; o.getVertexPosition(i, V1); return { p: [V1.x,V1.y,V1.z].map(x=>+x.toFixed(2)), b: [0,1,2,3].map(j => o.skeleton.bones[si.getComponent(i,j)].name + ':' + sw.getComponent(i,j).toFixed(2)) }; }); } }
      if (hist[0]) r[o.name] = { tris: idx.length / 3, gt30cm: hist[0], gt50cm: hist[1], gt80cm: hist[2], max: +mx.toFixed(2), mat: o.material.name }; });
    res[a.id] = r; }
  return res; });
console.log(JSON.stringify(out, null, 0)); await browser.close();
