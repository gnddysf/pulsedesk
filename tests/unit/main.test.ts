import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { desktopEntry } from '../../src/main/desktop-entry.ts'
import { SettingsStore } from '../../src/main/store.ts'
import { defaultSettings } from '../../src/shared/settings.ts'

describe('SettingsStore', () => {
  let dir: string
  let file: string
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pulsedesk-unit-'))
    file = path.join(dir, 'settings.json')
  })
  afterEach(() => {
    vi.restoreAllMocks()
    fs.rmSync(dir, { recursive: true })
  })

  it('persists updates and reloads them', () => {
    const a = new SettingsStore(file)
    a.update({ fps: 30 })
    a.flush()
    expect(new SettingsStore(file).get()).toEqual({ ...defaultSettings(), fps: 30 })
    expect(fs.readdirSync(dir)).toEqual(['settings.json'])
  })

  it('keeps a copy of an unreadable file instead of losing it', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    fs.writeFileSync(file, '{"profiles": [oops')
    expect(new SettingsStore(file).get()).toEqual(defaultSettings())
    expect(fs.readFileSync(`${file}.corrupt`, 'utf8')).toBe('{"profiles": [oops')
    expect(log).toHaveBeenCalled()
  })
})

it('quotes the Linux autostart command', () => {
  expect(desktopEntry('/opt/My Apps/$x')).toContain(
    'Exec="/opt/My Apps/\\$x" --ozone-platform=x11 --hidden\n',
  )
})
