// Checks: intimate-only clips never appear in emote lists; there is NO gender gating - every player + every NPC can use both Lotus entries
// (default roles and swapped roles) once charm >= 75, and the 75 charm requirement still applies.
import { launch, startAs, sleep } from './lib.mjs';
let fails = 0; const check = (ok, msg, extra) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? ' ' + JSON.stringify(extra) : '')); if (!ok) fails++; };
const ALL = ['rose', 'michelle', 'jade', 'alex', 'marcus', 'nia'];
for (const player of ALL) {
  const { browser, page, errors } = await launch({ width: 900, height: 560 });
  await startAs(page, player);
  const G = (fn, ...a) => page.evaluate(([fn, a]) => window.__game[fn](...a), [fn, a]);
  await page.keyboard.press('KeyT'); await sleep(400);
  const emotes = await page.$$eval('#emotes button', b => b.map(x => x.innerText.replace(/\s+/g, ' ')));
  await page.keyboard.press('KeyT');
  check(!emotes.some(e => /lotus/i.test(e)), player + ': emote list has no lotus clips', emotes);
  const genders = Object.fromEntries(await page.evaluate(() => window.__game.G.roster.characters.map(c => [c.id, c.gender])));
  for (const npc of ALL.filter(x => x !== player)) {
    for (const o of ALL.filter(x => x !== player && x !== npc)) await G('npcTo', o, 30, 30);   // keep other NPCs away so E targets this one
    await G('teleport', 0, 4, 0); await G('npcTo', npc, 0, 5.2); await G('setCharm', npc, 100); await sleep(700);
    await page.keyboard.press('KeyE'); await page.waitForSelector('#menu', { state: 'visible' }); await page.click('#menu button[data-act=__intimate]'); await sleep(250);
    const items = await page.$$eval('#menu button[data-act^=lotus]', b => b.map(x => ({ id: x.dataset.act, disabled: x.disabled, text: x.innerText.replace(/\s+/g, ' ') })));
    const tag = player + ' + ' + npc + ' (' + genders[player] + '/' + genders[npc] + ')';
    check(items.length === 2 && items.some(i => i.id === 'lotus') && items.some(i => i.id === 'lotus_swap'), tag + ': both Lotus entries listed', items.map(i => i.id));
    check(items.every(i => !i.disabled), tag + ': both Lotus entries enabled at charm 100 (no gender gating)', items);
    check(!items.some(i => /female|\bmale\b|needs to be/i.test(i.text)), tag + ': no gender wording in the menu', items.map(i => i.text));
    await page.keyboard.press('Escape'); await sleep(300);
    // charm 70: still locked by the 75 requirement
    await G('setCharm', npc, 70); await sleep(300);
    await page.keyboard.press('KeyE'); await page.waitForSelector('#menu', { state: 'visible' }); await page.click('#menu button[data-act=__intimate]'); await sleep(250);
    const low = await page.$$eval('#menu button[data-act^=lotus]', b => b.map(x => ({ disabled: x.disabled, text: x.innerText.replace(/\s+/g, ' ') })));
    check(low.length === 2 && low.every(i => i.disabled && /needs charm 75/.test(i.text)), tag + ': both Lotus entries locked below charm 75', low);
    await page.keyboard.press('Escape'); await sleep(300);
  }
  check(errors.length === 0, player + ': no console errors', errors.slice(0, 2));
  await browser.close();
}
console.log(fails ? 'FAILED ' + fails : 'ALL PASS'); process.exit(fails ? 1 : 0);
