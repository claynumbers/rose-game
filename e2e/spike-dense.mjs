// Dense spike scan: sample many times through each dance clip for chosen chars (default fiona), report triangles with an edge > 30 cm
import { launch, startAs, sleep } from './lib.mjs';
const { browser, page } = await launch({ width: 800, height: 500 });
await startAs(page, 'rose', '?debug=1&q=low'); await sleep(2500);
const ids = (process.env.IDS || 'fiona').split(','), clips = ['belly', 'hiphop', 'samba', 'salsa', 'blended'];
for (const id of ids) {
  const out = await page.evaluate(async ([id, clips]) => { const a = window.__game.G.npcs.find(n => n.id === id), ch = a.ch; a.hold = true; a.anim = { until: 1e9 }; const res = {}; const V1 = ch.root.position.clone(), V2 = V1.clone(), V3 = V1.clone();
    for (const c of clips) { if (!ch.clips.has(c)) { res[c] = 'missing'; continue; } ch.play(c, { fade: 0, restart: true }); let n = 0, mx = 0, frames = 0; const dur = ch.clips.get(c).duration || 6;
      for (let t = 0; t < dur; t += dur / 24) { ch.mixer.setTime ? ch.mixer.setTime(t) : ch.mixer.update(dur / 24); ch.root.updateMatrixWorld(true); frames++; let fm = 0;
        ch.model.traverse(o => { if (!o.isSkinnedMesh || !o.geometry.index || /^(Eye|Face)/.test(o.name)) return; o.skeleton.update(); const idx = o.geometry.index.array;
          for (let k = 0; k < idx.length; k += 3) { o.getVertexPosition(idx[k], V1); o.getVertexPosition(idx[k + 1], V2); o.getVertexPosition(idx[k + 2], V3); const e = Math.max(V1.distanceTo(V2), V2.distanceTo(V3), V3.distanceTo(V1)) * ch.holder.scale.x; if (e > fm) fm = e; if (e > 0.3) n++; } });
        if (fm > mx) mx = fm; await new Promise(r => setTimeout(r)); }
      res[c] = { frames, over30cm: n, maxEdgeM: +mx.toFixed(3), dur: +dur.toFixed(2) }; } return res; }, [id, clips]);
  console.log(id, JSON.stringify(out));
}
await browser.close();
