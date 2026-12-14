// For local runs (pnpm e2e). The e2e gate uses its own generated config instead and
// serves dist/ with the real _headers, so changes here do not affect the gate.
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests',
  testMatch: /\.spec\.ts$/,
  // Visuel regression kører kun i den pinnede container (scripts/visuel.sh).
  testIgnore: /visuel\//,
  use: { baseURL: 'http://127.0.0.1:4173', locale: 'da-DK' },
  webServer: {
    command: 'pnpm build && pnpm preview --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: false,
  },
});
