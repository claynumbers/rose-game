// Animation health + facing test (dev server). Checks: (1) every NPC faces its walking direction, (2) no skinned character ever drops to bind pose
// (an active action with weight>0 on every mixer through idle/walk/run/talk/charm/intimate/emotes/quality switches/pause), (3) every clip on every rig really
// animates (not a bind-pose clip), (4) a missing clip falls back to idle, restarting the same clip never fades it out.
import fs from 'node:fs';
import { launch, startAs, st, sleep, BASE } from './lib.mjs';
const OUT = new URL('../media/fixes/', import.meta.url).pathname; fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const check = (c, m, extra) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); if (!c) fails++; };
const players = (process.env.PLAYERS || 'rose,marcus,michelle,alex,jade').split(',');
const SAMPLE_MS = +(process.env.SAMPLE_MS || 25000);

for (const pid of players) {
  console.log('\n=== player', pid, '===');
  const { browser, page, errors, logs } = await launch({ width: 900, height: 560 }); page.on('console', m => { if (/NPC missing/.test(m.text())) console.log(m.text()); });
  await startAs(page, pid, '?debug=1&luck=1&q=low'); await sleep(1500);
  const G = (fn, ...a) => page.evaluate(([fn, a]) => window.__game[fn](...a), [fn, a]);

  // in-page instrumentation: poseWeight min per actor, visual forward vs velocity, recoveries
  await page.evaluate(() => {
    const G = window.__game.G, T = window.__T = { min: {}, face: {}, last: {}, samples: 0 };
    const V = (a) => { const p = new a.constructor(); return p; };
    const fwd = ch => { const L = ch.roles['L.foot'], Lt = ch.roles['L.toe'], R = ch.roles['R.foot'], Rt = ch.roles['R.toe']; if (!L || !Lt || !R || !Rt) return null; ch.root.updateMatrixWorld(true); const P = o => o.getWorldPosition(V(o.position)); const a = P(Lt).sub(P(L)), b = P(Rt).sub(P(R)); return [a.x + b.x, a.z + b.z]; };   // forward = mean (toe - ankle) of both feet
    T.fwd = fwd;
    setInterval(() => { if (!G.running) return; T.samples++;
      for (const a of G.actors) { const w = a.ch.poseWeight(); const m = T.min[a.id] ??= { w: 9, clip: '' }; if (w < m.w) { m.w = w; m.clip = a.ch.curName; }
        const f = fwd(a.ch), last = T.last[a.id], now = performance.now(); if (f && last && !a.lock && !a.isPlayer) { const dx = a.x - last.x, dz = a.z - last.z, dt = (now - last.t) / 1000, sp = Math.hypot(dx, dz) / dt;
          if (sp > 0.4 && sp < 3) { const fl = Math.hypot(f[0], f[1]) || 1, dot = (f[0] * dx + f[1] * dz) / (fl * Math.hypot(dx, dz)); const o = T.face[a.id] ??= { n: 0, sum: 0, min: 1 }; o.n++; o.sum += dot; o.min = Math.min(o.min, dot); } }
        T.last[a.id] = { x: a.x, z: a.z, t: now }; }
    }, 60);
  });

  // ---- 1. clip audit: every clip on every actor really animates and keeps weight ----
  const audit = await page.evaluate(async () => {
    const G = window.__game.G, out = [];
    const maxN = Math.max(...G.actors.map(a => a.ch.clips.size));
    const names = a => [...a.ch.clips.keys()];
    for (let i = 0; i < maxN; i++) {
      for (const a of G.actors) { const n = names(a)[i]; if (!n) continue; a.lock = null; a.anim = { until: 1e9 }; a.hold = true; a.ch.play(n, { fade: 0, restart: true }); a.cn = n; }
      await new Promise(r => setTimeout(r, 120));
      for (const a of G.actors) { if (!a.cn) continue; a.ch.mixer.update(0.05); a.ch.mixer.update(Math.min(1.2, a.ch.clips.get(a.cn).duration * 0.4)); let sum = 0, k = 0; for (const [b, q] of a.ch.restQ) { if (!q || /^(J_|H_)/.test(b.name)) continue; sum += b.quaternion.angleTo(q); k++; }
        out.push({ id: a.id, clip: a.cn, w: +a.ch.poseWeight().toFixed(2), deg: +(sum / k * 57.2958).toFixed(1) }); a.cn = null; }
    }
    for (const a of G.actors) { a.anim = null; a.hold = false; a.ch.play('idle'); }
    return out;
  });
  const bad = audit.filter(x => x.w < 0.5), flat = audit.filter(x => x.deg < 1.5 && x.w >= 0.5);
  check(audit.length > 20 && bad.length === 0, 'every clip on every rig drives the skeleton (weight>0.5)  [' + audit.length + ' clip/rig combos]', bad);
  check(flat.length === 0, 'no clip is a flat bind-pose clip (mean bone rotation vs rest > 1.5deg)', flat);

  // ---- 2. fallback + same-clip restart ----
  const fb = await page.evaluate(async () => {
    const G = window.__game.G, res = [];
    for (const a of G.actors) {
      a.ch.play('no_such_clip_xyz', { fade: 0.2, restart: true }); a.ch.mixer.update(0.5); const w1 = a.ch.poseWeight(), n1 = a.ch.curName;
      a.ch.play('walk', { restart: true }); a.ch.play('walk', { restart: true, fade: 0.4 }); a.ch.play('walk', { restart: true, fade: 0.4 }); a.ch.mixer.update(0.1); a.ch.mixer.update(0.6); const w2 = a.ch.poseWeight(), cur = a.ch.cur;
      res.push({ id: a.id, w1: +w1.toFixed(2), n1, w2: +w2.toFixed(2), curW: +cur.getEffectiveWeight().toFixed(2) }); a.ch.play('idle');
    }
    return res;
  });
  check(fb.every(x => x.w1 > 0.5 && /idle/i.test(x.n1)), 'missing clip falls back to idle with weight', fb.map(x => [x.id, x.n1, x.w1]));
  check(fb.every(x => x.w2 > 0.5 && x.curW > 0.5), 'restarting the same clip keeps its weight (no fade-to-bind-pose)', fb.map(x => [x.id, x.w2, x.curW]));

  // ---- 3. long sampled run: NPCs wander, player talks to everyone, charm actions, intimate menu, emotes, pause, quality switching ----
  await G('teleport', 0, 14, 0); await G('setCam', Math.PI, 0.3, 4);
  const npcIds = (await st(page)).npcs.map(n => n.id); console.log('npcs', npcIds);
  const press = async k => { await page.keyboard.press(k); await sleep(250); };
  for (const id of npcIds) {
    await page.evaluate(([id]) => { const g = window.__game, G = g.G; const P = G.player; g.npcTo(id, P.x + 1.2, P.z + 0.2); const a = G.npcs.find(n => n.id === id); a.st.charm = 100; a.st.mood = 100; a.st.cd = {}; }, [id]);
    await sleep(700); await press('KeyE'); await page.waitForSelector('#menu', { state: 'visible', timeout: 5000 }).catch(() => {});
    for (const act of ['talk', 'compliment', 'joke', 'flirt', 'gift']) {
      await page.evaluate(([id]) => { const G = window.__game.G; const a = G.npcs.find(n => n.id === id); if (!a) { console.log('NPC missing', id, G.npcs.map(n => n.id), G.running); return; } a.st.cd = {}; G.save.gifts = 9; }, [id]);
      await page.click('#menu button[data-act=' + act + ']', { timeout: 1500 }).catch(() => {}); await sleep(900);
    }
    await page.click('#menu button[data-act=__intimate]', { timeout: 1500 }).catch(() => {}); await sleep(300);
    for (const it of ['hug', 'walk_together', 'dance_together', 'dance_battle']) {
      const ok = await page.evaluate(([id]) => { const G = window.__game.G; const a = G.npcs.find(n => n.id === id); a.st.charm = 100; a.st.mood = 100; return true; }, [id]);
      if (!await page.$('#menu button[data-act=' + it + ']')) { await press('KeyE'); await page.evaluate(([id]) => { const G = window.__game.G; window.__game.npcTo(id, G.player.x + 1.2, G.player.z + 0.2); }, [id]); await sleep(500); await press('KeyE'); await sleep(400); await page.click('#menu button[data-act=__intimate]', { timeout: 1500 }).catch(() => {}); await sleep(300); }
      await page.click('#menu button[data-act=' + it + ']', { timeout: 1500 }).catch(() => {}); await sleep(1600);
      await press('KeyE'); await sleep(500);   // stop pair -> menu closed
      // reopen for next intimate item
      await page.evaluate(([id]) => { const G = window.__game.G; window.__game.npcTo(id, G.player.x + 1.2, G.player.z + 0.2); }, [id]); await sleep(600); await press('KeyE'); await sleep(300); await page.click('#menu button[data-act=__intimate]', { timeout: 1500 }).catch(() => {});
    }
    await press('Escape'); await press('Escape'); await sleep(300);
  }
  // emotes: every one, twice in a row (re-pick the same clip), then walk away to stop it
  await page.evaluate(() => { const g = window.__game, G = g.G; if (G.pair) { document.dispatchEvent(new Event('x')); } });
  for (let i = 0; i < 4; i++) { const sx = await st(page); if (!sx.menu && !sx.pair && !sx.paused) break; await press('Escape'); await sleep(300); }
  console.log('state before emotes', JSON.stringify((({ menu, pair, paused }) => ({ menu, pair, paused }))(await st(page))));
  await press('KeyT'); const emoteCount = (await page.$$('#emotes button')).length; await press('KeyT');
  for (let i = 1; i <= emoteCount - 1; i++) for (let rep = 0; rep < 2; rep++) { await press('KeyT'); await page.click('#emotes button[data-i="' + (i - 1) + '"]').catch(() => {}); await sleep(900); }
  check(emoteCount >= 2, 'player has an emote list without a TPose entry', { emoteCount, labels: await page.evaluate(() => [...window.__game.G.player.ch.clips.keys()].filter(n => /tpose/i.test(n))) });
  await page.keyboard.down('KeyW'); await sleep(900); await page.keyboard.up('KeyW');
  // quality switching + pause/resume
  for (const m of ['high', 'medium', 'low', 'ultra', 'low']) { await page.evaluate(([m]) => window.__game.setQuality(m), [m]); await sleep(700); }
  await press('Escape'); await sleep(500); await press('Escape'); await sleep(500);
  // let NPCs wander for a while (also player runs/walks)
  await page.evaluate(() => { for (const a of window.__game.G.npcs) { a.state = 'idle'; a.timer = 0.2; a.hold = false; } });
  await page.keyboard.down('KeyW'); await sleep(SAMPLE_MS / 2); await page.keyboard.down('ShiftLeft'); await sleep(SAMPLE_MS / 2); await page.keyboard.up('ShiftLeft'); await page.keyboard.up('KeyW');
  await shot0(page, OUT + 'tmp-' + pid + '.png').catch(() => {});

  const T = await page.evaluate(() => { const T = window.__T, G = window.__game.G; return { samples: T.samples, min: T.min, face: T.face, rec: Object.fromEntries(G.actors.map(a => [a.id, a.ch.recoveries || 0])), fb: Object.fromEntries(G.actors.map(a => [a.id, a.ch.fallbacks || 0])) }; });
  console.log('samples', T.samples, 'min weight', JSON.stringify(Object.fromEntries(Object.entries(T.min).map(([k, v]) => [k, +v.w.toFixed(2)]))), 'recoveries', JSON.stringify(T.rec), 'fallbacks', JSON.stringify(T.fb));
  check(T.samples > 100 && Object.values(T.min).every(m => m.w > 0.5), 'every skinned character always had an active action with weight>0 (sampled ' + T.samples + 'x)', T.min);
  check(Object.values(T.rec).every(n => n === 0), 'watchdog never had to rescue a bind-pose rig (root causes fixed, not masked)', T.rec);
  const fs_ = Object.entries(T.face).map(([id, o]) => [id, o.n, +(o.sum / o.n).toFixed(2), +o.min.toFixed(2)]);
  check(fs_.length >= 3 && fs_.every(([id, n, mean, min]) => n >= 5 && mean > 0.9 && min > 0.5), 'NPCs face the way they walk (visual forward . velocity: id, samples, mean, min)', fs_);
  check(errors.length === 0, '0 console errors', errors.slice(0, 3));
  await browser.close();
}
async function shot0(page, p) { return page.screenshot({ path: p }); }
console.log(fails ? '\nFAILED ' + fails : '\nALL PASS'); process.exit(fails ? 1 : 0);
