#!/usr/bin/env python3
# Source patches for the Romance pack: lazy library clips, ground-contact keeping, 'meet' pair layout, hidden rp_* clips, scrollable menu.
import os, sys
os.chdir('/workspace/rose-game')
def sub(path, old, new, count=1):
    s = open(path).read()
    if new in s: print('already', path, new[:40].strip()); return
    assert old in s, (path, old[:60])
    open(path, 'w').write(s.replace(old, new, count)); print('patched', path)

# ---- retarget.js: record the source's ground contact when opts.ground ----
sub('src/retarget.js', "export function listBones(root)", """// bone-origin -> body-surface distance (m at 1.75 m height), for ground contact of lying / sitting poses
export const BONE_RADIUS = { hips: 0.11, spine: 0.10, spine1: 0.11, spine2: 0.11, neck: 0.05, head: 0.10, shoulder: 0.05, arm: 0.05, forearm: 0.04, hand: 0.03, upleg: 0.09, leg: 0.06, foot: 0.05, toe: 0.03 };
export const radiusOf = (role, scale) => (BONE_RADIUS[role.replace(/^[LR]\\./, '')] ?? 0.04) * scale;

export function listBones(root)""")
sub('src/retarget.js', "  const spine2B = tgt.roles.spine2;\n", """  const spine2B = tgt.roles.spine2;
  let gSum = 0, gScale = 1;   // ground contact of the source clip (lowest body-surface point, averaged over frames)
  if (opts.ground && sRole.head) { src.root.updateMatrixWorld(true); gScale = Math.max(0.5, src.rest.get(sRole.head).wp.y * 1.08 / 1.75); }
""")
sub('src/retarget.js', "    for (const [role, b] of Object.entries(sRole)) { b.matrixWorld.decompose(P, Qt, S); sq[role] = Qt.clone(); if (role === 'hips') sHipP = P.clone(); }\n",
"""    let gMin = 1e9;
    for (const [role, b] of Object.entries(sRole)) { b.matrixWorld.decompose(P, Qt, S); sq[role] = Qt.clone(); if (role === 'hips') sHipP = P.clone(); if (opts.ground) gMin = Math.min(gMin, P.y - radiusOf(role, gScale)); }
    if (opts.ground) gSum += gMin;
""")
sub('src/retarget.js', "  return new THREE.AnimationClip(opts.name || srcClip.name, srcClip.duration, tracks);\n}",
"""  const out = new THREE.AnimationClip(opts.name || srcClip.name, srcClip.duration, tracks);
  if (opts.ground) out.userData = { groundSrc: gSum / N, ratio };   // consumed by groundFit()
  return out;
}

// Keep the source's ground contact on a retargeted clip: sample the target pose, find its lowest body-surface point and raise/lower the
// hips track so it matches (source lowest point * leg ratio). Without this the different proportions sink lying characters into the floor / float them.
export function groundFit(model, roles, scale, root, clip) {
  const u = clip.userData; if (!u || u.groundSrc === undefined || !roles.hips) return 0;
  const hips = roles.hips, tr = clip.tracks.find(t => t.name === hips.name + '.position'); if (!tr) return 0;
  const rb = Object.entries(roles).map(([role, b]) => [b, radiusOf(role, scale)]);
  root.updateMatrixWorld(true);
  const mx = new THREE.AnimationMixer(model); mx.clipAction(clip).play();
  const P = new THREE.Vector3(); let sum = 0; const K = 6;
  for (let i = 0; i < K; i++) {
    mx.setTime(clip.duration * i / K); root.updateMatrixWorld(true);
    let m = 1e9; for (const [b, r] of rb) { b.getWorldPosition(P); root.worldToLocal(P); m = Math.min(m, P.y - r); }
    sum += m;
  }
  mx.stopAllAction(); mx.uncacheRoot(model); mx.uncacheClip(clip); root.updateMatrixWorld(true);
  const dy = u.groundSrc * u.ratio - sum / K;   // metres to raise the hips (world up)
  if (Math.abs(dy) < 1e-4) return 0;
  const par = hips.parent, up = new THREE.Vector3(0, dy, 0);
  if (par) { par.updateWorldMatrix(true, false); const a = par.worldToLocal(root.localToWorld(new THREE.Vector3())), b = par.worldToLocal(root.localToWorld(up.clone())); up.copy(b.sub(a)); }
  const v = tr.values; for (let i = 0; i < v.length; i += 3) { v[i] += up.x; v[i + 1] += up.y; v[i + 2] += up.z; }
  return dy;
}""")

