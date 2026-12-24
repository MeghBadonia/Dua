import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';

// Production only. wss: is needed because peers discover each other through public relays.
const CSP = "default-src 'self'; connect-src 'self' blob: wss:; img-src 'self' blob: data:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'none'";
const csp: Plugin = { name: 'csp', apply: 'build', transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }] };

// Offline use: the build lists its own files in the service worker, so every tool opens without a connection.
const offline: Plugin = {
  name: 'offline', apply: 'build', enforce: 'post',
  generateBundle(_, bundle) {
    const pub = path.resolve(import.meta.dirname, 'public'), extra = readdirSync(pub).filter((f) => f !== 'sw.js');
    const hash = createHash('sha256');
    for (const [name, f] of Object.entries(bundle)) hash.update(name).update(f.type === 'chunk' ? f.code : f.source);
    for (const f of extra) hash.update(f).update(readFileSync(path.join(pub, f)));
    const files = ['./', ...Object.keys(bundle).filter((f) => f !== 'index.html' && !f.endsWith('.map')), ...extra];
    const source = readFileSync(path.resolve(import.meta.dirname, 'src/sw.js'), 'utf8').replace("'__VERSION__'", JSON.stringify(hash.digest('hex').slice(0, 12))).replace("['__FILES__']", JSON.stringify(files));
    this.emitFile({ type: 'asset', fileName: 'sw.js', source });
  },
};

// base './' makes the build work at https://USER.github.io/REPO/
export default defineConfig({
  base: './',
  // libraries go in their own files: they change rarely, so browsers keep them cached between releases
  build: { rolldownOptions: { output: { codeSplitting: { groups: [
    { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
    { name: 'vendor', test: /node_modules/ },
  ] } } } },
  plugins: [react(), tailwindcss(), csp, offline],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
});
