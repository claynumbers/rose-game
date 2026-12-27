import { launch, startAs, sleep, st } from './lib.mjs';
for (const q of ['low', 'high', 'ultra']) {
  const { browser, page, errors } = await launch({ width: 900, height: 560 });
  const got = new Map();
  page.on('response', async r => { try { const u = new URL(r.url()); if (u.pathname.startsWith('/@') || u.pathname.includes('node_modules/.vite')) { const b = await r.body(); got.set(u.pathname, { wire: b.length, enc: 'dev' }); return; } const h = await r.allHeaders(); const len = h['content-length'] ? +h['content-length'] : (await r.body()).length; got.set(u.pathname, { wire: len, enc: h['content-encoding'] || '-' }); } catch {} });
  await startAs(page, 'rose', '?debug=1&seed=7&q=' + q); await sleep(8000);
  let sum = 0; const env = []; for (const [p, v] of got) { sum += v.wire; if (p.includes('/env/')) env.push(p.split('/').slice(2, 4).join('/')); }
  const grp = {}; for (const [p, v] of got) { const k = p.startsWith('/env/tex') ? p.split('/').slice(0, 4).join('/') : p.startsWith('/env/') ? '/env/' + p.split('/')[2] : p.startsWith('/characters') || p.startsWith('/models') ? 'characters+models' : p.startsWith('/src') || p.startsWith('/node_modules') || p === '/' ? 'code' : 'other'; grp[k] = (grp[k] || 0) + v.wire; }
  const s = await st(page);
  console.log(q, 'tier', s.quality.tier, 'requests', got.size, 'total MB', (sum / 1e6).toFixed(2), JSON.stringify(Object.fromEntries(Object.entries(grp).map(([k, v]) => [k, +(v / 1e6).toFixed(2)]))), 'env tex sets:', [...new Set(env.filter(e => e.startsWith('tex')))].join(','), 'hdri:', env.some(e => e.startsWith('hdri')), 'errors', errors.length);
  await browser.close();
}
