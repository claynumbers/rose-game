// Desktop context (no touch emulation): which preset does auto-detection pick here, and what would it pick for real desktop GPUs (fake GL strings, desktop UA)?
import { launch, startAs, st, sleep } from './lib.mjs';
const { browser, page, errors } = await launch({ width: 1280, height: 720 });
await startAs(page, 'rose', '?debug=1'); await sleep(1500);
console.log('DESKTOP CONTEXT quality:', JSON.stringify((await st(page)).quality));
const table = await page.evaluate(async () => {
  const { detectDevice } = await import('/src/quality.js');
  const fake = g => ({ getExtension: () => ({ UNMASKED_RENDERER_WEBGL: 1 }), getParameter: () => g });
  return ['ANGLE (Intel Inc., Intel(R) HD Graphics 4000 OpenGL Engine, OpenGL 4.1)', 'ANGLE (NVIDIA, NVIDIA GeForce GT 650M OpenGL Engine)', 'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0)', 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11)', 'ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)', 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0)', 'ANGLE (AMD, AMD Radeon RX 6700 XT Direct3D11)'].map(g => { const d = detectDevice(fake(g)); return [g, d.tier, d.mobile, d.why]; });
});
for (const r of table) console.log('  ', JSON.stringify(r));
console.log('errors', errors.length); await browser.close();
