// The small open world: dune terrain (PBR splat), bay with headlands + back hills, Gerstner ocean, HDRI-lit sky with clouds,
// Mediterranean houses, beach props (Poly Haven CC0), instanced palms + grass, colliders, collectable shells.
// Gameplay API (BOUNDS, groundY, colliders, occluders, shells, collide/blocked, updateSun, update) is unchanged.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createOcean } from './water.js';

export const BOUNDS = { minX: -58, maxX: 58, minZ: -58, maxZ: 43 };
const WATER_Y = -0.25;
const EXT = { x0: -170, z0: -160, w: 340, d: 350 };   // terrain / splat / depth-map domain
// ---- deterministic noise ----
function hash2(x, z) { let h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
function vnoise(x, z) { const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi, u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi), b = hash2(xi + 1, zi), c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
function fbm(x, z, o = 4) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += a * vnoise(x * f, z * f); a *= 0.5; f *= 2.03; } return s / (1 - Math.pow(0.5, o)); }
const sstep = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
// ---- height: flat town core, gentle beach dunes, rolling outskirts, bay headlands + back hills (outside the playable bounds) ----
export function terrainY(x, z) {
  let y = z < 30 ? 0 : -(z - 30) * 0.05;
  const ax = Math.abs(x);
  const beach = sstep(16, 19, z) * (1 - sstep(26, 29.5, z)) * (1 - sstep(38, 46, ax));
  y += beach * (fbm(x * 0.09 + 3, z * 0.12, 3) - 0.45) * 0.35;
  const outer = Math.max(sstep(42, 60, ax), sstep(-42, -60, z));
  y += outer * fbm(x * 0.04, z * 0.04, 3) * 1.6;
  const n2 = fbm(x * 0.018 + 11, z * 0.018 - 4, 4);
  y += sstep(60, 118, ax) * (6 + 12 * n2) * (1 - sstep(115, 175, z));
  y += sstep(-60, -125, z) * (8 + 14 * n2);
  return y;
}
const DECK = { x0: -38, x1: 38, z0: 18.6, z1: 21.2, top: 0.12 };   // boardwalk along the beach
export function groundY(x, z) { const t = terrainY(x, z); return (x > DECK.x0 && x < DECK.x1 && z > DECK.z0 && z < DECK.z1) ? Math.max(t, DECK.top) : t; }
function rng(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }

