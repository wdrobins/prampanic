import { defineConfig, devices } from '@playwright/test';

// Keep E2E isolated from Vite's common preview port (4173), which may be used
// by a developer or another local test run. E2E_PORT remains available for
// parallel runners; --strictPort prevents Vite silently moving somewhere the
// Playwright base URL is not serving.
type NodeLikeGlobal = { process?: { env?: Record<string, string | undefined> } };

const e2ePort = Number((globalThis as NodeLikeGlobal).process?.env?.E2E_PORT ?? 4175);
const e2eBaseUrl = `http://127.0.0.1:${e2ePort}/`;

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  // Phaser start-up and browser screenshots can be materially slower when the
  // normal two CI workers share a constrained runner. Keep parallel coverage,
  // but allow each complete public player path enough time to render.
  timeout: 90_000,
  use: {
    baseURL: e2eBaseUrl,
    trace: 'on-first-retry'
  },
  webServer: {
    command: `npm run dev -- --port ${e2ePort} --strictPort`,
    url: e2eBaseUrl,
    reuseExistingServer: false
  },
  projects: [
    {
      name: 'chromium-phone',
      use: {
        ...devices['Pixel 5'],
        viewport: { width: 390, height: 844 }
      }
    }
  ]
});
