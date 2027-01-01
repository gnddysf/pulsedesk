import type { PulseApi } from './api.ts'

declare global {
  /** In Chromium, but missing from TypeScript's DOM types. */
  interface AudioContextOptions {
    sinkId?: string | { type: 'none' }
  }
  interface Window {
    pulse: PulseApi
  }
}
