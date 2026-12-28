import { defineConfig } from '@playwright/test';

const port = Number(process.env.PORT ?? 4173);
const base = process.env.BASE_PATH ?? '';
const url = `http://localhost:${port}${base}/`;

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  // Every page draws a 3D scene on the processor here, so few at a time.
  workers: 2,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: url,
    trace: 'retain-on-failure',
    // Test machines have no graphics card; this gives them WebGL in software.
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  projects: [
    { name: 'desktop', testIgnore: '*.phone.spec.ts', use: { viewport: { width: 1280, height: 720 } } },
    { name: 'phone', testIgnore: '*.desktop.spec.ts', use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
  ],
  webServer: { command: 'npm run preview', url, reuseExistingServer: !process.env.CI, env: { PORT: String(port), BASE_PATH: base } },
});
