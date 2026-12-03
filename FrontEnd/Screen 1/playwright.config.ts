import {defineConfig} from '@playwright/test'
export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  retries: process.env.CI ? 1 : 0,
  use: {baseURL:'http://127.0.0.1:4173', trace:'retain-on-failure'},
  webServer: {
    command:'npm run dev -- --host 127.0.0.1 --port 4173 --strictPort',
    url:'http://127.0.0.1:4173',reuseExistingServer:false,
    env: {VITE_BACKEND_URL:'http://127.0.0.1:5000/api', VITE_EMAIL_AUTH_ENABLED:'true'},
  },
})
