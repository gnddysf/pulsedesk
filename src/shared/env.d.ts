import type { PulseApi } from './api.ts'

declare global {
  interface Window {
    pulse: PulseApi
  }
}
