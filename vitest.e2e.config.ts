import { defineConfig } from 'vitest/config'

/** Hosted runners draw in software on a few cores: one app at a time, and more patience. */
const ci = Boolean(process.env.CI)

export default defineConfig({
  test: {
    include: ['tests/e2e/**/*.e2e.ts'],
    testTimeout: ci ? 90_000 : 25_000,
    hookTimeout: ci ? 90_000 : 25_000,
    // Each file runs its own app instance with its own profile directory.
    maxWorkers: ci ? 1 : 4,
  },
})
