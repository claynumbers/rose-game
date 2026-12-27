// Hosted visual check: logs in with env credentials, starts as Rose, captures the beach camera spot to media/aaa/hosted-after.png (+ Low).
import { chromium } from 'playwright-core';
const SITE = process.env.HOSTED_URL || 'https://138-197-108-128.sslip.io/';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = []; let reqs = [];
for (const [q, name] of [['high', 'hosted-after.png'], ['low', 'hosted-after-low.png']]) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, httpCredentials: { username: 'player', password: process.env.GAME_PASSWORD } });
  const page = await ctx.newPage(); reqs = [];
  page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('response', r => { if (r.url().includes('/env/')) reqs.push(r.status() + ' ' + r.url()); });
  await page.goto(SITE + '?debug=1&seed=7&q=' + q); await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.click('#age-yes'); await page.waitForSelector('.card'); await page.click('.card[data-id=rose]');
  await page.waitForFunction(() => window.__game.state().running, null, { timeout: 300000 });
  await page.evaluate(() => { window.__game.teleport(0, 24, 0); window.__game.setCam(Math.PI + 0.45, 0.16, 4.5); });
  await page.waitForTimeout(6000);
  await page.screenshot({ path: '/workspace/rose-game/media/aaa/' + name });
  const s = await page.evaluate(() => window.__game.state());
  console.log(q, 'quality', JSON.stringify({ mode: s.quality.mode, tier: s.quality.tier }), 'env requests', reqs.length, 'non-200', reqs.filter(x => !x.startsWith('200')).length, 'hdri', reqs.some(x => x.includes('/hdri/')), 'tex', [...new Set(reqs.filter(x => x.includes('/tex/')).map(x => x.split('/tex/')[1].split('/')[0]))].join(','));
  await ctx.close();
}
console.log('errors', errors.length, JSON.stringify(errors.slice(0, 3))); await browser.close();
