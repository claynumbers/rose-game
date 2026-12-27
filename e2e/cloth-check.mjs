// Cloth inactive check (Veronica, the only cloth character, was held back Dec 14). The old Veronica sleeve test is kept as e2e/cloth-check-veronica.mjs.
// Checks: Veronica is not offered/loaded, no actor has a cloth system, quality switching doesn't error, no console errors.
import { launch, startAs, sleep } from './lib.mjs';
let fails = 0; const check = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (x !== undefined ? '  ' + JSON.stringify(x) : '')); if (!c) fails++; };
for (const [tier, as] of [['high', 'rose'], ['low', 'fiona'], ['medium', 'bianca']]) {
  const { browser, page, errors } = await launch({ width: 800, height: 500 });
  await startAs(page, as, '?debug=1&q=' + tier); await sleep(2500);
  const tag = as + ' q=' + tier;
  const cards = await page.evaluate(() => [...document.querySelectorAll('.card')].map(c => c.dataset.id));
  check(!cards.includes('veronica'), tag + ': Veronica not in character select', cards);
  const info = await page.evaluate(() => { const g = window.__game.G; return g.actors.map(a => [a.id, !!a.ch.cloth]); });
  check(!info.some(([id]) => id === 'veronica'), tag + ': Veronica not spawned', info.map(x => x[0]));
  check(info.every(([, c]) => !c), tag + ': no actor has cloth attached', info);
  for (const q of ['low', 'ultra', 'medium', 'high']) { await page.evaluate(q => window.__game.setQuality(q), q); await sleep(500); }
  check(errors.length === 0, tag + ': no console errors after quality switches', errors.slice(0, 3)); await browser.close();
}
console.log(fails ? 'FAILED ' + fails : 'ALL PASS'); process.exit(fails ? 1 : 0);
