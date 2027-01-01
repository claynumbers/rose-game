import * as Love from './relationships.js';
import {loadInstalledPairs} from './local-pairs.js';
import {poseDuet,releaseDuet,supportsDuet} from './duet.js';
import * as Talk from './talk.js';
import * as THREE from 'three';
import {buildTokyo,hotels} from './tokyo.js';
import { buildWorld, groundY as islandGround } from './world.js';
import { Loaders, loadCharacter, setClothLevel } from './character.js';
import * as Soc from './social.js';
import { QualityManager, detectDevice } from './quality.js';
import { createPipeline } from './render.js';
import { createTouch } from './touch.js';
import { passportView, recordPassport } from './passport.js';

const Q = new URLSearchParams(location.search);
const tokyo=Q.get('map')==='tokyo';
const groundY=tokyo?()=>0:islandGround;
const DEBUG = Q.has('debug'), LUCK = Q.has('luck');
const H = 1 / 120, $ = id => document.getElementById(id);
const rng = Q.has('seed') ? Soc.mulberry32(+Q.get('seed')) : Math.random;
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
const AGE_KEY = 'rosegame.age18';

// ---------- renderer / scene ----------
// quality tier is detected first (probe context) so Low can use cheap MSAA instead of post-process AA
const qstore = (() => { try { localStorage.setItem('_q', '1'); localStorage.removeItem('_q'); return localStorage; } catch { const m = {}; return { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v; } }; } })();
const forcedQ = ['low', 'medium', 'high', 'ultra'].includes(Q.get('q')) ? Q.get('q') : (Q.has('lowfx') ? 'low' : null);
const device = detectDevice(null);
let world = null, pipe = null, clothFn = null;   // clothFn: set once the actor list exists; pushes the tier's cloth level (preset.cloth) to every actor
const qm = new QualityManager({ device, store: qstore, forced: forcedQ, apply: (tier, pr, res) => { if (world) world.setQuality(pr); if (pipe) pipe.setPreset(pr, res); clothFn?.(pr.cloth ?? 1); qualityLabel(); } });
const renderer = new THREE.WebGLRenderer({ antialias: qm.tier === 'low', powerPreference: 'high-performance', stencil: false });
renderer.setSize(innerWidth, innerHeight, false);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
$('app').appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.12, 3000);
world = tokyo?buildTokyo(scene,renderer):buildWorld(scene, renderer, { preset: qm.preset });
pipe = createPipeline(renderer, scene, camera);
qm.set(false);
function qualityLabel() { const b = document.querySelector('#pause [data-act=quality]'); if (b) b.textContent = 'Graphics: ' + qm.label(); }
const loaders = new Loaders(renderer);

// ---------- global state ----------
const G = { cfg: null, roster: null, presets: null, library: null, save: null, running: false, paused: false, player: null, npcs: [], actors: [], menu: null, pair: null,
  cam: { yaw: Math.PI, pitch: 0.28, dist: 3.4, t: new THREE.Vector3() }, keys: new Set(), clock: 0, emote: null, extraDefs: [], bodyMode: "Strong", fps: 0 };
const store = (() => { try { localStorage.setItem('_t', '1'); localStorage.removeItem('_t'); return localStorage; } catch { const m = {}; return { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v; } }; } })();
const bodyModes = ['Strong', 'Original', 'Off'];
const motionKey = '/preview/:bodyMotion';
const persist = () => Soc.writeSave(store, G.save);
for(const link of document.querySelectorAll('[data-map]')){
 const url=new URL(location.href);url.searchParams.set('map',link.dataset.map);link.href=url.href;
 if(link.dataset.map===(tokyo?'tokyo':'island')){link.setAttribute('aria-current','page');link.removeAttribute('href')}
 link.onclick=()=>{if(G.save)persist()};
}
clothFn = lvl => { for (const a of G.actors) setClothLevel(a.ch, lvl); };

async function boot() {
  const [roster, cfg, presets, library] = await Promise.all(['/characters/roster.json', '/data/interactions.json', '/data/bonemap-presets.json', '/data/animation-library.json'].map(u => loaders.fetchJson(u)));
  Object.assign(G, { roster, cfg, presets, library, save: Soc.loadSave(store) });
  await loadInstalledPairs(cfg,library);
  const savedMode = store.getItem(motionKey);
  if (bodyModes.includes(savedMode)) G.bodyMode = savedMode;
  idleCam(); requestAnimationFrame(frame);
  if (store.getItem(AGE_KEY) === '1') showSelect(); else show('agegate');
}
const show = id => $(id).classList.remove('hidden'), hide = id => $(id).classList.add('hidden');
$('age-yes').onclick = () => { store.setItem(AGE_KEY, '1'); hide('agegate'); showSelect(); };
$('age-no').onclick = () => { location.href = 'about:blank'; };

// ---------- character select ----------
let selected = null;
function playableDefs() { return [...G.roster.characters.filter(c => c.playable !== false), ...G.extraDefs]; }
function showSelect() {
  hide('hud'); hide('pause'); G.running = false; selected = G.save.player && playableDefs().some(d => d.id === G.save.player) ? G.save.player : G.roster.defaultPlayer;
  const cards = $('cards'); cards.innerHTML = '';
  for (const d of playableDefs()) {
    const el = document.createElement('div'); el.className = 'card' + (d.id === selected ? ' sel' : ''); el.dataset.id = d.id;
    el.innerHTML = '<b>' + d.name + '</b><span>' + (d.blurb || '') + '</span>';
    el.onclick = () => { selected = d.id; startGame(d.id); };
    cards.appendChild(el);
  }
  $('select').querySelector('h1').textContent = 'Choose your character · ' + cards.childElementCount;
  show('select');
}
// drop / pick your own character file
function addCustom(file) {
  const ext = file.name.split('.').pop().toLowerCase(); if (!['glb', 'gltf', 'fbx'].includes(ext)) { toast('Drop a .glb, .gltf or .fbx file'); return; }
  const id = 'custom-' + (G.extraDefs.length + 1);
  G.extraDefs.push({ id, name: file.name.replace(/\.[^.]+$/, ''), playable: true, adult: true, blurb: 'Your dropped file (this session only). Facing +Z, 1.75 m, animations retargeted from the library.',
    model: URL.createObjectURL(file), ext, facing: '+Z', height: 1.75, animMap: {}, retarget: { fromLibrary: true }, npc: null });
  hide('dropzone'); showSelect();
}
addEventListener('dragover', e => { e.preventDefault(); show('dropzone'); }); addEventListener('dragleave', e => { if (!e.relatedTarget) hide('dropzone'); });
addEventListener('drop', e => { e.preventDefault(); hide('dropzone'); const f = e.dataTransfer?.files?.[0]; if (f) addCustom(f); });
$('file').onchange = e => { const f = e.target.files[0]; if (f) addCustom(f); };

// ---------- actors ----------
class Actor {
  constructor(ch, isPlayer, npcCfg) {
    Object.assign(this, { ch, isPlayer, npc: npcCfg, x: 0, z: 0, heading: 0, speed: 0, state: 'idle', timer: 1 + Math.random() * 2, target: null, stuck: 0, hold: false, lock: null, anim: null, name: ch.name, id: ch.id, radius: 0.35 });
    this.blob = world.makeBlob(); this.blob.scale.setScalar(1.05 * (ch.height || 1.75) / 1.75);   // soft contact shadow under the feet
  }
  setPos(x, z) { this.x = x; this.z = z; this.sync(); }
  sync() { const y = groundY(this.x, this.z); this.ch.root.position.set(this.x, y, this.z); this.ch.root.rotation.y = this.heading; this.ch.heading = this.heading; this.blob.position.set(this.x, Math.max(y, world.WATER_Y) + 0.03, this.z); }
  // move/turn towards a direction; speed in m/s. returns actual speed
  drive(dx, dz, speed, h) {
    if (speed > 0) {
      const want = Math.atan2(dx, dz), d = wrapA(want - this.heading); this.heading += Math.sign(d) * Math.min(Math.abs(d), 11 * h);
      const f = Math.max(0, Math.cos(d)) ** 2 * (Math.abs(d) < 2 ? 1 : 0.1);
      const sp = speed * (groundY(this.x, this.z) < world.WATER_Y ? 0.6 : 1) * Math.max(0.35, f);
      const [nx, nz] = world.collide(this.x + Math.sin(this.heading) * sp * h, this.z + Math.cos(this.heading) * sp * h, this.radius);
      this.speed = Math.hypot(nx - this.x, nz - this.z) / h; this.x = nx; this.z = nz;
    } else this.speed = 0;
    this.sync();
  }
  turnTo(x, z, h, rate = 6) { const d = wrapA(Math.atan2(x - this.x, z - this.z) - this.heading); this.heading += Math.sign(d) * Math.min(Math.abs(d), rate * h); this.sync(); }
  locomotion() {
    if (this.anim && G.clock < this.anim.until) return;
    this.anim = null; const s = this.speed;
    if (s < 0.15) this.ch.play('idle'); else if (s < 2.5) this.ch.play('walk', { timeScale: THREE.MathUtils.clamp(s / 1.45, 0.6, 1.5) }); else this.ch.play('run', { timeScale: THREE.MathUtils.clamp(s / 3.9, 0.7, 1.4) });
  }
  playOnce(names, face) { const r = this.ch.findClip(names); if (!r) return; this.ch.play(names, { loop: false, fade: 0.2, restart: true }); this.anim = { until: G.clock + r.clip.duration }; if (face) this.ch.setExpression(face, r.clip.duration + 1); }
  get pos() { return this.ch.root.position; }
}

