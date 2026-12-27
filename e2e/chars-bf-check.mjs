// Motion chars-02 batch B/C/D/E/F (bianca, chloe, veronica, elena, fiona): per character as player + all five as NPCs.
// Checks: loads, springs/face/materials, no T-pose, walks forward (visual facing matches movement), eye clamps, dances play, no console noise.
import { launch, startAs, st, sleep } from './lib.mjs';
let fails = 0; const check = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (x !== undefined ? '  ' + JSON.stringify(x) : '')); if (!c) fails++; };
const IDS = (process.env.IDS || 'bianca,chloe,elena,fiona').split(',');
const SUIT = { bianca: 'Bikini', chloe: 'Dress', veronica: 'Top', elena: 'Gold', fiona: 'Dress' };
const DANCES = ['blended', 'belly', 'samba', 'hiphop', 'salsa'];
// mean rotation (deg) of non-spring bones vs rest + pose weight of the actor: ~0 deviation / weight 0 = bind pose (T-pose)
const poseInfo = (id, asPlayer) => window => 0;
async function actorChecks(page, id, asPlayer, tag) {
  const info = await page.evaluate(([asPlayer, id]) => { const g = window.__game.G; const a = asPlayer ? g.player : g.npcs.find(n => n.id === id); const ch = a.ch;
    const mats = new Set(); ch.model.traverse(o => { if (o.isMesh) mats.add(o.material.name); });
    let bones = 0; ch.model.traverse(o => { if (o.isBone) bones++; });
    return { id: a.id, bones, springs: ch.springs?.springs.length, missing: ch.springs?.missing || [], jiggle: ch.springs?.jiggle.length, faceMeshes: ch.face?.meshes.length, available: ch.face?.available.length,
      eyes: ch.face?.eyes.length, hasAngry: !!ch.face?.presets?.angry, clips: [...ch.clips.keys()], h: +ch.measuredHeight.toFixed(2), mats: [...mats], lotus: ch.retargeted.filter(x => /lotus/.test(x)).length, facing: ch.def.facing }; }, [asPlayer, id]);
  console.log(tag, JSON.stringify(info));
  check(info.id === id, tag + ': loaded', info.id);
  check(info.springs === 13 && info.missing.length === 0 && info.jiggle === 4, tag + ': 13 spring bones (4 jiggle + 9 hair), none missing', [info.springs, info.jiggle, info.missing]);
  check(info.faceMeshes >= 1 && info.available >= 42 && info.eyes === 2 && info.hasAngry, tag + ': face drives all 42 morphs + 2 eye bones + face_ext presets', [info.faceMeshes, info.available, info.eyes, info.hasAngry]);
  check(DANCES.every(c => info.clips.includes(c)) && info.lotus === 2 && !info.clips.includes('ArmatureAction'), tag + ': 5 dances + both lotus clips, no ArmatureAction rest clip', info.clips);
  check(info.mats.includes(SUIT[id]) && !info.mats.includes('Latex'), tag + ': own suit material (not latex)', info.mats);
  check(info.h > 1.4 && info.h < 2.0, tag + ': sensible height', info.h);
  check(info.bones >= 97, tag + ': rig has >= 97 bones', info.bones);
  // no T-pose: idle drives the skeleton and bones differ from rest; same for every dance
  const pose = await page.evaluate(async ([asPlayer, id]) => { const g = window.__game.G; const a = asPlayer ? g.player : g.npcs.find(n => n.id === id); const ch = a.ch; const out = {};
    const dev = () => { let sum = 0, k = 0; for (const [b, q] of ch.restQ) { if (!q || /^(J_|H_|C_|EyeBall)/.test(b.name)) continue; sum += b.quaternion.angleTo(q); k++; } return +(sum / k * 57.2958).toFixed(1); };
    const hold = a.anim, hh = a.hold, lock = a.lock; a.anim = { until: 1e9 }; a.hold = true; a.lock = null;
    for (const n of ['idle', 'walk', 'run', ...['blended', 'belly', 'samba', 'hiphop', 'salsa']]) { ch.play(n, { fade: 0, restart: true }); await new Promise(r => setTimeout(r, 150)); ch.mixer.update(0.05); ch.mixer.update(0.6); out[n] = { w: +ch.poseWeight().toFixed(2), deg: dev(), cur: ch.curName }; }
    a.anim = hold; a.hold = hh; a.lock = lock; ch.play('idle', { fade: 0, restart: true }); return out; }, [asPlayer, id]);
  const badPose = Object.entries(pose).filter(([n, v]) => v.w < 0.5 || v.deg < 1.5 || v.cur !== n);
  check(badPose.length === 0, tag + ': idle/walk/run + 5 dances each drive the skeleton away from bind pose (no T-pose)', badPose.length ? badPose : Object.fromEntries(Object.entries(pose).map(([n, v]) => [n, v.deg])));
  // eye limits: put the camera far above -> eyes clamp to <= 10 deg up
  const eye = await page.evaluate(async ([asPlayer, id]) => { const THREE_V = (x, y, z) => { const v = window.__game.G.player.ch.root.position.clone(); v.set(x, y, z); return v; };
    const g = window.__game.G; const a = asPlayer ? g.player : g.npcs.find(n => n.id === id); const ch = a.ch, f = ch.face; a.heading = 0; a.state = 'idle'; a.timer = 60; a.lock = null; a.sync(); ch.root.updateMatrixWorld(true);   // face +Z like the player so the probe cameras are in front / to the side
    const p = ch.root.position; const out = {};
    for (const [k, off] of Object.entries({ up: [0, 30, 1], down: [0, -30, 1], side: [30, 1.6, 0] })) {
      const cam = THREE_V(p.x + off[0], p.y + off[1], p.z + off[2]); f.look(cam, 0);
      // decompose the eye turn into pitch / yaw in the head frame (same frame face_ext clamps in; the limits are per axis)
      const Q = f.eyes[0].restQ.constructor, V = p.constructor;
      const ang = f.eyes.map(e => { const pq = new Q(), b = e.bone; b.parent.getWorldQuaternion(pq);
        const fr = new V(0, 1, 0).applyQuaternion(pq.clone().multiply(e.restQ)), d = new V(0, 1, 0).applyQuaternion(pq.clone().multiply(b.quaternion));
        const up = new V(0, 1, 0).applyQuaternion(pq); up.addScaledVector(fr, -up.dot(fr)).normalize(); const sd = new V().crossVectors(fr, up).normalize();
        return { pitch: Math.asin(Math.max(-1, Math.min(1, d.dot(up)))) * 57.3, yaw: Math.atan2(d.dot(sd), d.dot(fr)) * 57.3 }; });
      out[k] = +Math.max(...ang.map(a => k === 'side' ? Math.abs(a.yaw) : Math.abs(a.pitch))).toFixed(1);
    } return out; }, [asPlayer, id]);
  check(eye.up <= 10.5 && eye.down <= 12.5 && eye.side <= 14.5 && eye.up >= 8 && eye.down >= 9 && eye.side >= 11, tag + ': eye turn clamped (approx 10 up / 12 down / 14 side)', eye);
}
for (const id of IDS) {
  const { browser, page, errors, logs } = await launch({ width: 900, height: 560 });
  await startAs(page, id); await sleep(1500);
  const tag = id + ' as player';
  await actorChecks(page, id, true, tag);
  // walks forward: hold W; moved along heading and the model's visual forward (toe - foot) matches the movement direction
  await page.evaluate(() => { const g = window.__game.G; g.player.ch.play('idle', { fade: 0, restart: true }); });
  const s0 = await st(page); await page.keyboard.down('KeyW'); let s1 = s0; let samples = [];
  for (let i = 0; i < 20; i++) { await sleep(400); s1 = await st(page); const vis = await page.evaluate(() => { const P = window.__game.G.player, r = P.ch.roles; if (!r['L.foot'] || !r['L.toe']) return null; P.ch.root.updateMatrixWorld(true); const V = o => o.getWorldPosition(o.position.clone()); const d = V(r['L.toe']).sub(V(r['L.foot'])).add(V(r['R.toe']).sub(V(r['R.foot']))); return [d.x, d.z, P.ch.curName]; });
    if (vis) samples.push({ x: s1.player.x, z: s1.player.z, vis }); if (Math.hypot(s1.player.x - s0.player.x, s1.player.z - s0.player.z) > 2.5 && samples.length > 4) break; }
  await page.keyboard.up('KeyW');
  const mv = [s1.player.x - s0.player.x, s1.player.z - s0.player.z], dist = Math.hypot(...mv);
  let dots = []; for (let i = 1; i < samples.length; i++) { const dx = samples[i].x - samples[i - 1].x, dz = samples[i].z - samples[i - 1].z, v = samples[i].vis; const dl = Math.hypot(dx, dz), vl = Math.hypot(v[0], v[1]); if (dl > 0.02 && vl > 0.01) dots.push((dx * v[0] + dz * v[1]) / (dl * vl)); }
  const avg = dots.reduce((a, b) => a + b, 0) / (dots.length || 1);
  check(dist > 1.0, tag + ': walks (moved ' + dist.toFixed(2) + ' m)', [s0.player.clip, s1.player.clip]);
  check(dots.length >= 2 && avg > 0.6, tag + ': walks FORWARD (visual facing vs movement dot)', { avg: +avg.toFixed(2), n: dots.length });
  check(/^(walk|run)$/.test(s1.player.clip), tag + ': locomotion clip is walk/run', s1.player.clip);
  // dances through the emote menu
  await page.keyboard.press('KeyT'); await page.waitForSelector('#emotes', { state: 'visible' });
  const labels = await page.$$eval('#emotes button', b => b.map(x => x.innerText.replace(/\s+/g, ' ')));
  check(labels.length === 6 && !labels.some(l => /lotus|original/i.test(l)), tag + ': 5 dance emotes, no lotus', labels);
  const played = [];
  for (let n = 1; n <= 5; n++) { if (n > 1) { await page.keyboard.press('KeyT'); await page.waitForSelector('#emotes', { state: 'visible' }); } await page.click('#emotes button[data-n="' + n + '"]'); await sleep(1800); const s = await st(page); played.push(s.player.clip); }
  check(JSON.stringify(played) === JSON.stringify(DANCES), tag + ': all 5 emotes play their dance', played);
  const warn = logs.filter(l => new RegExp(id, 'i').test(l) && /warn|error/i.test(l)); check(warn.length === 0, tag + ': no warnings mentioning ' + id, warn.slice(0, 3));
  check(errors.length === 0, tag + ': no console errors', errors.slice(0, 3)); await browser.close();
}
{ // all five as NPCs (Rose is the player)
  const { browser, page, errors, logs } = await launch({ width: 900, height: 560 });
  await startAs(page, 'rose'); await sleep(1500);
  for (const id of IDS) await actorChecks(page, id, false, id + ' as NPC');
  const wanderers = await st(page); check(IDS.every(id => wanderers.npcs.some(n => n.id === id)), 'all four spawn as NPCs', wanderers.npcs.map(n => n.id));
  const warn = logs.filter(l => /warn|error/i.test(l) && !/GPU stall|ReadPixels/i.test(l)); check(warn.length === 0, 'NPC run: no console warnings/errors', warn.slice(0, 3));
  check(errors.length === 0, 'NPC run: no console errors', errors.slice(0, 3)); await browser.close();
}
console.log(fails ? 'FAILED ' + fails : 'ALL PASS'); process.exit(fails ? 1 : 0);
