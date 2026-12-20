import { defineConfig } from '@playwright/test';
import { existsSync } from 'node:fs';

const accounts = process.env.GCLOUD_PROJECT === 'demo-qows-test';
const baseURL = 'http://127.0.0.1:4173';
const executablePath =
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ??
  (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
export default defineConfig({
  testDir: '.',
  testMatch: '**/*.spec.ts',
  workers: 2,
  timeout: 45000,
  webServer: {
    command: accounts
      ? 'node apps/server/dist/start.js test'
      : 'npm run preview -w @qows/web -- --host 127.0.0.1 --bypass-lock',
    gracefulShutdown: { signal: 'SIGTERM', timeout: 4000 },
    cwd: '../..',
    url: baseURL + (accounts ? '/health' : '/practice'),
    reuseExistingServer: false,
  },
  use: {
    baseURL,
    viewport: { width: 1360, height: 815 },
    browserName: 'chromium',
    launchOptions: executablePath ? { executablePath } : {},
    trace: accounts ? 'off' : 'retain-on-failure',
  },
});
