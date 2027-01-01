import fs from 'node:fs'
import path from 'node:path'
import { expect, it } from 'vitest'
import { launch } from './harness.ts'

it('a look tuned and saved in the UI survives a restart', async () => {
  const first = await launch({ settings: { language: 'en', overlayEnabled: false } })
  const { panel, profileDir } = first
  await panel.locator('[data-effect=flow-motion] [role=switch]').click()
  await panel.getByLabel('Sensitivity').fill('2')
  await panel.getByRole('button', { name: 'Profiles' }).click()
  await panel.getByPlaceholder('Profile name').fill('Gece')
  await panel.getByRole('button', { name: 'Save current look' }).click()
  await panel.getByText('In use', { exact: true }).waitFor()
  await first.close()

  const saved = JSON.parse(fs.readFileSync(path.join(profileDir, 'settings.json'), 'utf8'))
  expect(saved.profiles[0].name).toBe('Gece')
  expect(saved.profiles[0].scene.effects['flow-motion']).toMatchObject({
    enabled: true,
    sensitivity: 2,
  })

  const second = await launch({ dir: profileDir })
  await second.panel.getByRole('button', { name: 'Profiles' }).click()
  const row = second.panel.locator('li', { hasText: 'Gece' })
  await row.waitFor()
  expect(await row.getAttribute('data-active')).toBe('true')

  // Another profile replaces the look, and ours brings it back.
  await second.panel
    .locator('li', { hasText: 'Quiet Focus' })
    .getByRole('button', { name: 'Apply' })
    .click()
  await row.getByRole('button', { name: 'Apply' }).click()
  const scene = await second.panel.evaluate(async () => (await window.pulse.getSettings()).scene)
  expect(scene).toEqual(saved.profiles[0].scene)
  expect([...first.errors, ...second.errors]).toEqual([])
  await second.close()
})
