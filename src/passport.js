// Island Passport: deterministic, save-compatible progression for social exploration.
const SOCIAL_ACTIONS = new Set(['talk', 'compliment', 'joke']);
export const PASSPORT_TITLES = ['Visitor', 'Beachcomber', 'Island Regular', 'Social Butterfly', 'Island Insider', 'Local Legend'];
const unique = values => [...new Set(Array.isArray(values) ? values.filter(v => typeof v === 'string') : [])];
export function passport(save) {
  const p = save.passport ??= { outings: 0, stamps: 0, met: [], actions: [], shells: Math.min(3, new Set(save.shells || []).size) };
  p.outings = Math.max(0, Math.floor(Number(p.outings) || 0));
  p.stamps = Math.max(0, Math.floor(Number(p.stamps) || 0));
  p.met = unique(p.met); p.actions = unique(p.actions);
  p.shells = Math.max(0, Math.floor(Number(p.shells) || 0));
  return p;
}
export function goals(save, npcCount = 5, shellCount = 8) {
  const p = passport(save);
  return { meets: Math.min(Math.max(0, npcCount), p.outings < 2 ? 2 : 3),
    actions: Math.min(Math.max(0, npcCount) * SOCIAL_ACTIONS.size, p.outings < 2 ? 3 : 4),
    shells: Math.min(Math.max(0, shellCount), 3) };
}
export function passportView(save, npcCount, shellCount) {
  const p = passport(save), g = goals(save, npcCount, shellCount);
  const rank = Math.min(PASSPORT_TITLES.length - 1, Math.floor(p.stamps / 2));
  return { outing: p.outings + 1, stamps: p.stamps, rank: rank + 1, title: PASSPORT_TITLES[rank],
    progress: [Math.min(p.met.length,g.meets), Math.min(p.actions.length,g.actions), Math.min(p.shells,g.shells)], goals: [g.meets,g.actions,g.shells] };
}
export function recordPassport(save, event, npcCount, shellCount) {
  const p = passport(save);
  if (event.type === 'meet' && event.npc && !p.met.includes(event.npc)) p.met.push(event.npc);
  if (event.type === 'social' && event.npc && event.win && SOCIAL_ACTIONS.has(event.action)) {
    const key = event.npc + ':' + event.action;
    if (!p.actions.includes(key)) p.actions.push(key);
  }
  if (event.type === 'shell') p.shells++;
  const g = goals(save, npcCount, shellCount);
  if (!(g.meets || g.actions || g.shells) || p.met.length < g.meets || p.actions.length < g.actions || p.shells < g.shells) return null;
  p.outings++; p.stamps++; p.met = []; p.actions = []; p.shells = 0;
  save.shells = [];
  save.gifts = Math.max(0, Number(save.gifts) || 0) + 2;
  return { stamp: p.stamps, title: passportView(save, npcCount, shellCount).title };
}
