import fs from 'node:fs/promises'
import path from 'node:path'
import {
  app,
  BrowserWindow,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  MessageChannelMain,
  nativeImage,
  powerMonitor,
  screen,
  session,
  Tray,
  type WebContents,
} from 'electron'
import type { EngineState, EngineStatus, SystemInfo } from '../shared/api.ts'
import { translate } from '../shared/i18n.ts'
import { BUILTIN_PROFILES, exportProfile, importProfile } from '../shared/settings.ts'
import { autostartSupported, getAutostart, setAutostart } from './autostart.ts'
import { HIDDEN_FLAG } from './desktop-entry.ts'
import { coveredDisplays, isBuried, placeOnDesktop } from './desktop-layer.ts'
import { SettingsStore } from './store.ts'
import { systemVolume } from './system-volume.ts'
import {
  createEngineWindow,
  createOverlayWindow,
  createPanelWindow,
  fitOverlay,
} from './windows.ts'
import iconPath from '../../build/icon.png?asset'

const HOTKEY = 'CommandOrControl+Alt+P'
const MAX_CRASHES_PER_MINUTE = 3
const DESKTOP_CHECK_MS = 500
const VOLUME_CHECK_MS = 250

let store: SettingsStore
let tray: Tray | null = null
let panel: BrowserWindow | null = null
let engine: BrowserWindow | null = null
const overlays = new Map<number, BrowserWindow>()
let covered = new Set<number>()
let volume = 1
/** Windows that asked for audio frames and need re-linking whenever the engine restarts. */
const audioConsumers = new Set<WebContents>()

let status: EngineStatus = { state: 'starting', detail: '', testSignal: false }
let hotkeyRegistered = false
let screenLocked = false
let quitting = false
let crashes: number[] = []

const t = (key: Parameters<typeof translate>[1]) =>
  translate(store.get().language, key, app.getLocale())

// ---------------------------------------------------------------- windows

/** Windows can be closed while they are still loading, so late events must not assume they exist. */
function send(win: BrowserWindow, channel: string, payload: unknown) {
  if (!win.isDestroyed()) win.webContents.send(channel, payload)
}

function broadcast(channel: string, payload: unknown, except?: WebContents) {
  for (const win of [panel, engine, ...overlays.values()]) {
    if (win && !win.isDestroyed() && win.webContents !== except)
      win.webContents.send(channel, payload)
  }
}

function linkAudio(consumer: WebContents) {
  if (!engine || engine.isDestroyed() || consumer.isDestroyed()) return
  const { port1, port2 } = new MessageChannelMain()
  engine.webContents.postMessage('audio-port', null, [port1])
  consumer.postMessage('audio-port', null, [port2])
}

/** Recreates crashed windows, but gives up if they keep crashing (e.g. a broken GPU driver). */
function recoverFromCrash(win: BrowserWindow, name: string) {
  win.webContents.on('render-process-gone', (_e, details) => {
    if (quitting || details.reason === 'clean-exit') return
    console.error(`${name} process ended: ${details.reason}`)
    const now = Date.now()
    crashes = [...crashes.filter((time) => now - time < 60_000), now]
    win.destroy()
    if (crashes.length <= MAX_CRASHES_PER_MINUTE) setTimeout(syncWindows, 500)
    else setStatus('error', `${name} keeps crashing (${details.reason})`)
  })
}

/**
 * Single source of truth for which windows exist. Anything not needed right now is destroyed
 * rather than hidden, so it costs neither memory nor CPU.
 */
function syncWindows() {
  if (quitting) return
  const settings = store.get()
  const wanted = new Map(
    settings.overlayEnabled && !screenLocked
      ? screen
          .getAllDisplays()
          .filter((d) => !settings.disabledDisplays.includes(d.id))
          .map((d) => [d.id, d])
      : [],
  )

  for (const [id, win] of overlays) if (!wanted.has(id)) win.destroy()
  for (const [id, display] of wanted) {
    const existing = overlays.get(id)
    if (existing) {
      fitOverlay(existing, display, settings.layer)
      continue
    }
    const win = createOverlayWindow(display, settings.layer)
    overlays.set(id, win)
    win.on('closed', () => {
      if (overlays.get(id) === win) overlays.delete(id)
      // Desktop windows die with Explorer when it restarts. Come back once it has.
      if (crashes.length <= MAX_CRASHES_PER_MINUTE) setTimeout(syncWindows, 2000)
    })
    win.webContents.on('did-finish-load', () => send(win, 'covered', covered.has(id)))
    recoverFromCrash(win, 'Overlay')
  }

  const engineNeeded = overlays.size > 0 || panel !== null
  if (engineNeeded && !engine) {
    setStatus('starting', '')
    const win = (engine = createEngineWindow())
    win.webContents.on('did-finish-load', () => {
      send(win, 'volume', volume)
      send(win, 'test-signal', status.testSignal)
      audioConsumers.forEach(linkAudio)
    })
    win.on('closed', () => (engine = null))
    recoverFromCrash(win, 'Audio engine')
  } else if (!engineNeeded && engine) {
    engine.destroy()
  }
  updateTray()
}

