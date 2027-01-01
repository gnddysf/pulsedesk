import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['tests/e2e/**/*.e2e.ts'],
    testTimeout: 25_000,
    hookTimeout: 25_000,
    // Each file runs its own app instance with its own profile directory.
    maxWorkers: 4,
  },
})
