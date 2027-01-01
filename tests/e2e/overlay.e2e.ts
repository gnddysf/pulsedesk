import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { launch, type Session, until } from './harness.ts'

let s: Session
beforeAll(async () => {
  s = await launch({ settings: { layer: 'top' } })
  await s.window('overlay')
})
afterAll(() => s?.close())

const openWindows = () =>
  s.app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()
      .map((w) => w.webContents.getURL().match(/(\w+)\.html/)?.[1])
      .sort(),
  )

it('covers every display completely, taskbar included', async () => {
  await until('overlay to fill the display', () =>
    s.app.evaluate(({ BrowserWindow, screen }) => {
      const overlays = BrowserWindow.getAllWindows().filter((w) =>
        w.webContents.getURL().includes('/overlay.html'),
      )
      const displays = screen.getAllDisplays()
      const same = (a: object, b: object) => JSON.stringify(a) === JSON.stringify(b)
      return (
        overlays.length === displays.length &&
        displays.every((d) => overlays.some((w) => w.isVisible() && same(w.getBounds(), d.bounds)))
      )
    }),
  )
})

it.runIf(process.platform === 'win32')('lets clicks through to whatever is beneath', async () => {
  const setIgnore = (ignore: boolean) =>
    s.app.evaluate(({ BrowserWindow }, ignore) => {
      const win = BrowserWindow.getAllWindows().find((w) =>
        w.webContents.getURL().includes('/overlay.html'),
      )!
      win.setIgnoreMouseEvents(ignore)
      return String(win.getNativeWindowHandle().readBigInt64LE())
    }, ignore)
  const receiver = (handle: string) => {
    const script = path.join(import.meta.dirname, 'click-through.ps1')
    const args = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, handle]
    return execFileSync('powershell', args, { encoding: 'utf8' }).trim()
  }
  const handle = await s.app.evaluate(({ BrowserWindow }) =>
    String(
      BrowserWindow.getAllWindows()
        .find((w) => w.webContents.getURL().includes('/overlay.html'))!
        .getNativeWindowHandle()
        .readBigInt64LE(),
    ),
  )
  expect(receiver(handle)).toBe('beneath')
  // Control: the same probe must notice when the overlay does swallow clicks.
  await setIgnore(false)
  expect(receiver(handle)).toBe('overlay')
  await setIgnore(true)
  expect(receiver(handle)).toBe('beneath')
})

it('removes the overlay when it is switched off, and restores it', async () => {
  await s.panel.locator('.rail-foot [role=switch]').click()
  await until('overlay to close', async () => !(await openWindows()).includes('overlay'))
  await s.panel.locator('.rail-foot [role=switch]').click()
  await until('overlay to open', async () => (await openWindows()).includes('overlay'))
})

it('honours per-display opt-out', async () => {
  const ids = await s.app.evaluate(({ screen }) => screen.getAllDisplays().map((d) => d.id))
  await s.panel.evaluate(
    (disabledDisplays) => window.pulse.updateSettings({ disabledDisplays }),
    ids,
  )
  await until('overlays to close', async () => !(await openWindows()).includes('overlay'))
  await s.panel.evaluate(() => window.pulse.updateSettings({ disabledDisplays: [] }))
  await until('overlays to open', async () => (await openWindows()).includes('overlay'))
})

it('survives being toggled while windows are still loading', async () => {
  await s.app.evaluate(() => {
    const g = globalThis as { uncaught?: string[] }
    g.uncaught = []
    // Also replaces Electron's modal error dialog, which would block the test.
    process.on('uncaughtException', (e) => g.uncaught!.push(String(e)))
  })
  for (let i = 0; i < 12; i++) {
    await s.panel.evaluate((on) => window.pulse.updateSettings({ overlayEnabled: on }), i % 2 === 1)
    await s.panel.waitForTimeout(i * 15)
  }
  await until('the overlay to settle', async () => (await openWindows()).includes('overlay'))
  await s.panel.waitForTimeout(500)
  expect(await s.app.evaluate(() => (globalThis as { uncaught?: string[] }).uncaught)).toEqual([])
})

it('keeps the overlay running after the panel is closed', async () => {
  await s.app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()
      .find((w) => w.webContents.getURL().includes('/panel.html'))!
      .close(),
  )
  await until('panel to close', async () => !(await openWindows()).includes('panel'))
  expect(await openWindows()).toContain('engine')
  expect(await openWindows()).toContain('overlay')
  expect(s.errors).toEqual([])
})
