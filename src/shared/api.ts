import type { Settings } from './settings.ts'

export type EngineState = 'starting' | 'running' | 'error'
export interface EngineStatus {
  state: EngineState
  /** Human-readable cause when `state` is 'error'. */
  detail: string
  /** True while the built-in test signal replaces captured audio. */
  testSignal: boolean
}

export interface DisplayInfo {
  id: number
  name: string
  width: number
  height: number
  primary: boolean
}

export interface SystemInfo {
  platform: string
  version: string
  locale: string
  /** Loopback capture of the system mix exists only on Windows. */
  systemAudio: boolean
  displays: DisplayInfo[]
  autostart: { supported: boolean; enabled: boolean }
  hotkey: { accelerator: string; registered: boolean }
}

export type SettingsPatch = Partial<Settings>

/** What the preload script exposes to every window. */
export interface PulseApi {
  getSettings(): Promise<Settings>
  updateSettings(patch: SettingsPatch): void
  onSettings(cb: (s: Settings) => void): void
  getSystem(): Promise<SystemInfo>
  onSystem(cb: (s: SystemInfo) => void): void
  setAutostart(enabled: boolean): void
  getStatus(): Promise<EngineStatus>
  onStatus(cb: (s: EngineStatus) => void): void
  setTestSignal(on: boolean): void
  exportProfile(id: string): Promise<boolean>
  /** Resolves to an error message, or null on success or cancel. */
  importProfile(): Promise<string | null>
  /** Asks the main process for a direct audio-frame channel to the engine. */
  subscribeAudio(): void
  /** Overlay only: the desktop is hidden behind a window, so drawing would be wasted. */
  onCovered(cb: (covered: boolean) => void): void
  /** Engine only. */
  reportStatus(state: EngineState, detail: string): void
  /** Engine only: system volume, 0..1, 0 when muted. */
  onVolume(cb: (volume: number) => void): void
  onTestSignal(cb: (on: boolean) => void): void
}

/** Marker for the window message that carries an audio MessagePort past context isolation. */
export const AUDIO_PORT = 'pulsedesk:audio-port'

/** Error detail used where system audio cannot be captured and no input device is selected. */
export const NEEDS_INPUT_DEVICE = 'needs-input-device'
