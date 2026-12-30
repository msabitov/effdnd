import { playwright } from '@vitest/browser-playwright'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    projects: [
      {
        // DOM/browser tests require a real browser
        extends: true,
          test: {
              name: 'browser',
              include: ['tests/**/*.test.ts'],
              exclude: ['tests/ssr/**'],
              fileParallelism: false,
              browser: {
                  enabled: true,
                  provider: playwright(),
                  instances: [{ browser: 'chromium' }]
              }
          }
      },
      {
        // Server-side rendering tests run in a plain Node environment
        extends: true,
        test: {
          name: 'node',
          environment: 'node',
          include: ['tests/ssr/**/*.test.ts']
        }
      }
    ],
    coverage: {
      provider: 'v8',
      reporter: ['html', 'text', 'json', 'lcov'],
      include: ['src/**/*.ts'],
      exclude: ['src/types.ts'],
      thresholds: {
          lines: 90,
          branches: 85,
          functions: 90,
          statements: 90
      }
    }
  }
});
