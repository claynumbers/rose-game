import { readFileSync } from 'node:fs';
import { newSave, npcState, runAction, mulberry32, chanceOf, intimateUnlocked, intimateBlock, blockReason, moodInfo, tickNpc } from '../src/social.js';
const cfg = JSON.parse(readFileSync(new URL('../public/data/interactions.json', import.meta.url)));
const roster = JSON.parse(readFileSync(new URL('../public/characters/roster.json', import.meta.url)));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const rng = mulberry32(7), save = newSave(), st = npcState(save, 'michelle', 5), per = roster.characters.find(c => c.id === 'michelle').npc.personality;
let now = 0, crossedAt = -1, n = 0, wins = 0;
while (!intimateUnlocked(st, cfg) && n < 400) {
  const acts = cfg.social.filter(a => !blockReason(a, st, save, now)); n++;
  if (!acts.length) { now += 10; tickNpc(st, 5, 10); if (save.gifts < 5) save.gifts++; continue; }
  const a = acts[Math.floor(rng() * acts.length)], r = runAction(a, st, save, per, cfg, now, rng, 'Michelle');
  if (r.win) wins++; if (r.crossed) crossedAt = n; now += 3;
}
ok(intimateUnlocked(st, cfg), 'charm reaches the intimate threshold with normal play (' + n + ' actions, ' + wins + ' wins, ' + Math.round(now) + 's game time, charm ' + st.charm + ')');
ok(crossedAt > 0, 'crossing flag fired');
ok(chanceOf(cfg.social[0], { charm: 0, mood: -100 }, null, cfg) >= 0.05 && chanceOf(cfg.social[0], { charm: 100, mood: 100 }, null, cfg) <= 0.95, 'chances clamped 5-95%');
ok(blockReason(cfg.social.find(a => a.id === 'flirt'), { charm: 0, mood: 0, cd: {} }, save, 0) !== null, 'flirt locked below its min charm');
ok(intimateBlock(cfg.intimate[0], { charm: 61, mood: -50 }, cfg) === 'not in the mood', 'intimate refused when NPC is upset');
ok(intimateBlock(cfg.intimate[0], { charm: 59, mood: 50 }, cfg) !== null && intimateBlock(cfg.intimate[0], { charm: 60, mood: 50 }, cfg) === null, 'threshold boundary 60');
const s2 = { gifts: 0 }; ok(blockReason(cfg.social.find(a => a.id === 'gift'), { charm: 0, mood: 0, cd: {} }, s2, 0) === 'no gifts left', 'gift needs inventory');
ok(moodInfo(cfg, 70).label === 'Delighted' && moodInfo(cfg, -90).label === 'Upset', 'mood labels');
process.exit(fails ? 1 : 0);
