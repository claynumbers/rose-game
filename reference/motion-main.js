import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SpringSystem, DEFAULTS } from './spring.js';
import { FaceController, PRESETS, PRESET_LABELS, MORPHS } from './face.js';
import { buildMaterials } from './materials.js';
import { buildEnvironment, buildLounge, buildLights } from './scene.js';
import { Dances, addDancePicker } from './dances.js';

const Q = new URLSearchParams(location.search);
const CAPTURE = Q.has('capture');
const SIM_DT = 1 / 120;
const W = () => innerWidth, H = () => innerHeight;

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: CAPTURE, powerPreference: 'high-performance' });
renderer.setPixelRatio(CAPTURE ? 1 : Math.min(devicePixelRatio, 1.5));
renderer.setSize(W(), H());
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = +(Q.get('exposure') || 1.05);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
document.getElementById('app').appendChild(renderer.domElement);

const scene = new THREE.Scene(); scene.background = new THREE.Color(0x020205);
const camera = new THREE.PerspectiveCamera(30, W() / H(), 0.03, 120);
camera.position.set(0.6, 1.25, 4.2);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 1.05, 0); controls.enableDamping = true; controls.minDistance = 0.35; controls.maxDistance = 8; controls.maxPolarAngle = Math.PI * 0.53;

const envs = buildEnvironment(renderer);
scene.environment = envs.midnight; scene.environmentIntensity = 0.75;
const lounge = buildLounge(scene);
const lights = buildLights(scene);

// post: MSAA render target (needed for alpha-to-coverage lashes) + bloom on the city / lamps
const rt = new THREE.WebGLRenderTarget(W(), H(), { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, camera));
// firefly guard: kill NaN/Inf and clamp extreme HDR speculars before bloom (SwiftShader + sheen/anisotropy can emit Inf)
composer.addPass(new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ vec4 c=texture2D(tDiffuse,vUv); if(any(isnan(c.rgb))||any(isinf(c.rgb))) c.rgb=vec3(0.0); gl_FragColor=vec4(min(max(c.rgb,0.0),vec3(6.0)),c.a); }' }));
const bloom = new UnrealBloomPass(new THREE.Vector2(W() / 2, H() / 2), 0.45, 0.4, 1.0); composer.addPass(bloom);
composer.addPass(new OutputPass());
if (Q.has('nobloom')) bloom.enabled = false;

const state = { playing: !CAPTURE, jiggle: +(Q.get('jiggle') ?? 1), preset: Q.get('preset') || 'dance', light: Q.get('light') || 'midnight', clipStart: 0 };
let dances, mixer, action, clip, springs, face, rig = new THREE.Group(), model, simTime = -1, liveTime = +(Q.get('t') || 0);
scene.add(rig);

function setLighting(mode) {
  state.light = mode; const mid = mode === 'midnight';
  scene.environment = mid ? envs.midnight : envs.studio; scene.environmentIntensity = mid ? 0.75 : 0.9;
  lights.key.color.set(mid ? 0xffc89a : 0xffffff); lights.key.intensity = mid ? 32 : 30;
  lights.rim.color.set(mid ? 0xff9440 : 0xffffff); lights.rim.intensity = mid ? 50 : 25;
  lights.rim2.intensity = mid ? 22 : 15; lights.rim2.color.set(mid ? 0xffc080 : 0xffffff);
  lights.moon.intensity = mid ? 0.2 : 0; lights.hemi.intensity = mid ? 0.12 : 0.6; lights.hemi.color.set(mid ? 0x1a2340 : 0xffffff);
  lights.fill.intensity = mid ? 7 : 18; lights.fill.color.set(mid ? 0xffb488 : 0xffffff);
  for (const l of lounge.lamps) l.intensity = mid ? 4 : 1;
  bloom.strength = mid ? 0.45 : 0.12; scene.background.set(mid ? 0x020205 : 0x1c1c20);
  renderer.toneMappingExposure = +(Q.get('exposure') || (mid ? 0.95 : 0.9));
}

