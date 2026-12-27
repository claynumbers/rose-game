// Device-tier detection + quality presets + adaptive (fps-driven) quality scaling with hysteresis.
// Presets: low / medium / high / ultra. Manual override (pause menu or ?q=low|medium|high|ultra) disables adaptation.
export const TIERS = ['low', 'medium', 'high', 'ultra'];
export const PRESETS = {
  //          pixel-ratio cap, shadows (map size, half-extent m, soft radius), post: composer?, ao, bloom, smaa, dof, grass density, water detail, anisotropy, texture set
  low:    { pr: 1.0,  shadow: { size: 1024, extent: 13, radius: 1 }, post: false, ao: 0, bloom: false, smaa: false, dof: false, grass: 0.0,  water: 0, aniso: 1,  tex: 'lo', hdri: false, clouds: 1, palmsShadow: false, cloth: 0 },
  medium: { pr: 1.25, shadow: { size: 2048, extent: 18, radius: 2 }, post: true,  ao: 0, bloom: true,  smaa: true,  dof: false, grass: 0.45, water: 1, aniso: 4,  tex: 'hi', hdri: true,  clouds: 2, palmsShadow: true, cloth: 0.5 },
  high:   { pr: 1.5,  shadow: { size: 2048, extent: 24, radius: 3 }, post: true,  ao: 1, bloom: true,  smaa: true,  dof: true,  grass: 0.8,  water: 2, aniso: 8,  tex: 'hi', hdri: true,  clouds: 2, palmsShadow: true, cloth: 1 },
  ultra:  { pr: 2.0,  shadow: { size: 4096, extent: 30, radius: 3 }, post: true,  ao: 2, bloom: true,  smaa: true,  dof: true,  grass: 1.0,  water: 2, aniso: 16, tex: 'hi', hdri: true,  clouds: 3, palmsShadow: true, cloth: 1 },
};
const QKEY = 'rosegame.quality';

// ---- startup detection ----
export function detectDevice(src) {
  let gl = src && src.getContext ? src.getContext() : src, probe = null; let gpu = '';
  if (!gl) { probe = document.createElement('canvas'); gl = probe.getContext('webgl2') || probe.getContext('webgl'); }
  try { const ext = gl.getExtension('WEBGL_debug_renderer_info'); gpu = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)); } catch { gpu = ''; }
  if (probe && gl) { try { gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch {} }
  const ua = navigator.userAgent || '';
  const touch = (navigator.maxTouchPoints || 0) > 0, coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const mobileUA = /Android|iPhone|iPad|iPod|Mobile|Silk|Kindle/i.test(ua) || (/Macintosh/.test(ua) && touch);   // iPadOS reports Macintosh
  const mobile = mobileUA || (coarse && Math.min(screen.width, screen.height) < 900);
  const mem = navigator.deviceMemory || 0, cores = navigator.hardwareConcurrency || 0;
  const dpr = devicePixelRatio || 1, px = screen.width * screen.height * dpr * dpr;
  const g = gpu.toLowerCase(); let tier, why = [];
  if (/swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic/.test(g)) { tier = 'low'; why.push('software renderer'); }
  else if (mobile) {
    if (/apple gpu|apple a1[5-9]|apple m/.test(g) || /adreno \(tm\) (7\d\d|6[4-9]\d)|adreno.*(7\d\d|6[4-9]\d)|mali-g(7[1-9]|[89]\d|6[1-9]\d|7[0-9]\d)|immortalis|xclipse/.test(g)) tier = 'medium';
    else tier = 'low';
    why.push('mobile');
  } else {
    if (/rtx|radeon rx [5-9]\d{3}|rx [67]\d{3}|radeon pro w|geforce gtx 1[0-6]\d\d|gtx 16|arc a|apple m[1-9] (pro|max|ultra)/.test(g)) tier = 'ultra';
    else if (/apple m\d|apple gpu|radeon rx|geforce gtx (9\d\d|10\d\d)|radeon pro [5-9]\d{2}|iris\(r\) xe|iris xe|radeon(\(tm\))? graphics|radeon 7\d0m|780m|680m/.test(g)) tier = 'high';
    else if (/intel.*(hd graphics (2000|2500|3000|4000)|hd graphics$|gma)|geforce (gt|gtx) [1-7]\d\d|geforce 9\d\d|radeon hd [2-7]\d{3}|mali|powervr/.test(g)) { tier = 'low'; why.push('older GPU'); }
    else if (/intel/.test(g)) tier = 'medium';
    else tier = 'medium';
  }
  // memory / CPU caps (deviceMemory is Chrome-only; missing = no cap)
  const cap = (t, r) => { if (TIERS.indexOf(tier) > TIERS.indexOf(t)) { tier = t; why.push(r); } };
  if (mem && mem <= 2) cap('low', 'deviceMemory ' + mem + ' GB'); else if (mem && mem <= 4) cap('medium', 'deviceMemory ' + mem + ' GB');
  if (cores && cores <= 2) cap('low', cores + ' cores'); else if (cores && cores <= 4) cap(mobile ? 'low' : 'medium', cores + ' cores');
  // huge screens with a mid GPU: one tier lower so the pixel count stays sane
  if (px > 8.5e6 && tier === 'high' && !/rtx|rx [67]\d{3}|m\d (max|ultra)/.test(g)) cap('medium', 'very high resolution');
  return { tier, gpu, mobile, touch: touch || coarse, mem, cores, dpr, why: why.join(', ') };
}

