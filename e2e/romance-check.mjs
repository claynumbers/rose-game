// Romance pack check: every paired intimate item (incl. role-swapped ones) from public/data/interactions.json is started between different
// character pairings (female+female, male+male, mixed; every character appears as player and as NPC). Per item: menu entry enabled + not a placeholder, both clips at weight ~1,
// not in bind pose / T-pose, loop animates, partners' hips close together, and BOTH bodies rest on the ground (posed mesh bounds vs ground height).
// Usage: node e2e/romance-check.mjs [shotsDir]   (screenshots of a few poses are written to media/mocap-demo/romance-*.png when SHOTS=1)
import fs from 'fs';
import { launch, startAs, sleep } from './lib.mjs';
let fails = 0; const check = (ok, msg, extra) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? ' ' + JSON.stringify(extra) : '')); if (!ok) fails++; };
const ALL = ['rose', 'michelle', 'jade', 'alex', 'marcus', 'nia'];
const cfg = JSON.parse(fs.readFileSync(new URL('../public/data/interactions.json', import.meta.url)));
const items = cfg.intimate.filter(it => !it.placeholder && /^(lotus|rp_)/.test(it.A[0]));
const PAIRS = [['rose', 'jade'], ['alex', 'marcus'], ['michelle', 'nia'], ['nia', 'alex'], ['marcus', 'rose'], ['jade', 'michelle']];
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null, SHOTS = process.env.SHOTS === '1', OUT = '/workspace/rose-game/media/mocap-demo/romance-';
const shotIds = (process.env.SHOT_IDS || 'rest_lotus,cowgirl,rest_spoon_swap').split(',');
check(items.length >= 20, 'interactions.json has the 10 romance poses + role-swapped versions (+ standing lotus)', items.map(i => i.id));
const plan = items.map((it, i) => ({ it, pair: PAIRS[i % PAIRS.length] })).filter(x => !ONLY || ONLY.includes(x.it.id));
for (const player of ALL) {
  const mine = plan.filter(x => x.pair[0] === player); if (!mine.length) continue;
  const { browser, page, errors } = await launch({ width: 900, height: 560 });
  await startAs(page, player);
  const G = (fn, ...a) => page.evaluate(([fn, a]) => window.__game[fn](...a), [fn, a]);
  const probe = () => page.evaluate(() => { const g = window.__game.G, p = g.pair; if (!p) return null; const THREE_V = g.player.ch.root.position.constructor, Box = (() => { const B = g.player.ch.root.constructor; return null; })();
    const dev = ch => { let m = 0, n = 0; for (const [b, r] of ch.restQ) { if (!r) continue; const a = b.quaternion.angleTo(r) * 57.2958; if (a > 1) n++; m = Math.max(m, a); } return { maxDeg: +m.toFixed(1), bonesMoved: n }; };
    const w = ch => ch.mixer._actions.filter(a => a.isScheduled() && a.enabled).map(a => ({ clip: a.getClip().name, w: +a.getEffectiveWeight().toFixed(2) }));
    const hip = ch => ch.roles.hips.getWorldPosition(new THREE_V()).toArray().map(v => +v.toFixed(3));
    // lowest posed-body-mesh point relative to the ground under the actor (hair / lashes / brows / dress skipped: hair cards are rigid and hang through the floor when lying on the back)
    const lowest = (ch, y0) => { ch.root.updateMatrixWorld(true); let mn = 1e9, who = ''; const v = new THREE_V();
      ch.model.traverse(o => { if (o.isSkinnedMesh && o.visible && !/hair|lash|brow|cloth|dress|latex/i.test((o.material && o.material.name || '') + ' ' + o.name)) { o.skeleton.update(); const pos = o.geometry.attributes.position, gi = o.geometry.attributes.skinIndex, gw = o.geometry.attributes.skinWeight; const step = Math.max(1, Math.floor(pos.count / 4000)); for (let i = 0; i < pos.count; i += step) { { let bi = 0, bw = -1; for (let k = 0; k < 4; k++) { const w = gw.getComponent(i, k); if (w > bw) { bw = w; bi = gi.getComponent(i, k); } } if (/^(H_|hair)/i.test(o.skeleton.bones[bi].name)) continue; } o.getVertexPosition(i, v); v.applyMatrix4(o.matrixWorld); if (v.y < mn) { mn = v.y; who = o.name + '/' + (o.material && o.material.name); } } } });
      return mn - y0 < -0.07 ? +(mn - y0).toFixed(3) + ' ' + who : +(mn - y0).toFixed(3); };
    const o = (ch) => ({ w: w(ch), ...dev(ch), hips: hip(ch), cur: ch.curName, poseW: ch.poseWeight(), low: lowest(ch, ch.root.position.y), rec: ch.recoveries || 0 });
    return { A: o(g.player.ch), B: o(p.npc.ch), dist: +Math.hypot(...hip(g.player.ch).map((v, i) => v - hip(p.npc.ch)[i])).toFixed(3) }; });
  for (const { it, pair: [, npc] } of mine) {
    const item = it.id, expA = it.A[0], expB = it.B[0], tag = player + ' + ' + npc + ' [' + item + ']';
    for (const o of ALL.filter(x => x !== player && x !== npc)) await G('npcTo', o, 30, 30);
    await G('teleport', 0, 4, 0); await G('npcTo', npc, 0, 5.2); await G('setCharm', npc, 100); await sleep(800);
    await page.keyboard.press('KeyE'); await page.waitForSelector('#menu', { state: 'visible' }); await page.click('#menu button[data-act=__intimate]'); await sleep(200);
    const btn = await page.$('#menu button[data-act=' + item + ']'); check(!!btn && !(await btn.isDisabled()), tag + ': menu item enabled at charm 100');
    const lbl = btn ? await btn.innerText() : ''; check(!/PLACEHOLDER/i.test(lbl), tag + ': no PLACEHOLDER tag', lbl.replace(/\s+/g, ' '));
    await btn.scrollIntoViewIfNeeded(); await btn.click(); await page.waitForFunction(id => window.__game.state().pair === id, item, { timeout: 60000 });
    await page.waitForFunction(([a, b]) => { const g = window.__game.G, p = g.pair; if (!p) return false; const w = (ch, n) => Math.max(0, ...ch.mixer._actions.filter(x => x.isScheduled() && x.enabled && x.getClip().name === n).map(x => x.getEffectiveWeight())); return w(g.player.ch, a) > 0.95 && w(p.npc.ch, b) > 0.95; }, [expA, expB], { timeout: 120000 });
    await sleep(5000);   // lock-in walk (heavy-load sim runs slower than wall time)
    await page.waitForFunction(() => { const g = window.__game.G; return !g.player.lock || g.player.lock.t >= 1; }, null, { timeout: 120000 }); await sleep(600);
    const p1 = await probe(); const sig = [];
    for (let i = 0; i < 6; i++) { await sleep(450); sig.push(await page.evaluate(() => { const g = window.__game.G, p = g.pair; return { t: +g.player.ch.cur.time.toFixed(2), hip: g.player.ch.roles.hips.getWorldPosition(g.player.ch.root.position.clone()).toArray(), hipB: p.npc.ch.roles.hips.getWorldPosition(p.npc.ch.root.position.clone()).toArray() }; })); }
    const spread = k => { let m = 0; for (const s of sig) for (const o of sig) m = Math.max(m, Math.hypot(...s[k].map((v, i) => v - o[k][i]))); return m; };
    check(p1.A.cur === expA && p1.B.cur === expB, tag + ': player plays ' + expA + ', NPC plays ' + expB, { A: p1.A.cur, B: p1.B.cur });
    check(p1.A.w.some(a => a.clip === expA && a.w > 0.9) && p1.B.w.some(a => a.clip === expB && a.w > 0.9), tag + ': both clips at weight ~1', { A: p1.A.w, B: p1.B.w });
    check(p1.A.poseW > 0.5 && p1.B.poseW > 0.5 && p1.A.rec === 0 && p1.B.rec === 0, tag + ': poseWeight > 0.5, watchdog never rescued a bind pose', { A: [p1.A.poseW, p1.A.rec], B: [p1.B.poseW, p1.B.rec] });
    check(p1.A.maxDeg > 15 && p1.A.bonesMoved > 12 && p1.B.maxDeg > 15 && p1.B.bonesMoved > 12, tag + ': skeletons posed away from bind pose (no T-pose)', { A: [p1.A.maxDeg, p1.A.bonesMoved], B: [p1.B.maxDeg, p1.B.bonesMoved] });
    check(new Set(sig.map(s => s.t)).size > 1 && (spread('hip') > 0.001 || spread('hipB') > 0.001), tag + ': loop is animating', { times: sig.map(s => s.t), hipSpread: [+spread('hip').toFixed(4), +spread('hipB').toFixed(4)] });
    check(p1.dist > 0.05 && p1.dist < 0.65, tag + ': partners are paired (hips ' + p1.dist + ' m apart)', p1.dist);
    const lim = it.prop ? 0.32 : 0.14, low = x => parseFloat(x);   // seated pose: the partner on the lap hangs above the floor; the sitter's pelvis is carried by the stool prop
    check(low(p1.A.low) > -0.07 && low(p1.A.low) < lim && low(p1.B.low) > -0.07 && low(p1.B.low) < lim, tag + ': both bodies rest on the ground (lowest mesh point vs ground, m)', { A: p1.A.low, B: p1.B.low });
    if (it.prop) { const pr = await page.evaluate(() => { const g = window.__game.G; return !!g.pair && !!g.pair.propDone; }); check(pr, tag + ': seat prop placed'); }
    const tp = await page.evaluate(() => { const g = window.__game.G; return [g.player.ch.curName, g.pair.npc.ch.curName].filter(n => /tpose/i.test(n || '')); }); check(tp.length === 0, tag + ': no T-pose clip', tp);
    if (SHOTS && shotIds.includes(item)) { await page.addStyleTag({ content: '#pairbar,#hud,.tag,.nametag,#hint{opacity:0!important}' }); const k = shotIds.indexOf(item) + 1;
      await G('setCam', 0.9, 0.22, 2.9); await sleep(1500); await page.screenshot({ path: OUT + item + '-1.png' }); await G('setCam', 2.4, 0.15, 3.2); await sleep(1500); await page.screenshot({ path: OUT + item + '-2.png' }); }
    await page.keyboard.press('KeyE'); await sleep(800);
  }
  check(errors.length === 0, player + ': no console errors', errors.slice(0, 3)); await browser.close();
}
console.log(fails ? 'FAILED ' + fails : 'ALL PASS'); process.exit(fails ? 1 : 0);