async function load() {
  const ktx2 = new KTX2Loader().setTranscoderPath('./vendor/three/jsm/libs/basis/').detectSupport(renderer);
  const loader = new GLTFLoader().setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);
  const url = Q.get('model') || './model.glb';
  const gltf = await loader.loadAsync(url);
  model = gltf.scene; rig.add(model);
  model.rotation.y = -Math.PI / 2;                     // Blender +X forward -> three +Z (toward default camera)
  if (Q.get('model')) model.scale.setScalar(+(Q.get('scale') || 1));
  if (Q.get('rot') !== null) model.rotation.y = +Q.get('rot') * Math.PI / 180;   // for comparing the original
  let atlas = null; const extras = {};
  model.traverse(o => {
    if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
    const n = o.material.name; if (n === 'MAT_Skin' || n === 'MAT_Face') atlas = atlas || o.material.map;
    if (n === 'MAT_Eye') extras.eye = o.material.map; if (n === 'MAT_Lash') extras.lash = o.material.map; if (n === 'MAT_Brow') extras.brow = o.material.map;
  });
  const isOriginal = !!Q.get('model');
  if (!isOriginal) {
    const pores = await new THREE.TextureLoader().loadAsync('./pores_n.png');
    const M = buildMaterials(atlas, extras, pores);
    model.traverse(o => { if (o.isMesh && M[o.material.name]) { const old = o.material; o.material = M[old.name]; if (['MAT_Tear', 'MAT_Lash', 'MAT_Brow', 'MAT_Mouth', 'MAT_Socket', 'MAT_Teeth'].includes(old.name)) o.castShadow = false; old.dispose(); } });
  }
  if (Q.get('hide')) { const hs = Q.get('hide').split(','); model.traverse(o => { if (o.isMesh && hs.includes(o.material.name)) o.visible = false; }); }
  if (gltf.animations.length) {
    clip = gltf.animations[0];
    // live springs own the jiggle + hair bones and eye bones: drop their baked tracks
    window.__baked = clip.tracks.filter(t => /^J_.*quaternion/.test(t.name));
    clip.tracks = clip.tracks.filter(t => !/^(J_|H_|EyeBall)/.test(t.name));
    mixer = new THREE.AnimationMixer(model); action = mixer.clipAction(clip); action.play();
    // dance picker: Mixamo dances from dances.glb + the original, crossfaded through this mixer (js/dances.js)
    dances = new Dances(model, mixer, clip, { loopFade: !CAPTURE }); action.stop();
    try { await dances.load(Q.get('dances') || './dances.glb'); } catch (e) { console.error('dances.glb failed to load', e); }
    const want = Q.get('dance') || (CAPTURE ? 'original' : 'blended');
    dances.select(dances.has(want) ? want : 'original', 0); window.__dances = dances;
  }
  model.updateMatrixWorld(true);
  springs = new SpringSystem(model, DEFAULTS); springs.strength = state.jiggle;
  face = new FaceController(model); if (state.preset !== 'dance') face.mode = state.preset;
  if (Q.has('noblink')) face.autoBlink = false; if (Q.has('nomicro')) face.micro = false;
  window.__springs = springs; window.__face = face;
  window.__info = { springs: springs.springs.map(s => [s.bone.name, s.len.toFixed(3)]), morphs: face.available.length, clip: clip && clip.duration };
  setLighting(state.light);
  buildUI();
}

