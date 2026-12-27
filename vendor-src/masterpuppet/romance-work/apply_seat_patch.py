#!/usr/bin/env python3
# Seat prop for Sitting_Cowgirl (the pack animates the role-2 partner sitting on a ~0.6 m high seat) + interaction data + test tolerance.
import os, json
os.chdir('/workspace/rose-game')
def sub(path, old, new):
    s = open(path).read()
    if new in s: print('already', path); return
    assert old in s, (path, old[:70]); open(path, 'w').write(s.replace(old, new, 1)); print('patched', path)

sub('src/game.js', "function stopPair() {\n  const p = G.pair; if (!p) return;", """// Props a pose needs (Sitting_Cowgirl: the role-2 partner sits on a ~0.6 m high stool the pack's animation assumes). Placed under the sitter's pelvis once the pose is settled.
let pairProp = null;
function removePairProp() { if (!pairProp) return; scene.remove(pairProp); pairProp.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); }); pairProp = null; }
function updatePairProp() {
  const p = G.pair; if (!p || !p.it.prop || pairProp || p.propDone) return;
  const sitter = p.it.prop.sitter === 'A' ? G.player : p.npc; if (G.player.lock?.t < 1 || p.npc.lock?.t < 1 || !sitter.ch.cur || sitter.ch.cur.getEffectiveWeight() < 0.99) return;
  p.propDone = true; sitter.ch.root.updateMatrixWorld(true);
  const hp = sitter.ch.roles.hips.getWorldPosition(new THREE.Vector3()), gy = groundY(hp.x, hp.z), top = THREE.MathUtils.clamp(hp.y - 0.12 * (sitter.ch.measuredHeight / 1.75), gy + 0.3, gy + 0.9);
  const g = new THREE.Group(), wood = new THREE.MeshStandardMaterial({ color: 0x5a3b26, roughness: 0.6, metalness: 0.05 }), cushion = new THREE.MeshStandardMaterial({ color: 0x8a2a3a, roughness: 0.55 });
  const H = top - gy, seat = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.06, 28), cushion); seat.position.y = H - 0.03;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, H - 0.06, 12), wood); pole.position.y = (H - 0.06) / 2 + 0.015;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.23, 0.03, 24), wood); base.position.y = 0.015;
  for (const m of [seat, pole, base]) { m.castShadow = true; m.receiveShadow = true; g.add(m); }
  g.position.set(hp.x, gy, hp.z); scene.add(g); pairProp = g;
}
function stopPair() {
  removePairProp(); const p = G.pair; if (!p) return;""")
sub('src/game.js', "  updateTags(); pipe.setDof(", "  updatePairProp(); updateTags(); pipe.setDof(")
sub('src/game.js', "G.emote = null; G.menu = null; G.pair = null;", "G.emote = null; G.menu = null; G.pair = null; removePairProp();")

p = 'public/data/interactions.json'; d = json.load(open(p))
for it in d['intimate']:
    if it['id'] == 'sit_cowgirl': it['prop'] = {'kind': 'stool', 'sitter': 'B'}
    if it['id'] == 'sit_cowgirl_swap': it['prop'] = {'kind': 'stool', 'sitter': 'A'}
json.dump(d, open(p, 'w'), indent=1, ensure_ascii=False); print('interactions: prop added')

p = 'vendor-src/masterpuppet/romance-work/apply_wiring.py'; s = open(p).read()
if "'prop'" not in s:
    s = s.replace("d['intimate'] = keep + new", "for it in new:\n    if it['id'] == 'sit_cowgirl': it['prop'] = {'kind': 'stool', 'sitter': 'B'}\n    if it['id'] == 'sit_cowgirl_swap': it['prop'] = {'kind': 'stool', 'sitter': 'A'}\nd['intimate'] = keep + new"); open(p, 'w').write(s); print('wiring script updated')

p = 'e2e/romance-check.mjs'; s = open(p).read()
old = "check(p1.A.low > -0.07 && p1.A.low < 0.14 && p1.B.low > -0.07 && p1.B.low < 0.14,"
new = "const lim = it.prop ? 0.32 : 0.14, low = x => parseFloat(x);   // seated pose: the partner on the lap hangs above the floor; the sitter's pelvis is carried by the stool prop\n    check(low(p1.A.low) > -0.07 && low(p1.A.low) < lim && low(p1.B.low) > -0.07 && low(p1.B.low) < lim,"
if new not in s:
    assert old in s; s = s.replace(old, new)
    s = s.replace("const tp = await page.evaluate", "if (it.prop) { const pr = await page.evaluate(() => { const g = window.__game.G; return !!g.pair && !!g.pair.propDone; }); check(pr, tag + ': seat prop placed'); }\n    const tp = await page.evaluate", 1)
    open(p, 'w').write(s); print('test patched')