// ---- adaptive controller ----
// Ladder of (tier, resolution scale). We step resolution first, then features (tier), and back up with hysteresis.
const LADDER = [['ultra', 1], ['high', 1], ['high', 0.85], ['medium', 1], ['medium', 0.85], ['low', 1], ['low', 0.82], ['low', 0.68]];
export class QualityManager {
  constructor({ device, store, apply, forced }) {
    this.store = store; this.apply = apply;
    this.device = device;
    let saved = null; try { saved = JSON.parse(store.getItem(QKEY) || 'null'); } catch { saved = null; }
    this.mode = forced || (saved && (saved.mode === 'auto' || TIERS.includes(saved.mode)) ? saved.mode : 'auto');   // 'auto' or a tier
    this.persistMode = !forced;
    this.idx = LADDER.findIndex(l => l[0] === this.device.tier && l[1] === 1);
    this.samples = []; this.badWins = 0; this.goodWins = 0; this.cooldown = 4; this.history = [];
    this.winT = 0; this.winN = 0; this.ceiling = this.idx;   // never auto-climb above the detected tier
  }
  get tier() { return this.mode === 'auto' ? LADDER[this.idx][0] : this.mode; }
  get resScale() { return this.mode === 'auto' ? LADDER[this.idx][1] : 1; }
  get preset() { return PRESETS[this.tier]; }
  set(log = true) { this.apply(this.tier, this.preset, this.resScale); if (log) this.history.push({ t: +(performance.now() / 1000).toFixed(1), tier: this.tier, res: this.resScale }); }
  setMode(m) { this.mode = m; if (m === 'auto') { this.idx = this.ceiling; this.cooldown = 4; this.badWins = this.goodWins = 0; } if (this.persistMode) this.store.setItem(QKEY, JSON.stringify({ mode: m })); this.set(); }
  cycle() { const order = ['auto', ...TIERS]; this.setMode(order[(order.indexOf(this.mode) + 1) % order.length]); }
  label() { return this.mode === 'auto' ? 'Auto (' + this.tier + (this.resScale < 1 ? ' ' + Math.round(this.resScale * 100) + '%' : '') + ')' : this.tier[0].toUpperCase() + this.tier.slice(1); }
  // call every frame with the real frame time (s); active=false while hidden/loading so those frames don't count
  tick(dt, active = true) {
    if (this.mode !== 'auto' || !active || dt <= 0) return;
    if (this.cooldown > 0) { this.cooldown -= dt; return; }
    this.winT += dt; this.winN++;
    if (this.winT < 2) return;
    const fps = this.winN / this.winT; this.winT = 0; this.winN = 0; this.lastFps = fps;
    if (fps < 40) { this.badWins++; this.goodWins = 0; } else if (fps > 57) { this.goodWins++; this.badWins = 0; } else { this.badWins = 0; this.goodWins = 0; }
    // down fast (2 bad windows = 4 s, or 1 if really bad), up slow (5 good windows = 10 s) -> no flicker
    if ((this.badWins >= 2 || fps < 22) && this.idx < LADDER.length - 1) { this.idx++; this.badWins = 0; this.cooldown = 3; this.set(); }
    else if (this.goodWins >= 5 && this.idx > this.ceiling) { this.idx--; this.goodWins = 0; this.cooldown = 6; this.set(); }
  }
  info() { return { mode: this.mode, tier: this.tier, res: this.resScale, detected: this.device.tier, why: this.device.why, gpu: this.device.gpu, mobile: this.device.mobile, touch: this.device.touch, history: this.history.slice(-8), fps: this.lastFps ? +this.lastFps.toFixed(1) : null }; }
}