export function buildWorld(scene, renderer, opts = {}) {
  const Q = opts.preset || { tex: 'hi', grass: 0.8, water: 2, aniso: 8, clouds: 2, shadow: { size: 2048, extent: 24, radius: 3 }, hdri: true, palmsShadow: true };
  const W = { colliders: [], shells: [], waterT: 0, occluders: [], updaters: [], loading: [] };
  const R = rng(42);
  const texDir = '/env/tex/' + Q.tex + '/';
  const tl = new THREE.TextureLoader();
  const texCache = new Map();
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const allTex = [];
  const tex = (name, srgb) => { const key = name; if (texCache.has(key)) return texCache.get(key);
    const t = tl.load(texDir + name + '.jpg'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(maxAniso, Q.aniso); if (srgb) t.colorSpace = THREE.SRGBColorSpace; texCache.set(key, t); allTex.push(t); return t; };
  const set = n => ({ d: tex(n + '_diff', true), n: tex(n + '_nor'), a: tex(n + '_arm') });
  const pbr = (n, o = {}) => { const s = set(n); return new THREE.MeshStandardMaterial({ map: s.d, normalMap: s.n, roughnessMap: s.a, aoMap: s.a, metalness: 0, roughness: 1, ...o }); };

  // ---------------- sky, sun, environment ----------------
  const sky = new Sky(); sky.scale.setScalar(1800); scene.add(sky);
  const sunDir = new THREE.Vector3(0.55, 0.62, -0.56).normalize();     // afternoon sun behind the town: the usual view towards the sea is front-lit and deep blue
  const u = sky.material.uniforms; u.turbidity.value = 2.0; u.rayleigh.value = 1.3; u.mieCoefficient.value = 0.002; u.mieDirectionalG.value = 0.8; u.sunPosition.value.copy(sunDir);
  if (u.cloudCoverage) { u.cloudCoverage.value = 0.32; u.cloudDensity.value = 0.45; u.cloudScale.value = 0.00022; u.cloudSpeed.value = 0.00003; }
  const cloudU = { uTime: { value: 0 } };
  // environment: sky PMREM immediately (and on Low), HDRI (Poly Haven 'spiaggia_di_mondello', CC0) on Medium+
  const pm = new THREE.PMREMGenerator(renderer);
  { const envScene = new THREE.Scene(); const s2 = new Sky(); s2.scale.setScalar(1000); s2.material.uniforms.turbidity.value = 2.0; s2.material.uniforms.rayleigh.value = 1.3; s2.material.uniforms.mieCoefficient.value = 0.002; s2.material.uniforms.mieDirectionalG.value = 0.8; if (s2.material.uniforms.cloudCoverage) s2.material.uniforms.cloudCoverage.value = 0.32; s2.material.uniforms.sunPosition.value.copy(sunDir);
    envScene.add(s2); const gnd = new THREE.Mesh(new THREE.CircleGeometry(900, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x8a7f62 })); gnd.position.y = -2; envScene.add(gnd);
    W.skyEnv = pm.fromScene(envScene, 0.02).texture; scene.environment = W.skyEnv; scene.environmentIntensity = 0.28; }
  W.loadHdri = () => {
    if (W.hdriEnv) { scene.environment = W.hdriEnv; scene.environmentIntensity = 0.7; return Promise.resolve(); }
    if (W.hdriLoading) return W.hdriLoading;
    W.hdriLoading = new HDRLoader().loadAsync('/env/hdri/spiaggia_di_mondello_1k.hdr').then(t => {
      t.mapping = THREE.EquirectangularReflectionMapping;
      // rotate the HDRI so its sun lines up with our directional light (find the brightest texel)
      try { const { width: w, height: h, data } = t.image; let best = -1, bi = 0; const f = t.type === THREE.HalfFloatType ? THREE.DataUtils.fromHalfFloat : (v => v);
        for (let i = 0; i < w * h; i += 1) { const l = f(data[i * 4]) + f(data[i * 4 + 1]) + f(data[i * 4 + 2]); if (l > best) { best = l; bi = i; } }
        const uu = ((bi % w) + 0.5) / w; const hdriAz = (uu - 0.5) * Math.PI * 2;              // three.js equirect: atan(dir.z, dir.x) = (u - 0.5) * 2pi
        const ourAz = Math.atan2(sunDir.z, sunDir.x); W.hdriSunU = uu;
        scene.environmentRotation.set(0, hdriAz - ourAz, 0); } catch (e) { console.warn('hdri sun detect', e); }
      W.hdriEnv = pm.fromEquirectangular(t).texture; t.dispose();
      if (W.wantHdri) { scene.environment = W.hdriEnv; scene.environmentIntensity = 0.7; }
    }).catch(e => console.warn('HDRI failed, keeping sky light', e));
    return W.hdriLoading;
  };
  scene.fog = new THREE.FogExp2(0xbfd6ea, 0.0017);
  const dir = new THREE.DirectionalLight(0xfff0dc, 3.1); dir.castShadow = true;
  dir.shadow.bias = -0.0003; dir.shadow.normalBias = 0.035;
  scene.add(dir, dir.target); W.dir = dir; W.sunDir = sunDir.clone();
  const hemi = new THREE.HemisphereLight(0xcfe3ff, 0xb9a47c, 0.25); scene.add(hemi);
  const _ls = new THREE.Vector3(), _lu = new THREE.Vector3(), _lr = new THREE.Vector3();
  W.updateSun = (p) => {   // tight shadow box around the player, snapped to shadow texels so edges don't shimmer while walking
    const ext = dir.shadow.camera.right, texel = (2 * ext) / dir.shadow.mapSize.x;
    _lr.crossVectors(sunDir, new THREE.Vector3(0, 1, 0)).normalize(); _lu.crossVectors(_lr, sunDir).normalize();
    const a = Math.round(p.dot(_lr) / texel) * texel, b = Math.round(p.dot(_lu) / texel) * texel, c = p.dot(sunDir);
    _ls.copy(_lr).multiplyScalar(a).addScaledVector(_lu, b).addScaledVector(sunDir, c);
    dir.target.position.copy(_ls); dir.position.copy(_ls).addScaledVector(sunDir, 80); dir.target.updateMatrixWorld();
  };
  W.applyShadow = (s) => {
    const sc = dir.shadow.camera; sc.left = -s.extent; sc.right = s.extent; sc.top = s.extent; sc.bottom = -s.extent; sc.near = 20; sc.far = 160; sc.updateProjectionMatrix();
    if (dir.shadow.mapSize.x !== s.size) { dir.shadow.mapSize.set(s.size, s.size); if (dir.shadow.map) { dir.shadow.map.dispose(); dir.shadow.map = null; } }
    dir.shadow.radius = s.radius; dir.shadow.blurSamples = 12;
  };
  W.applyShadow(Q.shadow); W.updateSun(new THREE.Vector3());

  // ---------------- splat + water-depth maps ----------------
  const SPX = Q.tex === 'lo' ? 340 : 680, SPZ = Math.round(SPX * EXT.d / EXT.w);
  const splat = new Uint8Array(SPX * SPZ * 4), depthMap = new Uint8Array(256 * 256 * 4);
  const pathRects = [[-1.5, 1.5, -24, 16], [-26, 10, 6.7, 9.3], [-23.5, -20.5, -8.5, 6.7], [19.5, 22.5, -12, 6.7], [-4, 4, -27, -24], [-36, 38, 16.4, 18.4]];
  const pathMask = (x, z) => { let m = 0; for (const [a, b, c, d] of pathRects) { const dx = Math.max(a - x, 0, x - b), dz = Math.max(c - z, 0, z - d); m = Math.max(m, 1 - sstep(0.0, 0.45, Math.hypot(dx, dz))); } return m; };
  for (let j = 0; j < SPZ; j++) for (let i = 0; i < SPX; i++) {
    const x = EXT.x0 + (i + 0.5) / SPX * EXT.w, z = EXT.z0 + (j + 0.5) / SPZ * EXT.d, h = terrainY(x, z), n = fbm(x * 0.15, z * 0.15, 3) - 0.5;
    let sand = sstep(17 + n * 3, 21 + n * 3, z) ; sand = Math.max(sand, (z > 22 ? 1 : 0) * sstep(2.2, 0.8, h + n));
    const wet = sstep(-0.06 + n * 0.05, -0.2, h);
    const pave = pathMask(x, z);
    const k = (j * SPX + i) * 4; splat[k] = sand * 255; splat[k + 1] = wet * 255; splat[k + 2] = pave * 255; splat[k + 3] = 255;
  }
  for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
    const x = EXT.x0 + (i + 0.5) / 256 * EXT.w, z = EXT.z0 + (j + 0.5) / 256 * EXT.d, d = Math.max(0, WATER_Y - terrainY(x, z));
    depthMap[(j * 256 + i) * 4] = Math.min(255, Math.sqrt(Math.min(d, 30) / 30) * 255); depthMap[(j * 256 + i) * 4 + 3] = 255;
  }
  const splatTex = new THREE.DataTexture(splat, SPX, SPZ); splatTex.magFilter = splatTex.minFilter = THREE.LinearFilter; splatTex.needsUpdate = true;
  const depthTex = new THREE.DataTexture(depthMap, 256, 256); depthTex.magFilter = depthTex.minFilter = THREE.LinearFilter; depthTex.needsUpdate = true;
  const extV = new THREE.Vector4(EXT.x0, EXT.z0, EXT.w, EXT.d);

  // ---------------- terrain ----------------
  const tsegs = Q.tex === 'lo' ? 130 : 210;
  const g = new THREE.PlaneGeometry(EXT.w, EXT.d, tsegs, Math.round(tsegs * EXT.d / EXT.w)); g.rotateX(-Math.PI / 2); g.translate(EXT.x0 + EXT.w / 2, 0, EXT.z0 + EXT.d / 2);
  { const pos = g.attributes.position; for (let i = 0; i < pos.count; i++) pos.setY(i, terrainY(pos.getX(i), pos.getZ(i))); g.computeVertexNormals(); }
  const S = set('dense_sand'), Gs = set('leafy_grass'), Pv = set('concrete_pavers_02');
  const terrainMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  const TU = { tSplat: { value: splatTex }, uExt: { value: extV }, sD: { value: S.d }, sN: { value: S.n }, sA: { value: S.a }, gD: { value: Gs.d }, gN: { value: Gs.n }, gA: { value: Gs.a }, pD: { value: Pv.d }, pN: { value: Pv.n }, pA: { value: Pv.a } };
  terrainMat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, TU);
    sh.vertexShader = 'varying vec3 vWP; varying vec3 vWN;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = 'varying vec3 vWP; varying vec3 vWN; uniform sampler2D tSplat, sD, sN, sA, gD, gN, gA, pD, pN, pA; uniform vec4 uExt;\n' +
      'vec3 tw; float roughT; float aoT;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `
        vec4 sp = texture2D(tSplat, (vWP.xz - uExt.xy) / uExt.zw);
        vec2 uvS = vWP.xz / 3.2, uvG = vWP.xz / 2.6, uvP = vWP.xz / 3.0;
        float macro = texture2D(gD, vWP.xz / 61.0).g * 1.6 + texture2D(sD, vWP.xz / 23.0).r * 0.6;
        vec3 cS = texture2D(sD, uvS).rgb * vec3(1.32, 1.2, 1.0) * (0.86 + 0.22 * macro);
        vec3 cG = texture2D(gD, uvG).rgb * (0.78 + 0.32 * macro) * vec3(0.95, 1.04, 0.85);
        vec3 cP = texture2D(pD, uvP).rgb * vec3(1.08, 1.04, 0.98);
        vec3 aS = texture2D(sA, uvS).rgb, aG = texture2D(gA, uvG).rgb, aP = texture2D(pA, uvP).rgb;
        float slope = 1.0 - clamp(vWN.y, 0.0, 1.0);
        float wS = smoothstep(0.25, 0.75, sp.r + (cS.r - 0.5) * 0.5 - (cG.g - 0.3) * 0.4);
        float wP = smoothstep(0.35, 0.65, sp.b + (aP.r - 0.6) * 0.6);
        float wR = smoothstep(0.32, 0.55, slope);
        vec3 col = mix(cG, cS, wS);
        col = mix(col, col * vec3(0.56, 0.52, 0.47), sp.g);
        col = mix(col, cP, wP);
        col = mix(col, cS * vec3(0.5, 0.48, 0.46), wR);
        diffuseColor.rgb *= col;
        tw = vec3(wS, wP, wR);
        roughT = mix(mix(aG.g, aS.g, wS), aP.g, wP); roughT = mix(roughT, 0.38, sp.g * (1.0 - wP));
        aoT = mix(mix(aG.r, aS.r, wS), aP.r, wP);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughT;')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= mix(1.0, aoT, 0.8);')
      .replace('#include <normal_fragment_maps>', `
        { vec2 uvS = vWP.xz / 3.2, uvG = vWP.xz / 2.6, uvP = vWP.xz / 3.0;
          vec3 nS = texture2D(sN, uvS).xyz * 2.0 - 1.0, nG = texture2D(gN, uvG).xyz * 2.0 - 1.0, nP = texture2D(pN, uvP).xyz * 2.0 - 1.0;
          vec3 tn = mix(mix(nG, nS, tw.x), nP, tw.y); tn.xy *= 0.9;
          vec3 T = normalize((viewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz); T = normalize(T - normal * dot(normal, T)); vec3 B = cross(T, normal);
          normal = normalize(T * tn.x + B * tn.y + normal * max(tn.z, 0.2)); }`);
  };
  const terrain = new THREE.Mesh(g, terrainMat); terrain.receiveShadow = true; scene.add(terrain); W.terrain = terrain;
  // distant land ring so the horizon never shows an edge behind the hills
  { const ring = new THREE.Mesh(new THREE.RingGeometry(160, 2400, 64, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x4d6a3a, roughness: 1 }));
    ring.position.set(0, 6, -60); ring.scale.set(1, 1, 1); const geo = ring.geometry, p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); if (z > 60) p.setY(i, -40); } scene.add(ring); }

  // ---------------- ocean ----------------
  const ocean = createOcean({ depthTex, ext: extV, sandTex: S.d, normalTex: tex('waternormals'), waterY: WATER_Y, detail: Q.water, segs: Q.water >= 1 ? [170, 130] : [90, 70] });
  scene.add(ocean.mesh); W.ocean = ocean;

  // ---------------- helpers ----------------
  const solid = (x, z, w, d) => W.colliders.push({ t: 'box', minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
  const round = (x, z, r) => W.colliders.push({ t: 'circle', x, z, r });
  const boxUV = (geo, w, h, d, tile) => { const uv = geo.attributes.uv; const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0] / tile, uv.getY(i) * dims[f][1] / tile); } return geo; };
  const B = (w, h, d, tile = 2) => boxUV(new THREE.BoxGeometry(w, h, d), w, h, d, tile);
  const at = (geo, x, y, z, ry = 0, rx = 0) => { geo.rotateX(rx); geo.rotateY(ry); geo.translate(x, y, z); return geo; };
  const prep = g => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k); return n; };
  const merged = (list, mat, cast = true, occl = false) => { const m = new THREE.Mesh(mergeGeometries(list.map(prep)), mat); m.castShadow = cast; m.receiveShadow = true; scene.add(m); if (occl) W.occluders.push(m); return m; };
  // materials
  const plaster = (c) => { const m = pbr('white_plaster_02', { color: c }); m.normalScale.set(0.6, 0.6); return m; };
  const roofMat = (c) => pbr('clay_roof_tiles_02', { color: c, side: THREE.DoubleSide });
  const wood = pbr('weathered_brown_planks'), woodPaint = (c) => pbr('weathered_brown_planks', { color: c });
  const stone = pbr('concrete_pavers_02', { color: 0xbab2a6 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x1d2a33, roughness: 0.04, metalness: 0.0, envMapIntensity: 1.6, ior: 1.5, specularIntensity: 1 });
  const whiteTrim = new THREE.MeshStandardMaterial({ color: 0xf2efe8, roughness: 0.6 });
  const bark = pbr('palm_tree_bark', { color: 0x9c8466 });
  const thatch = pbr('thatch_roof_angled', { side: THREE.DoubleSide });

  // hip roof (indexed quad/tri faces with slope-aligned UVs)
  const hipRoof = (w, d, o, pitch) => {
    const W2 = w / 2 + o, D2 = d / 2 + o, rise = Math.min(W2, D2) * Math.tan(pitch), rl = Math.max(0, W2 - D2), rd = Math.max(0, D2 - W2);
    const A = [-W2, 0, D2], Bv = [W2, 0, D2], C = [W2, 0, -D2], D = [-W2, 0, -D2], R1 = [-rl, rise, rd], R2 = [rl, rise, -rd];
    const ridgeA = w >= d ? [-rl, rise, 0] : [0, rise, rd], ridgeB = w >= d ? [rl, rise, 0] : [0, rise, -rd];
    const faces = w >= d ? [[A, Bv, ridgeB, ridgeA], [C, D, ridgeA, ridgeB], [Bv, C, ridgeB], [D, A, ridgeA]] : [[A, Bv, ridgeA], [C, D, ridgeB], [Bv, C, ridgeB, ridgeA], [D, A, ridgeA, ridgeB]];
    const pos = [], uvs = []; const tile = 2.2;
    for (const f of faces) {
      const p0 = new THREE.Vector3(...f[0]), p1 = new THREE.Vector3(...f[1]), e = p1.clone().sub(p0).normalize();
      const pt = p => { const v = new THREE.Vector3(...p).sub(p0); const uu = v.dot(e); const vv = v.clone().addScaledVector(e, -uu).length(); return [uu / tile, vv / tile]; };
      const tris = f.length === 4 ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 2]];
      for (const t of tris) for (const k of t) { pos.push(...f[k]); uvs.push(...pt(f[k])); }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); geo.computeVertexNormals(); return geo;
  };
  const house = (x, z, w, d, h, wall, roof, accent = 0x2f6f8f, o = {}) => {
    const lists = { wall: [], trim: [], roof: [], glass: [], shutter: [], wood: [], stone: [] };
    lists.wall.push(at(B(w, h, d, 2.5), x, h / 2, z));
    lists.stone.push(at(B(w + 0.1, 0.45, d + 0.1, 2), x, 0.2, z));
    lists.trim.push(at(new THREE.BoxGeometry(w + 0.24, 0.2, d + 0.24), x, h + 0.08, z));
    const rg = hipRoof(w, d, 0.55, THREE.MathUtils.degToRad(o.pitch ?? 26)); rg.translate(x, h + 0.18, z); lists.roof.push(rg);
    // windows on each facade (door in the middle of the +z side)
    const facades = [[0, d / 2, w, 0], [Math.PI, -d / 2, w, 0], [Math.PI / 2, w / 2, d, 1], [-Math.PI / 2, -w / 2, d, 1]];
    for (const [ry, off, len, side] of facades) {
      const n = Math.max(1, Math.floor(len / 2.6)); const front = ry === 0;
      for (let i = 0; i < n; i++) {
        let s = (i + 0.5) / n * len - len / 2; if (front && Math.abs(s) < 1.0) s += s >= 0 ? 1.2 : -1.2;
        const lx = side ? 0 : s, lz = 0, wx = side ? off : s, wz = side ? s : off;
        const px = x + (side ? off : s), pz = z + (side ? s : off); const yy = h * 0.55;
        const mk = (geo, dx, dy, dz) => { geo.translate(dx, dy, dz); geo.rotateY(ry); geo.translate(px, 0, pz); return geo; };
        lists.trim.push(mk(new THREE.BoxGeometry(1.15, 1.45, 0.1), 0, yy, 0.02));
        lists.glass.push(mk(new THREE.PlaneGeometry(0.95, 1.25), 0, yy, 0.075));
        lists.trim.push(mk(new THREE.BoxGeometry(0.05, 1.25, 0.04), 0, yy, 0.09), mk(new THREE.BoxGeometry(0.95, 0.05, 0.04), 0, yy + 0.15, 0.09));
        lists.trim.push(mk(new THREE.BoxGeometry(1.35, 0.08, 0.24), 0, yy - 0.76, 0.1));
        lists.shutter.push(mk(B(0.55, 1.4, 0.05, 1), -0.88, yy, 0.12), mk(B(0.55, 1.4, 0.05, 1), 0.88, yy, 0.12));
      }
    }
    // door
    const dyy = 1.08; lists.trim.push(at(new THREE.BoxGeometry(1.3, 2.35, 0.12), x, dyy + 0.05, z + d / 2 + 0.01)); lists.wood.push(at(B(1.0, 2.1, 0.06, 1), x, dyy, z + d / 2 + 0.07));
    lists.stone.push(at(B(1.8, 0.16, 0.8, 1), x, 0.08, z + d / 2 + 0.4));
    const meshes = {};
    meshes.wall = merged(lists.wall, plaster(wall), true, true); merged(lists.stone, stone); merged(lists.trim, whiteTrim);
    meshes.roof = merged(lists.roof, roofMat(roof), true, true); merged(lists.glass, glass, false); merged(lists.shutter, woodPaint(accent)); merged(lists.wood, woodPaint(0x7a4b2a));
    solid(x, z, w + 0.2, d + 0.2); return meshes;
  };

  // ---------------- town layout (same footprints/colliders as before) ----------------
  house(-22, -12, 9, 7, 3.6, 0xf4ead8, 0xffffff, 0x2f6f8f);
  house(21, -16, 8, 8, 3.4, 0xcfe6ee, 0xd9c7bd, 0x8a3b2f);
  house(-2, -32, 12, 7, 3.8, 0xf6cdb8, 0xc9d4da, 0x3d6b4a, { pitch: 22 });
  house(34, 2, 6, 6, 3.2, 0xf1e6b8, 0xffffff, 0x2a5a8a);
  // beach shop with striped awning + sign
  { const sx = -30, sz = 14; house(sx, sz, 7, 5, 3.2, 0x7cc4d4, 0xffffff, 0xf4f0e6);
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 32; const cx = cv.getContext('2d'); for (let i = 0; i < 16; i++) { cx.fillStyle = i % 2 ? '#f6efe2' : '#e0475b'; cx.fillRect(i * 16, 0, 16, 32); }
    const at2 = new THREE.CanvasTexture(cv); at2.colorSpace = THREE.SRGBColorSpace;
    const aw = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.06, 2.2), new THREE.MeshStandardMaterial({ map: at2, roughness: 0.85 })); aw.position.set(sx, 2.6, sz + 3.5); aw.rotation.x = 0.2; aw.castShadow = true; aw.receiveShadow = true; scene.add(aw);
    const sg = document.createElement('canvas'); sg.width = 512; sg.height = 96; const c2 = sg.getContext('2d'); c2.fillStyle = '#123b4a'; c2.fillRect(0, 0, 512, 96); c2.fillStyle = '#ffe7b0'; c2.font = 'bold 62px Georgia, serif'; c2.textAlign = 'center'; c2.textBaseline = 'middle'; c2.fillText('SURF  SHOP', 256, 52);
    const st = new THREE.CanvasTexture(sg); st.colorSpace = THREE.SRGBColorSpace; const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.6), new THREE.MeshStandardMaterial({ map: st, roughness: 0.5 })); sign.position.set(sx, 2.95, sz + 2.62); scene.add(sign); }
  // tiki bar: bark poles, thatch roof, plank counter, stools
  { const tx = 14, tz = 16; const poles = [];
    for (const [dx, dz] of [[-2.2, -1.6], [2.2, -1.6], [-2.2, 1.6], [2.2, 1.6]]) { const p = new THREE.CylinderGeometry(0.11, 0.13, 2.7, 10); p.translate(tx + dx, 1.35, tz + dz); poles.push(p); round(tx + dx, tz + dz, 0.15); }
    merged(poles, bark);
    const rg = new THREE.ConeGeometry(3.7, 1.7, 14, 3, true); { const uv = rg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 6, uv.getY(i) * 1.3); }
    const roof = new THREE.Mesh(rg, thatch); roof.position.set(tx, 3.5, tz); roof.castShadow = roof.receiveShadow = true; scene.add(roof); W.occluders.push(roof);
    const counter = merged([at(B(3.6, 1.05, 0.7, 1.5), tx, 0.525, tz - 1.2), at(B(3.9, 0.08, 0.95, 1.5), tx, 1.09, tz - 1.2)], wood, true, true); solid(tx, tz - 1.2, 3.6, 0.7);
    const stools = []; for (const dx of [-1.3, 0, 1.3]) { stools.push(at(new THREE.CylinderGeometry(0.21, 0.21, 0.07, 14), tx + dx, 0.74, tz - 0.4), at(new THREE.CylinderGeometry(0.04, 0.06, 0.72, 8), tx + dx, 0.36, tz - 0.4)); }
    merged(stools, woodPaint(0xc2563f)); }
  // lifeguard tower
  { const lx = -8, lz = 27, y0 = groundY(lx, lz); const legs = [];
    for (const [dx, dz] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) legs.push(at(B(0.14, 2.2, 0.14, 1), lx + dx, y0 + 1.05, lz + dz));
    legs.push(at(B(2.6, 0.1, 2.6, 1), lx, y0 + 2.1, lz)); merged(legs, woodPaint(0xf2efe8));
    const cab = merged([at(B(2.4, 1.5, 2.4, 1.2), lx, y0 + 2.85, lz)], woodPaint(0xd8432f), true, true);
    merged([at(B(2.9, 0.12, 2.9, 1.2), lx, y0 + 3.7, lz)], woodPaint(0xf4f1ea), true, true);
    merged([at(new THREE.PlaneGeometry(1.8, 0.7), lx, y0 + 3.0, lz + 1.21)], glass, false); round(lx, lz, 1.2); }
  // boardwalk deck along the beach
  { const parts = [at(B(DECK.x1 - DECK.x0, 0.1, DECK.z1 - DECK.z0, 2.2), (DECK.x0 + DECK.x1) / 2, DECK.top - 0.05, (DECK.z0 + DECK.z1) / 2)];
    for (let x = DECK.x0 + 1; x < DECK.x1; x += 3) for (const z of [DECK.z0 + 0.15, DECK.z1 - 0.15]) parts.push(at(B(0.14, 0.5, 0.14, 1), x, DECK.top - 0.3, z));
    const deck = merged(parts, wood, true); deck.material = wood; }

  // ---------------- palms (procedural, instanced, swaying) ----------------
  const windU = { uTime: { value: 0 } };
  const swayPatch = (mat, amt) => { mat.onBeforeCompile = sh => { sh.uniforms.uTime = windU.uTime; sh.vertexShader = 'uniform float uTime; attribute float aSway;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
      #else
        vec3 ip = vec3(0.0);
      #endif
      float ph = ip.x * 0.37 + ip.z * 0.23;
      float sw = aSway * ${amt.toFixed(3)};
      transformed.x += (sin(uTime * 1.3 + ph) * 0.6 + sin(uTime * 2.9 + ph * 1.7) * 0.25) * sw;
      transformed.z += (cos(uTime * 1.1 + ph) * 0.45) * sw;
      transformed.y += sin(uTime * 2.3 + ph + position.x * 2.0) * sw * 0.3;`); }; mat.customProgramCacheKey = () => 'sway' + amt; };
  const palmVariant = (seed, h, lean) => {
    const r = rng(seed); const pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(new THREE.Vector3(lean * h * Math.pow(t, 1.7), h * t, lean * 0.15 * h * Math.sin(t * 3))); }
    const curve = new THREE.CatmullRomCurve3(pts); const segs = 26, rad = 9;
    const tg = new THREE.TubeGeometry(curve, segs, 1, rad, false); const p = tg.attributes.position, uv = tg.attributes.uv;
    for (let i = 0; i <= segs; i++) { const t = i / segs, c = curve.getPointAt(t); const rr = (0.21 * (1 - t) + 0.13 * t) * (1 + 0.05 * Math.sin(t * h * 9)) * (1 + 0.55 * Math.exp(-t * 18));
      for (let j = 0; j <= rad; j++) { const k = i * (rad + 1) + j; const v = new THREE.Vector3(p.getX(k), p.getY(k), p.getZ(k)).sub(c).multiplyScalar(rr).add(c); p.setXYZ(k, v.x, v.y, v.z); uv.setXY(k, uv.getX(k) * h / 0.9, uv.getY(k) * 1.5); } }
    tg.computeVertexNormals();
    const top = curve.getPointAt(1); tg.setAttribute('aSway', new THREE.Float32BufferAttribute(Array.from({ length: p.count }, (_, k) => Math.pow(Math.max(0, p.getY(k)) / h, 2) * 0.25), 1));
    // crown: fronds made of leaflet strips, vertex coloured
    const pos = [], col = [], sway = []; const up = new THREE.Vector3(0, 1, 0);
    const nF = 12;
    for (let f = 0; f < nF; f++) {
      const yaw = f / nF * Math.PI * 2 + r() * 0.4, pitch = 0.15 + r() * 0.55, L = (2.5 + r() * 0.9) * (h / 5.5) ** 0.3, droop = 0.9 + r() * 0.6, dry = f < 2 && r() < 0.7;
      const dH = new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw));
      const q = uu => top.clone().addScaledVector(dH, L * uu * Math.cos(pitch)).addScaledVector(up, L * uu * Math.sin(pitch) - droop * L * uu * uu * 0.75);
      const base = dry ? [0.32, 0.25, 0.1] : [0.07 + r() * 0.03, 0.2 + r() * 0.06, 0.035], tipC = dry ? [0.42, 0.33, 0.14] : [0.2, 0.33, 0.07];
      const N = 24;
      for (let k = 0; k < N; k++) {
        const uu = (k + 1.2) / (N + 1); const c = q(uu), c2 = q(Math.min(1, uu + 0.01)); const tq = c2.sub(c).normalize(); const sv = new THREE.Vector3().crossVectors(tq, up).normalize();
        const ll = 0.85 * Math.pow(Math.sin(Math.PI * Math.min(1, uu * 1.08)), 0.7) * (L / 3);
        for (const s of [-1, 1]) {
          const d = sv.clone().multiplyScalar(s * 0.85).addScaledVector(tq, 0.5).addScaledVector(up, -0.45 - uu * 0.3).normalize();
          const side = new THREE.Vector3().crossVectors(d, up).normalize().multiplyScalar(0.035);
          const mid = c.clone().addScaledVector(d, ll * 0.5).addScaledVector(up, -0.05 * ll), tip = c.clone().addScaledVector(d, ll).addScaledVector(up, -0.18 * ll);
          const v = [c.clone().add(side), c.clone().sub(side), mid.clone().add(side.clone().multiplyScalar(0.8)), mid.clone().sub(side.clone().multiplyScalar(0.8)), tip];
          const tris = [[0, 1, 2], [1, 3, 2], [2, 3, 4]];
          for (const t of tris) for (const i of t) { pos.push(v[i].x, v[i].y, v[i].z); const m = i < 2 ? 0 : i < 4 ? 0.5 : 1; col.push(base[0] + (tipC[0] - base[0]) * m, base[1] + (tipC[1] - base[1]) * m, base[2] + (tipC[2] - base[2]) * m); sway.push((uu * 0.7 + m * 0.3) * 1.0); }
        }
      }
    }
    // coconuts
    const coco = new THREE.SphereGeometry(0.1, 8, 6).toNonIndexed(); for (let i = 0; i < 5; i++) { const a = i / 5 * 6.28; const cp = coco.attributes.position;
      for (let k = 0; k < cp.count; k++) { pos.push(top.x + Math.cos(a) * 0.18 + cp.getX(k), top.y - 0.18 + cp.getY(k), top.z + Math.sin(a) * 0.18 + cp.getZ(k)); col.push(0.2, 0.16, 0.06); sway.push(0.05); } }
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); cg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); cg.setAttribute('aSway', new THREE.Float32BufferAttribute(sway, 1));
    cg.computeVertexNormals(); { const n = cg.attributes.normal; for (let i = 0; i < n.count; i++) { const v = new THREE.Vector3(n.getX(i), n.getY(i), n.getZ(i)); if (v.y < 0) v.negate(); v.lerp(up, 0.45).normalize(); n.setXYZ(i, v.x, v.y, v.z); } }
    return { trunk: tg, crown: cg };
  };
  const trunkMat = bark.clone(); swayPatch(trunkMat, 0.8);
  const crownMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.62, metalness: 0 }); swayPatch(crownMat, 0.22);
  const variants = [palmVariant(7, 5.8, 0.16), palmVariant(19, 7.2, 0.26), palmVariant(33, 4.8, 0.08)];
  const palmSpots = [];
  for (const [x, z] of [[-14, -2], [-4, 6], [30, 10], [40, -8], [-40, -5], [-45, 12], [8, -22], [47, -24], [-34, -26], [24, 24], [-18, 22], [4, 24]]) { palmSpots.push([x, z, 0.9 + R() * 0.4, true]); }
  for (const [x, z] of [[-27, 24], [33, 22], [-38, 26], [42, 18], [10, 26.5], [-50, 22], [52, 6], [-52, -20], [52, -40], [-12, -44], [16, -42], [-46, -46]]) palmSpots.push([x, z, 0.85 + R() * 0.5, true]);
  for (let i = 0; i < 70; i++) { const side = i % 3; let x, z; if (side === 0) { x = -66 - R() * 60; z = -50 + R() * 110; } else if (side === 1) { x = 66 + R() * 60; z = -50 + R() * 110; } else { x = -60 + R() * 120; z = -66 - R() * 40; } if (terrainY(x, z) < 0.3) continue; palmSpots.push([x, z, 0.8 + R() * 0.6, false]); }
  const byVar = [[], [], []]; palmSpots.forEach((s, i) => byVar[i % 3].push(s));
  W.palms = [];
  byVar.forEach((list, vi) => {
    const v = variants[vi]; const tr = new THREE.InstancedMesh(v.trunk, trunkMat, list.length), cr = new THREE.InstancedMesh(v.crown, crownMat, list.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    list.forEach(([x, z, s, col], i) => { e.set(0, R() * Math.PI * 2, 0); q.setFromEuler(e); m.compose(new THREE.Vector3(x, terrainY(x, z) - 0.05, z), q, new THREE.Vector3(s, s, s)); tr.setMatrixAt(i, m); cr.setMatrixAt(i, m); if (col) round(x, z, 0.35); });
    tr.castShadow = true; tr.receiveShadow = true; cr.castShadow = Q.palmsShadow; cr.receiveShadow = true; tr.computeBoundingSphere(); cr.computeBoundingSphere();
    scene.add(tr, cr); W.occluders.push(tr); W.palms.push(cr);
  });

  // ---------------- grass (instanced clumps with wind) ----------------
  { const blade = []; const bc = [], bs = []; const r = rng(5);
    for (let b = 0; b < 9; b++) { const a = r() * Math.PI, ox = (r() - 0.5) * 0.4, oz = (r() - 0.5) * 0.4, hh = 0.1 + r() * 0.14, lean = (r() - 0.5) * 0.18, w = 0.012 + r() * 0.01;
      const ca = Math.cos(a), sa = Math.sin(a); const P = (t, s) => [ox + ca * s * w * (1 - t) + lean * t * t * sa, hh * t, oz + sa * s * w * (1 - t) - lean * t * t * ca];
      const segs = 2; for (let k = 0; k < segs; k++) { const t0 = k / segs, t1 = (k + 1) / segs; const q = [P(t0, -1), P(t0, 1), P(t1, -1), P(t1, 1)];
        for (const i of [0, 1, 2, 1, 3, 2]) { blade.push(...q[i]); const t = i < 2 ? t0 : t1; bc.push(0.55 + 0.45 * t, 0.55 + 0.45 * t, 0.55 + 0.45 * t); bs.push(t * t); } } }
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(blade, 3)); gg.setAttribute('color', new THREE.Float32BufferAttribute(bc, 3)); gg.setAttribute('aSway', new THREE.Float32BufferAttribute(bs, 1));
    gg.setAttribute('normal', new THREE.Float32BufferAttribute(blade.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    const gm = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85, color: 0xffffff }); swayPatch(gm, 0.12);
    const MAX = 40000; const im = new THREE.InstancedMesh(gg, gm, MAX); const m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color(); let n = 0; const rr = rng(77);
    for (let tries = 0; tries < MAX * 4 && n < MAX; tries++) {
      const x = -56 + rr() * 112, z = -56 + rr() * 76; if (pathMask(x, z) > 0.05) continue; if (z > 15 + fbm(x * 0.15, z * 0.15, 2) * 3) continue;
      let inside = false; for (const cl of W.colliders) if (cl.t === 'box' && x > cl.minX - 0.3 && x < cl.maxX + 0.3 && z > cl.minZ - 0.3 && z < cl.maxZ + 0.3) { inside = true; break; } if (inside) continue;
      if (fbm(x * 0.25, z * 0.25, 2) < 0.3 + rr() * 0.15) continue;   // patchy
      const s = 0.8 + rr() * 0.7; q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rr() * 6.28); m.compose(new THREE.Vector3(x, terrainY(x, z), z), q, new THREE.Vector3(s, s * (0.8 + rr() * 0.5), s)); im.setMatrixAt(n, m);
      c.setRGB(0.26 + rr() * 0.1, 0.33 + rr() * 0.08, 0.1 + rr() * 0.04); im.setColorAt(n, c); n++;
    }
    im.count = Math.round(n * Q.grass); im.userData.max = n; im.receiveShadow = true; im.castShadow = false; im.frustumCulled = false; scene.add(im); W.grass = im; }

  // ---------------- props: Poly Haven CC0 models (async; colliders are registered now so gameplay is deterministic) ----------------
  const gl = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); const modelCache = new Map();
  const model = name => { if (!modelCache.has(name)) modelCache.set(name, gl.loadAsync('/env/models/' + name + '.glb').then(g => { g.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (o.material) { o.material.envMapIntensity = 1; if (o.material.map) o.material.map.anisotropy = Math.min(maxAniso, Q.aniso); } } }); return g.scene; })); return modelCache.get(name); };
  const place = (name, x, z, { ry = 0, s = 1, y, fitR, occ = false, dy = 0, cb } = {}) => { const p = model(name).then(src => { const o = src.clone(true);
      if (fitR) { const b = new THREE.Box3().setFromObject(o); const sz = b.getSize(new THREE.Vector3()); s = (2 * fitR) / Math.max(sz.x, sz.z); }
      o.scale.setScalar(s); o.rotation.y = ry; o.position.set(x, (y ?? groundY(x, z)) + dy, z); scene.add(o); if (occ) o.traverse(m => { if (m.isMesh) W.occluders.push(m); }); cb?.(o); return o; }).catch(e => console.warn('prop failed', name, e));
    W.loading.push(p); return p; };
  for (const [x, z] of [[-12, 0], [12, 4], [0, -10], [26, -6], [-26, 4]]) { place('street_lamp_01', x, z, { ry: R() * 6 }); round(x, z, 0.15); }
  for (const [x, z, ry] of [[-6, 12, 0], [8, 10, Math.PI], [-18, 8, 1.2]]) { place('painted_wooden_bench', x, z, { ry, s: 1.25 }); round(x, z, 0.8); }
  for (const [x, z] of [[-34, 20], [-33, 19.2], [28, -2]]) { place('wooden_crate_01', x, z, { ry: R() * 3, s: 1.6 }); round(x, z, 0.55); }
  place('barrel_03', -27.6, 17.6, { ry: 1 }); round(-27.6, 17.6, 0.35); place('barrel_03', -26.9, 18.1, { ry: 2 }); round(-26.9, 18.1, 0.35);
  place('wooden_picnic_table', 10, 12.5, { ry: 0.3 }); solid(10, 12.5, 1.6, 2.0);
  place('outdoor_table_chair_set_01', -26, 11.2, { ry: 0.6 }); round(-26, 11.2, 0.7);
  place('lifebuoy', -8, 28.25, { y: groundY(-8, 27) + 2.7, ry: 0, s: 1.0 });
  for (const [x, z, s] of [[-24, -7.8, 1.1], [-19.6, -7.9, 0.9], [23.5, -11.4, 1], [31.5, 5.6, 1.1], [3.5, -28, 1], [-7, -28, 1.1], [-27, 17.2, 0.8]]) place('fern_02', x, z, { s, ry: R() * 6 });
  W.buoys = []; for (const [x, z] of [[-14, 60], [12, 72], [36, 58]]) place('ocean_buoy', x, z, { y: WATER_Y - 0.6, s: 1, cb: o => W.buoys.push(o) });
  // boulders (same spots/colliders as the old dodecahedrons) + rocky headlands
  const rocks = ['namaqualand_boulder_02', 'namaqualand_boulder_04', 'namaqualand_boulder_05'];
  for (let i = 0; i < 9; i++) { const x = -50 + R() * 100, z = -50 + R() * 70; if (Math.hypot(x, z) < 14) continue; const r = 0.5 + R() * 0.7; place(rocks[i % 3], x, z, { fitR: r * 1.05, ry: R() * 6, dy: -0.15, occ: true }); round(x, z, r * 0.8); }
  for (let i = 0; i < 26; i++) { const side = i % 2 ? 1 : -1; const z = 28 + R() * 70; let x = side * (60 + R() * 10); for (let k = 0; k < 40 && terrainY(x, z) < WATER_Y + 0.2; k++) x += side * 1.5;
    place(rocks[i % 3], x, z, { fitR: 2 + R() * 4, ry: R() * 6, dy: -0.8 }); }
  for (const [x, z, r] of [[-41, 31, 1.4], [43, 33, 1.8], [-44.5, 34.5, 1.0]]) { place(rocks[1], x, z, { fitR: r, ry: R() * 6, dy: -0.25, occ: true }); round(x, z, r * 0.8); }

  // umbrellas (scalloped striped canopy), towels, surfboards
  { const canopy = (c1, c2) => { const pos = [], col = []; const n = 16, R0 = 1.25, H0 = 0.42; const A = new THREE.Color(c1), Bc = new THREE.Color(c2);
      for (let i = 0; i < n; i++) { const a0 = i / n * 6.283, a1 = (i + 1) / n * 6.283, am = (a0 + a1) / 2; const cc = i % 2 ? A : Bc;
        const p0 = [Math.cos(a0) * R0, 0, Math.sin(a0) * R0], p1 = [Math.cos(a1) * R0, 0, Math.sin(a1) * R0], pm = [Math.cos(am) * R0 * 0.93, 0.05, Math.sin(am) * R0 * 0.93];
        for (const v of [[0, H0, 0], p1, pm, [0, H0, 0], pm, p0]) { pos.push(...v); col.push(cc.r, cc.g, cc.b); } }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals(); return geo; };
    const fabric = new THREE.MeshPhysicalMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85, sheen: 0.6, sheenColor: new THREE.Color(1, 1, 1), sheenRoughness: 0.6 });
    const poleMat = new THREE.MeshStandardMaterial({ color: 0xd8cdb8, roughness: 0.5 });
    [[0, 28, 0xf2574f, 0xf8f1e4], [4, 30, 0xf6c445, 0xf8f1e4], [-14, 30, 0x2a9cc6, 0xf8f1e4], [26, 28, 0xf2574f, 0x2a9cc6], [-24, 27, 0xf8f1e4, 0x1f5f8a]].forEach(([x, z, c1, c2]) => {
      const y0 = groundY(x, z); const c = new THREE.Mesh(canopy(c1, c2), fabric); c.position.set(x, y0 + 2.05, z); c.rotation.z = 0.08; c.castShadow = true; c.receiveShadow = true; scene.add(c);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 2.5, 8), poleMat); pole.position.set(x, y0 + 1.2, z); pole.castShadow = true; scene.add(pole); round(x, z, 0.12);
      // towel under it
      const tc = document.createElement('canvas'); tc.width = 64; tc.height = 128; const t2 = tc.getContext('2d'); const cols = ['#f2574f', '#f8f1e4', '#2a9cc6', '#f6c445']; for (let i = 0; i < 8; i++) { t2.fillStyle = cols[(i + Math.floor(x)) & 3]; t2.fillRect(0, i * 16, 64, 16); }
      const tt = new THREE.CanvasTexture(tc); tt.colorSpace = THREE.SRGBColorSpace; const towel = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.8).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tt, roughness: 0.95 }));
      towel.position.set(x + 0.9, groundY(x + 0.9, z + 0.3) + 0.03, z + 0.3); towel.rotation.y = 0.3 + R() * 0.4; towel.receiveShadow = true; scene.add(towel);
    });
    [[-11, 29, 0x18a0c8, 0.2], [-10.2, 29.4, 0xff7a3d, -0.1], [-9.4, 29, 0xf5e04a, 0.1], [18, 31, 0xe83e8c, 0.3]].forEach(([x, z, cl, ry]) => {
      const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 1.9, 6, 16), new THREE.MeshPhysicalMaterial({ color: cl, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.06 }));
      b.scale.set(1, 1, 0.14); b.position.set(x, groundY(x, z) + 1.05, z); b.rotation.order = 'YXZ'; b.rotation.set(-0.18, ry, 0); b.castShadow = true; scene.add(b); });
  }
  // volleyball net
  { const nx = 20, nz = 22; const pm = new THREE.MeshStandardMaterial({ color: 0xeeeeee, roughness: 0.4, metalness: 0.3 });
    for (const dx of [-2.4, 2.4]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.5, 8), pm); p.position.set(nx + dx, groundY(nx + dx, nz) + 1.2, nz); p.castShadow = true; scene.add(p); round(nx + dx, nz, 0.1); }
    const nc = document.createElement('canvas'); nc.width = 128; nc.height = 32; const c = nc.getContext('2d'); c.strokeStyle = '#fff'; c.lineWidth = 1.2; for (let i = 0; i <= 128; i += 6) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 32); c.stroke(); } for (let j = 0; j <= 32; j += 6) { c.beginPath(); c.moveTo(0, j); c.lineTo(128, j); c.stroke(); } c.fillStyle = '#fff'; c.fillRect(0, 0, 128, 3);
    const ntex = new THREE.CanvasTexture(nc); const net = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 0.9), new THREE.MeshStandardMaterial({ map: ntex, alphaMap: ntex, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.9 }));
    net.position.set(nx, groundY(nx, nz) + 2, nz); net.castShadow = true; scene.add(net); }

  // ---------------- shells (collectable gifts) ----------------
  { const sg = new THREE.SphereGeometry(0.13, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2); const p = sg.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const a = Math.atan2(z, x); const rib = 1 + 0.08 * Math.abs(Math.sin(a * 9)); p.setXYZ(i, x * rib, y * 0.45 * rib, z * rib * (0.85 + 0.15 * Math.sin(a))); }
    sg.computeVertexNormals();
    const shellMat = new THREE.MeshPhysicalMaterial({ color: 0xffc9d6, roughness: 0.35, sheen: 1, sheenColor: new THREE.Color(1, 0.8, 0.9), iridescence: 0.6, emissive: 0xff7aa0, emissiveIntensity: 0.22, clearcoat: 0.6 });
    const SH = [[-6, 31.5], [3, 33], [11, 31], [-20, 32], [18, 33.5], [-30, 30.5], [28, 32], [-1, 36]];
    SH.forEach(([x, z], i) => { const m = new THREE.Mesh(sg, shellMat); m.position.set(x, groundY(x, z) + 0.2, z); m.rotation.x = -0.5; m.castShadow = true; m.userData.idx = i; scene.add(m); W.shells.push(m); }); }

  // ---------------- per-frame + quality ----------------
  W.update = (dt, t) => {
    ocean.update(t); windU.uTime.value = t; if (u.time) u.time.value = t;
    for (const [i, b] of W.buoys.entries()) { b.position.y = WATER_Y - 0.55 + Math.sin(t * 1.1 + i) * 0.18; b.rotation.z = Math.sin(t * 0.9 + i * 2) * 0.08; b.rotation.x = Math.cos(t * 0.7 + i) * 0.06; }
  };
  W.setQuality = (pr) => {
    W.applyShadow(pr.shadow); W.grass.count = Math.round(W.grass.userData.max * pr.grass); W.grass.visible = pr.grass > 0;
    ocean.setDetail(pr.water); for (const c of W.palms) c.castShadow = pr.palmsShadow;
    for (const t of allTex) { const a = Math.min(maxAniso, pr.aniso); if (t.anisotropy !== a) { t.anisotropy = a; t.needsUpdate = true; } }
    W.wantHdri = pr.hdri; if (pr.hdri) W.loadHdri(); else { scene.environment = W.skyEnv; scene.environmentIntensity = 0.28; }
  };
  W.blobTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const gr = x.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, 'rgba(0,0,0,0.75)'); gr.addColorStop(0.5, 'rgba(0,0,0,0.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  W.makeBlob = () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: W.blobTex, transparent: true, depthWrite: false, opacity: 0.8, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); m.renderOrder = 1; scene.add(m); return m; };

  // ---- collision: push a circle (x,z,r) out of colliders and keep in bounds ----
  W.collide = (x, z, r) => {
    for (let pass = 0; pass < 2; pass++) for (const c of W.colliders) {
      if (c.t === 'circle') { const dx = x - c.x, dz = z - c.z, rr = r + c.r, d2 = dx * dx + dz * dz; if (d2 < rr * rr) { const d = Math.sqrt(d2) || 1e-4; x = c.x + dx / d * rr; z = c.z + dz / d * rr; } }
      else { const cx = Math.max(c.minX, Math.min(x, c.maxX)), cz = Math.max(c.minZ, Math.min(z, c.maxZ)); let dx = x - cx, dz = z - cz, d2 = dx * dx + dz * dz;
        if (d2 < r * r) { if (d2 < 1e-8) { const l = x - c.minX, rr = c.maxX - x, t = z - c.minZ, b = c.maxZ - z, m = Math.min(l, rr, t, b); if (m === l) x = c.minX - r; else if (m === rr) x = c.maxX + r; else if (m === t) z = c.minZ - r; else z = c.maxZ + r; } else { const d = Math.sqrt(d2); x = cx + dx / d * r; z = cz + dz / d * r; } } }
    }
    x = Math.max(BOUNDS.minX, Math.min(BOUNDS.maxX, x)); z = Math.max(BOUNDS.minZ, Math.min(BOUNDS.maxZ, z)); return [x, z];
  };
  W.blocked = (x, z, r) => { const [cx, cz] = W.collide(x, z, r); return Math.abs(cx - x) > 1e-3 || Math.abs(cz - z) > 1e-3; };
  W.groundY = groundY; W.WATER_Y = WATER_Y;
  return W;
}
