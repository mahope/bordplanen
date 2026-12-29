/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Same policy as public/_headers. frame-ancestors is not allowed in a <meta> CSP,
// so it lives only in _headers. Injected at build time only, because Vite's dev
// server needs inline scripts for hot reload.
const META_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "require-trusted-types-for 'script'",
].join('; ');

function metaCsp(): Plugin {
  return {
    name: 'shipbymorning-meta-csp',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace(
        '<meta charset="UTF-8" />',
        `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${META_CSP}" />`,
      );
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), metaCsp()],
  build: {
    target: 'es2023',
    sourcemap: false,
    // Ny mappe, så en browser, der har gemt et forkert svar under de gamle navne, henter alle filer igen.
    assetsDir: 'assets/2',
    // Never inline scripts or styles into index.html (CSP forbids inline).
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'tests/unit/**/*.test.ts', 'tests/acceptance/**/*.test.ts'],
    // tokens.test.ts læser index.css som tekst (?raw); uden dette giver Vitest en tom streng.
    css: { include: [/index\.css/] },
  },
});