function checkVolume() {
  if (!engine) return
  const next = systemVolume()
  if (next === volume) return
  volume = next
  send(engine, 'volume', volume)
}

/**
 * Stops drawing on displays where a maximised window hides the desktop anyway, and keeps the
 * effects in front of the wallpaper: Windows recreates that layer whenever the background changes.
 */
function checkDesktop() {
  const active = store.get().layer === 'desktop' && overlays.size > 0
  if (active) {
    for (const display of screen.getAllDisplays()) {
      const win = overlays.get(display.id)
      if (win?.isVisible() && isBuried(win)) placeOnDesktop(win, display)
    }
  }
  const next = active ? coveredDisplays(screen.getAllDisplays()) : new Set<number>()
  for (const [id, win] of overlays) {
    if (next.has(id) !== covered.has(id)) send(win, 'covered', next.has(id))
  }
  covered = next
}

function openPanel() {
  if (panel) {
    if (panel.isMinimized()) panel.restore()
    panel.show()
    panel.focus()
    return
  }
  panel = createPanelWindow()
  panel.on('closed', () => {
    panel = null
    // The test signal is a panel feature; do not leave it running with no way to turn it off.
    setTestSignal(false)
    syncWindows()
  })
  syncWindows()
}

// ---------------------------------------------------------------- state

function applySettings(patch: unknown, from?: WebContents) {
  const before = store.get()
  const next = store.update(patch)
  broadcast('settings', next, from)
  if (before.layer !== next.layer) {
    for (const win of overlays.values()) win.destroy()
    overlays.clear()
  }
  if (
    before.overlayEnabled !== next.overlayEnabled ||
    before.layer !== next.layer ||
    before.disabledDisplays.join() !== next.disabledDisplays.join()
  ) {
    syncWindows()
  } else if (
    before.language !== next.language ||
    before.activeProfileId !== next.activeProfileId ||
    before.profiles.length !== next.profiles.length
  ) {
    updateTray()
  }
}

function setStatus(state: EngineState, detail: string) {
  status = { ...status, state, detail }
  broadcast('status', status)
  updateTray()
}

function setTestSignal(on: boolean) {
  if (status.testSignal === on) return
  status = { ...status, testSignal: on }
  broadcast('status', status)
  broadcast('test-signal', on)
}

function systemInfo(): SystemInfo {
  const primary = screen.getPrimaryDisplay().id
  return {
    platform: process.platform,
    version: app.getVersion(),
    locale: app.getLocale(),
    systemAudio: process.platform === 'win32',
    displays: screen.getAllDisplays().map((d, i) => ({
      id: d.id,
      name: d.label || `Display ${i + 1}`,
      width: Math.round(d.size.width * d.scaleFactor),
      height: Math.round(d.size.height * d.scaleFactor),
      primary: d.id === primary,
    })),
    autostart: { supported: autostartSupported(), enabled: getAutostart() },
    hotkey: { accelerator: HOTKEY, registered: hotkeyRegistered },
  }
}

const toggleOverlay = () => applySettings({ overlayEnabled: !store.get().overlayEnabled })

function updateTray() {
  if (!tray) return
  const settings = store.get()
  const profiles = [...BUILTIN_PROFILES, ...settings.profiles]
  tray.setToolTip(status.state === 'error' ? `PulseDesk: ${t('status.error')}` : 'PulseDesk')
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: t('tray.open'), click: openPanel },
      {
        label: t('tray.overlay'),
        type: 'checkbox',
        checked: settings.overlayEnabled,
        accelerator: hotkeyRegistered ? HOTKEY : undefined,
        click: toggleOverlay,
      },
      {
        label: t('nav.profiles'),
        submenu: profiles.map((p) => ({
          label: p.name,
          // Not 'radio': Windows would tick the first entry when no profile is active.
          type: 'checkbox' as const,
          checked: p.id === settings.activeProfileId,
          click: () => applySettings({ scene: structuredClone(p.scene), activeProfileId: p.id }),
        })),
      },
      { type: 'separator' },
      { label: t('tray.quit'), click: () => app.quit() },
    ]),
  )
}

// ---------------------------------------------------------------- IPC

