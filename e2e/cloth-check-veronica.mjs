// Veronica's bell-sleeve cloth: on/reduced/off per quality tier, never NaN, restores rest pose when switched off, cost per 120 Hz step.
import { launch, startAs, sleep } from './lib.mjs';
let fails = 0; const check = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (x !== undefined ? '  ' + JSON.stringify(x) : '')); if (!c) fails++; };
const EXPECT = { low: { enabled: false, level: 0 }, medium: { enabled: true, level: 0.5 }, high: { enabled: true, level: 1 }, ultra: { enabled: true, level: 1 } };
const probe = () => { const g = window.__game.G; const a = g.player.id === 'veronica' ? g.player : g.npcs.find(n => n.id === 'veronica'); const c = a.ch.cloth;
  if (!c) return null; let dev = 0, nan = false, n = 0; for (const k of c.chains) k.bones.forEach((b, i) => { const q = b.quaternion; if (![q.x, q.y, q.z, q.w].every(Number.isFinite)) nan = true; dev = Math.max(dev, q.angleTo(k.restQ[i]) * 57.2958); n++; });
  return { enabled: c.enabled, level: c.level, it: c.cfg.iterations, chains: c.chains.length, bones: n, links: c.links.length, colliders: c.colliders.length, dev: +dev.toFixed(1), nan, steps: c.__n || 0, ms: c.__n ? +(c.__t / c.__n).toFixed(4) : null }; };
for (const [tier, asPlayer] of [['low', true], ['medium', true], ['high', true], ['ultra', false], ['low', false]]) {
  const { browser, page, errors, logs } = await launch({ width: 800, height: 500 });
  await startAs(page, asPlayer ? 'veronica' : 'rose', '?debug=1&q=' + tier); await sleep(1200);
  const tag = 'veronica ' + (asPlayer ? 'player' : 'NPC') + ' q=' + tier;
  await page.evaluate(() => { const g = window.__game.G; const a = g.player.id === 'veronica' ? g.player : g.npcs.find(n => n.id === 'veronica'); const c = a.ch.cloth; if (!c) return; c.__n = 0; c.__t = 0; const st = c.step.bind(c); c.step = dt => { const t0 = performance.now(); st(dt); c.__t += performance.now() - t0; c.__n++; };
    a.hold = true; a.anim = { until: 1e9 }; a.lock = null; a.ch.play('hiphop', { fade: 0, restart: true }); });
  let maxDev = 0, nan = false, p; for (let i = 0; i < 14; i++) { await sleep(300); p = await page.evaluate(probe); if (!p) break; maxDev = Math.max(maxDev, p.dev); nan ||= p.nan; }
  check(!!p, tag + ': cloth attached (sleeve config found in the model)');
  if (p) { console.log(tag, JSON.stringify({ ...p, maxDev }));
    const e = EXPECT[tier]; check(p.enabled === e.enabled && p.level === e.level, tag + ': cloth ' + (e.enabled ? (e.level < 1 ? 'reduced' : 'full') : 'OFF') + ' on this tier', [p.enabled, p.level, p.it]);
    check(p.chains === 16 && p.colliders >= 9, tag + ': 16 sleeve chains + >=9 collider capsules', [p.chains, p.colliders, p.links]);
    check(!nan, tag + ': no NaN in sleeve bones');
    if (e.enabled) check(maxDev > 2, tag + ': sleeves move during a dance (max deviation from rest ' + maxDev.toFixed(1) + ' deg)', maxDev); else check(maxDev < 0.01 && p.steps > 0, tag + ': sleeves stay at rest pose (cloth off, ' + p.steps + ' step() calls ignored)', maxDev);
    if (e.enabled) check(p.ms < 1.0, tag + ': cloth step cost ' + p.ms + ' ms per 120 Hz step (' + p.steps + ' steps)', p.ms);
    // live switching
    if (asPlayer && tier === 'high') {
      await page.evaluate(() => window.__game.setQuality('low')); await sleep(400); const lo = await page.evaluate(probe);
      check(!lo.enabled && lo.dev < 0.01, tag + ': switching to low turns cloth off and restores rest pose', [lo.enabled, lo.dev]);
      await page.evaluate(() => window.__game.setQuality('medium')); await sleep(1500); const me = await page.evaluate(probe);
      check(me.enabled && me.level === 0.5 && !me.nan, tag + ': switching to medium = reduced cloth', [me.enabled, me.level, me.it]);
      await page.evaluate(() => window.__game.setQuality('high')); await sleep(1500); const hi = await page.evaluate(probe);
      check(hi.enabled && hi.level === 1 && hi.it === 4 && !hi.nan, tag + ': switching back to high = full cloth', [hi.enabled, hi.level, hi.it]);
    } }
  check(errors.length === 0, tag + ': no console errors', errors.slice(0, 3)); await browser.close();
}
console.log(fails ? 'FAILED ' + fails : 'ALL PASS'); process.exit(fails ? 1 : 0);
