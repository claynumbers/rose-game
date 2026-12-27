// Defective bridge triangles by structure: a triangle whose vertices' dominant bones are > D metres apart in the bind (rest) pose. Prints roster hideTris JSON per character.
import { launch, startAs, sleep } from './lib.mjs';
const D = +(process.argv[2] || 0.5);
const { browser, page } = await launch({ width: 800, height: 500 });
await startAs(page, 'rose', '?debug=1&q=low'); await sleep(2500);
const out = await page.evaluate((D) => { const res = {};
  for (const a of window.__game.G.npcs.filter(n => ['bianca','chloe','veronica','elena','fiona'].includes(n.id))) { const ch = a.ch; for (const [b, q] of ch.restQ) if (q) b.quaternion.copy(q); a.ch.mixer.stopAllAction(); ch.root.updateMatrixWorld(true);
    const bp = new Map(); ch.model.traverse(o => { if (o.isBone) bp.set(o, o.getWorldPosition(o.position.clone())); });
    const r = {}; ch.model.traverse(o => { if (!o.isSkinnedMesh || !o.geometry.index || /^(Eye|Face)/.test(o.name)) return; const idx = o.geometry.index.array, si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight; const B = o.skeleton.bones; const dom = new Map();
      const dm = i => { let v = dom.get(i); if (v === undefined) { let b = 0, bi = 0; for (let k = 0; k < 4; k++) if (sw.getComponent(i, k) > b) { b = sw.getComponent(i, k); bi = si.getComponent(i, k); } v = bp.get(B[bi]); dom.set(i, v); } return v; };
      const list = []; for (let t = 0; t < idx.length; t += 3) { const p = [dm(idx[t]), dm(idx[t + 1]), dm(idx[t + 2])]; if (p[0].distanceTo(p[1]) > D || p[1].distanceTo(p[2]) > D || p[0].distanceTo(p[2]) > D) list.push(t / 3); }
      if (list.length) r[o.name] = list; });
    res[a.id] = r; } return res; }, D);
console.log(JSON.stringify(out)); await browser.close();
