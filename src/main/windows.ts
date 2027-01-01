import path from 'node:path'
import { BrowserWindow, type BrowserWindowConstructorOptions, type Display, screen } from 'electron'
import type { Layer } from '../shared/settings.ts'
import { placeOnDesktop } from './desktop-layer.ts'

const preload = path.join(import.meta.dirname, '../preload/index.cjs')

function load(win: BrowserWindow, page: 'panel' | 'overlay' | 'engine') {
  const dev = process.env.ELECTRON_RENDERER_URL
  if (dev) void win.loadURL(`${dev}/${page}.html`)
  else void win.loadFile(path.join(import.meta.dirname, `../renderer/${page}.html`))
}

function create(options: BrowserWindowConstructorOptions) {
  const win = new BrowserWindow({
    show: false,
    ...options,
    webPreferences: { preload, sandbox: true, ...options.webPreferences },
  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  return win
}

/** Hidden window that owns audio capture; Web Audio needs a renderer to live in. */
export function createEngineWindow() {
  const win = create({
    title: 'PulseDesk Engine',
    width: 200,
    height: 100,
    skipTaskbar: true,
    webPreferences: { backgroundThrottling: false },
  })
  load(win, 'engine')
  return win
}

export function createOverlayWindow(display: Display, layer: Layer) {
  const onDesktop = layer === 'desktop'
  const win = create({
    title: 'PulseDesk Overlay',
    // macOS and many Linux desktops have a native window type for this; Windows needs help below.
    ...(onDesktop && process.platform !== 'win32' ? { type: 'desktop' } : {}),
    ...display.bounds,
    transparent: true,
    frame: false,
    hasShadow: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    focusable: false,
    skipTaskbar: true,
    roundedCorners: false,
    enableLargerThanScreen: true,
    webPreferences: { backgroundThrottling: false },
  })
  win.setIgnoreMouseEvents(true)
  if (!onDesktop) win.setAlwaysOnTop(true, 'screen-saver')
  if (process.platform !== 'win32') {
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  }
  load(win, 'overlay')
  win.once('ready-to-show', () => {
    win.showInactive()
    fitOverlay(win, display, layer)
  })
  return win
}

/**
 * Windows clamps new windows to the work area, which would leave the taskbar strip uncovered.
 * Bounds set after showing are honoured.
 */
export function fitOverlay(win: BrowserWindow, display: Display, layer: Layer) {
  if (layer === 'desktop' && process.platform === 'win32') {
    if (win.isVisible()) placeOnDesktop(win, display)
    return
  }
  const want = display.bounds
  const got = win.getBounds()
  if (
    got.x !== want.x ||
    got.y !== want.y ||
    got.width !== want.width ||
    got.height !== want.height
  ) {
    win.setBounds(want)
  }
}

export function createPanelWindow() {
  const area = screen.getPrimaryDisplay().workAreaSize
  const win = create({
    title: 'PulseDesk',
    width: Math.min(1240, area.width),
    height: Math.min(800, area.height),
    minWidth: 920,
    minHeight: 600,
    backgroundColor: '#0b0814',
    autoHideMenuBar: true,
    // Linux keeps its native frame: window-controls overlays are not reliable on every desktop.
    ...(process.platform === 'linux'
      ? {}
      : {
          titleBarStyle: 'hidden',
          titleBarOverlay: { color: '#00000000', symbolColor: '#b9aed6', height: 44 },
        }),
  })
  load(win, 'panel')
  win.once('ready-to-show', () => win.show())
  return win
}
