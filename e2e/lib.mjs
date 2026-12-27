import { chromium } from 'playwright-core';
export const BASE = process.env.BASE || 'http://127.0.0.1:5173/';
export async function launch({ width = 1100, height = 650, video } = {}) {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width, height }, ...(video ? { recordVideo: { dir: video, size: { width, height } } } : {}) });
  const page = await ctx.newPage(); const logs = []; const errors = [];
  page.on('console', m => { logs.push(m.type() + ': ' + m.text()); if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('PAGEERROR ' + e.stack));
  return { browser, ctx, page, logs, errors };
}
export async function startAs(page, id = 'rose', q = '?debug=1') {
  await page.goto(BASE + q); await page.waitForSelector('#age-yes', { state: 'visible', timeout: 30000 });
  await page.click('#age-yes'); await page.waitForSelector('.card'); await page.click('.card[data-id=' + id + ']');
  await page.waitForFunction(() => window.__game.state().running, null, { timeout: 180000 });
}
export const st = page => page.evaluate(() => window.__game.state());
export const sleep = ms => new Promise(r => setTimeout(r, ms));
