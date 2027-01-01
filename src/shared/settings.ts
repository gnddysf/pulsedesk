/**
 * The settings model. Everything that reaches the app from disk, an imported file or a renderer
 * goes through `sanitizeSettings` / `sanitizeScene`, so the rest of the code can trust its shape.
 */

export const EFFECT_IDS = [
  'edge-spectrum',
  'neon-waves',
  'particle-storm',
  'audio-rings',
  'ambient-glow',
  'radial-pulse',
  'bottom-visualizer',
  'flow-motion',
] as const
export type EffectId = (typeof EFFECT_IDS)[number]

export type Palette = [string, string, string]

export interface EffectSettings {
  enabled: boolean
  sensitivity: number
  speed: number
  size: number
  opacity: number
  /** Overrides the theme colours for this effect only. */
  colors: Palette | null
}

export interface Theme {
  id: string
  name: string
  colors: Palette
  /** Slowly rotates the hue of all three colours. */
  cycle: boolean
}

/** Everything that defines a look. This is what a profile saves. */
export interface Scene {
  theme: Theme
  effects: Record<EffectId, EffectSettings>
}

export interface Profile {
  id: string
  name: string
  scene: Scene
}

export type Fps = 30 | 60 | 0
export type Language = 'auto' | 'en' | 'tr'

/** 'desktop' sits behind every window like a wallpaper, 'top' floats above all of them. */
export type Layer = 'desktop' | 'top'

export interface Settings {
  overlayEnabled: boolean
  layer: Layer
  scene: Scene
  activeProfileId: string | null
  /** User-created profiles and themes; built-ins live in code. */
  profiles: Profile[]
  themes: Theme[]
  disabledDisplays: number[]
  /** Fraction of native resolution the overlay renders at. */
  quality: number
  /** 0 means "follow the display". */
  fps: Fps
  fadeOnSilence: boolean
  /** 'system' (Windows only) or an input device id. */
  audioSource: string
  startHidden: boolean
  language: Language
}

export const RANGES = {
  sensitivity: [0.2, 3],
  speed: [0.1, 3],
  size: [0.4, 2],
  opacity: [0.05, 1],
} as const
export type EffectParam = keyof typeof RANGES

export const BUILTIN_THEMES: Theme[] = [
  { id: 'nightclub', name: 'Nightclub', colors: ['#8b3dff', '#2f7bff', '#ff3da8'], cycle: false },
  { id: 'deep-sea', name: 'Deep Sea', colors: ['#1746ff', '#00c8ff', '#7df9e6'], cycle: false },
  { id: 'hot-wire', name: 'Hot Wire', colors: ['#ff2d55', '#ff7a1a', '#ffd23d'], cycle: false },
  { id: 'orchid', name: 'Orchid', colors: ['#ff5fd2', '#b46bff', '#5b6cff'], cycle: false },
  { id: 'rgb-cycle', name: 'RGB Cycle', colors: ['#ff2a2a', '#2aff6a', '#2a6aff'], cycle: true },
]

const effect = (enabled: boolean, over: Partial<EffectSettings> = {}): EffectSettings => ({
  enabled,
  sensitivity: 1,
  speed: 1,
  size: 1,
  opacity: 0.9,
  colors: null,
  ...over,
})

function scene(themeId: string, on: Partial<Record<EffectId, Partial<EffectSettings>>>): Scene {
  const effects = {} as Record<EffectId, EffectSettings>
  for (const id of EFFECT_IDS) effects[id] = effect(id in on, on[id])
  return { theme: structuredClone(BUILTIN_THEMES.find((t) => t.id === themeId)!), effects }
}

export const BUILTIN_PROFILES: Profile[] = [
  {
    id: 'builtin-edge-lights',
    name: 'Edge Lights',
    scene: scene('nightclub', { 'edge-spectrum': {}, 'ambient-glow': { opacity: 0.7 } }),
  },
  {
    id: 'builtin-center-stage',
    name: 'Center Stage',
    scene: scene('orchid', {
      'audio-rings': {},
      'radial-pulse': {},
      'ambient-glow': { opacity: 0.5 },
    }),
  },
  {
    id: 'builtin-quiet-focus',
    name: 'Quiet Focus',
    scene: scene('deep-sea', { 'ambient-glow': { opacity: 0.45, speed: 0.5 } }),
  },
  {
    id: 'builtin-full-party',
    name: 'Full Party',
    scene: scene('rgb-cycle', {
      'edge-spectrum': {},
      'neon-waves': {},
      'particle-storm': {},
      'radial-pulse': {},
    }),
  },
]

