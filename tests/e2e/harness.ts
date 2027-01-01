import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { _electron, type ElectronApplication, type Page } from 'playwright-core'
import type { Settings } from '../../src/shared/settings.ts'

export const root = path.resolve(import.meta.dirname, '../..')
const electronBinary = {
  win32: 'electron.exe',
  darwin: 'Electron.app/Contents/MacOS/Electron',
  linux: 'electron',
}[process.platform as 'win32' | 'darwin' | 'linux']

export interface Session {
  app: ElectronApplication
  panel: Page
  profileDir: string
  errors: string[]
  window(name: 'panel' | 'overlay' | 'engine'): Promise<Page>
  /** Pixels of the overlay as composited: BGRA with real alpha. */
  overlayPixels(): Promise<{ width: number; height: number; data: Buffer }>
  close(): Promise<void>
}

export async function until<T>(
  what: string,
  check: () => Promise<T | false | undefined>,
  ms = process.env.CI ? 40_000 : 10_000,
) {
  const deadline = Date.now() + ms
  for (;;) {
    const value = await check()
    if (value) return value
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${what}`)
    await new Promise((r) => setTimeout(r, 50))
  }
}

/** Starts the real app with its own throwaway profile, so the user's settings are never touched. */
export async function launch(
  options: { settings?: Partial<Settings>; dir?: string } = {},
): Promise<Session> {
  const profileDir = options.dir ?? fs.mkdtempSync(path.join(os.tmpdir(), 'pulsedesk-e2e-'))
  if (options.settings) {
    fs.writeFileSync(path.join(profileDir, 'settings.json'), JSON.stringify(options.settings))
  }
  const app = await _electron.launch({
    executablePath:
      process.env.PULSEDESK_EXE ?? path.join(root, 'node_modules/electron/dist', electronBinary),
    args: [
      ...(process.env.PULSEDESK_EXE ? [] : [root]),
      `--user-data-dir=${profileDir}`,
      ...(process.platform === 'linux' ? ['--no-sandbox'] : []),
    ],
  })
  const errors: string[] = []
  const watch = (page: Page) => {
    page.on('pageerror', (e) => errors.push(String(e)))
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  }
  app.windows().forEach(watch)
  app.on('window', watch)
  const window = (name: string) =>
    until(`${name} window`, async () =>
      app.windows().find((w) => w.url().includes(`/${name}.html`)),
    )
  const panel = await window('panel')
  try {
    await panel.waitForSelector('nav', { timeout: process.env.CI ? 40_000 : 8000 })
  } catch {
    await app.close()
    throw new Error(`The panel did not render. Console errors: ${errors.join(' | ') || 'none'}`)
  }

  return {
    app,
    panel,
    profileDir,
    errors,
    window,
    async overlayPixels() {
      const { width, height, base64 } = await app.evaluate(async ({ BrowserWindow }) => {
        const win = BrowserWindow.getAllWindows().find((w) =>
          w.webContents.getURL().includes('/overlay.html'),
        )!
        const image = await win.webContents.capturePage()
        return { ...image.getSize(1), base64: image.toBitmap().toString('base64') }
      })
      const data = Buffer.from(base64, 'base64')
      const scale = Math.sqrt(data.length / 4 / (width * height))
      return { width: Math.round(width * scale), height: Math.round(height * scale), data }
    },
    close: () => app.close(),
  }
}
