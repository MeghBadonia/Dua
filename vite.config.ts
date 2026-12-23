import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';

// Production only. wss: is needed because peers discover each other through public relays.
const CSP = "default-src 'self'; connect-src 'self' blob: wss:; img-src 'self' blob: data:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'none'";
const csp: Plugin = { name: 'csp', apply: 'build', transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }] };

// base './' makes the build work at https://USER.github.io/REPO/
export default defineConfig({
  base: './',
  // libraries go in their own files: they change rarely, so browsers keep them cached between releases
  build: { rolldownOptions: { output: { codeSplitting: { groups: [
    { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
    { name: 'vendor', test: /node_modules/ },
  ] } } } },
  plugins: [react(), tailwindcss(), csp],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
});
