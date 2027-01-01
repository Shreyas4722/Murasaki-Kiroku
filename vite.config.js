import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

const at = p => fileURLToPath(new URL('./src/' + p, import.meta.url));

// The key ends up in the public website, so refuse one that bypasses the access rules.
function checkKey(key = '') {
  let role = ''; try { role = JSON.parse(atob(key.split('.')[1])).role; } catch {}
  if (key.startsWith('sb_secret_') || role === 'service_role') throw new Error('VITE_SUPABASE_PUBLISHABLE_KEY holds a secret key. Use the publishable (or anon) key, and replace the secret one in Supabase.');
}

export default defineConfig(({ mode, command }) => {
  const artifact = mode === 'artifact', env = loadEnv(mode, process.cwd(), 'VITE_');
  if (!artifact) checkKey(env.VITE_SUPABASE_PUBLISHABLE_KEY);
  const api = env.VITE_SUPABASE_URL ? new URL(env.VITE_SUPABASE_URL).origin : '';
  const csp = ["default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self' data:", `connect-src 'self' ${api} ${api.replace(/^http/, 'ws')}`.trim(), "frame-src https://www.youtube-nocookie.com", "object-src 'none'", "base-uri 'none'", "form-action 'self'"].join('; ');
  const page = { name: 'page', enforce: 'post', transformIndexHtml: h =>
    artifact ? h.replace(/type="module" crossorigin/g, 'defer').replace(/ crossorigin/g, '')
      : command === 'build' ? h.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n<link rel="manifest" href="./app.webmanifest">\n<link rel="icon" href="./icon-192.png" type="image/png" sizes="192x192">\n<link rel="icon" href="./flower.svg" type="image/svg+xml" sizes="any">\n<link rel="apple-touch-icon" href="./icon-180.png">\n<meta name="apple-mobile-web-app-title" content="Kiroku">\n<meta http-equiv="Content-Security-Policy" content="${csp}">\n<meta name="referrer" content="strict-origin-when-cross-origin">`) : h };
  const kind = artifact ? 'artifact' : 'web';
  return {
    base: './', publicDir: artifact ? false : 'public', plugins: [react(), page],
    resolve: { alias: { '#root': at(`Root.${kind}.jsx`), '#three': at(`three.${kind}.js`) } },
    // The Claude page needs one plain script with its fonts inside it.
    build: artifact ? { outDir: 'dist-artifact', assetsInlineLimit: 1e6, modulePreload: false, cssCodeSplit: false, chunkSizeWarningLimit: 2000, rollupOptions: { output: { format: 'iife', inlineDynamicImports: true, entryFileNames: 'app.js', assetFileNames: 'app[extname]' } } }
      : { chunkSizeWarningLimit: 2000 },
  };
});
