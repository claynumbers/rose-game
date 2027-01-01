// Character loading + runtime: model, clips (own + extra GLBs + retargeted library), springs, face, tint, materials.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { SpringSystem } from './spring.js';
import { FaceController } from './face.js';
import { extendFace } from './face_ext.js';
import { attachCloth } from './cloth.js';
import { buildMaterials } from './materials.js';
import { detectRoles, captureRest, retargetClip, FACING, FACING_YAW, groundFit, groundSamples } from './retarget.js';

export class Loaders {
  constructor(renderer, onProgress) {
    this.ktx2 = new KTX2Loader().setTranscoderPath('/basis/').detectSupport(renderer);
    this.gltf = new GLTFLoader().setKTX2Loader(this.ktx2).setMeshoptDecoder(MeshoptDecoder);
    this.fbx = new FBXLoader();
    this.cache = new Map(); this.json = new Map(); this.libs = new Map();
  }
  fetchJson(url) { if (!this.json.has(url)) this.json.set(url, fetch(url).then(r => { if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); })); return this.json.get(url); }
  // returns { scene, animations }
  load(url, ext) {
    const key = url; if (this.cache.has(key)) return this.cache.get(key);
    ext = (ext || url.split('?')[0].split('.').pop()).toLowerCase();
    const p = ext === 'fbx' ? this.fbx.loadAsync(url).then(o => ({ scene: o, animations: o.animations || [] })) : this.gltf.loadAsync(url);
    this.cache.set(key, p); return p;
  }
  // shared animation-library source: { root, rest, roles, facing, clips:{logical: AnimationClip} }
  async librarySource(src, presets) {
    if (this.libs.has(src.url)) return this.libs.get(src.url);
    const p = (async () => {
      const g = await this.load(src.url); const root = SkeletonUtils.clone(g.scene);
      const rest = captureRest(root), roles = detectRoles(root, presets, src.boneMap);
      const clips = {}; for (const [logical, cname] of Object.entries(src.clips)) { const c = g.animations.find(a => a.name === cname); if (c) clips[logical] = c; else console.warn('library clip missing', src.url, cname); }
      return { root, rest, roles, facing: FACING[src.facing || '+Z'], clips };
    })();
    this.libs.set(src.url, p); return p;
  }
}

const norm = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');
export const EXPRESSIONS = ['neutral', 'smile', 'smirk', 'wink', 'pout', 'surprised', 'sultry'];

export class Character {
  constructor(def) {
    this.def = def; this.id = def.id; this.name = def.name;
    this.root = new THREE.Group(); this.holder = new THREE.Group(); this.root.add(this.holder);
    this.clips = new Map(); this.lazy = new Map(); this.mixer = null; this.cur = null; this.curName = ''; this.springs = null; this.face = null;
    this.exprTimer = 0; this.heading = 0; this.t = 0; this.lookTarget = null; this.height = def.height || 1.75;
  }
  // best clip for a list of candidate names (logical/raw); null if none
  findClip(names) {
    if (typeof names === 'string') names = [names];
    for (const n0 of names) {
      const n = this.def.animMap?.[n0] ?? n0;
      if (this.clips.has(n)) return { name: n, clip: this.clips.get(n) };
      const k = norm(n); for (const [cn, c] of this.clips) if (norm(cn) === k) return { name: cn, clip: c };
      const lz = this.lazy.get(n); if (lz) { this.lazy.delete(n); const c = lz(); this.clips.set(n, c); return { name: n, clip: c }; }   // library clip retargeted on first use
    }
    return null;
  }
  has(names) { return !!this.findClip(names); }
  play(names, { fade = 0.25, loop = true, timeScale = 1, fallback = 'idle', restart = false } = {}) {
    // never leave the rig without an action: missing clip -> fallback idle -> (keep whatever is playing)
    const want = this.findClip(names), f = want || this.findClip(fallback) || this.findClip(['Idle', 'idle']);
    if (!f) { if (!this.cur) console.warn(this.id + ': no clip for', names, 'and no idle fallback'); return this.cur ? this.curName : null; }
    if (!want) this.fallbacks = (this.fallbacks || 0) + 1;
    const next = this.mixer.clipAction(f.clip), prev = this.cur;
    const setup = () => { next.enabled = true; next.setEffectiveTimeScale(timeScale); next.setEffectiveWeight(1); next.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); next.clampWhenFinished = true; };   // clamp: a finished one-shot holds its last pose instead of snapping to bind pose
    if (prev === next) {   // same action: restart in place. (fading the same action in AND out drove its weight to 0 = bind pose / T-pose)
      if (restart) { next.reset(); setup(); next.play(); } else { next.setEffectiveTimeScale(timeScale); if (!next.enabled || next.paused) { next.paused = false; next.enabled = true; } }
      return f.name;
    }
    next.reset(); setup();
    if (prev && fade > 0) { next.fadeIn(fade); prev.fadeOut(fade); } else if (prev) prev.stop();
    next.play(); this.cur = next; this.curName = f.name; return f.name;
  }
  // total weight of actions that currently drive the pose; ~0 means the rig is at bind pose (T-pose)
  poseWeight() { let w = 0; for (const a of this.mixer._actions) if (a.enabled && a.isScheduled()) w += a.getEffectiveWeight(); return w; }
  // watchdog, call every frame after the mixer: if nothing is driving the skeleton, restart idle
  guard() {
    if (this.poseWeight() > 0.5) return false;
    this.recoveries = (this.recoveries || 0) + 1; this.cur = null; this.play('idle', { fade: 0, restart: true }); this.mixer.update(0); return true;
  }
  setExpression(name, seconds = 3) { if (!this.face) return; this.face.mode = name; this.exprTimer = seconds; }
  place(x, z, heading) { this.root.position.set(x, 0, z); if (heading !== undefined) this.heading = heading; this.root.rotation.y = this.heading; this.root.updateMatrixWorld(true); this.springs?.reset(); }
  // fixed-step (springs): pose then spring-step; 120 Hz
  fixedStep(h) { this.mixer.update(h); this.root.updateMatrixWorld(true); this.springs.step(h); }
  // per-frame (no springs)
  frameStep(dt) { this.mixer.update(dt); }
  faceStep(dt, camPos) {
    if (!this.face) return; this.t += dt;
    if (this.exprTimer > 0) { this.exprTimer -= dt; if (this.exprTimer <= 0) this.face.mode = 'neutral'; }
    this.face.apply(this.face.weights(this.t, dt)); this.root.updateMatrixWorld(true); this.face.look(camPos, this.t);
  }
  jiggleEnergy() { // max swing (deg) over jiggle bones: how far the spring pose deviates from the rigid-follow pose
    let m = 0; if (this.springs) for (const s of this.springs.jiggle) m = Math.max(m, s.maxSwing || 0); return m;
  }
}