// ---- dragging the model (spring-back) gives the jiggle something to react to ----
const proxy = new THREE.Mesh(new THREE.CapsuleGeometry(0.33, 1.1, 4, 8), new THREE.MeshBasicMaterial({ visible: false })); proxy.position.y = 0.9; rig.add(proxy);
const drag = { on: false, target: new THREE.Vector3(), vel: new THREE.Vector3(), plane: new THREE.Plane(), grab: new THREE.Vector3(), start: new THREE.Vector3() };
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function pointer(e) { const r = renderer.domElement.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(ndc, camera); }
renderer.domElement.addEventListener('pointerdown', e => {
  if (CAPTURE) return; pointer(e); const hit = ray.intersectObject(proxy)[0]; if (!hit) return;
  drag.on = true; controls.enabled = false; drag.plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()).negate(), hit.point);
  drag.grab.copy(hit.point); drag.start.copy(drag.target); renderer.domElement.setPointerCapture(e.pointerId);
});
renderer.domElement.addEventListener('pointermove', e => {
  if (!drag.on) return; pointer(e); const p = new THREE.Vector3(); if (!ray.ray.intersectPlane(drag.plane, p)) return;
  drag.target.copy(drag.start).add(p.sub(drag.grab)); drag.target.x = THREE.MathUtils.clamp(drag.target.x, -0.8, 0.8); drag.target.z = THREE.MathUtils.clamp(drag.target.z, -0.8, 0.8); drag.target.y = THREE.MathUtils.clamp(drag.target.y, -0.05, 0.35);
});
addEventListener('pointerup', () => { if (drag.on) { drag.on = false; controls.enabled = true; drag.target.set(0, 0, 0); } });
function rigStep(dt) {   // critically-under-damped spring of the whole character toward the drag target
  const k = 160, c = 2 * 0.45 * Math.sqrt(k);
  const a = drag.target.clone().sub(rig.position).multiplyScalar(k).addScaledVector(drag.vel, -c);
  drag.vel.addScaledVector(a, dt); rig.position.addScaledVector(drag.vel, dt);
}
window.shake = () => { drag.vel.add(new THREE.Vector3(1.6, 0.9, 0.4)); };

// ---- simulation: fixed 120 Hz sub-steps, deterministic ----
function poseAt(t) { if (dances && dances.current) { dances.pose(t); return; } if (mixer) { mixer.setTime(clip ? t % clip.duration : t); } }
function simulateTo(t, rigMotion = true) {
  if (!springs) return;
  if (simTime < 0 || t < simTime - 1e-6 || t - simTime > 3) {   // (re)start with 1.5 s warm-up so the springs are settled
    simTime = Math.max(0, t - 1.5); poseAt(simTime); model.updateMatrixWorld(true); springs.reset();
  }
  while (simTime + SIM_DT <= t + 1e-9) {
    simTime += SIM_DT; poseAt(simTime); if (rigMotion) rigStep(SIM_DT);
    rig.updateMatrixWorld(true); springs.step(SIM_DT);
  }
}
function updateFace(t, liveDt) {
  if (!face) return; face.apply(face.weights(t, liveDt)); model.updateMatrixWorld(true); face.look(camera.position, t);
}

