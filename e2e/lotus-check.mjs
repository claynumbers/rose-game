// Playwright check for the lotus pair: both clips drive the skeleton (weight>0, not bind pose, pose actually changes). Runs every player with every other NPC (female+female, male+male, mixed) and both role assignments (lotus / lotus_swap).
import { launch, startAs, sleep } from './lib.mjs';
let fails = 0; const check = (ok, msg, extra) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? ' ' + JSON.stringify(extra) : '')); if (!ok) fails++; };
const ALL = ['rose', 'michelle', 'jade', 'alex', 'marcus', 'nia'];
for (const player of ALL) {
const { browser, page, errors } = await launch({ width: 900, height: 560 });
await startAs(page, player);
const G = (fn, ...a) => page.evaluate(([fn, a]) => window.__game[fn](...a), [fn, a]);
const probe = () => page.evaluate(() => { const g = window.__game.G, p = g.pair; if (!p) return null; const q = new Map();
  const dev = ch => { let m = 0, n = 0; for (const [b, r] of ch.restQ) { if (!r) continue; const a = b.quaternion.angleTo(r) * 57.2958; if (a > 1) n++; m = Math.max(m, a); } return { maxDeg: +m.toFixed(1), bonesMoved: n }; };
  const w = ch => ch.mixer._actions.filter(a => a.isScheduled() && a.enabled).map(a => ({ clip: a.getClip().name, w: +a.getEffectiveWeight().toFixed(2) }));
  const hip = ch => ch.roles.hips.getWorldPosition(new ch.roles.hips.position.constructor()).toArray().map(v => +v.toFixed(3));
  return { A: { w: w(g.player.ch), ...dev(g.player.ch), hips: hip(g.player.ch), cur: g.player.ch.curName, poseW: g.player.ch.poseWeight() }, B: { w: w(p.npc.ch), ...dev(p.npc.ch), hips: hip(p.npc.ch), cur: p.npc.ch.curName, poseW: p.npc.ch.poseWeight() } }; });
for (const npc of ALL.filter(x => x !== player)) for (const [item, expA, expB] of [['lotus', 'lotus_female', 'lotus_male'], ['lotus_swap', 'lotus_male', 'lotus_female']]) {
  for (const o of ALL.filter(x => x !== player && x !== npc)) await G('npcTo', o, 30, 30);   // keep other NPCs away so E targets this one
  await G('teleport', 0, 4, 0); await G('npcTo', npc, 0, 5.2); await G('setCharm', npc, 100); await sleep(800);
  await page.keyboard.press('KeyE'); await page.waitForSelector('#menu', { state: 'visible' }); await page.click('#menu button[data-act=__intimate]'); await sleep(200);
  check(!(await page.isDisabled('#menu button[data-act=' + item + ']')), player + ' + ' + npc + ' [' + item + ']: Lotus item enabled at charm 100');
  const lbl = await page.$eval('#menu button[data-act=lotus]', b => b.innerText); check(!/PLACEHOLDER/i.test(lbl), player + ' + ' + npc + ' [' + item + ']: Lotus item has no PLACEHOLDER tag', lbl.replace(/s+/g, ' '));
  await page.click('#menu button[data-act=' + item + ']'); await page.waitForFunction(id => window.__game.state().pair === id, item); await sleep(5000);
  // under heavy CPU load the sim (and cross-fades) run slower than wall time: wait until both lotus clips are fully faded in
  await page.waitForFunction(() => { const g = window.__game.G, p = g.pair; if (!p) return false; const w = ch => Math.max(0, ...ch.mixer._actions.filter(a => a.isScheduled() && a.enabled && /lotus/.test(a.getClip().name)).map(a => a.getEffectiveWeight())); return w(g.player.ch) > 0.95 && w(p.npc.ch) > 0.95; }, null, { timeout: 60000 }).catch(() => {}); await sleep(1000);
  const p1 = await probe(); const sig = [];
  for (let i = 0; i < 10; i++) { await sleep(450); sig.push(await page.evaluate(() => { const g = window.__game.G, p = g.pair, f = ch => { const a = ch.mixer._actions.find(x => x.isScheduled() && x.enabled && /lotus/.test(x.getClip().name) && x.getClip().name === ch.curName) || ch.mixer._actions.find(x => x.isScheduled() && x.enabled && /lotus/.test(x.getClip().name)); const h = ch.roles.hips.position; const k = ch.roles['L.upleg'].quaternion; return { t: a ? +a.time.toFixed(3) : -1, hip: [h.x, h.y, h.z], k: [k.x, k.y, k.z, k.w] }; }; return { A: f(g.player.ch), B: f(p.npc.ch) }; })); }
  const spread = k => { let m = 0; for (const s of sig) for (const o of sig) { for (const side of ['A', 'B']) { m = Math.max(m, Math.hypot(...s[side][k].map((v, i) => v - o[side][k][i]))); } } return m; };
  check(p1.A.cur === expA && p1.B.cur === expB, player + ' + ' + npc + ' [' + item + ']: player plays ' + expA + ', NPC plays ' + expB, { A: p1.A.cur, B: p1.B.cur });
  check(p1.A.w.some(a => a.clip === expA && a.w > 0.9) && p1.B.w.some(a => a.clip === expB && a.w > 0.9), player + ' + ' + npc + ' [' + item + ']: both lotus actions at weight ~1', { A: p1.A.w, B: p1.B.w });
  check(p1.A.poseW > 0.5 && p1.B.poseW > 0.5, player + ' + ' + npc + ' [' + item + ']: poseWeight > 0.5 (not bind pose)', { A: p1.A.poseW, B: p1.B.poseW });
  check(p1.A.maxDeg > 15 && p1.A.bonesMoved > 12 && p1.B.maxDeg > 15 && p1.B.bonesMoved > 12, player + ' + ' + npc + ' [' + item + ']: skeletons posed away from bind pose', { A: [p1.A.maxDeg, p1.A.bonesMoved], B: [p1.B.maxDeg, p1.B.bonesMoved] });
  check(new Set(sig.map(s => s.A.t)).size > 1 && spread('hip') > 0.001 && spread('k') > 0.01, player + ' + ' + npc + ' [' + item + ']: loop is animating (action time advances, hips + thigh change)', { times: sig.map(s => s.A.t), hipSpread: +spread('hip').toFixed(4), thighSpread: +spread('k').toFixed(3) });
  const tp = await page.evaluate(() => { const g = window.__game.G; return [g.player.ch.curName, g.pair.npc.ch.curName].filter(n => /tpose/i.test(n || '')); });
  check(tp.length === 0, player + ' + ' + npc + ' [' + item + ']: neither character is in a T-pose clip', tp);
  await page.keyboard.press('KeyE'); await sleep(800);
}
const roles = await page.evaluate(() => { const g = window.__game.G; return g.npcs.map(a => a.id + ':' + a.ch.retargeted.filter(x => /lotus/.test(x)).length); });
check(roles.every(r => r.endsWith(':2')), 'every character retargeted both lotus clips', roles);
check(errors.length === 0, 'no console errors', errors.slice(0, 3));
await browser.close(); }
console.log(fails ? 'FAILED ' + fails : 'ALL PASS'); process.exit(fails ? 1 : 0);
