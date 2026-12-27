import { launch, startAs, sleep } from './lib.mjs';
const { browser, page } = await launch({ width: 800, height: 500 });
await startAs(page, 'rose', '?debug=1&q=low'); await sleep(2500);
const out = await page.evaluate(async () => { const a = window.__game.G.npcs.find(n => n.id === 'fiona'), ch = a.ch; a.hold = true; a.anim = { until: 1e9 }; const V1 = ch.root.position.clone(), V2 = V1.clone(), V3 = V1.clone(); const r = [];
  ch.play('belly', { fade: 0, restart: true }); ch.mixer.update(0.8); ch.root.updateMatrixWorld(true);
  ch.model.traverse(o => { if (!o.isSkinnedMesh || !o.geometry.index || /^(Eye|Face)/.test(o.name)) return; o.skeleton.update(); const idx = o.geometry.index.array; const si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight;
    for (let t = 0; t < idx.length; t += 3) { o.getVertexPosition(idx[t], V1); o.getVertexPosition(idx[t + 1], V2); o.getVertexPosition(idx[t + 2], V3); const e = Math.max(V1.distanceTo(V2), V2.distanceTo(V3), V3.distanceTo(V1)) * ch.holder.scale.x; if (e > 0.3 && r.length < 6) { const dom = i => { let b = 0, bi = 0; for (let k = 0; k < 4; k++) if (sw.getComponent(i, k) > b) { b = sw.getComponent(i, k); bi = si.getComponent(i, k); } return o.skeleton.bones[bi].name; }; r.push({ mesh: o.name, mat: o.material.name, e: +e.toFixed(2), bones: [idx[t], idx[t + 1], idx[t + 2]].map(dom), y: +V1.y.toFixed(2) }); } } });
  return r; });
console.log(JSON.stringify(out)); await browser.close();
