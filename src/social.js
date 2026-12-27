// Pure social/charm logic (no DOM, no three.js) so it can be unit-tested in node. State is JSON-serialisable.
export const SAVE_KEY = 'rosegame.save.v1';
export function mulberry32(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function newSave() { return { v: 1, player: null, gifts: 5, gameTime: 0, shells: [], npcs: {} }; }
export function loadSave(storage) { try { const s = JSON.parse(storage.getItem(SAVE_KEY)); if (s && s.v === 1) return s; } catch {} return newSave(); }
export function writeSave(storage, save) { try { storage.setItem(SAVE_KEY, JSON.stringify(save)); } catch {} }

export function npcState(save, id, baseMood = 0) { return (save.npcs[id] ??= { charm: 0, mood: baseMood, cd: {}, met: false, unlockedSeen: false }); }
export function moodInfo(cfg, mood) { return cfg.moods.find(m => mood >= m.min) || cfg.moods[cfg.moods.length - 1]; }
export function cooldownLeft(st, actionId, now) { return Math.max(0, (st.cd[actionId] || 0) - now); }

// probability of success for a social action
export function chanceOf(act, st, personality, cfg) {
  let p = act.baseChance + clamp(st.mood / 100, -1, 1) * 0.25 + (personality?.bias?.[act.id] || 0);
  if (act.id === 'flirt') p += clamp(st.charm / 100, 0, 1) * 0.15;
  return clamp(p, 0.05, 0.95);
}
// can the action be used right now? returns null if ok, else a reason string
export function blockReason(act, st, save, now) {
  if (st.charm < (act.minCharm || 0)) return 'needs charm ' + act.minCharm;
  const cd = cooldownLeft(st, act.id, now); if (cd > 0) return 'cooldown ' + Math.ceil(cd) + 's';
  if (act.cost?.gift && save.gifts < act.cost.gift) return 'no gifts left';
  return null;
}
// run an action. rng() in [0,1). returns { ok, text, dCharm, dMood, chance, crossed }
export function runAction(act, st, save, personality, cfg, now, rng, name, luck = false) {
  const why = blockReason(act, st, save, now); if (why) return { ok: false, blocked: why };
  const chance = chanceOf(act, st, personality, cfg), win = luck || rng() < chance;
  const before = st.charm;
  if (act.cost?.gift) save.gifts -= act.cost.gift;
  let dCharm, dMood;
  if (win) { dCharm = Math.round(act.charm[0] + rng() * (act.charm[1] - act.charm[0])); dMood = act.mood; }
  else { dCharm = act.failCharm || 0; dMood = act.failMood || 0; }
  st.charm = clamp(st.charm + dCharm, 0, 100); st.mood = clamp(st.mood + dMood, -100, 100); st.met = true;
  st.cd[act.id] = now + act.cooldown;
  const lines = win ? act.success : act.fail; const text = lines[Math.floor(rng() * lines.length)].replace('{n}', name);
  const crossed = before < cfg.intimateThreshold && st.charm >= cfg.intimateThreshold;
  return { ok: true, win, text, dCharm: st.charm - before, dMood, chance, crossed };
}
export function intimateUnlocked(st, cfg) { return st.charm >= cfg.intimateThreshold; }
export function intimateBlock(act, st, cfg, ctx) {
  if (st.charm < Math.max(cfg.intimateThreshold, act.minCharm || 0)) return 'needs charm ' + Math.max(cfg.intimateThreshold, act.minCharm || 0);
  if (st.mood < cfg.intimateMinMood) return 'not in the mood';
  // No gender restrictions: any two characters can do any intimate interaction, in either role.
  return null;
}
// mood drifts back to the NPC's base mood over time
export function tickNpc(st, base, dt) { const d = base - st.mood, step = Math.sign(d) * Math.min(Math.abs(d), dt * 0.15); st.mood += step; }
