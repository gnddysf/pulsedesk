import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { launch, type Session, until } from './harness.ts'

describe.runIf(process.platform === 'win32')('desktop layer (the default)', () => {
  let s: Session
  beforeAll(async () => {
    s = await launch()
    await s.window('overlay')
    await s.panel.evaluate(() => window.pulse.setTestSignal(true))
  })
  afterAll(() => s?.close())

  const stack = async () => {
    const handle = await s.app.evaluate(({ BrowserWindow }) =>
      String(
        BrowserWindow.getAllWindows()
          .find((w) => w.webContents.getURL().includes('/overlay.html'))!
          .getNativeWindowHandle()
          .readBigInt64LE(),
      ),
    )
    const script = path.join(import.meta.dirname, 'desktop-stack.ps1')
    const args = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, handle]
    return execFileSync('powershell', args, { encoding: 'utf8' }).trim()
  }
  const frames = async () =>
    (await s.window('overlay')).evaluate(async () => {
      let count = 0
      const original = window.requestAnimationFrame
      window.requestAnimationFrame = (cb) => (count++, original.call(window, cb))
      await new Promise((r) => setTimeout(r, 400))
      window.requestAnimationFrame = original
      return count
    })

  // Needs the Windows 11 24H2+ shell layout; older ones use the bottom-of-stack fallback.
  it.skipIf(process.env.CI)('sits between the wallpaper and the icons', async () => {
    await until('the window to join the desktop', async () => (await stack()).startsWith('Progman'))
    expect(await stack()).toMatch(/SHELLDLL_DefView > effects > WorkerW/)
  })

  it.skipIf(process.env.CI)(
    'returns to the front after Windows rebuilds the wallpaper',
    async () => {
      // Changing the background makes Explorer insert a new wallpaper layer above the effects.
      const handle = await s.app.evaluate(({ BrowserWindow }) =>
        String(
          BrowserWindow.getAllWindows()
            .find((w) => w.webContents.getURL().includes('/overlay.html'))!
            .getNativeWindowHandle()
            .readBigInt64LE(),
        ),
      )
      const bury = `$env:LIB=''; Add-Type 'using System;using System.Runtime.InteropServices;public static class B{[DllImport("user32.dll")]public static extern bool SetWindowPos(IntPtr h,IntPtr a,int x,int y,int w,int c,uint f);}'; [B]::SetWindowPos([IntPtr]${handle},[IntPtr]1,0,0,0,0,0x13)`
      expect(
        execFileSync('powershell', ['-NoProfile', '-c', bury], { encoding: 'utf8' }),
      ).toContain('True')
      await until('the effects to resurface', async () =>
        /DefView > effects > /.test(await stack()),
      )
    },
  )

  it('stops drawing while a window covers the desktop', async () => {
    const visibleBefore = (await until('a first reading', async () => [await frames()]))[0] > 10
    await s.app.evaluate(({ BrowserWindow, screen }) => {
      const cover = new BrowserWindow({ show: false, focusable: false, title: 'cover' })
      cover.setBounds(screen.getPrimaryDisplay().bounds)
      cover.maximize()
      cover.showInactive()
    })
    await until('drawing to stop', async () => (await frames()) === 0)
    await s.app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()
        .find((w) => w.getTitle() === 'cover')!
        .destroy(),
    )
    if (!visibleBefore) {
      // Some other maximised window hides the desktop, so tell the overlay it is visible by hand.
      await s.app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()
          .find((w) => w.webContents.getURL().includes('/overlay.html'))!
          .webContents.send('covered', false),
      )
    }
    await until('drawing to resume', async () => (await frames()) > 10)
    expect(s.errors).toEqual([])
  })

  it('moves to the top layer and back', async () => {
    const setLayer = (layer: 'desktop' | 'top') =>
      s.panel.evaluate((layer) => window.pulse.updateSettings({ layer }), layer)
    const onTop = () =>
      s.app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows().some(
          (w) => w.webContents.getURL().includes('/overlay.html') && w.isAlwaysOnTop(),
        ),
      )
    await setLayer('top')
    await until('the top layer', onTop)
    await setLayer('desktop')
    await until('the desktop layer', async () => !(await onTop()))
    await s.window('overlay')
  })
})
