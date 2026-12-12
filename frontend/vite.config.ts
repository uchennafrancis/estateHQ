import { readFileSync } from 'node:fs';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// Same origin in development and production, so the session cookie behaves identically.
const proxy = { '/api': 'http://127.0.0.1:8000' };

/** `vite preview` applies the live site's own policy, so a blocked resource shows up before launch. */
function productionPolicy(): Record<string, string> {
  const caddyfile = readFileSync(new URL('../deploy/Caddyfile', import.meta.url), 'utf8');
  const policy = /Content-Security-Policy "([^"]+)"/.exec(caddyfile)?.[1];
  if (!policy) throw new Error('deploy/Caddyfile has no Content-Security-Policy');
  return { 'Content-Security-Policy': policy.replaceAll('{$PHOTO_ORIGIN}', '') };
}

export default defineConfig(({ isPreview }) => ({
  plugins: [react(), tailwindcss()],
  // Inlined files become data: URLs, which the content policy blocks.
  build: { assetsInlineLimit: 0 },
  // GitHub Codespaces serves the dev server from https://<name>-5173.app.github.dev.
  server: { port: 5173, strictPort: true, proxy, allowedHosts: ['.app.github.dev'] },
  preview: { port: 4173, strictPort: true, proxy, headers: isPreview ? productionPolicy() : {} },
  test: { environment: 'jsdom', globals: true, include: ['tests/**/*.test.{ts,tsx}'] }
}));