export function defaultSettings(): Settings {
  return {
    overlayEnabled: true,
    layer: 'desktop',
    scene: structuredClone(BUILTIN_PROFILES[0].scene),
    activeProfileId: BUILTIN_PROFILES[0].id,
    profiles: [],
    themes: [],
    disabledDisplays: [],
    quality: 0.6,
    fps: 60,
    fadeOnSilence: true,
    audioSource: 'system',
    startHidden: false,
    language: 'auto',
  }
}

type Raw = Record<string, unknown>
const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v)
const obj = (v: unknown): Raw => (isObject(v) ? v : {})
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback)
const text = (v: unknown, fallback: string) =>
  typeof v === 'string' && v.trim() ? v.trim().slice(0, 60) : fallback
const num = (v: unknown, [min, max]: readonly [number, number], fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback
const oneOf = <T>(v: unknown, options: readonly T[], fallback: T) =>
  options.includes(v as T) ? (v as T) : fallback

function palette(v: unknown): Palette | null {
  const ok =
    Array.isArray(v) &&
    v.length === 3 &&
    v.every((c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c))
  return ok ? (v.map((c: string) => c.toLowerCase()) as Palette) : null
}

function sanitizeTheme(v: unknown): Theme | null {
  const t = obj(v)
  const colors = palette(t.colors)
  if (!colors) return null
  return {
    id: text(t.id, 'custom'),
    name: text(t.name, 'Untitled'),
    colors,
    cycle: bool(t.cycle, false),
  }
}

export function sanitizeScene(v: unknown): Scene {
  const raw = obj(v)
  const rawEffects = obj(raw.effects)
  const effects = {} as Record<EffectId, EffectSettings>
  for (const id of EFFECT_IDS) {
    const e = obj(rawEffects[id])
    const d = effect(false)
    effects[id] = {
      enabled: bool(e.enabled, d.enabled),
      sensitivity: num(e.sensitivity, RANGES.sensitivity, d.sensitivity),
      speed: num(e.speed, RANGES.speed, d.speed),
      size: num(e.size, RANGES.size, d.size),
      opacity: num(e.opacity, RANGES.opacity, d.opacity),
      colors: palette(e.colors),
    }
  }
  return { theme: sanitizeTheme(raw.theme) ?? structuredClone(BUILTIN_THEMES[0]), effects }
}

/** First occurrence of an id wins, so lists can safely be keyed by id. */
function uniqueById<T extends { id: string }>(items: (T | null)[]): T[] {
  const seen = new Map<string, T>()
  for (const item of items) if (item && !seen.has(item.id)) seen.set(item.id, item)
  return [...seen.values()]
}

export function sanitizeSettings(v: unknown): Settings {
  const raw = obj(v)
  const d = defaultSettings()
  return {
    overlayEnabled: bool(raw.overlayEnabled, d.overlayEnabled),
    layer: oneOf<Layer>(raw.layer, ['desktop', 'top'], d.layer),
    scene: isObject(raw.scene) ? sanitizeScene(raw.scene) : d.scene,
    activeProfileId: isObject(raw.scene)
      ? typeof raw.activeProfileId === 'string'
        ? raw.activeProfileId
        : null
      : d.activeProfileId,
    profiles: uniqueById(
      list(raw.profiles).map((p) => {
        const o = obj(p)
        return typeof o.id === 'string' && isObject(o.scene)
          ? { id: o.id, name: text(o.name, 'Untitled'), scene: sanitizeScene(o.scene) }
          : null
      }),
    ),
    themes: uniqueById(list(raw.themes).map(sanitizeTheme)),
    disabledDisplays: list(raw.disabledDisplays).filter((n): n is number => Number.isFinite(n)),
    quality: num(raw.quality, [0.25, 1], d.quality),
    fps: oneOf<Fps>(raw.fps, [30, 60, 0], d.fps),
    fadeOnSilence: bool(raw.fadeOnSilence, d.fadeOnSilence),
    audioSource:
      typeof raw.audioSource === 'string' && raw.audioSource ? raw.audioSource : d.audioSource,
    startHidden: bool(raw.startHidden, d.startHidden),
    language: oneOf<Language>(raw.language, ['auto', 'en', 'tr'], d.language),
  }
}

const PROFILE_FORMAT = 'pulsedesk-profile'

export function exportProfile(profile: Profile): string {
  const { name, scene } = profile
  return JSON.stringify({ format: PROFILE_FORMAT, version: 1, name, scene }, null, 2)
}

/** Throws when the text is not a PulseDesk profile; out-of-range values are clamped. */
export function importProfile(json: string, id: string): Profile {
  const raw = obj(JSON.parse(json))
  if (raw.format !== PROFILE_FORMAT || !isObject(raw.scene)) {
    throw new Error('Not a PulseDesk profile file')
  }
  return { id, name: text(raw.name, 'Imported'), scene: sanitizeScene(raw.scene) }
}
