import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: 3,
  reporter: 'line',
  use: { baseURL: 'http://localhost:4173', viewport: { width: 390, height: 844 }, timezoneId: 'America/Los_Angeles', locale: 'en-US' },
  webServer: { command: 'npm run build && npm run preview -- --port 4173 --strictPort', port: 4173, reuseExistingServer: true },
})
