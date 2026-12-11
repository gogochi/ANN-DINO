// @ts-check
const { defineConfig } = require('@playwright/test');

// Uses the installed Google Chrome by default. Set PLAYWRIGHT_CHANNEL= (empty)
// to use Playwright's bundled Chromium after `npx playwright install chromium`.
const channel = process.env.PLAYWRIGHT_CHANNEL ?? 'chrome';

module.exports = defineConfig({
  testDir: 'test/e2e',
  timeout: 120_000,
  fullyParallel: true,
  workers: 4,
  reporter: 'list',
  use: {
    ...(channel ? { channel } : {}),
    viewport: { width: 900, height: 1000 },
    trace: 'retain-on-failure',
  },
});
