import { defineConfig } from '@playwright/test';

// The built site is served under a sub-path, as GitHub Pages serves a project site.
const BASE = '/linuxforge/';
const URL = `http://localhost:4173${BASE}`;

export default defineConfig({
  testDir: 'e2e',
  timeout: 180_000,
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  use: { baseURL: URL, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1280, height: 800 } } },
    { name: 'phone', use: { viewport: { width: 380, height: 800 }, hasTouch: true } },
  ],
  webServer: {
    command: `npm run build && npm run preview -- --base ${BASE} --port 4173 --strictPort`,
    url: URL,
    reuseExistingServer: !process.env.CI,
  },
});
