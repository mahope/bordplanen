// Visuel regression af rammen (nr. 14 i fabrik-repoets docs/25-nye-ting.md).
// Køres kun i Playwrights officielle image, pinnet på digest (scripts/visuel.sh og
// Forgejo-CI'en), så baselines og tjek laves med samme browser, fonte og rendering.
// Uden for containeren ville hver maskine give sine egne pixels.
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/visuel',
  testMatch: /\.spec\.ts$/,
  snapshotPathTemplate: '{testDir}/baselines/{arg}-{projectName}{ext}',
  retries: 0,
  workers: 2,
  reporter: [['list']],
  expect: {
    toHaveScreenshot: { animations: 'disabled', caret: 'hide', scale: 'css', maxDiffPixels: 0 },
  },
  use: { baseURL: 'http://127.0.0.1:4174', locale: 'da-DK', timezoneId: 'Europe/Copenhagen' },
  projects: [
    { name: 'desktop-lys', use: { viewport: { width: 1280, height: 800 }, colorScheme: 'light' } },
    { name: 'desktop-moerk', use: { viewport: { width: 1280, height: 800 }, colorScheme: 'dark' } },
    { name: 'mobil-lys', use: { viewport: { width: 390, height: 844 }, colorScheme: 'light', isMobile: true, hasTouch: true } },
    { name: 'mobil-moerk', use: { viewport: { width: 390, height: 844 }, colorScheme: 'dark', isMobile: true, hasTouch: true } },
  ],
  webServer: {
    // Uden typecheck: det er pixels, der tjekkes her; pnpm build gør resten.
    command: 'node node_modules/vite/bin/vite.js build -c vite.visuel.config.ts --logLevel warn && node node_modules/vite/bin/vite.js preview -c vite.visuel.config.ts --host 127.0.0.1 --port 4174 --strictPort',
    url: 'http://127.0.0.1:4174',
    reuseExistingServer: false,
  },
});
