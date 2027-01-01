import { expect, it } from 'vitest'
import { launch, until } from './harness.ts'

/** Autostart is only offered by packaged builds, so this needs PULSEDESK_EXE. */
it.runIf(process.env.PULSEDESK_EXE)(
  'start with the computer can be switched on and off',
  async () => {
    const s = await launch({ settings: { language: 'en', overlayEnabled: false } })
    const enabled = () =>
      s.panel.evaluate(async () => (await window.pulse.getSystem()).autostart.enabled)
    const initially = await enabled()
    try {
      await s.panel.getByRole('button', { name: 'Settings' }).click()
      const toggle = s.panel.getByRole('switch', { name: 'Start with the computer' })
      for (const expected of [!initially, initially]) {
        await toggle.click()
        await until(`autostart to be ${expected}`, async () => (await enabled()) === expected)
        expect(await toggle.getAttribute('aria-checked')).toBe(String(expected))
      }
      expect(s.errors).toEqual([])
    } finally {
      await s.panel.evaluate((on) => window.pulse.setAutostart(on), initially)
      await s.close()
    }
  },
)
