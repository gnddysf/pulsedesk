import { createRequire } from 'node:module'
import { type BrowserWindow, type Display, screen } from 'electron'

/**
 * Puts a window between the Windows wallpaper and the desktop icons.
 *
 * Current Windows 11 keeps both as children of the shell's "Progman" window, so an effect window can
 * join them as a sibling. Older layouts differ; there the window is sent to the bottom of the normal
 * stack instead: still behind every app, but in front of the icons.
 */

const GWL_STYLE = -16
const GWL_EXSTYLE = -20
const WS_CHILD = 0x40000000
const WS_POPUP = 0x80000000
const WS_EX_TRANSPARENT = 0x20
const HWND_BOTTOM = 1
const SWP_NOSIZE_NOMOVE = 0x3
const SWP_NOACTIVATE = 0x10
const SWP_FRAMECHANGED = 0x20
const SWP_SHOWWINDOW = 0x40
const GW_HWNDPREV = 3
const DWMWA_CLOAKED = 14
/** Undocumented but long-stable message that makes the shell split wallpaper and icons. */
const SPAWN_WORKERW = 0x052c

type Rect = { left: number; top: number; right: number; bottom: number }

function loadNative() {
  const koffi = createRequire(import.meta.url)('koffi') as typeof import('koffi')
  const user32 = koffi.load('user32.dll')
  const dwmapi = koffi.load('dwmapi.dll')
  koffi.struct('RECT', { left: 'int', top: 'int', right: 'int', bottom: 'int' })
  koffi.proto('bool __stdcall EnumProc(intptr_t, intptr_t)')
  const fn = (signature: string) => user32.func(signature)
  return {
    findWindow: fn('intptr_t __stdcall FindWindowExW(intptr_t, intptr_t, str16, str16)'),
    sendMessage: fn(
      'intptr_t __stdcall SendMessageTimeoutW(intptr_t, uint32_t, intptr_t, intptr_t, uint32_t, uint32_t, _Out_ intptr_t *)',
    ),
    setParent: fn('intptr_t __stdcall SetParent(intptr_t, intptr_t)'),
    getParent: fn('intptr_t __stdcall GetAncestor(intptr_t, uint32_t)'),
    getLong: fn('intptr_t __stdcall GetWindowLongPtrW(intptr_t, int)'),
    setLong: fn('intptr_t __stdcall SetWindowLongPtrW(intptr_t, int, intptr_t)'),
    setPos: fn('bool __stdcall SetWindowPos(intptr_t, intptr_t, int, int, int, int, uint32_t)'),
    getRect: fn('bool __stdcall GetWindowRect(intptr_t, _Out_ RECT *)'),
    enumWindows: fn('bool __stdcall EnumWindows(EnumProc *, intptr_t)'),
    previousSibling: fn('intptr_t __stdcall GetWindow(intptr_t, uint32_t)'),
    isVisible: fn('bool __stdcall IsWindowVisible(intptr_t)'),
    isMinimized: fn('bool __stdcall IsIconic(intptr_t)'),
    dwmAttribute: dwmapi.func(
      'int32_t __stdcall DwmGetWindowAttribute(intptr_t, uint32_t, _Out_ int *, uint32_t)',
    ),
  }
}
let native: ReturnType<typeof loadNative> | undefined
const win32 = () => (native ??= loadNative())

const handleOf = (win: BrowserWindow) => Number(win.getNativeWindowHandle().readBigInt64LE())

function rectOf(hwnd: number): Rect {
  const rect = {} as Rect
  win32().getRect(hwnd, rect)
  return rect
}

/** Call again after display changes to re-apply position and stacking. */
export function placeOnDesktop(win: BrowserWindow, display: Display) {
  const api = win32()
  const hwnd = handleOf(win)
  const progman = Number(api.findWindow(0, 0, 'Progman', null))
  const wallpaper = progman && Number(api.findWindow(progman, 0, 'WorkerW', null))
  if (progman && !wallpaper) api.sendMessage(progman, SPAWN_WORKERW, 0xd, 1, 0, 1000, [0])
  const icons = progman && Number(api.findWindow(progman, 0, 'SHELLDLL_DefView', null))
  if (!icons) {
    api.setPos(hwnd, HWND_BOTTOM, 0, 0, 0, 0, SWP_NOSIZE_NOMOVE | SWP_NOACTIVATE)
    return
  }
  if (Number(api.getParent(hwnd, 1)) !== progman) {
    const style = Number(api.getLong(hwnd, GWL_STYLE)) >>> 0
    api.setLong(hwnd, GWL_STYLE, ((style & ~WS_POPUP) | WS_CHILD) >>> 0)
    api.setParent(hwnd, progman)
  }
  const { x, y, width, height } = screen.dipToScreenRect(null, display.bounds)
  const origin = rectOf(progman)
  const flags = SWP_NOACTIVATE | SWP_FRAMECHANGED | SWP_SHOWWINDOW
  // "Insert after the icons" means directly beneath them, and so above the wallpaper.
  api.setPos(hwnd, icons, x - origin.left, y - origin.top, width, height, flags)
}

/** True when the wallpaper layer has ended up in front of the window. */
export function isBuried(win: BrowserWindow): boolean {
  const api = win32()
  const hwnd = handleOf(win)
  const progman = Number(api.findWindow(0, 0, 'Progman', null))
  if (!progman || Number(api.getParent(hwnd, 1)) !== progman) return false
  const wallpaper = Number(api.findWindow(progman, 0, 'WorkerW', null))
  // The shell has only a handful of layers; the limit guards against reordering midway.
  let h = hwnd
  for (let i = 0; h && i < 32; i++) {
    h = Number(api.previousSibling(h, GW_HWNDPREV))
    if (h && h === wallpaper) return true
  }
  return false
}

/** Ids of displays whose desktop is completely hidden behind a single window. */
export function coveredDisplays(displays: Display[]): Set<number> {
  const api = win32()
  const open = displays.map((d) => {
    const { x, y, width, height } = screen.dipToScreenRect(null, d.workArea)
    return { id: d.id, left: x, top: y, right: x + width, bottom: y + height }
  })
  const covered = new Set<number>()
  const shell = Number(api.findWindow(0, 0, 'Progman', null))
  const inspect = (h: number) => {
    if (h === shell || !api.isVisible(h) || api.isMinimized(h)) return
    // Click-through windows are overlays of some kind, which one can usually see through.
    if (Number(api.getLong(h, GWL_EXSTYLE)) & WS_EX_TRANSPARENT) return
    const r = rectOf(h)
    const hides = open.filter(
      (d) => r.left <= d.left && r.top <= d.top && r.right >= d.right && r.bottom >= d.bottom,
    )
    if (!hides.length) return
    // Suspended store apps and windows on other virtual desktops are "visible" but cloaked.
    const cloaked = [0]
    api.dwmAttribute(h, DWMWA_CLOAKED, cloaked, 4)
    if (!cloaked[0]) hides.forEach((d) => covered.add(d.id))
  }
  // Not GetWindow(GW_HWNDNEXT): that can loop forever when the stacking order changes midway.
  api.enumWindows((h: number | bigint) => {
    inspect(Number(h))
    return true
  }, 0)
  return covered
}
