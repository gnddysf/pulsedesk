import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  defaultSettings,
  EFFECT_IDS,
  type EffectId,
  type Scene,
} from '../../src/shared/settings.ts'
import { EFFECTS } from '../../src/renderer/gfx/registry.ts'
import { launch, type Session, until } from './harness.ts'

let s: Session
const only = (id: EffectId | null): Scene => {
  const { scene } = defaultSettings()
  for (const e of EFFECT_IDS) scene.effects[e].enabled = e === id
  return scene
}
/** Mean opacity (0..255) of the outer border and of the middle of the real overlay window. */
async function measure() {
  const { width, height, data } = await s.overlayPixels()
  const sum = { border: 0, middle: 0 }
  const count = { border: 0, middle: 0 }
  let invalid = 0
  for (let y = 0; y < height; y += 3) {
    for (let x = 0; x < width; x += 3) {
      const i = (y * width + x) * 4
      const a = data[i + 3]
      if (Math.max(data[i], data[i + 1], data[i + 2]) > a + 2) invalid++
      const edge = Math.min(x, width - x, y, height - y) / height
      const zone = edge < 0.04 ? 'border' : edge > 0.2 ? 'middle' : null
      if (!zone) continue
      sum[zone] += a
      count[zone]++
    }
  }
  return { border: sum.border / count.border, middle: sum.middle / count.middle, invalid }
}

beforeAll(async () => {
  s = await launch({ settings: { ...defaultSettings(), layer: 'top', scene: only(null) } })
  await s.window('overlay')
  await s.panel.evaluate(() => window.pulse.setTestSignal(true))
  await until('test signal', () =>
    s.panel.evaluate(async () => {
      const { state, testSignal } = await window.pulse.getStatus()
      return state === 'running' && testSignal
    }),
  )
})
afterAll(() => s?.close())

const show = (id: EffectId | null) =>
  s.panel.evaluate((scene) => window.pulse.updateSettings({ scene }), only(id))

describe('on the real overlay, driven by the test signal', () => {
  it('nothing is drawn while every effect is off', async () => {
    await until('a clear overlay', async () => {
      const m = await measure()
      return m.border === 0 && m.middle === 0
    })
  })

  it.each(EFFECT_IDS)('%s is visible in the right place', async (id) => {
    await show(id)
    const { kind } = EFFECTS[id]
    const m = await until(`${id} to appear`, async () => {
      const m = await measure()
      const ok =
        kind === 'edge'
          ? m.border > 4 && m.border > m.middle * 3
          : kind === 'center'
            ? m.middle > 2 && m.middle > m.border * 2
            : m.middle > 0.3
      return ok && m
    })
    expect(m.invalid).toBe(0) // Colour above alpha would be invalid premultiplied output.
  })

  it('edge and centre effects can run together', async () => {
    const scene = only('ambient-glow')
    scene.effects['audio-rings'].enabled = true
    await s.panel.evaluate((scene) => window.pulse.updateSettings({ scene }), scene)
    await until('both zones to light up', async () => {
      const m = await measure()
      return m.border > 4 && m.middle > 2
    })
  })

  it('opacity changes what reaches the screen', async () => {
    const peakBorder = async (opacity: number) => {
      const scene = only('ambient-glow')
      scene.effects['ambient-glow'].opacity = opacity
      await s.panel.evaluate((scene) => window.pulse.updateSettings({ scene }), scene)
      await s.panel.waitForTimeout(200)
      let max = 0
      for (let i = 0; i < 6; i++) max = Math.max(max, (await measure()).border)
      return max
    }
    expect(await peakBorder(0.2)).toBeLessThan((await peakBorder(1)) * 0.4)
  })

  it('logged no errors', () => expect(s.errors).toEqual([]))
})
