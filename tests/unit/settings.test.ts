import { describe, expect, it } from 'vitest'
import {
  BUILTIN_PROFILES,
  defaultSettings,
  EFFECT_IDS,
  exportProfile,
  importProfile,
  sanitizeScene,
  sanitizeSettings,
} from '../../src/shared/settings.ts'

describe('sanitizeSettings', () => {
  it.each([undefined, null, 'x', 7, [], {}])('falls back to defaults for %j', (bad) => {
    expect(sanitizeSettings(bad)).toEqual(defaultSettings())
  })

  it('leaves valid settings untouched, including through JSON', () => {
    const s = defaultSettings()
    s.scene.effects['neon-waves'].enabled = true
    s.profiles = [{ id: 'a', name: 'Mine', scene: s.scene }]
    s.disabledDisplays = [42]
    expect(sanitizeSettings(JSON.parse(JSON.stringify(s)))).toEqual(s)
  })

  it('repairs individual bad fields and keeps the good ones', () => {
    const s = sanitizeSettings({ ...defaultSettings(), fps: 999, quality: 50, language: 'tr' })
    expect([s.fps, s.quality, s.language]).toEqual([60, 1, 'tr'])
  })

  it('drops duplicate and malformed profiles', () => {
    const scene = defaultSettings().scene
    const s = sanitizeSettings({
      profiles: [
        { id: 'a', name: 'First', scene },
        { id: 'a', name: 'Dup', scene },
        { id: 'b' },
        3,
      ],
    })
    expect(s.profiles.map((p) => p.name)).toEqual(['First'])
  })
})

describe('sanitizeScene', () => {
  it('clamps values, ignores unknown effects and adds missing ones', () => {
    const s = sanitizeScene({
      effects: { 'audio-rings': { enabled: true, size: 99, speed: NaN }, 'not-real': {} },
    })
    expect(Object.keys(s.effects)).toEqual([...EFFECT_IDS])
    expect(s.effects['audio-rings']).toMatchObject({ enabled: true, size: 2, speed: 1 })
    expect(s.effects['flow-motion'].enabled).toBe(false)
  })

  it('rejects colours that are not #rrggbb', () => {
    const s = sanitizeScene({
      effects: { 'audio-rings': { colors: ['red', '#ffffff', '#000000'] } },
      theme: { name: 'x', colors: ['#zzzzzz', '#ffffff', '#000000'] },
    })
    expect(s.effects['audio-rings'].colors).toBeNull()
    expect(s.theme.id).toBe('nightclub')
  })
})

describe('profile files', () => {
  it('round-trip', () => {
    const p = BUILTIN_PROFILES[3]
    expect(importProfile(exportProfile(p), 'new')).toEqual({ ...p, id: 'new' })
  })
  it.each(['not json', '{}', '{"format":"other","scene":{}}'])('rejects %s', (bad) => {
    expect(() => importProfile(bad, 'x')).toThrow()
  })
})