async function startGame(playerId) {
  hide('select'); show('loading'); const defs = playableDefs(); const pdef = defs.find(d => d.id === playerId);
  if(stay)checkOut();
  G.running = false; clearActors(); G.save.player = playerId; G.emote = null; G.menu = null; G.pair = null; cleanView(false); removePairProp();
  const npcDefs = [...G.roster.characters, ...G.extraDefs].filter(d => d.npc && d.id !== playerId && d.model.startsWith('/characters/'));
  const total = 1 + npcDefs.length; let n = 0;
  const step = async (d, label) => { $('load-title').textContent = 'Loading ' + d.name; $('load-msg').textContent = label; const ch = await loadCharacter(d, { loaders, renderer, presets: G.presets, library: G.library, clothLevel: qm.preset.cloth ?? 1 }); $('load-bar').style.width = (++n / total * 100) + '%'; await new Promise(r => setTimeout(r)); return ch; };
  $('load-bar').style.width = '0%';
  try {
    const pch = await step(pdef, 'your character'); scene.add(pch.root);
    const p = new Actor(pch, true); p.radius = 0.32; G.player = p; G.actors.push(p);
    p.heading = 0; p.setPos(0, 12); pch.place(0, 12, 0); pch.root.position.y = groundY(0, 12);
    for (const d of npcDefs) {
      const ch = await step(d, 'NPC'); scene.add(ch.root); const a = new Actor(ch, false, d.npc); const [hx, hz] = tokyo?world.homes[G.npcs.length%world.homes.length]:d.npc.home;
      a.home = [hx, hz]; a.heading = Math.random() * 6.28; a.setPos(hx, hz); ch.place(hx, hz, a.heading); a.st = Soc.npcState(Love.book(G.save,playerId), d.id, d.npc.baseMood || 0); G.npcs.push(a); G.actors.push(a); makeTag(a);
    }
  } catch (e) { console.error(e); $('load-title').textContent = 'Failed to load'; $('load-msg').textContent = String(e.message || e); return; }
  hide('loading'); show('hud'); $('hud-name').textContent = pdef.name+(tokyo?' · 東京':'');
  world.shells.forEach(m => m.visible = !G.save.shells.includes(m.userData.idx)); updateHud();
  G.cam.yaw = G.player.heading + Math.PI; G.cam.t.set(0, 1.4, 12); setJiggle(G.bodyMode); G.running = true; persist();
  if (DEBUG) console.log('[rose-game] ready', pdef.id, 'retargeted:', pch_info());
}
function pch_info() { return JSON.stringify(Object.fromEntries([G.player, ...G.npcs].map(a => [a.id, { clips: [...a.ch.clips.keys()].length, retargeted: a.ch.retargeted, springs: a.ch.springs?.springs.length || 0, h: +a.ch.measuredHeight.toFixed(2) }]))); }
function clearActors() {
  for (const a of G.actors) { scene.remove(a.ch.root); scene.remove(a.blob); a.ch.mixer.stopAllAction(); a.tagEl?.remove(); } G.actors = []; G.npcs = []; G.player = null; $('tags').innerHTML = '';
}

// ---------- nametags ----------
function makeTag(a) { const el = document.createElement('div'); el.className = 'tag'; el.innerHTML = '<div class="nm"></div><div class="bar"><i></i></div>'; $('tags').appendChild(el); a.tagEl = el; }
const _v = new THREE.Vector3();
function updateTags() {
  for (const a of G.npcs) {
    const el = a.tagEl; if (!el) continue; const d = Math.hypot(a.x - G.player.x, a.z - G.player.z);
    _v.set(a.x, groundY(a.x, a.z) + a.ch.height + 0.3, a.z).project(camera);
    if (d > 16 || _v.z > 1 || !G.running) { el.style.display = 'none'; continue; }
    el.style.display = ''; el.style.left = (_v.x * 0.5 + 0.5) * renderer.domElement.clientWidth + 'px'; el.style.top = (-_v.y * 0.5 + 0.5) * renderer.domElement.clientHeight + 'px'; el.style.opacity = d > 11 ? 1 - (d - 11) / 5 : 1;
    const mi = Soc.moodInfo(G.cfg, a.st.mood), unlocked = Soc.intimateUnlocked(a.st, G.cfg);
    el.querySelector('.nm').textContent = (unlocked ? '💖 ' : '') + a.name + ' ' + mi.icon; el.querySelector('i').style.width = a.st.charm + '%';
  }
}

// ---------- input ----------
addEventListener('keydown', e => {
  if (!G.running) return; const k = e.code;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(k)) e.preventDefault();
  if (e.repeat) return;
  if (k === 'Escape') { pressEsc(); return; }
  if (G.paused) return;
  if (k === 'KeyE') { pressE(); return; }
  if (k === 'KeyT') { pressT(); return; }
  if (G.pair && k === 'KeyH') { cleanView(!document.body.classList.contains('clean-view')); return; }
  if (G.pair && (k === 'BracketLeft' || k === 'BracketRight')) { cyclePair(k === 'BracketLeft' ? -1 : 1); return; }
  if (/^Digit[1-9]$/.test(k)) { const btns = [...document.querySelectorAll('#menu button[data-n], #emotes button[data-n]')].filter(b => !b.disabled && b.offsetParent); const b = btns.find(b => b.dataset.n === k.slice(5)); if (b) b.click(); return; }
  G.keys.add(k);
});
function pressEsc() { if(!$('room-guests').classList.contains('hidden'))return dismissGuests(); if (!$('lovers').classList.contains('hidden')) return backToPause(); if (G.menu) closeMenu(); else if (!$('emotes').classList.contains('hidden')) hide('emotes'); else if (G.pair) stopPair(); else togglePause(); }
function pressE() { if (!G.running || G.paused) return; if (G.pair) stopPair(); else if (G.menu) closeMenu(); else interact(); }
function pressT() { if (!G.running || G.paused || G.menu || G.pair) return; $('emotes').classList.contains('hidden') ? openEmotes() : hide('emotes'); }
const TC = createTouch({ onE: pressE, onT: pressT, onMenu: () => { if (G.running) pressEsc(); } });
$('prompt').addEventListener('click', pressE);
addEventListener('keyup', e => G.keys.delete(e.code)); addEventListener('blur', () => G.keys.clear());
// drag to look (mouse or one finger), pinch to zoom (two fingers)
const ptrs = new Map(); let pinch = 0;
renderer.domElement.style.touchAction = 'none';
renderer.domElement.addEventListener('pointerdown', e => { ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); renderer.domElement.setPointerCapture(e.pointerId); if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); } });
renderer.domElement.addEventListener('pointermove', e => { const p = ptrs.get(e.pointerId); if (!p) return;
  const free=G.pair?.view.free;
  const dx=e.clientX-p.x, dy=e.clientY-p.y;
  if (free && ptrs.size===1) {
    if (e.shiftKey) translateFree(free,-dx*.004,dy*.004,0);
    else {
      const speed=e.pointerType==='touch' ? .005 : .003;
      free.yaw-=dx*speed;
      free.pitch=THREE.MathUtils.clamp(free.pitch-dy*speed,-1.52,1.52);
    }
    p.x=e.clientX; p.y=e.clientY; return;
  }
  if (ptrs.size >= 2) {
    if (G.pair && ptrs.size === 2) {
      // Half of each pointer delta is the movement of their midpoint.
      const v = G.pair.view;
      if (free) translateFree(free,-dx/innerHeight,dy/innerHeight,0);
      else v.lift=THREE.MathUtils.clamp(v.lift+dy*G.cam.dist*.5/innerHeight,-1.2,1.2);
    }
    p.x = e.clientX; p.y = e.clientY; const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); if (free) translateFree(free,0,0,(d-pinch)*.009);
    else G.cam.dist = THREE.MathUtils.clamp(G.cam.dist - (d - pinch) * 0.012, 1.4, 9); pinch = d; return; }
  const k = e.pointerType === 'touch' ? 0.008 : 0.006; G.cam.yaw -= (e.clientX - p.x) * k; G.cam.pitch = THREE.MathUtils.clamp(G.cam.pitch + (e.clientY - p.y) * k * 0.85, -0.15, 1.2); p.x = e.clientX; p.y = e.clientY; });
