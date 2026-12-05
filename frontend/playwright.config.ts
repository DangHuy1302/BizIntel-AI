import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  workers: 1,
  use: {
    baseURL: process.env.BIZINTEL_TEST_URL || 'http://127.0.0.1:8080',
    channel: process.env.BIZINTEL_BROWSER || undefined,
    viewport: { width: 1440, height: 1000 },
  },
})