# ---- character.js ----
sub('src/character.js', "import { extendFace } from './face_ext.js';", "import { extendFace } from './face_ext.js';")
open('src/character.js').read()
s = open('src/character.js').read()
import re
m = re.search(r"import \{([^}]*)\} from './retarget.js';", s); assert m, 'retarget import'
if 'groundFit' not in m.group(1):
    s = s.replace(m.group(0), "import {" + m.group(1).rstrip() + ", groundFit } from './retarget.js';"); open('src/character.js', 'w').write(s); print('patched import')
sub('src/character.js', "this.clips = new Map(); this.mixer = null;", "this.clips = new Map(); this.lazy = new Map(); this.mixer = null;")
sub('src/character.js', "      const k = norm(n); for (const [cn, c] of this.clips) if (norm(cn) === k) return { name: cn, clip: c };\n",
"""      const k = norm(n); for (const [cn, c] of this.clips) if (norm(cn) === k) return { name: cn, clip: c };
      const lz = this.lazy.get(n); if (lz) { this.lazy.delete(n); const c = lz(); this.clips.set(n, c); return { name: n, clip: c }; }   // library clip retargeted on first use
""")
sub('src/character.js', """        for (const [logical, clip] of Object.entries(S.clips)) {
          if (ch.findClip(logical)) continue;
          const t0 = performance.now();
          const rc = retargetClip(S, clip, tgt, { name: logical, armAbductDeg: def.retarget?.armAbductDeg || 0, skip });
          ch.clips.set(logical, rc); ch.retargeted.push(logical + ':' + Math.round(performance.now() - t0) + 'ms');
        }""", """        const lazyRe = src.lazyClips ? new RegExp(src.lazyClips) : null;
        for (const [logical, clip] of Object.entries(S.clips)) {
          if (ch.findClip(logical)) continue;
          const make = () => {
            const t0 = performance.now();
            const rc = retargetClip(S, clip, tgt, { name: logical, armAbductDeg: def.retarget?.armAbductDeg || 0, skip, ground: !!src.ground });
            if (src.ground) groundFit(model, roles, Math.max(0.5, ch.measuredHeight / 1.75), ch.root, rc);
            ch.retargeted.push(logical + ':' + Math.round(performance.now() - t0) + 'ms'); return rc;
          };
          if (lazyRe && lazyRe.test(logical)) ch.lazy.set(logical, make); else ch.clips.set(logical, make());
        }""")

# ---- game.js ----
sub('src/game.js', "  if (/^lotus/.test(k(n))) return true;", "  if (/^(lotus|rp)/.test(k(n))) return true;   // lotus_* and the Romance pack's rp_* clips are intimate-only")
sub('src/game.js', """  [bx, bz] = world.collide(bx, bz, 0.2);
  P.lock = { x: P.x, z: P.z, heading: h, t: 0 };""", """  let ax = P.x, az = P.z;
  if (off.meet) {   // same-direction pair (Romance pack): both walk to the middle, A in front, B 'off.forward' (negative = behind) relative to A
    const mx = (P.x + npc.x) / 2, mz = (P.z + npc.z) / 2; ax = mx - f[0] * off.forward / 2; az = mz - f[1] * off.forward / 2; bx = mx + f[0] * off.forward / 2; bz = mz + f[1] * off.forward / 2;
    [ax, az] = world.collide(ax, az, 0.2);
  }
  [bx, bz] = world.collide(bx, bz, 0.2);
  P.lock = { x: ax, z: az, heading: h, t: 0 };""")
# ---- style: the intimate list is long now ----
sub('src/style.css', "#menu,#emotes{position:fixed;right:24px;top:50%;transform:translateY(-50%);width:330px;z-index:30}", "#menu,#emotes{position:fixed;right:24px;top:50%;transform:translateY(-50%);width:330px;z-index:30;max-height:88vh;overflow-y:auto}")