const ptrUp = e => { ptrs.delete(e.pointerId); }; renderer.domElement.addEventListener('pointerup', ptrUp); renderer.domElement.addEventListener('pointercancel', ptrUp);
renderer.domElement.addEventListener('wheel', e => { if(G.pair?.view.free) translateFree(G.pair.view.free,0,0,-e.deltaY*.003); else G.cam.dist = THREE.MathUtils.clamp(G.cam.dist + e.deltaY * 0.003, 1.4, 9); e.preventDefault(); }, { passive: false });
function togglePause(force) {
  $('outing-info').textContent = [$('passport-title'),$('passport-stamps'),$('passport-goals')].map(e=>e.textContent).join(' · ');
  const diary=gossipBook();
  const ties=Object.entries(diary.edges).map(([pair,state])=>pair.split('|').map(residentName).join(' & ')+' · '+({friends:'friends',rivals:'rivals',dating:'dating',split:'broken up',reunited:'made up'})[state]);
  const journal=$('island-diary')||document.createElement('details');
  journal.id='island-diary';journal.open=false;
  journal.innerHTML='<summary>Everybody Talks · Island diary</summary>';
  for(const text of [diary.event && (Talk.headline(diary,residentName)+" · "+Talk.context(diary,residentName)),...diary.history,...ties].filter(Boolean)){
    const row=document.createElement('div');row.textContent=text;journal.appendChild(row);
  }
  $('outing-info').after(journal);
  G.paused = force ?? !G.paused; G.paused ? show('pause') : hide('pause'); G.keys.clear();
  $('pause').querySelector('[data-act=jiggle]').textContent = 'Jiggle: ' + G.bodyMode;
}
$('pause').onclick = e => {
  const a = e.target.dataset?.act; if (!a) return;
  if (a === 'lovers') return openLovers();
  if (a === 'resume') togglePause(false);
  if (a === 'change') { togglePause(false); showSelect(); }
  if (a === 'jiggle') { setJiggle(bodyModes[(bodyModes.indexOf(G.bodyMode) + 1) % bodyModes.length]); e.target.textContent = 'Jiggle: ' + G.bodyMode; }
  if (a === 'quality') { qm.cycle(); qualityLabel(); }
  if (a === 'reset') { store.setItem(Soc.SAVE_KEY, ''); G.save = Soc.newSave(); G.save.player = G.player.id; world.shells.forEach(m => m.visible = true); G.npcs.forEach(n => n.st = Soc.npcState(love(), n.id, n.npc.baseMood || 0)); updateHud(); persist(); togglePause(false); toast('Save reset'); }
};
function setJiggle(mode) {
  G.bodyMode = bodyModes.includes(mode) ? mode : mode ? 'Strong' : 'Off';
  for (const a of G.actors) a.ch.springs?.setBodyMode(G.bodyMode);
  try { store.setItem(motionKey, G.bodyMode); } catch {}
}

// ---------- toast / hud ----------
let toastT = 0; function toast(t) { const el = $('toast'); el.textContent = t; show('toast'); toastT = 2.4; }
function updateHud() {
  partyHud();
  $('hud-gifts').textContent = '🎁 ' + G.save.gifts;
  if(tokyo)$('hud-shells').title='Collect city gems';
  $('hud-shells').textContent = (tokyo?'💎 ':'🐚 ') + G.save.shells.length + '/' + world.shells.length;
  const p = passportView(G.save, G.npcs.length, world.shells.length);
  $('passport-title').textContent = p.title + ' · Outing ' + p.outing;
  $('passport-stamps').textContent = p.stamps + (p.stamps === 1 ? ' stamp' : ' stamps');
  $('passport-goals').textContent = ['Meet', 'Connect', 'Collect'].map((s,i) => s + ' ' + p.progress[i] + '/' + p.goals[i]).join('  ·  ');
  $('passport-progress').value = p.progress.reduce((a,b)=>a+b,0);
  $('passport-progress').max = Math.max(1,p.goals.reduce((a,b)=>a+b,0));
}
function passportEvent(event) {
  const reward = recordPassport(G.save, event, G.npcs.length, world.shells.length);
  if (reward) {
    world.shells.forEach(m => m.visible = true);
    toast('Passport stamped! ' + reward.title + ' · +2 gifts · New outing ready');
  }
  persist(); updateHud(); return reward;
}

// ---------- interaction ----------
function nearest() {
  if(stay)return null;
  const entry=tokyo && world.doorAt(G.player.x,G.player.z);
  if(entry)return {kind:'hotel',hotel:entry};
  let best = null, bd = 1e9; const p = G.player;
  for (const a of G.npcs) { const d = Math.hypot(a.x - p.x, a.z - p.z); if (d < 2.6 && d < bd && !a.lock) { best = { kind: 'npc', a }; bd = d; } }
  for (const m of world.shells) { if (!m.visible) continue; const d = Math.hypot(m.position.x - p.x, m.position.z - p.z); if (d < 1.7 && d < bd) { best = { kind: 'shell', m }; bd = d; } }
  return best;
}
function interact() {
  const t = nearest(); if (!t) return;
  if(t.kind==='hotel'){checkIn(null,t.hotel);return}
  if (t.kind === 'shell') { t.m.visible = false; G.save.shells.push(t.m.userData.idx); G.save.gifts++; if (!passportEvent({ type: 'shell' })) toast((tokyo?'Found a gem':'Found a shell')+' – +1 gift 🎁'); }
  else openMenu(t.a);
}
function openMenu(a) {
  hide('emotes'); $('menu').scrollTop=0; G.menu = { a, sub: 'main', log: '', logCls: '' }; a.st.met = true; G.keys.clear(); a.hold = true; passportEvent({ type: 'meet', npc: a.id }); renderMenu(); $('menu').scrollTop=0;
}
function closeMenu() { if (!G.menu) return; G.menu.a.hold = false; G.menu = null; hide('menu'); }
// A secret party passed around the island. Each traveler keeps a separate guest list.
const invites = {
 taylor:['The speakers just cut out in the middle of my favorite song. Help me save it?', 'Sing the chorus','Start a clap beat'],
 rose:['I have a key to the beach club. It opens absolutely nothing. Should we throw a party anyway?', 'Start a rumor','Send handwritten invites'],
 nia:['I told everyone I was bringing a date. I bought one at the grocery store. How do I open the show?', 'Tell that joke','Give a dramatic toast'],
 bianca:['We have one disposable camera and one shot left. Who gets it?', 'The whole crew','The person behind the camera'],
 chloe:['I found a bottle with a blank note inside. What should I write?', 'Meet us here next summer','We were happy here'],
 elena:['Nobody wants to be the first one dancing. What if we make it a rule?', 'Everybody starts together','Worst dancer goes first'],
 kira:['Only one picture left on this roll. How should I take it?', 'Everyone mid-jump','A candid from the pier'],
 max:['I bet I can make everyone laugh without saying a word. Pick my prop.', 'A single flip-flop','An invisible violin'],
 olivia:['I am saving one story from tonight. Which one?', 'How we all met','Who almost stayed home'],
 sam:['First dance is mine. Who is coming with me?', 'Everybody at once','One brave volunteer'],
 fiona:['I have been rehearsing my entrance for an hour. Give me a cue.', 'Wait for the applause','Make an entrance in silence']
};
const buzz = document.createElement('div');
buzz.id='buzz'; $('invitation').after(buzz);
const gossipBook=()=>Talk.book(G.save,G.player.id);
const residentName=id=>G.npcs.find(n=>n.id===id)?.name || 'Someone';
const distanceTo=a=>Math.hypot(a.x-G.player.x,a.z-G.player.z);
let nextCheck=0;
function islandTick(){
 if(stay||G.menu||G.pair||G.npcs.length<4)return;
 const b=gossipBook(),now=G.save.gameTime;
 const previous=b.event, old=b.news;
 const ids=G.npcs.slice().sort((a,c)=>distanceTo(a)-distanceTo(c)).map(a=>a.id);
 Talk.tick(b,ids,now);
 if(!previous && b.event)toast(residentName(b.event.to)+' · “Hey! Got a minute?”');
 if(old!==b.news){
   const {a,c,state}=b.news;
   const x=G.npcs.find(n=>n.id===a),y=G.npcs.find(n=>n.id===c);
   const friendly=!['split','rivals'].includes(state);
   for(const n of [x,y]){
     n.st.mood=Math.max(-100,Math.min(100,n.st.mood+(friendly?5:-5)));
   }
   if(!x.anim && !x.lock){
     x.target=friendly?[y.x+1,y.z]:[...x.home];x.state='walk';x.stuck=0;
   }
 }
 if(previous!==b.event||old!==b.news)persist();
}
function updateBuzz(){
 buzz.hidden=!G.player||!!G.pair||!!G.menu;
 if(buzz.hidden)return;
 const b=gossipBook(),e=b.event,a=G.npcs.find(n=>n.id===e?.to);
 if(!a){buzz.textContent='';return}
 const angle=Math.atan2(a.x-G.player.x,a.z-G.player.z)-G.cam.yaw-Math.PI;
 const arrow=['↑','↖','←','↙','↓','↘','→','↗'][(Math.round(angle*4/Math.PI)%8+8)%8];
 buzz.textContent='💬 '+Talk.headline(b,residentName)+' '+arrow+' '+Math.round(distanceTo(a))+'m';
}
function talkMenu(a){
 const b=gossipBook();
 const memory=b.memory[a.id];
 let html=memory&&!G.menu.notice?'<div class="recalled">Last time with '+a.name+' · “'+memory+'”</div>':'';
 if(b.event?.to!==a.id)return html;
 const [line,...choices]=Talk.question(b,residentName);
 const hints=Talk.effects(b,residentName);
 return '<div class="whisper"><strong>Everybody Talks · '+Talk.headline(b,residentName).split(' · ')[0]+'</strong><p class="recap">'+Talk.context(b,residentName)+'</p><p>'+a.name+' · “'+line+'”</p>'+
 choices.map((label,i)=>'<button class="mbtn" data-act="buzz'+(i+1)+'"><span>'+label+'</span><small>'+hints[i]+'</small></button>').join('')+'</div>'+html;
}
function houseParty(guests){
 closeMenu();stopEmote();
 const crowd=[G.player,...G.npcs.filter(n=>guests.includes(n.id))];
 crowd.forEach((a,i)=>{
   const angle=2*Math.PI*i/crowd.length;
   const [x,z]=world.collide((tokyo?0:-22)+1.55*Math.sin(angle),(tokyo?11:-5)+1.55*Math.cos(angle),a.radius);
   a.heading=angle+Math.PI;a.setPos(x,z);a.ch.place(x,z,a.heading);a.sync();
   a.state='idle';a.timer=15;
   const dance=emoteList(a.ch)[0];
   if(dance){a.ch.play(dance.clip,{loop:true,fade:.3,restart:true});a.anim={until:G.clock+13}}
 });
 G.cam.t.set(G.player.x,1.4,G.player.z);
 toast('House party · Last dance +2 gifts');
}
function talkChoice(a,index){
 const b=gossipBook();if(b.event?.to!==a.id)return;
 const oldCharm=a.st.charm;
 const result=Talk.answer(b,index,G.save.gameTime,residentName);
 if(!result)return;
 a.st.charm=Math.max(0,Math.min(100,a.st.charm+result.delta));
 if(result.delta>0)Love.care(love(),a.id);
 if(b.crush&&love().partners[b.crush])delete b.crush;
 const change=a.st.charm-oldCharm;
 G.menu.notice=a.name+' · “'+result.line+'”'+(change?' ('+(change>0?'+':'')+change+' charm)':'')+
   '<p>'+(b.event?'Next · '+Talk.headline(b,residentName)+' · '+Talk.context(b,residentName):'Story complete. Watch for another message on the island.')+'</p>';
 G.menu.log='';
 G.save.gifts+=result.gifts;
 persist();
 if(result.party)houseParty(result.guests);
 else {
   if(change)toast((change>0?'+':'')+change+' charm · '+a.name);
   renderMenu();$('menu').scrollTop=0;
 }
 updateHud();
}

