import { defineConfig, devices } from '@playwright/test';

const PORT = 5212;

export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}/Starlink-Prices/`,
    ...devices['Desktop Chrome'],
    channel: 'chrome',
  },
  webServer: {
    command: `npm run preview -- --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/Starlink-Prices/`,
    reuseExistingServer: !process.env.CI,
  },
});
