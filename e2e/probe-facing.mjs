
import { launch, startAs, sleep } from './lib.mjs';
const { browser, page, errors } = await launch();
await startAs(page, 'rose', '?debug=1&q=low');
const out = await page.evaluate(() => {
  const G = window.__game.G; const res = {};
  for (const a of G.npcs) {
    const ch = a.ch; ch.root.rotation.y = 0; ch.root.updateMatrixWorld(true);
    const bones = {}; ch.model.traverse(o => { if (o.isBone) bones[o.name] = o; });
    const names = Object.keys(bones);
    const find = re => names.find(n => re.test(n));
    const foot = find(/(left)?foot$|LeftFoot/i), toe = find(/toe/i);
    const v = n => { const b = bones[n]; const p = new b.position.constructor(); b.getWorldPosition(p); return p; };
    let fwd = null;
    const lf = names.find(n=>/LeftFoot$/.test(n)), lt = names.find(n=>/LeftToe/.test(n));
    if (lf && lt) { const d = v(lt).sub(v(lf)); fwd = [+d.x.toFixed(3), +d.y.toFixed(3), +d.z.toFixed(3)]; }
    res[a.id] = { fwd, lf, lt, clips: [...ch.clips.keys()].slice(0,12), def: ch.def.facing, yaw: ch.holder.rotation.y };
  }
  return res;
});
console.log(JSON.stringify(out, null, 1)); console.log('errors', errors);
await browser.close();

