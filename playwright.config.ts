import { defineConfig, devices } from '@playwright/test';

// Browser tests: play the real game in Chromium, against a production
// build served on its own port (so it never clashes with `npm run dev`).
export default defineConfig({
  testDir: 'tests/e2e',
  // One snapshot per name, shared by every OS (the canvas art is drawn in
  // whole pixels, so it comes out identical everywhere)
  snapshotPathTemplate: '{testDir}/__snapshots__/{testFileName}/{arg}{ext}',
  fullyParallel: true,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    ...devices['Desktop Chrome'],
    baseURL: 'http://localhost:4173'
  },
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000
  }
});
