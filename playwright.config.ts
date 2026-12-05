import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  timeout: 95000,
  expect: { timeout: 20000 },
  use: { baseURL: 'http://127.0.0.1:4173' },
  projects: [
    { name: 'MacBook Chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'iPhone WebKit', use: { ...devices['iPhone 13'] } },
    { name: 'iPad WebKit', use: { ...devices['iPad Pro 11'] } },
  ],
  webServer: [
    {
      command: 'npm run preview -- --port 4173 --strictPort',
      url: 'http://127.0.0.1:4173',
      timeout: 120000,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: 'npm run dev -- --force',
      url: 'http://localhost:5174',
      timeout: 120000,
      reuseExistingServer: !process.env.CI,
    },
  ],
})
