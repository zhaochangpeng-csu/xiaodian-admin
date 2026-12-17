import { defineConfig } from '@playwright/test'
const baseURL = 'http://127.0.0.1:8792'
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  use: {
    baseURL,
    channel: process.env.PW_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined),
  },
  webServer: {
    command:
      'wrangler d1 migrations apply DB --local --persist-to .wrangler/test-state && wrangler dev --local --ip 127.0.0.1 --port 8792 --persist-to .wrangler/test-state --var LOCAL_DEMO:yes',
    url: baseURL + '/api/product',
    reuseExistingServer: false,
    timeout: 60000,
    env: { WRANGLER_SEND_METRICS: 'false' },
  },
})