function guestList(){
 const book = G.save.parties ??= {};
 return book[G.player.id] ??= {votes:{}, nights:0, last:''};
}
function nextGuest(){
 const b=guestList();
 return G.npcs.slice(b.nights%G.npcs.length).concat(G.npcs.slice(0,b.nights%G.npcs.length)).find(n=>invites[n.id] && !b.votes[n.id]);
}
function partyHud(){
 updateBuzz();
 if(!G.player || !G.npcs.length) return;
 const b=guestList(), a=nextGuest(), count=Object.keys(b.votes).length;
 const target=a || G.npcs.find(n=>n.id===b.last);
 if(!target)return;
 const dx=target.x-G.player.x,dz=target.z-G.player.z;
 const angle=Math.atan2(dx,dz)-G.cam.yaw-Math.PI;
 const arrow=['↑','↖','←','↙','↓','↘','→','↗'][(Math.round(angle*4/Math.PI)%8+8)%8];
 const msg=(a?'Secret party · '+count+'/'+G.npcs.length+' · Find ':'Start the party with ')+target.name+' '+arrow+' '+Math.round(Math.hypot(dx,dz))+'m';
 if($('invitation').textContent!==msg)$('invitation').textContent=msg;
}
function partyMenu(a){
 const b=guestList(), q=invites[a.id];
 if(!q)return '';
 if(nextGuest()===a) return '<div class="story-copy"><strong>Secret party · Help '+a.name+' choose</strong><br>'+q[0]+'</div>'+[1,2].map(i=>'<button class="mbtn story" data-act="vote'+i+'">'+q[i]+'</button>').join('');
 if(!nextGuest() && b.last===a.id)return '<button class="mbtn story" data-act="party">Start the dance party</button>';
 return b.votes[a.id]?'<div class="story-copy">Party plan · '+q[b.votes[a.id]]+'</div>':'';
}
function partyPick(a,id){
 const b=guestList();
 if(id==='party' && !nextGuest() && b.last===a.id){
   const wild=Object.values(b.votes).filter(v=>v===1).length>G.npcs.length/2;
   b.nights++; b.votes={}; b.last=''; persist(); closeMenu(); stopEmote();
   const center=G.player;
   G.npcs.forEach((n,i)=>{
     const t=2*Math.PI*i/G.npcs.length;
     const [x,z]=world.collide(center.x+2*Math.sin(t),center.z+2*Math.cos(t),n.radius);
     n.heading=t+Math.PI; n.setPos(x,z); n.state='idle'; n.timer=14;
   });
   for(const n of G.actors){
     const dances=emoteList(n.ch);
     if(!dances.length) continue;
     const e=dances[(b.nights-1+(wild?0:1))%dances.length];
     n.ch.play(e.clip,{loop:true,fade:0.3,restart:true}); n.anim={until:G.clock+12};
   }
   toast((wild?'Beach club':'Moonlight ball')+' · Party '+b.nights); partyHud();return;
 }
 if(nextGuest()!==a || !['vote1','vote2'].includes(id))return;
 b.votes[a.id]=Number(id.slice(-1)); b.last=a.id;
 G.menu.log=nextGuest()?'You’re in. Find '+nextGuest().name+' next.':'Everyone’s in!';
 persist();partyHud();renderMenu();
}
const love=()=>Love.book(G.save,G.player.id);
const partnerNames=ids=>ids.map(residentName).join(', ');
const button=(act,label,why='')=>'<button class="mbtn" data-act="'+act+'"'+(why?' disabled':'')+'>'+label+(why?'<small>'+why+'</small>':'')+'</button>';
const terms={
 exclusive:'Just us. Intimacy with anyone else breaks this agreement.',
 open:'We can be intimate with others, but we stay each other’s only committed partner.',
 poly:'We can date and be intimate with others. Every new partner must also agree to polyamory.'
};
function openLovers(){
 const b=love(), ids=Object.keys(b.partners);
 const cards=ids.map(id=>{
   const p=b.partners[id], st=b.npcs[id], a=G.npcs.find(x=>x.id===id);
   const minutes=Math.ceil(((b.timers[id]??b.time+600)-b.time)/60);
   return '<article><div class="mrow"><b>'+residentName(id)+'</b><strong>'+Love.labels[p.mode]+'</strong></div>'+
    '<div class="mrow">Charm '+st.charm+'/100 · '+Soc.moodInfo(G.cfg,st.mood).label+'<small>'+(a?Math.round(distanceTo(a))+' m away':'Away')+'</small></div>'+
    '<progress max="100" value="'+st.charm+'"></progress>'+
    (p.hurt?'<p class="bad">Hurt by your encounter with '+residentName(p.hurt)+'. Talk in person to apologize.</p>':'')+
    (st.charm<G.cfg.intimateThreshold?'<p>Reconnect through conversation or gifts.</p>':'')+
    '<small>'+terms[p.mode]+(st.charm?' Next drop in about '+Math.max(1,minutes)+' min.':'')+'</small></article>';
 }).join('');
 $('lover-list').innerHTML=(cards||'<article>No partners yet. Reach 60 charm and a neutral or better mood, then choose Relationships in a conversation. A flirt or a dance alone doesn’t start a relationship.</article>')+
 '<p>Discuss agreements in person. Positive interactions give you 10 minutes before charm drops by 5, then 5 every 5 minutes of play. No offline decay.</p>';
 hide('pause');show('lovers');$('lover-list').scrollTop=0;
}
function backToPause(){hide('lovers');show('pause')}
$('lover-back').onclick=backToPause;
function relationshipMenu(a){
 const b=love(), p=b.partners[a.id];
 let h='<div class="whisper"><strong>'+(p?Love.labels[p.mode]+' together':'Define the relationship')+'</strong>';
 if(p?.hurt)h+='<p>“We agreed to be exclusive. You were with '+residentName(p.hurt)+' without talking to me first. That hurt.”</p>'+button('rel-sorry','Apologize and take responsibility');
 else{
   h+='<p>'+(p?'“What do you want our agreement to be?”':'“If we’re going to date, let’s be clear about what we both want.”')+'</p>';
   for(const [mode,label] of Object.entries(Love.labels)){
     const why=Love.reason(b,a.id,mode,a.st);
     h+='<p>'+terms[mode]+'</p>'+button('rel-'+mode,p?.mode===mode?label+' · Current':'Ask to be '+label.toLowerCase(),p?.mode===mode?'Agreed':why);
   }
 }
 return h+'</div>'+(p?button('rel-end','End relationship…'):'')+button('__back','Back');
}
function relationshipPick(a,id){
 const m=G.menu,b=love(),p=b.partners[a.id];
 m.notice='';
 if(id==='rel-menu')m.sub='relationship';
 else if(id==='rel-end'&&p)m.sub='breakup';
 else if(id==='rel-confirm'&&p&&m.sub==='breakup'){
   delete b.partners[a.id];m.notice='You and '+a.name+' ended your relationship.';
   if(gossipBook().crush===a.id)delete gossipBook().crush;
 }else if(id==='rel-sorry'&&Love.apologize(b,a.id)){
   m.notice='“Thank you for owning it. We’re still exclusive. Let’s take time to rebuild.” Charm and mood still need to recover.';
 }else{
   const mode=id.slice(4);
   if(!Love.agree(b,a.id,mode,a.st))return;
   m.notice='“Yes, I want that too.” You and '+a.name+' agreed to be '+Love.labels[mode].toLowerCase()+'. '+terms[mode];
   const diary=gossipBook();
   if(diary.crush===a.id)delete diary.crush;
   if(diary.event?.phase==='jealous'&&diary.event.to===a.id){diary.event=diary.pending||null;diary.pending=null}
 }
 if(m.notice){m.sub='main';m.log='';persist()}
 renderMenu();$('menu').scrollTop=0;
}
function renderMenu() {
  const m = G.menu; if (!m) return; const a = m.a, st = a.st, cfg = G.cfg, mi = Soc.moodInfo(cfg, st.mood), unlocked = Soc.intimateUnlocked(st, cfg);
  let h = '<div class="mrow"><h3>' + a.name + '</h3><span title="Mood">' + mi.icon + ' ' + mi.label + '</span></div><div class="blurb">' + (a.npc.personality?.blurb || '') + '</div>' +
    '<div class="mrow"><small>Charm ' + Math.round(st.charm) + '/100</small><small>' + (unlocked ? '💖 Intimate unlocked' : 'Intimate at ' + cfg.intimateThreshold) + '</small></div>' +
    '<div class="bar"><i style="width:' + st.charm + '%"></i><span class="thr" style="left:' + cfg.intimateThreshold + '%"></span></div><div style="height:8px"></div>';
  let n = 0;
  if (m.sub === 'main') {
    const partner=love().partners[a.id];
    if(m.notice)h+='<div class="whisper">'+m.notice+'</div>';
    h+=talkMenu(a)+button('rel-menu','♥ Relationships · '+(partner?(partner.hurt?'Hurt · Talk now':Love.labels[partner.mode]):'Discuss dating'))+partyMenu(a);
    if(tokyo)h+=button('hotels','♥ Love hotels · Private room',unlocked?'':'Needs '+cfg.intimateThreshold+' charm');
    for (const act of cfg.social) {
      const why = Soc.blockReason(act, st, G.save, G.save.gameTime), ch = Math.round(Soc.chanceOf(act, st, a.npc.personality, cfg) * 100); n++;
      h += '<button class="mbtn" data-n="' + n + '" data-act="' + act.id + '"' + (why ? ' disabled' : '') + '><span><span class="n">' + n + '</span>' + act.icon + ' ' + act.label + '</span><small>' + (why ? why : ch + '%') + (act.cost ? ' · 🎁' + G.save.gifts : '') + '</small></button>';
    }
    n++; h += '<button class="mbtn" data-n="' + n + '" data-act="__intimate"' + (unlocked ? '' : ' disabled') + '><span><span class="n">' + n + '</span>🔞 Intimate ▸</span><small>' + (unlocked ? 'unlocked' : '🔒 charm ' + cfg.intimateThreshold) + '</small></button>';
  } else if(m.sub==='hotels'){
    h+='<div class="whisper"><strong>Love hotels · Tokyo</strong><p>Invite '+a.name+' to a private suite. Partners won’t find out. No gossip, diary entry or broken agreement. Stop to return to the street.</p></div>';
    hotels.forEach((hotel,i)=>{h+=button('suite-'+i,hotel.jp+' · '+hotel.name+' — '+hotel.theme)});
    h+=button('__back','Back');
  } else if(m.sub==='relationship')h+=relationshipMenu(a);
  else if(m.sub==='breakup')h+='<p>End your relationship with '+a.name+'?</p>'+button('rel-confirm','Yes, end it')+button('rel-menu','Stay together');
  else if(m.sub==='warning'){
    h+='<div class="whisper"><strong>Exclusive agreement</strong><p>Being intimate with '+a.name+' will hurt '+partnerNames(Love.atRisk(love(),a.id))+' (−25 charm, −30 mood each). Talk with them about opening the relationship first to avoid this.</p></div>'+button('__back','Go back')+button('__proceed','Continue anyway');
  }else {
    if(m.hotel)h+='<div class="whisper">Private · '+m.hotel.name+' · Choose an interaction to check in.</div>';
    else if(Love.atRisk(love(),a.id).length)h+='<div class="whisper">This would break your agreement with '+partnerNames(Love.atRisk(love(),a.id))+'.</div>';
    for (const it of cfg.intimate) {
      const why = intimateWhy(it, a); n++;
      h += '<button class="mbtn" data-n="' + n + '" data-act="' + it.id + '"' + (why ? ' disabled' : '') + '><span><span class="n">' + n + '</span>' + it.icon + ' ' + it.label + '</span><small>' + (why || '') + '</small></button>';
    }
    n++; h += '<button class="mbtn" data-n="' + n + '" data-act="__back"><span><span class="n">' + n + '</span>◂ Back</span></button>';
  }
  h += '<div id="log" class="' + m.logCls + '">' + m.log + '</div><button class="mbtn leave-menu" data-act="__leave">Close conversation</button>';
  const el = $('menu'), scroll = el.scrollTop; el.innerHTML = h; show('menu'); el.scrollTop = scroll; m.sig = menuSig();
  el.querySelectorAll('button').forEach(b => b.onclick = () => pick(b.dataset.act));
}
function pick(id) {
  const m = G.menu; if (!m) return; const a = m.a;
  if(tokyo && (id==='hotels'||id.startsWith('suite-')) && Soc.intimateUnlocked(a.st,G.cfg)){
    m.hotel=id==='hotels'?null:hotels[Number(id.slice(6))];
    m.sub=m.hotel?'intimate':'hotels';m.log='';renderMenu();$('menu').scrollTop=0;return;
  }
  if(id.startsWith('rel-'))return relationshipPick(a,id);
  m.notice='';
  if (id.startsWith('buzz'))return talkChoice(a,Number(id.slice(-1)));
  if (['vote1','vote2','party'].includes(id)) return partyPick(a,id);
  if (id === '__leave') return closeMenu();
  if (id === '__intimate' || (id==='__proceed'&&m.sub==='warning')) {
    m.sub=id==='__intimate'&&Love.atRisk(love(),a.id).length?'warning':'intimate';
    m.log='';renderMenu();$('menu').scrollTop=0;return;
  }
  if (id === '__back') { m.hotel=null; m.sub = 'main'; renderMenu();$('menu').scrollTop=0;return; }
  if (m.sub === 'intimate') { const it = G.cfg.intimate.find(x => x.id === id); if (it && !intimateWhy(it, a)) { closeMenu(); startPair(a,it,false,0,null,m.hotel); } return; }
  const act = G.cfg.social.find(x => x.id === id); if (!act) return;
  const r = Soc.runAction(act, a.st, G.save, a.npc.personality, G.cfg, G.save.gameTime, rng, a.name, LUCK);
  if (!r.ok) { m.log = 'Not available: ' + r.blocked; m.logCls = 'bad'; return renderMenu(); }
  m.log = r.text + ' <b>(' + (r.dCharm >= 0 ? '+' : '') + r.dCharm + ' charm)</b>' + (r.win ? '' : ' <i>Failed (' + Math.round(r.chance * 100) + '% chance)</i>') + (r.crossed ? '<br>💖 <b>Intimate options unlocked!</b>' : ''); m.logCls = r.win ? 'ok' : 'bad';
  if(r.win)Love.care(love(),a.id);
  if(id==='flirt' && r.win && !love().partners[a.id]){if(love().partners[gossipBook().crush])delete gossipBook().crush;Talk.flirt(gossipBook(),a.id,G.save.gameTime);persist()}
  a.lastResult = { id, win: r.win, dCharm: r.dCharm };
  a.playOnce(act.anim?.B || ['agree'], r.win ? (act.id === 'flirt' ? 'smirk' : 'smile') : 'neutral'); G.player.playOnce(act.anim?.A || ['agree'], r.win ? 'smile' : 'neutral');
  passportEvent({ type: 'social', npc: a.id, action: id, win: r.win }); renderMenu();
}
// refresh cooldown/lock labels only when something changed (re-rendering every tick would reset hover/clicks)
function menuSig() { const m = G.menu, st = m.a.st; return [m.sub, Math.floor(st.charm), Math.floor(st.mood), G.save.gifts, ...G.cfg.social.map(a => Soc.blockReason(a, st, G.save, G.save.gameTime) || ''), ...G.cfg.intimate.map(i => intimateWhy(i, m.a) || '')].join('|'); }
setInterval(() => { if (G.menu && G.running && !G.paused && menuSig() !== G.menu.sig) renderMenu(); }, 400);