// ---- camera presets for capture ----
function headPos() { let h = null; model.traverse(o => { if (o.isBone && o.name === 'Head') h = o; }); const p = new THREE.Vector3(); h.getWorldPosition(p); return p; }
function fwd() { let h = null; model.traverse(o => { if (o.isBone && o.name === 'Hip') h = o; }); const q = new THREE.Quaternion(); (h || model).getWorldQuaternion(q); return new THREE.Vector3(0, 0, 1); }
function setCam(name, t) {
  const tgt = new THREE.Vector3(0, 1.0, 0);
  const sph = (az, el, d, target) => { camera.position.set(target.x + d * Math.sin(az) * Math.cos(el), target.y + d * Math.sin(el), target.z + d * Math.cos(az) * Math.cos(el)); camera.lookAt(target); controls.target.copy(target); };
  if (name === 'front') sph(0, 0.04, 4.6, tgt);
  else if (name === 'tq') sph(0.75, 0.1, 4.4, tgt);
  else if (name === 'back') sph(Math.PI, 0.08, 3.3, tgt);
  else if (name === 'close') { const h = headPos(); sph(0.45, 0.05, 1.55, new THREE.Vector3(h.x, h.y - 0.22, h.z)); }
  else if (name === 'face' && Q.get('facetgt')) {   // fixed face camera looking down -Z (used for the unrigged original)
    const [x, y, z] = Q.get('facetgt').split(',').map(Number); const tg = new THREE.Vector3(x, y, z);
    camera.position.set(x, y + 0.01, z + +(Q.get('facedist') || 0.62)); camera.lookAt(tg); controls.target.copy(tg); camera.fov = 22;
  }
  else if (name === 'face') {
    const bones = {}; model.traverse(o => { if (o.isBone) bones[o.name] = o; });
    const wp = b => b.getWorldPosition(new THREE.Vector3());
    const eyes = bones.EyeBallL ? wp(bones.EyeBallL).add(wp(bones.EyeBallR)).multiplyScalar(0.5) : headPos();
    const f = eyes.clone().sub(wp(bones.Head)); f.y = 0; f.normalize();
    const az = +(Q.get('faceaz') || 0); f.applyAxisAngle(new THREE.Vector3(0, 1, 0), az);
    const tgt = eyes.clone().add(new THREE.Vector3(0, -0.03, 0));
    camera.position.copy(tgt).addScaledVector(f, +(Q.get('facedist') || 0.62)).add(new THREE.Vector3(0, 0.01, 0)); camera.lookAt(tgt); controls.target.copy(tgt); camera.fov = 22;
  }
  else if (name === 'video') { const u = t / 6; sph(0.55 - 0.75 * u, 0.06 + 0.03 * Math.sin(u * Math.PI), 4.3 - 0.9 * u, new THREE.Vector3(0, 1.02, 0)); }
  camera.updateProjectionMatrix();
}

// ---- deterministic capture hook ----
window.render = async (t) => {
  const start = +(Q.get('start') || 0); const ct = start + t;
  const cam = Q.get('cam'); if (cam && cam !== 'video') setCam(cam, t);   // static cams need pose for head position: set after pose
  simulateTo(ct, false); if (cam) setCam(cam, t);
  updateFace(ct, null); hud(ct);
  composer.render();
};
window.__seek = window.render; window.__duration = +(Q.get('dur') || 6);

// ---- live loop ----
const clock = new THREE.Clock(); let fpsAcc = 0, fpsN = 0, fps = 0;
function loop() {
  requestAnimationFrame(loop); if (CAPTURE) return;
  const dt = Math.min(clock.getDelta(), 1 / 20);
  if (model && springs) {   // springs exist only after dances.glb has loaded (js/dances.js)
    if (state.playing) liveTime += dt;
    const target = liveTime;
    if (!state.playing) { // paused: keep simulating springs at a frozen pose so dragging still jiggles
      let acc = (simTime < 0 ? 0 : 0); const steps = Math.round(dt / SIM_DT);
      for (let i = 0; i < steps; i++) { poseAt(liveTime); rigStep(SIM_DT); rig.updateMatrixWorld(true); springs.step(SIM_DT); }
      simTime = liveTime;
    } else {
      // advance sim in fixed steps (rig drag spring included)
      if (simTime < 0) { simTime = target; poseAt(target); model.updateMatrixWorld(true); springs.reset(); }
      while (simTime + SIM_DT <= target) { simTime += SIM_DT; poseAt(simTime); rigStep(SIM_DT); rig.updateMatrixWorld(true); springs.step(SIM_DT); }
    }
    updateFace(liveTime, dt);
    hud(liveTime);
  }
  controls.update(); composer.render();
  fpsAcc += dt; fpsN++; if (fpsAcc > 0.5) { fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; }
}
function onResize() { camera.aspect = W() / H(); camera.updateProjectionMatrix(); renderer.setSize(W(), H()); composer.setSize(W(), H()); bloom.resolution.set(W() / 2, H() / 2); }
addEventListener('resize', onResize);

