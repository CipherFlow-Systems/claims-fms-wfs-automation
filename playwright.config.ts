import { defineConfig } from '@playwright/test';

const baseURL = process.env.BASE_URL || 'http://127.0.0.1:3000';

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    trace: 'on-first-retry',
  },
  webServer: (process.env.CI || process.env.BASE_URL)
    ? undefined
    : {
        command: 'npm --prefix ../claims-fms-wfs-platform run build && node ../claims-fms-wfs-platform/dist/server.js',
        url: 'http://127.0.0.1:3000/health',
        reuseExistingServer: true,
        timeout: 30000,
      },
});
