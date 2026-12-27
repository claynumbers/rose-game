import { launch, startAs, sleep } from './lib.mjs';
const { browser, page } = await launch({ width: 800, height: 500 });
await startAs(page, 'rose', '?debug=1&q=low'); await sleep(2500);
const ids = ['bianca','chloe','veronica','elena','fiona'], clips = ['walk', 'belly', 'hiphop', 'salsa', 'lotus_female'];
for (const id of ids) {
  const out = await page.evaluate(async ([id, clips]) => { const a = window.__game.G.npcs.find(n => n.id === id), ch = a.ch; a.hold = true; a.anim = { until: 1e9 }; const res = {}; const V1 = ch.root.position.clone(), V2 = V1.clone(), V3 = V1.clone();
    for (const c of clips) { ch.play(c, { fade: 0, restart: true }); ch.mixer.update(0.8); ch.root.updateMatrixWorld(true); let n = 0, mx = 0;
      ch.model.traverse(o => { if (!o.isSkinnedMesh || !o.geometry.index || /^(Eye|Face)/.test(o.name)) return; o.skeleton.update(); const idx = o.geometry.index.array;
        for (let t = 0; t < idx.length; t += 3) { o.getVertexPosition(idx[t], V1); o.getVertexPosition(idx[t + 1], V2); o.getVertexPosition(idx[t + 2], V3); const e = Math.max(V1.distanceTo(V2), V2.distanceTo(V3), V3.distanceTo(V1)) * ch.holder.scale.x; if (e > 0.3) { n++; if (e > mx) mx = e; } } });
      res[c] = [n, +mx.toFixed(2)]; await new Promise(r => setTimeout(r)); } return res; }, [id, clips]);
  console.log(id, JSON.stringify(out));
}
await browser.close();
