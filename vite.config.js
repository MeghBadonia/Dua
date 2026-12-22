import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';

// Production only: the page may talk to nothing except its own files and the pairing service.
const CSP = "default-src 'self'; connect-src 'self' blob: https://0.peerjs.com wss://0.peerjs.com; img-src 'self' blob: data:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'none'";
const csp = { name: 'csp', apply: 'build', transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }] };

// base './' makes the build work at https://USER.github.io/REPO/
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), csp],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
});