// ---------- pair (intimate) animations ----------
const restoreView = document.createElement('button');
restoreView.id = 'restore-view';
restoreView.setAttribute('aria-label', 'Show controls');
restoreView.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
restoreView.onclick = () => cleanView(false);
const miniControls = document.createElement('div');
miniControls.id = 'mini-controls';
miniControls.setAttribute('role','group');
miniControls.setAttribute('aria-label','Animation controls');
for (const [label, direction] of [['Previous animation', -1], ['Next animation', 1]]) {
  const arrow = document.createElement('button');
  arrow.type = 'button';
  arrow.setAttribute('aria-label', label);
  const path = direction < 0 ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7';
  arrow.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+path+'"/></svg>';
  arrow.onclick = () => cyclePair(direction);
  miniControls.append(arrow);
}
miniControls.append(restoreView);
document.body.append(miniControls);
function cleanView(hidden) {
  document.body.classList.toggle('clean-view', hidden);
}
let stay=null;
function dismissGuests(){
  hide('room-guests');G.paused=false;G.keys.clear();
}
$('room-close').onclick=dismissGuests;
$('room-out').onclick=()=>{if(stay&&!G.pair&&!G.paused)checkOut()};
$('room-invite').onclick=()=>{
  if(!stay||G.pair||G.paused)return;
  const list=$('guest-list');list.replaceChildren();
  for(const a of [...G.npcs].sort((a,b)=>b.st.charm-a.st.charm)){
    const available=G.cfg.intimate.filter(it=>!intimateWhy(it,a));
    const b=document.createElement('button');b.className='mbtn';
    const reason=love().partners[a.id]?.hurt?'Apologize first':a.st.charm<G.cfg.intimateThreshold?'Needs '+G.cfg.intimateThreshold+' charm':a.st.mood<G.cfg.intimateMinMood?'Not in the mood':'No available interactions';
    b.disabled=!available.length;
    b.textContent=a.name+' · '+a.st.charm+' charm · '+(b.disabled?reason:'Choose interaction ›');
    b.onclick=()=>{
      list.replaceChildren();
      for(const it of available){
        const choice=document.createElement('button');choice.className='mbtn';
        choice.textContent=it.label+' with '+a.name;
        choice.onclick=()=>{
          if(!stay||intimateWhy(it,a))return;
          dismissGuests();startPair(a,it,false,0,null,stay.hotel);
        };
        list.append(choice);
      }
      list.scrollTop=0;
    };
    list.append(b);
  }
  G.paused=true;G.keys.clear();show('room-guests');list.scrollTop=0;
};
function checkIn(npc,hotel){
  stopEmote();hide('emotes');hide('prompt');G.keys.clear();
  const snapshot=a=>({a,x:a.x,z:a.z,h:a.heading});
  if(!stay){
    stay={hotel,returnTo:[snapshot(G.player)],yaw:G.cam.yaw,pitch:G.cam.pitch,dist:G.cam.dist};
    world.hotel(hotel);
    G.cam.yaw=Math.PI;G.cam.pitch=.18;G.cam.dist=3;
  }
  if(npc)stay.returnTo.push(snapshot(npc));
  for(const [i,a] of [G.player,npc].filter(Boolean).entries()){
    a.heading=0;a.setPos(120,i ? .35 : -.35);a.ch.springs?.reset();
  }
  $('room-title').textContent='🔒 '+hotel.name+' · '+hotel.theme;
  $('room-tools').classList.toggle('hidden',!!npc);
  G.cam.t.set(120,1,0);G.cam.cur=undefined;hide('tags');hide('hud');
}
function checkOut(){
  stopEmote();world.hotel(null);
  for(const {a,x,z,h} of stay.returnTo){a.heading=h;a.setPos(x,z);a.ch.springs?.reset()}
  Object.assign(G.cam,{yaw:stay.yaw,pitch:stay.pitch,dist:stay.dist,cur:undefined});
  G.cam.t.set(G.player.x,1.35,G.player.z);stay=null;show('tags');show('hud');hide('room-tools');
}
function startPair(npc, it, swap=false, variant=0, view=null,hotel=null) {
  const keys=it.variants?.[variant];
  const seqA=keys?[keys[swap?1:0]]:it.A,seqB=keys?[keys[swap?0:1]]:it.B;
  // Resolve both performances before changing either character's position.
  if(keys && (!G.player.ch.findClip(seqA)||!npc.ch.findClip(seqB))){toast('Animation unavailable');return}
  
  const P = G.player, off = swap ? {...it.offset,forward:-it.offset.forward} : it.offset || { forward: 0.8, right: 0, yawDeg: 180 };
  // Keep one stage even when a negative offset puts B behind A.
  const entering=!view;
  if(entering && tokyo && hotel)checkIn(npc,hotel);
  view ??= { x:(P.x+npc.x)/2, z:(P.z+npc.z)/2, heading:Math.atan2(npc.x-P.x,npc.z-P.z), lift:0, free:null };
  const h=view.heading, sin=Math.sin(h), cos=Math.cos(h);
  const dx=(sin*off.forward-cos*(off.right??0))/2;
  const dz=(cos*off.forward+sin*(off.right??0))/2;
  const [ax,az]=world.collide(view.x-dx,view.z-dz,.2);
  const [bx,bz]=world.collide(view.x+dx,view.z+dz,.2);
  P.lock = { x: ax, z: az, heading: h, t: 0 }; npc.lock = { x: bx, z: bz, heading: h + THREE.MathUtils.degToRad(off.yawDeg ?? 180), t: 0 };
  const pa = P.ch.play(seqA, { loop: variant!==1, fade: 0.35, restart: true }), pb = npc.ch.play(seqB, { loop: variant!==1, fade: 0.35, restart: true });
  if (it.faceA) P.ch.setExpression(it.faceA, 600); if (it.faceB) npc.ch.setExpression(it.faceB, 600);
  P.anim = npc.anim = { until: 1e9 }; G.pair = { view, npc, it, swap,variant,clipA: pa, clipB: pb, t0: G.clock };
  if(entering && !stay && pa && pb){
    const hurt=Love.encounter(love(),npc.id);
    if(hurt.length)toast(partnerNames(hurt)+' · Hurt · −25 charm · −30 mood');
    persist();
  }
  $('pairbar').innerHTML = (stay?'🔒 '+stay.hotel.name+' · Private<br>':'')+'<b>' + it.icon + ' ' + it.label + '</b> with ' + npc.name + '<small>Drag to orbit · Pinch to zoom · Two fingers to lift</small>';
  const controls = document.createElement('div'); controls.className = 'pair-controls';
  for (const [label,fn] of [['Previous',()=>cyclePair(-1)],['Stop',()=>stopPair()],['Next',()=>cyclePair(1)],['Hide',()=>cleanView(true)],['Free Cam',()=>toggleCamera(view)]]) {
    const b = document.createElement('button'); b.textContent = label; b.onclick = fn; controls.append(b);
  }
  $('pairbar').append(controls);
  controls.lastElementChild.id='pair-camera';
  cameraHint(view);
  if(keys){
    const extra=document.createElement('div');extra.className='pair-controls local-controls';
    const variants=['Loop','Finish','Pose 1','Pose 2'];
    const change=(role,v)=>{if(G.paused)return;stopPair(false);startPair(npc,it,role,v,view)};
    for(const [i,label] of [...variants,'Swap'].entries()){
      const button=document.createElement('button');button.textContent=label;
      button.setAttribute('aria-pressed',String(i===4?swap:i===variant));
      button.onclick=()=>i===4?change(!swap,variant):change(swap,i);
      extra.append(button);
    }
    $('pairbar').append(extra);
  }
  show('pairbar'); hide('prompt'); G.keys.clear();
}
// Props a pose needs (Sitting_Cowgirl: the role-2 partner sits on a ~0.6 m high stool the pack's animation assumes). Placed under the sitter's pelvis once the pose is settled.
let pairProp = null;
function removePairProp() { if (!pairProp) return; scene.remove(pairProp); pairProp.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); }); pairProp = null; }
function updatePairProp() {
  const p = G.pair;
  if(p?.it.scenery && !pairProp && G.player.lock?.t>=1){
    const a=p.swap?p.npc:G.player,h=a.lock.heading;
    const wall=p.it.scenery==='Wall',z=wall?.79:.86;
    const x=a.lock.x+Math.sin(h)*z,depth=a.lock.z+Math.cos(h)*z;
    const height=wall?2.05:.45*Math.max(.8,Math.min(1.12,a.ch.measuredHeight/1.75));
    pairProp=new THREE.Mesh(new THREE.BoxGeometry(wall?2.1:1.65,height,wall?.10:1.2),new THREE.MeshStandardMaterial({color:wall?0xaccac6:0x965a42,roughness:.82}));
    pairProp.position.set(x,groundY(a.lock.x,a.lock.z)+height/2,depth);
    pairProp.rotation.y=h;pairProp.receiveShadow=true;
    scene.add(pairProp);
  }
  if (pairProp && p?.it.scenery === 'Wall') {
    const h = pairProp.rotation.y;
    pairProp.visible = (camera.position.x-pairProp.position.x)*Math.sin(h) +
      (camera.position.z-pairProp.position.z)*Math.cos(h) < 0;
  }
  if (!p || !p.it.prop || pairProp || p.propDone) return;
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
function cyclePair(direction) {
  const pair = G.pair; if (!pair || G.paused) return;
  const options = G.cfg.intimate.filter(it => !intimateWhy(it,pair.npc) && [G.player.ch,pair.npc.ch].every((ch,i)=>{const names=i?it.B:it.A;return names.some(n=>ch.lazy.has(n))||ch.findClip(names)}));
  if (options.length < 2) return;
  const index = options.findIndex(it => it.id === pair.it.id);
  const next = options[(index + direction + options.length) % options.length];
  if (next && next.id !== pair.it.id) { stopPair(false); startPair(pair.npc,next,false,0,pair.view); }
}
function stopPair(reward = true) {
  releaseDuet(G.pair); removePairProp(); const p = G.pair; if (!p) return; for (const a of [G.player, p.npc]) { a.lock = null; a.anim = null; a.ch.setExpression('neutral', 0.01); } p.npc.timer = 2; p.npc.state = 'idle'; G.pair = null; hide('pairbar');
  if(reward && stay)checkOut();
  if (reward) cleanView(false);
  if (reward) p.npc.st.mood = Math.min(100, p.npc.st.mood + 6); persist();
}
function lockStep(a, h) { const l = a.lock; l.t = Math.min(1, l.t + h / 0.6); const k = l.t * l.t * (3 - 2 * l.t), s = Math.min(1, 6 * h);
  a.x += (l.x - a.x) * Math.min(1, s * (0.4 + k)); a.z += (l.z - a.z) * Math.min(1, s * (0.4 + k)); a.heading += wrapA(l.heading - a.heading) * Math.min(1, 8 * h); a.speed = 0; a.sync(); }

// ---------- emotes ----------
// Intimate-only clips must never show up as emotes: clips listed by intimate items (A/B) are hidden unless they are also a
// locomotion clip, a social-action clip, a clip in some character's curated emote list, or the character's own clip. lotus_* is always hidden.
function intimateOnlyClip(ch, n) {
  const k = x => String(x).toLowerCase().replace(/[^a-z0-9]/g, '');
  if (/^(lotus|rp)/.test(k(n))) return true;   // lotus_* and the Romance pack's rp_* clips are intimate-only
  const cfg = G.cfg; if (!cfg) return false;
  const used = new Set(); for (const it of cfg.intimate || []) for (const side of ['A', 'B']) for (const c of it[side] || []) used.add(k(c));
  if (!used.has(k(n))) return false;
  const shared = new Set(['idle', 'walk', 'run']);
  for (const a of cfg.social || []) for (const side of ['A', 'B']) for (const c of a.anim?.[side] || []) shared.add(k(c));
  for (const d of [...(G.roster?.characters || []), ...G.extraDefs]) for (const e of d.emotes || []) shared.add(k(e.clip));
  if (shared.has(k(n))) return false;
  if (!ch.retargeted?.some(r => k(r.split(':')[0]) === k(n)) && !(G.library?.sources || []).some(s => Object.keys(s.clips).some(c => k(c) === k(n)))) return false;   // own clips of a character stay available
  return true;
}
function emoteList(ch) {
  const ok = e => ch.has(e.clip) && !intimateOnlyClip(ch, e.clip);
  if (ch.def.emotes) return ch.def.emotes.filter(ok);
  return [...ch.clips.keys()].filter(n => !['idle', 'walk', 'run'].includes(n)).map(n => ({ label: n, clip: n })).filter(ok);
}
function intimateWhy(it, npc) { if(love().partners[npc.id]?.hurt)return "apologize first"; if(it.duet && (!supportsDuet(G.player.ch)||!supportsDuet(npc.ch)))return "needs paired rig"; return Soc.intimateBlock(it, npc.st, G.cfg, { player: G.player.ch.def, npc: npc.ch.def }); }
function openEmotes() {
  const list = emoteList(G.player.ch); if (!list.length) { toast('No emotes for this character'); return; }
  let h = '<h3>Emotes</h3>'; list.forEach((e, i) => { h += '<button class="mbtn" data-n="' + (i + 1) + '" data-i="' + i + '"><span><span class="n">' + (i + 1) + '</span>' + e.label + '</span></button>'; });
  h += '<button class="mbtn" data-n="' + (list.length + 1) + '" data-i="-1"><span><span class="n">' + (list.length + 1) + '</span>Stop</span></button><div class="dim">Moving also stops an emote</div>';
  const el = $('emotes'); el.innerHTML = h; show('emotes');
  el.querySelectorAll('button').forEach(b => b.onclick = () => { const i = +b.dataset.i; hide('emotes'); if (i < 0) return stopEmote(); const e = list[i]; const P = G.player; P.ch.play(e.clip, { loop: true, fade: 0.4, restart: true }); P.anim = { until: 1e9 }; G.emote = e; if (e.face) P.ch.setExpression(e.face, 600); });
}
function stopEmote() { if (!G.emote) return; G.emote = null; G.player.anim = null; G.player.ch.setExpression('neutral', 0.01); }

// ---------- simulation (fixed 120 Hz) ----------
function stepFixed(h) {
  G.clock += h; G.save.gameTime += h; const P = G.player, k = G.keys;
  // player
  if (P.lock) lockStep(P, h);
  else {
    let ix = 0, iz = 0, analog = 1; if (!G.paused && !G.menu) { if (k.has('KeyW') || k.has('ArrowUp')) iz += 1; if (k.has('KeyS') || k.has('ArrowDown')) iz -= 1; if (k.has('KeyA') || k.has('ArrowLeft')) ix -= 1; if (k.has('KeyD') || k.has('ArrowRight')) ix += 1;
      if (TC.active && (TC.x || TC.y) && !ix && !iz) { ix = TC.x; iz = TC.y; analog = Math.max(0.45, Math.min(1, Math.hypot(ix, iz))); } }
    if (ix || iz) {
      if (G.emote) stopEmote(); if (P.anim && P.anim.until < 1e8) P.anim = null;
      const l = Math.hypot(ix, iz), fx = -Math.sin(G.cam.yaw), fz = -Math.cos(G.cam.yaw);   // camera forward on the ground
      const rx = -fz, rz = fx;   // camera right = forward x up
      const wx = (fx * iz / l - rx * ix / l * -1), wz = (fz * iz / l - rz * ix / l * -1);
      P.drive(wx, wz, ((k.has('ShiftLeft') || k.has('ShiftRight') || TC.run) ? 4.0 : 1.7) * analog, h);
    } else { P.drive(0, 0, 0, h); if (G.menu) P.turnTo(G.menu.a.x, G.menu.a.z, h); }
    P.locomotion();
  }
  if(!stay&&!document.hidden)Love.tick(love(),G.npcs,h,G.menu?.a.id??G.pair?.npc.id);
  if(G.clock>=nextCheck){nextCheck=G.clock+.5;islandTick()}
  const story=gossipBook().event;
  // NPCs
  for (const a of G.npcs) {
    Soc.tickNpc(a.st, a.npc.baseMood || 0, h);
    if (a.lock) { lockStep(a, h); continue; }
    if (G.menu && G.menu.a === a) { a.drive(0, 0, 0, h); a.turnTo(P.x, P.z, h); a.locomotion(); continue; }
    if(!stay&&!G.menu&&!G.pair&&story?.to===a.id&&!a.anim){
      const d=distanceTo(a);
      if(d<1.85 || (G.save.gameTime-story.at<16 && d<18)){
        a.drive(P.x-a.x,P.z-a.z,d<1.85?0:1.55,h);
        if(d<1.85)a.turnTo(P.x,P.z,h);
        a.locomotion();continue;
      }
    }
    if (a.state === 'idle') { a.drive(0, 0, 0, h); a.timer -= h; if (a.timer <= 0) { const an = Math.random() * 6.28, r = 1.5 + Math.random() * a.npc.radius, tx = a.home[0] + Math.sin(an) * r, tz = a.home[1] + Math.cos(an) * r; if (!world.blocked(tx, tz, 0.4) && groundY(tx, tz) > -0.15) { a.target = [tx, tz]; a.state = 'walk'; a.stuck = 0; } else a.timer = 0.3; } }
    else { const dx = a.target[0] - a.x, dz = a.target[1] - a.z, d = Math.hypot(dx, dz); a.drive(dx, dz, 1.15, h); a.stuck += a.speed < 0.2 ? h : -a.stuck; if (d < 0.35 || a.stuck > 1.2) { a.state = 'idle'; a.timer = 2 + Math.random() * 5; } }
    a.locomotion();
  }
  // separation
  const acts = G.actors; for (let i = 0; i < acts.length; i++) for (let j = i + 1; j < acts.length; j++) {
    const A = acts[i], B = acts[j]; if (A.lock || B.lock) continue; const dx = B.x - A.x, dz = B.z - A.z, d = Math.hypot(dx, dz), m = 0.6;
    if (d < m && d > 1e-4) { const p = (m - d) / 2, ux = dx / d, uz = dz / d; A.x -= ux * p; A.z -= uz * p; B.x += ux * p; B.z += uz * p; A.sync(); B.sync(); }
  }
  const duet=G.pair?.it.duet ? G.pair : null;
  if(duet){
    releaseDuet(duet);
    for(const a of [P,duet.npc]){
      a.ch.mixer.update(h);
      a.ch.root.updateMatrixWorld(true);
    }
    poseDuet(duet,P,G.clock);
    for(const a of [P,duet.npc]){
      a.ch.root.updateMatrixWorld(true);
      a.ch.springs.step(h);
    }
  }
  for (const a of acts) if (a.ch.springs && !(duet && (a===P||a===duet.npc))) a.ch.fixedStep(h);
}

// ---------- camera ----------
const _ray = new THREE.Raycaster(), _dir = new THREE.Vector3(), _o = new THREE.Vector3();
function cameraHint(view) {
  const button=$('pair-camera');
  button.textContent=view.free?'Recenter':'Free Cam';
  button.setAttribute('aria-pressed',String(!!view.free));
  $('pairbar').querySelector('small').textContent=TC.visible
    ? (view.free?'Drag to look · Two fingers to pan · Pinch to move':'Drag to orbit · Pinch to zoom · Two fingers to lift')
    : (view.free?'Drag to look · Shift-drag to pan · Scroll to move':'Drag to orbit · Scroll to zoom');
}
function toggleCamera(view) {
  if(view.free) {
    view.free=null;
    view.lift=0;
  } else {
    // Start exactly where orbit left the lens, including floor corrections.
    const back=camera.position.clone().sub(G.cam.t).normalize();
    view.free={pos:camera.position.clone(),yaw:Math.atan2(back.x,back.z),
      pitch:Math.asin(back.y),focus:camera.position.distanceTo(G.cam.t)};
  }
  cameraHint(view);
}
function translateFree(f,right,up,forward) {
  const x=Math.sin(f.yaw), z=Math.cos(f.yaw), cp=Math.cos(f.pitch), sp=Math.sin(f.pitch);
  f.pos.x+=right*z-x*(up*sp+forward*cp);
  f.pos.y+=up*cp-forward*sp;
  f.pos.z-=right*x+z*(up*sp+forward*cp);
}
const torsoMid=new THREE.Vector3(), jointPos=new THREE.Vector3(), freeAim=new THREE.Vector3();
function pairFocus(pair) {
  torsoMid.set(0,0,0);
  for(const actor of [G.player,pair.npc]) {
    const bones=actor.ch.roles;
    const chest=bones.spine2||bones.spine1||bones.neck||bones.head;
    if(!bones.hips||!chest) {
      torsoMid.addScaledVector(jointPos.set(actor.x,groundY(actor.x,actor.z)+1.1,actor.z),.5);
      continue;
    }
    torsoMid.addScaledVector(bones.hips.getWorldPosition(jointPos),.2);
    torsoMid.addScaledVector(chest.getWorldPosition(jointPos),.3);
  }
  return torsoMid;
}
function updateCamera(dt) {
  const P = G.player, c = G.cam; let tx = P.x, tz = P.z, ty = groundY(P.x, P.z) + 1.35;
  if (G.pair) { 
    const v=G.pair.view, f=v.free;
    if(f) {
      const step=dt*1.8, held=k=>Number(G.keys.has(k));
      translateFree(f,step*(held('KeyD')-held('KeyA')),0,step*(held('KeyW')-held('KeyS')));
      if(stay){f.pos.x=THREE.MathUtils.clamp(f.pos.x,114.3,125.7);f.pos.z=THREE.MathUtils.clamp(f.pos.z,-5.7,5.7);f.pos.y=Math.min(f.pos.y,4.5)}
      f.pos.y=Math.max(f.pos.y,groundY(f.pos.x,f.pos.z)+.12,world.WATER_Y+.12);
      const cp=Math.cos(f.pitch);
      freeAim.set(Math.sin(f.yaw)*cp,Math.sin(f.pitch),Math.cos(f.yaw)*cp).multiplyScalar(-f.focus).add(f.pos);
      camera.position.copy(f.pos); camera.lookAt(freeAim); G.camHit=false;
      return;
    }
    const target=pairFocus(G.pair);
    tx=target.x; tz=target.z; ty=target.y+v.lift;
  } else if (G.menu) { tx = P.x * 0.6 + G.menu.a.x * 0.4; tz = P.z * 0.6 + G.menu.a.z * 0.4; }
  // Smooth large pose changes and damp small breathing motions.
  const rate=G.pair ? (c.t.distanceToSquared(torsoMid)<.0064 && !G.pair.view.lift ? 1.2 : 5) : 7;
  const k = 1 - Math.exp(-rate * dt); c.t.x += (tx - c.t.x) * k; c.t.y += (ty - c.t.y) * k; c.t.z += (tz - c.t.z) * k;
  if (G.pair) { tx=c.t.x; ty=c.t.y; tz=c.t.z; }
  const want = c.dist * (G.pair ? 1.25 : 1), cp = Math.cos(c.pitch);
  _dir.set(Math.sin(c.yaw) * cp, Math.sin(c.pitch), Math.cos(c.yaw) * cp).normalize();
  // third-person camera collision: cast from the look target towards the camera; stop short of buildings/props
  _o.set(tx, ty, tz); _ray.set(_o, _dir); _ray.far = want + 0.3; const hit = _ray.intersectObjects(world.occluders, false)[0];
  let allowed = hit ? Math.max(0.9, hit.distance - 0.35) : want;
  c.cur = c.cur === undefined ? allowed : (allowed < c.cur ? allowed : c.cur + (allowed - c.cur) * (1 - Math.exp(-4 * dt)));   // snap in, ease out
  const dist = stay?Math.min(c.cur,4.6):c.cur;
  const px = tx + _dir.x * dist, pz = tz + _dir.z * dist; let py = ty + _dir.y * dist;
  const floor = Math.max(groundY(px, pz) + (G.pair ? .12 : .35), world.WATER_Y + (G.pair ? .12 : .25)); if (py < floor) py = floor;
  camera.position.set(stay?THREE.MathUtils.clamp(px,114.25,125.75):px, stay?Math.min(py,4.5):py, stay?THREE.MathUtils.clamp(pz,-5.75,5.75):pz); camera.lookAt(c.t); G.camHit = !!hit;
}
function idleCam() { G.idle = true; }

// ---------- main loop ----------
let last = performance.now(), acc = 0, fpsAcc = 0, fpsN = 0, wt = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const rawDt = (now - last) / 1000, dt = Math.min(0.1, rawDt); last = now; wt += dt; world.update(dt, wt);
  qm.tick(Math.min(rawDt, 1), G.running && !G.paused && !document.hidden);   // real frame time, not the clamped sim step
  TC.setPlaying(G.running && !G.paused && !G.menu && !G.pair && $('emotes').classList.contains('hidden'));
  if (!G.running) { camera.position.set(Math.sin(wt * 0.1) * 30, 6, 30 + Math.cos(wt * 0.1) * 10); camera.lookAt(0, 1.5, 0); pipe.setDof(false); world.updateSun(camera.position.clone().setY(0)); pipe.render(dt); return; }
  fpsAcc += dt; fpsN++; if (fpsAcc > 0.5) { partyHud(); G.fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; if (DEBUG) $('hud-fps').textContent = G.fps.toFixed(0) + ' fps'; }
  if (!G.paused) {
    acc += dt; let n = 0; while (acc >= H && n < 20) { stepFixed(H); acc -= H; n++; } if (n === 20) acc = 0;
    for (const a of G.actors) { if (!a.ch.springs) a.ch.frameStep(dt); }
    if (toastT > 0 && (toastT -= dt) <= 0) hide('toast');
  }
  updateCamera(dt); world.updateSun(G.player.pos);
  for (const a of G.actors) { if (!G.paused) a.ch.guard(); a.ch.faceStep(G.paused ? 0 : dt, camera.position); }
  // shell spin + prompt
  for (const m of world.shells) if (m.visible) m.rotation.y += dt * 1.5;
  const t = G.menu || G.pair || G.paused ? null : nearest(), pr = $('prompt');
  if (t) { pr.innerHTML = (TC.visible ? '' : '<kbd>E</kbd> ') + (t.kind==='hotel'?'Enter '+t.hotel.name+' Hotel':t.kind === 'npc' ? 'Talk to ' + t.a.name : (tokyo?'Pick up gem':'Pick up shell')); show('prompt'); } else hide('prompt');
  updatePairProp(); updateTags(); pipe.setDof(!!(G.menu || G.pair), G.pair?.view.free ? freeAim : G.cam.t); pipe.render(dt);
  if (G.running && Math.floor(G.save.gameTime) % 5 === 0 && !G.saved5) { G.saved5 = true; persist(); } else if (Math.floor(G.save.gameTime) % 5 !== 0) G.saved5 = false;
}

