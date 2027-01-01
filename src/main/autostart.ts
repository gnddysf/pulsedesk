import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { app } from 'electron'
import { desktopEntry, HIDDEN_FLAG } from './desktop-entry.ts'

const desktopFile = () =>
  path.join(
    process.env.XDG_CONFIG_HOME ?? path.join(os.homedir(), '.config'),
    'autostart',
    'pulsedesk.desktop',
  )

/** Path the OS should launch. AppImages run from a temporary mount, so use the original file. */
const executable = () => process.env.APPIMAGE ?? process.execPath

/** In development this would register the bare Electron binary, so it is only offered when packaged. */
export const autostartSupported = () => app.isPackaged

export function getAutostart(): boolean {
  if (!autostartSupported()) return false
  if (process.platform === 'linux') return fs.existsSync(desktopFile())
  return app.getLoginItemSettings({ args: [HIDDEN_FLAG] }).openAtLogin
}

export function setAutostart(enabled: boolean) {
  if (!autostartSupported()) return
  if (process.platform === 'linux') {
    const file = desktopFile()
    if (!enabled) return fs.rmSync(file, { force: true })
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, desktopEntry(executable()))
    return
  }
  app.setLoginItemSettings({ openAtLogin: enabled, args: [HIDDEN_FLAG] })
}
