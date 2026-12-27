import { launch, sleep } from './lib.mjs';
const { browser, page } = await launch({ width: 400, height: 300 });
await page.goto('http://127.0.0.1:5173/?debug=1'); await sleep(1500);
const cands = JSON.parse(process.argv[2]);
const out = await page.evaluate(async (cands) => { const w = await import('/src/world.js'); return cands.map(([x, z]) => { const ring = []; for (let a = 0; a < 12; a++) { const r = 4; ring.push(+w.groundY(x + Math.sin(a/12*6.28) * r, z + Math.cos(a/12*6.28) * r).toFixed(2)); } return { x, z, y: +w.groundY(x, z).toFixed(2), ringMin: Math.min(...ring), ring }; }); }, cands);
for (const o of out) console.log(JSON.stringify(o)); await browser.close();