// ---------- debug / test hooks ----------
window.__game = {
  state: () => ({ running: G.running, paused: G.paused, player: G.player && { id: G.player.id, x: +G.player.x.toFixed(2), z: +G.player.z.toFixed(2), heading: +G.player.heading.toFixed(2), speed: +G.player.speed.toFixed(2), clip: G.player.ch.curName },
    npcs: G.npcs.map(a => ({ id: a.id, name: a.name, x: +a.x.toFixed(2), z: +a.z.toFixed(2), charm: a.st.charm, mood: Math.round(a.st.mood), clip: a.ch.curName, lock: !!a.lock })),
    privateRoom: stay?.hotel.name??null, menu: G.menu ? G.menu.a.id : null, cam: { x: +camera.position.x.toFixed(2), y: +camera.position.y.toFixed(2), z: +camera.position.z.toFixed(2), dist: +(G.cam.cur ?? 0).toFixed(2), want: G.cam.dist, hit: !!G.camHit }, pair: G.pair ? G.pair.it.id : null, gifts: G.save.gifts, fps: +G.fps.toFixed(1), gameTime: +G.save.gameTime.toFixed(1), quality: qm.info(), touchUI: TC.visible, passport: passportView(G.save, G.npcs.length, world.shells.length) }),
  quality: () => qm.info(),
  jiggle: () => { const s = G.player?.ch.springs; if (!s) return null; return { n: s.springs.length, strength: s.strength, bones: s.springs.map(b => ({ n: b.bone.name, swing: +b.maxSwing.toFixed(2), dev: +(b.bone.quaternion.angleTo(b.restQ) * 57.2958).toFixed(2) })) }; },
  resetSwing: () => { for (const b of G.player?.ch.springs?.springs || []) b.maxSwing = 0; },
  setJiggle: setJiggle,
  roster: () => G.roster.characters.map(c => c.id),
  cfg: () => G.cfg,
};
if (DEBUG) Object.assign(window.__game, {
  teleport: (x, z, heading) => { const P = G.player; P.x = x; P.z = z; if (heading !== undefined) P.heading = heading; P.sync(); P.ch.root.updateMatrixWorld(true); P.ch.springs?.reset(); G.cam.t.set(x, groundY(x, z) + 1.35, z); G.cam.cur = undefined; },
  npcTo: (id, x, z) => { const a = G.npcs.find(n => n.id === id); a.x = x; a.z = z; a.state = 'idle'; a.timer = 60; a.sync(); },
  setCharm: (id, v) => { const a = G.npcs.find(n => n.id === id); a.st.charm = v; persist(); },
  setCam: (yaw, pitch, dist) => { Object.assign(G.cam, { yaw, pitch, dist }); },
  playerClip: (n, opt) => G.player.ch.play(n, opt), get G() { return G; },
  setQuality: m => { qm.setMode(m); return qm.info(); }, touch: () => ({ active: TC.active, x: TC.x, y: TC.y, run: TC.run, visible: TC.visible }),
});
boot().catch(e => { console.error(e); document.body.insertAdjacentHTML('beforeend', '<pre style="position:fixed;top:0;color:#f88;z-index:99">' + e.stack + '</pre>'); });