function registerIpc() {
  ipcMain.handle('settings:get', () => store.get())
  ipcMain.on('settings:update', (e, patch) => applySettings(patch, e.sender))
  ipcMain.handle('system:get', systemInfo)
  ipcMain.on('autostart:set', (_e, on: boolean) => {
    setAutostart(on)
    broadcast('system', systemInfo())
  })
  ipcMain.handle('status:get', () => status)
  ipcMain.on('status:report', (e, state: EngineState, detail: string) => {
    if (e.sender === engine?.webContents) setStatus(state, detail)
  })
  ipcMain.on('test-signal:set', (_e, on: boolean) => setTestSignal(on))
  ipcMain.on('audio:subscribe', ({ sender }) => {
    if (!audioConsumers.has(sender)) {
      audioConsumers.add(sender)
      sender.once('destroyed', () => audioConsumers.delete(sender))
    }
    if (engine && !engine.webContents.isLoading()) linkAudio(sender)
  })

  const filters = [{ name: 'PulseDesk profile', extensions: ['json'] }]
  ipcMain.handle('profile:export', async (_e, id: string) => {
    const profile = [...BUILTIN_PROFILES, ...store.get().profiles].find((p) => p.id === id)
    if (!profile || !panel) return false
    const name = profile.name.replace(/[<>:"/\\|?*]/g, '_')
    const { filePath } = await dialog.showSaveDialog(panel, {
      defaultPath: `${name}.pulsedesk.json`,
      filters,
    })
    if (!filePath) return false
    await fs.writeFile(filePath, exportProfile(profile))
    return true
  })
  ipcMain.handle('profile:import', async () => {
    if (!panel) return null
    const { filePaths } = await dialog.showOpenDialog(panel, { filters, properties: ['openFile'] })
    if (!filePaths[0]) return null
    try {
      const profile = importProfile(await fs.readFile(filePaths[0], 'utf8'), crypto.randomUUID())
      applySettings({ profiles: [...store.get().profiles, profile] })
      return null
    } catch (error) {
      return error instanceof Error ? error.message : String(error)
    }
  })
}

function registerPermissions() {
  const isEngine = (wc: WebContents | null) => wc !== null && wc === engine?.webContents
  const allowed = new Set(['media', 'display-capture', 'speaker-selection'])
  session.defaultSession.setPermissionRequestHandler((wc, permission, cb) =>
    cb(isEngine(wc) && allowed.has(permission)),
  )
  session.defaultSession.setPermissionCheckHandler(
    (wc, permission) =>
      (isEngine(wc) && allowed.has(permission)) ||
      // Lets the panel read input device names. Opening a device still needs the request above.
      (permission === 'media' && wc !== null && wc === panel?.webContents),
  )
  // The API insists on a video track, so hand it the engine's own blank page: the screen itself
  // is never captured. The engine stops that track immediately.
  session.defaultSession.setDisplayMediaRequestHandler((request, callback) => {
    if (!request.frame || request.frame !== engine?.webContents.mainFrame) return callback({})
    callback({ video: request.frame, audio: 'loopback' })
  })
}

// ---------------------------------------------------------------- lifecycle

function start() {
  store = new SettingsStore(path.join(app.getPath('userData'), 'settings.json'))
  registerPermissions()
  registerIpc()

  hotkeyRegistered = globalShortcut.register(HOTKEY, toggleOverlay)
  tray = new Tray(nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 }))
  tray.on('click', openPanel)

  const displaysChanged = () => {
    syncWindows()
    broadcast('system', systemInfo())
  }
  screen.on('display-added', displaysChanged)
  screen.on('display-removed', displaysChanged)
  screen.on('display-metrics-changed', displaysChanged)

  if (process.platform === 'win32') {
    setInterval(checkDesktop, DESKTOP_CHECK_MS)
    setInterval(checkVolume, VOLUME_CHECK_MS)
  }

  const setLocked = (locked: boolean) => () => {
    screenLocked = locked
    syncWindows()
  }
  powerMonitor.on('lock-screen', setLocked(true))
  powerMonitor.on('suspend', setLocked(true))
  powerMonitor.on('unlock-screen', setLocked(false))
  powerMonitor.on('resume', setLocked(false))

  if (process.argv.includes(HIDDEN_FLAG) || store.get().startHidden) syncWindows()
  else openPanel()
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', openPanel)
  app.on('activate', openPanel)
  // Closing the panel leaves the overlay running in the tray.
  app.on('window-all-closed', () => {})
  app.on('before-quit', () => {
    quitting = true
    store?.flush()
  })
  // Also the name of the Windows autostart entry; keep in sync with build/installer.nsh.
  app.setAppUserModelId('io.github.pulsedesk')
  // Not awaited at the top level: Electron only becomes ready after this module has finished.
  void app.whenReady().then(start)
}
