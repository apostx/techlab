import { defineConfig, devices } from '@playwright/test';

// Serves the production build under a path, the same way as GitHub Pages does.
const URL = 'http://localhost:4173/techlab/';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  use: { baseURL: URL, trace: 'retain-on-failure' },
  webServer: { command: 'npx vite preview --base /techlab/ --port 4173 --strictPort', url: URL, reuseExistingServer: !process.env.CI },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
});