// Live cloth quality (Veronica's bell sleeves): 0 = off (sleeves rigid-follow the arm, bones restored to rest), 0.5 = reduced (2 solver iterations), 1 = full.
export function setClothLevel(ch, level) {
  const c = ch.springs?.cloth; if (!c) return; level = level ?? 1; c.baseIt ??= c.cfg.iterations || 4; c.level = level;
  if (level <= 0) { if (c.enabled) { c.enabled = false; for (const k of c.chains) k.bones.forEach((b, i) => b.quaternion.copy(k.restQ[i])); ch.model.updateMatrixWorld(true); } }
  else { const was = c.enabled; c.enabled = true; c.cfg = { ...c.cfg, iterations: level < 1 ? Math.max(1, Math.round(c.baseIt / 2)) : c.baseIt }; if (!was) c.reset(); }
}

export async function loadCharacter(def, ctx) {
  const { loaders, renderer, presets, library } = ctx;
  const ch = new Character(def);
  const g = await loaders.load(def.model, def.ext);
  const model = SkeletonUtils.clone(g.scene); ch.model = model;
  const skip = new RegExp(def.skipTracks || '^(J_|H_|EyeBall)');
  // materials
  const metas = {};
  model.traverse(o => {
    if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
    const n = o.material?.name; if (n === 'MAT_Skin' || n === 'MAT_Face') metas.atlas = metas.atlas || o.material.map;
    if (n === 'MAT_Eye') metas.eye = o.material.map; if (n === 'MAT_Lash') metas.lash = o.material.map; if (n === 'MAT_Brow') metas.brow = o.material.map;
  });
  if (def.materials?.preset === 'rose') {
    const pores = await new THREE.TextureLoader().loadAsync(def.materials.poresTexture);
    const M = buildMaterials(metas.atlas, metas, pores, { trueColor: !!def.materials.trueColor });
    if (def.materials.suit) { const o = def.materials.suit, sc = o.sheenColor, cc = o.color; M.MAT_Suit = new THREE.MeshPhysicalMaterial({ ...o, map: metas.atlas, ...(sc ? { sheenColor: new THREE.Color(...sc) } : {}), ...(cc ? { color: new THREE.Color(...cc) } : {}) }); }   // e.g. plain fabric instead of Rose's latex
    model.traverse(o => { if (o.isMesh && M[o.material.name]) { const old = o.material; o.material = M[old.name]; if (['MAT_Tear', 'MAT_Lash', 'MAT_Brow', 'MAT_Mouth', 'MAT_Socket', 'MAT_Teeth'].includes(old.name)) o.castShadow = false; } });
  }
  // optional per-character list of defective triangles (stretched bridge triangles in the source mesh): { meshName: [triangleIndex...] }. Non-destructive: builds a new geometry that shares the attributes.
  if (def.hideTris) model.traverse(o => { const list = o.isSkinnedMesh && def.hideTris[o.name]; if (!list) return; const og = o.geometry, idx = og.index?.array; if (!idx || og.groups.length > 1) { console.warn(def.id + ': hideTris skipped for', o.name); return; }
    const bad = new Set(list), keep = []; for (let t = 0; t < idx.length; t += 3) if (!bad.has(t / 3)) keep.push(idx[t], idx[t + 1], idx[t + 2]);
    const g = new THREE.BufferGeometry(); for (const k in og.attributes) g.setAttribute(k, og.attributes[k]); g.morphAttributes = og.morphAttributes; g.morphTargetsRelative = og.morphTargetsRelative; g.setIndex(new THREE.BufferAttribute(new idx.constructor(keep), 1)); o.geometry = g; });
  if (def.tint) { const c = new THREE.Color(def.tint); model.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); if (o.material.color) o.material.color.multiply(c); } }); }
  // rest pose snapshot + role map (before any animation touches the rig)
  model.updateMatrixWorld(true);
  const rest = captureRest(model);
  const roles = detectRoles(model, presets, def.retarget?.boneMap);
  ch.roles = roles;
  // scale / orientation
  ch.holder.add(model); ch.holder.rotation.y = FACING_YAW[def.facing || '+Z'] ?? 0;
  if (def.scale) ch.holder.scale.setScalar(def.scale);
  else { ch.root.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(model, true); const h = b.max.y - b.min.y; if (h > 0.1) ch.holder.scale.setScalar(def.height / h); }
  ch.root.updateMatrixWorld(true);
  { const b = new THREE.Box3().setFromObject(model, true); ch.measuredHeight = b.max.y - b.min.y; ch.footY = b.min.y; }
  // clips: own
  ch.mixer = new THREE.AnimationMixer(model);
  const skipClip = def.skipClips ? new RegExp(def.skipClips) : null;   // e.g. a model's 1 s rest/bind clip that should never be offered
  const add = (name, clip) => { if (/^t[-_ ]?pose$/i.test(name) || skipClip?.test(name)) return;   // never expose a bind-pose clip (Michelle/Soldier ship a 'TPose' clip that showed up as an emote)
    clip = clip.clone(); clip.tracks = clip.tracks.filter(t => !skip.test(t.name)); clip.name = name; ch.clips.set(name, clip); };
  for (const c of g.animations) add(c.name, c);
  for (const url of def.extraAnimations || []) { try { const eg = await loaders.load(url); for (const c of eg.animations) add(c.name, c); } catch (e) { console.warn('extra animation failed', url, e); } }
  // retargeted from library for logical names the character still lacks
  ch.retargeted = [];
  if (def.retarget?.fromLibrary !== false && library) {
    const tgt = { root: model, rest, roles, facing: FACING[def.facing || '+Z'] };
    if (roles.hips && roles['L.upleg'] && roles['L.foot']) {
      for (const src of library.sources) {
        const S = src.local ? src.data : await loaders.librarySource(src, presets);
        const lazyRe = src.lazyClips ? new RegExp(src.lazyClips) : null;
        for (const [logical, clip] of Object.entries(S.clips)) {
          if (ch.findClip(logical)) continue;
          const make = () => {
            const t0 = performance.now();
            const rc = retargetClip(S, clip, tgt, { name: logical, armAbductDeg: def.retarget?.armAbductDeg || 0, skip, ground: !!src.ground, once:src.local && /_1_[01]$/.test(logical) });
            if (src.ground) (ch.groundDy ??= {})[logical] = +groundFit(model, roles, Math.max(0.5, ch.measuredHeight / 1.75), ch.root, rc, (ch.groundPts ??= { v: groundSamples(model) }).v).toFixed(3);
            ch.retargeted.push(logical + ':' + Math.round(performance.now() - t0) + 'ms'); return rc;
          };
          if (lazyRe && lazyRe.test(logical)) ch.lazy.set(logical, make); else ch.clips.set(logical, make());
        }
      }
    } else console.warn(def.id + ': hips/legs not detected; add retarget.boneMap in roster.json');
  }
  // springs (build while the character stands at the origin facing +Z, rest pose)
  if (def.springs) { ch.springs = new SpringSystem(model, undefined, def.springs); if (ch.springs.missing?.length) console.warn(def.id + ': spring bones not found', ch.springs.missing); }
  if (def.cloth && ch.springs) { ch.cloth = attachCloth(model, ch.springs); if (ch.cloth) setClothLevel(ch, ctx.clothLevel ?? 1); else console.warn(def.id + ': cloth requested but model has no cloth config'); }
  if (def.face) { ch.face = new FaceController(model); if (def.faceExt) extendFace(ch.face, def.faceExt === true ? {} : def.faceExt); ch.face.mode = 'neutral'; }
  ch.play('idle', { fade: 0 }); ch.mixer.update(0);   // pose it now so it never renders in bind pose before the first game tick
  ch.restQ = new Map(); model.traverse(o => { if (o.isBone) ch.restQ.set(o, rest.get(o)?.lq.clone()); });
  return ch;
}