// ---- UI ----
function texMB() {
  let b = 0; const seen = new Set();
  scene.traverse(o => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const m of ms) for (const k of ['map', 'normalMap', 'emissiveMap']) { const t = m[k]; if (!t || seen.has(t)) continue; seen.add(t);
      const img = t.image || (t.mipmaps && t.mipmaps[0]); if (!img) continue; const w = img.width || 0, h = img.height || 0;
      b += w * h * (t.isCompressedTexture ? 1 : 4) * 1.33; } });
  return b / 1048576;
}
function hud(t) {
  const el = document.getElementById('hud'); if (!el) return;
  const j = springs ? springs.jiggle.map(s => s.maxSwing.toFixed(0)).join('/') : '';
  el.textContent = `${CAPTURE ? '' : fps.toFixed(0) + ' fps · '}t ${t.toFixed(2)}s · tex ≈${texMB().toFixed(0)} MB · ${renderer.info.render.triangles.toLocaleString()} tris`;
}
function buildUI() {
  const ui = document.getElementById('ui'); if (Q.get('ui') === '0') { ui.style.display = 'none'; document.getElementById('hud').style.display = 'none'; return; }
  if (dances) addDancePicker(ui, dances, () => liveTime, dances.current);
  const sel = document.getElementById('preset');
  sel.innerHTML = `<option value="dance">Auto (synced to dance)</option>` + Object.keys(PRESETS).map(k => `<option value="${k}">${PRESET_LABELS[k]}</option>`).join('');
  sel.value = state.preset; sel.onchange = () => { face.mode = sel.value; };
  const play = document.getElementById('play'); play.textContent = state.playing ? 'Pause' : 'Play';
  play.onclick = () => { state.playing = !state.playing; play.textContent = state.playing ? 'Pause' : 'Play'; };
  const jig = document.getElementById('jiggle'), jv = document.getElementById('jv'); jig.value = state.jiggle; jv.textContent = (+state.jiggle).toFixed(2);
  jig.oninput = () => { state.jiggle = +jig.value; springs.strength = state.jiggle; jv.textContent = state.jiggle.toFixed(2); };
  const stiff = document.getElementById('stiff'), damp = document.getElementById('damp');
  stiff.oninput = () => { springs.setParam('breast', 'freq', DEFAULTS.breast.freq * +stiff.value); springs.setParam('glute', 'freq', DEFAULTS.glute.freq * +stiff.value); document.getElementById('sv').textContent = (+stiff.value).toFixed(2) + '×'; };
  damp.oninput = () => { springs.setParam('breast', 'zeta', DEFAULTS.breast.zeta * +damp.value); springs.setParam('glute', 'zeta', DEFAULTS.glute.zeta * +damp.value); document.getElementById('dv').textContent = (+damp.value).toFixed(2) + '×'; };
  const light = document.getElementById('light'); light.value = state.light; light.onchange = () => setLighting(light.value);
  document.getElementById('shake').onclick = () => window.shake();
  const box = document.getElementById('morphs');
  for (const m of ['jawOpen', 'mouthSmileL', 'mouthSmileR', 'mouthPucker', 'mouthRollLower', 'eyeBlinkL', 'eyeBlinkR', 'eyeWideL', 'browInnerUp', 'browDownL', 'cheekSquintL']) {
    if (!face.available.includes(m)) continue;
    const row = document.createElement('label'); row.className = 'row'; row.innerHTML = `<span>${m}</span><input type="range" min="0" max="1" step="0.01" value="0">`;
    row.querySelector('input').oninput = e => { face.manual[m] = +e.target.value; }; box.appendChild(row);
  }
  for (const [id, key] of [['blink', 'autoBlink'], ['micro', 'micro'], ['look', 'lookAt']]) { const c = document.getElementById(id); c.checked = face[key]; c.onchange = () => face[key] = c.checked; }
  if (CAPTURE) { ui.classList.add('capture'); if (Q.get('uiscale')) ui.style.transform = 'scale(' + Q.get('uiscale') + ')'; }
}
window.__ready = load().then(async () => {
  if (CAPTURE) await window.render(0);
}).catch(e => { console.error(e); document.getElementById('hud').textContent = 'Load error: ' + e.message; });
loop();
