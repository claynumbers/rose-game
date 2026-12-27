// Character A ("Nia", Motion chars-02/char-a): loads as player and as NPC with springs, extended face, eye limits, dress material, dances.
import { launch, startAs, st, sleep } from './lib.mjs';
let fails = 0; const check = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (x !== undefined ? '  ' + JSON.stringify(x) : '')); if (!c) fails++; };
const probe = (id) => window => 0;
for (const asPlayer of [true, false]) {
  const { browser, page, errors, logs } = await launch({ width: 900, height: 560 });
  await startAs(page, asPlayer ? 'nia' : 'rose'); await sleep(1500);
  const G = (fn, ...a) => page.evaluate(([fn, a]) => window.__game[fn](...a), [fn, a]);
  const tag = asPlayer ? 'nia as player' : 'nia as NPC';
  const info = await page.evaluate((asPlayer) => { const g = window.__game.G; const a = asPlayer ? g.player : g.npcs.find(n => n.id === 'nia'); const ch = a.ch;
    const mats = new Set(); ch.model.traverse(o => { if (o.isMesh) mats.add(o.material.name); });
    return { id: a.id, springs: ch.springs?.springs.length, missing: ch.springs?.missing || [], jiggle: ch.springs?.jiggle.length, faceMeshes: ch.face?.meshes.length, available: ch.face?.available.length,
      eyes: ch.face?.eyes.length, hasAngry: !!ch.face?.presets?.angry, clips: [...ch.clips.keys()], h: +ch.measuredHeight.toFixed(2), mats: [...mats], lotus: ch.retargeted.filter(x => /lotus/.test(x)).length }; }, asPlayer);
  console.log(tag, JSON.stringify(info));
  check(info.springs === 13 && info.missing.length === 0 && info.jiggle === 4, tag + ': 13 spring bones (4 jiggle + 9 hair), none missing', [info.springs, info.jiggle, info.missing]);
  check(info.faceMeshes >= 1 && info.available >= 42 && info.eyes === 2 && info.hasAngry, tag + ': face drives all 42 morphs + 2 eye bones + face_ext presets', [info.faceMeshes, info.available, info.eyes, info.hasAngry]);
  check(['blended', 'belly', 'samba', 'hiphop', 'salsa'].every(c => info.clips.includes(c)) && info.lotus === 2, tag + ': her 5 dances + both lotus clips', info.clips);
  check(info.mats.includes('Dress') && !info.mats.includes('Latex'), tag + ': dress material (not latex)', info.mats);
  check(info.h > 1.4 && info.h < 2.0, tag + ': sensible height', info.h);
  // Rose keeps the base face.js presets (face_ext is per character)
  const roseAngry = await page.evaluate(() => { const g = window.__game.G; const r = g.actors.find(a => a.id === 'rose'); return !!r.ch.face.presets.angry; });
  check(!roseAngry, tag + ': Rose unaffected by face_ext presets');
  // eye limits: put the camera far above -> eyes clamp to <= 10 deg up
  const eye = await page.evaluate(async (asPlayer) => { const THREE_V = (x, y, z) => { const v = window.__game.G.player.ch.root.position.clone(); v.set(x, y, z); return v; };
    const g = window.__game.G; const a = asPlayer ? g.player : g.npcs.find(n => n.id === 'nia'); const ch = a.ch, f = ch.face; ch.root.updateMatrixWorld(true);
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
    } return out; }, asPlayer);
  check(eye.up <= 10.5 && eye.down <= 12.5 && eye.side <= 14.5 && eye.up >= 8 && eye.down >= 9 && eye.side >= 11, tag + ': eye turn clamped (approx 10 up / 12 down / 14 side)', eye);
  // dance emote
  if (asPlayer) { await page.keyboard.press('KeyT'); await page.waitForSelector('#emotes', { state: 'visible' }); const labels = await page.$$eval('#emotes button', b => b.map(x => x.innerText.replace(/\s+/g, ' ')));
    check(labels.length === 6 && !labels.some(l => /lotus|original/i.test(l)), tag + ': 5 dance emotes, no lotus', labels);
    await page.click('#emotes button[data-n="3"]'); await sleep(2500); const s = await st(page); check(s.player.clip === 'samba', tag + ': samba emote plays', s.player.clip); }
  const warn = logs.filter(l => /nia/i.test(l) && /warn|error/i.test(l)); check(warn.length === 0, tag + ': no warnings mentioning nia', warn.slice(0, 3));
  check(errors.length === 0, tag + ': no console errors', errors.slice(0, 3)); await browser.close();
}
console.log(fails ? 'FAILED ' + fails : 'ALL PASS'); process.exit(fails ? 1 : 0);
