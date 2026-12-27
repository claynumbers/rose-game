import { defineConfig } from 'vite';
// Source lives in src/ + public/; the production bundle goes to build-output/ (rebuildable, not a source folder).
export default defineConfig({ server: { host: '127.0.0.1', port: 5173, strictPort: true }, build: { outDir: 'build-output', chunkSizeWarningLimit: 2000 } });
