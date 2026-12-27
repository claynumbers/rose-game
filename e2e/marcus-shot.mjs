// Screenshots Marcus walking: after-fix (real) and a 'before' simulation (holder yaw flipped 180deg = the old -Z/+Z mix-up).
import { launch, startAs, sleep } from './lib.mjs';
const OUT = new URL('../media/fixes/', import.meta.url).pathname;
const { browser, page, errors } = await launch({ width: 1100, height: 650 });
await startAs(page, 'rose', '?debug=1&q=medium'); await sleep(1500);
const setup = () => page.evaluate(() => { const g = window.__game, G = g.G; g.teleport(-6, 8, 0); g.npcTo('marcus', -9, 8.2); const a = G.npcs.find(n => n.id === 'marcus'); a.state = 'walk'; a.target = [-2, 8.2]; a.timer = 0; a.hold = false;
  for (const n of G.npcs) if (n.id !== 'marcus') g.npcTo(n.id, 20, 20);
  g.setCam(0, 0.12, 4.2); return true; });
await setup();
for (const mode of ['after', 'before']) {
  await page.evaluate(() => { const G = window.__game.G, a = G.npcs.find(n => n.id === 'marcus'); a.x = -8.4; a.z = 8.2; a.state = 'walk'; a.target = [-1, 8.2]; a.sync(); });
  if (mode === 'before') await page.evaluate(() => { const a = window.__game.G.npcs.find(n => n.id === 'marcus'); a.ch.holder.rotation.y += Math.PI; });
  await sleep(2500);
  const info = await page.evaluate(() => { const a = window.__game.G.npcs.find(n => n.id === 'marcus'); const T = a.ch.roles['L.toe'], F = a.ch.roles['L.foot']; const t = T.getWorldPosition(T.position.clone()), f = F.getWorldPosition(F.position.clone()); return { clip: a.ch.curName, speed: a.speed, headingMoveDir: [Math.sin(a.heading), Math.cos(a.heading)], footForward: [t.x - f.x, t.z - f.z] }; });
  console.log(mode, JSON.stringify(info));
  await page.screenshot({ path: OUT + 'marcus-walk-' + mode + '.png' });
  if (mode === 'before') await page.evaluate(() => { const a = window.__game.G.npcs.find(n => n.id === 'marcus'); a.ch.holder.rotation.y -= Math.PI; });
}
console.log('errors', errors); await browser.close();
